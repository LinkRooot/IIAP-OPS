import {
  AppSettings,
  BackupLog,
  DashboardSummary,
  Employee,
  EmployeeBase,
  NewlyJoinedStaff,
  ParadeStateSheet,
  PostedInRecord,
  PostedOutHistoryRecord,
  PostedOutOrder,
  PostingSummaryStats,
  ProvinceItem,
  RankItem,
  SectionItem,
  UserAccount,
} from '../types/personnel';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      ...(options?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore json parse
    }
    throw new Error(msg);
  }

  return res.json() as Promise<T>;
}

async function downloadFile(url: string, options?: RequestInit, fallbackName = 'download') {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      ...(options?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options?.headers || {}),
    },
    ...options,
  });
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackName;
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(blobUrl);
}

export const api = {
  // Auth
  me: () => request<{ user: UserAccount; settings: AppSettings }>('/api/auth/me'),
  login: (username: string, password: string) =>
    request<{ user: UserAccount; settings: AppSettings }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  unlock: (password: string) =>
    request<{ unlocked: boolean }>('/api/auth/unlock', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  logout: () => request<{ success: boolean }>('/api/auth/logout', { method: 'POST' }),
  updateCredentials: (payload: {
    currentPassword: string;
    newUsername?: string;
    newPassword?: string;
    fullName?: string;
  }) =>
    request<{ user: UserAccount }>('/api/auth/credentials', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getUsers: () => request<UserAccount[]>('/api/auth/users'),
  createUser: (payload: { username: string; password: string; full_name: string; role: string }) =>
    request<UserAccount>('/api/auth/users', { method: 'POST', body: JSON.stringify(payload) }),
  deleteUser: (id: number) => request<{ success: boolean }>(`/api/auth/users/${id}`, { method: 'DELETE' }),

  // Settings & Reference Lists
  getSettingsData: () =>
    request<{
      settings: AppSettings;
      ranks: RankItem[];
      sections: SectionItem[];
      provinces: ProvinceItem[];
    }>('/api/settings'),
  updateSettings: (payload: Partial<AppSettings>) =>
    request<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),

  createRank: (name: string, sort_order?: number) =>
    request<RankItem>('/api/settings/ranks', { method: 'POST', body: JSON.stringify({ name, sort_order }) }),
  updateRank: (id: number, name: string, sort_order?: number) =>
    request<RankItem>(`/api/settings/ranks/${id}`, { method: 'PUT', body: JSON.stringify({ name, sort_order }) }),
  deleteRank: (id: number) => request<{ success: boolean }>(`/api/settings/ranks/${id}`, { method: 'DELETE' }),

  createSection: (name: string) =>
    request<SectionItem>('/api/settings/sections', { method: 'POST', body: JSON.stringify({ name }) }),
  updateSection: (id: number, name: string) =>
    request<SectionItem>(`/api/settings/sections/${id}`, { method: 'PUT', body: JSON.stringify({ name }) }),
  deleteSection: (id: number) => request<{ success: boolean }>(`/api/settings/sections/${id}`, { method: 'DELETE' }),

  createProvince: (name: string) =>
    request<ProvinceItem>('/api/settings/provinces', { method: 'POST', body: JSON.stringify({ name }) }),
  updateProvince: (id: number, name: string) =>
    request<ProvinceItem>(`/api/settings/provinces/${id}`, { method: 'PUT', body: JSON.stringify({ name }) }),
  deleteProvince: (id: number) => request<{ success: boolean }>(`/api/settings/provinces/${id}`, { method: 'DELETE' }),

  // Dashboard
  getDashboard: (params?: { section_company?: string; rank?: string; present_only?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.section_company) qs.set('section_company', params.section_company);
    if (params?.rank) qs.set('rank', params.rank);
    if (params?.present_only) qs.set('present_only', 'true');
    const q = qs.toString();
    return request<DashboardSummary>(`/api/dashboard${q ? `?${q}` : ''}`);
  },

  // Employees
  getEmployees: () => request<Employee[]>('/api/employees'),
  createEmployee: (data: EmployeeBase) =>
    request<Employee>('/api/employees', { method: 'POST', body: JSON.stringify(data) }),
  updateEmployee: (id: number, data: EmployeeBase) =>
    request<Employee>(`/api/employees/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteEmployee: (id: number) => request<{ success: boolean }>(`/api/employees/${id}`, { method: 'DELETE' }),
  postOutEmployee: (
    id: number,
    payload: {
      destination_station: string;
      posting_order_date: string;
      relieving_date: string;
      posting_remarks: string;
    }
  ) =>
    request<{ success: boolean }>(`/api/employees/${id}/post-out`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Newly Joined
  getNewlyJoined: (includeTransferred = false) =>
    request<NewlyJoinedStaff[]>(`/api/newly-joined?include_transferred=${includeTransferred}`),
  createNewlyJoined: (data: EmployeeBase & { is_draft: boolean }) =>
    request<NewlyJoinedStaff>('/api/newly-joined', { method: 'POST', body: JSON.stringify(data) }),
  updateNewlyJoined: (id: number, data: EmployeeBase & { is_draft: boolean }) =>
    request<NewlyJoinedStaff>(`/api/newly-joined/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteNewlyJoined: (id: number) => request<{ success: boolean }>(`/api/newly-joined/${id}`, { method: 'DELETE' }),
  transferNewlyJoined: (id: number) =>
    request<{ success: boolean; transfer_date: string }>(`/api/newly-joined/${id}/transfer`, { method: 'POST' }),

  // Postings
  getPostingSummary: () => request<PostingSummaryStats>('/api/postings/summary'),
  getPostedIn: () => request<PostedInRecord[]>('/api/postings/in'),
  createPostedIn: (data: Partial<PostedInRecord>) =>
    request<PostedInRecord>('/api/postings/in', { method: 'POST', body: JSON.stringify(data) }),
  updatePostedIn: (id: number, data: Partial<PostedInRecord>) =>
    request<PostedInRecord>(`/api/postings/in/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deletePostedIn: (id: number) => request<{ success: boolean }>(`/api/postings/in/${id}`, { method: 'DELETE' }),
  markPostedInJoined: (id: number, data: EmployeeBase & { joining_date?: string }) =>
    request<{ success: boolean; joining_date: string }>(`/api/postings/in/${id}/mark-joined`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getPostedOutOrders: () => request<PostedOutOrder[]>('/api/postings/out'),
  createPostedOutOrder: (data: {
    employee_id: number;
    posted_to: string;
    posting_order_date: string;
    reason_remarks: string;
  }) => request<PostedOutOrder>('/api/postings/out', { method: 'POST', body: JSON.stringify(data) }),
  updatePostedOutOrder: (id: number, data: Partial<PostedOutOrder>) =>
    request<PostedOutOrder>(`/api/postings/out/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deletePostedOutOrder: (id: number) => request<{ success: boolean }>(`/api/postings/out/${id}`, { method: 'DELETE' }),
  relievePostedOutOrder: (id: number, data?: { relieving_date?: string; reason_remarks?: string }) =>
    request<{ success: boolean; relieving_date: string }>(`/api/postings/out/${id}/relieve`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),

  getPostedOutHistory: () => request<PostedOutHistoryRecord[]>('/api/posted-out-history'),

  // Import
  downloadImportTemplate: () => downloadFile('/api/import/template', { method: 'GET' }, 'IIAP_Employee_Import_Template.xlsx'),
  previewImportFile: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{
      filename: string;
      sheetName: string;
      headers: string[];
      suggestedMapping: Record<string, string>;
      rows: Record<string, any>[];
      totalRows: number;
    }>('/api/import/preview', { method: 'POST', body: fd });
  },
  validateImport: (rows: Record<string, any>[], mapping: Record<string, string>) =>
    request<{
      validated: {
        rowIndex: number;
        data: EmployeeBase;
        errors: string[];
        warnings: string[];
        duplicateInDb: { table: string; name: string } | null;
        duplicateInFile: boolean;
      }[];
      summary: { total: number; validNew: number; duplicatesInDb: number; invalid: number };
    }>('/api/import/validate', { method: 'POST', body: JSON.stringify({ rows, mapping }) }),
  commitImport: (payload: {
    rows: Record<string, any>[];
    mapping: Record<string, string>;
    duplicateResolutions: Record<number, 'skip' | 'update'>;
    defaultAction: 'skip' | 'update';
  }) =>
    request<{
      inserted: number;
      updated: number;
      skipped: number;
      failed: number;
      failures: { rowIndex: number; force_no: string; reason: string }[];
    }>('/api/import/commit', { method: 'POST', body: JSON.stringify(payload) }),

  // Export
  previewExportData: (payload: Record<string, any>) =>
    request<{
      title: string;
      subtitle: string;
      generatedAt: string;
      columns: { key: string; label: string; align?: string }[];
      rows: Record<string, string>[];
    }>('/api/export/preview-data', { method: 'POST', body: JSON.stringify(payload) }),
  downloadExport: (payload: Record<string, any>, fallbackName = 'IIAP_Report') =>
    downloadFile('/api/export/generate', { method: 'POST', body: JSON.stringify(payload) }, fallbackName),

  // Backup
  getBackups: () =>
    request<{
      backup_directory: string;
      logs: (BackupLog & { exists_on_disk: boolean })[];
    }>('/api/backup/logs'),
  createBackup: () =>
    request<{ id: number; filename: string; file_path: string; size_bytes: number }>('/api/backup/create', {
      method: 'POST',
    }),
  downloadLiveBackup: () => downloadFile('/api/backup/download-live', { method: 'GET' }, 'IIAP_Database_Backup.db'),
  downloadBackupById: (id: number, filename: string) =>
    downloadFile(`/api/backup/download/${id}`, { method: 'GET' }, filename),
  restoreBackupById: (id: number) =>
    request<{ success: boolean; restored_from: string }>(`/api/backup/restore/${id}`, { method: 'POST' }),
  restoreBackupUpload: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{ success: boolean; restored_from: string }>('/api/backup/restore-upload', {
      method: 'POST',
      body: fd,
    });
  },

  // Employee Photos
  uploadEmployeePhoto: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{ filename: string }>('/api/photos', { method: 'POST', body: fd });
  },
  getPhotoUrl: (filename?: string | null) =>
    filename ? `/api/photos/${encodeURIComponent(filename)}` : '',

  // Parade State
  getParadeStateDates: () =>
    request<{ id: number; state_date: string; updated_at: string }[]>('/api/parade-state/dates'),
  getParadeState: (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return request<{ sheet: ParadeStateSheet; exists: boolean }>(`/api/parade-state${qs}`);
  },
  saveParadeState: (sheet: ParadeStateSheet) =>
    request<{ sheet: ParadeStateSheet; exists: boolean }>('/api/parade-state', {
      method: 'PUT',
      body: JSON.stringify(sheet),
    }),
  resetParadeState: (stateDate?: string) =>
    request<{ sheet: ParadeStateSheet; exists: boolean }>('/api/parade-state/reset', {
      method: 'POST',
      body: JSON.stringify({ state_date: stateDate }),
    }),
  deleteParadeState: (stateDate: string) =>
    request<{ success: boolean }>(`/api/parade-state?date=${encodeURIComponent(stateDate)}`, {
      method: 'DELETE',
    }),
  exportParadeState: (sheet: ParadeStateSheet, format: 'xlsx' | 'pdf') =>
    downloadFile(
      '/api/parade-state/export',
      { method: 'POST', body: JSON.stringify({ ...sheet, format }) },
      `Daily_Parade_State_IIAP_${sheet.state_date}.${format}`
    ),
};
