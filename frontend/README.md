# Chronicle Finance

Chronicle Finance is a web-based financial simulation platform that transforms traditional quantitative financial models into interactive visual experiences styled as a luxury editorial newspaper.

## Architecture

**100% Client-Side TypeScript Engine**

All 8 quantitative financial models run directly in the browser using a pure TypeScript simulation engine (`frontend/src/features/simulation/`). No backend API or server-side computation is required.

- **Framework:** Next.js 16.2.5 (App Router), React 19, TypeScript
- **Persistence:** Browser `localStorage` via Zustand store
- **Authentication:** Supabase Auth
- **Styling:** Tailwind CSS v4 with luxury newspaper aesthetic

## Financial Model Laboratories

| Model | Purpose | Key Outputs |
|-------|---------|-------------|
| **Compound Interest** | Principal growth with periodic contributions | Final amount, total interest, future values |
| **Discounted Cash Flow** | DCF valuation with Gordon Growth terminal value | NPV, cash flows, present value, total value |
| **Monte Carlo** | Probabilistic revenue/margin simulations | Median, percentiles (5%/25%/75%/95%), paths |
| **Geometric Brownian Motion** | Asset price simulations with drift/volatility | Price paths, confidence bands (16%/84%/16%/95%) |
| **Portfolio Optimization** | Mean-variance optimization | Efficient frontier, Max Sharpe, Min Vol portfolios |
| **Value at Risk** | Parametric, Monte Carlo, Historical VaR | VaR at multiple confidence levels, simulated losses |
| **Correlation Matrix** | Random correlation matrix generation | `n×n` correlation matrix with stress regime |
| **Volatility Lab** | GARCH(1,1) style volatility regime simulation | Realized volatility, regime flags |

## 4-Section Model Layout

Each model page follows a standardized editorial layout:

1. **Configuration** — Model parameters and input controls
2. **Execution** — Simulation runner and progress indicator  
3. **Results** — Interactive visualizations and summary metrics
4. **Methodology & Limitations** — Mathematical formulas and assumptions

## Development Setup

### Prerequisites

- Node.js 18+
- npm 9+
- Git

### Installation

```bash
cd frontend
npm install
```

### Development

```bash
npm run dev
```

The application will be available at `http://localhost:3000`.

### Production Build

```bash
npm run build
npm start
```

## Environment Variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anonymous key |

> **Note:** No backend API URL is required. The simulation engine runs entirely in the browser.

## Project Structure

```
frontend/src/
├── app/                    # Next.js App Router pages
│   ├── (main)/             # Simulation workspace routes
│   ├── (editorial)/        # Static editorial pages
│   ├── auth/               # Authentication
│   └── components/         # Shared UI components
├── features/simulation/    # Pure TypeScript simulation engine
│   ├── engine/             # Model dispatcher
│   ├── models/             # Individual model implementations
│   ├── persistence/        # localStorage store
│   └── types.ts            # Strong typing for models
└── lib/                    # Mathematical primitives
    ├── prng.ts             # PRNG utilities (mulberry32, Box-Muller, etc.)
    └── stats.ts            # Statistical functions (percentile, mean, etc.)
```

## Key Features

- **Interactive Visualizations** — SVG-based charts with Framer Motion animations
- **Simulation Versioning** — Each result includes timestamped version metadata
- **Shareable Links** — Simulations can be saved and shared via `?sim_id=`
- **Research Archive** — Save and review past simulation experiments
- **Editorial Design** — Newspaper-inspired aesthetic with serif typography

## License

MIT — See LICENSE file for details.