import { DashboardConfig } from '../services/geminiDashboardMapper';
import { ColumnProfile, DatasetProfile, MetricFormat } from './columnProfiler';
import { ParsedDataset, getFormattedCell } from './csvParser';
import { parseFlexibleDate } from './chartAggregator';
import {
  DEFAULT_WORKSPACE_PREFERENCES,
  WorkspacePreferences,
  formatMetricValue,
} from './formatters';

export interface OutlierFinding {
  rowIndex: number;
  entityLabel: string;
  entityColumn: string;
  metricColumn: string;
  value: number;
  formattedValue: string;
  mean: number;
  stdDev: number;
  zScore: number;
  direction: 'high' | 'low';
  percentDiffFromMean: number;
}

export interface CategoryConcentrationItem {
  column: string;
  value: string;
  total: number;
  formattedTotal: string;
  percentage: number;
  count: number;
}

export interface StatusBreakdownItem {
  column: string;
  value: string;
  count: number;
  sum: number;
  formattedSum: string;
  percentageOfRows: number;
}

export interface MomentumFinding {
  metricColumn: string;
  format: MetricFormat;
  priorTotal: number;
  recentTotal: number;
  formattedPriorTotal: string;
  formattedRecentTotal: string;
  priorAvg: number;
  recentAvg: number;
  percentChange: number;
  direction: 'up' | 'down' | 'flat';
  basis: 'chronological' | 'row_order';
}

export interface FilterableColumnOption {
  column: string;
  values: string[];
}

export interface StatisticalBrief {
  datasetId: string;
  datasetName: string;
  rowCount: number;
  columns: Array<{ name: string; type: string; format?: string }>;
  primaryMetricColumn: string;
  primaryMetricFormat: MetricFormat;
  primaryMetricStats: {
    sum: number;
    avg: number;
    min: number;
    max: number;
    stdDev: number;
    formattedSum: string;
    formattedAvg: string;
  } | null;
  outliers: OutlierFinding[];
  categoryConcentration: {
    categoryColumn: string;
    topCategory: CategoryConcentrationItem | null;
    lowestCategory: CategoryConcentrationItem | null;
    totalCategories: number;
  };
  statusBreakdown: {
    badgeColumn: string;
    items: StatusBreakdownItem[];
  };
  momentum: MomentumFinding | null;
  filterableColumns: FilterableColumnOption[];
}

function formatByMetric(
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

function getNumeric(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[$€£¥,\s%]/g, '').trim();
    if (!cleaned) return null;
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/**
 * Pure TypeScript anomaly & driver detector.
 * Computes exact mathematical findings across the active ParsedDataset
 * so Gemini can synthesize grounded executive insights without hallucinating numbers.
 */
export function buildStatisticalBrief(
  dataset: ParsedDataset,
  profile: DatasetProfile,
  config: DashboardConfig,
  prefs: WorkspacePreferences = DEFAULT_WORKSPACE_PREFERENCES
): StatisticalBrief {
  const metricColName =
    config.trendChart.primaryMetricColumn ||
    config.tableConfig.amountColumn ||
    profile.columns.find((c) => c.type === 'metric')?.name ||
    '';

  const metricColProfile: ColumnProfile | undefined = profile.columns.find(
    (c) => c.name === metricColName
  );
  const metricFormat: MetricFormat = metricColProfile?.format ?? 'number';

  const entityColName =
    config.tableConfig.primaryEntityColumn ||
    profile.columns.find((c) => c.type === 'identifier')?.name ||
    dataset.headers[0] ||
    '';

  // 1. Primary Metric Stats + Outlier Detection (> 2 standard deviations from mean)
  let primaryMetricStats: StatisticalBrief['primaryMetricStats'] = null;
  const outliers: OutlierFinding[] = [];

  if (metricColName) {
    const numericPairs: Array<{ rowIndex: number; value: number }> = [];
    for (let i = 0; i < dataset.rows.length; i++) {
      const n = getNumeric(dataset.rows[i]?.[metricColName]);
      if (n !== null) {
        numericPairs.push({ rowIndex: i, value: n });
      }
    }

    if (numericPairs.length > 0) {
      const sum = numericPairs.reduce((acc, p) => acc + p.value, 0);
      const avg = sum / numericPairs.length;
      const min = Math.min(...numericPairs.map((p) => p.value));
      const max = Math.max(...numericPairs.map((p) => p.value));
      const variance =
        numericPairs.reduce((acc, p) => acc + (p.value - avg) ** 2, 0) /
        numericPairs.length;
      const stdDev = Math.sqrt(variance);

      primaryMetricStats = {
        sum,
        avg,
        min,
        max,
        stdDev,
        formattedSum: formatByMetric(sum, metricFormat, prefs),
        formattedAvg: formatByMetric(avg, metricFormat, prefs),
      };

      if (stdDev > 0 && numericPairs.length >= 4) {
        for (const pair of numericPairs) {
          const zScore = (pair.value - avg) / stdDev;
          if (Math.abs(zScore) >= 2.0) {
            const entityLabel =
              getFormattedCell(dataset, pair.rowIndex, entityColName) ||
              `Row ${pair.rowIndex + 1}`;
            const pctDiff =
              avg === 0 ? 0 : ((pair.value - avg) / Math.abs(avg)) * 100;

            outliers.push({
              rowIndex: pair.rowIndex,
              entityLabel,
              entityColumn: entityColName,
              metricColumn: metricColName,
              value: pair.value,
              formattedValue: formatByMetric(pair.value, metricFormat, prefs),
              mean: avg,
              stdDev,
              zScore: Number(zScore.toFixed(2)),
              direction: zScore >= 0 ? 'high' : 'low',
              percentDiffFromMean: Number(pctDiff.toFixed(1)),
            });
          }
        }
        outliers.sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore));
      }
    }
  }

  // 2. Category Concentration (#1 top-performing and #1 lowest-performing category)
  const categoryCol =
    config.categoryBreakdown.categoryColumn ||
    profile.columns.find((c) => c.type === 'category')?.name ||
    '';
  const catMetricCol = config.categoryBreakdown.metricColumn || metricColName;
  const catAgg =
    config.categoryBreakdown.aggregation === 'sum' && catMetricCol
      ? 'sum'
      : 'count';
  const catFormat: MetricFormat =
    catAgg === 'count'
      ? 'number'
      : profile.columns.find((c) => c.name === catMetricCol)?.format ??
        'number';

  let topCategory: CategoryConcentrationItem | null = null;
  let lowestCategory: CategoryConcentrationItem | null = null;
  let totalCategories = 0;

  if (categoryCol) {
    const catMap = new Map<string, { total: number; count: number }>();
    for (const row of dataset.rows) {
      const key = String(row[categoryCol] ?? '').trim() || 'Uncategorized';
      const entry = catMap.get(key) ?? { total: 0, count: 0 };
      entry.count += 1;
      if (catAgg === 'sum') {
        const n = getNumeric(row[catMetricCol]);
        if (n !== null) entry.total += n;
      } else {
        entry.total += 1;
      }
      catMap.set(key, entry);
    }

    const sortedCats = Array.from(catMap.entries())
      .map(([value, data]) => ({ value, ...data }))
      .sort((a, b) => b.total - a.total);

    totalCategories = sortedCats.length;
    const grandTotal = sortedCats.reduce((s, c) => s + c.total, 0);

    if (sortedCats.length > 0) {
      const top = sortedCats[0];
      topCategory = {
        column: categoryCol,
        value: top.value,
        total: top.total,
        formattedTotal: formatByMetric(top.total, catFormat, prefs),
        percentage:
          grandTotal > 0 ? Number(((top.total / grandTotal) * 100).toFixed(1)) : 0,
        count: top.count,
      };

      const low = sortedCats[sortedCats.length - 1];
      lowestCategory = {
        column: categoryCol,
        value: low.value,
        total: low.total,
        formattedTotal: formatByMetric(low.total, catFormat, prefs),
        percentage:
          grandTotal > 0 ? Number(((low.total / grandTotal) * 100).toFixed(1)) : 0,
        count: low.count,
      };
    }
  }

  // 3. Status / Risk Breakdown grouped by badgeColumn
  const badgeCol =
    config.tableConfig.badgeColumn ||
    profile.columns.find(
      (c) =>
        c.type === 'category' &&
        /(status|risk|fulfillment|stage|state)/i.test(c.name)
    )?.name ||
    '';

  const statusItems: StatusBreakdownItem[] = [];
  if (badgeCol) {
    const statusMap = new Map<string, { count: number; sum: number }>();
    for (const row of dataset.rows) {
      const key = String(row[badgeCol] ?? '').trim() || 'Unspecified';
      const entry = statusMap.get(key) ?? { count: 0, sum: 0 };
      entry.count += 1;
      if (metricColName) {
        const n = getNumeric(row[metricColName]);
        if (n !== null) entry.sum += n;
      }
      statusMap.set(key, entry);
    }

    for (const [value, data] of statusMap.entries()) {
      statusItems.push({
        column: badgeCol,
        value,
        count: data.count,
        sum: data.sum,
        formattedSum: formatByMetric(data.sum, metricFormat, prefs),
        percentageOfRows:
          dataset.rowCount > 0
            ? Number(((data.count / dataset.rowCount) * 100).toFixed(1))
            : 0,
      });
    }
    statusItems.sort((a, b) => b.count - a.count);
  }

  // 4. Recent Period Momentum (latest half vs prior half)
  let momentum: MomentumFinding | null = null;
  if (metricColName && dataset.rows.length >= 4) {
    const dateCol = config.trendChart.dateColumn;
    let orderedRows = dataset.rows;
    let basis: 'chronological' | 'row_order' = 'row_order';

    if (dateCol && dataset.headers.includes(dateCol)) {
      const dated = dataset.rows
        .map((row) => ({ row, date: parseFlexibleDate(row[dateCol]) }))
        .filter((d): d is { row: Record<string, any>; date: Date } => d.date !== null)
        .sort((a, b) => a.date.getTime() - b.date.getTime());

      if (dated.length >= 4) {
        orderedRows = dated.map((d) => d.row);
        basis = 'chronological';
      }
    }

    const mid = Math.floor(orderedRows.length / 2);
    const priorSlice = orderedRows.slice(0, mid);
    const recentSlice = orderedRows.slice(mid);

    const sumAndAvg = (slice: Record<string, any>[]) => {
      const vals = slice
        .map((r) => getNumeric(r[metricColName]))
        .filter((v): v is number => v !== null);
      const total = vals.reduce((s, v) => s + v, 0);
      const avg = vals.length > 0 ? total / vals.length : 0;
      return { total, avg };
    };

    const priorStats = sumAndAvg(priorSlice);
    const recentStats = sumAndAvg(recentSlice);

    const compareBase =
      metricFormat === 'percent' ? priorStats.avg : priorStats.total;
    const compareRecent =
      metricFormat === 'percent' ? recentStats.avg : recentStats.total;

    const pctChange =
      compareBase === 0
        ? 0
        : ((compareRecent - compareBase) / Math.abs(compareBase)) * 100;

    momentum = {
      metricColumn: metricColName,
      format: metricFormat,
      priorTotal: priorStats.total,
      recentTotal: recentStats.total,
      formattedPriorTotal: formatByMetric(
        metricFormat === 'percent' ? priorStats.avg : priorStats.total,
        metricFormat,
        prefs
      ),
      formattedRecentTotal: formatByMetric(
        metricFormat === 'percent' ? recentStats.avg : recentStats.total,
        metricFormat,
        prefs
      ),
      priorAvg: priorStats.avg,
      recentAvg: recentStats.avg,
      percentChange: Number(pctChange.toFixed(1)),
      direction: pctChange > 1 ? 'up' : pctChange < -1 ? 'down' : 'flat',
      basis,
    };
  }

  // Filterable columns metadata for valid filterRule generation
  const filterableColumns: FilterableColumnOption[] = profile.columns
    .filter((c) => c.type === 'category')
    .map((c) => {
      const vals = new Set<string>();
      for (const r of dataset.rows) {
        const v = String(r[c.name] ?? '').trim();
        if (v) vals.add(v);
      }
      return {
        column: c.name,
        values: Array.from(vals).slice(0, 25),
      };
    });

  return {
    datasetId: dataset.id,
    datasetName: dataset.name,
    rowCount: dataset.rowCount,
    columns: profile.columns.map((c) => ({
      name: c.name,
      type: c.type,
      format: c.format,
    })),
    primaryMetricColumn: metricColName,
    primaryMetricFormat: metricFormat,
    primaryMetricStats,
    outliers: outliers.slice(0, 5),
    categoryConcentration: {
      categoryColumn: categoryCol,
      topCategory,
      lowestCategory,
      totalCategories,
    },
    statusBreakdown: {
      badgeColumn: badgeCol,
      items: statusItems,
    },
    momentum,
    filterableColumns,
  };
}
