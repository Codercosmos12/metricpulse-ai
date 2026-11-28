import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  SlidersHorizontal,
  Sparkles,
  Check,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import {
  DashboardConfig,
  KpiDefinition,
  sanitizeDashboardConfig,
} from '../services/geminiDashboardMapper';
import { DatasetProfile, MetricFormat } from '../utils/columnProfiler';
import { ParsedDataset } from '../utils/csvParser';

interface SchemaOverrideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  dataset: ParsedDataset;
  profile: DatasetProfile;
  currentConfig: DashboardConfig;
  isCustomOverride: boolean;
  isResettingAi: boolean;
  onApplyChanges: (nextConfig: DashboardConfig) => void;
  onResetToAiDefault: () => Promise<void>;
}

export const SchemaOverrideDrawer: React.FC<SchemaOverrideDrawerProps> = ({
  isOpen,
  onClose,
  dataset,
  profile,
  currentConfig,
  isCustomOverride,
  isResettingAi,
  onApplyChanges,
  onResetToAiDefault,
}) => {
  const [draft, setDraft] = useState<DashboardConfig>(currentConfig);

  useEffect(() => {
    if (isOpen) {
      setDraft(JSON.parse(JSON.stringify(currentConfig)) as DashboardConfig);
    }
  }, [isOpen, currentConfig, dataset.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isResettingAi) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, isResettingAi, onClose]);

  const colTypeMap = useMemo(() => {
    const map = new Map<string, { type: string; format?: MetricFormat }>();
    for (const c of profile.columns) {
      map.set(c.name, { type: c.type, format: c.format });
    }
    return map;
  }, [profile.columns]);

  if (!isOpen) return null;

  const formatColOption = (col: string) => {
    const meta = colTypeMap.get(col);
    if (!meta) return col;
    return `${col} (${meta.type}${meta.format ? ` · ${meta.format}` : ''})`;
  };

  const updateKpi = (idx: number, patch: Partial<KpiDefinition>) => {
    setDraft((prev) => {
      const nextKpis = prev.kpis.map((item, i) => {
        if (i !== idx) return item;
        const updated = { ...item, ...patch };
        if (patch.column !== undefined) {
          const meta = colTypeMap.get(patch.column);
          if (meta?.type === 'metric') {
            updated.format = meta.format ?? 'number';
            if (updated.aggregation === 'count') {
              updated.aggregation =
                meta.format === 'percent' ? 'avg' : 'sum';
            }
          } else {
            updated.aggregation = 'count';
            updated.format = 'number';
          }
        }
        return updated;
      });
      return { ...prev, kpis: nextKpis };
    });
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const sanitized = sanitizeDashboardConfig(draft, profile);
    onApplyChanges(sanitized);
    onClose();
  };

  const handleReset = async () => {
    await onResetToAiDefault();
    onClose();
  };

  const selectClass =
    'h-9 w-full rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 px-2.5 text-xs font-medium text-[#0F172A] dark:text-slate-100 focus:border-[#7C3AED] focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors cursor-pointer';

  const inputClass =
    'h-9 w-full rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-[#0F172A] dark:text-slate-100 focus:border-[#7C3AED] focus:outline-none transition-colors';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schema-override-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px] transition-opacity"
        onClick={() => {
          if (!isResettingAi) onClose();
        }}
        aria-hidden="true"
      />

      {/* Slide-Over Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] dark:border-slate-800 px-6 py-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
              <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="schema-override-title"
                  className="text-base font-semibold text-[#0F172A] dark:text-slate-100 truncate"
                >
                  Customize Dashboard Mapping
                </h2>
                {isCustomOverride && (
                  <span className="inline-flex items-center rounded-md bg-[#7C3AED]/10 dark:bg-[#7C3AED]/20 px-2 py-0.5 text-[11px] font-medium text-[#6D28D9] dark:text-[#DDD6FE] shrink-0">
                    Custom
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                Override AI column selections for {dataset.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isResettingAi}
            onClick={onClose}
            aria-label="Close customize mapping drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Content */}
        <form
          onSubmit={handleApply}
          className="flex flex-1 flex-col min-h-0"
        >
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* Section 1: KPI Cards 1, 2, 3 */}
            <section className="space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                  KPI Summary Cards (1–3)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure column source, aggregation, display format, and card title.
                </p>
              </div>

              <div className="space-y-3">
                {[0, 1, 2].map((idx) => {
                  const kpi = draft.kpis[idx];
                  if (!kpi) return null;
                  const colMeta = colTypeMap.get(kpi.column);
                  const isMetricCol = colMeta?.type === 'metric';

                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/35 p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                          KPI Card {idx + 1}
                        </span>
                        {!isMetricCol && kpi.aggregation !== 'count' && (
                          <span className="text-[11px] text-amber-600 dark:text-amber-400">
                            Non-metric column uses count
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="block">
                          <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                            Card Label
                          </span>
                          <input
                            type="text"
                            value={kpi.label}
                            onChange={(e) =>
                              updateKpi(idx, { label: e.target.value })
                            }
                            placeholder={`KPI ${idx + 1} label`}
                            className={inputClass}
                          />
                        </label>

                        <label className="block">
                          <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                            Target Column
                          </span>
                          <select
                            value={kpi.column}
                            onChange={(e) =>
                              updateKpi(idx, { column: e.target.value })
                            }
                            className={selectClass}
                          >
                            {dataset.headers.map((col) => (
                              <option key={col} value={col}>
                                {formatColOption(col)}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block">
                          <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                            Aggregation
                          </span>
                          <select
                            value={kpi.aggregation}
                            onChange={(e) =>
                              updateKpi(idx, {
                                aggregation: e.target.value as
                                  | 'sum'
                                  | 'avg'
                                  | 'count',
                              })
                            }
                            className={selectClass}
                          >
                            <option value="sum" disabled={!isMetricCol}>
                              Sum
                            </option>
                            <option value="avg" disabled={!isMetricCol}>
                              Average (Mean)
                            </option>
                            <option value="count">Count (Unique)</option>
                          </select>
                        </label>

                        <label className="block">
                          <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                            Display Format
                          </span>
                          <select
                            value={kpi.format}
                            onChange={(e) =>
                              updateKpi(idx, {
                                format: e.target.value as MetricFormat,
                              })
                            }
                            className={selectClass}
                          >
                            <option value="currency">Currency</option>
                            <option value="percent">Percent (%)</option>
                            <option value="number">Number</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section 2: Trend Chart */}
            <section className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                  Performance Trend Chart
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Select the chronological date axis and primary/secondary chart metrics.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block">
                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Date Column
                  </span>
                  <select
                    value={draft.trendChart.dateColumn}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        trendChart: {
                          ...prev.trendChart,
                          dateColumn: e.target.value,
                        },
                      }))
                    }
                    className={selectClass}
                  >
                    <option value="">(None — Top Entities Bar)</option>
                    {dataset.headers.map((col) => (
                      <option key={col} value={col}>
                        {formatColOption(col)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Primary Metric
                  </span>
                  <select
                    value={draft.trendChart.primaryMetricColumn}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        trendChart: {
                          ...prev.trendChart,
                          primaryMetricColumn: e.target.value,
                        },
                      }))
                    }
                    className={selectClass}
                  >
                    <option value="">(None)</option>
                    {dataset.headers.map((col) => (
                      <option key={col} value={col}>
                        {formatColOption(col)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Secondary Metric
                  </span>
                  <select
                    value={draft.trendChart.secondaryMetricColumn}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        trendChart: {
                          ...prev.trendChart,
                          secondaryMetricColumn: e.target.value,
                        },
                      }))
                    }
                    className={selectClass}
                  >
                    <option value="">(None)</option>
                    {dataset.headers.map((col) => (
                      <option key={col} value={col}>
                        {formatColOption(col)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            {/* Section 3: Category Breakdown */}
            <section className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                  Category Breakdown Card
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Group records by a category column and sum a metric or count rows.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block">
                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Category Column
                  </span>
                  <select
                    value={draft.categoryBreakdown.categoryColumn}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        categoryBreakdown: {
                          ...prev.categoryBreakdown,
                          categoryColumn: nextCat,
                          title: nextCat ? `${nextCat} Mix` : 'Category Mix',
                        },
                      }));
                    }}
                    className={selectClass}
                  >
                    <option value="">(None)</option>
                    {dataset.headers.map((col) => (
                      <option key={col} value={col}>
                        {formatColOption(col)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Metric Column
                  </span>
                  <select
                    value={draft.categoryBreakdown.metricColumn}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        categoryBreakdown: {
                          ...prev.categoryBreakdown,
                          metricColumn: e.target.value,
                        },
                      }))
                    }
                    className={selectClass}
                  >
                    <option value="">(None)</option>
                    {dataset.headers.map((col) => (
                      <option key={col} value={col}>
                        {formatColOption(col)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Aggregation
                  </span>
                  <select
                    value={draft.categoryBreakdown.aggregation}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        categoryBreakdown: {
                          ...prev.categoryBreakdown,
                          aggregation: e.target.value as 'sum' | 'count',
                        },
                      }))
                    }
                    className={selectClass}
                  >
                    <option value="sum">Sum of Metric</option>
                    <option value="count">Record Count</option>
                  </select>
                </label>
              </div>
            </section>

            {/* Section 4: Table Highlighting */}
            <section className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                  Table Highlighting & Entity Directory
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Controls primary entity grouping in the directory, status filter pills, and right-aligned value formatting.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block">
                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Primary Entity Column
                  </span>
                  <select
                    value={draft.tableConfig.primaryEntityColumn}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        tableConfig: {
                          ...prev.tableConfig,
                          primaryEntityColumn: e.target.value,
                        },
                      }))
                    }
                    className={selectClass}
                  >
                    {dataset.headers.map((col) => (
                      <option key={col} value={col}>
                        {formatColOption(col)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Badge / Status Column
                  </span>
                  <select
                    value={draft.tableConfig.badgeColumn}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        tableConfig: {
                          ...prev.tableConfig,
                          badgeColumn: e.target.value,
                        },
                      }))
                    }
                    className={selectClass}
                  >
                    <option value="">(None)</option>
                    {dataset.headers.map((col) => (
                      <option key={col} value={col}>
                        {formatColOption(col)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Amount Column
                  </span>
                  <select
                    value={draft.tableConfig.amountColumn}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        tableConfig: {
                          ...prev.tableConfig,
                          amountColumn: e.target.value,
                        },
                      }))
                    }
                    className={selectClass}
                  >
                    <option value="">(None)</option>
                    {dataset.headers.map((col) => (
                      <option key={col} value={col}>
                        {formatColOption(col)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-6 py-4 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              disabled={isResettingAi}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              {isResettingAi ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7C3AED]" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#C4B5FD]" />
              )}
              <span>
                {isResettingAi ? 'Re-running AI...' : 'Reset to AI Default'}
              </span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isResettingAi}
                onClick={onClose}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 hidden" />
                <span>Cancel</span>
              </button>
              <button
                type="submit"
                disabled={isResettingAi}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 px-4 text-xs font-medium text-white shadow-xs transition-colors whitespace-nowrap cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Apply Changes</span>
              </button>
            </div>
          </div>
        </form>
      </aside>
    </div>
  );
};
