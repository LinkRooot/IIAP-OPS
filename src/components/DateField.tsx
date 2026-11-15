import { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { formatDateDDMMYYYY, normalizeDateToISO } from '../types/personnel';

interface DateFieldProps {
  label?: string;
  value: string; // ISO YYYY-MM-DD
  onChange: (isoDate: string) => void;
  placeholder?: string;
  required?: boolean;
  id?: string;
}

export function DateField({
  label,
  value,
  onChange,
  placeholder = 'DD-MM-YYYY',
  required = false,
  id,
}: DateFieldProps) {
  const [text, setText] = useState(value ? formatDateDDMMYYYY(value) : '');
  const hiddenPickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setText(value ? formatDateDDMMYYYY(value) : '');
  }, [value]);

  const handleTextChange = (raw: string) => {
    // Allow digits and dashes, auto-insert dashes at DD-MM-YYYY positions
    const cleaned = raw.replace(/[^\d-]/g, '');
    let formatted = cleaned;
    const digitsOnly = cleaned.replace(/-/g, '').slice(0, 8);
    if (cleaned.length >= text.length && !cleaned.includes('-')) {
      if (digitsOnly.length > 4) {
        formatted = `${digitsOnly.slice(0, 2)}-${digitsOnly.slice(2, 4)}-${digitsOnly.slice(4)}`;
      } else if (digitsOnly.length > 2) {
        formatted = `${digitsOnly.slice(0, 2)}-${digitsOnly.slice(2)}`;
      }
    }
    setText(formatted);

    if (!formatted.trim()) {
      onChange('');
      return;
    }

    if (/^\d{2}-\d{2}-\d{4}$/.test(formatted)) {
      const [dd, mm, yyyy] = formatted.split('-').map(Number);
      const dt = new Date(yyyy, mm - 1, dd);
      if (dt.getFullYear() === yyyy && dt.getMonth() === mm - 1 && dt.getDate() === dd) {
        onChange(`${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`);
      }
    }
  };

  const handleBlur = () => {
    if (!text.trim()) {
      onChange('');
      return;
    }
    const iso = normalizeDateToISO(text);
    if (iso) {
      onChange(iso);
      setText(formatDateDDMMYYYY(iso));
    }
  };

  const openPicker = () => {
    const el = hiddenPickerRef.current;
    if (!el) return;
    if (typeof (el as any).showPicker === 'function') {
      try {
        (el as any).showPicker();
      } catch {
        el.click();
      }
    } else {
      el.click();
    }
  };

  return (
    <div>
      {label && (
        <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          value={text}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          placeholder={placeholder}
          maxLength={10}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
        <button
          type="button"
          onClick={openPicker}
          title="Pick date from calendar"
          className="absolute right-2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
        >
          <Calendar className="h-4 w-4" />
        </button>
        <input
          ref={hiddenPickerRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className="pointer-events-none absolute right-2 h-0 w-0 opacity-0"
        />
      </div>
    </div>
  );
}
