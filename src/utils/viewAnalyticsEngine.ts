import { DashboardConfig } from '../services/geminiDashboardMapper';
import {
  ColumnProfile,
  DatasetProfile,
  MetricFormat,
  SemanticColumnType,
} from './columnProfiler';
import { ParsedDataset } from './csvParser';
import { parseFlexibleDate } from './chartAggregator';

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

// ============================================================================
// 1. Analytics View: Custom Chart Builder & Column Health Matrix
// ============================================================================

export interface CustomChartPoint {
  label: string;
  fullLabel: string;
  value: number;
  average: number;
  count: number;
}

export interface CustomChartResult {
  points: CustomChartPoint[];
  total: number;
  average: number;
  peakLabel: string;
  peakValue: number;
  groupCount: number;
  isDateAxis: boolean;
}

export function buildCustomChartSeries(params: {
  dataset: ParsedDataset;
  profile: DatasetProfile;
  xColumn: string;
  yColumn: string;
  aggregation: 'sum' | 'avg' | 'count';
}): CustomChartResult {
  const { dataset, profile, xColumn, yColumn, aggregation } = params;
  if (!xColumn || dataset.rows.length === 0) {
    return {
      points: [],
      total: 0,
      average: 0,
      peakLabel: '—',
      peakValue: 0,
      groupCount: 0,
      isDateAxis: false,
    };
  }

  const xColProfile = profile.columns.find((c) => c.name === xColumn);
  const isDateAxis = xColProfile?.type === 'date';

  const groups = new Map<
    string,
    {
      label: string;
      fullLabel: string;
      sortTime: number;
      sum: number;
      numericCount: number;
      rowCount: number;
    }
  >();

  for (const row of dataset.rows) {
    const rawX = String(row[xColumn] ?? '').trim();
    let key = rawX || 'Unspecified';
    let label = rawX || 'Unspecified';
    let fullLabel = label;
    let sortTime = 0;

    if (isDateAxis) {
      const parsedDate = parseFlexibleDate(row[xColumn]);
      if (parsedDate) {
        const y = parsedDate.getFullYear();
        const m = String(parsedDate.getMonth() + 1).padStart(2, '0');
        const d = String(parsedDate.getDate()).padStart(2, '0');
        key = `${y}-${m}-${d}`;
        label = parsedDate.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        });
        fullLabel = parsedDate.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        sortTime = parsedDate.getTime();
      }
    }

    const bucket = groups.get(key) ?? {
      label,
      fullLabel,
      sortTime,
      sum: 0,
      numericCount: 0,
      rowCount: 0,
    };

    bucket.rowCount += 1;
    if (yColumn && aggregation !== 'count') {
      const num = getNumeric(row[yColumn]);
      if (num !== null) {
        bucket.sum += num;
        bucket.numericCount += 1;
      }
    }

    groups.set(key, bucket);
  }

  let rawPoints = Array.from(groups.values()).map((b) => {
    const avg = b.numericCount > 0 ? b.sum / b.numericCount : 0;
    const val =
      aggregation === 'count' || !yColumn
        ? b.rowCount
        : aggregation === 'avg'
        ? avg
        : b.sum;
    return {
      label: b.label,
      fullLabel: b.fullLabel,
      sortTime: b.sortTime,
      value: Number(val.toFixed(2)),
      average: Number(avg.toFixed(2)),
      count: b.rowCount,
    };
  });

  if (isDateAxis) {
    rawPoints.sort((a, b) => a.sortTime - b.sortTime);
  } else {
    rawPoints.sort((a, b) => b.value - a.value);
    if (rawPoints.length > 20) {
      rawPoints = rawPoints.slice(0, 20);
    }
  }

  const points: CustomChartPoint[] = rawPoints.map(
    ({ label, fullLabel, value, average, count }) => ({
      label,
      fullLabel,
      value,
      average,
      count,
    })
  );

  const total = points.reduce((s, p) => s + p.value, 0);
  const average = points.length > 0 ? total / points.length : 0;
  let peakLabel = '—';
  let peakValue = 0;
  for (const p of points) {
    if (p.value >= peakValue || peakLabel === '—') {
      peakValue = p.value;
      peakLabel = p.fullLabel;
    }
  }

  return {
    points,
    total,
    average,
    peakLabel,
    peakValue,
    groupCount: groups.size,
    isDateAxis,
  };
}

export interface ColumnHealthRow {
  name: string;
  type: SemanticColumnType;
  format?: MetricFormat;
  nonEmptyCount: number;
  missingCount: number;
  completenessPct: number;
  uniqueCount: number;
  uniquenessPct: number;
  min: number | null;
  mean: number | null;
  max: number | null;
  dateRangeLabel?: string;
  sampleValues: string[];
}

export function buildColumnHealthMatrix(
  dataset: ParsedDataset,
  profile: DatasetProfile
): ColumnHealthRow[] {
  const totalRows = Math.max(1, dataset.rowCount);

  return profile.columns.map((col: ColumnProfile) => {
    const missingCount = Math.max(0, dataset.rowCount - col.nonEmptyCount);
    const completenessPct = Number(
      ((col.nonEmptyCount / totalRows) * 100).toFixed(1)
    );
    const uniquenessPct =
      col.nonEmptyCount > 0
        ? Number(((col.uniqueCount / col.nonEmptyCount) * 100).toFixed(1))
        : 0;

    let dateRangeLabel: string | undefined;
    if (col.type === 'date') {
      const dates: Date[] = [];
      for (const r of dataset.rows) {
        const d = parseFlexibleDate(r[col.name]);
        if (d) dates.push(d);
      }
      if (dates.length > 0) {
        dates.sort((a, b) => a.getTime() - b.getTime());
        const fmt = (d: Date) =>
          d.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });
        dateRangeLabel = `${fmt(dates[0])} – ${fmt(dates[dates.length - 1])}`;
      }
    }

    return {
      name: col.name,
      type: col.type,
      format: col.format,
      nonEmptyCount: col.nonEmptyCount,
      missingCount,
      completenessPct,
      uniqueCount: col.uniqueCount,
      uniquenessPct,
      min: col.stats ? col.stats.min : null,
      mean: col.stats ? col.stats.avg : null,
      max: col.stats ? col.stats.max : null,
      dateRangeLabel,
      sampleValues: col.sampleValues,
    };
  });
}

// ============================================================================
// 2. Entities View: Segmented Directory & Leaderboard
// ============================================================================

export interface EntityLeaderboardItem {
  rank: number;
  entityName: string;
  secondaryLabel: string;
  totalValue: number;
  sharePercent: number;
  recordCount: number;
  avgValue: number;
  latestDateLabel: string;
  latestTimestamp: number;
  statusLabel: string;
}

export interface EntityLeaderboardResult {
  entityColumn: string;
  metricColumn: string;
  metricFormat: MetricFormat;
  isCountMode: boolean;
  items: EntityLeaderboardItem[];
  grandTotal: number;
  uniqueEntityCount: number;
  hasDateColumn: boolean;
  hasStatusColumn: boolean;
}

export function buildEntityLeaderboard(
  dataset: ParsedDataset,
  profile: DatasetProfile,
  config: DashboardConfig,
  overrideEntityColumn?: string
): EntityLeaderboardResult {
  const entityColumn =
    overrideEntityColumn && dataset.headers.includes(overrideEntityColumn)
      ? overrideEntityColumn
      : config.tableConfig.primaryEntityColumn ||
        profile.columns.find((c) => c.type === 'identifier')?.name ||
        dataset.headers[0] ||
        '';

  const secondaryColumn =
    config.tableConfig.secondaryEntityColumn &&
    config.tableConfig.secondaryEntityColumn !== entityColumn &&
    dataset.headers.includes(config.tableConfig.secondaryEntityColumn)
      ? config.tableConfig.secondaryEntityColumn
      : '';

  const metricColumn =
    config.kpis[0]?.column &&
    profile.columns.some(
      (c) => c.name === config.kpis[0].column && c.type === 'metric'
    )
      ? config.kpis[0].column
      : config.trendChart.primaryMetricColumn ||
        profile.columns.find((c) => c.type === 'metric')?.name ||
        '';

  const metricProfile = profile.columns.find((c) => c.name === metricColumn);
  const metricFormat: MetricFormat = metricProfile?.format ?? 'number';
  const isCountMode = !metricColumn;

  const dateColumn =
    config.tableConfig.dateColumn ||
    config.trendChart.dateColumn ||
    profile.columns.find((c) => c.type === 'date')?.name ||
    '';

  const badgeColumn =
    config.tableConfig.badgeColumn &&
    dataset.headers.includes(config.tableConfig.badgeColumn)
      ? config.tableConfig.badgeColumn
      : '';

  if (!entityColumn || dataset.rows.length === 0) {
    return {
      entityColumn,
      metricColumn,
      metricFormat,
      isCountMode,
      items: [],
      grandTotal: 0,
      uniqueEntityCount: 0,
      hasDateColumn: Boolean(dateColumn),
      hasStatusColumn: Boolean(badgeColumn),
    };
  }

  const groups = new Map<
    string,
    {
      entityName: string;
      secondaryLabel: string;
      totalValue: number;
      recordCount: number;
      latestTimestamp: number;
      latestDateLabel: string;
      statusCounts: Map<string, number>;
    }
  >();

  for (let i = 0; i < dataset.rows.length; i++) {
    const row = dataset.rows[i];
    const rawRow = dataset.rawRows?.[i] ?? {};
    const entityName =
      String(rawRow[entityColumn] ?? row[entityColumn] ?? '').trim() ||
      `Entry ${i + 1}`;
    const secondaryVal = secondaryColumn
      ? String(rawRow[secondaryColumn] ?? row[secondaryColumn] ?? '').trim()
      : '';

    const existing = groups.get(entityName) ?? {
      entityName,
      secondaryLabel: secondaryVal,
      totalValue: 0,
      recordCount: 0,
      latestTimestamp: 0,
      latestDateLabel: '',
      statusCounts: new Map<string, number>(),
    };

    if (!existing.secondaryLabel && secondaryVal) {
      existing.secondaryLabel = secondaryVal;
    }

    existing.recordCount += 1;

    if (!isCountMode) {
      const n = getNumeric(row[metricColumn]);
      if (n !== null) {
        existing.totalValue += n;
      }
    } else {
      existing.totalValue += 1;
    }

    if (dateColumn) {
      const parsedDate = parseFlexibleDate(row[dateColumn]);
      if (parsedDate) {
        const ts = parsedDate.getTime();
        if (ts >= existing.latestTimestamp) {
          existing.latestTimestamp = ts;
          existing.latestDateLabel = parsedDate.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });
        }
      }
    }

    if (badgeColumn) {
      const st = String(rawRow[badgeColumn] ?? row[badgeColumn] ?? '').trim();
      if (st) {
        existing.statusCounts.set(st, (existing.statusCounts.get(st) ?? 0) + 1);
      }
    }

    groups.set(entityName, existing);
  }

  const sorted = Array.from(groups.values()).sort(
    (a, b) => b.totalValue - a.totalValue || b.recordCount - a.recordCount
  );

  const grandTotal = sorted.reduce((acc, item) => acc + item.totalValue, 0);

  const items: EntityLeaderboardItem[] = sorted.map((g, idx) => {
    let topStatus = '';
    let topStatusCount = 0;
    for (const [status, cnt] of g.statusCounts.entries()) {
      if (cnt > topStatusCount) {
        topStatusCount = cnt;
        topStatus = status;
      }
    }

    const avgValue =
      g.recordCount > 0 ? g.totalValue / g.recordCount : 0;
    const sharePercent =
      grandTotal > 0 ? (g.totalValue / grandTotal) * 100 : 0;

    return {
      rank: idx + 1,
      entityName: g.entityName,
      secondaryLabel: g.secondaryLabel,
      totalValue: Number(g.totalValue.toFixed(2)),
      sharePercent: Number(sharePercent.toFixed(2)),
      recordCount: g.recordCount,
      avgValue: Number(avgValue.toFixed(2)),
      latestDateLabel: g.latestDateLabel || '—',
      latestTimestamp: g.latestTimestamp,
      statusLabel: topStatus,
    };
  });

  return {
    entityColumn,
    metricColumn,
    metricFormat,
    isCountMode,
    items,
    grandTotal,
    uniqueEntityCount: items.length,
    hasDateColumn: Boolean(dateColumn),
    hasStatusColumn: Boolean(badgeColumn),
  };
}

// ============================================================================
// 3. Metric Deep-Dive View: Cumulative Growth, Stacked Breakdown & Pareto 80/20
// ============================================================================

export interface CumulativePoint {
  label: string;
  fullLabel: string;
  periodValue: number;
  cumulativeValue: number;
  rowCount: number;
}

export function buildCumulativeGrowthSeries(params: {
  dataset: ParsedDataset;
  dateColumn: string;
  metricColumn: string;
  format: MetricFormat;
}): {
  points: CumulativePoint[];
  finalCumulative: number;
  peakPeriodLabel: string;
  peakPeriodValue: number;
  isChronological: boolean;
} {
  const { dataset, dateColumn, metricColumn, format } = params;
  if (!metricColumn || dataset.rows.length === 0) {
    return {
      points: [],
      finalCumulative: 0,
      peakPeriodLabel: '—',
      peakPeriodValue: 0,
      isChronological: false,
    };
  }

  const datedRows: Array<{ date: Date; row: Record<string, any> }> = [];
  if (dateColumn && dataset.headers.includes(dateColumn)) {
    for (const row of dataset.rows) {
      const d = parseFlexibleDate(row[dateColumn]);
      if (d) datedRows.push({ date: d, row });
    }
  }

  if (datedRows.length >= 2) {
    datedRows.sort((a, b) => a.date.getTime() - b.date.getTime());
    const buckets = new Map<
      string,
      {
        date: Date;
        sum: number;
        count: number;
        rowCount: number;
      }
    >();

    for (const { date, row } of datedRows) {
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(date.getDate()).padStart(2, '0')}`;
      const existing = buckets.get(key) ?? {
        date,
        sum: 0,
        count: 0,
        rowCount: 0,
      };
      const n = getNumeric(row[metricColumn]);
      if (n !== null) {
        existing.sum += n;
        existing.count += 1;
      }
      existing.rowCount += 1;
      buckets.set(key, existing);
    }

    const sortedBuckets = Array.from(buckets.entries()).sort(([a], [b]) =>
      a.localeCompare(b)
    );

    let running = 0;
    let peakPeriodLabel = '—';
    let peakPeriodValue = 0;
    const points: CumulativePoint[] = sortedBuckets.map(([, b], idx) => {
      const periodValue =
        format === 'percent' && b.count > 0 ? b.sum / b.count : b.sum;
      if (format === 'percent') {
        // Running average for percent metrics so curve stays meaningful
        running =
          idx === 0
            ? periodValue
            : (running * idx + periodValue) / (idx + 1);
      } else {
        running += periodValue;
      }

      const fullLabel = b.date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      if (periodValue >= peakPeriodValue || peakPeriodLabel === '—') {
        peakPeriodValue = periodValue;
        peakPeriodLabel = fullLabel;
      }

      return {
        label: b.date.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        }),
        fullLabel,
        periodValue: Number(periodValue.toFixed(2)),
        cumulativeValue: Number(running.toFixed(2)),
        rowCount: b.rowCount,
      };
    });

    return {
      points,
      finalCumulative:
        points.length > 0 ? points[points.length - 1].cumulativeValue : 0,
      peakPeriodLabel,
      peakPeriodValue,
      isChronological: true,
    };
  }

  // Fallback: cumulative progression across sequential rows
  let running = 0;
  let peakPeriodLabel = '—';
  let peakPeriodValue = 0;
  const points: CumulativePoint[] = dataset.rows.map((row, idx) => {
    const val = getNumeric(row[metricColumn]) ?? 0;
    if (format === 'percent') {
      running = idx === 0 ? val : (running * idx + val) / (idx + 1);
    } else {
      running += val;
    }
    const label = `#${idx + 1}`;
    if (val >= peakPeriodValue || peakPeriodLabel === '—') {
      peakPeriodValue = val;
      peakPeriodLabel = `Record ${label}`;
    }
    return {
      label,
      fullLabel: `Record ${label}`,
      periodValue: Number(val.toFixed(2)),
      cumulativeValue: Number(running.toFixed(2)),
      rowCount: 1,
    };
  });

  return {
    points,
    finalCumulative:
      points.length > 0 ? points[points.length - 1].cumulativeValue : 0,
    peakPeriodLabel,
    peakPeriodValue,
    isChronological: false,
  };
}

export interface StackedCategoryResult {
  points: Array<Record<string, string | number>>;
  stackKeys: string[];
  grandTotal: number;
}

export function buildStackedCategoryContribution(params: {
  dataset: ParsedDataset;
  categoryColumn: string;
  stackByColumn: string;
  metricColumn: string;
  format: MetricFormat;
}): StackedCategoryResult {
  const { dataset, categoryColumn, stackByColumn, metricColumn, format } =
    params;

  if (!categoryColumn || !metricColumn || dataset.rows.length === 0) {
    return { points: [], stackKeys: [], grandTotal: 0 };
  }

  const stackTotals = new Map<string, number>();
  const matrix = new Map<string, Map<string, { sum: number; count: number }>>();
  const catTotals = new Map<string, { sum: number; count: number }>();

  for (const row of dataset.rows) {
    const cat = String(row[categoryColumn] ?? '').trim() || 'Uncategorized';
    const stackVal = stackByColumn
      ? String(row[stackByColumn] ?? '').trim() || 'Unspecified'
      : metricColumn;
    const num = getNumeric(row[metricColumn]) ?? 0;

    stackTotals.set(stackVal, (stackTotals.get(stackVal) ?? 0) + num);

    const catEntry = catTotals.get(cat) ?? { sum: 0, count: 0 };
    catEntry.sum += num;
    catEntry.count += 1;
    catTotals.set(cat, catEntry);

    if (!matrix.has(cat)) {
      matrix.set(cat, new Map());
    }
    const inner = matrix.get(cat)!;
    const innerEntry = inner.get(stackVal) ?? { sum: 0, count: 0 };
    innerEntry.sum += num;
    innerEntry.count += 1;
    inner.set(stackVal, innerEntry);
  }

  const sortedStacks = Array.from(stackTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k);

  const stackKeys = stackByColumn ? sortedStacks.slice(0, 5) : [metricColumn];

  const sortedCategories = Array.from(catTotals.entries())
    .sort((a, b) => b[1].sum - a[1].sum)
    .slice(0, 8);

  const points: Array<Record<string, string | number>> = sortedCategories.map(
    ([category, totalObj]) => {
      const inner = matrix.get(category)!;
      const point: Record<string, string | number> = {
        category,
        total:
          format === 'percent' && totalObj.count > 0
            ? Number((totalObj.sum / totalObj.count).toFixed(2))
            : Number(totalObj.sum.toFixed(2)),
      };
      for (const sKey of stackKeys) {
        const entry = inner.get(sKey);
        const val = entry
          ? format === 'percent' && entry.count > 0
            ? entry.sum / entry.count
            : entry.sum
          : 0;
        point[sKey] = Number(val.toFixed(2));
      }
      return point;
    }
  );

  const grandTotal = Array.from(catTotals.values()).reduce(
    (acc, v) => acc + v.sum,
    0
  );

  return { points, stackKeys, grandTotal };
}

export interface ParetoSummary {
  basis: 'entities' | 'records';
  basisLabel: string;
  totalItems: number;
  top20Count: number;
  top20Value: number;
  top20SharePct: number;
  itemsFor80Share: number;
  pctItemsFor80Share: number;
  grandTotal: number;
  topContributors: Array<{
    name: string;
    value: number;
    sharePct: number;
    cumulativePct: number;
  }>;
}

export function computeParetoConcentration(params: {
  dataset: ParsedDataset;
  entityColumn: string;
  metricColumn: string;
}): ParetoSummary | null {
  const { dataset, entityColumn, metricColumn } = params;
  if (!metricColumn || dataset.rows.length === 0) return null;

  // Group by entity if entities repeat meaningfully; otherwise compute across individual records
  const grouped = new Map<string, number>();
  let totalValidRows = 0;

  for (let i = 0; i < dataset.rows.length; i++) {
    const row = dataset.rows[i];
    const num = getNumeric(row[metricColumn]);
    if (num === null) continue;
    totalValidRows += 1;

    const entityName = entityColumn
      ? String(dataset.rawRows?.[i]?.[entityColumn] ?? row[entityColumn] ?? '').trim() ||
        `Row ${i + 1}`
      : `Row ${i + 1}`;
    grouped.set(entityName, (grouped.get(entityName) ?? 0) + Math.max(0, num));
  }

  if (totalValidRows === 0) return null;

  const useEntities =
    Boolean(entityColumn) &&
    grouped.size >= 3 &&
    grouped.size < totalValidRows;

  const entries: Array<{ name: string; value: number }> = useEntities
    ? Array.from(grouped.entries()).map(([name, value]) => ({ name, value }))
    : dataset.rows
        .map((row, idx) => {
          const num = getNumeric(row[metricColumn]);
          if (num === null) return null;
          const label = entityColumn
            ? String(
                dataset.rawRows?.[idx]?.[entityColumn] ??
                  row[entityColumn] ??
                  `Row ${idx + 1}`
              ).trim()
            : `Row ${idx + 1}`;
          return { name: label, value: Math.max(0, num) };
        })
        .filter((x): x is { name: string; value: number } => x !== null);

  entries.sort((a, b) => b.value - a.value);
  const grandTotal = entries.reduce((s, e) => s + e.value, 0);
  if (grandTotal <= 0 || entries.length === 0) return null;

  const totalItems = entries.length;
  const top20Count = Math.max(1, Math.ceil(totalItems * 0.2));
  const top20Value = entries
    .slice(0, top20Count)
    .reduce((s, e) => s + e.value, 0);
  const top20SharePct = Number(((top20Value / grandTotal) * 100).toFixed(1));

  let running = 0;
  let itemsFor80Share = totalItems;
  let reached80 = false;
  const topContributors = entries.map((e, idx) => {
    running += e.value;
    const sharePct = (e.value / grandTotal) * 100;
    const cumulativePct = (running / grandTotal) * 100;
    if (!reached80 && cumulativePct >= 80) {
      itemsFor80Share = idx + 1;
      reached80 = true;
    }
    return {
      name: e.name,
      value: e.value,
      sharePct: Number(sharePct.toFixed(1)),
      cumulativePct: Number(cumulativePct.toFixed(1)),
    };
  });

  const pctItemsFor80Share = Number(
    ((itemsFor80Share / totalItems) * 100).toFixed(1)
  );

  return {
    basis: useEntities ? 'entities' : 'records',
    basisLabel: useEntities ? entityColumn : 'records',
    totalItems,
    top20Count,
    top20Value,
    top20SharePct,
    itemsFor80Share,
    pctItemsFor80Share,
    grandTotal,
    topContributors: topContributors.slice(0, 6),
  };
}
