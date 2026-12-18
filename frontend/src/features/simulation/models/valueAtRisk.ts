import type { VaRData, VaRResult } from '../types';
import { mulberry32, normal, standardT, inverseNormalCDF } from '../../../lib/prng';
import { percentile } from '../../../lib/stats';

/**
 * Value-at-Risk (VaR) Model
 * 
 * Computes Value-at-Risk across three methods:
 * 1. Parametric VaR using Acklam's inverse normal CDF (for normal distribution assumption)
 * 2. Monte Carlo VaR using 10,000 trials with normal distribution
 * 3. Historical VaR using Student's t-distribution (fat tails, df=4)
 * 
 * Key Methodology Details:
 * 
 * Method 1: Parametric VaR
 *   - Assumes daily returns are normally distributed
 *   - VaR = PortfolioValue * (z_score * sigma_daily * sqrt(T) - mu_daily * T)
 *   - z_score = inverseNormalCDF(1 - confidenceLevel/100)
 *   - mu_daily = meanReturn / 252
 *   - sigma_daily = volatility / sqrt(252)
 * 
 * Method 2: Monte Carlo VaR
 *   - 10,000 simulated paths of daily returns ~ N(mu_daily, sigma_daily)
 *   - Uses mulberry32(42) for reproducibility
 *   - Same formula as parametric but with simulated returns
 * 
 * Method 3: Historical VaR (CORRECTED)
 *   - Uses properly-sampled Student's t-distribution with df=4
 *   - CRITICAL FIX: standardT now uses proper chi-square/gamma sampling (NOT the broken polar-rejection method)
 *   - This produces the correct fat-tailed distribution matching scipy.stats.t(df=4)
 * 
 * Reference: 
 *   - Jorion, P. "Value at Risk" (3rd ed.)
 *   - Basel Committee on Banking Supervision standards
 */

export function runValueAtRisk(req: VaRData): VaRResult {
  const startTime = performance.now();
  
  const portfolioValue = req.portfolioValue;
  const confidenceLevel = req.confidenceLevel;
  const meanReturn = req.meanReturn;
  const volatility = req.volatility;
  const timeHorizonDays = req.timeHorizonDays;
  
  // Input validation
  const errors: Array<{field: string, message: string, severity: 'error' | 'warning'}> = [];
  
  if (isNaN(portfolioValue) || portfolioValue <= 0) {
    errors.push({ field: 'portfolioValue', message: 'Portfolio value must be positive', severity: 'error' });
  }
  if (isNaN(confidenceLevel) || confidenceLevel <= 0 || confidenceLevel >= 100) {
    errors.push({ field: 'confidenceLevel', message: 'Confidence level must be between 0-100%', severity: 'error' });
  }
  if (isNaN(meanReturn)) {
    errors.push({ field: 'meanReturn', message: 'Mean return must be a number', severity: 'error' });
  }
  if (isNaN(volatility) || volatility <= 0) {
    errors.push({ field: 'volatility', message: 'Volatility must be positive', severity: 'error' });
  }
  if (isNaN(timeHorizonDays) || timeHorizonDays <= 0 || timeHorizonDays > 365) {
    errors.push({ field: 'timeHorizonDays', message: 'Time horizon must be between 1-365 days', severity: 'error' });
  }

  if (errors.length > 0) {
    return {
      model_type: 'value-at-risk',
      timestamp: new Date().toISOString(),
      input_params: req,
      computation_ms: performance.now() - startTime,
      version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'value-at-risk' },
      errors,
      parametric_var: 0,
      monte_carlo_var: 0,
      historical_var: 0,
      simulated_losses: []
    };
  }

  // Daily rate parameters (using 252 trading days per year)
  const mu_daily = (meanReturn / 100.0) / 252;
  const sig_daily = (volatility / 100.0) / Math.sqrt(252);
  
  const T = timeHorizonDays;
  
  // ---- Method 1: Parametric VaR ----
  // Uses Acklam's inverse normal CDF to get z_score for the tail
  const z_score = inverseNormalCDF((100 - confidenceLevel) / 100.0);
  
  // Parametric VaR formula: portfolioValue * (z * sigma * sqrt(T) - mu * T)
  // This gives the loss amount at the given confidence level
  const parametric_var = portfolioValue * (z_score * sig_daily * Math.sqrt(T) - mu_daily * T);
  
  // ---- Method 2: Monte Carlo VaR ----
  // Uses seeded RNG for reproducibility with mulberry32(42)
  const rngMC = mulberry32(42);
  const sims = 10000;
  
  const losses: number[] = new Array(sims);
  for (let i = 0; i < sims; i++) {
    // Simulated return over horizon T
    const random_ret = normal(rngMC, mu_daily * T, sig_daily * Math.sqrt(T));
    const sim_port_val = portfolioValue * (1 + random_ret);
    losses[i] = portfolioValue - sim_port_val; // Loss amount
  }
  
  const mc_var = percentile(losses, confidenceLevel);
  
  // ---- Method 3: Historical VaR using Student's t (CORRECTED) ----
  // Uses properly-sampled standardT with df=4 for fat-tailed distribution
  const rngHist = mulberry32(42); // Same seed sequence for consistency
  const hist_losses: number[] = new Array(sims);
  
  for (let i = 0; i < sims; i++) {
    // CORRECTED: standardT now properly samples from Student's t using chi-square/gamma
    const t_samp = standardT(rngHist, 4); // df = 4 gives fat tails
    const hist_ret = t_samp * sig_daily * Math.sqrt(T) + mu_daily * T;
    hist_losses[i] = portfolioValue - portfolioValue * (1 + hist_ret);
  }
  
  const hist_var = percentile(hist_losses, confidenceLevel);
  
  // Downsample for visualization (500 points max)
  const viz_losses: number[] = [];
  const step = Math.floor(sims / 500);
  for (let i = 0; i < sims; i += step) {
    if (viz_losses.length < 500) {
      viz_losses.push(losses[i]);
    }
  }
  
  // Shuffle viz_losses to remove ordering bias (using MC RNG)
  for (let i = viz_losses.length - 1; i > 0; i--) {
    const j = rngMC() * (i + 1); // Note: rngMC() is used intentionally for display shuffle
    const temp = viz_losses[i];
    viz_losses[i] = viz_losses[j];
    viz_losses[j] = temp;
  }
  
  return {
    model_type: 'value-at-risk',
    timestamp: new Date().toISOString(),
    input_params: req,
    computation_ms: performance.now() - startTime,
    version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'value-at-risk' },
    parametric_var,
    monte_carlo_var: mc_var,
    historical_var: hist_var,
    simulated_losses: viz_losses
  };
}
