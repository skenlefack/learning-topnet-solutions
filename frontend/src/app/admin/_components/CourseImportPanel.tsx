'use client';
// ============================================================================
// Topnet Solutions Academy — Course import
// Reads a course written in the writing format (.md / .txt / Word .docx),
// shows what will be created and the problems found, then creates the course
// (as a draft), its modules, lessons, quizzes, image and lesson files.
// ============================================================================
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft, FileUp, FileText, Video, HelpCircle, Wrench, AlertTriangle, XCircle,
  CheckCircle2, Loader2, Upload, ImageIcon, Paperclip,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { courseApi, categoryApi } from '@/lib/api';
import { parseCourseText, type ImportedCourse, type ImportIssue, type ImportLesson } from '@/lib/courseImport';
import { docxToText, readFile } from '@/lib/docxText';
import { cleanLessonQuiz } from './LessonQuizEditor';

const TYPE_ICONS = { text: FileText, video: Video, document: FileUp, quiz: HelpCircle, practical: Wrench };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const langsOf = (text?: Partial<Record<string, string>>) => Object.keys(text || {}).filter((l) => text?.[l]).map((l) => l.toUpperCase());

const readAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

/** What the lessons API stores for an imported lesson */
function lessonContent(lesson: ImportLesson): object | undefined {
  switch (lesson.type) {
    case 'quiz': return lesson.quiz ? cleanLessonQuiz(lesson.quiz) : undefined;
    case 'video': return lesson.body ? { description: lesson.body } : undefined;
    case 'text':
    case 'practical': return { body: lesson.body || {} };
    default: return undefined;
  }
}

export default function CourseImportPanel({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const { token } = useAuth();
  const t = useTranslations('admin.courseImport');
  const t_levels = useTranslations('levels');
  const t_lessonTypes = useTranslations('lessonTypes');

  const [sourceName, setSourceName] = useState('');
  const [parsed, setParsed] = useState<{ course: ImportedCourse; issues: ImportIssue[] } | null>(null);
  const [reading, setReading] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [progress, setProgress] = useState<string | null>(null);

  useEffect(() => {
    categoryApi.list().then((res: any) => setCategories(res.data || [])).catch(() => {});
  }, []);

  const loadSource = async (file: File) => {
    setReading(true);
    try {
      const text = /\.docx$/i.test(file.name) ? await docxToText(file) : await readFile(file, 'text');
      setParsed(parseCourseText(text));
      setSourceName(file.name);
    } catch {
      toast.error(t('readError'));
    } finally {
      setReading(false);
    }
  };

  const course = parsed?.course;
  const errors = parsed?.issues.filter((i) => i.level === 'error') ?? [];
  const warnings = parsed?.issues.filter((i) => i.level === 'warning') ?? [];

  const category = useMemo(() => {
    if (!course?.category) return null;
    const wanted = norm(course.category);
    return categories.find((c) => Object.values(c.name || {}).some((n) => typeof n === 'string' && norm(n) === wanted)) ?? null;
  }, [course?.category, categories]);

  const documentLessons = course?.modules.flatMap((m) => m.lessons.filter((l) => l.type === 'document')) ?? [];
  const fileFor = (lesson: ImportLesson) => files.find((f) => lesson.fileName && f.name.toLowerCase() === lesson.fileName.toLowerCase());
  const counts = useMemo(() => {
    const lessons = course?.modules.flatMap((m) => m.lessons) ?? [];
    return {
      modules: course?.modules.length ?? 0,
      lessons: lessons.length,
      questions: lessons.reduce((n, l) => n + (l.quiz?.questions.length ?? 0), 0),
    };
  }, [course]);

  const create = async () => {
    if (!token || !course || errors.length) return;
    let courseId: string | null = null;
    try {
      setProgress(t('progressCourse'));
      const res: any = await courseApi.create(token, {
        title: course.title,
        ...(Object.keys(course.summary).length ? { description: course.summary } : {}),
        descriptionHtml: course.descriptionHtml,
        slug: course.slug,
        level: course.level,
        categoryId: category?.id ?? null,
        status: 'draft',
        estimatedHours: course.estimatedHours,
        passingScore: course.passingScore,
        isPaid: course.isPaid,
        price: course.isPaid ? course.price : null,
        currency: 'XAF',
        tags: course.tags,
        ...(image ? { thumbnailUrl: await readAsDataUrl(image) } : {}),
      });
      courseId = res.data?.id;
      if (!courseId) throw new Error(t('createError'));

      for (const [mi, mod] of course.modules.entries()) {
        setProgress(t('progressModule', { current: mi + 1, total: course.modules.length }));
        const mRes: any = await courseApi.createModule(token, {
          courseId, title: mod.title, sortOrder: mi, estimatedMinutes: mod.estimatedMinutes, isRequired: true,
        });
        const moduleId = mRes.data?.id;
        for (const [li, lesson] of mod.lessons.entries()) {
          const lRes: any = await courseApi.createLesson(token, {
            moduleId,
            title: lesson.title,
            type: lesson.type === 'document' ? 'text' : lesson.type, // documents are text lessons with a file
            content: lessonContent(lesson),
            videoUrl: lesson.videoUrl,
            durationMinutes: lesson.durationMinutes,
            sortOrder: li,
            isRequired: true,
          });
          const file = lesson.type === 'document' ? fileFor(lesson) : undefined;
          if (file && lRes.data?.id) await courseApi.uploadLessonFile(token, lRes.data.id, file);
        }
      }
      toast.success(t('done', { title: course.title.fr ?? '' }));
      onDone();
    } catch (err: any) {
      toast.error(courseId ? t('partialError', { error: err.message }) : (err.message || t('createError')), { duration: 8000 });
      if (courseId) onDone();
    } finally {
      setProgress(null);
    }
  };

  const fileInputClass = 'block w-full text-xs text-[var(--text-secondary)] file:me-3 file:rounded-lg file:border-0 file:bg-brand-navy/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-navy dark:file:bg-brand-gold/20 dark:file:text-brand-gold';

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }} className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:bg-gray-100 dark:hover:bg-gray-800">
          <ArrowLeft className="w-4 h-4" /> {t('back')}
        </button>
        <div className="h-5 w-px bg-[var(--border)]" />
        <h2 className="text-lg font-bold text-[var(--text-primary)]">{t('title')}</h2>
      </div>

      {/* Source file */}
      <label
        className={clsx(
          'flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors',
          'border-[var(--border)] hover:border-brand-navy/40 dark:hover:border-brand-gold/40 bg-white dark:bg-surface-dark-card',
        )}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) loadSource(f); }}
      >
        {reading ? <Loader2 className="w-8 h-8 animate-spin text-brand-navy dark:text-brand-gold" /> : <Upload className="w-8 h-8 text-brand-navy dark:text-brand-gold" />}
        <span className="text-sm font-semibold text-[var(--text-primary)]">{sourceName || t('chooseFile')}</span>
        <span className="text-xs text-[var(--text-secondary)]">{t('fileHint')}</span>
        <input type="file" accept=".docx,.md,.txt,text/plain,text/markdown" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) loadSource(f); e.target.value = ''; }} />
      </label>
      <p className="text-xs text-[var(--text-secondary)]">
        {t('templateHint')}{' '}
        <a href="/modele-cours.md" download className="font-semibold text-brand-navy dark:text-brand-gold hover:underline">{t('template')}</a>
      </p>

      {course && (
        <>
          {/* Problems */}
          {(errors.length > 0 || warnings.length > 0) && (
            <div className="rounded-xl border border-[var(--border)] bg-white dark:bg-surface-dark-card divide-y divide-[var(--border)]">
              {[...errors, ...warnings].map((issue, i) => (
                <div key={i} className="flex items-start gap-2 px-4 py-2.5 text-sm">
                  {issue.level === 'error'
                    ? <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-500" />
                    : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-500" />}
                  <span className="text-[var(--text-primary)]">
                    <span className="font-mono text-xs text-[var(--text-secondary)] me-2">{t('line', { n: issue.line })}</span>
                    {t(`issues.${issue.code}`, { detail: issue.detail ?? '' })}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Course sheet */}
          <div className="rounded-xl border border-[var(--border)] bg-white dark:bg-surface-dark-card p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">{course.title.fr || '—'}</h3>
                <p className="text-xs text-[var(--text-secondary)] font-mono">/{course.slug}</p>
              </div>
              <span className="text-xs text-[var(--text-secondary)]">
                {t('counts', counts)}
              </span>
            </div>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div><dt className="text-xs text-[var(--text-secondary)]">{t('level')}</dt><dd className="font-medium">{t_levels(course.level)}</dd></div>
              <div>
                <dt className="text-xs text-[var(--text-secondary)]">{t('price')}</dt>
                <dd className="font-medium">
                  {!course.isPaid ? t('free') : course.price ? `${course.price.toLocaleString('fr-FR')} XAF` : t('offerOnly')}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--text-secondary)]">{t('category')}</dt>
                <dd className={clsx('font-medium', course.category && !category && 'text-amber-600')}>
                  {course.category ? (category ? course.category : t('categoryMissing', { name: course.category })) : '—'}
                </dd>
              </div>
              <div><dt className="text-xs text-[var(--text-secondary)]">{t('languages')}</dt><dd className="font-medium">{langsOf(course.title).join(' · ')}</dd></div>
            </dl>
          </div>

          {/* Modules and lessons */}
          <div className="rounded-xl border border-[var(--border)] bg-white dark:bg-surface-dark-card divide-y divide-[var(--border)]">
            {course.modules.map((mod, mi) => (
              <div key={mi} className="px-5 py-3 space-y-2">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {t('moduleN', { n: mi + 1 })} · {mod.title.fr}
                  {mod.estimatedMinutes ? <span className="ms-2 text-xs font-normal text-[var(--text-secondary)]">{mod.estimatedMinutes} min</span> : null}
                </p>
                <ul className="space-y-1">
                  {mod.lessons.map((lesson, li) => {
                    const Icon = TYPE_ICONS[lesson.type];
                    return (
                      <li key={li} className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                        <Icon className="w-4 h-4 shrink-0 text-brand-navy dark:text-brand-gold" />
                        <span className="text-[var(--text-primary)] truncate">{lesson.title.fr}</span>
                        <span className="text-xs">{lesson.type === 'document' ? t('typeDocument') : t_lessonTypes(lesson.type)}{lesson.durationMinutes ? ` · ${lesson.durationMinutes} min` : ''}</span>
                        {lesson.quiz && <span className="text-xs">· {t('questions', { count: lesson.quiz.questions.length })}</span>}
                        {lesson.body && <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{langsOf(lesson.body).join(' ')}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

          {/* Image and lesson files */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--border)] bg-white dark:bg-surface-dark-card p-4 space-y-2">
              <p className="flex items-center gap-2 text-sm font-semibold"><ImageIcon className="w-4 h-4" /> {t('image')}</p>
              {course.imageName && <p className="text-xs text-[var(--text-secondary)]">{t('expected', { name: course.imageName })}</p>}
              <input type="file" accept="image/png,image/jpeg,image/webp" className={fileInputClass} onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-white dark:bg-surface-dark-card p-4 space-y-2">
              <p className="flex items-center gap-2 text-sm font-semibold"><Paperclip className="w-4 h-4" /> {t('lessonFiles')}</p>
              {documentLessons.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">{t('noLessonFiles')}</p>
              ) : (
                <>
                  <input type="file" multiple accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.odt,.ods,.odp,.sql,.txt" className={fileInputClass} onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
                  <ul className="space-y-1">
                    {documentLessons.map((lesson, i) => (
                      <li key={i} className="flex items-center gap-2 text-xs">
                        {fileFor(lesson) ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600" /> : <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />}
                        <span className="font-mono">{lesson.fileName || lesson.title.fr}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <p className="text-xs text-[var(--text-secondary)] me-auto">{errors.length ? t('fixErrors', { count: errors.length }) : t('draftNote')}</p>
            <button
              type="button"
              onClick={create}
              disabled={!!progress || errors.length > 0}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-brand-navy text-white hover:bg-brand-navy-deep disabled:opacity-50 dark:bg-brand-gold dark:text-gray-900 dark:hover:bg-brand-gold-dark"
            >
              {progress ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {progress || t('create')}
            </button>
          </div>
        </>
      )}
    </motion.div>
  );
}
