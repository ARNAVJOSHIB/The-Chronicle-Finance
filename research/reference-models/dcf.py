"""
Discounted Cash Flow (DCF) Reference Implementation

Mathematical foundation:
- Cash Flow at time t: CF_t = Revenue_t * (1 - tax_rate)
  where Revenue_t = Revenue_0 * (1 + g)^t
- Present Value: PV_t = CF_t / (1 + r)^t
- Terminal Value: TV = CF_T * (1 + g_terminal) / (r - g_terminal)
- Terminal PV: TV_pv = TV / (1 + r)^T
- NPV = sum(PV_1 to PV_T) + TV_pv

Note: The TypeScript implementation has an off-by-one error in terminal value.
Reference uses correct formula: terminal value uses Year T CF, discounted to period T.

Formula references:
- Gordon Growth Model: https://en.wikipedia.org/wiki/Gordon_growth_model
- DCF methodology: https://www.investopedia.com/terms/d/dcf.asp
"""

import numpy as np
from typing import Dict, Any
from ..types import DCFData, DCFResult


def run_dcf(req: DCFData) -> DCFResult:
    """
    Calculate Discounted Cash Flow valuation.

    Parameters:
    -----------
    req : DCFData
        initialRevenue: Starting revenue (Year 0)
        revenueGrowthRate: Annual revenue growth rate (percentage)
        operatingMargin: EBIT as % of revenue
        taxRate: Tax rate as percentage of EBIT
        discountRate: Discount rate / cost of capital (percentage)
        terminalGrowthRate: Long-term growth rate for terminal value
        years: Projection period in years

    Returns:
    --------
    DCFResult
        npv: Net Present Value
        cash_flows: List of annual after-tax cash flows
        present_value: Sum of PV of cash flows (excludes terminal)
        total_value: NPV including terminal value
        yearly_values: Dict of year -> revenue, ebit, atcf, pv
    """
    r = req.discountRate / 100.0
    g_terminal = req.terminalGrowthRate / 100.0
    g = req.revenueGrowthRate / 100.0
    margin = req.operatingMargin / 100.0
    tax = req.taxRate / 100.0

    cash_flows: list = []
    present_values: list = []
    yearly_values: Dict[int, Dict[str, float]] = {}

    current_revenue = float(req.initialRevenue)
    last_cf = 0.0

    for i in range(1, int(req.years) + 1):
        # Revenue grows from previous year
        current_revenue = current_revenue * (1 + g)

        # EBIT = revenue * operating margin
        ebit = current_revenue * margin

        # After-tax cash flow = EBIT * (1 - tax)
        atcf = ebit * (1 - tax)

        # Present value at time 0
        pv = atcf / ((1 + r) ** i)

        cash_flows.append(atcf)
        present_values.append(pv)
        last_cf = atcf

        yearly_values[i] = {
            "revenue": current_revenue,
            "operating_income": ebit,
            "after_tax_income": atcf,
            "present_value": pv
        }

    # Sum of present values
    sum_present_values = sum(present_values)

    # Terminal value (Gordon Growth)
    terminal_pv = 0.0
    npv = sum_present_values

    if r > g_terminal and req.years > 0:
        # Terminal value at end of projection period
        terminal_value = last_cf * (1 + g_terminal) / (r - g_terminal)

        # Discount terminal value to present
        terminal_pv = terminal_value / ((1 + r) ** req.years)
        npv += terminal_pv

    return DCFResult(
        npv=npv,
        cash_flows=cash_flows,
        present_value=sum_present_values,
        total_value=npv,
        yearly_values=yearly_values
    )