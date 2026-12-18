/**
 * FX Data Adapters
 * Adapters for foreign exchange rate data
 */

import {
  FinancialDataPoint,
  OHLCData,
  TimeSeriesPoint,
  DataRequest,
  DataResponse,
  DatasetMetadata,
  DatasetVersion,
  QualityIssue,
  AssetClass,
  DataQualityFlag,
  ProviderConfig,
} from '../types';
import { PROVIDER_CONFIGS } from '../providers/providerConfigs';

// ============================================================================
// Fixer.io Adapter for FX Rates
// ============================================================================

export class FixerIOAdapter {
  private readonly config = PROVIDER_CONFIGS['fixer'];
  private readonly provider = 'fixer';

  async fetchData(request: DataRequest): Promise<DataResponse> {
    const apiKey = process.env.FIXER_API_KEY || '';
    const url = `https://data.fixer.io/api/timeseries?access_key=${apiKey}&base=${request.dataset_id.split('_')[0]}&symbols=${request.dataset_id.split('_')[1] || ''}&date_from=${request.start_date}&date_to=${request.end_date}`;

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Fixer.io API error: ${response.statusText}`);
    }

    const rawData = await response.json();
    const normalizedData = this.normalizeData(rawData, this.provider);

    const metadata = await this.getMetadata(request.dataset_id);
    const qualityIssues = this.validateData(normalizedData, metadata);

    return {
      dataset_id: request.dataset_id,
      data: normalizedData,
      metadata,
      version: await this.getVersion(),
      quality_issues: qualityIssues,
      retrieved_at: new Date().toISOString(),
    };
  }

  normalizeData(rawData: unknown, provider: string): TimeSeriesPoint[] {
    const result: TimeSeriesPoint[] = [];

    if (!rawData || typeof rawData !== 'object') {
      return result;
    }

    const rates = (rawData as Record<string, unknown>)['rates'] as Record<string, Record<string, number>> | undefined;

    if (!rates) {
      return result;
    }

    for (const [dateStr, rateData] of Object.entries(rates)) {
      if (!rateData || typeof rateData !== 'object') continue;

      const rateValue = Object.values(rateData)[0]; // Get first symbol rate
      if (!rateValue) continue;

      const point: TimeSeriesPoint = {
        datetime: new Date(dateStr).toISOString(),
        value: rateValue as number,
        timezone: 'UTC',
        source: provider,
      };

      result.push(point);
    }

    return result.sort((a, b) => a.datetime.localeCompare(b.datetime));
  }

  validateData(data: TimeSeriesPoint[], metadata: DatasetMetadata): QualityIssue[] {
    const issues: QualityIssue[] = [];

    for (let i = 0; i < data.length; i++) {
      const point = data[i];
      const prevPoint = i > 0 ? data[i - 1] : null;

      // Check for negative rates
      if (point.value < 0) {
        issues.push({
          flag: DataQualityFlag.OUTLIER,
          datetime: point.datetime,
          severity: 'warning',
          description: 'Negative exchange rate detected',
          suggested_action: 'Verify rate calculation',
          resolved: false,
        });
      }

      // Check for extreme movements (> 10% change)
      if (prevPoint && Math.abs(point.value - prevPoint.value) / prevPoint.value > 0.1) {
        issues.push({
          flag: DataQualityFlag.OUTLIER,
          datetime: point.datetime,
          severity: 'warning',
          description: `Large rate change detected: ${((point.value - prevPoint.value) / prevPoint.value * 100).toFixed(2)}%`,
          suggested_action: 'Verify rate movement',
          resolved: false,
        });
      }

      // Check for rate of 0 or very close to 0
      if (point.value === 0 || point.value < 0.001) {
        issues.push({
          flag: DataQualityFlag.MISSING_OBSERVATION,
          datetime: point.datetime,
          severity: 'error',
          description: 'Exchange rate is zero or near-zero',
          suggested_action: 'Data quality issue - check source',
          resolved: false,
        });
      }
    }

    return issues;
  }

  async getMetadata(pair: string): Promise<DatasetMetadata> {
    // Parse pair like "USD_EUR" -> base=USD, target=EUR
    const parts = pair.split('_');
    const baseCurrency = parts[0] || 'USD';
    const targetCurrency = parts[1] || 'EUR';

    return {
      id: `fixer_${pair}_v${new Date().toISOString().split('T')[0]}`,
      name: `${baseCurrency}/${targetCurrency} Exchange Rate`,
      description: `FX spot rate: ${baseCurrency} to ${targetCurrency}`,
      provider: this.provider,
      symbol: pair,
      asset_class: AssetClass.FX,
      currency: targetCurrency,
      region: 'GLOBAL',
      exchange: 'Fixer.io',
      frequency: 'hourly',
      timezone: 'UTC',
      is_adjusted: false,
      has_dividends: false,
      has_splits: false,
      version: `v${new Date().toISOString().split('T')[0]}`,
      provider_retrieval_timestamp: new Date().toISOString(),
    };
  }

  async getVersion(): Promise<DatasetVersion> {
    return {
      version_id: crypto.randomUUID(),
      dataset_id: '',
      version_number: `v${new Date().toISOString().split('T')[0]}`,
      created_at: new Date().toISOString(),
      data_hash: '',
      record_count: 0,
      provider_metadata: { source: this.provider },
      retrieval_timestamp: new Date().toISOString(),
    };
  }

  getProviderConfig(): ProviderConfig {
    return this.config;
  }
}

// ============================================================================
// Open Exchange Rates Adapter
// ============================================================================

export class OpenExchangeRatesAdapter {
  private readonly config = PROVIDER_CONFIGS['open_exchange_rates'];
  private readonly provider = 'open_exchange_rates';

  async fetchData(request: DataRequest): Promise<DataResponse> {
    const appId = process.env.OPENEXCHANGERATES_APP_ID || '';
    const url = `https://openexchangerates.org/api/${request.start_date}.json?app_id=${appId}`;

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Open Exchange Rates API error: ${response.statusText}`);
    }

    const rawData = await response.json();
    const normalizedData = this.normalizeData(rawData, this.provider, request.dataset_id);

    const metadata = await this.getMetadata(request.dataset_id);
    const qualityIssues = this.validateData(normalizedData, metadata);

    return {
      dataset_id: request.dataset_id,
      data: normalizedData,
      metadata,
      version: await this.getVersion(),
      quality_issues: qualityIssues,
      retrieved_at: new Date().toISOString(),
    };
  }

  normalizeData(rawData: unknown, provider: string, symbol: string): TimeSeriesPoint[] {
    const result: TimeSeriesPoint[] = [];

    if (!rawData || typeof rawData !== 'object') {
      return result;
    }

    const rates = (rawData as Record<string, unknown>)['rates'] as Record<string, number> | undefined;
    const baseCurrency = (rawData as Record<string, unknown>)['base'] as string;
    const timestamp = (rawData as Record<string, unknown>)['timestamp'] as number;

    if (!rates) {
      return result;
    }

    // Get rate for requested symbol
    const targetCurrency = symbol.split('/')[1] || Object.keys(rates)[0];
    const rateValue = rates[targetCurrency];

    if (rateValue) {
      const point: TimeSeriesPoint = {
        datetime: new Date(timestamp * 1000).toISOString(),
        value: rateValue,
        timezone: 'UTC',
        source: provider,
        quality_flags: rateValue < 0 ? [DataQualityFlag.OUTLIER] : undefined,
      };

      result.push(point);
    }

    return result;
  }

  validateData(data: TimeSeriesPoint[], metadata: DatasetMetadata): QualityIssue[] {
    const issues: QualityIssue[] = [];

    for (const point of data) {
      // Check for negative rates
      if (point.value < 0) {
        issues.push({
          flag: DataQualityFlag.OUTLIER,
          datetime: point.datetime,
          severity: 'warning',
          description: 'Negative exchange rate',
          resolved: false,
        });
      }

      // Check for rate of 0
      if (point.value === 0) {
        issues.push({
          flag: DataQualityFlag.MISSING_OBSERVATION,
          datetime: point.datetime,
          severity: 'error',
          description: 'Exchange rate is zero',
          resolved: false,
        });
      }
    }

    return issues;
  }

  async getMetadata(pair: string): Promise<DatasetMetadata> {
    const parts = pair.split('/');
    const baseCurrency = parts[0] || 'USD';
    const targetCurrency = parts[1] || 'EUR';

    return {
      id: `openexchangerates_${pair}_v${new Date().toISOString().split('T')[0]}`,
      name: `${baseCurrency}/${targetCurrency} Exchange Rate`,
      description: `FX spot rate: ${baseCurrency} to ${targetCurrency} via Open Exchange Rates`,
      provider: this.provider,
      symbol: pair,
      asset_class: AssetClass.FX,
      currency: targetCurrency,
      region: 'GLOBAL',
      exchange: 'Open Exchange Rates',
      frequency: 'hourly',
      timezone: 'UTC',
      is_adjusted: false,
      has_dividends: false,
      has_splits: false,
      version: `v${new Date().toISOString().split('T')[0]}`,
      provider_retrieval_timestamp: new Date().toISOString(),
    };
  }

  async getVersion(): Promise<DatasetVersion> {
    return {
      version_id: crypto.randomUUID(),
      dataset_id: '',
      version_number: `v${new Date().toISOString().split('T')[0]}`,
      created_at: new Date().toISOString(),
      data_hash: '',
      record_count: 0,
      provider_metadata: { source: this.provider },
      retrieval_timestamp: new Date().toISOString(),
    };
  }

  getProviderConfig(): ProviderConfig {
    return this.config;
  }
}

// ============================================================================
// Export FX Adapters
// ============================================================================

export const FX_ADAPTERS = {
  fixer: new FixerIOAdapter(),
  open_exchange_rates: new OpenExchangeRatesAdapter(),
};