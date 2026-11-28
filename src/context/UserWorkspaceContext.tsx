import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import {
  ACTIVE_USER_ID_KEY,
  WORKSPACE_PROFILES_KEY,
  purgeEntireUserWorkspace,
} from '../utils/permanentStorage';

export interface UserProfile {
  id: string;
  name: string;
  email?: string;
  createdAt: string;
  isDefault?: boolean;
}

export const DEFAULT_USER_PROFILE: UserProfile = {
  id: 'personal',
  name: 'Personal Workspace',
  email: 'Default local workspace',
  createdAt: '2026-01-01T00:00:00.000Z',
  isDefault: true,
};

interface UserWorkspaceContextValue {
  profiles: UserProfile[];
  activeProfile: UserProfile;
  activeUserId: string;
  isProfileModalOpen: boolean;
  openProfileModal: () => void;
  closeProfileModal: () => void;
  switchProfile: (userId: string) => void;
  createProfile: (input: { name: string; email?: string }) => UserProfile;
  deleteProfile: (userId: string) => Promise<void>;
}

const UserWorkspaceContext = createContext<UserWorkspaceContextValue | null>(
  null
);

function loadStoredProfiles(): UserProfile[] {
  if (typeof window === 'undefined') return [DEFAULT_USER_PROFILE];
  try {
    const raw = window.localStorage.getItem(WORKSPACE_PROFILES_KEY);
    if (!raw) return [DEFAULT_USER_PROFILE];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [DEFAULT_USER_PROFILE];
    }
    const sanitized: UserProfile[] = parsed
      .filter(
        (p): p is UserProfile =>
          Boolean(p) &&
          typeof p.id === 'string' &&
          p.id.trim().length > 0 &&
          typeof p.name === 'string' &&
          p.name.trim().length > 0
      )
      .map((p) => ({
        id: p.id.trim(),
        name: p.name.trim(),
        email: typeof p.email === 'string' ? p.email.trim() : undefined,
        createdAt:
          typeof p.createdAt === 'string'
            ? p.createdAt
            : new Date().toISOString(),
        isDefault: p.id === DEFAULT_USER_PROFILE.id ? true : Boolean(p.isDefault),
      }));

    if (!sanitized.some((p) => p.id === DEFAULT_USER_PROFILE.id)) {
      return [DEFAULT_USER_PROFILE, ...sanitized];
    }
    return sanitized;
  } catch {
    return [DEFAULT_USER_PROFILE];
  }
}

function persistProfiles(profiles: UserProfile[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      WORKSPACE_PROFILES_KEY,
      JSON.stringify(profiles)
    );
  } catch {
    // Ignore storage quota errors
  }
}

function loadActiveUserId(profiles: UserProfile[]): string {
  if (typeof window === 'undefined') return DEFAULT_USER_PROFILE.id;
  try {
    const saved = window.localStorage.getItem(ACTIVE_USER_ID_KEY);
    if (saved && profiles.some((p) => p.id === saved)) {
      return saved;
    }
    return profiles[0]?.id ?? DEFAULT_USER_PROFILE.id;
  } catch {
    return DEFAULT_USER_PROFILE.id;
  }
}

function persistActiveUserId(userId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_USER_ID_KEY, userId);
  } catch {
    // Ignore storage quota errors
  }
}

export function getProfileInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'PW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const UserWorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [profiles, setProfiles] = useState<UserProfile[]>(loadStoredProfiles);
  const [activeUserId, setActiveUserId] = useState<string>(() =>
    loadActiveUserId(loadStoredProfiles())
  );
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const openProfileModal = useCallback(() => setIsProfileModalOpen(true), []);
  const closeProfileModal = useCallback(() => setIsProfileModalOpen(false), []);

  const switchProfile = useCallback(
    (userId: string) => {
      if (!profiles.some((p) => p.id === userId)) return;
      setActiveUserId(userId);
      persistActiveUserId(userId);
    },
    [profiles]
  );

  const createProfile = useCallback(
    (input: { name: string; email?: string }): UserProfile => {
      const cleanName = input.name.trim() || 'Client Workspace';
      const cleanEmail = input.email?.trim() || undefined;
      const slug =
        cleanName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 20) || 'user';
      const uniqueId = `${slug}_${Date.now().toString(36)}`;

      const created: UserProfile = {
        id: uniqueId,
        name: cleanName,
        email: cleanEmail,
        createdAt: new Date().toISOString(),
        isDefault: false,
      };

      setProfiles((prev) => {
        const next = [...prev, created];
        persistProfiles(next);
        return next;
      });
      setActiveUserId(created.id);
      persistActiveUserId(created.id);
      return created;
    },
    []
  );

  const deleteProfile = useCallback(
    async (userId: string): Promise<void> => {
      if (userId === DEFAULT_USER_PROFILE.id) return;
      await purgeEntireUserWorkspace(userId);
      setProfiles((prev) => {
        const next = prev.filter((p) => p.id !== userId);
        const safeNext =
          next.length > 0 ? next : [DEFAULT_USER_PROFILE];
        persistProfiles(safeNext);
        return safeNext;
      });
      if (activeUserId === userId) {
        setActiveUserId(DEFAULT_USER_PROFILE.id);
        persistActiveUserId(DEFAULT_USER_PROFILE.id);
      }
    },
    [activeUserId]
  );

  const activeProfile = useMemo(() => {
    return (
      profiles.find((p) => p.id === activeUserId) ??
      profiles[0] ??
      DEFAULT_USER_PROFILE
    );
  }, [profiles, activeUserId]);

  const value = useMemo<UserWorkspaceContextValue>(
    () => ({
      profiles,
      activeProfile,
      activeUserId: activeProfile.id,
      isProfileModalOpen,
      openProfileModal,
      closeProfileModal,
      switchProfile,
      createProfile,
      deleteProfile,
    }),
    [
      profiles,
      activeProfile,
      isProfileModalOpen,
      openProfileModal,
      closeProfileModal,
      switchProfile,
      createProfile,
      deleteProfile,
    ]
  );

  return (
    <UserWorkspaceContext.Provider value={value}>
      {children}
    </UserWorkspaceContext.Provider>
  );
};

export function useUserWorkspace(): UserWorkspaceContextValue {
  const ctx = useContext(UserWorkspaceContext);
  if (!ctx) {
    return {
      profiles: [DEFAULT_USER_PROFILE],
      activeProfile: DEFAULT_USER_PROFILE,
      activeUserId: DEFAULT_USER_PROFILE.id,
      isProfileModalOpen: false,
      openProfileModal: () => {},
      closeProfileModal: () => {},
      switchProfile: () => {},
      createProfile: () => DEFAULT_USER_PROFILE,
      deleteProfile: async () => {},
    };
  }
  return ctx;
}
