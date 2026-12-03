// ============================================================================
// Topnet Solutions Academy — Route Tests: certifying learning paths
// Exam gated on the completion of every required course, scored against the
// drawn questions, one certification per path; GET /paths/:id/me progress.
// SQL is faked by pattern (no real DB).
// ============================================================================
import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import jwt from 'jsonwebtoken';

const TEST_SECRET = 'test-secret-for-paths';
vi.mock('@fastify/rate-limit', () => ({ default: vi.fn() }));

const PATH_ID = '33333333-3333-4333-8333-333333333333';
const ATTEMPT_ID = '44444444-4444-4444-8444-444444444444';

const QUESTIONS: Record<string, any> = {
  q1: { id: 'q1', options: [{ id: 'a', isCorrect: true }, { id: 'b' }], points: 1 },
  q2: { id: 'q2', options: [{ id: 'c', isCorrect: true }, { id: 'd', isCorrect: true }, { id: 'e' }], points: 1 },
};

let state: { remaining: any[]; attempt: any; existingCert: any; pathCourses: any[]; enrollment: any };
const statements: { sql: string; params: any[] }[] = [];

function route(sql: string, params: any[] = []) {
  const s = sql.replace(/\s+/g, ' ').trim();
  statements.push({ sql: s, params });
  if (/FROM academy_core\.learning_paths WHERE id = \$1 AND is_published/.test(s)) return [{ id: PATH_ID, title: {}, passing_score: 80 }];
  if (/FROM academy_core\.learning_paths WHERE id::text = \$1 OR slug = \$1/.test(s)) return [{ id: PATH_ID }];
  if (/SELECT passing_score, title FROM academy_core\.learning_paths/.test(s)) return [{ passing_score: 80, title: {} }];
  if (/FROM academy_core\.learning_path_enrollments WHERE user_id = \$1 AND path_id = \$2/.test(s)) return state.enrollment ? [state.enrollment] : [];
  if (/LEFT JOIN academy_core\.enrollments e ON e\.course_id = lpc\.course_id AND e\.user_id = \$2 AND e\.status = 'completed'/.test(s)) return state.remaining;
  if (/SELECT course_id FROM academy_core\.learning_path_courses/.test(s)) return [{ course_id: 'c1' }];
  if (/JOIN academy_core\.assessments a ON a\.id = q\.assessment_id WHERE a\.course_id = \$1 AND a\.is_final/.test(s)) return Object.values(QUESTIONS).map((q) => ({ ...q, question_text: {}, question_type: 'single_choice' }));
  if (/INSERT INTO academy_core\.assessment_attempts/.test(s)) return [{ id: ATTEMPT_ID, started_at: new Date() }];
  if (/FROM academy_core\.assessment_attempts WHERE id = \$1/.test(s)) return [state.attempt];
  if (/FROM academy_core\.questions WHERE id = \$1/.test(s)) return QUESTIONS[params[0]] ? [QUESTIONS[params[0]]] : [];
  if (/SELECT id, certificate_number, issued_at FROM academy_core\.certifications/.test(s)) return state.existingCert ? [state.existingCert] : [];
  if (/INSERT INTO academy_core\.certifications/.test(s)) return [{ id: 'cert-new', certificate_number: 'TOPNET-PATH-X' }];
  if (/SELECT lpc\.course_id, lpc\.is_required, e\.status, e\.progress_percent/.test(s)) return state.pathCourses;
  return [];
}

vi.mock('@topnet-academy/shared', async (importOriginal) => {
  const original = await importOriginal<typeof import('@topnet-academy/shared')>();
  return {
    ...original,
    query: vi.fn(async (sql: string, params?: any[]) => route(sql, params)),
    queryOne: vi.fn(async (sql: string, params?: any[]) => route(sql, params)[0] ?? null),
    publishEvent: vi.fn().mockResolvedValue(undefined),
  };
});

import { authPlugin } from '@topnet-academy/shared';
import { pathExamRoutes } from '../../packages/academy-assessment/src/routes/path-exam';
import { pathRoutes } from '../../packages/academy-course/src/routes/paths';

const auth = { authorization: `Bearer ${jwt.sign({ sub: 'usr-1', email: 'l@x.cm', role: 'learner', tenantId: 't1', tenantLevel: 'country' }, TEST_SECRET)}` };
const inserted = (re: RegExp) => statements.filter((st) => re.test(st.sql));

describe('Certifying learning paths', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(fastifyJwt, { secret: TEST_SECRET });
    await app.register(authPlugin);
    await app.register(pathExamRoutes);
    await app.register(pathRoutes, { prefix: '/paths' });
    await app.ready();
  });
  afterAll(async () => { await app.close(); });

  beforeEach(() => {
    statements.length = 0;
    state = {
      remaining: [],
      enrollment: { id: 'pe-1', status: 'active' },
      attempt: { id: ATTEMPT_ID, user_id: 'usr-1', path_id: PATH_ID, question_ids: ['q1', 'q2'], submitted_at: null },
      existingCert: null,
      pathCourses: [],
    };
  });

  describe('POST /path-exam/start', () => {
    const start = () => app.inject({ method: 'POST', url: '/path-exam/start', headers: auth, payload: { pathId: PATH_ID } });

    it('refuses the exam while a required course is not completed', async () => {
      state.remaining = [{ course_id: 'c2' }, { course_id: 'c3' }];
      const res = await start();
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ code: 'PATH_COURSES_INCOMPLETE', data: { remaining: 2 } });
      expect(inserted(/INSERT INTO academy_core\.assessment_attempts/)).toHaveLength(0);
    });

    it('records the drawn questions and hides the answers', async () => {
      const res = await start();
      expect(res.statusCode).toBe(200);
      expect(JSON.stringify(res.json().data.questions)).not.toContain('isCorrect');
      expect(inserted(/INSERT INTO academy_core\.assessment_attempts/)[0].params[3]).toEqual(['q1', 'q2']);
    });
  });

  describe('POST /path-exam/submit', () => {
    const submit = (answers: Record<string, unknown>) =>
      app.inject({ method: 'POST', url: '/path-exam/submit', headers: auth, payload: { attemptId: ATTEMPT_ID, answers } });

    it('counts unanswered drawn questions as wrong', async () => {
      const res = await submit({ q1: 'a' });
      expect(res.json().data).toMatchObject({ score: 50, passed: false, totalQuestions: 2 });
      expect(inserted(/INSERT INTO academy_core\.certifications/)).toHaveLength(0);
    });

    it('certifies once all drawn questions are right (several answers too)', async () => {
      const res = await submit({ q1: 'a', q2: ['d', 'c'] });
      expect(res.json().data).toMatchObject({ score: 100, passed: true, certification: { id: 'cert-new' } });
      expect(inserted(/INSERT INTO academy_core\.certifications/)).toHaveLength(1);
    });

    it('does not issue a second certification for the same path', async () => {
      state.existingCert = { id: 'cert-old', certificate_number: 'TOPNET-PATH-OLD' };
      const res = await submit({ q1: 'a', q2: ['c', 'd'] });
      expect(res.json().data.certification).toMatchObject({ id: 'cert-old' });
      expect(inserted(/INSERT INTO academy_core\.certifications/)).toHaveLength(0);
    });
  });

  describe('GET /paths/:id/me', () => {
    it('unlocks the exam once every required course is completed', async () => {
      state.pathCourses = [
        { course_id: 'c1', is_required: true, status: 'completed', progress_percent: '100.00' },
        { course_id: 'c2', is_required: true, status: 'active', progress_percent: '40.00' },
        { course_id: 'c9', is_required: false, status: null, progress_percent: null },
      ];
      let data = (await app.inject({ method: 'GET', url: `/paths/${PATH_ID}/me`, headers: auth })).json().data;
      expect(data).toMatchObject({ enrolled: true, completedRequired: 1, totalRequired: 2, examUnlocked: false });
      expect(data.courses[1]).toEqual({ courseId: 'c2', isRequired: true, status: 'active', progress: 40 });

      state.pathCourses[1] = { ...state.pathCourses[1], status: 'completed' };
      data = (await app.inject({ method: 'GET', url: `/paths/${PATH_ID}/me`, headers: auth })).json().data;
      expect(data.examUnlocked).toBe(true);
    });
  });
});
