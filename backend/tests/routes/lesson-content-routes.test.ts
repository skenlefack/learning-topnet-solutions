// ============================================================================
// Topnet Solutions Academy — Route Tests: lesson content access and quizzes
// Lesson player context (content gated), progress ownership, server-side
// quiz scoring. SQL is faked by pattern (no real DB).
// ============================================================================
import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import jwt from 'jsonwebtoken';

const TEST_SECRET = 'test-secret-for-lesson-content';

vi.mock('@fastify/rate-limit', () => ({ default: vi.fn() }));

const QUIZ = {
  passingScore: 50,
  questions: [
    { id: 'q1', text: { fr: 'Q1' }, explanation: { fr: 'car' }, options: [{ id: 'a', text: { fr: 'A' }, isCorrect: true }, { id: 'b', text: { fr: 'B' } }] },
    { id: 'q2', text: { fr: 'Q2' }, options: [{ id: 'c', text: { fr: 'C' } }, { id: 'd', text: { fr: 'D' }, isCorrect: true }] },
    { id: 'q3', text: { fr: 'Q3' }, options: [{ id: 'e', text: { fr: 'E' }, isCorrect: true }, { id: 'f', text: { fr: 'F' }, isCorrect: true }, { id: 'g', text: { fr: 'G' } }] },
  ],
};

let state: { lesson: any; course: any; enrollment: any; progressTarget: any; previous: any };
const statements: { sql: string; params: any[] }[] = [];

function route(sql: string, params: any[] = []) {
  const s = sql.replace(/\s+/g, ' ').trim();
  statements.push({ sql: s, params });
  if (/FROM academy_core\.enrollments e JOIN academy_core\.modules m/.test(s)) return state.progressTarget ? [state.progressTarget] : [];
  if (/FROM academy_core\.lessons l JOIN academy_core\.modules m ON m\.id = l\.module_id WHERE l\.id = \$1/.test(s)) return state.lesson ? [state.lesson] : [];
  if (/FROM academy_core\.courses WHERE id = \$1/.test(s)) return state.course ? [state.course] : [];
  if (/FROM academy_core\.enrollments WHERE user_id = \$1 AND course_id = \$2/.test(s)) return state.enrollment ? [state.enrollment] : [];
  if (/SELECT is_completed FROM academy_core\.progress_tracking/.test(s)) return state.previous ? [state.previous] : [];
  if (/INSERT INTO academy_core\.progress_tracking/.test(s)) return [{ id: 'pt-1' }];
  if (/SELECT l\.id, l\.sort_order/.test(s)) return [{ id: state.lesson?.id }];
  return [];
}

vi.mock('@topnet-academy/shared', async (importOriginal) => {
  const original = await importOriginal<typeof import('@topnet-academy/shared')>();
  return {
    ...original,
    query: vi.fn(async (sql: string, params?: any[]) => route(sql, params)),
    queryOne: vi.fn(async (sql: string, params?: any[]) => route(sql, params)[0] ?? null),
    publishEvent: vi.fn().mockResolvedValue(undefined),
    getRedis: vi.fn().mockReturnValue({}),
  };
});

const recalculateProgress = vi.fn().mockResolvedValue(undefined);
vi.mock('../../packages/academy-learning/src/services/progression-engine', () => ({
  recalculateProgress: (...args: any[]) => recalculateProgress(...args),
  updateStreak: vi.fn().mockResolvedValue(undefined),
}));

import { authPlugin } from '@topnet-academy/shared';
import progressRoutes from '../../packages/academy-learning/src/routes/progress';

const LESSON_ID = '11111111-1111-4111-8111-111111111111';
const ENROLLMENT_ID = '22222222-2222-4222-8222-222222222222';

const token = (over: Record<string, unknown> = {}) => jwt.sign(
  { sub: 'usr-1', email: 'l@x.cm', role: 'learner', tenantId: 't1', tenantLevel: 'country', ...over },
  TEST_SECRET, { expiresIn: '1h' },
);
const auth = (over?: Record<string, unknown>) => ({ authorization: `Bearer ${token(over)}` });

describe('Lesson content and quiz routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(fastifyJwt, { secret: TEST_SECRET });
    await app.register(authPlugin);
    await app.register(progressRoutes);
    await app.ready();
  });
  afterAll(async () => { await app.close(); });

  beforeEach(() => {
    statements.length = 0;
    recalculateProgress.mockClear();
    state = {
      lesson: { id: LESSON_ID, type: 'quiz', content: QUIZ, video_url: null, module_id: 'm1', course_id: 'c1', module_title: {}, module_sort: 0 },
      course: { id: 'c1', is_paid: true, created_by: 'author-1' },
      enrollment: { id: ENROLLMENT_ID, status: 'active' },
      progressTarget: { type: 'quiz' },
      previous: null,
    };
  });

  describe('GET /lessons/:id/context', () => {
    const context = (headers = auth()) => app.inject({ method: 'GET', url: `/lessons/${LESSON_ID}/context`, headers });

    it('hides the quiz answers from an enrolled learner', async () => {
      const lesson = (await context()).json().data.lesson;
      expect(lesson.content.questions).toHaveLength(3);
      expect(JSON.stringify(lesson.content)).not.toContain('isCorrect');
      expect(lesson.content.questions[0].explanation).toBeUndefined();
      // Several right answers: the player shows checkboxes
      expect(lesson.content.questions.map((q: any) => q.multiple)).toEqual([undefined, undefined, true]);
    });

    it('gives no content of a paid course without enrollment', async () => {
      state.enrollment = null;
      state.lesson = { ...state.lesson, type: 'text', content: { body: '<p>secret</p>' }, video_url: 'https://v' };
      const lesson = (await context()).json().data.lesson;
      expect(lesson).toMatchObject({ content: null, video_url: null, locked: true });
    });

    it('keeps a free course readable without enrollment', async () => {
      state.enrollment = null;
      state.course.is_paid = false;
      state.lesson = { ...state.lesson, type: 'text', content: { body: '<p>open</p>' } };
      expect((await context()).json().data.lesson.content).toEqual({ body: '<p>open</p>' });
    });

    it('shows the answers to staff', async () => {
      state.enrollment = null;
      const lesson = (await context(auth({ role: 'trainer' }))).json().data.lesson;
      expect(lesson.content.questions[0].options[0].isCorrect).toBe(true);
    });
  });

  describe('POST /lessons/:id/quiz/submit', () => {
    const submit = (answers: Record<string, string>) => app.inject({
      method: 'POST', url: `/lessons/${LESSON_ID}/quiz/submit`, headers: auth(), payload: { answers },
    });

    it('scores on the server and completes the lesson when passed', async () => {
      const res = await submit({ q1: 'a', q2: 'c', q3: ['f', 'e'] });
      expect(res.statusCode).toBe(200);
      expect(res.json().data).toMatchObject({ score: 67, passed: true, correctCount: 2, total: 3 });
      expect(res.json().data.results[1]).toMatchObject({ questionId: 'q2', correct: false, correctOptionIds: ['d'] });
      expect(res.json().data.results[2]).toMatchObject({ questionId: 'q3', correct: true, chosenOptionIds: ['f', 'e'] });

      const insert = statements.find((st) => /INSERT INTO academy_core\.progress_tracking/.test(st.sql));
      expect(insert?.params).toEqual(['usr-1', LESSON_ID, ENROLLMENT_ID, true, 67]);
      expect(recalculateProgress).toHaveBeenCalledWith(ENROLLMENT_ID);
    });

    it('counts a multiple-answer question wrong unless exactly its right answers are chosen', async () => {
      const res = await submit({ q1: 'b', q2: 'c', q3: ['e'] });
      expect(res.json().data.results[2]).toMatchObject({ correct: false, correctOptionIds: ['e', 'f'] });
      expect((await submit({ q3: ['e', 'f', 'g'] })).json().data.results[2].correct).toBe(false);
    });

    it('records a failed attempt without completing the lesson', async () => {
      const res = await submit({ q1: 'b', q2: 'c' });
      expect(res.json().data).toMatchObject({ score: 0, passed: false });
      const insert = statements.find((st) => /INSERT INTO academy_core\.progress_tracking/.test(st.sql));
      expect(insert?.params[3]).toBe(false);
      expect(recalculateProgress).not.toHaveBeenCalled();
    });

    it('refuses a learner who is not enrolled', async () => {
      state.enrollment = null;
      const res = await submit({ q1: 'a', q2: 'd' });
      expect(res.statusCode).toBe(403);
      expect(statements.some((st) => /INSERT INTO academy_core\.progress_tracking/.test(st.sql))).toBe(false);
    });

    it('answers 404 for a lesson that is not a quiz', async () => {
      state.lesson.type = 'text';
      expect((await submit({})).statusCode).toBe(404);
    });
  });

  describe('POST /progress', () => {
    const progress = (payload: Record<string, unknown>) => app.inject({
      method: 'POST', url: '/progress', headers: auth(),
      payload: { lessonId: LESSON_ID, enrollmentId: ENROLLMENT_ID, ...payload },
    });

    it('refuses an enrollment that is not the caller\'s (or a lesson of another course)', async () => {
      state.progressTarget = null;
      expect((await progress({ isCompleted: true })).statusCode).toBe(404);
    });

    it('ignores a completion or score sent for a quiz lesson', async () => {
      await progress({ isCompleted: true, score: 100 });
      const insert = statements.find((st) => /INSERT INTO academy_core\.progress_tracking/.test(st.sql));
      expect(insert?.params[5]).toBeUndefined();
      expect(insert?.params[6]).toBeUndefined();
      expect(recalculateProgress).not.toHaveBeenCalled();
    });

    it('still completes other lessons', async () => {
      state.progressTarget = { type: 'text' };
      await progress({ isCompleted: true });
      const insert = statements.find((st) => /INSERT INTO academy_core\.progress_tracking/.test(st.sql));
      expect(insert?.params[5]).toBe(true);
      expect(recalculateProgress).toHaveBeenCalledWith(ENROLLMENT_ID);
    });
  });
});
