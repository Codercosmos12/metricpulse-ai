import React from 'react';
import {
  Database,
  MessageSquareText,
  Upload,
  X,
  ArrowRight,
} from 'lucide-react';

interface InteractiveDemoBannerProps {
  activeDatasetName: string;
  nextSampleName: string;
  onSwitchNextSample: () => void;
  onFocusAskBar: () => void;
  onOpenUploadModal: () => void;
  onDismiss: () => void;
}

export const InteractiveDemoBanner: React.FC<InteractiveDemoBannerProps> = ({
  activeDatasetName,
  nextSampleName,
  onSwitchNextSample,
  onFocusAskBar,
  onOpenUploadModal,
  onDismiss,
}) => {
  return (
    <section
      aria-label="Live Interactive Demo guide"
      className="no-print rounded-xl border border-[#7C3AED]/20 dark:border-[#7C3AED]/30 bg-white dark:bg-[#111827] p-4 sm:px-5 sm:py-4 transition-colors duration-200"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Live Interactive Demo
            </h2>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
              ·
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Viewing <strong className="font-medium text-slate-700 dark:text-slate-200">{activeDatasetName}</strong> — try any action below to test dynamic schema mapping
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss interactive demo guide"
          title="Dismiss guide"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors shrink-0 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={onSwitchNextSample}
          className="group flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-left hover:border-[#7C3AED]/40 hover:bg-[#7C3AED]/[0.04] dark:hover:bg-[#7C3AED]/10 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
              <Database className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                1. Switch Sample Datasets
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Load {nextSampleName}
              </div>
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#7C3AED] dark:group-hover:text-[#C4B5FD] transition-colors" />
        </button>

        <button
          type="button"
          onClick={onFocusAskBar}
          className="group flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-left hover:border-[#7C3AED]/40 hover:bg-[#7C3AED]/[0.04] dark:hover:bg-[#7C3AED]/10 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
              <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                2. Ask in Plain English
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Filter or rank with natural language
              </div>
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#7C3AED] dark:group-hover:text-[#C4B5FD] transition-colors" />
        </button>

        <button
          type="button"
          onClick={onOpenUploadModal}
          className="group flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-left hover:border-[#7C3AED]/40 hover:bg-[#7C3AED]/[0.04] dark:hover:bg-[#7C3AED]/10 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
              <Upload className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                3. Upload Any CSV
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Drop a file or paste raw CSV
              </div>
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#7C3AED] dark:group-hover:text-[#C4B5FD] transition-colors" />
        </button>
      </div>
    </section>
  );
};
