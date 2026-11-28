import React, { useEffect, useState } from 'react';
import {
  Check,
  Lock,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  getProfileInitials,
  useUserWorkspace,
} from '../context/UserWorkspaceContext';

interface UserProfileModalProps {
  onProfileChanged?: (profileName: string, action: 'switched' | 'created' | 'deleted') => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  onProfileChanged,
}) => {
  const {
    profiles,
    activeUserId,
    isProfileModalOpen,
    closeProfileModal,
    switchProfile,
    createProfile,
    deleteProfile,
  } = useUserWorkspace();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!isProfileModalOpen) {
      setConfirmDeleteId(null);
      setName('');
      setEmail('');
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeProfileModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isProfileModalOpen, closeProfileModal]);

  if (!isProfileModalOpen) return null;

  const handleSelectProfile = (userId: string, profileName: string) => {
    if (userId === activeUserId) {
      closeProfileModal();
      return;
    }
    switchProfile(userId);
    onProfileChanged?.(profileName, 'switched');
    closeProfileModal();
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const created = createProfile({ name: trimmed, email: email.trim() });
    setName('');
    setEmail('');
    onProfileChanged?.(created.name, 'created');
    closeProfileModal();
  };

  const handleConfirmDelete = async (userId: string, profileName: string) => {
    setIsDeleting(true);
    await deleteProfile(userId);
    setIsDeleting(false);
    setConfirmDeleteId(null);
    onProfileChanged?.(profileName, 'deleted');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
        onClick={closeProfileModal}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] dark:border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="user-profile-modal-title"
                className="text-base font-semibold text-[#0F172A] dark:text-slate-100"
              >
                User & Workspace Profiles
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Each profile keeps its imported CSVs, custom mappings, AI
                briefings, and currency settings strictly isolated locally.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeProfileModal}
            aria-label="Close workspace profile dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Profile List */}
        <div className="px-6 py-4 space-y-2.5 max-h-64 overflow-y-auto">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            <span>Saved Local Profiles ({profiles.length})</span>
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
              <Lock className="h-3 w-3" />
              Persistent IndexedDB
            </span>
          </div>

          <div className="space-y-2">
            {profiles.map((profile) => {
              const isActive = profile.id === activeUserId;
              const isPendingDelete = confirmDeleteId === profile.id;
              const initials = getProfileInitials(profile.name);

              return (
                <div
                  key={profile.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                    isActive
                      ? 'border-[#7C3AED]/40 bg-[#7C3AED]/6 dark:bg-[#7C3AED]/15'
                      : 'border-[#E2E8F0] dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectProfile(profile.id, profile.name)}
                    className="flex flex-1 items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold tracking-tight ${
                        isActive
                          ? 'bg-[#7C3AED] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[#0F172A] dark:text-slate-100 truncate">
                          {profile.name}
                        </span>
                        {profile.isDefault && (
                          <span className="text-[11px] text-slate-400 dark:text-slate-500">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {profile.email || 'Private local workspace'}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isActive && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] dark:text-[#C4B5FD] pr-1">
                        <Check className="h-3.5 w-3.5" />
                        <span>Active</span>
                      </span>
                    )}

                    {!profile.isDefault &&
                      (isPendingDelete ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() =>
                              void handleConfirmDelete(profile.id, profile.name)
                            }
                            className="rounded-md bg-rose-600 hover:bg-rose-700 px-2 py-1 text-[11px] font-medium text-white transition-colors cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md border border-[#E2E8F0] dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(profile.id)}
                          aria-label={`Delete profile ${profile.name}`}
                          title="Delete profile and all its local datasets"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Create New Profile Form */}
        <form
          onSubmit={handleCreateSubmit}
          className="border-t border-[#E2E8F0] dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 px-6 py-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-slate-100">
            <UserPlus className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#C4B5FD]" />
            <span>+ Create User / Client Profile</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="new-profile-name"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Profile Name *
              </label>
              <input
                id="new-profile-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Acme Corp or Sarah"
                className="w-full rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#111827] px-3 py-2 text-xs text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/40"
              />
            </div>

            <div>
              <label
                htmlFor="new-profile-email"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Email or Note (optional)
              </label>
              <input
                id="new-profile-email"
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g., sarah@acme.com"
                className="w-full rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#111827] px-3 py-2 text-xs text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/40"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeProfileModal}
              className="rounded-lg border border-[#E2E8F0] dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-45 disabled:pointer-events-none px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create & Switch</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
