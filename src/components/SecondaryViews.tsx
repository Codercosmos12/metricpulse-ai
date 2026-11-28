import React from 'react';
import { KpiCardData, NavSection } from '../types/analytics';
import { ParsedDataset } from '../utils/csvParser';
import { DatasetProfile } from '../utils/columnProfiler';
import { DashboardConfig } from '../services/geminiDashboardMapper';
import { ExecutiveBriefing } from '../services/geminiInsightsService';
import { StatisticalBrief } from '../utils/anomalyDetector';
import {
  DynamicNavLabels,
  WorkspacePreferences,
} from '../utils/workspacePreferences';
import { AnalyticsView } from './views/AnalyticsView';
import { EntitiesView } from './views/EntitiesView';
import { MetricDeepDiveView } from './views/MetricDeepDiveView';
import { ReportsView } from './views/ReportsView';
import { SettingsView } from './views/SettingsView';
import { StorageBackendType } from '../utils/permanentStorage';

interface SecondaryViewsProps {
  section: Exclude<NavSection, 'overview'>;
  activeParsedDataset: ParsedDataset;
  datasetProfile: DatasetProfile;
  dashboardConfig: DashboardConfig;
  computedKpis: KpiCardData[];
  executiveBriefing: ExecutiveBriefing;
  statisticalBrief: StatisticalBrief;
  navLabels: DynamicNavLabels;
  isDark: boolean;
  onToggleTheme: () => void;
  preferences: WorkspacePreferences;
  onUpdatePreferences: (next: WorkspacePreferences) => void;
  onClearAiCaches: () => void;
  onNotify: (message: string) => void;
  onNavigateOverview: () => void;
  storageBackend?: StorageBackendType;
  uploadedDatasetsCount?: number;
}

export const SecondaryViews: React.FC<SecondaryViewsProps> = ({
  section,
  activeParsedDataset,
  datasetProfile,
  dashboardConfig,
  computedKpis,
  executiveBriefing,
  statisticalBrief,
  navLabels,
  isDark,
  onToggleTheme,
  preferences,
  onUpdatePreferences,
  onClearAiCaches,
  onNotify,
  onNavigateOverview,
  storageBackend,
  uploadedDatasetsCount,
}) => {
  switch (section) {
    case 'analytics':
      return (
        <AnalyticsView
          dataset={activeParsedDataset}
          profile={datasetProfile}
          config={dashboardConfig}
          isDark={isDark}
          preferences={preferences}
        />
      );
    case 'clients':
      return (
        <EntitiesView
          dataset={activeParsedDataset}
          profile={datasetProfile}
          config={dashboardConfig}
          labels={navLabels}
          preferences={preferences}
        />
      );
    case 'revenue':
      return (
        <MetricDeepDiveView
          dataset={activeParsedDataset}
          profile={datasetProfile}
          config={dashboardConfig}
          computedKpis={computedKpis}
          labels={navLabels}
          isDark={isDark}
          preferences={preferences}
        />
      );
    case 'reports':
      return (
        <ReportsView
          dataset={activeParsedDataset}
          profile={datasetProfile}
          config={dashboardConfig}
          computedKpis={computedKpis}
          briefing={executiveBriefing}
          statisticalBrief={statisticalBrief}
          preferences={preferences}
          onNotify={onNotify}
        />
      );
    case 'settings':
      return (
        <SettingsView
          activeDataset={activeParsedDataset}
          isDark={isDark}
          onToggleTheme={onToggleTheme}
          preferences={preferences}
          onUpdatePreferences={onUpdatePreferences}
          onClearAiCaches={onClearAiCaches}
          onNavigateOverview={onNavigateOverview}
          storageBackend={storageBackend}
          uploadedDatasetsCount={uploadedDatasetsCount}
        />
      );
  }
};
