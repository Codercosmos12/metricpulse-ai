import { ParsedDataset } from './csvParser';

export type SemanticColumnType = 'date' | 'metric' | 'category' | 'identifier';
export type MetricFormat = 'currency' | 'percent' | 'number';

export interface MetricStats {
  sum: number;
  avg: number;
  min: number;
  max: number;
  count: number;
}

export interface ColumnProfile {
  name: string;
  type: SemanticColumnType;
  format?: MetricFormat;
  uniqueCount: number;
  nonEmptyCount: number;
  sampleValues: string[];
  stats?: MetricStats;
}

export interface DatasetProfile {
  datasetId: string;
  datasetName: string;
  fileName: string;
  rowCount: number;
  columns: ColumnProfile[];
  sampleRows: Record<string, any>[];
}

const CURRENCY_NAME_REGEX =
  /(revenue|amount|mrr|arr|price|value|sales|cost|budget|spend|profit|total|fee|payment|booking|deal|ltv|cac)/i;
const PERCENT_NAME_REGEX =
  /(rate|conversion|pct|percent|percentage|ratio|margin|churn|share|growth|ctr|roi)/i;
const ID_OR_ZIP_NAME_REGEX =
  /(^id$|_id$|id$|orderid|userid|clientid|accountid|zip|postal|postcode|phone|ssn|sku|code)/i;
const DATE_NAME_REGEX =
  /(date|time|timestamp|created|updated|signup|month|year|day|period)/i;

function isLikelyDateString(raw: string): boolean {
  const s = raw.trim();
  if (!s || s.length < 6) return false;
  // Exclude plain numbers or IDs like CA-2048 or ORD-8830
  if (/^[a-zA-Z]+-\d+$/.test(s) || /^\d+$/.test(s)) return false;

  const isoLike = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T\s]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
  const usLike = /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}(?:\s+\d{1,2}:\d{2})?$/;
  const namedMonthLike =
    /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{2,4}$/i;

  if (!isoLike.test(s) && !usLike.test(s) && !namedMonthLike.test(s)) {
    return false;
  }

  const parsed = Date.parse(s);
  return Number.isFinite(parsed);
}

function detectMetricFormat(
  columnName: string,
  rawValues: string[]
): MetricFormat {
  const hasCurrencySymbol = rawValues.some((v) => /[$€£¥]/.test(v));
  if (hasCurrencySymbol || CURRENCY_NAME_REGEX.test(columnName)) {
    return 'currency';
  }

  const hasPercentSymbol = rawValues.some((v) => /%/.test(v));
  if (hasPercentSymbol || PERCENT_NAME_REGEX.test(columnName)) {
    return 'percent';
  }

  return 'number';
}

/**
 * Deterministically inspects every column across all rows of a ParsedDataset
 * and produces a lightweight DatasetProfile with semantic types & exact stats.
 */
export function profileDataset(dataset: ParsedDataset): DatasetProfile {
  const columns: ColumnProfile[] = dataset.headers.map((header) => {
    const rawValues: string[] = [];
    const parsedValues: any[] = [];
    const uniqueSet = new Set<string>();

    for (let i = 0; i < dataset.rows.length; i++) {
      const val = dataset.rows[i]?.[header];
      const raw = String(dataset.rawRows?.[i]?.[header] ?? val ?? '').trim();
      if (raw !== '') {
        rawValues.push(raw);
        parsedValues.push(val);
        uniqueSet.add(raw);
      }
    }

    const nonEmptyCount = rawValues.length;
    const uniqueCount = uniqueSet.size;
    const sampleValues = Array.from(uniqueSet).slice(0, 5);

    if (nonEmptyCount === 0) {
      return {
        name: header,
        type: 'identifier',
        uniqueCount: 0,
        nonEmptyCount: 0,
        sampleValues: [],
      };
    }

    // 1. Check Date classification
    const dateMatches = rawValues.filter(isLikelyDateString).length;
    const dateRatio = dateMatches / nonEmptyCount;
    if (
      dateRatio >= 0.8 ||
      (DATE_NAME_REGEX.test(header) && dateRatio >= 0.5)
    ) {
      return {
        name: header,
        type: 'date',
        uniqueCount,
        nonEmptyCount,
        sampleValues,
      };
    }

    // 2. Check Metric classification (numeric values excluding IDs/zip codes)
    const numericValues = parsedValues.filter(
      (v): v is number => typeof v === 'number' && Number.isFinite(v)
    );
    const numericRatio = numericValues.length / nonEmptyCount;

    const looksLikeNumericId =
      ID_OR_ZIP_NAME_REGEX.test(header) &&
      !rawValues.some((v) => /[$€£¥%]/.test(v));

    if (numericRatio >= 0.8 && numericValues.length > 0 && !looksLikeNumericId) {
      let sum = 0;
      let min = Infinity;
      let max = -Infinity;
      for (const n of numericValues) {
        sum += n;
        if (n < min) min = n;
        if (n > max) max = n;
      }
      const count = numericValues.length;
      const avg = sum / count;
      const format = detectMetricFormat(header, rawValues);

      return {
        name: header,
        type: 'metric',
        format,
        uniqueCount,
        nonEmptyCount,
        sampleValues,
        stats: {
          sum,
          avg,
          min,
          max,
          count,
        },
      };
    }

    // 3. Check Category vs Identifier classification
    // Low-to-medium cardinality (2 to 25 unique values, and not obviously an email/ID)
    const isEmailOrId =
      /(email|mail|phone|id$|^id$|url|uuid|guid)/i.test(header) ||
      rawValues.some((v) => v.includes('@'));

    if (
      !isEmailOrId &&
      uniqueCount >= 2 &&
      uniqueCount <= 25 &&
      (dataset.rowCount <= 5 || uniqueCount < dataset.rowCount * 0.85)
    ) {
      return {
        name: header,
        type: 'category',
        uniqueCount,
        nonEmptyCount,
        sampleValues,
      };
    }

    return {
      name: header,
      type: 'identifier',
      uniqueCount,
      nonEmptyCount,
      sampleValues,
    };
  });

  return {
    datasetId: dataset.id,
    datasetName: dataset.name,
    fileName: dataset.fileName,
    rowCount: dataset.rowCount,
    columns,
    sampleRows: dataset.rows.slice(0, 5),
  };
}
