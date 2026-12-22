// ============================================================================
// Tutor Routes
// GET  /search                      — course passages answering a question
// GET  /profile                     — what the tutor knows about the learner
// GET  /learners/:userId/profile    — same, for staff following a learner
// GET  /admin/status                — index and AI server state (admin)
// POST /admin/reindex               — index the tutored paths again (admin)
// ============================================================================
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  query, queryOne, validateBody, BearerSecurity, isStaffRole, canReadCourseContent,
} from '@topnet-academy/shared';
import { runtime } from '../services/runtime';
import { buildLearnerProfile, type LearnerProfile } from '../services/learner-profile';

const ACCESS_STATUSES = ['active', 'paused', 'completed'];
const ADMIN_ROLES = ['admin_country', 'admin_rec', 'admin_continental'] as const;

const searchSchema = z.object({
  q: z.string().trim().min(2).max(500),
  courseId: z.string().uuid().optional(),
  k: z.coerce.number().int().min(1).max(12).default(6),
});

const iso = (d: any): string => (d instanceof Date ? d.toISOString() : String(d));

async function loadLearnerProfile(userId: string, categories: string[]): Promise<LearnerProfile> {
  const [user, courses] = await Promise.all([
    queryOne<{ first_name: string | null }>(`SELECT first_name FROM academy_core.users WHERE id = $1`, [userId]),
    query<any>(
      `SELECT c.id, COALESCE(c.title->>'fr', c.title->>'en', '') AS title, c.slug, c.sort_order
       FROM academy_core.courses c
       JOIN academy_core.course_categories k ON k.id = c.category_id
       WHERE k.name->>'fr' = ANY($1) AND c.status = 'published'
       ORDER BY c.sort_order, c.created_at`,
      [categories],
    ),
  ]);
  const courseIds = courses.map((c) => c.id);

  const [enrollments, tests] = await Promise.all([
    courseIds.length
      ? query<any>(
        `SELECT course_id, status::text AS status, progress_percent, started_at, completed_at
         FROM academy_core.enrollments WHERE user_id = $1 AND course_id = ANY($2)`,
        [userId, courseIds],
      )
      : [],
    query<any>(
      `SELECT COALESCE(st.name->>'fr', st.code) AS track_name, a.score, a.skill_level, a.submitted_at,
              a.domain_scores, st.domains
       FROM academy_core.assessment_attempts a
       JOIN academy_core.skill_tracks st ON st.id = a.skill_track_id
       WHERE a.user_id = $1 AND a.submitted_at IS NOT NULL AND st.metadata->>'category' = ANY($2)
       ORDER BY a.submitted_at DESC LIMIT 1`,
      [userId, categories],
    ),
  ]);

  // Lessons and progress only for the courses the learner is enrolled in
  const enrolledIds = enrollments.map((e) => e.course_id);
  const [lessons, progress] = enrolledIds.length
    ? await Promise.all([
      query<any>(
        `SELECT l.id, m.course_id, COALESCE(l.title->>'fr', l.title->>'en', '') AS title, l.type::text AS type,
                m.sort_order AS module_sort, l.sort_order AS lesson_sort, l.is_required,
                CASE WHEN jsonb_typeof(l.content->'passingScore') = 'number' THEN (l.content->>'passingScore')::numeric END AS passing_score
         FROM academy_core.lessons l JOIN academy_core.modules m ON m.id = l.module_id
         WHERE m.course_id = ANY($1)`,
        [enrolledIds],
      ),
      query<any>(
        `SELECT p.lesson_id, p.is_completed, p.score, p.attempts, p.updated_at
         FROM academy_core.progress_tracking p
         JOIN academy_core.lessons l ON l.id = p.lesson_id
         JOIN academy_core.modules m ON m.id = l.module_id
         WHERE p.user_id = $1 AND m.course_id = ANY($2)`,
        [userId, enrolledIds],
      ),
    ])
    : [[], []];

  return buildLearnerProfile({
    firstName: user?.first_name ?? null,
    paths: categories,
    courses: courses.map((c) => ({ id: c.id, title: c.title, slug: c.slug, sortOrder: c.sort_order ?? 0 })),
    lessons: lessons.map((l) => ({
      id: l.id,
      courseId: l.course_id,
      title: l.title,
      type: l.type,
      moduleSort: l.module_sort ?? 0,
      lessonSort: l.lesson_sort ?? 0,
      isRequired: l.is_required !== false,
      passingScore: l.passing_score == null ? null : Number(l.passing_score),
    })),
    enrollments: enrollments.map((e) => ({
      courseId: e.course_id,
      status: e.status,
      progressPercent: Number(e.progress_percent) || 0,
      startedAt: e.started_at ? iso(e.started_at) : null,
      completedAt: e.completed_at ? iso(e.completed_at) : null,
    })),
    progress: progress.map((p) => ({
      lessonId: p.lesson_id,
      isCompleted: !!p.is_completed,
      score: p.score == null ? null : Number(p.score),
      attempts: p.attempts ?? 0,
      updatedAt: iso(p.updated_at),
    })),
    tests: tests.map((t) => ({
      trackName: t.track_name,
      score: Number(t.score) || 0,
      skillLevel: t.skill_level,
      submittedAt: iso(t.submitted_at),
      domainScores: t.domain_scores || {},
      domainLabels: t.domains || {},
    })),
  });
}

export async function tutorRoutes(app: FastifyInstance) {

  // GET /search — the passages of the tutored paths closest to a question
  app.get('/search', {
    schema: {
      summary: 'Course passages answering a question',
      description: 'Semantic search over the indexed lessons. Passages of a course the learner cannot read come back without their text (locked).',
      tags: ['Tutor'],
      security: BearerSecurity,
      querystring: {
        type: 'object',
        properties: {
          q: { type: 'string', minLength: 2, maxLength: 500 },
          courseId: { type: 'string', format: 'uuid' },
          k: { type: 'integer', minimum: 1, maximum: 12 },
        },
        required: ['q'],
      },
    },
    preHandler: [app.authenticate],
  }, async (req: any, reply) => {
    const { q, courseId, k } = validateBody(searchSchema, req.query);
    if (runtime.store.size === 0) {
      return reply.code(503).send({ success: false, error: 'The course index is empty', code: 'INDEX_EMPTY' });
    }

    let vector: number[];
    try {
      vector = await runtime.embedder.embedQuery(q);
    } catch (err: any) {
      req.log.warn({ err: err.message }, 'embedding server unavailable');
      return reply.code(503).send({ success: false, error: 'The AI server is unavailable', code: 'AI_UNAVAILABLE' });
    }
    const hits = runtime.store.search(vector, q, { k, courseId });

    // Text only from the courses the learner may read; the others only say where the answer is
    const userId = req.user.sub;
    const ids = [...new Set(hits.map((h) => h.course.id))];
    let readable = new Set(ids);
    if (!isStaffRole(req.user.role) && ids.length) {
      const rows = await query<any>(
        `SELECT c.id, c.is_paid, c.created_by, e.status::text AS enrollment_status
         FROM academy_core.courses c
         LEFT JOIN academy_core.enrollments e ON e.course_id = c.id AND e.user_id = $2
         WHERE c.id = ANY($1)`,
        [ids, userId],
      );
      readable = new Set(rows
        .filter((r) => canReadCourseContent({ userId, role: req.user.role, course: r, enrolled: ACCESS_STATUSES.includes(r.enrollment_status) }))
        .map((r) => r.id));
    }

    return reply.send({
      success: true,
      data: {
        query: q,
        model: runtime.embedder.model,
        hits: hits.map((h) => (readable.has(h.course.id)
          ? { ...h, locked: false }
          : { ...h, text: null, locked: true })),
      },
    });
  });

  // GET /profile — the learner's own profile
  app.get('/profile', {
    schema: { summary: 'What the tutor knows about the learner', tags: ['Tutor'], security: BearerSecurity },
    preHandler: [app.authenticate],
  }, async (req: any, reply) => {
    return reply.send({ success: true, data: await loadLearnerProfile(req.user.sub, runtime.config.categories) });
  });

  // GET /learners/:userId/profile — trainers and admins following a learner
  app.get('/learners/:userId/profile', {
    schema: {
      summary: 'Profile of a learner, for staff',
      tags: ['Tutor'],
      security: BearerSecurity,
      params: { type: 'object', properties: { userId: { type: 'string', format: 'uuid' } }, required: ['userId'] },
    },
    preHandler: [app.authenticate, app.requireRole('trainer', ...ADMIN_ROLES)],
  }, async (req: any, reply) => {
    const exists = await queryOne(`SELECT 1 FROM academy_core.users WHERE id = $1`, [req.params.userId]);
    if (!exists) return reply.code(404).send({ success: false, error: 'Learner not found' });
    return reply.send({ success: true, data: await loadLearnerProfile(req.params.userId, runtime.config.categories) });
  });

  // GET /admin/status — what is indexed, and whether the AI server answers
  app.get('/admin/status', {
    schema: { summary: 'Tutor index and AI server state', tags: ['Tutor'], security: BearerSecurity },
    preHandler: [app.authenticate, app.requireRole(...ADMIN_ROLES)],
  }, async (_req, reply) => {
    const perCourse = await query<any>(
      `SELECT c.id, COALESCE(c.title->>'fr', '') AS title, t.model, count(*)::int AS passages, max(t.updated_at) AS updated_at
       FROM academy_core.tutor_chunks t JOIN academy_core.courses c ON c.id = t.course_id
       GROUP BY c.id, c.title, c.sort_order, t.model ORDER BY c.sort_order`,
    );
    let ai: { ok: boolean; dims?: number; error?: string };
    try {
      ai = { ok: true, dims: (await runtime.embedder.embedQuery('test')).length };
    } catch (err: any) {
      ai = { ok: false, error: err.message };
    }
    return reply.send({
      success: true,
      data: {
        categories: runtime.config.categories,
        aiBaseUrl: runtime.config.aiBaseUrl,
        model: runtime.embedder.model,
        ai,
        loaded: { passages: runtime.store.size, dims: runtime.store.dims, at: runtime.loadedAt },
        indexing: runtime.indexing,
        courses: perCourse,
      },
    });
  });

  // POST /admin/reindex — runs in the background; follow it with /admin/status
  app.post('/admin/reindex', {
    schema: { summary: 'Index the tutored paths again', tags: ['Tutor'], security: BearerSecurity },
    preHandler: [app.authenticate, app.requireRole(...ADMIN_ROLES)],
  }, async (req: any, reply) => {
    if (runtime.indexing.running) {
      return reply.code(409).send({ success: false, error: 'Indexing already running', data: runtime.indexing });
    }
    runtime.reindex()
      .then((stats) => req.log.info({ stats }, 'tutor index refreshed'))
      .catch((err) => req.log.error({ err: err.message }, 'tutor indexing failed'));
    return reply.code(202).send({ success: true, data: runtime.indexing });
  });
}
