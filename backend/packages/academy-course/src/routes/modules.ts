// ============================================================================
// Topnet Solutions Academy — Module Routes
// CRUD + reordering for course modules
// ============================================================================
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  query,
  queryOne,
  transaction,
  cacheDel,
  validateBody,
  multiLangTextSchema,
  uuidSchema,
  auditLog,
  UuidParam,
  UuidParamNamed,
  MultiLangTextSchema,
  BearerSecurity,
  isStaffRole,
} from '@topnet-academy/shared';
import { invalidateResolvedCache } from '../services/course-resolver';

// ---------------------------------------------------------------------------
// Zod schemas
// ---------------------------------------------------------------------------

const createModuleSchema = z.object({
  courseId: z.string().uuid(),
  title: multiLangTextSchema,
  description: multiLangTextSchema.optional(),
  sortOrder: z.number().int().min(0).default(0),
  estimatedMinutes: z.number().int().positive().optional(),
  isRequired: z.boolean().default(true),
});

const updateModuleSchema = z.object({
  title: multiLangTextSchema.optional(),
  description: multiLangTextSchema.optional(),
  sortOrder: z.number().int().min(0).optional(),
  estimatedMinutes: z.number().int().positive().optional(),
  isRequired: z.boolean().optional(),
});

const reorderSchema = z.object({
  moduleIds: z.array(z.string().uuid()).min(1),
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

export async function moduleRoutes(app: FastifyInstance): Promise<void> {

  // =========================================================================
  // GET /course/:courseId — List modules with nested lessons
  // =========================================================================
  app.get<{ Params: { courseId: string } }>('/course/:courseId', {
    schema: {
      summary: 'List modules for a course',
      description: 'List all modules with nested lessons for a course',
      tags: ['Modules'],
      security: BearerSecurity,
      params: UuidParamNamed('courseId'),
    },
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    validateBody(uuidSchema, request.params.courseId);

    // Staff edit the lessons, so they get their content (text, video, quiz);
    // learners only get the outline (content goes through access checks)
    const withContent = isStaffRole((request as any).user?.role);
    const modules = await query(
      `SELECT m.*,
         jsonb_agg(
           jsonb_build_object(
             'id', l.id, 'title', l.title, 'type', l.type,
             'sortOrder', l.sort_order, 'durationMinutes', l.duration_minutes
           ) || CASE WHEN $2 THEN jsonb_build_object('content', l.content, 'videoUrl', l.video_url)
                     ELSE '{}'::jsonb END
           ORDER BY l.sort_order
         ) FILTER (WHERE l.id IS NOT NULL) AS lessons
       FROM academy_core.modules m
       LEFT JOIN academy_core.lessons l ON l.module_id = m.id
       WHERE m.course_id = $1
       GROUP BY m.id
       ORDER BY m.sort_order`,
      [request.params.courseId, withContent],
    );

    return reply.send({ success: true, data: modules });
  });

  // =========================================================================
  // POST / — Create module
  // =========================================================================
  app.post('/', {
    schema: {
      summary: 'Create module',
      description: 'Create a new module in a course',
      tags: ['Modules'],
      security: BearerSecurity,
      body: {
        type: 'object',
        required: ['courseId', 'title'],
        properties: {
          courseId: { type: 'string', format: 'uuid' },
          title: MultiLangTextSchema,
          description: MultiLangTextSchema,
          sortOrder: { type: 'integer', minimum: 0, default: 0 },
          estimatedMinutes: { type: 'integer', exclusiveMinimum: 0 },
          isRequired: { type: 'boolean', default: true },
        },
      },
    },
    preHandler: [app.authenticate, app.requireRole('trainer', 'admin_country', 'admin_rec', 'admin_continental')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = validateBody(createModuleSchema, request.body);
    const user = request.user;

    const mod = await queryOne(
      `INSERT INTO academy_core.modules
         (course_id, title, description, sort_order, estimated_minutes, is_required)
       VALUES ($1, $2::jsonb, $3::jsonb, $4, $5, $6)
       RETURNING *`,
      [
        body.courseId, JSON.stringify(body.title),
        body.description ? JSON.stringify(body.description) : null,
        body.sortOrder, body.estimatedMinutes ?? null, body.isRequired,
      ],
    );

    await cacheDel('courses:*');
    await invalidateResolvedCache(body.courseId);
    await auditLog(user.sub, user.tenantId, 'module.created', 'module', mod.id, { courseId: body.courseId }, request.ip);

    return reply.code(201).send({ success: true, data: mod });
  });

  // =========================================================================
  // PUT /:id — Update module
  // =========================================================================
  app.put<{ Params: { id: string } }>('/:id', {
    schema: {
      summary: 'Update module',
      tags: ['Modules'],
      security: BearerSecurity,
      params: UuidParam,
      body: {
        type: 'object',
        properties: {
          title: MultiLangTextSchema,
          description: MultiLangTextSchema,
          sortOrder: { type: 'integer', minimum: 0 },
          estimatedMinutes: { type: 'integer', exclusiveMinimum: 0 },
          isRequired: { type: 'boolean' },
        },
      },
    },
    preHandler: [app.authenticate, app.requireRole('trainer', 'admin_country', 'admin_rec', 'admin_continental')],
  }, async (request, reply) => {
    validateBody(uuidSchema, request.params.id);
    const body = validateBody(updateModuleSchema, request.body);
    const user = request.user;

    const mod = await queryOne(
      `UPDATE academy_core.modules SET
         title = COALESCE($2::jsonb, title),
         description = COALESCE($3::jsonb, description),
         sort_order = COALESCE($4, sort_order),
         estimated_minutes = COALESCE($5, estimated_minutes),
         is_required = COALESCE($6, is_required)
       WHERE id = $1
       RETURNING *`,
      [
        request.params.id,
        body.title ? JSON.stringify(body.title) : null,
        body.description ? JSON.stringify(body.description) : null,
        body.sortOrder ?? null,
        body.estimatedMinutes ?? null,
        body.isRequired ?? null,
      ],
    );

    if (!mod) {
      return reply.code(404).send({ success: false, error: 'Module not found' });
    }

    await cacheDel('courses:*');
    await invalidateResolvedCache(mod.course_id);
    await auditLog(user.sub, user.tenantId, 'module.updated', 'module', mod.id, {}, request.ip);

    return reply.send({ success: true, data: mod });
  });

  // =========================================================================
  // DELETE /:id — Delete module (cascades to lessons via FK)
  // =========================================================================
  app.delete<{ Params: { id: string } }>('/:id', {
    schema: {
      summary: 'Delete module',
      tags: ['Modules'],
      security: BearerSecurity,
      params: UuidParam,
    },
    preHandler: [app.authenticate, app.requireRole('admin_country', 'admin_rec', 'admin_continental')],
  }, async (request, reply) => {
    validateBody(uuidSchema, request.params.id);
    const user = request.user;

    const deleted = await queryOne(
      'DELETE FROM academy_core.modules WHERE id = $1 RETURNING id, course_id',
      [request.params.id],
    );

    if (!deleted) {
      return reply.code(404).send({ success: false, error: 'Module not found' });
    }

    await cacheDel('courses:*');
    await invalidateResolvedCache(deleted.course_id);
    await auditLog(user.sub, user.tenantId, 'module.deleted', 'module', request.params.id, {}, request.ip);

    return reply.code(204).send();
  });

  // =========================================================================
  // POST /reorder — Batch update sort_order for modules
  // =========================================================================
  app.post('/reorder', {
    schema: {
      summary: 'Reorder modules',
      description: 'Batch update sort_order for modules',
      tags: ['Modules'],
      security: BearerSecurity,
      body: {
        type: 'object',
        required: ['moduleIds'],
        properties: { moduleIds: { type: 'array', items: { type: 'string', format: 'uuid' }, minItems: 1 } },
      },
    },
    preHandler: [app.authenticate, app.requireRole('trainer', 'admin_country', 'admin_rec', 'admin_continental')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { moduleIds } = validateBody(reorderSchema, request.body);
    const user = request.user;

    let courseId: string | null = null;

    await transaction(async (client) => {
      for (let i = 0; i < moduleIds.length; i++) {
        const { rows } = await client.query(
          'UPDATE academy_core.modules SET sort_order = $2 WHERE id = $1 RETURNING course_id',
          [moduleIds[i], i],
        );
        if (rows[0] && !courseId) courseId = rows[0].course_id;
      }
    });

    if (courseId) {
      await cacheDel('courses:*');
      await invalidateResolvedCache(courseId);
    }
    await auditLog(user.sub, user.tenantId, 'modules.reordered', 'module', undefined, { moduleIds }, request.ip);

    return reply.send({ success: true, data: { reordered: moduleIds.length } });
  });
}
