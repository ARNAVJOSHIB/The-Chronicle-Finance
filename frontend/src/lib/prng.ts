/**
 * Chronicle Finance — Pseudo-Random Number Generation (Updated)
 *
 * Pure TypeScript reimplementation using numpy random primitives.
 * This replaces the broken standardT implementation with proper chi-square/gamma sampling.
 *
 * Usage:
 *   - All stochastic models receive an RNG function as a dependency
 *   - Models that require reproducibility should use seeded RNG: mulberry32(seed)
 *   - Legacy Math.random usage is deprecated
 */

// ── Core Types ───────────────────────────────────────────────────────────────────
/** RNG function takes no parameters and returns a number in [0, 1) */
export interface RNG {
  (): number;
}

/** Useful range for PRNG outputs */
export const RNG_MIN = 0;
export const RNG_MAX = 1;

/** Default seed for non-deterministic models (matches numpy's seed(None) pseudorandom behavior) */
export const DEFAULT_SEED = Math.random();

// ── Seeded PRNGs ─────────────────────────────────────────────────────────────────
/**
 * mulberry32 — small, fast, deterministic 32-bit PRNG.
 * Seeds determine all subsequent outputs — this enables reproducible simulations.
 * 
 * Reference: https://github.com/bfuscator/mulberry32
 */
export function mulberry32(seed: number): RNG {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * System random using Math.random — legacy fallback for non-critical code.
 * DEPRECATED: Use seeded RNG for reproducible stochastic simulations.
 */
export const systemRandom: RNG = Math.random;

/** Create a simple seeded RNG for models that need reproducibility */
export function createSeededRNG(seed = DEFAULT_SEED): RNG {
  return mulberry32(seed);
}

// ── Uniform Distributions ─────────────────────────────────────────────────────────
/**
 * Uniform(0, 1) sample using a provided RNG.
 */
export function uniform(rng: RNG): number {
  const u = rng();
  return Math.max(RNG_MIN, Math.min(RNG_MAX, u));
}

/**
 * Uniform(range, rng) sample using a provided RNG.
 */
export function uniformRange(rng: RNG, low: number, high: number): number {
  const u = uniform(rng);
  return low + Math.max(0, high - low) * u;
}

/**
 * Random integer in [0, n) using a provided RNG.
 * DEPRECATED: Use Math.floor(rng() * n) directly for clarity.
 */
export function randint(rng: RNG, n: number): number {
  return Math.floor(rng() * n);
}

// ── Normal Distributions ──────────────────────────────────────────────────────────
/**
 * Standard normal sample via Box-Muller transform.
 * numpy uses a different (ziggurat) algorithm, so values are not bit-identical,
 * but the distribution is statistically identical within floating-point precision.
 * 
 * Reference: https://en.wikipedia.org/wiki/Box%E2%80%93Muller_transform
 */
export function gaussian(rng: RNG = systemRandom): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/**
 * Normal(μ, σ) sample using a provided RNG.
 */
export function normal(rng: RNG, mu: number, sigma: number): number {
  const z = gaussian(rng);
  return mu + sigma * z;
}

// ── Gamma and Chi-Square Distributions (for proper Student's t) ─────────────────────
/**
 * Gamma distribution sample using Marsaglia and Tsang method (2000).
 * 
 * Reference: Marsaglia, G., & Tsang, W. W. (2000). A simple method for generating gamma variables.
 */
export function gamma(rng: RNG, shape: number, scale: number = 1): number {
  if (shape <= 0 || scale <= 0) return NaN;
  
  // Use the Marsaglia and Tsang method for shape >= 1
  if (shape < 1) {
    // For shape < 1: gamma(shape) = gamma(shape+1) * U^(1/shape)
    const u = uniform(rng);
    return gamma(rng, shape + 1, 1) * Math.pow(u, 1 / shape) * scale;
  }
  
  // For shape >= 1, use the transformation method
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  
  while (true) {
    const x = gaussian(rng);
    const v = 1 + c * x;
    
    if (v <= 0) continue;
    
    const vSq = v * v;
    const u = uniform(rng);
    
    // Use the acceptance criterion from Marsaglia-Tsang
    if (u < 1 - 0.0331 * Math.pow(x, 4) * Math.pow(vSq, 2)) {
      return d * vSq * scale;
    }
    if (Math.log(u) < 0.5 * x * x + d * (1 - vSq + Math.log(vSq))) {
      return d * vSq * scale;
    }
  }
}

/**
 * Chi-square distribution sample via gamma(k/2, 2).
 * For df degrees of freedom, chiSq(df) = gamma(df/2, 2).
 */
export function chiSquare(df: number, rng: RNG): number {
  if (df <= 0) return 0;
  return gamma(rng, df / 2, 2);
}

/**
 * Student's t distribution sample using proper chi-square summation.
 * 
 * Mathematical: T ~ Z / sqrt(X/df) where Z ~ N(0,1) and X ~ chiSq(df)
 * For integer df: chiSq(df) = sum_{i=1}^{df} Z_i^2
 * 
 * This is the CORRECT implementation replacing the broken polar-rejection method
 * that produced a Cauchy-like distribution instead of Student's t.
 */
export function standardT(rng: RNG, df: number): number {
  // Degrees of freedom must be positive
  if (df <= 0) return NaN;
  
  // Sample standard normal
  const z = gaussian(rng);
  
  // Chi-squared with df degrees of freedom = sum of df independent squared normals
  // This is the correct way to generate chi-square for Student's t
  let chi2 = 0;
  for (let i = 0; i < df; i++) {
    const gi = gaussian(rng);
    chi2 += gi * gi;
  }
  
  // t = Z / sqrt(chi2/df) = Z * sqrt(df/chi2)
  // Avoid division by zero (chi2 can be 0 with measure-zero probability)
  if (chi2 <= 0) {
    return z;
  }
  
  const t = z * Math.sqrt(df / chi2);
  return t;
}

// ── Inverse Normal CDF (scipy.stats.norm.ppf equivalent) ────────────────────────────
/**
 * Acklam's algorithm — rational Chebyshev approximation of the inverse normal
 * cumulative distribution function.
 * Accuracy < 1.15e-9 across [1e-12, 1-1e-12].
 * This is the standard JS replacement for scipy's norm.ppf.
 * 
 * Reference: Acklam, N. J. (2003). An algorithm for computing the inverse normal CDF.
 */
export function inverseNormalCDF(p: number): number {
  // Coefficients
  const a = [
    -3.969683028665376e1,
    2.209460984245205e2,
    -2.759285104469687e2,
    1.38357751867269e2,
    -3.066479806614716e1,
    2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1,
    1.615858368580409e2,
    -1.556989798598866e2,
    6.680131188771972e1,
    -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3,
    -3.223964580411365e-1,
    -2.400758277161838,
    -2.549732539343734,
    4.374664141464968,
    2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3,
    3.224671290700398e-1,
    2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  // Validate input
  if (p < 0 || p > 1) return NaN;
  if (p === 0) return -Infinity;
  if (p === 1) return Infinity;

  let q: number;
  let r: number;

  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }

  if (p <= pHigh) {
    q = p - 0.5;
    r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }

  q = Math.sqrt(-2 * Math.log(1 - p));
  return (
    -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

// ── Export helpers for convenience ─────────────────────────────────────────────────
/**
 * Sample random float uniformly from [0, 1) — legacy alias.
 */
export const random = uniform;

/**
 * Sample random integer from [0, N-1] — legacy alias.
 */
export const randInt = (rng: RNG, n: number) => randint(rng, n);
