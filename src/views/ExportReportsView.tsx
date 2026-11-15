import { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  File,
  Printer,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  Square,
  Search,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  Employee,
  EMPLOYEE_FIELD_DEFINITIONS,
  EmployeeFieldKey,
  PaperOrientation,
  ProvinceItem,
  RankItem,
  SectionItem,
} from '../types/personnel';
import { PreviewReportData, PrintPreviewModal } from '../components/PrintPreviewModal';

interface ExportReportsViewProps {
  ranks: RankItem[];
  sections: SectionItem[];
  provinces: ProvinceItem[];
  defaultOrientation: PaperOrientation;
}

type ReportScope =
  | 'employees'
  | 'dashboard_summary'
  | 'newly_joined'
  | 'posted_in'
  | 'posted_out_orders'
  | 'posted_out_history'
  | 'posting_summary';

export function ExportReportsView({
  ranks,
  sections,
  provinces,
  defaultOrientation,
}: ExportReportsViewProps) {
  const [scope, setScope] = useState<ReportScope>('employees');
  const [orientation, setOrientation] = useState<PaperOrientation>(defaultOrientation);
  const [includeSerial, setIncludeSerial] = useState(true);

  // Selected & ordered fields (default set initially)
  const [selectedFields, setSelectedFields] = useState<EmployeeFieldKey[]>(() =>
    EMPLOYEE_FIELD_DEFINITIONS.filter((f) => f.defaultExport).map((f) => f.key)
  );

  // Scope filters for active employees
  const [filterMode, setFilterMode] = useState<'all' | 'present_only' | 'section' | 'rank' | 'province' | 'specific'>(
    'all'
  );
  const [sectionVal, setSectionVal] = useState('');
  const [rankVal, setRankVal] = useState('');
  const [provinceVal, setProvinceVal] = useState('');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [specificIds, setSpecificIds] = useState<number[]>([]);
  const [empSearch, setEmpSearch] = useState('');

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewReportData | null>(null);
  const [busyFormat, setBusyFormat] = useState<string | null>(null);

  useEffect(() => {
    api.getEmployees().then(setEmployees).catch(() => {});
  }, []);

  const supportsCustomFields =
    scope === 'employees' || scope === 'newly_joined' || scope === 'posted_out_history';

  const toggleField = (key: EmployeeFieldKey) => {
    setSelectedFields((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const moveField = (key: EmployeeFieldKey, dir: -1 | 1) => {
    setSelectedFields((prev) => {
      const idx = prev.indexOf(key);
      if (idx === -1) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const filteredPickerEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter(
      (e) => !q || e.force_no.toLowerCase().includes(q) || e.name.toLowerCase().includes(q)
    );
  }, [employees, empSearch]);

  const buildPayload = (format?: 'xlsx' | 'pdf' | 'docx') => {
    const filters: Record<string, any> = {};
    if (scope === 'employees') {
      if (filterMode === 'present_only') filters.present_only = true;
      if (filterMode === 'section' && sectionVal) filters.section_company = sectionVal;
      if (filterMode === 'rank' && rankVal) filters.rank = rankVal;
      if (filterMode === 'province' && provinceVal) filters.province = provinceVal;
    }

    return {
      scope,
      format,
      orientation,
      includeSerial,
      selectedFields: supportsCustomFields ? selectedFields : [],
      selectedIds: scope === 'employees' && filterMode === 'specific' ? specificIds : [],
      filters,
    };
  };

  const handleOpenPreview = async () => {
    const data = await api.previewExportData(buildPayload());
    setPreviewData(data);
    setPreviewOpen(true);
  };

  const handleExport = async (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      setBusyFormat(format);
      await api.downloadExport(buildPayload(format), `IIAP_${scope}_Report.${format}`);
    } finally {
      setBusyFormat(null);
    }
  };

  const fieldLabelMap = useMemo(
    () => new Map(EMPLOYEE_FIELD_DEFINITIONS.map((f) => [f.key, f.label])),
    []
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Advanced Export & A4 Reports
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Select exact personnel scopes, customize & reorder columns, preview on A4 paper, and export to Excel, PDF, or Word.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenPreview}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <Printer className="h-4 w-4" />
            Print Preview (A4)
          </button>
          <button
            type="button"
            disabled={busyFormat !== null}
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {busyFormat === 'xlsx' ? 'Generating...' : 'Excel (.xlsx)'}
          </button>
          <button
            type="button"
            disabled={busyFormat !== null}
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            {busyFormat === 'pdf' ? 'Generating...' : 'PDF (.pdf)'}
          </button>
          <button
            type="button"
            disabled={busyFormat !== null}
            onClick={() => handleExport('docx')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600"
          >
            <File className="h-4 w-4" />
            {busyFormat === 'docx' ? 'Generating...' : 'Word (.docx)'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column: Report Dataset, Filters & Page Setup */}
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">1. Report Dataset</h2>
            <div className="space-y-2">
              {(
                [
                  { id: 'employees', label: 'Main Employee Database (Active)' },
                  { id: 'dashboard_summary', label: 'Dashboard Strength Matrix' },
                  { id: 'newly_joined', label: 'Newly Joined Staff Roster' },
                  { id: 'posted_in', label: 'New Posting List — Posted In' },
                  { id: 'posted_out_orders', label: 'New Posting List — Posted Out Orders' },
                  { id: 'posted_out_history', label: 'Posted Out Historical Archive' },
                  { id: 'posting_summary', label: 'Consolidated Posting Summary' },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    scope === opt.id
                      ? 'border-blue-600 bg-blue-50/70 text-blue-900 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="export_scope"
                    checked={scope === opt.id}
                    onChange={() => setScope(opt.id)}
                    className="text-blue-700 focus:ring-blue-600"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              2. A4 Page & Numbering Settings
            </h2>
            <div className="space-y-4 text-xs">
              <div>
                <div className="mb-1.5 font-medium text-slate-700 dark:text-slate-300">Paper Size</div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  A4 Standard (210 × 297 mm)
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-medium text-slate-700 dark:text-slate-300">Page Orientation</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['portrait', 'landscape'] as const).map((o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => setOrientation(o)}
                      className={`rounded-lg border px-3 py-2 font-medium capitalize ${
                        orientation === o
                          ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                          : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={includeSerial}
                  onChange={(e) => setIncludeSerial(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>Include Automatic Serial Numbers (S.No.)</span>
              </label>
            </div>
          </div>
        </div>

        {/* Middle & Right Columns: Record Filter & Custom Field Builder */}
        <div className="space-y-6 lg:col-span-2">
          {scope === 'employees' && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                3. Filter Personnel Records
              </h2>
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                {(
                  [
                    { id: 'all', label: 'All Active Employees' },
                    { id: 'present_only', label: 'Present Staff Only' },
                    { id: 'section', label: 'Section / Company-Wise' },
                    { id: 'rank', label: 'Rank-Wise' },
                    { id: 'province', label: 'Province-Wise' },
                    { id: 'specific', label: 'Select Specific Staff' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setFilterMode(m.id)}
                    className={`rounded-lg border px-3 py-2 text-left font-medium ${
                      filterMode === m.id
                        ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {filterMode === 'section' && (
                <select
                  value={sectionVal}
                  onChange={(e) => setSectionVal(e.target.value)}
                  className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">All Sections</option>
                  {sections.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}

              {filterMode === 'rank' && (
                <select
                  value={rankVal}
                  onChange={(e) => setRankVal(e.target.value)}
                  className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">All Ranks</option>
                  {ranks.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              )}

              {filterMode === 'province' && (
                <select
                  value={provinceVal}
                  onChange={(e) => setProvinceVal(e.target.value)}
                  className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">All Provinces</option>
                  {provinces.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}

              {filterMode === 'specific' && (
                <div className="mt-3 space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={empSearch}
                        onChange={(e) => setEmpSearch(e.target.value)}
                        placeholder="Filter employees by Force No. or Name..."
                        className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                    <span className="font-mono text-xs text-slate-500">{specificIds.length} selected</span>
                  </div>
                  <div className="max-h-44 space-y-1 overflow-y-auto text-xs">
                    {filteredPickerEmployees.map((emp) => {
                      const checked = specificIds.includes(emp.id);
                      return (
                        <label
                          key={emp.id}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSpecificIds((prev) =>
                                prev.includes(emp.id) ? prev.filter((id) => id !== emp.id) : [...prev, emp.id]
                              )
                            }
                          />
                          <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                            {emp.force_no}
                          </span>
                          <span>{emp.rank}</span>
                          <span className="font-medium">{emp.name}</span>
                          <span className="ml-auto text-slate-400">{emp.section_company}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {supportsCustomFields ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {scope === 'employees' ? '4.' : '3.'} Choose & Reorder Export Columns ({selectedFields.length}/22)
                </h2>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedFields(EMPLOYEE_FIELD_DEFINITIONS.map((f) => f.key))}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedFields([])}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Deselect All
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Field Checkboxes */}
                <div>
                  <div className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">Available Fields</div>
                  <div className="grid max-h-80 grid-cols-1 gap-1.5 overflow-y-auto pr-1 text-xs">
                    {EMPLOYEE_FIELD_DEFINITIONS.map((def) => {
                      const active = selectedFields.includes(def.key);
                      return (
                        <label
                          key={def.key}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 ${
                            active
                              ? 'border-blue-200 bg-blue-50/50 text-slate-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-slate-100'
                              : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleField(def.key)}
                            className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                          />
                          <span>{def.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Column Order */}
                <div>
                  <div className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                    Column Order in Document (Left → Right)
                  </div>
                  {selectedFields.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700">
                      Select at least one field to include in your report.
                    </div>
                  ) : (
                    <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1 text-xs">
                      {selectedFields.map((key, idx) => (
                        <div
                          key={key}
                          className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-800/60"
                        >
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            <span className="mr-2 font-mono text-slate-400">{idx + 1}.</span>
                            {fieldLabelMap.get(key) || key}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveField(key, -1)}
                              className="rounded p-1 text-slate-500 hover:bg-white disabled:opacity-30 dark:hover:bg-slate-700"
                              title="Move Up"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === selectedFields.length - 1}
                              onClick={() => moveField(key, 1)}
                              className="rounded p-1 text-slate-500 hover:bg-white disabled:opacity-30 dark:hover:bg-slate-700"
                              title="Move Down"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              This structured report uses standard official columns formatted cleanly for A4 {orientation} output with
              repeating table headers and automatic page numbering. Click <strong>Print Preview (A4)</strong> or choose
              Excel, PDF, or Word above to generate.
            </div>
          )}
        </div>
      </div>

      <PrintPreviewModal
        open={previewOpen}
        report={previewData}
        orientation={orientation}
        onOrientationChange={setOrientation}
        onDownload={(fmt) => handleExport(fmt)}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
