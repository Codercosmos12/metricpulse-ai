import React, { useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  ChevronDown,
  AlertTriangle,
  TrendingUp,
  Activity,
  Zap,
  ArrowRight,
} from 'lucide-react';
import {
  ExecutiveBriefing,
  InsightFilterRule,
  InsightType,
} from '../services/geminiInsightsService';

interface AiInsightsPanelProps {
  briefing: ExecutiveBriefing;
  isLoading: boolean;
  isRegenerating: boolean;
  onRegenerate: () => void;
  onApplyFilterRule: (rule: InsightFilterRule) => void;
  activeFilter: { column: string; value: string } | null;
}

const INSIGHT_STYLES: Record<
  InsightType,
  {
    label: string;
    container: string;
    badge: string;
    button: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  warning: {
    label: 'Warning',
    container:
      'border-amber-200/80 dark:border-amber-900/50 bg-amber-50/45 dark:bg-amber-950/20',
    badge:
      'text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-900/40',
    button:
      'text-amber-800 dark:text-amber-200 border-amber-200/90 dark:border-amber-800/70 bg-white/80 dark:bg-slate-900/60 hover:bg-amber-100/60 dark:hover:bg-amber-900/40',
    icon: AlertTriangle,
  },
  opportunity: {
    label: 'Opportunity',
    container:
      'border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/45 dark:bg-emerald-950/20',
    badge:
      'text-emerald-700 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-900/40',
    button:
      'text-emerald-800 dark:text-emerald-200 border-emerald-200/90 dark:border-emerald-800/70 bg-white/80 dark:bg-slate-900/60 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40',
    icon: TrendingUp,
  },
  trend: {
    label: 'Trend',
    container:
      'border-violet-200/80 dark:border-violet-900/50 bg-violet-50/45 dark:bg-violet-950/20',
    badge:
      'text-[#6D28D9] dark:text-[#DDD6FE] bg-violet-100/80 dark:bg-violet-900/40',
    button:
      'text-[#6D28D9] dark:text-[#DDD6FE] border-violet-200/90 dark:border-violet-800/70 bg-white/80 dark:bg-slate-900/60 hover:bg-violet-100/60 dark:hover:bg-violet-900/40',
    icon: Activity,
  },
  anomaly: {
    label: 'Anomaly',
    container:
      'border-rose-200/80 dark:border-rose-900/50 bg-rose-50/45 dark:bg-rose-950/20',
    badge:
      'text-rose-700 dark:text-rose-300 bg-rose-100/80 dark:bg-rose-900/40',
    button:
      'text-rose-800 dark:text-rose-200 border-rose-200/90 dark:border-rose-800/70 bg-white/80 dark:bg-slate-900/60 hover:bg-rose-100/60 dark:hover:bg-rose-900/40',
    icon: Zap,
  },
};

export const AiInsightsPanel: React.FC<AiInsightsPanelProps> = ({
  briefing,
  isLoading,
  isRegenerating,
  onRegenerate,
  onApplyFilterRule,
  activeFilter,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const gridClass =
    briefing.insights.length === 4
      ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4'
      : 'grid-cols-1 md:grid-cols-3';

  return (
    <section
      aria-label="AI Executive Briefing"
      className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] transition-colors duration-200 overflow-hidden"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD] mt-0.5">
            <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-semibold text-[#0F172A] dark:text-slate-100">
                AI Executive Briefing
              </h2>
            </div>
            {isLoading ? (
              <div className="mt-1.5 h-3.5 w-72 max-w-full rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            ) : (
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                {briefing.headline}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={onRegenerate}
            disabled={isLoading || isRegenerating}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#7C3AED] dark:text-[#C4B5FD] ${
                isRegenerating || isLoading ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            />
            <span>{isRegenerating ? 'Refreshing...' : 'Regenerate'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-expanded={!isCollapsed}
            aria-label={
              isCollapsed
                ? 'Expand AI Executive Briefing'
                : 'Collapse AI Executive Briefing'
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                isCollapsed ? '' : 'rotate-180'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Collapsible Insight Grid */}
      {!isCollapsed && (
        <div className="border-t border-slate-100 dark:border-slate-800/80 px-5 py-4 sm:px-6 sm:py-5">
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 animate-pulse"
                >
                  <div className="h-4 w-20 rounded-full bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
                  <div className="h-3 w-4/5 rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
              ))}
            </div>
          ) : (
            <div className={`grid ${gridClass} gap-3.5`}>
              {briefing.insights.map((insight, idx) => {
                const style = INSIGHT_STYLES[insight.type];
                const Icon = style.icon;
                const isActiveRule =
                  Boolean(insight.filterRule) &&
                  activeFilter?.column === insight.filterRule?.column &&
                  activeFilter?.value.toLowerCase() ===
                    insight.filterRule?.value.toLowerCase();

                return (
                  <article
                    key={`${insight.title}-${idx}`}
                    className={`flex flex-col justify-between rounded-xl border p-4 transition-colors duration-150 ${style.container}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}
                        >
                          <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{style.label}</span>
                        </span>
                      </div>

                      <h3 className="mt-2.5 text-sm font-semibold text-[#0F172A] dark:text-slate-100 leading-snug">
                        {insight.title}
                      </h3>

                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed tabular-nums">
                        {insight.description}
                      </p>
                    </div>

                    {insight.filterRule && insight.actionLabel && (
                      <div className="mt-3.5 pt-2.5 border-t border-black/5 dark:border-white/5">
                        <button
                          type="button"
                          onClick={() => onApplyFilterRule(insight.filterRule!)}
                          aria-pressed={isActiveRule}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            isActiveRule
                              ? 'bg-[#7C3AED] text-white border-[#7C3AED] hover:bg-[#6D28D9]'
                              : style.button
                          }`}
                        >
                          <span>
                            {isActiveRule
                              ? `Filtered: ${insight.filterRule.value}`
                              : insight.actionLabel}
                          </span>
                          <ArrowRight className="h-3 w-3 shrink-0" />
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
