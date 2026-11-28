import { DashboardConfig } from './geminiDashboardMapper';
import { StatisticalBrief } from '../utils/anomalyDetector';
import { DatasetProfile } from '../utils/columnProfiler';
import {
  DEFAULT_WORKSPACE_PREFERENCES,
  CurrencySymbol,
  EXCHANGE_RATES,
  formatMetricValue,
  resolveExchangeRate,
} from '../utils/formatters';
import { callGeminiProxy, DEFAULT_GEMINI_TIMEOUT_MS } from './aiClient';
import {
  DashboardQueryPlan,
  FilterOperator,
  QueryAggregation,
  QueryFilterRule,
  buildMetadataFallbackResponse,
} from '../utils/nlQueryEngine';

const VALID_OPERATORS: FilterOperator[] = [
  'equals',
  'contains',
  'gt',
  'lt',
  'gte',
  'lte',
  'not_equals',
];

const VALID_AGGREGATIONS: QueryAggregation[] = [
  'sum',
  'avg',
  'count',
  'max',
  'min',
  'none',
];

function detectExplicitCurrencyInText(text: string): CurrencySymbol | null {
  if (/\bpkr\b/i.test(text)) return 'PKR';
  if (text.includes('€')) return '€';
  if (text.includes('£')) return '£';
  if (text.includes('$')) return '$';
  return null;
}

function parseNumericToken(
  token: string,
  exchangeRates?: Partial<Record<CurrencySymbol, number>>
): number | null {
  const detectedCurrency = detectExplicitCurrencyInText(token);
  const cleaned = token.replace(/pkr|[$€£,\s]/gi, '').toLowerCase();
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)(k|m)?%?$/);
  if (!match) return null;
  let num = Number(match[1]);
  if (!Number.isFinite(num)) return null;
  if (match[2] === 'k') num *= 1000;
  if (match[2] === 'm') num *= 1000000;
  if (detectedCurrency && detectedCurrency !== '$') {
    const rate = resolveExchangeRate(detectedCurrency, exchangeRates);
    num = Math.round((num / rate) * 100) / 100;
  }
  return num;
}

/**
 * Smart keyword-based TypeScript fallback parser so natural-language queries
 * (e.g., "status completed", "over $15k", "top channel by revenue") work cleanly
 * even offline or without a Gemini API key.
 */
export function buildFallbackQueryPlan(
  question: string,
  profile: DatasetProfile,
  brief: StatisticalBrief,
  exchangeRates?: Partial<Record<CurrencySymbol, number>>,
  currencySymbol: CurrencySymbol = '$'
): DashboardQueryPlan {
  const q = question.trim();
  const qLower = q.toLowerCase();
  const filters: QueryFilterRule[] = [];

  // 1. Match any known categorical values mentioned in the query
  for (const fc of brief.filterableColumns) {
    for (const val of fc.values) {
      const valLower = val.toLowerCase();
      // Match whole phrase or word boundary
      const escaped = valLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      if (regex.test(qLower)) {
        const isNegated =
          new RegExp(`\\b(?:not|exclude|except|without)\\s+${escaped}\\b`, 'i').test(
            qLower
          );
        filters.push({
          column: fc.column,
          operator: isNegated ? 'not_equals' : 'equals',
          value: val,
        });
      }
    }
  }

  // 2. Detect numeric threshold phrases like "over $15k", "over PKR 1,390,000", "above 10000", "under €5k"
  const normalizeColName = (name: string) =>
    name
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .trim()
      .toLowerCase();

  const metrics = profile.columns.filter((c) => c.type === 'metric');
  const mentionedMetric =
    metrics.find(
      (m) =>
        qLower.includes(m.name.toLowerCase()) ||
        qLower.includes(normalizeColName(m.name))
    ) ??
    metrics.find((m) => m.format === 'currency') ??
    metrics[0];

  const thresholdMatch = qLower.match(
    /(over|above|greater than|more than|at least|>=|>|under|below|less than|at most|<=|<)\s*((?:pkr|[$€£])?\s*-?\d[\d,]*(?:\.\d+)?\s*[km]?%?)/i
  );

  if (thresholdMatch && mentionedMetric) {
    const phrase = thresholdMatch[1].toLowerCase();
    const numVal = parseNumericToken(thresholdMatch[2], exchangeRates);
    if (numVal !== null) {
      let operator: FilterOperator = 'gt';
      if (phrase === 'at least' || phrase === '>=') operator = 'gte';
      else if (phrase === 'under' || phrase === 'below' || phrase === 'less than' || phrase === '<')
        operator = 'lt';
      else if (phrase === 'at most' || phrase === '<=') operator = 'lte';

      filters.push({
        column: mentionedMetric.name,
        operator,
        value: numVal,
      });
    }
  }

  // 3. Detect aggregation & grouping intent
  let aggregation: QueryAggregation = 'none';
  let sortOrder: 'desc' | 'asc' = 'desc';
  let groupByColumn = '';
  let targetColumn = mentionedMetric?.name ?? '';

  const mentionsLowest = /\b(lowest|worst|bottom|smallest|minimum|min)\b/i.test(
    qLower
  );
  const mentionsTop = /\b(top|highest|best|largest|biggest|leading|most)\b/i.test(
    qLower
  );

  if (/\b(total|sum|combined)\b/i.test(qLower)) {
    aggregation = 'sum';
  } else if (/\b(average|avg|mean)\b/i.test(qLower)) {
    aggregation = 'avg';
  } else if (/\b(how many|count|number of)\b/i.test(qLower)) {
    aggregation = 'count';
  } else if (/\b(maximum|max|highest|largest)\b/i.test(qLower) && !/\bby\b/i.test(qLower)) {
    aggregation = 'max';
  } else if (/\b(minimum|min|lowest|smallest)\b/i.test(qLower) && !/\bby\b/i.test(qLower)) {
    aggregation = 'min';
  }

  // Check if user wants grouping by a category column (e.g. "top channel by revenue" or "by region")
  const categories = profile.columns.filter((c) => c.type === 'category');
  const mentionedCategory = categories.find(
    (c) =>
      qLower.includes(c.name.toLowerCase()) ||
      qLower.includes(normalizeColName(c.name))
  );

  if (mentionedCategory || /\b(by|per)\b/i.test(qLower)) {
    if (mentionedCategory) {
      groupByColumn = mentionedCategory.name;
    } else if (mentionsTop || mentionsLowest) {
      groupByColumn = categories[0]?.name ?? '';
    }
    if (groupByColumn && aggregation === 'none') {
      aggregation = targetColumn ? 'sum' : 'count';
    }
    if (mentionsLowest) {
      sortOrder = 'asc';
    }
  } else if ((mentionsTop || mentionsLowest) && targetColumn) {
    aggregation = mentionsLowest ? 'min' : 'max';
  }

  if (filters.length === 0 && aggregation === 'none') {
    const metadataReply = buildMetadataFallbackResponse(question, profile, {
      ...DEFAULT_WORKSPACE_PREFERENCES,
      currencySymbol,
      exchangeRates: {
        ...DEFAULT_WORKSPACE_PREFERENCES.exchangeRates,
        ...exchangeRates,
      },
    });
    if (metadataReply.handled) {
      return {
        intentType: 'answer_question',
        filters: [],
        metricCalculation: {
          aggregation: 'none',
          targetColumn: '',
          groupByColumn: '',
          sortOrder: 'desc',
        },
        explanationTemplate: metadataReply.explanation,
      };
    }

    const cleanedPhrase = q.replace(/[^\w\s-]/g, '').trim();
    const tokens = cleanedPhrase.split(/\s+/).filter(Boolean);
    const isGenericAllQuery =
      /\b(all|everything|summary|overview|show|list|records|rows|data)\b/i.test(
        qLower
      );
    const textCols = profile.columns.filter(
      (c) => c.type === 'identifier' || c.type === 'category'
    );
    if (!isGenericAllQuery && cleanedPhrase && tokens.length <= 2 && textCols[0]) {
      filters.push({
        column: textCols[0].name,
        operator: 'contains',
        value: cleanedPhrase,
      });
    } else {
      aggregation = targetColumn ? 'sum' : 'count';
    }
  }

  const intentType: DashboardQueryPlan['intentType'] =
    filters.length > 0 && aggregation !== 'none'
      ? 'both'
      : aggregation !== 'none'
      ? 'answer_question'
      : 'filter_dashboard';

  const parts: string[] = [];
  if (filters.length > 0) {
    parts.push(
      `Filtering by ${filters
        .map((f) => `${f.column} ${f.operator.replace('_', ' ')} ${f.value}`)
        .join(' and ')}`
    );
  }
  if (aggregation !== 'none') {
    if (groupByColumn) {
      parts.push(
        `ranking ${groupByColumn} by ${aggregation}${
          targetColumn ? ` of ${targetColumn}` : ''
        }`
      );
    } else {
      parts.push(
        `computing ${aggregation}${targetColumn ? ` of ${targetColumn}` : ''}`
      );
    }
  }

  return {
    intentType,
    filters,
    metricCalculation: {
      aggregation,
      targetColumn: aggregation === 'count' ? '' : targetColumn,
      groupByColumn,
      sortOrder,
    },
    explanationTemplate:
      parts.length > 0
        ? parts.join(' and ') + '.'
        : `Interpreted query "${q}".`,
  };
}

function sanitizeQueryPlan(
  raw: any,
  profile: DatasetProfile,
  fallback: DashboardQueryPlan,
  explicitQuestionCurrency: CurrencySymbol | null = null,
  exchangeRates?: Partial<Record<CurrencySymbol, number>>
): DashboardQueryPlan {
  const validCols = new Set(profile.columns.map((c) => c.name));

  const rawFilters: any[] = Array.isArray(raw?.filters) ? raw.filters : [];
  const filters: QueryFilterRule[] = [];

  for (const f of rawFilters) {
    if (!f || typeof f !== 'object') continue;
    if (typeof f.column !== 'string' || !validCols.has(f.column)) continue;
    const operator: FilterOperator = VALID_OPERATORS.includes(f.operator)
      ? f.operator
      : 'equals';
    const rawVal = f.value;
    if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
      continue;
    }

    const colProf = profile.columns.find((c) => c.name === f.column);
    let normalizedValue: string | number = String(rawVal).trim();
    if (colProf?.type === 'metric') {
      const parsed = parseNumericToken(String(rawVal), exchangeRates);
      if (parsed !== null) {
        const hadTokenCurrency = detectExplicitCurrencyInText(String(rawVal));
        if (
          !hadTokenCurrency &&
          colProf.format === 'currency' &&
          explicitQuestionCurrency &&
          explicitQuestionCurrency !== '$'
        ) {
          const rate = resolveExchangeRate(
            explicitQuestionCurrency,
            exchangeRates
          );
          normalizedValue = Math.round((parsed / rate) * 100) / 100;
        } else {
          normalizedValue = parsed;
        }
      }
    }

    filters.push({
      column: f.column,
      operator,
      value: normalizedValue,
    });
  }

  const mc = raw?.metricCalculation ?? {};
  const aggregation: QueryAggregation = VALID_AGGREGATIONS.includes(
    mc.aggregation
  )
    ? mc.aggregation
    : fallback.metricCalculation.aggregation;

  const targetColumn =
    typeof mc.targetColumn === 'string' && validCols.has(mc.targetColumn)
      ? mc.targetColumn
      : aggregation === 'none' || aggregation === 'count'
      ? ''
      : fallback.metricCalculation.targetColumn;

  const groupByColumn =
    typeof mc.groupByColumn === 'string' && validCols.has(mc.groupByColumn)
      ? mc.groupByColumn
      : '';

  const sortOrder: 'desc' | 'asc' = mc.sortOrder === 'asc' ? 'asc' : 'desc';

  const intentType: DashboardQueryPlan['intentType'] =
    raw?.intentType === 'filter_dashboard' ||
    raw?.intentType === 'answer_question' ||
    raw?.intentType === 'both'
      ? raw.intentType
      : filters.length > 0 && aggregation !== 'none'
      ? 'both'
      : aggregation !== 'none' || filters.length === 0
      ? 'answer_question'
      : 'filter_dashboard';

  return {
    intentType,
    filters,
    metricCalculation: {
      aggregation,
      targetColumn,
      groupByColumn,
      sortOrder,
    },
    explanationTemplate:
      typeof raw?.explanationTemplate === 'string' &&
      raw.explanationTemplate.trim()
        ? raw.explanationTemplate.trim()
        : fallback.explanationTemplate,
  };
}

/**
 * Generates 3 dataset-specific suggested natural-language questions tailored
 * to the active dataset's columns and values.
 */
export function getSuggestedQuestions(
  profile: DatasetProfile,
  config: DashboardConfig,
  currencySymbol: CurrencySymbol = '$',
  exchangeRates: Partial<Record<CurrencySymbol, number>> = EXCHANGE_RATES
): string[] {
  const metrics = profile.columns.filter((c) => c.type === 'metric');
  const categories = profile.columns.filter((c) => c.type === 'category');

  const primaryMetric =
    config.trendChart.primaryMetricColumn || metrics[0]?.name || '';
  const primaryCat =
    config.categoryBreakdown.categoryColumn || categories[0]?.name || '';
  const badgeCol = config.tableConfig.badgeColumn || categories[1]?.name || '';
  const badgeSample = profile.columns.find((c) => c.name === badgeCol)
    ?.sampleValues[0];

  const suggestions: string[] = [];

  if (badgeCol && badgeSample && primaryMetric) {
    const colProf = profile.columns.find((c) => c.name === primaryMetric);
    const avgVal = colProf?.stats?.avg ?? 0;
    const rounded = Math.max(100, Math.round(avgVal / 100) * 100);
    const threshold =
      colProf?.format === 'currency'
        ? formatMetricValue(rounded, 'currency', currencySymbol, false, {
            exchangeRates,
          })
        : Math.round(avgVal).toLocaleString();
    suggestions.push(
      `Filter ${badgeSample} rows with ${primaryMetric} over ${threshold}`
    );
  } else if (primaryMetric) {
    const colProf = profile.columns.find((c) => c.name === primaryMetric);
    const avgVal = Math.round(colProf?.stats?.avg ?? 100);
    suggestions.push(`Show rows where ${primaryMetric} is over ${avgVal}`);
  }

  if (primaryCat && primaryMetric) {
    suggestions.push(`Top ${primaryCat} by total ${primaryMetric}`);
  } else if (primaryCat) {
    suggestions.push(`Count records grouped by ${primaryCat}`);
  }

  if (primaryMetric) {
    suggestions.push(
      `What is the average ${primaryMetric}${
        badgeCol && badgeSample ? ` for ${badgeSample}` : ''
      }?`
    );
  }

  while (suggestions.length < 3) {
    suggestions.push('How many total records match?');
  }

  return suggestions.slice(0, 3);
}

/**
 * Calls the server-side Gemini NL query translator (/api/gemini with gemini-3.5-flash-lite),
 * falling back seamlessly to the deterministic TypeScript keyword parser when offline,
 * rate-limited, or unconfigured.
 */
export async function translateNaturalLanguageQuery(
  question: string,
  profile: DatasetProfile,
  brief: StatisticalBrief,
  exchangeRates?: Partial<Record<CurrencySymbol, number>>,
  currencySymbol: CurrencySymbol = '$'
): Promise<{
  plan: DashboardQueryPlan;
  source: 'gemini' | 'fallback';
  fallbackReason?: string;
}> {
  const fallbackPlan = buildFallbackQueryPlan(
    question,
    profile,
    brief,
    exchangeRates,
    currencySymbol
  );
  const explicitCurrency = detectExplicitCurrencyInText(question);

  const schemaContext = {
    datasetName: profile.datasetName,
    rowCount: profile.rowCount,
    currencySymbol,
    columns: profile.columns.map((c) => ({
      name: c.name,
      type: c.type,
      format: c.format,
      uniqueCount: c.uniqueCount,
      sampleValues: c.sampleValues.slice(0, 3),
      stats: c.stats
        ? {
            min: Math.round(c.stats.min * 100) / 100,
            max: Math.round(c.stats.max * 100) / 100,
            avg: Math.round(c.stats.avg * 100) / 100,
            sum: Math.round(c.stats.sum * 100) / 100,
            count: c.stats.count,
          }
        : undefined,
    })),
    categoryValues: brief.filterableColumns,
    sampleInsights: {
      primaryMetric: brief.primaryMetricStats
        ? {
            column: brief.primaryMetricColumn,
            total: brief.primaryMetricStats.formattedSum,
            average: brief.primaryMetricStats.formattedAvg,
            min: brief.primaryMetricStats.min,
            max: brief.primaryMetricStats.max,
          }
        : null,
      topCategory: brief.categoryConcentration.topCategory
        ? {
            column: brief.categoryConcentration.topCategory.column,
            value: brief.categoryConcentration.topCategory.value,
            sharePercent: brief.categoryConcentration.topCategory.percentage,
            total: brief.categoryConcentration.topCategory.formattedTotal,
          }
        : null,
      momentum: brief.momentum
        ? {
            metric: brief.momentum.metricColumn,
            percentChange: brief.momentum.percentChange,
          }
        : null,
    },
  };

  try {
    const proxyResp = await callGeminiProxy<DashboardQueryPlan>(
      'nl-query',
      { question, schemaContext },
      DEFAULT_GEMINI_TIMEOUT_MS
    );

    if (proxyResp.ok) {
      const sanitized = sanitizeQueryPlan(
        proxyResp.result,
        profile,
        fallbackPlan,
        explicitCurrency,
        exchangeRates
      );
      return { plan: sanitized, source: 'gemini' };
    }

    console.error('[Gemini Service]', proxyResp.error);
    const reason =
      proxyResp.code === 'API_KEY_MISSING'
        ? 'Gemini AI unavailable: Missing API Key'
        : `Gemini AI unavailable: ${proxyResp.error}`;
    return {
      plan: fallbackPlan,
      source: 'fallback',
      fallbackReason: reason,
    };
  } catch (err) {
    console.error('[Gemini Service]', err);
    const msg =
      err instanceof Error && err.message.trim()
        ? err.message.trim()
        : 'Unexpected error';
    return {
      plan: fallbackPlan,
      source: 'fallback',
      fallbackReason: `Gemini AI unavailable: ${msg}`,
    };
  }
}
