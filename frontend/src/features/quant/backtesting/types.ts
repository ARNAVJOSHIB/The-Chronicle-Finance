/**
 * Chronicle Finance — Strategy Backtesting Types
 * 
 * Comprehensive type definitions for historical simulation, strategy backtesting,
 * and performance analytics.
 */

export type BacktestStrategyType =
  | 'buy-hold'
  | 'moving-average-crossover'
  | 'momentum'
  | 'mean-reversion'
  | 'rebalancing'
  | 'custom';

export type MovingAverageType = 'SMA' | 'EMA' | 'WMA';

export interface BacktestData {
  /** Historical price data: [timestamp, open, high, low, close, volume] */
  priceData: number[][];
  /** Benchmark price data for comparison */
  benchmarkData?: number[][];
  /** Initial capital */
  initialCapital: number;
  /** Strategy type to backtest */
  strategy: BacktestStrategyType;
  /** Strategy-specific parameters */
  strategyParams: StrategyParameters;
  /** Transaction cost settings */
  transactionCosts: TransactionCostConfig;
  /** Slippage settings */
  slippage: SlippageConfig;
  /** Rebalancing frequency (for rebalancing strategy) */
  rebalanceFrequency?: RebalanceFrequency;
  /** Position sizing method */
  positionSizing?: PositionSizingMethod;
  /** Risk-free rate for Sharpe calculation (annual %) */
  riskFreeRate?: number;
  /** Random seed for reproducibility */
  seed?: number;
}

export interface StrategyParameters {
  // Moving Average Crossover
  fastMA?: { type: MovingAverageType; period: number };
  slowMA?: { type: MovingAverageType; period: number };
  
  // Momentum
  momentumLookback?: number;      // days
  momentumTopN?: number;          // number of top assets
  momentumSkipDays?: number;      // skip most recent days to avoid microstructure
  
  // Mean Reversion
  mrLookback?: number;            // lookback for mean/std
  mrZThreshold?: number;          // z-score entry threshold
  mrExitZThreshold?: number;      // z-score exit threshold
  
  // Rebalancing
  targetWeights?: number[];       // target portfolio weights
  rebalanceThreshold?: number;    // deviation threshold for rebalancing
  
  // General
  allowShort?: boolean;
  maxPositionSize?: number;       // max single position as fraction of portfolio
  stopLoss?: number;              // stop loss as fraction
  takeProfit?: number;            // take profit as fraction
}

export interface TransactionCostConfig {
  /** Commission per trade (basis points) */
  commissionBps: number;
  /** Minimum commission per trade */
  minCommission: number;
  /** Maximum commission per trade */
  maxCommission?: number;
}

export interface SlippageConfig {
  /** Slippage model: 'fixed', 'linear', 'sqrt' */
  model: 'fixed' | 'linear' | 'sqrt';
  /** Fixed slippage in basis points */
  fixedBps?: number;
  /** Linear slippage coefficient (bps per $1M traded) */
  linearCoeff?: number;
  /** Square-root slippage coefficient */
  sqrtCoeff?: number;
}

export type RebalanceFrequency = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annually';

export type PositionSizingMethod = 
  | 'equal-weight'
  | 'volatility-target'
  | 'kelly'
  | 'risk-parity'
  | 'fixed-fractional'
  | 'signal-strength';

export interface BacktestResult {
  model_type: 'strategy-backtest';
  timestamp: string;
  input_params: Record<string, unknown>;
  computation_ms?: number;
  version: {
    engine_version: string;
    implementation_version: string;
    model_type: string;
  };
  
  // Performance Metrics
  metrics: BacktestMetrics;
  
  // Time series
  equityCurve: number[][];
  drawdownCurve: number[][];
  benchmarkCurve?: number[][];
  
  // Trade log
  trades: Trade[];
  
  // Position history
  positions: PositionSnapshot[];
  
  // Rolling metrics
  rollingMetrics?: RollingMetrics;
  
  // Walk-forward analysis
  walkForwardResults?: WalkForwardResult[];
  
  // Out-of-sample results
  outOfSampleResults?: OutOfSampleResult;
  
  errors?: ValidationError[];
  validation_warnings?: ValidationError[];
}

export interface BacktestMetrics {
  // Return metrics
  totalReturn: number;
  annualizedReturn: number;        // CAGR
  benchmarkTotalReturn?: number;
  benchmarkAnnualizedReturn?: number;
  excessReturn: number;
  alpha: number;                   // Jensen's alpha
  beta: number;
  
  // Risk metrics
  volatility: number;              // Annualized
  downsideVolatility: number;      // Annualized semi-deviation
  maxDrawdown: number;
  maxDrawdownDuration: number;     // Days
  avgDrawdown: number;
  avgDrawdownDuration: number;
  
  // Risk-adjusted returns
  sharpeRatio: number;
  sortinoRatio: number;
  calmarRatio: number;
  informationRatio: number;        // vs benchmark
  treynorRatio: number;
  
  // Trade statistics
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
  profitFactor: number;
  expectancy: number;
  
  // Turnover
  annualTurnover: number;
  avgHoldingPeriod: number;        // Days
  
  // Tail risk
  var95: number;                   // 95% VaR (daily)
  var99: number;                   // 99% VaR (daily)
  cvar95: number;                  // 95% CVaR (daily)
  cvar99: number;                  // 99% CVaR (daily)
  skewness: number;
  kurtosis: number;
  
  // Benchmark relative
  trackingError?: number;
  upCapture?: number;
  downCapture?: number;
  correlation?: number;
}

export interface Trade {
  id: string;
  entryTime: number;           // timestamp
  exitTime: number;            // timestamp
  symbol: string;
  side: 'long' | 'short';
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  pnl: number;
  pnlPct: number;
  commission: number;
  slippage: number;
  holdingPeriod: number;       // Days
  exitReason: 'signal' | 'stop-loss' | 'take-profit' | 'end-of-data';
}

export interface PositionSnapshot {
  timestamp: number;
  positions: Record<string, number>;  // symbol -> weight
  totalValue: number;
  cash: number;
}

export interface RollingMetrics {
  windowDays: number;
  sharpe: number[][];
  sortino: number[][];
  maxDrawdown: number[][];
  volatility: number[][];
  beta: number[][];
  alpha: number[][];
}

export interface WalkForwardResult {
  trainStart: number;
  trainEnd: number;
  testStart: number;
  testEnd: number;
  trainMetrics: BacktestMetrics;
  testMetrics: BacktestMetrics;
  optimizationParams: Record<string, unknown>;
  parameterStability: number;      // Correlation of params across windows
}

export interface OutOfSampleResult {
  inSampleMetrics: BacktestMetrics;
  outOfSampleMetrics: BacktestMetrics;
  degradationRatio: number;        // OOS Sharpe / IS Sharpe
  statisticalSignificance: number; // p-value for performance difference
}

export interface ValidationError {
  field: string;
  message: string;
  severity: 'error' | 'warning';
}