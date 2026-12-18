/**
 * Natural-Language Parameter Extraction
 * 
 * Parser: converts user queries into structured model parameters with schema validation.
 * Runs BEFORE any LLM call - all insights are mathematically grounded.
 * 
 * Designed for: AI/Intelligence Engineer Agent 7 - Interpretation Layer
 */

import type { 
  ModelType, 
  CompoundInterestData,
  DCFData,
  MonteCarloData,
  GBMData,
  PortfolioOptData,
  VaRData,
  CorrelationData,
  VolatilityData
} from '../types';

// ── Schema Validation Types ──────────────────────────────────────────────────────

export interface ParameterSchema {
  name: string;
  type: 'number' | 'string' | 'boolean' | 'array' | 'object';
  required: boolean;
  min?: number;
  max?: number;
  default?: number | string | boolean;
  unit?: string;  // e.g., '%', 'years', 'days'
  description: string;
  examples?: string[];
}

export interface ModelSchema {
  slug: ModelType;
  displayName: string;
  category: 'valuation' | 'risk' | 'portfolio' | 'modeling' | 'analysis';
  parameters: ParameterSchema[];
  output_fields: string[];  // Key result fields returned
}

export interface PatternMatch {
  pattern: RegExp;
  extractor?: (match: RegExpMatchArray) => Record<string, number | string | boolean | undefined>;
  required_groups: number;
  confidence: number;
}

// ── Model Schemas (Canonical Parameter Definitions) ───────────────────────────

export const modelSchemas: Record<ModelType, ModelSchema> = {
  'compound-interest': {
    slug: 'compound-interest',
    displayName: 'Compound Interest',
    category: 'valuation',
    parameters: [
      { 
        name: 'principal', 
        type: 'number', 
        required: true, 
        min: 0,
        description: 'Initial amount invested or borrowed' 
      },
      { 
        name: 'annualRate', 
        type: 'number', 
        required: true, 
        min: -100, 
        max: 100,
        description: 'Annual interest rate (as percentage, e.g., 5 for 5%)'
      },
      { 
        name: 'monthlyContribution', 
        type: 'number', 
        required: false,
        min: 0,
        default: 0,
        description: 'Monthly contribution added to principal'
      },
      { 
        name: 'compoundingFrequency', 
        type: 'number', 
        required: false,
        min: 1,
        default: 12,
        description: 'Number of compounding periods per year (1=annually, 12=monthly, 365=daily)'
      },
      { 
        name: 'years', 
        type: 'number', 
        required: true,
        min: 0.01,
        max: 1000,
        description: 'Investment time horizon in years'
      },
      { 
        name: 'inflationRate', 
        type: 'number', 
        required: false,
        min: -10,
        max: 50,
        default: 0,
        description: 'Expected annual inflation rate (default 0 - nominal values)'
      }
    ],
    output_fields: ['final_amount', 'total_contributions', 'total_interest', 'future_values']
  },
  
  'discounted-cash-flow': {
    slug: 'discounted-cash-flow',
    displayName: 'Discounted Cash Flow',
    category: 'valuation',
    parameters: [
      {
        name: 'initialRevenue',
        type: 'number',
        required: true,
        min: 0,
        description: 'Year 1 projected revenue'
      },
      {
        name: 'revenueGrowthRate',
        type: 'number',
        required: true,
        min: -100,
        max: 1000,
        description: 'Annual revenue growth rate (as percentage)'
      },
      {
        name: 'operatingMargin',
        type: 'number',
        required: true,
        min: -100,
        max: 100,
        description: 'Operating margin as percentage of revenue (e.g., 25 for 25%)'
      },
      {
        name: 'taxRate',
        type: 'number',
        required: true,
        min: 0,
        max: 100,
        description: 'Effective tax rate as percentage'
      },
      {
        name: 'discountRate',
        type: 'number',
        required: true,
        min: 0.1,
        max: 500,
        description: 'Discount rate for present value (as percentage, e.g., 10 for 10%)'
      },
      {
        name: 'terminalGrowthRate',
        type: 'number',
        required: true,
        min: -100,
        max: 100,
        description: 'Terminal year perpetual growth rate (should be < discount rate)'
      },
      {
        name: 'years',
        type: 'number',
        required: true,
        min: 1,
        max: 100,
        description: 'Projection horizon in years'
      }
    ],
    output_fields: ['npv', 'cash_flows', 'present_value', 'total_value']
  },

  'monte-carlo': {
    slug: 'monte-carlo',
    displayName: 'Monte Carlo Simulation',
    category: 'modeling',
    parameters: [
      {
        name: 'initialRevenue',
        type: 'number',
        required: true,
        min: 0,
        description: 'Base year revenue'
      },
      {
        name: 'revenueGrowthMean',
        type: 'number',
        required: true,
        min: -100,
        description: 'Expected annual revenue growth rate (as percentage)'
      },
      {
        name: 'revenueGrowthStd',
        type: 'number',
        required: false,
        min: 0,
        default: 20,
        description: 'Standard deviation of revenue growth (as percentage)'
      },
      {
        name: 'operatingMarginMean',
        type: 'number',
        required: true,
        min: -100,
        max: 100,
        description: 'Expected operating margin (as percentage)'
      },
      {
        name: 'operatingMarginStd',
        type: 'number',
        required: false,
        min: 0,
        default: 5,
        description: 'Standard deviation of operating margin (as percentage)'
      },
      {
        name: 'taxRate',
        type: 'number',
        required: true,
        min: 0,
        max: 100,
        description: 'Tax rate (as percentage)'
      },
      {
        name: 'discountRate',
        type: 'number',
        required: true,
        min: 0.1,
        max: 500,
        description: 'Discount rate for PV calculations (as percentage)'
      },
      {
        name: 'terminalGrowthRate',
        type: 'number',
        required: true,
        min: -100,
        max: 100,
        description: 'Terminal growth rate (as percentage, must be < discount rate)'
      },
      {
        name: 'numSimulations',
        type: 'number',
        required: false,
        min: 100,
        max: 100000,
        default: 10000,
        description: 'Number of simulation trials to run'
      },
      {
        name: 'years',
        type: 'number',
        required: true,
        min: 1,
        max: 50,
        description: 'Time horizon for each simulation (years)'
      }
    ],
    output_fields: ['simulations', 'paths', 'mean_value', 'median_value', 'percentiles']
  },

  'geometric-brownian-motion': {
    slug: 'geometric-brownian-motion',
    displayName: 'Geometric Brownian Motion',
    category: 'modeling',
    parameters: [
      {
        name: 'initialPrice',
        type: 'number',
        required: true,
        min: 0,
        description: 'Starting price S₀'
      },
      {
        name: 'drift',
        type: 'number',
        required: true,
        min: -100,
        max: 1000,
        description: 'Expected annual return (as percentage, e.g., 10 for 10%)'
      },
      {
        name: 'volatility',
        type: 'number',
        required: true,
        min: 0,
        max: 500,
        description: 'Annual volatility (as percentage, e.g., 20 for 20%)'
      },
      {
        name: 'timeHorizonYears',
        type: 'number',
        required: true,
        min: 0.01,
        max: 1000,
        description: 'Time horizon T in years'
      },
      {
        name: 'stepsPerYear',
        type: 'number',
        required: false,
        min: 1,
        default: 252,
        description: 'Discrete steps per year (default trading days: 252)'
      },
      {
        name: 'numSimulations',
        type: 'number',
        required: false,
        min: 1,
        max: 10000,
        default: 100,
        description: 'Number of Monte Carlo paths'
      }
    ],
    output_fields: ['paths', 'mean_path', 'upper_band', 'lower_band', 'upper_band_68', 'lower_band_68']
  },

  'portfolio-optimization': {
    slug: 'portfolio-optimization',
    displayName: 'Portfolio Optimization',
    category: 'portfolio',
    parameters: [
      {
        name: 'assets',
        type: 'array',
        required: false,
        description: 'List of assets with expected_return, volatility. If omitted, generates demo assets.'
      },
      {
        name: 'numAssets',
        type: 'number',
        required: false,
        default: 5,
        min: 2,
        max: 20,
        description: 'Number of random assets to generate (only used if assets is empty)'
      },
      {
        name: 'riskFreeRate',
        type: 'number',
        required: false,
        min: -100,
        max: 100,
        default: 2,
        description: 'Risk-free rate for Sharpe ratio (as percentage)'
      },
      {
        name: 'simulations',
        type: 'number',
        required: false,
        min: 100,
        max: 100000,
        default: 3000,
        description: 'Number of random portfolios to simulate'
      }
    ],
    output_fields: ['assets', 'expected_returns', 'volatilities', 'correlation_matrix', 
      'frontier_returns', 'frontier_volatilities', 'max_sharpe_weights', 'min_vol_weights', 'is_demo']
  },

  'value-at-risk': {
    slug: 'value-at-risk',
    displayName: 'Value at Risk',
    category: 'risk',
    parameters: [
      {
        name: 'portfolioValue',
        type: 'number',
        required: true,
        min: 0,
        description: 'Total portfolio value'
      },
      {
        name: 'meanReturn',
        type: 'number',
        required: true,
        min: -100,
        max: 100,
        description: 'Expected daily return (as percentage, e.g., 0.05 for 0.05% daily)'
      },
      {
        name: 'volatility',
        type: 'number',
        required: true,
        min: 0,
        max: 100,
        description: 'Annualized volatility (as percentage)'
      },
      {
        name: 'confidenceLevel',
        type: 'number',
        required: false,
        min: 50,
        max: 99.9,
        default: 95,
        description: 'Confidence level (e.g., 95 for 95% VaR)'
      },
      {
        name: 'timeHorizonDays',
        type: 'number',
        required: true,
        min: 1,
        max: 3650,
        description: 'Time horizon in days'
      }
    ],
    output_fields: ['parametric_var', 'monte_carlo_var', 'historical_var', 'simulated_losses']
  },

  'correlation-matrix': {
    slug: 'correlation-matrix',
    displayName: 'Correlation Matrix',
    category: 'analysis',
    parameters: [
      {
        name: 'numAssets',
        type: 'number',
        required: true,
        min: 2,
        max: 50,
        description: 'Number of assets (matrix will be numAssets x numAssets)'
      },
      {
        name: 'regime',
        type: 'string',
        required: false,
        default: 'normal',
        description: 'Market regime: "normal" or "stressed"'
      }
    ],
    output_fields: ['assets', 'correlation_matrix']
  },

  'volatility-lab': {
    slug: 'volatility-lab',
    displayName: 'Volatility Lab',
    category: 'analysis',
    parameters: [
      {
        name: 'initialVol',
        type: 'number',
        required: true,
        min: 0,
        max: 100,
        description: 'Initial volatility level (as percentage)'
      },
      {
        name: 'timeSteps',
        type: 'number',
        required: false,
        min: 10,
        max: 10000,
        default: 1000,
        description: 'Number of time steps to simulate'
      }
    ],
    output_fields: ['realized_volatility', 'regime_flags']
  }
};

// ── Parameter Extraction Results ────────────────────────────────────────────────

export interface ParameterExtraction {
  success: boolean;
  model_type: ModelType | null;
  parameters: Record<string, number | string | boolean>;
  validation_errors: string[];
  warnings: string[];
  raw_context: string;  // Original user input for audit trail
  extraction_method: 'exact_match' | 'pattern_match' | 'partial' | 'inferred';
  confidence: number;   // 0-1 confidence in extraction accuracy
  sources: string[];    // Which patterns/values were matched
}

// ── Natural Language Pattern Matchers ───────────────────────────────────────────

// Generic parameter patterns in natural language
const parameterPatterns: Record<string, PatternMatch[]> = {
  principal: [
    { pattern: /(?:\$|\b)(?:initial\s+)?(?:investment|principal|dep[oi]osit|starting\s+amount)(?:\s+(?:of|for))?\s*\$?([\d,]+\.?\d*)/gi, extractor: (m) => ({ principal: parseFloat(m[1].replace(/,/g, '')) }), confidence: 0.95, required_groups: 1 },
    { pattern: /start(?:ing|s)\s+(?:at\s+)?\$?([\d,]+\.?\d*)/gi, extractor: (m) => ({ principal: parseFloat(m[1].replace(/,/g, '')) }), confidence: 0.90, required_groups: 1 },
  ],
  
  annualRate: [
    { pattern: /(?:annual\s+)?(?:interest\s+)?rate\s*(?:of\s*)?\$?([\d,]+\.?\d*)%?/gi, extractor: (m) => ({ annualRate: parseFloat(m[1].replace(/,/g, '')) }), confidence: 0.95, required_groups: 1 },
    { pattern: /at\s+(?:an?\s+)?(?:interest\s+)?rate[^\d]*([\d,]+\.?\d*)%/gi, extractor: (m) => ({ annualRate: parseFloat(m[1].replace(/,/g, '')) }), confidence: 0.90, required_groups: 1 },
  ],
  
  months: [
    { pattern: /(\d+)\s+months?/gi, extractor: (m) => ({ months: parseInt(m[1]) }), confidence: 0.95, required_groups: 1 },
  ],
  
  years: [
    { pattern: /(\d+)(?:\.\d+)?\s*years?/gi, extractor: (m) => ({ years: parseFloat(m[1]) }), confidence: 0.95, required_groups: 1 },
    { pattern: /over\s*(?:a\s+)?(\d+)\s*years?/gi, extractor: (m) => ({ years: parseInt(m[1]) }), confidence: 0.90, required_groups: 1 },
  ],
  
  monthlyContribution: [
    { pattern: /monthly(?:ly)?\s*(?:contribution|investment|deposit)/gi, confidence: 0.8, required_groups: 0 }, // Flag as mention only - no extraction
    { pattern: /\$?([\d,]+\.?\d*)\s*\/\s*month/gi, extractor: (m) => ({ monthlyContribution: parseFloat(m[1].replace(/,/g, '')) }), confidence: 0.95, required_groups: 1 },
  ],
  
  volatility: [
    { pattern: /(?:annualized\s+)?volatility\s*(?:of|at)?[^\d]*\$?([\d,]+\.?\d*)%/gi, extractor: (m) => ({ volatility: parseFloat(m[1].replace(/,/g, '')) }), confidence: 0.95, required_groups: 1 },
  ],
  
  timeHorizon: [
    { pattern: /(?:time\s+horizon|horizon\s+(?:of\s+)?)(?:for\s+)?(\d+)\s*days?/gi, extractor: (m) => ({ timeHorizonDays: parseInt(m[1]) }), confidence: 0.95, required_groups: 1 },
  ]
};

// ── Model Identification Patterns ──────────────────────────────────────────────

const modelIdentificationPatterns: Array<{
  patterns: RegExp[];
  modelType: ModelType;
  requiredParams?: (keyof ParameterSchema)[];
  confidence: number;
}> = [
  {
    patterns: [/compound/i, /compound\s+interest/i, /simple\s+interest/i],
    modelType: 'compound-interest',
    confidence: 0.9
  },
  {
    patterns: [/gbm/i, /geometric\s+brownian/i, /stock\s+price\s+sim/i, /stochastic\s+price/i],
    modelType: 'geometric-brownian-motion',
    confidence: 0.9
  },
  {
    patterns: [/portfolio\s+optim/i, /efficient\s+frontier/i, /sharpe/i, /risk\s*-\s*return/i],
    modelType: 'portfolio-optimization',
    confidence: 0.9
  },
  {
    patterns: [/value\s*-\s*at\s*risk/i, /var/i, /worst\s*-\s*case\s+loss/i],
    modelType: 'value-at-risk',
    confidence: 0.9
  },
  {
    patterns: [/correlat/i, /correlation\s+matrix/i],
    modelType: 'correlation-matrix',
    confidence: 0.9
  },
  {
    patterns: [/dcf/i, /discounted\s+cash\s+flow/i, /net\s+present\s+value/i, /npv/i],
    modelType: 'discounted-cash-flow',
    confidence: 0.9
  },
  {
    patterns: [/monte\s*-\s*carlo/i, /monte\s+carlo/i, /simulation/i],
    modelType: 'monte-carlo',
    confidence: 0.9
  },
  {
    patterns: [/volatility\s+lab/i, /garch/i, /volatility\s+analysis/i],
    modelType: 'volatility-lab',
    confidence: 0.9
  }
];

// ── Schema Validation ───────────────────────────────────────────────────────────

export function validateParameters(
  modelType: ModelType,
  params: Record<string, number | string | boolean | undefined>
): { valid: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const schema = modelSchemas[modelType];
  
  if (!schema) {
    errors.push(`Unknown model type: ${modelType}`);
    return { valid: false, errors, warnings };
  }
  
  // Check required parameters
  for (const param of schema.parameters) {
    if (param.required && params[param.name] === undefined) {
      errors.push(`Missing required parameter: ${param.name} (${param.description})`);
    }
  }
  
  // Validate values
  for (const [name, value] of Object.entries(params)) {
    const paramSchema = schema.parameters.find(p => p.name === name);
    if (!paramSchema) {
      warnings.push(`Unknown parameter: ${name}`);
      continue;
    }
    
    if (paramSchema.type === 'number') {
      const numVal = Number(value);
      if (isNaN(numVal)) {
        errors.push(`"${name}" must be a number, got: ${value}`);
      } else {
        if (paramSchema.min !== undefined && numVal < paramSchema.min) {
          errors.push(`"${name}" must be >= ${paramSchema.min}, got ${numVal}`);
        }
        if (paramSchema.max !== undefined && numVal > paramSchema.max) {
          errors.push(`"${name}" must be <= ${paramSchema.max}, got ${numVal}`);
        }
      }
    }
  }
  
  return { valid: errors.length === 0, errors, warnings };
}

// ── Main Extraction Pipeline ───────────────────────────────────────────────────

export function extractParameters(userQuery: string): ParameterExtraction {
  const result: ParameterExtraction = {
    success: false,
    model_type: null,
    parameters: {},
    validation_errors: [],
    warnings: [],
    raw_context: userQuery,
    extraction_method: 'partial',
    confidence: 0,
    sources: []
  };
  
  // Step 1: Identify model type
  let identifiedModelType: ModelType | null = null;
  let matchConfidence = 0;
  let matchSources: string[] = [];
  
  for (const rule of modelIdentificationPatterns) {
    for (const pattern of rule.patterns) {
      if (pattern.test(userQuery)) {
        identifiedModelType = rule.modelType;
        matchConfidence = rule.confidence;
        matchSources.push(`model_id:${rule.modelType}`);
        break;
      }
    }
    if (identifiedModelType) break;
  }
  
  if (!identifiedModelType) {
    result.warnings.push('Could not identify which financial model to use');
    result.confidence = 0;
    // Try to infer from context - look for parameter patterns
    return result;
  }
  
  result.model_type = identifiedModelType;
  result.confidence = matchConfidence;
  result.sources.push(...matchSources);
  
  // Step 2: Extract parameters from query
  const params: Record<string, number | string | boolean> = {};
  let paramConfidence = matchConfidence;
  
  // Extract specific model parameters
  for (const [key, patterns] of Object.entries(parameterPatterns)) {
    for (const pm of patterns) {
      const matches = [...userQuery.matchAll(pm.pattern)];
      if (matches.length > 0) {
        const lastMatch = matches[matches.length - 1];
        if (pm.extractor) {
          const extracted = pm.extractor(lastMatch as RegExpMatchArray);
          Object.assign(params, extracted);
        }
        paramConfidence = Math.min(paramConfidence, pm.confidence);
        result.sources.push(`param:${key}`);
      }
    }
  }
  
  // Apply defaults for missing optional parameters
  const schema = modelSchemas[identifiedModelType];
  if (schema) {
    for (const param of schema.parameters) {
      if (params[param.name] === undefined && param.default !== undefined) {
        params[param.name] = param.default;
        result.sources.push(`default:${param.name}=${param.default}`);
      }
    }
  }
  
  result.parameters = params;
  result.confidence = paramConfidence;
  
  // Determine extraction method
  const requiredParams = schema.parameters.filter(p => p.required);
  const foundRequired = requiredParams.filter(p => params[p.name] !== undefined);
  
  if (foundRequired.length === requiredParams.length) {
    result.extraction_method = 'exact_match';
  } else if (Object.keys(params).length >= 3) {
    result.extraction_method = 'pattern_match';
  } else if (Object.keys(params).length > 0) {
    result.extraction_method = 'partial';
  } else {
    result.extraction_method = 'inferred';
  }
  
  // Step 3: Validate
  const validation = validateParameters(identifiedModelType, params);
  result.validation_errors = validation.errors;
  result.warnings.push(...validation.warnings);
  result.success = validation.valid;
  
  return result;
}

// ── Inference from Partial Input ─────────────────────────────────────────────

export function inferParameters(
  partialParams: Record<string, number | string | boolean | undefined>,
  modelType: ModelType
): Record<string, number | string | boolean | undefined> {
  const inferred = { ...partialParams };
  const schema = modelSchemas[modelType];
  
  if (!schema) return inferred;
  
  for (const param of schema.parameters) {
    if (inferred[param.name] === undefined && param.default !== undefined) {
      inferred[param.name] = param.default;
    }
  }
  
  // Model-specific inference rules
  if (modelType === 'portfolio-optimization') {
    if (!inferred.numAssets) {
      inferred.numAssets = schema.parameters.find(p => p.name === 'numAssets')?.default || 5;
    }
  }
  
  return inferred;
}

// ── Quick Start: Common Queries ────────────────────────────────────────────────

export const quickStartQueries = [
  { query: "What would \$10,000 grow to in 10 years at 7% annually?", model: 'compound-interest', params: { principal: 10000, annualRate: 7, years: 10 } },
  { query: "Analyze portfolio with stocks A(12% return, 20% vol) and B(8% return, 15% vol)", model: 'portfolio-optimization', params: { assets: [{ name: 'Stock A', expected_return: 12, volatility: 20 }, { name: 'Stock B', expected_return: 8, volatility: 15 }] } },
  { query: "What's the 95% VaR for a \$1M portfolio with 20% annual vol?", model: 'value-at-risk', params: { portfolioValue: 1000000, volatility: 20, timeHorizonDays: 252 } },
  { query: "Simulate stock price GBM: S0=\$100, drift=10%, vol=25%, 2-year horizon", model: 'geometric-brownian-motion', params: { initialPrice: 100, drift: 10, volatility: 25, timeHorizonYears: 2 } }
];

// ── Module Export ────────────────────────────────────────────────────────────

// modelSchemas is already exported via export const above
// modelIdentificationPatterns is exported via const above