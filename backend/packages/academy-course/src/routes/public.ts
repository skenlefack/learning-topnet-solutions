// ============================================================================
// Topnet Solutions Academy — Public Routes (no authentication required)
// Platform stats, published courses listing, course detail with program
// ============================================================================
import { FastifyInstance } from 'fastify';
import { query, queryOne } from '@topnet-academy/shared';
import { RECOMMENDED_ORDER } from './courses';
import { search, type SearchIndex } from '../services/search-index';

// The search index is rebuilt from the database at most every 5 minutes
const INDEX_TTL_MS = 5 * 60 * 1000;
let searchIndex: { builtAt: number; index: SearchIndex } | null = null;

async function loadSearchIndex(): Promise<SearchIndex> {
  if (searchIndex && Date.now() - searchIndex.builtAt < INDEX_TTL_MS) return searchIndex.index;
  const [courses, paths, offers, tracks] = await Promise.all([
    query<any>(
      `SELECT c.id, c.slug, c.title, c.description, c.level, c.estimated_hours, c.is_paid, c.price, c.currency,
              c.thumbnail_url, c.tags, c.sort_order, k.name->>'fr' AS category_name, k.slug AS category_slug,
              COALESCE((SELECT array_agg(m.title->>'fr' ORDER BY m.sort_order) FROM academy_core.modules m WHERE m.course_id = c.id), '{}') AS modules,
              COALESCE((SELECT array_agg(l.title->>'fr' ORDER BY m.sort_order, l.sort_order)
                        FROM academy_core.lessons l JOIN academy_core.modules m ON m.id = l.module_id
                        WHERE m.course_id = c.id AND l.type <> 'quiz'), '{}') AS lessons
       FROM academy_core.courses c
       LEFT JOIN academy_core.course_categories k ON k.id = c.category_id
       WHERE c.status = 'published'`,
    ),
    query<any>(
      `SELECT p.id, p.slug, p.title, p.description, p.tags, p.estimated_hours,
              COALESCE(array_agg(pc.course_id ORDER BY pc.sort_order) FILTER (WHERE pc.course_id IS NOT NULL), '{}') AS course_ids
       FROM academy_core.learning_paths p
       LEFT JOIN academy_core.learning_path_courses pc ON pc.path_id = p.id
       WHERE p.is_published
       GROUP BY p.id`,
    ),
    query<any>(
      `SELECT code, name, price, currency, course_ids FROM academy_core.offers
       WHERE is_active AND kind = 'course_access'`,
    ),
    query<any>(
      `SELECT code, kind, name, short_name, metadata FROM academy_core.skill_tracks
       WHERE is_active ORDER BY sort_order`,
    ),
  ]);
  const index: SearchIndex = {
    courses: courses.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title || {},
      description: c.description || {},
      level: c.level,
      estimatedHours: c.estimated_hours == null ? null : Number(c.estimated_hours),
      isPaid: Boolean(c.is_paid),
      price: c.price == null ? null : Number(c.price),
      currency: c.currency || 'XAF',
      thumbnailUrl: c.thumbnail_url ?? null,
      tags: c.tags || [],
      sortOrder: c.sort_order ?? 0,
      category: c.category_slug ? { name: c.category_name, slug: c.category_slug } : null,
      modules: (c.modules || []).filter(Boolean),
      lessons: (c.lessons || []).filter(Boolean),
    })),
    paths: paths.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title || {},
      description: p.description || {},
      tags: p.tags || [],
      estimatedHours: p.estimated_hours == null ? null : Number(p.estimated_hours),
      courseIds: p.course_ids || [],
    })),
    offers: offers.map((o) => ({ code: o.code, name: o.name, price: Number(o.price), currency: o.currency, courseIds: o.course_ids || [] })),
    tracks: tracks.map((t) => ({
      code: t.code,
      kind: t.kind,
      name: t.name || {},
      shortName: t.short_name || t.name || {},
      category: t.metadata?.category ?? null,
      prepCourse: t.metadata?.prepCourse ?? null,
    })),
  };
  searchIndex = { builtAt: Date.now(), index };
  return index;
}

export async function publicRoutes(app: FastifyInstance) {
  // ─────────────────────────────────────────────────────────────────────────
  // GET /stats — Platform statistics (public)
  // ─────────────────────────────────────────────────────────────────────────
  app.get('/stats', {
    schema: {
      summary: 'Public platform statistics',
      tags: ['Public'],
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                courses: { type: 'number' },
                enrollments: { type: 'number' },
                certifications: { type: 'number' },
                paths: { type: 'number' },
              },
            },
          },
        },
      },
    },
  }, async (_request, reply) => {
    try {
      const [coursesRes, enrollmentsRes, certsRes, pathsRes] = await Promise.all([
        queryOne<{ count: string }>(`SELECT COUNT(*) FROM academy_core.courses WHERE status = 'published'`),
        queryOne<{ count: string }>(`SELECT COUNT(*) FROM academy_core.enrollments`),
        queryOne<{ count: string }>(`SELECT COUNT(*) FROM academy_core.certifications WHERE status = 'issued'`),
        queryOne<{ count: string }>(`SELECT COUNT(*) FROM academy_core.learning_paths`),
      ]);

      return reply.send({
        success: true,
        data: {
          courses: parseInt(coursesRes?.count || '0', 10),
          enrollments: parseInt(enrollmentsRes?.count || '0', 10),
          certifications: parseInt(certsRes?.count || '0', 10),
          paths: parseInt(pathsRes?.count || '0', 10),
        },
      });
    } catch (err: any) {
      app.log.warn(`[public/stats] DB unavailable: ${err.message}`);
      return reply.send({
        success: true,
        data: { courses: 0, enrollments: 0, certifications: 0, paths: 0 },
      });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────
  // GET /courses — Published courses listing (public)
  // ─────────────────────────────────────────────────────────────────────────
  app.get('/courses', {
    schema: {
      summary: 'List published courses (public)',
      tags: ['Public'],
      querystring: {
        type: 'object',
        properties: {
          limit: { type: 'number', default: 12 },
          offset: { type: 'number', default: 0 },
          lang: { type: 'string', enum: ['fr', 'en', 'ar', 'pt'], default: 'fr' },
          level: { type: 'string' },
          search: { type: 'string' },
          categoryId: { type: 'string', format: 'uuid' },
        },
      },
    },
  }, async (request, reply) => {
    const { limit = 12, offset = 0, level, search, categoryId } = request.query as any;
    // lang is interpolated into the SQL below: only known language codes get through
    const lang = (request.query as any).lang === 'en' ? 'en' : 'fr';

    try {
      const conditions = [`c.status = 'published'`];
      const params: any[] = [];
      let paramIdx = 1;

      if (level) {
        conditions.push(`c.level = $${paramIdx++}`);
        params.push(level);
      }

      if (search) {
        conditions.push(`(c.title->>'${lang}' ILIKE $${paramIdx} OR c.title->>'en' ILIKE $${paramIdx} OR c.description->>'${lang}' ILIKE $${paramIdx})`);
        params.push(`%${search}%`);
        paramIdx++;
      }

      if (categoryId) {
        conditions.push(`c.category_id = $${paramIdx++}`);
        params.push(categoryId);
      }

      const where = conditions.join(' AND ');

      const countRes = await queryOne<{ count: string }>(
        `SELECT COUNT(*) FROM academy_core.courses c WHERE ${where}`,
        params,
      );

      const rows = await query(
        `SELECT
          c.id, c.slug, c.title, c.description, c.level, c.estimated_hours,
          c.tags, c.thumbnail_url, c.published_at, c.metadata, c.category_id,
          c.is_paid, c.price, c.currency,
          (SELECT COUNT(*) FROM academy_core.modules m WHERE m.course_id = c.id) AS module_count,
          (SELECT COUNT(*) FROM academy_core.enrollments e WHERE e.course_id = c.id) AS enrollment_count
        FROM academy_core.courses c
        WHERE ${where}
        ORDER BY ${RECOMMENDED_ORDER}
        LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
        [...params, limit, offset],
      );

      return reply.send({
        success: true,
        data: rows.map((r: any) => ({
          ...r,
          module_count: parseInt(r.module_count || '0', 10),
          enrollment_count: parseInt(r.enrollment_count || '0', 10),
        })),
        meta: {
          total: parseInt(countRes?.count || '0', 10),
          limit,
          offset,
        },
      });
    } catch (err: any) {
      app.log.warn(`[public/courses] DB unavailable: ${err.message}`);
      return reply.send({ success: true, data: [], meta: { total: 0, limit, offset } });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────
  // GET /courses/:id — Course detail with module program (public)
  // Does NOT expose lesson IDs or content — only module structure
  // ─────────────────────────────────────────────────────────────────────────
  app.get('/courses/:id', {
    schema: {
      summary: 'Course detail with program (public)',
      tags: ['Public'],
      params: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };

    try {
      // Try by ID or by slug
      const course = await queryOne(
        `SELECT
          c.id, c.slug, c.title, c.description, c.level, c.estimated_hours,
          c.tags, c.thumbnail_url, c.passing_score, c.published_at, c.prerequisites,
          c.metadata, c.category_id, c.is_paid, c.price, c.currency,
          (SELECT COUNT(*) FROM academy_core.enrollments e WHERE e.course_id = c.id) AS enrollment_count
        FROM academy_core.courses c
        WHERE (c.id::text = $1 OR c.slug = $1) AND c.status = 'published'`,
        [id],
      );

      if (!course) {
        return reply.code(404).send({ success: false, error: 'Course not found' });
      }

      // Get modules with lesson counts (no lesson details exposed)
      const modules = await query(
        `SELECT
          m.id, m.title, m.description, m.sort_order, m.estimated_minutes, m.is_required,
          (SELECT COUNT(*) FROM academy_core.lessons l WHERE l.module_id = m.id) AS lesson_count
        FROM academy_core.modules m
        WHERE m.course_id = $1
        ORDER BY m.sort_order ASC`,
        [course.id],
      );

      // Active offers that include the course (the only way to buy it when it has no unit price)
      const offers = await query(
        `SELECT code, name, price, currency
         FROM academy_core.offers
         WHERE is_active AND $1 = ANY(course_ids)
         ORDER BY sort_order, price`,
        [course.id],
      );

      return reply.send({
        success: true,
        data: {
          ...course,
          offers,
          enrollment_count: parseInt(course.enrollment_count || '0', 10),
          modules: modules.map((m: any) => ({
            ...m,
            lesson_count: parseInt(m.lesson_count || '0', 10),
          })),
        },
      });
    } catch (err: any) {
      app.log.warn(`[public/courses/:id] DB unavailable: ${err.message}`);
      return reply.code(503).send({ success: false, error: 'Service temporarily unavailable' });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────
  // GET /search?q=&category= — Course search (public, accent and case insensitive)
  // ─────────────────────────────────────────────────────────────────────────
  app.get('/search', {
    schema: {
      summary: 'Search courses, paths and level tests (public)',
      description: 'Ranked search on titles, keywords, category, summary, module and lesson titles; without q, lists a category',
      tags: ['Public'],
      querystring: {
        type: 'object',
        properties: {
          q: { type: 'string', maxLength: 200, default: '' },
          category: { type: 'string', maxLength: 100 },
        },
      },
    },
  }, async (request, reply) => {
    const { q = '', category } = request.query as { q?: string; category?: string };
    try {
      const index = await loadSearchIndex();
      return reply.send({ success: true, data: search(index, q, { category }) });
    } catch (err: any) {
      app.log.warn(`[public/search] DB unavailable: ${err.message}`);
      return reply.code(503).send({ success: false, error: 'Service temporarily unavailable' });
    }
  });
}
