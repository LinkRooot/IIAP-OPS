import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Eye,
  Edit3,
  Trash2,
  ArrowUpDown,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  Employee,
  EmployeeBase,
  formatDateDDMMYYYY,
  IN_OUT_LIVING_OPTIONS,
  PRESENT_STATUS_OPTIONS,
  ProvinceItem,
  RankItem,
  SectionItem,
} from '../types/personnel';
import { EmployeeFormModal } from '../components/EmployeeFormModal';
import { EmployeeProfileModal } from '../components/EmployeeProfileModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DateField } from '../components/DateField';
import { EmployeeAvatar } from '../components/EmployeeAvatar';

interface EmployeesViewProps {
  ranks: RankItem[];
  sections: SectionItem[];
  provinces: ProvinceItem[];
  onDataChanged: () => void;
}

type SortKey =
  | 'force_no'
  | 'rank'
  | 'name'
  | 'section_company'
  | 'province'
  | 'present_status'
  | 'doj_asf'
  | 'doj_iiap'
  | 'cnic';

export function EmployeesView({ ranks, sections, provinces, onDataChanged }: EmployeesViewProps) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [rankFilter, setRankFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [presentFilter, setPresentFilter] = useState('');
  const [livingFilter, setLivingFilter] = useState('');

  const [sortKey, setSortKey] = useState<SortKey>('force_no');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [viewingEmployee, setViewingEmployee] = useState<Employee | null>(null);
  const [deletingEmployee, setDeletingEmployee] = useState<Employee | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Quick Post-Out Modal state
  const [postOutTarget, setPostOutTarget] = useState<Employee | null>(null);
  const [postOutDest, setPostOutDest] = useState('');
  const [postOutOrderDate, setPostOutOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [postOutRelDate, setPostOutRelDate] = useState(new Date().toISOString().slice(0, 10));
  const [postOutRemarks, setPostOutRemarks] = useState('');
  const [postOutError, setPostOutError] = useState('');
  const [postOutBusy, setPostOutBusy] = useState(false);

  const loadEmployees = async () => {
    try {
      setLoading(true);
      const list = await api.getEmployees();
      setEmployees(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEmployees();
  }, []);

  const existingForceNos = useMemo(
    () => new Set(employees.map((e) => e.force_no.trim().toLowerCase())),
    [employees]
  );

  const rankOrderMap = useMemo(() => {
    const m = new Map<string, number>();
    ranks.forEach((r) => m.set(r.name.toLowerCase(), r.sort_order));
    return m;
  }, [ranks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (q && !emp.force_no.toLowerCase().includes(q) && !emp.name.toLowerCase().includes(q)) return false;
      if (rankFilter && emp.rank !== rankFilter) return false;
      if (sectionFilter && emp.section_company !== sectionFilter) return false;
      if (provinceFilter && emp.province !== provinceFilter) return false;
      if (presentFilter && emp.present_status !== presentFilter) return false;
      if (livingFilter && emp.in_out_living !== livingFilter) return false;
      return true;
    });
  }, [employees, search, rankFilter, sectionFilter, provinceFilter, presentFilter, livingFilter]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'rank') {
        const oa = rankOrderMap.get(a.rank.toLowerCase()) ?? 999;
        const ob = rankOrderMap.get(b.rank.toLowerCase()) ?? 999;
        cmp = oa - ob || a.rank.localeCompare(b.rank);
      } else {
        cmp = String(a[sortKey] || '').localeCompare(String(b[sortKey] || ''), undefined, { numeric: true });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [filtered, sortKey, sortDir, rankOrderMap]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleSaveEmployee = async (data: EmployeeBase) => {
    if (editingEmployee) {
      await api.updateEmployee(editingEmployee.id, data);
    } else {
      await api.createEmployee(data);
    }
    await loadEmployees();
    onDataChanged();
  };

  const handleDeleteConfirm = async () => {
    if (!deletingEmployee) return;
    try {
      setDeleteLoading(true);
      await api.deleteEmployee(deletingEmployee.id);
      setDeletingEmployee(null);
      await loadEmployees();
      onDataChanged();
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleConfirmPostOut = async () => {
    if (!postOutTarget) return;
    setPostOutError('');
    if (!postOutDest.trim()) {
      setPostOutError('Destination station is required.');
      return;
    }
    try {
      setPostOutBusy(true);
      await api.postOutEmployee(postOutTarget.id, {
        destination_station: postOutDest.trim(),
        posting_order_date: postOutOrderDate,
        relieving_date: postOutRelDate,
        posting_remarks: postOutRemarks.trim(),
      });
      setPostOutTarget(null);
      setPostOutDest('');
      setPostOutRemarks('');
      await loadEmployees();
      onDataChanged();
    } catch (err: any) {
      setPostOutError(err?.message || 'Failed to complete posting out.');
    } finally {
      setPostOutBusy(false);
    }
  };

  const SortButton = ({ col, label }: { col: SortKey; label: string }) => (
    <button
      type="button"
      onClick={() => toggleSort(col)}
      className="inline-flex items-center gap-1 font-semibold hover:text-slate-900 dark:hover:text-white"
    >
      <span>{label}</span>
      <ArrowUpDown className={`h-3 w-3 ${sortKey === col ? 'text-blue-700 dark:text-blue-400' : 'opacity-40'}`} />
    </button>
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Main Employee Database
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Active personnel currently held at IIAP ({employees.length} total records · AES-256-GCM protected PII).
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingEmployee(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-4 py-2 text-sm font-medium text-white hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" />
          Add New Employee
        </button>
      </div>

      {/* Search & Multi-Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by Force No. or Name..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <select
          value={rankFilter}
          onChange={(e) => {
            setRankFilter(e.target.value);
            setPage(1);
          }}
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
          onChange={(e) => {
            setSectionFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <option value="">All Sections / Coys</option>
          {sections.map((s) => (
            <option key={s.id} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={provinceFilter}
          onChange={(e) => {
            setProvinceFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <option value="">All Provinces</option>
          {provinces.map((p) => (
            <option key={p.id} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={presentFilter}
            onChange={(e) => {
              setPresentFilter(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Status</option>
            {PRESENT_STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          <select
            value={livingFilter}
            onChange={(e) => {
              setLivingFilter(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">In / Out Living</option>
            {IN_OUT_LIVING_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Data Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {!loading && sorted.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {employees.length === 0 ? 'No Employees in Main Database' : 'No Matching Employees Found'}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {employees.length === 0
                ? 'Click "Add New Employee" to register your first active personnel record.'
                : 'Try adjusting your search query or filter selections.'}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                    <th className="px-4 py-3 font-semibold">S.No.</th>
                    <th className="px-4 py-3">
                      <SortButton col="force_no" label="Force No." />
                    </th>
                    <th className="px-4 py-3">
                      <SortButton col="rank" label="Rank" />
                    </th>
                    <th className="px-4 py-3">
                      <SortButton col="name" label="Name" />
                    </th>
                    <th className="px-4 py-3">
                      <SortButton col="section_company" label="Section / Coy" />
                    </th>
                    <th className="px-4 py-3">
                      <SortButton col="province" label="Province" />
                    </th>
                    <th className="px-4 py-3">
                      <SortButton col="present_status" label="Present" />
                    </th>
                    <th className="px-4 py-3">
                      <SortButton col="doj_iiap" label="D.O.J. IIAP" />
                    </th>
                    <th className="px-4 py-3">
                      <SortButton col="cnic" label="CNIC" />
                    </th>
                    <th className="px-4 py-3">Mobile</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {pagedRows.map((emp, idx) => (
                    <tr key={emp.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                        {(currentPage - 1) * pageSize + idx + 1}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-blue-800 dark:text-blue-400">
                        {emp.force_no}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-800 dark:text-slate-200">{emp.rank}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                        <div className="flex items-center gap-2.5">
                          <EmployeeAvatar name={emp.name} filename={emp.photo_filename} size="sm" />
                          <div>
                            <div>{emp.name}</div>
                            {emp.under_posting_out === 1 && (
                              <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                Under Posting-Out Order
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {emp.section_company}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-600 dark:text-slate-400">
                        {emp.province || '—'}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-xs">
                        <span
                          className={
                            emp.present_status === 'Present'
                              ? 'font-medium text-emerald-700 dark:text-emerald-400'
                              : 'font-medium text-amber-700 dark:text-amber-400'
                          }
                        >
                          {emp.present_status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                        {formatDateDDMMYYYY(emp.doj_iiap)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                        {emp.cnic || '—'}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                        {emp.mobile_number || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingEmployee(emp)}
                            title="View Full Profile"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEmployee(emp);
                              setFormOpen(true);
                            }}
                            title="Edit Employee"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPostOutTarget(emp);
                              setPostOutDest('');
                              setPostOutRemarks('');
                              setPostOutError('');
                            }}
                            title="Post Out Employee"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-slate-800 dark:hover:text-amber-400"
                          >
                            <ArrowRightLeft className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingEmployee(emp)}
                            title="Delete Record"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <div className="flex items-center gap-3">
                <span>
                  Showing <strong className="font-mono">{(currentPage - 1) * pageSize + 1}</strong>–
                  <strong className="font-mono">{Math.min(currentPage * pageSize, sorted.length)}</strong> of{' '}
                  <strong className="font-mono">{sorted.length}</strong> records
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                  <option value={100}>100 / page</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2 font-mono">
                  Page {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Modal */}
      <EmployeeFormModal
        open={formOpen}
        title={editingEmployee ? `Edit Employee — ${editingEmployee.force_no}` : 'Add New Employee'}
        subtitle="All sensitive fields (CNIC, Mobile, Emergency, Address) are encrypted locally with AES-256-GCM."
        mode="employee"
        initialData={editingEmployee}
        ranks={ranks}
        sections={sections}
        provinces={provinces}
        existingForceNos={existingForceNos}
        originalForceNo={editingEmployee?.force_no}
        onClose={() => setFormOpen(false)}
        onSubmit={(data) => handleSaveEmployee(data)}
      />

      {/* Profile Modal */}
      <EmployeeProfileModal
        open={Boolean(viewingEmployee)}
        record={viewingEmployee}
        onClose={() => setViewingEmployee(null)}
        onEdit={() => {
          const target = viewingEmployee;
          setViewingEmployee(null);
          if (target) {
            setEditingEmployee(target);
            setFormOpen(true);
          }
        }}
        onPostOut={() => {
          const target = viewingEmployee;
          setViewingEmployee(null);
          if (target) {
            setPostOutTarget(target);
            setPostOutDest('');
            setPostOutRemarks('');
            setPostOutError('');
          }
        }}
      />

      {/* Direct Post-Out Modal */}
      {postOutTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Confirm Posting Out — {postOutTarget.rank} {postOutTarget.name}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Force No. <span className="font-mono font-semibold">{postOutTarget.force_no}</span> will be moved to Posted Out
              History and excluded from active station strength.
            </p>

            {postOutError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                {postOutError}
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Destination Station <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={postOutDest}
                  onChange={(e) => setPostOutDest(e.target.value)}
                  placeholder="e.g. Jinnah International Airport Karachi (JIAP)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <DateField label="Posting Order Date" value={postOutOrderDate} onChange={setPostOutOrderDate} />
                <DateField label="Relieving Date" value={postOutRelDate} onChange={setPostOutRelDate} />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Remarks</label>
                <textarea
                  rows={2}
                  value={postOutRemarks}
                  onChange={(e) => setPostOutRemarks(e.target.value)}
                  placeholder="Transfer order reference or remarks..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={postOutBusy}
                onClick={() => setPostOutTarget(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={postOutBusy}
                onClick={handleConfirmPostOut}
                className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {postOutBusy ? 'Transferring...' : 'Confirm Posting Out'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingEmployee)}
        title="Delete Employee Record"
        message={
          deletingEmployee
            ? `Permanently delete ${deletingEmployee.rank} ${deletingEmployee.name} (${deletingEmployee.force_no}) from the Main Database? If this employee is transferring to another station, use "Post Out" instead to preserve historical records.`
            : ''
        }
        confirmLabel="Delete Permanently"
        loading={deleteLoading}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeletingEmployee(null)}
      />
    </div>
  );
}
