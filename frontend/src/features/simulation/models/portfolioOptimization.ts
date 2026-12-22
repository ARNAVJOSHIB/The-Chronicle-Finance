import type { PortfolioOptData, PortfolioOptResult } from '../types';
import { uniform, uniformRange, gaussian, createSeededRNG } from '../../../lib/prng';
import { linspace, quadForm } from '../../../lib/stats';

/**
 * Portfolio Optimization Model
 * 
 * Generates random portfolios and evaluates their risk/return profiles.
 * 
 * Key Features:
 * - Generates n demo assets with random expected returns and volatilities
 * - Users can also provide their own asset definitions
 * - Builds a positive semi-definite correlation matrix from Gaussian base
 * - Generates efficient frontier via random portfolio sampling
 * - Identifies Max Sharpe and Min Volatility portfolios
 * - Provides 30-bin efficient frontier with linear fallback
 * 
 * Note: This is a MARKOVITZ-style simulation, NOT a QP optimizer.
 * True portfolio optimization requires quadratic programming to maximize 
 * Sharpe ratio or minimize volatility subject to constraints. 
 * 
 * Reference: Markowitz, H. "Portfolio Selection" (1952).
 */
export function runPortfolioOptimization(req: PortfolioOptData): PortfolioOptResult {
  const startTime = performance.now();
  
  const numAssets = req.numAssets || 5;
  const riskFreeRate = (req.riskFreeRate ?? 2.0) / 100.0;
  const numPortfolios = req.simulations || 3000;
  let is_demo = false;
  
  // Input validation
  const errors: Array<{field: string, message: string, severity: 'error' | 'warning'}> = [];
  
  if (isNaN(numAssets) || numAssets < 1 || numAssets > 50) {
    errors.push({ field: 'numAssets', message: 'Number of assets must be between 1-50', severity: 'error' });
  }
  if (isNaN(riskFreeRate) || riskFreeRate < 0 || riskFreeRate > 1) {
    errors.push({ field: 'riskFreeRate', message: 'Risk-free rate must be between 0-100%', severity: 'error' });
  }
  if (isNaN(numPortfolios) || numPortfolios < 1 || numPortfolios > 100000) {
    errors.push({ field: 'simulations', message: 'Number of portfolios must be between 1-100000', severity: 'error' });
  }
  if (req.assets && req.assets.length > 0 && req.assets.length > 50) {
    errors.push({ field: 'assets', message: 'Maximum 50 assets allowed', severity: 'error' });
  }

  if (errors.length > 0) {
    return {
      model_type: 'portfolio-optimization',
      timestamp: new Date().toISOString(),
      input_params: req,
      computation_ms: performance.now() - startTime,
      version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'portfolio-optimization' },
      errors,
      assets: [],
      expected_returns: [],
      volatilities: [],
      correlation_matrix: [],
      frontier_returns: [],
      frontier_volatilities: [],
      scatter_returns: [],
      scatter_volatilities: [],
      scatter_sharpes: [],
      max_sharpe_weights: [],
      max_sharpe_return: 0,
      max_sharpe_vol: 0,
      min_vol_weights: [],
      min_vol_return: 0,
      min_vol_vol: 0,
      is_demo: false
    };
  }

  let n = numAssets;
  const assets: string[] = [];
  const returns: number[] = [];
  const vols: number[] = [];

  if (req.assets && req.assets.length > 0) {
    n = req.assets.length;
    assets.push(...req.assets.map(a => a.name));
    returns.push(...req.assets.map(a => {
      const r = a.expected_return / 100.0;
      return isNaN(r) || r < -1 || r > 1 ? 0.05 : r; // Default 5% if invalid
    }));
    vols.push(...req.assets.map(a => {
      const v = a.volatility / 100.0;
      return isNaN(v) || v < 0 || v > 2 ? 0.15 : v; // Default 15% if invalid
    }));
  } else {
    is_demo = true;
    for (let i = 0; i < n; i++) {
      assets.push(`Asset ${String.fromCharCode(65 + i)}`);
      // Use seeded RNG for reproducible demo assets
      const demo_return = uniformRange(createSeededRNG(i), 0.03, 0.15);
      const demo_vol = uniformRange(createSeededRNG(i + 1000), 0.10, 0.35);
      returns.push(demo_return);
      vols.push(demo_vol);
    }
  }

  // Build correlation matrix from Gaussian base
  const seedBase = req.seed !== undefined ? req.seed : Date.now();
  const rng = createSeededRNG(seedBase);
  
  // Generate base correlation matrix using Gaussian draws
  const A: number[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => gaussian(rng))
  );

  const cov: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let sum = 0;
      for (let k = 0; k < n; k++) sum += A[i][k] * A[j][k];
      cov[i][j] = sum;
    }
  }

  const d = cov.map((row, i) => row[i]);
  const corr: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const denom = Math.sqrt(d[i] * d[j]);
      corr[i][j] = denom > 0 ? cov[i][j] / denom : 0; // Guard against zero std dev
    }
  }

  // Build covariance matrix from volatilities and correlation
  const cov_matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      cov_matrix[i][j] = vols[i] * vols[j] * corr[i][j];
    }
  }

  // Generate random portfolios with normalized weights
  const num_ports = numPortfolios;
  const ret_arr: number[] = new Array(num_ports);
  const vol_arr: number[] = new Array(num_ports);
  const sharpe_arr: number[] = new Array(num_ports);
  const all_weights: number[][] = [];

  // Long-only constraint: use Dirichlet(alpha=1) for uniform simplex sampling
  // This ensures all weights >= 0 and sum to 1
  for (let i = 0; i < num_ports; i++) {
    // Generate n independent Exponential(1) variates via -ln(U)
    const w = Array.from({ length: n }, () => -Math.log(uniform(rng)));
    const sumW = w.reduce((a, b) => a + b, 0);
    const weights = w.map(v => v / sumW); // All positive, sum to 1
    all_weights.push(weights);

    // Portfolio expected return
    const port_ret = returns.reduce((sum, r, idx) => sum + r * weights[idx], 0);
    // Portfolio volatility using covariance quadratic form
    const port_vol = Math.sqrt(quadForm(cov_matrix, weights));

    ret_arr[i] = port_ret;
    vol_arr[i] = port_vol;
    sharpe_arr[i] = (port_ret - riskFreeRate) / (port_vol > 0 ? port_vol : 0.001);
  }

  // Find Max Sharpe and Min Volatility portfolios
  let max_sr_idx = 0;
  let min_vol_idx = 0;
  for (let i = 1; i < num_ports; i++) {
    if (sharpe_arr[i] > sharpe_arr[max_sr_idx]) max_sr_idx = i;
    if (vol_arr[i] < vol_arr[min_vol_idx]) min_vol_idx = i;
  }

  const max_sr_ret = ret_arr[max_sr_idx];
  const max_sr_vol = vol_arr[max_sr_idx];
  const max_sr_w = all_weights[max_sr_idx];

  const min_vol_ret = ret_arr[min_vol_idx];
  const min_vol_vol = vol_arr[min_vol_idx];
  const min_vol_w = all_weights[min_vol_idx];

  // Efficient Frontier - 30-bin construction
  const frontier_returns: number[] = [];
  const frontier_volatilities: number[] = [];

  const sortedPorts = ret_arr.map((ret, idx) => ({ ret, vol: vol_arr[idx] }))
    .sort((a, b) => a.ret - b.ret);

  const min_vol_ret_val = sortedPorts[0].ret;
  const max_ret_val = sortedPorts[sortedPorts.length - 1].ret;
  
  // Generate 30 target returns spanning the range
  const target_returns = linspace(min_vol_ret_val, max_ret_val, 30);

  for (const tr of target_returns) {
    let best_vol = Infinity;
    for (const p of sortedPorts) {
      if (p.ret >= tr - 0.001 && p.ret <= tr + 0.001) { // 0.1% tolerance
        if (p.vol < best_vol) {
          best_vol = p.vol;
        }
      }
    }
    if (best_vol !== Infinity) {
      frontier_returns.push(tr);
      frontier_volatilities.push(best_vol);
    }
  }

  // Fallback if frontier has fewer than 5 points
  if (frontier_returns.length < 5) {
    frontier_returns.length = 0;
    frontier_volatilities.length = 0;
    const min_vol_base = min_vol_vol;
    for (const tr of target_returns) {
      frontier_returns.push(tr);
      const frac = (tr - min_vol_ret_val) / (max_ret_val - min_vol_ret_val || 1);
      const max_ret_port = sortedPorts[sortedPorts.length - 1];
      frontier_volatilities.push(min_vol_base + frac * (max_ret_port.vol - min_vol_base));
    }
  }

  return {
    model_type: 'portfolio-optimization',
    timestamp: new Date().toISOString(),
    input_params: req,
    computation_ms: performance.now() - startTime,
    version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'portfolio-optimization' },
    assets,
    expected_returns: returns,
    volatilities: vols,
    correlation_matrix: corr,
    frontier_returns,
    frontier_volatilities,
    scatter_returns: ret_arr,
    scatter_volatilities: vol_arr,
    scatter_sharpes: sharpe_arr,
    max_sharpe_weights: max_sr_w,
    max_sharpe_return: max_sr_ret,
    max_sharpe_vol: max_sr_vol,
    min_vol_weights: min_vol_w,
    min_vol_return: min_vol_ret,
    min_vol_vol: min_vol_vol,
    is_demo
  };
}
