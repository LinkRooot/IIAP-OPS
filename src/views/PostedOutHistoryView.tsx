import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Eye,
  Printer,
  FileSpreadsheet,
  FileText,
  File,
  ArrowRightLeft,
  Archive,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  Employee,
  formatDateDDMMYYYY,
  PaperOrientation,
  PostedOutHistoryRecord,
  RankItem,
  SectionItem,
} from '../types/personnel';
import { EmployeeProfileModal } from '../components/EmployeeProfileModal';
import { PreviewReportData, PrintPreviewModal } from '../components/PrintPreviewModal';
import { DateField } from '../components/DateField';
import { EmployeeAvatar } from '../components/EmployeeAvatar';

interface PostedOutHistoryViewProps {
  ranks: RankItem[];
  sections: SectionItem[];
  defaultOrientation: PaperOrientation;
  onDataChanged: () => void;
}

export function PostedOutHistoryView({
  ranks,
  sections,
  defaultOrientation,
  onDataChanged,
}: PostedOutHistoryViewProps) {
  const [history, setHistory] = useState<PostedOutHistoryRecord[]>([]);
  const [activeEmployees, setActiveEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [rankFilter, setRankFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [viewing, setViewing] = useState<PostedOutHistoryRecord | null>(null);

  // Direct Posted Out Modal (Section 6)
  const [directModalOpen, setDirectModalOpen] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState<number>(0);
  const [destStation, setDestStation] = useState('');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [relieveDate, setRelieveDate] = useState(new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  // Preview / Export
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewReportData | null>(null);
  const [orientation, setOrientation] = useState<PaperOrientation>(defaultOrientation);

  const loadData = async () => {
    try {
      setLoading(true);
      const [hist, emps] = await Promise.all([api.getPostedOutHistory(), api.getEmployees()]);
      setHistory(hist);
      setActiveEmployees(emps);
      if (emps.length > 0 && !selectedEmpId) {
        setSelectedEmpId(emps[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((r) => {
      if (
        q &&
        !r.force_no.toLowerCase().includes(q) &&
        !r.name.toLowerCase().includes(q) &&
        !r.destination_station.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (rankFilter && r.rank !== rankFilter) return false;
      if (sectionFilter && r.section_company !== sectionFilter) return false;
      return true;
    });
  }, [history, search, rankFilter, sectionFilter]);

  const handleDirectPostOut = async () => {
    setFormError('');
    setSuccessMsg('');
    if (!selectedEmpId) return setFormError('Please select an active employee.');
    if (!destStation.trim()) return setFormError('Destination station is required.');

    try {
      setSaving(true);
      const target = activeEmployees.find((e) => e.id === selectedEmpId);
      await api.postOutEmployee(selectedEmpId, {
        destination_station: destStation.trim(),
        posting_order_date: orderDate,
        relieving_date: relieveDate,
        posting_remarks: remarks.trim(),
      });
      setDirectModalOpen(false);
      setDestStation('');
      setRemarks('');
      setSuccessMsg(
        target
          ? `${target.rank} ${target.name} (${target.force_no}) moved to Posted Out History and removed from active strength.`
          : 'Employee moved to Posted Out History.'
      );
      await loadData();
      onDataChanged();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to confirm posting out.');
    } finally {
      setSaving(false);
    }
  };

  const exportPayload = {
    scope: 'posted_out_history',
    orientation,
    includeSerial: true,
    filters: { search },
  };

  const handleOpenPreview = async () => {
    const data = await api.previewExportData(exportPayload);
    setPreviewData(data);
    setPreviewOpen(true);
  };

  const handleDownload = async (format: 'xlsx' | 'pdf' | 'docx') => {
    await api.downloadExport({ ...exportPayload, format }, `IIAP_Posted_Out_History.${format}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Posted Out Management & Historical Archive
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Preserves complete records of relieved personnel transferred out of IIAP ({history.length} archived).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenPreview}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            Print A4
          </button>
          <button
            type="button"
            onClick={() => handleDownload('pdf')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileText className="h-3.5 w-3.5 text-red-600" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => handleDownload('xlsx')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => handleDownload('docx')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <File className="h-3.5 w-3.5 text-blue-600" />
            Word
          </button>

          <button
            type="button"
            onClick={() => {
              setFormError('');
              setSelectedEmpId(activeEmployees[0]?.id || 0);
              setDirectModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            Process Direct Posting Out
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Force No., Name, or Destination..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <select
          value={rankFilter}
          onChange={(e) => setRankFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <option value="">All Ranks</option>
          {ranks.map((r) => (
            <option key={r.id} value={r.name}>
              {r.name}
            </option>
          ))}
        </select>

        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <option value="">All Previous Sections</option>
          {sections.map((s) => (
            <option key={s.id} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* History Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {!loading && filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <Archive className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No Archived Posted-Out Records
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Employees relieved from IIAP appear here with their full service record preserved.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <th className="px-4 py-3">S.No.</th>
                  <th className="px-4 py-3">Force No.</th>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Last Section</th>
                  <th className="px-4 py-3">Destination Station</th>
                  <th className="px-4 py-3">Order Date</th>
                  <th className="px-4 py-3">Relieving Date</th>
                  <th className="px-4 py-3">Remarks</th>
                  <th className="px-4 py-3 text-right">Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.map((rec, idx) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {rec.force_no}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{rec.rank}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                      <div className="flex items-center gap-2.5">
                        <EmployeeAvatar name={rec.name} filename={rec.photo_filename} size="sm" />
                        <span>{rec.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{rec.section_company}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                      {rec.destination_station}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                      {formatDateDDMMYYYY(rec.posting_order_date)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                      {formatDateDDMMYYYY(rec.relieving_date)}
                    </td>
                    <td className="max-w-xs truncate px-4 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                      {rec.posting_remarks || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setViewing(rec)}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Direct Posting Out Modal */}
      {directModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Process Direct Posting Out
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Transfers the employee from the Main Database into Posted Out History and updates Dashboard strength.
            </p>

            {formError && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Select Employee from Main Database *
                </label>
                <select
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value={0}>Choose employee...</option>
                  {activeEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.force_no} — {e.rank} {e.name} ({e.section_company})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Destination Station *
                </label>
                <input
                  type="text"
                  value={destStation}
                  onChange={(e) => setDestStation(e.target.value)}
                  placeholder="Destination Airport / Unit"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <DateField label="Posting Order Date" value={orderDate} onChange={setOrderDate} />
                <DateField label="Relieving Date" value={relieveDate} onChange={setRelieveDate} />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Remarks</label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Transfer order details or remarks..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDirectModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDirectPostOut}
                className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {saving ? 'Confirming...' : 'Confirm Posting Out'}
              </button>
            </div>
          </div>
        </div>
      )}

      <EmployeeProfileModal
        open={Boolean(viewing)}
        record={viewing}
        isArchived
        onClose={() => setViewing(null)}
      />

      <PrintPreviewModal
        open={previewOpen}
        report={previewData}
        orientation={orientation}
        onOrientationChange={setOrientation}
        onDownload={handleDownload}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
