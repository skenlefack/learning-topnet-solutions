'use client';
// ============================================================================
// Topnet Solutions Academy — Lesson Player (immersive)
// Video (HLS / heartbeat / resume / auto-complete), Text (scroll tracking),
// Quiz (one-at-a-time, timer, feedback), Replay, prev/next, module sidebar
// ============================================================================
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import useSWR from 'swr';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Play,
  FileText,
  HelpCircle,
  Wrench,
  RotateCcw,
  CheckCircle2,
  Circle,
  Clock,
  AlertCircle,
  Loader2,
  Lock,
  Check,
  Video,
} from 'lucide-react';
import clsx from 'clsx';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/lib/store';
import { lessonApi, learningApi, courseApi } from '@/lib/api';
import { t, formatDuration } from '@/lib/utils';
import { useTranslations } from 'next-intl';

import DocumentViewer from '../_components/DocumentViewer';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Quiz as sent to the player: no right answers, no explanations */
interface QuizQuestion {
  id: string;
  text: Record<string, string> | string;
  options: { id: string; text: Record<string, string> | string }[];
  /** Several right answers: checkboxes */
  multiple?: boolean;
  timeLimit?: number;
}

/** Server-side scoring (POST /lessons/:id/quiz/submit) */
interface QuizResult {
  score: number;
  passed: boolean;
  passingScore: number;
  correctCount: number;
  total: number;
  results: {
    questionId: string;
    chosenOptionIds: string[];
    correct: boolean;
    correctOptionIds: string[];
    explanation?: Record<string, string> | string;
  }[];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const HEARTBEAT_INTERVAL = 30_000; // 30s
const AUTO_COMPLETE_THRESHOLD = 0.9; // 90%

const TYPE_ICONS: Record<string, React.FC<{ className?: string }>> = {
  video: Play,
  text: FileText,
  quiz: HelpCircle,
  practical: Wrench,
  replay: RotateCcw,
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function LessonPlayerPage() {
  const { lessonId } = useParams<{ lessonId: string }>();
  const router = useRouter();
  const { token } = useAuth();
  const language = useAuthStore((s) => s.language);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const t_lesson = useTranslations('lesson');
  const t_quiz = useTranslations('quiz');
  const t_video = useTranslations('video');

  // Fetch lesson context (lesson + module + course + enrollment + progress + nav)
  const { data: ctxRes, isLoading, mutate: mutateCtx } = useSWR(
    token && lessonId ? ['lesson-ctx', lessonId] : null,
    () => lessonApi.context(token!, lessonId),
  );

  const ctx = (ctxRes as any)?.data ?? ctxRes ?? null;
  const lesson = ctx?.lesson;
  const mod = ctx?.module;
  const course = ctx?.course;
  const enrollment = ctx?.enrollment;
  const progress = ctx?.progress;
  const prevId: string | null = ctx?.prev ?? null;
  const nextId: string | null = ctx?.next ?? null;

  // Fetch all modules for sidebar navigation
  const courseId = course?.id ?? lesson?.course_id;
  const { data: modulesRes } = useSWR(
    token && courseId ? ['modules-nav', courseId] : null,
    () => courseApi.modules(token!, courseId),
  );
  const allModules: any[] = (modulesRes as any)?.data ?? [];

  // Mark lesson complete
  const markComplete = useCallback(async () => {
    if (!token || !enrollment || !lesson) return;
    try {
      await learningApi.updateProgress(token, {
        lessonId: lesson.id,
        enrollmentId: enrollment.id,
        isCompleted: true,
      });
      mutateCtx();
    } catch { /* ignore */ }
  }, [token, enrollment, lesson, mutateCtx]);

  // ---- Loading / Error states ----

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-navy dark:text-brand-gold" />
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 mx-auto text-[var(--text-secondary)] opacity-30 mb-3" />
          <p className="text-[var(--text-secondary)]">{t_lesson('notFound')}</p>
          <Link href="/courses" className="text-sm text-brand-navy dark:text-brand-gold mt-2 inline-block hover:underline">
            {t_lesson('backToCourses')}
          </Link>
        </div>
      </div>
    );
  }

  const isCompleted = progress?.is_completed;

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col">
      {/* Top bar */}
      <header
        className={clsx(
          'sticky top-0 z-40 h-12 flex items-center justify-between px-4',
          'bg-white/90 dark:bg-surface-dark-card/90 glass border-b border-[var(--border)]',
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/dashboard" className="shrink-0">
            <img src="/logo-topnet.jpg" alt="Topnet Solutions" className="w-[120px] h-auto object-contain" />
          </Link>
          <Link
            href={courseId ? `/courses/${courseId}` : '/courses'}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-[var(--text-secondary)]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <p className="text-xs text-[var(--text-secondary)] truncate">
              {t(course?.title, language)}
            </p>
            <p className="text-sm font-medium text-[var(--text-primary)] truncate">
              {t(lesson.title, language)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Prev / Next */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => prevId && router.push(`/learn/${prevId}`)}
              disabled={!prevId}
              className={clsx(
                'p-1.5 rounded-lg transition-colors',
                prevId
                  ? 'hover:bg-gray-100 dark:hover:bg-gray-800 text-[var(--text-secondary)]'
                  : 'text-gray-300 dark:text-gray-600 cursor-not-allowed',
              )}
              title={t_lesson('previous')}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => nextId && router.push(`/learn/${nextId}`)}
              disabled={!nextId}
              className={clsx(
                'p-1.5 rounded-lg transition-colors',
                nextId
                  ? 'hover:bg-gray-100 dark:hover:bg-gray-800 text-[var(--text-secondary)]'
                  : 'text-gray-300 dark:text-gray-600 cursor-not-allowed',
              )}
              title={t_lesson('next')}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Module sidebar toggle */}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-[var(--text-secondary)]"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Content area */}
      <div className="flex-1 flex relative">
        {/* Main content */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-4 space-y-4">
            {/* Completion badge */}
            {isCompleted && (
              <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400 font-medium bg-green-50 dark:bg-green-900/20 rounded-lg px-4 py-2">
                <CheckCircle2 className="w-4 h-4" />
                {t_lesson('completed')}
              </div>
            )}

            {/* Paid course without enrollment: the API sends no content */}
            {lesson.locked && (
              <div className="rounded-xl bg-white dark:bg-surface-dark-card border border-[var(--border)] p-8 text-center">
                <Lock className="w-10 h-10 mx-auto text-brand-navy dark:text-brand-gold mb-3" />
                <p className="font-semibold text-[var(--text-primary)]">{t_lesson('lockedTitle')}</p>
                <p className="text-sm text-[var(--text-secondary)] mt-1">{t_lesson('lockedText')}</p>
                {course && (
                  <Link
                    href={`/courses/${course.id}`}
                    className="inline-flex mt-4 px-5 py-2.5 rounded-lg text-sm font-semibold bg-brand-navy text-white hover:bg-brand-navy-deep dark:bg-brand-gold dark:text-gray-900"
                  >
                    {t_lesson('lockedCta')}
                  </Link>
                )}
              </div>
            )}

            {/* Render by type */}
            {!lesson.locked && (<>
            {lesson.type === 'video' && (
              <VideoPlayer
                lesson={lesson}
                progress={progress}
                enrollment={enrollment}
                token={token!}
                onComplete={markComplete}
              />
            )}
            {lesson.type === 'replay' && (
              <VideoPlayer
                lesson={lesson}
                progress={progress}
                enrollment={enrollment}
                token={token!}
                onComplete={markComplete}
              />
            )}
            {lesson.type === 'text' && lesson.content?.documentUrl && (
              <DocumentViewer
                url={lesson.content.documentUrl}
                pdfPreviewUrl={lesson.content.pdfPreviewUrl}
                mimeType={lesson.content.documentType}
                filename={lesson.content.documentName}
                onProgress={(p: number) => { if (p >= 90 && !isCompleted) markComplete(); }}
              />
            )}
            {lesson.type === 'text' && !lesson.content?.documentUrl && (
              <TextRenderer
                lesson={lesson}
                lang={language}
                progress={progress}
                enrollment={enrollment}
                token={token!}
                onComplete={markComplete}
              />
            )}
            {lesson.type === 'quiz' && (
              <QuizEngine
                lesson={lesson}
                lang={language}
                token={token!}
                onSubmitted={() => mutateCtx()}
              />
            )}
            {lesson.type === 'practical' && (
              <div className="rounded-xl bg-white dark:bg-surface-dark-card border border-[var(--border)] p-6">
                <h2 className="text-lg font-semibold mb-3">{t(lesson.title, language)}</h2>
                <div className="prose prose-sm dark:prose-invert max-w-none text-[var(--text-primary)]">
                  <p className="whitespace-pre-line">{t(lesson.content?.description ?? lesson.content?.body, language)}</p>
                </div>
                {!isCompleted && (
                  <button
                    onClick={markComplete}
                    className="mt-4 px-6 py-2 rounded-lg text-sm font-semibold bg-brand-navy text-white hover:bg-brand-navy-deep dark:bg-brand-gold dark:text-gray-900 dark:hover:bg-brand-gold-dark"
                  >
                    {t_lesson('markCompleted')}
                  </button>
                )}
              </div>
            )}
            </>)}

            {/* Next lesson CTA */}
            {isCompleted && nextId && (
              <div className="flex justify-end pt-2">
                <Link
                  href={`/learn/${nextId}`}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-brand-navy text-white hover:bg-brand-navy-deep dark:bg-brand-gold dark:text-gray-900 dark:hover:bg-brand-gold-dark transition-colors"
                >
                  {t_lesson('next')}
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        </main>

        {/* Module sidebar overlay */}
        <AnimatePresence>
          {sidebarOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-40 bg-black/30 lg:hidden"
                onClick={() => setSidebarOpen(false)}
              />
              <motion.aside
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                className={clsx(
                  'fixed right-0 top-12 bottom-0 z-50 w-72 overflow-y-auto',
                  'bg-white dark:bg-surface-dark-card border-l border-[var(--border)]',
                  'lg:static lg:z-auto lg:border-l',
                )}
              >
                <div className="p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {t_lesson('modules')}
                    </h3>
                    <button
                      onClick={() => setSidebarOpen(false)}
                      className="lg:hidden p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800"
                    >
                      <X className="w-4 h-4 text-[var(--text-secondary)]" />
                    </button>
                  </div>

                  <div className="space-y-3">
                    {allModules
                      .sort((a: any, b: any) => a.sort_order - b.sort_order)
                      .map((m: any) => {
                        const lessons = [...(m.lessons ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order);
                        return (
                          <div key={m.id}>
                            <p className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-1.5 px-1">
                              {t(m.title, language)}
                            </p>
                            <div className="space-y-0.5">
                              {lessons.map((l: any) => {
                                const isActive = l.id === lessonId;
                                const Icon = TYPE_ICONS[l.type] || FileText;
                                return (
                                  <Link
                                    key={l.id}
                                    href={`/learn/${l.id}`}
                                    onClick={() => setSidebarOpen(false)}
                                    className={clsx(
                                      'flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs transition-colors',
                                      isActive
                                        ? 'bg-brand-navy/5 dark:bg-brand-navy/20 text-brand-navy dark:text-white font-medium'
                                        : 'text-[var(--text-secondary)] hover:bg-gray-50 dark:hover:bg-gray-800/50',
                                    )}
                                  >
                                    <Icon className="w-3.5 h-3.5 shrink-0" />
                                    <span className="truncate flex-1">{t(l.title, language)}</span>
                                    {l.duration_minutes && (
                                      <span className="text-[10px] shrink-0">{l.duration_minutes}m</span>
                                    )}
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ===========================================================================
// VIDEO PLAYER — HLS, heartbeat, resume, auto-complete at 90%
// ===========================================================================

/** Embeddable player for YouTube and Vimeo links (null for a video file) */
function videoEmbedUrl(url: string): string | null {
  const youtube = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(url);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}?rel=0`;
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return null;
}

function VideoPlayer({
  lesson,
  progress,
  enrollment,
  token,
  onComplete,
}: {
  lesson: any;
  progress: any;
  enrollment: any;
  token: string;
  onComplete: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval>>();
  const completedRef = useRef(false);
  const language = useAuthStore((s) => s.language);
  const t_lesson = useTranslations('lesson');

  // content.videoUrls = { fr, en } holds one recording per language; video_url is the French one
  const videoUrl = t(lesson.content?.videoUrls, language) || lesson.video_url || lesson.content?.videoUrl || '';
  const resumeAt = progress?.last_position_seconds ?? 0;

  // Initialize HLS if needed
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl) return;

    let hls: any = null;

    if (videoUrl.includes('.m3u8')) {
      // Dynamic import of hls.js
      import('hls.js')
        .then((Hls) => {
          const HlsClass = Hls.default || Hls;
          if (HlsClass.isSupported()) {
            hls = new HlsClass();
            hls.loadSource(videoUrl);
            hls.attachMedia(video);
            hls.on(HlsClass.Events.MANIFEST_PARSED, () => {
              if (resumeAt > 0) video.currentTime = resumeAt;
            });
          } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = videoUrl;
            video.addEventListener('loadedmetadata', () => {
              if (resumeAt > 0) video.currentTime = resumeAt;
            }, { once: true });
          }
        })
        .catch(() => {
          // hls.js not installed — fallback to native
          video.src = videoUrl;
          video.addEventListener('loadedmetadata', () => {
            if (resumeAt > 0) video.currentTime = resumeAt;
          }, { once: true });
        });
    } else {
      video.src = videoUrl;
      video.addEventListener('loadedmetadata', () => {
        if (resumeAt > 0) video.currentTime = resumeAt;
      }, { once: true });
    }

    return () => {
      if (hls) hls.destroy();
    };
  }, [videoUrl, resumeAt]);

  // 30s heartbeat
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !enrollment) return;

    heartbeatRef.current = setInterval(() => {
      if (video.paused || video.ended) return;
      learningApi.videoHeartbeat(token, {
        lessonId: lesson.id,
        enrollmentId: enrollment.id,
        position: Math.floor(video.currentTime),
        // Seconds watched since the last beat
        seconds: HEARTBEAT_INTERVAL / 1000,
      }).catch(() => {});
    }, HEARTBEAT_INTERVAL);

    return () => clearInterval(heartbeatRef.current);
  }, [token, lesson.id, enrollment]);

  // Auto-complete at 90%
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleTimeUpdate = () => {
      if (completedRef.current || !video.duration) return;
      if (video.currentTime / video.duration >= AUTO_COMPLETE_THRESHOLD) {
        completedRef.current = true;
        onComplete();
      }
    };

    video.addEventListener('timeupdate', handleTimeUpdate);
    return () => video.removeEventListener('timeupdate', handleTimeUpdate);
  }, [onComplete]);

  const embed = videoUrl ? videoEmbedUrl(videoUrl) : null;
  // Embedded players and videos still to come cannot report progress:
  // the learner marks the lesson done
  const manual = !videoUrl || !!embed;

  return (
    <div className="space-y-3">
      <div className="rounded-xl overflow-hidden bg-black aspect-video">
        {!videoUrl ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-center px-6 bg-gradient-to-br from-brand-navy to-brand-navy-deep text-white">
            <Video className="w-10 h-10 opacity-70" />
            <p className="font-semibold">{t_lesson('videoSoon')}</p>
            <p className="text-sm text-white/70 max-w-md">{t_lesson('videoSoonText')}</p>
          </div>
        ) : embed ? (
          <iframe
            src={embed}
            title={t(lesson.title, language)}
            className="w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <video
            ref={videoRef}
            className="w-full h-full"
            controls
            playsInline
            controlsList="nodownload"
          />
        )}
      </div>
      <h2 className="text-lg font-semibold text-[var(--text-primary)]">
        {t(lesson.title, language)}
      </h2>
      {lesson.content?.description && (
        <p className="text-sm text-[var(--text-secondary)] whitespace-pre-line">
          {t(lesson.content.description, language)}
        </p>
      )}
      {manual && enrollment && !progress?.is_completed && (
        <button
          onClick={onComplete}
          className="px-5 py-2 rounded-lg text-sm font-semibold bg-brand-navy text-white hover:bg-brand-navy-deep dark:bg-brand-gold dark:text-gray-900 dark:hover:bg-brand-gold-dark"
        >
          {t_lesson('markCompleted')}
        </button>
      )}
    </div>
  );
}

// ===========================================================================
// TEXT RENDERER — scroll progress tracking
// ===========================================================================

function TextRenderer({
  lesson,
  lang,
  progress,
  enrollment,
  token,
  onComplete,
}: {
  lesson: any;
  lang: string;
  progress: any;
  enrollment: any;
  token: string;
  onComplete: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const completedRef = useRef(false);
  const t_lesson = useTranslations('lesson');

  const body = t(lesson.content?.body ?? lesson.content?.html ?? lesson.content, lang);

  // Scroll tracking — mark complete when scrolled to 90%
  useEffect(() => {
    const el = containerRef.current;
    if (!el || completedRef.current || progress?.is_completed) return;

    const handleScroll = () => {
      if (completedRef.current) return;
      const scrollPct = (el.scrollTop + el.clientHeight) / el.scrollHeight;
      if (scrollPct >= AUTO_COMPLETE_THRESHOLD) {
        completedRef.current = true;
        onComplete();
      }
    };

    el.addEventListener('scroll', handleScroll);
    // Also check if content fits without scrolling
    if (el.scrollHeight <= el.clientHeight) {
      completedRef.current = true;
      onComplete();
    }
    return () => el.removeEventListener('scroll', handleScroll);
  }, [onComplete, progress]);

  return (
    <div
      className={clsx(
        'rounded-xl bg-white dark:bg-surface-dark-card border border-[var(--border)]',
        'p-6 lg:p-8 max-h-[calc(100vh-7rem)] overflow-y-auto',
      )}
      ref={containerRef}
    >
      <h2 className="text-lg font-semibold text-[var(--text-primary)] mb-4">
        {t(lesson.title, lang)}
      </h2>
      <div
        className="prose prose-sm dark:prose-invert max-w-none text-[var(--text-primary)] leading-relaxed"
        dangerouslySetInnerHTML={{ __html: body }}
      />
      {!progress?.is_completed && (
        <button
          onClick={onComplete}
          className="mt-6 px-6 py-2 rounded-lg text-sm font-semibold bg-brand-navy text-white hover:bg-brand-navy-deep dark:bg-brand-gold dark:text-gray-900 dark:hover:bg-brand-gold-dark"
        >
          {t_lesson('markAsRead')}
        </button>
      )}
    </div>
  );
}

// ===========================================================================
// QUIZ ENGINE — one question at a time, answers scored by the server
// (the player never receives the right answers), then a full review
// ===========================================================================

function QuizEngine({
  lesson,
  lang,
  token,
  onSubmitted,
}: {
  lesson: any;
  lang: string;
  token: string;
  onSubmitted: () => void;
}) {
  const questions: QuizQuestion[] = lesson.content?.questions ?? [];
  const totalTime = lesson.content?.totalTime ?? null; // seconds
  const t_quiz = useTranslations('quiz');

  const [current, setCurrent] = useState(0);
  // Chosen option ids per question (one for a single-answer question)
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [timeLeft, setTimeLeft] = useState<number | null>(totalTime);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState('');

  const q = questions[current];
  const isLast = current + 1 >= questions.length;
  const answeredCount = questions.filter((question) => answers[question.id]?.length).length;

  const choose = (question: QuizQuestion, optionId: string) => setAnswers((prev) => {
    if (!question.multiple) return { ...prev, [question.id]: [optionId] };
    const chosen = prev[question.id] ?? [];
    return { ...prev, [question.id]: chosen.includes(optionId) ? chosen.filter((id) => id !== optionId) : [...chosen, optionId] };
  });

  const submit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const payload = Object.fromEntries(questions
        .filter((question) => answers[question.id]?.length)
        .map((question) => [question.id, question.multiple ? answers[question.id] : answers[question.id][0]]));
      const res = await learningApi.submitQuiz(token, lesson.id, payload) as any;
      setResult(res.data);
      onSubmitted();
    } catch (err: any) {
      setError(err.code === 'NOT_ENROLLED' ? t_quiz('notEnrolled') : (err.message || t_quiz('submitError')));
    } finally {
      setSubmitting(false);
    }
  }, [submitting, token, lesson.id, answers, questions, onSubmitted, t_quiz]);

  // Global timer: time up submits the answers given so far
  useEffect(() => {
    if (timeLeft === null || result) return;
    if (timeLeft <= 0) { submit(); return; }
    const timer = setTimeout(() => setTimeLeft((prev) => (prev === null ? null : prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [timeLeft, result, submit]);

  const restart = () => {
    setCurrent(0);
    setAnswers({});
    setResult(null);
    setError('');
    setTimeLeft(totalTime);
  };

  // ---- No questions ----
  if (questions.length === 0) {
    return (
      <div className="rounded-xl bg-white dark:bg-surface-dark-card border border-[var(--border)] p-6 text-center">
        <HelpCircle className="w-10 h-10 mx-auto text-[var(--text-secondary)] opacity-30 mb-3" />
        <p className="text-[var(--text-secondary)]">{t_quiz('noQuestions')}</p>
      </div>
    );
  }

  // ---- Result + review ----
  if (result) {
    const byId = new Map(result.results.map((r) => [r.questionId, r]));
    return (
      <div className="space-y-4">
        <div className="rounded-xl bg-white dark:bg-surface-dark-card border border-[var(--border)] p-6 text-center space-y-3">
          <div
            className={clsx(
              'w-20 h-20 rounded-full mx-auto flex items-center justify-center text-2xl font-bold',
              result.passed
                ? 'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400'
                : 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400',
            )}
          >
            {result.score}%
          </div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            {result.passed ? t_quiz('congratulations') : t_quiz('tryAgain')}
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {result.passed
              ? t_quiz('passedMessage', { score: result.score, passingScore: result.passingScore })
              : t_quiz('failedMessage', { score: result.score, passingScore: result.passingScore })}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {t_quiz('correctCount', { correct: result.correctCount, total: result.total })}
          </p>
          {!result.passed && (
            <button
              onClick={restart}
              className="px-6 py-2 rounded-lg text-sm font-semibold bg-brand-navy text-white hover:bg-brand-navy-deep dark:bg-brand-gold dark:text-gray-900 dark:hover:bg-brand-gold-dark"
            >
              {t_quiz('restart')}
            </button>
          )}
        </div>

        <div className="rounded-xl bg-white dark:bg-surface-dark-card border border-[var(--border)] divide-y divide-[var(--border)]">
          <h3 className="px-5 py-3 text-sm font-semibold text-[var(--text-primary)]">{t_quiz('review')}</h3>
          {questions.map((question, i) => {
            const r = byId.get(question.id);
            return (
              <div key={question.id} className="px-5 py-4 space-y-2">
                <p className="text-sm font-medium text-[var(--text-primary)] flex items-start gap-2">
                  <span className={clsx(
                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white',
                    r?.correct ? 'bg-green-500' : 'bg-red-500',
                  )}>
                    {r?.correct ? '✓' : '✗'}
                  </span>
                  <span>{i + 1}. {t(question.text, lang)}</span>
                </p>
                <ul className="space-y-1 ps-7">
                  {question.options.map((opt) => {
                    const isRight = !!r?.correctOptionIds?.includes(opt.id);
                    const isChosen = !!r?.chosenOptionIds?.includes(opt.id);
                    return (
                      <li
                        key={opt.id}
                        className={clsx(
                          'text-sm px-3 py-1.5 rounded-lg',
                          isRight && 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400 font-medium',
                          isChosen && !isRight && 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400 line-through',
                          !isRight && !isChosen && 'text-[var(--text-secondary)]',
                        )}
                      >
                        {t(opt.text, lang)}
                        {isChosen && <span className="ms-2 text-[11px] font-normal opacity-80">({t_quiz('yourAnswer')})</span>}
                      </li>
                    );
                  })}
                </ul>
                {r?.explanation && (
                  <p className="ms-7 p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-xs text-blue-700 dark:text-blue-300">
                    {t(r.explanation as any, lang)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---- Question display ----
  return (
    <div className="rounded-xl bg-white dark:bg-surface-dark-card border border-[var(--border)] overflow-hidden">
      {/* Progress + Timer bar */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border)] bg-gray-50/50 dark:bg-gray-800/30">
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          {t_quiz('questionProgress', { current: current + 1, total: questions.length })}
        </span>
        <div className="flex items-center gap-3">
          <div className="flex gap-1">
            {questions.map((question, i) => (
              <button
                key={question.id}
                type="button"
                onClick={() => setCurrent(i)}
                aria-label={t_quiz('questionProgress', { current: i + 1, total: questions.length })}
                className={clsx(
                  'w-2 h-2 rounded-full transition-transform',
                  i === current ? 'bg-brand-navy dark:bg-brand-gold scale-125'
                    : answers[question.id]?.length ? 'bg-brand-navy/50 dark:bg-brand-gold/50'
                    : 'bg-gray-200 dark:bg-gray-700',
                )}
              />
            ))}
          </div>
          {timeLeft !== null && (
            <span className={clsx(
              'flex items-center gap-1 text-xs font-mono font-medium',
              timeLeft < 30 ? 'text-red-500' : 'text-[var(--text-secondary)]',
            )}>
              <Clock className="w-3 h-3" />
              {Math.floor(Math.max(0, timeLeft) / 60)}:{String(Math.max(0, timeLeft) % 60).padStart(2, '0')}
            </span>
          )}
        </div>
      </div>

      <div className="p-5 lg:p-6 space-y-4">
        <h3 className="text-base font-semibold text-[var(--text-primary)]">
          {t(q.text, lang)}
        </h3>
        {q.multiple && <p className="text-xs font-medium text-[var(--text-secondary)]">{t_quiz('multipleHint')}</p>}

        <div className="space-y-2" role={q.multiple ? 'group' : 'radiogroup'}>
          {q.options.map((opt) => {
            const isChosen = !!answers[q.id]?.includes(opt.id);
            return (
              <button
                key={opt.id}
                role={q.multiple ? 'checkbox' : 'radio'}
                aria-checked={isChosen}
                onClick={() => choose(q, opt.id)}
                className={clsx(
                  'w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition-all',
                  isChosen
                    ? 'border-brand-navy bg-brand-navy/5 dark:border-brand-gold dark:bg-brand-gold/10 text-[var(--text-primary)]'
                    : 'border-[var(--border)] text-[var(--text-primary)] hover:border-brand-navy/30 dark:hover:border-brand-gold/30 hover:bg-brand-navy/5 dark:hover:bg-brand-gold/5',
                )}
              >
                <div className="flex items-center gap-3">
                  <div className={clsx(
                    'w-5 h-5 border-2 flex items-center justify-center shrink-0',
                    q.multiple ? 'rounded-md' : 'rounded-full',
                    isChosen ? 'border-brand-navy dark:border-brand-gold' : 'border-gray-300 dark:border-gray-600',
                  )}>
                    {isChosen && (q.multiple
                      ? <Check className="w-3.5 h-3.5 text-brand-navy dark:text-brand-gold" />
                      : <span className="w-2.5 h-2.5 rounded-full bg-brand-navy dark:bg-brand-gold" />)}
                  </div>
                  {t(opt.text, lang)}
                </div>
              </button>
            );
          })}
        </div>

        {error && (
          <p role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-sm text-red-700 dark:text-red-400">{error}</p>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            onClick={() => setCurrent((c) => Math.max(0, c - 1))}
            disabled={current === 0}
            className="px-4 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
          >
            {t_quiz('previous')}
          </button>
          {isLast ? (
            <button
              onClick={submit}
              disabled={submitting || answeredCount === 0}
              className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-sm font-semibold bg-[#00B341] text-white hover:bg-[#009936] disabled:opacity-50 transition-colors"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {t_quiz('submit', { answered: answeredCount, total: questions.length })}
            </button>
          ) : (
            <button
              onClick={() => setCurrent((c) => c + 1)}
              className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-sm font-semibold bg-brand-navy text-white hover:bg-brand-navy-deep dark:bg-brand-gold dark:text-gray-900 dark:hover:bg-brand-gold-dark transition-colors"
            >
              {t_quiz('next')}
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
