import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  UserPlus,
  ArrowLeftRight,
  Archive,
  FileSpreadsheet,
  FileOutput,
  DatabaseBackup,
  Settings,
  LogOut,
  ShieldCheck,
  Lock,
  Sun,
  Moon,
  Menu,
  X,
  ClipboardList,
} from 'lucide-react';
import { api } from './lib/api';
import {
  AppSettings,
  ProvinceItem,
  RankItem,
  SectionItem,
  ThemeMode,
  UserAccount,
} from './types/personnel';
import { LoginView } from './components/LoginView';
import { LockScreenModal } from './components/LockScreenModal';
import { DashboardView } from './views/DashboardView';
import { EmployeesView } from './views/EmployeesView';
import { NewlyJoinedView } from './views/NewlyJoinedView';
import { NewPostingListView } from './views/NewPostingListView';
import { PostedOutHistoryView } from './views/PostedOutHistoryView';
import { ImportExcelView } from './views/ImportExcelView';
import { ExportReportsView } from './views/ExportReportsView';
import { BackupRestoreView } from './views/BackupRestoreView';
import { SettingsView } from './views/SettingsView';
import { ParadeStateView } from './views/ParadeStateView';

type NavKey =
  | 'dashboard'
  | 'parade_state'
  | 'employees'
  | 'newly_joined'
  | 'postings'
  | 'posted_out_history'
  | 'import'
  | 'export'
  | 'backup'
  | 'settings';

const NAV_ITEMS: { key: NavKey; label: string; icon: any }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'parade_state', label: 'Parade State', icon: ClipboardList },
  { key: 'employees', label: 'Main Employee Database', icon: Users },
  { key: 'newly_joined', label: 'Newly Joined Staff', icon: UserPlus },
  { key: 'postings', label: 'New Posting List', icon: ArrowLeftRight },
  { key: 'posted_out_history', label: 'Posted Out History', icon: Archive },
  { key: 'import', label: 'Import Excel', icon: FileSpreadsheet },
  { key: 'export', label: 'Export & Reports', icon: FileOutput },
  { key: 'backup', label: 'Backup & Restore', icon: DatabaseBackup },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [locked, setLocked] = useState(false);

  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>({
    station_name: 'IIAP Station',
    inactivity_lock_minutes: 15,
    default_paper_size: 'A4',
    default_orientation: 'portrait',
    date_format: 'DD-MM-YYYY',
    theme: 'light',
    auto_backup_enabled: true,
    auto_backup_interval_hours: 24,
    backup_directory: './backups',
    last_auto_backup_at: null,
    employee_categories: ['Uniformed Staff', 'Ministerial / Civil', 'Drivers / Technical'],
  });
  const [ranks, setRanks] = useState<RankItem[]>([]);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [provinces, setProvinces] = useState<ProvinceItem[]>([]);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const applyThemeClass = useCallback((theme: ThemeMode) => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, []);

  const loadReferenceData = useCallback(async () => {
    const data = await api.getSettingsData();
    setSettings(data.settings);
    setRanks(data.ranks);
    setSections(data.sections);
    setProvinces(data.provinces);
    applyThemeClass(data.settings.theme);
  }, [applyThemeClass]);

  useEffect(() => {
    api
      .me()
      .then(async (res) => {
        setUser(res.user);
        setSettings(res.settings);
        applyThemeClass(res.settings.theme);
        await loadReferenceData();
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => setAuthChecked(true));
  }, [applyThemeClass, loadReferenceData]);

  // Inactivity Auto-Lock Timer
  const timerRef = useRef<number | null>(null);
  const resetInactivityTimer = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (!user || locked) return;
    const mins = settings.inactivity_lock_minutes;
    if (!mins || mins <= 0) return;
    timerRef.current = window.setTimeout(() => {
      setLocked(true);
    }, mins * 60 * 1000);
  }, [user, locked, settings.inactivity_lock_minutes]);

  useEffect(() => {
    if (!user || locked) return;
    resetInactivityTimer();
    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    const handler = () => resetInactivityTimer();
    events.forEach((ev) => window.addEventListener(ev, handler, { passive: true }));
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, handler));
    };
  }, [user, locked, resetInactivityTimer]);

  const handleLogin = async (username: string, password: string) => {
    const res = await api.login(username, password);
    setUser(res.user);
    setSettings(res.settings);
    applyThemeClass(res.settings.theme);
    await loadReferenceData();
    setLocked(false);
    setActiveNav('dashboard');
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setLocked(false);
  };

  const handleToggleTheme = async () => {
    const next: ThemeMode = settings.theme === 'dark' ? 'light' : 'dark';
    setSettings((s) => ({ ...s, theme: next }));
    applyThemeClass(next);
    try {
      await api.updateSettings({ theme: next });
    } catch {
      // ignore offline toggle persistence errors
    }
  };

  const handleDataChanged = () => {
    setRefreshNonce((n) => n + 1);
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Initializing local database session...
      </div>
    );
  }

  if (!user) {
    return <LoginView onLogin={handleLogin} />;
  }

  const activeNavLabel = NAV_ITEMS.find((n) => n.key === activeNav)?.label || 'Dashboard';

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar (260px fixed width on desktop) */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-slate-200 bg-white transition-transform duration-150 lg:static lg:translate-x-0 dark:border-slate-800 dark:bg-slate-900 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-800 text-white dark:bg-blue-600">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {settings.station_name}
              </div>
              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">Personnel Registry</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveNav(item.key);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-blue-800 text-white dark:bg-blue-600'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-400 dark:text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Logout Footer */}
        <div className="border-t border-slate-200 p-3 dark:border-slate-800">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar (Breadcrumbs + Utility Actions) */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-6 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-slate-400 dark:text-slate-500">{settings.station_name}</span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400">
              {user.full_name} (<span className="font-mono">{user.username}</span>)
            </span>

            <button
              type="button"
              onClick={handleToggleTheme}
              title={settings.theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setLocked(true)}
              title="Lock Session"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Lock className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </header>

        {/* Active Page Viewport */}
        <main className="flex-1 p-6">
          <div className="mx-auto max-w-[1440px]">
            {activeNav === 'dashboard' && (
              <DashboardView
                key={`dash-${refreshNonce}`}
                ranks={ranks}
                sections={sections}
                defaultOrientation={settings.default_orientation}
                onNavigate={(tab) => setActiveNav(tab as NavKey)}
              />
            )}
            {activeNav === 'parade_state' && <ParadeStateView key={`parade-${refreshNonce}`} />}
            {activeNav === 'employees' && (
              <EmployeesView
                key={`emp-${refreshNonce}`}
                ranks={ranks}
                sections={sections}
                provinces={provinces}
                onDataChanged={handleDataChanged}
              />
            )}
            {activeNav === 'newly_joined' && (
              <NewlyJoinedView
                key={`nj-${refreshNonce}`}
                ranks={ranks}
                sections={sections}
                provinces={provinces}
                onDataChanged={handleDataChanged}
              />
            )}
            {activeNav === 'postings' && (
              <NewPostingListView
                key={`post-${refreshNonce}`}
                ranks={ranks}
                sections={sections}
                provinces={provinces}
                defaultOrientation={settings.default_orientation}
                onDataChanged={handleDataChanged}
              />
            )}
            {activeNav === 'posted_out_history' && (
              <PostedOutHistoryView
                key={`hist-${refreshNonce}`}
                ranks={ranks}
                sections={sections}
                defaultOrientation={settings.default_orientation}
                onDataChanged={handleDataChanged}
              />
            )}
            {activeNav === 'import' && <ImportExcelView onDataChanged={handleDataChanged} />}
            {activeNav === 'export' && (
              <ExportReportsView
                ranks={ranks}
                sections={sections}
                provinces={provinces}
                defaultOrientation={settings.default_orientation}
              />
            )}
            {activeNav === 'backup' && (
              <BackupRestoreView
                onDataRestored={async () => {
                  await loadReferenceData();
                  handleDataChanged();
                }}
                onGoToSettings={() => setActiveNav('settings')}
              />
            )}
            {activeNav === 'settings' && (
              <SettingsView
                currentUser={user}
                settings={settings}
                ranks={ranks}
                sections={sections}
                provinces={provinces}
                onRefreshAll={loadReferenceData}
                onUserUpdated={setUser}
                onThemeChange={(t) => {
                  setSettings((s) => ({ ...s, theme: t }));
                  applyThemeClass(t);
                }}
              />
            )}
          </div>
        </main>
      </div>

      <LockScreenModal
        open={locked}
        username={user.username}
        onUnlock={async (pwd) => {
          await api.unlock(pwd);
          setLocked(false);
        }}
        onLogout={handleLogout}
      />
    </div>
  );
}
