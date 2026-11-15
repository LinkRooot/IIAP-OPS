import { useEffect, useMemo, useState } from 'react';
import {
  Save,
  Plus,
  Trash2,
  RotateCcw,
  Printer,
  FileText,
  FileSpreadsheet,
  CalendarPlus,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  computeParadeAuthorizedUniformTotal,
  computeParadeRowTotals,
  createEmptyParadeRow,
  DEFAULT_PARADE_AUTHORIZED,
  DEFAULT_PARADE_ROWS,
  DEFAULT_PARADE_STATE_DATE,
  PARADE_COLUMN_LABELS,
  PARADE_OUT_KEYS,
  PARADE_UNIFORM_KEYS,
  ParadeAuthorizedRow,
  ParadeStateRow,
  ParadeStateSheet,
} from '../types/personnel';
import { ConfirmDialog } from '../components/ConfirmDialog';

type NumericRowKey = Exclude<keyof ParadeStateRow, 'id' | 'officers_on_leave'>;

export function ParadeStateView() {
  const [sheet, setSheet] = useState<ParadeStateSheet>({
    state_date: DEFAULT_PARADE_STATE_DATE,
    authorized: { ...DEFAULT_PARADE_AUTHORIZED },
    rows: DEFAULT_PARADE_ROWS.map((r) => ({ ...r })),
    left_signatory: 'Deputy Director (OPS)',
    right_signatory: 'Additional Director (OPS)',
  });
  const [savedDates, setSavedDates] = useState<{ id: number; state_date: string; updated_at: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [newDateInput, setNewDateInput] = useState('');
  const [showNewDateBox, setShowNewDateBox] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [bannerSuccess, setBannerSuccess] = useState('');
  const [bannerError, setBannerError] = useState('');

  const loadSheet = async (date?: string) => {
    try {
      setLoading(true);
      setBannerError('');
      const [res, dates] = await Promise.all([api.getParadeState(date), api.getParadeStateDates()]);
      setSheet(res.sheet);
      setSavedDates(dates);
      setDirty(!res.exists);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load Parade State sheet.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSheet();
  }, []);

  const authUniformTotal = useMemo(() => computeParadeAuthorizedUniformTotal(sheet.authorized), [sheet.authorized]);

  const grandTotals = useMemo(() => {
    const sums: Record<string, number> = {
      director: 0,
      addl_director: 0,
      deputy_director: 0,
      assistant_director: 0,
      inspector: 0,
      sub_inspector: 0,
      assistant_sub_inspector: 0,
      sergeant: 0,
      corporal: 0,
      asi_sgt_c_drv: 0,
      total_uniform: 0,
      total_civilian: 0,
      el: 0,
      cl: 0,
      course: 0,
      emergency: 0,
      absent: 0,
      m_leave: 0,
      deserter: 0,
      ri_garrison_arrest: 0,
      attach_out: 0,
      total_out_uniform: 0,
      total_out_civilian: 0,
      attach_in: 0,
      total_present: 0,
    };

    for (const r of sheet.rows) {
      const comp = computeParadeRowTotals(r);
      for (const k of PARADE_UNIFORM_KEYS) sums[k] += Number(r[k]) || 0;
      sums.total_uniform += comp.totalUniform;
      sums.total_civilian += Number(r.total_civilian) || 0;
      for (const k of PARADE_OUT_KEYS) sums[k] += Number(r[k]) || 0;
      sums.total_out_uniform += comp.totalOutUniform;
      sums.total_out_civilian += Number(r.total_out_civilian) || 0;
      sums.attach_in += Number(r.attach_in) || 0;
      sums.total_present += comp.totalPresent;
    }
    return sums;
  }, [sheet.rows]);

  const parseNumInput = (raw: string): number => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) return 0;
    return Math.max(0, parseInt(digits, 10) || 0);
  };

  const updateAuthorized = (key: keyof ParadeAuthorizedRow, raw: string) => {
    const val = parseNumInput(raw);
    setSheet((prev) => ({
      ...prev,
      authorized: { ...prev.authorized, [key]: val },
    }));
    setDirty(true);
    setBannerSuccess('');
  };

  const updateRowNumber = (rowId: string, key: NumericRowKey, raw: string) => {
    const val = parseNumInput(raw);
    setSheet((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.id === rowId ? { ...r, [key]: val } : r)),
    }));
    setDirty(true);
    setBannerSuccess('');
  };

  const updateRowLeave = (rowId: string, value: string) => {
    setSheet((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.id === rowId ? { ...r, officers_on_leave: value } : r)),
    }));
    setDirty(true);
    setBannerSuccess('');
  };

  const handleAddRow = () => {
    setSheet((prev) => ({
      ...prev,
      rows: [...prev.rows, createEmptyParadeRow()],
    }));
    setDirty(true);
  };

  const handleRemoveRow = (rowId: string) => {
    if (sheet.rows.length <= 1) return;
    setSheet((prev) => ({
      ...prev,
      rows: prev.rows.filter((r) => r.id !== rowId),
    }));
    setDirty(true);
  };

  const handleSave = async () => {
    if (!sheet.state_date.trim()) {
      setBannerError('Please enter a valid Parade State date (e.g. 10-11-26).');
      return;
    }
    try {
      setSaving(true);
      setBannerError('');
      setBannerSuccess('');
      const res = await api.saveParadeState(sheet);
      setSheet(res.sheet);
      const dates = await api.getParadeStateDates();
      setSavedDates(dates);
      setDirty(false);
      setBannerSuccess(`Parade State for "${res.sheet.state_date}" saved to local database.`);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to save Parade State sheet.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetToSample = async () => {
    try {
      setSaving(true);
      setBannerError('');
      const res = await api.resetParadeState(sheet.state_date || DEFAULT_PARADE_STATE_DATE);
      setSheet(res.sheet);
      const dates = await api.getParadeStateDates();
      setSavedDates(dates);
      setDirty(false);
      setConfirmResetOpen(false);
      setBannerSuccess(`Reset Parade State "${res.sheet.state_date}" to exact sample template.`);
    } catch (err: any) {
      setBannerError(err?.message || 'Reset failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNewDate = async () => {
    const clean = newDateInput.trim();
    if (!clean) return;
    setShowNewDateBox(false);
    setNewDateInput('');
    await loadSheet(clean);
  };

  const handlePrint = () => {
    document.body.classList.add('print-landscape');
    const cleanup = () => {
      document.body.classList.remove('print-landscape');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
  };

  const renderNumCell = (
    val: number,
    onChange: (raw: string) => void,
    bold = false,
    title?: string
  ) => (
    <input
      type="text"
      inputMode="numeric"
      aria-label={title}
      value={val === 0 ? '' : String(val)}
      onChange={(e) => onChange(e.target.value)}
      className={`h-6 w-full min-w-[26px] bg-transparent px-0.5 text-center font-mono text-[11px] tabular-nums text-slate-900 focus:bg-blue-50 focus:outline-none dark:text-slate-100 dark:focus:bg-blue-950/60 ${
        bold ? 'font-bold' : 'font-normal'
      }`}
    />
  );

  return (
    <div className="space-y-4">
      {/* Top Action Bar (hidden on print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Daily Parade State IIAP
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Editable station parade strength ledger. Totals calculate automatically across all 26 columns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Selector */}
          <select
            value={savedDates.some((d) => d.state_date === sheet.state_date) ? sheet.state_date : ''}
            onChange={(e) => {
              if (e.target.value) loadSheet(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {!savedDates.some((d) => d.state_date === sheet.state_date) && (
              <option value="">{sheet.state_date} (Unsaved)</option>
            )}
            {savedDates.map((d) => (
              <option key={d.id} value={d.state_date}>
                Sheet: {d.state_date}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowNewDateBox((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            New Date
          </button>

          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Row
          </button>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Sample
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            Print A4
          </button>

          <button
            type="button"
            onClick={() => api.exportParadeState(sheet, 'pdf')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileText className="h-3.5 w-3.5 text-red-600" />
            PDF
          </button>

          <button
            type="button"
            onClick={() => api.exportParadeState(sheet, 'xlsx')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            Excel
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
              dirty
                ? 'bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500'
                : 'bg-slate-700 hover:bg-slate-800 dark:bg-slate-600'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : dirty ? 'Save Changes' : 'Saved'}
          </button>
        </div>
      </div>

      {showNewDateBox && (
        <div className="no-print flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 dark:border-blue-900/60 dark:bg-blue-950/30">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-200">Create / Open Parade Date:</span>
          <input
            type="text"
            value={newDateInput}
            onChange={(e) => setNewDateInput(e.target.value)}
            placeholder="DD-MM-YY (e.g. 11-11-26)"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={handleCreateNewDate}
            className="rounded-lg bg-blue-700 px-3 py-1 text-xs font-medium text-white hover:bg-blue-800"
          >
            Open Sheet
          </button>
          <button
            type="button"
            onClick={() => setShowNewDateBox(false)}
            className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400"
          >
            Cancel
          </button>
        </div>
      )}

      {bannerError && (
        <div className="no-print flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{bannerError}</span>
        </div>
      )}

      {bannerSuccess && (
        <div className="no-print flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      {/* Parade State Paper Sheet */}
      <div className="rounded-xl border border-slate-300 bg-white p-3 shadow-xs dark:border-slate-700 dark:bg-slate-900">
        {loading ? (
          <div className="py-16 text-center text-sm text-slate-500">Loading Daily Parade State...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="parade-sheet-table w-full min-w-[1160px] border-collapse border border-slate-400 text-[11px] dark:border-slate-600">
              <thead>
                {/* Title Row */}
                <tr className="bg-slate-200/80 dark:bg-slate-800">
                  <th
                    colSpan={25}
                    className="border border-slate-400 py-1.5 text-center text-sm font-bold tracking-tight text-slate-900 dark:border-slate-600 dark:text-slate-100"
                  >
                    Daily Parade State IIAP
                  </th>
                  <th className="border border-slate-400 p-0.5 text-center dark:border-slate-600">
                    <input
                      type="text"
                      aria-label="Parade State Date"
                      value={sheet.state_date}
                      onChange={(e) => {
                        setSheet((p) => ({ ...p, state_date: e.target.value }));
                        setDirty(true);
                      }}
                      className="w-full bg-transparent text-center font-mono text-xs font-bold text-slate-900 focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:bg-slate-900"
                    />
                  </th>
                  <th className="no-print w-6 border border-slate-400 bg-slate-100 dark:border-slate-600 dark:bg-slate-800" />
                </tr>

                {/* Vertical Rotated Column Headers */}
                <tr className="bg-slate-200/60 dark:bg-slate-800/80">
                  {PARADE_COLUMN_LABELS.map((col) =>
                    col.key === 'officers_on_leave' ? (
                      <th
                        key={col.key}
                        className="min-w-[140px] border border-slate-400 px-2 py-2 text-center align-middle text-xs font-bold text-slate-900 dark:border-slate-600 dark:text-slate-100"
                      >
                        {col.label}
                      </th>
                    ) : (
                      <th
                        key={col.key}
                        className="h-36 w-[34px] border border-slate-400 px-0.5 py-2 align-bottom text-[11px] font-semibold text-slate-900 dark:border-slate-600 dark:text-slate-100"
                      >
                        <div className="parade-vertical-header mx-auto flex h-32 items-center justify-start text-left leading-none">
                          {col.label}
                        </div>
                      </th>
                    )
                  )}
                  <th className="no-print w-6 border border-slate-400 dark:border-slate-600" />
                </tr>

                {/* Subheader Row: Authorized Figures + Detail of Uniform Staff */}
                <tr className="bg-slate-200/75 font-mono text-[11px] font-bold text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                  {PARADE_UNIFORM_KEYS.map((key) => (
                    <th key={key} className="border border-slate-400 p-0 text-center dark:border-slate-600">
                      {renderNumCell(
                        sheet.authorized[key],
                        (raw) => updateAuthorized(key, raw),
                        true,
                        `Authorized ${key}`
                      )}
                    </th>
                  ))}
                  <th className="border border-slate-400 px-1 py-1 text-center font-mono font-bold tabular-nums dark:border-slate-600">
                    {authUniformTotal}
                  </th>
                  <th className="border border-slate-400 p-0 text-center dark:border-slate-600">
                    {renderNumCell(
                      sheet.authorized.total_civilian,
                      (raw) => updateAuthorized('total_civilian', raw),
                      true,
                      'Authorized Total Civilian'
                    )}
                  </th>
                  <th
                    colSpan={14}
                    className="border border-slate-400 px-2 py-1 text-center font-sans text-xs font-bold text-slate-900 dark:border-slate-600 dark:text-slate-100"
                  >
                    Detail of Uniform Staff
                  </th>
                  <th className="no-print border border-slate-400 dark:border-slate-600" />
                </tr>
              </thead>

              <tbody>
                {sheet.rows.map((row, idx) => {
                  const comp = computeParadeRowTotals(row);
                  const zebra = idx % 2 === 1 ? 'bg-slate-50/80 dark:bg-slate-800/30' : 'bg-white dark:bg-slate-900';

                  return (
                    <tr key={row.id} className={`${zebra} group hover:bg-blue-50/40 dark:hover:bg-blue-950/20`}>
                      {PARADE_UNIFORM_KEYS.map((key) => (
                        <td key={key} className="border border-slate-300 p-0 dark:border-slate-700">
                          {renderNumCell(row[key], (raw) => updateRowNumber(row.id, key, raw), false, `Row ${idx + 1} ${key}`)}
                        </td>
                      ))}

                      {/* Total Uniform (auto) */}
                      <td className="border border-slate-300 px-1 text-center font-mono text-[11px] font-bold tabular-nums text-slate-900 dark:border-slate-700 dark:text-slate-100">
                        {comp.totalUniform}
                      </td>

                      {/* Total Civilian */}
                      <td className="border border-slate-300 p-0 dark:border-slate-700">
                        {renderNumCell(
                          row.total_civilian,
                          (raw) => updateRowNumber(row.id, 'total_civilian', raw),
                          false,
                          `Row ${idx + 1} total_civilian`
                        )}
                      </td>

                      {/* Out breakdown */}
                      {PARADE_OUT_KEYS.map((key) => (
                        <td key={key} className="border border-slate-300 p-0 dark:border-slate-700">
                          {renderNumCell(
                            row[key] as number,
                            (raw) => updateRowNumber(row.id, key as NumericRowKey, raw),
                            false,
                            `Row ${idx + 1} ${key}`
                          )}
                        </td>
                      ))}

                      {/* Total Out (Uniform) (auto) */}
                      <td className="border border-slate-300 px-1 text-center font-mono text-[11px] font-bold tabular-nums text-slate-900 dark:border-slate-700 dark:text-slate-100">
                        {comp.totalOutUniform}
                      </td>

                      {/* Total Out (Civilian) */}
                      <td className="border border-slate-300 p-0 dark:border-slate-700">
                        {renderNumCell(
                          row.total_out_civilian,
                          (raw) => updateRowNumber(row.id, 'total_out_civilian', raw),
                          false,
                          `Row ${idx + 1} total_out_civilian`
                        )}
                      </td>

                      {/* Attach In */}
                      <td className="border border-slate-300 p-0 dark:border-slate-700">
                        {renderNumCell(
                          row.attach_in,
                          (raw) => updateRowNumber(row.id, 'attach_in', raw),
                          false,
                          `Row ${idx + 1} attach_in`
                        )}
                      </td>

                      {/* Total Present (auto) */}
                      <td className="border border-slate-300 px-1 text-center font-mono text-[11px] font-bold tabular-nums text-slate-900 dark:border-slate-700 dark:text-slate-100">
                        {comp.totalPresent}
                      </td>

                      {/* Officers On Leave */}
                      <td className="border border-slate-300 p-0.5 align-middle dark:border-slate-700">
                        <textarea
                          rows={row.officers_on_leave.includes('\n') ? 2 : 1}
                          value={row.officers_on_leave}
                          onChange={(e) => updateRowLeave(row.id, e.target.value)}
                          className="w-full resize-none bg-transparent px-1 py-0.5 text-[10px] leading-tight text-slate-800 focus:bg-blue-50 focus:outline-none dark:text-slate-200 dark:focus:bg-blue-950/60"
                        />
                      </td>

                      {/* Row delete action (no-print) */}
                      <td className="no-print border border-slate-300 text-center dark:border-slate-700">
                        <button
                          type="button"
                          disabled={sheet.rows.length <= 1}
                          onClick={() => handleRemoveRow(row.id)}
                          title="Delete row"
                          className="p-0.5 text-slate-300 opacity-0 transition-opacity hover:text-red-600 group-hover:opacity-100 disabled:hidden"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              <tfoot>
                <tr className="bg-slate-200/80 font-mono text-[11px] font-bold tabular-nums text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                  {PARADE_COLUMN_LABELS.map((col) => (
                    <td
                      key={col.key}
                      className="border border-slate-400 px-1 py-1.5 text-center dark:border-slate-600"
                    >
                      {col.key === 'officers_on_leave' ? '' : grandTotals[col.key] ?? 0}
                    </td>
                  ))}
                  <td className="no-print border border-slate-400 dark:border-slate-600" />
                </tr>
              </tfoot>
            </table>

            {/* Signatories Footer matching reference photo */}
            <div className="mt-10 flex items-center justify-between px-10 pb-4">
              <input
                type="text"
                aria-label="Left Signatory"
                value={sheet.left_signatory}
                onChange={(e) => {
                  setSheet((p) => ({ ...p, left_signatory: e.target.value }));
                  setDirty(true);
                }}
                className="w-60 bg-transparent text-left text-xs font-bold text-slate-800 focus:bg-blue-50 focus:outline-none dark:text-slate-200 dark:focus:bg-slate-800"
              />
              <input
                type="text"
                aria-label="Right Signatory"
                value={sheet.right_signatory}
                onChange={(e) => {
                  setSheet((p) => ({ ...p, right_signatory: e.target.value }));
                  setDirty(true);
                }}
                className="w-60 bg-transparent text-right text-xs font-bold text-slate-800 focus:bg-blue-50 focus:outline-none dark:text-slate-200 dark:focus:bg-slate-800"
              />
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Parade State to Sample Template"
        message={`Reset the Parade State sheet for "${sheet.state_date}" back to the exact initial sample numbers and 34 rows? Any manual edits on this date will be overwritten.`}
        confirmLabel="Reset to Sample"
        onConfirm={handleResetToSample}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
