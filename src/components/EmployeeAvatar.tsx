import { useState } from 'react';
import { api } from '../lib/api';

interface EmployeeAvatarProps {
  name?: string;
  filename?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

export function EmployeeAvatar({ name, filename, size = 'sm' }: EmployeeAvatarProps) {
  const [failed, setFailed] = useState(false);

  const initials = (name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'ID';

  const dims =
    size === 'lg'
      ? 'h-20 w-20 rounded-xl text-xl'
      : size === 'md'
      ? 'h-12 w-12 rounded-lg text-sm'
      : 'h-8 w-8 rounded-lg text-[11px]';

  if (filename && !failed) {
    return (
      <img
        src={api.getPhotoUrl(filename)}
        alt={name ? `${name} portrait` : 'Employee portrait'}
        onError={() => setFailed(true)}
        className={`${dims} shrink-0 border border-slate-200 object-cover bg-slate-100 dark:border-slate-700 dark:bg-slate-800`}
      />
    );
  }

  return (
    <div
      className={`${dims} flex shrink-0 items-center justify-center border border-slate-200 bg-slate-100 font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}
