'use client';
// ============================================================================
// Topnet Solutions Academy — LangTabs
// FR / EN / PT / AR switch for content written once per language (rich
// descriptions, lesson bodies, quizzes). A dot marks languages already filled.
// ============================================================================
import clsx from 'clsx';

export const CONTENT_LANGS = ['fr', 'en', 'pt', 'ar'] as const;
export type ContentLang = (typeof CONTENT_LANGS)[number];

export default function LangTabs({
  value,
  onChange,
  filled,
}: {
  value: ContentLang;
  onChange: (lang: ContentLang) => void;
  /** Whether a language already has content */
  filled?: (lang: ContentLang) => boolean;
}) {
  return (
    <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-800 p-0.5" role="tablist">
      {CONTENT_LANGS.map((lang) => (
        <button
          key={lang}
          type="button"
          role="tab"
          aria-selected={value === lang}
          onClick={() => onChange(lang)}
          className={clsx(
            'px-2.5 py-1 rounded-md text-xs font-semibold uppercase transition-colors',
            value === lang
              ? 'bg-white dark:bg-surface-dark-card text-[var(--text-primary)] shadow-sm'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          )}
        >
          {lang}
          {filled?.(lang) && <span className="ml-1 text-green-600">•</span>}
        </button>
      ))}
    </div>
  );
}
