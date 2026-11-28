import React, { useEffect, useState } from 'react';
import {
  Sun,
  Moon,
  Trash2,
  RotateCcw,
  ArrowRight,
  SlidersHorizontal,
  Users,
  Lock,
} from 'lucide-react';
import { ParsedDataset } from '../../utils/csvParser';
import {
  CurrencySymbol,
  DEFAULT_WORKSPACE_PREFERENCES,
  DefaultPageSize,
  EXCHANGE_RATES,
  NumberFormatPreference,
  WorkspacePreferences,
  getAiCacheStats,
} from '../../utils/workspacePreferences';
import { formatMetricValue } from '../../utils/formatters';
import { StorageBackendType } from '../../utils/permanentStorage';
import { usePreferences } from '../../context/PreferencesContext';
import {
  getProfileInitials,
  useUserWorkspace,
} from '../../context/UserWorkspaceContext';

interface SettingsViewProps {
  activeDataset: ParsedDataset;
  isDark: boolean;
  onToggleTheme: () => void;
  preferences?: WorkspacePreferences;
  onUpdatePreferences?: (next: WorkspacePreferences) => void;
  onClearAiCaches: () => void;
  onNavigateOverview: () => void;
  storageBackend?: StorageBackendType;
  uploadedDatasetsCount?: number;
}

const CURRENCY_OPTIONS: Array<{ symbol: CurrencySymbol; label: string }> = [
  { symbol: '$', label: '$ USD' },
  { symbol: '€', label: '€ EUR' },
  { symbol: '£', label: '£ GBP' },
  { symbol: 'PKR', label: 'PKR' },
];

const PAGE_SIZE_OPTIONS: DefaultPageSize[] = [6, 10, 20];

export const SettingsView: React.FC<SettingsViewProps> = ({
  activeDataset,
  isDark,
  onToggleTheme,
  preferences: propPreferences,
  onUpdatePreferences: propUpdatePreferences,
  onClearAiCaches,
  onNavigateOverview,
  storageBackend = 'indexeddb',
  uploadedDatasetsCount = 0,
}) => {
  const {
    preferences: ctxPreferences,
    updatePreferences: ctxUpdatePreferences,
  } = usePreferences();
  const { activeProfile, activeUserId, openProfileModal } = useUserWorkspace();
  const preferences = propPreferences ?? ctxPreferences;
  const onUpdatePreferences = propUpdatePreferences ?? ctxUpdatePreferences;
  const [cacheStats, setCacheStats] = useState(() =>
    getAiCacheStats(activeUserId)
  );

  useEffect(() => {
    setCacheStats(getAiCacheStats(activeUserId));
  }, [activeUserId]);

  const handleClearCaches = () => {
    onClearAiCaches();
    setCacheStats(getAiCacheStats(activeUserId));
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* User Profile & Permanent Storage Status */}
      <section
        aria-label="User workspace profile and local persistence"
        className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-4 transition-colors duration-200"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7C3AED] text-white text-xs font-bold">
              {getProfileInitials(activeProfile.name)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                  {activeProfile.name}
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <Lock className="h-3 w-3" />
                  <span>
                    {storageBackend === 'indexeddb'
                      ? 'IndexedDB Permanent'
                      : 'localStorage Permanent'}
                  </span>
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {uploadedDatasetsCount} saved custom{' '}
                {uploadedDatasetsCount === 1 ? 'CSV' : 'CSVs'} · Strictly
                isolated to this profile across browser restarts
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openProfileModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-[#0F172A] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            <Users className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#C4B5FD]" />
            <span>Switch / Create Profile</span>
          </button>
        </div>
      </section>
      {/* Formatting & Display Preferences */}
      <section
        aria-label="Display and formatting preferences"
        className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-5 transition-colors duration-200"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
              <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                Workspace & Display Preferences
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Customize currency symbol, numeric precision, pagination, and
                appearance across all views.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onUpdatePreferences(DEFAULT_WORKSPACE_PREFERENCES)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset defaults</span>
          </button>
        </div>

        {/* Currency Display Symbol */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
          <div>
            <div className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
              Currency Display Symbol
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Applied to KPI cards, charts, leaderboards, and table monetary
              columns
            </div>
          </div>
          <div
            role="group"
            aria-label="Currency display symbol"
            className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-1 self-start sm:self-auto"
          >
            {CURRENCY_OPTIONS.map((opt) => {
              const active = preferences.currencySymbol === opt.symbol;
              return (
                <button
                  key={opt.symbol}
                  type="button"
                  onClick={() =>
                    onUpdatePreferences({
                      ...preferences,
                      currencySymbol: opt.symbol,
                    })
                  }
                  aria-pressed={active}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#7C3AED] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Exchange Rate Multiplier */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
          <div>
            <div className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
              Exchange Rate Multiplier
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Base CSV values convert from USD: $100 ={' '}
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {formatMetricValue(
                  100,
                  'currency',
                  preferences.currencySymbol,
                  false,
                  { allowDecimals: true, exchangeRates: preferences.exchangeRates }
                )}
              </span>
            </div>
          </div>

          {preferences.currencySymbol === '$' ? (
            <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums self-start sm:self-auto">
              1.00 (Base USD)
            </div>
          ) : (
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs">
                <span className="text-slate-400 dark:text-slate-500 mr-1.5 whitespace-nowrap">
                  1 USD =
                </span>
                <input
                  type="number"
                  min="0.0001"
                  step={preferences.currencySymbol === 'PKR' ? '0.5' : '0.01'}
                  aria-label={`Exchange rate for ${preferences.currencySymbol}`}
                  value={
                    preferences.exchangeRates?.[preferences.currencySymbol] ??
                    EXCHANGE_RATES[preferences.currencySymbol]
                  }
                  onChange={(e) => {
                    const nextVal = parseFloat(e.target.value);
                    if (!Number.isFinite(nextVal) || nextVal <= 0) return;
                    onUpdatePreferences({
                      ...preferences,
                      exchangeRates: {
                        ...(preferences.exchangeRates ?? EXCHANGE_RATES),
                        [preferences.currencySymbol]: nextVal,
                      },
                    });
                  }}
                  className="w-20 bg-transparent font-semibold text-[#0F172A] dark:text-slate-100 tabular-nums focus:outline-none text-right"
                />
                <span className="ml-1.5 font-medium text-slate-600 dark:text-slate-300">
                  {preferences.currencySymbol}
                </span>
              </div>

              {(preferences.exchangeRates?.[preferences.currencySymbol] ??
                EXCHANGE_RATES[preferences.currencySymbol]) !==
                EXCHANGE_RATES[preferences.currencySymbol] && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePreferences({
                      ...preferences,
                      exchangeRates: {
                        ...(preferences.exchangeRates ?? EXCHANGE_RATES),
                        [preferences.currencySymbol]:
                          EXCHANGE_RATES[preferences.currencySymbol],
                      },
                    })
                  }
                  className="rounded-lg border border-[#E2E8F0] dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Reset ({EXCHANGE_RATES[preferences.currencySymbol]})
                </button>
              )}
            </div>
          )}
        </div>

        {/* Number Formatting Preference */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
          <div>
            <div className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
              Number Formatting
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Choose full grouped numerals or compact K/M abbreviations
            </div>
          </div>
          <div
            role="group"
            aria-label="Number formatting preference"
            className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-1 self-start sm:self-auto"
          >
            {(
              [
                { id: 'standard', label: 'Standard (125,400)' },
                { id: 'compact', label: 'Compact (125.4K)' },
              ] as Array<{ id: NumberFormatPreference; label: string }>
            ).map((opt) => {
              const isCompactOption = opt.id === 'compact';
              const active = preferences.compactNumbers === isCompactOption;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdatePreferences({
                      ...preferences,
                      compactNumbers: isCompactOption,
                      numberFormat: opt.id,
                    })
                  }
                  aria-pressed={active}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#7C3AED] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Default Table Page Size */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
          <div>
            <div className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
              Default Table Page Size
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Initial number of rows displayed per page in the data explorer
            </div>
          </div>
          <div
            role="group"
            aria-label="Default table page size"
            className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-1 self-start sm:self-auto"
          >
            {PAGE_SIZE_OPTIONS.map((size) => {
              const active = preferences.defaultPageSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() =>
                    onUpdatePreferences({
                      ...preferences,
                      defaultPageSize: size,
                    })
                  }
                  aria-pressed={active}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#7C3AED] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {size} rows
                </button>
              );
            })}
          </div>
        </div>

        {/* Color Theme */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
          <div>
            <div className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
              Color Theme
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Currently using {isDark ? 'Dark' : 'Light'} mode
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-[#0F172A] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors self-start sm:self-auto cursor-pointer"
          >
            {isDark ? (
              <>
                <Sun className="h-4 w-4" />
                <span>Switch to Light</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4" />
                <span>Switch to Dark</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* AI Cache & Dataset Controls */}
      <section
        aria-label="AI cache and active dataset"
        className="rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-5 transition-colors duration-200"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Cached AI Configurations
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {cacheStats.configEntries} dashboard{' '}
              {cacheStats.configEntries === 1 ? 'mapping' : 'mappings'} and{' '}
              {cacheStats.briefingEntries} executive{' '}
              {cacheStats.briefingEntries === 1 ? 'briefing' : 'briefings'}{' '}
              saved locally for {activeProfile.name}.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClearCaches}
            disabled={cacheStats.totalEntries === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear AI Cache</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
          <div>
            <div className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
              Active Dataset
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {activeDataset.name} ({activeDataset.rowCount.toLocaleString()}{' '}
              rows · {activeDataset.headers.length} columns)
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateOverview}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7C3AED] hover:text-[#6D28D9] dark:text-[#C4B5FD] cursor-pointer self-start sm:self-auto"
          >
            <span>Return to Overview</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
};
