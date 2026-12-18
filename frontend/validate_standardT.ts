/**
 * Validation script for standardT implementation
 * Verifies Student's t distribution properties against theoretical values
 * 
 * Run with: npx ts-node validate_standardT.ts
 */

import { mulberry32, standardT } from './src/lib/prng';

function mean(arr: number[]): number {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function variance(arr: number[]): number {
  const m = mean(arr);
  return arr.reduce((a, b) => a + (b - m) ** 2, 0) / (arr.length - 1);
}

function skewness(arr: number[]): number {
  const m = mean(arr);
  const v = variance(arr);
  const n = arr.length;
  const sum = arr.reduce((a, b) => a + ((b - m) / Math.sqrt(v)) ** 3, 0);
  return (n / ((n - 1) * (n - 2))) * sum;
}

function kurtosis(arr: number[]): number {
  const m = mean(arr);
  const v = variance(arr);
  const n = arr.length;
  const sum = arr.reduce((a, b) => a + ((b - m) / Math.sqrt(v)) ** 4, 0);
  return ((n - 1) / ((n - 2) * (n - 3))) * ((n + 1) * sum - 3 * (n - 1) * (n - 1) + 6);
}

function percentile(arr: number[], p: number): number {
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (idx - lower) * (sorted[upper] - sorted[lower]);
}

console.log('=== standardT Numerical Validation ===\n');

const sampleSizes = [10000, 50000, 100000];
const degreesOfFreedom = [2, 3, 4, 5, 10, 30];

for (const df of degreesOfFreedom) {
  console.log(`--- df = ${df} ---`);
  
  // Theoretical values for Student's t distribution
  // Mean = 0 for df > 1, undefined for df <= 1
  // Variance = df / (df - 2) for df > 2, undefined for df <= 2
  // Skewness = 0 for df > 3
  // Excess Kurtosis = 6 / (df - 4) for df > 4
  
  const theoreticalVariance = df > 2 ? df / (df - 2) : Infinity;
  const theoreticalExcessKurtosis = df > 4 ? 6 / (df - 4) : Infinity;
  
  console.log(`Theoretical: mean=0, variance=${theoreticalVariance === Infinity ? '∞' : theoreticalVariance.toFixed(4)}, skewness=0, excess_kurtosis=${theoreticalExcessKurtosis === Infinity ? '∞' : theoreticalExcessKurtosis.toFixed(4)}`);
  
  for (const n of sampleSizes) {
    const rng = mulberry32(42 + df * 1000); // Different seed per df
    const samples = new Array(n);
    
    for (let i = 0; i < n; i++) {
      samples[i] = standardT(rng, df);
    }
    
    const sampleMean = mean(samples);
    const sampleVar = variance(samples);
    const sampleSkew = skewness(samples);
    const sampleKurt = kurtosis(samples);
    const sampleExcessKurt = sampleKurt - 3;
    
    const varError = theoreticalVariance !== Infinity ? Math.abs((sampleVar - theoreticalVariance) / theoreticalVariance) * 100 : NaN;
    const kurtError = theoreticalExcessKurtosis !== Infinity ? Math.abs((sampleExcessKurt - theoreticalExcessKurtosis) / theoreticalExcessKurtosis) * 100 : NaN;
    
    console.log(`  n=${n.toLocaleString()}: mean=${sampleMean.toFixed(6)}, var=${sampleVar.toFixed(4)} (${isNaN(varError) ? 'N/A' : varError.toFixed(1) + '%'}), skew=${sampleSkew.toFixed(4)}, excess_kurt=${sampleExcessKurt.toFixed(4)} (${isNaN(kurtError) ? 'N/A' : kurtError.toFixed(1) + '%'})`);
  }
  
  console.log();
}

// Test reproducibility
console.log('--- Reproducibility Test ---');
const rng1 = mulberry32(12345);
const rng2 = mulberry32(12345);
const samples1 = Array.from({ length: 10 }, () => standardT(rng1, 4));
const samples2 = Array.from({ length: 10 }, () => standardT(rng2, 4));
const identical = samples1.every((v, i) => v === samples2[i]);
console.log(`Same seed produces identical sequences: ${identical ? '✓ PASS' : '✗ FAIL'}`);

// Test against normal (df → ∞ should approach N(0,1))
console.log('\n--- Convergence to Normal (df=100) ---');
const rngNormal = mulberry32(999);
const normalSamples = Array.from({ length: 50000 }, () => standardT(rngNormal, 100));
const normalVar = variance(normalSamples);
console.log(`df=100 variance: ${normalVar.toFixed(4)} (should approach 1.0)`);
console.log(`df=100 mean: ${mean(normalSamples).toFixed(6)} (should approach 0)`);

// Percentile test for df=4
console.log('\n--- Percentile Accuracy (df=4) ---');
const rngPct = mulberry32(42);
const pctSamples = Array.from({ length: 100000 }, () => standardT(rngPct, 4));
const theoreticalPct = {
  '0.5%': -4.604,
  '1%': -3.747,
  '2.5%': -2.776,
  '5%': -2.132,
  '10%': -1.533,
  '25%': -0.741,
  '50%': 0,
  '75%': 0.741,
  '90%': 1.533,
  '95%': 2.132,
  '97.5%': 2.776,
  '99%': 3.747,
  '99.5%': 4.604
};

console.log('Theoretical vs Empirical percentiles (df=4):');
for (const [label, theoretical] of Object.entries(theoreticalPct)) {
  const p = parseFloat(label.replace('%', ''));
  const empirical = percentile(pctSamples, p);
  const error = Math.abs(empirical - theoretical);
  console.log(`  ${label.padStart(6)}: theoretical=${theoretical.toFixed(3)}, empirical=${empirical.toFixed(3)}, error=${error.toFixed(3)}`);
}

console.log('\n=== Validation Complete ===');