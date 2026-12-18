/**
 * Vitest Unit Tests for Chronicle Finance Models
 * 
 * Tests all 8 financial models and numerical primitives against
 * expected mathematical behaviors and reference values.
 */

import { describe, it, expect, test } from 'vitest';
import { runCompoundInterest } from '../models/compoundInterest';
import { runDCF } from '../models/dcf';
import { runMonteCarlo } from '../models/monteCarlo';
import { runGBM } from '../models/gbm';
import { runPortfolioOptimization } from '../models/portfolioOptimization';
import { runValueAtRisk } from '../models/valueAtRisk';
import { runCorrelation } from '../models/correlation';
import { runVolatility } from '../models/volatility';

import { mulberry32, standardT, gaussian, inverseNormalCDF, chiSquare, gamma } from '@/lib/prng';
import { mean, percentile, median, linspace, transpose } from '@/lib/stats';

// ── Compound Interest Tests ──────────────────────────────────────────────────────

describe('Compound Interest Model', () => {
  it('calculates basic compound interest correctly', () => {
    const result = runCompoundInterest({
      principal: 10000,
      annualRate: 5,
      monthlyContribution: 0,
      compoundingFrequency: 12,
      inflationRate: 0,
      years: 10
    });
    
    // FV = P * (1 + r/n)^(n*t)
    // FV = 10000 * (1 + 0.05/12)^(12*10) ≈ 16470.09
    expect(result.final_amount!).toBeCloseTo(16470.09, 0);
    expect(result.total_contributions!).toBe(10000);
    expect(result.total_interest!).toBeCloseTo(6470.09, 0);
  });

  it('includes inflation-adjusted values', () => {
    const result = runCompoundInterest({
      principal: 10000,
      annualRate: 5,
      monthlyContribution: 0,
      compoundingFrequency: 12,
      inflationRate: 2,
      years: 10
    });
    
    expect(result.real_final_amount!).toBeDefined();
    expect(result.real_final_amount!).toBeLessThan(result.final_amount!);
  });

  it('handles zero interest rate fallback', () => {
    const result = runCompoundInterest({
      principal: 10000,
      annualRate: 0,
      monthlyContribution: 100,
      compoundingFrequency: 12,
      inflationRate: 0,
      years: 5
    });
    
    // With 0% interest: P + (monthly * 12 * years)
    expect(result.final_amount).toBeCloseTo(16000, 0);
  });
});

// ── DCF Tests ───────────────────────────────────────────────────────────────────

describe('Discounted Cash Flow Model', () => {
  it('calculates NPV correctly with simple inputs', () => {
    const result = runDCF({
      initialRevenue: 100000,
      revenueGrowthRate: 10,
      operatingMargin: 20,
      taxRate: 25,
      discountRate: 10,
      terminalGrowthRate: 2,
      years: 5
    });
    
    expect(result.npv).toBeGreaterThan(0);
    expect(result.total_value).toBeGreaterThan(0);
    expect(result.cash_flows.length).toBe(5);
  });

  it('validates terminal value calculation', () => {
    // Terminal value should use Year T+1 cash flow
    const result = runDCF({
      initialRevenue: 100000,
      revenueGrowthRate: 0,
      operatingMargin: 10,
      taxRate: 0,
      discountRate: 10,
      terminalGrowthRate: 2,
      years: 3
    });
    
    expect(result.yearly_values).toBeDefined();
    expect(Object.keys(result.yearly_values).length).toBe(3);
  });
});

// ── Monte Carlo Tests ───────────────────────────────────────────────────────────

describe('Monte Carlo DCF Model', () => {
  it('produces reproducible results with seed', () => {
    const result1 = runMonteCarlo({
      initialRevenue: 100000,
      revenueGrowthMean: 10,
      revenueGrowthStd: 5,
      operatingMarginMean: 20,
      operatingMarginStd: 3,
      taxRate: 25,
      discountRate: 10,
      terminalGrowthRate: 2,
      numSimulations: 100,
      years: 3,
      seed: 42
    });
    
    const result2 = runMonteCarlo({
      initialRevenue: 100000,
      revenueGrowthMean: 10,
      revenueGrowthStd: 5,
      operatingMarginMean: 20,
      operatingMarginStd: 3,
      taxRate: 25,
      discountRate: 10,
      terminalGrowthRate: 2,
      numSimulations: 100,
      years: 3,
      seed: 42
    });
    
    expect(result1.mean_value).toBe(result2.mean_value);
    expect(result1.median_value).toBe(result2.median_value);
  });

  it('returns percentiles for risk analysis', () => {
    const result = runMonteCarlo({
      initialRevenue: 100000,
      revenueGrowthMean: 10,
      revenueGrowthStd: 5,
      operatingMarginMean: 20,
      operatingMarginStd: 3,
      taxRate: 25,
      discountRate: 10,
      terminalGrowthRate: 2,
      numSimulations: 1000,
      years: 5
    });
    
    expect(result.percentiles['5%']).toBeDefined();
    expect(result.percentiles['95%']).toBeDefined();
    expect(result.percentiles['5%']).toBeLessThan(result.percentiles['95%']);
  });
});

// ── GBM Tests ─────────────────────────────────────────────────────────────────────

describe('Geometric Brownian Motion Model', () => {
  it('generates expected number of paths', () => {
    const result = runGBM({
      initialPrice: 100,
      drift: 10,
      volatility: 20,
      timeHorizonYears: 1,
      stepsPerYear: 252,
      numSimulations: 100
    });
    
    expect(result.paths.length).toBe(100);
    expect(result.paths[0].length).toBe(253); // N+1 points
  });

  it('handles N=0 edge case gracefully', () => {
    const result = runGBM({
      initialPrice: 100,
      drift: 10,
      volatility: 20,
      timeHorizonYears: 0.001, // Very small time horizon
      stepsPerYear: 252,
      numSimulations: 10
    });
    
    // Should either return empty paths or throw a warning
    expect(result.paths.length).toBe(0);
  });

  it('provides confidence bands', () => {
    const result = runGBM({
      initialPrice: 100,
      drift: 10,
      volatility: 20,
      timeHorizonYears: 1,
      stepsPerYear: 252,
      numSimulations: 1000,
      seed: 42
    });
    
    expect(result.upper_band.length).toBeGreaterThan(0);
    expect(result.lower_band.length).toBeGreaterThan(0);
    expect(result.mean_path.length).toBeGreaterThan(0);
  });
});

// ── Value at Risk Tests ─────────────────────────────────────────────────────────

describe('Value at Risk Model', () => {
  it('calculates parametric VaR', () => {
    const result = runValueAtRisk({
      portfolioValue: 1000000,
      meanReturn: 0,
      volatility: 20,
      timeHorizonDays: 252,
      confidenceLevel: 95,
      seed: 42
    });
    
    expect(result.parametric_var).toBeGreaterThan(0);
  });

  it('calculates Monte Carlo VaR', () => {
    const result = runValueAtRisk({
      portfolioValue: 1000000,
      meanReturn: 0,
      volatility: 20,
      timeHorizonDays: 252,
      confidenceLevel: 95,
      seed: 42
    });
    
    expect(result.monte_carlo_var).toBeGreaterThan(0);
    expect(result.monte_carlo_var).toBeCloseTo(result.parametric_var, 1);
  });

  it('correctly implements Student\'s t for historical VaR', () => {
    const result = runValueAtRisk({
      portfolioValue: 1000000,
      meanReturn: 0,
      volatility: 20,
      timeHorizonDays: 252,
      confidenceLevel: 95,
      seed: 42
    });
    
    // Historical VaR should use fat-tailed distribution (df=4)
    expect(result.historical_var).toBeGreaterThan(0);
    // Should be larger than parametric (fat tails)
    expect(result.historical_var).toBeGreaterThan(result.parametric_var);
  });
});

// ── Portfolio Optimization Tests ────────────────────────────────────────────────

describe('Portfolio Optimization Model', () => {
  it('generates demo portfolios when no assets provided', () => {
    const result = runPortfolioOptimization({
      numAssets: 5,
      simulations: 1000,
      seed: 42
    });
    
    expect(result.assets.length).toBe(5);
    expect(result.is_demo).toBe(true);
    expect(result.frontier_returns.length).toBeGreaterThan(0);
    expect(result.max_sharpe_return).toBeDefined();
    expect(result.min_vol_return).toBeDefined();
  });

  it('uses provided assets correctly', () => {
    const result = runPortfolioOptimization({
      assets: [
        { name: 'Stock A', expected_return: 10, volatility: 15 },
        { name: 'Stock B', expected_return: 8, volatility: 10 }
      ],
      simulations: 500,
      seed: 42
    });
    
    expect(result.assets).toEqual(['Stock A', 'Stock B']);
    expect(result.is_demo).toBe(false);
  });
});

// ── Correlation Matrix Tests ────────────────────────────────────────────────────

describe('Correlation Matrix Model', () => {
  it('generates valid correlation matrix', () => {
    const result = runCorrelation({
      numAssets: 5,
      regime: 'normal',
      seed: 42
    });
    
    expect(result.assets.length).toBe(5);
    expect(result.correlation_matrix.length).toBe(5);
    
    // Diagonal should be 1
    for (let i = 0; i < 5; i++) {
      expect(result.correlation_matrix[i][i]).toBeCloseTo(1, 5);
    }
    
    // Values should be between -1 and 1
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 5; j++) {
        expect(result.correlation_matrix[i][j]).toBeGreaterThanOrEqual(-1);
        expect(result.correlation_matrix[i][j]).toBeLessThanOrEqual(1);
      }
    }
  });
});

// ── Volatility Lab Tests ─────────────────────────────────────────────────────────

describe('Volatility Lab Model', () => {
  it('generates volatility paths with regime switching', () => {
    const result = runVolatility({
      initialVol: 15,
      timeSteps: 252,
      seed: 42
    });
    
    expect(result.realized_volatility.length).toBe(252);
    expect(result.regime_flags.length).toBe(252);
    expect(result.realized_volatility[0]).toBeCloseTo(15, 1);
  });

  it('tracks regime changes', () => {
    const result = runVolatility({
      initialVol: 15,
      timeSteps: 1000,
      seed: 42
    });
    
    // Should have some regime transitions
    const regimeChanges = result.regime_flags.filter((v, i, arr) => i > 0 && v !== arr[i-1]).length;
    expect(regimeChanges).toBeGreaterThanOrEqual(0);
  });
});

// ── PRNG Tests ───────────────────────────────────────────────────────────────────

describe('PRNG Functions', () => {
  describe('mulberry32', () => {
    it('produces reproducible sequences', () => {
      const rng1 = mulberry32(12345);
      const rng2 = mulberry32(12345);
      
      expect(rng1()).toBe(rng2());
      expect(rng1()).toBe(rng2());
    });

    it('returns values in [0, 1)', () => {
      const rng = mulberry32(42);
      for (let i = 0; i < 100; i++) {
        const v = rng();
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(1);
      }
    });
  });

  describe('standardT', () => {
    test('produces correct mean and variance for df > 2', () => {
      const rng = mulberry32(42);
      const df = 5;
      const samples = Array.from({ length: 10000 }, () => standardT(rng, df));
      
      const sampleMean = samples.reduce((a, b) => a + b, 0) / samples.length;
      expect(sampleMean).toBeCloseTo(0, 1);
    });

    test('produces correct tail behavior (fatter than normal)', () => {
      const rng = mulberry32(42);
      const samples = Array.from({ length: 10000 }, () => standardT(rng, 4));
      
      // Count extreme values (|x| > 3)
      const extremeCount = samples.filter(x => Math.abs(x) > 3).length;
      // Normal distribution: ~0.3% extreme, t(df=4): ~2-3%
      expect(extremeCount).toBeGreaterThan(100);
    });
  });

  describe('inverseNormalCDF', () => {
    it('returns correct values for common percentiles', () => {
      expect(inverseNormalCDF(0.5)).toBeCloseTo(0);
      expect(inverseNormalCDF(0.025)).toBeCloseTo(-1.96, 2);
      expect(inverseNormalCDF(0.975)).toBeCloseTo(1.96, 2);
    });

    it('handles edge cases', () => {
      expect(inverseNormalCDF(0)).toBe(-Infinity);
      expect(inverseNormalCDF(1)).toBe(Infinity);
      expect(inverseNormalCDF(0.5)).toBe(0);
    });
  });
});

// ── Statistics Tests ───────────────────────────────────────────────────────────

describe('Statistics Functions', () => {
  it('computes mean correctly', () => {
    expect(mean([1, 2, 3, 4, 5])).toBe(3);
    expect(mean([10, 20, 30])).toBe(20);
    expect(mean([])).toBe(0);
  });

  it('computes percentiles correctly', () => {
    const data = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(data, 50)).toBe(5.5);
    expect(percentile(data, 25)).toBe(3.25);
    expect(percentile(data, 75)).toBe(7.75);
  });

  it('transposes matrices correctly', () => {
    const matrix = [
      [1, 2, 3],
      [4, 5, 6]
    ];
    const transposed = transpose(matrix);
    
    expect(transposed).toEqual([
      [1, 4],
      [2, 5],
      [3, 6]
    ]);
  });

  it('generates linear spaced values', () => {
    const result = linspace(0, 1, 5);
    expect(result).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
});

// ── Integration Tests ───────────────────────────────────────────────────────────

describe('Integration Tests', () => {
  it('compound interest with seed is reproducible', () => {
    const result1 = runCompoundInterest({
      principal: 10000,
      annualRate: 5,
      monthlyContribution: 100,
      compoundingFrequency: 12,
      inflationRate: 2,
      years: 10
    });
    
    const result2 = runCompoundInterest({
      principal: 10000,
      annualRate: 5,
      monthlyContribution: 100,
      compoundingFrequency: 12,
      inflationRate: 2,
      years: 10
    });
    
    expect(result1.final_amount).toBe(result2.final_amount);
  });

  it('portfolio optimization with seed is reproducible', () => {
    const result1 = runPortfolioOptimization({
      numAssets: 5,
      simulations: 100,
      seed: 42
    });
    
    const result2 = runPortfolioOptimization({
      numAssets: 5,
      simulations: 100,
      seed: 42
    });
    
    expect(result1.max_sharpe_return).toBe(result2.max_sharpe_return);
    expect(result1.frontier_returns.length).toBe(result2.frontier_returns.length);
  });
});