// ============================================================================
// Topnet Solutions Academy — Lesson content access and quiz scoring
// Pure helpers shared by academy-course (lesson API) and academy-learning
// (lesson player, quiz submission): the routes load the rows, these decide.
// ============================================================================

/** Roles that author or administer courses: they see every lesson in full */
export const STAFF_ROLES = ['trainer', 'admin_country', 'admin_rec', 'admin_continental'];

export function isStaffRole(role?: string | null): boolean {
  return !!role && STAFF_ROLES.includes(role);
}

/**
 * Whether a user may read a course's lesson content: staff, the course
 * author, anyone enrolled, and anyone for a free course.
 */
export function canReadCourseContent(params: {
  userId: string;
  role?: string | null;
  course: { is_paid?: boolean | null; created_by?: string | null };
  enrolled: boolean;
}): boolean {
  const { userId, role, course, enrolled } = params;
  return isStaffRole(role) || course.created_by === userId || enrolled || !course.is_paid;
}

/** Quiz content without the answers: right options and explanations stay on the server */
export function quizWithoutAnswers(content: any): any {
  if (!content || !Array.isArray(content.questions)) return content;
  return {
    ...content,
    questions: content.questions.map((q: any) => {
      const { explanation: _explanation, ...question } = q;
      return {
        ...question,
        options: (Array.isArray(q.options) ? q.options : []).map((o: any) => {
          const { isCorrect: _isCorrect, ...option } = o;
          return option;
        }),
      };
    }),
  };
}

/**
 * The lesson as a learner may see it: no content when locked (paid course
 * without enrollment), quiz answers removed for everyone but staff.
 */
export function lessonForViewer<T extends { type?: string; content?: any; video_url?: any }>(
  lesson: T,
  params: { canRead: boolean; staff: boolean },
): T & { locked?: boolean } {
  if (!params.canRead) return { ...lesson, content: null, video_url: null, locked: true };
  if (lesson.type === 'quiz' && !params.staff) return { ...lesson, content: quizWithoutAnswers(lesson.content) };
  return lesson;
}

export interface QuizQuestionResult {
  questionId: string;
  chosenOptionId: string | null;
  correct: boolean;
  correctOptionId: string | null;
  explanation?: unknown;
}

export interface QuizScore {
  score: number;
  passed: boolean;
  passingScore: number;
  correctCount: number;
  total: number;
  results: QuizQuestionResult[];
}

/** Scores answers ({ questionId: optionId }) against the stored quiz */
export function scoreQuiz(content: any, answers: Record<string, string>): QuizScore {
  const questions: any[] = Array.isArray(content?.questions) ? content.questions : [];
  const passingScore = Number.isFinite(content?.passingScore) ? Number(content.passingScore) : 70;
  const results = questions.map((q) => {
    const questionId = String(q.id);
    const right = (Array.isArray(q.options) ? q.options : []).find((o: any) => o.isCorrect);
    const chosen = answers[questionId] ?? null;
    return {
      questionId,
      chosenOptionId: chosen,
      correct: !!right && chosen === String(right.id),
      correctOptionId: right ? String(right.id) : null,
      ...(q.explanation ? { explanation: q.explanation } : {}),
    };
  });
  const correctCount = results.filter((r) => r.correct).length;
  const score = results.length ? Math.round((correctCount / results.length) * 100) : 0;
  return { score, passed: results.length > 0 && score >= passingScore, passingScore, correctCount, total: results.length, results };
}
