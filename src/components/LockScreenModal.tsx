import { FormEvent, useState } from 'react';
import { Lock, LogOut, AlertCircle } from 'lucide-react';

interface LockScreenModalProps {
  open: boolean;
  username: string;
  onUnlock: (password: string) => Promise<void>;
  onLogout: () => void;
}

export function LockScreenModal({ open, username, onUnlock, onLogout }: LockScreenModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!password) {
      setError('Enter your password to unlock.');
      return;
    }
    try {
      setLoading(true);
      await onUnlock(password);
      setPassword('');
    } catch (err: any) {
      setError(err?.message || 'Incorrect password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-md">
      <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Application Locked</h2>
            <p className="text-xs text-slate-400">
              Session paused for <span className="font-mono text-slate-200">{username}</span>
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-900/70 bg-red-950/60 px-3 py-2 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password to unlock"
            className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {loading ? 'Unlocking...' : 'Unlock Session'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
