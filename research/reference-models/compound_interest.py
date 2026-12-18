"""
Compound Interest Reference Implementation

Mathematical foundation:
- FV = P(1 + i)^N + PMT(1 + i)^N - 1 / i
where:
  - P = principal
  - r = annual rate (decimal)
  - n = compounding periods per year
  - t = years
  - N = n * t total periods
  - i = r / n period rate
  - PMT = monthly contribution
  - PMT_per_period = PMT * 12 / n

Formula reference:
https://en.wikipedia.org/wiki/Compound_interest#Rate_of_monthly_compounding
"""

import numpy as np
from typing import Dict
from ..types import CompoundInterestData, CompoundInterestResult


def run_compound_interest(req: CompoundInterestData) -> CompoundInterestResult:
    """
    Calculate compound interest with monthly contributions.

    Parameters:
    -----------
    req : CompoundInterestData
        principal: Initial investment amount
        annualRate: Annual interest rate (percentage)
        monthlyContribution: Monthly contribution amount
        compoundingFrequency: Number of compounding periods per year
        inflationRate: Annual inflation rate (percentage) - currently not used
        years: Investment time horizon in years

    Returns:
    --------
    CompoundInterestResult
        final_amount: Total amount at end of investment period
        total_contributions: Sum of all contributions made
        total_interest: Interest earned over the period
        future_values: Dictionary of year -> amount for each year
        total_compounded: Final amount (synced with final_amount)
    """
    # Convert to decimal
    r = req.annualRate / 100.0
    n = float(req.compoundingFrequency)
    t = float(req.years)
    PMT = float(req.monthlyContribution)
    P = float(req.principal)

    if r == 0:
        # Linear growth without interest
        final_amount = P + PMT * 12 * t
        total_contributions = PMT * 12 * t
        total_interest = 0.0
    else:
        # Period rate
        i = r / n
        total_periods = int(n * t)

        # Future value of principal
        fv_principal = P * (1 + i) ** total_periods

        # Monthly contribution converted to period contribution
        pmt_per_period = (PMT * 12.0) / n

        # Future value of annuity
        fv_annuity = pmt_per_period * ((1 + i) ** total_periods - 1) / i

        final_amount = fv_principal + fv_annuity

        # Calculate total contributions
        total_contributions = PMT * 12 * t

        # Calculate total interest
        total_interest = final_amount - P - total_contributions

    # Build future values dictionary per year
    future_values: Dict[int, float] = {}
    for year in range(1, int(t) + 1):
        periods = n * year
        if r == 0:
            val = P + PMT * 12 * year
        else:
            val = P * (1 + i) ** periods + pmt_per_period * ((1 + i) ** periods - 1) / i
        future_values[year] = val

    return CompoundInterestResult(
        final_amount=final_amount,
        total_contributions=total_contributions,
        total_interest=total_interest,
        future_values=future_values,
        total_compounded=final_amount
    )
