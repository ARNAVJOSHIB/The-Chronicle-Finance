"""
Geometric Brownian Motion (GBM) Reference Implementation

Mathematical foundation:
- Stock price process: dS = μS dt + σS dW
- Discrete simulation: S_t = S_{t-1} * exp((μ - 0.5*σ^2)*Δt + σ*sqrt(Δt)*Z)
  where Z ~ N(0,1)
- Δt = 1 / stepsPerYear
- N = floor(timeHorizonYears * stepsPerYear) steps

Key improvements over TypeScript:
- Proper handling of edge case when N=0
- Vectorized implementation for performance
- Uses scipy.stats for proper normal sampling

Formula references:
- Hull, "Options, Futures, and Other Derivatives", Ch. 14
- https://en.wikipedia.org/wiki/Geometric_Brownian_motion
"""

import numpy as np
from typing import List
from ..types import GBMData, GBMResult


def run_gbm(req: GBMData, rng: np.random.Generator = None) -> GBMResult:
    """
    Simulate Geometric Brownian Motion paths.

    Parameters:
    -----------
    req : GBMData
        initialPrice: Starting price S_0
        drift: Annual drift/expected return μ (percentage)
        volatility: Annual volatility σ (percentage)
        timeHorizonYears: Time horizon T in years
        stepsPerYear: Number of time steps per year
        numSimulations: Number of simulation paths M
    rng : np.random.Generator, optional
        Random number generator for reproducibility

    Returns:
    --------
    GBMResult
        paths: M x (N+1) matrix of price paths
        mean_path: Average price at each time step
        upper_band: 95th percentile (P95)
        lower_band: 5th percentile (P5)
        upper_band_68: 84th percentile (P84, ~1σ upper)
        lower_band_68: 16th percentile (P16, ~1σ lower)
        time_steps: Array of time points
    """
    if rng is None:
        rng = np.random.default_rng()

    S0 = float(req.initialPrice)
    mu = req.drift / 100.0
    sigma = req.volatility / 100.0
    T = float(req.timeHorizonYears)
    steps_per_year = int(req.stepsPerYear)
    M = int(req.numSimulations)

    # Number of steps
    N = int(np.floor(T * steps_per_year))

    if N <= 0:
        # Edge case: return single point
        time_steps = np.array([0.0])
        paths = np.full((M, 1), S0)
        mean_path = np.array([S0])
        upper_band = np.array([S0])
        lower_band = np.array([S0])
        upper_band_68 = np.array([S0])
        lower_band_68 = np.array([S0])
    else:
        dt = 1.0 / steps_per_year
        time_steps = np.linspace(0, T, N + 1)

        # Pre-generate all random normals: M x N
        Z = rng.standard_normal(size=(M, N))

        # Vectorized GBM simulation
        # S_t = S_{t-1} * exp((μ - 0.5*σ^2)*dt + σ*sqrt(dt)*Z_t)
        drift_term = (mu - 0.5 * sigma**2) * dt
        vol_term = sigma * np.sqrt(dt)

        # Compute log-returns
        log_returns = drift_term + vol_term * Z

        # Cumulative log returns
        cum_log_returns = np.cumsum(log_returns, axis=1)

        # Add initial price
        paths = S0 * np.exp(np.hstack([np.zeros((M, 1)), cum_log_returns]))

        # Statistics
        mean_path = np.mean(paths, axis=0)
        upper_band = np.percentile(paths, 95, axis=0)
        lower_band = np.percentile(paths, 5, axis=0)
        upper_band_68 = np.percentile(paths, 84, axis=0)
        lower_band_68 = np.percentile(paths, 16, axis=0)

    return GBMResult(
        paths=paths.tolist(),
        mean_path=mean_path.tolist(),
        upper_band=upper_band.tolist(),
        lower_band=lower_band.tolist(),
        upper_band_68=upper_band_68.tolist(),
        lower_band_68=lower_band_68.tolist(),
        time_steps=time_steps.tolist()
    )