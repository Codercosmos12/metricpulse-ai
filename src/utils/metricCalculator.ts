import { DashboardConfig, KpiDefinition } from '../services/geminiDashboardMapper';
import { KpiCardData, SparklinePoint } from '../types/analytics';
import { DatasetProfile, MetricFormat } from './columnProfiler';
import { ParsedDataset } from './csvParser';
import {
  DEFAULT_WORKSPACE_PREFERENCES,
  WorkspacePreferences,
  formatMetricValue,
} from './formatters';

function formatKpiValue(
  value: number,
  format: MetricFormat,
  prefs: WorkspacePreferences
): string {
  return formatMetricValue(
    value,
    format,
    prefs.currencySymbol,
    prefs.compactNumbers,
    { exchangeRates: prefs.exchangeRates }
  );
}

function buildSparklineAndDelta(
  dataset: ParsedDataset,
  kpi: KpiDefinition,
  dateColumn: string
): {
  sparkline: SparklinePoint[];
  deltaLabel: string;
  deltaContext: string;
  trendDirection: 'up' | 'down';
} {
  const rows = dataset.rows;
  if (rows.length === 0) {
    return {
      sparkline: [],
      deltaLabel: '0.0%',
      deltaContext: 'no data available',
      trendDirection: 'up',
    };
  }

  // Sort chronologically if a valid date column is present
  const orderedRows =
    dateColumn && dataset.headers.includes(dateColumn)
      ? [...rows].sort((a, b) => {
          const tA = Date.parse(String(a[dateColumn] ?? ''));
          const tB = Date.parse(String(b[dateColumn] ?? ''));
          if (Number.isFinite(tA) && Number.isFinite(tB)) return tA - tB;
          return String(a[dateColumn] ?? '').localeCompare(
            String(b[dateColumn] ?? '')
          );
        })
      : [...rows].reverse();

  // Group into up to 10 chronological buckets for a smooth sparkline
  const bucketCount = Math.min(10, Math.max(2, orderedRows.length));
  const chunkSize = Math.max(1, Math.ceil(orderedRows.length / bucketCount));
  const points: SparklinePoint[] = [];

  for (let i = 0; i < orderedRows.length; i += chunkSize) {
    const slice = orderedRows.slice(i, i + chunkSize);
    let bucketVal = 0;

    if (kpi.aggregation === 'count') {
      const uniqueInBucket = new Set(
        slice
          .map((r) => String(r[kpi.column] ?? '').trim())
          .filter((v) => v !== '')
      );
      bucketVal = uniqueInBucket.size || slice.length;
    } else {
      const nums = slice
        .map((r) => r[kpi.column])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (nums.length > 0) {
        const sum = nums.reduce((acc, n) => acc + n, 0);
        bucketVal = kpi.aggregation === 'avg' ? sum / nums.length : sum;
      }
    }

    const rawLabel = dateColumn
      ? String(slice[slice.length - 1]?.[dateColumn] ?? `P${points.length + 1}`)
      : `Batch ${points.length + 1}`;

    points.push({
      label: rawLabel,
      value: Number(bucketVal.toFixed(2)),
    });
  }

  // Calculate period-over-period delta between the latest half and prior half
  const mid = Math.floor(points.length / 2);
  const priorSlice = points.slice(0, Math.max(1, mid));
  const recentSlice = points.slice(Math.max(1, mid));

  const avgOf = (arr: SparklinePoint[]) =>
    arr.reduce((s, p) => s + p.value, 0) / Math.max(1, arr.length);

  const priorAvg = avgOf(priorSlice);
  const recentAvg = avgOf(recentSlice);

  if (kpi.format === 'percent') {
    const ppDiff = recentAvg - priorAvg;
    const isUp = ppDiff >= 0;
    return {
      sparkline: points,
      deltaLabel: `${isUp ? '+' : ''}${ppDiff.toFixed(2)} pp`,
      deltaContext: 'recent half vs prior',
      trendDirection: isUp ? 'up' : 'down',
    };
  }

  const pctDiff =
    priorAvg === 0 ? 0 : ((recentAvg - priorAvg) / Math.abs(priorAvg)) * 100;
  const isUp = pctDiff >= 0;

  return {
    sparkline: points,
    deltaLabel: `${isUp ? '+' : ''}${pctDiff.toFixed(1)}%`,
    deltaContext: 'recent half vs prior',
    trendDirection: isUp ? 'up' : 'down',
  };
}

/**
 * Computes exact, deterministic KPI values in TypeScript using the active
 * ParsedDataset, DatasetProfile, and AI-generated DashboardConfig.
 */
export function computeKpiCards(
  dataset: ParsedDataset,
  profile: DatasetProfile,
  config: DashboardConfig,
  prefs: WorkspacePreferences = DEFAULT_WORKSPACE_PREFERENCES
): KpiCardData[] {
  const kpiIds: Array<'revenue' | 'active_users' | 'conversion'> = [
    'revenue',
    'active_users',
    'conversion',
  ];

  return config.kpis.slice(0, 3).map((kpi, idx) => {
    const colProfile = profile.columns.find((c) => c.name === kpi.column);
    let numericValue = 0;

    if (kpi.aggregation === 'count') {
      numericValue =
        colProfile && colProfile.uniqueCount > 0
          ? colProfile.uniqueCount
          : dataset.rowCount;
    } else if (colProfile?.stats) {
      numericValue =
        kpi.aggregation === 'avg' ? colProfile.stats.avg : colProfile.stats.sum;
    } else {
      // Defensive direct calculation over rows
      const nums = dataset.rows
        .map((r) => r[kpi.column])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (nums.length > 0) {
        const sum = nums.reduce((acc, n) => acc + n, 0);
        numericValue = kpi.aggregation === 'avg' ? sum / nums.length : sum;
      }
    }

    const { sparkline, deltaLabel, deltaContext, trendDirection } =
      buildSparklineAndDelta(dataset, kpi, config.trendChart.dateColumn);

    return {
      id: kpiIds[idx] ?? 'revenue',
      title: kpi.label,
      periodLabel: kpi.subtitle,
      formattedValue: formatKpiValue(numericValue, kpi.format, prefs),
      deltaLabel,
      deltaContext,
      trendDirection,
      sparkline,
      unitPrefix: kpi.format === 'currency' ? prefs.currencySymbol : undefined,
      unitSuffix: kpi.format === 'percent' ? '%' : undefined,
    };
  });
}
