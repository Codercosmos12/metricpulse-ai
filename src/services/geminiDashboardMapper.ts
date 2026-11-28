import { ColumnProfile, DatasetProfile, MetricFormat } from '../utils/columnProfiler';
import { CurrencySymbol, formatMetricValue } from '../utils/formatters';
import {
  loadUserConfigsStoreSync,
  saveUserConfigsStore,
} from '../utils/permanentStorage';
import { callGeminiProxy, DEFAULT_GEMINI_TIMEOUT_MS } from './aiClient';

export interface KpiDefinition {
  label: string;
  column: string;
  aggregation: 'sum' | 'avg' | 'count';
  format: MetricFormat;
  subtitle: string;
}

export interface TrendChartConfig {
  title: string;
  dateColumn: string;
  primaryMetricColumn: string;
  secondaryMetricColumn: string;
}

export interface CategoryBreakdownConfig {
  title: string;
  categoryColumn: string;
  metricColumn: string;
  aggregation: 'sum' | 'count';
}

export interface TableConfig {
  title: string;
  primaryEntityColumn: string;
  secondaryEntityColumn: string;
  badgeColumn: string;
  amountColumn: string;
  dateColumn: string;
}

export interface DashboardConfig {
  dashboardTitle: string;
  dashboardSubtitle: string;
  kpis: KpiDefinition[];
  trendChart: TrendChartConfig;
  categoryBreakdown: CategoryBreakdownConfig;
  tableConfig: TableConfig;
  aiInsights: string[];
}

const sessionFallbackCache = new Map<
  string,
  { fingerprint: string; config: DashboardConfig }
>();

export function clearDashboardSessionCache(userId?: string): void {
  if (!userId) {
    sessionFallbackCache.clear();
    return;
  }
  const prefix = `${userId}::`;
  for (const key of Array.from(sessionFallbackCache.keys())) {
    if (key.startsWith(prefix)) {
      sessionFallbackCache.delete(key);
    }
  }
}

function getProfileFingerprint(profile: DatasetProfile): string {
  const cols = profile.columns.map((c) => `${c.name}:${c.type}`).join('|');
  return `${profile.rowCount}::${cols}`;
}

function readUserAiConfigCache(
  userId: string,
  datasetId: string
): { fingerprint: string; config: DashboardConfig } | undefined {
  const store = loadUserConfigsStoreSync(userId);
  return store.aiConfigs[datasetId];
}

function writeUserAiConfigCache(
  userId: string,
  datasetId: string,
  fingerprint: string,
  config: DashboardConfig
): void {
  const store = loadUserConfigsStoreSync(userId);
  store.aiConfigs[datasetId] = {
    fingerprint,
    config,
    cachedAt: new Date().toISOString(),
  };
  saveUserConfigsStore(userId, store);
}

function formatStatNumber(
  value: number,
  format: MetricFormat = 'number',
  currencySymbol: CurrencySymbol = '$'
): string {
  return formatMetricValue(value, format, currencySymbol, false, {
    allowDecimals: format !== 'currency',
  });
}

function prettifyLabel(columnName: string): string {
  return columnName
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
}

/**
 * Deterministic TypeScript fallback mapper that generates a complete, valid
 * DashboardConfig from a DatasetProfile when Gemini is unavailable.
 */
export function buildFallbackDashboardConfig(profile: DatasetProfile): DashboardConfig {
  const metrics = profile.columns.filter((c) => c.type === 'metric');
  const dates = profile.columns.filter((c) => c.type === 'date');
  const categories = profile.columns.filter((c) => c.type === 'category');
  const identifiers = profile.columns.filter((c) => c.type === 'identifier');

  const currencyMetrics = metrics.filter((m) => m.format === 'currency');
  const percentMetrics = metrics.filter((m) => m.format === 'percent');
  const countLikeMetrics = metrics.filter((m) => m.format === 'number');

  const primaryMetric: ColumnProfile | undefined =
    currencyMetrics[0] ?? metrics[0];
  const secondaryMetric: ColumnProfile | undefined =
    percentMetrics[0] ?? countLikeMetrics[0] ?? metrics[1];

  const primaryDate = dates[0]?.name ?? '';
  const preferredCategory =
    categories.find((c) =>
      /(channel|region|category|tier|acquisition)/i.test(c.name)
    ) ?? categories[0];
  const badgeCategory =
    categories.find((c) =>
      /(status|risk|fulfillment|stage|state)/i.test(c.name)
    ) ?? categories[1] ?? categories[0];

  const primaryEntity =
    identifiers.find((c) => !/(^id$|_id$|orderid|email)/i.test(c.name)) ??
    identifiers[0] ??
    categories[0] ??
    profile.columns[0];
  const secondaryEntity =
    identifiers.find(
      (c) =>
        c.name !== primaryEntity?.name &&
        !/(email|mail)/i.test(c.name)
    ) ??
    categories.find((c) => c.name !== badgeCategory?.name) ??
    identifiers[1];

  const kpis: KpiDefinition[] = [];

  // KPI 1: Primary monetary or sum metric
  if (primaryMetric) {
    const isPercent = primaryMetric.format === 'percent';
    kpis.push({
      label: isPercent
        ? `Average ${prettifyLabel(primaryMetric.name)}`
        : `Total ${prettifyLabel(primaryMetric.name)}`,
      column: primaryMetric.name,
      aggregation: isPercent ? 'avg' : 'sum',
      format: primaryMetric.format ?? 'number',
      subtitle: `Across ${profile.rowCount.toLocaleString()} records`,
    });
  }

  // KPI 2: Distinct entities / record volume or secondary count metric
  if (countLikeMetrics[0] && countLikeMetrics[0].name !== primaryMetric?.name) {
    kpis.push({
      label: `Total ${prettifyLabel(countLikeMetrics[0].name)}`,
      column: countLikeMetrics[0].name,
      aggregation: 'sum',
      format: 'number',
      subtitle: `Avg ${formatStatNumber(countLikeMetrics[0].stats?.avg ?? 0, 'number')} per record`,
    });
  } else if (primaryEntity) {
    kpis.push({
      label: `Active ${prettifyLabel(primaryEntity.name)}s`,
      column: primaryEntity.name,
      aggregation: 'count',
      format: 'number',
      subtitle: `${primaryEntity.uniqueCount.toLocaleString()} unique entries`,
    });
  }

  // KPI 3: Percent metric or average of primary metric
  if (percentMetrics[0] && percentMetrics[0].name !== primaryMetric?.name) {
    kpis.push({
      label: `Avg ${prettifyLabel(percentMetrics[0].name)}`,
      column: percentMetrics[0].name,
      aggregation: 'avg',
      format: 'percent',
      subtitle: `${profile.rowCount.toLocaleString()}-record mean`,
    });
  } else if (primaryMetric) {
    kpis.push({
      label: `Avg ${prettifyLabel(primaryMetric.name)}`,
      column: primaryMetric.name,
      aggregation: 'avg',
      format: primaryMetric.format ?? 'number',
      subtitle: `Mean per ${primaryEntity ? prettifyLabel(primaryEntity.name).toLowerCase() : 'record'}`,
    });
  }

  // Pad to exactly 3 KPIs if dataset has sparse columns
  while (kpis.length < 3) {
    const fallbackCol = profile.columns[kpis.length % profile.columns.length]?.name ?? '';
    kpis.push({
      label: fallbackCol ? `Total ${prettifyLabel(fallbackCol)}` : 'Total Records',
      column: fallbackCol,
      aggregation: 'count',
      format: 'number',
      subtitle: 'Dataset row count',
    });
  }

  const insights: string[] = [];
  if (primaryMetric?.stats) {
    const fmt = primaryMetric.format ?? 'number';
    insights.push(
      `${prettifyLabel(primaryMetric.name)} totals ${formatStatNumber(
        primaryMetric.stats.sum,
        fmt
      )} across ${primaryMetric.stats.count.toLocaleString()} records, averaging ${formatStatNumber(
        primaryMetric.stats.avg,
        fmt
      )} per entry.`
    );
    insights.push(
      `${prettifyLabel(primaryMetric.name)} ranges from a minimum of ${formatStatNumber(
        primaryMetric.stats.min,
        fmt
      )} to a peak of ${formatStatNumber(primaryMetric.stats.max, fmt)}.`
    );
  } else {
    insights.push(
      `Dataset includes ${profile.rowCount.toLocaleString()} records across ${profile.columns.length} structured columns.`
    );
  }

  if (preferredCategory) {
    insights.push(
      `${prettifyLabel(preferredCategory.name)} segments the dataset into ${preferredCategory.uniqueCount} distinct groups (${preferredCategory.sampleValues.slice(0, 3).join(', ')}).`
    );
  }

  while (insights.length < 3) {
    insights.push(
      `All ${profile.rowCount.toLocaleString()} rows have been profiled for instant filtering and CSV export.`
    );
  }

  const cleanName = profile.datasetName.trim() || 'Dataset';

  return {
    dashboardTitle: `${cleanName}`,
    dashboardSubtitle: primaryMetric
      ? `${prettifyLabel(primaryMetric.name)}, performance pacing, and ${
          preferredCategory ? prettifyLabel(preferredCategory.name).toLowerCase() : 'activity'
        } insights in one calm view`
      : `Structured analytics and record activity across ${profile.rowCount.toLocaleString()} rows`,
    kpis: kpis.slice(0, 3),
    trendChart: {
      title: 'Performance',
      dateColumn: primaryDate,
      primaryMetricColumn: primaryMetric?.name ?? '',
      secondaryMetricColumn:
        secondaryMetric && secondaryMetric.name !== primaryMetric?.name
          ? secondaryMetric.name
          : '',
    },
    categoryBreakdown: {
      title: preferredCategory
        ? `${prettifyLabel(preferredCategory.name)} Mix`
        : 'Category Mix',
      categoryColumn: preferredCategory?.name ?? '',
      metricColumn: primaryMetric?.name ?? '',
      aggregation: primaryMetric ? 'sum' : 'count',
    },
    tableConfig: {
      title: `${cleanName} Activity`,
      primaryEntityColumn: primaryEntity?.name ?? profile.columns[0]?.name ?? '',
      secondaryEntityColumn: secondaryEntity?.name ?? '',
      badgeColumn: badgeCategory?.name ?? '',
      amountColumn: primaryMetric?.name ?? '',
      dateColumn: primaryDate,
    },
    aiInsights: insights.slice(0, 3),
  };
}

/**
 * Validates and sanitizes an AI-generated DashboardConfig against the actual
 * DatasetProfile columns so non-existent column names can never break the UI.
 */
export function sanitizeDashboardConfig(
  raw: any,
  profile: DatasetProfile
): DashboardConfig {
  const fallback = buildFallbackDashboardConfig(profile);
  const validCols = new Set(profile.columns.map((c) => c.name));
  const metricCols = new Set(
    profile.columns.filter((c) => c.type === 'metric').map((c) => c.name)
  );

  const pickValidCol = (candidate: unknown, fallbackCol: string): string => {
    if (typeof candidate === 'string' && validCols.has(candidate)) {
      return candidate;
    }
    return fallbackCol;
  };

  const pickValidOptionalCol = (candidate: unknown, fallbackCol: string): string => {
    if (candidate === '') return '';
    if (typeof candidate === 'string' && validCols.has(candidate)) {
      return candidate;
    }
    return fallbackCol;
  };

  const rawKpis: any[] = Array.isArray(raw?.kpis) ? raw.kpis : [];
  const kpis: KpiDefinition[] = [0, 1, 2].map((idx) => {
    const item = rawKpis[idx];
    const fb = fallback.kpis[idx];
    if (!item || typeof item !== 'object') return fb;

    const column = pickValidCol(item.column, fb.column);
    const agg: 'sum' | 'avg' | 'count' =
      item.aggregation === 'sum' ||
      item.aggregation === 'avg' ||
      item.aggregation === 'count'
        ? item.aggregation
        : fb.aggregation;

    // If a non-metric column was assigned sum/avg, safely coerce to count
    const safeAgg =
      !metricCols.has(column) && (agg === 'sum' || agg === 'avg')
        ? 'count'
        : agg;

    const colProfile = profile.columns.find((c) => c.name === column);
    const format: MetricFormat =
      safeAgg === 'count'
        ? 'number'
        : item.format === 'currency' ||
          item.format === 'percent' ||
          item.format === 'number'
        ? item.format
        : colProfile?.format ?? fb.format;

    return {
      label:
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim()
          : fb.label,
      column,
      aggregation: safeAgg,
      format,
      subtitle:
        typeof item.subtitle === 'string' && item.subtitle.trim()
          ? item.subtitle.trim()
          : fb.subtitle,
    };
  });

  const rawTrend = raw?.trendChart ?? {};
  const rawCategory = raw?.categoryBreakdown ?? {};
  const rawTable = raw?.tableConfig ?? {};

  const rawInsights: string[] = Array.isArray(raw?.aiInsights)
    ? raw.aiInsights
        .filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s: string) => s.trim())
    : [];

  const aiInsights =
    rawInsights.length >= 3
      ? rawInsights.slice(0, 3)
      : [...rawInsights, ...fallback.aiInsights].slice(0, 3);

  return {
    dashboardTitle:
      typeof raw?.dashboardTitle === 'string' && raw.dashboardTitle.trim()
        ? raw.dashboardTitle.trim()
        : fallback.dashboardTitle,
    dashboardSubtitle:
      typeof raw?.dashboardSubtitle === 'string' && raw.dashboardSubtitle.trim()
        ? raw.dashboardSubtitle.trim()
        : fallback.dashboardSubtitle,
    kpis,
    trendChart: {
      title:
        typeof rawTrend.title === 'string' && rawTrend.title.trim()
          ? rawTrend.title.trim()
          : fallback.trendChart.title,
      dateColumn: pickValidOptionalCol(
        rawTrend.dateColumn,
        fallback.trendChart.dateColumn
      ),
      primaryMetricColumn: pickValidOptionalCol(
        rawTrend.primaryMetricColumn,
        fallback.trendChart.primaryMetricColumn
      ),
      secondaryMetricColumn: pickValidOptionalCol(
        rawTrend.secondaryMetricColumn,
        fallback.trendChart.secondaryMetricColumn
      ),
    },
    categoryBreakdown: {
      title:
        typeof rawCategory.title === 'string' && rawCategory.title.trim()
          ? rawCategory.title.trim()
          : fallback.categoryBreakdown.title,
      categoryColumn: pickValidOptionalCol(
        rawCategory.categoryColumn,
        fallback.categoryBreakdown.categoryColumn
      ),
      metricColumn: pickValidOptionalCol(
        rawCategory.metricColumn,
        fallback.categoryBreakdown.metricColumn
      ),
      aggregation:
        rawCategory.aggregation === 'sum' || rawCategory.aggregation === 'count'
          ? rawCategory.aggregation
          : fallback.categoryBreakdown.aggregation,
    },
    tableConfig: {
      title:
        typeof rawTable.title === 'string' && rawTable.title.trim()
          ? rawTable.title.trim()
          : fallback.tableConfig.title,
      primaryEntityColumn: pickValidCol(
        rawTable.primaryEntityColumn,
        fallback.tableConfig.primaryEntityColumn
      ),
      secondaryEntityColumn: pickValidOptionalCol(
        rawTable.secondaryEntityColumn,
        fallback.tableConfig.secondaryEntityColumn
      ),
      badgeColumn: pickValidOptionalCol(
        rawTable.badgeColumn,
        fallback.tableConfig.badgeColumn
      ),
      amountColumn: pickValidOptionalCol(
        rawTable.amountColumn,
        fallback.tableConfig.amountColumn
      ),
      dateColumn: pickValidOptionalCol(
        rawTable.dateColumn,
        fallback.tableConfig.dateColumn
      ),
    },
    aiInsights,
  };
}

/**
 * Generates or retrieves a cached DashboardConfig for the given DatasetProfile.
 * Calls the server-side /api/gemini endpoint (gemini-3.5-flash-lite) and falls
 * back deterministically if offline, rate-limited, or missing an API key.
 */
export async function generateDashboardConfig(
  profile: DatasetProfile,
  forceRefresh = false,
  userId = 'personal'
): Promise<{ config: DashboardConfig; source: 'gemini' | 'fallback' | 'cache' }> {
  const fingerprint = getProfileFingerprint(profile);
  const sessionKey = `${userId}::${profile.datasetId}`;

  // 1. Check user-scoped persistent cache first (instant, 0 API calls) unless forceRefresh
  if (!forceRefresh) {
    const cachedEntry = readUserAiConfigCache(userId, profile.datasetId);
    if (cachedEntry && cachedEntry.fingerprint === fingerprint) {
      return { config: cachedEntry.config, source: 'cache' };
    }

    // Check session fallback cache if already computed this session
    const sessionCached = sessionFallbackCache.get(sessionKey);
    if (sessionCached && sessionCached.fingerprint === fingerprint) {
      return { config: sessionCached.config, source: 'cache' };
    }
  }

  // 2. Call unified AI client adapter (/api/gemini) with lightweight DatasetProfile
  try {
    const proxyResp = await callGeminiProxy<DashboardConfig>(
      'dashboard-config',
      { profile },
      DEFAULT_GEMINI_TIMEOUT_MS
    );

    if (proxyResp.ok) {
      const sanitized = sanitizeDashboardConfig(proxyResp.result, profile);
      writeUserAiConfigCache(userId, profile.datasetId, fingerprint, sanitized);
      return { config: sanitized, source: 'gemini' };
    }

    console.error('[Gemini Service]', proxyResp.error);
  } catch (err) {
    console.error('[Gemini Service]', err);
  }

  const fallbackConfig = buildFallbackDashboardConfig(profile);
  sessionFallbackCache.set(sessionKey, {
    fingerprint,
    config: fallbackConfig,
  });
  return { config: fallbackConfig, source: 'fallback' };
}
