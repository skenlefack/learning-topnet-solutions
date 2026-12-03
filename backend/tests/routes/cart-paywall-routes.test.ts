// ============================================================================
// Topnet Solutions Academy — Route Tests: Cart (commerce) + paid course paywall
// SQL is faked: each statement is matched by pattern (no real DB)
// ============================================================================
import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import jwt from 'jsonwebtoken';

const TEST_SECRET = 'test-secret-for-cart-routes';

// ---------------------------------------------------------------------------
// Fake DB
// ---------------------------------------------------------------------------

interface State {
  course: any;
  owned: boolean;
  cartRows: any[];
  coupon: any;
  couponUsed: boolean;
  couponSlotFree: boolean;
  purchased: boolean;
}

let state: State;
const statements: { sql: string; params: any[] }[] = [];
const norm = (sql: string) => sql.replace(/\s+/g, ' ');

function cartLine(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ci-1', course_id: 'c0000000-0000-4000-8000-000000000001', added_at: '2026-12-01',
    title: { fr: 'Cours payant' }, slug: 'cours-payant', thumbnail_url: null, level: 'beginner',
    status: 'published', is_paid: true, price: 10000, currency: 'XAF', already_owned: false,
    ...overrides,
  };
}

function route(sql: string, params: any[] = []) {
  statements.push({ sql, params });
  const s = norm(sql);
  if (/FROM academy_core\.carts ca JOIN academy_core\.cart_items/.test(s)) return state.cartRows;
  if (/SELECT id, status, is_paid, price, currency FROM academy_core\.courses/.test(s)) return state.course ? [state.course] : [];
  if (/SELECT \* FROM academy_core\.courses WHERE id = \$1/.test(s)) return state.course ? [state.course] : [];
  if (/SELECT 1 FROM academy_core\.enrollments WHERE user_id = \$1 AND course_id = \$2 AND status::text/.test(s)) return state.owned ? [{}] : [];
  if (/INSERT INTO academy_core\.carts/.test(s)) return [{ id: 'cart-1' }];
  if (/FROM academy_core\.coupons WHERE tenant_id/.test(s)) return state.coupon ? [state.coupon] : [];
  if (/FROM academy_core\.coupon_uses/.test(s)) return state.couponUsed ? [{ id: 'use-1' }] : [];
  if (/SELECT 1 WHERE EXISTS/.test(s)) return state.purchased ? [{ '?column?': 1 }] : [];
  if (/INSERT INTO academy_core\.enrollments/.test(s)) return [{ id: 'enr-1', course_id: params[1], status: 'active' }];
  return [];
}

const fakeClient = {
  query: vi.fn(async (sql: string, params: any[] = []) => {
    statements.push({ sql, params });
    const s = norm(sql);
    if (/INSERT INTO academy_core\.orders/.test(s)) {
      return { rows: [{ id: 'order-1', ref: params[1], amount: params[3], status: 'pending' }] };
    }
    if (/UPDATE academy_core\.coupons SET used_count/.test(s)) return { rows: [], rowCount: state.couponSlotFree ? 1 : 0 };
    return { rows: [], rowCount: 1 };
  }),
};

vi.mock('@fastify/rate-limit', () => ({ default: vi.fn() }));

vi.mock('@topnet-academy/shared', async (importOriginal) => {
  const original = await importOriginal<typeof import('@topnet-academy/shared')>();
  return {
    ...original,
    query: vi.fn(async (sql: string, params?: any[]) => route(sql, params)),
    queryOne: vi.fn(async (sql: string, params?: any[]) => route(sql, params)[0] ?? null),
    transaction: vi.fn(async (fn: (c: typeof fakeClient) => unknown) => fn(fakeClient)),
    publishEvent: vi.fn().mockResolvedValue(undefined),
    cacheDel: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock('../../packages/academy-commerce/src/services/fulfillment', () => ({
  fulfillOrder: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../packages/academy-learning/src/services/progression-engine', () => ({
  getNextCourse: vi.fn().mockResolvedValue(null),
  calculateTimeEstimate: vi.fn().mockResolvedValue({ remainingMinutes: 120 }),
}));

import { authPlugin } from '@topnet-academy/shared';
import { cartRoutes } from '../../packages/academy-commerce/src/routes/cart';
import enrollmentRoutes from '../../packages/academy-learning/src/routes/enrollments';
import { fulfillOrder } from '../../packages/academy-commerce/src/services/fulfillment';

const COURSE_ID = 'c0000000-0000-4000-8000-000000000001';

function signToken(payload: Record<string, any> = {}): string {
  return jwt.sign({
    sub: 'usr-001', email: 'learner@example.com', role: 'learner',
    tenantId: 'tenant-1', tenantLevel: 'country', ...payload,
  }, TEST_SECRET, { expiresIn: '1h' });
}

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(fastifyJwt, { secret: TEST_SECRET });
  await app.register(authPlugin);
  await app.register(cartRoutes, { prefix: '/cart' });
  await app.register(enrollmentRoutes);
  app.setErrorHandler((error, _req, reply) =>
    reply.code(error.statusCode || 500).send({ success: false, error: error.message }));
  await app.ready();
  return app;
}

const ran = (pattern: RegExp) => statements.filter((st) => pattern.test(norm(st.sql)));

describe('Cart + paywall routes', () => {
  let app: FastifyInstance;
  const auth = { authorization: `Bearer ${signToken()}` };

  beforeAll(async () => { app = await buildApp(); });
  afterAll(async () => { await app.close(); });

  beforeEach(() => {
    vi.clearAllMocks();
    statements.length = 0;
    state = {
      course: { id: COURSE_ID, status: 'published', is_paid: true, price: 10000, currency: 'XAF', created_by: 'author-1', level: 'beginner' },
      owned: false,
      cartRows: [],
      coupon: null,
      couponUsed: false,
      couponSlotFree: true,
      purchased: false,
    };
  });

  // -------------------------------------------------------------------------
  // POST /cart/items
  // -------------------------------------------------------------------------

  describe('POST /cart/items', () => {
    const add = () => app.inject({ method: 'POST', url: '/cart/items', headers: auth, payload: { courseId: COURSE_ID } });

    it('requires authentication', async () => {
      const res = await app.inject({ method: 'POST', url: '/cart/items', payload: { courseId: COURSE_ID } });
      expect(res.statusCode).toBe(401);
    });

    it('rejects a free course', async () => {
      state.course.is_paid = false;
      const res = await add();
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('COURSE_FREE');
    });

    it('rejects a course sold only through offers (no unit price)', async () => {
      state.course.price = null;
      const res = await add();
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('COURSE_OFFER_ONLY');
    });

    it('rejects an unpublished course', async () => {
      state.course.status = 'draft';
      expect((await add()).statusCode).toBe(404);
    });

    it('rejects a course the user already has', async () => {
      state.owned = true;
      const res = await add();
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('ALREADY_OWNED');
    });

    it('rejects mixing currencies in one cart', async () => {
      state.cartRows = [cartLine({ course_id: 'other-course', currency: 'EUR' })];
      const res = await add();
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('CURRENCY_MISMATCH');
    });

    it('adds a paid course', async () => {
      const res = await add();
      expect(res.statusCode).toBe(201);
      const insert = ran(/INSERT INTO academy_core\.cart_items/);
      expect(insert).toHaveLength(1);
      expect(insert[0].params).toEqual(['cart-1', COURSE_ID]);
    });
  });

  // -------------------------------------------------------------------------
  // GET /cart
  // -------------------------------------------------------------------------

  it('GET /cart totals only the purchasable lines', async () => {
    state.cartRows = [
      cartLine(),
      cartLine({ id: 'ci-2', course_id: 'c2', price: 5000, already_owned: true }),
    ];
    const res = await app.inject({ method: 'GET', url: '/cart', headers: auth });
    expect(res.statusCode).toBe(200);
    const data = res.json().data;
    expect(data.count).toBe(2);
    expect(data.subtotal).toBe(10000);
    expect(data.items.map((i: any) => i.available)).toEqual([true, false]);
  });

  // -------------------------------------------------------------------------
  // POST /cart/checkout
  // -------------------------------------------------------------------------

  describe('POST /cart/checkout', () => {
    const checkout = (payload: Record<string, unknown> = {}) =>
      app.inject({ method: 'POST', url: '/cart/checkout', headers: auth, payload });

    it('refuses an empty cart', async () => {
      const res = await checkout();
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('CART_EMPTY');
    });

    it('asks for a review when a line is no longer purchasable', async () => {
      state.cartRows = [cartLine(), cartLine({ id: 'ci-2', course_id: 'c2', status: 'archived' })];
      const res = await checkout();
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('CART_CHANGED');
      expect(ran(/INSERT INTO academy_core\.orders/)).toHaveLength(0);
    });

    it('creates an offer-less order with one line per course and empties the cart', async () => {
      state.cartRows = [cartLine(), cartLine({ id: 'ci-2', course_id: 'c2', price: 5000 })];
      const res = await checkout();

      expect(res.statusCode).toBe(201);
      const order = ran(/INSERT INTO academy_core\.orders/)[0];
      expect(norm(order.sql)).toContain('NULL, $4, $4');
      expect(order.params.slice(3, 6)).toEqual([15000, 0, 'XAF']);
      const lines = ran(/INSERT INTO academy_core\.order_items/);
      expect(lines.map((l) => [l.params[1], l.params[3]])).toEqual([[COURSE_ID, 10000], ['c2', 5000]]);
      expect(ran(/DELETE FROM academy_core\.cart_items/)).toHaveLength(1);
      expect(fulfillOrder).not.toHaveBeenCalled();
    });

    it('applies a percent coupon and records its use', async () => {
      state.cartRows = [cartLine()];
      state.coupon = { id: 'cp-1', code: 'PROMO20', kind: 'percent', value: 20, used_count: 0, max_uses: 10, expires_at: null };
      const res = await checkout({ coupon: 'promo20' });

      expect(res.statusCode).toBe(201);
      expect(ran(/INSERT INTO academy_core\.orders/)[0].params.slice(3, 5)).toEqual([8000, 2000]);
      expect(ran(/INSERT INTO academy_core\.coupon_uses/)).toHaveLength(1);
    });

    it('fails cleanly when the last coupon use was taken concurrently', async () => {
      state.cartRows = [cartLine()];
      state.coupon = { id: 'cp-1', code: 'PROMO20', kind: 'percent', value: 20, used_count: 0, max_uses: 1, expires_at: null };
      state.couponSlotFree = false;
      const res = await checkout({ coupon: 'PROMO20' });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('COUPON_UNAVAILABLE');
    });

    it('grants access immediately when the order is fully discounted', async () => {
      state.cartRows = [cartLine()];
      state.coupon = { id: 'cp-1', code: 'FREE', kind: 'percent', value: 100, used_count: 0, max_uses: 10, expires_at: null };
      const res = await checkout({ coupon: 'FREE' });
      expect(res.statusCode).toBe(201);
      expect(fulfillOrder).toHaveBeenCalledWith(expect.objectContaining({ method: 'coupon' }));
    });
  });

  // -------------------------------------------------------------------------
  // POST /enrollments — paywall
  // -------------------------------------------------------------------------

  describe('POST /enrollments on a paid course', () => {
    const enroll = (headers = auth) =>
      app.inject({ method: 'POST', url: '/enrollments', headers, payload: { courseId: COURSE_ID } });

    it('returns 402 without a paid order', async () => {
      const res = await enroll();
      expect(res.statusCode).toBe(402);
      expect(res.json()).toMatchObject({ code: 'PAYMENT_REQUIRED', data: { price: 10000, currency: 'XAF' } });
      expect(ran(/INSERT INTO academy_core\.enrollments/)).toHaveLength(0);
    });

    it('enrolls a buyer', async () => {
      state.purchased = true;
      expect((await enroll()).statusCode).toBe(201);
    });

    it('lets the course author in without buying', async () => {
      expect((await enroll({ authorization: `Bearer ${signToken({ sub: 'author-1', role: 'trainer' })}` })).statusCode).toBe(201);
    });

    it('lets an admin in without buying', async () => {
      expect((await enroll({ authorization: `Bearer ${signToken({ role: 'admin_country' })}` })).statusCode).toBe(201);
    });

    it('keeps free courses open to everyone', async () => {
      state.course.is_paid = false;
      expect((await enroll()).statusCode).toBe(201);
      expect(ran(/SELECT 1 WHERE EXISTS/)).toHaveLength(0);
    });
  });
});
