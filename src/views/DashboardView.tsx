import { useEffect, useState } from 'react';
import { Printer, FileSpreadsheet, FileText, Users, UserPlus, Upload } from 'lucide-react';
import { api } from '../lib/api';
import { DashboardSummary, PaperOrientation, RankItem, SectionItem } from '../types/personnel';
import { PreviewReportData, PrintPreviewModal } from '../components/PrintPreviewModal';

interface DashboardViewProps {
  ranks: RankItem[];
  sections: SectionItem[];
  defaultOrientation: PaperOrientation;
  onNavigate: (tab: string) => void;
}

export function DashboardView({ ranks, sections, defaultOrientation, onNavigate }: DashboardViewProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [sectionFilter, setSectionFilter] = useState('');
  const [rankFilter, setRankFilter] = useState('');
  const [presentOnly, setPresentOnly] = useState(false);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewReportData | null>(null);
  const [orientation, setOrientation] = useState<PaperOrientation>(defaultOrientation);
  const [exporting, setExporting] = useState<string | null>(null);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const data = await api.getDashboard({
        section_company: sectionFilter || undefined,
        rank: rankFilter || undefined,
        present_only: presentOnly,
      });
      setSummary(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [sectionFilter, rankFilter, presentOnly]);

  const exportPayload = {
    scope: 'dashboard_summary',
    orientation,
    includeSerial: false,
    filters: {
      section_company: sectionFilter,
      rank: rankFilter,
      present_only: presentOnly,
    },
  };

  const handleOpenPrintPreview = async () => {
    const data = await api.previewExportData(exportPayload);
    setPreviewData(data);
    setPreviewOpen(true);
  };

  const handleDirectExport = async (format: 'pdf' | 'xlsx' | 'docx') => {
    try {
      setExporting(format);
      await api.downloadExport({ ...exportPayload, format }, `IIAP_Dashboard_Strength.${format}`);
    } finally {
      setExporting(null);
    }
  };

  // Group matrix_rows by section_company so we can render clean section subtotals inline
  const groupedBySection: { section: string; rows: { rank: string; count: number }[]; subtotal: number }[] = [];
  if (summary) {
    const map = new Map<string, { rank: string; count: number }[]>();
    for (const r of summary.matrix_rows) {
      if (!map.has(r.section_company)) map.set(r.section_company, []);
      map.get(r.section_company)!.push({ rank: r.rank, count: r.present_strength });
    }
    for (const [sec, rows] of map.entries()) {
      groupedBySection.push({
        section: sec,
        rows,
        subtotal: rows.reduce((s, x) => s + x.count, 0),
      });
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Present / Held on Ground Strength
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Live active station strength calculated from the Main Employee Database (excludes relieved/posted-out staff).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenPrintPreview}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Printer className="h-4 w-4" />
            Print (A4)
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleDirectExport('pdf')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <FileText className="h-4 w-4 text-red-600 dark:text-red-400" />
            {exporting === 'pdf' ? 'Exporting...' : 'Export PDF'}
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleDirectExport('xlsx')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            {exporting === 'xlsx' ? 'Exporting...' : 'Export Excel'}
          </button>
        </div>
      </div>

      {/* KPI Row (Single-level elevation, tabular numerals) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Held on Ground Total</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {summary ? String(summary.total_held_strength).padStart(2, '0') : '—'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Physically Present</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {summary ? String(summary.physically_present_count).padStart(2, '0') : '—'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Awaiting Relief (Out)</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
            {summary ? String(summary.under_posting_out_count).padStart(2, '0') : '—'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Posted In</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-blue-700 tabular-nums dark:text-blue-400">
            {summary ? String(summary.pending_posted_in_count).padStart(2, '0') : '—'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Newly Joined</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-700 tabular-nums dark:text-slate-300">
            {summary ? String(summary.pending_newly_joined_count).padStart(2, '0') : '—'}
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Section / Company:</label>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Sections / Companies</option>
            {sections.map((s) => (
              <option key={s.id} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Rank:</label>
          <select
            value={rankFilter}
            onChange={(e) => setRankFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Ranks</option>
            {ranks.map((r) => (
              <option key={r.id} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center rounded-lg bg-slate-100 p-1 text-xs dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setPresentOnly(false)}
            className={`rounded-md px-3 py-1 font-medium transition-colors ${
              !presentOnly
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            Held on Ground (All Active)
          </button>
          <button
            type="button"
            onClick={() => setPresentOnly(true)}
            className={`rounded-md px-3 py-1 font-medium transition-colors ${
              presentOnly
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            Present Status Only
          </button>
        </div>

        {(sectionFilter || rankFilter || presentOnly) && (
          <button
            type="button"
            onClick={() => {
              setSectionFilter('');
              setRankFilter('');
              setPresentOnly(false);
            }}
            className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Main Content: Empty State OR Strength Breakdown Grids */}
      {!loading && summary && summary.matrix_rows.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <Users className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No Active Held Personnel Matching Criteria
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            {sectionFilter || rankFilter || presentOnly
              ? 'No active employees match the selected filters. Try clearing filters to inspect total station strength.'
              : 'Add employees to the Main Employee Database, transfer Newly Joined Staff, or import an Excel roster to compute station strength.'}
          </p>
          {!sectionFilter && !rankFilter && !presentOnly && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('employees')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-4 py-2 text-sm font-medium text-white hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <UserPlus className="h-4 w-4" />
                Open Main Employee Database
              </button>
              <button
                type="button"
                onClick={() => onNavigate('import')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Upload className="h-4 w-4" />
                Import Excel Roster
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left 2 cols: Section/Company x Rank Strength Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Section / Company & Rank Strength Breakdown
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                    <th className="px-5 py-3">Section / Company</th>
                    <th className="px-5 py-3">Rank</th>
                    <th className="px-5 py-3 text-right">Present Strength</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {groupedBySection.map((group) => (
                    <>
                      {group.rows.map((r, idx) => (
                        <tr
                          key={`${group.section}-${r.rank}`}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-5 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                            {idx === 0 ? group.section : ''}
                          </td>
                          <td className="px-5 py-2.5 text-slate-700 dark:text-slate-300">{r.rank}</td>
                          <td className="px-5 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                            {String(r.count).padStart(2, '0')}
                          </td>
                        </tr>
                      ))}
                      <tr
                        key={`${group.section}-subtotal`}
                        className="bg-slate-50/90 font-semibold dark:bg-slate-800/40"
                      >
                        <td className="px-5 py-2 text-xs text-slate-600 dark:text-slate-300" colSpan={2}>
                          {group.section} — Section Subtotal
                        </td>
                        <td className="px-5 py-2 text-right font-mono text-slate-900 tabular-nums dark:text-slate-100">
                          {String(group.subtotal).padStart(2, '0')}
                        </td>
                      </tr>
                    </>
                  ))}
                  {summary && (
                    <tr className="border-t-2 border-slate-300 bg-slate-100 font-bold dark:border-slate-700 dark:bg-slate-800">
                      <td className="px-5 py-3 text-slate-900 dark:text-white" colSpan={2}>
                        Grand Total
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-base text-blue-800 tabular-nums dark:text-blue-400">
                        {String(summary.total_held_strength).padStart(2, '0')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right 1 col: Rank-Wise & Section-Wise Subtotals */}
          <div className="space-y-6">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Rank-Wise Subtotals</h2>
              </div>
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                    <th className="px-5 py-2.5">Rank</th>
                    <th className="px-5 py-2.5 text-right">Strength</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {summary?.rank_subtotals.map((rs) => (
                    <tr key={rs.rank} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-2 text-slate-800 dark:text-slate-200">{rs.rank}</td>
                      <td className="px-5 py-2 text-right font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                        {String(rs.total).padStart(2, '0')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Section-Wise Subtotals</h2>
              </div>
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                    <th className="px-5 py-2.5">Section / Company</th>
                    <th className="px-5 py-2.5 text-right">Strength</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {summary?.section_subtotals.map((ss) => (
                    <tr key={ss.section_company} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-2 text-slate-800 dark:text-slate-200">{ss.section_company}</td>
                      <td className="px-5 py-2 text-right font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                        {String(ss.total).padStart(2, '0')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <PrintPreviewModal
        open={previewOpen}
        report={previewData}
        orientation={orientation}
        onOrientationChange={setOrientation}
        onDownload={(fmt) => api.downloadExport({ ...exportPayload, format: fmt }, `IIAP_Dashboard_Strength.${fmt}`)}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
