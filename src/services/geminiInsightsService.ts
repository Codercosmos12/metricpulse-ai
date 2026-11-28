import { StatisticalBrief } from '../utils/anomalyDetector';
import { DatasetProfile } from '../utils/columnProfiler';
import {
  loadUserBriefingsStoreSync,
  saveUserBriefingsStore,
} from '../utils/permanentStorage';
import { callGeminiProxy, DEFAULT_GEMINI_TIMEOUT_MS } from './aiClient';

export type InsightType = 'opportunity' | 'warning' | 'trend' | 'anomaly';

export interface InsightFilterRule {
  column: string;
  value: string;
}

export interface ExecutiveInsight {
  type: InsightType;
  title: string;
  description: string;
  actionLabel: string;
  filterRule: InsightFilterRule | null;
}

export interface ExecutiveBriefing {
  headline: string;
  insights: ExecutiveInsight[];
}

const sessionFallbackBriefings = new Map<
  string,
  { fingerprint: string; briefing: ExecutiveBriefing }
>();

export function clearBriefingSessionCache(userId?: string): void {
  if (!userId) {
    sessionFallbackBriefings.clear();
    return;
  }
  const prefix = `${userId}::`;
  for (const key of Array.from(sessionFallbackBriefings.keys())) {
    if (key.startsWith(prefix)) {
      sessionFallbackBriefings.delete(key);
    }
  }
}

function getBriefFingerprint(brief: StatisticalBrief): string {
  const cols = brief.columns.map((c) => `${c.name}:${c.type}`).join('|');
  return `${brief.rowCount}::${cols}::${brief.primaryMetricStats?.sum ?? 0}`;
}

function readUserBriefingCache(
  userId: string,
  datasetId: string
): { fingerprint: string; briefing: ExecutiveBriefing } | undefined {
  const store = loadUserBriefingsStoreSync(userId);
  return store[datasetId];
}

function writeUserBriefingCache(
  userId: string,
  datasetId: string,
  fingerprint: string,
  briefing: ExecutiveBriefing
): void {
  const existing = loadUserBriefingsStoreSync(userId);
  existing[datasetId] = {
    fingerprint,
    briefing,
    cachedAt: new Date().toISOString(),
  };
  saveUserBriefingsStore(userId, existing);
}

/**
 * Deterministic TypeScript fallback briefing generator grounded strictly in
 * StatisticalBrief numbers so insights render cleanly offline or without an API key.
 */
export function buildFallbackBriefing(
  brief: StatisticalBrief
): ExecutiveBriefing {
  const insights: ExecutiveInsight[] = [];

  // 1. Warning: Pending / In Review / High Risk exposure from statusBreakdown
  const riskCandidate =
    brief.statusBreakdown.items.find((item) =>
      /(pending|high|risk|processing|overdue|in review)/i.test(item.value)
    ) ?? brief.statusBreakdown.items[1];

  if (riskCandidate) {
    insights.push({
      type: 'warning',
      title: `${riskCandidate.value} ${riskCandidate.column} Exposure`,
      description: `${riskCandidate.count} of ${brief.rowCount} records (${riskCandidate.percentageOfRows}%) are currently in ${riskCandidate.value}${
        brief.primaryMetricColumn
          ? `, representing ${riskCandidate.formattedSum} in ${brief.primaryMetricColumn}`
          : ''
      }.`,
      actionLabel: `Filter ${riskCandidate.value}`,
      filterRule: {
        column: riskCandidate.column,
        value: riskCandidate.value,
      },
    });
  }

  // 2. Opportunity: #1 Top-Performing Category Concentration
  const topCat = brief.categoryConcentration.topCategory;
  if (topCat) {
    insights.push({
      type: 'opportunity',
      title: `${topCat.value} Leads ${topCat.column}`,
      description: `${topCat.value} drives ${topCat.percentage}% of total volume (${topCat.formattedTotal} across ${topCat.count} records)${
        brief.categoryConcentration.lowestCategory &&
        brief.categoryConcentration.lowestCategory.value !== topCat.value
          ? `, outpacing ${brief.categoryConcentration.lowestCategory.value} at ${brief.categoryConcentration.lowestCategory.percentage}%.`
          : '.'
      }`,
      actionLabel: `View ${topCat.value}`,
      filterRule: {
        column: topCat.column,
        value: topCat.value,
      },
    });
  }

  // 3. Anomaly (>2σ outlier) or Trend (Recent period momentum)
  if (brief.outliers.length > 0) {
    const topOutlier = brief.outliers[0];
    insights.push({
      type: 'anomaly',
      title: `Statistical Outlier Detected`,
      description: `${topOutlier.entityLabel} recorded ${topOutlier.formattedValue} in ${topOutlier.metricColumn} (${Math.abs(
        topOutlier.zScore
      ).toFixed(1)}σ ${topOutlier.direction === 'high' ? 'above' : 'below'} the dataset mean, ${
        topOutlier.percentDiffFromMean >= 0 ? '+' : ''
      }${topOutlier.percentDiffFromMean}%).`,
      actionLabel: `Inspect ${topOutlier.entityLabel}`,
      filterRule: topOutlier.entityColumn
        ? {
            column: topOutlier.entityColumn,
            value: topOutlier.entityLabel,
          }
        : null,
    });
  }

  if (brief.momentum && insights.length < 3) {
    const m = brief.momentum;
    const isUp = m.percentChange >= 0;
    insights.push({
      type: 'trend',
      title: isUp ? 'Positive Period Momentum' : 'Recent Period Softening',
      description: `${m.metricColumn} moved ${isUp ? '+' : ''}${
        m.percentChange
      }% in the recent half (${m.formattedRecentTotal}) compared to the prior half (${m.formattedPriorTotal}).`,
      actionLabel: '',
      filterRule: null,
    });
  } else if (brief.momentum && insights.length === 3) {
    // Include momentum as a 4th insight when we also had an outlier
    const m = brief.momentum;
    const isUp = m.percentChange >= 0;
    insights.push({
      type: 'trend',
      title: isUp ? 'Positive Period Momentum' : 'Recent Period Softening',
      description: `${m.metricColumn} shifted ${isUp ? '+' : ''}${
        m.percentChange
      }% from ${m.formattedPriorTotal} to ${m.formattedRecentTotal} across the latest period.`,
      actionLabel: '',
      filterRule: null,
    });
  }

  while (insights.length < 3) {
    insights.push({
      type: 'trend',
      title: 'Balanced Dataset Coverage',
      description: `${brief.datasetName} spans ${brief.rowCount.toLocaleString()} verified records${
        brief.primaryMetricStats
          ? ` totaling ${brief.primaryMetricStats.formattedSum} (avg ${brief.primaryMetricStats.formattedAvg}).`
          : '.'
      }`,
      actionLabel: '',
      filterRule: null,
    });
  }

  const headlineParts: string[] = [];
  if (brief.primaryMetricStats) {
    headlineParts.push(
      `${brief.datasetName} totals ${brief.primaryMetricStats.formattedSum} in ${brief.primaryMetricColumn} across ${brief.rowCount} records`
    );
  } else {
    headlineParts.push(
      `${brief.datasetName} contains ${brief.rowCount} profiled records`
    );
  }
  if (topCat) {
    headlineParts.push(
      `led by ${topCat.value} (${topCat.percentage}% share)`
    );
  }
  if (brief.momentum) {
    headlineParts.push(
      `with ${brief.momentum.percentChange >= 0 ? '+' : ''}${
        brief.momentum.percentChange
      }% recent period momentum`
    );
  }

  return {
    headline: `${headlineParts.join(', ')}.`,
    insights: insights.slice(0, 4),
  };
}

function sanitizeExecutiveBriefing(
  raw: any,
  brief: StatisticalBrief,
  profile: DatasetProfile
): ExecutiveBriefing {
  const fallback = buildFallbackBriefing(brief);
  const validCols = new Set(profile.columns.map((c) => c.name));
  const validFilterValues = new Map<string, Set<string>>();
  for (const fc of brief.filterableColumns) {
    validFilterValues.set(
      fc.column,
      new Set(fc.values.map((v) => v.toLowerCase()))
    );
  }

  const rawInsights: any[] = Array.isArray(raw?.insights) ? raw.insights : [];
  const sanitizedInsights: ExecutiveInsight[] = [];

  for (const item of rawInsights.slice(0, 4)) {
    if (!item || typeof item !== 'object') continue;
    const type: InsightType =
      item.type === 'opportunity' ||
      item.type === 'warning' ||
      item.type === 'trend' ||
      item.type === 'anomaly'
        ? item.type
        : 'trend';

    const title =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim()
        : 'Dataset Insight';
    const description =
      typeof item.description === 'string' && item.description.trim()
        ? item.description.trim()
        : '';
    if (!description) continue;

    let filterRule: InsightFilterRule | null = null;
    const rawCol = item.filterRule?.column;
    const rawVal = item.filterRule?.value;
    if (
      typeof rawCol === 'string' &&
      rawCol.trim() !== '' &&
      typeof rawVal === 'string' &&
      rawVal.trim() !== '' &&
      validCols.has(rawCol.trim())
    ) {
      const colName = rawCol.trim();
      const valName = rawVal.trim();
      const allowedSet = validFilterValues.get(colName);
      // Allow if it's in filterable category values OR matches an outlier entity
      const isOutlierMatch = brief.outliers.some(
        (o) =>
          o.entityColumn === colName &&
          o.entityLabel.toLowerCase() === valName.toLowerCase()
      );
      if (!allowedSet || allowedSet.has(valName.toLowerCase()) || isOutlierMatch) {
        filterRule = { column: colName, value: valName };
      }
    }

    const actionLabel =
      filterRule &&
      typeof item.actionLabel === 'string' &&
      item.actionLabel.trim()
        ? item.actionLabel.trim()
        : filterRule
        ? `Filter ${filterRule.value}`
        : '';

    sanitizedInsights.push({
      type,
      title,
      description,
      actionLabel,
      filterRule,
    });
  }

  if (sanitizedInsights.length === 0) {
    return fallback;
  }

  return {
    headline:
      typeof raw?.headline === 'string' && raw.headline.trim()
        ? raw.headline.trim()
        : fallback.headline,
    insights: sanitizedInsights,
  };
}

/**
 * Generates or retrieves a cached ExecutiveBriefing for the given StatisticalBrief.
 * Supports forceRefresh for the "Regenerate" action and falls back deterministically
 * if offline or missing API key.
 */
export async function generateExecutiveBriefing(
  brief: StatisticalBrief,
  profile: DatasetProfile,
  forceRefresh = false,
  userId = 'personal'
): Promise<{
  briefing: ExecutiveBriefing;
  source: 'gemini' | 'fallback' | 'cache';
}> {
  const fingerprint = getBriefFingerprint(brief);
  const sessionKey = `${userId}::${brief.datasetId}`;

  if (!forceRefresh) {
    const cachedEntry = readUserBriefingCache(userId, brief.datasetId);
    if (cachedEntry && cachedEntry.fingerprint === fingerprint) {
      return { briefing: cachedEntry.briefing, source: 'cache' };
    }

    const sessionCached = sessionFallbackBriefings.get(sessionKey);
    if (sessionCached && sessionCached.fingerprint === fingerprint) {
      return { briefing: sessionCached.briefing, source: 'cache' };
    }
  }

  try {
    const proxyResp = await callGeminiProxy<ExecutiveBriefing>(
      'executive-briefing',
      { brief },
      DEFAULT_GEMINI_TIMEOUT_MS
    );

    if (proxyResp.ok) {
      const sanitized = sanitizeExecutiveBriefing(
        proxyResp.result,
        brief,
        profile
      );
      writeUserBriefingCache(userId, brief.datasetId, fingerprint, sanitized);
      return { briefing: sanitized, source: 'gemini' };
    }

    console.error('[Gemini Service]', proxyResp.error);
  } catch (err) {
    console.error('[Gemini Service]', err);
  }

  const fallbackBriefing = buildFallbackBriefing(brief);
  sessionFallbackBriefings.set(sessionKey, {
    fingerprint,
    briefing: fallbackBriefing,
  });
  return { briefing: fallbackBriefing, source: 'fallback' };
}
