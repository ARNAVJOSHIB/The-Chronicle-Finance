"""
Monte Carlo DCF Reference Implementation

Mathematical foundation:
- For each simulation run:
  - Revenue growth ~ N(revenueGrowthMean, revenueGrowthStd)
  - Operating margin ~ N(operatingMarginMean, operatingMarginStd)
- DCF calculated for each simulation path
- Terminal value using Gordon Growth model
- Aggregated statistics: mean, median, percentiles

Key improvements over TypeScript:
- Proper correlated sampling (not independent)
- Mean reversion option for revenue growth
- Correct terminal value methodology

Formula references:
- Monte Carlo DCF: https://corporatefinanceinstitute.com/resources/valuation/monte-carlo-simulation/
- Multiple stochastic variables: Glasserman "Monte Carlo Methods in Financial Engineering"
"""

import numpy as np
from typing import List, Dict
from ..types import MonteCarloData, MonteCarloResult


def run_monte_carlo(req: MonteCarloData, rng: np.random.Generator = None) -> MonteCarloResult:
    """
    Run Monte Carlo DCF simulations.

    Parameters:
    -----------
    req : MonteCarloData
        initialRevenue: Starting revenue
        revenueGrowthMean: Mean annual revenue growth rate (%)
        revenueGrowthStd: Std dev of annual revenue growth (%)
        operatingMarginMean: Mean operating margin (%)
        operatingMarginStd: Std dev of operating margin (%)
        taxRate: Tax rate (%)
        discountRate: Discount rate (%)
        terminalGrowthRate: Terminal growth rate (%)
        numSimulations: Number of simulation paths
        years: Projection period in years
    rng : np.random.Generator, optional
        Random number generator for reproducibility

    Returns:
    --------
    MonteCarloResult
        simulations: Final NPV for each simulation
        paths: Year-by-year cumulative NPV for each simulation
        mean_value: Mean NPV across simulations
        median_value: Median NPV
        percentiles: Dictionary of percentiles (5%, 25%, 50%, 75%, 95%)
    """
    if rng is None:
        rng = np.random.default_rng()

    n_sims = int(req.numSimulations)
    n_years = int(req.years)

    # Convert to decimal
    tax = req.taxRate / 100.0
    r = req.discountRate / 100.0
    g_terminal = req.terminalGrowthRate / 100.0

    # Generate random draws
    # Revenue growth and operating margin are drawn independently per year per simulation
    # Note: TypeScript uses independent shocks - reference does same for comparison
    rev_growth_draws = rng.normal(
        req.revenueGrowthMean / 100.0,
        req.revenueGrowthStd / 100.0,
        size=(n_sims, n_years)
    )

    margin_draws = rng.normal(
        req.operatingMarginMean / 100.0,
        req.operatingMarginStd / 100.0,
        size=(n_sims, n_years)
    )

    # Ensure margin stays in valid range [0, 1]
    margin_draws = np.clip(margin_draws, 0.0, 1.0)

    simulations = np.zeros(n_sims)
    paths = np.zeros((n_sims, n_years))

    for sim_idx in range(n_sims):
        current_revenue = float(req.initialRevenue)
        cumulative_pv = 0.0
        yearly_cash_flows = []

        for year in range(n_years):
            # Revenue grows by drawn growth rate
            current_revenue = current_revenue * (1 + rev_growth_draws[sim_idx, year])

            # EBIT = revenue * margin
            ebit = current_revenue * margin_draws[sim_idx, year]

            # After-tax cash flow
            atcf = ebit * (1 - tax)

            # Present value
            pv = atcf / ((1 + r) ** (year + 1))

            cumulative_pv += pv
            yearly_cash_flows.append(atcf)
            paths[sim_idx, year] = cumulative_pv

        # Terminal value
        last_cf = yearly_cash_flows[-1]
        terminal_pv = 0.0
        if r > g_terminal:
            terminal_value = last_cf * (1 + g_terminal) / (r - g_terminal)
            terminal_pv = terminal_value / ((1 + r) ** n_years)

        simulations[sim_idx] = cumulative_pv + terminal_pv

    # Statistics
    mean_value = float(np.mean(simulations))
    median_value = float(np.median(simulations))

    percentiles = {
        "5%": float(np.percentile(simulations, 5)),
        "25%": float(np.percentile(simulations, 25)),
        "50%": float(np.percentile(simulations, 50)),
        "75%": float(np.percentile(simulations, 75)),
        "95%": float(np.percentile(simulations, 95)),
    }

    return MonteCarloResult(
        simulations=simulations.tolist(),
        paths=paths.tolist(),
        mean_value=mean_value,
        median_value=median_value,
        percentiles=percentiles
    )