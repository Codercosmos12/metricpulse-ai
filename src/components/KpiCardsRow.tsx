import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { AreaChart, Area, ResponsiveContainer, Tooltip } from 'recharts';
import { KpiCardData } from '../types/analytics';
import { formatMetricValue } from '../utils/formatters';
import { usePreferences } from '../context/PreferencesContext';
import { WorkspacePreferences } from '../utils/workspacePreferences';

interface KpiCardsRowProps {
  kpis: KpiCardData[];
  isDark: boolean;
  isLoading?: boolean;
  preferences?: WorkspacePreferences;
}

export const KpiCardsRow: React.FC<KpiCardsRowProps> = ({
  kpis,
  isDark,
  isLoading = false,
  preferences,
}) => {
  const { preferences: ctxPrefs } = usePreferences();
  const activePrefs = preferences ?? ctxPrefs;
  if (isLoading) {
    return (
      <section
        aria-label="Loading key performance indicators"
        className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5"
      >
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 animate-pulse"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2 flex-1">
                <div className="h-4 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-3 w-36 rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
              <div className="h-6 w-16 rounded-full bg-slate-100 dark:bg-slate-800" />
            </div>
            <div className="mt-5 flex items-end justify-between gap-4">
              <div className="space-y-2">
                <div className="h-7 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-3 w-24 rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
              <div className="h-12 w-28 sm:w-32 rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
          </div>
        ))}
      </section>
    );
  }

  return (
    <section
      aria-label="Key performance indicators"
      className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5"
    >
      {kpis.map((kpi, idx) => {
        const isUp = kpi.trendDirection === 'up';
        const strokeColor = isUp ? '#7C3AED' : '#DC2626';
        const gradientId = `spark-${kpi.id}-${idx}`;

        return (
          <article
            key={`${kpi.id}-${kpi.title}-${idx}`}
            className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 transition-colors duration-200"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                  {kpi.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {kpi.periodLabel}
                </p>
              </div>

              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                  isUp
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                }`}
              >
                {isUp ? (
                  <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{kpi.deltaLabel}</span>
              </span>
            </div>

            <div className="mt-4 flex items-end justify-between gap-4">
              <div className="min-w-0">
                <div className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#0F172A] dark:text-white tabular-nums leading-none">
                  {kpi.formattedValue}
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {kpi.deltaContext}
                </p>
              </div>

              {/* Mini Sparkline */}
              <div className="h-12 w-28 sm:w-32 shrink-0" aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={kpi.sparkline}
                    margin={{ top: 4, right: 2, left: 2, bottom: 2 }}
                  >
                    <defs>
                      <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor={strokeColor}
                          stopOpacity={isDark ? 0.3 : 0.18}
                        />
                        <stop
                          offset="100%"
                          stopColor={strokeColor}
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <Tooltip
                      cursor={{
                        stroke: isDark ? '#475569' : '#CBD5E1',
                        strokeWidth: 1,
                      }}
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const point = payload[0].payload as {
                          label: string;
                          value: number;
                        };
                        const formatted = kpi.unitPrefix
                          ? formatMetricValue(
                              point.value,
                              'currency',
                              activePrefs.currencySymbol,
                              activePrefs.compactNumbers,
                              { exchangeRates: activePrefs.exchangeRates }
                            )
                          : kpi.unitSuffix === '%'
                          ? formatMetricValue(
                              point.value,
                              'percent',
                              activePrefs.currencySymbol,
                              activePrefs.compactNumbers
                            )
                          : formatMetricValue(
                              point.value,
                              'number',
                              activePrefs.currencySymbol,
                              activePrefs.compactNumbers
                            );
                        return (
                          <div className="rounded-md border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] shadow-sm tabular-nums">
                            <span className="text-slate-500 dark:text-slate-400 mr-1.5">
                              {point.label}:
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatted}
                            </span>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke={strokeColor}
                      strokeWidth={2}
                      fill={`url(#${gradientId})`}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
};
