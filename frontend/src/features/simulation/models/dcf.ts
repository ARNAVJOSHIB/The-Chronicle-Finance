import type { DCFData, DCFResult } from '../types';

/**
 * Discounted Cash Flow (DCF) Model
 * 
 * Projects revenue at revenueGrowthRate, calculates EBITDA, and discounts 
 * each year's after-tax cash flow at discountRate. Adds Gordon Growth terminal 
 * value when discountRate > terminalGrowthRate (per classic Graham-Dodd).
 * 
 * Gordon Growth Terminal Value Formula:
 *   terminal_value = last_cf * (1 + g) / (r - g)
 *   where g = terminalGrowthRate (as decimal)
 *         r = discountRate (as decimal)
 * 
 * The terminal value represents the PV of all cash flows beyond the explicit forecast 
 * period, assuming perpetual growth at rate g.
 * 
 * Reference: Damodaran, A. "Investment Valuation", Chapter on DCF valuation.
 */
export function runDCF(req: DCFData, rng?: () => number): DCFResult {
  const startTime = performance.now();
  
  // Input validation
  const errors: Array<{field: string, message: string, severity: 'error' | 'warning'}> = [];
  
  if (isNaN(req.initialRevenue) || req.initialRevenue < 0) {
    errors.push({ field: 'initialRevenue', message: 'Initial revenue must be positive', severity: 'error' });
  }
  if (isNaN(req.revenueGrowthRate) || req.revenueGrowthRate < -100) {
    errors.push({ field: 'revenueGrowthRate', message: 'Revenue growth rate must be > -100%', severity: 'error' });
  }
  if (isNaN(req.operatingMargin) || req.operatingMargin < 0 || req.operatingMargin > 100) {
    errors.push({ field: 'operatingMargin', message: 'Operating margin must be between 0-100%', severity: 'error' });
  }
  if (isNaN(req.taxRate) || req.taxRate < 0 || req.taxRate > 100) {
    errors.push({ field: 'taxRate', message: 'Tax rate must be between 0-100%', severity: 'error' });
  }
  const r = req.discountRate / 100;
  if (isNaN(r) || r < 0 || r > 100) {
    errors.push({ field: 'discountRate', message: 'Discount rate must be between 0-100%', severity: 'error' });
  }
  const g_terminal = req.terminalGrowthRate / 100;
  if (isNaN(g_terminal) || g_terminal < -100 || g_terminal > 100) {
    errors.push({ field: 'terminalGrowthRate', message: 'Terminal growth rate must be between -100% and 100%', severity: 'error' });
  }
  if (isNaN(req.years) || req.years < 1 || req.years > 100) {
    errors.push({ field: 'years', message: 'Years must be between 1 and 100', severity: 'error' });
  }

  if (errors.length > 0) {
    return {
      model_type: 'discounted-cash-flow',
      timestamp: new Date().toISOString(),
      input_params: req,
      computation_ms: performance.now() - startTime,
      version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'discounted-cash-flow' },
      errors,
      npv: 0,
      cash_flows: [],
      present_value: 0,
      total_value: 0,
      yearly_values: {}
    };
  }

  const r_decimal = req.discountRate / 100;
  const g_terminal_decimal = req.terminalGrowthRate / 100;
  
  let current_revenue = req.initialRevenue;
  let last_cf = 0;

  const cash_flows: number[] = [];
  const present_values: number[] = [];
  const yearly_values: Record<number, {
    revenue: number;
    operating_income: number;
    after_tax_income: number;
    present_value: number;
  }> = {};

  for (let i = 1; i <= req.years; i++) {
    // Revenue growth
    current_revenue *= (1 + req.revenueGrowthRate / 100);
    
    const ebit = current_revenue * (req.operatingMargin / 100);
    const atcf = ebit * (1 - req.taxRate / 100);
    
    // Discount factor: 1/(1+r)^i
    const pv = atcf / Math.pow(1 + r_decimal, i);
    
    cash_flows.push(atcf);
    present_values.push(pv);
    last_cf = atcf;
    
    yearly_values[i] = {
      revenue: current_revenue,
      operating_income: ebit,
      after_tax_income: atcf,
      present_value: pv
    };
  }

  const sum_present_values = present_values.reduce((a, b) => a + b, 0);
  
  let terminal_pv = 0;
  let npv = sum_present_values;
  
  // Gordon Growth Terminal Value: requires r > g_terminal
  // The terminal value is the PV of a growing perpetuity starting from year T+1
  // where the first terminal CF = last_cf * (1 + g_terminal)
  // Formula: TV = last_cf * (1 + g) / (r - g), then PV_TV = TV / (1 + r)^years
  if (r_decimal > g_terminal_decimal && req.years > 0) {
    // CORRECTED: Terminal value uses Year T+1 cash flow, not Year T
    // last_cf is the Year T cash flow
    // Terminal CF at Year T+1 = last_cf * (1 + g_terminal)
    const terminal_cf = last_cf * (1 + g_terminal_decimal);
    const terminal_value = terminal_cf / (r_decimal - g_terminal_decimal);
    terminal_pv = terminal_value / Math.pow(1 + r_decimal, req.years);
    npv += terminal_pv;
  }

  return {
    model_type: 'discounted-cash-flow',
    timestamp: new Date().toISOString(),
    input_params: req,
    computation_ms: performance.now() - startTime,
    version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'discounted-cash-flow' },
    npv,
    cash_flows,
    present_value: sum_present_values,
    total_value: npv,
    yearly_values
  };
}
