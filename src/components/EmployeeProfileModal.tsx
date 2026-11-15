import { X, Printer, Edit3, ArrowRightLeft } from 'lucide-react';
import { EMPLOYEE_FIELD_DEFINITIONS, Employee, formatDateDDMMYYYY, PostedOutHistoryRecord } from '../types/personnel';
import { EmployeeAvatar } from './EmployeeAvatar';

interface EmployeeProfileModalProps {
  open: boolean;
  record: (Employee | PostedOutHistoryRecord) | null;
  isArchived?: boolean;
  onClose: () => void;
  onEdit?: () => void;
  onPostOut?: () => void;
}

export function EmployeeProfileModal({
  open,
  record,
  isArchived = false,
  onClose,
  onEdit,
  onPostOut,
}: EmployeeProfileModalProps) {
  if (!open || !record) return null;

  const archived = isArchived ? (record as PostedOutHistoryRecord) : null;
  const active = !isArchived ? (record as Employee) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <EmployeeAvatar name={record.name} filename={record.photo_filename} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">{record.force_no}</span>
                <span aria-hidden="true">·</span>
                <span>{record.rank}</span>
                <span aria-hidden="true">·</span>
                <span>{record.section_company || 'Unassigned'}</span>
                {active?.under_posting_out === 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-amber-700 dark:text-amber-400">Under Posting-Out Orders</span>
                  </>
                )}
                {archived && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      Relieved to {archived.destination_station}
                    </span>
                  </>
                )}
              </div>
              <h2 className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">{record.name}</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close dossier"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {archived && (
            <div className="mb-5 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-800/50">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Destination Station</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {archived.destination_station}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Posting Order Date</div>
                <div className="mt-0.5 font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                  {formatDateDDMMYYYY(archived.posting_order_date)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Relieving Date</div>
                <div className="mt-0.5 font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                  {formatDateDDMMYYYY(archived.relieving_date)}
                </div>
              </div>
              {archived.posting_remarks && (
                <div className="sm:col-span-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Transfer Remarks</div>
                  <div className="mt-0.5 text-sm text-slate-700 dark:text-slate-200">{archived.posting_remarks}</div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {EMPLOYEE_FIELD_DEFINITIONS.map((def, idx) => {
              const rawVal = (record as any)[def.key];
              const display = def.isDate ? formatDateDDMMYYYY(rawVal) : rawVal || '—';
              const isMono =
                def.isDate ||
                def.key === 'force_no' ||
                def.key === 'cnic' ||
                def.key === 'mobile_number' ||
                def.key === 'emergency_number' ||
                def.key === 'current_age' ||
                def.key === 'total_service';

              return (
                <div
                  key={def.key}
                  className={`border-b border-slate-100 pb-2.5 dark:border-slate-800/80 ${
                    def.key === 'address' || def.key === 'remarks' ? 'sm:col-span-2 lg:col-span-3' : ''
                  }`}
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {idx + 1}. {def.label}
                  </div>
                  <div
                    className={`mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 ${
                      isMono ? 'font-mono' : ''
                    }`}
                  >
                    {display}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/80">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Printer className="h-4 w-4" />
            Print Dossier
          </button>

          <div className="flex items-center gap-2.5">
            {!isArchived && onPostOut && (
              <button
                type="button"
                onClick={onPostOut}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
              >
                <ArrowRightLeft className="h-4 w-4" />
                Post Out
              </button>
            )}
            {!isArchived && onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Edit3 className="h-4 w-4" />
                Edit Record
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
