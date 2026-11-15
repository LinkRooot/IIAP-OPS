import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { X, Lock, Unlock, AlertCircle, Camera, Upload, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import {
  calculateDurationFromISO,
  EMPTY_EMPLOYEE_FORM,
  EmployeeBase,
  formatCNIC,
  formatMobileNumber,
  IN_OUT_LIVING_OPTIONS,
  isValidCNIC,
  isValidPhone,
  MARITAL_STATUS_OPTIONS,
  PRESENT_STATUS_OPTIONS,
  ProvinceItem,
  RankItem,
  SectionItem,
} from '../types/personnel';
import { DateField } from './DateField';

interface EmployeeFormModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  mode: 'employee' | 'newly_joined' | 'mark_joined';
  initialData?: Partial<EmployeeBase> | null;
  ranks: RankItem[];
  sections: SectionItem[];
  provinces: ProvinceItem[];
  existingForceNos?: Set<string>;
  originalForceNo?: string;
  onClose: () => void;
  onSubmit: (data: EmployeeBase, options?: { isDraft?: boolean }) => Promise<void>;
}

export function EmployeeFormModal({
  open,
  title,
  subtitle,
  mode,
  initialData,
  ranks,
  sections,
  provinces,
  existingForceNos,
  originalForceNo,
  onClose,
  onSubmit,
}: EmployeeFormModalProps) {
  const [form, setForm] = useState<EmployeeBase>(EMPTY_EMPLOYEE_FORM);
  const [manualAge, setManualAge] = useState(false);
  const [manualService, setManualService] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const base: EmployeeBase = {
      ...EMPTY_EMPLOYEE_FORM,
      rank: ranks[0]?.name || EMPTY_EMPLOYEE_FORM.rank,
      section_company: sections[0]?.name || EMPTY_EMPLOYEE_FORM.section_company,
      province: provinces[0]?.name || EMPTY_EMPLOYEE_FORM.province,
      ...(initialData || {}),
    };
    if (base.dob && !base.current_age) {
      base.current_age = calculateDurationFromISO(base.dob);
    }
    if (base.doj_asf && !base.total_service) {
      base.total_service = calculateDurationFromISO(base.doj_asf);
    }
    setForm(base);
    setManualAge(false);
    setManualService(false);
    setError('');
  }, [open, initialData, ranks, sections, provinces]);

  if (!open) return null;

  const updateField = <K extends keyof EmployeeBase>(key: K, val: EmployeeBase[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: val };
      if (key === 'dob' && !manualAge) {
        next.current_age = calculateDurationFromISO(String(val));
      }
      if (key === 'doj_asf' && !manualService) {
        next.total_service = calculateDurationFromISO(String(val));
      }
      return next;
    });
  };

  const duplicateWarning = (() => {
    const clean = form.force_no.trim().toLowerCase();
    if (!clean || !existingForceNos) return '';
    if (originalForceNo && clean === originalForceNo.trim().toLowerCase()) return '';
    if (existingForceNos.has(clean)) {
      return `Force No. "${form.force_no.trim()}" already exists in the station records.`;
    }
    return '';
  })();

  const cnicInvalid = Boolean(form.cnic.trim()) && !isValidCNIC(form.cnic);
  const mobileInvalid = Boolean(form.mobile_number.trim()) && !isValidPhone(form.mobile_number);
  const emergencyInvalid = Boolean(form.emergency_number.trim()) && !isValidPhone(form.emergency_number);

  const handlePhotoSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const extMatch = file.name.toLowerCase().match(/\.(png|jpe?g|gif|avif|webp)$/);
    if (!extMatch) {
      setError('Unsupported image format. Please choose .png, .jpeg, .jpg, .gif, .avif, or .webp.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Photo size must be 5 MB or less.');
      return;
    }

    setError('');
    try {
      setUploadingPhoto(true);
      const res = await api.uploadEmployeePhoto(file);
      updateField('photo_filename', res.filename);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (isDraft = false) => {
    setError('');
    if (!form.force_no.trim()) {
      setError('Force No. is required.');
      return;
    }
    if (!isDraft) {
      if (!form.rank.trim()) return setError('Rank is required.');
      if (!form.name.trim()) return setError('Employee Name is required.');
      if (!form.section_company.trim()) return setError('Section / Company is required.');
    }
    if (cnicInvalid) return setError('CNIC format must be XXXXX-XXXXXXX-X (13 digits).');
    if (mobileInvalid) return setError('Mobile Number must be 10–15 digits.');
    if (emergencyInvalid) return setError('Emergency Number must be 10–15 digits.');

    try {
      setSaving(true);
      await onSubmit(form, { isDraft });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save employee record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {(error || duplicateWarning) && (
            <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error || duplicateWarning}</span>
            </div>
          )}

          {/* Photo Upload Card */}
          <div className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
              {form.photo_filename ? (
                <img
                  src={api.getPhotoUrl(form.photo_filename)}
                  alt="Employee preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Camera className="h-7 w-7 text-slate-400" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Employee Photograph</div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Optional portrait shown on roster rows and printable personnel dossier. Supported: .png, .jpeg, .jpg, .gif, .avif, .webp (max 5 MB).
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept=".png,.jpeg,.jpg,.gif,.avif,.webp,image/png,image/jpeg,image/gif,image/avif,image/webp"
                  onChange={handlePhotoSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingPhoto ? 'Uploading...' : form.photo_filename ? 'Change Picture' : 'Upload Picture'}
                </button>
                {form.photo_filename && (
                  <button
                    type="button"
                    onClick={() => updateField('photo_filename', '')}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Group 1: Service Identification & Assignment */}
          <div className="mb-6">
            <h3 className="mb-3 border-b border-slate-100 pb-2 text-xs font-semibold tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
              01. Service Identification & Station Assignment
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  1. Force No. <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.force_no}
                  onChange={(e) => updateField('force_no', e.target.value)}
                  placeholder="e.g. ASF-1042"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  2. Rank {mode !== 'newly_joined' && <span className="text-red-500">*</span>}
                </label>
                <select
                  value={form.rank}
                  onChange={(e) => updateField('rank', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">Select Rank</option>
                  {ranks.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                  {form.rank && !ranks.some((r) => r.name === form.rank) && (
                    <option value={form.rank}>{form.rank}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  3. Full Name {mode !== 'newly_joined' && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  4. Section / Company {mode !== 'newly_joined' && <span className="text-red-500">*</span>}
                </label>
                <select
                  value={form.section_company}
                  onChange={(e) => updateField('section_company', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">Select Section / Company</option>
                  {sections.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                  {form.section_company && !sections.some((s) => s.name === form.section_company) && (
                    <option value={form.section_company}>{form.section_company}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  10. Present Status
                </label>
                <select
                  value={form.present_status}
                  onChange={(e) => updateField('present_status', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {PRESENT_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  12. In / Out Living
                </label>
                <select
                  value={form.in_out_living}
                  onChange={(e) => updateField('in_out_living', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {IN_OUT_LIVING_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  6. Province
                </label>
                <select
                  value={form.province}
                  onChange={(e) => updateField('province', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">Select Province</option>
                  {provinces.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                  {form.province && !provinces.some((p) => p.name === form.province) && (
                    <option value={form.province}>{form.province}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  5. Domicile
                </label>
                <input
                  type="text"
                  value={form.domicile}
                  onChange={(e) => updateField('domicile', e.target.value)}
                  placeholder="District / City"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Group 2: Dates, Age & Service */}
          <div className="mb-6">
            <h3 className="mb-3 border-b border-slate-100 pb-2 text-xs font-semibold tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
              02. Dates, Age & Service Calculation (DD-MM-YYYY)
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <DateField
                label="13. Date of Birth (D.O.B.)"
                value={form.dob}
                onChange={(iso) => updateField('dob', iso)}
              />

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">14. Current Age</label>
                  <button
                    type="button"
                    onClick={() => setManualAge((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline dark:text-blue-400"
                    title="Toggle manual age override"
                  >
                    {manualAge ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    {manualAge ? 'Manual' : 'Auto'}
                  </button>
                </div>
                <input
                  type="text"
                  readOnly={!manualAge}
                  value={form.current_age}
                  onChange={(e) => updateField('current_age', e.target.value)}
                  placeholder="Auto from D.O.B."
                  className={`w-full rounded-lg border px-3 py-2 font-mono text-sm focus:outline-none ${
                    manualAge
                      ? 'border-blue-400 bg-white text-slate-900 dark:border-blue-600 dark:bg-slate-800 dark:text-slate-100'
                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                  }`}
                />
              </div>

              <DateField
                label="15. D.O.J. ASF"
                value={form.doj_asf}
                onChange={(iso) => updateField('doj_asf', iso)}
              />

              <DateField
                label="16. D.O.J. IIAP"
                value={form.doj_iiap}
                onChange={(iso) => updateField('doj_iiap', iso)}
              />

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">17. Total Service</label>
                  <button
                    type="button"
                    onClick={() => setManualService((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline dark:text-blue-400"
                    title="Toggle manual service override"
                  >
                    {manualService ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    {manualService ? 'Manual' : 'Auto'}
                  </button>
                </div>
                <input
                  type="text"
                  readOnly={!manualService}
                  value={form.total_service}
                  onChange={(e) => updateField('total_service', e.target.value)}
                  placeholder="Auto from D.O.J. ASF"
                  className={`w-full rounded-lg border px-3 py-2 font-mono text-sm focus:outline-none ${
                    manualService
                      ? 'border-blue-400 bg-white text-slate-900 dark:border-blue-600 dark:bg-slate-800 dark:text-slate-100'
                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Group 3: Personal Background & Encrypted Contact Info */}
          <div className="mb-6">
            <h3 className="mb-3 border-b border-slate-100 pb-2 text-xs font-semibold tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
              03. Personal Details, CNIC & Contact Information
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  7. Religion
                </label>
                <input
                  type="text"
                  value={form.religion}
                  onChange={(e) => updateField('religion', e.target.value)}
                  placeholder="e.g. Islam"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">8. Sect</label>
                <input
                  type="text"
                  value={form.sect}
                  onChange={(e) => updateField('sect', e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  9. Education
                </label>
                <input
                  type="text"
                  value={form.education}
                  onChange={(e) => updateField('education', e.target.value)}
                  placeholder="e.g. Matric, F.A., B.S."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  21. Marital / M.O. Status
                </label>
                <select
                  value={form.marital_status}
                  onChange={(e) => updateField('marital_status', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {MARITAL_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  20. CNIC (AES-256 Encrypted)
                </label>
                <input
                  type="text"
                  value={form.cnic}
                  onChange={(e) => updateField('cnic', formatCNIC(e.target.value))}
                  placeholder="XXXXX-XXXXXXX-X"
                  maxLength={15}
                  className={`w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 dark:bg-slate-800 dark:text-slate-100 ${
                    cnicInvalid
                      ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700'
                  }`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  18. Mobile Number
                </label>
                <input
                  type="text"
                  value={form.mobile_number}
                  onChange={(e) => updateField('mobile_number', formatMobileNumber(e.target.value))}
                  placeholder="03XX-XXXXXXX"
                  className={`w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 dark:bg-slate-800 dark:text-slate-100 ${
                    mobileInvalid
                      ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700'
                  }`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  19. Emergency Number
                </label>
                <input
                  type="text"
                  value={form.emergency_number}
                  onChange={(e) => updateField('emergency_number', formatMobileNumber(e.target.value))}
                  placeholder="03XX-XXXXXXX"
                  className={`w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 dark:bg-slate-800 dark:text-slate-100 ${
                    emergencyInvalid
                      ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/15 dark:border-slate-700'
                  }`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  11. Home Address
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => updateField('address', e.target.value)}
                  placeholder="House / Street / Village / City"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Group 4: Remarks */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">22. Remarks</label>
            <textarea
              rows={2}
              value={form.remarks}
              onChange={(e) => updateField('remarks', e.target.value)}
              placeholder="Any official notes, commendations, or deployment remarks..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/80">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Cancel
          </button>

          {mode === 'newly_joined' ? (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(false)}
                className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {saving ? 'Saving...' : 'Save Complete Record'}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {saving ? 'Saving...' : mode === 'mark_joined' ? 'Confirm Joined & Save to Main DB' : 'Save Employee Record'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
