import { DatasetProfile, MetricFormat } from './columnProfiler';
import { ParsedDataset, parseCellValue } from './csvParser';
import { parseFlexibleDate } from './chartAggregator';
import {
  DEFAULT_WORKSPACE_PREFERENCES,
  WorkspacePreferences,
  formatMetricValue,
} from './formatters';

export type FilterOperator =
  | 'equals'
  | 'contains'
  | 'gt'
  | 'lt'
  | 'gte'
  | 'lte'
  | 'not_equals';

export interface QueryFilterRule {
  column: string;
  operator: FilterOperator;
  value: string | number;
}

export type QueryAggregation =
  | 'sum'
  | 'avg'
  | 'count'
  | 'max'
  | 'min'
  | 'none';

export interface MetricCalculationPlan {
  aggregation: QueryAggregation;
  targetColumn: string;
  groupByColumn: string;
  sortOrder: 'desc' | 'asc';
}

export interface DashboardQueryPlan {
  intentType: 'filter_dashboard' | 'answer_question' | 'both';
  filters: QueryFilterRule[];
  metricCalculation: MetricCalculationPlan;
  explanationTemplate: string;
}

export interface GroupedRankItem {
  group: string;
  value: number;
  formattedValue: string;
  count: number;
}

export interface ComputedQueryAnswer {
  label: string;
  formattedValue: string;
  numericValue: number;
  metricFormat?: MetricFormat;
  groupWinnerName?: string;
  detailText: string;
  groupedRanking?: GroupedRankItem[];
}

export interface QueryExecutionResult {
  filteredRows: Record<string, any>[];
  filteredRawRows: Record<string, string>[];
  filteredIndices: number[];
  matchingCount: number;
  computedAnswer: ComputedQueryAnswer | null;
}

function toComparableNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = parseCellValue(val);
    if (parsed.isNumeric && typeof parsed.value === 'number') {
      return parsed.value;
    }
  }
  return null;
}

export function formatValueByFormat(
  value: number,
  format: MetricFormat | undefined,
  prefs: WorkspacePreferences = DEFAULT_WORKSPACE_PREFERENCES
): string {
  return formatMetricValue(
    value,
    format,
    prefs.currencySymbol,
    prefs.compactNumbers,
    { allowDecimals: true, exchangeRates: prefs.exchangeRates }
  );
}

function evaluateFilterRule(
  row: Record<string, any>,
  rawRow: Record<string, string>,
  rule: QueryFilterRule,
  profile: DatasetProfile
): boolean {
  const colProfile = profile.columns.find((c) => c.name === rule.column);
  if (!colProfile) return true;

  const cellVal = row[rule.column];
  const rawCell = String(rawRow[rule.column] ?? cellVal ?? '').trim();
  const filterStr = String(rule.value ?? '').trim();

  // Numeric comparison when column is metric or operator is relational
  if (
    colProfile.type === 'metric' ||
    rule.operator === 'gt' ||
    rule.operator === 'lt' ||
    rule.operator === 'gte' ||
    rule.operator === 'lte'
  ) {
    // Handle date comparison if column is a date
    if (colProfile.type === 'date') {
      const cellDate = parseFlexibleDate(cellVal ?? rawCell)?.getTime();
      const targetDate = parseFlexibleDate(filterStr)?.getTime();
      if (cellDate !== undefined && targetDate !== undefined) {
        switch (rule.operator) {
          case 'equals':
            return cellDate === targetDate;
          case 'not_equals':
            return cellDate !== targetDate;
          case 'gt':
            return cellDate > targetDate;
          case 'gte':
            return cellDate >= targetDate;
          case 'lt':
            return cellDate < targetDate;
          case 'lte':
            return cellDate <= targetDate;
          case 'contains':
            return rawCell.toLowerCase().includes(filterStr.toLowerCase());
        }
      }
    }

    const cellNum = toComparableNumber(cellVal ?? rawCell);
    const targetNum = toComparableNumber(rule.value);

    if (cellNum !== null && targetNum !== null) {
      switch (rule.operator) {
        case 'equals':
          return Math.abs(cellNum - targetNum) < 1e-9;
        case 'not_equals':
          return Math.abs(cellNum - targetNum) >= 1e-9;
        case 'gt':
          return cellNum > targetNum;
        case 'gte':
          return cellNum >= targetNum;
        case 'lt':
          return cellNum < targetNum;
        case 'lte':
          return cellNum <= targetNum;
        case 'contains':
          return rawCell.toLowerCase().includes(filterStr.toLowerCase());
      }
    }
  }

  // String comparison (case-insensitive)
  const cellLower = rawCell.toLowerCase();
  const targetLower = filterStr.toLowerCase();

  switch (rule.operator) {
    case 'equals':
      return cellLower === targetLower;
    case 'not_equals':
      return cellLower !== targetLower;
    case 'contains':
      return cellLower.includes(targetLower);
    case 'gt':
      return cellLower > targetLower;
    case 'gte':
      return cellLower >= targetLower;
    case 'lt':
      return cellLower < targetLower;
    case 'lte':
      return cellLower <= targetLower;
    default:
      return true;
  }
}

function aggregateNumbers(
  nums: number[],
  aggregation: QueryAggregation,
  rowCount: number
): number {
  if (aggregation === 'count') return rowCount;
  if (nums.length === 0) return 0;

  switch (aggregation) {
    case 'sum':
      return nums.reduce((acc, n) => acc + n, 0);
    case 'avg':
      return nums.reduce((acc, n) => acc + n, 0) / nums.length;
    case 'max':
      return Math.max(...nums);
    case 'min':
      return Math.min(...nums);
    default:
      return 0;
  }
}

/**
 * Pure TypeScript deterministic execution engine.
 * Evaluates structured filters and executes exact grouping, sorting, and aggregations.
 */
export function executeQueryPlan(
  dataset: ParsedDataset,
  profile: DatasetProfile,
  plan: DashboardQueryPlan,
  prefs: WorkspacePreferences = DEFAULT_WORKSPACE_PREFERENCES
): QueryExecutionResult {
  const filteredRows: Record<string, any>[] = [];
  const filteredRawRows: Record<string, string>[] = [];
  const filteredIndices: number[] = [];

  for (let i = 0; i < dataset.rows.length; i++) {
    const row = dataset.rows[i];
    const rawRow = dataset.rawRows?.[i] ?? {};

    const matchesAll = plan.filters.every((rule) =>
      evaluateFilterRule(row, rawRow, rule, profile)
    );

    if (matchesAll) {
      filteredRows.push(row);
      filteredRawRows.push(rawRow);
      filteredIndices.push(i);
    }
  }

  const matchingCount = filteredRows.length;
  const { aggregation, targetColumn, groupByColumn, sortOrder } =
    plan.metricCalculation;

  let computedAnswer: ComputedQueryAnswer | null = null;

  if (aggregation !== 'none' || groupByColumn) {
    const effectiveAgg: QueryAggregation =
      aggregation === 'none' ? 'sum' : aggregation;
    const targetColProfile = profile.columns.find(
      (c) => c.name === targetColumn
    );
    const effectiveFormat: MetricFormat =
      effectiveAgg === 'count' || !targetColProfile
        ? 'number'
        : targetColProfile.format ?? 'number';

    if (groupByColumn && profile.columns.some((c) => c.name === groupByColumn)) {
      const groups = new Map<string, { nums: number[]; count: number }>();

      for (const row of filteredRows) {
        const key = String(row[groupByColumn] ?? '').trim() || 'Uncategorized';
        const bucket = groups.get(key) ?? { nums: [], count: 0 };
        bucket.count += 1;
        if (targetColumn) {
          const n = toComparableNumber(row[targetColumn]);
          if (n !== null) bucket.nums.push(n);
        }
        groups.set(key, bucket);
      }

      const ranked: GroupedRankItem[] = Array.from(groups.entries())
        .map(([group, bucket]) => {
          const val = aggregateNumbers(bucket.nums, effectiveAgg, bucket.count);
          return {
            group,
            value: val,
            formattedValue: formatValueByFormat(val, effectiveFormat, prefs),
            count: bucket.count,
          };
        })
        .sort((a, b) =>
          sortOrder === 'asc' ? a.value - b.value : b.value - a.value
        );

      if (ranked.length > 0) {
        const winner = ranked[0];
        const aggLabel =
          effectiveAgg === 'count'
            ? 'count'
            : `${effectiveAgg} of ${targetColumn}`;
        computedAnswer = {
          label: `${sortOrder === 'asc' ? 'Lowest' : 'Top'} ${groupByColumn} (${aggLabel})`,
          formattedValue: `${winner.group} · ${winner.formattedValue}`,
          numericValue: winner.value,
          metricFormat: effectiveFormat,
          groupWinnerName: winner.group,
          detailText: `${winner.count.toLocaleString()} matching ${
            winner.count === 1 ? 'record' : 'records'
          } across ${ranked.length} ${groupByColumn} groups`,
          groupedRanking: ranked.slice(0, 5),
        };
      }
    } else if (effectiveAgg === 'count') {
      computedAnswer = {
        label: 'Matching Records',
        formattedValue: matchingCount.toLocaleString(),
        numericValue: matchingCount,
        metricFormat: 'number',
        detailText: `${matchingCount.toLocaleString()} of ${dataset.rowCount.toLocaleString()} total rows`,
      };
    } else if (targetColumn && targetColProfile) {
      const nums = filteredRows
        .map((r) => toComparableNumber(r[targetColumn]))
        .filter((n): n is number => n !== null);

      const val = aggregateNumbers(nums, effectiveAgg, matchingCount);
      const aggTitleMap: Record<QueryAggregation, string> = {
        sum: `Total ${targetColumn}`,
        avg: `Average ${targetColumn}`,
        max: `Maximum ${targetColumn}`,
        min: `Minimum ${targetColumn}`,
        count: `Count of ${targetColumn}`,
        none: targetColumn,
      };

      computedAnswer = {
        label: aggTitleMap[effectiveAgg],
        formattedValue: formatValueByFormat(val, effectiveFormat, prefs),
        numericValue: val,
        metricFormat: effectiveFormat,
        detailText: `Computed across ${matchingCount.toLocaleString()} matching ${
          matchingCount === 1 ? 'record' : 'records'
        }`,
      };
    }
  }

  return {
    filteredRows,
    filteredRawRows,
    filteredIndices,
    matchingCount,
    computedAnswer,
  };
}

/**
 * Pure TypeScript fallback generator for dataset metadata, schema, and
 * conversational questions so queries like "what is the name of the dataset
 * selected right now?" or "what columns are in this file?" return accurate
 * dataset details rather than defaulting to a sum aggregation.
 */
export function buildMetadataFallbackResponse(
  question: string,
  profile: DatasetProfile,
  prefs: WorkspacePreferences = DEFAULT_WORKSPACE_PREFERENCES
): { handled: boolean; explanation: string } {
  const qLower = question.trim().toLowerCase();
  const asksDatasetName =
    /\b(name of (?:the |this )?dataset|which dataset|what dataset|active dataset|current dataset|selected right now|dataset name|file name|filename|what file)\b/i.test(
      qLower
    );
  const asksColumns =
    /\b(columns?|fields?|headers?|schema|structure|what is in this file|what's in this file|attributes)\b/i.test(
      qLower
    );
  const isConversational =
    /\b(are you (?:a )?(?:real )?ai|who are you|what are you|what can you do|help|hello|hi|hey|tell me about (?:this|the) (?:dataset|data|file)|describe (?:this|the) (?:dataset|data|file)|overview of (?:this|the) (?:dataset|data))\b/i.test(
      qLower
    );

  if (!asksDatasetName && !asksColumns && !isConversational) {
    return { handled: false, explanation: '' };
  }

  const colSummary = profile.columns
    .map((c) => `${c.name} (${c.type})`)
    .join(', ');
  const metricCols = profile.columns.filter((c) => c.type === 'metric');
  const categoryCols = profile.columns.filter((c) => c.type === 'category');
  const primaryMetric =
    metricCols.find((m) => m.format === 'currency') ?? metricCols[0];

  const sentences: string[] = [];

  if (asksDatasetName) {
    sentences.push(
      `The currently selected dataset is "${profile.datasetName}", which contains ${profile.rowCount.toLocaleString()} records across ${profile.columns.length} columns.`
    );
  } else if (isConversational) {
    sentences.push(
      `Yes — I am the MetricPulse AI assistant, and I am currently analyzing the "${profile.datasetName}" dataset (${profile.rowCount.toLocaleString()} rows and ${profile.columns.length} columns) with ${prefs.currencySymbol} set as the active display currency.`
    );
  } else {
    sentences.push(
      `The "${profile.datasetName}" dataset contains ${profile.rowCount.toLocaleString()} rows structured across ${profile.columns.length} columns.`
    );
  }

  sentences.push(`Available columns: ${colSummary}.`);

  if (primaryMetric?.stats) {
    const formattedSum = formatValueByFormat(
      primaryMetric.stats.sum,
      primaryMetric.format,
      prefs
    );
    const formattedAvg = formatValueByFormat(
      primaryMetric.stats.avg,
      primaryMetric.format,
      prefs
    );
    sentences.push(
      `Its primary metric, ${primaryMetric.name}, totals ${formattedSum} with an average of ${formattedAvg} per record.`
    );
  } else if (categoryCols.length > 0) {
    sentences.push(
      `Key segmentation columns include ${categoryCols
        .map((c) => `${c.name} (${c.uniqueCount} unique values)`)
        .join(', ')}.`
    );
  }

  if (isConversational || asksDatasetName) {
    sentences.push(
      `You can ask me to filter rows, rank top categories, or compute totals, averages, minimums, and maximums across any of these columns.`
    );
  }

  return {
    handled: true,
    explanation: sentences.join(' '),
  };
}

