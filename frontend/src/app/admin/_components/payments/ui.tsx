'use client';
// ============================================================================
// Topnet Solutions Academy — Shared bits of the payment settings screens
// ============================================================================
import clsx from 'clsx';
import { X } from 'lucide-react';

export const CURRENCIES = ['XAF', 'XOF', 'EUR', 'USD'] as const;

export const inputCls =
  'w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-surface-dark border border-[var(--border)] focus:outline-none focus:ring-2 focus:ring-brand-navy/20';

export function getLocalText(t: any, lang: string) {
  if (!t) return '';
  if (typeof t === 'string') return t;
  return t[lang] || t.fr || t.en || '';
}

/** Drop empty languages: the API rejects empty strings in multilingual fields */
export function cleanML(value: Record<string, string> | undefined): Record<string, string> {
  return Object.fromEntries(Object.entries(value || {}).filter(([, v]) => v && v.trim()).map(([k, v]) => [k, v.trim()]));
}

export function Modal({ title, onClose, children, footer, wide }: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
      <div
        className={clsx('w-full max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-surface-dark-card shadow-xl', wide ? 'max-w-2xl' : 'max-w-md')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h3 className="text-lg font-bold text-[var(--text-primary)]">{title}</h3>
          <button onClick={onClose} className="p-1 rounded-lg text-[var(--text-secondary)] hover:bg-gray-100 dark:hover:bg-gray-800">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 pb-4 space-y-4 overflow-y-auto">{children}</div>
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-[var(--border)]">{footer}</div>
      </div>
    </div>
  );
}

export function Field({ label, hint, required, children }: {
  label: string;
  hint?: React.ReactNode;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
      {hint && <p className="text-xs text-[var(--text-secondary)] mt-1">{hint}</p>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-2 text-sm text-[var(--text-primary)] cursor-pointer select-none">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="rounded" />
      {label}
    </label>
  );
}

export function StatusBadge({ active, labels }: { active: boolean; labels: [string, string] }) {
  return (
    <span className={clsx(
      'px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap',
      active
        ? 'text-green-700 bg-green-50 dark:bg-green-900/20 dark:text-green-400'
        : 'text-gray-600 bg-gray-100 dark:bg-gray-800 dark:text-gray-400',
    )}>
      {active ? labels[0] : labels[1]}
    </span>
  );
}

export function PrimaryButton({ children, disabled, onClick }: { children: React.ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-brand-navy hover:opacity-90 disabled:opacity-50"
    >
      {children}
    </button>
  );
}

export function SecondaryButton({ children, disabled, onClick }: { children: React.ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="px-4 py-2 rounded-lg text-sm text-[var(--text-secondary)] hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
    >
      {children}
    </button>
  );
}
