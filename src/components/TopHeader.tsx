import React, { useEffect, useRef, useState } from 'react';
import {
  Menu,
  Sun,
  Moon,
  Upload,
  Database,
  ChevronDown,
  Check,
  Trash2,
  Plus,
  Loader2,
  SlidersHorizontal,
  Lock,
} from 'lucide-react';
import { NavSection } from '../types/analytics';
import { ParsedDataset } from '../utils/csvParser';
import { CurrencySymbol, DynamicNavLabels } from '../utils/workspacePreferences';
import { usePreferences } from '../context/PreferencesContext';
import {
  getProfileInitials,
  useUserWorkspace,
} from '../context/UserWorkspaceContext';

const QUICK_CURRENCIES: CurrencySymbol[] = ['$', 'PKR', '€', '£'];

interface TopHeaderProps {
  activeSection: NavSection;
  dashboardTitle?: string;
  dashboardSubtitle?: string;
  navLabels?: DynamicNavLabels;
  isMappingConfig: boolean;
  activeDataset: ParsedDataset;
  sampleDatasets: ParsedDataset[];
  uploadedDatasets: ParsedDataset[];
  onSelectDataset: (dataset: ParsedDataset) => void;
  onRemoveUploadedDataset: (id: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenImportModal: () => void;
  onOpenCustomizeLayout: () => void;
  isCustomOverride?: boolean;
  onOpenMobileMenu: () => void;
}

const SECTION_META: Record<NavSection, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'Revenue, conversion, and client activity in one calm view',
  },
  analytics: {
    title: 'Analytics',
    subtitle: 'Performance trends and channel attribution across timeframes',
  },
  clients: {
    title: 'Clients',
    subtitle: 'Active accounts, contract statuses, and recent activity',
  },
  revenue: {
    title: 'Revenue',
    subtitle: 'Trailing bookings, monthly pacing, and channel contribution',
  },
  reports: {
    title: 'Reports',
    subtitle: 'Exportable executive summaries and formatted dataset snapshots',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Workspace appearance, dataset source, and display preferences',
  },
};

export const TopHeader: React.FC<TopHeaderProps> = ({
  activeSection,
  dashboardTitle,
  dashboardSubtitle,
  navLabels,
  isMappingConfig,
  activeDataset,
  sampleDatasets,
  uploadedDatasets,
  onSelectDataset,
  onRemoveUploadedDataset,
  theme,
  onToggleTheme,
  onOpenImportModal,
  onOpenCustomizeLayout,
  isCustomOverride = false,
  onOpenMobileMenu,
}) => {
  const defaultMeta = SECTION_META[activeSection];
  let displayTitle = defaultMeta.title;
  let displaySubtitle = defaultMeta.subtitle;

  if (activeSection === 'overview' && dashboardTitle) {
    displayTitle = dashboardTitle;
    if (dashboardSubtitle) displaySubtitle = dashboardSubtitle;
  } else if (activeSection === 'clients' && navLabels) {
    displayTitle = navLabels.entityPluralLabel;
    displaySubtitle = `Top performers, share concentration, and directory grouped by ${navLabels.primaryEntityColumn}`;
  } else if (activeSection === 'revenue' && navLabels) {
    displayTitle = navLabels.primaryMetricLabel;
    displaySubtitle = `Cumulative growth, category attribution, and 80/20 Pareto concentration for ${
      navLabels.primaryMetricColumn || navLabels.primaryMetricLabel
    }`;
  } else if (activeSection === 'analytics') {
    displaySubtitle = `Custom distribution explorer and column health matrix for ${activeDataset.name}`;
  } else if (activeSection === 'reports') {
    displaySubtitle = `Printable executive summary and Markdown report for ${activeDataset.name}`;
  }

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const { currencySymbol, setCurrencySymbol } = usePreferences();
  const { activeProfile, activeUserId, openProfileModal } = useUserWorkspace();

  const isSampleActive = sampleDatasets.some(
    (d) => d.id === activeDataset.id
  );

  useEffect(() => {
    setConfirmDeleteId(null);
  }, [isDropdownOpen, activeUserId, uploadedDatasets.length]);

  useEffect(() => {
    if (!isDropdownOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isDropdownOpen]);

  return (
    <header className="sticky top-0 z-30 bg-[#F8FAFC]/90 dark:bg-[#0B0F19]/90 backdrop-blur-md border-b border-[#E2E8F0] dark:border-slate-800/90 transition-colors duration-200">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Left: Mobile Trigger + Page Title & Subtitle */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#7C3AED] dark:text-[#C4B5FD]">
              <span>MetricPulse AI</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span className="font-medium text-slate-500 dark:text-slate-400 truncate">
                {activeDataset.name}
              </span>
            </div>
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#0F172A] dark:text-slate-50 truncate">
                {displayTitle}
              </h1>
              {isMappingConfig && (
                <span
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#7C3AED]/25 bg-[#7C3AED]/8 dark:bg-[#7C3AED]/20 px-2.5 py-0.5 text-[11px] font-medium text-[#6D28D9] dark:text-[#DDD6FE] whitespace-nowrap shrink-0 animate-pulse"
                >
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  <span>AI is mapping your dataset...</span>
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {displaySubtitle}
            </p>
          </div>
        </div>

        {/* Right: Dataset Badge + Dataset Switcher Dropdown + Theme Toggle + Import CSV */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <span className="hidden xl:inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            <Database className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#A78BFA]" />
            <span>{isSampleActive ? 'Sample Dataset' : 'Uploaded CSV'}</span>
          </span>

          {/* Dataset Switcher Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              aria-expanded={isDropdownOpen}
              aria-haspopup="listbox"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] px-3 py-2 text-xs font-medium text-[#0F172A] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Database className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#A78BFA] xl:hidden shrink-0" />
              <span className="max-w-[140px] sm:max-w-[190px] truncate">
                {activeDataset.name}
              </span>
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500 tabular-nums">
                ({activeDataset.rowCount})
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                  isDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isDropdownOpen && (
              <div
                role="listbox"
                aria-label="Switch active dataset"
                className="absolute right-0 mt-2 w-72 sm:w-80 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#111827] shadow-xl py-1.5 z-50"
              >
                <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  Built-in Sample Datasets
                </div>
                {sampleDatasets.map((dataset) => {
                  const isActive = dataset.id === activeDataset.id;
                  return (
                    <button
                      key={dataset.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => {
                        onSelectDataset(dataset);
                        setIsDropdownOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#7C3AED]/10 text-[#6D28D9] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">
                          {dataset.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {dataset.rowCount} rows · {dataset.headers.length} columns
                        </div>
                      </div>
                      {isActive && (
                        <Check className="h-4 w-4 shrink-0 text-[#7C3AED] dark:text-[#C4B5FD]" />
                      )}
                    </button>
                  );
                })}

                {uploadedDatasets.length > 0 && (
                  <>
                    <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />
                    <div className="flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                      <span>Uploaded CSVs</span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        <Lock className="h-2.5 w-2.5" />
                        Saved to {activeProfile.name}
                      </span>
                    </div>
                    {uploadedDatasets.map((dataset) => {
                      const isActive = dataset.id === activeDataset.id;
                      const isPendingConfirm = confirmDeleteId === dataset.id;
                      return (
                        <div
                          key={dataset.id}
                          className={`transition-colors ${
                            isActive
                              ? 'bg-[#7C3AED]/10 text-[#6D28D9] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 px-3 py-2 text-xs">
                            <button
                              type="button"
                              role="option"
                              aria-selected={isActive}
                              onClick={() => {
                                onSelectDataset(dataset);
                                setIsDropdownOpen(false);
                              }}
                              className="flex-1 text-left min-w-0 cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5 font-medium truncate">
                                <Lock className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <span className="truncate">{dataset.name}</span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                                {dataset.rowCount} rows · {dataset.fileName}
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              {isActive && (
                                <Check className="h-4 w-4 text-[#7C3AED] dark:text-[#C4B5FD]" />
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(
                                    isPendingConfirm ? null : dataset.id
                                  );
                                }}
                                aria-label={`Delete ${dataset.name}`}
                                title="Delete permanently from this profile"
                                className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {isPendingConfirm && (
                            <div className="mx-3 mb-2 flex items-center justify-between gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/90 dark:bg-rose-950/40 px-2.5 py-1.5">
                              <span className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                                Delete permanently?
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmDeleteId(null);
                                    onRemoveUploadedDataset(dataset.id);
                                  }}
                                  className="rounded bg-rose-600 hover:bg-rose-700 px-2 py-0.5 text-[11px] font-medium text-white transition-colors cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmDeleteId(null);
                                  }}
                                  className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}

                <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    setIsDropdownOpen(false);
                    onOpenImportModal();
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#7C3AED] dark:text-[#C4B5FD] hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Import new CSV...</span>
                </button>
              </div>
            )}
          </div>

          {/* Quick-access Currency Switcher */}
          <div
            role="group"
            aria-label="Currency selector"
            className="hidden sm:inline-flex h-10 items-center rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] p-1 shrink-0"
          >
            {QUICK_CURRENCIES.map((sym) => {
              const isSelected = currencySymbol === sym;
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setCurrencySymbol(sym)}
                  aria-pressed={isSelected}
                  title={`Format currency as ${sym}`}
                  className={`h-8 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-[#7C3AED] text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {sym}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            title={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors duration-150 cursor-pointer shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="h-[18px] w-[18px]" />
            ) : (
              <Moon className="h-[18px] w-[18px]" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCustomizeLayout}
            title="Customize dashboard column mapping"
            className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isCustomOverride
                ? 'border-[#7C3AED]/40 bg-[#7C3AED]/10 text-[#6D28D9] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]'
                : 'border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] text-[#0F172A] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#7C3AED] dark:text-[#C4B5FD]" />
            <span className="hidden sm:inline">Customize Layout</span>
          </button>

          {/* User / Workspace Profile Switcher */}
          <button
            type="button"
            onClick={openProfileModal}
            title={`Workspace profile: ${activeProfile.name} (click to switch or create)`}
            aria-label={`Workspace profile ${activeProfile.name}. Switch or create user profile`}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] px-2.5 py-2 text-xs font-medium text-[#0F172A] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#7C3AED]/15 text-[#6D28D9] dark:bg-[#7C3AED]/30 dark:text-[#DDD6FE] text-[10px] font-bold">
              {getProfileInitials(activeProfile.name)}
            </span>
            <span className="hidden md:inline max-w-[115px] truncate">
              {activeProfile.name}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden md:inline shrink-0" />
          </button>

          <button
            type="button"
            onClick={onOpenImportModal}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] active:bg-[#5B21B6] px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>Import CSV</span>
          </button>
        </div>
      </div>
    </header>
  );
};
