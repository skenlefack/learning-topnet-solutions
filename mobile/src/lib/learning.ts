// ============================================================================
// Topnet Academy mobile — learning data: course outline, lesson player,
// progress, quizzes, path exam and certificates (same endpoints as the website)
// ============================================================================
import { useMutation, useQuery } from '@tanstack/react-query';

import { api, apiData } from '@/lib/api';
import type { LocalText } from '@/lib/content';
import {
  isNetworkError,
  OFFLINE_SUPPORTED,
  offlineCompleted,
  offlineLesson,
  offlineOutline,
  pendingCount,
  queueCompletion,
  refreshOfflineLesson,
} from '@/lib/offline';
import { queryClient } from '@/lib/queries';

export type LessonType = 'video' | 'text' | 'quiz' | 'practical' | 'replay';

export interface OutlineLesson {
  id: string;
  title: LocalText;
  type: LessonType;
  sortOrder: number;
  durationMinutes: number | null;
}

export interface OutlineModule {
  id: string;
  title: LocalText;
  sort_order: number;
  lessons: OutlineLesson[] | null;
}

/** Modules with their lessons (titles and types only for a learner) */
export function useCourseOutline(courseId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['outline', courseId],
    queryFn: async () => {
      let modules: OutlineModule[];
      try {
        modules = await apiData<OutlineModule[]>(`/courses/modules/course/${courseId}`);
      } catch (err) {
        // Offline: the outline of a downloaded course
        const saved = isNetworkError(err) ? await offlineOutline<OutlineModule[]>(courseId!) : null;
        if (!saved) throw err;
        modules = saved;
      }
      return [...modules]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((m) => ({ ...m, lessons: [...(m.lessons ?? [])].sort((a, b) => a.sortOrder - b.sortOrder) }));
    },
    enabled: !!courseId && enabled,
  });
}

export interface LessonProgress {
  lesson_id: string;
  is_completed: boolean;
  score: string | number | null;
  last_position_seconds: number | null;
}

/** Ids of the completed lessons of an enrollment */
export function useCompletedLessons(enrollmentId: string | undefined) {
  return useQuery({
    queryKey: ['course-progress', enrollmentId],
    queryFn: async () => {
      try {
        const rows = await apiData<LessonProgress[]>(`/learning/progress/${enrollmentId}`);
        const done = new Set(rows.filter((r) => r.is_completed).map((r) => r.lesson_id));
        // Completions made offline and not sent yet still count
        if (OFFLINE_SUPPORTED && (await pendingCount()) > 0) {
          for (const id of (await offlineCompleted(enrollmentId!)) ?? []) done.add(id);
        }
        return done;
      } catch (err) {
        const saved = isNetworkError(err) ? await offlineCompleted(enrollmentId!) : null;
        if (!saved) throw err;
        return saved;
      }
    },
    enabled: !!enrollmentId,
    staleTime: 0,
  });
}

/** Quiz as sent to the player: no right answers, no explanations */
export interface QuizQuestion {
  id: string;
  text: LocalText;
  options: { id: string; text: LocalText }[];
  /** Several right answers: the learner ticks them all */
  multiple?: boolean;
}

export interface LessonContent {
  body?: LocalText;
  html?: LocalText;
  description?: LocalText;
  videoUrl?: string;
  /** One recording per language; video_url is the French one */
  videoUrls?: { fr?: string; en?: string };
  documentUrl?: string;
  documentName?: string;
  documentType?: string;
  /** The document saved with a downloaded course */
  localDocumentUri?: string;
  questions?: QuizQuestion[];
  totalTime?: number | null;
  passingScore?: number;
}

export interface LessonContext {
  lesson: {
    id: string;
    title: LocalText;
    type: LessonType;
    content: LessonContent | null;
    video_url: string | null;
    duration_minutes: number | null;
    /** Paid course not owned: the API sends no content */
    locked?: boolean;
  };
  module: { id: string; title: LocalText };
  course: { id: string; slug: string; title: LocalText };
  enrollment: { id: string; status: string } | null;
  progress: LessonProgress | null;
  prev: string | null;
  next: string | null;
  /** Read from the copy kept on the phone (no network) */
  offline?: boolean;
}

export function useLessonContext(lessonId: string | undefined) {
  return useQuery({
    queryKey: ['lesson', lessonId],
    queryFn: async (): Promise<LessonContext> => {
      try {
        const ctx = await apiData<LessonContext>(`/learning/lessons/${lessonId}/context`);
        void refreshOfflineLesson(lessonId!, ctx).catch(() => undefined);
        return ctx;
      } catch (err) {
        // Offline: the copy kept with the downloaded course
        const saved = isNetworkError(err) ? await offlineLesson<LessonContext>(lessonId!) : null;
        if (!saved) throw err;
        return { ...saved, offline: true };
      }
    },
    enabled: !!lessonId,
    staleTime: 0,
  });
}

/** After progress changes: the lesson, the course outline ticks and "My courses" */
function refreshProgress(lessonId: string, enrollmentId: string) {
  void queryClient.invalidateQueries({ queryKey: ['lesson', lessonId] });
  void queryClient.invalidateQueries({ queryKey: ['course-progress', enrollmentId] });
  void queryClient.invalidateQueries({ queryKey: ['enrollments'] });
}

export function useCompleteLesson(lessonId: string, enrollmentId: string | undefined) {
  return useMutation({
    mutationFn: async () => {
      try {
        await api('/learning/progress', { method: 'POST', body: { lessonId, enrollmentId, isCompleted: true } });
      } catch (err) {
        // No network: kept on the phone and sent when the network is back
        if (!(OFFLINE_SUPPORTED && enrollmentId && isNetworkError(err))) throw err;
        await queueCompletion(lessonId, enrollmentId);
      }
    },
    onSuccess: () => enrollmentId && refreshProgress(lessonId, enrollmentId),
  });
}

/** Video position every 30 s (buffered in Redis by the API) */
export function sendVideoHeartbeat(body: {
  lessonId: string;
  enrollmentId: string;
  position: number;
  seconds: number;
}) {
  return api('/learning/progress/video-heartbeat', { method: 'POST', body }).catch(() => undefined);
}

/** Server-side scoring (POST /lessons/:id/quiz/submit) */
export interface QuizResult {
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
    explanation?: LocalText;
  }[];
}

export type Answers = Record<string, string[]>;

/** { questionId: optionId } — or optionIds for a multiple-answer question */
export function answerPayload(questions: { id: string; multiple?: boolean }[], answers: Answers) {
  return Object.fromEntries(
    questions.filter((q) => answers[q.id]?.length).map((q) => [q.id, q.multiple ? answers[q.id] : answers[q.id][0]]),
  );
}

export function useSubmitQuiz(lessonId: string, enrollmentId: string | undefined) {
  return useMutation({
    mutationFn: (payload: Record<string, string | string[]>) =>
      apiData<QuizResult>(`/learning/lessons/${lessonId}/quiz/submit`, {
        method: 'POST',
        body: { answers: payload },
      }),
    onSuccess: () => enrollmentId && refreshProgress(lessonId, enrollmentId),
  });
}

// ---------------------------------------------------------------------------
// Learning paths: enrollment, progress, final exam
// ---------------------------------------------------------------------------

export interface PathMe {
  enrolled: boolean;
  courses: { courseId: string; isRequired: boolean; status: string | null; progress: number | null }[];
  completedRequired: number;
  totalRequired: number;
  examUnlocked: boolean;
  certification: { id: string; certificate_number: string; issued_at: string } | null;
}

export function usePathMe(pathId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['path-me', pathId],
    queryFn: () => apiData<PathMe>(`/courses/paths/${pathId}/me`),
    enabled: !!pathId && enabled,
    staleTime: 0,
  });
}

export function useEnrollPath(pathId: string | undefined) {
  return useMutation({
    mutationFn: () => api(`/courses/paths/${pathId}/enroll`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['path-me', pathId] }),
  });
}

export interface PathExam {
  attemptId: string;
  pathTitle: LocalText;
  passingScore: number | null;
  /** Minutes: 2 per question */
  timeLimit: number;
  questions: { id: string; questionText: LocalText; multiple: boolean; options: { id: string; text: LocalText }[] }[];
}

export interface PathExamResult {
  score: number;
  passed: boolean;
  passingScore: number;
  totalQuestions: number;
  correctAnswers: number;
  certification: { id: string; certificate_number: string } | null;
}

export function startPathExam(pathId: string) {
  return apiData<PathExam>('/assessment/path-exam/start', { method: 'POST', body: { pathId } });
}

export function submitPathExam(attemptId: string, answers: Record<string, string | string[]>) {
  return apiData<PathExamResult>('/assessment/path-exam/submit', { method: 'POST', body: { attemptId, answers } });
}

// ---------------------------------------------------------------------------
// Certificates
// ---------------------------------------------------------------------------

export interface Certification {
  id: string;
  certificate_number: string;
  status: string;
  level: string | null;
  issued_at: string | null;
  expires_at: string | null;
  pdf_url: string | null;
  /** Course title, or the path's title for a path certificate */
  course_title: LocalText;
  course_id: string | null;
  path_id: string | null;
}

export function useCertifications(enabled: boolean) {
  return useQuery({
    queryKey: ['certifications'],
    queryFn: () => apiData<Certification[]>('/assessment/certifications'),
    enabled,
  });
}
