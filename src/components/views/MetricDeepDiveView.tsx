import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendingUp, Layers, PieChart } from 'lucide-react';
import { DashboardConfig } from '../../services/geminiDashboardMapper';
import { DatasetProfile, MetricFormat } from '../../utils/columnProfiler';
import { ParsedDataset } from '../../utils/csvParser';
import { KpiCardData } from '../../types/analytics';
import {
  buildCumulativeGrowthSeries,
  buildStackedCategoryContribution,
  computeParetoConcentration,
} from '../../utils/viewAnalyticsEngine';
import { DynamicNavLabels } from '../../utils/workspacePreferences';
import {
  WorkspacePreferences,
  formatAxisMetricValue,
  formatMetricValue,
} from '../../utils/formatters';
import { usePreferences } from '../../context/PreferencesContext';

interface MetricDeepDiveViewProps {
  dataset: ParsedDataset;
  profile: DatasetProfile;
  config: DashboardConfig;
  computedKpis: KpiCardData[];
  labels: DynamicNavLabels;
  isDark: boolean;
  preferences?: WorkspacePreferences;
}

const STACK_COLORS = ['#7C3AED', '#6366F1', '#10B981', '#F59E0B', '#EC4899'];

export const MetricDeepDiveView: React.FC<MetricDeepDiveViewProps> = ({
  dataset,
  profile,
  config,
  computedKpis,
  labels,
  isDark,
  preferences: propPreferences,
}) => {
  const { preferences: ctxPreferences } = usePreferences();
  const preferences = propPreferences ?? ctxPreferences;
  const metricColumns = useMemo(
    () => profile.columns.filter((c) => c.type === 'metric'),
    [profile.columns]
  );

  const categoryColumns = useMemo(
    () => profile.columns.filter((c) => c.type === 'category'),
    [profile.columns]
  );

  const primaryKpi = config.kpis[0];
  const defaultMetricCol =
    (primaryKpi?.column &&
      metricColumns.some((m) => m.name === primaryKpi.column) &&
      primaryKpi.column) ||
    config.trendChart.primaryMetricColumn ||
    metricColumns[0]?.name ||
    '';

  const defaultCatCol =
    config.categoryBreakdown.categoryColumn || categoryColumns[0]?.name || '';
  const defaultStackCol =
    categoryColumns.find((c) => c.name !== defaultCatCol)?.name || '';

  const [selectedMetric, setSelectedMetric] =
    useState<string>(defaultMetricCol);
  const [groupCategoryCol, setGroupCategoryCol] =
    useState<string>(defaultCatCol);
  const [stackCategoryCol, setStackCategoryCol] =
    useState<string>(defaultStackCol);

  useEffect(() => {
    setSelectedMetric(defaultMetricCol);
    setGroupCategoryCol(defaultCatCol);
    setStackCategoryCol(defaultStackCol);
  }, [dataset.id, defaultMetricCol, defaultCatCol, defaultStackCol]);

  const metricProfile = useMemo(
    () => profile.columns.find((c) => c.name === selectedMetric),
    [profile.columns, selectedMetric]
  );

  const metricFormat: MetricFormat = metricProfile?.format ?? 'number';
  const dateColumn =
    config.trendChart.dateColumn || config.tableConfig.dateColumn || '';

  const cumulativeResult = useMemo(
    () =>
      buildCumulativeGrowthSeries({
        dataset,
        dateColumn,
        metricColumn: selectedMetric,
        format: metricFormat,
      }),
    [dataset, dateColumn, selectedMetric, metricFormat]
  );

  const stackedResult = useMemo(
    () =>
      buildStackedCategoryContribution({
        dataset,
        categoryColumn: groupCategoryCol,
        stackByColumn:
          stackCategoryCol && stackCategoryCol !== groupCategoryCol
            ? stackCategoryCol
            : '',
        metricColumn: selectedMetric,
        format: metricFormat,
      }),
    [dataset, groupCategoryCol, stackCategoryCol, selectedMetric, metricFormat]
  );

  const pareto = useMemo(
    () =>
      computeParetoConcentration({
        dataset,
        entityColumn: labels.primaryEntityColumn,
        metricColumn: selectedMetric,
      }),
    [dataset, labels.primaryEntityColumn, selectedMetric]
  );

  const gridColor = isDark ? '#1E293B' : '#F1F5F9';
  const tickColor = isDark ? '#94A3B8' : '#64748B';

  const formatMetric = (val: number, allowDecimals = false) =>
    formatMetricValue(
      val,
      metricFormat,
      preferences.currencySymbol,
      preferences.compactNumbers,
      { allowDecimals, exchangeRates: preferences.exchangeRates }
    );

  const stats = metricProfile?.stats;
  const kpiZero = computedKpis[0];

  return (
    <div className="space-y-6">
      {/* Primary Metric Overview Strip */}
      <section
        aria-label={`${labels.primaryMetricLabel} summary`}
        className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 transition-colors duration-200"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
              {selectedMetric || labels.primaryMetricLabel} Deep-Dive
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {kpiZero
                ? `${kpiZero.title} (${kpiZero.periodLabel})`
                : `Period-over-period growth and segment attribution across ${dataset.name}`}
            </p>
          </div>

          {metricColumns.length > 1 && (
            <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="whitespace-nowrap">Metric:</span>
              <select
                value={selectedMetric}
                onChange={(e) => setSelectedMetric(e.target.value)}
                className="h-9 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 px-3 text-xs sm:text-sm font-medium text-[#0F172A] dark:text-slate-100 focus:border-[#7C3AED] focus:outline-none cursor-pointer"
              >
                {metricColumns.map((col) => (
                  <option key={col.name} value={col.name}>
                    {col.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-[#E2E8F0] dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {metricFormat === 'percent' ? 'Mean Rate' : 'Cumulative Total'}
            </div>
            <div className="mt-1.5 text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white tabular-nums">
              {stats
                ? formatMetric(
                    metricFormat === 'percent' ? stats.avg : stats.sum
                  )
                : '—'}
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Average per Record
            </div>
            <div className="mt-1.5 text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white tabular-nums">
              {stats ? formatMetric(stats.avg, true) : '—'}
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Minimum Value
            </div>
            <div className="mt-1.5 text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white tabular-nums">
              {stats ? formatMetric(stats.min, true) : '—'}
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Peak Single Entry
            </div>
            <div className="mt-1.5 text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white tabular-nums">
              {stats ? formatMetric(stats.max, true) : '—'}
            </div>
          </div>
        </div>
      </section>

      {/* 2-Column Charts: Cumulative Growth + Category Contribution Stacked Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Cumulative Growth Chart */}
        <section
          aria-label="Cumulative growth chart"
          className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 transition-colors duration-200"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <TrendingUp
                    className="h-4 w-4 text-[#7C3AED] dark:text-[#C4B5FD]"
                    aria-hidden="true"
                  />
                  <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                    {metricFormat === 'percent'
                      ? `Running Average ${selectedMetric}`
                      : `Cumulative ${selectedMetric} Growth`}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {cumulativeResult.isChronological
                    ? `Chronological running total across ${cumulativeResult.points.length} dates`
                    : `Sequential cumulative progression across ${cumulativeResult.points.length} records`}
                </p>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Peak Period
                </div>
                <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                  {cumulativeResult.peakPeriodLabel}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 h-[280px] w-full">
            {cumulativeResult.points.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                No numeric data available for cumulative growth.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={cumulativeResult.points}
                  margin={{ top: 10, right: 8, left: -4, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="cumulativeGrowthGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#7C3AED"
                        stopOpacity={isDark ? 0.3 : 0.18}
                      />
                      <stop offset="100%" stopColor="#7C3AED" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={gridColor}
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                    minTickGap={20}
                    dy={6}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 12 }}
                    tickFormatter={(v: number) =>
                      formatAxisMetricValue(
                        v,
                        metricFormat,
                        preferences.currencySymbol,
                        preferences.exchangeRates?.[preferences.currencySymbol]
                      )
                    }
                    width={60}
                  />
                  <Tooltip
                    cursor={{
                      stroke: isDark ? '#475569' : '#CBD5E1',
                      strokeDasharray: '4 4',
                    }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const p = payload[0].payload;
                      return (
                        <div className="rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2.5 shadow-lg text-xs tabular-nums">
                          <div className="font-semibold text-[#0F172A] dark:text-slate-100 mb-1">
                            {p.fullLabel}
                          </div>
                          <div className="flex items-center justify-between gap-5">
                            <span className="text-slate-500 dark:text-slate-400">
                              Cumulative
                            </span>
                            <span className="font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                              {formatMetric(p.cumulativeValue, true)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-5 mt-0.5">
                            <span className="text-slate-500 dark:text-slate-400">
                              Period Value
                            </span>
                            <span className="font-medium text-[#0F172A] dark:text-slate-200">
                              {formatMetric(p.periodValue, true)}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="cumulativeValue"
                    stroke="#7C3AED"
                    strokeWidth={2.5}
                    fill="url(#cumulativeGrowthGrad)"
                    dot={false}
                    activeDot={{
                      r: 5,
                      fill: '#7C3AED',
                      stroke: isDark ? '#111827' : '#FFFFFF',
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Category Contribution Stacked / Grouped Bar Chart */}
        <section
          aria-label="Category contribution chart"
          className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 transition-colors duration-200"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Layers
                    className="h-4 w-4 text-[#7C3AED] dark:text-[#C4B5FD]"
                    aria-hidden="true"
                  />
                  <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                    Category Contribution Breakdown
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {groupCategoryCol
                    ? `${selectedMetric} by ${groupCategoryCol}${
                        stackCategoryCol && stackCategoryCol !== groupCategoryCol
                          ? ` stacked by ${stackCategoryCol}`
                          : ''
                      }`
                    : 'No categorical dimensions detected'}
                </p>
              </div>

              {categoryColumns.length > 0 && (
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Group by category"
                    value={groupCategoryCol}
                    onChange={(e) => setGroupCategoryCol(e.target.value)}
                    className="h-8 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 px-2.5 text-xs font-medium text-[#0F172A] dark:text-slate-100 focus:border-[#7C3AED] focus:outline-none cursor-pointer"
                  >
                    {categoryColumns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  {categoryColumns.length > 1 && (
                    <select
                      aria-label="Stack by secondary category"
                      value={stackCategoryCol}
                      onChange={(e) => setStackCategoryCol(e.target.value)}
                      className="h-8 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 px-2.5 text-xs font-medium text-[#0F172A] dark:text-slate-100 focus:border-[#7C3AED] focus:outline-none cursor-pointer"
                    >
                      <option value="">No Stack</option>
                      {categoryColumns
                        .filter((c) => c.name !== groupCategoryCol)
                        .map((c) => (
                          <option key={c.name} value={c.name}>
                            Stack: {c.name}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 h-[280px] w-full">
            {stackedResult.points.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                No category columns available for stacked contribution.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stackedResult.points}
                  margin={{ top: 10, right: 8, left: -4, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={gridColor}
                  />
                  <XAxis
                    dataKey="category"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                    interval={0}
                    tickFormatter={(v: string) =>
                      v.length > 11 ? `${v.slice(0, 10)}…` : v
                    }
                    dy={6}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: tickColor, fontSize: 12 }}
                    tickFormatter={(v: number) =>
                      formatAxisMetricValue(
                        v,
                        metricFormat,
                        preferences.currencySymbol,
                        preferences.exchangeRates?.[preferences.currencySymbol]
                      )
                    }
                    width={60}
                  />
                  <Tooltip
                    cursor={{
                      fill: isDark
                        ? 'rgba(124, 58, 237, 0.12)'
                        : 'rgba(124, 58, 237, 0.06)',
                    }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div className="rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2.5 shadow-lg text-xs tabular-nums">
                          <div className="font-semibold text-[#0F172A] dark:text-slate-100 mb-1.5">
                            {String(label)}
                          </div>
                          <div className="space-y-1">
                            {payload.map((entry, idx) => (
                              <div
                                key={`${entry.name}-${idx}`}
                                className="flex items-center justify-between gap-5"
                              >
                                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: entry.color }}
                                  />
                                  <span>{String(entry.name)}</span>
                                </span>
                                <span className="font-semibold text-[#0F172A] dark:text-white">
                                  {formatMetric(Number(entry.value ?? 0), true)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }}
                  />
                  {stackedResult.stackKeys.length > 1 && (
                    <Legend
                      wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                    />
                  )}
                  {stackedResult.stackKeys.map((key, idx) => (
                    <Bar
                      key={key}
                      dataKey={key}
                      stackId={
                        stackedResult.stackKeys.length > 1 ? 'stack' : undefined
                      }
                      fill={STACK_COLORS[idx % STACK_COLORS.length]}
                      radius={
                        idx === stackedResult.stackKeys.length - 1
                          ? [6, 6, 0, 0]
                          : [0, 0, 0, 0]
                      }
                      maxBarSize={44}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* Pareto (80/20) Concentration Summary */}
      <section
        aria-label="Pareto 80/20 concentration summary"
        className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 transition-colors duration-200"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
              <PieChart className="h-[18px] w-[18px]" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                Pareto (80/20) Concentration Summary
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Measures how heavily {selectedMetric || 'value'} is
                concentrated among top {pareto?.basisLabel ?? 'records'}.
              </p>
            </div>
          </div>
        </div>

        {!pareto ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Insufficient positive numeric records to compute Pareto
            concentration.
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,42fr)_minmax(0,58fr)] gap-6">
            <div className="space-y-4">
              <div className="rounded-lg border border-[#7C3AED]/25 bg-[#7C3AED]/[0.04] dark:bg-[#7C3AED]/15 p-4">
                <div className="text-xs font-medium text-[#6D28D9] dark:text-[#C4B5FD]">
                  Top 20% Share ({pareto.top20Count} of {pareto.totalItems}{' '}
                  {pareto.basis === 'entities'
                    ? labels.entityPluralLabel.toLowerCase()
                    : 'records'}
                  )
                </div>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span className="text-3xl font-bold text-[#0F172A] dark:text-white tabular-nums">
                    {pareto.top20SharePct.toFixed(1)}%
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    ({formatMetric(pareto.top20Value)} of{' '}
                    {formatMetric(pareto.grandTotal)})
                  </span>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-[#7C3AED]"
                    style={{ width: `${Math.min(100, pareto.top20SharePct)}%` }}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed tabular-nums">
                <strong className="font-semibold text-[#0F172A] dark:text-slate-100">
                  {pareto.itemsFor80Share}
                </strong>{' '}
                of {pareto.totalItems}{' '}
                {pareto.basis === 'entities'
                  ? labels.entityPluralLabel.toLowerCase()
                  : 'records'}{' '}
                (
                <strong className="font-semibold text-[#0F172A] dark:text-slate-100">
                  {pareto.pctItemsFor80Share}%
                </strong>
                ) account for at least 80% of total{' '}
                {selectedMetric || 'metric value'}.
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Top Contributors & Cumulative Share
              </div>
              {pareto.topContributors.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100 dark:border-slate-800/70 last:border-b-0 text-xs tabular-nums"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-slate-400 dark:text-slate-500 w-5 shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="font-medium text-[#0F172A] dark:text-slate-100 truncate">
                      {item.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                      {formatMetric(item.value)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 w-12 text-right">
                      {item.sharePct.toFixed(1)}%
                    </span>
                    <span className="text-[#6D28D9] dark:text-[#C4B5FD] font-medium w-16 text-right">
                      Cum {item.cumulativePct.toFixed(0)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
