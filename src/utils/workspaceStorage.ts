import {
  DashboardConfig,
  sanitizeDashboardConfig,
} from '../services/geminiDashboardMapper';
import { DatasetProfile } from './columnProfiler';
import {
  loadUserActiveDatasetId,
  loadUserConfigsStoreSync,
  loadUserCustomOverride,
  removeUserCustomOverride,
  saveUserActiveDatasetId,
  saveUserCustomOverride,
} from './permanentStorage';

export interface StorageSaveResult {
  saved: boolean;
  quotaExceeded: boolean;
  warning?: string;
}

export function loadActiveDatasetId(
  fallbackId: string,
  userId = 'personal'
): string {
  return loadUserActiveDatasetId(userId, fallbackId);
}

export function saveActiveDatasetId(
  datasetId: string,
  userId = 'personal'
): void {
  saveUserActiveDatasetId(userId, datasetId);
}

export function loadCustomDashboardOverride(
  datasetId: string,
  profile: DatasetProfile,
  userId = 'personal'
): DashboardConfig | null {
  return loadUserCustomOverride(
    userId,
    datasetId,
    profile,
    sanitizeDashboardConfig
  );
}

export function hasCustomDashboardOverride(
  datasetId: string,
  userId = 'personal'
): boolean {
  const store = loadUserConfigsStoreSync(userId);
  return Boolean(store.customOverrides[datasetId]?.config);
}

export function saveCustomDashboardOverride(
  datasetId: string,
  config: DashboardConfig,
  userId = 'personal'
): StorageSaveResult {
  const res = saveUserCustomOverride(userId, datasetId, config);
  return {
    saved: res.saved,
    quotaExceeded: false,
    warning: res.warning,
  };
}

export function removeCustomDashboardOverride(
  datasetId: string,
  userId = 'personal'
): void {
  removeUserCustomOverride(userId, datasetId);
}
