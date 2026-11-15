export type ThemeMode = 'light' | 'dark';
export type PaperOrientation = 'portrait' | 'landscape';

export interface EmployeeBase {
  force_no: string;
  rank: string;
  name: string;
  section_company: string;
  domicile: string;
  province: string;
  religion: string;
  sect: string;
  education: string;
  present_status: string;
  address: string;
  in_out_living: string;
  dob: string; // Stored as YYYY-MM-DD, displayed as DD-MM-YYYY
  current_age: string;
  doj_asf: string; // Stored as YYYY-MM-DD, displayed as DD-MM-YYYY
  doj_iiap: string; // Stored as YYYY-MM-DD, displayed as DD-MM-YYYY
  total_service: string;
  mobile_number: string;
  emergency_number: string;
  cnic: string;
  marital_status: string;
  remarks: string;
  photo_filename?: string;
}

export interface Employee extends EmployeeBase {
  id: number;
  under_posting_out: number; // 0 or 1
  source_type: string; // 'direct' | 'newly_joined' | 'posted_in' | 'import'
  transfer_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface NewlyJoinedStaff extends EmployeeBase {
  id: number;
  is_draft: number; // 0 or 1
  transferred_to_main: number; // 0 or 1
  transfer_date: string | null;
  created_at: string;
  updated_at: string;
}

export type JoiningStatus = 'Joined' | 'Not Joined' | 'Delayed';

export interface PostedInRecord {
  id: number;
  force_no: string;
  rank: string;
  name: string;
  posted_from: string;
  posting_order_date: string;
  joining_status: JoiningStatus;
  joining_date: string;
  delay_reason: string;
  remarks: string;
  linked_employee_id: number | null;
  created_at: string;
  updated_at: string;
}

export type RelievedStatus = 'Not Relieved' | 'Relieved';

export interface PostedOutOrder {
  id: number;
  employee_id: number;
  force_no: string;
  rank: string;
  name: string;
  section_company: string;
  posted_to: string;
  posting_order_date: string;
  relieving_date: string;
  relieved_status: RelievedStatus;
  reason_remarks: string;
  created_at: string;
  updated_at: string;
}

export interface PostedOutHistoryRecord extends EmployeeBase {
  id: number;
  original_employee_id: number | null;
  destination_station: string;
  posting_order_date: string;
  relieving_date: string;
  posting_remarks: string;
  archived_at: string;
}

export interface StrengthRow {
  section_company: string;
  rank: string;
  rank_order: number;
  present_strength: number;
}

export interface SectionSubtotal {
  section_company: string;
  total: number;
}

export interface RankSubtotal {
  rank: string;
  rank_order: number;
  total: number;
}

export interface DashboardSummary {
  total_held_strength: number;
  physically_present_count: number;
  under_posting_out_count: number;
  pending_posted_in_count: number;
  pending_newly_joined_count: number;
  matrix_rows: StrengthRow[];
  section_subtotals: SectionSubtotal[];
  rank_subtotals: RankSubtotal[];
}

export interface PostingSummaryStats {
  total_posted_in: number;
  total_joined: number;
  remaining_to_join: number;
  delayed_to_join: number;
  total_posted_out_orders: number;
  total_relieved: number;
  awaiting_relief: number;
}

export interface RankItem {
  id: number;
  name: string;
  sort_order: number;
  is_default: number;
}

export interface SectionItem {
  id: number;
  name: string;
}

export interface ProvinceItem {
  id: number;
  name: string;
}

export interface UserAccount {
  id: number;
  username: string;
  full_name: string;
  role: string;
  created_at: string;
  updated_at: string;
}

export interface AppSettings {
  station_name: string;
  inactivity_lock_minutes: number;
  default_paper_size: 'A4';
  default_orientation: PaperOrientation;
  date_format: 'DD-MM-YYYY';
  theme: ThemeMode;
  auto_backup_enabled: boolean;
  auto_backup_interval_hours: number;
  backup_directory: string;
  last_auto_backup_at: string | null;
  employee_categories: string[];
}

export interface BackupLog {
  id: number;
  filename: string;
  file_path: string;
  backup_type: 'manual' | 'auto';
  size_bytes: number;
  created_at: string;
}

export type EmployeeFieldKey = keyof EmployeeBase;

export interface EmployeeFieldDef {
  key: EmployeeFieldKey;
  label: string;
  shortLabel: string;
  required?: boolean;
  isDate?: boolean;
  sensitive?: boolean;
  defaultExport?: boolean;
}

export const EMPLOYEE_FIELD_DEFINITIONS: EmployeeFieldDef[] = [
  { key: 'force_no', label: 'Force No.', shortLabel: 'Force No.', required: true, defaultExport: true },
  { key: 'rank', label: 'Rank', shortLabel: 'Rank', required: true, defaultExport: true },
  { key: 'name', label: 'Name', shortLabel: 'Name', required: true, defaultExport: true },
  { key: 'section_company', label: 'Section / Company', shortLabel: 'Section', required: true, defaultExport: true },
  { key: 'domicile', label: 'Domicile', shortLabel: 'Domicile', defaultExport: false },
  { key: 'province', label: 'Province', shortLabel: 'Province', defaultExport: true },
  { key: 'religion', label: 'Religion', shortLabel: 'Religion', defaultExport: false },
  { key: 'sect', label: 'Sect', shortLabel: 'Sect', defaultExport: false },
  { key: 'education', label: 'Education', shortLabel: 'Education', defaultExport: false },
  { key: 'present_status', label: 'Present', shortLabel: 'Present', defaultExport: true },
  { key: 'address', label: 'Address', shortLabel: 'Address', sensitive: true, defaultExport: false },
  { key: 'in_out_living', label: 'In / Out Living', shortLabel: 'Living', defaultExport: false },
  { key: 'dob', label: 'Date of Birth (D.O.B.)', shortLabel: 'D.O.B.', isDate: true, defaultExport: false },
  { key: 'current_age', label: 'Current Age', shortLabel: 'Age', defaultExport: false },
  { key: 'doj_asf', label: 'Date of Joining ASF (D.O.J. ASF)', shortLabel: 'D.O.J. ASF', isDate: true, defaultExport: true },
  { key: 'doj_iiap', label: 'Current Date of Joining IIAP', shortLabel: 'D.O.J. IIAP', isDate: true, defaultExport: true },
  { key: 'total_service', label: 'Total Service', shortLabel: 'Service', defaultExport: false },
  { key: 'mobile_number', label: 'Mobile Number', shortLabel: 'Mobile', sensitive: true, defaultExport: true },
  { key: 'emergency_number', label: 'Emergency Number', shortLabel: 'Emergency', sensitive: true, defaultExport: false },
  { key: 'cnic', label: 'CNIC', shortLabel: 'CNIC', sensitive: true, defaultExport: true },
  { key: 'marital_status', label: 'Marital / M.O. Status', shortLabel: 'M.O. Status', defaultExport: false },
  { key: 'remarks', label: 'Remarks', shortLabel: 'Remarks', defaultExport: false },
];

export const DEFAULT_RANKS: string[] = [
  'Director',
  'Addl. Director',
  'Deputy Director',
  'Assistant Director',
  'Inspector',
  'Sub Inspector',
  'Assistant Sub Inspector',
  'Sergeant',
  'Corporal',
  'Corporal Driver',
];

export const DEFAULT_SECTIONS: string[] = [
  'Operation',
  'TIPU Company',
  'Administration',
  'Security Wing',
  'Alpha Company',
  'Bravo Company',
  'Quick Response Force',
];

export const DEFAULT_PROVINCES: string[] = [
  'Punjab',
  'Sindh',
  'Khyber Pakhtunkhwa',
  'Balochistan',
  'Islamabad (ICT)',
  'Gilgit-Baltistan',
  'Azad Jammu & Kashmir',
];

export const PRESENT_STATUS_OPTIONS = [
  'Present',
  'On Leave',
  'Course / Training',
  'Temporary Duty (TDY)',
  'Hospital / Medical',
];

export const IN_OUT_LIVING_OPTIONS = [
  'In Living',
  'Out Living',
  'Barracks',
  'Family Quarters',
];

export const MARITAL_STATUS_OPTIONS = [
  'Married',
  'Unmarried',
  'Widowed',
  'Divorced',
];

export const EMPTY_EMPLOYEE_FORM: EmployeeBase = {
  force_no: '',
  rank: 'Corporal',
  name: '',
  section_company: 'Operation',
  domicile: '',
  province: 'Punjab',
  religion: 'Islam',
  sect: '',
  education: '',
  present_status: 'Present',
  address: '',
  in_out_living: 'In Living',
  dob: '',
  current_age: '',
  doj_asf: '',
  doj_iiap: '',
  total_service: '',
  mobile_number: '',
  emergency_number: '',
  cnic: '',
  marital_status: 'Married',
  remarks: '',
  photo_filename: '',
};

/**
 * Formats ISO YYYY-MM-DD (or timestamp) strictly to DD-MM-YYYY.
 */
export function formatDateDDMMYYYY(value?: string | null): string {
  if (!value) return '—';
  const trimmed = value.trim();
  if (!trimmed) return '—';
  // Already DD-MM-YYYY
  if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) return trimmed;
  // ISO YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`;
  }
  const d = new Date(trimmed);
  if (!Number.isNaN(d.getTime())) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  }
  return trimmed;
}

/**
 * Normalizes DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD, or Excel serial number to YYYY-MM-DD.
 */
export function normalizeDateToISO(input: unknown): string {
  if (input === null || input === undefined || input === '') return '';
  if (typeof input === 'number' && Number.isFinite(input)) {
    // Excel serial date (epoch 1899-12-30)
    const utcDays = Math.floor(input - 25569);
    const utcValue = utcDays * 86400 * 1000;
    const d = new Date(utcValue);
    if (!Number.isNaN(d.getTime())) {
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  const str = String(input).trim();
  if (!str) return '';
  // YYYY-MM-DD
  const iso = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const yyyy = parsed.getFullYear();
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const dd = String(parsed.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  return '';
}

export function calculateDurationFromISO(isoDate?: string | null): string {
  if (!isoDate) return '';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const start = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const now = new Date();
  if (Number.isNaN(start.getTime()) || start > now) return '';

  let years = now.getFullYear() - start.getFullYear();
  let months = now.getMonth() - start.getMonth();
  if (now.getDate() < start.getDate()) {
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return '';
  if (years === 0) return `${months}m`;
  if (months === 0) return `${years}y`;
  return `${years}y ${months}m`;
}

export function formatCNIC(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function isValidCNIC(cnic: string): boolean {
  if (!cnic || !cnic.trim()) return true; // optional unless enforced
  return /^\d{5}-\d{7}-\d{1}$/.test(cnic.trim());
}

export function formatMobileNumber(raw: string): string {
  const cleaned = raw.trim();
  if (cleaned.startsWith('+')) return cleaned;
  const digits = cleaned.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 4) return digits;
  return `${digits.slice(0, 4)}-${digits.slice(4)}`;
}

export function isValidPhone(phone: string): boolean {
  if (!phone || !phone.trim()) return true;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

// ---------------------------------------------------------------------------
// Daily Parade State IIAP Types & Seed Data
// ---------------------------------------------------------------------------
export interface ParadeAuthorizedRow {
  director: number;
  addl_director: number;
  deputy_director: number;
  assistant_director: number;
  inspector: number;
  sub_inspector: number;
  assistant_sub_inspector: number;
  sergeant: number;
  corporal: number;
  asi_sgt_c_drv: number;
  total_civilian: number;
}

export interface ParadeStateRow {
  id: string;
  director: number;
  addl_director: number;
  deputy_director: number;
  assistant_director: number;
  inspector: number;
  sub_inspector: number;
  assistant_sub_inspector: number;
  sergeant: number;
  corporal: number;
  asi_sgt_c_drv: number;
  total_civilian: number;
  el: number;
  cl: number;
  course: number;
  emergency: number;
  absent: number;
  m_leave: number;
  deserter: number;
  ri_garrison_arrest: number;
  attach_out: number;
  total_out_civilian: number;
  attach_in: number;
  officers_on_leave: string;
}

export interface ParadeStateSheet {
  id?: number;
  state_date: string;
  authorized: ParadeAuthorizedRow;
  rows: ParadeStateRow[];
  left_signatory: string;
  right_signatory: string;
  updated_at?: string;
}

export const PARADE_UNIFORM_KEYS: (keyof ParadeAuthorizedRow)[] = [
  'director',
  'addl_director',
  'deputy_director',
  'assistant_director',
  'inspector',
  'sub_inspector',
  'assistant_sub_inspector',
  'sergeant',
  'corporal',
  'asi_sgt_c_drv',
];

export const PARADE_OUT_KEYS: (keyof ParadeStateRow)[] = [
  'el',
  'cl',
  'course',
  'emergency',
  'absent',
  'm_leave',
  'deserter',
  'ri_garrison_arrest',
  'attach_out',
];

export const PARADE_COLUMN_LABELS: { key: string; label: string; group: 'uniform' | 'total_uniform' | 'civilian' | 'out' | 'total_out_uniform' | 'total_out_civilian' | 'attach_in' | 'total_present' | 'leave' }[] = [
  { key: 'director', label: 'Director', group: 'uniform' },
  { key: 'addl_director', label: 'Addl Director / Col', group: 'uniform' },
  { key: 'deputy_director', label: 'Deputy Director', group: 'uniform' },
  { key: 'assistant_director', label: 'Assistant Director', group: 'uniform' },
  { key: 'inspector', label: 'Inspector', group: 'uniform' },
  { key: 'sub_inspector', label: 'Sub Inspector', group: 'uniform' },
  { key: 'assistant_sub_inspector', label: 'Assistant Sub Inspector', group: 'uniform' },
  { key: 'sergeant', label: 'Sergeant', group: 'uniform' },
  { key: 'corporal', label: 'Corporal', group: 'uniform' },
  { key: 'asi_sgt_c_drv', label: 'ASI/SGT/C/Drv', group: 'uniform' },
  { key: 'total_uniform', label: 'Total Uniform', group: 'total_uniform' },
  { key: 'total_civilian', label: 'Total Civilian', group: 'civilian' },
  { key: 'el', label: 'E/L', group: 'out' },
  { key: 'cl', label: 'C/L', group: 'out' },
  { key: 'course', label: 'Course', group: 'out' },
  { key: 'emergency', label: 'Emergency', group: 'out' },
  { key: 'absent', label: 'Absent', group: 'out' },
  { key: 'm_leave', label: 'M/Leave', group: 'out' },
  { key: 'deserter', label: 'Deserter', group: 'out' },
  { key: 'ri_garrison_arrest', label: 'R.I / Garrison Arrest', group: 'out' },
  { key: 'attach_out', label: 'Attach Out', group: 'out' },
  { key: 'total_out_uniform', label: 'Total Out (Uniform)', group: 'total_out_uniform' },
  { key: 'total_out_civilian', label: 'Total Out (Civilian)', group: 'total_out_civilian' },
  { key: 'attach_in', label: 'Attach In', group: 'attach_in' },
  { key: 'total_present', label: 'Total Present', group: 'total_present' },
  { key: 'officers_on_leave', label: 'Officers On Leave', group: 'leave' },
];

export function computeParadeAuthorizedUniformTotal(auth: ParadeAuthorizedRow): number {
  return PARADE_UNIFORM_KEYS.reduce((sum, k) => sum + (Number(auth[k]) || 0), 0);
}

export function computeParadeRowTotals(row: ParadeStateRow) {
  const totalUniform = PARADE_UNIFORM_KEYS.reduce((sum, k) => sum + (Number(row[k]) || 0), 0);
  const totalOutUniform = PARADE_OUT_KEYS.reduce((sum, k) => sum + (Number(row[k]) || 0), 0);
  const totalCivilian = Number(row.total_civilian) || 0;
  const totalOutCivilian = Number(row.total_out_civilian) || 0;
  const attachIn = Number(row.attach_in) || 0;
  const totalPresent = totalUniform + totalCivilian - totalOutUniform - totalOutCivilian + attachIn;
  return { totalUniform, totalOutUniform, totalPresent };
}

export function createEmptyParadeRow(id?: string): ParadeStateRow {
  return {
    id: id || `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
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
    total_out_civilian: 0,
    attach_in: 0,
    officers_on_leave: '',
  };
}

export const DEFAULT_PARADE_AUTHORIZED: ParadeAuthorizedRow = {
  director: 2,
  addl_director: 4,
  deputy_director: 20,
  assistant_director: 98,
  inspector: 204,
  sub_inspector: 596,
  assistant_sub_inspector: 859,
  sergeant: 634,
  corporal: 1707,
  asi_sgt_c_drv: 70,
  total_civilian: 208,
};

function makeSeedRow(
  idx: number,
  vals: [
    number, number, number, number, number, number, number, number, number, number,
    number,
    number, number, number, number, number, number, number, number, number,
    number, number,
    string?
  ]
): ParadeStateRow {
  return {
    id: `seed-${idx + 1}`,
    director: vals[0],
    addl_director: vals[1],
    deputy_director: vals[2],
    assistant_director: vals[3],
    inspector: vals[4],
    sub_inspector: vals[5],
    assistant_sub_inspector: vals[6],
    sergeant: vals[7],
    corporal: vals[8],
    asi_sgt_c_drv: vals[9],
    total_civilian: vals[10],
    el: vals[11],
    cl: vals[12],
    course: vals[13],
    emergency: vals[14],
    absent: vals[15],
    m_leave: vals[16],
    deserter: vals[17],
    ri_garrison_arrest: vals[18],
    attach_out: vals[19],
    total_out_civilian: vals[20],
    attach_in: vals[21],
    officers_on_leave: vals[22] || '',
  };
}

export const DEFAULT_PARADE_ROWS: ParadeStateRow[] = [
  makeSeedRow(0, [0, 0, 1, 4, 6, 20, 40, 9, 125, 0, 0, 11, 15, 2, 0, 2, 1, 0, 2, 7, 0, 10, 'AD Shamaheer\n24-10-26 to 12-11-26']),
  makeSeedRow(1, [0, 0, 1, 5, 6, 16, 42, 17, 120, 0, 0, 15, 14, 4, 0, 3, 4, 0, 0, 11, 0, 0]),
  makeSeedRow(2, [0, 0, 1, 4, 4, 10, 38, 11, 136, 0, 0, 13, 16, 2, 0, 5, 1, 1, 2, 8, 0, 0, 'AD M.Safdar\n10-10-26 to 18-11-26']),
  makeSeedRow(3, [0, 0, 1, 4, 7, 17, 37, 14, 127, 0, 0, 12, 3, 1, 0, 0, 3, 0, 0, 2, 0, 0]),
  makeSeedRow(4, [0, 0, 1, 5, 7, 15, 41, 21, 115, 0, 0, 13, 11, 4, 0, 2, 2, 0, 1, 9, 0, 10, 'AD Munir Ahmed\n03-11-26 to 27-11-26']),
  makeSeedRow(5, [0, 0, 1, 4, 7, 16, 37, 16, 125, 0, 0, 12, 12, 5, 0, 4, 0, 0, 0, 10, 0, 10, 'AD Yasir\n30-10-26 to 19-11-26']),
  makeSeedRow(6, [0, 0, 0, 0, 3, 33, 55, 50, 45, 0, 0, 14, 3, 2, 0, 0, 1, 0, 0, 2, 0, 0]),
  makeSeedRow(7, [0, 0, 0, 1, 3, 12, 46, 39, 94, 13, 1, 10, 12, 2, 0, 3, 5, 0, 1, 4, 0, 0]),
  makeSeedRow(8, [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeSeedRow(9, [0, 0, 1, 9, 20, 35, 59, 55, 201, 0, 6, 11, 16, 5, 0, 1, 7, 0, 0, 14, 2, 0]),
  makeSeedRow(10, [0, 0, 0, 1, 2, 5, 21, 9, 21, 0, 1, 7, 4, 1, 0, 0, 1, 0, 0, 1, 0, 0]),
  makeSeedRow(11, [0, 0, 0, 0, 2, 6, 9, 14, 61, 0, 0, 7, 4, 4, 0, 0, 1, 0, 1, 2, 0, 4]),
  makeSeedRow(12, [0, 0, 0, 0, 0, 2, 2, 2, 10, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeSeedRow(13, [0, 0, 1, 0, 2, 10, 5, 1, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 2]),
  makeSeedRow(14, [0, 0, 0, 0, 1, 5, 13, 0, 12, 0, 0, 3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]),
  makeSeedRow(15, [0, 0, 0, 0, 9, 8, 4, 5, 0, 0, 0, 2, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0]),
  makeSeedRow(16, [0, 0, 0, 1, 1, 0, 7, 2, 7, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeSeedRow(17, [1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3]),
  makeSeedRow(18, [0, 0, 1, 0, 0, 2, 4, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeSeedRow(19, [0, 1, 1, 2, 2, 2, 3, 0, 4, 0, 4, 2, 2, 0, 0, 0, 0, 0, 0, 0, 1, 1]),
  makeSeedRow(20, [0, 1, 1, 1, 3, 2, 3, 2, 5, 0, 19, 0, 0, 1, 0, 0, 0, 0, 0, 0, 4, 7]),
  makeSeedRow(21, [0, 0, 0, 1, 2, 0, 1, 0, 0, 0, 2, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeSeedRow(22, [0, 0, 0, 1, 0, 4, 2, 1, 0, 0, 5, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0]),
  makeSeedRow(23, [0, 0, 0, 1, 1, 3, 5, 3, 4, 0, 3, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeSeedRow(24, [0, 0, 0, 1, 0, 1, 2, 0, 4, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeSeedRow(25, [0, 0, 0, 1, 0, 5, 3, 1, 2, 0, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeSeedRow(26, [0, 0, 0, 0, 1, 3, 3, 4, 10, 0, 0, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeSeedRow(27, [0, 0, 1, 0, 0, 9, 3, 3, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  makeSeedRow(28, [0, 0, 0, 1, 2, 1, 8, 3, 9, 0, 34, 2, 1, 1, 0, 2, 0, 0, 0, 0, 5, 0]),
  makeSeedRow(29, [0, 0, 0, 1, 1, 2, 7, 7, 5, 25, 26, 3, 2, 1, 0, 1, 0, 0, 0, 4, 7, 2]),
  makeSeedRow(30, [0, 0, 0, 0, 0, 2, 2, 3, 6, 0, 1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeSeedRow(31, [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  makeSeedRow(32, [0, 0, 0, 2, 1, 10, 17, 18, 54, 0, 20, 7, 7, 0, 0, 2, 3, 0, 0, 35, 6, 1]),
  makeSeedRow(33, [0, 0, 0, 1, 1, 2, 2, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 4]),
];

export const DEFAULT_PARADE_STATE_DATE = '10-11-26';

