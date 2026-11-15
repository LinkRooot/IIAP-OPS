import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, ArrowRight, Edit3, Trash2, AlertCircle, CheckCircle2, UserCheck } from 'lucide-react';
import { api } from '../lib/api';
import {
  EmployeeBase,
  formatDateDDMMYYYY,
  NewlyJoinedStaff,
  ProvinceItem,
  RankItem,
  SectionItem,
} from '../types/personnel';
import { EmployeeFormModal } from '../components/EmployeeFormModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmployeeAvatar } from '../components/EmployeeAvatar';

interface NewlyJoinedViewProps {
  ranks: RankItem[];
  sections: SectionItem[];
  provinces: ProvinceItem[];
  onDataChanged: () => void;
}

export function NewlyJoinedView({ ranks, sections, provinces, onDataChanged }: NewlyJoinedViewProps) {
  const [records, setRecords] = useState<NewlyJoinedStaff[]>([]);
  const [includeTransferred, setIncludeTransferred] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'ready'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<NewlyJoinedStaff | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<NewlyJoinedStaff | null>(null);
  const [transferringId, setTransferringId] = useState<number | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const list = await api.getNewlyJoined(includeTransferred);
      setRecords(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [includeTransferred]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (q && !r.force_no.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q)) return false;
      if (!r.transferred_to_main) {
        if (statusFilter === 'draft' && !r.is_draft) return false;
        if (statusFilter === 'ready' && r.is_draft) return false;
      }
      return true;
    });
  }, [records, search, statusFilter]);

  const handleSave = async (data: EmployeeBase, opts?: { isDraft?: boolean }) => {
    setBannerError('');
    setBannerSuccess('');
    const payload = { ...data, is_draft: Boolean(opts?.isDraft) };
    if (editingRecord) {
      await api.updateNewlyJoined(editingRecord.id, payload);
      setBannerSuccess(`Updated newly joined record for ${data.force_no}.`);
    } else {
      await api.createNewlyJoined(payload);
      setBannerSuccess(`Saved ${opts?.isDraft ? 'draft' : 'complete'} record for ${data.force_no}.`);
    }
    await loadData();
    onDataChanged();
  };

  const handleTransfer = async (rec: NewlyJoinedStaff) => {
    setBannerError('');
    setBannerSuccess('');
    try {
      setTransferringId(rec.id);
      const res = await api.transferNewlyJoined(rec.id);
      setBannerSuccess(
        `${rec.rank} ${rec.name} (${rec.force_no}) transferred to Main Employee Database on ${formatDateDDMMYYYY(
          res.transfer_date
        )}.`
      );
      await loadData();
      onDataChanged();
    } catch (err: any) {
      setBannerError(err?.message || 'Transfer failed.');
    } finally {
      setTransferringId(null);
    }
  };

  const handleDelete = async () => {
    if (!deletingRecord) return;
    await api.deleteNewlyJoined(deletingRecord.id);
    setDeletingRecord(null);
    await loadData();
    onDataChanged();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Newly Joined Staff
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Enter newly recruited or arriving personnel. Save incomplete records as drafts until ready to transfer to the Main Database.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingRecord(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-4 py-2 text-sm font-medium text-white hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" />
          Add Newly Joined Staff
        </button>
      </div>

      {bannerError && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{bannerError}</span>
        </div>
      )}

      {bannerSuccess && (
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Force No. or Name..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-lg bg-slate-100 p-1 text-xs dark:bg-slate-800">
            {(['all', 'draft', 'ready'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  statusFilter === tab
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {tab === 'all' ? 'All Pending' : tab === 'draft' ? 'Drafts Only' : 'Ready to Transfer'}
              </button>
            ))}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={includeTransferred}
              onChange={(e) => setIncludeTransferred(e.target.checked)}
              className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            Show Transferred History
          </label>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {!loading && filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <UserCheck className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">No Newly Joined Staff Pending</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Add incoming recruits or newly arrived staff here. Incomplete entries can be saved as drafts.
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
                  <th className="px-4 py-3">Section / Coy</th>
                  <th className="px-4 py-3">CNIC</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.map((rec, idx) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-blue-800 dark:text-blue-400">
                      {rec.force_no}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">{rec.rank || '—'}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                      <div className="flex items-center gap-2.5">
                        <EmployeeAvatar name={rec.name} filename={rec.photo_filename} size="sm" />
                        <span>{rec.name || <span className="italic text-slate-400">(Name pending)</span>}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{rec.section_company || '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-400">
                      {rec.cnic || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {rec.transferred_to_main ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          Transferred ({formatDateDDMMYYYY(rec.transfer_date)})
                        </span>
                      ) : rec.is_draft ? (
                        <span className="font-medium text-amber-700 dark:text-amber-400">Draft (Incomplete)</span>
                      ) : (
                        <span className="font-medium text-blue-700 dark:text-blue-400">Ready for Transfer</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {!rec.transferred_to_main && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={transferringId === rec.id}
                            onClick={() => handleTransfer(rec)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                          >
                            <span>{transferringId === rec.id ? 'Transferring...' : 'Transfer to Main Database'}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRecord(rec);
                              setFormOpen(true);
                            }}
                            title="Edit Record"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingRecord(rec)}
                            title="Delete Record"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <EmployeeFormModal
        open={formOpen}
        title={editingRecord ? `Edit Newly Joined Staff — ${editingRecord.force_no}` : 'Add Newly Joined Staff'}
        subtitle="Incomplete records can be saved as Drafts and completed prior to transferring to the Main Database."
        mode="newly_joined"
        initialData={editingRecord}
        ranks={ranks}
        sections={sections}
        provinces={provinces}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSave}
      />

      <ConfirmDialog
        open={Boolean(deletingRecord)}
        title="Delete Newly Joined Record"
        message={
          deletingRecord
            ? `Delete newly joined entry for ${deletingRecord.name || deletingRecord.force_no}?`
            : ''
        }
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeletingRecord(null)}
      />
    </div>
  );
}
