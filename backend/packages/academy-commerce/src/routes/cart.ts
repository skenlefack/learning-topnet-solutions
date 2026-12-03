// ============================================================================
// Cart Routes — server-side cart of paid courses, checkout into a regular order
// Checkout creates an order without offer (offer_id NULL) plus order_items;
// payment, fulfillment and refunds then follow the standard order flow.
// ============================================================================
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  query, queryOne, transaction, validateBody, publishEvent, TOPICS, BearerSecurity,
} from '@topnet-academy/shared';
import { generateOrderRef, generateSponsorToken, applyCoupon } from '../services/order-service';
import { fulfillOrder } from '../services/fulfillment';

const addItemSchema = z.object({
  courseId: z.string().uuid(),
});

const checkoutSchema = z.object({
  coupon: z.string().trim().max(30).optional(),
});

// Enrollment statuses that mean the user already has the course
const OWNED_STATUSES = ['active', 'paused', 'completed'];

class CartError extends Error {
  constructor(message: string, public httpStatus: number, public code: string) {
    super(message);
  }
}

async function getOrCreateCartId(tenantId: string, userId: string): Promise<string> {
  const cart = await queryOne<{ id: string }>(
    `INSERT INTO academy_core.carts (tenant_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT (tenant_id, user_id) DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [tenantId, userId],
  );
  return cart!.id;
}

/** Cart lines with the current course price and whether the user already owns it */
async function loadCart(tenantId: string, userId: string) {
  const items = await query<any>(
    `SELECT ci.id, ci.course_id, ci.added_at,
            c.title, c.slug, c.thumbnail_url, c.level, c.status,
            c.is_paid, c.price, c.currency,
            EXISTS (
              SELECT 1 FROM academy_core.enrollments e
              WHERE e.user_id = $2 AND e.course_id = c.id AND e.status::text = ANY($3)
            ) AS already_owned
     FROM academy_core.carts ca
     JOIN academy_core.cart_items ci ON ci.cart_id = ca.id
     JOIN academy_core.courses c ON c.id = ci.course_id
     WHERE ca.tenant_id = $1 AND ca.user_id = $2
     ORDER BY ci.added_at`,
    [tenantId, userId, OWNED_STATUSES],
  );

  // A line is purchasable only if the course is still published, sold on its own and not owned
  const lines = items.map((i: any) => ({
    id: i.id,
    courseId: i.course_id,
    title: i.title,
    slug: i.slug,
    thumbnailUrl: i.thumbnail_url,
    level: i.level,
    price: i.price,
    currency: i.currency,
    available: i.status === 'published' && i.is_paid && i.price != null && !i.already_owned,
    alreadyOwned: i.already_owned,
  }));
  const payable = lines.filter((l) => l.available);
  const currency = payable[0]?.currency ?? lines[0]?.currency ?? 'XAF';
  const subtotal = payable.reduce((sum, l) => sum + l.price, 0);

  return { items: lines, count: lines.length, subtotal, currency };
}

export async function cartRoutes(app: FastifyInstance) {

  // GET /cart — current cart
  app.get('/', {
    schema: { summary: 'Get my cart', tags: ['Cart'], security: BearerSecurity },
    preHandler: [app.authenticate],
  }, async (req: any, reply) => {
    return reply.send({ success: true, data: await loadCart(req.user.tenantId, req.user.sub) });
  });

  // POST /cart/items — add a paid course
  app.post('/items', {
    schema: { summary: 'Add a course to my cart', tags: ['Cart'], security: BearerSecurity },
    preHandler: [app.authenticate],
  }, async (req: any, reply: FastifyReply) => {
    const { courseId } = validateBody(addItemSchema, req.body);
    const tenantId = req.user.tenantId;
    const userId = req.user.sub;

    const course = await queryOne<any>(
      `SELECT id, status, is_paid, price, currency FROM academy_core.courses WHERE id = $1`,
      [courseId],
    );
    if (!course || course.status !== 'published') {
      return reply.code(404).send({ success: false, error: 'Course not found', code: 'COURSE_NOT_FOUND' });
    }
    if (!course.is_paid) {
      return reply.code(400).send({ success: false, error: 'This course is free', code: 'COURSE_FREE' });
    }
    if (course.price == null) {
      return reply.code(400).send({
        success: false, error: 'This course is sold only through offers', code: 'COURSE_OFFER_ONLY',
      });
    }

    const owned = await queryOne(
      `SELECT 1 FROM academy_core.enrollments
       WHERE user_id = $1 AND course_id = $2 AND status::text = ANY($3)`,
      [userId, courseId, OWNED_STATUSES],
    );
    if (owned) {
      return reply.code(409).send({ success: false, error: 'You already have this course', code: 'ALREADY_OWNED' });
    }

    // One order = one currency
    const current = await loadCart(tenantId, userId);
    const other = current.items.find((i) => i.courseId !== courseId);
    if (other && other.currency !== course.currency) {
      return reply.code(409).send({
        success: false, error: 'Your cart contains courses in another currency', code: 'CURRENCY_MISMATCH',
      });
    }

    const cartId = await getOrCreateCartId(tenantId, userId);
    await query(
      `INSERT INTO academy_core.cart_items (cart_id, course_id) VALUES ($1, $2)
       ON CONFLICT (cart_id, course_id) DO NOTHING`,
      [cartId, courseId],
    );
    return reply.code(201).send({ success: true, data: await loadCart(tenantId, userId) });
  });

  // DELETE /cart/items/:courseId — remove a course
  app.delete('/items/:courseId', {
    schema: { summary: 'Remove a course from my cart', tags: ['Cart'], security: BearerSecurity },
    preHandler: [app.authenticate],
  }, async (req: any, reply) => {
    await query(
      `DELETE FROM academy_core.cart_items ci
       USING academy_core.carts ca
       WHERE ci.cart_id = ca.id AND ca.tenant_id = $1 AND ca.user_id = $2 AND ci.course_id = $3`,
      [req.user.tenantId, req.user.sub, req.params.courseId],
    );
    return reply.send({ success: true, data: await loadCart(req.user.tenantId, req.user.sub) });
  });

  // DELETE /cart — empty the cart
  app.delete('/', {
    schema: { summary: 'Empty my cart', tags: ['Cart'], security: BearerSecurity },
    preHandler: [app.authenticate],
  }, async (req: any, reply) => {
    await query(
      `DELETE FROM academy_core.cart_items ci
       USING academy_core.carts ca
       WHERE ci.cart_id = ca.id AND ca.tenant_id = $1 AND ca.user_id = $2`,
      [req.user.tenantId, req.user.sub],
    );
    return reply.send({ success: true, data: await loadCart(req.user.tenantId, req.user.sub) });
  });

  // POST /cart/checkout — turn the cart into an order
  app.post('/checkout', {
    schema: { summary: 'Checkout my cart', tags: ['Cart'], security: BearerSecurity },
    preHandler: [app.authenticate],
  }, async (req: any, reply: FastifyReply) => {
    const { coupon } = validateBody(checkoutSchema, req.body ?? {});
    const tenantId = req.user.tenantId;
    const userId = req.user.sub;

    const cart = await loadCart(tenantId, userId);
    const lines = cart.items.filter((i) => i.available);
    if (lines.length === 0) {
      return reply.code(400).send({ success: false, error: 'Your cart is empty', code: 'CART_EMPTY' });
    }
    if (lines.length !== cart.items.length) {
      // Prices or availability changed since the cart was displayed: let the user review it
      return reply.code(409).send({
        success: false, error: 'Some courses are no longer available', code: 'CART_CHANGED', data: cart,
      });
    }

    const subtotal = cart.subtotal;
    let discount = 0;
    let couponId: string | null = null;
    let couponCode: string | null = null;
    if (coupon) {
      const result = await applyCoupon(tenantId, coupon, subtotal, userId);
      discount = result.discount;
      couponId = result.couponId;
      couponCode = result.code;
    }
    const total = Math.max(0, subtotal - discount);
    const ref = generateOrderRef();

    let order: any;
    try {
      order = await transaction(async (client) => {
        const { rows: [created] } = await client.query(
          `INSERT INTO academy_core.orders
             (tenant_id, ref, user_id, offer_id, amount, total_amount, discount, currency,
              coupon_code, installment_no, installments_total, sponsor_token, status)
           VALUES ($1, $2, $3, NULL, $4, $4, $5, $6, $7, 1, 1, $8, 'pending')
           RETURNING *`,
          [tenantId, ref, userId, total, discount, cart.currency, couponCode, generateSponsorToken()],
        );

        for (const line of lines) {
          await client.query(
            `INSERT INTO academy_core.order_items (order_id, course_id, title, unit_price, currency)
             VALUES ($1, $2, $3, $4, $5)`,
            [created.id, line.courseId, JSON.stringify(line.title ?? {}), line.price, line.currency],
          );
        }

        if (couponId) {
          // Guarded increment: two concurrent checkouts cannot exceed max_uses
          const { rowCount } = await client.query(
            `UPDATE academy_core.coupons SET used_count = used_count + 1
             WHERE id = $1 AND used_count < max_uses`,
            [couponId],
          );
          if (!rowCount) throw new CartError('Coupon is no longer available', 400, 'COUPON_UNAVAILABLE');
          await client.query(
            `INSERT INTO academy_core.coupon_uses (coupon_id, user_id, order_id)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [couponId, userId, created.id],
          );
        }

        await client.query(
          `DELETE FROM academy_core.cart_items ci
           USING academy_core.carts ca
           WHERE ci.cart_id = ca.id AND ca.tenant_id = $1 AND ca.user_id = $2`,
          [tenantId, userId],
        );
        return created;
      });
    } catch (err) {
      if (err instanceof CartError) {
        return reply.code(err.httpStatus).send({ success: false, error: err.message, code: err.code });
      }
      throw err;
    }

    // Fully discounted: grant access right away
    if (total === 0) {
      await fulfillOrder({ orderRef: ref, method: 'coupon' });
      const fulfilled = await queryOne(`SELECT * FROM academy_core.orders WHERE ref = $1`, [ref]);
      return reply.code(201).send({ success: true, data: fulfilled });
    }

    try {
      await publishEvent(
        TOPICS.ORDER_CREATED,
        { orderRef: ref, courseIds: lines.map((l) => l.courseId), amount: total, total },
        tenantId, userId,
      );
    } catch { /* non-blocking */ }

    return reply.code(201).send({ success: true, data: order });
  });
}
