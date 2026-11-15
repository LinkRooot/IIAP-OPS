import { FormEvent, useEffect, useState } from 'react';
import {
  KeyRound,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
  Shield,
  Users,
  Edit3,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  AppSettings,
  ProvinceItem,
  RankItem,
  SectionItem,
  ThemeMode,
  UserAccount,
} from '../types/personnel';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface SettingsViewProps {
  currentUser: UserAccount;
  settings: AppSettings;
  ranks: RankItem[];
  sections: SectionItem[];
  provinces: ProvinceItem[];
  onRefreshAll: () => Promise<void>;
  onUserUpdated: (u: UserAccount) => void;
  onThemeChange: (t: ThemeMode) => void;
}

export function SettingsView({
  currentUser,
  settings,
  ranks,
  sections,
  provinces,
  onRefreshAll,
  onUserUpdated,
  onThemeChange,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<'security' | 'lists' | 'preferences' | 'about'>('security');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Credentials form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(currentUser.username);
  const [fullName, setFullName] = useState(currentUser.full_name);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);

  // Local users list
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [addUserForm, setAddUserForm] = useState({ username: '', password: '', full_name: '', role: 'Operator' });
  const [deletingUser, setDeletingUser] = useState<UserAccount | null>(null);

  // Reference lists inputs
  const [newRank, setNewRank] = useState('');
  const [editingRank, setEditingRank] = useState<RankItem | null>(null);
  const [newSection, setNewSection] = useState('');
  const [newProvince, setNewProvince] = useState('');
  const [newCategory, setNewCategory] = useState('');

  // Preferences form
  const [prefForm, setPrefForm] = useState<AppSettings>(settings);

  useEffect(() => {
    setPrefForm(settings);
  }, [settings]);

  useEffect(() => {
    api.getUsers().then(setUsers).catch(() => {});
  }, []);

  const notify = (msg: string) => {
    setErrorMsg('');
    setStatusMsg(msg);
  };

  const fail = (msg: string) => {
    setStatusMsg('');
    setErrorMsg(msg);
  };

  const handleUpdateCredentials = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentPassword) return fail('Enter your current password to verify changes.');
    if (newPassword && newPassword !== confirmPassword) return fail('New password and confirmation do not match.');
    try {
      setSavingCreds(true);
      const res = await api.updateCredentials({
        currentPassword,
        newUsername: newUsername.trim(),
        newPassword: newPassword || undefined,
        fullName: fullName.trim(),
      });
      onUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify('Username and/or password updated securely using Argon2id.');
      const uList = await api.getUsers();
      setUsers(uList);
    } catch (err: any) {
      fail(err?.message || 'Failed to update credentials.');
    } finally {
      setSavingCreds(false);
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.createUser(addUserForm);
      setAddUserForm({ username: '', password: '', full_name: '', role: 'Operator' });
      setUsers(await api.getUsers());
      notify('Local user account created.');
    } catch (err: any) {
      fail(err?.message || 'Could not create user.');
    }
  };

  const handleSavePreferences = async () => {
    try {
      await api.updateSettings(prefForm);
      onThemeChange(prefForm.theme);
      await onRefreshAll();
      notify('Application, backup, and A4 export preferences saved.');
    } catch (err: any) {
      fail(err?.message || 'Failed to save preferences.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Application Settings
        </h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Manage local user credentials, ranks, sections, provinces, A4 export defaults, and offline backup schedule.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 text-xs dark:border-slate-800 dark:bg-slate-900">
        {(
          [
            { id: 'security', label: 'Credentials & Local Accounts' },
            { id: 'lists', label: 'Ranks, Sections & Provinces' },
            { id: 'preferences', label: 'Theme, A4 & Auto-Backup' },
            { id: 'about', label: 'Application Information' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              setStatusMsg('');
              setErrorMsg('');
            }}
            className={`rounded-lg px-4 py-2 font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-blue-800 text-white dark:bg-blue-600'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Tab 1: Security & Accounts */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleUpdateCredentials}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <KeyRound className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Change Username & Password
              </h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Display Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Username
              </label>
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Current Password (Required) *
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  New Password (Optional)
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 5 characters"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingCreds}
              className="rounded-lg bg-blue-800 px-4 py-2 text-sm font-medium text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600"
            >
              {savingCreds ? 'Updating...' : 'Save Credential Changes'}
            </button>
          </form>

          {/* Local User Accounts */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <Users className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Local Station Accounts ({users.length})
              </h2>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {u.full_name} <span className="font-mono text-xs text-slate-500">({u.username})</span>
                    </div>
                    <div className="text-xs text-slate-500">{u.role}</div>
                  </div>
                  {u.id !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => setDeletingUser(u)}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-slate-800"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Add Local User Account</div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Username"
                  value={addUserForm.username}
                  onChange={(e) => setAddUserForm({ ...addUserForm, username: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="password"
                  placeholder="Password"
                  value={addUserForm.password}
                  onChange={(e) => setAddUserForm({ ...addUserForm, password: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder="Full Name"
                  value={addUserForm.full_name}
                  onChange={(e) => setAddUserForm({ ...addUserForm, full_name: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <select
                  value={addUserForm.role}
                  onChange={(e) => setAddUserForm({ ...addUserForm, role: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="Operator">Operator</option>
                  <option value="Administrator">Administrator</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Account
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Tab 2: Reference Lists */}
      {activeTab === 'lists' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Ranks */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Manage Ranks ({ranks.length})
            </h2>
            <div className="mb-3 flex gap-2">
              <input
                type="text"
                value={newRank}
                onChange={(e) => setNewRank(e.target.value)}
                placeholder="Add new rank..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newRank.trim()) return;
                  try {
                    await api.createRank(newRank.trim());
                    setNewRank('');
                    await onRefreshAll();
                    notify('Rank added.');
                  } catch (err: any) {
                    fail(err?.message || 'Could not add rank.');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-900 dark:bg-blue-600"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>

            <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-slate-800">
              {ranks.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-2">
                  {editingRank?.id === r.id ? (
                    <div className="flex flex-1 items-center gap-2 pr-2">
                      <input
                        type="text"
                        value={editingRank.name}
                        onChange={(e) => setEditingRank({ ...editingRank, name: e.target.value })}
                        className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                      <input
                        type="number"
                        value={editingRank.sort_order}
                        onChange={(e) => setEditingRank({ ...editingRank, sort_order: Number(e.target.value) })}
                        className="w-16 rounded border border-slate-300 px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                        title="Display order"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateRank(editingRank.id, editingRank.name, editingRank.sort_order);
                          setEditingRank(null);
                          await onRefreshAll();
                          notify('Rank updated.');
                        }}
                        className="rounded bg-blue-700 px-2 py-1 text-xs text-white"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="text-slate-800 dark:text-slate-200">
                        <span className="mr-2 font-mono text-xs text-slate-400">#{r.sort_order}</span>
                        {r.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingRank(r)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteRank(r.id);
                            await onRefreshAll();
                            notify('Rank removed.');
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-slate-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Sections / Companies */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Manage Sections / Companies ({sections.length})
            </h2>
            <div className="mb-3 flex gap-2">
              <input
                type="text"
                value={newSection}
                onChange={(e) => setNewSection(e.target.value)}
                placeholder="Add section or company..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newSection.trim()) return;
                  try {
                    await api.createSection(newSection.trim());
                    setNewSection('');
                    await onRefreshAll();
                    notify('Section added.');
                  } catch (err: any) {
                    fail(err?.message || 'Could not add section.');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-900 dark:bg-blue-600"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-slate-800">
              {sections.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2">
                  <span className="text-slate-800 dark:text-slate-200">{s.name}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteSection(s.id);
                      await onRefreshAll();
                      notify('Section removed.');
                    }}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Provinces */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Manage Provinces ({provinces.length})
            </h2>
            <div className="mb-3 flex gap-2">
              <input
                type="text"
                value={newProvince}
                onChange={(e) => setNewProvince(e.target.value)}
                placeholder="Add province / region..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newProvince.trim()) return;
                  try {
                    await api.createProvince(newProvince.trim());
                    setNewProvince('');
                    await onRefreshAll();
                    notify('Province added.');
                  } catch (err: any) {
                    fail(err?.message || 'Could not add province.');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-900 dark:bg-blue-600"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-slate-800">
              {provinces.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2">
                  <span className="text-slate-800 dark:text-slate-200">{p.name}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteProvince(p.id);
                      await onRefreshAll();
                      notify('Province removed.');
                    }}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Employee Categories */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Manage Employee Categories
            </h2>
            <div className="mb-3 flex gap-2">
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Add category..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newCategory.trim()) return;
                  const updated = [...prefForm.employee_categories, newCategory.trim()];
                  await api.updateSettings({ employee_categories: updated });
                  setNewCategory('');
                  await onRefreshAll();
                  notify('Category added.');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-900 dark:bg-blue-600"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {prefForm.employee_categories.map((cat) => (
                <div key={cat} className="flex items-center justify-between py-2">
                  <span className="text-slate-800 dark:text-slate-200">{cat}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const updated = prefForm.employee_categories.filter((c) => c !== cat);
                      await api.updateSettings({ employee_categories: updated });
                      await onRefreshAll();
                      notify('Category removed.');
                    }}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Preferences */}
      {activeTab === 'preferences' && (
        <div className="max-w-3xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Station Name</label>
              <input
                type="text"
                value={prefForm.station_name}
                onChange={(e) => setPrefForm({ ...prefForm, station_name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Auto-Lock Inactivity Timeout
              </label>
              <select
                value={prefForm.inactivity_lock_minutes}
                onChange={(e) => setPrefForm({ ...prefForm, inactivity_lock_minutes: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value={0}>Disabled (Manual Lock Only)</option>
                <option value={5}>5 Minutes</option>
                <option value={10}>10 Minutes</option>
                <option value={15}>15 Minutes (Recommended)</option>
                <option value={30}>30 Minutes</option>
                <option value={60}>60 Minutes</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Interface Theme
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPrefForm({ ...prefForm, theme: 'light' })}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                    prefForm.theme === 'light'
                      ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                      : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Sun className="h-4 w-4" />
                  Light (Default)
                </button>
                <button
                  type="button"
                  onClick={() => setPrefForm({ ...prefForm, theme: 'dark' })}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                    prefForm.theme === 'dark'
                      ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                      : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Moon className="h-4 w-4" />
                  Dark Mode
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Default A4 Orientation
              </label>
              <select
                value={prefForm.default_orientation}
                onChange={(e) =>
                  setPrefForm({
                    ...prefForm,
                    default_orientation: e.target.value === 'landscape' ? 'landscape' : 'portrait',
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="portrait">A4 Portrait</option>
                <option value="landscape">A4 Landscape</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Date Format</label>
              <input
                type="text"
                readOnly
                value="DD-MM-YYYY"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Automatic Scheduled Backup
              </label>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={prefForm.auto_backup_enabled}
                    onChange={(e) => setPrefForm({ ...prefForm, auto_backup_enabled: e.target.checked })}
                  />
                  <span>Enabled</span>
                </label>
                <select
                  disabled={!prefForm.auto_backup_enabled}
                  value={prefForm.auto_backup_interval_hours}
                  onChange={(e) => setPrefForm({ ...prefForm, auto_backup_interval_hours: Number(e.target.value) })}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value={6}>Every 6 Hours</option>
                  <option value={12}>Every 12 Hours</option>
                  <option value={24}>Every 24 Hours</option>
                  <option value={72}>Every 3 Days</option>
                </select>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Local Backup Folder Path
              </label>
              <input
                type="text"
                value={prefForm.backup_directory}
                onChange={(e) => setPrefForm({ ...prefForm, backup_directory: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={handleSavePreferences}
              className="rounded-lg bg-blue-800 px-5 py-2 text-sm font-medium text-white hover:bg-blue-900 dark:bg-blue-600"
            >
              Save Preferences
            </button>
          </div>
        </div>
      )}

      {/* Tab 4: Application Information */}
      {activeTab === 'about' && (
        <div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-800 text-white dark:bg-blue-700">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                IIAP Personnel Data Entry & Strength Management System
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Offline Station Records Architecture
              </p>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2 dark:border-slate-800">
            <div>
              <dt className="text-slate-500">Storage Engine</dt>
              <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                Local SQLite (WAL Mode, ACID Transactions)
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Credential Security</dt>
              <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">Argon2id Password Hashing</dd>
            </div>
            <div>
              <dt className="text-slate-500">PII Encryption</dt>
              <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                AES-256-GCM Authenticated Encryption
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Paper & Date Standards</dt>
              <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                A4 Default · DD-MM-YYYY
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Supported Exports</dt>
              <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                Excel (.xlsx), PDF (.pdf), Word (.docx)
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Network Requirement</dt>
              <dd className="mt-0.5 font-mono font-medium text-emerald-700 dark:text-emerald-400">
                100% Offline Local Operation
              </dd>
            </div>
          </dl>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingUser)}
        title="Remove Local Account"
        message={
          deletingUser
            ? `Remove local operator account "${deletingUser.username}" (${deletingUser.full_name})?`
            : ''
        }
        confirmLabel="Remove Account"
        onConfirm={async () => {
          if (deletingUser) {
            await api.deleteUser(deletingUser.id);
            setDeletingUser(null);
            setUsers(await api.getUsers());
            notify('Local account removed.');
          }
        }}
        onCancel={() => setDeletingUser(null)}
      />
    </div>
  );
}
