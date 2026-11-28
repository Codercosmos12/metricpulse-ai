import { DashboardConfig } from '../services/geminiDashboardMapper';
import { DatasetProfile, MetricFormat } from './columnProfiler';
import {
  CurrencySymbol,
  DEFAULT_WORKSPACE_PREFERENCES,
  DefaultPageSize,
  EXCHANGE_RATES,
  NumberFormatPreference,
  WorkspacePreferences,
  formatAxisMetricValue,
  formatMetricValue,
} from './formatters';

export type {
  CurrencySymbol,
  NumberFormatPreference,
  DefaultPageSize,
  WorkspacePreferences,
};
export { DEFAULT_WORKSPACE_PREFERENCES, EXCHANGE_RATES };

import {
  clearUserAiCaches,
  getUserAiCacheStats,
  getUserStorageKeys,
} from './permanentStorage';

export function sanitizeExchangeRates(
  raw?: Partial<Record<CurrencySymbol, unknown>>
): Record<CurrencySymbol, number> {
  const next: Record<CurrencySymbol, number> = { ...EXCHANGE_RATES };
  if (!raw || typeof raw !== 'object') return next;
  (['$', '€', '£', 'PKR'] as CurrencySymbol[]).forEach((sym) => {
    if (sym === '$') {
      next['$'] = 1;
      return;
    }
    const candidate = Number(raw[sym]);
    if (Number.isFinite(candidate) && candidate > 0) {
      next[sym] = candidate;
    }
  });
  return next;
}

export function loadWorkspacePreferences(
  userId = 'personal'
): WorkspacePreferences {
  if (typeof window === 'undefined') return DEFAULT_WORKSPACE_PREFERENCES;
  try {
    const keys = getUserStorageKeys(userId);
    const raw = window.localStorage.getItem(keys.prefs);
    if (!raw) return DEFAULT_WORKSPACE_PREFERENCES;
    const parsed = JSON.parse(raw);
    const currencySymbol: CurrencySymbol =
      parsed?.currencySymbol === '$' ||
      parsed?.currencySymbol === '€' ||
      parsed?.currencySymbol === '£' ||
      parsed?.currencySymbol === 'PKR'
        ? parsed.currencySymbol
        : '$';

    const compactNumbers =
      typeof parsed?.compactNumbers === 'boolean'
        ? parsed.compactNumbers
        : parsed?.numberFormat === 'compact';

    const numberFormat: NumberFormatPreference = compactNumbers
      ? 'compact'
      : 'standard';

    const defaultPageSize: DefaultPageSize =
      parsed?.defaultPageSize === 6 ||
      parsed?.defaultPageSize === 10 ||
      parsed?.defaultPageSize === 20
        ? parsed.defaultPageSize
        : 6;

    const exchangeRates = sanitizeExchangeRates(parsed?.exchangeRates);

    return {
      currencySymbol,
      compactNumbers,
      numberFormat,
      defaultPageSize,
      exchangeRates,
    };
  } catch {
    return DEFAULT_WORKSPACE_PREFERENCES;
  }
}

export function saveWorkspacePreferences(
  prefs: WorkspacePreferences,
  userId = 'personal'
): void {
  if (typeof window === 'undefined') return;
  try {
    const keys = getUserStorageKeys(userId);
    const compactNumbers =
      typeof prefs.compactNumbers === 'boolean'
        ? prefs.compactNumbers
        : prefs.numberFormat === 'compact';
    window.localStorage.setItem(
      keys.prefs,
      JSON.stringify({
        currencySymbol: prefs.currencySymbol,
        compactNumbers,
        numberFormat: compactNumbers ? 'compact' : 'standard',
        defaultPageSize: prefs.defaultPageSize,
        exchangeRates: sanitizeExchangeRates(prefs.exchangeRates),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getAiCacheStats(userId = 'personal'): {
  configEntries: number;
  briefingEntries: number;
  totalEntries: number;
} {
  return getUserAiCacheStats(userId);
}

export function clearAiLocalStorageCaches(userId = 'personal'): {
  clearedEntries: number;
} {
  const stats = getUserAiCacheStats(userId);
  void clearUserAiCaches(userId);
  return { clearedEntries: stats.totalEntries };
}

export function formatValueWithPrefs(
  value: number,
  format: MetricFormat | undefined,
  prefs: WorkspacePreferences = DEFAULT_WORKSPACE_PREFERENCES,
  options?: { allowDecimals?: boolean }
): string {
  const compact =
    typeof prefs.compactNumbers === 'boolean'
      ? prefs.compactNumbers
      : prefs.numberFormat === 'compact';
  const rate = prefs.exchangeRates?.[prefs.currencySymbol];
  return formatMetricValue(
    value,
    format,
    prefs.currencySymbol,
    compact,
    { ...options, exchangeRate: rate }
  );
}

export function formatAxisTickWithPrefs(
  value: number,
  format: MetricFormat | undefined,
  prefs: WorkspacePreferences = DEFAULT_WORKSPACE_PREFERENCES
): string {
  return formatAxisMetricValue(
    value,
    format,
    prefs.currencySymbol,
    prefs.exchangeRates?.[prefs.currencySymbol]
  );
}

function prettifyColName(name: string): string {
  return name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function pluralizeEntityName(rawName: string): string {
  const clean = prettifyColName(rawName)
    .replace(/\b(name|title|label|id)\b/gi, '')
    .trim();
  if (!clean) return 'Entities';
  const words = clean.split(/\s+/);
  const last = words[words.length - 1];
  const lower = last.toLowerCase();

  let pluralLast = last;
  if (lower.endsWith('s') || lower.endsWith('data') || lower.endsWith('info')) {
    pluralLast = last;
  } else if (lower.endsWith('y') && !/[aeiou]y$/i.test(lower)) {
    pluralLast = `${last.slice(0, -1)}ies`;
  } else if (/(ch|sh|x|z)$/i.test(lower)) {
    pluralLast = `${last}es`;
  } else {
    pluralLast = `${last}s`;
  }

  const result = [...words.slice(0, -1), pluralLast].join(' ');
  return result.charAt(0).toUpperCase() + result.slice(1);
}

export interface DynamicNavLabels {
  entityPluralLabel: string;
  entitySingularLabel: string;
  primaryMetricLabel: string;
  primaryMetricColumn: string;
  primaryEntityColumn: string;
}

export function getDynamicNavLabels(
  config: DashboardConfig,
  profile: DatasetProfile
): DynamicNavLabels {
  const primaryEntityColumn =
    config.tableConfig.primaryEntityColumn ||
    profile.columns.find((c) => c.type === 'identifier')?.name ||
    profile.columns[0]?.name ||
    'Entity';

  const cleanSingular =
    prettifyColName(primaryEntityColumn)
      .replace(/\b(name|title|label|id)\b/gi, '')
      .trim() || prettifyColName(primaryEntityColumn) || 'Entity';

  const entityPluralLabel = pluralizeEntityName(primaryEntityColumn);

  const primaryMetricColumn =
    config.kpis[0]?.column ||
    config.trendChart.primaryMetricColumn ||
    profile.columns.find((c) => c.type === 'metric')?.name ||
    '';

  const kpiFormat = config.kpis[0]?.format;
  let primaryMetricLabel = 'Revenue';
  if (primaryMetricColumn) {
    const pretty = prettifyColName(primaryMetricColumn);
    if (
      /^(amount|total|revenue|bookings|sales)$/i.test(pretty) &&
      kpiFormat === 'currency'
    ) {
      primaryMetricLabel =
        pretty.toLowerCase() === 'amount' ? 'Revenue' : pretty;
    } else {
      primaryMetricLabel = pretty;
    }
  }

  return {
    entityPluralLabel,
    entitySingularLabel: cleanSingular,
    primaryMetricLabel,
    primaryMetricColumn,
    primaryEntityColumn,
  };
}
