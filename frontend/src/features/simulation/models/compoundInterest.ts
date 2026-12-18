import type { CompoundInterestData, CompoundInterestResult } from '../types';

/**
 * Compound Interest — Financial Calculator
 *
 * Calculates future value of principal plus periodic contributions
 * with compound interest over time, including inflation-adjusted (real) values.
 *
 * Formulas:
 *   Nominal future value:
 *     fv_principal = P * (1 + i)^N
 *     pmt_per_period = (PMT * 12) / n
 *     fv_annuity = pmt_per_period * ((1 + i)^N - 1) / i
 *     fv_total = fv_principal + fv_annuity
 *
 *   Real (inflation-adjusted) future value:
 *     real_fv = nominal_fv / (1 + inflation)^t
 *     real_annual_rate = (1 + r) / (1 + inflation) - 1   (Fisher approximation)
 *
 * Where:
 *   P = principal
 *   PMT = monthly contribution
 *   r = annual nominal rate (decimal)
 *   n = compounding periods per year
 *   i = r/n (rate per period)
 *   N = n * t (total periods)
 *   t = years
 *   inflation = annual inflation rate (decimal)
 *
 * The inflationRate parameter is now USED: results include real (inflation-adjusted)
 * values so users see purchasing power, not just nominal balances.
 */

// ── Model versioning metadata ────────────────────────────────────────────────────
export const COMPOUND_INTEREST_VERSION = {
  engine_version: '2.0.0',
  implementation_version: '2026-12-13',
  model_type: 'compound-interest' as const,
};

function makeResult(
  req: CompoundInterestData,
  startTime: number,
  errors: Array<{ field: string; message: string; severity: 'error' | 'warning' }>,
  data: Omit<CompoundInterestResult, keyof import('../types').SimulationResultBase>
): CompoundInterestResult {
  return {
    model_type: COMPOUND_INTEREST_VERSION.model_type,
    timestamp: new Date().toISOString(),
    input_params: { ...req },
    computation_ms: performance.now() - startTime,
    version: COMPOUND_INTEREST_VERSION,
    ...(errors.length > 0 ? { errors } : {}),
    ...data,
  };
}

export function runCompoundInterest(req: CompoundInterestData): CompoundInterestResult {
  const startTime = performance.now();

  const r = req.annualRate / 100;
  const n = req.compoundingFrequency;
  const t = req.years;
  const PMT = req.monthlyContribution;
  const P = req.principal;
  const inflation = (req.inflationRate ?? 0) / 100;

  // ── Input validation (before any variable that depends on parsed values) ──
  const errors: Array<{ field: string; message: string; severity: 'error' | 'warning' }> = [];

  if (!Number.isFinite(P) || P < 0) {
    errors.push({ field: 'principal', message: 'Principal must be a finite, non-negative number', severity: 'error' });
  }
  if (!Number.isFinite(r) || r < 0) {
    errors.push({ field: 'annualRate', message: 'Annual rate must be a finite, non-negative percentage', severity: 'error' });
  }
  if (!Number.isFinite(PMT) || PMT < 0) {
    errors.push({ field: 'monthlyContribution', message: 'Monthly contribution must be a finite, non-negative number', severity: 'error' });
  }
  if (!Number.isFinite(n) || n < 1 || !Number.isInteger(n)) {
    errors.push({ field: 'compoundingFrequency', message: 'Compounding frequency must be a positive integer (1=annual, 4=quarterly, 12=monthly)', severity: 'error' });
  }
  if (!Number.isFinite(t) || t < 0 || t > 100) {
    errors.push({ field: 'years', message: 'Years must be between 0 and 100', severity: 'error' });
  }
  if (!Number.isFinite(inflation) || inflation < 0 || inflation >= 1) {
    errors.push({ field: 'inflationRate', message: 'Inflation rate must be between 0% and 100%', severity: 'error' });
  }
  // Overflow guard: huge rate/period combos can overflow double precision
  if (Number.isFinite(r) && Number.isFinite(n) && Number.isFinite(t) && n > 0 && t > 0) {
    const exp = n * t;
    if (exp * Math.log1p(r / n) > 700) {
      errors.push({ field: 'annualRate', message: 'Rate × years combination too large — result would exceed floating-point range', severity: 'error' });
    }
  }

  if (errors.some(e => e.severity === 'error')) {
    return makeResult(req, startTime, errors, {
      final_amount: NaN,
      total_contributions: NaN,
      total_interest: NaN,
      future_values: {},
      total_compounded: NaN,
    });
  }

  const i = n > 0 ? r / n : 0;
  const total_periods = n * t;

  let final_amount = 0;
  let pmt_per_period = 0;

  if (i === 0) {
    // Zero effective per-period rate — linear growth
    final_amount = P + PMT * 12 * t;
  } else {
    const growth = Math.pow(1 + i, total_periods);
    const fv_principal = P * growth;
    pmt_per_period = (PMT * 12) / n;
    const fv_annuity = pmt_per_period * (growth - 1) / i;
    final_amount = fv_principal + fv_annuity;
  }

  // Overflow detection on computed result
  if (!Number.isFinite(final_amount)) {
    errors.push({ field: 'final_amount', message: 'Computed future value overflowed floating-point range', severity: 'error' });
    return makeResult(req, startTime, errors, {
      final_amount: NaN,
      total_contributions: NaN,
      total_interest: NaN,
      future_values: {},
      total_compounded: NaN,
    });
  }

  const total_contributions = PMT * 12 * t;
  const total_interest = final_amount - P - total_contributions;

  // Inflation-adjusted (real) values — purchasing power of the nominal amounts
  const inflation_factor = Math.pow(1 + inflation, t);
  const real_final_amount = final_amount / inflation_factor;

  const future_values: Record<number, number> = {};
  const real_future_values: Record<number, number> = {};
  for (let year = 1; year <= t; year++) {
    const periods = n * year;
    let val = 0;
    if (i === 0) {
      val = P + PMT * 12 * year;
    } else {
      const growth = Math.pow(1 + i, periods);
      val = P * growth + pmt_per_period * (growth - 1) / i;
    }
    future_values[year] = val;
    real_future_values[year] = val / Math.pow(1 + inflation, year);
  }

  return makeResult(req, startTime, errors, {
    final_amount,
    total_contributions,
    total_interest,
    future_values,
    total_compounded: final_amount,
    // Inflation-adjusted extras
    real_final_amount,
    real_total_interest: total_interest / inflation_factor,
    real_future_values,
  } as Omit<CompoundInterestResult, keyof import('../types').SimulationResultBase>);
}
