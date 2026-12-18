/**
 * Provider Configurations
 * Configuration for each data provider including API details, rate limits, and licensing
 */

import { ProviderConfig, AssetClass } from '../types';

// ============================================================================
// Provider Configurations with Licensing Information
// ============================================================================

export const PROVIDER_CONFIGS: Record<string, ProviderConfig> = {
  // Equities & Indices Providers
  'yahoo_finance': {
    name: 'Yahoo Finance',
    base_url: 'https://query1.finance.yahoo.com/v8/finance/chart',
    rate_limit: {
      requests_per_minute: 2000, // Free tier limit
      burst_size: 100,
    },
    data_formats: ['json'],
    supported_assets: [AssetClass.EQUITY, AssetClass.ETF, AssetClass.INDEX],
    supported_frequencies: ['1min', '5min', '15min', '30min', 'hourly', 'daily', 'weekly', 'monthly'],
    licensing: {
      license_type: 'restricted',
      license_name: 'Yahoo Finance Public API - Non-commercial Use',
      attribution_required: true,
      redistribution_allowed: false,
      modification_allowed: false,
      commercial_use_allowed: false,
      usage_limit: '2000 req/min, 1M req/month',
      attribution_text: 'Data provided by Yahoo Finance',
      terms_of_use: 'https://www.yahoo.com/legal/terms/',
      renewal_required: false,
    },
  },

  'alphavantage': {
    name: 'Alpha Vantage',
    base_url: 'https://www.alphavantage.co/query',
    rate_limit: {
      requests_per_minute: 5, // Free tier
      burst_size: 5,
    },
    data_formats: ['json', 'csv'],
    supported_assets: [AssetClass.EQUITY, AssetClass.INDEX],
    supported_frequencies: ['1min', '5min', '15min', '30min', 'hourly', 'daily', 'weekly', 'monthly'],
    licensing: {
      license_type: 'subscription',
      license_name: 'Alpha Vantage API Key',
      api_key_env_var: 'ALPHAVANTAGE_API_KEY',
      attribution_required: true,
      redistribution_allowed: false,
      modification_allowed: false,
      commercial_use_allowed: true,
      usage_limit: '5 req/min (Free), 120 req/min (Pro)',
      attribution_text: 'Stock market data provided by Alpha Vantage',
      terms_of_use: 'https://www.alphavantage.co/terms/',
      renewal_required: true,
    },
  },

  'tiingo': {
    name: 'Tiingo',
    base_url: 'https://api.tiingo.com/tiingo',
    api_key_env_var: 'TIINGO_API_KEY',
    rate_limit: {
      requests_per_minute: 200,
    },
    data_formats: ['json'],
    supported_assets: [AssetClass.EQUITY, AssetClass.ETF, AssetClass.INDEX, AssetClass.CRYPTO],
    supported_frequencies: ['daily', 'weekly', 'monthly'],
    licensing: {
      license_type: 'subscription',
      license_name: 'Tiingo Data API',
      attribution_required: true,
      redistribution_allowed: false,
      modification_allowed: false,
      commercial_use_allowed: true,
      usage_limit: '200 req/min',
      attribution_text: 'Data provided by Tiingo',
      terms_of_use: 'https://developers.tiingo.com/terms',
      renewal_required: true,
      cost: 10, // Monthly cost in USD
      currency: 'USD',
    },
  },

  // FX Providers
  'fixer': {
    name: 'Fixer.io',
    base_url: 'https://data.fixer.io/api/latest',
    api_key_env_var: 'FIXER_API_KEY',
    rate_limit: {
      requests_per_minute: 1000, // Free tier
      burst_size: 100,
    },
    data_formats: ['json'],
    supported_assets: [AssetClass.FX],
    supported_frequencies: ['hourly', 'daily'],
    licensing: {
      license_type: 'subscription',
      license_name: 'Fixer.io Exchange Rates',
      attribution_required: true,
      redistribution_allowed: false,
      modification_allowed: false,
      commercial_use_allowed: true,
      usage_limit: '1000 req/month (Free), Custom for paid plans',
      attribution_text: 'Exchange rates provided by Fixer.io',
      terms_of_use: 'https://fixer.io/terms',
      renewal_required: true,
    },
  },

  'open_exchange_rates': {
    name: 'Open Exchange Rates',
    base_url: 'https://openexchangerates.org/api',
    api_key_env_var: 'OPENEXCHANGERATES_APP_ID',
    rate_limit: {
      requests_per_minute: 1000,
    },
    data_formats: ['json'],
    supported_assets: [AssetClass.FX],
    supported_frequencies: ['hourly', 'daily', 'monthly'],
    licensing: {
      license_type: 'subscription',
      license_name: 'Open Exchange Rates API',
      attribution_required: true,
      redistribution_allowed: false,
      modification_allowed: false,
      commercial_use_allowed: true,
      usage_limit: '1000 req/month (Free), Higher for paid plans',
      attribution_text: 'Exchange rate data provided by Open Exchange Rates',
      terms_of_use: 'https://openexchangerates.org/terms/',
      renewal_required: true,
      cost: 15, // Monthly in USD
      currency: 'USD',
    },
  },

  // Bond & Yield Providers
  'federal_reserve': {
    name: 'Federal Reserve Economic Data (FRED)',
    base_url: 'https://api.stlouisfed.org/fred',
    api_key_env_var: 'FRED_API_KEY',
    rate_limit: {
      requests_per_minute: 120,
    },
    data_formats: ['json'],
    supported_assets: [AssetClass.GOVERNMENT_BOND, AssetClass.INTEREST_RATE],
    supported_frequencies: ['daily', 'weekly', 'monthly'],
    licensing: {
      license_type: 'open_source',
      license_name: 'FRED API License',
      attribution_required: true,
      redistribution_allowed: true,
      modification_allowed: true,
      commercial_use_allowed: true,
      usage_limit: '120 req/min',
      attribution_text: 'Data provided by Federal Reserve Economic Data (FRED)',
      terms_of_use: 'https://fred.stlouisfed.org/docs/api/fred/',
      renewal_required: false,
    },
  },

  // Inflation Data Providers
  'bureau_of_labor_statistics': {
    name: 'Bureau of Labor Statistics',
    base_url: 'https://api.bls.gov/publicAPI/v2/timeseries/data',
    rate_limit: {
      requests_per_minute: 25, // 25000 per day
    },
    data_formats: ['json'],
    supported_assets: [AssetClass.INFLATION],
    supported_frequencies: ['monthly'],
    licensing: {
      license_type: 'public_domain',
      license_name: 'BLS Public Data License',
      attribution_required: true,
      redistribution_allowed: true,
      modification_allowed: true,
      commercial_use_allowed: true,
      usage_limit: '25000 req/day',
      attribution_text: 'Data provided by Bureau of Labor Statistics',
      terms_of_use: 'https://www.bls.gov/bls/api.htm',
      renewal_required: false,
    },
  },

  // Alternative providers
  'polygon_io': {
    name: 'Polygon.io',
    base_url: 'https://api.polygon.io/v2',
    api_key_env_var: 'POLYGON_API_KEY',
    rate_limit: {
      requests_per_minute: 5, // Free tier
    },
    data_formats: ['json', 'csv'],
    supported_assets: [AssetClass.EQUITY, AssetClass.ETF, AssetClass.FX, AssetClass.CRYPTO],
    supported_frequencies: ['tick', '1min', '5min', '15min', '30min', 'hourly', 'daily', 'weekly'],
    licensing: {
      license_type: 'subscription',
      license_name: 'Polygon.io Market Data API',
      attribution_required: true,
      redistribution_allowed: false,
      modification_allowed: false,
      commercial_use_allowed: true,
      usage_limit: '5 req/min (Free), 100000 req/min (Pro)',
      attribution_text: 'Market data provided by Polygon.io',
      terms_of_use: 'https://polygon.io/terms',
      renewal_required: true,
      cost: 199, // Monthly in USD
      currency: 'USD',
    },
  },
};

// ============================================================================
// Provider Index for Quick Lookup
// ============================================================================

export const PROVIDERS_BY_ASSET_CLASS: Record<AssetClass, string[]> = {
  [AssetClass.EQUITY]: ['yahoo_finance', 'alphavantage', 'tiingo', 'polygon_io'],
  [AssetClass.INDEX]: ['yahoo_finance', 'alphavantage', 'tiingo', 'polygon_io'],
  [AssetClass.ETF]: ['yahoo_finance', 'alphavantage', 'tiingo', 'polygon_io'],
  [AssetClass.FX]: ['fixer', 'open_exchange_rates'],
  [AssetClass.GOVERNMENT_BOND]: ['federal_reserve'],
  [AssetClass.CORPORATE_BOND]: ['federal_reserve', 'polygon_io'],
  [AssetClass.MUNICIPAL_BOND]: [], // Municipal bond data not yet configured
  [AssetClass.INFLATION]: ['bureau_of_labor_statistics'],
  [AssetClass.INTEREST_RATE]: ['federal_reserve', 'bureau_of_labor_statistics'],
  [AssetClass.COMMODITY]: [], // No commodity providers configured
  [AssetClass.CRYPTO]: ['tiingo', 'polygon_io'],
};

// ============================================================================
// License Registry
// This tracks all licensing conditions for datasets
// ============================================================================

export const LICENSE_REGISTRY: Record<string, {
  provider: string;
  datasets: string[];
  licensing: {
    license_type: string;
    license_name: string;
    requires_attribution: boolean;
    attribution_text: string;
    terms_of_use: string;
    usage_restrictions: string[];
    expires_at?: string;
  };
}> = {
  'yahoo_finance_equities': {
    provider: 'yahoo_finance',
    datasets: ['^GSPC', '^DJI', '^IXIC', '^RUT', 'AAPL', 'MSFT', 'GOOGL', 'AMZN'],
    licensing: {
      license_type: 'restricted',
      license_name: 'Yahoo Finance Non-Commercial License',
      requires_attribution: true,
      attribution_text: 'Data provided by Yahoo Finance',
      terms_of_use: 'https://www.yahoo.com/legal/terms/',
      usage_restrictions: [
        'Non-commercial use only',
        'Maximum 2000 requests per minute',
        'No redistribution',
      ],
    },
  },
  'federal_reserve_bonds': {
    provider: 'federal_reserve',
    datasets: [
      'DGS10', 'DGS1', 'DGS2', 'DGS5',  // Yield curves
      'TB1Y', 'TB3Y', 'TB5Y', 'TB10Y',  // Treasury rates
      'CPIAUCSL', // Inflation
    ],
    licensing: {
      license_type: 'open_source',
      license_name: 'Federal Reserve Public Data License',
      requires_attribution: true,
      attribution_text: 'Data provided by Federal Reserve Economic Data (FRED)',
      terms_of_use: 'https://fred.stlouisfed.org/docs/api/fred/',
      usage_restrictions: [],
    },
  },
  'bls_inflation': {
    provider: 'bureau_of_labor_statistics',
    datasets: [
      'CUUR0000SA0', // All items CPI
      'CUUR0000SAF', // Food CPI
      'CUUR0000SAH', // Housing CPI
      'CUUR0000SAO', // Other items CPI
    ],
    licensing: {
      license_type: 'public_domain',
      license_name: 'BLS Public Data License',
      requires_attribution: true,
      attribution_text: 'Data provided by Bureau of Labor Statistics',
      terms_of_use: 'https://www.bls.gov/bls/api.htm',
      usage_restrictions: [],
    },
  },
};