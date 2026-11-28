import React, { useMemo, useState } from 'react';
import {
  Search,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Award,
  Users,
  SearchX,
  RotateCcw,
} from 'lucide-react';
import { DashboardConfig } from '../../services/geminiDashboardMapper';
import { DatasetProfile } from '../../utils/columnProfiler';
import { ParsedDataset } from '../../utils/csvParser';
import { buildEntityLeaderboard } from '../../utils/viewAnalyticsEngine';
import { DynamicNavLabels } from '../../utils/workspacePreferences';
import {
  WorkspacePreferences,
  formatMetricValue,
} from '../../utils/formatters';
import { usePreferences } from '../../context/PreferencesContext';

interface EntitiesViewProps {
  dataset: ParsedDataset;
  profile: DatasetProfile;
  config: DashboardConfig;
  labels: DynamicNavLabels;
  preferences?: WorkspacePreferences;
}

type EntitySortField =
  | 'rank'
  | 'entityName'
  | 'totalValue'
  | 'recordCount'
  | 'avgValue'
  | 'sharePercent'
  | 'latestTimestamp';

export const EntitiesView: React.FC<EntitiesViewProps> = ({
  dataset,
  profile,
  config,
  labels,
  preferences: propPreferences,
}) => {
  const { preferences: ctxPreferences } = usePreferences();
  const preferences = propPreferences ?? ctxPreferences;
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<EntitySortField>('totalValue');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const leaderboard = useMemo(
    () => buildEntityLeaderboard(dataset, profile, config),
    [dataset, profile, config]
  );

  const topThree = leaderboard.items.slice(0, 3);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? leaderboard.items.filter(
          (item) =>
            item.entityName.toLowerCase().includes(q) ||
            item.secondaryLabel.toLowerCase().includes(q) ||
            item.statusLabel.toLowerCase().includes(q)
        )
      : leaderboard.items;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'entityName') {
        cmp = a.entityName.localeCompare(b.entityName);
      } else {
        cmp = (a[sortField] as number) - (b[sortField] as number);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [leaderboard.items, searchQuery, sortField, sortDir]);

  const handleSort = (field: EntitySortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'entityName' || field === 'rank' ? 'asc' : 'desc');
    }
  };

  const formatVal = (val: number) =>
    formatMetricValue(
      val,
      leaderboard.isCountMode ? 'number' : leaderboard.metricFormat,
      preferences.currencySymbol,
      preferences.compactNumbers,
      { allowDecimals: true, exchangeRates: preferences.exchangeRates }
    );

  const renderSortIcon = (field: EntitySortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 opacity-50 shrink-0" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 shrink-0" />
    ) : (
      <ArrowDown className="h-3 w-3 shrink-0" />
    );
  };

  return (
    <div className="space-y-6">
      {/* Top 3 Performer Spotlight Cards */}
      <section aria-label={`Top 3 ${labels.entityPluralLabel}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
              Top {labels.entityPluralLabel} Spotlight
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              Ranked by{' '}
              {leaderboard.isCountMode
                ? 'record volume'
                : leaderboard.metricColumn}{' '}
              across {leaderboard.uniqueEntityCount.toLocaleString()} unique{' '}
              {labels.entityPluralLabel.toLowerCase()}
            </p>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Combined total:{' '}
            <strong className="font-semibold text-[#0F172A] dark:text-slate-100">
              {formatVal(leaderboard.grandTotal)}
            </strong>
          </div>
        </div>

        {topThree.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No {labels.entityPluralLabel.toLowerCase()} available in the active
            dataset.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {topThree.map((entity, idx) => (
              <article
                key={entity.entityName}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 transition-colors duration-200"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Rank #{idx + 1}</span>
                    </span>
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {entity.sharePercent.toFixed(1)}% share
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-base font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                    {entity.entityName}
                  </h3>
                  {entity.secondaryLabel && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {entity.secondaryLabel}
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 flex items-baseline justify-between gap-3">
                  <div className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white tabular-nums">
                    {formatVal(entity.totalValue)}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums text-right">
                    {entity.recordCount}{' '}
                    {entity.recordCount === 1 ? 'record' : 'records'} · Avg{' '}
                    {formatVal(entity.avgValue)}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Searchable, Sortable Entity Leaderboard */}
      <section
        aria-label={`${labels.entityPluralLabel} leaderboard`}
        className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] overflow-hidden transition-colors duration-200"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-5 sm:p-6 border-b border-[#E2E8F0] dark:border-slate-800/90">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
              <Users className="h-[18px] w-[18px]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                {labels.entityPluralLabel} Directory & Leaderboard
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                Grouped by {leaderboard.entityColumn} ·{' '}
                {filteredAndSorted.length.toLocaleString()} of{' '}
                {leaderboard.uniqueEntityCount.toLocaleString()} shown
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${labels.entityPluralLabel.toLowerCase()}...`}
              aria-label={`Search ${labels.entityPluralLabel.toLowerCase()}`}
              className="h-9 w-full rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 pl-9 pr-8 text-xs sm:text-sm text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#7C3AED] focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear entity search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-slate-800/90 bg-slate-50/70 dark:bg-slate-900/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 pl-5 pr-3 sm:pl-6 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('rank')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    <span>Rank</span>
                    {renderSortIcon('rank')}
                  </button>
                </th>
                <th className="px-3 py-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('entityName')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    <span>{labels.entitySingularLabel}</span>
                    {renderSortIcon('entityName')}
                  </button>
                </th>
                <th className="px-3 py-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('totalValue')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    <span>
                      Total{' '}
                      {leaderboard.isCountMode
                        ? 'Records'
                        : leaderboard.metricColumn}
                    </span>
                    {renderSortIcon('totalValue')}
                  </button>
                </th>
                <th className="px-3 py-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('recordCount')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    <span>Records</span>
                    {renderSortIcon('recordCount')}
                  </button>
                </th>
                <th className="px-3 py-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('avgValue')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    <span>Avg / Record</span>
                    {renderSortIcon('avgValue')}
                  </button>
                </th>
                <th className="px-3 py-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('sharePercent')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    <span>Share %</span>
                    {renderSortIcon('sharePercent')}
                  </button>
                </th>
                {leaderboard.hasDateColumn && (
                  <th className="py-3 pl-3 pr-5 sm:pr-6 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('latestTimestamp')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <span>Latest Activity</span>
                      {renderSortIcon('latestTimestamp')}
                    </button>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {filteredAndSorted.length === 0 ? (
                <tr>
                  <td
                    colSpan={leaderboard.hasDateColumn ? 7 : 6}
                    className="py-12 px-6 text-center"
                  >
                    <div className="mx-auto flex max-w-sm flex-col items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500">
                        <SearchX className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
                        No matching {labels.entityPluralLabel.toLowerCase()} found
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {searchQuery
                          ? `No ${labels.entityPluralLabel.toLowerCase()} matched "${searchQuery}".`
                          : `No ${labels.entityPluralLabel.toLowerCase()} available in the active dataset.`}
                      </p>
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] px-3.5 py-2 text-xs font-medium text-white transition-colors cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reset Search</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredAndSorted.map((item) => (
                  <tr
                    key={item.entityName}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 pl-5 pr-3 sm:pl-6 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      #{item.rank}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="font-medium text-[#0F172A] dark:text-slate-100">
                        {item.entityName}
                      </div>
                      {(item.secondaryLabel || item.statusLabel) && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          {item.secondaryLabel && (
                            <span>{item.secondaryLabel}</span>
                          )}
                          {item.secondaryLabel && item.statusLabel && (
                            <span aria-hidden="true">·</span>
                          )}
                          {item.statusLabel && <span>{item.statusLabel}</span>}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-right font-semibold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap">
                      {formatVal(item.totalValue)}
                    </td>
                    <td className="px-3 py-3.5 text-right text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {item.recordCount.toLocaleString()}
                    </td>
                    <td className="px-3 py-3.5 text-right text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatVal(item.avgValue)}
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <div className="hidden sm:block h-1.5 w-14 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-[#7C3AED]"
                            style={{
                              width: `${Math.min(100, Math.max(4, item.sharePercent))}%`,
                            }}
                          />
                        </div>
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 w-11 text-right">
                          {item.sharePercent.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    {leaderboard.hasDateColumn && (
                      <td className="py-3.5 pl-3 pr-5 sm:pr-6 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {item.latestDateLabel}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
