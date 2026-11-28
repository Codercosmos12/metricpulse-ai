import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  ScatterChart,
  Scatter,
  ZAxis,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { BarChart3, Activity, ScatterChart as ScatterIcon } from 'lucide-react';
import { DashboardConfig } from '../../services/geminiDashboardMapper';
import { DatasetProfile, MetricFormat } from '../../utils/columnProfiler';
import { ParsedDataset } from '../../utils/csvParser';
import {
  buildColumnHealthMatrix,
  buildCustomChartSeries,
} from '../../utils/viewAnalyticsEngine';
import {
  WorkspacePreferences,
  formatAxisMetricValue,
  formatMetricValue,
} from '../../utils/formatters';
import { usePreferences } from '../../context/PreferencesContext';

interface AnalyticsViewProps {
  dataset: ParsedDataset;
  profile: DatasetProfile;
  config: DashboardConfig;
  isDark: boolean;
  preferences?: WorkspacePreferences;
}

type ChartMode = 'bar' | 'area' | 'scatter';
type AggregationMode = 'sum' | 'avg' | 'count';

const TYPE_STYLE: Record<string, string> = {
  metric:
    'text-[#6D28D9] dark:text-[#C4B5FD] bg-[#7C3AED]/10 dark:bg-[#7C3AED]/20',
  date: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-500/15',
  category:
    'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15',
  identifier:
    'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
};

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  dataset,
  profile,
  config,
  isDark,
  preferences: propPreferences,
}) => {
  const { preferences: ctxPreferences } = usePreferences();
  const preferences = propPreferences ?? ctxPreferences;
  const activeRate = preferences.exchangeRates?.[preferences.currencySymbol];
  // X-axis options: category or date columns (fallback to all headers if dataset has neither)
  const xAxisOptions = useMemo(() => {
    const catOrDate = profile.columns.filter(
      (c) => c.type === 'category' || c.type === 'date'
    );
    return catOrDate.length > 0 ? catOrDate : profile.columns;
  }, [profile.columns]);

  // Y-axis options: metric columns
  const yAxisOptions = useMemo(
    () => profile.columns.filter((c) => c.type === 'metric'),
    [profile.columns]
  );

  const [xColumn, setXColumn] = useState<string>(
    () =>
      config.categoryBreakdown.categoryColumn ||
      config.trendChart.dateColumn ||
      xAxisOptions[0]?.name ||
      ''
  );
  const [yColumn, setYColumn] = useState<string>(
    () =>
      config.trendChart.primaryMetricColumn || yAxisOptions[0]?.name || ''
  );
  const [chartMode, setChartMode] = useState<ChartMode>('bar');
  const [aggregation, setAggregation] = useState<AggregationMode>(() =>
    yAxisOptions.length > 0 ? 'sum' : 'count'
  );

  // Sync defaults cleanly when dataset or config changes
  useEffect(() => {
    const nextX =
      (config.categoryBreakdown.categoryColumn &&
        xAxisOptions.some(
          (c) => c.name === config.categoryBreakdown.categoryColumn
        ) &&
        config.categoryBreakdown.categoryColumn) ||
      (config.trendChart.dateColumn &&
        xAxisOptions.some((c) => c.name === config.trendChart.dateColumn) &&
        config.trendChart.dateColumn) ||
      xAxisOptions[0]?.name ||
      '';

    const nextY =
      (config.trendChart.primaryMetricColumn &&
        yAxisOptions.some(
          (c) => c.name === config.trendChart.primaryMetricColumn
        ) &&
        config.trendChart.primaryMetricColumn) ||
      yAxisOptions[0]?.name ||
      '';

    setXColumn(nextX);
    setYColumn(nextY);
    setAggregation(nextY ? 'sum' : 'count');
  }, [
    dataset.id,
    config.categoryBreakdown.categoryColumn,
    config.trendChart.dateColumn,
    config.trendChart.primaryMetricColumn,
    xAxisOptions,
    yAxisOptions,
  ]);

  const yColProfile = useMemo(
    () => profile.columns.find((c) => c.name === yColumn),
    [profile.columns, yColumn]
  );

  const effectiveAgg: AggregationMode = !yColumn
    ? 'count'
    : yColProfile?.format === 'percent' && aggregation === 'sum'
    ? 'avg'
    : aggregation;

  const yFormat: MetricFormat =
    effectiveAgg === 'count' ? 'number' : yColProfile?.format ?? 'number';

  const chartResult = useMemo(
    () =>
      buildCustomChartSeries({
        dataset,
        profile,
        xColumn,
        yColumn,
        aggregation: effectiveAgg,
      }),
    [dataset, profile, xColumn, yColumn, effectiveAgg]
  );

  const healthRows = useMemo(
    () => buildColumnHealthMatrix(dataset, profile),
    [dataset, profile]
  );

  const gridColor = isDark ? '#1E293B' : '#F1F5F9';
  const tickColor = isDark ? '#94A3B8' : '#64748B';

  const avgCompleteness = useMemo(() => {
    if (healthRows.length === 0) return 100;
    return (
      healthRows.reduce((acc, r) => acc + r.completenessPct, 0) /
      healthRows.length
    );
  }, [healthRows]);

  return (
    <div className="space-y-6">
      {/* Custom Chart Builder */}
      <section
        aria-label="Custom chart builder"
        className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 transition-colors duration-200"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
              Custom Distribution & Correlation Explorer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pair any category or date column with any numeric metric across{' '}
              {dataset.name}.
            </p>
          </div>

          {/* Chart Type Switcher */}
          <div
            role="group"
            aria-label="Chart visualization type"
            className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-1 self-start"
          >
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              aria-pressed={chartMode === 'bar'}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'bar'
                  ? 'bg-[#7C3AED] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bar Chart</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('area')}
              aria-pressed={chartMode === 'area'}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'area'
                  ? 'bg-[#7C3AED] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Area Chart</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('scatter')}
              aria-pressed={chartMode === 'scatter'}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'scatter'
                  ? 'bg-[#7C3AED] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <ScatterIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Scatter Comparison</span>
            </button>
          </div>
        </div>

        {/* Axis & Aggregation Controls */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3 pb-5 border-b border-slate-100 dark:border-slate-800/80">
          <label className="block">
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              X-Axis (Category or Date)
            </span>
            <select
              value={xColumn}
              onChange={(e) => setXColumn(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 px-3 text-sm font-medium text-[#0F172A] dark:text-slate-100 focus:border-[#7C3AED] focus:outline-none transition-colors cursor-pointer"
            >
              {xAxisOptions.map((col) => (
                <option key={col.name} value={col.name}>
                  {col.name} ({col.type})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Y-Axis (Metric)
            </span>
            <select
              value={yColumn}
              onChange={(e) => setYColumn(e.target.value)}
              disabled={yAxisOptions.length === 0}
              className="h-10 w-full rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 px-3 text-sm font-medium text-[#0F172A] dark:text-slate-100 focus:border-[#7C3AED] focus:outline-none transition-colors cursor-pointer disabled:opacity-50"
            >
              {yAxisOptions.length === 0 ? (
                <option value="">Record Count (no numeric column)</option>
              ) : (
                yAxisOptions.map((col) => (
                  <option key={col.name} value={col.name}>
                    {col.name} ({col.format ?? 'number'})
                  </option>
                ))
              )}
            </select>
          </label>

          <div>
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Aggregation
            </span>
            <div
              role="group"
              aria-label="Metric aggregation"
              className="grid grid-cols-3 h-10 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 p-1"
            >
              {(['sum', 'avg', 'count'] as AggregationMode[]).map((mode) => {
                const disabled = !yColumn && mode !== 'count';
                const active = effectiveAgg === mode;
                const label =
                  mode === 'sum' ? 'Sum' : mode === 'avg' ? 'Mean' : 'Count';
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={disabled}
                    onClick={() => setAggregation(mode)}
                    className={`rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-[#6D28D9] dark:text-[#C4B5FD] shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quick Summary Stats */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span>
              Groups:{' '}
              <strong className="font-semibold text-[#0F172A] dark:text-slate-100">
                {chartResult.groupCount}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Peak:{' '}
              <strong className="font-semibold text-[#0F172A] dark:text-slate-100">
                {chartResult.peakLabel}
              </strong>{' '}
              (
              {formatMetricValue(
                chartResult.peakValue,
                yFormat,
                preferences.currencySymbol,
                preferences.compactNumbers,
                { exchangeRate: activeRate }
              )}
              )
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Group Mean:{' '}
              <strong className="font-semibold text-[#0F172A] dark:text-slate-100">
                {formatMetricValue(
                  chartResult.average,
                  yFormat,
                  preferences.currencySymbol,
                  preferences.compactNumbers,
                  { exchangeRate: activeRate }
                )}
              </strong>
            </span>
          </div>
          {chartMode === 'scatter' && (
            <span className="text-slate-500 dark:text-slate-400">
              Volume (records) vs. {effectiveAgg === 'count' ? 'Count' : yColumn} per{' '}
              {xColumn}
            </span>
          )}
        </div>

        {/* Recharts Viewport */}
        <div className="mt-4 h-[310px] w-full">
          {chartResult.points.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              No chartable records found for the selected columns.
            </div>
          ) : chartMode === 'bar' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartResult.points}
                margin={{ top: 10, right: 12, left: -4, bottom: 8 }}
              >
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
                  minTickGap={14}
                  tickFormatter={(v: string) =>
                    v.length > 14 ? `${v.slice(0, 13)}…` : v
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
                      yFormat,
                      preferences.currencySymbol,
                      activeRate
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
                            {effectiveAgg === 'count'
                              ? 'Records'
                              : `${yColumn} (${effectiveAgg})`}
                          </span>
                          <span className="font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                            {formatMetricValue(
                              p.value,
                              yFormat,
                              preferences.currencySymbol,
                              preferences.compactNumbers,
                              { allowDecimals: true, exchangeRate: activeRate }
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-5 text-slate-500 dark:text-slate-400 mt-0.5">
                          <span>Records in group</span>
                          <span>{p.count.toLocaleString()}</span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="value"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                  animationDuration={300}
                >
                  {chartResult.points.map((_, idx) => (
                    <Cell
                      key={idx}
                      fill={idx === 0 ? '#6D28D9' : '#7C3AED'}
                      fillOpacity={
                        chartResult.isDateAxis
                          ? 0.88
                          : Math.max(0.5, 1 - idx * 0.03)
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : chartMode === 'area' ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartResult.points}
                margin={{ top: 10, right: 12, left: -4, bottom: 8 }}
              >
                <defs>
                  <linearGradient id="customExplorerGradient" x1="0" y1="0" x2="0" y2="1">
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
                  minTickGap={16}
                  dy={6}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: tickColor, fontSize: 12 }}
                  tickFormatter={(v: number) =>
                    formatAxisMetricValue(
                      v,
                      yFormat,
                      preferences.currencySymbol,
                      activeRate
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
                            {effectiveAgg === 'count' ? 'Records' : yColumn}
                          </span>
                          <span className="font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                            {formatMetricValue(
                              p.value,
                              yFormat,
                              preferences.currencySymbol,
                              preferences.compactNumbers,
                              { allowDecimals: true, exchangeRate: activeRate }
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-5 text-slate-500 dark:text-slate-400 mt-0.5">
                          <span>Records</span>
                          <span>{p.count.toLocaleString()}</span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#7C3AED"
                  strokeWidth={2.5}
                  fill="url(#customExplorerGradient)"
                  dot={chartResult.points.length <= 16 ? { r: 3, fill: '#7C3AED' } : false}
                  activeDot={{
                    r: 5,
                    fill: '#7C3AED',
                    stroke: isDark ? '#111827' : '#FFFFFF',
                    strokeWidth: 2,
                  }}
                  animationDuration={300}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 18, left: -4, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis
                  type="number"
                  dataKey="count"
                  name="Records"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: tickColor, fontSize: 12 }}
                  allowDecimals={false}
                />
                <YAxis
                  type="number"
                  dataKey="value"
                  name={yColumn || 'Count'}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: tickColor, fontSize: 12 }}
                  tickFormatter={(v: number) =>
                    formatAxisMetricValue(
                      v,
                      yFormat,
                      preferences.currencySymbol,
                      activeRate
                    )
                  }
                  width={60}
                />
                <ZAxis type="number" dataKey="average" range={[90, 420]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload;
                    return (
                      <div className="rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2.5 shadow-lg text-xs tabular-nums">
                        <div className="font-semibold text-[#0F172A] dark:text-slate-100 mb-1">
                          {p.fullLabel}
                        </div>
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between gap-5">
                            <span className="text-slate-500 dark:text-slate-400">
                              {effectiveAgg === 'count'
                                ? 'Records'
                                : `${yColumn} (${effectiveAgg})`}
                            </span>
                            <span className="font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                              {formatMetricValue(
                                p.value,
                                yFormat,
                                preferences.currencySymbol,
                                preferences.compactNumbers,
                                { allowDecimals: true, exchangeRate: activeRate }
                              )}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-5 text-slate-500 dark:text-slate-400">
                            <span>Record Count</span>
                            <span>{p.count.toLocaleString()}</span>
                          </div>
                          {yColumn && (
                            <div className="flex items-center justify-between gap-5 text-slate-500 dark:text-slate-400">
                              <span>Mean per record</span>
                              <span>
                                {formatMetricValue(
                                  p.average,
                                  yColProfile?.format ?? 'number',
                                  preferences.currencySymbol,
                                  preferences.compactNumbers,
                                  {
                                    allowDecimals: true,
                                    exchangeRate: activeRate,
                                  }
                                )}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter
                  data={chartResult.points}
                  fill="#7C3AED"
                  fillOpacity={0.82}
                />
              </ScatterChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Column Health & Data Quality Matrix */}
      <section
        aria-label="Column health and data quality matrix"
        className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] overflow-hidden transition-colors duration-200"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-5 py-4 sm:px-6 border-b border-[#E2E8F0] dark:border-slate-800/90">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
              Column Health & Data Quality Matrix
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {healthRows.length} profiled columns ·{' '}
              {avgCompleteness.toFixed(1)}% average completeness across{' '}
              {dataset.rowCount.toLocaleString()} rows
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-slate-800/90 bg-slate-50/70 dark:bg-slate-900/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 pl-5 pr-3 sm:pl-6 whitespace-nowrap">Column</th>
                <th className="px-3 py-3 whitespace-nowrap">Inferred Type</th>
                <th className="px-3 py-3 whitespace-nowrap">Completeness</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Unique</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Min</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Mean</th>
                <th className="py-3 pl-3 pr-5 sm:pr-6 text-right whitespace-nowrap">
                  Max / Range
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {healthRows.map((row) => {
                const fmt = row.format ?? 'number';
                const badgeClass =
                  TYPE_STYLE[row.type] ?? TYPE_STYLE.identifier;
                return (
                  <tr
                    key={row.name}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 pl-5 pr-3 sm:pl-6 font-medium text-[#0F172A] dark:text-slate-100 whitespace-nowrap">
                      {row.name}
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${badgeClass}`}
                      >
                        {row.type}
                        {row.format ? ` · ${row.format}` : ''}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              row.completenessPct >= 95
                                ? 'bg-emerald-500'
                                : row.completenessPct >= 75
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${row.completenessPct}%` }}
                          />
                        </div>
                        <span className="text-xs font-medium text-[#0F172A] dark:text-slate-200 tabular-nums">
                          {row.completenessPct.toFixed(1)}%
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                          ({row.nonEmptyCount}/{dataset.rowCount})
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-right text-xs sm:text-sm text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {row.uniqueCount.toLocaleString()}
                    </td>
                    <td className="px-3 py-3.5 text-right text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {row.min !== null
                        ? formatMetricValue(
                            row.min,
                            fmt,
                            preferences.currencySymbol,
                            preferences.compactNumbers,
                            { allowDecimals: true, exchangeRate: activeRate }
                          )
                        : '—'}
                    </td>
                    <td className="px-3 py-3.5 text-right text-xs sm:text-sm font-medium text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap">
                      {row.mean !== null
                        ? formatMetricValue(
                            row.mean,
                            fmt,
                            preferences.currencySymbol,
                            preferences.compactNumbers,
                            { allowDecimals: true, exchangeRate: activeRate }
                          )
                        : '—'}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 sm:pr-6 text-right text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {row.max !== null
                        ? formatMetricValue(
                            row.max,
                            fmt,
                            preferences.currencySymbol,
                            preferences.compactNumbers,
                            { allowDecimals: true, exchangeRate: activeRate }
                          )
                        : row.dateRangeLabel ?? '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
