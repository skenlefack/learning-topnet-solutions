// ============================================================================
// Topnet Solutions Academy — Admin Routes
// GET  /admin/stats                          — aggregate statistics
// GET  /admin/overview                       — per-section counters (admin hub)
// GET  /admin/users                          — list users (paginated, filtered)
// POST /admin/users                          — create user
// PUT  /admin/users/:id                      — update user
// POST /admin/users/bulk-import              — bulk import from CSV/JSON
// GET  /admin/tenants                        — list tenants
// GET  /admin/courses/:courseId/analytics     — course analytics
// ============================================================================
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  query, queryOne, transaction, paginate, validateBody,
  uuidSchema, paginationSchema,
  BearerSecurity,
  PaginationQuery,
  MultiLangTextSchema,
  UuidParam,
  UuidParamNamed,
  sendWelcomeEmail,
} from '@topnet-academy/shared';
import crypto from 'crypto';
import { revokeAllRefreshTokens } from '../services/refresh-tokens';

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const userListSchema = paginationSchema.extend({
  search: z.string().optional(),
  role: z.enum(['learner', 'trainer', 'admin_country', 'admin_rec', 'admin_continental']).optional(),
});

const createUserSchema = z.object({
  email: z.string().email(),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  role: z.enum(['learner', 'trainer', 'admin_country', 'admin_rec', 'admin_continental']),
  tenantId: uuidSchema,
  preferredLanguage: z.enum(['en', 'fr', 'ar', 'pt']).default('en'),
  isActive: z.boolean().default(true),
});

const updateUserSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  role: z.enum(['learner', 'trainer', 'admin_country', 'admin_rec', 'admin_continental']).optional(),
  tenantId: uuidSchema.optional(),
  preferredLanguage: z.enum(['en', 'fr', 'ar', 'pt']).optional(),
  isActive: z.boolean().optional(),
});

const bulkImportSchema = z.object({
  users: z.array(z.object({
    email: z.string().email(),
    first_name: z.string().min(1),
    last_name: z.string().min(1),
    role: z.enum(['learner', 'trainer', 'admin_country', 'admin_rec', 'admin_continental']).default('learner'),
    tenant_id: uuidSchema,
    preferred_language: z.enum(['en', 'fr', 'ar', 'pt']).default('en'),
  })).min(1).max(1000),
});

// ---------------------------------------------------------------------------
// Admin preHandler — require admin role
// ---------------------------------------------------------------------------

function adminGuard(app: FastifyInstance) {
  return [
    app.authenticate,
    app.requireRole('admin_country', 'admin_rec', 'admin_continental'),
  ];
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

export default async function adminRoutes(app: FastifyInstance) {

  // -------------------------------------------------------------------------
  // GET /admin/stats — aggregate statistics (tenant-scoped)
  // -------------------------------------------------------------------------
  app.get(
    '/admin/stats',
    {
      schema: {
        summary: 'Get aggregate admin statistics',
        tags: ['Admin'],
        security: BearerSecurity,
      },
      preHandler: adminGuard(app),
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      try {
        const { clause, params: filterParams } = req.tenantFilter();

        const overview = await queryOne<any>(`
          SELECT
            (SELECT COUNT(*)::int FROM academy_core.users u
              WHERE ${clause.replace('tenant_id', 'u.tenant_id')}) AS total_users,
            (SELECT COUNT(*)::int FROM academy_core.enrollments en
              JOIN academy_core.users u ON u.id = en.user_id
              WHERE ${clause.replace('tenant_id', 'u.tenant_id')}) AS total_enrollments,
            (SELECT COUNT(*)::int FROM academy_core.enrollments en
              JOIN academy_core.users u ON u.id = en.user_id
              WHERE en.status = 'completed'
                AND ${clause.replace('tenant_id', 'u.tenant_id')}) AS completed_enrollments,
            (SELECT COUNT(*)::int FROM academy_core.certifications cert
              JOIN academy_core.users u ON u.id = cert.user_id
              WHERE cert.status = 'issued'
                AND ${clause.replace('tenant_id', 'u.tenant_id')}) AS total_certifications,
            (SELECT COUNT(*)::int FROM academy_core.courses
              WHERE status = 'published') AS total_courses,
            (SELECT COUNT(*)::int FROM academy_core.live_sessions
              WHERE status = 'scheduled' AND scheduled_at > NOW()) AS upcoming_sessions
        `, filterParams);

        const completionRate = overview && overview.total_enrollments > 0
          ? Math.round(overview.completed_enrollments / overview.total_enrollments * 10000) / 100
          : 0;

        return reply.send({
          success: true,
          data: { ...overview, completionRate },
        });
      } catch (err: any) {
        app.log.warn(`[admin] Stats error: ${err.message}`);
        return reply.send({
          success: true,
          data: {
            total_users: 0, total_enrollments: 0, completed_enrollments: 0,
            total_certifications: 0, total_courses: 0, upcoming_sessions: 0,
            completionRate: 0,
          },
        });
      }
    },
  );

  // -------------------------------------------------------------------------
  // GET /admin/overview — one figure set per admin section (hub cards)
  // Catalogue content is global; people, sessions, sales are tenant-scoped.
  // -------------------------------------------------------------------------
  app.get(
    '/admin/overview',
    {
      schema: {
        summary: 'Per-section counters for the admin hub',
        tags: ['Admin'],
        security: BearerSecurity,
      },
      preHandler: adminGuard(app),
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { clause, params } = req.tenantFilter();
      const scoped = (alias: string, column = 'tenant_id') => clause.replace('tenant_id', `${alias}.${column}`);

      const [o, revenue] = await Promise.all([
        queryOne<Record<string, number>>(`
          SELECT
            (SELECT COUNT(*)::int FROM academy_core.course_categories) AS categories,
            (SELECT COUNT(*)::int FROM academy_core.courses) AS courses,
            (SELECT COUNT(*)::int FROM academy_core.courses WHERE status = 'published') AS courses_published,
            (SELECT COUNT(*)::int FROM academy_core.courses WHERE status = 'draft') AS courses_draft,
            (SELECT COUNT(*)::int FROM academy_core.learning_paths) AS paths,
            (SELECT COUNT(*)::int FROM academy_core.learning_paths WHERE is_published) AS paths_published,
            (SELECT COUNT(*)::int FROM academy_core.assessments) AS assessments,
            (SELECT COUNT(*)::int FROM academy_core.questions) AS questions,
            (SELECT COUNT(*)::int FROM academy_core.users u WHERE ${scoped('u')}) AS users,
            (SELECT COUNT(*)::int FROM academy_core.users u WHERE u.is_active AND ${scoped('u')}) AS users_active,
            (SELECT COUNT(*)::int FROM academy_core.users u
              WHERE u.created_at >= date_trunc('month', NOW()) AND ${scoped('u')}) AS users_month,
            (SELECT COUNT(*)::int FROM academy_core.live_sessions s
              WHERE s.status = 'scheduled' AND s.scheduled_at > NOW() AND ${scoped('s')}) AS sessions_upcoming,
            (SELECT COUNT(*)::int FROM academy_core.live_sessions s
              WHERE s.status = 'live' AND ${scoped('s')}) AS sessions_live,
            (SELECT COUNT(*)::int FROM academy_core.certifications c
              JOIN academy_core.users u ON u.id = c.user_id
              WHERE c.status = 'issued' AND ${scoped('u')}) AS certificates,
            (SELECT COUNT(*)::int FROM academy_core.certifications c
              JOIN academy_core.users u ON u.id = c.user_id
              WHERE c.status = 'issued' AND c.created_at >= date_trunc('month', NOW()) AND ${scoped('u')}) AS certificates_month,
            (SELECT COUNT(*)::int FROM academy_core.orders o WHERE ${scoped('o')}) AS orders,
            (SELECT COUNT(*)::int FROM academy_core.orders o WHERE o.status = 'awaiting' AND ${scoped('o')}) AS orders_awaiting,
            (SELECT COUNT(*)::int FROM academy_core.payment_providers p WHERE p.is_active AND ${scoped('p')}) AS providers_active,
            (SELECT COUNT(*)::int FROM academy_core.coupons c
              WHERE c.is_active AND (c.expires_at IS NULL OR c.expires_at > NOW()) AND ${scoped('c')}) AS coupons_active,
            (SELECT COUNT(*)::int FROM academy_core.offers f WHERE f.is_active AND ${scoped('f')}) AS offers_active,
            (SELECT COUNT(*)::int FROM academy_core.enrollments e
              JOIN academy_core.users u ON u.id = e.user_id WHERE ${scoped('u')}) AS enrollments,
            (SELECT COUNT(*)::int FROM academy_core.enrollments e
              JOIN academy_core.users u ON u.id = e.user_id
              WHERE e.status = 'completed' AND ${scoped('u')}) AS enrollments_completed,
            (SELECT COUNT(*)::int FROM academy_core.tenants t WHERE ${scoped('t', 'id')}) AS tenants,
            (SELECT COUNT(*)::int FROM academy_core.tenants t WHERE t.level = 'country' AND ${scoped('t', 'id')}) AS tenants_countries
        `, params),
        // Paid revenue this month, in the currency that weighs the most
        queryOne<{ amount: number; currency: string }>(`
          SELECT SUM(o.amount)::bigint AS amount, o.currency
          FROM academy_core.orders o
          WHERE o.status = 'paid' AND o.paid_at >= date_trunc('month', NOW()) AND ${scoped('o')}
          GROUP BY o.currency
          ORDER BY SUM(o.amount) DESC
          LIMIT 1
        `, params),
      ]);

      const counts = o || {};
      const completionRate = counts.enrollments
        ? Math.round((counts.enrollments_completed / counts.enrollments) * 100)
        : 0;

      return reply.send({
        success: true,
        data: {
          ...counts,
          completion_rate: completionRate,
          revenue_month: Number(revenue?.amount || 0),
          revenue_currency: revenue?.currency || 'XAF',
        },
      });
    },
  );

  // -------------------------------------------------------------------------
  // GET /admin/users — list users (paginated, search, role filter)
  // -------------------------------------------------------------------------
  app.get(
    '/admin/users',
    {
      schema: {
        summary: 'List users (paginated, filtered)',
        tags: ['Admin'],
        security: BearerSecurity,
        querystring: {
          type: 'object' as const,
          properties: {
            ...PaginationQuery.properties,
            search: { type: 'string' },
            role: { type: 'string', enum: ['learner', 'trainer', 'admin_country', 'admin_rec', 'admin_continental'] },
          },
        },
      },
      preHandler: adminGuard(app),
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { page, limit, search, role } = validateBody(userListSchema, req.query);
      const { clause, params: filterParams } = req.tenantFilter();

      const conditions = [clause.replace('tenant_id', 'u.tenant_id')];
      const params = [...filterParams];

      if (role) {
        params.push(role);
        conditions.push(`u.role = $${params.length}`);
      }

      if (search) {
        params.push(`%${search}%`);
        conditions.push(`(u.email ILIKE $${params.length} OR u.first_name ILIKE $${params.length} OR u.last_name ILIKE $${params.length})`);
      }

      const where = conditions.join(' AND ');
      const baseQuery = `
        SELECT u.id, u.email, u.first_name, u.last_name, u.role,
               u.tenant_id, u.preferred_language, u.is_active,
               u.avatar_url, u.created_at,
               t.name AS tenant_name, t.code AS tenant_code
        FROM academy_core.users u
        LEFT JOIN academy_core.tenants t ON t.id = u.tenant_id
        WHERE ${where}
        ORDER BY u.created_at DESC
      `;

      const result = await paginate<any>(baseQuery, params, page ?? 1, limit ?? 20);
      return reply.send({ success: true, ...result });
    },
  );

  // -------------------------------------------------------------------------
  // POST /admin/users — create a single user
  // -------------------------------------------------------------------------
  app.post(
    '/admin/users',
    {
      schema: {
        summary: 'Create a single user',
        tags: ['Admin'],
        security: BearerSecurity,
        body: {
          type: 'object' as const,
          required: ['email', 'firstName', 'lastName', 'role', 'tenantId'],
          properties: {
            email: { type: 'string', format: 'email' },
            firstName: { type: 'string', minLength: 1, maxLength: 100 },
            lastName: { type: 'string', minLength: 1, maxLength: 100 },
            role: { type: 'string', enum: ['learner', 'trainer', 'admin_country', 'admin_rec', 'admin_continental'] },
            tenantId: { type: 'string', format: 'uuid' },
            preferredLanguage: { type: 'string', enum: ['en', 'fr', 'ar', 'pt'] },
            isActive: { type: 'boolean' },
          },
        },
      },
      preHandler: adminGuard(app),
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const data = validateBody(createUserSchema, req.body);

      // Check email uniqueness
      const existing = await queryOne<any>(
        `SELECT id FROM academy_core.users WHERE email = $1`,
        [data.email.toLowerCase()],
      );
      if (existing) {
        return reply.code(409).send({ success: false, error: 'Email already exists' });
      }

      // Generate a temporary password hash (user will reset via SSO/email)
      const tempPassword = crypto.randomBytes(16).toString('hex');

      const user = await queryOne<any>(`
        INSERT INTO academy_core.users
          (email, first_name, last_name, role, tenant_id, preferred_language, is_active, password_hash)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id, email, first_name, last_name, role, tenant_id, preferred_language, is_active, created_at
      `, [
        data.email.toLowerCase(),
        data.firstName,
        data.lastName,
        data.role,
        data.tenantId,
        data.preferredLanguage,
        data.isActive,
        tempPassword,
      ]);

      // Send welcome email (non-blocking)
      sendWelcomeEmail(
        { email: user.email, firstName: user.first_name, preferredLanguage: user.preferred_language },
        tempPassword,
      ).catch((err: any) => app.log.error(`[admin] Welcome email failed: ${err.message}`));

      return reply.code(201).send({ success: true, data: user });
    },
  );

  // -------------------------------------------------------------------------
  // PUT /admin/users/:id — update user
  // -------------------------------------------------------------------------
  app.put(
    '/admin/users/:id',
    {
      schema: {
        summary: 'Update a user',
        tags: ['Admin'],
        security: BearerSecurity,
        params: UuidParam,
        body: {
          type: 'object' as const,
          properties: {
            firstName: { type: 'string', minLength: 1, maxLength: 100 },
            lastName: { type: 'string', minLength: 1, maxLength: 100 },
            role: { type: 'string', enum: ['learner', 'trainer', 'admin_country', 'admin_rec', 'admin_continental'] },
            tenantId: { type: 'string', format: 'uuid' },
            preferredLanguage: { type: 'string', enum: ['en', 'fr', 'ar', 'pt'] },
            isActive: { type: 'boolean' },
          },
        },
      },
      preHandler: adminGuard(app),
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const data = validateBody(updateUserSchema, req.body);
      const userId = (req.params as { id: string }).id;

      // Build dynamic SET clause
      const sets: string[] = [];
      const params: any[] = [];

      if (data.firstName !== undefined) { params.push(data.firstName); sets.push(`first_name = $${params.length}`); }
      if (data.lastName !== undefined) { params.push(data.lastName); sets.push(`last_name = $${params.length}`); }
      if (data.role !== undefined) { params.push(data.role); sets.push(`role = $${params.length}`); }
      if (data.tenantId !== undefined) { params.push(data.tenantId); sets.push(`tenant_id = $${params.length}`); }
      if (data.preferredLanguage !== undefined) { params.push(data.preferredLanguage); sets.push(`preferred_language = $${params.length}`); }
      if (data.isActive !== undefined) { params.push(data.isActive); sets.push(`is_active = $${params.length}`); }

      if (sets.length === 0) {
        return reply.code(400).send({ success: false, error: 'No fields to update' });
      }

      sets.push('updated_at = NOW()');
      params.push(userId);

      const user = await queryOne<any>(`
        UPDATE academy_core.users
        SET ${sets.join(', ')}
        WHERE id = $${params.length}
        RETURNING id, email, first_name, last_name, role, tenant_id, preferred_language, is_active, updated_at
      `, params);

      if (!user) {
        return reply.code(404).send({ success: false, error: 'User not found' });
      }
      // A disabled account loses its long sign-ins on every device
      if (data.isActive === false) await revokeAllRefreshTokens(userId);

      return reply.send({ success: true, data: user });
    },
  );

  // -------------------------------------------------------------------------
  // POST /admin/users/bulk-import — bulk create users from CSV/JSON
  // -------------------------------------------------------------------------
  app.post(
    '/admin/users/bulk-import',
    {
      schema: {
        summary: 'Bulk import users from CSV/JSON',
        tags: ['Admin'],
        security: BearerSecurity,
        body: {
          type: 'object' as const,
          required: ['users'],
          properties: {
            users: {
              type: 'array',
              minItems: 1,
              maxItems: 1000,
              items: {
                type: 'object' as const,
                required: ['email', 'first_name', 'last_name', 'tenant_id'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  first_name: { type: 'string' },
                  last_name: { type: 'string' },
                  role: { type: 'string', enum: ['learner', 'trainer', 'admin_country', 'admin_rec', 'admin_continental'] },
                  tenant_id: { type: 'string', format: 'uuid' },
                  preferred_language: { type: 'string', enum: ['en', 'fr', 'ar', 'pt'] },
                },
              },
            },
          },
        },
      },
      preHandler: adminGuard(app),
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { users } = validateBody(bulkImportSchema, req.body);

      let imported = 0;
      let failed = 0;
      const errors: Array<{ row: number; email: string; error: string }> = [];

      await transaction(async (client) => {
        await client.query('SET search_path TO academy_core, public');

        for (let i = 0; i < users.length; i++) {
          const u = users[i];
          try {
            const tempPassword = crypto.randomBytes(8).toString('hex');
            const bcrypt = await import('bcryptjs');
            const hash = await bcrypt.hash(tempPassword, 12);

            const res = await client.query(`
              INSERT INTO academy_core.users
                (email, first_name, last_name, role, tenant_id, preferred_language, is_active, password_hash)
              VALUES ($1, $2, $3, $4, $5, $6, true, $7)
              ON CONFLICT (email) DO NOTHING
              RETURNING email
            `, [
              u.email.toLowerCase(),
              u.first_name,
              u.last_name,
              u.role,
              u.tenant_id,
              u.preferred_language,
              hash,
            ]);
            if (res.rowCount && res.rowCount > 0) {
              imported++;
              // Send welcome email (non-blocking, don't fail import on email error)
              sendWelcomeEmail(
                { email: u.email, firstName: u.first_name, preferredLanguage: u.preferred_language },
                tempPassword,
              ).catch(() => {});
            }
          } catch (err: any) {
            failed++;
            errors.push({ row: i + 1, email: u.email, error: err.message });
          }
        }
      });

      return reply.send({
        success: true,
        data: { imported, failed, total: users.length, errors: errors.slice(0, 50) },
      });
    },
  );

  // -------------------------------------------------------------------------
  // GET /admin/tenants — list all tenants (hierarchical)
  // -------------------------------------------------------------------------
  app.get(
    '/admin/tenants',
    {
      schema: {
        summary: 'List all tenants',
        tags: ['Admin'],
        security: BearerSecurity,
      },
      preHandler: adminGuard(app),
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { clause, params: filterParams } = req.tenantFilter();

      const tenants = await query<any>(`
        SELECT t.id, t.name, t.code, t.level, t.parent_id, t.logo_url, t.config,
               p.name AS parent_name, p.code AS parent_code,
               (SELECT COUNT(*)::int FROM academy_core.users u WHERE u.tenant_id = t.id) AS user_count
        FROM academy_core.tenants t
        LEFT JOIN academy_core.tenants p ON p.id = t.parent_id
        WHERE ${clause.replace('tenant_id', 't.id')}
        ORDER BY t.level, t.name
      `, filterParams);

      return reply.send({ success: true, data: tenants });
    },
  );

  // -------------------------------------------------------------------------
  // GET /admin/courses/:courseId/analytics — course-level analytics
  // -------------------------------------------------------------------------
  app.get(
    '/admin/courses/:courseId/analytics',
    {
      schema: {
        summary: 'Get course-level analytics',
        tags: ['Admin'],
        security: BearerSecurity,
        params: UuidParamNamed('courseId'),
      },
      preHandler: adminGuard(app),
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { courseId } = req.params as { courseId: string };

      try {
        // Enrollment funnel
        const funnel = await query<any>(`
          SELECT
            COUNT(*)::int AS enrolled,
            COUNT(*) FILTER (WHERE progress_percent > 0)::int AS in_progress,
            COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
            COUNT(*) FILTER (WHERE id IN (
              SELECT enrollment_id FROM academy_core.certifications
              WHERE course_id = $1 AND status = 'issued'
            ))::int AS certified
          FROM academy_core.enrollments
          WHERE course_id = $1
        `, [courseId]);

        const f = funnel[0] || { enrolled: 0, in_progress: 0, completed: 0, certified: 0 };

        // Score distribution
        const scores = await query<any>(`
          SELECT
            CASE
              WHEN a.score BETWEEN 0 AND 20 THEN '0-20'
              WHEN a.score BETWEEN 21 AND 40 THEN '21-40'
              WHEN a.score BETWEEN 41 AND 60 THEN '41-60'
              WHEN a.score BETWEEN 61 AND 80 THEN '61-80'
              WHEN a.score BETWEEN 81 AND 100 THEN '81-100'
            END AS range,
            COUNT(*)::int AS count
          FROM academy_core.assessment_attempts a
          JOIN academy_core.assessments asmt ON asmt.id = a.assessment_id
          WHERE asmt.course_id = $1 AND a.status = 'graded'
          GROUP BY range
          ORDER BY range
        `, [courseId]);

        // Module completion rates
        const moduleCompletion = await query<any>(`
          SELECT
            m.title->>'en' AS name,
            m.sort_order,
            COUNT(DISTINCT pt.user_id)::int AS completed_users,
            (SELECT COUNT(DISTINCT e.user_id)::int
             FROM academy_core.enrollments e WHERE e.course_id = $1) AS total_users
          FROM academy_core.modules m
          LEFT JOIN academy_core.lessons l ON l.module_id = m.id
          LEFT JOIN academy_core.progress_tracking pt ON pt.lesson_id = l.id AND pt.is_completed = true
          WHERE m.course_id = $1
          GROUP BY m.id, m.title, m.sort_order
          ORDER BY m.sort_order
        `, [courseId]);

        // Summary
        const avgScore = await queryOne<any>(`
          SELECT
            ROUND(AVG(a.score)::numeric, 1) AS avg_score,
            ROUND(AVG(
              EXTRACT(EPOCH FROM (e.completed_at - e.started_at)) / 86400
            )::numeric, 0) AS avg_completion_days
          FROM academy_core.enrollments e
          LEFT JOIN academy_core.assessment_attempts a
            ON a.enrollment_id = e.id AND a.status = 'graded'
          WHERE e.course_id = $1 AND e.status = 'completed'
        `, [courseId]);

        const certRate = f.enrolled > 0 ? Math.round(f.certified / f.enrolled * 100) : 0;

        return reply.send({
          success: true,
          data: {
            funnel: [
              { name: 'Enrolled', value: f.enrolled },
              { name: 'In Progress', value: f.in_progress },
              { name: 'Completed', value: f.completed },
              { name: 'Certified', value: f.certified },
            ],
            scoreDistribution: scores,
            moduleCompletion: moduleCompletion.map((mc: any) => ({
              name: mc.name || `Module ${mc.sort_order}`,
              rate: mc.total_users > 0 ? Math.round(mc.completed_users / mc.total_users * 100) : 0,
            })),
            summary: {
              totalEnrolled: f.enrolled,
              avgScore: avgScore?.avg_score ?? 0,
              avgCompletionDays: avgScore?.avg_completion_days ?? 0,
              certificationRate: certRate,
            },
          },
        });
      } catch (err: any) {
        app.log.warn(`[admin] Course analytics error: ${err.message}`);
        return reply.code(500).send({ success: false, error: 'Failed to load analytics' });
      }
    },
  );

  // =========================================================================
  // GET /admin/paths/analytics — Learning paths overview analytics
  // =========================================================================
  app.get(
    '/admin/paths/analytics',
    {
      schema: { summary: 'Learning paths analytics overview', tags: ['Admin'], security: BearerSecurity },
      preHandler: adminGuard(app),
    },
    async (_req: FastifyRequest, reply: FastifyReply) => {
      try {
        const paths = await query(`
          SELECT
            lp.id, lp.title, lp.slug, lp.estimated_hours, lp.is_published,
            (SELECT COUNT(*) FROM academy_core.learning_path_courses lpc WHERE lpc.path_id = lp.id) AS course_count,
            (SELECT COUNT(*) FROM academy_core.learning_path_enrollments lpe WHERE lpe.path_id = lp.id) AS total_enrolled,
            (SELECT COUNT(*) FROM academy_core.learning_path_enrollments lpe WHERE lpe.path_id = lp.id AND lpe.status = 'completed') AS total_completed,
            (SELECT COALESCE(AVG(lpe.progress_percent), 0) FROM academy_core.learning_path_enrollments lpe WHERE lpe.path_id = lp.id) AS avg_progress
          FROM academy_core.learning_paths lp
          ORDER BY lp.created_at DESC
        `);

        const summary = await queryOne(`
          SELECT
            COUNT(*) AS total_paths,
            COUNT(*) FILTER (WHERE is_published) AS published_paths,
            (SELECT COUNT(*) FROM academy_core.learning_path_enrollments) AS total_enrollments,
            (SELECT COUNT(*) FROM academy_core.learning_path_enrollments WHERE status = 'completed') AS total_completions
          FROM academy_core.learning_paths
        `);

        return reply.send({
          success: true,
          data: {
            summary: {
              totalPaths: parseInt(summary?.total_paths || '0', 10),
              publishedPaths: parseInt(summary?.published_paths || '0', 10),
              totalEnrollments: parseInt(summary?.total_enrollments || '0', 10),
              totalCompletions: parseInt(summary?.total_completions || '0', 10),
              completionRate: summary?.total_enrollments > 0
                ? Math.round((summary.total_completions / summary.total_enrollments) * 100) : 0,
            },
            paths: paths.map((p: any) => ({
              ...p,
              course_count: parseInt(p.course_count || '0', 10),
              total_enrolled: parseInt(p.total_enrolled || '0', 10),
              total_completed: parseInt(p.total_completed || '0', 10),
              avg_progress: Math.round(parseFloat(p.avg_progress || '0')),
            })),
          },
        });
      } catch (err: any) {
        app.log.warn(`[admin] Paths analytics error: ${err.message}`);
        return reply.code(500).send({ success: false, error: 'Failed to load analytics' });
      }
    },
  );

  // =========================================================================
  // GET /admin/engagement — Daily engagement trends (last 30 days)
  // =========================================================================
  app.get(
    '/admin/engagement',
    {
      schema: { summary: 'Daily engagement trends', tags: ['Admin'], security: BearerSecurity },
      preHandler: adminGuard(app),
    },
    async (_req: FastifyRequest, reply: FastifyReply) => {
      try {
        // Enrollments per day
        const enrollmentTrend = await query(`
          SELECT DATE(created_at) AS day, COUNT(*) AS count
          FROM academy_core.enrollments
          WHERE created_at >= NOW() - INTERVAL '30 days'
          GROUP BY DATE(created_at)
          ORDER BY day
        `);

        // Completions per day
        const completionTrend = await query(`
          SELECT DATE(completed_at) AS day, COUNT(*) AS count
          FROM academy_core.enrollments
          WHERE completed_at IS NOT NULL AND completed_at >= NOW() - INTERVAL '30 days'
          GROUP BY DATE(completed_at)
          ORDER BY day
        `);

        // Active learners per day (from progress_tracking)
        const activeLearners = await query(`
          SELECT DATE(updated_at) AS day, COUNT(DISTINCT user_id) AS count
          FROM academy_core.progress_tracking
          WHERE updated_at >= NOW() - INTERVAL '30 days'
          GROUP BY DATE(updated_at)
          ORDER BY day
        `);

        // Certifications per day
        const certTrend = await query(`
          SELECT DATE(issued_at) AS day, COUNT(*) AS count
          FROM academy_core.certifications
          WHERE issued_at IS NOT NULL AND issued_at >= NOW() - INTERVAL '30 days'
          GROUP BY DATE(issued_at)
          ORDER BY day
        `);

        return reply.send({
          success: true,
          data: {
            enrollments: enrollmentTrend.map((r: any) => ({ day: r.day, count: parseInt(r.count, 10) })),
            completions: completionTrend.map((r: any) => ({ day: r.day, count: parseInt(r.count, 10) })),
            activeLearners: activeLearners.map((r: any) => ({ day: r.day, count: parseInt(r.count, 10) })),
            certifications: certTrend.map((r: any) => ({ day: r.day, count: parseInt(r.count, 10) })),
          },
        });
      } catch (err: any) {
        app.log.warn(`[admin] Engagement error: ${err.message}`);
        return reply.send({ success: true, data: { enrollments: [], completions: [], activeLearners: [], certifications: [] } });
      }
    },
  );

  // =========================================================================
  // GET /admin/reports/export — Export enrollment data as JSON (for CSV gen)
  // =========================================================================
  app.get(
    '/admin/reports/export',
    {
      schema: {
        summary: 'Export enrollment report',
        tags: ['Admin'],
        security: BearerSecurity,
        querystring: {
          type: 'object',
          properties: {
            courseId: { type: 'string' },
            pathId: { type: 'string' },
            status: { type: 'string' },
          },
        },
      },
      preHandler: adminGuard(app),
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { courseId, pathId, status } = req.query as any;

      try {
        let rows;
        if (pathId) {
          rows = await query(`
            SELECT u.email, u.first_name, u.last_name, u.role,
                   t.name AS tenant_name, t.code AS tenant_code,
                   lpe.status, lpe.progress_percent, lpe.started_at, lpe.completed_at,
                   lp.title AS path_title
            FROM academy_core.learning_path_enrollments lpe
            JOIN academy_core.users u ON u.id = lpe.user_id
            JOIN academy_core.tenants t ON t.id = u.tenant_id
            JOIN academy_core.learning_paths lp ON lp.id = lpe.path_id
            WHERE lpe.path_id = $1
            ORDER BY u.last_name
          `, [pathId]);
        } else {
          const conditions = ['1=1'];
          const params: any[] = [];
          let idx = 1;
          if (courseId) { conditions.push(`e.course_id = $${idx++}`); params.push(courseId); }
          if (status) { conditions.push(`e.status = $${idx++}`); params.push(status); }

          rows = await query(`
            SELECT u.email, u.first_name, u.last_name, u.role,
                   t.name AS tenant_name, t.code AS tenant_code,
                   e.status, e.progress_percent, e.started_at, e.completed_at,
                   c.title AS course_title
            FROM academy_core.enrollments e
            JOIN academy_core.users u ON u.id = e.user_id
            JOIN academy_core.tenants t ON t.id = u.tenant_id
            JOIN academy_core.courses c ON c.id = e.course_id
            WHERE ${conditions.join(' AND ')}
            ORDER BY u.last_name
          `, params);
        }

        return reply.send({ success: true, data: rows, meta: { total: rows.length } });
      } catch (err: any) {
        app.log.warn(`[admin] Report export error: ${err.message}`);
        return reply.code(500).send({ success: false, error: 'Export failed' });
      }
    },
  );

  // =========================================================================
  // TRAINER DASHBOARD — scoped to courses created by the logged-in trainer
  // =========================================================================

  // GET /admin/trainer/courses — list courses created by current user
  app.get(
    '/admin/trainer/courses',
    {
      schema: { summary: 'List trainer own courses', tags: ['Trainer'], security: BearerSecurity },
      preHandler: [app.authenticate],
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const user = req.user;
      try {
        const courses = await query(`
          SELECT c.id, c.title, c.slug, c.level, c.status, c.estimated_hours,
            c.created_at, c.published_at,
            (SELECT COUNT(*) FROM academy_core.enrollments e WHERE e.course_id = c.id) AS enrollment_count,
            (SELECT COUNT(*) FROM academy_core.enrollments e WHERE e.course_id = c.id AND e.status = 'completed') AS completed_count,
            (SELECT COALESCE(AVG(e.progress_percent), 0) FROM academy_core.enrollments e WHERE e.course_id = c.id) AS avg_progress
          FROM academy_core.courses c
          WHERE c.created_by = $1
          ORDER BY c.created_at DESC
        `, [user.sub]);

        return reply.send({
          success: true,
          data: courses.map((c: any) => ({
            ...c,
            enrollment_count: parseInt(c.enrollment_count || '0', 10),
            completed_count: parseInt(c.completed_count || '0', 10),
            avg_progress: Math.round(parseFloat(c.avg_progress || '0')),
          })),
        });
      } catch (err: any) {
        return reply.code(500).send({ success: false, error: err.message });
      }
    },
  );

  // GET /admin/trainer/courses/:courseId/analytics — analytics scoped to trainer
  app.get(
    '/admin/trainer/courses/:courseId/analytics',
    {
      schema: { summary: 'Course analytics for trainer', tags: ['Trainer'], security: BearerSecurity },
      preHandler: [app.authenticate],
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const user = req.user;
      const { courseId } = req.params as { courseId: string };

      try {
        // Verify trainer owns this course
        const course = await queryOne(
          'SELECT id, title FROM academy_core.courses WHERE id = $1 AND created_by = $2',
          [courseId, user.sub],
        );
        if (!course && !['admin_country', 'admin_rec', 'admin_continental'].includes(user.role)) {
          return reply.code(403).send({ success: false, error: 'Not your course' });
        }

        // Enrollment funnel
        const funnel = await queryOne(`
          SELECT
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE status = 'active' AND progress_percent > 0) AS in_progress,
            COUNT(*) FILTER (WHERE status = 'completed') AS completed
          FROM academy_core.enrollments WHERE course_id = $1
        `, [courseId]);

        // Recent enrollments (last 7 days)
        const recentEnrollments = await query(`
          SELECT u.first_name, u.last_name, u.email, e.progress_percent, e.status, e.created_at
          FROM academy_core.enrollments e
          JOIN academy_core.users u ON u.id = e.user_id
          WHERE e.course_id = $1
          ORDER BY e.created_at DESC LIMIT 10
        `, [courseId]);

        // Module completion rates
        const moduleRates = await query(`
          SELECT m.id, m.title, m.sort_order,
            (SELECT COUNT(DISTINCT pt.user_id) FROM academy_core.progress_tracking pt
             JOIN academy_core.lessons l ON l.id = pt.lesson_id
             WHERE l.module_id = m.id AND pt.is_completed = true) AS completed_users,
            (SELECT COUNT(*) FROM academy_core.lessons l WHERE l.module_id = m.id) AS lesson_count
          FROM academy_core.modules m
          WHERE m.course_id = $1
          ORDER BY m.sort_order
        `, [courseId]);

        return reply.send({
          success: true,
          data: {
            course: course || { id: courseId },
            funnel: {
              total: parseInt(funnel?.total || '0', 10),
              inProgress: parseInt(funnel?.in_progress || '0', 10),
              completed: parseInt(funnel?.completed || '0', 10),
            },
            recentEnrollments,
            moduleRates: moduleRates.map((m: any) => ({
              ...m,
              completed_users: parseInt(m.completed_users || '0', 10),
              lesson_count: parseInt(m.lesson_count || '0', 10),
            })),
          },
        });
      } catch (err: any) {
        return reply.code(500).send({ success: false, error: err.message });
      }
    },
  );

  // =========================================================================
  // GET /admin/reports/excel — Generate Excel report (binary download)
  // =========================================================================
  app.get(
    '/admin/reports/excel',
    {
      schema: {
        summary: 'Download enrollment report as Excel',
        tags: ['Admin'],
        security: BearerSecurity,
        querystring: {
          type: 'object',
          properties: {
            courseId: { type: 'string' },
            status: { type: 'string' },
          },
        },
      },
      preHandler: adminGuard(app),
    },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { courseId, status } = req.query as any;
      try {
        const ExcelJS = (await import('exceljs')).default;
        const wb = new ExcelJS.Workbook();
        wb.creator = 'Topnet Solutions Academy';
        wb.created = new Date();

        const ws = wb.addWorksheet('Enrollments');

        // Header style
        const headerFill: any = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1A5632' } };
        const headerFont: any = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };

        ws.columns = [
          { header: 'Email', key: 'email', width: 30 },
          { header: 'Prénom', key: 'first_name', width: 18 },
          { header: 'Nom', key: 'last_name', width: 18 },
          { header: 'Rôle', key: 'role', width: 18 },
          { header: 'Tenant', key: 'tenant', width: 20 },
          { header: 'Cours', key: 'course', width: 35 },
          { header: 'Statut', key: 'status', width: 12 },
          { header: 'Progression', key: 'progress', width: 12 },
          { header: 'Inscrit le', key: 'started_at', width: 18 },
          { header: 'Complété le', key: 'completed_at', width: 18 },
        ];

        // Style headers
        ws.getRow(1).eachCell(c => { c.fill = headerFill; c.font = headerFont; });

        const conditions = ['1=1'];
        const params: any[] = [];
        let idx = 1;
        if (courseId) { conditions.push(`e.course_id = $${idx++}`); params.push(courseId); }
        if (status) { conditions.push(`e.status = $${idx++}`); params.push(status); }

        const rows = await query(`
          SELECT u.email, u.first_name, u.last_name, u.role,
                 t.name AS tenant_name, t.code AS tenant_code,
                 e.status, e.progress_percent, e.started_at, e.completed_at,
                 c.title AS course_title
          FROM academy_core.enrollments e
          JOIN academy_core.users u ON u.id = e.user_id
          JOIN academy_core.tenants t ON t.id = u.tenant_id
          JOIN academy_core.courses c ON c.id = e.course_id
          WHERE ${conditions.join(' AND ')}
          ORDER BY u.last_name
        `, params);

        for (const r of rows) {
          ws.addRow({
            email: r.email,
            first_name: r.first_name,
            last_name: r.last_name,
            role: r.role,
            tenant: r.tenant_code || (typeof r.tenant_name === 'object' ? r.tenant_name.fr || r.tenant_name.en : r.tenant_name),
            course: typeof r.course_title === 'object' ? r.course_title.fr || r.course_title.en : r.course_title,
            status: r.status,
            progress: `${Math.round(r.progress_percent || 0)}%`,
            started_at: r.started_at ? new Date(r.started_at).toLocaleDateString('fr-FR') : '',
            completed_at: r.completed_at ? new Date(r.completed_at).toLocaleDateString('fr-FR') : '',
          });
        }

        const buffer = await wb.xlsx.writeBuffer();

        reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        reply.header('Content-Disposition', `attachment; filename=rapport-inscriptions-${new Date().toISOString().slice(0, 10)}.xlsx`);
        return reply.send(Buffer.from(buffer as ArrayBuffer));
      } catch (err: any) {
        app.log.error(`[admin] Excel export error: ${err.message}`);
        return reply.code(500).send({ success: false, error: 'Excel export failed' });
      }
    },
  );

  // =========================================================================
  // GET /admin/tenants/compare — Compare metrics across tenants
  // =========================================================================
  app.get(
    '/admin/tenants/compare',
    {
      schema: { summary: 'Compare tenant metrics', tags: ['Admin'], security: BearerSecurity },
      preHandler: adminGuard(app),
    },
    async (_req: FastifyRequest, reply: FastifyReply) => {
      try {
        const tenants = await query(`
          SELECT
            t.id, t.name, t.code, t.level,
            (SELECT COUNT(*) FROM academy_core.users u WHERE u.tenant_id = t.id AND u.is_active = true) AS user_count,
            (SELECT COUNT(*) FROM academy_core.enrollments e
             JOIN academy_core.users u ON u.id = e.user_id WHERE u.tenant_id = t.id) AS enrollment_count,
            (SELECT COUNT(*) FROM academy_core.enrollments e
             JOIN academy_core.users u ON u.id = e.user_id WHERE u.tenant_id = t.id AND e.status = 'completed') AS completed_count,
            (SELECT COALESCE(AVG(e.progress_percent), 0) FROM academy_core.enrollments e
             JOIN academy_core.users u ON u.id = e.user_id WHERE u.tenant_id = t.id) AS avg_progress,
            (SELECT COUNT(*) FROM academy_core.certifications c
             JOIN academy_core.users u ON u.id = c.user_id WHERE u.tenant_id = t.id AND c.status = 'issued') AS cert_count,
            (SELECT COUNT(*) FROM academy_core.live_attendance la
             JOIN academy_core.users u ON u.id = la.user_id WHERE u.tenant_id = t.id) AS live_attendance
          FROM academy_core.tenants t
          ORDER BY t.level, t.name
        `);

        return reply.send({
          success: true,
          data: tenants.map((t: any) => ({
            ...t,
            user_count: parseInt(t.user_count || '0', 10),
            enrollment_count: parseInt(t.enrollment_count || '0', 10),
            completed_count: parseInt(t.completed_count || '0', 10),
            avg_progress: Math.round(parseFloat(t.avg_progress || '0')),
            cert_count: parseInt(t.cert_count || '0', 10),
            live_attendance: parseInt(t.live_attendance || '0', 10),
            completion_rate: parseInt(t.enrollment_count || '0', 10) > 0
              ? Math.round((parseInt(t.completed_count || '0', 10) / parseInt(t.enrollment_count || '0', 10)) * 100) : 0,
          })),
        });
      } catch (err: any) {
        app.log.error(`[admin] Tenants compare error: ${err.message}`);
        return reply.code(500).send({ success: false, error: 'Failed to load tenant comparison' });
      }
    },
  );
}
