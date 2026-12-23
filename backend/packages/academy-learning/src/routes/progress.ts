// ============================================================================
// Topnet Solutions Academy — Progress Routes
// GET  /progress/:enrollmentId   — detailed progress for an enrollment
// POST /progress                 — update lesson progress (standard)
// POST /progress/video-heartbeat — high-frequency video position (Redis buffer)
// GET  /progress/resume/:lessonId — last video playback position
// GET  /lessons/:lessonId/context — lesson player data (content gated)
// POST /lessons/:lessonId/quiz/submit — server-side quiz scoring
// ============================================================================
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  query, queryOne, publishEvent, TOPICS,
  getRedis, validateBody, uuidSchema,
  UuidParamNamed, BearerSecurity,
  isStaffRole, canReadCourseContent, lessonForViewer, scoreQuiz,
} from '@topnet-academy/shared';
import { recalculateProgress, updateStreak } from '../services/progression-engine';

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const progressBodySchema = z.object({
  lessonId: uuidSchema,
  enrollmentId: uuidSchema,
  timeSpentSeconds: z.number().int().min(0).optional(),
  lastPositionSeconds: z.number().int().min(0).optional(),
  isCompleted: z.boolean().optional(),
  score: z.number().min(0).max(100).optional(),
});

const quizSubmitSchema = z.object({
  // { questionId: chosen optionId, or optionIds for a multiple-answer question }
  answers: z.record(z.union([z.string().max(100), z.array(z.string().max(100)).max(10)])),
});

/** Enrollments that give access to a course's content */
const ACCESS_STATUSES = ['active', 'paused', 'completed'];

const heartbeatBodySchema = z.object({
  lessonId: uuidSchema,
  enrollmentId: uuidSchema,
  seconds: z.number().int().min(0),
  position: z.number().int().min(0),
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

export default async function progressRoutes(app: FastifyInstance) {

  // -------------------------------------------------------------------------
  // GET /progress/:enrollmentId — per-lesson progress for an enrollment
  // -------------------------------------------------------------------------
  app.get<{ Params: { enrollmentId: string } }>(
    '/progress/:enrollmentId',
    {
      preHandler: [app.authenticate],
      schema: {
        summary: 'Get per-lesson progress for an enrollment',
        tags: ['Progress'],
        security: BearerSecurity,
        params: UuidParamNamed('enrollmentId'),
      },
    },
    async (req, reply) => {
      const progress = await query(`
        SELECT
          pt.*,
          l.title  AS lesson_title,
          l.type   AS lesson_type,
          l.duration_minutes,
          m.title  AS module_title,
          m.sort_order AS module_order
        FROM academy_core.progress_tracking pt
        JOIN academy_core.lessons l ON l.id = pt.lesson_id
        JOIN academy_core.modules m ON m.id = l.module_id
        WHERE pt.enrollment_id = $1
          AND (pt.user_id = $2 OR $3)
        ORDER BY m.sort_order, l.sort_order
      `, [req.params.enrollmentId, req.user.sub, isStaffRole(req.user.role)]);

      return reply.send({ success: true, data: progress });
    },
  );

  // -------------------------------------------------------------------------
  // POST /progress — standard lesson progress update (writes to DB)
  // -------------------------------------------------------------------------
  app.post(
    '/progress',
    {
      preHandler: [app.authenticate],
      schema: {
        summary: 'Update lesson progress',
        tags: ['Progress'],
        security: BearerSecurity,
        body: {
          type: 'object' as const,
          required: ['lessonId', 'enrollmentId'],
          properties: {
            lessonId: { type: 'string', format: 'uuid' },
            enrollmentId: { type: 'string', format: 'uuid' },
            timeSpentSeconds: { type: 'integer', minimum: 0 },
            lastPositionSeconds: { type: 'integer', minimum: 0 },
            isCompleted: { type: 'boolean' },
            score: { type: 'number', minimum: 0, maximum: 100 },
          },
        },
      },
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const body = validateBody(progressBodySchema, req.body);

      const target = await queryOne<{ type: string }>(
        `SELECT l.type
         FROM academy_core.enrollments e
         JOIN academy_core.modules m ON m.course_id = e.course_id
         JOIN academy_core.lessons l ON l.module_id = m.id
         WHERE e.id = $1 AND e.user_id = $2 AND l.id = $3`,
        [body.enrollmentId, req.user.sub, body.lessonId],
      );
      if (!target) {
        return reply.code(404).send({ success: false, error: 'Enrollment or lesson not found' });
      }
      // A quiz is completed (and scored) only by POST /lessons/:id/quiz/submit
      if (target.type === 'quiz') {
        body.isCompleted = undefined;
        body.score = undefined;
      }

      const progress = await queryOne(`
        INSERT INTO academy_core.progress_tracking
          (user_id, lesson_id, enrollment_id, time_spent_seconds,
           last_position_seconds, is_completed, score, attempts)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 1)
        ON CONFLICT (user_id, lesson_id) DO UPDATE SET
          time_spent_seconds  = progress_tracking.time_spent_seconds + COALESCE($4, 0),
          last_position_seconds = COALESCE($5, progress_tracking.last_position_seconds),
          is_completed = COALESCE($6, progress_tracking.is_completed),
          score        = COALESCE($7, progress_tracking.score),
          attempts     = progress_tracking.attempts + 1,
          completed_at = CASE
            WHEN $6 = true AND progress_tracking.completed_at IS NULL
            THEN NOW() ELSE progress_tracking.completed_at END,
          updated_at   = NOW()
        RETURNING *
      `, [
        req.user.sub,
        body.lessonId,
        body.enrollmentId,
        body.timeSpentSeconds ?? 0,
        body.lastPositionSeconds,
        body.isCompleted,
        body.score,
      ]);

      await publishEvent(
        TOPICS.PROGRESS_UPDATED, progress, req.user.tenantId, req.user.sub,
      );

      if (body.isCompleted) {
        await publishEvent(
          TOPICS.LESSON_COMPLETED,
          { lessonId: body.lessonId, enrollmentId: body.enrollmentId, userId: req.user.sub },
          req.user.tenantId,
          req.user.sub,
        );
        await recalculateProgress(body.enrollmentId);
      }

      // Update streak on any activity
      await updateStreak(req.user.sub);

      return reply.send({ success: true, data: progress });
    },
  );

  // -------------------------------------------------------------------------
  // POST /progress/video-heartbeat
  // High-frequency endpoint (~30 s interval) — writes to Redis only.
  // A background job flushes accumulated data to PostgreSQL every 5 min.
  // -------------------------------------------------------------------------
  app.post(
    '/progress/video-heartbeat',
    {
      preHandler: [app.authenticate],
      schema: {
        summary: 'High-frequency video playback heartbeat (Redis buffer)',
        tags: ['Progress'],
        security: BearerSecurity,
        body: {
          type: 'object' as const,
          required: ['lessonId', 'enrollmentId', 'seconds', 'position'],
          properties: {
            lessonId: { type: 'string', format: 'uuid' },
            enrollmentId: { type: 'string', format: 'uuid' },
            seconds: { type: 'integer', minimum: 0 },
            position: { type: 'integer', minimum: 0 },
          },
        },
      },
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const body = validateBody(heartbeatBodySchema, req.body);
      const redis = getRedis();
      const key = `progress:video:${req.user.sub}:${body.lessonId}`;

      // Accumulate seconds, keep latest position — all in Redis
      const existing = await redis.hget(key, 'seconds');
      const prevSeconds = parseInt(existing || '0', 10);

      await redis.hmset(key, {
        userId: req.user.sub,
        lessonId: body.lessonId,
        enrollmentId: body.enrollmentId,
        seconds: String(prevSeconds + body.seconds),
        position: String(body.position),
        updatedAt: new Date().toISOString(),
      });
      // TTL = 10 min — auto-cleanup if flush job misses a key
      await redis.expire(key, 600);

      // Update streak (lightweight Redis op)
      await updateStreak(req.user.sub);

      return reply.send({ success: true });
    },
  );

  // -------------------------------------------------------------------------
  // GET /progress/resume/:lessonId
  // Returns the last video playback position (Redis first, DB fallback)
  // -------------------------------------------------------------------------
  app.get<{ Params: { lessonId: string } }>(
    '/progress/resume/:lessonId',
    {
      preHandler: [app.authenticate],
      schema: {
        summary: 'Resume video playback position for a lesson',
        tags: ['Progress'],
        security: BearerSecurity,
        params: UuidParamNamed('lessonId'),
      },
    },
    async (req, reply) => {
      const redis = getRedis();
      const key = `progress:video:${req.user.sub}:${req.params.lessonId}`;

      // Try Redis first (most recent position)
      const cached = await redis.hgetall(key);
      if (cached.position) {
        return reply.send({
          success: true,
          data: {
            lastPositionSeconds: parseInt(cached.position, 10),
            source: 'live',
          },
        });
      }

      // Fallback to DB
      const row = await queryOne<any>(
        `SELECT last_position_seconds
         FROM academy_core.progress_tracking
         WHERE user_id = $1 AND lesson_id = $2`,
        [req.user.sub, req.params.lessonId],
      );

      return reply.send({
        success: true,
        data: {
          lastPositionSeconds: row?.last_position_seconds ?? 0,
          source: 'db',
        },
      });
    },
  );

  // -------------------------------------------------------------------------
  // GET /lessons/:lessonId/context
  // Returns lesson + module + course + enrollment + progress + prev/next nav
  // -------------------------------------------------------------------------
  app.get<{ Params: { lessonId: string } }>(
    '/lessons/:lessonId/context',
    {
      preHandler: [app.authenticate],
      schema: {
        summary: 'Lesson context for the player (lesson, module, course, enrollment, progress, nav)',
        tags: ['Progress'],
        security: BearerSecurity,
        params: UuidParamNamed('lessonId'),
      },
    },
    async (req, reply) => {
      const userId = req.user.sub;
      const { lessonId } = req.params;

      // Fetch lesson + module + course in one query
      const lesson = await queryOne<any>(`
        SELECT l.*, m.course_id, m.title AS module_title, m.sort_order AS module_sort
        FROM academy_core.lessons l
        JOIN academy_core.modules m ON m.id = l.module_id
        WHERE l.id = $1
      `, [lessonId]);

      if (!lesson) {
        return reply.code(404).send({ success: false, error: 'Lesson not found' });
      }

      const course = await queryOne<any>(
        `SELECT * FROM academy_core.courses WHERE id = $1`,
        [lesson.course_id],
      );

      const mod = {
        id: lesson.module_id,
        title: lesson.module_title,
        sort_order: lesson.module_sort,
      };

      // Enrollment
      const enrollment = await queryOne<any>(
        `SELECT * FROM academy_core.enrollments WHERE user_id = $1 AND course_id = $2`,
        [userId, lesson.course_id],
      );

      // Progress
      const progress = enrollment
        ? await queryOne<any>(
            `SELECT * FROM academy_core.progress_tracking WHERE user_id = $1 AND lesson_id = $2`,
            [userId, lessonId],
          )
        : null;

      // Prev/next lesson navigation (all lessons in same course, ordered by module sort then lesson sort)
      const allLessons = await query<any>(
        `SELECT l.id, l.sort_order, m.sort_order AS module_sort
         FROM academy_core.lessons l
         JOIN academy_core.modules m ON m.id = l.module_id
         WHERE m.course_id = $1
         ORDER BY m.sort_order, l.sort_order`,
        [lesson.course_id],
      );

      const idx = allLessons.findIndex((l: any) => l.id === lessonId);
      const prev = idx > 0 ? allLessons[idx - 1].id : null;
      const next = idx < allLessons.length - 1 ? allLessons[idx + 1].id : null;

      const staff = isStaffRole(req.user.role);
      const canRead = !!course && canReadCourseContent({
        userId,
        role: req.user.role,
        course,
        enrolled: !!enrollment && ACCESS_STATUSES.includes(enrollment.status),
      });

      return reply.send({
        success: true,
        data: { lesson: lessonForViewer(lesson, { canRead, staff }), module: mod, course, enrollment, progress, prev, next },
      });
    },
  );

  // -------------------------------------------------------------------------
  // POST /lessons/:lessonId/quiz/submit
  // Scores the answers on the server (the player never receives the right
  // answers), keeps the best score and completes the lesson once passed.
  // -------------------------------------------------------------------------
  app.post<{ Params: { lessonId: string } }>(
    '/lessons/:lessonId/quiz/submit',
    {
      preHandler: [app.authenticate],
      schema: {
        summary: 'Submit quiz answers (server-side scoring)',
        tags: ['Progress'],
        security: BearerSecurity,
        params: UuidParamNamed('lessonId'),
      },
    },
    async (req, reply) => {
      const { answers } = validateBody(quizSubmitSchema, req.body);
      const userId = req.user.sub;

      const lesson = await queryOne<any>(
        `SELECT l.id, l.type, l.content, m.course_id
         FROM academy_core.lessons l
         JOIN academy_core.modules m ON m.id = l.module_id
         WHERE l.id = $1`,
        [req.params.lessonId],
      );
      if (!lesson || lesson.type !== 'quiz') {
        return reply.code(404).send({ success: false, error: 'Quiz not found' });
      }

      const enrollment = await queryOne<any>(
        `SELECT id FROM academy_core.enrollments
         WHERE user_id = $1 AND course_id = $2 AND status = ANY($3)`,
        [userId, lesson.course_id, ACCESS_STATUSES],
      );
      if (!enrollment) {
        return reply.code(403).send({ success: false, error: 'Enroll in the course to take this quiz', code: 'NOT_ENROLLED' });
      }

      const result = scoreQuiz(lesson.content, answers);

      // Best score is kept; once passed, the lesson stays completed
      const before = await queryOne<{ is_completed: boolean }>(
        `SELECT is_completed FROM academy_core.progress_tracking WHERE user_id = $1 AND lesson_id = $2`,
        [userId, lesson.id],
      );
      const progress = await queryOne(`
        INSERT INTO academy_core.progress_tracking
          (user_id, lesson_id, enrollment_id, is_completed, score, attempts, completed_at)
        VALUES ($1, $2, $3, $4, $5, 1, CASE WHEN $4 THEN NOW() END)
        ON CONFLICT (user_id, lesson_id) DO UPDATE SET
          is_completed = progress_tracking.is_completed OR $4,
          score        = GREATEST(COALESCE(progress_tracking.score, 0), $5),
          attempts     = progress_tracking.attempts + 1,
          completed_at = CASE
            WHEN $4 AND progress_tracking.completed_at IS NULL
            THEN NOW() ELSE progress_tracking.completed_at END,
          updated_at   = NOW()
        RETURNING *
      `, [userId, lesson.id, enrollment.id, result.passed, result.score]);

      await publishEvent(TOPICS.PROGRESS_UPDATED, progress, req.user.tenantId, userId);
      if (result.passed && !before?.is_completed) {
        await publishEvent(
          TOPICS.LESSON_COMPLETED,
          { lessonId: lesson.id, enrollmentId: enrollment.id, userId },
          req.user.tenantId,
          userId,
        );
        await recalculateProgress(enrollment.id);
      }
      await updateStreak(userId);

      return reply.send({ success: true, data: result });
    },
  );
}
