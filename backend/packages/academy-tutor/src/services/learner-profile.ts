// ============================================================================
// Learner profile — what the tutor knows about a learner
//
// Built from what the platform already records: enrollments and progress in
// the tutored paths, quizzes the learner struggles with, and the level test
// of the path. Pure: the route loads the rows. The `brief` is the short text
// handed to the model at the start of each conversation.
// ============================================================================

export interface ProfileCourseRow {
  id: string;
  title: string;
  slug: string;
  sortOrder: number;
}

export interface ProfileLessonRow {
  id: string;
  courseId: string;
  title: string;
  type: string;
  moduleSort: number;
  lessonSort: number;
  isRequired: boolean;
  passingScore: number | null; // quizzes
}

export interface ProfileEnrollmentRow {
  courseId: string;
  status: string;
  progressPercent: number;
  startedAt: string | null;
  completedAt: string | null;
}

export interface ProfileProgressRow {
  lessonId: string;
  isCompleted: boolean;
  score: number | null;
  attempts: number;
  updatedAt: string;
}

export interface ProfileTestRow {
  trackName: string;
  score: number;
  skillLevel: string | null;
  submittedAt: string;
  domainScores: Record<string, { pct: number }>;
  domainLabels: Record<string, string>;
}

export interface ProfileInput {
  firstName: string | null;
  paths: string[];
  courses: ProfileCourseRow[];         // the courses of the tutored paths, in path order
  lessons: ProfileLessonRow[];         // the lessons of the courses the learner is enrolled in
  enrollments: ProfileEnrollmentRow[];
  progress: ProfileProgressRow[];
  tests: ProfileTestRow[];             // latest first
  now?: Date;
}

export interface QuizDifficulty {
  lessonId: string;
  courseId: string;
  title: string;
  bestScore: number;
  passingScore: number;
  attempts: number;
  passed: boolean;
}

export interface LearnerProfile {
  firstName: string | null;
  paths: string[];
  courses: Array<{
    id: string;
    title: string;
    status: 'not_enrolled' | 'in_progress' | 'completed' | 'paused' | 'expired';
    progressPercent: number;
    nextLesson: { id: string; title: string } | null;
  }>;
  currentCourseId: string | null;
  difficulties: QuizDifficulty[];
  levelTest: { track: string; score: number; level: string | null; date: string; weakDomains: Array<{ label: string; pct: number }> } | null;
  lastActivityAt: string | null;
  inactiveDays: number | null;
  brief: string;
}

const DEFAULT_PASSING = 70;
const WEAK_DOMAIN_BELOW = 60;
/** A quiz passed only after this many tries still counts as a difficulty */
const HARD_ATTEMPTS = 3;
const DAY_MS = 86_400_000;

function statusOf(e: ProfileEnrollmentRow | undefined): LearnerProfile['courses'][number]['status'] {
  if (!e) return 'not_enrolled';
  if (e.status === 'completed') return 'completed';
  if (e.status === 'paused' || e.status === 'expired') return e.status;
  return 'in_progress';
}

function dateFr(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function buildLearnerProfile(input: ProfileInput): LearnerProfile {
  const now = input.now ?? new Date();
  const enrollment = new Map(input.enrollments.map((e) => [e.courseId, e]));
  const progress = new Map(input.progress.map((p) => [p.lessonId, p]));
  const lessonsOf = new Map<string, ProfileLessonRow[]>();
  for (const l of [...input.lessons].sort((a, b) => a.moduleSort - b.moduleSort || a.lessonSort - b.lessonSort)) {
    lessonsOf.set(l.courseId, [...(lessonsOf.get(l.courseId) ?? []), l]);
  }

  const courses = input.courses.map((c) => {
    const status = statusOf(enrollment.get(c.id));
    const next = status === 'in_progress' || status === 'paused'
      ? (lessonsOf.get(c.id) ?? []).find((l) => !progress.get(l.id)?.isCompleted) ?? null
      : null;
    return {
      id: c.id,
      title: c.title,
      status,
      progressPercent: Math.round(Number(enrollment.get(c.id)?.progressPercent ?? 0)),
      nextLesson: next ? { id: next.id, title: next.title } : null,
    };
  });

  // The course worked on most recently, among those not finished
  const lessonById = new Map(input.lessons.map((l) => [l.id, l]));
  const recent = [...input.progress].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const openIds = new Set(courses.filter((c) => c.status === 'in_progress').map((c) => c.id));
  const currentCourseId = recent.map((p) => lessonById.get(p.lessonId)?.courseId).find((id) => id && openIds.has(id))
    ?? courses.find((c) => c.status === 'in_progress')?.id
    ?? null;

  const difficulties: QuizDifficulty[] = input.progress
    .map((p) => ({ p, lesson: lessonById.get(p.lessonId) }))
    .filter(({ p, lesson }) => lesson?.type === 'quiz' && p.attempts > 0)
    .map(({ p, lesson }) => {
      const passingScore = lesson!.passingScore ?? DEFAULT_PASSING;
      const bestScore = Math.round(Number(p.score ?? 0));
      return { lessonId: p.lessonId, courseId: lesson!.courseId, title: lesson!.title, bestScore, passingScore, attempts: p.attempts, passed: bestScore >= passingScore };
    })
    .filter((d) => !d.passed || d.attempts >= HARD_ATTEMPTS)
    .sort((a, b) => Number(a.passed) - Number(b.passed) || a.bestScore - b.bestScore);

  const test = input.tests[0];
  const levelTest = test
    ? {
      track: test.trackName,
      score: Math.round(Number(test.score)),
      level: test.skillLevel,
      date: test.submittedAt,
      weakDomains: Object.entries(test.domainScores ?? {})
        .filter(([, d]) => Number(d.pct) < WEAK_DOMAIN_BELOW)
        .map(([code, d]) => ({ label: test.domainLabels?.[code] || code, pct: Math.round(Number(d.pct)) }))
        .sort((a, b) => a.pct - b.pct),
    }
    : null;

  const lastActivityAt = recent[0]?.updatedAt ?? null;
  const inactiveDays = lastActivityAt ? Math.floor((now.getTime() - new Date(lastActivityAt).getTime()) / DAY_MS) : null;

  const profile = { firstName: input.firstName, paths: input.paths, courses, currentCourseId, difficulties, levelTest, lastActivityAt, inactiveDays };
  return { ...profile, brief: writeBrief(profile) };
}

/** The profile in a few French sentences, for the model */
export function writeBrief(p: Omit<LearnerProfile, 'brief'>): string {
  const lines: string[] = [];
  lines.push(`Apprenant : ${p.firstName || 'prénom inconnu'}. Parcours suivi : ${p.paths.join(', ') || 'aucun'}.`);

  const current = p.courses.find((c) => c.id === p.currentCourseId);
  const open = p.courses.filter((c) => c.status === 'in_progress' || c.status === 'paused');
  const done = p.courses.filter((c) => c.status === 'completed');
  if (!open.length && !done.length) {
    lines.push('Inscrit à aucun cours du parcours pour le moment.');
  } else {
    if (current) {
      lines.push(`Cours en cours : « ${current.title} » (${current.progressPercent} %${current.nextLesson ? `, prochaine leçon : « ${current.nextLesson.title} »` : ''}).`);
    }
    const others = open.filter((c) => c.id !== p.currentCourseId);
    if (others.length) lines.push(`Autres cours commencés : ${others.map((c) => `« ${c.title} » (${c.progressPercent} %)`).join(', ')}.`);
    if (done.length) lines.push(`Cours terminés : ${done.map((c) => `« ${c.title} »`).join(', ')}.`);
  }

  if (p.difficulties.length) {
    const items = p.difficulties.slice(0, 5).map((d) => (d.passed
      ? `quiz « ${d.title} » réussi après ${d.attempts} essais`
      : `quiz « ${d.title} » pas encore réussi (meilleur score ${d.bestScore} %, seuil ${d.passingScore} %, ${d.attempts} essai${d.attempts > 1 ? 's' : ''})`));
    lines.push(`Difficultés repérées : ${items.join(' ; ')}.`);
  }

  if (p.levelTest) {
    const t = p.levelTest;
    const weak = t.weakDomains.length ? ` Points faibles : ${t.weakDomains.map((d) => `${d.label} (${d.pct} %)`).join(', ')}.` : '';
    lines.push(`Test de niveau « ${t.track} » du ${dateFr(t.date)} : ${t.score} %${t.level ? `, niveau ${t.level}` : ''}.${weak}`);
  }

  if (p.inactiveDays != null) {
    lines.push(p.inactiveDays === 0 ? 'Dernière activité : aujourd’hui.' : `Dernière activité : il y a ${p.inactiveDays} jour${p.inactiveDays > 1 ? 's' : ''}.`);
  }
  return lines.join('\n');
}
