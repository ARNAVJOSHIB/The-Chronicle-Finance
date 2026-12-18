-- ============================================================================
-- Chronicle Finance - Complete Supabase Schema
-- ============================================================================
-- Run this script in the Supabase SQL Editor to set up the full database
-- with proper Row-Level Security policies for user isolation

-- ============================================================================
-- 1. EXTENSIONS
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 2. PROFILES TABLE - User profile data
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    avatar_url TEXT,
    subscription_tier TEXT DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro', 'enterprise')),
    preferences JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============================================================================
-- 3. MODEL VERSIONS TABLE - Track model implementations and versions
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.model_versions (
    id TEXT PRIMARY KEY,
    model_name TEXT NOT NULL,
    version TEXT NOT NULL,
    model_engine_version TEXT NOT NULL,
    description TEXT,
    metadata JSONB DEFAULT '{}',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(model_name, version)
);

-- ============================================================================
-- 4. DATASETS TABLE - Raw dataset storage (for research & training data)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.datasets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    file_path TEXT,
    file_size BIGINT,
    file_metadata JSONB DEFAULT '{},
    tags TEXT[],
    is_public BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============================================================================
-- 5. DATASET_VERSIONS TABLE - Versioned datasets for reproducibility
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.dataset_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    dataset_id UUID NOT NULL REFERENCES public.datasets(id) ON DELETE CASCADE,
    version_number TEXT NOT NULL,
    file_path TEXT,
    file_hash TEXT,
    file_size BIGINT,
    data_preview JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(dataset_id, version_number)
);

-- ============================================================================
-- 6. SIMULATIONS TABLE - Core simulation records
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.simulations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    model_type TEXT NOT NULL,
    model_version TEXT NOT NULL DEFAULT '1.0.0',
    model_engine_version TEXT NOT NULL DEFAULT '1.0.0',
    random_seed BIGINT,
    dataset_version_id UUID REFERENCES public.dataset_versions(id),
    parameters JSONB NOT NULL,
    results JSONB NOT NULL,
    status TEXT DEFAULT 'completed' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
    execution_time_ms BIGINT,
    error_message TEXT,
    notes TEXT,
    tags TEXT[],
    share_token TEXT UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============================================================================
-- 7. SIMULATION_RUNS TABLE - Historical simulation runs with versioning
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.simulation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    simulation_id UUID NOT NULL REFERENCES public.simulations(id) ON DELETE CASCADE,
    run_number INTEGER NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    model_type TEXT NOT NULL,
    model_version TEXT NOT NULL,
    model_engine_version TEXT NOT NULL,
    random_seed BIGINT,
    dataset_version_id UUID REFERENCES public.dataset_versions(id),
    parameters JSONB NOT NULL,
    results JSONB NOT NULL,
    status TEXT DEFAULT 'completed' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
    execution_time_ms BIGINT,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(simulation_id, run_number)
);

-- ============================================================================
-- 8. RESEARCH_NOTES TABLE - User notes and annotations on simulations
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.research_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    simulation_id UUID REFERENCES public.simulations(id) ON DELETE SET NULL,
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}',
    is_public BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============================================================================
-- 9. EXPERIMENTS TABLE - Research experiment tracking
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.experiments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    hypothesis TEXT,
    parameters JSONB DEFAULT '{}',
    status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'running', 'completed', 'failed', 'archived')),
    results_summary JSONB,
    tags TEXT[],
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============================================================================
-- 10. EXPERIMENT_RUNS TABLE - Individual runs within experiments
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.experiment_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    experiment_id UUID NOT NULL REFERENCES public.experiments(id) ON DELETE CASCADE,
    run_number INTEGER NOT NULL,
    simulation_ids UUID[],
    parameters JSONB NOT NULL,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
    results JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(experiment_id, run_number)
);

-- ============================================================================
-- 11. PORTFOLIOS TABLE - Portfolio definitions and watchlists
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.portfolios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    assets JSONB NOT NULL,
    weights JSONB,
    metadata JSONB DEFAULT '{}',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============================================================================
-- 12. BACKTEST_RUNS TABLE - Portfolio backtesting results
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.backtest_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    portfolio_id UUID REFERENCES public.portfolios(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    parameters JSONB NOT NULL,
    results JSONB,
    metrics JSONB,
    status TEXT DEFAULT 'completed' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============================================================================
-- 13. REPORTS TABLE - Generated analysis reports
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    simulation_id UUID REFERENCES public.simulations(id) ON DELETE SET NULL,
    experiment_id UUID REFERENCES public.experiments(id) ON DELETE SET NULL,
    report_type TEXT NOT NULL,
    title TEXT NOT NULL,
    content JSONB NOT NULL,
    file_path TEXT,
    storage_path TEXT,
    file_size BIGINT,
    access_level TEXT DEFAULT 'private' CHECK (access_level IN ('private', 'shareable', 'public')),
    share_token TEXT UNIQUE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============================================================================
-- 14. AUDIT_LOGS TABLE - Security and compliance audit trail
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    details JSONB,
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============================================================================
-- 15. TRIGGER: Auto-update updated_at columns
-- ============================================================================
CREATE OR REPLACE FUNCTION public.update_trigger()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 16. ROW LEVEL SECURITY POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.datasets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dataset_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.simulations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.simulation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.research_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.experiments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.experiment_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backtest_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- Profiles RLS Policies
-- ============================================================================
CREATE POLICY "Users can view own profile" 
    ON public.profiles FOR SELECT 
    USING (auth.uid() = user_id);

CREATE POLICY "Users can update own profile" 
    ON public.profiles FOR UPDATE 
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- Datasets RLS Policies
-- ============================================================================
CREATE POLICY "Users can view their datasets" 
    ON public.datasets FOR SELECT 
    USING (auth.uid() = owner_id OR is_public = true);

CREATE POLICY "Users can insert their datasets" 
    ON public.datasets FOR INSERT 
    WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Users can update their datasets" 
    ON public.datasets FOR UPDATE 
    USING (auth.uid() = owner_id OR is_public = true)
    WITH CHECK (auth.uid() = owner_id OR is_public = true);

CREATE POLICY "Users can delete their datasets" 
    ON public.datasets FOR DELETE 
    USING (auth.uid() = owner_id);

-- ============================================================================
-- Dataset Versions RLS Policies
-- ============================================================================
CREATE POLICY "Users can view dataset versions they own" 
    ON public.dataset_versions FOR SELECT 
    USING (EXISTS (SELECT 1 FROM public.datasets d WHERE d.id = dataset_versions.dataset_id AND d.owner_id = auth.uid()));

-- ============================================================================
-- Simulations RLS Policies
-- ============================================================================
CREATE POLICY "Users can view their simulations" 
    ON public.simulations FOR SELECT 
    USING (auth.uid() = user_id OR share_token IS NOT NULL);

CREATE POLICY "Users can insert their simulations" 
    ON public.simulations FOR INSERT 
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their simulations" 
    ON public.simulations FOR UPDATE 
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their simulations" 
    ON public.simulations FOR DELETE 
    USING (auth.uid() = user_id);

-- ============================================================================
-- Simulation Runs RLS Policies
-- ============================================================================
CREATE POLICY "Users can view their simulation runs" 
    ON public.simulation_runs FOR SELECT 
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their simulation runs" 
    ON public.simulation_runs FOR INSERT 
    WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- Research Notes RLS Policies
-- ============================================================================
CREATE POLICY "Users can view their research notes" 
    ON public.research_notes FOR SELECT 
    USING (auth.uid() = user_id OR is_public = true);

CREATE POLICY "Users can insert their research notes" 
    ON public.research_notes FOR INSERT 
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their research notes" 
    ON public.research_notes FOR UPDATE 
    USING (auth.uid() = user_id OR is_public = true)
    WITH CHECK (auth.uid() = user_id OR is_public = true);

CREATE POLICY "Users can delete their research notes" 
    ON public.research_notes FOR DELETE 
    USING (auth.uid() = user_id);

-- ============================================================================
-- Experiments RLS Policies
-- ============================================================================
CREATE POLICY "Users can view their experiments" 
    ON public.experiments FOR SELECT 
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their experiments" 
    ON public.experiments FOR INSERT 
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their experiments" 
    ON public.experiments FOR UPDATE 
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their experiments" 
    ON public.experiments FOR DELETE 
    USING (auth.uid() = user_id);

-- ============================================================================
-- Experiment Runs RLS Policies
-- ============================================================================
CREATE POLICY "Users can view their experiment runs" 
    ON public.experiment_runs FOR SELECT 
    USING (EXISTS (SELECT 1 FROM public.experiments e WHERE e.id = experiment_runs.experiment_id AND e.user_id = auth.uid()));

CREATE POLICY "Users can manage their experiment runs" 
    ON public.experiment_runs FOR ALL 
    USING (EXISTS (SELECT 1 FROM public.experiments e WHERE e.id = experiment_runs.experiment_id AND e.user_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.experiments e WHERE e.id = experiment_runs.experiment_id AND e.user_id = auth.uid()));

-- ============================================================================
-- Portfolios RLS Policies
-- ============================================================================
CREATE POLICY "Users can view their portfolios" 
    ON public.portfolios FOR SELECT 
    USING (auth.uid() = user_id);

CREATE POLICY "Users can manage their portfolios" 
    ON public.portfolios FOR ALL 
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- Backtest Runs RLS Policies
-- ============================================================================
CREATE POLICY "Users can view their backtest runs" 
    ON public.backtest_runs FOR SELECT 
    USING (auth.uid() = user_id);

CREATE POLICY "Users can manage their backtest runs" 
    ON public.backtest_runs FOR ALL 
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- Reports RLS Policies
-- ============================================================================
CREATE POLICY "Users can view their reports" 
    ON public.reports FOR SELECT 
    USING (auth.uid() = user_id OR access_level IN ('shareable', 'public') OR share_token IS NOT NULL);

CREATE POLICY "Users can insert their reports" 
    ON public.reports FOR INSERT 
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their reports" 
    ON public.reports FOR UPDATE 
    USING (auth.uid() = user_id OR access_level IN ('shareable', 'public'))
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their reports" 
    ON public.reports FOR DELETE 
    USING (auth.uid() = user_id);

-- ============================================================================
-- Audit Logs RLS Policies (admin access only)
-- ============================================================================
CREATE POLICY "Admins can view audit logs" 
    ON public.audit_logs FOR SELECT 
    USING (auth.role() = 'admin');

CREATE POLICY "Users can insert their own audit entries" 
    ON public.audit_logs FOR INSERT 
    WITH CHECK (auth.uid() = user_id OR auth.role() = 'admin');

-- ============================================================================
-- 17. INITIAL DATA: Model Versions
-- ============================================================================
INSERT INTO public.model_versions (id, model_name, version, model_engine_version, description) VALUES
('mv-001', 'compound-interest', '1.0.0', '1.0.0', 'Compound Interest Calculator'),
('mv-002', 'discounted-cash-flow', '1.0.0', '1.0.0', 'Discounted Cash Flow Valuation'),
('mv-003', 'monte-carlo', '1.0.0', '1.0.0', 'Monte Carlo Simulation Engine'),
('mv-004', 'geometric-brownian-motion', '1.0.0', '1.0.0', 'Geometric Brownian Motion Model'),
('mv-005', 'portfolio-optimization', '1.0.0', '1.0.0', 'Portfolio Optimization Algorithm'),
('mv-006', 'value-at-risk', '1.0.0', '1.0.0', 'Value at Risk Calculator'),
('mv-007', 'correlation-matrix', '1.0.0', '1.0.0', 'Correlation Matrix Generator'),
('mv-008', 'volatility-lab', '1.0.0', '1.0.0', 'Volatility Analysis Lab');

-- ============================================================================
-- 18. INDEXES FOR PERFORMANCE
-- ============================================================================
-- Simulation indexes
CREATE INDEX IF NOT EXISTS idx_simulations_user_id ON public.simulations(user_id);
CREATE INDEX IF NOT EXISTS idx_simulations_model_type ON public.simulations(model_type);
CREATE INDEX IF NOT EXISTS idx_simulations_created_at ON public.simulations(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_simulations_status ON public.simulations(status);
CREATE INDEX IF NOT EXISTS idx_simulations_share_token ON public.simulations(share_token);

-- Simulation Runs indexes
CREATE INDEX IF NOT EXISTS idx_simulation_runs_simulation_id ON public.simulation_runs(simulation_id);
CREATE INDEX IF NOT EXISTS idx_simulation_runs_user_id ON public.simulation_runs(user_id);

-- Research Notes indexes
CREATE INDEX IF NOT EXISTS idx_research_notes_user_id ON public.research_notes(user_id);
CREATE INDEX IF NOT EXISTS idx_research_notes_simulation_id ON public.research_notes(simulation_id);

-- Datasets indexes
CREATE INDEX IF NOT EXISTS idx_datasets_owner_id ON public.datasets(owner_id);
CREATE INDEX IF NOT EXISTS idx_datasets_tags ON public.datasets USING GIN(tags);

-- Experiments indexes
CREATE INDEX IF NOT EXISTS idx_experiments_user_id ON public.experiments(user_id);
CREATE INDEX IF NOT EXISTS idx_experiments_status ON public.experiments(status);

-- Reports indexes
CREATE INDEX IF NOT EXISTS idx_reports_user_id ON public.reports(user_id);
CREATE INDEX IF NOT EXISTS idx_reports_share_token ON public.reports(share_token);
CREATE INDEX IF NOT EXISTS idx_reports_type ON public.reports(report_type);

-- Audit Logs indexes
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON public.audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- General indexes
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_dataset_versions_dataset_id ON public.dataset_versions(dataset_id);

-- ============================================================================
-- 19. STORAGE BUCKET CONFIGURATION (Supabase Storage)
-- ============================================================================
-- Note: Storage buckets should be created via Supabase Dashboard or API
-- 
-- Recommended buckets:
-- 1. 'reports' - For generated reports (PDF, images)
-- 2. 'datasets' - For user-uploaded datasets  
-- 3. 'exports' - For simulation exports (CSV, JSON)
-- 4. 'models' - For ML model artifacts (future)
--
-- Each bucket should have appropriate policies:
-- - Public: read access for all
-- - Private: read/write only for owner