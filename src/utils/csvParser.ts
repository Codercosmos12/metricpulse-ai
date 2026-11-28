export interface ParsedDataset {
  id: string;
  name: string;
  fileName: string;
  uploadedAt: string;
  headers: string[];
  rows: Record<string, any>[];
  rawRows: Record<string, string>[];
  rowCount: number;
}

export interface ParseCsvOptions {
  id?: string;
  name?: string;
  fileName?: string;
  uploadedAt?: string;
}

/**
 * Parses a raw CSV cell string into a clean JS number when it represents
 * a numeric value, currency amount (e.g. "$1,250.50", "-$420.00", "($1,200)"),
 * or percentage (e.g. "4.58%"), while preserving non-numeric IDs/dates as strings.
 */
export function parseCellValue(rawCell: string): {
  value: string | number;
  formatted: string;
  isNumeric: boolean;
} {
  const trimmed = rawCell.trim();
  if (trimmed === '') {
    return { value: '', formatted: '', isNumeric: false };
  }

  // Handle accounting negative parentheses e.g. ($1,250.50)
  let isAccountingNegative = false;
  let candidate = trimmed;
  if (/^\(.*\)$/.test(candidate)) {
    isAccountingNegative = true;
    candidate = candidate.slice(1, -1).trim();
  }

  // Match optional sign, optional currency symbol, integer/grouped digits with optional decimal, optional %
  // Avoid matching ISO dates (2026-11-25) or hyphenated IDs (CA-2048)
  const numericPattern =
    /^([+-])?\s*(?:[$€£¥]\s*)?([+-])?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*%?$/;

  if (!numericPattern.test(candidate)) {
    return { value: trimmed, formatted: trimmed, isNumeric: false };
  }

  // Strip currency symbols, commas, spaces, and trailing %
  const stripped = candidate
    .replace(/[$€£¥,\s%]/g, '')
    .trim();

  const parsed = Number(stripped);
  if (!Number.isFinite(parsed)) {
    return { value: trimmed, formatted: trimmed, isNumeric: false };
  }

  const finalNumber = isAccountingNegative ? -Math.abs(parsed) : parsed;
  return {
    value: finalNumber,
    formatted: trimmed,
    isNumeric: true,
  };
}

/**
 * Parses RFC 4180-compatible CSV text into rows of string cells, handling:
 * - Quoted fields with commas and embedded newlines
 * - Escaped double-quotes ("") inside quoted fields
 * - Windows (\r\n), Unix (\n), and legacy (\r) line endings
 * - Empty lines
 */
function tokenizeCsv(csvText: string): string[][] {
  // Strip UTF-8 BOM if present
  const input = csvText.charCodeAt(0) === 0xfeff ? csvText.slice(1) : csvText;

  const records: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    const nextChar = input[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          currentField += '"';
          i++; // skip escaped quote
        } else {
          inQuotes = false;
        }
      } else {
        currentField += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && nextChar === '\n') {
        i++; // consume \r\n pair
      }
      currentRow.push(currentField);
      // Skip completely blank lines
      const hasContent = currentRow.some((cell) => cell.trim() !== '');
      if (hasContent) {
        records.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  // Flush final field/row
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    const hasContent = currentRow.some((cell) => cell.trim() !== '');
    if (hasContent) {
      records.push(currentRow);
    }
  }

  return records;
}

/**
 * Main zero-dependency CSV parser returning a structured ParsedDataset.
 */
export function parseCsvText(
  csvText: string,
  options: ParseCsvOptions = {}
): ParsedDataset {
  const records = tokenizeCsv(csvText);
  if (records.length === 0) {
    throw new Error('The CSV file appears to be empty.');
  }

  // Deduplicate & trim headers cleanly
  const rawHeaders = records[0].map((h) => h.trim());
  const seenHeaders = new Map<string, number>();
  const headers = rawHeaders.map((header, idx) => {
    const base = header || `Column_${idx + 1}`;
    const count = seenHeaders.get(base) ?? 0;
    seenHeaders.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });

  if (headers.length === 0) {
    throw new Error('No column headers were detected in the CSV file.');
  }

  const dataRecords = records.slice(1);
  if (dataRecords.length === 0) {
    throw new Error('The CSV file contains headers but no data rows.');
  }

  const rows: Record<string, any>[] = [];
  const rawRows: Record<string, string>[] = [];

  for (const record of dataRecords) {
    const parsedRow: Record<string, any> = {};
    const formattedRow: Record<string, string> = {};

    headers.forEach((header, colIdx) => {
      const rawCell = record[colIdx] ?? '';
      const { value, formatted } = parseCellValue(rawCell);
      parsedRow[header] = value;
      formattedRow[header] = formatted;
    });

    rows.push(parsedRow);
    rawRows.push(formattedRow);
  }

  const fileName = options.fileName ?? 'uploaded-dataset.csv';
  const fallbackName = fileName.replace(/\.csv$/i, '').replace(/[_-]+/g, ' ').trim();

  return {
    id:
      options.id ??
      `csv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: options.name?.trim() || fallbackName || 'Uploaded Dataset',
    fileName,
    uploadedAt: options.uploadedAt ?? new Date().toISOString(),
    headers,
    rows,
    rawRows,
    rowCount: rows.length,
  };
}

/**
 * Formats a ParsedDataset row cell for display, preferring the original
 * formatted CSV string when available.
 */
export function getFormattedCell(
  dataset: ParsedDataset,
  rowIndex: number,
  header: string
): string {
  const raw = dataset.rawRows?.[rowIndex]?.[header];
  if (raw !== undefined && raw !== '') return raw;
  const val = dataset.rows[rowIndex]?.[header];
  if (val === undefined || val === null) return '';
  return String(val);
}

/**
 * Serializes a ParsedDataset (or filtered subset of rows) back into a downloadable CSV string.
 */
export function serializeRowsToCsv(
  headers: string[],
  rows: Record<string, any>[],
  rawRows?: Record<string, string>[]
): string {
  const escapeCell = (val: unknown) => {
    const str = val === undefined || val === null ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row, idx) =>
      headers
        .map((h) => {
          const displayVal = rawRows?.[idx]?.[h] ?? row[h];
          return escapeCell(displayVal);
        })
        .join(',')
    ),
  ];

  return lines.join('\n');
}
