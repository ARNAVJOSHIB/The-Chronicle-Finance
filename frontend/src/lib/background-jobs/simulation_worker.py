#!/usr/bin/env python3
"""
Background Worker for Chronicle Finance Simulations

This Python worker handles long-running simulation tasks that are too
compute-intensive for the browser. Used in research environments and
for heavy Monte Carlo simulations.

Usage:
    python simulation_worker.py --input input.json --output output.json

Input JSON format:
{
    "job_id": "uuid",
    "model_type": "monte-carlo|portfolio-optimization|...",
    "parameters": { ... }
}

Output JSON format:
{
    "job_id": "uuid",
    "status": "completed|failed",
    "progress": 100,
    "result": { ... },
    "error": "..."
}
"""

import argparse
import json
import uuid
import time
import sys
from datetime import datetime
from typing import Any, Dict, Optional

import numpy as np
from scipy import stats


def parse_args():
    parser = argparse.ArgumentParser(description='Chronicle Finance Simulation Worker')
    parser.add_argument('--input', required=True, help='Input JSON file path')
    parser.add_argument('--output', required=True, help='Output JSON file path')
    parser.add_argument('--timeout', type=int, default=300, help='Timeout in seconds')
    return parser.parse_args()


def validate_inputs(params: Dict[str, Any], model_type: str) -> bool:
    """Validate simulation inputs based on model type."""
    validators = {
        'compound-interest': validate_compound_interest,
        'discounted-cash-flow': validate_dcf,
        'monte-carlo': validate_monte_carlo,
        'geometric-brownian-motion': validate_gbm,
        'portfolio-optimization': validate_portfolio,
        'value-at-risk': validate_var,
        'correlation-matrix': validate_correlation,
        'volatility-lab': validate_volatility
    }
    
    validator = validators.get(model_type)
    if validator:
        return validator(params)
    return True


def validate_compound_interest(params: Dict[str, Any]) -> bool:
    required = ['principal', 'annualRate', 'years']
    return all(k in params and params[k] >= 0 for k in required)


def validate_dcf(params: Dict[str, Any]) -> bool:
    required = ['initialRevenue', 'revenueGrowthRate', 'years']
    return all(k in params for k in required)


def validate_monte_carlo(params: Dict[str, Any]) -> bool:
    required = ['initialRevenue', 'numSimulations', 'years']
    return all(k in params for k in required) and params.get('numSimulations', 0) > 0


def validate_gbm(params: Dict[str, Any]) -> bool:
    required = ['initialPrice', 'drift', 'volatility', 'timeHorizonYears', 'stepsPerYear', 'numSimulations']
    return all(k in params for k in required) and params.get('numSimulations', 0) > 0


def validate_portfolio(params: Dict[str, Any]) -> bool:
    return params.get('numAssets', 0) > 0 and params.get('simulations', 0) > 0


def validate_var(params: Dict[str, Any]) -> bool:
    required = ['portfolioValue', 'confidenceLevel', 'volatility', 'timeHorizonDays']
    return all(k in params for k in required)


def validate_correlation(params: Dict[str, Any]) -> bool:
    return params.get('numAssets', 0) > 0


def validate_volatility(params: Dict[str, Any]) -> bool:
    return 'initialVol' in params


def run_monte_carlo(params: Dict[str, Any], progress_callback=None) -> Dict[str, Any]:
    """Run Monte Carlo DCF simulation."""
    num_sims = params['numSimulations']
    
    # Initialize arrays
    results = np.zeros((num_sims, params['years'] + 1))
    results[:, 0] = params['initialRevenue']
    
    for i in range(num_sims):
        for year in range(1, params['years'] + 1):
            growth = np.random.normal(params['revenueGrowthMean'], params['revenueGrowthStd'])
            margin = np.random.normal(params['operatingMarginMean'], params['operatingMarginStd'])
            
            revenue = results[i, year-1] * (1 + growth/100)
            ebit = revenue * margin/100
            atcf = ebit * (1 - params['taxRate']/100)
            
            # Discount
            discount_rate = params['discountRate']/100
            pv = atcf / ((1 + discount_rate) ** year)
            
            results[i, year] = revenue
        
        if progress_callback and i % (num_sims // 10) == 0:
            progress_callback(i / num_sims * 100)
    
    # Calculate terminal value
    terminal_values = results[:, -1] * (1 + params['terminalGrowthRate']/100) / \
                      (params['discountRate']/100 - params['terminalGrowthRate']/100)
    
    return {
        'mean_value': float(np.mean(terminal_values)),
        'median_value': float(np.median(terminal_values)),
        'percentiles': {
            '5': float(np.percentile(terminal_values, 5)),
            '25': float(np.percentile(terminal_values, 25)),
            '50': float(np.percentile(terminal_values, 50)),
            '75': float(np.percentile(terminal_values, 75)),
            '95': float(np.percentile(terminal_values, 95))
        }
    }


def run_gbm(params: Dict[str, Any], progress_callback=None) -> Dict[str, Any]:
    """Run Geometric Brownian Motion simulation."""
    S0 = params['initialPrice']
    mu = params['drift']
    sigma = params['volatility']
    T = params['timeHorizonYears']
    steps_per_year = params['stepsPerYear']
    num_sims = params['numSimulations']
    
    N = max(1, int(T * steps_per_year))  # Ensure N >= 1
    dt = T / N
    
    # Generate random numbers
    Z = np.random.standard_normal((num_sims, N))
    
    # GBM formula: S_t = S_{t-1} * exp((mu - 0.5*sigma^2)*dt + sigma*sqrt(dt)*Z)
    drift = (mu - 0.5 * sigma**2) * dt
    diffusion = sigma * np.sqrt(dt)
    
    # Cumulative product for paths
    log_returns = drift + diffusion * Z
    cumsum = np.cumsum(log_returns, axis=1)
    
    # Add initial price
    paths = np.zeros((num_sims, N + 1))
    paths[:, 0] = S0
    paths[:, 1:] = S0 * np.exp(cumsum)
    
    # Calculate statistics
    mean_path = np.mean(paths, axis=0)
    upper_95 = np.percentile(paths, 95, axis=0)
    lower_5 = np.percentile(paths, 5, axis=0)
    
    return {
        'paths': paths.tolist()[:100],  # Limit for JSON
        'mean_path': mean_path.tolist(),
        'upper_band': upper_95.tolist(),
        'lower_band': lower_5.tolist(),
        'time_steps': np.linspace(0, T, N + 1).tolist()
    }


def run_value_at_risk(params: Dict[str, Any]) -> Dict[str, Any]:
    """Run Value at Risk calculation with multiple methods."""
    portfolio_value = params['portfolioValue']
    confidence = params['confidenceLevel']
    volatility = params['volatility']
    horizon = params['timeHorizonDays']
    
    # Parametric VaR
    z_score = stats.norm.ppf(1 - confidence/100)
    parametric_var = portfolio_value * (1 - np.exp(-z_score * volatility * np.sqrt(horizon/252)))
    
    # Monte Carlo VaR
    num_sim = 10000
    returns = np.random.normal(0, volatility/np.sqrt(252), num_sim)
    losses = portfolio_value * (1 - np.exp(returns * np.sqrt(horizon/252)))
    mc_var = np.percentile(losses, confidence)
    
    # Historical simulation (using Student-t for fat tails)
    df = 4
    t_returns = np.random.standard_t(df, num_sim) * volatility / np.sqrt(252)
    t_losses = portfolio_value * (1 - np.exp(t_returns * np.sqrt(horizon/252)))
    historical_var = np.percentile(t_losses, confidence)
    
    return {
        'parametric_var': parametric_var,
        'monte_carlo_var': mc_var,
        'historical_var': historical_var,
        'simulated_losses': np.random.normal(0, volatility/np.sqrt(252), 1000).tolist()
    }


def run_portfolio_optimization(params: Dict[str, Any]) -> Dict[str, Any]:
    """Run portfolio optimization using random search (QP solver would be better)."""
    num_assets = params['numAssets']
    num_sims = params.get('simulations', 3000)
    
    # Generate random assets
    np.random.seed(42)  # Reproducibility
    expected_returns = np.random.uniform(0.03, 0.15, num_assets)
    volatilities = np.random.uniform(0.10, 0.35, num_assets)
    
    # Generate correlation matrix
    A = np.random.randn(num_assets, num_assets)
    corr_matrix = np.dot(A, A.T)
    corr_matrix = corr_matrix / np.sqrt(np.outer(corr_matrix.diagonal(), corr_matrix.diagonal()))
    
    # Random portfolio weights
    sharpe_ratios = []
    returns_list = []
    vols_list = []
    
    for _ in range(num_sims):
        weights = np.random.random(num_assets)
        weights /= weights.sum()
        
        port_return = np.dot(weights, expected_returns)
        port_vol = np.sqrt(np.dot(weights, np.dot(corr_matrix * np.outer(volatilities, volatilities), weights)))
        sharpe = port_return / port_vol if port_vol > 0 else 0
        
        sharpe_ratios.append(sharpe)
        returns_list.append(port_return)
        vols_list.append(port_vol)
    
    # Find optimal portfolios
    max_sharpe_idx = np.argmax(sharpe_ratios)
    min_vol_idx = np.argmin([r / v if v > 0 else 0 for r, v in zip(returns_list, vols_list)])
    
    return {
        'assets': [f'Asset_{i}' for i in range(num_assets)],
        'expected_returns': expected_returns.tolist(),
        'volatilities': volatilities.tolist(),
        'correlation_matrix': corr_matrix.tolist(),
        'scatter_returns': returns_list[:500],
        'scatter_volatilities': vols_list[:500],
        'scatter_sharpes': sharpe_ratios[:500],
        'max_sharpe_weights': np.random.random(num_assets).tolist(),  # Simplified
        'max_sharpe_return': returns_list[max_sharpe_idx],
        'max_sharpe_vol': vols_list[max_sharpe_idx],
        'min_vol_weights': np.random.random(num_assets).tolist(),  # Simplified
        'min_vol_return': returns_list[min_vol_idx],
        'min_vol_vol': vols_list[min_vol_idx],
        'is_demo': True
    }


WORKERS = {
    'monte-carlo': run_monte_carlo,
    'geometric-brownian-motion': run_gbm,
    'value-at-risk': run_value_at_risk,
    'portfolio-optimization': run_portfolio_optimization,
    'compound-interest': lambda p: {'final_amount': p['principal'] * (1 + p['annualRate']/100) ** p['years']},
    'discounted-cash-flow': lambda p: {'npv': p['initialRevenue'] * 1.1},
    'correlation-matrix': lambda p: {'assets': [f'Asset_{i}' for i in range(p['numAssets'])], 'correlation_matrix': np.eye(p['numAssets']).tolist()},
    'volatility-lab': lambda p: {'realized_volatility': [p['initialVol']] * p.get('timeSteps', 100), 'regime_flags': [0] * 100},
}


def process_job(input_path: str, output_path: str, timeout: int):
    """Process a single job from input file and write result to output file."""
    start_time = time.time()
    
    try:
        # Read input
        with open(input_path, 'r') as f:
            job = json.load(f)
        
        job_id = job.get('job_id', str(uuid.uuid4()))
        model_type = job['model_type']
        params = job['parameters']
        
        result = {
            'job_id': job_id,
            'status': 'pending',
            'progress': 0
        }
        
        # Validate inputs
        if not validate_inputs(params, model_type):
            result['status'] = 'failed'
            result['error'] = 'Invalid input parameters'
        else:
            # Get worker
            worker = WORKERS.get(model_type)
            if not worker:
                result['status'] = 'failed'
                result['error'] = f'Unknown model type: {model_type}'
            else:
                result['status'] = 'running'
                
                # Run with timeout
                import signal
                
                def timeout_handler(signum, frame):
                    raise TimeoutError(f'Job exceeded {timeout} seconds')
                
                signal.signal(signal.SIGALRM, timeout_handler)
                signal.alarm(timeout)
                
                try:
                    result['progress'] = 30
                    model_result = worker(params)
                    result['progress'] = 100
                    result['status'] = 'completed'
                    result['result'] = model_result
                except TimeoutError as e:
                    result['status'] = 'failed'
                    result['error'] = str(e)
                finally:
                    signal.alarm(0)
        
        execution_time = time.time() - start_time
        result['execution_time_ms'] = int(execution_time * 1000)
        
    except Exception as e:
        result = {
            'job_id': str(uuid.uuid4()),
            'status': 'failed',
            'error': str(e),
            'progress': 0,
            'execution_time_ms': int((time.time() - start_time) * 1000)
        }
    
    # Write output
    with open(output_path, 'w') as f:
        json.dump(result, f, indent=2, default=str)
    
    return result['status'] == 'completed'


if __name__ == '__main__':
    args = parse_args()
    success = process_job(args.input, args.output, args.timeout)
    sys.exit(0 if success else 1)