import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileDown,
  Copy,
  Check,
  Printer,
  FileText,
  Calendar,
  Loader2,
} from 'lucide-react';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import { KpiCardData } from '../../types/analytics';
import { ParsedDataset } from '../../utils/csvParser';
import { DatasetProfile, profileDataset } from '../../utils/columnProfiler';
import { DashboardConfig } from '../../services/geminiDashboardMapper';
import { ExecutiveBriefing } from '../../services/geminiInsightsService';
import {
  StatisticalBrief,
  buildStatisticalBrief,
} from '../../utils/anomalyDetector';
import {
  buildCategoryBreakdown,
  parseFlexibleDate,
} from '../../utils/chartAggregator';
import { computeKpiCards } from '../../utils/metricCalculator';
import {
  WorkspacePreferences,
  formatMetricValue,
} from '../../utils/formatters';
import { usePreferences } from '../../context/PreferencesContext';

type ReportScope = 'all' | '30d' | '7d';

const SCOPE_OPTIONS: { id: ReportScope; label: string }[] = [
  { id: 'all', label: 'All Records' },
  { id: '30d', label: 'Last 30 Days' },
  { id: '7d', label: 'Last 7 Days' },
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

interface ReportsViewProps {
  dataset: ParsedDataset;
  profile: DatasetProfile;
  config: DashboardConfig;
  computedKpis: KpiCardData[];
  briefing: ExecutiveBriefing;
  statisticalBrief: StatisticalBrief;
  preferences?: WorkspacePreferences;
  onNotify: (message: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  dataset,
  profile,
  config,
  computedKpis,
  briefing,
  statisticalBrief,
  preferences: propPreferences,
  onNotify,
}) => {
  const { preferences: ctxPreferences } = usePreferences();
  const preferences = propPreferences ?? ctxPreferences;
  const [copied, setCopied] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const reportRef = useRef<HTMLElement | null>(null);

  const defaultReportTitle = `${dataset.name} — Executive Analytics Brief`;
  const [customTitle, setCustomTitle] = useState<string>(defaultReportTitle);
  const [scope, setScope] = useState<ReportScope>('all');

  useEffect(() => {
    setCustomTitle(`${dataset.name} — Executive Analytics Brief`);
    setScope('all');
  }, [dataset.id, dataset.name]);

  const effectiveTitle = customTitle.trim() || defaultReportTitle;

  // Determine the active date column for date-range filtering
  const activeDateColumn = useMemo(() => {
    const candidate =
      config.tableConfig.dateColumn ||
      config.trendChart.dateColumn ||
      profile.columns.find((c) => c.type === 'date')?.name ||
      '';
    return candidate && dataset.headers.includes(candidate) ? candidate : '';
  }, [config, profile.columns, dataset.headers]);

  // Compute scoped dataset rows based on All Records / Last 30 Days / Last 7 Days
  const { scopedDataset, hasDateValues, scopeWindowLabel } = useMemo(() => {
    if (!activeDateColumn) {
      return {
        scopedDataset: dataset,
        hasDateValues: false,
        scopeWindowLabel: 'All Records',
      };
    }

    const rowDates = dataset.rows.map((row) =>
      parseFlexibleDate(row[activeDateColumn])
    );
    const validTimes = rowDates
      .filter((d): d is Date => d !== null)
      .map((d) => d.getTime());

    if (validTimes.length === 0) {
      return {
        scopedDataset: dataset,
        hasDateValues: false,
        scopeWindowLabel: 'All Records',
      };
    }

    if (scope === 'all') {
      const minDate = new Date(Math.min(...validTimes));
      const maxDate = new Date(Math.max(...validTimes));
      const fmt = (d: Date) =>
        d.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
      return {
        scopedDataset: dataset,
        hasDateValues: true,
        scopeWindowLabel: `All Records (${fmt(minDate)} – ${fmt(maxDate)})`,
      };
    }

    const days = scope === '7d' ? 7 : 30;
    const anchorMs = Math.max(...validTimes);
    const cutoffMs = anchorMs - days * MS_PER_DAY;

    const filteredRows: Record<string, any>[] = [];
    const filteredRawRows: Record<string, string>[] = [];

    dataset.rows.forEach((row, idx) => {
      const dt = rowDates[idx];
      if (dt && dt.getTime() >= cutoffMs && dt.getTime() <= anchorMs) {
        filteredRows.push(row);
        if (dataset.rawRows?.[idx]) {
          filteredRawRows.push(dataset.rawRows[idx]);
        }
      }
    });

    const nextDataset: ParsedDataset = {
      ...dataset,
      rows: filteredRows,
      rawRows: filteredRawRows,
      rowCount: filteredRows.length,
    };

    const cutoffLabel = new Date(cutoffMs).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const anchorLabel = new Date(anchorMs).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    return {
      scopedDataset: nextDataset,
      hasDateValues: true,
      scopeWindowLabel: `Last ${days} Days (${cutoffLabel} – ${anchorLabel})`,
    };
  }, [dataset, activeDateColumn, scope]);

  // Recompute profile, KPIs, and statistical brief for the selected scope
  const scopedProfile = useMemo(
    () =>
      scope === 'all' || !hasDateValues
        ? profile
        : profileDataset(scopedDataset),
    [scope, hasDateValues, profile, scopedDataset]
  );

  const scopedKpis = useMemo(
    () =>
      scope === 'all' || !hasDateValues
        ? computedKpis
        : computeKpiCards(scopedDataset, scopedProfile, config, preferences),
    [
      scope,
      hasDateValues,
      computedKpis,
      scopedDataset,
      scopedProfile,
      config,
      preferences,
    ]
  );

  const scopedBrief = useMemo(
    () =>
      scope === 'all' || !hasDateValues
        ? statisticalBrief
        : buildStatisticalBrief(
            scopedDataset,
            scopedProfile,
            config,
            preferences
          ),
    [
      scope,
      hasDateValues,
      statisticalBrief,
      scopedDataset,
      scopedProfile,
      config,
      preferences,
    ]
  );

  const categoryBreakdown = useMemo(
    () =>
      buildCategoryBreakdown({
        rows: scopedDataset.rows,
        categoryColumn: config.categoryBreakdown.categoryColumn,
        metricColumn: config.categoryBreakdown.metricColumn,
        aggregation: config.categoryBreakdown.aggregation,
      }),
    [scopedDataset.rows, config.categoryBreakdown]
  );

  const metricColumns = useMemo(
    () => scopedProfile.columns.filter((c) => c.type === 'metric' && c.stats),
    [scopedProfile.columns]
  );

  const generatedAtLabel = useMemo(
    () =>
      new Date().toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }),
    [dataset.id, dataset.rowCount]
  );

  const catMetricFormat = useMemo(() => {
    if (config.categoryBreakdown.aggregation === 'count')
      return 'number' as const;
    return (
      scopedProfile.columns.find(
        (c) => c.name === config.categoryBreakdown.metricColumn
      )?.format ?? ('number' as const)
    );
  }, [scopedProfile.columns, config.categoryBreakdown]);

  // Build concise key-findings bullet list combining AI briefing & scoped drivers
  const executiveBullets = useMemo(() => {
    const items: { label: string; detail: string }[] = [];

    if (scopedBrief.categoryConcentration.topCategory) {
      const top = scopedBrief.categoryConcentration.topCategory;
      items.push({
        label: `Leading ${top.column}`,
        detail: `${top.value} contributes ${top.percentage}% of total volume (${top.formattedTotal} across ${top.count.toLocaleString()} records).`,
      });
    }

    if (scopedBrief.momentum) {
      const m = scopedBrief.momentum;
      items.push({
        label: `${m.metricColumn} Period Momentum`,
        detail: `${m.percentChange >= 0 ? '+' : ''}${
          m.percentChange
        }% shift from prior period (${m.formattedPriorTotal}) to recent period (${m.formattedRecentTotal}).`,
      });
    }

    if (scopedBrief.outliers.length > 0) {
      const topOutlier = scopedBrief.outliers[0];
      items.push({
        label: 'Statistical Outlier Flag',
        detail: `${topOutlier.entityLabel} recorded ${topOutlier.formattedValue} in ${topOutlier.metricColumn} (${Math.abs(
          topOutlier.zScore
        ).toFixed(1)}σ ${topOutlier.direction === 'high' ? 'above' : 'below'} mean).`,
      });
    }

    for (const insight of briefing.insights) {
      if (items.length >= 6) break;
      items.push({
        label: `${insight.title} (${insight.type})`,
        detail: insight.description,
      });
    }

    return items;
  }, [scopedBrief, briefing.insights]);

  // Select 5-6 high-signal columns for clean PDF table readability without horizontal clipping
  const summaryTableColumns = useMemo(() => {
    const chosen: string[] = [];
    const addIfValid = (col?: string) => {
      if (
        col &&
        scopedDataset.headers.includes(col) &&
        !chosen.includes(col)
      ) {
        chosen.push(col);
      }
    };

    addIfValid(config.tableConfig.primaryEntityColumn);
    addIfValid(config.tableConfig.secondaryEntityColumn);
    addIfValid(config.tableConfig.badgeColumn);
    addIfValid(config.tableConfig.dateColumn || activeDateColumn);
    addIfValid(config.tableConfig.amountColumn);

    for (const h of scopedDataset.headers) {
      if (chosen.length >= 6) break;
      addIfValid(h);
    }
    return chosen;
  }, [scopedDataset.headers, config.tableConfig, activeDateColumn]);

  // Top 20 key records sorted by primary amount descending (or original order if no amount column)
  const topKeyRecords = useMemo(() => {
    const amountCol = config.tableConfig.amountColumn;
    const rowsCopy = [...scopedDataset.rows];
    if (amountCol && scopedDataset.headers.includes(amountCol)) {
      rowsCopy.sort((a, b) => {
        const na = typeof a[amountCol] === 'number' ? a[amountCol] : Number(a[amountCol]);
        const nb = typeof b[amountCol] === 'number' ? b[amountCol] : Number(b[amountCol]);
        const validA = Number.isFinite(na) ? na : -Infinity;
        const validB = Number.isFinite(nb) ? nb : -Infinity;
        return validB - validA;
      });
    }
    return rowsCopy.slice(0, 20);
  }, [scopedDataset.rows, scopedDataset.headers, config.tableConfig.amountColumn]);

  const markdownReport = useMemo(() => {
    const lines: string[] = [
      `# ${effectiveTitle}`,
      ``,
      `- **Source File:** ${scopedDataset.fileName}`,
      `- **Scope:** ${scopeWindowLabel} (n = ${scopedDataset.rowCount.toLocaleString()} records)`,
      `- **Active Currency:** ${preferences.currencySymbol}`,
      `- **Generated:** ${generatedAtLabel}`,
      ``,
      `## Key Performance Indicators`,
      ``,
      `| Metric | Value | Period | Trend |`,
      `| --- | --- | --- | --- |`,
      ...scopedKpis.map(
        (k) =>
          `| ${k.title} | ${k.formattedValue} | ${k.periodLabel} | ${k.deltaLabel} (${k.deltaContext}) |`
      ),
      ``,
      `## AI Executive Briefing`,
      ``,
      `> ${briefing.headline}`,
      ``,
      ...executiveBullets.map((b) => `- **${b.label}:** ${b.detail}`),
    ];

    if (categoryBreakdown.items.length > 0) {
      lines.push(
        ``,
        `## ${config.categoryBreakdown.title || 'Category Breakdown'} (${config.categoryBreakdown.categoryColumn})`,
        ``,
        `| Category | Records | Total | Share |`,
        `| --- | ---: | ---: | ---: |`,
        ...categoryBreakdown.items.map(
          (item) =>
            `| ${item.category} | ${item.count.toLocaleString()} | ${formatMetricValue(
              item.total,
              catMetricFormat,
              preferences.currencySymbol,
              preferences.compactNumbers,
              { exchangeRates: preferences.exchangeRates }
            )} | ${item.percentage.toFixed(1)}% |`
        )
      );
    }

    if (metricColumns.length > 0) {
      lines.push(
        ``,
        `## Numeric Column Summary`,
        ``,
        `| Column | Sum | Mean | Min | Max |`,
        `| --- | ---: | ---: | ---: | ---: |`,
        ...metricColumns.map((col) => {
          const fmt = col.format ?? 'number';
          const s = col.stats!;
          return `| ${col.name} | ${formatMetricValue(
            s.sum,
            fmt,
            preferences.currencySymbol,
            preferences.compactNumbers,
            { exchangeRates: preferences.exchangeRates }
          )} | ${formatMetricValue(
            s.avg,
            fmt,
            preferences.currencySymbol,
            preferences.compactNumbers,
            { allowDecimals: true, exchangeRates: preferences.exchangeRates }
          )} | ${formatMetricValue(
            s.min,
            fmt,
            preferences.currencySymbol,
            preferences.compactNumbers,
            { allowDecimals: true, exchangeRates: preferences.exchangeRates }
          )} | ${formatMetricValue(
            s.max,
            fmt,
            preferences.currencySymbol,
            preferences.compactNumbers,
            { allowDecimals: true, exchangeRates: preferences.exchangeRates }
          )} |`;
        })
      );
    }

    return lines.join('\n');
  }, [
    effectiveTitle,
    scopedDataset,
    scopeWindowLabel,
    generatedAtLabel,
    scopedKpis,
    briefing.headline,
    executiveBullets,
    categoryBreakdown,
    config.categoryBreakdown,
    catMetricFormat,
    metricColumns,
    preferences,
  ]);

  const handleDownloadMarkdown = () => {
    const blob = new Blob([markdownReport], {
      type: 'text/markdown;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const slug = effectiveTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `${slug || 'metricpulse-report'}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('Markdown Executive Report downloaded');
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(markdownReport);
      setCopied(true);
      onNotify('Executive summary copied to clipboard');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Unable to access clipboard in this browser context');
    }
  };

  const sanitizedReportTitle = useMemo(() => {
    const cleaned = effectiveTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return cleaned || 'metricpulse-executive-report';
  }, [effectiveTitle]);

  const handleSavePdf = async () => {
    const sourceEl = reportRef.current;
    if (!sourceEl || isGeneratingPdf) return;

    setIsGeneratingPdf(true);
    try {
      const avoidRectsCss: { top: number; bottom: number }[] = [];
      let clonedRootWidthCss = 960;

      const canvas = await html2canvas(sourceEl, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: 1200,
        onclone: (clonedDoc) => {
          clonedDoc.documentElement.classList.remove('dark');
          clonedDoc.body.classList.remove('dark');
          clonedDoc.documentElement.style.colorScheme = 'light';

          const styleTag = clonedDoc.createElement('style');
          styleTag.textContent = `
            #printable-executive-report {
              background-color: #ffffff !important;
              color: #111827 !important;
              border: none !important;
              box-shadow: none !important;
              border-radius: 0 !important;
              width: 960px !important;
              max-width: 960px !important;
              padding: 24px !important;
            }
            #printable-executive-report .overflow-x-auto {
              overflow: visible !important;
            }
          `;
          clonedDoc.head.appendChild(styleTag);

          const clonedTarget = clonedDoc.getElementById(
            'printable-executive-report'
          );
          if (clonedTarget) {
            const rootRect = clonedTarget.getBoundingClientRect();
            clonedRootWidthCss = rootRect.width || 960;
            const avoidNodes =
              clonedTarget.querySelectorAll('.print-avoid-break');
            avoidNodes.forEach((node) => {
              const r = node.getBoundingClientRect();
              avoidRectsCss.push({
                top: r.top - rootRect.top,
                bottom: r.bottom - rootRect.top,
              });
            });
          }
        },
      });

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidthMm = pdf.internal.pageSize.getWidth();
      const pageHeightMm = pdf.internal.pageSize.getHeight();
      const marginMm = 10;
      const usableWidthMm = pageWidthMm - marginMm * 2;
      const usableHeightMm = pageHeightMm - marginMm * 2;

      const pxPerCssPx = canvas.width / (clonedRootWidthCss || 960);
      const avoidBlocksCanvas = avoidRectsCss.map((r) => ({
        top: r.top * pxPerCssPx,
        bottom: r.bottom * pxPerCssPx,
      }));

      const maxPageSlicePx = Math.floor(
        (usableHeightMm / usableWidthMm) * canvas.width
      );

      let cursorY = 0;
      let pageIndex = 0;

      while (cursorY < canvas.height) {
        let sliceEndY = Math.min(cursorY + maxPageSlicePx, canvas.height);

        if (sliceEndY < canvas.height) {
          let bestCutY = sliceEndY;
          for (const block of avoidBlocksCanvas) {
            if (
              block.top < bestCutY &&
              block.bottom > bestCutY &&
              block.top > cursorY + maxPageSlicePx * 0.25
            ) {
              bestCutY = Math.min(bestCutY, Math.floor(block.top) - 4);
            }
          }
          if (bestCutY > cursorY + 80) {
            sliceEndY = bestCutY;
          }
        }

        const sliceHeightPx = Math.max(1, sliceEndY - cursorY);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = sliceHeightPx;

        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          ctx.drawImage(
            canvas,
            0,
            cursorY,
            canvas.width,
            sliceHeightPx,
            0,
            0,
            canvas.width,
            sliceHeightPx
          );
        }

        const renderedHeightMm = (sliceHeightPx / canvas.width) * usableWidthMm;
        if (pageIndex > 0) {
          pdf.addPage();
        }
        pdf.addImage(
          pageCanvas.toDataURL('image/png'),
          'PNG',
          marginMm,
          marginMm,
          usableWidthMm,
          renderedHeightMm,
          undefined,
          'FAST'
        );

        cursorY = sliceEndY;
        pageIndex += 1;
      }

      const fileName = `${sanitizedReportTitle}.pdf`;
      pdf.save(fileName);
      onNotify(`Saved ${fileName}`);
    } catch (err) {
      console.error('[ReportsView PDF Export]', err);
      onNotify('Could not generate PDF file. Try the Print button instead.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handlePrintBrowser = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Screen-Only Report Customization & Export Toolbar */}
      <div className="no-print rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-5 space-y-4 transition-colors duration-200">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
              <FileText className="h-[18px] w-[18px]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
                PDF-Ready Executive Print Report
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Customize the report title and record scope below, then print or
                save directly as a clean PDF brief.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              )}
              <span>{copied ? 'Copied!' : 'Copy Summary'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>Download .md</span>
            </button>

            <button
              type="button"
              onClick={handleSavePdf}
              disabled={isGeneratingPdf}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] active:bg-[#5B21B6] disabled:opacity-75 disabled:cursor-wait px-4 text-xs font-semibold text-white shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isGeneratingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileDown className="h-3.5 w-3.5" />
              )}
              <span>
                {isGeneratingPdf ? 'Generating PDF...' : 'Print / Save as PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrintBrowser}
              title="Open browser print dialog"
              aria-label="Print report"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Report Title & Scope Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          <div className="md:col-span-7">
            <label
              htmlFor="report-custom-title"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Report Title / Client Name
            </label>
            <input
              id="report-custom-title"
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={`${dataset.name} — Executive Analytics Brief`}
              className="h-10 w-full rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3 text-sm text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 focus:border-[#7C3AED] focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
            />
          </div>

          <div className="md:col-span-5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#C4B5FD]" />
              <span>Date Range / Scope</span>
            </span>
            <div
              role="group"
              aria-label="Report date range scope"
              className="grid grid-cols-3 gap-1 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-slate-100/80 dark:bg-slate-900/80 p-1"
            >
              {SCOPE_OPTIONS.map((opt) => {
                const isSelected = scope === opt.id;
                const isDisabled = opt.id !== 'all' && !hasDateValues;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => setScope(opt.id)}
                    title={
                      isDisabled
                        ? 'No date column detected in this dataset'
                        : opt.label
                    }
                    className={`h-8 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      isSelected
                        ? 'bg-white dark:bg-[#1E293B] text-[#6D28D9] dark:text-[#DDD6FE] shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Printable Executive Summary Sheet */}
      <article
        id="printable-executive-report"
        ref={reportRef}
        aria-label="Printable executive summary report"
        className="print-report-sheet rounded-xl border border-[#E2E8F0] dark:border-slate-800/90 bg-white dark:bg-[#111827] p-6 sm:p-8 space-y-7 print:border-0 print:p-0 print:bg-white print:text-[#111827]"
      >
        {/* 1. Document Header */}
        <header className="print-avoid-break flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b-2 border-[#7C3AED]/70 dark:border-[#7C3AED]/60 print:border-[#7C3AED]">
          <div className="min-w-0">
            <div className="text-xs font-semibold tracking-wide text-[#7C3AED] dark:text-[#C4B5FD] print:text-[#7C3AED]">
              MetricPulse AI · Executive Analytics Brief
            </div>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-white print:text-[#111827] break-words">
              {effectiveTitle}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300 print:text-[#374151] tabular-nums">
              <span>Source: {scopedDataset.fileName}</span>
              <span aria-hidden="true">·</span>
              <span>Scope: {scopeWindowLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#111827] dark:text-white print:text-[#111827]">
                n = {scopedDataset.rowCount.toLocaleString()} records
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
            <span className="inline-flex items-center rounded-md border border-[#7C3AED]/30 bg-[#7C3AED]/8 dark:bg-[#7C3AED]/20 print:bg-purple-50 print:border-[#7C3AED]/40 px-2.5 py-1 text-xs font-semibold text-[#6D28D9] dark:text-[#DDD6FE] print:text-[#6D28D9] tabular-nums">
              Currency: {preferences.currencySymbol}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 print:text-[#4B5563] tabular-nums">
              Generated {generatedAtLabel}
            </span>
          </div>
        </header>

        {/* 2. Executive KPI Summary Grid */}
        <section className="print-avoid-break">
          <h2 className="text-sm font-semibold text-[#111827] dark:text-slate-100 print:text-[#111827] mb-3">
            01. Executive KPI Summary
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-3.5">
            {scopedKpis.map((kpi, idx) => (
              <div
                key={`${kpi.id}-${idx}`}
                className="print-avoid-break rounded-lg border border-[#E2E8F0] dark:border-slate-800 print:border-slate-300 border-t-2 border-t-[#7C3AED]/70 print:border-t-[#7C3AED] bg-slate-50/40 dark:bg-slate-900/30 print:bg-white p-4"
              >
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 print:text-[#4B5563] truncate">
                  {kpi.title}
                </div>
                <div className="mt-1.5 text-xl sm:text-2xl font-bold text-[#111827] dark:text-white print:text-[#111827] tabular-nums">
                  {kpi.formattedValue}
                </div>
                <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 print:text-[#4B5563] tabular-nums truncate">
                  {kpi.deltaLabel} · {kpi.periodLabel}
                </div>
              </div>
            ))}

            <div className="print-avoid-break rounded-lg border border-[#E2E8F0] dark:border-slate-800 print:border-slate-300 border-t-2 border-t-[#7C3AED]/70 print:border-t-[#7C3AED] bg-slate-50/40 dark:bg-slate-900/30 print:bg-white p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 print:text-[#4B5563]">
                Records Analyzed
              </div>
              <div className="mt-1.5 text-xl sm:text-2xl font-bold text-[#111827] dark:text-white print:text-[#111827] tabular-nums">
                {scopedDataset.rowCount.toLocaleString()}
              </div>
              <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 print:text-[#4B5563] tabular-nums">
                {scopedProfile.columns.length} fields ·{' '}
                {dataset.rowCount > 0
                  ? `${Math.round((scopedDataset.rowCount / dataset.rowCount) * 100)}% of file`
                  : '0% of file'}
              </div>
            </div>
          </div>
        </section>

        {/* 3. AI Executive Briefing & Key Findings */}
        <section className="print-avoid-break">
          <h2 className="text-sm font-semibold text-[#111827] dark:text-slate-100 print:text-[#111827] mb-2">
            02. AI Executive Briefing &amp; Key Findings
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-200 print:text-[#1F2937] leading-relaxed mb-4">
            {briefing.headline}
          </p>

          <ul className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-3">
            {executiveBullets.map((item, idx) => (
              <li
                key={`${item.label}-${idx}`}
                className="print-avoid-break rounded-lg border border-[#E2E8F0] dark:border-slate-800 print:border-slate-300 p-3.5 bg-white dark:bg-slate-900/20 print:bg-white"
              >
                <div className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] print:text-[#6D28D9]">
                  {item.label}
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 print:text-[#374151] leading-relaxed tabular-nums">
                  {item.detail}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* 4. Top Categories & Numeric Column Stats */}
        {(categoryBreakdown.items.length > 0 || metricColumns.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 print:grid-cols-2 gap-5 print-avoid-break">
            {categoryBreakdown.items.length > 0 && (
              <section className="print-avoid-break">
                <h2 className="text-sm font-semibold text-[#111827] dark:text-slate-100 print:text-[#111827] mb-2.5">
                  03. {config.categoryBreakdown.title || 'Category Mix'}
                </h2>
                <div className="rounded-lg border border-[#E2E8F0] dark:border-slate-800 print:border-slate-300 overflow-hidden">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] dark:border-slate-800 print:border-slate-300 bg-slate-50/70 dark:bg-slate-900/40 print:bg-slate-100 text-slate-600 dark:text-slate-300 print:text-[#374151]">
                        <th className="py-2 px-3 font-semibold">
                          {config.categoryBreakdown.categoryColumn}
                        </th>
                        <th className="py-2 px-2.5 text-right font-semibold">
                          Rows
                        </th>
                        <th className="py-2 px-2.5 text-right font-semibold">
                          Total
                        </th>
                        <th className="py-2 px-3 text-right font-semibold">
                          Share
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 print:divide-slate-200 tabular-nums">
                      {categoryBreakdown.items.map((item) => (
                        <tr key={item.category} className="print-avoid-break">
                          <td className="py-2 px-3 font-medium text-[#111827] dark:text-slate-100 print:text-[#111827]">
                            {item.category}
                          </td>
                          <td className="py-2 px-2.5 text-right text-slate-600 dark:text-slate-300 print:text-[#374151]">
                            {item.count.toLocaleString()}
                          </td>
                          <td className="py-2 px-2.5 text-right font-semibold text-[#111827] dark:text-slate-100 print:text-[#111827]">
                            {formatMetricValue(
                              item.total,
                              catMetricFormat,
                              preferences.currencySymbol,
                              preferences.compactNumbers,
                              { exchangeRates: preferences.exchangeRates }
                            )}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-500 dark:text-slate-400 print:text-[#4B5563]">
                            {item.percentage.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {metricColumns.length > 0 && (
              <section className="print-avoid-break">
                <h2 className="text-sm font-semibold text-[#111827] dark:text-slate-100 print:text-[#111827] mb-2.5">
                  04. Numeric Metric Summary
                </h2>
                <div className="rounded-lg border border-[#E2E8F0] dark:border-slate-800 print:border-slate-300 overflow-hidden">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] dark:border-slate-800 print:border-slate-300 bg-slate-50/70 dark:bg-slate-900/40 print:bg-slate-100 text-slate-600 dark:text-slate-300 print:text-[#374151]">
                        <th className="py-2 px-3 font-semibold">Metric</th>
                        <th className="py-2 px-2.5 text-right font-semibold">
                          Sum
                        </th>
                        <th className="py-2 px-2.5 text-right font-semibold">
                          Mean
                        </th>
                        <th className="py-2 px-3 text-right font-semibold">
                          Max
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 print:divide-slate-200 tabular-nums">
                      {metricColumns.map((col) => {
                        const fmt = col.format ?? 'number';
                        const s = col.stats!;
                        return (
                          <tr key={col.name} className="print-avoid-break">
                            <td className="py-2 px-3 font-medium text-[#111827] dark:text-slate-100 print:text-[#111827]">
                              {col.name}
                            </td>
                            <td className="py-2 px-2.5 text-right font-semibold text-[#111827] dark:text-slate-100 print:text-[#111827]">
                              {formatMetricValue(
                                s.sum,
                                fmt,
                                preferences.currencySymbol,
                                preferences.compactNumbers,
                                { exchangeRates: preferences.exchangeRates }
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-right text-slate-600 dark:text-slate-300 print:text-[#374151]">
                              {formatMetricValue(
                                s.avg,
                                fmt,
                                preferences.currencySymbol,
                                preferences.compactNumbers,
                                {
                                  allowDecimals: true,
                                  exchangeRates: preferences.exchangeRates,
                                }
                              )}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300 print:text-[#374151]">
                              {formatMetricValue(
                                s.max,
                                fmt,
                                preferences.currencySymbol,
                                preferences.compactNumbers,
                                {
                                  allowDecimals: true,
                                  exchangeRates: preferences.exchangeRates,
                                }
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}

        {/* 5. Clean Summary Data Table (Top 20 Key Records) */}
        <section>
          <div className="flex items-baseline justify-between gap-2 mb-2.5">
            <h2 className="text-sm font-semibold text-[#111827] dark:text-slate-100 print:text-[#111827]">
              05. Key Records Snapshot (Top {topKeyRecords.length} of{' '}
              {scopedDataset.rowCount.toLocaleString()})
            </h2>
            {config.tableConfig.amountColumn && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 print:text-[#4B5563]">
                Sorted by {config.tableConfig.amountColumn} descending
              </span>
            )}
          </div>

          {topKeyRecords.length === 0 ? (
            <div className="rounded-lg border border-[#E2E8F0] dark:border-slate-800 print:border-slate-300 p-6 text-center text-xs text-slate-500 dark:text-slate-400 print:text-[#4B5563]">
              No records fall within the selected date range ({scopeWindowLabel}).
            </div>
          ) : (
            <div className="rounded-lg border border-[#E2E8F0] dark:border-slate-800 print:border-slate-300 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#7C3AED]/30 print:border-[#7C3AED]/50 bg-slate-50/80 dark:bg-slate-900/50 print:bg-slate-100 text-slate-600 dark:text-slate-300 print:text-[#111827]">
                    {summaryTableColumns.map((colName) => {
                      const colProf = scopedProfile.columns.find(
                        (c) => c.name === colName
                      );
                      const isNumeric = colProf?.type === 'metric';
                      return (
                        <th
                          key={colName}
                          className={`py-2 px-3 font-semibold whitespace-nowrap ${
                            isNumeric ? 'text-right' : 'text-left'
                          }`}
                        >
                          {colName}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 print:divide-slate-200 tabular-nums">
                  {topKeyRecords.map((row, rowIdx) => (
                    <tr
                      key={`report-row-${rowIdx}`}
                      className="print-avoid-break"
                    >
                      {summaryTableColumns.map((colName) => {
                        const colProf = scopedProfile.columns.find(
                          (c) => c.name === colName
                        );
                        const rawVal = row[colName];
                        const isNumeric = colProf?.type === 'metric';
                        let displayCell = String(rawVal ?? '—');

                        if (isNumeric) {
                          const num =
                            typeof rawVal === 'number'
                              ? rawVal
                              : Number(rawVal);
                          if (Number.isFinite(num)) {
                            displayCell = formatMetricValue(
                              num,
                              colProf?.format ?? 'number',
                              preferences.currencySymbol,
                              preferences.compactNumbers,
                              {
                                allowDecimals: colProf?.format === 'percent',
                                exchangeRates: preferences.exchangeRates,
                              }
                            );
                          }
                        }

                        return (
                          <td
                            key={`${rowIdx}-${colName}`}
                            className={`py-2 px-3 whitespace-nowrap ${
                              isNumeric
                                ? 'text-right font-semibold text-[#111827] dark:text-slate-100 print:text-[#111827]'
                                : 'text-slate-700 dark:text-slate-300 print:text-[#1F2937]'
                            }`}
                          >
                            {displayCell}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </article>
    </div>
  );
};
