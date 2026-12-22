"use client";

import { useSimulation } from '../context/SimulationContext';
import { motion, AnimatePresence } from 'framer-motion';
import { useMemo, useState } from 'react';
import StochasticPathLab from './StochasticPathLab';
import ProbabilityDistribution from './ProbabilityDistribution';
import PortfolioOptimizationViz from './PortfolioOptimizationViz';
import VaRViz from './VaRViz';
import CorrelationMatrixViz from './CorrelationMatrixViz';
import VolatilityLabViz from './VolatilityLabViz';
import type { 
  CompoundInterestResult, 
  DCFResult, 
  MonteCarloResult, 
  GBMResult,
  PortfolioOptResult,
  VaRResult,
  CorrelationResult,
  VolatilityResult,
  ModelType,
  ModelResult
} from '@/features/simulation/types';

// ── Type definitions ──────────────────────────────────────────────────────────────
type SimulationResult = 
  | CompoundInterestResult 
  | DCFResult 
  | MonteCarloResult 
  | GBMResult
  | PortfolioOptResult
  | VaRResult
  | CorrelationResult
  | VolatilityResult;

// Add timeHorizon to all result types for visualization
type ResultsWithHorizon = (SimulationResult & { timeHorizon?: number }) | { timeHorizon: number; model_type: ModelType } & Record<string, unknown>;

// Type guards for narrowing
function isMonteCarlo(r: ModelResult): r is MonteCarloResult {
  return r.model_type === 'monte-carlo';
}

function isGBM(r: ModelResult): r is GBMResult {
  return r.model_type === 'geometric-brownian-motion';
}

function isPortfolioOpt(r: ModelResult): r is PortfolioOptResult {
  return r.model_type === 'portfolio-optimization';
}

function isVaR(r: ModelResult): r is VaRResult {
  return r.model_type === 'value-at-risk';
}

function isCorrelation(r: ModelResult): r is CorrelationResult {
  return r.model_type === 'correlation-matrix';
}

function isVolatility(r: ModelResult): r is VolatilityResult {
  return r.model_type === 'volatility-lab';
}

interface NodeData {
  idx: number;
  month: number;
  year: number;
  isYearEnd: boolean;
  value: number;
  growthPct: number;
  x: number;
  y: number;
}

// ── Formatting ───────────────────────────────────────────────────────────────
function fmt(n: number): string {
  if (!isFinite(n) || isNaN(n)) return '$0';
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function pct(n: number) { return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`; }

// ── Layout constants ─────────────────────────────────────────────────────────
const COLS = 12;
const CW = 68;
const CH = 76;
const PAD = 36;
const R = 16;

// ── Compute per-month interpolated values ────────────────────────────────────
function buildMonthlyValues(results: ResultsWithHorizon | null, totalMonths: number): number[] {
  const out = new Array<number>(totalMonths).fill(0);
  if (!results) return out;

  const modelType = results.model_type;

  if (modelType === 'compound-interest') {
    const fy = (results as CompoundInterestResult).future_values as Record<string, number>;
    const maxYr = Math.max(...Object.keys(fy).map(Number));
    for (let i = 0; i < totalMonths; i++) {
      const yr = (i + 1) / 12;
      const lo = Math.floor(yr), hi = Math.ceil(yr);
      const vLo = lo <= 0 ? 0 : (fy[lo] ?? fy[Math.min(lo, maxYr)] ?? 0);
      const vHi = fy[Math.min(hi, maxYr)] ?? fy[maxYr] ?? 0;
      out[i] = lo === hi ? vHi : vLo + (yr - lo) * (vHi - vLo);
    }
  } else if (modelType === 'discounted-cash-flow') {
    const yv = (results as DCFResult).yearly_values as Record<string, { present_value?: number }>;
    const keys = Object.keys(yv).map(Number).sort((a, b) => a - b);
    const cumPV: Record<number, number> = {};
    let cum = 0;
    keys.forEach(k => { cum += yv[k].present_value ?? 0; cumPV[k] = cum; });
    const maxYr = Math.max(...keys);
    for (let i = 0; i < totalMonths; i++) {
      const yr = (i + 1) / 12;
      const lo = Math.floor(yr), hi = Math.ceil(yr);
      const vLo = lo <= 0 ? 0 : (cumPV[Math.min(lo, maxYr)] ?? 0);
      const vHi = cumPV[Math.min(hi, maxYr)] ?? cumPV[maxYr] ?? 0;
      out[i] = lo === hi ? vHi : vLo + (yr - lo) * (vHi - vLo);
    }
  } else if (modelType === 'monte-carlo') {
    const meanVal = (results as MonteCarloResult).mean_value;
    for (let i = 0; i < totalMonths; i++) {
      const p = (i + 1) / totalMonths;
      out[i] = meanVal * p;
    }
  }
  return out;
}

// ── Tooltip component ─────────────────────────────────────────────────────────
function NodeTooltip({ node, results, mx, my }: { 
  node: NodeData; 
  results: ResultsWithHorizon; 
  mx: number; 
  my: number 
}) {
  const modelType = results.model_type;
  const lines: { label: string; value: string; gold?: boolean }[] = [
    { label: 'Month', value: `${node.month} of ${results.timeHorizon ? results.timeHorizon * 12 : 'N/A'}` },
    { label: 'Year', value: `${node.year}` },
  ];

  if (modelType === 'compound-interest') {
    const ciResults = results as CompoundInterestResult;
    lines.unshift({ label: 'Portfolio Value', value: fmt(node.value), gold: true });
    lines.push({ label: 'vs. Final', value: pct((node.value / (ciResults.final_amount || 1)) * 100 - 100) });
    lines.push({ label: 'Growth', value: pct(node.growthPct) });
  } else if (modelType === 'discounted-cash-flow') {
    const dcfResults = results as DCFResult;
    lines.unshift({ label: 'Cumulative PV', value: fmt(node.value), gold: true });
    lines.push({ label: 'vs. NPV', value: pct((node.value / (dcfResults.npv || 1)) * 100 - 100) });
    lines.push({ label: 'Growth', value: pct(node.growthPct) });
  } else if (modelType === 'monte-carlo') {
    const mcResults = results as MonteCarloResult;
    const totalMonths = results.timeHorizon ? results.timeHorizon * 12 : 1;
    lines.unshift({ label: 'Expected Value', value: fmt(node.value), gold: true });
    lines.push({ label: 'Best Case (95%)', value: fmt((mcResults.percentiles?.['95%'] ?? 0) * ((node.idx + 1) / totalMonths)) });
    lines.push({ label: 'Worst Case (5%)', value: fmt((mcResults.percentiles?.['5%'] ?? 0) * ((node.idx + 1) / totalMonths)) });
  }

  const left = Math.min(mx + 14, (typeof window !== 'undefined' ? window.innerWidth : 1400) - 220);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: 6 }}
      transition={{ duration: 0.2 }}
      style={{ position: 'fixed', left, top: my - 10, zIndex: 9999, pointerEvents: 'none' }}
    >
      <div className="bg-paper-aged border border-gold/40 px-4 py-3 min-w-[190px]" style={{ boxShadow: 'var(--shadow-paper)' }}>
        <div className="font-label text-[8px] font-semibold tracking-[0.15em] text-gold mb-2.5 uppercase">
          {node.isYearEnd ? `✦ Year ${node.year} End` : `Month ${node.month}`}
        </div>
        {lines.map(l => (
          <div key={l.label} className="flex justify-between gap-3.5 mb-1.5">
            <span className="font-label text-[9px] tracking-[0.05em] text-ink-soft">{l.label}</span>
            <span className={`font-body text-[10px] ${l.gold ? 'text-gold font-semibold' : 'text-ink'}`}>{l.value}</span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

// ── Results summary card ──────────────────────────────────────────────────────
function ResultsSummary({ results }: { results: ResultsWithHorizon }) {
  const modelType = results.model_type;
  const metrics: { label: string; value: string; highlight?: boolean }[] = [];

  if (modelType === 'compound-interest') {
    const ci = results as CompoundInterestResult;
    metrics.push(
      { label: 'Final Amount', value: fmt(ci.final_amount ?? 0), highlight: true },
      { label: 'Total Contributions', value: fmt(ci.total_contributions ?? 0) },
      { label: 'Interest Earned', value: fmt(ci.total_interest ?? 0), highlight: true },
    );
  } else if (modelType === 'discounted-cash-flow') {
    const dcf = results as DCFResult;
    metrics.push(
      { label: 'Net Present Value', value: fmt(dcf.npv), highlight: true },
      { label: 'Present Value (CF)', value: fmt(dcf.present_value) },
      { label: 'Total Value', value: fmt(dcf.total_value), highlight: true },
    );
  } else if (modelType === 'monte-carlo') {
    const mc = results as MonteCarloResult;
    metrics.push(
      { label: 'Mean Outcome', value: fmt(mc.mean_value), highlight: true },
      { label: 'Median Outcome', value: fmt(mc.median_value) },
      { label: 'Best Case (95th %)', value: fmt(mc.percentiles?.['95%'] ?? 0), highlight: true },
      { label: 'Worst Case (5th %)', value: fmt(mc.percentiles?.['5%'] ?? 0) },
    );
  } else if (modelType === 'portfolio-optimization') {
    const po = results as PortfolioOptResult;
    metrics.push(
      { label: 'Max Sharpe Return', value: pct(po.max_sharpe_return * 100), highlight: true },
      { label: 'Max Sharpe Volatility', value: pct(po.max_sharpe_vol * 100) },
      { label: 'Min Variance Return', value: pct(po.min_vol_return * 100) },
      { label: 'Min Variance Volatility', value: pct(po.min_vol_vol * 100), highlight: true },
    );
  } else if (modelType === 'value-at-risk') {
    const varR = results as VaRResult;
    const avgLoss = varR.simulated_losses.reduce((a, b) => a + b, 0) / varR.simulated_losses.length;
    metrics.push(
      { label: 'Parametric VaR', value: fmt(varR.parametric_var), highlight: true },
      { label: 'Monte Carlo VaR', value: fmt(varR.monte_carlo_var) },
      { label: 'Historical VaR', value: fmt(varR.historical_var) },
      { label: 'Avg Simulated Loss', value: fmt(avgLoss) },
    );
  } else if (modelType === 'correlation-matrix') {
    const corr = results as CorrelationResult;
    metrics.push(
      { label: 'Assets Analyzed', value: `${corr.assets.length}` },
      { label: 'Matrix Dimensions', value: `${corr.assets.length}x${corr.assets.length}` },
      { label: 'Status', value: 'Generated', highlight: true },
    );
  } else if (modelType === 'volatility-lab') {
    const vol = results as VolatilityResult;
    const maxVol = Math.max(...vol.realized_volatility);
    const avgVol = vol.realized_volatility.reduce((a, b) => a + b, 0) / vol.realized_volatility.length;
    const regimeShifts = vol.regime_flags.reduce((a, b, i, arr) => a + (i > 0 && b !== arr[i - 1] ? 1 : 0), 0);
    metrics.push(
      { label: 'Initial Volatility', value: pct(vol.realized_volatility[0] ?? 0) },
      { label: 'Max Volatility', value: pct(maxVol), highlight: true },
      { label: 'Avg Volatility', value: pct(avgVol) },
      { label: 'Regime Shifts', value: `${regimeShifts} Detected` },
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="w-full max-w-5xl mx-auto px-4 mb-6">
      <div className="editorial-panel p-6">
        <div className="flex items-center gap-3 mb-5 border-b border-rule-strong pb-4">
          <div className="w-2 h-6 bg-gold" />
          <h3 className="font-display text-xl text-ink tracking-wide">Simulation Results</h3>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-0 border-x border-t border-rule">
          {metrics.map(({ label, value, highlight }, i) => (
            <div key={label} className={`p-4 text-center border-b border-rule ${i !== 3 ? 'md:border-r border-rule' : ''} ${highlight ? 'bg-gold/[0.06]' : ''}`}>
              <div className={`font-display text-2xl mb-1 ${highlight ? 'text-gold' : 'text-ink'}`}>{value}</div>
              <div className="font-label text-[9px] tracking-[0.12em] text-ink-soft uppercase">{label}</div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function SimulationVisualization() {
  const { results, timeHorizon, hasRun } = useSimulation();
  const [hovered, setHovered] = useState<{ node: NodeData; mx: number; my: number } | null>(null);

  const totalMonths = timeHorizon * 12;
  const monthlyValues = useMemo(() => buildMonthlyValues(results, totalMonths), [results, totalMonths]);

  const nodes: NodeData[] = useMemo(() => {
    return Array.from({ length: totalMonths }, (_, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const xOff = row % 2 === 1 ? CW / 2 : 0;
      const month = i + 1;
      const value = monthlyValues[i] ?? 0;
      const prev = monthlyValues[i - 1] ?? 0;
      const growthPct = prev > 0 ? ((value - prev) / prev) * 100 : 0;
      return {
        idx: i, month, year: Math.ceil(month / 12),
        isYearEnd: month % 12 === 0,
        value, growthPct,
        x: PAD + col * CW + R + xOff,
        y: PAD + row * CH + R,
      };
    });
  }, [totalMonths, monthlyValues]);

  const edges = useMemo(() => {
    const list: [NodeData, NodeData][] = [];
    for (let i = 0; i < nodes.length; i++) {
      if (i + 1 < nodes.length) list.push([nodes[i], nodes[i + 1]]);
      const below = i + COLS;
      if (below < nodes.length) list.push([nodes[i], nodes[below]]);
    }
    return list;
  }, [nodes]);

  const rows = Math.ceil(totalMonths / COLS);
  const svgW = COLS * CW + PAD * 2 + CW / 2;
  const svgH = rows * CH + PAD * 2;

  const maxValue = Math.max(...monthlyValues, 1);

  function nodeColor(n: NodeData) {
    if (n.isYearEnd) return '#B69B57';
    const p = n.value / maxValue;
    const v = Math.round(180 - p * 120);
    return `rgb(${v},${v},${v})`;
  }

  if (!hasRun) {
    return (
      <div className="max-w-5xl mx-auto w-full px-4 mb-12">
        <div className="flex flex-col items-center justify-center py-20 px-8 text-center border border-rule bg-paper">
          <div className="text-4xl mb-4 text-gold">✧</div>
          <h3 className="font-display text-xl text-ink tracking-wide mb-2">Awaiting Simulation</h3>
          <p className="font-body text-xs italic text-ink-soft max-w-sm">
            Configure your parameters above and execute. The results will manifest as a temporal infographic charting your financial trajectory.
          </p>
        </div>
      </div>
    );
  }

  // Since hasRun is true, results is not null
  const resultsWithHorizon = { ...results!, timeHorizon };

  return (
    <div className="max-w-5xl mx-auto w-full px-4 mb-12">
      <ResultsSummary results={resultsWithHorizon} />

      {(isMonteCarlo(results!) || isGBM(results!)) ? (
        <>
          <StochasticPathLab results={results!} />
          <ProbabilityDistribution results={results!} />
        </>
      ) : isPortfolioOpt(results!) ? (
        <PortfolioOptimizationViz results={results!} />
      ) : isVaR(results!) ? (
        <VaRViz results={results!} />
      ) : isCorrelation(results!) ? (
        <CorrelationMatrixViz results={results!} />
      ) : isVolatility(results!) ? (
        <VolatilityLabViz results={results!} />
      ) : results ? (
        <>
          {/* Network header */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="mb-4 px-1 flex items-center justify-between border-b border-rule-strong pb-2">
            <div>
              <p className="font-label text-[10px] font-semibold tracking-[0.2em] text-ink-soft uppercase mb-1">Temporal Network Graph</p>
              <h3 className="font-display text-2xl text-ink">{totalMonths}-Node Infographic</h3>
            </div>
            <div className="flex gap-5 font-label text-[10px] tracking-[0.12em] font-semibold text-ink-soft">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 bg-ink/30 block border border-ink/40" />Monthly
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 bg-gold block border border-gold" />Year-End
              </span>
            </div>
          </motion.div>

          {/* SVG Network (paper bg) */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4, duration: 0.7 }} className="border border-rule overflow-auto bg-paper-aged p-2" style={{ maxHeight: 520, boxShadow: 'var(--shadow-paper)' }}>
            <svg width="100%" viewBox={`0 0 ${svgW} ${svgH}`} style={{ display: 'block', minWidth: svgW > 900 ? svgW : undefined }}>
              {/* Strands */}
              {edges.map(([a, b], i) => (
                <motion.line key={`e${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={a.isYearEnd || b.isYearEnd ? 'rgba(182,155,87,0.6)' : 'rgba(17,17,17,0.1)'} strokeWidth={a.isYearEnd || b.isYearEnd ? 1.5 : 1} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: 0.1 }} />
              ))}

              {/* Nodes */}
              {nodes.map((n, i) => {
                const color = nodeColor(n);
                const isHovered = hovered?.node.idx === n.idx;
                return (
                  <motion.g key={`n${i}`} style={{ cursor: 'pointer', transformOrigin: `${n.x}px ${n.y}px` }} initial={{ scale: 0, opacity: 0 }} animate={{ scale: isHovered ? 1.15 : 1, opacity: 1 }} transition={{ duration: 0.3 }} whileHover={{ scale: 1.15 }} onMouseEnter={(e) => setHovered({ node: n, mx: e.clientX, my: e.clientY })} onMouseMove={(e) => setHovered(h => h ? { ...h, mx: e.clientX, my: e.clientY } : null)} onMouseLeave={() => setHovered(null)}>
                    {/* Outer ring for year-end */}
                    {n.isYearEnd && <circle cx={n.x} cy={n.y} r={R + 4} fill="none" stroke="var(--ink)" strokeWidth={1} strokeDasharray="2 2" />}
                    {/* Main node */}
                    <circle cx={n.x} cy={n.y} r={R} fill={color} stroke="var(--ink)" strokeWidth={n.isYearEnd ? 2 : 1} />
                    {/* Label - only on year-end nodes */}
                    {n.isYearEnd && <text x={n.x} y={n.y + 0.5} textAnchor="middle" dominantBaseline="middle" fill="var(--ink)" fontSize={8} fontWeight={600} fontFamily="'Inter', sans-serif">Y{n.year}</text>}
                  </motion.g>
                );
              })}
            </svg>
          </motion.div>
        </>
      ) : null}

      {/* Tooltip portal */}
      <AnimatePresence>
        {hovered && <NodeTooltip node={hovered.node} results={resultsWithHorizon} mx={hovered.mx} my={hovered.my} />}
      </AnimatePresence>
    </div>
  );
}