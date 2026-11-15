import { ChangeEvent, useState } from 'react';
import {
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  FileSpreadsheet,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { api } from '../lib/api';
import { EMPLOYEE_FIELD_DEFINITIONS, EmployeeBase, formatDateDDMMYYYY } from '../types/personnel';

interface ImportExcelViewProps {
  onDataChanged: () => void;
}

interface ValidatedRow {
  rowIndex: number;
  data: EmployeeBase;
  errors: string[];
  warnings: string[];
  duplicateInDb: { table: string; name: string } | null;
  duplicateInFile: boolean;
}

export function ImportExcelView({ onDataChanged }: ImportExcelViewProps) {
  const [step, setStep] = useState<'upload' | 'mapping' | 'preview' | 'done'>('upload');
  const [filename, setFilename] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, any>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});

  const [validatedRows, setValidatedRows] = useState<ValidatedRow[]>([]);
  const [validationSummary, setValidationSummary] = useState({
    total: 0,
    validNew: 0,
    duplicatesInDb: 0,
    invalid: 0,
  });
  const [defaultDupAction, setDefaultDupAction] = useState<'skip' | 'update'>('skip');
  const [rowResolutions, setRowResolutions] = useState<Record<number, 'skip' | 'update'>>({});

  const [importResult, setImportResult] = useState<{
    inserted: number;
    updated: number;
    skipped: number;
    failed: number;
    failures: { rowIndex: number; force_no: string; reason: string }[];
  } | null>(null);

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      setBusy(true);
      const res = await api.previewImportFile(file);
      setFilename(res.filename);
      setHeaders(res.headers);
      setRawRows(res.rows);
      setMapping(res.suggestedMapping);
      setStep('mapping');
    } catch (err: any) {
      setError(err?.message || 'Could not parse spreadsheet.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleValidate = async () => {
    setError('');
    try {
      setBusy(true);
      const res = await api.validateImport(rawRows, mapping);
      setValidatedRows(res.validated);
      setValidationSummary(res.summary);
      setRowResolutions({});
      setStep('preview');
    } catch (err: any) {
      setError(err?.message || 'Validation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    setError('');
    try {
      setBusy(true);
      const res = await api.commitImport({
        rows: rawRows,
        mapping,
        duplicateResolutions: rowResolutions,
        defaultAction: defaultDupAction,
      });
      setImportResult(res);
      setStep('done');
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Import commit failed.');
    } finally {
      setBusy(false);
    }
  };

  const resetAll = () => {
    setStep('upload');
    setFilename('');
    setHeaders([]);
    setRawRows([]);
    setMapping({});
    setValidatedRows([]);
    setRowResolutions({});
    setImportResult(null);
    setError('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Import Employee Data (Excel / CSV)
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Supports .xlsx, .xls, and .csv files with automatic column detection, validation, and safe duplicate resolution.
          </p>
        </div>

        <button
          type="button"
          onClick={() => api.downloadImportTemplate()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <Download className="h-4 w-4 text-emerald-600" />
          Download Excel Template (.xlsx)
        </button>
      </div>

      {/* Stepper Indicator */}
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
        <span className={step === 'upload' ? 'font-semibold text-blue-700 dark:text-blue-400' : ''}>
          1. Select File
        </span>
        <span aria-hidden="true">·</span>
        <span className={step === 'mapping' ? 'font-semibold text-blue-700 dark:text-blue-400' : ''}>
          2. Match Columns
        </span>
        <span aria-hidden="true">·</span>
        <span className={step === 'preview' ? 'font-semibold text-blue-700 dark:text-blue-400' : ''}>
          3. Validate & Resolve Duplicates
        </span>
        <span aria-hidden="true">·</span>
        <span className={step === 'done' ? 'font-semibold text-blue-700 dark:text-blue-400' : ''}>
          4. Import Summary
        </span>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Step 1: Upload */}
      {step === 'upload' && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
            <FileSpreadsheet className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Browse & Select Spreadsheet File
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Accepted formats: Microsoft Excel (.xlsx, .xls) and Comma-Separated Values (.csv). Records are previewed and
            validated before writing to the local database.
          </p>

          <label className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-800 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500">
            <Upload className="h-4 w-4" />
            <span>{busy ? 'Reading Spreadsheet...' : 'Choose Excel / CSV File'}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              disabled={busy}
              onChange={handleFileSelected}
              className="hidden"
            />
          </label>
        </div>
      )}

      {/* Step 2: Column Mapping */}
      {step === 'mapping' && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Match Columns — {filename}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Detected {headers.length} columns and {rawRows.length} data rows. Verify or adjust field mappings below.
              </p>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Choose Another File
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {headers.map((header) => (
              <div
                key={header}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="mb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Spreadsheet Column: <span className="font-semibold text-slate-900 dark:text-slate-100">{header}</span>
                </div>
                <select
                  value={mapping[header] || ''}
                  onChange={(e) => setMapping({ ...mapping, [header]: e.target.value })}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">— Ignore Column —</option>
                  {EMPLOYEE_FIELD_DEFINITIONS.map((def) => (
                    <option key={def.key} value={def.key}>
                      {def.label} {def.required ? '*' : ''}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              disabled={busy}
              onClick={handleValidate}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-5 py-2 text-sm font-medium text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600"
            >
              <span>{busy ? 'Validating...' : 'Validate & Preview Rows'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Validation & Duplicate Resolution Preview */}
      {step === 'preview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Total Rows</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100">
                {validationSummary.total}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Ready to Insert</div>
              <div className="mt-1 font-mono text-xl font-semibold text-emerald-700 dark:text-emerald-400">
                {validationSummary.validNew}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Duplicate Force Nos.</div>
              <div className="mt-1 font-mono text-xl font-semibold text-amber-700 dark:text-amber-400">
                {validationSummary.duplicatesInDb}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Invalid / Missing Data</div>
              <div className="mt-1 font-mono text-xl font-semibold text-red-700 dark:text-red-400">
                {validationSummary.invalid}
              </div>
            </div>
          </div>

          {validationSummary.duplicatesInDb > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {validationSummary.duplicatesInDb} Force Number(s) already exist in the database. Existing records are{' '}
                  <strong>never overwritten</strong> unless you explicitly choose "Update Existing".
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span>Default Duplicate Action:</span>
                <select
                  value={defaultDupAction}
                  onChange={(e) => setDefaultDupAction(e.target.value as 'skip' | 'update')}
                  className="rounded border border-amber-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 dark:border-amber-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="skip">Skip Existing Records (Safe)</option>
                  <option value="update">Update Existing Main DB Records</option>
                </select>
              </div>
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="max-h-[440px] overflow-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 text-left font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <th className="px-3 py-2.5">Row</th>
                    <th className="px-3 py-2.5">Validation</th>
                    <th className="px-3 py-2.5">Force No.</th>
                    <th className="px-3 py-2.5">Rank</th>
                    <th className="px-3 py-2.5">Name</th>
                    <th className="px-3 py-2.5">Section</th>
                    <th className="px-3 py-2.5">CNIC</th>
                    <th className="px-3 py-2.5">D.O.J. ASF</th>
                    <th className="px-3 py-2.5">Duplicate Resolution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {validatedRows.map((r) => {
                    const hasErr = r.errors.length > 0;
                    const hasDup = Boolean(r.duplicateInDb);
                    return (
                      <tr
                        key={r.rowIndex}
                        className={
                          hasErr
                            ? 'bg-red-50/60 dark:bg-red-950/20'
                            : hasDup
                            ? 'bg-amber-50/50 dark:bg-amber-950/20'
                            : ''
                        }
                      >
                        <td className="px-3 py-2 font-mono text-slate-500">{r.rowIndex}</td>
                        <td className="px-3 py-2">
                          {hasErr ? (
                            <span className="font-medium text-red-700 dark:text-red-400">{r.errors.join('; ')}</span>
                          ) : hasDup ? (
                            <span className="font-medium text-amber-700 dark:text-amber-400">
                              Exists in {r.duplicateInDb!.table}
                            </span>
                          ) : (
                            <span className="font-medium text-emerald-700 dark:text-emerald-400">Valid</span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {r.data.force_no || '—'}
                        </td>
                        <td className="px-3 py-2">{r.data.rank || '—'}</td>
                        <td className="px-3 py-2 font-medium">{r.data.name || '—'}</td>
                        <td className="px-3 py-2">{r.data.section_company || '—'}</td>
                        <td className="px-3 py-2 font-mono">{r.data.cnic || '—'}</td>
                        <td className="px-3 py-2 font-mono">{formatDateDDMMYYYY(r.data.doj_asf)}</td>
                        <td className="px-3 py-2">
                          {!hasErr && hasDup && r.duplicateInDb?.table === 'Main Employee Database' ? (
                            <select
                              value={rowResolutions[r.rowIndex] || defaultDupAction}
                              onChange={(e) =>
                                setRowResolutions({
                                  ...rowResolutions,
                                  [r.rowIndex]: e.target.value as 'skip' | 'update',
                                })
                              }
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                            >
                              <option value="skip">Skip</option>
                              <option value="update">Update Existing</option>
                            </select>
                          ) : hasDup ? (
                            <span className="text-slate-500">Will Skip</span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep('mapping')}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Back to Mapping
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleCommit}
              className="rounded-lg bg-blue-800 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600"
            >
              {busy ? 'Importing Records...' : 'Confirm & Import Valid Records'}
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Result Summary */}
      {step === 'done' && importResult && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Excel Import Complete</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                File: {filename} · Local SQLite database and Dashboard totals updated automatically.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs text-slate-500">Successfully Inserted</div>
              <div className="mt-1 font-mono text-xl font-semibold text-emerald-700 dark:text-emerald-400">
                {importResult.inserted}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs text-slate-500">Updated Existing</div>
              <div className="mt-1 font-mono text-xl font-semibold text-blue-700 dark:text-blue-400">
                {importResult.updated}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs text-slate-500">Skipped Duplicates</div>
              <div className="mt-1 font-mono text-xl font-semibold text-amber-700 dark:text-amber-400">
                {importResult.skipped}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs text-slate-500">Unsuccessful Rows</div>
              <div className="mt-1 font-mono text-xl font-semibold text-red-700 dark:text-red-400">
                {importResult.failed}
              </div>
            </div>
          </div>

          {importResult.failures.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50/70 p-4 text-xs dark:border-red-900/50 dark:bg-red-950/30">
              <div className="mb-2 font-semibold text-red-800 dark:text-red-300">Unsuccessful Row Details:</div>
              <ul className="space-y-1 text-red-700 dark:text-red-300">
                {importResult.failures.map((f) => (
                  <li key={f.rowIndex}>
                    Row {f.rowIndex} ({f.force_no}): {f.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="button"
            onClick={resetAll}
            className="rounded-lg bg-blue-800 px-4 py-2 text-sm font-medium text-white hover:bg-blue-900 dark:bg-blue-600"
          >
            Import Another File
          </button>
        </div>
      )}
    </div>
  );
}
