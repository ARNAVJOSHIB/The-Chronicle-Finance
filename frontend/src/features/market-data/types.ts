/**
 * Market Data Types and Interfaces
 * Core type definitions for financial data infrastructure
 */

import { z } from 'zod';

// ============================================================================
// Asset Class Enumerations
// ============================================================================

export enum AssetClass {
  EQUITY = 'equity',
  INDEX = 'index',
  ETF = 'etf',
  FX = 'fx',
  GOVERNMENT_BOND = 'government_bond',
  CORPORATE_BOND = 'corporate_bond',
  MUNICIPAL_BOND = 'municipal_bond',
  INFLATION = 'inflation',
  INTEREST_RATE = 'interest_rate',
  COMMODITY = 'commodity',
  CRYPTO = 'crypto',
}

export enum InstrumentType {
  STOCK = 'stock',
  ADR = 'adr',
  ETF = 'etf',
  ETN = 'etn',
  INDEX = 'index',
  PAIR = 'pair',
  SPOT = 'spot',
  FUTURE = 'future',
  BOND = 'bond',
  NOTE = 'note',
  CERTIFICATE = 'certificate',
  CPI = 'cpi',
  PPI = 'ppi',
  INTEREST_RATE = 'interest_rate',
  YIELD_CURVE = 'yield_curve',
}

// ============================================================================
// Core Data Types
// ============================================================================

export interface TimeSeriesPoint {
  datetime: string; // ISO 8601 UTC timestamp
  value: number;
  timezone: string; // e.g., 'UTC', 'America/New_York'
  source?: string;
  quality_flags?: DataQualityFlagType[];
}

export interface OHLCData {
  datetime: string; // ISO 8601 UTC timestamp
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
  adjusted_close?: number; // For corporate actions
  timezone: string;
  source?: string;
  quality_flags?: DataQualityFlagType[];
}

export interface QuoteData {
  datetime: string;
  bid: number;
  ask: number;
  mid?: number; // Calculated bid+ask/2
  last?: number;
  volume?: number;
  timezone: string;
  source?: string;
  quality_flags?: DataQualityFlagType[];
}

export type FinancialDataPoint = TimeSeriesPoint | OHLCData | QuoteData;

// ============================================================================
// Data Quality Flags
// ============================================================================

// ============================================================================
// Data Quality Flags
// ============================================================================

export const DataQualityFlag = {
  MISSING_OBSERVATION: 'missing_observation',
  DUPLICATE_RECORD: 'duplicate_record',
  INVALID_OHLC: 'invalid_ohlc',
  OUTLIER: 'outlier',
  MISSING_TRADING_DAY: 'missing_trading_day',
  CORPORATE_ACTION: 'corporate_action',
  CURRENCY_MISMATCH: 'currency_mismatch',
  TIMEZONE_INCONSISTENCY: 'timezone_inconsistency',
  UNTRUSTED_SOURCE: 'untrusted_source',
  DELAYED_DATA: 'delayed_data',
  SUPPRESSED_DATA: 'suppressed_data', // For illiquid instruments
  ESTIMATED_VALUE: 'estimated_value',
} as const;

export type DataQualityFlagType = typeof DataQualityFlag[keyof typeof DataQualityFlag];

export interface QualityIssue {
  flag: DataQualityFlagType;
  datetime: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
  description: string;
  affected_fields?: string[];
  suggested_action?: string;
  resolved: boolean;
  resolved_at?: string;
}

// ============================================================================
// Corporate Actions
// ============================================================================

export interface CorporateAction {
  type: 'dividend' | 'split' | 'merger' | 'acquisition' | 'spinoff' | 'rights_issue';
  ex_date: string;
  record_date?: string;
  payment_date?: string;
  description: string;
  adjustment_factor?: number;
  notes?: string;
}

// ============================================================================
// Dataset Metadata
// ============================================================================

export interface DatasetMetadata {
  id: string; // Unique dataset identifier
  name: string;
  description: string;
  provider: string; // Data provider name
  provider_id?: string; // Provider's internal ID
  asset_class: AssetClass;
  instrument_type?: InstrumentType;
  symbol: string; // Ticker symbol
  currency: string; // ISO 4217 currency code
  region: string; // Market region code (e.g., 'US', 'EU', 'GLOBAL')
  exchange: string; // Exchange name
  instrument_name?: string; // Full instrument name
  last_updated?: string; // ISO 8601 UTC timestamp
  provider_retrieval_timestamp?: string;
  data_start_date?: string;
  data_end_date?: string;
  frequency: 'tick' | '1min' | '5min' | '15min' | '30min' | 'hourly' | 'daily' | 'weekly' | 'monthly';
  timezone: string; // Primary timezone for the data
  is_adjusted: boolean; // Whether data is adjusted for corporate actions
  has_dividends: boolean;
  has_splits: boolean;
  corporate_actions?: CorporateAction[];
  version: string; // Dataset version
  transformation_log?: TransformationLog[];
}

export interface TransformationLog {
  timestamp: string;
  transformation_type: 'normalization' | 'adjustment' | 'currency_conversion' | 'timezone_conversion' | 'validation_fix';
  description: string;
  parameters?: Record<string, unknown>;
  performed_by: string; // User/system that performed the transformation
  source_dataset_id?: string;
}

// ============================================================================
// Dataset Versioning
// ============================================================================

export interface DatasetVersion {
  version_id: string; // UUID
  dataset_id: string;
  version_number: string; // Semantic version (e.g., '1.0.0', 'v2024-01-15')
  created_at: string;
  created_by?: string;
  parent_version_id?: string;
  changelog?: string[];
  data_hash: string; // SHA-256 hash of normalized data for integrity verification
  record_count: number;
  provider_metadata: Record<string, unknown>;
  retrieval_timestamp: string;
  transformation_log?: TransformationLog[];
}

// ============================================================================
// Licensing Information
// ============================================================================

export interface LicensingInfo {
  license_type: 'commercial' | 'subscription' | 'open_source' | 'public_domain' | 'research' | 'restricted';
  license_name: string;
  license_url?: string;
  api_key_env_var?: string;
  attribution_required: boolean;
  redistribution_allowed: boolean;
  modification_allowed: boolean;
  commercial_use_allowed: boolean;
  usage_limit?: string; // e.g., '1000 requests/day', 'unlimited'
  attribution_text?: string;
  terms_of_use?: string;
  expires_at?: string;
  renewal_required: boolean;
  cost?: number; // Monthly/yearly cost if applicable
  currency?: string;
}

export interface ProviderLicense {
  provider: string;
  datasets: string[]; // Dataset IDs covered by this license
  licensing: LicensingInfo;
  verification_method?: string; // How to verify license compliance
}

// ============================================================================
// Provider Configuration
// ============================================================================

export interface ProviderConfig {
  name: string;
  api_key_env_var?: string;
  base_url?: string;
  rate_limit?: {
    requests_per_minute: number;
    burst_size?: number;
  };
  authentication?: {
    type: 'api_key' | 'oauth' | 'token' | 'basic';
    header_name?: string;
    token_url?: string;
    client_id?: string;
    client_secret?: string;
  };
  data_formats: ('json' | 'csv' | 'xml' | 'parquet' | 'arrow')[];
  supported_assets: AssetClass[];
  supported_frequencies: string[];
  licensing: LicensingInfo;
}

// ============================================================================
// Data Retrieval Request/Response
// ============================================================================

export interface DataRequest {
  dataset_id: string;
  start_date: string;
  end_date: string;
  frequency?: string;
  adjust_for_corporate_actions?: boolean;
  include_dividends?: boolean;
  include_splits?: boolean;
  currency?: string;
  timezone?: string;
}

export interface DataResponse {
  dataset_id: string;
  data: FinancialDataPoint[];
  metadata: DatasetMetadata;
  version: DatasetVersion;
  quality_issues: QualityIssue[];
  retrieved_at: string;
}

// ============================================================================
// Zod Schemas for Validation
// ============================================================================

export const TimeSeriesPointSchema = z.object({
  datetime: z.string().datetime(),
  value: z.number(),
  timezone: z.string(),
  source: z.string().optional(),
  quality_flags: z.array(z.enum(Object.values(DataQualityFlag))).optional(),
});

export const OHLCDataSchema = z.object({
  datetime: z.string().datetime(),
  open: z.number(),
  high: z.number(),
  low: z.number(),
  close: z.number(),
  volume: z.number().positive().optional(),
  adjusted_close: z.number().optional(),
  timezone: z.string(),
  source: z.string().optional(),
  quality_flags: z.array(z.enum(Object.values(DataQualityFlag))).optional(),
});

export const QuoteDataSchema = z.object({
  datetime: z.string().datetime(),
  bid: z.number(),
  ask: z.number(),
  mid: z.number().optional(),
  last: z.number().optional(),
  volume: z.number().positive().optional(),
  timezone: z.string(),
  source: z.string().optional(),
  quality_flags: z.array(z.enum(Object.values(DataQualityFlag))).optional(),
});

export const DatasetMetadataSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string(),
  provider: z.string(),
  asset_class: z.nativeEnum(AssetClass),
  symbol: z.string(),
  currency: z.string().length(3),
  region: z.string(),
  exchange: z.string(),
  frequency: z.enum(['tick', '1min', '5min', '15min', '30min', 'hourly', 'daily', 'weekly', 'monthly']),
  timezone: z.string(),
  is_adjusted: z.boolean(),
  has_dividends: z.boolean(),
  has_splits: z.boolean(),
  version: z.string(),
});

// ============================================================================
// Index Signatures for Supabase
// ============================================================================

// Dataset record for Supabase
export interface DatasetRecord {
  id: string; // Primary key
  name: string;
  description: string;
  provider: string;
  symbol: string;
  asset_class: AssetClass;
  instrument_type?: string;
  currency: string;
  region: string;
  exchange: string;
  data: FinancialDataPoint[]; // JSONB column
  metadata: DatasetMetadata; // JSONB column
  current_version: string;
  licenses: ProviderLicense[]; // JSONB column
  created_at: string;
  updated_at: string;
  last_retrieved: string;
}

// Dataset version record
export interface DatasetVersionRecord {
  id: string; // Primary key (UUID)
  dataset_id: string; // Foreign key
  version_number: string;
  created_at: string;
  changelog: string[]; // JSONB
  data_hash: string;
  record_count: number;
  provider_metadata: Record<string, unknown>; // JSONB
}

// Quality flags record
export interface QualityFlagsRecord {
  id: string; // Primary key (UUID)
  dataset_id: string;
  datetime: string;
  flag_type: DataQualityFlagType;
  severity: 'info' | 'warning' | 'error' | 'critical';
  description: string;
  affected_fields?: string[]; // JSONB
  resolved: boolean;
  resolved_at?: string;
}