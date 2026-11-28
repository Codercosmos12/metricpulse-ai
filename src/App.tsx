/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { BUILTIN_SAMPLE_DATASETS } from './data/sampleDatasets';
import { ParsedDataset } from './utils/csvParser';
import { profileDataset } from './utils/columnProfiler';
import {
  DashboardConfig,
  buildFallbackDashboardConfig,
  clearDashboardSessionCache,
  generateDashboardConfig,
  sanitizeDashboardConfig,
} from './services/geminiDashboardMapper';
import { computeKpiCards } from './utils/metricCalculator';
import { buildStatisticalBrief } from './utils/anomalyDetector';
import {
  ExecutiveBriefing,
  InsightFilterRule,
  buildFallbackBriefing,
  clearBriefingSessionCache,
  generateExecutiveBriefing,
} from './services/geminiInsightsService';
import {
  DashboardQueryPlan,
  executeQueryPlan,
} from './utils/nlQueryEngine';
import {
  buildFallbackQueryPlan,
  getSuggestedQuestions,
  translateNaturalLanguageQuery,
} from './services/geminiNlQueryService';
import { formatGeminiErrorSummary } from './services/aiClient';
import { NavSection } from './types/analytics';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { AskDashboardBar } from './components/AskDashboardBar';
import { InteractiveDemoBanner } from './components/InteractiveDemoBanner';
import { KpiCardsRow } from './components/KpiCardsRow';
import { AiInsightsPanel } from './components/AiInsightsPanel';
import { PerformanceCard } from './components/PerformanceCard';
import { CategoryFilter, ChannelMixCard } from './components/ChannelMixCard';
import { DynamicDataTable } from './components/DynamicDataTable';
import { ImportCsvModal } from './components/ImportCsvModal';
import { SchemaOverrideDrawer } from './components/SchemaOverrideDrawer';
import { SecondaryViews } from './components/SecondaryViews';
import { UserProfileModal } from './components/UserProfileModal';
import {
  clearAiLocalStorageCaches,
  getDynamicNavLabels,
} from './utils/workspacePreferences';
import { usePreferences } from './context/PreferencesContext';
import { useUserWorkspace } from './context/UserWorkspaceContext';
import {
  StorageBackendType,
  deleteUserDatasetPermanently,
  hydrateUserBriefingsStore,
  hydrateUserConfigsStore,
  loadUserActiveDatasetId,
  loadUserCustomOverride,
  loadUserDatasets,
  removeUserCustomOverride,
  saveUserActiveDatasetId,
  saveUserCustomOverride,
  saveUserDatasets,
} from './utils/permanentStorage';
import { Toast } from './components/Toast';
import { CyberBootLoader } from './components/CyberBootLoader';

const DEMO_BANNER_DISMISSED_KEY = 'client-analytics-demo-banner-dismissed-v1';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('client-analytics-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'light';
  });

  const { activeUserId, activeProfile } = useUserWorkspace();

  const [uploadedDatasets, setUploadedDatasets] = useState<ParsedDataset[]>([]);
  const [storageBackend, setStorageBackend] =
    useState<StorageBackendType>('indexeddb');
  const [isWorkspaceHydrated, setIsWorkspaceHydrated] = useState(false);

  const [activeDatasetId, setActiveDatasetId] = useState<string>(() =>
    loadUserActiveDatasetId(activeUserId, BUILTIN_SAMPLE_DATASETS[0].id)
  );

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isCustomizeDrawerOpen, setIsCustomizeDrawerOpen] = useState(false);
  const [isResettingAiMapping, setIsResettingAiMapping] = useState(false);
  const [isCustomOverride, setIsCustomOverride] = useState(false);
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showBootLoader, setShowBootLoader] = useState(true);

  // Natural Language Query state
  const [activeQueryPlan, setActiveQueryPlan] =
    useState<DashboardQueryPlan | null>(null);
  const [nlQuerySource, setNlQuerySource] = useState<
    'gemini' | 'fallback' | null
  >(null);
  const [nlQueryNotice, setNlQueryNotice] = useState<string | null>(null);
  const [isQueryingNl, setIsQueryingNl] = useState<boolean>(false);

  // Workspace formatting & display preferences via global PreferencesContext
  const { preferences, updatePreferences } = usePreferences();
  const [cacheVersion, setCacheVersion] = useState(0);
  const [isDemoBannerDismissed, setIsDemoBannerDismissed] = useState<boolean>(
    () => {
      if (typeof window === 'undefined') return false;
      return (
        window.localStorage.getItem(DEMO_BANNER_DISMISSED_KEY) === 'true'
      );
    }
  );

  const tableSectionRef = useRef<HTMLDivElement | null>(null);
  const askInputRef = useRef<HTMLInputElement | null>(null);

  const allDatasets = useMemo(
    () => [...BUILTIN_SAMPLE_DATASETS, ...uploadedDatasets],
    [uploadedDatasets]
  );

  const activeDataset = useMemo(() => {
    return (
      allDatasets.find((d) => d.id === activeDatasetId) ??
      BUILTIN_SAMPLE_DATASETS[0]
    );
  }, [allDatasets, activeDatasetId]);

  // Synchronous deterministic column profiling across all rows
  const datasetProfile = useMemo(
    () => profileDataset(activeDataset),
    [activeDataset]
  );

  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig>(() =>
    buildFallbackDashboardConfig(profileDataset(activeDataset))
  );
  const [isMappingConfig, setIsMappingConfig] = useState<boolean>(false);

  // Deterministic StatisticalBrief derived from activeDataset, profile, dashboardConfig & active currency/format
  const statisticalBrief = useMemo(
    () =>
      buildStatisticalBrief(
        activeDataset,
        datasetProfile,
        dashboardConfig,
        preferences
      ),
    [activeDataset, datasetProfile, dashboardConfig, preferences]
  );

  const [executiveBriefing, setExecutiveBriefing] = useState<ExecutiveBriefing>(
    () => buildFallbackBriefing(statisticalBrief)
  );
  const [isLoadingBriefing, setIsLoadingBriefing] = useState<boolean>(false);
  const [isRegeneratingBriefing, setIsRegeneratingBriefing] =
    useState<boolean>(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('client-analytics-theme', theme);
  }, [theme]);

  // Hydrate strictly user-scoped datasets, custom mappings, and cached briefings from IndexedDB on load and profile switch
  useEffect(() => {
    let cancelled = false;
    setIsWorkspaceHydrated(false);
    setSelectedCategory(null);
    setActiveQueryPlan(null);
    setIsQueryingNl(false);
    setIsCustomizeDrawerOpen(false);

    (async () => {
      const [{ datasets, backend }] = await Promise.all([
        loadUserDatasets(activeUserId),
        hydrateUserConfigsStore(activeUserId),
        hydrateUserBriefingsStore(activeUserId),
      ]);
      if (cancelled) return;

      setUploadedDatasets(datasets);
      setStorageBackend(backend);

      const savedActiveId = loadUserActiveDatasetId(
        activeUserId,
        BUILTIN_SAMPLE_DATASETS[0].id
      );
      const available = [...BUILTIN_SAMPLE_DATASETS, ...datasets];
      const resolvedId = available.some((d) => d.id === savedActiveId)
        ? savedActiveId
        : BUILTIN_SAMPLE_DATASETS[0].id;

      setActiveDatasetId(resolvedId);
      setIsWorkspaceHydrated(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [activeUserId]);

  // Clear active NL query whenever dataset changes
  useEffect(() => {
    setActiveQueryPlan(null);
    setNlQuerySource(null);
    setNlQueryNotice(null);
    setIsQueryingNl(false);
  }, [activeDataset.id]);

  // Load manual schema override if saved, otherwise run Gemini / cache / fallback
  useEffect(() => {
    if (!isWorkspaceHydrated) return;

    saveUserActiveDatasetId(activeUserId, activeDataset.id);

    const customOverride = loadUserCustomOverride(
      activeUserId,
      activeDataset.id,
      datasetProfile,
      sanitizeDashboardConfig
    );
    if (customOverride) {
      setDashboardConfig(customOverride);
      setIsCustomOverride(true);
      setIsMappingConfig(false);
      return;
    }

    let cancelled = false;
    setIsCustomOverride(false);
    setIsMappingConfig(true);

    generateDashboardConfig(datasetProfile, false, activeUserId).then(
      ({ config, source }) => {
        if (cancelled) return;
        setDashboardConfig(config);
        setIsMappingConfig(false);

        console.log('[MetricPulse AI] Dataset Profile & DashboardConfig:', {
          source,
          userId: activeUserId,
          datasetId: activeDataset.id,
          profile: datasetProfile,
          config,
        });
      }
    );

    return () => {
      cancelled = true;
    };
  }, [activeUserId, isWorkspaceHydrated, activeDataset.id, datasetProfile, cacheVersion]);

  // Generate ExecutiveBriefing via Gemini (or cache / fallback) from verified StatisticalBrief
  useEffect(() => {
    if (!isWorkspaceHydrated) return;

    let cancelled = false;
    setIsLoadingBriefing(true);

    generateExecutiveBriefing(
      statisticalBrief,
      datasetProfile,
      false,
      activeUserId
    ).then(({ briefing, source }) => {
      if (cancelled) return;
      setExecutiveBriefing(briefing);
      setIsLoadingBriefing(false);

      console.log('[MetricPulse AI] StatisticalBrief & ExecutiveBriefing:', {
        source,
        userId: activeUserId,
        datasetId: activeDataset.id,
        statisticalBrief,
        briefing,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [
    activeUserId,
    isWorkspaceHydrated,
    activeDataset.id,
    statisticalBrief,
    datasetProfile,
    cacheVersion,
  ]);

  // Execute active NL Query Plan deterministically in TypeScript
  const nlQueryResult = useMemo(() => {
    if (!activeQueryPlan) return null;
    return executeQueryPlan(
      activeDataset,
      datasetProfile,
      activeQueryPlan,
      preferences
    );
  }, [activeDataset, datasetProfile, activeQueryPlan, preferences]);

  // Scoped dataset when NL filters are active (automatically updates KPI cards & DynamicDataTable)
  const effectiveDataset = useMemo<ParsedDataset>(() => {
    if (
      !activeQueryPlan ||
      !nlQueryResult ||
      activeQueryPlan.filters.length === 0
    ) {
      return activeDataset;
    }
    return {
      ...activeDataset,
      rows: nlQueryResult.filteredRows,
      rawRows: nlQueryResult.filteredRawRows,
      rowCount: nlQueryResult.matchingCount,
    };
  }, [activeDataset, activeQueryPlan, nlQueryResult]);

  const effectiveProfile = useMemo(
    () =>
      effectiveDataset === activeDataset
        ? datasetProfile
        : profileDataset(effectiveDataset),
    [effectiveDataset, activeDataset, datasetProfile]
  );

  // Pure TypeScript deterministic KPI calculations from effectiveDataset + dashboardConfig
  const computedKpis = useMemo(
    () =>
      computeKpiCards(
        effectiveDataset,
        effectiveProfile,
        dashboardConfig,
        preferences
      ),
    [effectiveDataset, effectiveProfile, dashboardConfig, preferences]
  );

  const navLabels = useMemo(
    () => getDynamicNavLabels(dashboardConfig, effectiveProfile),
    [dashboardConfig, effectiveProfile]
  );

  const suggestedQuestions = useMemo(
    () =>
      getSuggestedQuestions(
        datasetProfile,
        dashboardConfig,
        preferences.currencySymbol,
        preferences.exchangeRates
      ),
    [
      datasetProfile,
      dashboardConfig,
      preferences.currencySymbol,
      preferences.exchangeRates,
    ]
  );

  const nextSampleDataset = useMemo(() => {
    const idx = BUILTIN_SAMPLE_DATASETS.findIndex(
      (d) => d.id === activeDataset.id
    );
    if (idx === -1) return BUILTIN_SAMPLE_DATASETS[0];
    return BUILTIN_SAMPLE_DATASETS[
      (idx + 1) % BUILTIN_SAMPLE_DATASETS.length
    ];
  }, [activeDataset.id]);

  const handleDismissDemoBanner = () => {
    setIsDemoBannerDismissed(true);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DEMO_BANNER_DISMISSED_KEY, 'true');
    }
  };

  const handleFocusAskBar = () => {
    window.requestAnimationFrame(() => {
      askInputRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      askInputRef.current?.focus();
    });
  };

  const handleClearAiCaches = () => {
    const { clearedEntries } = clearAiLocalStorageCaches(activeUserId);
    clearDashboardSessionCache(activeUserId);
    clearBriefingSessionCache(activeUserId);
    setCacheVersion((v) => v + 1);
    setToastMessage(
      clearedEntries > 0
        ? `Cleared ${clearedEntries} cached AI ${
            clearedEntries === 1 ? 'entry' : 'entries'
          } for ${activeProfile.name}`
        : `AI cache for ${activeProfile.name} is already empty`
    );
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleSelectDataset = (dataset: ParsedDataset) => {
    setActiveDatasetId(dataset.id);
    setSelectedCategory(null);
    setActiveQueryPlan(null);
    setToastMessage(
      `Loaded ${dataset.rowCount.toLocaleString()} rows from ${dataset.name}`
    );
  };

  const handleLoadUploadedDataset = async (dataset: ParsedDataset) => {
    const nextDatasets = [dataset, ...uploadedDatasets];
    setUploadedDatasets(nextDatasets);
    setActiveDatasetId(dataset.id);
    saveUserActiveDatasetId(activeUserId, dataset.id);
    setSelectedCategory(null);
    setActiveQueryPlan(null);

    const saveResult = await saveUserDatasets(activeUserId, nextDatasets);
    setStorageBackend(saveResult.backend);

    if (!saveResult.saved && saveResult.warning) {
      setToastMessage(
        `Loaded ${dataset.rowCount.toLocaleString()} rows from ${dataset.name}. ${saveResult.warning}`
      );
    } else {
      setToastMessage(
        `Saved ${dataset.rowCount.toLocaleString()} rows from ${dataset.name} permanently to ${activeProfile.name}`
      );
    }
  };

  const handleRemoveUploadedDataset = async (id: string) => {
    const removed = uploadedDatasets.find((d) => d.id === id);
    const nextDatasets = uploadedDatasets.filter((d) => d.id !== id);
    setUploadedDatasets(nextDatasets);
    await deleteUserDatasetPermanently(activeUserId, id, nextDatasets);

    if (activeDatasetId === id) {
      const fallbackId = BUILTIN_SAMPLE_DATASETS[0].id;
      setActiveDatasetId(fallbackId);
      saveUserActiveDatasetId(activeUserId, fallbackId);
      setSelectedCategory(null);
      setActiveQueryPlan(null);
      setToastMessage(
        `Permanently deleted ${removed?.name ?? 'dataset'} and switched back to ${BUILTIN_SAMPLE_DATASETS[0].name}`
      );
    } else {
      setToastMessage(
        `Permanently deleted ${removed?.name ?? 'dataset'} from ${activeProfile.name}`
      );
    }
  };

  const handleApplyCustomMapping = (nextConfig: DashboardConfig) => {
    setDashboardConfig(nextConfig);
    setIsCustomOverride(true);
    setSelectedCategory(null);
    const saveResult = saveUserCustomOverride(
      activeUserId,
      activeDataset.id,
      nextConfig
    );
    if (!saveResult.saved && saveResult.warning) {
      setToastMessage(`Mapping applied for this session. ${saveResult.warning}`);
    } else {
      setToastMessage(
        `Custom dashboard mapping saved permanently to ${activeProfile.name}`
      );
    }
  };

  const handleResetToAiDefault = async () => {
    setIsResettingAiMapping(true);
    removeUserCustomOverride(activeUserId, activeDataset.id);
    const { config, source } = await generateDashboardConfig(
      datasetProfile,
      true,
      activeUserId
    );
    setDashboardConfig(config);
    setIsCustomOverride(false);
    setSelectedCategory(null);
    setIsResettingAiMapping(false);
    setToastMessage(
      source === 'gemini'
        ? 'Restored AI-generated dashboard mapping'
        : 'Restored default dashboard mapping'
    );
  };

  const handleRegenerateBriefing = async () => {
    setIsRegeneratingBriefing(true);
    const { briefing, source } = await generateExecutiveBriefing(
      statisticalBrief,
      datasetProfile,
      true,
      activeUserId
    );
    setExecutiveBriefing(briefing);
    setIsRegeneratingBriefing(false);
    setToastMessage(
      source === 'gemini'
        ? 'AI Executive Briefing refreshed'
        : 'Executive Briefing refreshed from statistical brief'
    );
  };

  const handleApplyInsightFilter = (rule: InsightFilterRule) => {
    if (!rule) return;
    const isSame =
      selectedCategory?.column === rule.column &&
      selectedCategory?.value.toLowerCase() === rule.value.toLowerCase();

    if (isSame) {
      setSelectedCategory(null);
      return;
    }

    setSelectedCategory({ column: rule.column, value: rule.value });
    window.requestAnimationFrame(() => {
      tableSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  const handleSubmitNlQuery = async (question: string) => {
    setIsQueryingNl(true);
    try {
      const { plan, source, fallbackReason } =
        await translateNaturalLanguageQuery(
          question,
          datasetProfile,
          statisticalBrief,
          preferences.exchangeRates,
          preferences.currencySymbol
        );
      setActiveQueryPlan(plan);
      setNlQuerySource(source);
      setNlQueryNotice(fallbackReason ?? null);
      setSelectedCategory(null);
    } catch (err) {
      console.error('[Gemini Service]', err);
      const fallbackPlan = buildFallbackQueryPlan(
        question,
        datasetProfile,
        statisticalBrief,
        preferences.exchangeRates,
        preferences.currencySymbol
      );
      setActiveQueryPlan(fallbackPlan);
      setNlQuerySource('fallback');
      setNlQueryNotice(
        `Gemini AI unavailable: ${formatGeminiErrorSummary(err)}`
      );
      setSelectedCategory(null);
    } finally {
      setIsQueryingNl(false);
    }
  };

  const handleRemoveNlFilter = (filterIndex: number) => {
    setActiveQueryPlan((prev) => {
      if (!prev) return null;
      const nextFilters = prev.filters.filter((_, i) => i !== filterIndex);
      if (
        nextFilters.length === 0 &&
        prev.metricCalculation.aggregation === 'none'
      ) {
        return null;
      }
      return {
        ...prev,
        filters: nextFilters,
      };
    });
  };

  const handleResetNlQuery = () => {
    setActiveQueryPlan(null);
    setNlQuerySource(null);
    setNlQueryNotice(null);
    setSelectedCategory(null);
  };

  const isDark = theme === 'dark';

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#0F172A] dark:text-slate-100 transition-colors duration-200">
      {showBootLoader && (
        <CyberBootLoader onComplete={() => setShowBootLoader(false)} />
      )}

      {/* Collapsible Left Sidebar */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        navLabels={navLabels}
        activeDatasetId={activeDataset.id}
        sampleDatasets={BUILTIN_SAMPLE_DATASETS}
        uploadedDatasets={uploadedDatasets}
        onSelectDataset={handleSelectDataset}
        onRemoveUploadedDataset={handleRemoveUploadedDataset}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <TopHeader
          activeSection={activeSection}
          dashboardTitle={dashboardConfig.dashboardTitle}
          dashboardSubtitle={dashboardConfig.dashboardSubtitle}
          navLabels={navLabels}
          isMappingConfig={isMappingConfig}
          activeDataset={activeDataset}
          sampleDatasets={BUILTIN_SAMPLE_DATASETS}
          uploadedDatasets={uploadedDatasets}
          onSelectDataset={handleSelectDataset}
          onRemoveUploadedDataset={handleRemoveUploadedDataset}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenImportModal={() => setIsImportModalOpen(true)}
          onOpenCustomizeLayout={() => setIsCustomizeDrawerOpen(true)}
          isCustomOverride={isCustomOverride}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        />

        <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
          {activeSection === 'overview' ? (
            <div className="space-y-5 sm:space-y-6">
              {!isDemoBannerDismissed && (
                <InteractiveDemoBanner
                  activeDatasetName={activeDataset.name}
                  nextSampleName={nextSampleDataset.name}
                  onSwitchNextSample={() =>
                    handleSelectDataset(nextSampleDataset)
                  }
                  onFocusAskBar={handleFocusAskBar}
                  onOpenUploadModal={() => setIsImportModalOpen(true)}
                  onDismiss={handleDismissDemoBanner}
                />
              )}

              {/* Ask Your Dashboard Natural-Language Query Bar */}
              <AskDashboardBar
                datasetId={activeDataset.id}
                totalRowCount={activeDataset.rowCount}
                profile={effectiveProfile}
                suggestedQuestions={suggestedQuestions}
                activePlan={activeQueryPlan}
                activeResult={nlQueryResult}
                querySource={nlQuerySource}
                queryNotice={nlQueryNotice}
                isQuerying={isQueryingNl}
                onSubmitQuestion={handleSubmitNlQuery}
                onRemoveFilter={handleRemoveNlFilter}
                onResetQuery={handleResetNlQuery}
                inputRef={askInputRef}
              />

              {/* Row 1: 3 Dynamic KPI Summary Cards */}
              <KpiCardsRow
                kpis={computedKpis}
                isDark={isDark}
                isLoading={isMappingConfig}
                preferences={preferences}
              />

              {/* AI Executive Briefing & Anomaly Detection */}
              <AiInsightsPanel
                briefing={executiveBriefing}
                isLoading={isLoadingBriefing || isMappingConfig}
                isRegenerating={isRegeneratingBriefing}
                onRegenerate={handleRegenerateBriefing}
                onApplyFilterRule={handleApplyInsightFilter}
                activeFilter={
                  selectedCategory
                    ? {
                        column: selectedCategory.column,
                        value: selectedCategory.value,
                      }
                    : null
                }
              />

              {/* Row 2: 2-Column Split (65% / 35%) */}
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-5 items-stretch">
                <PerformanceCard
                  dataset={effectiveDataset}
                  profile={effectiveProfile}
                  config={dashboardConfig}
                  isDark={isDark}
                  isLoading={isMappingConfig}
                  preferences={preferences}
                />
                <ChannelMixCard
                  dataset={effectiveDataset}
                  profile={effectiveProfile}
                  config={dashboardConfig}
                  selectedCategory={selectedCategory}
                  onSelectCategory={setSelectedCategory}
                  isLoading={isMappingConfig}
                  preferences={preferences}
                />
              </div>

              {/* Row 3: Full-Width Dynamic Data Table */}
              <div ref={tableSectionRef} className="scroll-mt-24">
                <DynamicDataTable
                  dataset={effectiveDataset}
                  profile={effectiveProfile}
                  tableConfig={dashboardConfig.tableConfig}
                  categoryFilter={selectedCategory}
                  onClearCategoryFilter={() => setSelectedCategory(null)}
                  onResetParentFilters={handleResetNlQuery}
                  hasParentFilters={Boolean(activeQueryPlan)}
                  preferences={preferences}
                />
              </div>
            </div>
          ) : (
            <SecondaryViews
              section={activeSection}
              activeParsedDataset={effectiveDataset}
              datasetProfile={effectiveProfile}
              dashboardConfig={dashboardConfig}
              computedKpis={computedKpis}
              executiveBriefing={executiveBriefing}
              statisticalBrief={statisticalBrief}
              navLabels={navLabels}
              isDark={isDark}
              onToggleTheme={toggleTheme}
              preferences={preferences}
              onUpdatePreferences={updatePreferences}
              onClearAiCaches={handleClearAiCaches}
              onNotify={(msg) => setToastMessage(msg)}
              onNavigateOverview={() => setActiveSection('overview')}
              storageBackend={storageBackend}
              uploadedDatasetsCount={uploadedDatasets.length}
            />
          )}
        </main>
      </div>

      {/* Interactive Drag-and-Drop & Paste Import CSV Modal */}
      <ImportCsvModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onLoadDataset={(ds) => {
          void handleLoadUploadedDataset(ds);
        }}
      />

      {/* Customize Mapping Slide-Over Drawer */}
      <SchemaOverrideDrawer
        isOpen={isCustomizeDrawerOpen}
        onClose={() => setIsCustomizeDrawerOpen(false)}
        dataset={activeDataset}
        profile={datasetProfile}
        currentConfig={dashboardConfig}
        isCustomOverride={isCustomOverride}
        isResettingAi={isResettingAiMapping}
        onApplyChanges={handleApplyCustomMapping}
        onResetToAiDefault={handleResetToAiDefault}
      />

      {/* User / Workspace Profile Switcher Modal */}
      <UserProfileModal
        onProfileChanged={(profileName, action) => {
          if (action === 'switched') {
            setToastMessage(`Switched to workspace profile "${profileName}"`);
          } else if (action === 'created') {
            setToastMessage(
              `Created and switched to isolated profile "${profileName}"`
            );
          } else {
            setToastMessage(
              `Deleted workspace profile "${profileName}" and purged its local data`
            );
          }
        }}
      />

      {/* Toast Notification */}
      <Toast
        message={toastMessage}
        onDismiss={() => setToastMessage(null)}
      />
    </div>
  );
}
