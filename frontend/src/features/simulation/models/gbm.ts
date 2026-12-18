import type { GBMData, GBMResult } from '../types';
import { systemRandom, gaussian, createSeededRNG } from '../../../lib/prng';
import { meanAxis1, percentilesAxis1, linspace, transpose } from '../../../lib/stats';

/**
 * Geometric Brownian Motion (GBM) Model
 * 
 * Simulates M paths over N = floor(stepsPerYear * T) steps using the GBM SDE:
 *   dS = mu * S dt + sigma * S dW
 *   discretized: S_t = S_{t-1} * exp((mu - 0.5 * sigma^2) * dt + sigma * sqrt(dt) * Z)
 * 
 * Where Z ~ N(0,1) via Box-Muller transform.
 * 
 * Reference: https://en.wikipedia.org/wiki/Geometric_Brownian_motion
 * 
 * Key Parameters:
 * - initialPrice (S0): Starting asset price
 * - drift (mu): Annual expected return (as percent)
 * - volatility (sigma): Annual volatility (as percent)
 * - timeHorizonYears (T): Simulation horizon in years
 * - stepsPerYear (n): Number of time steps per year (default 252 for daily)
 * - numSimulations (M): Number of paths to simulate
 * - seed: Optional seed for reproducibility
 * 
 * Output:
 * - paths: [M][N+1] transposed matrix of simulated prices
 * - Statistics on terminal prices and confidence intervals
 */
export function runGBM(req: GBMData): GBMResult {
  const startTime = performance.now();
  
  // Use seeded RNG if seed provided, otherwise default system random
  const rng = req.seed !== undefined ? createSeededRNG(req.seed) : systemRandom;
  const numSimulations = req.numSimulations || 1000;
  const timeHorizonYears = req.timeHorizonYears || 1;
  const stepsPerYear = req.stepsPerYear || 252;
  
  // Validate parameters
  const errors: Array<{field: string, message: string, severity: 'error' | 'warning'}> = [];
  
  if (isNaN(req.initialPrice) || req.initialPrice <= 0) {
    errors.push({ field: 'initialPrice', message: 'Initial price must be positive', severity: 'error' });
  }
  if (isNaN(req.drift) || isNaN(req.volatility) || req.volatility <= 0) {
    errors.push({ field: 'volatility', message: 'Volatility must be positive', severity: 'error' });
  }
  if (isNaN(timeHorizonYears) || timeHorizonYears <= 0 || timeHorizonYears > 50) {
    errors.push({ field: 'timeHorizonYears', message: 'Time horizon must be between 0.1 and 50 years', severity: 'error' });
  }
  if (isNaN(stepsPerYear) || stepsPerYear <= 0 || stepsPerYear > 365 * 10) {
    errors.push({ field: 'stepsPerYear', message: 'Steps per year must be between 1 and 3650', severity: 'warning' });
  }
  if (isNaN(numSimulations) || numSimulations < 1 || numSimulations > 100000) {
    errors.push({ field: 'numSimulations', message: 'Number of simulations must be between 1-100000', severity: 'error' });
  }

  if (errors.length > 0) {
    return {
      model_type: 'geometric-brownian-motion',
      timestamp: new Date().toISOString(),
      input_params: req,
      computation_ms: performance.now() - startTime,
      version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'geometric-brownian-motion' },
      errors,
      paths: [],
      mean_path: [],
      upper_band: [],
      lower_band: [],
      upper_band_68: [],
      lower_band_68: [],
      time_steps: []
    };
  }

  const S0 = req.initialPrice;
  const mu = req.drift / 100;
  const sigma = req.volatility / 100;
  const T = timeHorizonYears;
  const N = Math.floor(stepsPerYear * T);
  const dt = 1.0 / stepsPerYear;
  const M = numSimulations;
  
  if (N <= 0) {
    return {
      model_type: 'geometric-brownian-motion',
      timestamp: new Date().toISOString(),
      input_params: req,
      computation_ms: performance.now() - startTime,
      version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'geometric-brownian-motion' },
      errors: [...errors, { field: 'stepsPerYear', message: 'Insufficient steps for given time horizon', severity: 'warning' }],
      paths: [],
      mean_path: [],
      upper_band: [],
      lower_band: [],
      upper_band_68: [],
      lower_band_68: [],
      time_steps: []
    };
  }
  
  // paths shape: [N+1][M]
  const paths: number[][] = Array.from({ length: N + 1 }, () => new Array(M).fill(0));
  
  for (let m = 0; m < M; m++) {
    paths[0][m] = S0;
  }
  
  const drift_factor = (mu - 0.5 * sigma * sigma) * dt;
  const vol_factor = sigma * Math.sqrt(dt);
  
  for (let t = 1; t <= N; t++) {
    for (let m = 0; m < M; m++) {
      const Z = gaussian(rng);
      paths[t][m] = paths[t - 1][m] * Math.exp(drift_factor + vol_factor * Z);
    }
  }
  
  const time_steps = linspace(0, T, N + 1);
  const mean_path = meanAxis1(paths);
  const percentiles = percentilesAxis1(paths, [5, 16, 84, 95]);
  const lower_band = percentiles[0];
  const lower_band_68 = percentiles[1];
  const upper_band_68 = percentiles[2];
  const upper_band = percentiles[3];
  
  return {
    model_type: 'geometric-brownian-motion',
    timestamp: new Date().toISOString(),
    input_params: req,
    computation_ms: performance.now() - startTime,
    version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'geometric-brownian-motion' },
    paths: transpose(paths), // Transposed to [M][N+1] for the client
    mean_path,
    upper_band,
    lower_band,
    upper_band_68,
    lower_band_68,
    time_steps
  };
}
