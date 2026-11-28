import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  ClipboardPaste,
} from 'lucide-react';
import {
  ParsedDataset,
  getFormattedCell,
  parseCsvText,
} from '../utils/csvParser';

interface ImportCsvModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoadDataset: (dataset: ParsedDataset) => void;
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type ImportMode = 'upload' | 'paste';

const QUICK_SAMPLE_PASTE = [
  'Client,Company,Status,Channel,Amount,ConversionRate,Date',
  'Maya Lin,"Northstar AI",Completed,Organic,"$18,500.00",4.85%,2026-11-18',
  'Liam Vance,"Vanguard Ops",Completed,Partner,"$27,200.00",5.40%,2026-11-20',
  'Nora Patel,"Crestline Labs",Pending,Paid,"$12,400.00",3.95%,2026-11-22',
  'Owen Brooks,"Kestrel Systems",Completed,Direct,"$31,800.00",6.10%,2026-11-24',
  'Chloe Grant,"Summit Bio",In review,Referral,"$15,900.00",4.20%,2026-11-25',
].join('\n');

export const ImportCsvModal: React.FC<ImportCsvModalProps> = ({
  isOpen,
  onClose,
  onLoadDataset,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('upload');
  const [rawCsvText, setRawCsvText] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [parsedPreview, setParsedPreview] = useState<ParsedDataset | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number>(0);
  const [datasetName, setDatasetName] = useState<string>('');
  const [isParsing, setIsParsing] = useState(false);

  const resetState = () => {
    setImportMode('upload');
    setRawCsvText('');
    setIsDragging(false);
    setErrorMessage(null);
    setParsedPreview(null);
    setFileSizeBytes(0);
    setDatasetName('');
    setIsParsing(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (!isOpen) {
      resetState();
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const processFile = async (file: File) => {
    setErrorMessage(null);

    const isCsvName = file.name.toLowerCase().endsWith('.csv');
    const isCsvMime =
      file.type === 'text/csv' ||
      file.type === 'application/vnd.ms-excel' ||
      file.type === 'text/plain' ||
      file.type === '';

    if (!isCsvName && !isCsvMime) {
      setErrorMessage('Please select a valid .csv file.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMessage(
        `File exceeds the 10 MB limit (${formatBytes(file.size)}).`
      );
      return;
    }

    if (file.size === 0) {
      setErrorMessage('The selected CSV file is empty.');
      return;
    }

    setIsParsing(true);
    try {
      const text = await file.text();
      const parsed = parseCsvText(text, {
        fileName: file.name,
      });
      setParsedPreview(parsed);
      setDatasetName(parsed.name);
      setFileSizeBytes(file.size);
    } catch (err) {
      setParsedPreview(null);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to parse CSV file. Please verify the file format.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleConfirmLoad = () => {
    if (!parsedPreview) return;
    const finalDataset: ParsedDataset = {
      ...parsedPreview,
      name: datasetName.trim() || parsedPreview.name,
    };
    onLoadDataset(finalDataset);
    onClose();
  };

  const handleParsePastedCsv = () => {
    setErrorMessage(null);
    const trimmed = rawCsvText.trim();
    if (!trimmed) {
      setErrorMessage('Please paste raw CSV text with headers and at least one row.');
      return;
    }

    const byteSize = new Blob([trimmed]).size;
    if (byteSize > MAX_FILE_SIZE_BYTES) {
      setErrorMessage(
        `Pasted CSV exceeds the 10 MB limit (${formatBytes(byteSize)}).`
      );
      return;
    }

    setIsParsing(true);
    try {
      const parsed = parseCsvText(trimmed, {
        fileName: 'pasted-dataset.csv',
        name: 'Pasted CSV Dataset',
      });
      setParsedPreview(parsed);
      setDatasetName(parsed.name);
      setFileSizeBytes(byteSize);
    } catch (err) {
      setParsedPreview(null);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to parse pasted CSV text. Please verify comma-separated format.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleDownloadTemplate = () => {
    const templateCsv = [
      'Client,Company,ID,Status,Channel,Amount,ConversionRate,Date',
      'Alex Rivera,"Helios Cloud",CA-2050,Completed,Organic,"$24,000.00",5.25%,2026-11-26',
    ].join('\n');
    const blob = new Blob([templateCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'metricpulse-ai-template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const previewRows = parsedPreview ? parsedPreview.rows.slice(0, 5) : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-csv-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Panel */}
      <div className="relative z-10 w-full max-w-3xl rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] dark:border-slate-800 px-6 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="import-csv-title"
                className="text-base font-semibold text-[#0F172A] dark:text-slate-100"
              >
                Import CSV Dataset
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload any .csv file up to 10 MB for instant browser-side parsing
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Select CSV file"
          />

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {!parsedPreview ? (
            <>
              {/* Import Method Tabs */}
              <div
                role="tablist"
                aria-label="CSV import method"
                className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={importMode === 'upload'}
                  onClick={() => {
                    setImportMode('upload');
                    setErrorMessage(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    importMode === 'upload'
                      ? 'bg-white dark:bg-slate-800 text-[#6D28D9] dark:text-[#C4B5FD] shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload File</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={importMode === 'paste'}
                  onClick={() => {
                    setImportMode('paste');
                    setErrorMessage(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    importMode === 'paste'
                      ? 'bg-white dark:bg-slate-800 text-[#6D28D9] dark:text-[#C4B5FD] shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Paste Raw CSV</span>
                </button>
              </div>

              {importMode === 'upload' ? (
                <>
                  {/* Drag and Drop Zone */}
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors cursor-pointer ${
                      isDragging
                        ? 'border-[#7C3AED] bg-[#7C3AED]/8 dark:bg-[#7C3AED]/15'
                        : 'border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-[#7C3AED]/60 hover:bg-slate-50 dark:hover:bg-slate-900/80'
                    }`}
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-[#7C3AED] dark:text-[#C4B5FD] shadow-xs">
                      <Upload className="h-5 w-5" />
                    </div>
                    <p className="mt-3.5 text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                      {isParsing
                        ? 'Parsing CSV file...'
                        : 'Drag & drop your CSV file here'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      or click to browse from your computer (.csv up to 10 MB)
                    </p>
                    <span className="mt-4 inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-2xs">
                      Choose CSV file
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                    <span>
                      Supports quoted commas, currency values ($1,250.50), and percentages (4.58%).
                    </span>
                    <button
                      type="button"
                      onClick={handleDownloadTemplate}
                      className="font-medium text-[#7C3AED] hover:text-[#6D28D9] dark:text-[#C4B5FD] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ml-3 cursor-pointer"
                    >
                      Download template
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="raw-csv-textarea"
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Paste comma-separated headers and rows
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setRawCsvText(QUICK_SAMPLE_PASTE);
                        setErrorMessage(null);
                      }}
                      className="text-xs font-medium text-[#7C3AED] hover:text-[#6D28D9] dark:text-[#C4B5FD] cursor-pointer"
                    >
                      Insert sample CSV
                    </button>
                  </div>

                  <textarea
                    id="raw-csv-textarea"
                    value={rawCsvText}
                    onChange={(e) => setRawCsvText(e.target.value)}
                    rows={8}
                    placeholder={`Client,Company,Status,Channel,Amount,Date\nMaya Lin,"Northstar AI",Completed,Organic,"$18,500.00",2026-11-18`}
                    className="w-full rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 p-3.5 font-mono text-xs text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#7C3AED] focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Parsed 100% locally in your browser with automatic schema profiling.
                    </span>
                    <button
                      type="button"
                      onClick={handleParsePastedCsv}
                      disabled={!rawCsvText.trim() || isParsing}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-45 disabled:pointer-events-none px-4 text-xs font-medium text-white shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      <span>{isParsing ? 'Parsing...' : 'Preview Pasted CSV'}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {/* Parsed File Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                      {parsedPreview.fileName}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {parsedPreview.rowCount.toLocaleString()} rows ·{' '}
                      {parsedPreview.headers.length} columns ·{' '}
                      {formatBytes(fileSizeBytes)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={resetState}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Choose another file</span>
                </button>
              </div>

              {/* Editable Dataset Display Name */}
              <div>
                <label
                  htmlFor="dataset-name-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Dataset name
                </label>
                <input
                  id="dataset-name-input"
                  type="text"
                  value={datasetName}
                  onChange={(e) => setDatasetName(e.target.value)}
                  placeholder="Enter a name for this dataset"
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-[#0F172A] dark:text-slate-100 focus:border-[#7C3AED] focus:outline-none"
                />
              </div>

              {/* Detected Headers */}
              <div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Detected column headers ({parsedPreview.headers.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {parsedPreview.headers.map((header) => (
                    <span
                      key={header}
                      className="inline-flex items-center rounded-md border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2 py-0.5 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                    >
                      {header}
                    </span>
                  ))}
                </div>
              </div>

              {/* Live Preview of First 5 Parsed Rows */}
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  <span>
                    Preview (first {previewRows.length} of{' '}
                    {parsedPreview.rowCount.toLocaleString()} rows)
                  </span>
                </div>
                <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
                        {parsedPreview.headers.map((header) => (
                          <th
                            key={header}
                            scope="col"
                            className="px-3 py-2 font-medium whitespace-nowrap"
                          >
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {previewRows.map((row, idx) => (
                        <tr
                          key={idx}
                          className="bg-white dark:bg-[#111827] hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          {parsedPreview.headers.map((header) => {
                            const isNumeric = typeof row[header] === 'number';
                            return (
                              <td
                                key={header}
                                className={`px-3 py-2 text-slate-700 dark:text-slate-200 whitespace-nowrap ${
                                  isNumeric ? 'tabular-nums font-medium' : ''
                                }`}
                              >
                                {getFormattedCell(parsedPreview, idx, header)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 px-6 py-3.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!parsedPreview}
            onClick={handleConfirmLoad}
            className="rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-45 disabled:pointer-events-none px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors cursor-pointer"
          >
            Load into Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};
