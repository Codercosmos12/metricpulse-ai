import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { DashboardConfig } from '../services/geminiDashboardMapper';
import { DatasetProfile, MetricFormat } from '../utils/columnProfiler';
import { ParsedDataset } from '../utils/csvParser';
import { buildCategoryBreakdown } from '../utils/chartAggregator';
import {
  WorkspacePreferences,
  formatMetricValue,
} from '../utils/formatters';
import { usePreferences } from '../context/PreferencesContext';

export interface CategoryFilter {
  column: string;
  value: string;
  groupedValues?: string[];
}

interface ChannelMixCardProps {
  dataset: ParsedDataset;
  profile: DatasetProfile;
  config: DashboardConfig;
  selectedCategory: CategoryFilter | null;
  onSelectCategory: (filter: CategoryFilter | null) => void;
  isLoading?: boolean;
  preferences?: WorkspacePreferences;
}

const BAR_COLORS = [
  'bg-[#7C3AED]',
  'bg-[#8B5CF6]',
  'bg-[#6366F1]',
  'bg-[#A78BFA]',
  'bg-[#C4B5FD]',
  'bg-[#DDD6FE]',
  'bg-slate-400 dark:bg-slate-500',
];

function formatCategoryAmount(
  value: number,
  format: MetricFormat,
  aggregation: 'sum' | 'count',
  prefs: WorkspacePreferences
): string {
  if (!Number.isFinite(value)) return '0';
  if (aggregation === 'count') {
    return formatMetricValue(
      Math.round(value),
      'number',
      prefs.currencySymbol,
      prefs.compactNumbers
    );
  }
  return formatMetricValue(
    value,
    format,
    prefs.currencySymbol,
    prefs.compactNumbers,
    { exchangeRates: prefs.exchangeRates }
  );
}

export const ChannelMixCard: React.FC<ChannelMixCardProps> = ({
  dataset,
  profile,
  config,
  selectedCategory,
  onSelectCategory,
  isLoading = false,
  preferences,
}) => {
  const { preferences: ctxPrefs } = usePreferences();
  const activePrefs = preferences ?? ctxPrefs;
  const { title, categoryColumn, metricColumn, aggregation } =
    config.categoryBreakdown;

  const metricFormat: MetricFormat =
    profile.columns.find((c) => c.name === metricColumn)?.format ?? 'number';

  const breakdown = useMemo(
    () =>
      buildCategoryBreakdown({
        rows: dataset.rows,
        categoryColumn,
        metricColumn,
        aggregation,
      }),
    [dataset.rows, categoryColumn, metricColumn, aggregation]
  );

  if (isLoading) {
    return (
      <section
        aria-label="Loading category breakdown"
        className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 animate-pulse"
      >
        <div>
          <div className="h-5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-44 rounded bg-slate-100 dark:bg-slate-800/70 mt-2" />
          <div className="mt-6 space-y-4">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="space-y-2">
                <div className="flex justify-between">
                  <div className="h-3.5 w-20 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3.5 w-24 rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const maxPct = Math.max(
    1,
    ...breakdown.items.map((item) => item.percentage)
  );

  const isFilteredByThisCard =
    selectedCategory !== null && selectedCategory.column === categoryColumn;

  return (
    <section
      aria-label="Category breakdown"
      className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 transition-colors duration-200"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100 truncate">
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {categoryColumn
                ? `Grouped by ${categoryColumn} · ${
                    aggregation === 'sum' && metricColumn
                      ? `Sum of ${metricColumn}`
                      : 'Record count'
                  }`
                : 'No categorical column detected'}
            </p>
          </div>

          {isFilteredByThisCard && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="inline-flex items-center gap-1 rounded-full bg-[#7C3AED]/10 dark:bg-[#7C3AED]/20 px-2.5 py-1 text-xs font-medium text-[#6D28D9] dark:text-[#DDD6FE] hover:bg-[#7C3AED]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Clear filter</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Summary total */}
        <div className="mt-5 pb-4 border-b border-slate-100 dark:border-slate-800/80 flex items-baseline justify-between gap-2">
          <span className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white tabular-nums">
            {formatCategoryAmount(
              breakdown.grandTotal,
              metricFormat,
              aggregation,
              activePrefs
            )}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {aggregation === 'count'
              ? 'Total records'
              : `Total ${metricColumn || 'amount'}`}
          </span>
        </div>

        {/* Horizontal Progress Bar List */}
        {breakdown.items.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            {dataset.rows.length === 0
              ? 'No matching records in the current filter scope.'
              : 'No low-cardinality category columns available to group.'}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {breakdown.items.map((item, idx) => {
              const isSelected =
                isFilteredByThisCard &&
                selectedCategory?.value === item.category;
              const isDimmed = isFilteredByThisCard && !isSelected;
              const barColor = BAR_COLORS[idx % BAR_COLORS.length];
              const relativeWidth = Math.max(
                4,
                (item.percentage / maxPct) * 100
              );

              return (
                <button
                  key={item.category}
                  type="button"
                  onClick={() =>
                    onSelectCategory(
                      isSelected
                        ? null
                        : {
                            column: categoryColumn,
                            value: item.category,
                            groupedValues: item.groupedCategories,
                          }
                    )
                  }
                  aria-pressed={isSelected}
                  className={`w-full text-left rounded-lg px-2.5 py-2 -mx-2.5 transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? 'bg-[#7C3AED]/8 dark:bg-[#7C3AED]/15 ring-1 ring-[#7C3AED]/35'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  } ${isDimmed ? 'opacity-50' : 'opacity-100'}`}
                >
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium text-[#0F172A] dark:text-slate-100 truncate">
                      {item.category}
                    </span>
                    <div className="flex items-center gap-1.5 tabular-nums text-xs sm:text-sm shrink-0">
                      <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                        {formatCategoryAmount(
                          item.total,
                          metricFormat,
                          aggregation,
                          activePrefs
                        )}
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-slate-300 dark:text-slate-600"
                      >
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 w-[52px] text-right">
                        {item.percentage.toFixed(2)}%
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${relativeWidth}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <p className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
        {breakdown.items.length > 0
          ? `Click any ${categoryColumn} bar to filter the table below.`
          : 'Upload a CSV with categorical columns to view breakdowns.'}
      </p>
    </section>
  );
};
