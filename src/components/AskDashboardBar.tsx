import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  ArrowRight,
  X,
  RotateCcw,
  Loader2,
  Filter,
  Calculator,
} from 'lucide-react';
import {
  DashboardQueryPlan,
  FilterOperator,
  QueryExecutionResult,
} from '../utils/nlQueryEngine';
import { DatasetProfile } from '../utils/columnProfiler';
import { formatMetricValue } from '../utils/formatters';
import { usePreferences } from '../context/PreferencesContext';

interface AskDashboardBarProps {
  datasetId: string;
  totalRowCount: number;
  profile?: DatasetProfile;
  suggestedQuestions: string[];
  activePlan: DashboardQueryPlan | null;
  activeResult: QueryExecutionResult | null;
  querySource?: 'gemini' | 'fallback' | null;
  queryNotice?: string | null;
  isQuerying: boolean;
  onSubmitQuestion: (question: string) => void;
  onRemoveFilter: (filterIndex: number) => void;
  onResetQuery: () => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

function formatOperatorLabel(op: FilterOperator): string {
  switch (op) {
    case 'equals':
      return '=';
    case 'not_equals':
      return '!=';
    case 'contains':
      return 'contains';
    case 'gt':
      return '>';
    case 'gte':
      return '>=';
    case 'lt':
      return '<';
    case 'lte':
      return '<=';
    default:
      return op;
  }
}

export const AskDashboardBar: React.FC<AskDashboardBarProps> = ({
  datasetId,
  totalRowCount,
  profile,
  suggestedQuestions,
  activePlan,
  activeResult,
  querySource = null,
  queryNotice = null,
  isQuerying,
  onSubmitQuestion,
  onRemoveFilter,
  onResetQuery,
  inputRef,
}) => {
  const { currencySymbol, compactNumbers, exchangeRates } = usePreferences();
  const [inputValue, setInputValue] = useState('');

  // Clear local input cleanly when switching datasets
  useEffect(() => {
    setInputValue('');
  }, [datasetId]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || isQuerying) return;
    onSubmitQuestion(trimmed);
  };

  const handleSuggestionClick = (question: string) => {
    if (isQuerying) return;
    setInputValue(question);
    onSubmitQuestion(question);
  };

  const handleReset = () => {
    setInputValue('');
    onResetQuery();
  };

  return (
    <section aria-label="Ask your dashboard" className="space-y-3">
      {/* Command / Search Bar */}
      <div className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-3.5 sm:p-4 shadow-2xs transition-colors duration-200">
        <form
          onSubmit={handleFormSubmit}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <div className="relative flex-1 flex items-center">
            <div className="pointer-events-none absolute left-3.5 flex items-center text-[#7C3AED] dark:text-[#C4B5FD]">
              {isQuerying ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
            </div>
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask your data in plain English — e.g., 'Filter completed deals over $15k' or 'Top channel by revenue'..."
              aria-label="Ask your dashboard in plain English"
              className="h-11 w-full rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 pl-10 pr-9 text-sm text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#7C3AED] focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
            />
            {inputValue && (
              <button
                type="button"
                onClick={() => setInputValue('')}
                aria-label="Clear question"
                className="absolute right-3 rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={!inputValue.trim() || isQuerying}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] active:bg-[#5B21B6] disabled:opacity-45 disabled:pointer-events-none px-5 text-sm font-medium text-white shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{isQuerying ? 'Analyzing...' : 'Ask Dashboard'}</span>
            {!isQuerying && <ArrowRight className="h-4 w-4 shrink-0" />}
          </button>
        </form>

        {/* 3 Dynamic Suggested Question Pills */}
        {suggestedQuestions.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 mr-0.5">
              Try asking:
            </span>
            {suggestedQuestions.map((question) => (
              <button
                key={question}
                type="button"
                disabled={isQuerying}
                onClick={() => handleSuggestionClick(question)}
                className="inline-flex items-center rounded-full border border-[#E2E8F0] dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/60 px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-[#7C3AED]/40 hover:bg-[#7C3AED]/8 hover:text-[#6D28D9] dark:hover:text-[#DDD6FE] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {question}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Loading Card while awaiting Gemini / Query Engine */}
      {isQuerying && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[#7C3AED]/25 dark:border-[#7C3AED]/35 bg-white dark:bg-[#111827] px-4 py-3.5 sm:px-5 flex items-center gap-3 transition-colors duration-200"
        >
          <Loader2
            className="h-4 w-4 animate-spin text-[#7C3AED] dark:text-[#C4B5FD] shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
              Analyzing your question with Gemini...
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Translating natural language into verified dataset filters and
              aggregations.
            </div>
          </div>
        </div>
      )}

      {/* AI Query Result Banner */}
      {!isQuerying && activePlan && activeResult && (
        <div
          role="region"
          aria-label="Query results"
          className="rounded-xl border border-[#7C3AED]/25 dark:border-[#7C3AED]/35 bg-gradient-to-r from-[#7C3AED]/[0.05] via-white to-white dark:from-[#7C3AED]/15 dark:via-[#111827] dark:to-[#111827] p-4 sm:p-5 transition-colors duration-200"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            {/* Left: Interpretation & Computed Answer */}
            <div className="space-y-2.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                  <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Query Result</span>
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span className="font-medium text-[#0F172A] dark:text-slate-100 tabular-nums">
                  {activeResult.matchingCount.toLocaleString()} of{' '}
                  {totalRowCount.toLocaleString()} rows matched
                </span>
                {querySource === 'fallback' && queryNotice && (
                  <span className="inline-flex items-center rounded-md border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    {queryNotice}
                  </span>
                )}
              </div>

              {activePlan.explanationTemplate && (
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-line max-w-4xl">
                  {activePlan.explanationTemplate}
                </p>
              )}

              {activeResult.computedAnswer && (
                <div className="flex flex-wrap items-baseline gap-3 pt-0.5">
                  <div className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white tabular-nums">
                    {(() => {
                      const ans = activeResult.computedAnswer;
                      if (!ans.metricFormat) return ans.formattedValue;
                      const formattedNum = formatMetricValue(
                        ans.numericValue,
                        ans.metricFormat,
                        currencySymbol,
                        compactNumbers,
                        { allowDecimals: true, exchangeRates }
                      );
                      return ans.groupWinnerName
                        ? `${ans.groupWinnerName} · ${formattedNum}`
                        : formattedNum;
                    })()}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {activeResult.computedAnswer.label} ·{' '}
                    {activeResult.computedAnswer.detailText}
                  </div>
                </div>
              )}

              {/* Optional Ranked Group Pills */}
              {activeResult.computedAnswer?.groupedRanking &&
                activeResult.computedAnswer.groupedRanking.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {activeResult.computedAnswer.groupedRanking
                      .slice(0, 4)
                      .map((item, idx) => {
                        const fmt = activeResult.computedAnswer?.metricFormat;
                        const displayVal = fmt
                          ? formatMetricValue(
                              item.value,
                              fmt,
                              currencySymbol,
                              compactNumbers,
                              { allowDecimals: true, exchangeRates }
                            )
                          : item.formattedValue;
                        return (
                          <span
                            key={item.group}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs tabular-nums ${
                              idx === 0
                                ? 'border-[#7C3AED]/30 bg-[#7C3AED]/10 text-[#6D28D9] dark:text-[#DDD6FE] font-semibold'
                                : 'border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900/70 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <span>
                              {idx + 1}. {item.group}:
                            </span>
                            <span className="font-semibold">{displayVal}</span>
                          </span>
                        );
                      })}
                  </div>
                )}

              {/* Individually Removable Active Filter Chips */}
              {activePlan.filters.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <Filter className="h-3 w-3" aria-hidden="true" />
                    <span>Active filters:</span>
                  </span>
                  {activePlan.filters.map((filter, idx) => {
                    const colFmt = profile?.columns.find(
                      (c) => c.name === filter.column
                    )?.format;
                    const displayFilterValue =
                      typeof filter.value === 'number' && colFmt === 'currency'
                        ? formatMetricValue(
                            filter.value,
                            'currency',
                            currencySymbol,
                            compactNumbers,
                            { exchangeRates }
                          )
                        : String(filter.value);

                    return (
                      <button
                        key={`${filter.column}-${filter.operator}-${filter.value}-${idx}`}
                        type="button"
                        onClick={() => onRemoveFilter(idx)}
                        aria-label={`Remove filter ${filter.column} ${filter.operator} ${displayFilterValue}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#7C3AED]/30 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-[#6D28D9] dark:text-[#DDD6FE] hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:border-rose-800 dark:hover:text-rose-300 transition-colors cursor-pointer tabular-nums"
                      >
                        <span>
                          {filter.column} {formatOperatorLabel(filter.operator)}{' '}
                          {displayFilterValue}
                        </span>
                        <X className="h-3 w-3 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Reset Dashboard */}
            <div className="shrink-0 self-start lg:self-center">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <span>Reset Dashboard</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
