import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  CheckCircle2,
  Edit3,
  Trash2,
  Printer,
  FileSpreadsheet,
  FileText,
  File,
  UserCheck,
  ArrowRightLeft,
  AlertCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  Employee,
  EmployeeBase,
  formatDateDDMMYYYY,
  JoiningStatus,
  PaperOrientation,
  PostedInRecord,
  PostedOutOrder,
  PostingSummaryStats,
  ProvinceItem,
  RankItem,
  SectionItem,
} from '../types/personnel';
import { DateField } from '../components/DateField';
import { EmployeeFormModal } from '../components/EmployeeFormModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PreviewReportData, PrintPreviewModal } from '../components/PrintPreviewModal';

interface NewPostingListViewProps {
  ranks: RankItem[];
  sections: SectionItem[];
  provinces: ProvinceItem[];
  defaultOrientation: PaperOrientation;
  onDataChanged: () => void;
}

export function NewPostingListView({
  ranks,
  sections,
  provinces,
  defaultOrientation,
  onDataChanged,
}: NewPostingListViewProps) {
  const [activeSubtab, setActiveSubtab] = useState<'posted_in' | 'posted_out'>('posted_in');
  const [summary, setSummary] = useState<PostingSummaryStats | null>(null);
  const [postedInList, setPostedInList] = useState<PostedInRecord[]>([]);
  const [postedOutOrders, setPostedOutOrders] = useState<PostedOutOrder[]>([]);
  const [activeEmployees, setActiveEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Posted In Modal
  const [piModalOpen, setPiModalOpen] = useState(false);
  const [editingPi, setEditingPi] = useState<PostedInRecord | null>(null);
  const [piForm, setPiForm] = useState({
    force_no: '',
    rank: ranks[0]?.name || 'Corporal',
    name: '',
    posted_from: '',
    posting_order_date: new Date().toISOString().slice(0, 10),
    joining_status: 'Not Joined' as JoiningStatus,
    joining_date: '',
    delay_reason: '',
    remarks: '',
  });
  const [deletingPi, setDeletingPi] = useState<PostedInRecord | null>(null);

  // Mark as Joined (EmployeeFormModal)
  const [joiningTarget, setJoiningTarget] = useState<PostedInRecord | null>(null);

  // Posted Out Order Modal
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [editingPo, setEditingPo] = useState<PostedOutOrder | null>(null);
  const [poForm, setPoForm] = useState({
    employee_id: 0,
    posted_to: '',
    posting_order_date: new Date().toISOString().slice(0, 10),
    relieving_date: '',
    reason_remarks: '',
  });
  const [relievingTarget, setRelievingTarget] = useState<PostedOutOrder | null>(null);
  const [relieveDateInput, setRelieveDateInput] = useState(new Date().toISOString().slice(0, 10));
  const [deletingPo, setDeletingPo] = useState<PostedOutOrder | null>(null);

  // Print/Export Preview
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewScope, setPreviewScope] = useState<'posted_in' | 'posted_out_orders' | 'posting_summary'>('posted_in');
  const [previewData, setPreviewData] = useState<PreviewReportData | null>(null);
  const [orientation, setOrientation] = useState<PaperOrientation>(defaultOrientation);

  const loadAll = async () => {
    const [sum, pIn, pOut, emps] = await Promise.all([
      api.getPostingSummary(),
      api.getPostedIn(),
      api.getPostedOutOrders(),
      api.getEmployees(),
    ]);
    setSummary(sum);
    setPostedInList(pIn);
    setPostedOutOrders(pOut);
    setActiveEmployees(emps);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filteredPostedIn = useMemo(() => {
    const q = search.trim().toLowerCase();
    return postedInList.filter(
      (r) =>
        !q ||
        r.force_no.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.posted_from.toLowerCase().includes(q)
    );
  }, [postedInList, search]);

  const filteredPostedOut = useMemo(() => {
    const q = search.trim().toLowerCase();
    return postedOutOrders.filter(
      (r) =>
        !q ||
        r.force_no.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.posted_to.toLowerCase().includes(q)
    );
  }, [postedOutOrders, search]);

  const availableEmployeesForOut = useMemo(() => {
    const alreadyOrderedIds = new Set(
      postedOutOrders.filter((o) => o.relieved_status === 'Not Relieved').map((o) => o.employee_id)
    );
    return activeEmployees.filter((e) => !alreadyOrderedIds.has(e.id));
  }, [activeEmployees, postedOutOrders]);

  // Handlers for Posted In
  const openAddPostedIn = () => {
    setEditingPi(null);
    setPiForm({
      force_no: '',
      rank: ranks[0]?.name || 'Corporal',
      name: '',
      posted_from: '',
      posting_order_date: new Date().toISOString().slice(0, 10),
      joining_status: 'Not Joined',
      joining_date: '',
      delay_reason: '',
      remarks: '',
    });
    setErrorMessage('');
    setPiModalOpen(true);
  };

  const openEditPostedIn = (rec: PostedInRecord) => {
    setEditingPi(rec);
    setPiForm({
      force_no: rec.force_no,
      rank: rec.rank,
      name: rec.name,
      posted_from: rec.posted_from,
      posting_order_date: rec.posting_order_date,
      joining_status: rec.joining_status,
      joining_date: rec.joining_date,
      delay_reason: rec.delay_reason,
      remarks: rec.remarks,
    });
    setErrorMessage('');
    setPiModalOpen(true);
  };

  const handleSavePostedIn = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      if (editingPi) {
        await api.updatePostedIn(editingPi.id, piForm);
        setStatusMessage(`Updated Posted-In entry for ${piForm.force_no}.`);
      } else {
        await api.createPostedIn(piForm);
        setStatusMessage(`Added ${piForm.force_no} to Posted-In list.`);
      }
      setPiModalOpen(false);
      await loadAll();
      onDataChanged();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not save Posted-In entry.');
    }
  };

  const handleMarkAsJoinedSubmit = async (empData: EmployeeBase) => {
    if (!joiningTarget) return;
    await api.markPostedInJoined(joiningTarget.id, {
      ...empData,
      joining_date: empData.doj_iiap || new Date().toISOString().slice(0, 10),
    });
    setStatusMessage(`${empData.rank} ${empData.name} marked as Joined and added to Main Database.`);
    await loadAll();
    onDataChanged();
  };

  // Handlers for Posted Out Orders
  const openAddPostedOut = () => {
    setEditingPo(null);
    setPoForm({
      employee_id: availableEmployeesForOut[0]?.id || 0,
      posted_to: '',
      posting_order_date: new Date().toISOString().slice(0, 10),
      relieving_date: '',
      reason_remarks: '',
    });
    setErrorMessage('');
    setPoModalOpen(true);
  };

  const openEditPostedOut = (ord: PostedOutOrder) => {
    setEditingPo(ord);
    setPoForm({
      employee_id: ord.employee_id,
      posted_to: ord.posted_to,
      posting_order_date: ord.posting_order_date,
      relieving_date: ord.relieving_date,
      reason_remarks: ord.reason_remarks,
    });
    setErrorMessage('');
    setPoModalOpen(true);
  };

  const handleSavePostedOut = async () => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      if (editingPo) {
        await api.updatePostedOutOrder(editingPo.id, {
          posted_to: poForm.posted_to,
          posting_order_date: poForm.posting_order_date,
          relieving_date: poForm.relieving_date,
          reason_remarks: poForm.reason_remarks,
        });
        setStatusMessage(`Updated posting-out order for ${editingPo.force_no}.`);
      } else {
        await api.createPostedOutOrder({
          employee_id: poForm.employee_id,
          posted_to: poForm.posted_to,
          posting_order_date: poForm.posting_order_date,
          reason_remarks: poForm.reason_remarks,
        });
        setStatusMessage('Created posting-out order. Employee remains in active strength until relieved.');
      }
      setPoModalOpen(false);
      await loadAll();
      onDataChanged();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not save posting-out order.');
    }
  };

  const handleConfirmRelieve = async () => {
    if (!relievingTarget) return;
    setErrorMessage('');
    await api.relievePostedOutOrder(relievingTarget.id, {
      relieving_date: relieveDateInput,
      reason_remarks: relievingTarget.reason_remarks,
    });
    setStatusMessage(
      `${relievingTarget.rank} ${relievingTarget.name} (${relievingTarget.force_no}) relieved and archived to Posted Out History.`
    );
    setRelievingTarget(null);
    await loadAll();
    onDataChanged();
  };

  const openPrintPreviewFor = async (scope: 'posted_in' | 'posted_out_orders' | 'posting_summary') => {
    setPreviewScope(scope);
    const data = await api.previewExportData({ scope, orientation, includeSerial: scope !== 'posting_summary' });
    setPreviewData(data);
    setPreviewOpen(true);
  };

  const downloadScope = async (
    scope: 'posted_in' | 'posted_out_orders' | 'posting_summary',
    format: 'xlsx' | 'pdf' | 'docx'
  ) => {
    await api.downloadExport(
      { scope, format, orientation, includeSerial: scope !== 'posting_summary' },
      `IIAP_${scope}.${format}`
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            New Posting List & Movements
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Track incoming Posted-In arrivals and outgoing Posted-Out orders awaiting station relief.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openPrintPreviewFor('posting_summary')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            Export Summary
          </button>
        </div>
      </div>

      {/* Section C: Posting Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Posted In</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {summary?.total_posted_in ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Staff Joined</div>
          <div className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {summary?.total_joined ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Remaining to Join</div>
          <div className="mt-1 font-mono text-xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
            {summary?.remaining_to_join ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Posted Out</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {summary?.total_posted_out_orders ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Relieved for Stations</div>
          <div className="mt-1 font-mono text-xl font-semibold text-blue-700 tabular-nums dark:text-blue-400">
            {summary?.total_relieved ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Awaiting Relief</div>
          <div className="mt-1 font-mono text-xl font-semibold text-red-700 tabular-nums dark:text-red-400">
            {summary?.awaiting_relief ?? 0}
          </div>
        </div>
      </div>

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Subsection Switcher + Export Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg bg-slate-100 p-1 text-xs dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setActiveSubtab('posted_in')}
              className={`rounded-md px-3.5 py-1.5 font-medium transition-colors ${
                activeSubtab === 'posted_in'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              A. Posted In ({postedInList.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubtab('posted_out')}
              className={`rounded-md px-3.5 py-1.5 font-medium transition-colors ${
                activeSubtab === 'posted_out'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              B. Posted Out Orders ({postedOutOrders.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Force No. or Name..."
              className="rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              openPrintPreviewFor(activeSubtab === 'posted_in' ? 'posted_in' : 'posted_out_orders')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            Print A4
          </button>
          <button
            type="button"
            onClick={() =>
              downloadScope(activeSubtab === 'posted_in' ? 'posted_in' : 'posted_out_orders', 'pdf')
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileText className="h-3.5 w-3.5 text-red-600" />
            PDF
          </button>
          <button
            type="button"
            onClick={() =>
              downloadScope(activeSubtab === 'posted_in' ? 'posted_in' : 'posted_out_orders', 'xlsx')
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            Excel
          </button>
          <button
            type="button"
            onClick={() =>
              downloadScope(activeSubtab === 'posted_in' ? 'posted_in' : 'posted_out_orders', 'docx')
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <File className="h-3.5 w-3.5 text-blue-600" />
            Word
          </button>

          {activeSubtab === 'posted_in' ? (
            <button
              type="button"
              onClick={openAddPostedIn}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Posted-In Entry
            </button>
          ) : (
            <button
              type="button"
              onClick={openAddPostedOut}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Posted-Out Order
            </button>
          )}
        </div>
      </div>

      {/* Subsection Tables */}
      {activeSubtab === 'posted_in' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {filteredPostedIn.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No Posted-In records found. Click "Add Posted-In Entry" to record incoming staff posted to IIAP.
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
                    <th className="px-4 py-3">Posted From</th>
                    <th className="px-4 py-3">Order Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Joining Date</th>
                    <th className="px-4 py-3">Reason / Remarks</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredPostedIn.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-blue-800 dark:text-blue-400">
                        {row.force_no}
                      </td>
                      <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">{row.rank}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">{row.name}</td>
                      <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{row.posted_from || '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        {formatDateDDMMYYYY(row.posting_order_date)}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium">
                        <span
                          className={
                            row.joining_status === 'Joined'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : row.joining_status === 'Delayed'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {row.joining_status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        {formatDateDDMMYYYY(row.joining_date)}
                      </td>
                      <td className="max-w-xs truncate px-4 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                        {row.delay_reason ? `Delay: ${row.delay_reason}` : row.remarks || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {row.joining_status !== 'Joined' && !row.linked_employee_id && (
                            <button
                              type="button"
                              onClick={() => setJoiningTarget(row)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              Mark as Joined
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditPostedIn(row)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingPi(row)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-slate-800"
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
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {filteredPostedOut.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No Posted-Out orders recorded. Employees under posting-out remain in active station strength until relieved.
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
                    <th className="px-4 py-3">Posted To</th>
                    <th className="px-4 py-3">Order Date</th>
                    <th className="px-4 py-3">Relieving Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Reason / Remarks</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredPostedOut.map((ord, idx) => (
                    <tr key={ord.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-blue-800 dark:text-blue-400">
                        {ord.force_no}
                      </td>
                      <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">{ord.rank}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">{ord.name}</td>
                      <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{ord.posted_to}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        {formatDateDDMMYYYY(ord.posting_order_date)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        {formatDateDDMMYYYY(ord.relieving_date)}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium">
                        <span
                          className={
                            ord.relieved_status === 'Relieved'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {ord.relieved_status}
                        </span>
                      </td>
                      <td className="max-w-xs truncate px-4 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                        {ord.reason_remarks || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {ord.relieved_status === 'Not Relieved' && (
                            <button
                              type="button"
                              onClick={() => {
                                setRelievingTarget(ord);
                                setRelieveDateInput(ord.relieving_date || new Date().toISOString().slice(0, 10));
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700"
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" />
                              Confirm Relieved
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditPostedOut(ord)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingPo(ord)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-slate-800"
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
          )}
        </div>
      )}

      {/* Posted-In Add/Edit Modal */}
      {piModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {editingPi ? `Edit Posted-In Entry — ${editingPi.force_no}` : 'Add New Posted-In Entry'}
            </h3>
            {errorMessage && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Force Number *
                </label>
                <input
                  type="text"
                  value={piForm.force_no}
                  onChange={(e) => setPiForm({ ...piForm, force_no: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Rank *</label>
                <select
                  value={piForm.rank}
                  onChange={(e) => setPiForm({ ...piForm, rank: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {ranks.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Name *</label>
                <input
                  type="text"
                  value={piForm.name}
                  onChange={(e) => setPiForm({ ...piForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Posted From
                </label>
                <input
                  type="text"
                  value={piForm.posted_from}
                  onChange={(e) => setPiForm({ ...piForm, posted_from: e.target.value })}
                  placeholder="Previous Station"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <DateField
                label="Posting Order Date"
                value={piForm.posting_order_date}
                onChange={(v) => setPiForm({ ...piForm, posting_order_date: v })}
              />
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Joining Status
                </label>
                <select
                  disabled={Boolean(editingPi?.linked_employee_id)}
                  value={piForm.joining_status}
                  onChange={(e) => setPiForm({ ...piForm, joining_status: e.target.value as JoiningStatus })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="Not Joined">Not Joined</option>
                  <option value="Delayed">Delayed in Joining</option>
                  {editingPi?.linked_employee_id && <option value="Joined">Joined</option>}
                </select>
              </div>
              {piForm.joining_status === 'Delayed' && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Reason for Delayed Joining
                  </label>
                  <input
                    type="text"
                    value={piForm.delay_reason}
                    onChange={(e) => setPiForm({ ...piForm, delay_reason: e.target.value })}
                    placeholder="Medical leave, course, transit delay..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Remarks</label>
                <input
                  type="text"
                  value={piForm.remarks}
                  onChange={(e) => setPiForm({ ...piForm, remarks: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPiModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePostedIn}
                className="rounded-lg bg-blue-800 px-4 py-2 text-sm font-medium text-white hover:bg-blue-900 dark:bg-blue-600"
              >
                Save Entry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Posted-Out Order Add/Edit Modal */}
      {poModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {editingPo ? `Edit Posted-Out Order — ${editingPo.force_no}` : 'Create Posted-Out Order'}
            </h3>
            {errorMessage && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="mt-4 space-y-3">
              {!editingPo && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Select Active Employee *
                  </label>
                  <select
                    value={poForm.employee_id}
                    onChange={(e) => setPoForm({ ...poForm, employee_id: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value={0}>Select employee from Main Database...</option>
                    {availableEmployeesForOut.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.force_no} — {e.rank} {e.name} ({e.section_company})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Posted To (Destination Station) *
                </label>
                <input
                  type="text"
                  value={poForm.posted_to}
                  onChange={(e) => setPoForm({ ...poForm, posted_to: e.target.value })}
                  placeholder="Destination Airport / Station"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <DateField
                  label="Posting Order Date"
                  value={poForm.posting_order_date}
                  onChange={(v) => setPoForm({ ...poForm, posting_order_date: v })}
                />
                {editingPo && (
                  <DateField
                    label="Expected Relieving Date"
                    value={poForm.relieving_date}
                    onChange={(v) => setPoForm({ ...poForm, relieving_date: v })}
                  />
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Reason / Remarks
                </label>
                <textarea
                  rows={2}
                  value={poForm.reason_remarks}
                  onChange={(e) => setPoForm({ ...poForm, reason_remarks: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPoModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePostedOut}
                className="rounded-lg bg-blue-800 px-4 py-2 text-sm font-medium text-white hover:bg-blue-900 dark:bg-blue-600"
              >
                Save Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mark as Joined Full Employee Form */}
      <EmployeeFormModal
        open={Boolean(joiningTarget)}
        title={joiningTarget ? `Mark as Joined — ${joiningTarget.force_no}` : ''}
        subtitle="Complete remaining employee fields to add this personnel to the Main Database and update status to Joined."
        mode="mark_joined"
        initialData={
          joiningTarget
            ? {
                force_no: joiningTarget.force_no,
                rank: joiningTarget.rank,
                name: joiningTarget.name,
                doj_iiap: new Date().toISOString().slice(0, 10),
                remarks: joiningTarget.remarks,
              }
            : null
        }
        ranks={ranks}
        sections={sections}
        provinces={provinces}
        onClose={() => setJoiningTarget(null)}
        onSubmit={handleMarkAsJoinedSubmit}
      />

      {/* Relieve Confirmation Modal */}
      {relievingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Confirm Station Relief</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Relieving <strong>{relievingTarget.rank} {relievingTarget.name}</strong> ({relievingTarget.force_no}) to{' '}
              <strong>{relievingTarget.posted_to}</strong> will archive their record to Posted Out History and remove them
              from current active station strength.
            </p>
            <div className="mt-4">
              <DateField label="Actual Relieving Date" value={relieveDateInput} onChange={setRelieveDateInput} required />
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRelievingTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRelieve}
                className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
              >
                Confirm Relieved
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingPi)}
        title="Delete Posted-In Entry"
        message={deletingPi ? `Delete Posted-In entry for ${deletingPi.force_no} (${deletingPi.name})?` : ''}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deletingPi) {
            await api.deletePostedIn(deletingPi.id);
            setDeletingPi(null);
            await loadAll();
            onDataChanged();
          }
        }}
        onCancel={() => setDeletingPi(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingPo)}
        title="Delete Posted-Out Order"
        message={deletingPo ? `Remove Posted-Out order for ${deletingPo.force_no} (${deletingPo.name})?` : ''}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deletingPo) {
            await api.deletePostedOutOrder(deletingPo.id);
            setDeletingPo(null);
            await loadAll();
            onDataChanged();
          }
        }}
        onCancel={() => setDeletingPo(null)}
      />

      <PrintPreviewModal
        open={previewOpen}
        report={previewData}
        orientation={orientation}
        onOrientationChange={setOrientation}
        onDownload={(fmt) => downloadScope(previewScope, fmt)}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
