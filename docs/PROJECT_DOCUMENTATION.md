# Chronicle Finance — Comprehensive Project Documentation & Current State Audit

> **Generated:** December 13, 2026  
> **Repository Root:** `chronicle-finance`  
> **Primary Active Stack:** Next.js 16.2.5 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Framer Motion, Supabase Auth, Browser `localStorage`  
> **Secondary / Prototype Stack:** Native Android (Kotlin, Jetpack Compose, Hilt, Room, Retrofit) in `android/` (incomplete source scaffold)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Project Timeline & Architectural Evolution](#2-project-timeline--architectural-evolution)
3. [Repository Structure Overview](#3-repository-structure-overview)
4. [Frontend Web Application (`frontend/`)](#4-frontend-web-application-frontend)
   - [4.1 Tech Stack & Dependencies](#41-tech-stack--dependencies)
   - [4.2 Brand Identity & Design System](#42-brand-identity--design-system)
   - [4.3 Routing, Layouts & Pages](#43-routing-layouts--pages)
   - [4.4 Authentication & Middleware](#44-authentication--middleware)
   - [4.5 Pure TypeScript Quantitative Simulation Engine](#45-pure-typescript-quantitative-simulation-engine)
   - [4.6 Statistical & PRNG Primitives (`src/lib/`)](#46-statistical--prng-primitives-srclib)
   - [4.7 Persistence & Editorial AI Insights](#47-persistence--editorial-ai-insights)
   - [4.8 UI & Data Visualization Components](#48-ui--data-visualization-components)
5. [Android Native Prototype (`android/`)](#5-android-native-prototype-android)
6. [Backend & Database Status](#6-backend--database-status)
7. [Documentation, Scripts & Tooling Inventory](#7-documentation-scripts--tooling-inventory)
8. [Verification Results (Build, Lint & Typecheck)](#8-verification-results-build-lint--typecheck)
9. [Known Gaps, Inconsistencies & Technical Debt](#9-known-gaps-inconsistencies--technical-debt)

---

## 1. Executive Summary

**Chronicle Finance** is an interactive financial simulation and quantitative research web platform styled as a luxury editorial newspaper (*The Chronicle Finance*) combined with an interactive simulation laboratory.

As of the latest commits (`2026-07-05`), the web application in `frontend/` has been **fully migrated to a 100% client-side computation and persistence architecture**:
- All **8 quantitative financial models** run directly in the browser via a pure TypeScript engine (`frontend/src/features/simulation/`), replacing an earlier Python FastAPI + NumPy/SciPy backend.
- Simulation history and research annotations persist locally in browser `localStorage` (`simulationStore.ts`).
- Editorial AI insights are generated locally from a curated library of model-specific commentary (`insightData.ts` / `aiInsight.ts`).
- User authentication and route gating are handled via **Supabase Auth** (`@supabase/ssr`, `@supabase/supabase-js`) and Next.js middleware.
- Alongside the web app, an early **Android Jetpack Compose prototype** (`android/`, 33 Kotlin files) exists at the repository root, combining Chronicle Finance models with an "Aurelian" personal-finance/coaching concept, though it is not yet buildable standalone and still targets the decommissioned Render backend.

---

## 2. Project Timeline & Architectural Evolution

Based on the 32 commits in Git history (`2026-05-27` to `2026-07-05`):

| Date | Commit(s) | Milestone |
| :--- | :--- | :--- |
| **2026-05-27 – 2026-05-29** | `64a31f5` → `67387b9` | Initial Next.js + Python FastAPI repository, security hardening, `.env.example`, Supabase SQL schema (`simulations` table + RLS), luxury newspaper brand identity, typography (`UnifrakturMaguntia`, `Playfair Display`, `IBM Plex Serif`, `Inter`), and `/auth` gateway. |
| **2026-06-02 – 2026-06-05** | `01d2426` → `62090e2` | Moved web app into `frontend/`, wrapped `useSearchParams` in `<Suspense>`, added fallback Supabase public credentials for Vercel builds, and hardened Render backend API calls (`/api` prefix + cold-start retry logic). |
| **2026-06-20** | `8eb449e` | Major frontend layout restructure introducing Next.js route groups `(main)` and `(editorial)`, `Masthead`, `Monogram`, refined `Sidebar`/`AnalyticsPanel` layout, and initial commit of 33 Android Kotlin source files under `android/`. |
| **2026-06-20** | `dd385bc` → `a59d510` | Reimplemented all 8 quantitative models, PRNG (`mulberry32`, Box–Muller, Acklam's inverse normal CDF), statistical helpers, `simulationStore`, and `benchmark.ts` in pure TypeScript under `frontend/src/features/simulation/` and `frontend/src/lib/`. Bypassed strict ESLint/TS checks in `next.config.ts`. |
| **2026-07-05** | `24bb2a5` → `2c26ad6` | Completed migration to 100% client-side architecture: deleted the Python FastAPI `backend/` directory (21 files), deleted `apiService.ts` and `/api/ai-insight/route.ts`, wired components to local `aiInsight.ts` and `simulationStore.ts`, and updated `middleware.ts` to use `supabase.auth.getSession()` instead of `getUser()` to prevent Vercel Edge timeouts. |

---

## 3. Repository Structure Overview

```text
chronicle-finance/
├── .gitignore                  # Root ignore (currently only lists `nul`)
├── .vscode/
│   └── settings.json           # Legacy Python interpreter path pointing to backend/venv
├── .agent/ & .claude/          # Local UI/UX Pro Max skill definitions and reference datasets
├── android/                    # 33 Kotlin files (Jetpack Compose + Hilt + Room + Retrofit prototype)
├── backend/                    # Removed in git (only contains an untracked 51B `nul` artifact locally)
└── frontend/                   # Active Next.js 16.2.5 web application
    ├── middleware.ts           # Supabase session check & protected route redirects
    ├── next.config.ts          # Build config (ignores TS & ESLint errors during build)
    ├── package.json            # Dependencies & npm scripts
    ├── benchmark.ts            # Local timing benchmark for TS simulation models
    ├── start.js / *.sh         # Legacy dev/build/test/deploy scripts
    ├── supabase_schema.sql     # PostgreSQL DDL & RLS policies for `public.simulations`
    ├── docs/                   # 80+ architectural & product planning docs (May 2026 era)
    ├── public/                 # Static assets (`LOGO.jpeg`, default SVG icons)
    └── src/
        ├── app/                # Next.js App Router pages, layouts, styles, contexts, components
        ├── features/simulation/# Pure TS quantitative engine, models, types, localStorage store
        └── lib/                # Pure TS math/PRNG libraries and Supabase browser/server clients
```

---

## 4. Frontend Web Application (`frontend/`)

### 4.1 Tech Stack & Dependencies

Defined in `frontend/package.json`:
- **Framework:** `next` `16.2.5`, `react` `19.2.4`, `react-dom` `19.2.4`
- **Language & Styling:** `typescript` `^5`, `tailwindcss` `^4`, `@tailwindcss/postcss` `^4`
- **Animations & Charts:** `framer-motion` `^12.38.0`, `d3` `^7.9.0` (`@types/d3` `^7.4.3`) *(Note: current chart components render directly via React + inline `<svg>` + Framer Motion rather than invoking `d3`)*
- **Self-Hosted Typography (`@fontsource/*`):**
  - `@fontsource/unifrakturmaguntia` (`400`) — Masthead blackletter wordmark only
  - `@fontsource/playfair-display` (`400`, `700`, `900`) — Editorial headlines
  - `@fontsource/ibm-plex-serif` (`400`, `500`, `600`) — Body prose & research notes
  - `@fontsource/inter` (`400`, `500`, `600`, `700`) — Uppercase tracked UI labels
- **Auth / BaaS:** `@supabase/ssr` `^0.10.3`, `@supabase/supabase-js` `^2.106.2`
- **Linting & Dev:** `eslint` `^9`, `eslint-config-next` `16.2.5`, `ts-node` `^10.9.2`

### 4.2 Brand Identity & Design System

Configured in `frontend/src/app/globals.css` using Tailwind CSS v4 `@theme inline` and CSS custom properties:
- **Color Palette:**
  - `--paper`: `#F8F5EF` (warm ivory canvas)
  - `--paper-aged`: `#F2EEE6` (cards, panels, chart containers)
  - `--ink`: `#111111` (primary typography & borders)
  - `--ink-soft`: `#444444` (secondary text & metadata)
  - `--gold`: `#B69B57` (editorial accent, year-end nodes, Max Sharpe / mean lines)
  - `--navy`: `#182230` (primary buttons, bell curve, stochastic paths)
  - `--data-red`: `#8B3A3A` (VaR tail-risk shading and error states)
  - `--data-green`: `#2D6A4F` (`Systems Online` / `Calculated` indicators)
- **Atmospheric Details & Utilities:**
  - `.bg-texture`: Fixed full-screen SVG `feTurbulence` paper grain at `0.022` opacity with a 12-second `grain-drift` keyframe animation (disabled under `prefers-reduced-motion: reduce`).
  - Editorial borders: `.border-y-news-double`, `.border-t-news-thick`, `.border-b-news-thick`, `.border-rule`, `.border-rule-strong`.
  - Surface primitives: `.editorial-panel`, `.editorial-button`, `.editorial-shadow`, `.animate-fade-in-up`.

### 4.3 Routing, Layouts & Pages

`frontend/src/app/layout.tsx` sets metadata (`metadataBase: https://thechronicle.finance`), wraps the app in `AuthProvider`, and mounts `.bg-texture`. Routes are divided into two route groups plus `/auth`:

1. **Workspace Route Group — `src/app/(main)/layout.tsx`**
   - Wraps pages in `SimulationProvider` and renders a fixed-viewport 3-column layout:
     - Left: `Sidebar` (`w-72`)
     - Center: Scrollable `<main>` workspace
     - Right: `AnalyticsPanel` (`w-[22rem]`)
   - **`/` (`(main)/page.tsx`):** Front Page featuring:
     - Dateline bar (`The Chronicle Finance`, `Vol. II · Issue 06`, `Systems Online`).
     - Featured Research hero linking to `/geometric-brownian-motion`.
     - Market Regime banner (`Bullish` / `Neutral` / `Risk-Off`, statically displaying `Neutral`).
     - Conditional sign-in CTA (`/auth`) when `user` is null.
     - 2-column grid of all 8 Active Models & Laboratories.
     - Static teaser list of 3 Research Journal observations.
   - **`/[modelSlug]` (`(main)/[modelSlug]/page.tsx`):** Dynamic Quantitative Laboratory page:
     - Syncs URL `modelSlug` with `SimulationContext.selectedModel`, resetting `results` and `hasRun` on model change.
     - Displays edition metadata header (`Quantitative Research`, `Probabilistic Engine Active`, `Last Sync`).
     - Renders `SimulationVisualization` (hero view), `TimeSelector`, `DynamicInputPanel`, and `AIInsightPanel`.

2. **Editorial Route Group — `src/app/(editorial)/layout.tsx`**
   - Renders `Masthead` (live formatted date, user email/Sign out or Sign in link, `Monogram` + blackletter title, navigation links: `Front Page`, `Insights`, `Archive`, `About`).
   - **`/about` (`(editorial)/about/page.tsx`):** Platform mission, "The Ecosystem" overview with drop-cap, navy "Evolving System (`Expansion (Vol. 1.0)`)" callout, and builder bio (*Arnav Joshi*).
   - **`/archive` (`(editorial)/archive/page.tsx`):** "Research Ledger" table reading saved runs from `simulationStore.getUserSimulations(user.id)` when signed in, formatted as `SIM-0001` with model name, date, and a `View` link (`/${sim.model_type}?sim_id=${sim.id}`).
   - **`/insights` (`(editorial)/insights/page.tsx`):** 2×2 editorial grid highlighting 4 analytical themes (`01` Market Volatility Analysis, `02` Compounding Acceleration, `03` Terminal Value Projections, `04` Risk-Adjusted Return Profile), each linking to `/`.

3. **Authentication & Error Pages**
   - **`/auth` (`auth/page.tsx`):** Sign in / Register toggle form using `supabase.auth.signInWithPassword` and `supabase.auth.signUp`, preserving `?redirectTo=` via `<Suspense>`.
   - **`error.tsx`:** Editorial "System Interruption" error boundary showing `error.message`, an `Attempt Recovery` (`reset()`) button, and a `Return Home` link.

### 4.4 Authentication & Middleware

- **Client & Server Supabase Helpers (`src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`):**
  - Wrap `@supabase/ssr`'s `createBrowserClient` and `createServerClient` (with Next.js `cookies()`).
  - Both files—and `middleware.ts`—include fallback hardcoded `SUPABASE_URL` and `SUPABASE_ANON_KEY` values when `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` are missing.
- **Auth Context (`src/app/context/AuthContext.tsx`):**
  - Fetches initial session via `supabase.auth.getSession()`, subscribes to `onAuthStateChange`, and exposes `{ user, session, loading, signOut }`.
- **Edge Middleware (`frontend/middleware.ts`):**
  - Calls `supabase.auth.getSession()` (updated in `2109c4f` to avoid Edge timeouts from `getUser()`).
  - Protects `/archive`, `/insights`, `/geometric-brownian-motion`, `/monte-carlo`, `/volatility-lab`, `/value-at-risk`, `/stress-testing`, `/correlation-matrix`, `/discounted-cash-flow`, `/compound-interest`, and `/portfolio-optimization`. Unauthenticated requests redirect to `/auth?redirectTo=<pathname>`.

### 4.5 Pure TypeScript Quantitative Simulation Engine

Located in `frontend/src/features/simulation/`:

- **Dispatcher (`engine/index.ts`):** `runModel(modelType: ModelType, params: any)` routes all 8 models:

| Slug (`ModelType`) | Implementation File | Mathematical / Algorithmic Implementation | Key Outputs |
| :--- | :--- | :--- | :--- |
| `compound-interest` | `models/compoundInterest.ts` | Discrete compounding ($i = r/n$, $N = n \cdot t$) for principal + monthly contribution annuity ($pmt = PMT \cdot 12 / n$), plus $r = 0$ linear fallback and per-year snapshots. | `final_amount`, `total_contributions`, `total_interest`, `future_values`, `total_compounded` |
| `discounted-cash-flow` | `models/dcf.ts` | Projects revenue at `revenueGrowthRate`, calculates `ebit = revenue * operatingMargin`, `atcf = ebit * (1 - taxRate)`, discounts each year by $(1+r)^i$, and adds Gordon Growth terminal value PV when $r > g_{\text{terminal}}$. | `npv`, `cash_flows`, `present_value`, `total_value`, `yearly_values` |
| `monte-carlo` | `models/monteCarlo.ts` | Runs `numSimulations` DCF trials drawing annual revenue growth $\sim \mathcal{N}(\mu_g, \sigma_g)$ and operating margin $\sim \mathcal{N}(\mu_m, \sigma_m)$, tracking cumulative PV trajectories and terminal Gordon Growth value. | `simulations`, `paths`, `mean_value`, `median_value`, `percentiles` (`5%`, `25%`, `50%`, `75%`, `95%`) |
| `geometric-brownian-motion` | `models/gbm.ts` | Simulates $M$ paths over $N = \lfloor \text{stepsPerYear} \cdot T \rfloor$ steps using $S_t = S_{t-1}\exp((\mu - \frac{1}{2}\sigma^2)\Delta t + \sigma\sqrt{\Delta t}Z)$ with Box–Muller normals. Transposes output to `[M][N+1]`. | `paths`, `mean_path`, `upper_band` (P95), `lower_band` (P5), `upper_band_68` (P84), `lower_band_68` (P16), `time_steps` |
| `portfolio-optimization` | `models/portfolioOptimization.ts` | Uses provided assets or generates `n` demo assets ($\mu \in [3\%, 15\%]$, $\sigma \in [10\%, 35\%]$), builds a PSD correlation matrix via $A A^\top$, simulates `simulations` (default 3000) random normalized portfolio weights, evaluates Sharpe ratio, extracts Max Sharpe & Min Volatility portfolios, and traces a 30-bin Efficient Frontier (with linear fallback). | `assets`, `expected_returns`, `volatilities`, `correlation_matrix`, `frontier_returns`, `frontier_volatilities`, `scatter_*`, `max_sharpe_*`, `min_vol_*`, `is_demo` |
| `value-at-risk` | `models/valueAtRisk.ts` | Deterministic (`mulberry32(42)`) multi-horizon ($T$ days, $\mu_{\text{daily}} = \mu/252$, $\sigma_{\text{daily}} = \sigma/\sqrt{252}$) computation across 3 methods: (1) Parametric VaR via Acklam's `inverseNormalCDF`, (2) 10,000-trial Normal Monte Carlo VaR, and (3) 10,000-trial fat-tailed `standardT(df=4)` Historical VaR. Downsamples & shuffles 500 losses for display. | `parametric_var`, `monte_carlo_var`, `historical_var`, `simulated_losses` |
| `correlation-matrix` | `models/correlation.ts` | Generates an $n \times n$ Gaussian matrix $A$, shifts all entries by `+2.5` when `regime === 'stressed'`, computes $A A^\top$, and normalizes to a valid correlation matrix. | `assets`, `correlation_matrix` |
| `volatility-lab` | `models/volatility.ts` | GARCH(1,1)-style variance recursion ($\omega = 10^{-5}$, $\alpha = 0.08$, $\beta = 0.90$) coupled with a 2-state Markov regime switcher (`0 → 1` with $p=0.01$, `1 → 0` with $p=0.05$; `2.5×` shock multiplier in stressed state). | `realized_volatility` (%), `regime_flags` |

### 4.6 Statistical & PRNG Primitives (`src/lib/`)

- **`src/lib/prng.ts`:**
  - `mulberry32(seed)`: Deterministic 32-bit PRNG (used by Value at Risk).
  - `systemRandom`: Alias for `Math.random` (used by stochastic path/portfolio/correlation/volatility models).
  - `uniform`, `uniformRange`, `randint`, `gaussian` (Box–Muller), `normal(rng, mu, sigma)`.
  - `standardT(rng, df)`: Heavy-tailed draw computed as $g_1 / \sqrt{g_2^2 / \text{df}}$ (an approximation using a single squared normal rather than a full $\chi^2_{\text{df}}$ gamma draw).
  - `inverseNormalCDF(p)`: Acklam's rational Chebyshev approximation ($< 1.15 \times 10^{-9}$ error) replacing `scipy.stats.norm.ppf`.
- **`src/lib/stats.ts`:**
  - `mean`, `sum`, `median`, `medianSorted`, `percentile` & `percentileSorted` (linear rank interpolation matching `np.percentile`), `percentileAxis1`, `percentilesAxis1`, `meanAxis1`, `linspace`, `dot`, `matVec`, `quadForm`, `outer`, `transpose`, `aat` ($A A^\top$), `diag`.

### 4.7 Persistence & Editorial AI Insights

- **`persistence/simulationStore.ts`:**
  - Browser `localStorage` store under keys `chronicle:simulations` and `chronicle:sim_counter`.
  - Exposes async methods preserving the original backend API contract: `saveSimulation`, `getSimulation(id)`, `getUserSimulations(userId?)`, `getAllSimulations(modelType?)`, and `saveNotes(simulationId, notes)`.
- **`models/aiInsight.ts` & `models/insightData.ts`:**
  - `generateAIInsight` awaits a 300ms UX delay and returns a randomly selected paragraph via `getRandomInsight(model_type)` from 6 tailored institutional-tone insights per model (48 model-specific insights + 2 `'default'` fallbacks).

### 4.8 UI & Data Visualization Components

Located in `frontend/src/app/components/`:
- **`Sidebar.tsx`:** Table of Contents grouped into Chapters I–IV (`Simulation Engine`, `Risk Intelligence`, `Valuation`, `Research`), with active gold indicator tick and edition footer.
- **`Masthead.tsx` & `Monogram.tsx`:** Newspaper masthead for `(editorial)` routes and custom circular `"CF"` SVG seal with gold underline.
- **`TimeSelector.tsx`:** Horizon selector (`1 Yr`, `3 Yrs`, `5 Yrs`, `10 Yrs`, `20 Yrs`) updating `SimulationContext.timeHorizon` and displaying equivalent months.
- **`DynamicInputPanel.tsx`:** Context-sensitive parameter inputs for all 8 models, `?sim_id=` hydration from `simulationStore` wrapped in `<Suspense>`, and `Execute Simulation →` runner.
- **`SimulationVisualization.tsx`:** Renders `ResultsSummary` metric cards and dispatches to model-specific SVG visualizations:
  - **`StochasticPathLab.tsx`:** Renders up to 100 animated SVG sample paths (`pathLength` motion), 68% and 95% confidence interval ribbons, and the gold mean trajectory (`monte-carlo`, `geometric-brownian-motion`).
  - **`ProbabilityDistribution.tsx`:** Plots a smooth Gaussian density curve parameterized by terminal sample $\mu$ and $\sigma$, with 1σ shading and dashed mean line.
  - **`PortfolioOptimizationViz.tsx`:** Scatter plot of simulated portfolios (opacity scaled by Sharpe ratio), animated gold Efficient Frontier path, and Max Sharpe / Min Risk markers.
  - **`VaRViz.tsx`:** 40-bin animated loss histogram with muted red tail highlighting beyond the 95th percentile and dashed VaR threshold marker.
  - **`CorrelationMatrixViz.tsx`:** Animated $n \times n$ heatmap (`#111111` diagonal, gold positive, navy negative).
  - **`VolatilityLabViz.tsx`:** Realized volatility line graph with gold-shaded stressed-regime intervals.
  - **12-Column Temporal Network Infographic (inline in `SimulationVisualization.tsx`):** Used for `compound-interest` and `discounted-cash-flow`; lays out monthly nodes in a staggered 12-column SVG grid with gold year-end rings (`Y1`, `Y2`, ...) and interactive hover `NodeTooltip`.
- **`AnalyticsPanel.tsx`:** Right-hand "Research Journal" sidebar showing `SIM-XXXX` ID, clipboard Share URL button, active model/horizon/status, `ObservationFeed.tsx` (client-computed statistical journal entries with `13:XX` timestamps), and `ResearchNotes.tsx` (timestamped research annotation logger saved via `simulationStore.saveNotes`).
- **`AIInsightPanel.tsx`:** Newspaper "Opinion Section" panel displaying generated commentary in a 2-column drop-cap layout.

---

## 5. Android Native Prototype (`android/`)

Added in commit `8eb449e` (`2026-06-20`), the `android/` directory contains **33 Kotlin files** under `android/app/src/main/java/com/chronicle/finance/` organized in Clean Architecture layers (`data`, `di`, `domain`, `navigation`, `presentation`, `utils`).

### Implemented Components
- **DI & App Entry:** `AurelianApp` (`@HiltAndroidApp`), `MainActivity` (`@AndroidEntryPoint` hosting `AurelianTheme` + `AurelianNavGraph`), `NetworkModule`, `DatabaseModule`, `RepositoryModule`.
- **Dual Product Scope:**
  1. **Chronicle Lab (`ChronicleApiService`, `ChronicleRepositoryImpl`, `SimulationScreen`, `SimulationViewModel`):** Mirrors the 8 financial model endpoints (`calculate-compound-interest`, `calculate-dcf`, `run-monte-carlo`, `run-gbm`, `portfolio-optimization`, `calculate-var`, `calculate-correlation`, `analyze-volatility`, `ai-insight`, plus `/simulations` CRUD).
  2. **Aurelian Wealth & Coaching (`AurelianApiService`, `AurelianRepositoryImpl`, `OnboardingScreen`, `HomeScreen`):** Adds an onboarding assessment generating a `UserPersona` (Chronicle/Wealth/Execution/Growth/Discipline scores), daily briefing with a circular "Chronicle Score" gauge, Top 3 priorities, active missions with milestones, wealth assets/liabilities snapshot, habit streaks, daily reflections, and an AI Coach endpoint.
- **Local Persistence (Room):** `ChronicleDatabase` with `ChronicleDao` (`SimulationEntity`) and `AurelianDao` (`MissionEntity`, `AssetEntity`, `LiabilityEntity`, `HabitEntity`).

### Current Limitations of `android/`
- **Not a complete Gradle project:** Missing `build.gradle` / `build.gradle.kts`, `settings.gradle`, `gradle/`, `AndroidManifest.xml`, and `res/`.
- **Stale backend coupling:** `NetworkModule.BASE_URL` hardcodes `https://the-chronicle-finance.onrender.com/api/`, which corresponds to the deleted FastAPI server (and the Aurelian endpoints never existed in the removed backend's commit `24bb2a5`).
- **Visual divergence:** Uses a dark theme (`DeepCharcoal #1A1C20`, `NeonLime #D9FF00`, `LedgerGold #D4AF37`, `SurfaceMuted #25282D`) rather than the web platform's ivory editorial palette.
- **Incomplete screens & stubs:** `AurelianNavGraph` leaves `Screen.Wealth`, `Screen.AICoach`, and `onNavigateToMissions` unimplemented; `SimulationScreen` uses placeholder mock inputs (only Compound Interest populated), a placeholder box where Vico Charts are intended, and hardcoded summary text (`Final Projected Value: ₹18,45,230`); `ChronicleRepositoryImpl` leaves `parametersJson` / `resultsJson` serialization blank (`""`).

---

## 6. Backend & Database Status

- **FastAPI Backend (`backend/`):** Deleted in commit `24bb2a5` (`2026-07-05`). Previously contained `main.py`, `server.py`, `models.py` (719 lines), `ai_insight.py`, `db.py`, `limiter.py`, `requirements.txt`, `Procfile`, `setup_db.sh`, and 3 pytest files (`test_backend.py`, `test_financial_models.py`, `test_models.py`). Locally, only an untracked 51-byte `backend/nul` artifact remains.
- **Supabase PostgreSQL (`frontend/supabase_schema.sql`):**
  - Defines `public.simulations` (`id`, `user_id`, `model_type`, `parameters` JSONB, `results` JSONB, `notes`, `created_at`) with Row-Level Security (`SELECT`, `INSERT`, `UPDATE`, `DELETE` scoped to `auth.uid() = user_id`) and `idx_simulations_user_id`.
  - **Runtime usage today:** Supabase is actively used for **authentication only**; simulation CRUD currently runs against `localStorage` in `simulationStore.ts`, not Supabase Postgres.

---

## 7. Documentation, Scripts & Tooling Inventory

- **Planning & Architecture Docs (`frontend/docs/`, `frontend/PROJECT_SUMMARY.md`, `frontend/README.md`, `frontend/TEST_PLAN.md`):**
  - Over 80 structured specification files across `ai/`, `backend/`, `business/`, `devops/`, `frontend/`, `future/`, `layers/`, `phases/`, `seo/`, and `visualization/`.
  - Written in **May 2026** for the earlier multi-tier design (FastAPI + PostgreSQL + OpenAI API + Three.js/SimulationBubble), so they have not yet been updated to reflect the **July 2026** pure-TypeScript client-side architecture.
- **Scripts & Config (`frontend/`):**
  - `start.js` (wired to `npm run dev`): Still attempts to spawn `backend/venv/Scripts/python.exe server.py` alongside `npx.cmd next dev` (despite `backend/` no longer existing).
  - `test.sh`: Attempts `cd backend && python -m pytest test_financial_models.py` followed by `npm test` (no `test` script exists in `package.json`).
  - `build.sh`: Runs `npm run build`.
  - `deploy.sh`: Template deployment script with empty `DEPLOYMENT_TARGET=""`.
  - `benchmark.ts`: Standalone benchmark harness calling `runModel` for Monte Carlo (10,000 sims), GBM (1,000 sims × 252 steps), VaR, and Portfolio Optimization (3,000 portfolios).

---

## 8. Verification Results (Build, Lint & Typecheck)

Checks executed directly against `frontend/` on `2026-12-13`:

1. **Production Build (`npm run build`):** **Passed (Exit Code 0)**
   - Next.js `16.2.5` (Turbopack) compiled in `48s` and generated `8/8` static pages in `3.8s`.
   - Route table produced:
     - Static (`○`): `/`, `/_not-found`, `/about`, `/archive`, `/auth`, `/insights`
     - Dynamic (`ƒ`): `/[modelSlug]`
     - Middleware: `ƒ Proxy (Middleware)`
   - Warnings emitted: `eslint` configuration key in `next.config.ts` is unrecognized/unsupported in Next.js 16; TypeScript validation was skipped (`ignoreBuildErrors: true`).

2. **ESLint (`npm run lint`):** **Failed (78 problems: 68 errors, 10 warnings)**
   - Dominant issues:
     - `@typescript-eslint/no-explicit-any` across `types.ts`, `engine/index.ts`, `SimulationContext.tsx`, `DynamicInputPanel.tsx`, `SimulationVisualization.tsx`, and chart components.
     - `react-hooks/set-state-in-effect` in `src/app/(editorial)/archive/page.tsx` and `src/app/components/ResearchNotes.tsx`.
     - `react/no-unescaped-entities` in `AIInsightPanel.tsx`.
     - `prefer-const` in `portfolioOptimization.ts`.
     - `@typescript-eslint/no-require-imports` in `start.js`.
     - Unused variables/imports (`options` in `middleware.ts`, `useAuth`/`Link` in `about/page.tsx`, `Monogram` in `(main)/page.tsx`, `maxV` in `SimulationVisualization.tsx`, `timeHorizon` in `StochasticPathLab.tsx`, `cols` in `stats.ts`).

3. **TypeScript Check (`npx tsc --noEmit`):** **Failed due to stale `.next/dev/types/validator.ts`**
   - Reported missing module errors for pre-route-group paths (`src/app/page.js`, `src/app/about/page.js`, etc. instead of `(main)/...` and `(editorial)/...`) cached in `.next/dev/`.

---

## 9. Known Gaps, Inconsistencies & Technical Debt

1. **Dead / Unhandled Navigation Links & Middleware Paths:**
   - `Sidebar.tsx` links to `/research-notes` and `/experiments`, which fall through to `[modelSlug]/page.tsx` (`Quantitative Laboratory`) and fail on execution because neither slug exists in `DynamicInputPanel.tsx` or `engine/index.ts`.
   - `middleware.ts` protects `/stress-testing`, which has no corresponding route or model implementation.
2. **Broken Dev & Test Entrypoints:**
   - `package.json` `dev` script runs `node start.js`, which tries to spawn `backend/venv/Scripts/python.exe` (removed in `24bb2a5`).
   - `test.sh` references removed `backend/` pytest files and a non-existent `npm test` script; there is currently no automated test suite for the TypeScript simulation engine.
3. **Unused Parameter & Missing Summary Metrics:**
   - `CompoundInterestData.inflationRate` is captured in `DynamicInputPanel.tsx` but ignored in `runCompoundInterest()` (`compoundInterest.ts`).
   - `SimulationVisualization.tsx` (`ResultsSummary`) renders metrics for 7 models but has no branch for `geometric-brownian-motion`.
   - `DynamicInputPanel.tsx` uses truthy checks (`if (p.field)`) when loading `?sim_id=` parameters, meaning legitimate `0` values (e.g., 0% rate or 0 monthly contribution) will not restore over defaults.
4. **Static AI Insights vs. Dynamic Analysis:**
   - `AIInsightPanel.tsx` passes `model_results` and `user_notes` into `generateAIInsight()`, but `aiInsight.ts` / `insightData.ts` returns a random prewritten paragraph per `model_type` without inspecting the simulation numbers or user notes.
5. **Local-Only Persistence Mismatch:**
   - `/archive` and `ResearchNotes` require Supabase authentication via `useAuth()` and `middleware.ts`, yet `simulationStore.ts` stores data only in browser `localStorage` (not synced to Supabase `public.simulations`), meaning saved runs and `?sim_id=` share links do not persist across browsers or devices.
6. **Env & Config Hygiene:**
   - `next.config.ts` contains the deprecated `eslint` key and disables both TypeScript and ESLint checks during builds.
   - `frontend/.env.local` and `frontend/.env.production.local` still define `NEXT_PUBLIC_API_BASE_URL`, which is no longer read anywhere in `frontend/src/`.
   - Fallback Supabase URL and anon key are hardcoded across three files (`middleware.ts`, `lib/supabase/client.ts`, `lib/supabase/server.ts`).
   - Stray empty/temp `nul` files exist in root, `backend/`, `frontend/`, and `frontend/src/app/`.
7. **Stale Documentation & Incomplete Android Scaffold:**
   - `frontend/docs/` (80+ files) still describes the old FastAPI + PostgreSQL + OpenAI + Three.js Bubble architecture.
   - `android/` is an unbuildable source-only Kotlin prototype referencing the deleted Render backend and an earlier dark neon UI theme.
