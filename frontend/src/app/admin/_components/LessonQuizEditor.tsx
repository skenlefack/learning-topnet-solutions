'use client';
// ============================================================================
// Topnet Solutions Academy — Quiz editor for a "quiz" lesson
// Stored in lesson.content as { questions, passingScore }; a question has one
// right option or several (the learner then ticks checkboxes, and must choose
// exactly the right ones).
// Questions can also be pasted in the course writing format:
//   Q1. Question text
//   - [ ] wrong answer
//   - [x] right answer
//   Explication : why
//   EN : translation of the line above (question, answer or explanation)
// Every text is translated in place (FR / EN / PT / AR tabs); the right
// answers and the order are shared by all languages.
// ============================================================================
import { useState } from 'react';
import clsx from 'clsx';
import {
  Plus, Trash2, Copy, ChevronUp, ChevronDown, CheckCircle2, Circle, ClipboardPaste, X, HelpCircle,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import LangTabs, { ContentLang } from './LangTabs';

export interface QuizOption { id: string; text: Record<string, string>; isCorrect: boolean }
export interface QuizQuestion { id: string; text: Record<string, string>; options: QuizOption[]; explanation?: Record<string, string> }
export interface LessonQuiz { questions: QuizQuestion[]; passingScore: number }

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;

const newId = () => Math.random().toString(36).slice(2, 10);

const blankQuestion = (): QuizQuestion => ({
  id: newId(),
  text: {},
  options: [
    { id: newId(), text: {}, isCorrect: true },
    { id: newId(), text: {}, isCorrect: false },
  ],
});

/** Quiz from a lesson's stored content (missing or malformed parts get defaults) */
export function toLessonQuiz(content: any): LessonQuiz {
  const asText = (v: any): Record<string, string> => (typeof v === 'string' ? { fr: v } : v && typeof v === 'object' ? v : {});
  const questions = Array.isArray(content?.questions) ? content.questions : [];
  return {
    passingScore: Number.isFinite(content?.passingScore) ? content.passingScore : 70,
    questions: questions.map((q: any) => ({
      id: String(q.id || newId()),
      text: asText(q.text),
      explanation: q.explanation ? asText(q.explanation) : undefined,
      options: (Array.isArray(q.options) ? q.options : []).map((o: any) => ({
        id: String(o.id || newId()),
        text: asText(o.text),
        isCorrect: Boolean(o.isCorrect),
      })),
    })),
  };
}

/** Problems that would make the quiz unusable, one message per question */
export function quizProblems(quiz: LessonQuiz | undefined): string[] {
  if (!quiz || quiz.questions.length === 0) return ['empty'];
  const problems: string[] = [];
  quiz.questions.forEach((q, i) => {
    const filled = q.options.filter((o) => o.text.fr?.trim());
    const correct = q.options.filter((o) => o.isCorrect && o.text.fr?.trim());
    if (!q.text.fr?.trim() || filled.length < MIN_OPTIONS || correct.length < 1) problems.push(String(i + 1));
  });
  return problems;
}

/** Stored form: empty options dropped, blank explanations removed */
export function cleanLessonQuiz(quiz: LessonQuiz): LessonQuiz {
  return {
    passingScore: quiz.passingScore,
    questions: quiz.questions.map((q) => ({
      id: q.id,
      text: q.text,
      options: q.options.filter((o) => o.text.fr?.trim()),
      ...(q.explanation && Object.values(q.explanation).some((v) => v?.trim()) ? { explanation: q.explanation } : {}),
    })),
  };
}

/** Questions written in the course writing format (see file header) */
export function parseQuizText(raw: string): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  let current: QuizQuestion | null = null;
  // Text that a following "EN : ..." line translates
  let last: Record<string, string> | null = null;
  for (const line of raw.split(/\r?\n/).map((l) => l.trim())) {
    if (!line) continue;
    const q = /^(?:Q(?:uestion)?\s*)?\d+\s*[.):-]\s*(.+)$/i.exec(line);
    const opt = /^[-*•]?\s*\[\s*([xX✓ ]?)\s*\]\s*(.+)$/.exec(line);
    const expl = /^(?:Explication|Explanation|Justification)\s*:\s*(.+)$/i.exec(line);
    const tr = /^[-*•]?\s*\[?(EN|PT|AR)\]?\s*:\s*(.+)$/i.exec(line);
    if (tr && last) {
      last[tr[1].toLowerCase()] = tr[2].trim();
    } else if (opt && current) {
      const option = { id: newId(), text: { fr: opt[2].trim() }, isCorrect: /[xX✓]/.test(opt[1]) };
      current.options.push(option);
      last = option.text;
    } else if (expl && current) {
      current.explanation = { fr: expl[1].trim() };
      last = current.explanation;
    } else if (q) {
      current = { id: newId(), text: { fr: q[1].trim() }, options: [] };
      questions.push(current);
      last = current.text;
    } else if (current && current.options.length === 0) {
      // Question text continued on the next line
      current.text = { fr: `${current.text.fr} ${line}`.trim() };
    }
  }
  return questions;
}

export default function LessonQuizEditor({ value, onChange }: { value: LessonQuiz; onChange: (quiz: LessonQuiz) => void }) {
  const t = useTranslations('admin.courseForm.quiz');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [lang, setLang] = useState<ContentLang>('fr');
  const translating = lang !== 'fr';
  const questions = value.questions;
  const problems = new Set(quizProblems(value));

  const setQuestions = (next: QuizQuestion[]) => onChange({ ...value, questions: next });
  const updateQuestion = (qi: number, patch: Partial<QuizQuestion>) =>
    setQuestions(questions.map((q, i) => (i === qi ? { ...q, ...patch } : q)));
  const updateOption = (qi: number, oi: number, patch: Partial<QuizOption>) =>
    updateQuestion(qi, { options: questions[qi].options.map((o, i) => (i === oi ? { ...o, ...patch } : o)) });
  const toggleCorrect = (qi: number, oi: number) =>
    updateQuestion(qi, { options: questions[qi].options.map((o, i) => (i === oi ? { ...o, isCorrect: !o.isCorrect } : o)) });
  const move = (qi: number, dir: -1 | 1) => {
    const next = [...questions];
    [next[qi], next[qi + dir]] = [next[qi + dir], next[qi]];
    setQuestions(next);
  };
  const duplicate = (qi: number) => {
    const q = questions[qi];
    const copy: QuizQuestion = { ...q, id: newId(), options: q.options.map((o) => ({ ...o, id: newId() })) };
    setQuestions([...questions.slice(0, qi + 1), copy, ...questions.slice(qi + 1)]);
  };

  const importPasted = () => {
    const parsed = parseQuizText(pasteText);
    if (parsed.length === 0) {
      toast.error(t('pasteNothing'));
      return;
    }
    setQuestions([...questions, ...parsed]);
    setPasteText('');
    setPasteOpen(false);
    toast.success(t('pasteDone', { count: parsed.length }));
  };

  /** Edits one language of a text; outside French, the French text is the hint */
  const field = (text: Record<string, string> | undefined, placeholder: string) => ({
    value: text?.[lang] || '',
    placeholder: translating ? (text?.fr || placeholder) : placeholder,
    dir: lang === 'ar' ? 'rtl' as const : 'ltr' as const,
  });
  const filled = (l: ContentLang) => questions.some((q) => q.text[l]?.trim());

  const inputClass = 'w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-gray-800/50 border border-[var(--border)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-brand-navy/20';

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border)] bg-gray-50/60 dark:bg-gray-900/30 p-3 sm:p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <HelpCircle className="w-4 h-4 text-brand-navy dark:text-brand-gold" />
          {t('title', { count: questions.length })}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <LangTabs value={lang} onChange={setLang} filled={filled} />
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            {t('passingScore')}
            <input
              type="number"
              min={0}
              max={100}
              value={value.passingScore}
              onChange={(e) => onChange({ ...value, passingScore: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
              className="w-16 px-2 py-1 rounded-md text-sm bg-white dark:bg-gray-800/50 border border-[var(--border)]"
            />
            %
          </label>
          <button
            type="button"
            onClick={() => setPasteOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white dark:hover:bg-gray-800"
          >
            <ClipboardPaste className="w-3.5 h-3.5" /> {t('paste')}
          </button>
        </div>
      </div>

      {/* Paste in the writing format */}
      {pasteOpen && (
        <div className="rounded-lg border border-dashed border-brand-navy/30 bg-white dark:bg-gray-800/40 p-3 space-y-2">
          <p className="text-xs text-[var(--text-secondary)]">{t('pasteHint')}</p>
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            rows={7}
            className={clsx(inputClass, 'font-mono text-xs')}
            placeholder={'Q1. Qu\'est-ce qu\'un acteur en UML ?\n- [ ] Une classe du système\n- [x] Un rôle externe qui interagit avec le système\nExplication : un acteur est extérieur au système.'}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPasteOpen(false)} className="px-3 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-gray-100 dark:hover:bg-gray-800">
              {t('cancel')}
            </button>
            <button type="button" onClick={importPasted} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-navy text-white hover:bg-brand-navy-deep dark:bg-brand-gold dark:text-gray-900">
              {t('pasteImport')}
            </button>
          </div>
        </div>
      )}

      {translating && questions.length > 0 && (
        <p className="text-xs text-[var(--text-secondary)]">{t('translateHint', { lang: lang.toUpperCase() })}</p>
      )}

      {questions.length === 0 && !pasteOpen && (
        <p className="text-xs text-[var(--text-secondary)] text-center py-3">{t('empty')}</p>
      )}

      {/* Questions */}
      {questions.map((q, qi) => (
        <div
          key={q.id}
          className={clsx(
            'rounded-lg border bg-white dark:bg-surface-dark-card p-3 space-y-3',
            problems.has(String(qi + 1)) ? 'border-amber-300 dark:border-amber-700' : 'border-[var(--border)]',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-brand-navy dark:text-brand-gold">
              {t('question', { n: qi + 1 })}
            </span>
            <div className="flex items-center gap-0.5">
              <button type="button" onClick={() => move(qi, -1)} disabled={qi === 0} className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-20" aria-label={t('moveUp')}>
                <ChevronUp className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => move(qi, 1)} disabled={qi === questions.length - 1} className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-20" aria-label={t('moveDown')}>
                <ChevronDown className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => duplicate(qi)} className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)]" aria-label={t('duplicate')} title={t('duplicate')}>
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => setQuestions(questions.filter((_, i) => i !== qi))} className="p-1 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20" aria-label={t('remove')} title={t('remove')}>
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <textarea
            {...field(q.text, t('questionPlaceholder'))}
            onChange={(e) => updateQuestion(qi, { text: { ...q.text, [lang]: e.target.value } })}
            rows={2}
            className={clsx(inputClass, 'resize-y')}
          />

          <div className="space-y-1.5">
            <p className="text-[11px] text-[var(--text-secondary)]">{t('optionsHint')}</p>
            {q.options.map((o, oi) => (
              <div key={o.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleCorrect(qi, oi)}
                  className={clsx('shrink-0', o.isCorrect ? 'text-[#00B341]' : 'text-gray-300 hover:text-gray-400 dark:text-gray-600')}
                  aria-label={t('markCorrect')}
                  aria-pressed={o.isCorrect}
                  title={t('markCorrect')}
                >
                  {o.isCorrect ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                </button>
                <input
                  {...field(o.text, t('optionPlaceholder', { n: oi + 1 }))}
                  onChange={(e) => updateOption(qi, oi, { text: { ...o.text, [lang]: e.target.value } })}
                  className={clsx(inputClass, o.isCorrect && 'border-[#00B341]/50 bg-[#00B341]/[0.04]')}
                />
                <button
                  type="button"
                  onClick={() => updateQuestion(qi, { options: q.options.filter((_, i) => i !== oi) })}
                  disabled={q.options.length <= MIN_OPTIONS}
                  className="shrink-0 p-1 rounded text-[var(--text-secondary)] hover:text-red-500 disabled:opacity-20"
                  aria-label={t('removeOption')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
            {q.options.length < MAX_OPTIONS && (
              <button
                type="button"
                onClick={() => updateQuestion(qi, { options: [...q.options, { id: newId(), text: {}, isCorrect: false }] })}
                className="ms-7 inline-flex items-center gap-1 text-xs font-medium text-brand-navy dark:text-brand-gold hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> {t('addOption')}
              </button>
            )}
          </div>

          <div>
            <label className="block text-[11px] text-[var(--text-secondary)] mb-1">{t('explanation')}</label>
            <input
              {...field(q.explanation, t('explanationPlaceholder'))}
              onChange={(e) => updateQuestion(qi, { explanation: { ...(q.explanation || {}), [lang]: e.target.value } })}
              className={inputClass}
            />
          </div>

          {problems.has(String(qi + 1)) && (
            <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">{t('incomplete')}</p>
          )}
        </div>
      ))}

      <button
        type="button"
        onClick={() => setQuestions([...questions, blankQuestion()])}
        className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-dashed border-[var(--border)] text-sm font-medium text-[var(--text-secondary)] hover:text-brand-navy hover:border-brand-navy/40 dark:hover:text-brand-gold"
      >
        <Plus className="w-4 h-4" /> {t('addQuestion')}
      </button>
    </div>
  );
}
