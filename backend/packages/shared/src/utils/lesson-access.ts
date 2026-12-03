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

/** Ids of a question's right options */
function rightOptionIds(q: any): string[] {
  return (Array.isArray(q?.options) ? q.options : []).filter((o: any) => o.isCorrect).map((o: any) => String(o.id));
}

/**
 * Quiz content without the answers: right options and explanations stay on
 * the server. A question with several right answers is flagged `multiple`
 * so the player shows checkboxes.
 */
export function quizWithoutAnswers(content: any): any {
  if (!content || !Array.isArray(content.questions)) return content;
  return {
    ...content,
    questions: content.questions.map((q: any) => {
      const { explanation: _explanation, ...question } = q;
      return {
        ...question,
        ...(rightOptionIds(q).length > 1 ? { multiple: true } : {}),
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
  /** Chosen options (one for a single-answer question) */
  chosenOptionIds: string[];
  correct: boolean;
  correctOptionIds: string[];
  explanation?: unknown;
}

/** Answer to one question: an option id, or several for a multiple-answer question */
export type QuizAnswer = string | string[];

export interface QuizScore {
  score: number;
  passed: boolean;
  passingScore: number;
  correctCount: number;
  total: number;
  results: QuizQuestionResult[];
}

/**
 * Scores answers ({ questionId: optionId | optionId[] }) against the stored
 * quiz. A question is right when exactly its right options are chosen.
 */
export function scoreQuiz(content: any, answers: Record<string, QuizAnswer>): QuizScore {
  const questions: any[] = Array.isArray(content?.questions) ? content.questions : [];
  const passingScore = Number.isFinite(content?.passingScore) ? Number(content.passingScore) : 70;
  const results = questions.map((q) => {
    const questionId = String(q.id);
    const right = rightOptionIds(q);
    const answer = answers[questionId];
    const chosen = [...new Set((Array.isArray(answer) ? answer : answer ? [answer] : []).map(String))];
    return {
      questionId,
      chosenOptionIds: chosen,
      correct: right.length > 0 && chosen.length === right.length && chosen.every((id) => right.includes(id)),
      correctOptionIds: right,
      ...(q.explanation ? { explanation: q.explanation } : {}),
    };
  });
  const correctCount = results.filter((r) => r.correct).length;
  const score = results.length ? Math.round((correctCount / results.length) * 100) : 0;
  return { score, passed: results.length > 0 && score >= passingScore, passingScore, correctCount, total: results.length, results };
}
