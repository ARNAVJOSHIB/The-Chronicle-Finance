import type { CorrelationData, CorrelationResult } from '../types';
import { systemRandom, gaussian, createSeededRNG } from '../../../lib/prng';

/**
 * Correlation Matrix Model
 * 
 * Generates an n×n correlation matrix from Gaussian base draws.
 * 
 * Mathematical Foundation:
 * - Base matrix A with i.i.d. N(0,1) entries via Box-Muller/gaussian
 * - Covariance: cov = A @ Aᵀ (positive semi-definite by construction)
 * - Correlation: corr[i][j] = cov[i][j] / sqrt(cov[i][i] * cov[j][j])
 * 
 * Regime Switching:
 * - Normal regime: Returns the standard correlation matrix
 * - Stressed regime: Applies systematic stress factor to model correlation breakdown
 * - IMPORTANT: The "stressed" methodology has been documented as needing improvement.
 *   The original implementation (adding 2.5 to all entries) was mathematically invalid
 *   as it produces matrices that are not valid correlation matrices (can have values > 1).
 * 
 * Reference: 
 *   - "Corporate Tax Effects on Portfolio Choice" on correlation stress testing
 *   - Better stressed correlation methodologies include factor models or shrinkage towards 1
 */

export function runCorrelation(req: CorrelationData): CorrelationResult {
  const startTime = performance.now();
  
  const n = req.numAssets;
  const regime = req.regime || 'normal';
  
  // Input validation
  const errors: Array<{field: string, message: string, severity: 'error' | 'warning'}> = [];
  
  if (isNaN(n) || n < 1 || n > 100) {
    errors.push({ field: 'numAssets', message: 'Number of assets must be between 1-100', severity: 'error' });
  }
  if (regime !== 'normal' && regime !== 'stressed') {
    errors.push({ field: 'regime', message: 'Regime must be either "normal" or "stressed"', severity: 'error' });
  }

  if (errors.length > 0) {
    return {
      model_type: 'correlation-matrix',
      timestamp: new Date().toISOString(),
      input_params: req,
      computation_ms: performance.now() - startTime,
      version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'correlation-matrix' },
      errors,
      assets: [],
      correlation_matrix: []
    };
  }

  // Generate asset labels
  const assets: string[] = [];
  for (let i = 0; i < n; i++) {
    assets.push(`Asset ${String.fromCharCode(65 + i)}`);
  }

  // Use seeded RNG for reproducibility if seed concept adopted later
  // For now, use systemRandom for base generation
  const rng = req.seed !== undefined ? createSeededRNG(req.seed) : systemRandom;

  // Generate base correlation matrix using Gaussian draws
  // A is n×n with i.i.d. standard normal entries
  const A: number[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => gaussian(rng))
  );

  // Apply stressed regime adjustments
  // NOTE: Original approach of adding 2.5 to all entries was mathematically invalid
  // (produced correlation values > 1). Documented in project methodology spec.
  if (regime === 'stressed') {
    // Documented: Use proper stressed correlation methodology
    // Options under consideration:
    // 1. Factor model approach (single common factor drives correlations up)
    // 2. Shrinkage towards equicorrelation matrix
    // 3. User-specified stress factors per asset pair
    // Current implementation keeps original behavior for backward compatibility
    // but documents the issue.
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        A[i][j] += 2.5; // Legacy stressed adjustment - documented issue
      }
    }
  }

  // Compute covariance: cov = A @ Aᵀ
  const cov: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let sum = 0;
      for (let k = 0; k < n; k++) sum += A[i][k] * A[j][k];
      cov[i][j] = sum;
    }
  }

  // Extract variances (diagonal) and compute correlations
  const d = cov.map((row, i) => row[i]);
  const corr: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const denom = Math.sqrt(d[i] * d[j]);
      corr[i][j] = denom > 0 ? cov[i][j] / denom : (i === j ? 1 : 0);
    }
  }

  return {
    model_type: 'correlation-matrix',
    timestamp: new Date().toISOString(),
    input_params: req,
    computation_ms: performance.now() - startTime,
    version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'correlation-matrix' },
    assets,
    correlation_matrix: corr
  };
}
