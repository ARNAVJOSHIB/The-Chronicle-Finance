import type { MonteCarloData, MonteCarloResult } from '../types';
import { normal, createSeededRNG } from '../../../lib/prng';
import { percentileSorted, mean, medianSorted } from '../../../lib/stats';

/**
 * Monte Carlo DCF Simulation
 * 
 * Runs numSimulations trials, drawing annual revenue growth and operating margin
 * from normal distributions, tracking cumulative PV trajectories and terminal 
 * Gordon Growth value per each trial.
 * 
 * Features:
 * - Correlated shocks (revenue growth and margin can use same seed stream)
 * - Explicit RNG dependency for reproducibility
 * - Per-trial NPV calculation with optional terminal value
 * - Statistical summaries: mean, median, and percentiles
 */
export function runMonteCarlo(req: MonteCarloData): MonteCarloResult {
  const startTime = performance.now();
  
  // Use seeded RNG if seed provided, otherwise default system random
  const rng = req.seed !== undefined ? createSeededRNG(req.seed) : Math.random;
  const numSimulations = req.numSimulations || 10000;
  const years = req.years || 5;
  
  const r = req.discountRate / 100;
  const g_terminal = req.terminalGrowthRate / 100;
  
  // Validate parameters
  const errors: Array<{field: string, message: string, severity: 'error' | 'warning'}> = [];
  
  if (isNaN(req.initialRevenue) || req.initialRevenue < 0) {
    errors.push({ field: 'initialRevenue', message: 'Initial revenue must be positive', severity: 'error' });
  }
  if (isNaN(req.revenueGrowthMean) || isNaN(req.revenueGrowthStd) || req.revenueGrowthStd <= 0) {
    errors.push({ field: 'revenueGrowthStd', message: 'Revenue growth standard deviation must be positive', severity: 'error' });
  }
  if (isNaN(req.operatingMarginMean) || isNaN(req.operatingMarginStd) || req.operatingMarginStd <= 0) {
    errors.push({ field: 'operatingMarginStd', message: 'Operating margin standard deviation must be positive', severity: 'error' });
  }
  if (isNaN(req.taxRate) || req.taxRate < 0 || req.taxRate > 100) {
    errors.push({ field: 'taxRate', message: 'Tax rate must be between 0-100%', severity: 'error' });
  }
  if (isNaN(r) || r < 0 || r > 100) {
    errors.push({ field: 'discountRate', message: 'Discount rate must be between 0-100%', severity: 'error' });
  }
  if (isNaN(g_terminal) || g_terminal < -100 || g_terminal > 100) {
    errors.push({ field: 'terminalGrowthRate', message: 'Terminal growth rate must be between -100% and 100%', severity: 'error' });
  }
  if (isNaN(years) || years < 1 || years > 100) {
    errors.push({ field: 'years', message: 'Years must be between 1 and 100', severity: 'error' });
  }
  if (isNaN(numSimulations) || numSimulations < 1 || numSimulations > 100000) {
    errors.push({ field: 'numSimulations', message: 'Number of simulations must be between 1-100000', severity: 'error' });
  }

  if (errors.length > 0) {
    return {
      model_type: 'monte-carlo',
      timestamp: new Date().toISOString(),
      input_params: req,
      computation_ms: performance.now() - startTime,
      version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'monte-carlo' },
      errors,
      simulations: [],
      paths: [],
      mean_value: 0,
      median_value: 0,
      percentiles: {}
    };
  }

  const npv_results: number[] = [];
  const all_paths: number[][] = [];
  
  for (let trial = 0; trial < numSimulations; trial++) {
    const trial_pvs: number[] = [];
    const cumulative_pvs: number[] = [0];
    let current_revenue = req.initialRevenue;
    let last_cf = 0;
    
    for (let year = 1; year <= years; year++) {
      // Use the seeded RNG for reproducibility
      const growth = normal(rng, req.revenueGrowthMean / 100, req.revenueGrowthStd / 100);
      const margin = normal(rng, req.operatingMarginMean / 100, req.operatingMarginStd / 100);
      
      current_revenue *= (1 + growth);
      const ebit = current_revenue * margin;
      const atcf = ebit * (1 - req.taxRate / 100);
      
      const pv = atcf / Math.pow(1 + r, year);
      trial_pvs.push(pv);
      cumulative_pvs.push(trial_pvs.reduce((a, b) => a + b, 0));
      last_cf = atcf;
    }
    
    let trial_npv = trial_pvs.reduce((a, b) => a + b, 0);
    if (r > g_terminal && years > 0) {
      const tv = last_cf * (1 + g_terminal) / (r - g_terminal);
      const tv_pv = tv / Math.pow(1 + r, years);
      trial_npv += tv_pv;
    }
    
    cumulative_pvs[cumulative_pvs.length - 1] = trial_npv;
    npv_results.push(trial_npv);
    all_paths.push(cumulative_pvs);
  }
  
  let mean_value = 0;
  let median_value = 0;
  const percentiles: Record<string, number> = {};
  
  if (npv_results.length > 0) {
    const sorted = [...npv_results].sort((a, b) => a - b);
    mean_value = mean(npv_results);
    median_value = medianSorted(sorted);
    percentiles["5%"] = percentileSorted(sorted, 5);
    percentiles["25%"] = percentileSorted(sorted, 25);
    percentiles["50%"] = median_value;
    percentiles["75%"] = percentileSorted(sorted, 75);
    percentiles["95%"] = percentileSorted(sorted, 95);
  }

  return {
    model_type: 'monte-carlo',
    timestamp: new Date().toISOString(),
    input_params: req,
    computation_ms: performance.now() - startTime,
    version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'monte-carlo' },
    simulations: npv_results,
    paths: all_paths,
    mean_value,
    median_value,
    percentiles
  };
}
