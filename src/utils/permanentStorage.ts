import { DashboardConfig } from '../services/geminiDashboardMapper';
import { ExecutiveBriefing } from '../services/geminiInsightsService';
import { DatasetProfile } from './columnProfiler';
import { ParsedDataset } from './csvParser';
import {
  DEFAULT_WORKSPACE_PREFERENCES,
  WorkspacePreferences,
} from './formatters';

const IDB_NAME = 'client_analytics_permanent_db';
const IDB_VERSION = 1;
const IDB_STORE = 'workspace_kv';

export const WORKSPACE_PROFILES_KEY = 'ca_workspace_profiles_v1';
export const ACTIVE_USER_ID_KEY = 'ca_active_user_id_v1';
const LEGACY_MIGRATED_KEY = 'ca_legacy_migrated_v1';

// Legacy global keys (migrated once into the default 'personal' user workspace if present)
const LEGACY_UPLOADED_KEY = 'client-analytics-uploaded-datasets';
const LEGACY_ACTIVE_ID_KEY = 'client-analytics-active-dataset-id';
const LEGACY_OVERRIDES_KEY = 'client-analytics-custom-overrides-v1';
const LEGACY_CONFIG_CACHE_KEY = 'client-analytics-dashboard-config-cache-v1';
const LEGACY_BRIEFING_CACHE_KEY = 'client-analytics-briefing-cache-v1';
const LEGACY_PREFS_KEY = 'client-analytics-workspace-prefs-v1';

export interface UserStorageKeys {
  datasets: string;
  configs: string;
  briefings: string;
  prefs: string;
  activeDatasetId: string;
}

export function getUserStorageKeys(userId: string): UserStorageKeys {
  const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'personal';
  return {
    datasets: `ca_user_${safeId}_datasets`,
    configs: `ca_user_${safeId}_configs`,
    briefings: `ca_user_${safeId}_briefings`,
    prefs: `ca_user_${safeId}_prefs`,
    activeDatasetId: `ca_user_${safeId}_active_dataset`,
  };
}

export interface CachedConfigEntry {
  fingerprint: string;
  config: DashboardConfig;
  cachedAt: string;
}

export interface CustomOverrideEntry {
  config: DashboardConfig;
  updatedAt: string;
}

export interface UserConfigsStore {
  aiConfigs: Record<string, CachedConfigEntry>;
  customOverrides: Record<string, CustomOverrideEntry>;
}

export interface CachedBriefingEntry {
  fingerprint: string;
  briefing: ExecutiveBriefing;
  cachedAt: string;
}

export type StorageBackendType = 'indexeddb' | 'localstorage';

export interface PermanentSaveResult {
  saved: boolean;
  backend: StorageBackendType;
  warning?: string;
}

const SAFE_LOCALSTORAGE_BYTE_LIMIT = 3_800_000;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openWorkspaceDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

async function idbGet<T>(key: string): Promise<{ found: boolean; value?: T }> {
  const db = await openWorkspaceDb();
  if (!db) return { found: false };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        const record = req.result as { key: string; value: T } | undefined;
        if (record && 'value' in record) {
          resolve({ found: true, value: record.value });
        } else {
          resolve({ found: false });
        }
      };
      req.onerror = () => resolve({ found: false });
    } catch {
      resolve({ found: false });
    }
  });
}

async function idbSet(key: string, value: unknown): Promise<boolean> {
  const db = await openWorkspaceDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({
        key,
        value,
        updatedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbDelete(key: string): Promise<boolean> {
  const db = await openWorkspaceDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function readLocalJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeLocalJson(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const serialized = JSON.stringify(value);
    if (serialized.length * 2 > SAFE_LOCALSTORAGE_BYTE_LIMIT) {
      return false;
    }
    window.localStorage.setItem(key, serialized);
    return true;
  } catch {
    return false;
  }
}

function removeLocalKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

/**
 * One-time safe migration of pre-multi-user data into the default 'personal' workspace
 * so any previously uploaded datasets or overrides remain preserved.
 */
async function migrateLegacyDataIfNeeded(userId: string): Promise<void> {
  if (typeof window === 'undefined' || userId !== 'personal') return;
  try {
    if (window.localStorage.getItem(LEGACY_MIGRATED_KEY) === 'true') return;

    const keys = getUserStorageKeys('personal');
    const existingIdb = await idbGet<ParsedDataset[]>(keys.datasets);
    const hasScopedDatasets =
      (existingIdb.found &&
        Array.isArray(existingIdb.value) &&
        existingIdb.value.length > 0) ||
      Boolean(readLocalJson<ParsedDataset[]>(keys.datasets)?.length);

    if (!hasScopedDatasets) {
      const legacyDatasets = readLocalJson<ParsedDataset[]>(LEGACY_UPLOADED_KEY);
      if (Array.isArray(legacyDatasets) && legacyDatasets.length > 0) {
        await idbSet(keys.datasets, legacyDatasets);
        writeLocalJson(keys.datasets, legacyDatasets);
      }
    }

    const legacyAiConfigs =
      readLocalJson<Record<string, CachedConfigEntry>>(LEGACY_CONFIG_CACHE_KEY) ??
      {};
    const legacyOverrides =
      readLocalJson<Record<string, CustomOverrideEntry>>(LEGACY_OVERRIDES_KEY) ??
      {};
    if (
      Object.keys(legacyAiConfigs).length > 0 ||
      Object.keys(legacyOverrides).length > 0
    ) {
      const existingConfigs = readLocalJson<UserConfigsStore>(keys.configs);
      if (!existingConfigs) {
        const merged: UserConfigsStore = {
          aiConfigs: legacyAiConfigs,
          customOverrides: legacyOverrides,
        };
        writeLocalJson(keys.configs, merged);
        await idbSet(keys.configs, merged);
      }
    }

    const legacyBriefings =
      readLocalJson<Record<string, CachedBriefingEntry>>(
        LEGACY_BRIEFING_CACHE_KEY
      ) ?? {};
    if (Object.keys(legacyBriefings).length > 0 && !readLocalJson(keys.briefings)) {
      writeLocalJson(keys.briefings, legacyBriefings);
      await idbSet(keys.briefings, legacyBriefings);
    }

    const legacyPrefs = readLocalJson<WorkspacePreferences>(LEGACY_PREFS_KEY);
    if (legacyPrefs && !readLocalJson(keys.prefs)) {
      writeLocalJson(keys.prefs, legacyPrefs);
    }

    const legacyActiveId = window.localStorage.getItem(LEGACY_ACTIVE_ID_KEY);
    if (
      legacyActiveId &&
      !window.localStorage.getItem(keys.activeDatasetId)
    ) {
      window.localStorage.setItem(keys.activeDatasetId, legacyActiveId);
    }

    window.localStorage.setItem(LEGACY_MIGRATED_KEY, 'true');
  } catch {
    // Non-fatal migration guard
  }
}

export async function loadUserDatasets(userId: string): Promise<{
  datasets: ParsedDataset[];
  backend: StorageBackendType;
}> {
  await migrateLegacyDataIfNeeded(userId);
  const keys = getUserStorageKeys(userId);

  const idbRes = await idbGet<ParsedDataset[]>(keys.datasets);
  if (idbRes.found && Array.isArray(idbRes.value)) {
    return { datasets: idbRes.value, backend: 'indexeddb' };
  }

  const lsDatasets = readLocalJson<ParsedDataset[]>(keys.datasets);
  if (Array.isArray(lsDatasets)) {
    // Promote localStorage fallback datasets into IndexedDB if IndexedDB is available
    const promoted = await idbSet(keys.datasets, lsDatasets);
    return {
      datasets: lsDatasets,
      backend: promoted ? 'indexeddb' : 'localstorage',
    };
  }

  const db = await openWorkspaceDb();
  return {
    datasets: [],
    backend: db ? 'indexeddb' : 'localstorage',
  };
}

export async function saveUserDatasets(
  userId: string,
  datasets: ParsedDataset[]
): Promise<PermanentSaveResult> {
  const keys = getUserStorageKeys(userId);
  const savedToIdb = await idbSet(keys.datasets, datasets);

  if (savedToIdb) {
    // Mirror smaller payloads in localStorage; clear oversized mirror so IndexedDB remains authoritative
    const mirrored = writeLocalJson(keys.datasets, datasets);
    if (!mirrored) {
      removeLocalKey(keys.datasets);
    }
    return { saved: true, backend: 'indexeddb' };
  }

  const savedToLs = writeLocalJson(keys.datasets, datasets);
  if (savedToLs) {
    return { saved: true, backend: 'localstorage' };
  }

  return {
    saved: false,
    backend: 'localstorage',
    warning:
      'Browser IndexedDB is unavailable and dataset exceeds localStorage (~3.8 MB). It will stay loaded for this session.',
  };
}

export function loadUserConfigsStoreSync(userId: string): UserConfigsStore {
  const keys = getUserStorageKeys(userId);
  const parsed = readLocalJson<UserConfigsStore>(keys.configs);
  if (parsed && typeof parsed === 'object') {
    return {
      aiConfigs:
        parsed.aiConfigs && typeof parsed.aiConfigs === 'object'
          ? parsed.aiConfigs
          : {},
      customOverrides:
        parsed.customOverrides && typeof parsed.customOverrides === 'object'
          ? parsed.customOverrides
          : {},
    };
  }
  return { aiConfigs: {}, customOverrides: {} };
}

export async function hydrateUserConfigsStore(
  userId: string
): Promise<UserConfigsStore> {
  const keys = getUserStorageKeys(userId);
  const idbRes = await idbGet<UserConfigsStore>(keys.configs);
  if (idbRes.found && idbRes.value && typeof idbRes.value === 'object') {
    const normalized: UserConfigsStore = {
      aiConfigs: idbRes.value.aiConfigs ?? {},
      customOverrides: idbRes.value.customOverrides ?? {},
    };
    writeLocalJson(keys.configs, normalized);
    return normalized;
  }
  const syncStore = loadUserConfigsStoreSync(userId);
  if (
    Object.keys(syncStore.aiConfigs).length > 0 ||
    Object.keys(syncStore.customOverrides).length > 0
  ) {
    await idbSet(keys.configs, syncStore);
  }
  return syncStore;
}

export function saveUserConfigsStore(
  userId: string,
  store: UserConfigsStore
): void {
  const keys = getUserStorageKeys(userId);
  writeLocalJson(keys.configs, store);
  void idbSet(keys.configs, store);
}

export function loadUserBriefingsStoreSync(
  userId: string
): Record<string, CachedBriefingEntry> {
  const keys = getUserStorageKeys(userId);
  const parsed = readLocalJson<Record<string, CachedBriefingEntry>>(
    keys.briefings
  );
  return parsed && typeof parsed === 'object' ? parsed : {};
}

export async function hydrateUserBriefingsStore(
  userId: string
): Promise<Record<string, CachedBriefingEntry>> {
  const keys = getUserStorageKeys(userId);
  const idbRes = await idbGet<Record<string, CachedBriefingEntry>>(
    keys.briefings
  );
  if (idbRes.found && idbRes.value && typeof idbRes.value === 'object') {
    writeLocalJson(keys.briefings, idbRes.value);
    return idbRes.value;
  }
  const syncStore = loadUserBriefingsStoreSync(userId);
  if (Object.keys(syncStore).length > 0) {
    await idbSet(keys.briefings, syncStore);
  }
  return syncStore;
}

export function saveUserBriefingsStore(
  userId: string,
  store: Record<string, CachedBriefingEntry>
): void {
  const keys = getUserStorageKeys(userId);
  writeLocalJson(keys.briefings, store);
  void idbSet(keys.briefings, store);
}

export function loadUserCustomOverride(
  userId: string,
  datasetId: string,
  profile: DatasetProfile,
  sanitizeFn: (raw: any, profile: DatasetProfile) => DashboardConfig
): DashboardConfig | null {
  const store = loadUserConfigsStoreSync(userId);
  const entry = store.customOverrides[datasetId];
  if (!entry?.config) return null;
  return sanitizeFn(entry.config, profile);
}

export function saveUserCustomOverride(
  userId: string,
  datasetId: string,
  config: DashboardConfig
): PermanentSaveResult {
  const store = loadUserConfigsStoreSync(userId);
  store.customOverrides[datasetId] = {
    config,
    updatedAt: new Date().toISOString(),
  };
  saveUserConfigsStore(userId, store);
  return { saved: true, backend: 'indexeddb' };
}

export function removeUserCustomOverride(
  userId: string,
  datasetId: string
): void {
  const store = loadUserConfigsStoreSync(userId);
  if (datasetId in store.customOverrides) {
    delete store.customOverrides[datasetId];
    saveUserConfigsStore(userId, store);
  }
}

export function loadUserActiveDatasetId(
  userId: string,
  fallbackId: string
): string {
  if (typeof window === 'undefined') return fallbackId;
  try {
    const keys = getUserStorageKeys(userId);
    return window.localStorage.getItem(keys.activeDatasetId) || fallbackId;
  } catch {
    return fallbackId;
  }
}

export function saveUserActiveDatasetId(
  userId: string,
  datasetId: string
): void {
  if (typeof window === 'undefined') return;
  try {
    const keys = getUserStorageKeys(userId);
    window.localStorage.setItem(keys.activeDatasetId, datasetId);
  } catch {
    // Ignore storage errors
  }
}

export function getUserAiCacheStats(userId: string): {
  configEntries: number;
  briefingEntries: number;
  totalEntries: number;
} {
  const configs = loadUserConfigsStoreSync(userId);
  const briefings = loadUserBriefingsStoreSync(userId);
  const configEntries = Object.keys(configs.aiConfigs).length;
  const briefingEntries = Object.keys(briefings).length;
  return {
    configEntries,
    briefingEntries,
    totalEntries: configEntries + briefingEntries,
  };
}

export async function clearUserAiCaches(
  userId: string
): Promise<{ clearedEntries: number }> {
  const stats = getUserAiCacheStats(userId);
  const keys = getUserStorageKeys(userId);

  const configs = loadUserConfigsStoreSync(userId);
  configs.aiConfigs = {};
  writeLocalJson(keys.configs, configs);
  await idbSet(keys.configs, configs);

  writeLocalJson(keys.briefings, {});
  await idbSet(keys.briefings, {});

  return { clearedEntries: stats.totalEntries };
}

/**
 * Completely purges an uploaded dataset's rows, custom dashboard overrides,
 * and cached AI configs/briefings from both IndexedDB and localStorage
 * for the specified user profile.
 */
export async function deleteUserDatasetPermanently(
  userId: string,
  datasetId: string,
  remainingDatasets: ParsedDataset[]
): Promise<void> {
  await saveUserDatasets(userId, remainingDatasets);

  const configs = loadUserConfigsStoreSync(userId);
  let configsDirty = false;
  if (datasetId in configs.aiConfigs) {
    delete configs.aiConfigs[datasetId];
    configsDirty = true;
  }
  if (datasetId in configs.customOverrides) {
    delete configs.customOverrides[datasetId];
    configsDirty = true;
  }
  if (configsDirty) {
    const keys = getUserStorageKeys(userId);
    writeLocalJson(keys.configs, configs);
    await idbSet(keys.configs, configs);
  }

  const briefings = loadUserBriefingsStoreSync(userId);
  if (datasetId in briefings) {
    delete briefings[datasetId];
    const keys = getUserStorageKeys(userId);
    writeLocalJson(keys.briefings, briefings);
    await idbSet(keys.briefings, briefings);
  }
}

/**
 * Deletes all stored datasets, configs, briefings, and preferences when a user
 * explicitly deletes an entire custom workspace profile.
 */
export async function purgeEntireUserWorkspace(userId: string): Promise<void> {
  const keys = getUserStorageKeys(userId);
  removeLocalKey(keys.datasets);
  removeLocalKey(keys.configs);
  removeLocalKey(keys.briefings);
  removeLocalKey(keys.prefs);
  removeLocalKey(keys.activeDatasetId);

  await Promise.all([
    idbDelete(keys.datasets),
    idbDelete(keys.configs),
    idbDelete(keys.briefings),
  ]);
}

export function getDefaultWorkspacePrefs(): WorkspacePreferences {
  return {
    ...DEFAULT_WORKSPACE_PREFERENCES,
    exchangeRates: { ...DEFAULT_WORKSPACE_PREFERENCES.exchangeRates },
  };
}
