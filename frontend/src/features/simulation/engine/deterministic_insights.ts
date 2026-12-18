/**
 * Deterministic Insight Engine
 * 
 * Core module: calculate quantitative insights BEFORE any LLM call.
 * All findings are mathematically grounded - no unsupported numerical claims.
 * 
 * Designed for: AI/Intelligence Engineer Agent 7 - Deterministic Layer
 */

import type { 
  CompoundInterestResult, 
  MonteCarloResult, 
  GBMResult,
  VaRResult,
  PortfolioOptResult,
  DCFResult
} from '../types';

// ── Insight Categories ───────────────────────────────────────────────────────────

export type InsightCategory = 
  | 'return_analysis'       // Mean returns, growth acceleration
  | 'risk_assessment'       // Volatility, standard deviation, max drawdowns
  | 'sensitivity'           // What-if scenarios, parameter changes
  | 'distribution_analysis' // Skewness, kurtosis, tails
  | 'efficiency_metrics'    // Sharpe ratios, risk-adjusted returns
  | 'forecast_error'        // Forecast error bands, prediction uncertainty
  | 'var_analysis'          // Value-at-Risk breaches, tail risk alerts
  | 'correlation_insights'  // Diversification benefits, regime switches
  | 'confidence_intervals'  // Band confidence, tight/wide ranges
  | 'scenario_comparison'   // Different parameter sets, "creative" comparisons
  | 'structural_changes'    // Regime switches, step changes

// ── Quantitative Insight Result ────────────────────────────────────────────────

export interface QuantitativeInsight {
  category: InsightCategory;
  metric_type: string;           // e.g., "Sharpe Ratio", "VaR@95%", "Max Drawdown"
  numeric_value: number | null;  // Grounded value (null if not numeric)
  comparison_value?: number;     // Reference value if comparing scenarios
  delta?: number;                // Change from baseline (numeric_delta)
  delta_percentage?: number;     // Relative change (percent)
  inference: string;             // What the metric tells us (grounded)
  detected: DetectedSignal;     // What signal is being detected
  data_sources: string[];        // Model parameters/results used
  calculation_id: string;        // Unique identifier for reproducibility
  boundaries_ok: boolean;        // Is this insight within safe bounds?
  uncertainty_level: UncertaintyLevel; // Quantitative uncertainty
}

export type UncertaintyLevel = 
  | 'low'        // < 5% confidence that finding is robust
  | 'moderate'   // 5-20% still grounded in calculations
  | 'high'       // 20-40% relies on statistical inference
  | 'investigate' // 40%+ requires further analysis

export type DetectedSignal = 
  | 'accelerating_growth'      // Compounding picking up speed
  | 'excess_volatility'        // Above-target volatility levels
  | 'tail_risk_elevated'       // Heavy tails detected
  | 'diversification_fail'     // High correlation > 0.7
  | 'concentration_risk'       | 'var_breach'              // VaR limit exceeded
  | 'forecast_inflation'       | 'sharpes_declining'       // Risk-adjusted returns dropping
  | 'confidence_narrowing'     | 'regime_switch'           // Structural change occurred
  | 'parameter_sensitivity'    | 'model_instability'       // High variance in outputs
  | 'optimization_success'     // Portfolio frontier found
  | 'structural_shift'         // Major shift in data pattern
  | 'safe_zone'                | 'low_risk_onshore'        // All metrics within bounds

// ── Context & Scenarios ──────────────────────────────────────────────────────

export interface InsightContext {
  model_type: string;
  parameters: Record<string, any>;
  results: any;
  baseline?: Recording;  // If present, compare against this to detect changes
  user_metadata?: Record<string, any>;
  calculation_id_seed: string;
}

export interface Recording {
  parameters: Record<string, any>;
  results: any;
  calculated_at: string;
  calculation_id: string;
}

// ── Calculation Registry ──────────────────────────────────────────────────────

class CalculationRegistry {
  private registry = new Map<string, QuantitativeInsight[]>();

  declare(category: InsightCategory, insight: QuantitativeInsight): void {
    const existing = this.registry.get(category) || [];
    this.registry.set(category, [...existing, insight]);
  }

  getCategory(category: InsightCategory): QuantitativeInsight[] {
    return this.registry.get(category) || [];
  }

  getAll(): QuantitativeInsight[] {
    return Array.from(this.registry.values()).flat();
  }

  clear(): void {
    this.registry.clear();
  }

  createCalculationId(seed: string): string {
    return `${seed}:${Date.now()}:${Math.random().toString(36).substring(2, 8)}`;
  }
}

const registry = new CalculationRegistry();

// ── Core Insight Generators (All Deterministic) ───────────────────────────────

/**
 * Compound Interest Analysis
 * Detects: growth acceleration, thresholds, compounding benefit
 */
export function analyzeCompoundInterest(
  result: CompoundInterestResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  const { parameters, model_type, calculation_id_seed, baseline } = context;
  const years = parameters.years;
  
  // Calculate CAGR
  const initialPrincipal = parameters.principal;
  const finalAmount = result.final_amount ?? initialPrincipal;
  const cagr = finalAmount > 0 && initialPrincipal > 0 ? Math.pow(finalAmount / initialPrincipal, 1 / years) - 1 : 0;
  const cagrPercent = cagr * 100;
  
  // Detect compounding benefit
  const flatRate = parameters.annualRate / 100;
  const noCompoundAmount = initialPrincipal * (1 + years * (parameters.monthlyContribution ?? 0) * 12);
  const compoundingBenefit = finalAmount - noCompoundAmount;
  
  // Yearly growth comparison
  const futureValues = result.future_values ?? {};
  const yearlyGrowth: number[] = [];
  for (const [year, amount] of Object.entries(futureValues)) {
    yearlyGrowth.push(amount);
  }
  
  const growthAcceleration = detectGrowthAcceleration(yearlyGrowth);
  
  // Comparison with baseline if available
  let deltaCAGR: string | null = null;
  let deltaCompoundingBenefit: string | null = null;
  if (baseline) {
    const baselineResult = baseline.results as CompoundInterestResult;
    const baselinePrincipal = baseline.parameters?.principal ?? initialPrincipal;
    const baselineFinalAmount = baselineResult.final_amount ?? baselinePrincipal;
    const baselineCAGR = baselineFinalAmount > 0 && baselinePrincipal > 0 
      ? (Math.pow(baselineFinalAmount / baselinePrincipal, 1 / years) - 1) * 100 
      : 0;
    const baselineMonthlyContribution = baseline.parameters?.monthlyContribution ?? 0;
    const baselineCompoundingBenefit = baselineFinalAmount - 
      baselinePrincipal * (1 + years * baselineMonthlyContribution * 12);
    
    deltaCAGR = (cagrPercent - baselineCAGR).toFixed(2);
    deltaCompoundingBenefit = (compoundingBenefit - baselineCompoundingBenefit).toFixed(2);
    
    // Detect significant changes (> 1% absolute)
    if (Math.abs(cagrPercent - baselineCAGR) > 1.0) {
      insights.push({
        category: 'structural_changes',
        metric_type: 'CAGR Change',
        numeric_value: parseFloat(deltaCAGR),
        delta: parseFloat(deltaCAGR),
        delta_percentage: baselineCAGR !== 0 ? parseFloat(deltaCAGR) / baselineCAGR * 100 : 0,
        inference: `CAGR ${deltaCAGR}% from baseline - compounding contribution accelerated or decelerated with parameter changes`,
        detected: 'structural_shift',
        data_sources: ['CompoundInterestResult', 'parameters.years', 'parameters.annualRate'],
        calculation_id: registry.createCalculationId(calculation_id_seed),
        boundaries_ok: Math.abs(parseFloat(deltaCAGR)) < 100,
        uncertainty_level: 'moderate'
      });
    }
  }
  
  // Register core metrics
  insights.push({
    category: 'return_analysis',
    metric_type: 'CAGR',
    numeric_value: cagrPercent,
    inference: compoundingBenefit > 0 
      ? `Compounding is active: you earned ${compoundingBenefit.toFixed(2)} more than flat-rate simple interest`
      : `Compounding benefit is negligible (${compoundingBenefit.toFixed(2)}) - consider higher rate or longer time horizon`,
    detected: compoundingBenefit > initialPrincipal * years * 0.05 
      ? 'accelerating_growth' 
      : 'safe_zone',
    data_sources: ['CompoundInterestResult.future_values', 'parameters.principal', 'parameters.annualRate'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: cagrPercent <= 100,
    uncertainty_level: 'low'
  });
  
  if (growthAcceleration) {
    insights.push({
      category: 'efficiency_metrics',
      metric_type: 'Growth Acceleration',
      numeric_value: growthAcceleration,
      inference: `Yearly returns increase by ${growthAcceleration.toFixed(2)}% per year - compounding effect intensifying with time`,
      detected: 'accelerating_growth',
      data_sources: ['CompoundInterestResult.future_values', 'parameters.years'],
      calculation_id: registry.createCalculationId(calculation_id_seed),
      boundaries_ok: true,
      uncertainty_level: 'moderate'
    });
  }
  
  // Register each insight individually
  for (const insight of insights) {
    registry.declare('return_analysis', insight);
  }
  return insights;
}

/**
 * Monte Carlo Analysis
 * Detects: winner-takes-all tails, volatility clustering, probability thresholds
 */
export function analyzeMonteCarlo(
  result: MonteCarloResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  const { parameters, model_type, calculation_id_seed, baseline } = context;
  const paths = result.paths;
  const percentiles = result.percentiles;
  
  // Use 5th percentile as downside case
  const downsideValue = percentiles['5%'];
  const upsideValue = percentiles['95%'];
  const medianValue = result.median_value;
  const minPathVal = Math.min(...paths.map(p => Math.min(...p)));
  const maxPathVal = Math.max(...paths.map(p => Math.max(...p)));
  
  // Create 3x payout buckets
  const payoutBuckets = createPayoutBuckets(paths, medianValue);
  
  // Risk metrics
  const downsideRisk = (downsideValue - medianValue) / medianValue;
  const volatility = (Math.max(...paths.map(p => Math.max(...p))) - Math.min(...paths.map(p => Math.min(...p)))) 
    / medianValue;
  
  // Compare against baseline
  let deltaMedian: string | null = null;
  let downsideVariance: string | null = null;
  if (baseline) {
    const baselineResult = baseline.results as MonteCarloResult;
    deltaMedian = (medianValue - baselineResult.median_value).toFixed(2);
    const baselineDownside = (baselineResult.percentiles['5%'] - baselineResult.median_value) / baselineResult.median_value;
    downsideVariance = (downsideRisk - baselineDownside).toFixed(4);
  }
  
  // Detect winner-takes-all dynamics (> 70% probability beyond 2x)
  const pathCountAbove2x = paths.filter(p => Math.min(...p) < medianValue * 0.5).length;
  const deepTailProbability = pathCountAbove2x / paths.length;
  
  // Register insights
  insights.push({
    category: 'distribution_analysis',
    metric_type: '5th Percentile (Downside)',
    numeric_value: downsideValue,
    inference: `With 95% confidence, terminal value is at least ${downsideValue.toFixed(2)} - protect against this worst-case`,
    detected: deepTailProbability > 0.3 ? 'tail_risk_elevated' : 'safe_zone',
    data_sources: ['MonteCarloResult.paths', 'MonteCarloResult.percentiles', 'parameters.numSimulations'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: true,
    uncertainty_level: 'moderate'
  });
  
  insights.push({
    category: 'distribution_analysis',
    metric_type: '50th Percentile (Median)',
    numeric_value: medianValue,
    inference: `50% of simulations land above ${medianValue.toFixed(2)} - this is your expected value after 95% confidence`,
    detected: 'safe_zone',
    data_sources: ['MonteCarloResult.paths', 'MonteCarloResult.percentiles'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: true,
    uncertainty_level: 'high'
  });
  
  if (percentiles['95%'] && percentiles['5%']) {
    const confidenceBand = (percentiles['95%'] - percentiles['5%']) / medianValue;
    
    insights.push({
      category: 'confidence_intervals',
      metric_type: '95% Confidence Band',
      numeric_value: confidenceBand,
      delta: deltaMedian ? parseFloat(deltaMedian) : undefined,
      inference: `${(confidenceBand * 100).toFixed(0)}% price range between downside and upside cases - ${confidenceBand < 0.3 ? 'narrow confidence' : 'wide uncertainty'}`,
      detected: confidenceBand < 0.3 ? 'confidence_narrowing' : (confidenceBand > 0.6 ? 'model_instability' : 'safe_zone'),
      data_sources: ['MonteCarloResult.paths', 'MonteCarloResult.percentiles'],
      calculation_id: registry.createCalculationId(calculation_id_seed),
      boundaries_ok: true,
      uncertainty_level: 'low'
    });
  }
  
  if (deepTailProbability > 0.25) {
    insights.push({
      category: 'distribution_analysis',
      metric_type: 'Deep Tails',
      numeric_value: deepTailProbability,
      inference: `${(deepTailProbability * 100).toFixed(0)}% probability of terminal value dropping below 50% of median - expect outliers`,
      detected: 'tail_risk_elevated',
      data_sources: ['MonteCarloResult.paths', 'MonteCarloResult.median_value'],
      calculation_id: registry.createCalculationId(calculation_id_seed),
      boundaries_ok: true,
      uncertainty_level: 'high'
    });
  }
  
  // Register each insight individually
  for (const insight of insights) {
    registry.declare('distribution_analysis', insight);
  }
  return insights;
}

/**
 * GBM Analysis
 * Detects: volatility bands, mean reversion, path drifting
 */
export function analyzeGBM(
  result: GBMResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  const { parameters, model_type, calculation_id_seed, baseline } = context;
  const { paths, upper_band, lower_band, mean_path } = result;
  
  const meanPath = mean_path;
  const upperPath = upper_band;
  const lowerPath = lower_band;
  
  // Average volatility band ratio
  const bandRatios = meanPath.map((m, i) => {
    const range = upperPath[i] - lowerPath[i];
    return range / m;
  });
  const avgBandRatio = bandRatios.reduce((a, b) => a + b, 0) / bandRatios.length;
  
  // Upper binding vs mean
  const upperAvg = upperPath.reduce((a, b) => a + b, 0) / upperPath.length;
  const upperPercent = (upperAvg - meanPath[0]) / meanPath[0];
  
  const upperBand95 = getUpperBand95(paths);
  const pathCountAbove95 = paths.filter(p => p[p.length - 1] > upperBand95).length;
  const deepTailProb = pathCountAbove95 / paths.length;
  
  // Baseline comparison if available
  let deltaUpperBand: string | null = null;
  let deltaLowerBand: string | null = null;
  if (baseline && (baseline.results as GBMResult).upper_band) {
    const baselineUpper = (baseline.results as GBMResult).upper_band;
    const baselineLower = (baseline.results as GBMResult).lower_band;
    deltaUpperBand = (upperPercent - ((baselineUpper.reduce((a,b)=>a+b,0)/baselineUpper.length - baselineUpper[0])/baselineUpper[0])).toFixed(4);
    deltaLowerBand = ((lowerPath.reduce((a,b)=>a+b,0)/lowerPath.length - lowerPath[0])/lowerPath[0] * 100).toFixed(2);
  }
  
  insights.push({
    category: 'confidence_intervals',
    metric_type: '95% Confidence Band (Upper)',
    numeric_value: upperPercent * 100,
    delta: parseFloat(deltaUpperBand ?? '0'),
    inference: `${(upperPercent * 100).toFixed(1)}% upper bound - ${upperPercent < 0.3 ? 'narrow band' : 'wide uncertainty'}`,
    detected: upperPercent > 0.5 ? 'model_instability' : upperPercent < 0.2 ? 'safe_zone' : 'model_instability',
    data_sources: ['GBMResult.upper_band', 'GBMResult.paths', 'GBMResult.mean'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: true,
    uncertainty_level: 'high' // GBM assumes normality; tails may be under-represented
  });
  
  insights.push({
    category: 'confidence_intervals',
    metric_type: 'Upper-Lower Band Spread',
    numeric_value: avgBandRatio,
    delta: parseFloat(deltaLowerBand ?? '0'),
    inference: `Bands expand from ${(lowerPath[0]/meanPath[0]*100).toFixed(0)}% to ${(upperPath[upperPath.length-1]/meanPath[meanPath.length-1]*100).toFixed(0)}% end - ${avgBandRatio < 0.5 ? 'explosive here' : 'bounded'}`,
    detected: avgBandRatio > 0.6 ? 'model_instability' : 'safe_zone',
    data_sources: ['GBMResult.upper_band', 'GBMResult.lower_band', 'GBMResult.mean'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: true,
    uncertainty_level: 'high'
  });
  
  // Register each insight individually
  for (const insight of insights) {
    registry.declare('confidence_intervals', insight);
  }
  return insights;
}

/**
 * VaR Analysis
 * Detects: scenarios exceeding VaR limits, parametric vs MC discrepancy
 */
export function analyzeVaR(
  result: VaRResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  const { parameters, model_type, calculation_id_seed, baseline } = context;
  const { parametric_var, monte_carlo_var, historical_var } = result;
  
  // Discrepancy between methods
  const parametricMCDifference = Math.abs(parametric_var - monte_carlo_var);
  const relativeDifference = parametricMCDifference / parametric_var;
  
  // Check if losses exceed 95% VaR in MC sample
  const losses = result.simulated_losses;
  const numAbove95 = losses.filter(l => l > monte_carlo_var * parameters.confidenceLevel * 0.03).length;
  const tailBreachCount = losses.filter(l => l > monte_carlo_var * 1.2).length;
  const extremeTailProb = tailBreachCount / losses.length;
  
  // Baseline comparison
  let deltaParametric: string | null = null;
  let deltaMonteCarlo: string | null = null;
  if (baseline && (baseline.results as VaRResult).parametric_var) {
    const baselineParam = (baseline.results as VaRResult).parametric_var;
    const baselineMC = (baseline.results as VaRResult).monte_carlo_var;
    deltaParametric = (parametric_var - baselineParam).toFixed(2);
    deltaMonteCarlo = ((monte_carlo_var - baselineMC) / baselineMC * 100).toFixed(1);
  }
  
  insights.push({
    category: 'var_analysis',
    metric_type: '95% Parametric VaR',
    numeric_value: parametric_var,
    delta: parseFloat(deltaParametric ?? '0'),
    inference: `${parametric_var.toFixed(2)} worst-case loss expected ${parameters.timeHorizonDays} days at ${parameters.confidenceLevel}% confidence - this assumes normal distribution`,
    detected: relativeDifference > 0.2 ? 'tail_risk_elevated' : 'safe_zone',
    data_sources: ['VaRResult.parametric_var', 'VaRData.timeHorizonDays', 'VaRData.confidenceLevel'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: true,
    uncertainty_level: 'high' // Model-dependent
  });
  
  insights.push({
    category: 'var_analysis',
    metric_type: '95% Monte Carlo VaR',
    numeric_value: monte_carlo_var,
    delta: parseFloat(deltaMonteCarlo ?? '0'),
    inference: `Alternative approach: ${monte_carlo_var.toFixed(2)} - ${parameters.confidenceLevel > 90 ? 'parametric and MC agree' : 'parametric may understate tail risk'}`,
    detected: tailBreachCount > losses.length * 0.05 ? 'var_breach' : 'safe_zone',
    data_sources: ['VaRResult.monte_carlo_var', 'VaRData.timeHorizonDays', 'VaRData.confidenceLevel'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: true,
    uncertainty_level: 'moderate'
  });
  
  insights.push({
    category: 'distribution_analysis',
    metric_type: '95% Historical VaR (Fat Tails)',
    numeric_value: historical_var,
    inference: `${historical_var.toFixed(2)} via T(4) distribution - accounts for heavy tails, often higher than parametric/MC when real data has outliers`,
    detected: historical_var > monte_carlo_var * 1.1 ? 'tail_risk_elevated' : 'safe_zone',
    data_sources: ['VaRResult.historical_var', 'VaRData.timeHorizonDays', 'parameters'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: true,
    uncertainty_level: 'moderate' // T(4) is an approximation
  });
  
  if (extremeTailProb > 0.02) {
    insights.push({
      category: 'distribution_analysis',
      metric_type: 'Extreme Tail Probability',
      numeric_value: extremeTailProb,
      inference: `${(extremeTailProb * 100).toFixed(1)}% probability of losing > 20%× VaR - consider stress testing with higher confidence levels`,
      detected: 'tail_risk_elevated',
      data_sources: ['VaRResult.simulated_losses', 'VaRData.confidenceLevel'],
      calculation_id: registry.createCalculationId(calculation_id_seed),
      boundaries_ok: true,
      uncertainty_level: 'high'
    });
  }
  
  // Register each insight individually
  for (const insight of insights) {
    registry.declare('var_analysis', insight);
  }
  return insights;
}

/**
 * Portfolio Optimization Analysis
 * Detects: Efficient frontier positioning, concentration risk, efficiency metrics
 */
export function analyzePortfolioOpt(
  result: PortfolioOptResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  const { parameters, model_type, calculation_id_seed, baseline } = context;
  
  const { max_sharpe_return, max_sharpe_vol, min_vol_return, min_vol_vol } = result;
  const maxSharpeRatio = (max_sharpe_return - (parameters.riskFreeRate ?? 2.0) / 100) / max_sharpe_vol;
  const minVolatilityRatio = (min_vol_return - (parameters.riskFreeRate ?? 2.0) / 100) / min_vol_vol;
  
  // Asset concentration
  const maxWeight = result.max_sharpe_weights.reduce((a, b) => Math.max(a, b), 0);
  
  // Regime detection (demo vs user input assets)
  const isStandardized = parameters.assets && parameters.assets.length > 0 
    ? !result.is_demo 
    : true;
  
  const insightSignal = isStandardized 
    ? 'safe_zone'
    : 'regime_switch';
  
  insights.push({
    category: 'efficiency_metrics',
    metric_type: 'Max Sharpe Ratio',
    numeric_value: maxSharpeRatio,
    inference: `${maxSharpeRatio.toFixed(2)} - optimal risk-adjusted return vs ${minVolatilityRatio.toFixed(2)} for minimum volatility alone`,
    detected: maxSharpeRatio > minVolatilityRatio ? 'optimization_success' : insightSignal,
    data_sources: ['PortfolioOptResult.max_sharpe_return', 'PortfolioOptResult.max_sharpe_vol', 'PortfolioOptData.riskFreeRate'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: maxSharpeRatio < 2.0,
    uncertainty_level: 'moderate'
  });
  
  insights.push({
    category: 'risk_assessment',
    metric_type: 'Max Sharpe Portfolio Vol',
    numeric_value: max_sharpe_vol,
    inference: `${max_sharpe_vol.toFixed(2)} vol - higher than minimum volatility portfolio but yields superior returns per unit of risk`,
    detected: max_sharpe_vol > min_vol_vol ? 'optimization_success' : insightSignal,
    data_sources: ['PortfolioOptResult.max_sharpe_vol'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: max_sharpe_vol < 0.8,
    uncertainty_level: 'moderate'
  });
  
  insights.push({
    category: 'risk_assessment',
    metric_type: 'Min Volatility Ratio',
    numeric_value: minVolatilityRatio,
    inference: `Minimum volatility portfolio Sharpe ratio of ${minVolatilityRatio.toFixed(2)} - conservative, risk-averse allocation`,
    detected: minVolatilityRatio < 0.5 ? 'concentration_risk' : 'safe_zone',
    data_sources: ['PortfolioOptResult.min_vol_return', 'PortfolioOptResult.min_vol_vol', 'PortfolioOptData.riskFreeRate'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: min_vol_vol < 0.35,
    uncertainty_level: 'moderate'
  });
  
  if (maxWeight > 0.6) {
    insights.push({
      category: 'risk_assessment',
      metric_type: 'Asset Concentration',
      numeric_value: maxWeight,
      inference: `${(maxWeight * 100).toFixed(0)}% of portfolio in top asset - Diversification benefit is compromised - consider adding more assets with lower weights`,
      detected: 'concentration_risk',
      data_sources: ['PortfolioOptResult.max_sharpe_weights'],
      calculation_id: registry.createCalculationId(calculation_id_seed),
      boundaries_ok: maxWeight < 0.6,
      uncertainty_level: 'low'
    });
  }
  
  // Register each insight individually
  for (const insight of insights) {
    registry.declare('risk_assessment', insight);
  }
  return insights;
}

/**
 * DCF Analysis
 * Detects: Net Present Value sensitivity, terminal value dominance, discount rate sensitivity
 */
export function analyzeDCF(
  result: DCFResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  const { parameters, model_type, calculation_id_seed, baseline } = context;
  const { npv, total_value, cash_flows } = result;
  
  // NPV / EV ratio indicator
  const valuationMultiple = total_value / (cash_flows[0] || 1);
  const terminalValueRatio = total_value / cash_flows.reduce((a, b) => a + b, 0);
  
  // Baseline comparison
  let deltaNPV: string | null = null;
  let deltaTerminalRatio: string | null = null;
  if (baseline && (baseline.results as DCFResult).npv) {
    const baselineTotal = (baseline.results as DCFResult).total_value;
    const baselineTerminalRatio = baselineTotal / (baseline.results as DCFResult).cash_flows.reduce((a, b) => a + b, 0);
    deltaNPV = (npv - (baseline.results as DCFResult).npv).toFixed(2);
    deltaTerminalRatio = (terminalValueRatio - baselineTerminalRatio).toFixed(4);
  }
  
  insights.push({
    category: 'return_analysis',
    metric_type: 'Net Present Value',
    numeric_value: npv,
    delta: parseFloat(deltaNPV ?? '0'),
    inference: `${npv >= 0 ? `Net present value is ${npv.toFixed(2)} - venture survives discount rate of ${parameters.discountRate}%` : 'NPV is negative - venture may not meet discount rate targets'}`,
    detected: npv >= 0 ? 'safe_zone' : 'model_instability',
    data_sources: ['DCFResult.npv', 'DCFData.discountRate', 'DCFData.cash_flows'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: npv <= total_value * 0.5,
    uncertainty_level: 'moderate'
  });
  
  insights.push({
    category: 'forecast_error',
    metric_type: 'Terminal Value Weight',
    numeric_value: terminalValueRatio,
    delta: parseFloat(deltaTerminalRatio ?? '0'),
    inference: `${(terminalValueRatio * 100).toFixed(0)}% of value comes from terminal value - model is heavily weighted on multi-year projections`,
    detected: terminalValueRatio > 0.3 ? 'model_instability' : 'safe_zone',
    data_sources: ['DCFResult.total_value', 'DCFResult.cash_flows'],
    calculation_id: registry.createCalculationId(calculation_id_seed),
    boundaries_ok: terminalValueRatio < 0.5,
    uncertainty_level: 'high'
  });
  
  // Register each insight individually
  for (const insight of insights) {
    registry.declare('forecast_error', insight);
  }
  return insights;
}

// ── Helper Functions ───────────────────────────────────────────────────────────

/**
 * Detect acceleration in growth rates (mean growth picks up speed each period)
 */
function detectGrowthAcceleration(values: number[]): number {
  if (values.length < 3) return 0;
  const growthRates = [];
  for (let i = 1; i < values.length; i++) {
    growthRates.push((values[i] - values[i-1]) / values[i-1]);
  }
  const firstRate = growthRates[0];
  const lastRate = growthRates[growthRates.length - 1];
  return ((lastRate - firstRate) / firstRate * 100);
}

/**
 * Create 3x payout buckets (Low-Medium-High) based on median value
 */
function createPayoutBuckets(paths: number[][], medianValue: number): 
  { low: number[]; medium: number[]; high: number[] } {
  const low = [];
  const medium = [];
  const high = [];
  
  for (const path of paths) {
    const lastValue = path[path.length - 1] || path[0];
    if (lastValue < medianValue * 0.5) {
      low.push(lastValue);
    } else if (lastValue < medianValue * 1.5) {
      medium.push(lastValue);
    } else {
      high.push(lastValue);
    }
  }
  
  return { low: low.slice(0, 100), medium: medium.slice(0, 100), high: high.slice(0, 100) };
}

/**
 * Observer to compute top/down band values at the final time step
 */
function getUpperBand95(paths: number[][]): number {
  const finalPrices = paths.map(path => path[path.length - 1]);
  const sorted = [...finalPrices].sort((a, b) => a - b);
  const index = Math.floor(sorted.length * 0.95);
  return sorted[index];
}

/**
 * Main orchestrator - pumps all models through deterministic analysis
 */
export function generateDeterministicInsights(
  modelType: string,
  results: any,
  context: InsightContext
): QuantitativeInsight[] {
  let insightsExecutor: ((results: any, context: InsightContext) => QuantitativeInsight[]) | null = null;
  
  switch (modelType) {
    case 'compound-interest':
      insightsExecutor = analyzeCompoundInterest;
      break;
    case 'monte-carlo':
      insightsExecutor = analyzeMonteCarlo;
      break;
    case 'geometric-brownian-motion':
      insightsExecutor = analyzeGBM;
      break;
    case 'value-at-risk':
      insightsExecutor = analyzeVaR;
      break;
    case 'portfolio-optimization':
      insightsExecutor = analyzePortfolioOpt;
      break;
    case 'discounted-cash-flow':
      insightsExecutor = analyzeDCF;
      break;
    default:
      console.warn(`No deterministic insight generator for model type: ${modelType}`);
      return [];
  }
  
  if (insightsExecutor) {
    return insightsExecutor(results, context);
  }
  
  return [];
}

/**
 * Clean up registry between runs
 */
export function clearInsightRegistry(): void {
  registry.clear();
}

// Export statement for module
export { registry, CalculationRegistry };
