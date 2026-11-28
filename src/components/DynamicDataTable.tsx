import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Download,
  CheckCircle2,
  Clock,
  Eye,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  AlertTriangle,
  Truck,
  Columns3,
  RotateCcw,
  Copy,
  Check,
  SearchX,
} from 'lucide-react';
import { TableConfig } from '../services/geminiDashboardMapper';
import { ColumnProfile, DatasetProfile, MetricFormat } from '../utils/columnProfiler';
import { parseFlexibleDate } from '../utils/chartAggregator';
import {
  ParsedDataset,
  getFormattedCell,
  serializeRowsToCsv,
} from '../utils/csvParser';
import { CategoryFilter } from './ChannelMixCard';
import {
  WorkspacePreferences,
  formatMetricValue,
} from '../utils/formatters';
import { usePreferences } from '../context/PreferencesContext';

interface DynamicDataTableProps {
  dataset: ParsedDataset;
  profile: DatasetProfile;
  tableConfig: TableConfig;
  categoryFilter: CategoryFilter | null;
  onClearCategoryFilter: () => void;
  onResetParentFilters?: () => void;
  hasParentFilters?: boolean;
  preferences?: WorkspacePreferences;
}

type PageSize = 6 | 10 | 20;
type SortDirection = 'asc' | 'desc';

interface SortState {
  column: string;
  direction: SortDirection;
}

const PAGE_SIZES: PageSize[] = [6, 10, 20];
const MAX_DEFAULT_VISIBLE_COLUMNS = 7;

function formatDisplayDate(raw: unknown): string {
  const parsed = parseFlexibleDate(raw);
  if (!parsed) return String(raw ?? '');
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatNumericValue(
  value: number,
  format: MetricFormat | undefined,
  rawFallback: string,
  prefs: WorkspacePreferences
): string {
  if (!Number.isFinite(value)) return rawFallback;
  if (format === 'currency' || format === 'percent') {
    return formatMetricValue(
      value,
      format,
      prefs.currencySymbol,
      prefs.compactNumbers,
      { allowDecimals: true, exchangeRates: prefs.exchangeRates }
    );
  }
  if (prefs.compactNumbers && Math.abs(value) >= 1000) {
    return formatMetricValue(
      value,
      'number',
      prefs.currencySymbol,
      prefs.compactNumbers
    );
  }
  if (rawFallback) return rawFallback;
  return formatMetricValue(
    value,
    'number',
    prefs.currencySymbol,
    prefs.compactNumbers,
    { allowDecimals: true }
  );
}

function getBadgeStyle(value: string): {
  bg: string;
  text: string;
  icon: 'check' | 'clock' | 'eye' | 'alert' | 'truck';
} {
  const normalized = value.trim().toLowerCase();

  if (
    /^(completed|delivered|low|paid|active|approved|success|won|verified|healthy)$/.test(
      normalized
    )
  ) {
    return {
      bg: 'bg-emerald-50 dark:bg-emerald-500/15',
      text: 'text-emerald-700 dark:text-emerald-300',
      icon: 'check',
    };
  }

  if (
    /^(high|failed|failure|cancelled|canceled|overdue|churned|rejected|critical|at risk)$/.test(
      normalized
    )
  ) {
    return {
      bg: 'bg-rose-50 dark:bg-rose-500/15',
      text: 'text-rose-700 dark:text-rose-300',
      icon: 'alert',
    };
  }

  if (/^(in review|reviewing)$/.test(normalized)) {
    return {
      bg: 'bg-violet-50 dark:bg-violet-500/15',
      text: 'text-[#6D28D9] dark:text-[#C4B5FD]',
      icon: 'eye',
    };
  }

  if (/^(shipped|in transit)$/.test(normalized)) {
    return {
      bg: 'bg-sky-50 dark:bg-sky-500/15',
      text: 'text-sky-700 dark:text-sky-300',
      icon: 'truck',
    };
  }

  // Pending, Medium, Processing, Trial, etc.
  return {
    bg: 'bg-amber-50 dark:bg-amber-500/15',
    text: 'text-amber-700 dark:text-amber-300',
    icon: 'clock',
  };
}

function computeDefaultVisibleColumns(
  headers: string[],
  tableConfig: TableConfig
): string[] {
  const orderedPriority = [
    tableConfig.primaryEntityColumn,
    tableConfig.badgeColumn,
    tableConfig.amountColumn,
    tableConfig.dateColumn,
  ].filter((col) => col && headers.includes(col));

  // Keep secondaryEntityColumn tucked under primaryEntityColumn by default
  const skipAsStandalone = new Set(
    tableConfig.secondaryEntityColumn &&
    tableConfig.secondaryEntityColumn !== tableConfig.primaryEntityColumn
      ? [tableConfig.secondaryEntityColumn]
      : []
  );

  const selected: string[] = [];
  const addIfNew = (col: string) => {
    if (col && headers.includes(col) && !selected.includes(col)) {
      selected.push(col);
    }
  };

  // Preserve a natural reading order: primary entity first, then remaining headers in CSV order prioritized
  if (tableConfig.primaryEntityColumn) {
    addIfNew(tableConfig.primaryEntityColumn);
  }

  for (const h of headers) {
    if (selected.length >= MAX_DEFAULT_VISIBLE_COLUMNS) break;
    if (skipAsStandalone.has(h)) continue;
    addIfNew(h);
  }

  // Ensure key configured columns are included even in wide CSVs
  for (const p of orderedPriority) {
    if (!selected.includes(p)) {
      if (selected.length < MAX_DEFAULT_VISIBLE_COLUMNS) {
        selected.push(p);
      } else {
        // Replace the last non-priority column
        const replaceIdx = selected.findIndex(
          (c) => !orderedPriority.includes(c)
        );
        if (replaceIdx !== -1) {
          selected[replaceIdx] = p;
        }
      }
    }
  }

  return headers.filter((h) => selected.includes(h));
}

export const DynamicDataTable: React.FC<DynamicDataTableProps> = ({
  dataset,
  profile,
  tableConfig,
  categoryFilter,
  onClearCategoryFilter,
  onResetParentFilters,
  hasParentFilters = false,
  preferences,
}) => {
  const { preferences: ctxPrefs } = usePreferences();
  const activePrefs = preferences ?? ctxPrefs;

  const [searchQuery, setSearchQuery] = useState('');
  const [badgeFilter, setBadgeFilter] = useState<string>('All');
  const [pageSize, setPageSize] = useState<PageSize>(activePrefs.defaultPageSize);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortState, setSortState] = useState<SortState | null>(null);

  const [visibleColumns, setVisibleColumns] = useState<string[]>(() =>
    computeDefaultVisibleColumns(dataset.headers, tableConfig)
  );
  const [isColumnsMenuOpen, setIsColumnsMenuOpen] = useState(false);
  const columnsMenuRef = useRef<HTMLDivElement | null>(null);

  const [inspectedRowIndex, setInspectedRowIndex] = useState<number | null>(
    null
  );
  const [copiedRow, setCopiedRow] = useState(false);

  const columnProfileMap = useMemo(() => {
    const map = new Map<string, ColumnProfile>();
    for (const col of profile.columns) {
      map.set(col.name, col);
    }
    return map;
  }, [profile.columns]);

  useEffect(() => {
    setPageSize(activePrefs.defaultPageSize);
    setCurrentPage(1);
  }, [activePrefs.defaultPageSize]);

  // Reset search, filters, pagination, columns, and inspected row cleanly on dataset change
  useEffect(() => {
    setSearchQuery('');
    setBadgeFilter('All');
    setCurrentPage(1);
    setSortState(null);
    setInspectedRowIndex(null);
    setVisibleColumns(
      computeDefaultVisibleColumns(dataset.headers, tableConfig)
    );
  }, [dataset.id, dataset.headers, tableConfig]);

  // Reset page to 1 whenever cross-filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [categoryFilter]);

  // Close Columns popover on outside click / Escape
  useEffect(() => {
    if (!isColumnsMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        columnsMenuRef.current &&
        !columnsMenuRef.current.contains(e.target as Node)
      ) {
        setIsColumnsMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsColumnsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isColumnsMenuOpen]);

  // Close Row Inspector Drawer on Escape
  useEffect(() => {
    if (inspectedRowIndex === null) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectedRowIndex(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [inspectedRowIndex]);

  const indexedRows = useMemo(
    () =>
      dataset.rows.map((row, index) => ({
        row,
        raw: dataset.rawRows?.[index] ?? {},
        originalIndex: index,
      })),
    [dataset.rows, dataset.rawRows]
  );

  // Apply Category Mix cross-filter
  const categoryScopedRows = useMemo(() => {
    if (!categoryFilter || !dataset.headers.includes(categoryFilter.column)) {
      return indexedRows;
    }

    return indexedRows.filter((item) => {
      const cellVal =
        String(item.row[categoryFilter.column] ?? '').trim() || 'Uncategorized';

      if (
        categoryFilter.groupedValues &&
        categoryFilter.groupedValues.length > 0
      ) {
        return categoryFilter.groupedValues.includes(cellVal);
      }
      return cellVal.toLowerCase() === categoryFilter.value.toLowerCase();
    });
  }, [indexedRows, categoryFilter, dataset.headers]);

  const activeBadgeColumn = useMemo(() => {
    if (
      tableConfig.badgeColumn &&
      dataset.headers.includes(tableConfig.badgeColumn)
    ) {
      return tableConfig.badgeColumn;
    }
    const fallbackCat = profile.columns.find((c) => c.type === 'category');
    return fallbackCat?.name ?? '';
  }, [tableConfig.badgeColumn, dataset.headers, profile.columns]);

  // Generate quick-filter pills from unique values of badgeColumn
  const badgeFilterOptions = useMemo(() => {
    if (!activeBadgeColumn) return [];
    const counts = new Map<string, number>();
    for (const item of categoryScopedRows) {
      const val = String(item.row[activeBadgeColumn] ?? '').trim();
      if (!val) continue;
      counts.set(val, (counts.get(val) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .slice(0, 8)
      .map(([label, count]) => ({ label, count }));
  }, [categoryScopedRows, activeBadgeColumn]);

  // Instant search + badge filter + sort
  const filteredAndSortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = categoryScopedRows.filter(({ row, raw }) => {
      if (activeBadgeColumn && badgeFilter !== 'All') {
        if (String(row[activeBadgeColumn] ?? '').trim() !== badgeFilter) {
          return false;
        }
      }
      if (!q) return true;

      return dataset.headers.some((header) => {
        const parsedStr = String(row[header] ?? '').toLowerCase();
        const rawStr = String(raw[header] ?? '').toLowerCase();
        return parsedStr.includes(q) || rawStr.includes(q);
      });
    });

    if (!sortState) return filtered;

    const { column, direction } = sortState;
    const colProf = columnProfileMap.get(column);

    return [...filtered].sort((a, b) => {
      const valA = a.row[column];
      const valB = b.row[column];

      let cmp = 0;
      if (typeof valA === 'number' && typeof valB === 'number') {
        cmp = valA - valB;
      } else if (colProf?.type === 'date') {
        const dateA = parseFlexibleDate(valA)?.getTime() ?? 0;
        const dateB = parseFlexibleDate(valB)?.getTime() ?? 0;
        cmp = dateA - dateB;
      } else {
        cmp = String(valA ?? '').localeCompare(String(valB ?? ''), undefined, {
          numeric: true,
        });
      }

      return direction === 'asc' ? cmp : -cmp;
    });
  }, [
    categoryScopedRows,
    activeBadgeColumn,
    badgeFilter,
    searchQuery,
    dataset.headers,
    sortState,
    columnProfileMap,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAndSortedRows.length / pageSize)
  );
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    const startIndex = (safePage - 1) * pageSize;
    return filteredAndSortedRows.slice(startIndex, startIndex + pageSize);
  }, [filteredAndSortedRows, safePage, pageSize]);

  // Cycle: asc -> desc -> default (null)
  const handleCycleSort = (column: string) => {
    setSortState((prev) => {
      if (!prev || prev.column !== column) {
        return { column, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { column, direction: 'desc' };
      }
      return null;
    });
    setCurrentPage(1);
  };

  const handleToggleColumn = (column: string) => {
    setVisibleColumns((prev) => {
      if (prev.includes(column)) {
        if (prev.length <= 1) return prev; // Keep at least 1 column visible
        return prev.filter((c) => c !== column);
      }
      return dataset.headers.filter((h) => prev.includes(h) || h === column);
    });
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setBadgeFilter('All');
    onClearCategoryFilter();
    if (hasParentFilters && onResetParentFilters) {
      onResetParentFilters();
    }
    setSortState(null);
    setCurrentPage(1);
  };

  const handleExportCsv = () => {
    const csvText = serializeRowsToCsv(
      dataset.headers,
      filteredAndSortedRows.map((item) => item.row),
      filteredAndSortedRows.map((item) => item.raw)
    );

    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const slug = dataset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `${slug || 'dataset'}-filtered-export.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderBadgePill = (value: string) => {
    const style = getBadgeStyle(value);
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${style.bg} ${style.text}`}
      >
        {style.icon === 'check' && (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        {style.icon === 'alert' && (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        {style.icon === 'eye' && (
          <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        {style.icon === 'truck' && (
          <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        {style.icon === 'clock' && (
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{value}</span>
      </span>
    );
  };

  const startItem =
    filteredAndSortedRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = Math.min(
    safePage * pageSize,
    filteredAndSortedRows.length
  );

  const showSecondarySubtitle =
    Boolean(tableConfig.secondaryEntityColumn) &&
    tableConfig.secondaryEntityColumn !== tableConfig.primaryEntityColumn &&
    !visibleColumns.includes(tableConfig.secondaryEntityColumn);

  const inspectedRow =
    inspectedRowIndex !== null
      ? {
          row: dataset.rows[inspectedRowIndex],
          raw: dataset.rawRows?.[inspectedRowIndex] ?? {},
          index: inspectedRowIndex,
        }
      : null;

  const handleCopyInspectedRow = async () => {
    if (!inspectedRow) return;
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(inspectedRow.row, null, 2)
      );
      setCopiedRow(true);
      window.setTimeout(() => setCopiedRow(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <>
      <section
        aria-label={tableConfig.title || 'Dataset table'}
        className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] transition-colors duration-200 overflow-hidden"
      >
        {/* Header & Toolbar */}
        <div className="p-5 sm:p-6 border-b border-[#E2E8F0] dark:border-slate-800/90">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                  {tableConfig.title || `${dataset.name} Activity`}
                </h2>
                {categoryFilter &&
                  dataset.headers.includes(categoryFilter.column) && (
                    <button
                      type="button"
                      onClick={onClearCategoryFilter}
                      className="inline-flex items-center gap-1 rounded-full bg-[#7C3AED]/10 dark:bg-[#7C3AED]/20 px-2.5 py-0.5 text-xs font-medium text-[#6D28D9] dark:text-[#DDD6FE] hover:bg-[#7C3AED]/20 transition-colors cursor-pointer"
                    >
                      <span>
                        {categoryFilter.column}: {categoryFilter.value}
                      </span>
                      <X className="h-3 w-3" />
                    </button>
                  )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {dataset.rowCount.toLocaleString()} total records · Showing{' '}
                {visibleColumns.length} of {dataset.headers.length} columns · Click any row to inspect
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Universal Instant Search */}
              <div className="relative w-full sm:w-72">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder={`Search across all ${dataset.headers.length} columns...`}
                  aria-label="Search dataset rows"
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 pl-9 pr-8 text-xs sm:text-sm text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#7C3AED] focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCurrentPage(1);
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Columns Toggle Popover */}
              <div className="relative" ref={columnsMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsColumnsMenuOpen((prev) => !prev)}
                  aria-expanded={isColumnsMenuOpen}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Columns3 className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Columns</span>
                  <span className="text-slate-400 dark:text-slate-500 tabular-nums">
                    ({visibleColumns.length}/{dataset.headers.length})
                  </span>
                </button>

                {isColumnsMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#111827] shadow-xl py-2 z-40">
                    <div className="flex items-center justify-between px-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                        Visible Columns
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleColumns(
                            computeDefaultVisibleColumns(
                              dataset.headers,
                              tableConfig
                            )
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7C3AED] hover:text-[#6D28D9] dark:text-[#C4B5FD] cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reset</span>
                      </button>
                    </div>
                    <div className="max-h-64 overflow-y-auto py-1">
                      {dataset.headers.map((header) => {
                        const checked = visibleColumns.includes(header);
                        const colProf = columnProfileMap.get(header);
                        return (
                          <label
                            key={header}
                            className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleColumn(header)}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-[#7C3AED] focus:ring-[#7C3AED]"
                              />
                              <span className="truncate font-medium">
                                {header}
                              </span>
                            </span>
                            {colProf && (
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                                {colProf.type}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Export CSV */}
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Dynamic Quick-Filter Pills */}
          {activeBadgeColumn && badgeFilterOptions.length > 0 && (
            <div
              className="mt-4 flex flex-wrap items-center gap-2"
              role="group"
              aria-label={`Filter by ${activeBadgeColumn}`}
            >
              <button
                type="button"
                onClick={() => {
                  setBadgeFilter('All');
                  setCurrentPage(1);
                }}
                aria-pressed={badgeFilter === 'All'}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  badgeFilter === 'All'
                    ? 'bg-[#7C3AED] text-white'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                }`}
              >
                <span>All</span>
                <span
                  className={`tabular-nums text-[11px] ${
                    badgeFilter === 'All'
                      ? 'text-violet-100'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {categoryScopedRows.length}
                </span>
              </button>

              {badgeFilterOptions.map(({ label, count }) => {
                const isActive = badgeFilter === label;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setBadgeFilter(label);
                      setCurrentPage(1);
                    }}
                    aria-pressed={isActive}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`tabular-nums text-[11px] ${
                        isActive
                          ? 'text-violet-100'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Adaptive Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-slate-800/90 bg-slate-50/70 dark:bg-slate-900/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                {visibleColumns.map((column, colIdx) => {
                  const colProf = columnProfileMap.get(column);
                  const isNumericCol =
                    colProf?.type === 'metric' ||
                    column === tableConfig.amountColumn;
                  const isSorted = sortState?.column === column;

                  const padClass =
                    colIdx === 0
                      ? 'py-3 pl-5 pr-3 sm:pl-6'
                      : colIdx === visibleColumns.length - 1
                      ? 'py-3 pl-3 pr-5 sm:pr-6'
                      : 'px-3 py-3';

                  const headerLabel =
                    column === tableConfig.primaryEntityColumn &&
                    showSecondarySubtitle
                      ? `${column} & ${tableConfig.secondaryEntityColumn}`
                      : column;

                  return (
                    <th
                      key={column}
                      scope="col"
                      className={`${padClass} whitespace-nowrap ${
                        isNumericCol ? 'text-right' : 'text-left'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleCycleSort(column)}
                        className={`inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          isSorted
                            ? 'text-[#6D28D9] dark:text-[#C4B5FD] font-semibold'
                            : 'hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <span>{headerLabel}</span>
                        {isSorted ? (
                          sortState.direction === 'asc' ? (
                            <ArrowUp className="h-3 w-3 shrink-0" />
                          ) : (
                            <ArrowDown className="h-3 w-3 shrink-0" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-55 shrink-0" />
                        )}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={Math.max(1, visibleColumns.length)}
                    className="py-12 px-6 text-center"
                  >
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500">
                      <SearchX className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-[#0F172A] dark:text-slate-200">
                      No matching records found
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {searchQuery
                        ? `No rows matched "${searchQuery}". Try adjusting your search or resetting active filters.`
                        : 'No records matched the active status, category, or natural-language filters.'}
                    </p>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset Filters</span>
                    </button>
                  </td>
                </tr>
              ) : (
                paginatedRows.map(({ row, originalIndex }) => (
                  <tr
                    key={originalIndex}
                    onClick={() => setInspectedRowIndex(originalIndex)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setInspectedRowIndex(originalIndex);
                      }
                    }}
                    className="hover:bg-slate-50/90 dark:hover:bg-slate-800/45 transition-colors cursor-pointer focus-visible:bg-[#7C3AED]/5"
                  >
                    {visibleColumns.map((column, colIdx) => {
                      const colProf = columnProfileMap.get(column);
                      const rawStr = getFormattedCell(
                        dataset,
                        originalIndex,
                        column
                      );
                      const parsedVal = row[column];
                      const isPrimaryEntity =
                        column === tableConfig.primaryEntityColumn;
                      const isBadgeCol = column === activeBadgeColumn;
                      const isNumericCol =
                        colProf?.type === 'metric' ||
                        column === tableConfig.amountColumn;
                      const isDateCol =
                        colProf?.type === 'date' ||
                        column === tableConfig.dateColumn;

                      const padClass =
                        colIdx === 0
                          ? 'py-3.5 pl-5 pr-3 sm:pl-6'
                          : colIdx === visibleColumns.length - 1
                          ? 'py-3.5 pl-3 pr-5 sm:pr-6'
                          : 'px-3 py-3.5';

                      if (isPrimaryEntity) {
                        const secondaryVal = showSecondarySubtitle
                          ? getFormattedCell(
                              dataset,
                              originalIndex,
                              tableConfig.secondaryEntityColumn
                            )
                          : '';
                        return (
                          <td key={column} className={padClass}>
                            <div className="font-medium text-[#0F172A] dark:text-slate-100">
                              {rawStr || '—'}
                            </div>
                            {secondaryVal && (
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {secondaryVal}
                              </div>
                            )}
                          </td>
                        );
                      }

                      if (isBadgeCol && rawStr) {
                        return (
                          <td key={column} className={`${padClass} whitespace-nowrap`}>
                            {renderBadgePill(rawStr)}
                          </td>
                        );
                      }

                      if (isNumericCol && typeof parsedVal === 'number') {
                        return (
                          <td
                            key={column}
                            className={`${padClass} text-right font-semibold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap`}
                          >
                            {formatNumericValue(
                              parsedVal,
                              colProf?.format,
                              rawStr,
                              activePrefs
                            )}
                          </td>
                        );
                      }

                      if (isDateCol && rawStr) {
                        return (
                          <td
                            key={column}
                            className={`${padClass} text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap`}
                          >
                            {formatDisplayDate(rawStr)}
                          </td>
                        );
                      }

                      const isIdCol =
                        colProf?.type === 'identifier' &&
                        /(^id$|id$)/i.test(column);

                      return (
                        <td
                          key={column}
                          className={`${padClass} whitespace-nowrap ${
                            isIdCol
                              ? 'font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums'
                              : 'text-xs sm:text-sm text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {rawStr || '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-[#E2E8F0] dark:border-slate-800/90 px-5 py-3.5 sm:px-6 bg-slate-50/40 dark:bg-slate-900/30">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              Showing{' '}
              <strong className="font-semibold text-[#0F172A] dark:text-slate-200">
                {startItem}–{endItem}
              </strong>{' '}
              of{' '}
              <strong className="font-semibold text-[#0F172A] dark:text-slate-200">
                {filteredAndSortedRows.length}
              </strong>{' '}
              entries
            </span>

            <div className="flex items-center gap-1.5">
              <span>Rows:</span>
              <div
                className="inline-flex items-center rounded-md border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5"
                role="group"
                aria-label="Rows per page"
              >
                {PAGE_SIZES.map((size) => {
                  const active = pageSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        setPageSize(size);
                        setCurrentPage(1);
                      }}
                      aria-pressed={active}
                      className={`px-2 py-0.5 text-xs font-medium rounded tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#7C3AED] text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              aria-label="Previous page"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>

            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
              (page) => {
                const isCurrent = page === safePage;
                return (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#7C3AED] text-white'
                        : 'border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {page}
                  </button>
                );
              }
            )}

            <button
              type="button"
              onClick={() =>
                setCurrentPage((p) => Math.min(totalPages, p + 1))
              }
              disabled={safePage >= totalPages}
              aria-label="Next page"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Slide-Over Row Inspector Drawer */}
      {inspectedRow && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="row-inspector-title"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px] transition-opacity"
            onClick={() => setInspectedRowIndex(null)}
            aria-hidden="true"
          />

          {/* Drawer Panel */}
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] dark:border-slate-800 px-6 py-4">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                  Row Inspector · #{inspectedRow.index + 1}
                </div>
                <h3
                  id="row-inspector-title"
                  className="mt-0.5 text-base font-semibold text-[#0F172A] dark:text-slate-100 truncate"
                >
                  {getFormattedCell(
                    dataset,
                    inspectedRow.index,
                    tableConfig.primaryEntityColumn || dataset.headers[0]
                  ) || `Row ${inspectedRow.index + 1}`}
                </h3>
                {tableConfig.secondaryEntityColumn && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {getFormattedCell(
                      dataset,
                      inspectedRow.index,
                      tableConfig.secondaryEntityColumn
                    )}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setInspectedRowIndex(null)}
                aria-label="Close row inspector"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              <dl className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {dataset.headers.map((header) => {
                  const colProf = columnProfileMap.get(header);
                  const rawValue = getFormattedCell(
                    dataset,
                    inspectedRow.index,
                    header
                  );
                  const isBadge = header === activeBadgeColumn && rawValue;
                  const parsedCell = inspectedRow.row[header];
                  const isNumeric = typeof parsedCell === 'number';
                  const formattedDisplay =
                    isNumeric &&
                    (colProf?.type === 'metric' ||
                      header === tableConfig.amountColumn)
                      ? formatNumericValue(
                          parsedCell,
                          colProf?.format,
                          rawValue,
                          activePrefs
                        )
                      : rawValue || '—';

                  return (
                    <div
                      key={header}
                      className="flex items-start justify-between gap-4 py-3"
                    >
                      <dt className="min-w-0">
                        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {header}
                        </div>
                        {colProf && (
                          <div className="text-[10px] text-slate-400 dark:text-slate-500">
                            {colProf.type}
                            {colProf.format ? ` · ${colProf.format}` : ''}
                          </div>
                        )}
                      </dt>
                      <dd
                        className={`text-right text-sm text-[#0F172A] dark:text-slate-100 break-words max-w-[60%] ${
                          isNumeric ? 'font-semibold tabular-nums' : 'font-medium'
                        }`}
                      >
                        {isBadge ? renderBadgePill(rawValue) : formattedDisplay}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 px-6 py-3.5">
              <button
                type="button"
                onClick={handleCopyInspectedRow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {copiedRow ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Copied JSON</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Row JSON</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setInspectedRowIndex(null)}
                className="rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] px-4 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
