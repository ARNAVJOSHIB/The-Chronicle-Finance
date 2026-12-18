/**
 * Market Data Adapters
 * Core adapters for retrieving market data from various providers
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
// Base Adapter Interface
// ============================================================================

export interface IDataAdapter {
  /**
   * Fetches data for the given request
   */
  fetchData(request: DataRequest): Promise<DataResponse>;

  /**
   * Validates the data quality
   */
  validateData(data: FinancialDataPoint[], metadata: DatasetMetadata): QualityIssue[];

  /**
   * Normalizes data to a common format
   */
  normalizeData(rawData: unknown, provider: string): FinancialDataPoint[];

  /**
   * Gets the provider configuration
   */
  getProviderConfig(): ProviderConfig;

  /**
   * Gets dataset metadata for a symbol
   */
  getMetadata(symbol: string, provider?: string): Promise<DatasetMetadata>;

  /**
   * Gets current version info
   */
  getVersion(): Promise<DatasetVersion>;
}

// ============================================================================
// Utility Functions
// ============================================================================

function _createDatasetId(provider: string, symbol: string, version: string): string {
  return `${provider}_${symbol}_v${version}`;
}

function _calculateDataHash(data: FinancialDataPoint[]): string {
  // Simple hash for demonstration - in production use proper SHA-256
  const content = JSON.stringify(data, null, 0);
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return `hash_${Math.abs(hash).toString(16)}`;
}

function _generateVersionNumber(): string {
  return `v${new Date().toISOString().split('T')[0]}`;
}

// ============================================================================
// Yahoo Finance Adapter for Equities & Indices
// ============================================================================

export class YahooFinanceAdapter implements IDataAdapter {
  private readonly config = PROVIDER_CONFIGS['yahoo_finance'];
  private readonly provider = 'yahoo_finance';

  async fetchData(request: DataRequest): Promise<DataResponse> {
    const url = `${this.config.base_url}/${request.dataset_id}?range=${request.start_date} to ${request.end_date}&interval=1d`;

    // Fetch data from Yahoo Finance API
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Chronicle-Finance/1.0',
      },
    });

    if (!response.ok) {
      throw new Error(`Yahoo Finance API error: ${response.statusText}`);
    }

    const rawData = await response.json();
    const normalizedData = this.normalizeData(rawData, this.provider);

    // Validate data quality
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

  normalizeData(rawData: unknown, provider: string): OHLCData[] {
    const dataResult: OHLCData[] = [];

    if (!rawData || typeof rawData !== 'object') {
      return dataResult;
    }

    const chart = (rawData as Record<string, unknown>)['chart'] as Record<string, unknown> | undefined;
    const chartResult = chart?.['result'] as unknown[] | undefined;
    const firstResult = chartResult?.[0] as Record<string, unknown> | undefined;
    const timestamps = firstResult?.['timestamp'] as number[] | undefined;
    const indicators = firstResult?.['indicators'] as Record<string, unknown> | undefined;
    const quoteData = indicators?.['quote'] as Record<string, number[]>[] | undefined;
    const firstQuote = quoteData?.[0];

    if (!timestamps || !firstQuote) {
      return dataResult;
    }

    const open = firstQuote['open'] || [];
    const high = firstQuote['high'] || [];
    const low = firstQuote['low'] || [];
    const close = firstQuote['close'] || [];
    const volume = firstQuote['volume'];

    for (let i = 0; i < timestamps.length; i++) {
      const point: OHLCData = {
        datetime: new Date(timestamps[i] * 1000).toISOString(),
        open: open[i],
        high: high[i],
        low: low[i],
        close: close[i],
        timezone: 'America/Los_Angeles', // Yahoo Finance timestamps are PST/PDT
      };

      if (volume && volume[i]) {
        point.volume = volume[i];
      }

      dataResult.push(point);
    }

    return dataResult;
  }

  validateData(data: OHLCData[], metadata: DatasetMetadata): QualityIssue[] {
    const issues: QualityIssue[] = [];

    for (let i = 0; i < data.length; i++) {
      const point = data[i];
      const prevPoint = i > 0 ? data[i - 1] : null;

      // Check for invalid OHLC
      if (point.open >= point.high || point.low >= point.open || point.low >= point.high) {
        issues.push({
          flag: DataQualityFlag.INVALID_OHLC,
          datetime: point.datetime,
          severity: 'error',
          description: `Invalid OHLC values at ${point.datetime}: O=${point.open}, H=${point.high}, L=${point.low}, C=${point.close}`,
          affected_fields: ['open', 'high', 'low', 'close'],
          suggested_action: 'Review data source or exclude record',
          resolved: false,
        });
      }

      // Check for outliers (close > 3x previous close)
      if (prevPoint && Math.abs(point.close - prevPoint.close) / prevPoint.close > 3) {
        issues.push({
          flag: DataQualityFlag.OUTLIER,
          datetime: point.datetime,
          severity: 'warning',
          description: `Potential outlier detected: price changed > 300% from previous close`,
          suggested_action: 'Verify price movement accuracy',
          resolved: false,
        });
      }

      // Check for missing trading days (weekend/holiday detection)
      const date = new Date(point.datetime);
      const dayOfWeek = date.getDay();
      if (dayOfWeek === 0 || dayOfWeek === 6) {
        issues.push({
          flag: DataQualityFlag.MISSING_TRADING_DAY,
          datetime: point.datetime,
          severity: 'info',
          description: `Non-trading day detected (weekend)`,
          suggested_action: 'Expected - weekend data is pre/post market close',
          resolved: true, // Expected behavior
        });
      }

      // Check for zero volume on trading days
      if (!point.volume || point.volume === 0) {
        issues.push({
          flag: DataQualityFlag.MISSING_OBSERVATION,
          datetime: point.datetime,
          severity: 'warning',
          description: 'Zero or missing volume',
          suggested_action: 'Verify market activity',
          resolved: false,
        });
      }
    }

    // Check for duplicates
    const seenDates = new Set<string>();
    for (const point of data) {
      if (seenDates.has(point.datetime)) {
        issues.push({
          flag: DataQualityFlag.DUPLICATE_RECORD,
          datetime: point.datetime,
          severity: 'error',
          description: 'Duplicate timestamp found',
          suggested_action: 'Remove duplicate record',
          resolved: false,
        });
      }
      seenDates.add(point.datetime);
    }

    return issues;
  }

  async getMetadata(symbol: string): Promise<DatasetMetadata> {
    // Fetch metadata from Yahoo Finance
    const response = await fetch(`https://query1.finance.yahoo.com/v10/finance/quoteSummary/${symbol}?modules=summaryDetail,defaultKeyStatistics,quoteType`);

    if (!response.ok) {
      throw new Error(`Failed to fetch metadata for ${symbol}`);
    }

    const data = await response.json();
    const quoteSummary = data?.['quoteSummary']?.['result']?.[0];

    if (!quoteSummary) {
      throw new Error(`No data found for ${symbol}`);
    }

    const summaryDetail = quoteSummary['summaryDetail'] || {};
    const quoteType = quoteSummary['quoteType'] || {};

    return {
      id: _createDatasetId(this.provider, symbol, _generateVersionNumber()),
      name: quoteType['longName'] || symbol,
      description: `Equity data for ${symbol}`,
      provider: this.provider,
      symbol,
      asset_class: AssetClass.EQUITY,
      currency: summaryDetail['currency']?.['id'] || 'USD',
      region: 'US',
      exchange: summaryDetail['exchange']['name'] || 'NASDAQ',
      frequency: 'daily',
      timezone: 'America/Los_Angeles',
      is_adjusted: false,
      has_dividends: true,
      has_splits: true,
      version: _generateVersionNumber(),
      provider_retrieval_timestamp: new Date().toISOString(),
    };
  }

  async getVersion(): Promise<DatasetVersion> {
    return {
      version_id: crypto.randomUUID(),
      dataset_id: '',
      version_number: _generateVersionNumber(),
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
// Alpha Vantage Adapter
// ============================================================================

export class AlphaVantageAdapter implements IDataAdapter {
  private readonly config = PROVIDER_CONFIGS['alphavantage'];
  private readonly provider = 'alphavantage';

  async fetchData(request: DataRequest): Promise<DataResponse> {
    const apiKey = process.env.ALPHAVANTAGE_API_KEY || '';
    const url = `${this.config.base_url}?function=TIME_SERIES_DAILY&symbol=${request.dataset_id}&apikey=${apiKey}`;

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Alpha Vantage API error: ${response.statusText}`);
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

  normalizeData(rawData: unknown, provider: string): OHLCData[] {
    const result: OHLCData[] = [];

    if (!rawData || typeof rawData !== 'object') {
      return result;
    }

    const timeSeries = (rawData as Record<string, unknown>)['Time Series (Daily)'] as Record<string, unknown> | undefined;

    if (!timeSeries) {
      return result;
    }

    for (const [dateStr, values] of Object.entries(timeSeries)) {
      if (!values || typeof values !== 'object') continue;

      const dailyValues = values as Record<string, number | string>;

      const point: OHLCData = {
        datetime: new Date(dateStr).toISOString(),
        open: parseFloat(dailyValues['1. open'] as string),
        high: parseFloat(dailyValues['2. high'] as string),
        low: parseFloat(dailyValues['3. low'] as string),
        close: parseFloat(dailyValues['4. close'] as string),
        volume: parseFloat(dailyValues['6. volume'] as string) || undefined,
        timezone: 'America/New_York',
      };

      result.push(point);
    }

    return result.sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());
  }

  validateData(data: OHLCData[], metadata: DatasetMetadata): QualityIssue[] {
    const issues: QualityIssue[] = [];

    for (let i = 0; i < data.length; i++) {
      const point = data[i];
      const prevPoint = i > 0 ? data[i - 1] : null;

      // Check for invalid OHLC
      if (point.open >= point.high || point.low >= point.open || point.low >= point.high) {
        issues.push({
          flag: DataQualityFlag.INVALID_OHLC,
          datetime: point.datetime,
          severity: 'error',
          description: `Invalid OHLC values at ${point.datetime}`,
          resolved: false,
        });
      }

      // Check volume
      if (!point.volume || point.volume === 0) {
        issues.push({
          flag: DataQualityFlag.MISSING_OBSERVATION,
          datetime: point.datetime,
          severity: 'warning',
          description: 'Zero or missing volume',
          resolved: false,
        });
      }
    }

    return issues;
  }

  async getMetadata(symbol: string): Promise<DatasetMetadata> {
    return {
      id: _createDatasetId(this.provider, symbol, _generateVersionNumber()),
      name: symbol,
      description: `Equity data for ${symbol}`,
      provider: this.provider,
      symbol,
      asset_class: AssetClass.EQUITY,
      currency: 'USD',
      region: 'US',
      exchange: 'NASDAQ',
      frequency: 'daily',
      timezone: 'America/New_York',
      is_adjusted: false,
      has_dividends: true,
      has_splits: true,
      version: _generateVersionNumber(),
      provider_retrieval_timestamp: new Date().toISOString(),
    };
  }

  async getVersion(): Promise<DatasetVersion> {
    return {
      version_id: crypto.randomUUID(),
      dataset_id: '',
      version_number: _generateVersionNumber(),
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
// Federal Reserve Adapter for Bonds & Interest Rates
// ============================================================================

export class FederalReserveAdapter implements IDataAdapter {
  private readonly config = PROVIDER_CONFIGS['federal_reserve'];
  private readonly provider = 'federal_reserve';

  async fetchData(request: DataRequest): Promise<DataResponse> {
    const apiKey = process.env.FRED_API_KEY || '';
    const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${request.dataset_id}&api_key=${apiKey}&file_type=json`;

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`FRED API error: ${response.statusText}`);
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

    const observations = (rawData as Record<string, unknown>)['observations'] as Array<{
      date: string;
      value: string;
    }> | undefined;

    if (!observations) {
      return result;
    }

    for (const obs of observations) {
      if (obs.value === '.' || !obs.value) continue; // Skip null values

      const point: TimeSeriesPoint = {
        datetime: new Date(obs.date).toISOString(),
        value: parseFloat(obs.value),
        timezone: 'UTC',
        source: provider,
      };

      result.push(point);
    }

    return result;
  }

  validateData(data: TimeSeriesPoint[], metadata: DatasetMetadata): QualityIssue[] {
    const issues: QualityIssue[] = [];

    for (let i = 0; i < data.length; i++) {
      const point = data[i];
      const prevPoint = i > 0 ? data[i - 1] : null;

      // Check for negative values where not expected
      if (point.value < 0) {
        issues.push({
          flag: DataQualityFlag.OUTLIER,
          datetime: point.datetime,
          severity: 'warning',
          description: 'Negative value detected',
          suggested_action: 'Verify value accuracy',
          resolved: false,
        });
      }

      // Check for extreme outliers (> 50% change)
      if (prevPoint && Math.abs(point.value - prevPoint.value) / prevPoint.value > 0.5) {
        issues.push({
          flag: DataQualityFlag.OUTLIER,
          datetime: point.datetime,
          severity: 'warning',
          description: `Large value change detected: ${((point.value - prevPoint.value) / prevPoint.value * 100).toFixed(2)}%`,
          suggested_action: 'Review data source',
          resolved: false,
        });
      }

      // Check for duplicates
      const seenDates = new Set<string>();
      for (const p of data) {
        if (seenDates.has(p.datetime)) {
          issues.push({
            flag: DataQualityFlag.DUPLICATE_RECORD,
            datetime: p.datetime,
            severity: 'error',
            description: 'Duplicate timestamp found',
            resolved: false,
          });
        }
        seenDates.add(p.datetime);
      }
    }

    return issues;
  }

  async getMetadata(fredId: string): Promise<DatasetMetadata> {
    const apiKey = process.env.FRED_API_KEY || '';
    const url = `https://api.stlouisfed.org/fred/series?series_id=${fredId}&api_key=${apiKey}`;

    const response = await fetch(url);

    if (!response.ok) {
      // Return default metadata if API fails
      return {
        id: _createDatasetId(this.provider, fredId, _generateVersionNumber()),
        name: fredId,
        description: `FRED series ${fredId}`,
        provider: this.provider,
        symbol: fredId,
        asset_class: AssetClass.INTEREST_RATE,
        currency: 'USD',
        region: 'US',
        exchange: 'Federal Reserve',
        frequency: 'monthly',
        timezone: 'UTC',
        is_adjusted: false,
        has_dividends: false,
        has_splits: false,
        version: _generateVersionNumber(),
        provider_retrieval_timestamp: new Date().toISOString(),
      };
    }

    const responseData = await response.json() as Record<string, unknown>;
    const seriesList = responseData['seriess'] as unknown[] | undefined;
    const series = seriesList?.[0] as Record<string, unknown> | undefined;

    if (!series) {
      return {
        id: _createDatasetId(this.provider, fredId, _generateVersionNumber()),
        name: fredId,
        description: `FRED series ${fredId}`,
        provider: this.provider,
        symbol: fredId,
        asset_class: AssetClass.INTEREST_RATE,
        currency: 'USD',
        region: 'US',
        exchange: 'Federal Reserve',
        frequency: 'monthly',
        timezone: 'UTC',
        is_adjusted: false,
        has_dividends: false,
        has_splits: false,
        version: _generateVersionNumber(),
        provider_retrieval_timestamp: new Date().toISOString(),
      };
    }

    return {
      id: _createDatasetId(this.provider, fredId, _generateVersionNumber()),
      name: (series as Record<string, string>)['title'] || fredId,
      description: `Interest rate / economic data from FRED: ${(series as Record<string, string>)['description'] || ''}`,
      provider: this.provider,
      symbol: fredId,
      asset_class: this.assetClassFromFREDId(fredId),
      currency: 'USD',
      region: 'US',
      exchange: 'Federal Reserve',
      frequency: this.frequencyFromFREDId(fredId),
      timezone: 'UTC',
      is_adjusted: false,
      has_dividends: false,
      has_splits: false,
      version: _generateVersionNumber(),
      provider_retrieval_timestamp: new Date().toISOString(),
    };
  }

  private assetClassFromFREDId(id: string): AssetClass {
    const lowerId = id.toLowerCase();
    if (lowerId.includes('cpi') || lowerId.includes('inflation')) return AssetClass.INFLATION;
    if (lowerId.includes('rate') || lowerId.includes('yield') || lowerId.includes('bond')) return AssetClass.GOVERNMENT_BOND;
    return AssetClass.INTEREST_RATE;
  }

  private frequencyFromFREDId(id: string): 'daily' | 'weekly' | 'monthly' {
    const lowerId = id.toLowerCase();
    if (lowerId.includes('daily') || lowerId.includes('d')) return 'daily';
    if (lowerId.includes('weekly') || lowerId.includes('w')) return 'weekly';
    return 'monthly';
  }

  async getVersion(): Promise<DatasetVersion> {
    return {
      version_id: crypto.randomUUID(),
      dataset_id: '',
      version_number: _generateVersionNumber(),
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
// BLS Adapter for Inflation Data
// ============================================================================

export class BureauOfLaborStatisticsAdapter implements IDataAdapter {
  private readonly config = PROVIDER_CONFIGS['bureau_of_labor_statistics'];
  private readonly provider = 'bureau_of_labor_statistics';

  async fetchData(request: DataRequest): Promise<DataResponse> {
    const url = `${this.config.base_url}`;

    const body = {
      seriesid: [request.dataset_id],
      startyear: new Date(request.start_date).getFullYear(),
      endyear: new Date(request.end_date).getFullYear(),
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(`BLS API error: ${response.statusText}`);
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
    const dataResult: TimeSeriesPoint[] = [];

    if (!rawData || typeof rawData !== 'object') {
      return dataResult;
    }

    const responseData = rawData as Record<string, unknown>;
    const results = responseData['Results'] as Record<string, unknown> | undefined;
    const series = results?.['series'] as unknown[] | undefined;

    if (!series || !Array.isArray(series) || series.length === 0) {
      return dataResult;
    }

    const firstSeries = series[0] as Record<string, unknown>;
    const dataPoints = firstSeries['data'] as unknown[] | undefined;

    if (!dataPoints || !Array.isArray(dataPoints)) {
      return dataResult;
    }

    for (const point of dataPoints) {
      if (!point || typeof point !== 'object') continue;
      const pointData = point as Record<string, unknown>;
      if (pointData['value'] === 'null') continue;

      const normalizedPoint: TimeSeriesPoint = {
        datetime: new Date(`${pointData['year']}-01-01`).toISOString(),
        value: parseFloat(pointData['value'] as string),
        timezone: 'UTC',
        source: provider,
      };

      dataResult.push(normalizedPoint);
    }

    return dataResult.sort((a, b) => a.datetime.localeCompare(b.datetime));
  }

  validateData(data: TimeSeriesPoint[], metadata: DatasetMetadata): QualityIssue[] {
    const issues: QualityIssue[] = [];

    for (let i = 0; i < data.length; i++) {
      const point = data[i];
      const prevPoint = i > 0 ? data[i - 1] : null;

      // Check for negative values
      if (point.value < 0) {
        issues.push({
          flag: DataQualityFlag.OUTLIER,
          datetime: point.datetime,
          severity: 'warning',
          description: 'Negative value in inflation data',
          resolved: false,
        });
      }

      // Check for extremely high values (CPI > 1000 is unusual)
      if (point.value > 1000) {
        issues.push({
          flag: DataQualityFlag.OUTLIER,
          datetime: point.datetime,
          severity: 'error',
          description: `Extremely high CPI value: ${point.value}`,
          resolved: false,
        });
      }

      // Monthly data checks
      if (prevPoint) {
        const prevDate = new Date(prevPoint.datetime);
        const currDate = new Date(point.datetime);
        const monthDiff = (currDate.getFullYear() - prevDate.getFullYear()) * 12 + currDate.getMonth() - prevDate.getMonth();

        if (monthDiff !== 1) {
          issues.push({
            flag: DataQualityFlag.MISSING_TRADING_DAY,
            datetime: point.datetime,
            severity: 'info',
            description: `Non-consecutive months detected (${monthDiff} months apart)`,
            resolved: false,
          });
        }
      }
    }

    return issues;
  }

  async getMetadata(seriesId: string): Promise<DatasetMetadata> {
    // BLS series IDs are self-descriptive (e.g., CUUR0000SA0 = CPI)
    const seriesNames: Record<string, string> = {
      'CUUR0000SA0': 'Consumer Price Index for All Urban Consumers (CPI-U) - All Items',
      'CUUR0000SAF': 'CPI-U - Food',
      'CUUR0000SAH': 'CPI-U - Housing',
      'CUUR0000SAO': 'CPI-U - Other Items',
    };

    return {
      id: _createDatasetId(this.provider, seriesId, _generateVersionNumber()),
      name: seriesNames[seriesId] || seriesId,
      description: `BLS inflation data series ${seriesId}`,
      provider: this.provider,
      symbol: seriesId,
      asset_class: AssetClass.INFLATION,
      currency: 'USD',
      region: 'US',
      exchange: 'Bureau of Labor Statistics',
      frequency: 'monthly',
      timezone: 'UTC',
      is_adjusted: false,
      has_dividends: false,
      has_splits: false,
      version: _generateVersionNumber(),
      provider_retrieval_timestamp: new Date().toISOString(),
    };
  }

  async getVersion(): Promise<DatasetVersion> {
    return {
      version_id: crypto.randomUUID(),
      dataset_id: '',
      version_number: _generateVersionNumber(),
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
// Export all adapters
// ============================================================================

export const DATA_ADAPTERS: Record<string, IDataAdapter> = {
  yahoo_finance: new YahooFinanceAdapter(),
  alphavantage: new AlphaVantageAdapter(),
  federal_reserve: new FederalReserveAdapter(),
  bureau_of_labor_statistics: new BureauOfLaborStatisticsAdapter(),
};