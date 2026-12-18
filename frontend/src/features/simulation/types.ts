/**
 * Chronicle Finance — Simulation Types and Contracts
 * 
 * Defines data structures for all 8 financial model inputs, outputs, and metadata.
 * All types are strongly typed (no `any`).
 * 
 * All result interfaces include index signatures to be compatible with Record<string, unknown>.
 */

export type ModelType =
  | 'compound-interest'
  | 'discounted-cash-flow'
  | 'monte-carlo'
  | 'geometric-brownian-motion'
  | 'portfolio-optimization'
  | 'value-at-risk'
  | 'correlation-matrix'
  | 'volatility-lab';

// ── Base Simulation Contracts ───────────────────────────────────────────────────────
/**
 * Simulation Versioning metadata for model outputs.
 * Ensures reproducibility and enables version comparison.
 */
export interface SimulationVersioning {
  engine_version: string;
  implementation_version: string;
  model_type: string;
}

/**
 * Simulation metadata container for all model runs.
 * Includes input parameters, execution time, and version info.
 */
export interface SimulationMetadata {
  model_type: ModelType;
  timestamp: string;
  input_params: Record<string, unknown>;
  computation_ms?: number;
  version: SimulationVersioning;
  validation_warnings?: ValidationError[];
  errors?: ValidationError[];
}

/**
 * Base class for all simulation results.
 * All model outputs must extend this interface.
 * Includes index signature for Record<string, unknown> compatibility.
 */
export interface SimulationResultBase {
  model_type: ModelType;
  timestamp: string;
  input_params: Record<string, unknown>;
  computation_ms?: number;
  version: SimulationVersioning;
  [key: string]: unknown; // Index signature for Record<string, unknown> compatibility
}

/** Validation error details */
export interface ValidationError {
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

// ── Input Data Interfaces ───────────────────────────────────────────────────────────

export interface CompoundInterestData {
  [key: string]: unknown;
  principal: number;
  annualRate: number;
  monthlyContribution: number;
  compoundingFrequency: number;
  inflationRate: number;
  years: number;
}

export interface DCFData {
  [key: string]: unknown;
  initialRevenue: number;
  revenueGrowthRate: number;
  operatingMargin: number;
  taxRate: number;
  discountRate: number;
  terminalGrowthRate: number;
  years: number;
}

export interface MonteCarloData {
  [key: string]: unknown;
  initialRevenue: number;
  revenueGrowthMean: number;
  revenueGrowthStd: number;
  operatingMarginMean: number;
  operatingMarginStd: number;
  taxRate: number;
  discountRate: number;
  terminalGrowthRate: number;
  numSimulations: number;
  years: number;
  seed?: number;
}

export interface GBMData {
  [key: string]: unknown;
  initialPrice: number;
  drift: number;
  volatility: number;
  timeHorizonYears: number;
  stepsPerYear: number;
  numSimulations: number;
  seed?: number;
}

export interface PortfolioOptData {
  [key: string]: unknown;
  numAssets?: number;
  riskFreeRate?: number;
  simulations?: number;
  assets?: { name: string; expected_return: number; volatility: number }[];
  seed?: number;
}

export interface VaRData {
  [key: string]: unknown;
  portfolioValue: number;
  confidenceLevel: number;
  meanReturn: number;
  volatility: number;
  timeHorizonDays: number;
  seed?: number;
}

export interface CorrelationData {
  [key: string]: unknown;
  numAssets: number;
  regime: 'normal' | 'stressed';
  seed?: number;
}

export interface VolatilityData {
  [key: string]: unknown;
  initialVol: number;
  timeSteps: number;
  seed?: number;
}

// ── Union Types for Parameters and Results ────────────────────────────────────────────────

export type SimulationParameters = 
  | CompoundInterestData 
  | DCFData 
  | MonteCarloData 
  | GBMData
  | PortfolioOptData
  | VaRData
  | CorrelationData
  | VolatilityData;

// ── Output Result Interfaces ────────────────────────────────────────────────────────

export interface CompoundInterestResult extends SimulationResultBase {
  final_amount?: number;
  total_contributions?: number;
  total_interest?: number;
  future_values?: Record<number, number>;
  total_compounded?: number;
  // Inflation-adjusted (real) values
  real_final_amount?: number;
  real_total_interest?: number;
  real_future_values?: Record<number, number>;
  errors?: ValidationError[];
  validation_warnings?: ValidationError[];
}

export interface DCFResult extends SimulationResultBase {
  npv: number;
  cash_flows: number[];
  present_value: number;
  total_value: number;
  yearly_values: Record<number, {
    revenue: number;
    operating_income: number;
    after_tax_income: number;
    present_value: number;
  }>;
  errors?: ValidationError[];
  validation_warnings?: ValidationError[];
}

export interface MonteCarloResult extends SimulationResultBase {
  simulations: number[];
  paths: number[][];
  mean_value: number;
  median_value: number;
  percentiles: Record<string, number>;
  errors?: ValidationError[];
  validation_warnings?: ValidationError[];
}

export interface GBMResult extends SimulationResultBase {
  paths: number[][];
  mean_path: number[];
  upper_band: number[];
  lower_band: number[];
  upper_band_68: number[];
  lower_band_68: number[];
  time_steps: number[];
  errors?: ValidationError[];
  validation_warnings?: ValidationError[];
}

export interface PortfolioOptResult extends SimulationResultBase {
  assets: string[];
  expected_returns: number[];
  volatilities: number[];
  correlation_matrix: number[][];
  frontier_returns: number[];
  frontier_volatilities: number[];
  scatter_returns: number[];
  scatter_volatilities: number[];
  scatter_sharpes: number[];
  max_sharpe_weights: number[];
  max_sharpe_return: number;
  max_sharpe_vol: number;
  min_vol_weights: number[];
  min_vol_return: number;
  min_vol_vol: number;
  is_demo: boolean;
  errors?: ValidationError[];
  validation_warnings?: ValidationError[];
}

export interface VaRResult extends SimulationResultBase {
  parametric_var: number;
  monte_carlo_var: number;
  historical_var: number;
  simulated_losses: number[];
  errors?: ValidationError[];
  validation_warnings?: ValidationError[];
}

export interface CorrelationResult extends SimulationResultBase {
  assets: string[];
  correlation_matrix: number[][];
  errors?: ValidationError[];
  validation_warnings?: ValidationError[];
}

export interface VolatilityResult extends SimulationResultBase {
  realized_volatility: number[];
  regime_flags: number[];
  errors?: ValidationError[];
  validation_warnings?: ValidationError[];
}

// ── Saved Simulation (localStorage) ─────────────────────────────────────────────────

export interface SavedSimulation {
  id: string | number;
  user_id?: string | null;
  model_type: ModelType;
  parameters: Record<string, unknown>;
  results: Record<string, unknown>;
  notes?: string | null;
  created_at: string;
}

// ── Model Output Union Type ───────────────────────────────────────────────────────

export type ModelResult = 
  | CompoundInterestResult
  | DCFResult
  | MonteCarloResult
  | GBMResult
  | PortfolioOptResult
  | VaRResult
  | CorrelationResult
  | VolatilityResult;

// ── Utility Types ─────────────────────────────────────────────────────────────────

/** Extract the result interface type for a given model type */
export type ResultByModelType<T extends ModelType> = T extends ModelType 
  ? (T extends keyof ModelResultMap ? ModelResultMap[T] : never)
  : never;

export interface ModelResultMap {
  'compound-interest': CompoundInterestResult;
  'discounted-cash-flow': DCFResult;
  'monte-carlo': MonteCarloResult;
  'geometric-brownian-motion': GBMResult;
  'portfolio-optimization': PortfolioOptResult;
  'value-at-risk': VaRResult;
  'correlation-matrix': CorrelationResult;
  'volatility-lab': VolatilityResult;
}
