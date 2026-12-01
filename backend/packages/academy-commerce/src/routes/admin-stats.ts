// ============================================================================
// Admin Stats Routes — Commerce dashboard stats
// ============================================================================
import type { FastifyInstance } from 'fastify';
import { query, queryOne, BearerSecurity } from '@topnet-academy/shared';

export async function adminStatsRoutes(app: FastifyInstance) {

  // GET /admin/stats — commerce dashboard
  app.get('/stats', {
    schema: { summary: 'Commerce dashboard stats', tags: ['Admin'], security: BearerSecurity },
    preHandler: [app.authenticate, app.requireRole('admin_country', 'admin_rec', 'admin_continental')],
  }, async (req: any, reply) => {
    const { clause, params } = req.tenantFilter();
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const monthISO = monthStart.toISOString();

    const pBase = [...params];
    const tIdx = pBase.length + 1;
    pBase.push(monthISO);

    const [
      revenueMonth, revenueTotal, awaitingCount,
      usersMonth, usersTotal, payersCount,
      servicesOpen, byOffer, daily,
    ] = await Promise.all([
      queryOne<any>(
        `SELECT COALESCE(SUM(amount),0)::int AS total
         FROM academy_core.orders WHERE ${clause} AND status = 'paid' AND paid_at >= $${tIdx}`,
        pBase,
      ),
      queryOne<any>(
        `SELECT COALESCE(SUM(amount),0)::int AS total
         FROM academy_core.orders WHERE ${clause} AND status = 'paid'`,
        params,
      ),
      queryOne<any>(
        `SELECT COUNT(*)::int AS count
         FROM academy_core.orders WHERE ${clause} AND status = 'awaiting'`,
        params,
      ),
      queryOne<any>(
        `SELECT COUNT(*)::int AS count
         FROM academy_core.users WHERE ${clause} AND created_at >= $${tIdx}`,
        pBase,
      ),
      queryOne<any>(
        `SELECT COUNT(*)::int AS count FROM academy_core.users WHERE ${clause}`,
        params,
      ),
      queryOne<any>(
        `SELECT COUNT(DISTINCT user_id)::int AS count
         FROM academy_core.orders WHERE ${clause} AND status = 'paid' AND amount > 0`,
        params,
      ),
      queryOne<any>(
        `SELECT COUNT(*)::int AS count
         FROM academy_core.purchased_services WHERE ${clause}
         AND status IN ('to_schedule', 'scheduled', 'in_progress')`,
        params,
      ),
      query(
        `SELECT o.offer_id, COALESCE(of.name, '{"fr":"Cours","en":"Courses","pt":"Cursos","ar":"دورات"}'::jsonb) AS offer_name, of.kind,
                COUNT(*)::int AS count, COALESCE(SUM(o.amount),0)::int AS amount
         FROM academy_core.orders o
         LEFT JOIN academy_core.offers of ON of.id = o.offer_id
         WHERE ${clause === '1=1' ? '1=1' : 'o.' + clause} AND o.status = 'paid'
         GROUP BY o.offer_id, of.name, of.kind
         ORDER BY amount DESC`,
        params,
      ),
      query(
        `SELECT paid_at::date AS day, SUM(amount)::int AS amount, COUNT(*)::int AS count
         FROM academy_core.orders
         WHERE ${clause} AND status = 'paid' AND paid_at >= NOW() - INTERVAL '30 days'
         GROUP BY paid_at::date ORDER BY day`,
        params,
      ),
    ]);

    return reply.send({
      success: true,
      data: {
        revenueMonth: revenueMonth?.total || 0,
        revenueTotal: revenueTotal?.total || 0,
        awaitingOrders: awaitingCount?.count || 0,
        usersMonth: usersMonth?.count || 0,
        usersTotal: usersTotal?.count || 0,
        payersCount: payersCount?.count || 0,
        servicesOpen: servicesOpen?.count || 0,
        byOffer,
        daily,
      },
    });
  });
}
