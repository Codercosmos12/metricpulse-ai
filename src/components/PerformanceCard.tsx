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
  Cell,
} from 'recharts';
import { DashboardConfig } from '../services/geminiDashboardMapper';
import { DatasetProfile, MetricFormat } from '../utils/columnProfiler';
import { ParsedDataset } from '../utils/csvParser';
import {
  ChartTimeframe,
  buildTopEntitiesSeries,
  buildTrendSeries,
} from '../utils/chartAggregator';
import {
  formatAxisMetricValue,
  formatMetricValue,
  WorkspacePreferences,
} from '../utils/formatters';
import { usePreferences } from '../context/PreferencesContext';

interface PerformanceCardProps {
  dataset: ParsedDataset;
  profile: DatasetProfile;
  config: DashboardConfig;
  isDark: boolean;
  isLoading?: boolean;
  preferences?: WorkspacePreferences;
}

const TIMEFRAMES: ChartTimeframe[] = ['7D', '30D', '12M', 'ALL'];

function formatMetricNumber(
  value: number,
  format: MetricFormat,
  prefs: WorkspacePreferences
): string {
  return formatMetricValue(
    value,
    format,
    prefs.currencySymbol,
    prefs.compactNumbers,
    { exchangeRates: prefs.exchangeRates }
  );
}

export const PerformanceCard: React.FC<PerformanceCardProps> = ({
  dataset,
  profile,
  config,
  isDark,
  isLoading = false,
  preferences,
}) => {
  const { preferences: ctxPrefs } = usePreferences();
  const activePrefs = preferences ?? ctxPrefs;
  const { title, dateColumn, primaryMetricColumn, secondaryMetricColumn } =
    config.trendChart;

  const [activeTab, setActiveTab] = useState<'primary' | 'secondary'>(
    'primary'
  );
  const [timeframe, setTimeframe] = useState<ChartTimeframe>('ALL');

  const hasSecondary =
    Boolean(secondaryMetricColumn) &&
    secondaryMetricColumn !== primaryMetricColumn;

  // Reset to primary tab cleanly when switching datasets or if secondary disappears
  useEffect(() => {
    setActiveTab('primary');
  }, [dataset.id, primaryMetricColumn, secondaryMetricColumn]);

  const activeMetricColumn =
    activeTab === 'secondary' && hasSecondary
      ? secondaryMetricColumn
      : primaryMetricColumn;

  const primaryFormat: MetricFormat =
    profile.columns.find((c) => c.name === primaryMetricColumn)?.format ??
    'number';
  const secondaryFormat: MetricFormat =
    profile.columns.find((c) => c.name === secondaryMetricColumn)?.format ??
    'number';
  const activeFormat: MetricFormat =
    activeTab === 'secondary' && hasSecondary ? secondaryFormat : primaryFormat;

  const trendResult = useMemo(
    () =>
      buildTrendSeries({
        rows: dataset.rows,
        dateColumn,
        primaryMetricColumn,
        secondaryMetricColumn: hasSecondary ? secondaryMetricColumn : '',
        timeframe,
        primaryFormat,
        secondaryFormat,
      }),
    [
      dataset.rows,
      dateColumn,
      primaryMetricColumn,
      hasSecondary,
      secondaryMetricColumn,
      timeframe,
      primaryFormat,
      secondaryFormat,
    ]
  );

  const isNoDateFallback = !dateColumn || trendResult.points.length === 0;

  const topEntitiesResult = useMemo(() => {
    if (!isNoDateFallback) return null;
    const labelCol =
      config.tableConfig.primaryEntityColumn ||
      profile.columns.find((c) => c.type === 'identifier' || c.type === 'category')
        ?.name ||
      dataset.headers[0] ||
      '';

    return buildTopEntitiesSeries({
      rows: dataset.rows,
      labelColumn: labelCol,
      secondaryLabelColumn: config.tableConfig.secondaryEntityColumn,
      primaryMetricColumn,
      secondaryMetricColumn: hasSecondary ? secondaryMetricColumn : '',
      sortBy: activeTab === 'secondary' && hasSecondary ? 'secondary' : 'primary',
      limit: 10,
    });
  }, [
    isNoDateFallback,
    dataset.rows,
    dataset.headers,
    profile.columns,
    config.tableConfig.primaryEntityColumn,
    config.tableConfig.secondaryEntityColumn,
    primaryMetricColumn,
    hasSecondary,
    secondaryMetricColumn,
    activeTab,
  ]);

  if (isLoading) {
    return (
      <section
        aria-label="Loading performance chart"
        className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 animate-pulse"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-5 w-36 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-3 w-52 rounded bg-slate-100 dark:bg-slate-800/70" />
          </div>
          <div className="h-8 w-44 rounded-lg bg-slate-100 dark:bg-slate-800" />
        </div>
        <div className="mt-6 h-[280px] w-full rounded-xl bg-slate-100 dark:bg-slate-800/60" />
      </section>
    );
  }

  const gridColor = isDark ? '#1E293B' : '#F1F5F9';
  const tickColor = isDark ? '#94A3B8' : '#64748B';

  const activeStats = isNoDateFallback
    ? topEntitiesResult?.stats ?? {
        rangeTotal: 0,
        rangeAverage: 0,
        endVsStartPercentChange: 0,
        pointCount: 0,
      }
    : activeTab === 'secondary' && hasSecondary
    ? trendResult.secondaryStats
    : trendResult.primaryStats;

  const activeDataKey =
    activeTab === 'secondary' && hasSecondary ? 'secondaryValue' : 'primaryValue';

  const formatYAxis = (value: number) =>
    formatAxisMetricValue(
      value,
      activeFormat,
      activePrefs.currencySymbol,
      activePrefs.exchangeRates?.[activePrefs.currencySymbol]
    );

  const deltaPositive = activeStats.endVsStartPercentChange >= 0;
  const deltaText = `${deltaPositive ? '+' : ''}${activeStats.endVsStartPercentChange.toFixed(
    1
  )}% end vs start`;

  return (
    <section
      aria-label="Performance chart"
      className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 transition-colors duration-200"
    >
      {/* Header Row */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100 truncate">
              {isNoDateFallback ? `Top ${activeMetricColumn || 'Records'}` : title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {isNoDateFallback
                ? `Top 10 entries ranked by ${activeMetricColumn || 'value'} (no date column detected)`
                : trendResult.anchorDateLabel
                ? `Anchored to latest entry (${trendResult.anchorDateLabel}) · ${
                    trendResult.granularity === 'month' ? 'Monthly' : 'Daily'
                  } view`
                : 'Chronological metric performance'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Dynamic Metric Toggle Tabs */}
            {primaryMetricColumn && (
              <div
                role="tablist"
                aria-label="Chart metric"
                className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800/80 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'primary'}
                  onClick={() => setActiveTab('primary')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'primary'
                      ? 'bg-white dark:bg-slate-900 text-[#6D28D9] dark:text-[#C4B5FD] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {primaryMetricColumn}
                </button>

                {hasSecondary && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'secondary'}
                    onClick={() => setActiveTab('secondary')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'secondary'
                        ? 'bg-white dark:bg-slate-900 text-[#6D28D9] dark:text-[#C4B5FD] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {secondaryMetricColumn}
                  </button>
                )}
              </div>
            )}

            {/* Timeframe Pills (hidden when no dateColumn fallback is active) */}
            {!isNoDateFallback && (
              <div
                role="group"
                aria-label="Timeframe"
                className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-0.5"
              >
                {TIMEFRAMES.map((tf) => {
                  const isActive = timeframe === tf;
                  return (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTimeframe(tf)}
                      aria-pressed={isActive}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-[#7C3AED] text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {tf}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Summary Stat Line */}
        <div className="mt-5 flex flex-wrap items-baseline justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <span className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white tabular-nums">
              {formatMetricNumber(activeStats.rangeTotal, activeFormat, activePrefs)}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {activeFormat === 'percent' ? 'Range average' : 'Range total'}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
              ·
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              Avg {formatMetricNumber(activeStats.rangeAverage, activeFormat, activePrefs)}
            </span>
            {!isNoDateFallback && (
              <>
                <span
                  aria-hidden="true"
                  className="text-slate-300 dark:text-slate-700"
                >
                  ·
                </span>
                <span
                  className={`text-xs font-medium tabular-nums ${
                    deltaPositive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {deltaText}
                </span>
              </>
            )}
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {isNoDateFallback
              ? `Top ${topEntitiesResult?.points.length ?? 0} entries`
              : `${trendResult.points.length} ${
                  trendResult.granularity === 'month' ? 'months' : 'data points'
                }`}
          </div>
        </div>
      </div>

      {/* Chart Viewport */}
      <div className="mt-4 h-[265px] w-full">
        {dataset.rows.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
            No matching records in the current filter scope to plot on the chart.
          </div>
        ) : !primaryMetricColumn ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            No numeric metric column detected for charting.
          </div>
        ) : isNoDateFallback && topEntitiesResult ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={topEntitiesResult.points}
              margin={{ top: 10, right: 8, left: -8, bottom: 8 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={gridColor}
              />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fill: tickColor, fontSize: 11 }}
                interval={0}
                tickFormatter={(val: string) =>
                  val.length > 12 ? `${val.slice(0, 11)}…` : val
                }
                dy={6}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: tickColor, fontSize: 12 }}
                tickFormatter={formatYAxis}
                width={56}
              />
              <Tooltip
                cursor={{ fill: isDark ? 'rgba(124, 58, 237, 0.1)' : 'rgba(124, 58, 237, 0.06)' }}
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const point = payload[0].payload as {
                    name: string;
                    secondaryLabel?: string;
                    primaryValue: number;
                    secondaryValue: number;
                  };
                  const val =
                    activeTab === 'secondary' && hasSecondary
                      ? point.secondaryValue
                      : point.primaryValue;
                  return (
                    <div className="rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-3.5 py-2.5 shadow-lg text-xs">
                      <div className="font-semibold text-[#0F172A] dark:text-slate-100">
                        {point.name}
                      </div>
                      {point.secondaryLabel && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                          {point.secondaryLabel}
                        </div>
                      )}
                      <div className="mt-1 flex items-center justify-between gap-4 tabular-nums">
                        <span className="text-slate-500 dark:text-slate-400">
                          {activeMetricColumn}
                        </span>
                        <span className="font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                          {formatMetricNumber(val, activeFormat, activePrefs)}
                        </span>
                      </div>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey={activeDataKey}
                radius={[6, 6, 0, 0]}
                maxBarSize={42}
                animationDuration={350}
              >
                {topEntitiesResult.points.map((_, idx) => (
                  <Cell
                    key={idx}
                    fill={idx === 0 ? '#6D28D9' : '#7C3AED'}
                    fillOpacity={Math.max(0.55, 1 - idx * 0.04)}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={trendResult.points}
              margin={{ top: 10, right: 8, left: -8, bottom: 0 }}
            >
              <defs>
                <linearGradient id="performanceGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="#7C3AED"
                    stopOpacity={isDark ? 0.28 : 0.16}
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
                tick={{ fill: tickColor, fontSize: 12 }}
                dy={8}
                minTickGap={20}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: tickColor, fontSize: 12 }}
                tickFormatter={formatYAxis}
                width={56}
                domain={
                  activeFormat === 'percent'
                    ? ['dataMin - 0.3', 'dataMax + 0.3']
                    : ['auto', 'auto']
                }
              />
              <Tooltip
                cursor={{
                  stroke: isDark ? '#475569' : '#CBD5E1',
                  strokeWidth: 1,
                  strokeDasharray: '4 4',
                }}
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const point = payload[0].payload as {
                    fullLabel: string;
                    primaryValue: number;
                    secondaryValue: number;
                    rowCount: number;
                  };
                  const val =
                    activeTab === 'secondary' && hasSecondary
                      ? point.secondaryValue
                      : point.primaryValue;

                  return (
                    <div className="rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-3.5 py-2.5 shadow-lg text-xs">
                      <div className="font-semibold text-[#0F172A] dark:text-slate-100 mb-1.5">
                        {point.fullLabel}
                      </div>
                      <div className="space-y-1 tabular-nums">
                        <div className="flex items-center justify-between gap-6">
                          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                            <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
                            {activeMetricColumn}
                          </span>
                          <span className="font-semibold text-[#0F172A] dark:text-white">
                            {formatMetricNumber(val, activeFormat, activePrefs)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-6 text-slate-500 dark:text-slate-400">
                          <span>Records</span>
                          <span>{point.rowCount}</span>
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey={activeDataKey}
                stroke="#7C3AED"
                strokeWidth={2.5}
                fill="url(#performanceGradient)"
                dot={trendResult.points.length <= 12 ? { r: 3, fill: '#7C3AED' } : false}
                activeDot={{
                  r: 5,
                  fill: '#7C3AED',
                  stroke: isDark ? '#111827' : '#FFFFFF',
                  strokeWidth: 2,
                }}
                animationDuration={350}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
};
