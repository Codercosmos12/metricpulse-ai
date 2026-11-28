import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  BarChart3,
  Users,
  DollarSign,
  FileSpreadsheet,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Database,
  Trash2,
  Lock,
  ChevronsUpDown,
} from 'lucide-react';
import { NavSection } from '../types/analytics';
import { ParsedDataset } from '../utils/csvParser';
import { DynamicNavLabels } from '../utils/workspacePreferences';
import {
  getProfileInitials,
  useUserWorkspace,
} from '../context/UserWorkspaceContext';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  navLabels?: DynamicNavLabels;
  activeDatasetId?: string;
  sampleDatasets?: ParsedDataset[];
  uploadedDatasets?: ParsedDataset[];
  onSelectDataset?: (dataset: ParsedDataset) => void;
  onRemoveUploadedDataset?: (id: string) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const BASE_NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'revenue', label: 'Revenue', icon: DollarSign },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  navLabels,
  activeDatasetId,
  sampleDatasets = [],
  uploadedDatasets = [],
  onSelectDataset,
  onRemoveUploadedDataset,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
}) => {
  const { activeProfile, activeUserId, openProfileModal } = useUserWorkspace();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setConfirmDeleteId(null);
  }, [activeUserId, uploadedDatasets.length]);

  const navItems = BASE_NAV_ITEMS.map((item) => {
    if (item.id === 'clients' && navLabels?.entityPluralLabel) {
      return { ...item, label: navLabels.entityPluralLabel };
    }
    if (item.id === 'revenue' && navLabels?.primaryMetricLabel) {
      return { ...item, label: navLabels.primaryMetricLabel };
    }
    return item;
  });
  const handleNavClick = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const profileInitials = getProfileInitials(activeProfile.name);

  const sidebarContent = (mobile: boolean) => {
    const collapsed = !mobile && isCollapsed;

    return (
      <div className="flex h-full flex-col justify-between bg-white dark:bg-[#111827] border-r border-[#E2E8F0] dark:border-slate-800/90 transition-colors duration-200">
        <div className="min-h-0 flex-1 flex flex-col">
          {/* Brand Header */}
          <div
            className={`flex items-center ${
              collapsed ? 'justify-center px-3' : 'justify-between px-5'
            } h-16 shrink-0 border-b border-[#E2E8F0] dark:border-slate-800/90`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#6D28D9] text-white text-sm font-bold tracking-tight shadow-xs"
                aria-hidden="true"
              >
                MP
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="text-sm font-semibold tracking-tight text-[#0F172A] dark:text-slate-100 truncate">
                    MetricPulse AI
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Workspace
                  </div>
                </div>
              )}
            </div>
            {mobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Navigation Links */}
          <nav
            className="p-3 space-y-1 shrink-0"
            aria-label="Primary workspace navigation"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  title={collapsed ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group flex w-full items-center ${
                    collapsed ? 'justify-center px-2.5' : 'justify-start px-3'
                  } py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#7C3AED]/10 text-[#6D28D9] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                      isActive
                        ? 'text-[#7C3AED] dark:text-[#C4B5FD]'
                        : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                    }`}
                  />
                  {!collapsed && <span className="ml-3 truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {/* Saved Datasets Quick-Switch (hidden cleanly when collapsed) */}
          {!collapsed && onSelectDataset && (
            <div className="px-3 pt-3 pb-2 border-t border-slate-100 dark:border-slate-800/80 min-h-0 flex-1 flex flex-col">
              <div className="flex items-center justify-between px-2 pb-2 shrink-0">
                <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  Saved Datasets
                </span>
                {uploadedDatasets.length > 0 && (
                  <span
                    title="Imported datasets are saved permanently in your browser for this profile"
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400"
                  >
                    <Lock className="h-2.5 w-2.5" />
                    <span>Saved</span>
                  </span>
                )}
              </div>
              <div className="space-y-1 overflow-y-auto pr-0.5">
                {uploadedDatasets.map((dataset) => {
                  const isCurrent = dataset.id === activeDatasetId;
                  const isPendingConfirm = confirmDeleteId === dataset.id;

                  return (
                    <div
                      key={dataset.id}
                      className={`rounded-lg transition-colors ${
                        isCurrent
                          ? 'bg-[#7C3AED]/10 text-[#6D28D9] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <div className="group flex items-center justify-between gap-1 px-2 py-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectDataset(dataset);
                            onCloseMobile();
                          }}
                          className="flex flex-1 items-center justify-between gap-1.5 min-w-0 text-left cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <Lock
                              className={`h-3 w-3 shrink-0 ${
                                isCurrent
                                  ? 'text-[#7C3AED] dark:text-[#C4B5FD]'
                                  : 'text-emerald-600/80 dark:text-emerald-400/80'
                              }`}
                              aria-label="Permanently saved locally"
                            />
                            <span className="truncate font-medium">
                              {dataset.name}
                            </span>
                          </span>
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                            {dataset.rowCount}
                          </span>
                        </button>

                        {onRemoveUploadedDataset && (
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
                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      {isPendingConfirm && onRemoveUploadedDataset && (
                        <div className="mx-2 mb-2 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50/90 dark:bg-rose-950/40 px-2 py-1.5">
                          <div className="text-[11px] font-medium text-rose-700 dark:text-rose-300 mb-1.5">
                            Delete permanently?
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(null);
                                onRemoveUploadedDataset(dataset.id);
                              }}
                              className="flex-1 rounded bg-rose-600 hover:bg-rose-700 px-2 py-1 text-[11px] font-medium text-white transition-colors cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(null);
                              }}
                              className="flex-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {sampleDatasets.map((dataset) => {
                  const isCurrent = dataset.id === activeDatasetId;
                  return (
                    <button
                      key={dataset.id}
                      type="button"
                      onClick={() => {
                        onSelectDataset(dataset);
                        onCloseMobile();
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-[#7C3AED]/10 text-[#6D28D9] dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Database
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isCurrent
                              ? 'text-[#7C3AED] dark:text-[#C4B5FD]'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        />
                        <span className="truncate font-medium">
                          {dataset.name}
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                        {dataset.rowCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Workspace Profile Switcher & Collapse Footer */}
        <div className="p-3 border-t border-[#E2E8F0] dark:border-slate-800/90 space-y-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              openProfileModal();
              if (mobile) onCloseMobile();
            }}
            title={
              collapsed
                ? `${activeProfile.name} — Switch or create profile`
                : 'Switch or create user workspace profile'
            }
            aria-label={`Active workspace profile: ${activeProfile.name}. Click to switch or create profile`}
            className={`flex w-full items-center ${
              collapsed ? 'justify-center px-2' : 'justify-between px-2.5'
            } py-2 rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#7C3AED]/15 text-[#6D28D9] dark:bg-[#7C3AED]/30 dark:text-[#DDD6FE] text-[11px] font-bold">
                {profileInitials}
              </span>
              {!collapsed && (
                <span className="min-w-0 text-left">
                  <span className="block text-xs font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                    {activeProfile.name}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Switch profile
                  </span>
                </span>
              )}
            </span>
            {!collapsed && (
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            )}
          </button>

          {!mobile && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`flex w-full items-center ${
                collapsed ? 'justify-center px-2.5' : 'justify-start px-3'
              } py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer`}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-[18px] w-[18px] shrink-0 text-slate-500 dark:text-slate-400" />
              ) : (
                <>
                  <PanelLeftClose className="h-[18px] w-[18px] shrink-0 text-slate-500 dark:text-slate-400" />
                  <span className="ml-3">Collapse sidebar</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ease-out ${
          isCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px] transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 max-w-[80vw] h-full shadow-xl">
            {sidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
