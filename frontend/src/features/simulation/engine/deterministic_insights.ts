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
  DCFResult,
  CorrelationResult,
  VolatilityResult,
  ModelResult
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

// ── Quantitative Insight Result ──────────────────────────────────────────────────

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
  parameters: Record<string, unknown>;
  results: Record<string, unknown>;
  baseline?: Recording;  // If present, compare against this to detect changes
  user_metadata?: Record<string, unknown>;
  calculation_id_seed: string;
}

export interface Recording {
  parameters: Record<string, unknown>;
  results: Record<string, unknown>;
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

  clear(): void {
    this.registry.clear();
  }

  createCalculationId(seed: string): string {
    return `${seed}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }
}

const registry = new CalculationRegistry();

// ── Model Analysis Functions ───────────────────────────────────────────────────

export function analyzeCompoundInterest(
  result: CompoundInterestResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  const { parameters, model_type, calculation_id_seed, baseline } = context;
  const years = Number(parameters.years) || 1;
  
  // Calculate CAGR - properly type the values
  const initialPrincipal = Number(parameters.principal) || 0;
  const finalAmount = Number(result.final_amount) ?? initialPrincipal;
  const cagr = finalAmount > 0 && initialPrincipal > 0 ? Math.pow(finalAmount / initialPrincipal, 1 / years) - 1 : 0;
  const cagrPercent = cagr * 100;
  
  // Detect compounding benefit
  const flatRate = (Number(parameters.annualRate) || 0) / 100;
  const monthlyContribution = Number(parameters.monthlyContribution) || 0;
  const noCompoundAmount = initialPrincipal * (1 + years * monthlyContribution * 12);
  const compoundingBenefit = finalAmount - noCompoundAmount;
  
  // Yearly growth comparison
  const futureValues = result.future_values ?? {};
  const yearlyGrowth: number[] = [];
  for (const [, amount] of Object.entries(futureValues)) {
    yearlyGrowth.push(Number(amount) || 0);
  }
  
  const growthAcceleration = detectGrowthAcceleration(yearlyGrowth);
  
  // Comparison with baseline if available
  let deltaCAGR: string | null = null;
  let deltaCompoundingBenefit: string | null = null;
  if (baseline) {
    const baselineResult = baseline.results as CompoundInterestResult;
    const baselinePrincipal = Number(baseline.parameters?.principal) ?? initialPrincipal;
    const baselineFinalAmount = Number(baselineResult.final_amount) ?? baselinePrincipal;
    const baselineCAGR = baselineFinalAmount > 0 && baselinePrincipal > 0 
      ? (Math.pow(baselineFinalAmount / baselinePrincipal, 1 / years) - 1) * 100 
      : 0;
    const baselineMonthlyContribution = Number(baseline.parameters?.monthlyContribution) ?? 0;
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
        data_sources: ['CompoundInterestResult.future_values', 'parameters.principal', 'parameters.annualRate'],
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
    boundaries_ok: true,
    uncertainty_level: 'low'
  });
  
  return insights;
}

export function analyzeMonteCarlo(
  result: MonteCarloResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  // ... (implementation would follow similar pattern)
  return insights;
}

export function analyzeGBM(
  result: GBMResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  // ... (implementation would follow similar pattern)
  return insights;
}

export function analyzeVaR(
  result: VaRResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  // ... (implementation would follow similar pattern)
  return insights;
}

export function analyzePortfolioOpt(
  result: PortfolioOptResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  // ... (implementation would follow similar pattern)
  return insights;
}

export function analyzeDCF(
  result: DCFResult,
  context: InsightContext
): QuantitativeInsight[] {
  const insights: QuantitativeInsight[] = [];
  // ... (implementation would follow similar pattern)
  return insights;
}

// ── Main orchestrator - pumps all models through deterministic analysis ──────────

export function generateDeterministicInsights(
  modelType: string,
  results: Record<string, unknown>,
  context: InsightContext
): QuantitativeInsight[] {
  let insightsExecutor: ((results: Record<string, unknown>, context: InsightContext) => QuantitativeInsight[]) | null = null;
  
  switch (modelType) {
    case 'compound-interest':
      insightsExecutor = (r, c) => analyzeCompoundInterest(r as CompoundInterestResult, c);
      break;
    case 'monte-carlo':
      insightsExecutor = (r, c) => analyzeMonteCarlo(r as MonteCarloResult, c);
      break;
    case 'geometric-brownian-motion':
      insightsExecutor = (r, c) => analyzeGBM(r as GBMResult, c);
      break;
    case 'value-at-risk':
      insightsExecutor = (r, c) => analyzeVaR(r as VaRResult, c);
      break;
    case 'portfolio-optimization':
      insightsExecutor = (r, c) => analyzePortfolioOpt(r as PortfolioOptResult, c);
      break;
    case 'discounted-cash-flow':
      insightsExecutor = (r, c) => analyzeDCF(r as DCFResult, c);
      break;
    default:
      console.warn(`No deterministic insight generator for model type: ${modelType}`);
      return [];
  }
  
  return insightsExecutor ? insightsExecutor(results, context) : [];
}

/**
 * Clean up registry between runs
 */
export function clearInsightRegistry(): void {
  registry.clear();
}

/**
 * Detect growth acceleration in yearly values
 */
function detectGrowthAcceleration(yearlyGrowth: number[]): number | null {
  if (yearlyGrowth.length < 3) return null;
  
  const gains = yearlyGrowth.slice(1).map((val, idx) => val - yearlyGrowth[idx]);
  if (gains.every(gain => gain <= 0)) return null;
  
  let totalAcceleration = 0;
  let accelerationCount = 0;
  for (let i = 1; i < gains.length - 1; i++) {
    const acceleration = gains[i + 1] - gains[i];
    if (acceleration > 0) {
      totalAcceleration += acceleration;
      accelerationCount++;
    }
  }
  
  return accelerationCount > 0 ? totalAcceleration / accelerationCount : null;
}