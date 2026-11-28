import { MetricFormat } from './columnProfiler';

export type CurrencySymbol = '$' | '€' | '£' | 'PKR';
export type NumberFormatPreference = 'standard' | 'compact';
export type DefaultPageSize = 6 | 10 | 20;

export const EXCHANGE_RATES: Record<CurrencySymbol, number> = {
  $: 1,
  '€': 0.92,
  '£': 0.79,
  PKR: 278,
};

export interface WorkspacePreferences {
  currencySymbol: CurrencySymbol;
  compactNumbers: boolean;
  numberFormat: NumberFormatPreference;
  defaultPageSize: DefaultPageSize;
  exchangeRates: Record<CurrencySymbol, number>;
}

export const DEFAULT_WORKSPACE_PREFERENCES: WorkspacePreferences = {
  currencySymbol: '$',
  compactNumbers: false,
  numberFormat: 'standard',
  defaultPageSize: 6,
  exchangeRates: { ...EXCHANGE_RATES },
};

export function resolveExchangeRate(
  currencySymbol: CurrencySymbol,
  customRates?: Partial<Record<CurrencySymbol, number>>,
  explicitRate?: number
): number {
  if (
    typeof explicitRate === 'number' &&
    Number.isFinite(explicitRate) &&
    explicitRate > 0
  ) {
    return explicitRate;
  }
  const custom = customRates?.[currencySymbol];
  if (typeof custom === 'number' && Number.isFinite(custom) && custom > 0) {
    return custom;
  }
  return EXCHANGE_RATES[currencySymbol] ?? 1;
}

function prefixCurrency(
  symbol: CurrencySymbol,
  numStr: string,
  isNegative: boolean
): string {
  const sign = isNegative ? '-' : '';
  return symbol === 'PKR'
    ? `${sign}PKR ${numStr}`
    : `${sign}${symbol}${numStr}`;
}

function formatCompactCore(absValue: number): string {
  if (absValue >= 1_000_000_000) {
    return `${(absValue / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  }
  if (absValue >= 1_000_000) {
    return `${(absValue / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (absValue >= 1_000) {
    return `${(absValue / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return Number.isInteger(absValue)
    ? absValue.toLocaleString('en-US')
    : absValue.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/**
 * Global reactive formatter for currency, percentage, and numeric metrics.
 * Base dataset currency values are assumed to be USD ($); when format === 'currency',
 * values are converted using EXCHANGE_RATES[currencySymbol] (or an optional custom rate)
 * before compact or standard formatting.
 */
export function formatMetricValue(
  value: number,
  format: MetricFormat | undefined,
  currencySymbol: CurrencySymbol = '$',
  compactNumbers = false,
  options?: {
    allowDecimals?: boolean;
    exchangeRate?: number;
    exchangeRates?: Partial<Record<CurrencySymbol, number>>;
  }
): string {
  if (!Number.isFinite(value)) return '0';

  if (format === 'percent') {
    return `${value.toFixed(2)}%`;
  }

  if (format === 'currency') {
    const rate = resolveExchangeRate(
      currencySymbol,
      options?.exchangeRates,
      options?.exchangeRate
    );
    const converted = value * rate;
    const isNegative = converted < 0;
    const abs = Math.abs(converted);

    if (compactNumbers && abs >= 1000) {
      return prefixCurrency(currencySymbol, formatCompactCore(abs), isNegative);
    }

    const rounded2 = Math.round(abs * 100) / 100;
    const isWhole = Math.abs(rounded2 - Math.round(rounded2)) < 0.005;

    if (currencySymbol === 'PKR') {
      const pkrNum =
        isWhole || rounded2 >= 1
          ? Math.round(rounded2).toLocaleString('en-US')
          : rounded2.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            });
      return prefixCurrency('PKR', pkrNum, isNegative);
    }

    const formattedNum =
      options?.allowDecimals && !isWhole
        ? rounded2.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        : Math.round(rounded2).toLocaleString('en-US');
    return prefixCurrency(currencySymbol, formattedNum, isNegative);
  }

  const isNegative = value < 0;
  const abs = Math.abs(value);

  if (compactNumbers && abs >= 1000) {
    return `${isNegative ? '-' : ''}${formatCompactCore(abs)}`;
  }

  return Number.isInteger(value)
    ? value.toLocaleString('en-US')
    : value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/**
 * Compact axis tick formatter for Recharts Y-axes across all charts.
 * Converts base USD currency ticks using EXCHANGE_RATES[currencySymbol] (or custom rate).
 */
export function formatAxisMetricValue(
  value: number,
  format: MetricFormat | undefined,
  currencySymbol: CurrencySymbol = '$',
  exchangeRate?: number
): string {
  if (!Number.isFinite(value)) return '0';

  if (format === 'percent') {
    return `${value.toFixed(1)}%`;
  }

  if (format === 'currency') {
    const rate = resolveExchangeRate(currencySymbol, undefined, exchangeRate);
    const converted = value * rate;
    const isNegative = converted < 0;
    const abs = Math.abs(converted);
    const sym = currencySymbol === 'PKR' ? 'PKR ' : currencySymbol;

    if (abs === 0) return `${sym}0`;
    if (abs >= 1_000_000_000) {
      return `${isNegative ? '-' : ''}${sym}${(abs / 1_000_000_000)
        .toFixed(1)
        .replace(/\.0$/, '')}B`;
    }
    if (abs >= 1_000_000) {
      return `${isNegative ? '-' : ''}${sym}${(abs / 1_000_000)
        .toFixed(1)
        .replace(/\.0$/, '')}M`;
    }
    if (abs >= 1_000) {
      return `${isNegative ? '-' : ''}${sym}${Math.round(abs / 1_000)}k`;
    }
    return `${isNegative ? '-' : ''}${sym}${Math.round(abs)}`;
  }

  const isNegative = value < 0;
  const abs = Math.abs(value);

  if (abs >= 1_000_000) {
    return `${isNegative ? '-' : ''}${(abs / 1_000_000)
      .toFixed(1)
      .replace(/\.0$/, '')}M`;
  }
  if (abs >= 1_000) {
    return `${isNegative ? '-' : ''}${(abs / 1_000)
      .toFixed(1)
      .replace(/\.0$/, '')}k`;
  }
  return String(Math.round(value));
}
