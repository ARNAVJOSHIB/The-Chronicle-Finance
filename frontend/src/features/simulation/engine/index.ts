import type { ModelType, ModelResult } from '../types';
import { runCompoundInterest } from '../models/compoundInterest';
import { runDCF } from '../models/dcf';
import { runMonteCarlo } from '../models/monteCarlo';
import { runGBM } from '../models/gbm';
import { runPortfolioOptimization } from '../models/portfolioOptimization';
import { runValueAtRisk } from '../models/valueAtRisk';
import { runCorrelation } from '../models/correlation';
import { runVolatility } from '../models/volatility';

/**
 * Core simulation engine dispatcher.
 * Routes model type to appropriate implementation with optional seed for reproducibility.
 * 
 * All models now accept an optional `seed` parameter in their input data.
 * When provided, a seeded RNG is used for reproducibility across runs.
 * The seed is passed through to each model's input parameters.
 */
export function runModel(modelType: ModelType, params: Record<string, unknown>, seed?: number): ModelResult {
  // Pass seed through to model implementations
  // Each model handles seeding internally via their input data interface
  const effectiveParams = seed !== undefined ? { ...params, seed } : params;
  
  switch (modelType) {
    case 'compound-interest':
      return runCompoundInterest(effectiveParams as Parameters<typeof runCompoundInterest>[0]);
    case 'discounted-cash-flow':
      return runDCF(effectiveParams as Parameters<typeof runDCF>[0]);
    case 'monte-carlo':
      return runMonteCarlo(effectiveParams as Parameters<typeof runMonteCarlo>[0]);
    case 'geometric-brownian-motion':
      return runGBM(effectiveParams as Parameters<typeof runGBM>[0]);
    case 'portfolio-optimization':
      return runPortfolioOptimization(effectiveParams as Parameters<typeof runPortfolioOptimization>[0]);
    case 'value-at-risk':
      return runValueAtRisk(effectiveParams as Parameters<typeof runValueAtRisk>[0]);
    case 'correlation-matrix':
      return runCorrelation(effectiveParams as Parameters<typeof runCorrelation>[0]);
    case 'volatility-lab':
      return runVolatility(effectiveParams as Parameters<typeof runVolatility>[0]);
    default:
      throw new Error(`Unknown model type: ${modelType}`);
  }
}
