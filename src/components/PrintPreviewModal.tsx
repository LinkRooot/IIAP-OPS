import { useState } from 'react';
import { Printer, X, FileSpreadsheet, FileText, File } from 'lucide-react';
import { PaperOrientation } from '../types/personnel';

export interface PreviewReportData {
  title: string;
  subtitle: string;
  generatedAt: string;
  columns: { key: string; label: string; align?: string }[];
  rows: Record<string, string>[];
}

interface PrintPreviewModalProps {
  open: boolean;
  report: PreviewReportData | null;
  orientation: PaperOrientation;
  onOrientationChange: (o: PaperOrientation) => void;
  onDownload: (format: 'xlsx' | 'pdf' | 'docx') => Promise<void>;
  onClose: () => void;
}

export function PrintPreviewModal({
  open,
  report,
  orientation,
  onOrientationChange,
  onDownload,
  onClose,
}: PrintPreviewModalProps) {
  const [busyFormat, setBusyFormat] = useState<string | null>(null);

  if (!open || !report) return null;

  const handlePrint = () => {
    const styleId = 'dynamic-a4-page-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@media print { @page { size: A4 ${orientation}; margin: 12mm; } }`;
    window.print();
  };

  const handleExport = async (fmt: 'xlsx' | 'pdf' | 'docx') => {
    try {
      setBusyFormat(fmt);
      await onDownload(fmt);
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/75 backdrop-blur-xs">
      {/* Toolbar (hidden on print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 bg-slate-900 px-6 py-3 text-white">
        <div className="flex items-center gap-4">
          <h3 className="text-sm font-semibold">A4 Print & Export Preview</h3>
          <div className="flex items-center rounded-lg bg-slate-800 p-1 text-xs">
            <button
              type="button"
              onClick={() => onOrientationChange('portrait')}
              className={`rounded-md px-3 py-1 font-medium transition-colors ${
                orientation === 'portrait' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              A4 Portrait
            </button>
            <button
              type="button"
              onClick={() => onOrientationChange('landscape')}
              className={`rounded-md px-3 py-1 font-medium transition-colors ${
                orientation === 'landscape' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              A4 Landscape
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyFormat !== null}
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
            {busyFormat === 'xlsx' ? 'Exporting...' : 'Excel (.xlsx)'}
          </button>
          <button
            type="button"
            disabled={busyFormat !== null}
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5 text-red-400" />
            {busyFormat === 'pdf' ? 'Exporting...' : 'PDF (.pdf)'}
          </button>
          <button
            type="button"
            disabled={busyFormat !== null}
            onClick={() => handleExport('docx')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50"
          >
            <File className="h-3.5 w-3.5 text-blue-400" />
            {busyFormat === 'docx' ? 'Exporting...' : 'Word (.docx)'}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <Printer className="h-3.5 w-3.5" />
            Print A4
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close preview"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Paper Viewport */}
      <div className="flex-1 overflow-auto p-6">
        <div
          className={`mx-auto bg-white p-8 text-slate-900 shadow-2xl print:m-0 print:w-full print:p-0 print:shadow-none ${
            orientation === 'landscape' ? 'max-w-[1120px]' : 'max-w-[794px]'
          }`}
        >
          <div className="mb-4 border-b-2 border-slate-900 pb-3">
            <h1 className="text-lg font-bold text-slate-900">{report.title}</h1>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>{report.subtitle}</span>
              <span className="font-mono">
                Generated: {report.generatedAt} · Paper: A4 {orientation === 'landscape' ? 'Landscape' : 'Portrait'} · Rows:{' '}
                {report.rows.length}
              </span>
            </div>
          </div>

          {report.rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">No records match the current report selection.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-800 text-white">
                    {report.columns.map((col) => (
                      <th
                        key={col.key}
                        className={`border border-slate-700 px-2.5 py-2 font-semibold ${
                          col.align === 'right'
                            ? 'text-right'
                            : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row, idx) => {
                    const isTotal = row.section_company === 'GRAND TOTAL';
                    return (
                      <tr
                        key={idx}
                        className={isTotal ? 'bg-slate-200 font-bold' : idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}
                      >
                        {report.columns.map((col) => (
                          <td
                            key={col.key}
                            className={`border border-slate-300 px-2.5 py-1.5 ${
                              col.align === 'right'
                                ? 'text-right font-mono tabular-nums'
                                : col.align === 'center'
                                ? 'text-center font-mono tabular-nums'
                                : 'text-left'
                            }`}
                          >
                            {row[col.key] || ''}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
