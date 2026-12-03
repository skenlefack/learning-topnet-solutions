// ============================================================================
// Topnet Solutions Academy — Route Tests: course assessment access
// A course assessment needs an enrollment; its final exam (which issues the
// certificate) a completed course. The drawn questions are recorded.
// ============================================================================
import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import jwt from 'jsonwebtoken';

const TEST_SECRET = 'test-secret-for-attempts';
vi.mock('@fastify/rate-limit', () => ({ default: vi.fn() }));

const ASSESSMENT_ID = '55555555-5555-4555-8555-555555555555';
let state: { assessment: any; enrollment: any };
const statements: { sql: string; params: any[] }[] = [];

function route(sql: string, params: any[] = []) {
  const s = sql.replace(/\s+/g, ' ').trim();
  statements.push({ sql: s, params });
  if (/FROM academy_core\.assessments WHERE id = \$1/.test(s)) return [state.assessment];
  if (/FROM academy_core\.enrollments WHERE user_id = \$1 AND course_id = \$2/.test(s)) return state.enrollment ? [state.enrollment] : [];
  if (/SELECT COUNT\(\*\) FROM academy_core\.assessment_attempts/.test(s)) return [{ count: '0' }];
  if (/INSERT INTO academy_core\.assessment_attempts/.test(s)) return [{ id: 'att-1' }];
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
vi.mock('../../packages/academy-assessment/src/services/scoring-engine', () => ({
  selectQuestions: vi.fn().mockResolvedValue({ questions: [{ id: 'q1' }, { id: 'q2' }], questionIds: ['q1', 'q2'] }),
  scoreAttempt: vi.fn(),
}));
vi.mock('../../packages/academy-assessment/src/routes/certifications', () => ({ issueCertification: vi.fn() }));

import { authPlugin } from '@topnet-academy/shared';
import { attemptRoutes } from '../../packages/academy-assessment/src/routes/attempts';

const auth = (role = 'learner') => ({
  authorization: `Bearer ${jwt.sign({ sub: 'usr-1', email: 'l@x.cm', role, tenantId: 't1', tenantLevel: 'country' }, TEST_SECRET)}`,
});

describe('Course assessment access', () => {
  let app: FastifyInstance;
  const start = (role?: string) => app.inject({ method: 'POST', url: '/start', headers: auth(role), payload: { assessmentId: ASSESSMENT_ID } });

  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(fastifyJwt, { secret: TEST_SECRET });
    await app.register(authPlugin);
    await app.register(attemptRoutes);
    await app.ready();
  });
  afterAll(async () => { await app.close(); });

  beforeEach(() => {
    statements.length = 0;
    state = {
      assessment: { id: ASSESSMENT_ID, course_id: 'c1', is_final: true, max_attempts: 3 },
      enrollment: { id: 'enr-1', status: 'completed' },
    };
  });

  it('refuses a learner who is not enrolled in the course', async () => {
    state.enrollment = null;
    const res = await start();
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('NOT_ENROLLED');
  });

  it('opens the final exam only once the course is completed', async () => {
    state.enrollment = { id: 'enr-1', status: 'active' };
    expect((await start()).json().code).toBe('COURSE_NOT_COMPLETED');

    state.assessment.is_final = false;
    expect((await start()).statusCode).toBe(200);
  });

  it('records the drawn questions with the enrollment', async () => {
    expect((await start()).statusCode).toBe(200);
    const insert = statements.find((st) => /INSERT INTO academy_core\.assessment_attempts/.test(st.sql));
    expect(insert?.params).toEqual(['usr-1', ASSESSMENT_ID, 'enr-1', ['q1', 'q2']]);
  });

  it('lets staff take any assessment', async () => {
    state.enrollment = null;
    expect((await start('trainer')).statusCode).toBe(200);
  });
});
