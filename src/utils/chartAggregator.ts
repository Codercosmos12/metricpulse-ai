import { MetricFormat } from './columnProfiler';

export type ChartTimeframe = '7D' | '30D' | '12M' | 'ALL';

export interface TrendPoint {
  key: string;
  label: string;
  fullLabel: string;
  primaryValue: number;
  secondaryValue: number;
  rowCount: number;
}

export interface MetricSummaryStats {
  rangeTotal: number;
  rangeAverage: number;
  endVsStartPercentChange: number;
  pointCount: number;
}

export interface BuiltTrendSeries {
  points: TrendPoint[];
  primaryStats: MetricSummaryStats;
  secondaryStats: MetricSummaryStats;
  anchorDateLabel: string;
  granularity: 'day' | 'month';
}

export interface TopEntityBarPoint {
  name: string;
  secondaryLabel: string;
  primaryValue: number;
  secondaryValue: number;
}

export interface CategoryBreakdownItem {
  category: string;
  total: number;
  percentage: number;
  count: number;
  isOther?: boolean;
  groupedCategories?: string[];
}

export interface CategoryBreakdownResult {
  items: CategoryBreakdownItem[];
  grandTotal: number;
  totalRecords: number;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const FULL_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Safely parses common date formats (YYYY-MM-DD, MM/DD/YYYY, MMM DD, YYYY, ISO timestamps)
 * into a local midnight Date object to avoid UTC timezone off-by-one shifts.
 */
export function parseFlexibleDate(raw: unknown): Date | null {
  if (raw instanceof Date && Number.isFinite(raw.getTime())) {
    return new Date(raw.getFullYear(), raw.getMonth(), raw.getDate());
  }
  const str = String(raw ?? '').trim();
  if (!str) return null;

  // 1. YYYY-MM-DD or YYYY/MM/DD (with optional time)
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day);
      if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
        return d;
      }
    }
  }

  // 2. MM/DD/YYYY or M/D/YYYY or MM-DD-YYYY
  const usMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:\s.*)?$/);
  if (usMatch) {
    const month = Number(usMatch[1]);
    const day = Number(usMatch[2]);
    let year = Number(usMatch[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day);
      if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
        return d;
      }
    }
  }

  // 3. Fallback native Date.parse (handles "MMM DD, YYYY", RFC dates, etc.)
  const ms = Date.parse(str);
  if (Number.isFinite(ms)) {
    const parsed = new Date(ms);
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }

  return null;
}

function toDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toMonthKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatDayShort(d: Date): string {
  return `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
}

function formatDayFull(d: Date): string {
  return `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function formatMonthShort(d: Date, showYear: boolean): string {
  return showYear
    ? `${MONTH_NAMES[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}`
    : MONTH_NAMES[d.getMonth()];
}

function formatMonthFull(d: Date): string {
  return `${FULL_MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

function computeSummaryStats(values: number[]): MetricSummaryStats {
  if (values.length === 0) {
    return {
      rangeTotal: 0,
      rangeAverage: 0,
      endVsStartPercentChange: 0,
      pointCount: 0,
    };
  }

  const rangeTotal = values.reduce((sum, v) => sum + v, 0);
  const rangeAverage = rangeTotal / values.length;
  const first = values[0];
  const last = values[values.length - 1];

  let endVsStartPercentChange = 0;
  if (values.length >= 2 && first !== 0) {
    endVsStartPercentChange = ((last - first) / Math.abs(first)) * 100;
  }

  return {
    rangeTotal,
    rangeAverage,
    endVsStartPercentChange,
    pointCount: values.length,
  };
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

export interface BuildTrendSeriesParams {
  rows: Record<string, any>[];
  dateColumn: string;
  primaryMetricColumn: string;
  secondaryMetricColumn?: string;
  timeframe: ChartTimeframe;
  primaryFormat?: MetricFormat;
  secondaryFormat?: MetricFormat;
}

/**
 * Pure TypeScript time-series aggregator that anchors 7D / 30D / 12M relative
 * to the latest date in the dataset, groups by day (or month for 12M),
 * and computes exact summary statistics.
 */
export function buildTrendSeries({
  rows,
  dateColumn,
  primaryMetricColumn,
  secondaryMetricColumn = '',
  timeframe,
  primaryFormat = 'number',
  secondaryFormat = 'number',
}: BuildTrendSeriesParams): BuiltTrendSeries {
  if (!dateColumn || !primaryMetricColumn || rows.length === 0) {
    return {
      points: [],
      primaryStats: computeSummaryStats([]),
      secondaryStats: computeSummaryStats([]),
      anchorDateLabel: '',
      granularity: timeframe === '12M' ? 'month' : 'day',
    };
  }

  // Parse and pair each row with its valid Date
  const datedRows: Array<{ date: Date; row: Record<string, any> }> = [];
  for (const row of rows) {
    const parsed = parseFlexibleDate(row[dateColumn]);
    if (parsed) {
      datedRows.push({ date: parsed, row });
    }
  }

  if (datedRows.length === 0) {
    return {
      points: [],
      primaryStats: computeSummaryStats([]),
      secondaryStats: computeSummaryStats([]),
      anchorDateLabel: '',
      granularity: timeframe === '12M' ? 'month' : 'day',
    };
  }

  datedRows.sort((a, b) => a.date.getTime() - b.date.getTime());
  const latestDate = datedRows[datedRows.length - 1].date;

  // Determine timeframe cutoff anchored to latestDate in dataset
  let cutoffDate: Date | null = null;
  if (timeframe === '7D') {
    cutoffDate = new Date(
      latestDate.getFullYear(),
      latestDate.getMonth(),
      latestDate.getDate() - 6
    );
  } else if (timeframe === '30D') {
    cutoffDate = new Date(
      latestDate.getFullYear(),
      latestDate.getMonth(),
      latestDate.getDate() - 29
    );
  } else if (timeframe === '12M') {
    cutoffDate = new Date(
      latestDate.getFullYear(),
      latestDate.getMonth() - 11,
      1
    );
  }

  const filteredRows = cutoffDate
    ? datedRows.filter((item) => item.date.getTime() >= cutoffDate.getTime())
    : datedRows;

  // Group by month for 12M (or if ALL spans multiple years/many unique days > 60)
  const useMonthly = timeframe === '12M';
  const distinctYears = new Set(
    filteredRows.map((item) => item.date.getFullYear())
  );
  const showYearInMonth = distinctYears.size > 1;

  const buckets = new Map<
    string,
    {
      date: Date;
      primarySum: number;
      primaryCount: number;
      secondarySum: number;
      secondaryCount: number;
      rowCount: number;
    }
  >();

  for (const { date, row } of filteredRows) {
    const key = useMonthly ? toMonthKey(date) : toDayKey(date);
    const bucketDate = useMonthly
      ? new Date(date.getFullYear(), date.getMonth(), 1)
      : date;

    const existing = buckets.get(key) ?? {
      date: bucketDate,
      primarySum: 0,
      primaryCount: 0,
      secondarySum: 0,
      secondaryCount: 0,
      rowCount: 0,
    };

    const pVal = getNumeric(row[primaryMetricColumn]);
    if (pVal !== null) {
      existing.primarySum += pVal;
      existing.primaryCount += 1;
    }

    if (secondaryMetricColumn) {
      const sVal = getNumeric(row[secondaryMetricColumn]);
      if (sVal !== null) {
        existing.secondarySum += sVal;
        existing.secondaryCount += 1;
      }
    }

    existing.rowCount += 1;
    buckets.set(key, existing);
  }

  const sortedBuckets = Array.from(buckets.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  );

  const points: TrendPoint[] = sortedBuckets.map(([key, bucket]) => {
    const primaryValue =
      primaryFormat === 'percent' && bucket.primaryCount > 0
        ? bucket.primarySum / bucket.primaryCount
        : bucket.primarySum;

    const secondaryValue =
      secondaryMetricColumn && bucket.secondaryCount > 0
        ? secondaryFormat === 'percent'
          ? bucket.secondarySum / bucket.secondaryCount
          : bucket.secondarySum
        : 0;

    return {
      key,
      label: useMonthly
        ? formatMonthShort(bucket.date, showYearInMonth)
        : formatDayShort(bucket.date),
      fullLabel: useMonthly
        ? formatMonthFull(bucket.date)
        : formatDayFull(bucket.date),
      primaryValue: Number(primaryValue.toFixed(2)),
      secondaryValue: Number(secondaryValue.toFixed(2)),
      rowCount: bucket.rowCount,
    };
  });

  // Compute summary stats over raw filtered values for percent averages vs bucket totals
  const primaryRawValues = filteredRows
    .map((item) => getNumeric(item.row[primaryMetricColumn]))
    .filter((v): v is number => v !== null);
  const secondaryRawValues = secondaryMetricColumn
    ? filteredRows
        .map((item) => getNumeric(item.row[secondaryMetricColumn]))
        .filter((v): v is number => v !== null)
    : [];

  const primaryBucketStats = computeSummaryStats(
    points.map((p) => p.primaryValue)
  );
  const secondaryBucketStats = computeSummaryStats(
    points.map((p) => p.secondaryValue)
  );

  // For percent metrics, rangeAverage should reflect the true average across rows in range
  if (primaryFormat === 'percent' && primaryRawValues.length > 0) {
    const avg =
      primaryRawValues.reduce((s, n) => s + n, 0) / primaryRawValues.length;
    primaryBucketStats.rangeTotal = avg;
    primaryBucketStats.rangeAverage = avg;
  }
  if (secondaryFormat === 'percent' && secondaryRawValues.length > 0) {
    const avg =
      secondaryRawValues.reduce((s, n) => s + n, 0) / secondaryRawValues.length;
    secondaryBucketStats.rangeTotal = avg;
    secondaryBucketStats.rangeAverage = avg;
  }

  return {
    points,
    primaryStats: primaryBucketStats,
    secondaryStats: secondaryBucketStats,
    anchorDateLabel: formatDayFull(latestDate),
    granularity: useMonthly ? 'month' : 'day',
  };
}

/**
 * Fallback bar-chart builder when a CSV dataset contains no date column.
 * Returns top 10 entities sorted descending by the active metric.
 */
export function buildTopEntitiesSeries(params: {
  rows: Record<string, any>[];
  labelColumn: string;
  secondaryLabelColumn?: string;
  primaryMetricColumn: string;
  secondaryMetricColumn?: string;
  sortBy: 'primary' | 'secondary';
  limit?: number;
}): {
  points: TopEntityBarPoint[];
  stats: MetricSummaryStats;
} {
  const {
    rows,
    labelColumn,
    secondaryLabelColumn = '',
    primaryMetricColumn,
    secondaryMetricColumn = '',
    sortBy,
    limit = 10,
  } = params;

  const mapped: TopEntityBarPoint[] = rows.map((row, idx) => {
    const rawLabel = labelColumn ? String(row[labelColumn] ?? '').trim() : '';
    const secLabel = secondaryLabelColumn
      ? String(row[secondaryLabelColumn] ?? '').trim()
      : '';
    const pVal = getNumeric(row[primaryMetricColumn]) ?? 0;
    const sVal = secondaryMetricColumn
      ? getNumeric(row[secondaryMetricColumn]) ?? 0
      : 0;

    return {
      name: rawLabel || `Row ${idx + 1}`,
      secondaryLabel: secLabel,
      primaryValue: pVal,
      secondaryValue: sVal,
    };
  });

  const sorted = [...mapped].sort((a, b) =>
    sortBy === 'secondary'
      ? b.secondaryValue - a.secondaryValue
      : b.primaryValue - a.primaryValue
  );

  const top = sorted.slice(0, limit);
  const values = top.map((t) =>
    sortBy === 'secondary' ? t.secondaryValue : t.primaryValue
  );

  return {
    points: top,
    stats: computeSummaryStats(values),
  };
}

export interface BuildCategoryBreakdownParams {
  rows: Record<string, any>[];
  categoryColumn: string;
  metricColumn: string;
  aggregation: 'sum' | 'count';
}

/**
 * Pure TypeScript category aggregator: groups rows by categoryColumn (handling blanks
 * as "Uncategorized"), computes exact totals & percentage share, sorts descending,
 * keeps top 6 categories, and rolls any remaining categories into "Other".
 */
export function buildCategoryBreakdown({
  rows,
  categoryColumn,
  metricColumn,
  aggregation,
}: BuildCategoryBreakdownParams): CategoryBreakdownResult {
  if (!categoryColumn || rows.length === 0) {
    return {
      items: [],
      grandTotal: 0,
      totalRecords: rows.length,
    };
  }

  const groups = new Map<string, { total: number; count: number }>();

  for (const row of rows) {
    const rawCat = String(row[categoryColumn] ?? '').trim();
    const category = rawCat || 'Uncategorized';

    const existing = groups.get(category) ?? { total: 0, count: 0 };
    existing.count += 1;

    if (aggregation === 'sum' && metricColumn) {
      const num = getNumeric(row[metricColumn]);
      if (num !== null) {
        existing.total += num;
      }
    } else {
      existing.total += 1;
    }

    groups.set(category, existing);
  }

  const allSorted = Array.from(groups.entries())
    .map(([category, data]) => ({
      category,
      total: data.total,
      count: data.count,
    }))
    .sort((a, b) => b.total - a.total);

  const grandTotal = allSorted.reduce((sum, item) => sum + item.total, 0);

  const topSix: CategoryBreakdownItem[] = allSorted.slice(0, 6).map((item) => ({
    category: item.category,
    total: item.total,
    count: item.count,
    percentage: grandTotal > 0 ? (item.total / grandTotal) * 100 : 0,
  }));

  const remainder = allSorted.slice(6);
  if (remainder.length > 0) {
    const otherTotal = remainder.reduce((sum, item) => sum + item.total, 0);
    const otherCount = remainder.reduce((sum, item) => sum + item.count, 0);
    topSix.push({
      category: 'Other',
      total: otherTotal,
      count: otherCount,
      percentage: grandTotal > 0 ? (otherTotal / grandTotal) * 100 : 0,
      isOther: true,
      groupedCategories: remainder.map((r) => r.category),
    });
  }

  return {
    items: topSix,
    grandTotal,
    totalRecords: rows.length,
  };
}
