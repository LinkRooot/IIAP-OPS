import { ChangeEvent, useEffect, useState } from 'react';
import {
  Database,
  Download,
  Upload,
  RotateCcw,
  HardDrive,
  CheckCircle2,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { api } from '../lib/api';
import { BackupLog, formatDateDDMMYYYY } from '../types/personnel';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface BackupRestoreViewProps {
  onDataRestored: () => void;
  onGoToSettings: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BackupRestoreView({ onDataRestored, onGoToSettings }: BackupRestoreViewProps) {
  const [backupDir, setBackupDir] = useState('');
  const [logs, setLogs] = useState<(BackupLog & { exists_on_disk: boolean })[]>([]);
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [restoreTargetId, setRestoreTargetId] = useState<number | null>(null);
  const [restoreUploadFile, setRestoreUploadFile] = useState<File | null>(null);

  const loadBackups = async () => {
    const res = await api.getBackups();
    setBackupDir(res.backup_directory);
    setLogs(res.logs);
  };

  useEffect(() => {
    loadBackups();
  }, []);

  const handleCreateBackup = async () => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      setCreating(true);
      const created = await api.createBackup();
      setStatusMsg(`Backup created: ${created.filename} (${formatBytes(created.size_bytes)})`);
      await loadBackups();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Backup creation failed.');
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmRestoreById = async () => {
    if (!restoreTargetId) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      setRestoring(true);
      const res = await api.restoreBackupById(restoreTargetId);
      setRestoreTargetId(null);
      setStatusMsg(`Database successfully restored from ${res.restored_from}.`);
      await loadBackups();
      onDataRestored();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Restore failed.');
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmRestoreUpload = async () => {
    if (!restoreUploadFile) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      setRestoring(true);
      const res = await api.restoreBackupUpload(restoreUploadFile);
      setRestoreUploadFile(null);
      setStatusMsg(`Database successfully restored from uploaded file "${res.restored_from}".`);
      await loadBackups();
      onDataRestored();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Restore from file failed.');
    } finally {
      setRestoring(false);
    }
  };

  const onFilePicked = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setRestoreUploadFile(f);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Backup & Restore Database
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Create atomic offline SQLite snapshots, download portable backup files, or restore historical database states.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => api.downloadLiveBackup()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-4 w-4" />
            Download .db Copy to PC
          </button>
          <button
            type="button"
            disabled={creating}
            onClick={handleCreateBackup}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600"
          >
            <Database className="h-4 w-4" />
            {creating ? 'Backing Up...' : 'Create Local Backup Now'}
          </button>
        </div>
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Local Location & Restore From File */}
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <HardDrive className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <span>Local Backup Directory</span>
            </div>
            <p className="mt-2 break-all rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {backupDir || './backups'}
            </p>
            <button
              type="button"
              onClick={onGoToSettings}
              className="mt-2.5 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              Configure backup folder & schedule in Settings →
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Upload className="h-4 w-4 text-amber-600" />
              <span>Restore from External .db File</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Select a previously downloaded <code className="font-mono">.db</code> backup file. An automatic safety
              snapshot of your current database is created before replacing data.
            </p>
            <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              <Upload className="h-3.5 w-3.5" />
              <span>Select .db Backup File</span>
              <input type="file" accept=".db,.sqlite,.sqlite3" onChange={onFilePicked} className="hidden" />
            </label>
          </div>
        </div>

        {/* Backup History Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Local Backup Snapshots ({logs.length})
            </h2>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5" />
              <span>SQLite Hot WAL Backup</span>
            </div>
          </div>

          {logs.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              No manual or scheduled backups recorded yet. Click "Create Local Backup Now" to generate your first snapshot.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                    <th className="px-4 py-3">Backup File</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Size</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                        {log.filename}
                      </td>
                      <td className="px-4 py-2.5 capitalize text-slate-600 dark:text-slate-400">
                        {log.backup_type}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-400">
                        {formatDateDDMMYYYY(log.created_at)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums dark:text-slate-300">
                        {formatBytes(log.size_bytes)}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {log.exists_on_disk ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => api.downloadBackupById(log.id, log.filename)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                            >
                              <Download className="h-3 w-3" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setRestoreTargetId(log.id)}
                              className="inline-flex items-center gap-1 rounded bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Restore
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">Missing from disk</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={restoreTargetId !== null}
        title="Confirm Database Restore"
        message="Restoring this backup will replace all current active employees, newly joined records, postings, and settings with the snapshot state. A safety backup of your current database will be taken automatically first. Proceed?"
        confirmLabel="Yes, Restore Database"
        loading={restoring}
        onConfirm={handleConfirmRestoreById}
        onCancel={() => setRestoreTargetId(null)}
      />

      <ConfirmDialog
        open={restoreUploadFile !== null}
        title="Restore from Uploaded Backup File"
        message={
          restoreUploadFile
            ? `Replace the current live database using "${restoreUploadFile.name}"? SQLite integrity will be verified before swapping.`
            : ''
        }
        confirmLabel="Verify & Restore"
        loading={restoring}
        onConfirm={handleConfirmRestoreUpload}
        onCancel={() => setRestoreUploadFile(null)}
      />
    </div>
  );
}
