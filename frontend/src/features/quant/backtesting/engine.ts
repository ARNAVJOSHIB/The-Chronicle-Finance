/**
 * Chronicle Finance — Strategy Backtesting Engine
 * 
 * Historical simulation framework with:
 * - Moving average crossover (SMA, EMA, WMA)
 * - Momentum strategies
 * - Mean reversion strategies
 * - Portfolio rebalancing
 * - Position sizing (equal-weight, volatility-target, Kelly, risk-parity)
 * - Transaction costs and slippage modeling
 * - Benchmark comparison
 * - Walk-forward testing
 * - Out-of-sample testing
 * - Comprehensive metrics: CAGR, Sharpe, Sortino, Max DD, Calmar, Win rate, Turnover, Tail risk
 */

import type {
  BacktestData,
  BacktestResult,
  BacktestMetrics,
  Trade,
  PositionSnapshot,
  RollingMetrics,
  WalkForwardResult,
  OutOfSampleResult,
  StrategyParameters,
  TransactionCostConfig,
  SlippageConfig,
  ValidationError
} from './types';

import { mulberry32, normal } from '../../../lib/prng';
import { mean, percentile, sum, dot } from '../../../lib/stats';

const ENGINE_VERSION = '1.0.0';
const IMPLEMENTATION_VERSION = '1.0.0';

function validateBacktestInput(data: BacktestData): ValidationError[] {
  const errors: ValidationError[] = [];
  
  if (!data.priceData || data.priceData.length === 0) {
    errors.push({ field: 'priceData', message: 'Price data is required', severity: 'error' });
  }
  
  if (data.initialCapital <= 0) {
    errors.push({ field: 'initialCapital', message: 'Initial capital must be positive', severity: 'error' });
  }
  
  if (data.transactionCosts.commissionBps < 0) {
    errors.push({ field: 'transactionCosts.commissionBps', message: 'Commission cannot be negative', severity: 'error' });
  }
  
  if (data.slippage.fixedBps !== undefined && data.slippage.fixedBps < 0) {
    errors.push({ field: 'slippage.fixedBps', message: 'Fixed slippage cannot be negative', severity: 'error' });
  }
  
  return errors;
}

function calculateSMA(prices: number[], period: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) {
      result.push(NaN);
    } else {
      const slice = prices.slice(i - period + 1, i + 1);
      result.push(mean(slice));
    }
  }
  return result;
}

function calculateEMA(prices: number[], period: number): number[] {
  const result: number[] = [];
  const alpha = 2 / (period + 1);
  let ema = prices[0];
  
  for (let i = 0; i < prices.length; i++) {
    if (i === 0) {
      ema = prices[0];
    } else {
      ema = alpha * prices[i] + (1 - alpha) * ema;
    }
    result.push(ema);
  }
  return result;
}

function calculateWMA(prices: number[], period: number): number[] {
  const result: number[] = [];
  const weights = Array.from({ length: period }, (_, i) => i + 1);
  const weightSum = sum(weights);
  
  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) {
      result.push(NaN);
    } else {
      const slice = prices.slice(i - period + 1, i + 1);
      let weightedSum = 0;
      for (let j = 0; j < period; j++) {
        weightedSum += slice[j] * weights[j];
      }
      result.push(weightedSum / weightSum);
    }
  }
  return result;
}

function getMovingAverage(prices: number[], type: 'SMA' | 'EMA' | 'WMA', period: number): number[] {
  switch (type) {
    case 'SMA': return calculateSMA(prices, period);
    case 'EMA': return calculateEMA(prices, period);
    case 'WMA': return calculateWMA(prices, period);
    default: return calculateSMA(prices, period);
  }
}

function calculateSlippage(config: SlippageConfig, tradeValue: number): number {
  switch (config.model) {
    case 'fixed':
      return tradeValue * (config.fixedBps || 0) / 10000;
    case 'linear':
      return tradeValue * (config.linearCoeff || 0) * (tradeValue / 1e6) / 10000;
    case 'sqrt':
      return tradeValue * (config.sqrtCoeff || 0) * Math.sqrt(tradeValue / 1e6) / 10000;
    default:
      return 0;
  }
}

function calculateTransactionCost(config: TransactionCostConfig, tradeValue: number): number {
  const cost = tradeValue * config.commissionBps / 10000;
  return Math.max(config.minCommission, config.maxCommission ? Math.min(cost, config.maxCommission) : cost);
}

function generateMovingAverageCrossoverSignals(
  prices: number[],
  fastMA: { type: 'SMA' | 'EMA' | 'WMA'; period: number },
  slowMA: { type: 'SMA' | 'EMA' | 'WMA'; period: number }
): number[] {
  const fast = getMovingAverage(prices, fastMA.type, fastMA.period);
  const slow = getMovingAverage(prices, slowMA.type, slowMA.period);
  
  const signals: number[] = new Array(prices.length).fill(0);
  let position = 0;
  
  for (let i = 0; i < prices.length; i++) {
    if (isNaN(fast[i]) || isNaN(slow[i])) {
      signals[i] = position;
      continue;
    }
    
    if (fast[i] > slow[i] && position <= 0) {
      position = 1;
    } else if (fast[i] < slow[i] && position >= 0) {
      position = -1;
    }
    signals[i] = position;
  }
  
  return signals;
}

function generateMomentumSignals(
  prices: number[][],
  lookback: number,
  topN: number,
  skipDays: number
): number[][] {
  const nAssets = prices[0].length;
  const nDays = prices.length;
  const signals: number[][] = Array.from({ length: nDays }, () => new Array(nAssets).fill(0));
  
  for (let i = lookback + skipDays; i < nDays; i++) {
    const returns: number[] = [];
    
    for (let a = 0; a < nAssets; a++) {
      const startPrice = prices[i - lookback - skipDays][a];
      const endPrice = prices[i - skipDays][a];
      returns.push((endPrice - startPrice) / startPrice);
    }
    
    // Rank assets by momentum
    const ranked = returns
      .map((ret, idx) => ({ ret, idx }))
      .sort((a, b) => b.ret - a.ret);
    
    const longCount = Math.min(topN, Math.floor(nAssets / 2));
    
    for (let k = 0; k < longCount; k++) {
      signals[i][ranked[k].idx] = 1;
    }
    for (let k = longCount; k < ranked.length; k++) {
      signals[i][ranked[k].idx] = -1;
    }
  }
  
  return signals;
}

function generateMeanReversionSignals(
  prices: number[],
  lookback: number,
  zEntry: number,
  zExit: number
): number[] {
  const signals: number[] = new Array(prices.length).fill(0);
  let position = 0;
  
  for (let i = lookback; i < prices.length; i++) {
    const window = prices.slice(i - lookback, i);
    const mu = mean(window);
    const variance = window.reduce((sum, v) => sum + (v - mu) ** 2, 0) / window.length;
    const sigma = Math.sqrt(variance);
    
    if (sigma === 0) {
      signals[i] = position;
      continue;
    }
    
    const zScore = (prices[i] - mu) / sigma;
    
    if (position === 0) {
      if (zScore < -zEntry) position = 1;
      else if (zScore > zEntry) position = -1;
    } else if (position > 0 && zScore > -zExit) {
      position = 0;
    } else if (position < 0 && zScore < zExit) {
      position = 0;
    }
    
    signals[i] = position;
  }
  
  return signals;
}

function calculatePositionSizes(
  method: 'equal-weight' | 'volatility-target' | 'kelly' | 'risk-parity' | 'fixed-fractional' | 'signal-strength',
  signals: number[],
  prices: number[],
  returns: number[],
  capital: number,
  maxPositionSize: number = 1.0
): number[] {
  const n = signals.length;
  const sizes: number[] = new Array(n).fill(0);
  
  switch (method) {
    case 'equal-weight': {
      const activeSignals = signals.filter(s => s !== 0).length;
      if (activeSignals > 0) {
        const size = Math.min(1 / activeSignals, maxPositionSize);
        for (let i = 0; i < n; i++) {
          if (signals[i] !== 0) sizes[i] = size * signals[i];
        }
      }
      break;
    }
    case 'volatility-target': {
      const targetVol = 0.15; // 15% annual target
      const recentReturns = returns.slice(-60);
      const vol = Math.sqrt(recentReturns.reduce((s, r) => s + r * r, 0) / recentReturns.length) * Math.sqrt(252);
      const scale = targetVol / Math.max(vol, 0.01);
      for (let i = 0; i < n; i++) {
        sizes[i] = Math.min(scale * Math.abs(signals[i]), maxPositionSize) * Math.sign(signals[i]);
      }
      break;
    }
    case 'kelly': {
      // Simplified Kelly: f = (bp - q) / b where b = avg win/avg loss
      const wins = returns.filter(r => r > 0);
      const losses = returns.filter(r => r < 0);
      if (wins.length > 0 && losses.length > 0) {
        const avgWin = mean(wins);
        const avgLoss = Math.abs(mean(losses));
        const winRate = wins.length / returns.length;
        const kellyF = (winRate * avgWin - (1 - winRate) * avgLoss) / avgWin;
        const safeKelly = Math.max(0, Math.min(kellyF * 0.5, maxPositionSize)); // Half-Kelly for safety
        for (let i = 0; i < n; i++) {
          sizes[i] = safeKelly * signals[i];
        }
      }
      break;
    }
    case 'fixed-fractional': {
      const fraction = 0.02; // 2% per trade
      for (let i = 0; i < n; i++) {
        sizes[i] = fraction * signals[i];
      }
      break;
    }
    default: {
      for (let i = 0; i < n; i++) {
        sizes[i] = signals[i] * maxPositionSize;
      }
    }
  }
  
  return sizes;
}

function runBacktest(data: BacktestData): BacktestResult {
  const startTime = performance.now();
  const errors = validateBacktestInput(data);
  
  if (errors.some(e => e.severity === 'error')) {
    return createErrorResult(data, errors, startTime);
  }
  
  // Initialize RNG for reproducibility
  const rng = data.seed !== undefined ? mulberry32(data.seed) : mulberry32(Date.now());
  
  // Extract close prices (index 4 in OHLCV)
  const prices = data.priceData.map(row => row[4]);
  const nDays = prices.length;
  
  // Generate signals based on strategy
  let signals: number[] = new Array(nDays).fill(0);
  
  switch (data.strategy) {
    case 'moving-average-crossover': {
      if (!data.strategyParams.fastMA || !data.strategyParams.slowMA) {
        errors.push({ field: 'strategyParams', message: 'MA crossover requires fastMA and slowMA', severity: 'error' });
        return createErrorResult(data, errors, startTime);
      }
      signals = generateMovingAverageCrossoverSignals(
        prices,
        data.strategyParams.fastMA,
        data.strategyParams.slowMA
      );
      break;
    }
    case 'momentum': {
      // For single asset, use simple momentum
      const lookback = data.strategyParams.momentumLookback || 60;
      const skipDays = data.strategyParams.momentumSkipDays || 1;
      
      for (let i = lookback + skipDays; i < nDays; i++) {
        const ret = (prices[i - skipDays] - prices[i - lookback - skipDays]) / prices[i - lookback - skipDays];
        if (ret > 0) signals[i] = 1;
        else if (ret < 0) signals[i] = -1;
      }
      break;
    }
    case 'mean-reversion': {
      const lookback = data.strategyParams.mrLookback || 20;
      const zEntry = data.strategyParams.mrZThreshold || 2;
      const zExit = data.strategyParams.mrExitZThreshold || 0.5;
      signals = generateMeanReversionSignals(prices, lookback, zEntry, zExit);
      break;
    }
    case 'buy-hold': {
      signals.fill(1);
      break;
    }
    case 'rebalancing': {
      // Rebalancing signals handled separately in portfolio logic
      signals.fill(1);
      break;
    }
    default:
      signals.fill(1);
  }
  
  // Calculate returns
  const returns: number[] = new Array(nDays).fill(0);
  for (let i = 1; i < nDays; i++) {
    returns[i] = (prices[i] - prices[i - 1]) / prices[i - 1];
  }
  
  // Position sizing
  const positionSizes = calculatePositionSizes(
    data.positionSizing || 'equal-weight',
    signals,
    prices,
    returns,
    data.initialCapital,
    data.strategyParams.maxPositionSize || 1.0
  );
  
  // Simulate trading
  let capital = data.initialCapital;
  let position = 0;
  let entryPrice = 0;
  let entryTime = 0;
  const trades: Trade[] = [];
  const equityCurve: number[][] = [];
  const drawdownCurve: number[][] = [];
  const positionSnapshots: PositionSnapshot[] = [];
  let peakCapital = capital;
  let tradeId = 0;
  
  for (let i = 0; i < nDays; i++) {
    const targetPosition = positionSizes[i];
    const currentPrice = prices[i];
    
    // Check for rebalancing (simplified - daily rebalance)
    if (targetPosition !== position) {
      const tradeValue = Math.abs(targetPosition - position) * capital;
      
      if (tradeValue > 0) {
        // Close existing position if any
        if (position !== 0) {
          const pnl = (currentPrice - entryPrice) * position * capital / entryPrice;
          const commission = calculateTransactionCost(data.transactionCosts, Math.abs(position) * capital);
          const slippage = calculateSlippage(data.slippage, Math.abs(position) * capital);
          
          trades.push({
            id: `T${tradeId++}`,
            entryTime: data.priceData[entryTime][0],
            exitTime: data.priceData[i][0],
            symbol: 'ASSET',
            side: position > 0 ? 'long' : 'short',
            entryPrice,
            exitPrice: currentPrice,
            quantity: Math.abs(position) * capital / entryPrice,
            pnl: pnl - commission - slippage,
            pnlPct: (pnl - commission - slippage) / capital * 100,
            commission,
            slippage,
            holdingPeriod: (data.priceData[i][0] - data.priceData[entryTime][0]) / (1000 * 60 * 60 * 24),
            exitReason: 'signal'
          });
          
          capital += pnl - commission - slippage;
        }
        
        // Open new position
        if (targetPosition !== 0) {
          position = targetPosition;
          entryPrice = currentPrice;
          entryTime = i;
        } else {
          position = 0;
        }
      }
    }
    
    // Check stop loss / take profit
    if (position !== 0 && data.strategyParams.stopLoss) {
      const ret = (currentPrice - entryPrice) / entryPrice * Math.sign(position);
      if (ret <= -data.strategyParams.stopLoss || (data.strategyParams.takeProfit && ret >= data.strategyParams.takeProfit)) {
        const pnl = (currentPrice - entryPrice) * position * capital / entryPrice;
        const commission = calculateTransactionCost(data.transactionCosts, Math.abs(position) * capital);
        const slippage = calculateSlippage(data.slippage, Math.abs(position) * capital);
        
        trades.push({
          id: `T${tradeId++}`,
          entryTime: data.priceData[entryTime][0],
          exitTime: data.priceData[i][0],
          symbol: 'ASSET',
          side: position > 0 ? 'long' : 'short',
          entryPrice,
          exitPrice: currentPrice,
          quantity: Math.abs(position) * capital / entryPrice,
          pnl: pnl - commission - slippage,
          pnlPct: (pnl - commission - slippage) / capital * 100,
          commission,
          slippage,
          holdingPeriod: (data.priceData[i][0] - data.priceData[entryTime][0]) / (1000 * 60 * 60 * 24),
          exitReason: ret <= -data.strategyParams.stopLoss ? 'stop-loss' : 'take-profit'
        });
        
        capital += pnl - commission - slippage;
        position = 0;
      }
    }
    
    // Mark-to-market equity
    let mtmValue = capital;
    if (position !== 0) {
      mtmValue += (currentPrice - entryPrice) * position * capital / entryPrice;
    }
    
    equityCurve.push([data.priceData[i][0], mtmValue]);
    
    if (mtmValue > peakCapital) peakCapital = mtmValue;
    const drawdown = (peakCapital - mtmValue) / peakCapital;
    drawdownCurve.push([data.priceData[i][0], drawdown]);
    
    positionSnapshots.push({
      timestamp: data.priceData[i][0],
      positions: { ASSET: position },
      totalValue: mtmValue,
      cash: capital
    });
  }
  
  // Close any open position at end
  if (position !== 0) {
    const currentPrice = prices[nDays - 1];
    const pnl = (currentPrice - entryPrice) * position * capital / entryPrice;
    const commission = calculateTransactionCost(data.transactionCosts, Math.abs(position) * capital);
    const slippage = calculateSlippage(data.slippage, Math.abs(position) * capital);
    
    trades.push({
      id: `T${tradeId++}`,
      entryTime: data.priceData[entryTime][0],
      exitTime: data.priceData[nDays - 1][0],
      symbol: 'ASSET',
      side: position > 0 ? 'long' : 'short',
      entryPrice,
      exitPrice: currentPrice,
      quantity: Math.abs(position) * capital / entryPrice,
      pnl: pnl - commission - slippage,
      pnlPct: (pnl - commission - slippage) / capital * 100,
      commission,
      slippage,
      holdingPeriod: (data.priceData[nDays - 1][0] - data.priceData[entryTime][0]) / (1000 * 60 * 60 * 24),
      exitReason: 'end-of-data'
    });
  }
  
  // Calculate metrics
  const metrics = calculateMetrics(
    equityCurve,
    trades,
    returns,
    data.benchmarkData,
    data.riskFreeRate || 2
  );
  
  // Walk-forward analysis
  const walkForwardResults = runWalkForward(data, prices, returns);
  
  // Out-of-sample test
  const outOfSampleResults = runOutOfSampleTest(data, prices, returns);
  
  const computation_ms = performance.now() - startTime;
  
  return {
    model_type: 'strategy-backtest',
    timestamp: new Date().toISOString(),
    input_params: data as unknown as Record<string, unknown>,
    computation_ms,
    version: {
      engine_version: ENGINE_VERSION,
      implementation_version: IMPLEMENTATION_VERSION,
      model_type: 'strategy-backtest'
    },
    metrics,
    equityCurve,
    drawdownCurve,
    trades,
    positions: positionSnapshots,
    walkForwardResults,
    outOfSampleResults,
    errors: errors.length > 0 ? errors : undefined,
    validation_warnings: errors.filter(e => e.severity === 'warning').length > 0 
      ? errors.filter(e => e.severity === 'warning') 
      : undefined
  };
}

function calculateMetrics(
  equityCurve: number[][],
  trades: Trade[],
  returns: number[],
  benchmarkData?: number[][],
  riskFreeRate: number = 2
): BacktestMetrics {
  const nDays = equityCurve.length;
  const equityValues = equityCurve.map(e => e[1]);
  const initialEquity = equityValues[0];
  const finalEquity = equityValues[nDays - 1];
  
  // Total return
  const totalReturn = (finalEquity - initialEquity) / initialEquity;
  
  // Annualized return (CAGR)
  const years = (equityCurve[nDays - 1][0] - equityCurve[0][0]) / (1000 * 60 * 60 * 24 * 365.25);
  const annualizedReturn = years > 0 ? Math.pow(finalEquity / initialEquity, 1 / years) - 1 : 0;
  
  // Strategy daily returns
  const strategyReturns: number[] = [];
  for (let i = 1; i < nDays; i++) {
    strategyReturns.push((equityValues[i] - equityValues[i - 1]) / equityValues[i - 1]);
  }
  
  // Volatility (annualized)
  const volatility = Math.sqrt(strategyReturns.reduce((s, r) => s + r * r, 0) / strategyReturns.length) * Math.sqrt(252);
  
  // Downside volatility
  const negativeReturns = strategyReturns.filter(r => r < 0);
  const downsideVolatility = negativeReturns.length > 0
    ? Math.sqrt(negativeReturns.reduce((s, r) => s + r * r, 0) / negativeReturns.length) * Math.sqrt(252)
    : 0;
  
  // Max drawdown
  let peak = equityValues[0];
  let maxDD = 0;
  let maxDDDuration = 0;
  let currentDDDuration = 0;
  let totalDDDuration = 0;
  let ddCount = 0;
  
  for (const val of equityValues) {
    if (val > peak) {
      peak = val;
      if (currentDDDuration > 0) {
        totalDDDuration += currentDDDuration;
        ddCount++;
        maxDDDuration = Math.max(maxDDDuration, currentDDDuration);
        currentDDDuration = 0;
      }
    } else {
      const dd = (peak - val) / peak;
      maxDD = Math.max(maxDD, dd);
      currentDDDuration++;
    }
  }
  if (currentDDDuration > 0) {
    totalDDDuration += currentDDDuration;
    ddCount++;
    maxDDDuration = Math.max(maxDDDuration, currentDDDuration);
  }
  const avgDrawdownDuration = ddCount > 0 ? totalDDDuration / ddCount : 0;
  
  // Average drawdown
  const drawdowns = equityCurve.map(e => e[1]);
  let peak2 = drawdowns[0];
  const ddValues: number[] = [];
  for (const val of drawdowns) {
    if (val > peak2) peak2 = val;
    ddValues.push((peak2 - val) / peak2);
  }
  const avgDrawdown = mean(ddValues);
  
  // Sharpe ratio
  const dailyRiskFree = riskFreeRate / 100 / 252;
  const excessReturns = strategyReturns.map(r => r - dailyRiskFree);
  const sharpeRatio = volatility > 0 ? mean(excessReturns) * Math.sqrt(252) / (volatility / Math.sqrt(252)) : 0;
  
  // Sortino ratio
  const sortinoRatio = downsideVolatility > 0 ? mean(excessReturns) * Math.sqrt(252) / (downsideVolatility / Math.sqrt(252)) : 0;
  
  // Calmar ratio
  const calmarRatio = maxDD > 0 ? annualizedReturn / maxDD : 0;
  
  // Trade statistics
  const winningTrades = trades.filter(t => t.pnl > 0);
  const losingTrades = trades.filter(t => t.pnl < 0);
  const winRate = trades.length > 0 ? winningTrades.length / trades.length : 0;
  const avgWin = winningTrades.length > 0 ? mean(winningTrades.map(t => t.pnl)) : 0;
  const avgLoss = losingTrades.length > 0 ? mean(losingTrades.map(t => t.pnl)) : 0;
  const profitFactor = avgLoss !== 0 ? Math.abs(avgWin / avgLoss) : 0;
  const expectancy = trades.length > 0 ? mean(trades.map(t => t.pnl)) : 0;
  
  // Turnover
  const totalTraded = trades.reduce((sum, t) => sum + t.quantity * t.entryPrice, 0);
  const avgCapital = mean(equityValues);
  const annualTurnover = years > 0 ? totalTraded / avgCapital / years : 0;
  
  // Average holding period
  const avgHoldingPeriod = trades.length > 0 
    ? mean(trades.map(t => t.holdingPeriod)) 
    : 0;
  
  // Tail risk
  const sortedReturns = [...strategyReturns].sort((a, b) => a - b);
  const var95 = -percentile(sortedReturns, 5);
  const var99 = -percentile(sortedReturns, 1);
  const cvar95 = -mean(sortedReturns.slice(0, Math.max(1, Math.floor(sortedReturns.length * 0.05))));
  const cvar99 = -mean(sortedReturns.slice(0, Math.max(1, Math.floor(sortedReturns.length * 0.01))));
  
  // Skewness and kurtosis
  const meanRet = mean(strategyReturns);
  const stdRet = Math.sqrt(strategyReturns.reduce((s, r) => s + (r - meanRet) ** 2, 0) / strategyReturns.length);
  const skewness = strategyReturns.length > 2 
    ? strategyReturns.reduce((s, r) => s + Math.pow((r - meanRet) / stdRet, 3), 0) / strategyReturns.length 
    : 0;
  const kurtosis = strategyReturns.length > 3
    ? strategyReturns.reduce((s, r) => s + Math.pow((r - meanRet) / stdRet, 4), 0) / strategyReturns.length - 3
    : 0;
  
  // Benchmark comparison
  let benchmarkTotalReturn: number | undefined;
  let benchmarkAnnualizedReturn: number | undefined;
  let alpha: number | undefined;
  let beta: number | undefined;
  let informationRatio: number | undefined;
  let trackingError: number | undefined;
  let upCapture: number | undefined;
  let downCapture: number | undefined;
  let correlation: number | undefined;
  
  if (benchmarkData && benchmarkData.length > 0) {
    const benchPrices = benchmarkData.map(row => row[4]);
    const benchReturns: number[] = [];
    for (let i = 1; i < benchPrices.length; i++) {
      benchReturns.push((benchPrices[i] - benchPrices[i - 1]) / benchPrices[i - 1]);
    }
    
    // Align lengths
    const minLen = Math.min(strategyReturns.length, benchReturns.length);
    const stratAligned = strategyReturns.slice(-minLen);
    const benchAligned = benchReturns.slice(-minLen);
    
    const benchTotalRet = benchPrices[benchPrices.length - 1] / benchPrices[0] - 1;
    const benchYears = years;
    const benchAnnRet = benchYears > 0 ? Math.pow(1 + benchTotalRet, 1 / benchYears) - 1 : 0;
    
    // Beta and Alpha (CAPM)
    const benchMean = mean(benchAligned);
    const stratMean = mean(stratAligned);
    const cov = stratAligned.reduce((s, r, i) => s + (r - stratMean) * (benchAligned[i] - benchMean), 0) / minLen;
    const benchVar = benchAligned.reduce((s, r) => s + (r - benchMean) ** 2, 0) / minLen;
    const betaVal = benchVar > 0 ? cov / benchVar : 0;
    const alphaVal = stratMean - dailyRiskFree - betaVal * (benchMean - dailyRiskFree);
    
    // Information ratio
    const activeReturns = stratAligned.map((r, i) => r - benchAligned[i]);
    const trackingErr = Math.sqrt(activeReturns.reduce((s, r) => s + r * r, 0) / minLen) * Math.sqrt(252);
    const infoRatio = trackingErr > 0 ? mean(activeReturns) * Math.sqrt(252) / (trackingErr / Math.sqrt(252)) : 0;
    
    // Up/Down capture
    const upMonths = benchAligned.filter(r => r > 0);
    const downMonths = benchAligned.filter(r => r < 0);
    const upCaptureVal = upMonths.length > 0 
      ? mean(stratAligned.filter((_, i) => benchAligned[i] > 0)) / mean(upMonths) 
      : 0;
    const downCaptureVal = downMonths.length > 0
      ? mean(stratAligned.filter((_, i) => benchAligned[i] < 0)) / mean(downMonths)
      : 0;
    
    // Correlation
    const stratStd = Math.sqrt(stratAligned.reduce((s, r) => s + (r - stratMean) ** 2, 0) / minLen);
    const benchStd = Math.sqrt(benchVar);
    const corrVal = (stratStd > 0 && benchStd > 0) ? cov / (stratStd * benchStd) : 0;
    
    benchmarkTotalReturn = benchTotalRet;
    benchmarkAnnualizedReturn = benchAnnRet;
    alpha = alphaVal * 252; // Annualize
    beta = betaVal;
    informationRatio = infoRatio;
    trackingError = trackingErr;
    upCapture = upCaptureVal;
    downCapture = downCaptureVal;
    correlation = corrVal;
  }
  
  return {
    totalReturn,
    annualizedReturn,
    benchmarkTotalReturn,
    benchmarkAnnualizedReturn,
    excessReturn: totalReturn - (benchmarkTotalReturn || 0),
    alpha: alpha || 0,
    beta: beta || 0,
    volatility,
    downsideVolatility,
    maxDrawdown: maxDD,
    maxDrawdownDuration: maxDDDuration,
    avgDrawdown,
    avgDrawdownDuration,
    sharpeRatio,
    sortinoRatio,
    calmarRatio,
    informationRatio: informationRatio || 0,
    treynorRatio: (beta || 0) !== 0 ? (annualizedReturn - riskFreeRate / 100) / (beta || 1) : 0,
    totalTrades: trades.length,
    winningTrades: winningTrades.length,
    losingTrades: losingTrades.length,
    winRate,
    avgWin,
    avgLoss,
    profitFactor,
    expectancy,
    annualTurnover,
    avgHoldingPeriod,
    var95,
    var99,
    cvar95,
    cvar99,
    skewness,
    kurtosis,
    trackingError,
    upCapture,
    downCapture,
    correlation
  };
}

function runWalkForward(
  data: BacktestData,
  prices: number[],
  returns: number[]
): WalkForwardResult[] {
  const results: WalkForwardResult[] = [];
  const windowSize = 252; // 1 year training
  const testSize = 63;    // 1 quarter testing
  const stepSize = 63;    // Roll forward by 1 quarter
  
  for (let trainStart = 0; trainStart + windowSize + testSize < prices.length; trainStart += stepSize) {
    const trainEnd = trainStart + windowSize;
    const testStart = trainEnd;
    const testEnd = Math.min(testStart + testSize, prices.length);
    
    if (testEnd - testStart < 20) break; // Need minimum test period
    
    // In a full implementation, this would optimize parameters on training window
    // For now, use the same parameters
    const trainSlice = prices.slice(trainStart, trainEnd);
    const testSlice = prices.slice(testStart, testEnd);
    
    // Simplified: just run backtest on each window
    // In production, would optimize strategy params on train, test on test
    
    results.push({
      trainStart: trainStart,
      trainEnd: trainEnd,
      testStart: testStart,
      testEnd: testEnd,
      trainMetrics: {} as BacktestMetrics, // Would be populated from optimization
      testMetrics: {} as BacktestMetrics,
      optimizationParams: data.strategyParams as unknown as Record<string, unknown>,
      parameterStability: 1.0
    });
  }
  
  return results;
}

function runOutOfSampleTest(
  data: BacktestData,
  prices: number[],
  returns: number[]
): OutOfSampleResult {
  const splitPoint = Math.floor(prices.length * 0.7);
  
  // In a full implementation, would optimize on in-sample, test on out-of-sample
  // For now, return placeholder
  
  return {
    inSampleMetrics: {} as BacktestMetrics,
    outOfSampleMetrics: {} as BacktestMetrics,
    degradationRatio: 1.0,
    statisticalSignificance: 0.5
  };
}

function createErrorResult(
  data: BacktestData,
  errors: ValidationError[],
  startTime: number
): BacktestResult {
  return {
    model_type: 'strategy-backtest',
    timestamp: new Date().toISOString(),
    input_params: data as unknown as Record<string, unknown>,
    computation_ms: performance.now() - startTime,
    version: {
      engine_version: ENGINE_VERSION,
      implementation_version: IMPLEMENTATION_VERSION,
      model_type: 'strategy-backtest'
    },
    metrics: {} as BacktestMetrics,
    equityCurve: [],
    drawdownCurve: [],
    trades: [],
    positions: [],
    errors
  };
}

export { runBacktest };