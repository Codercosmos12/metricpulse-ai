import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { EXCHANGE_RATES } from '../utils/formatters';
import {
  CurrencySymbol,
  DEFAULT_WORKSPACE_PREFERENCES,
  DefaultPageSize,
  WorkspacePreferences,
  loadWorkspacePreferences,
  sanitizeExchangeRates,
  saveWorkspacePreferences,
} from '../utils/workspacePreferences';
import { useUserWorkspace } from './UserWorkspaceContext';

interface PreferencesContextValue {
  preferences: WorkspacePreferences;
  currencySymbol: CurrencySymbol;
  compactNumbers: boolean;
  defaultPageSize: DefaultPageSize;
  exchangeRates: Record<CurrencySymbol, number>;
  activeExchangeRate: number;
  setCurrencySymbol: (symbol: CurrencySymbol) => void;
  setCompactNumbers: (compact: boolean) => void;
  setDefaultPageSize: (pageSize: DefaultPageSize) => void;
  setExchangeRate: (symbol: CurrencySymbol, rate: number) => void;
  resetExchangeRate: (symbol: CurrencySymbol) => void;
  updatePreferences: (next: WorkspacePreferences) => void;
  resetPreferences: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { activeUserId } = useUserWorkspace();
  const [preferences, setPreferences] = useState<WorkspacePreferences>(() =>
    loadWorkspacePreferences(activeUserId)
  );

  useEffect(() => {
    setPreferences(loadWorkspacePreferences(activeUserId));
  }, [activeUserId]);

  const updatePreferences = useCallback(
    (next: WorkspacePreferences) => {
      const compact =
        typeof next.compactNumbers === 'boolean'
          ? next.compactNumbers
          : next.numberFormat === 'compact';
      const normalized: WorkspacePreferences = {
        currencySymbol: next.currencySymbol,
        compactNumbers: compact,
        numberFormat: compact ? 'compact' : 'standard',
        defaultPageSize: next.defaultPageSize,
        exchangeRates: sanitizeExchangeRates(next.exchangeRates),
      };
      setPreferences(normalized);
      saveWorkspacePreferences(normalized, activeUserId);
    },
    [activeUserId]
  );

  const setCurrencySymbol = useCallback(
    (currencySymbol: CurrencySymbol) => {
      setPreferences((prev) => {
        const next: WorkspacePreferences = { ...prev, currencySymbol };
        saveWorkspacePreferences(next, activeUserId);
        return next;
      });
    },
    [activeUserId]
  );

  const setCompactNumbers = useCallback(
    (compactNumbers: boolean) => {
      setPreferences((prev) => {
        const next: WorkspacePreferences = {
          ...prev,
          compactNumbers,
          numberFormat: compactNumbers ? 'compact' : 'standard',
        };
        saveWorkspacePreferences(next, activeUserId);
        return next;
      });
    },
    [activeUserId]
  );

  const setDefaultPageSize = useCallback(
    (defaultPageSize: DefaultPageSize) => {
      setPreferences((prev) => {
        const next: WorkspacePreferences = { ...prev, defaultPageSize };
        saveWorkspacePreferences(next, activeUserId);
        return next;
      });
    },
    [activeUserId]
  );

  const setExchangeRate = useCallback(
    (symbol: CurrencySymbol, rate: number) => {
      if (symbol === '$' || !Number.isFinite(rate) || rate <= 0) return;
      setPreferences((prev) => {
        const nextRates = {
          ...sanitizeExchangeRates(prev.exchangeRates),
          [symbol]: rate,
        };
        const next: WorkspacePreferences = {
          ...prev,
          exchangeRates: nextRates,
        };
        saveWorkspacePreferences(next, activeUserId);
        return next;
      });
    },
    [activeUserId]
  );

  const resetExchangeRate = useCallback(
    (symbol: CurrencySymbol) => {
      setPreferences((prev) => {
        const nextRates = {
          ...sanitizeExchangeRates(prev.exchangeRates),
          [symbol]: EXCHANGE_RATES[symbol],
        };
        const next: WorkspacePreferences = {
          ...prev,
          exchangeRates: nextRates,
        };
        saveWorkspacePreferences(next, activeUserId);
        return next;
      });
    },
    [activeUserId]
  );

  const resetPreferences = useCallback(() => {
    const defaults: WorkspacePreferences = {
      ...DEFAULT_WORKSPACE_PREFERENCES,
      exchangeRates: { ...EXCHANGE_RATES },
    };
    setPreferences(defaults);
    saveWorkspacePreferences(defaults, activeUserId);
  }, [activeUserId]);

  const activeExchangeRate =
    preferences.exchangeRates?.[preferences.currencySymbol] ??
    EXCHANGE_RATES[preferences.currencySymbol] ??
    1;

  const value = useMemo<PreferencesContextValue>(
    () => ({
      preferences,
      currencySymbol: preferences.currencySymbol,
      compactNumbers: preferences.compactNumbers,
      defaultPageSize: preferences.defaultPageSize,
      exchangeRates: preferences.exchangeRates,
      activeExchangeRate,
      setCurrencySymbol,
      setCompactNumbers,
      setDefaultPageSize,
      setExchangeRate,
      resetExchangeRate,
      updatePreferences,
      resetPreferences,
    }),
    [
      preferences,
      activeExchangeRate,
      setCurrencySymbol,
      setCompactNumbers,
      setDefaultPageSize,
      setExchangeRate,
      resetExchangeRate,
      updatePreferences,
      resetPreferences,
    ]
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
};

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    return {
      preferences: DEFAULT_WORKSPACE_PREFERENCES,
      currencySymbol: DEFAULT_WORKSPACE_PREFERENCES.currencySymbol,
      compactNumbers: DEFAULT_WORKSPACE_PREFERENCES.compactNumbers,
      defaultPageSize: DEFAULT_WORKSPACE_PREFERENCES.defaultPageSize,
      exchangeRates: EXCHANGE_RATES,
      activeExchangeRate:
        EXCHANGE_RATES[DEFAULT_WORKSPACE_PREFERENCES.currencySymbol],
      setCurrencySymbol: () => {},
      setCompactNumbers: () => {},
      setDefaultPageSize: () => {},
      setExchangeRate: () => {},
      resetExchangeRate: () => {},
      updatePreferences: () => {},
      resetPreferences: () => {},
    };
  }
  return ctx;
}
