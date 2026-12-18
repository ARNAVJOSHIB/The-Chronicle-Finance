import type { VolatilityData, VolatilityResult } from '../types';
import { systemRandom, normal, uniform } from '../../../lib/prng';

/**
 * Volatility Lab (GARCH(1,1) with Regime Switching) Model
 * 
 * Implements a GARCH(1,1) variance recursion with a 2-state Markov regime switcher:
 * 
 * Variance Recursion (GARCH(1,1)):
 *   σ²ₜ = ω + α · ε²ₜ₋₁ + β · σ²ₜ₋₁
 *   where εₜ = σₜ₋₁ · zₜ, zₜ ~ N(0,1)
 * 
 * Parameters (typical values):
 *   ω = 10⁻⁵ (long-run variance weight)
 *   α = 0.08 (arch coefficient, volatility response to shocks)
 *   β = 0.90 (beta coefficient, persistence/decay)
 * 
 * Regime Switching (2-state Markov):
 *   States: 0 = "Calm", 1 = "Stressed"
 *   Transition probabilities:
 *     P(0 → 1) = 0.01 (1% chance to enter stressed state from calm)
 *     P(1 → 0) = 0.05 (5% chance to return to calm from stressed)
 *   Shock multiplier in stressed state: 2.5×
 * 
 * The regime process follows a Markov chain:
 *   current_regime ← sample from {0, 1} based on transition probabilities
 * 
 * Reference: Engle, R. F. (2001). "GARCH 101: The Use of ARCH / GARCH Models in Applied 
 * Financial Econometrics." Journal of Financial Planning.
 */

export function runVolatility(req: VolatilityData): VolatilityResult {
  const startTime = performance.now();
  
  const steps = req.timeSteps;
  const initialVol = req.initialVol / 100.0; // Convert percentage to decimal
  
  const omega = 0.00001;
  const alpha = 0.08;
  const beta = 0.90;
  
  // Transition probabilities
  const p_calm_to_stressed = 0.01;
  const p_stressed_to_calm = 0.05;
  const stress_multiplier = 2.5;
  
  // Input validation
  const errors: Array<{field: string, message: string, severity: 'error' | 'warning'}> = [];
  
  if (isNaN(initialVol) || initialVol < 0 || initialVol > 1) {
    errors.push({ field: 'initialVol', message: 'Initial volatility must be between 0-100%', severity: 'error' });
  }
  if (isNaN(steps) || steps < 1 || steps > 1000) {
    errors.push({ field: 'timeSteps', message: 'Time steps must be between 1-1000', severity: 'error' });
  }

  if (errors.length > 0) {
    return {
      model_type: 'volatility-lab',
      timestamp: new Date().toISOString(),
      input_params: req,
      computation_ms: performance.now() - startTime,
      version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'volatility-lab' },
      errors,
      realized_volatility: [],
      regime_flags: []
    };
  }

  // Initialize arrays
  const vols: number[] = new Array(steps).fill(0);
  vols[0] = initialVol;
  
  const regime_flags: number[] = new Array(steps).fill(0);
  
  let current_regime = 0;
  const returns: number[] = new Array(steps).fill(0);
  
  // Initialize first regime
  regime_flags[0] = current_regime;
  
  for (let i = 1; i < steps; i++) {
    // Regime transition: Markov chain with given transition probabilities
    if (current_regime === 0 && uniform(systemRandom) < p_calm_to_stressed) {
      current_regime = 1;
    } else if (current_regime === 1 && uniform(systemRandom) < p_stressed_to_calm) {
      current_regime = 0;
    }
    
    regime_flags[i] = current_regime;
    
    // Shock: normal random variable scaled by current volatility
    let shock = normal(systemRandom, 0, vols[i - 1]);
    
    // Apply stress multiplier if in stressed regime
    if (current_regime === 1) {
      shock *= stress_multiplier;
    }
    
    returns[i] = shock;
    
    // GARCH(1,1) variance update
    vols[i] = Math.sqrt(omega + alpha * (returns[i - 1] * returns[i - 1]) + beta * (vols[i - 1] * vols[i - 1]));
  }
  
  return {
    model_type: 'volatility-lab',
    timestamp: new Date().toISOString(),
    input_params: req,
    computation_ms: performance.now() - startTime,
    version: { engine_version: '1.0.0', implementation_version: new Date().toISOString().split('T')[0], model_type: 'volatility-lab' },
    realized_volatility: vols.map(v => v * 100), // Convert back to percentage
    regime_flags
  };
}
