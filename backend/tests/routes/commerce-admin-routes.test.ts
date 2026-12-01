// ============================================================================
// Topnet Solutions Academy — Route Tests: commerce admin (payment providers,
// coupons, offers) + adapter selection
// SQL is faked: each statement is matched by pattern (no real DB)
// ============================================================================
import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import jwt from 'jsonwebtoken';

const TEST_SECRET = 'test-secret-for-commerce-admin';
process.env.PAYMENT_ENCRYPTION_KEY = 'test-payment-encryption-key';

// ---------------------------------------------------------------------------
// Fake DB
// ---------------------------------------------------------------------------

interface State {
  provider: any;
  coupon: any;
  duplicate: boolean;
}

let state: State;
const statements: { sql: string; params: any[] }[] = [];
const norm = (sql: string) => sql.replace(/\s+/g, ' ');

function route(sql: string, params: any[] = []) {
  statements.push({ sql, params });
  const s = norm(sql);
  if (/^INSERT INTO academy_core\.payment_providers/.test(s.trim())) {
    if (state.duplicate) throw Object.assign(new Error('duplicate key'), { code: '23505' });
    return [{ id: 'prov-new', adapter_name: params[1], integration_type: params[2] }];
  }
  if (/FROM academy_core\.payment_providers WHERE id = \$1/.test(s)) return state.provider ? [state.provider] : [];
  if (/^UPDATE academy_core\.payment_providers/.test(s.trim())) return state.provider ? [{ id: state.provider.id }] : [];
  if (/FROM academy_core\.coupons WHERE id = \$1/.test(s)) return state.coupon ? [state.coupon] : [];
  if (/^UPDATE academy_core\.coupons/.test(s.trim())) return [{ ...state.coupon }];
  if (/^UPDATE academy_core\.offers/.test(s.trim())) return [{ id: 'offer-1' }];
  return [];
}

vi.mock('@fastify/rate-limit', () => ({ default: vi.fn() }));

vi.mock('@topnet-academy/shared', async (importOriginal) => {
  const original = await importOriginal<typeof import('@topnet-academy/shared')>();
  return {
    ...original,
    query: vi.fn(async (sql: string, params?: any[]) => route(sql, params)),
    queryOne: vi.fn(async (sql: string, params?: any[]) => route(sql, params)[0] ?? null),
  };
});

import { authPlugin, decryptProviderConfig } from '@topnet-academy/shared';
import { providerRoutes } from '../../packages/academy-commerce/src/routes/providers';
import { couponRoutes } from '../../packages/academy-commerce/src/routes/coupons';
import { offerRoutes } from '../../packages/academy-commerce/src/routes/offers';
import { getAdapter } from '../../packages/academy-commerce/src/adapters/registry';

function signToken(payload: Record<string, any> = {}): string {
  return jwt.sign({
    sub: 'usr-admin', email: 'admin@example.com', role: 'admin_country',
    tenantId: 'tenant-1', tenantLevel: 'country', ...payload,
  }, TEST_SECRET, { expiresIn: '1h' });
}

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(fastifyJwt, { secret: TEST_SECRET });
  await app.register(authPlugin);
  // Same contract as tenantScopePlugin for a country admin (the plugin itself
  // runs SET search_path on the real pool)
  app.decorateRequest('tenantFilter', null);
  app.addHook('preHandler', async (req: any) => {
    req.tenantFilter = (offset = 1) => ({ clause: `tenant_id = $${offset}`, params: [req.user?.tenantId] });
  });
  await app.register(providerRoutes, { prefix: '/admin/providers' });
  await app.register(couponRoutes, { prefix: '/coupons' });
  await app.register(offerRoutes, { prefix: '/offers' });
  app.setErrorHandler((error, _req, reply) =>
    reply.code(error.statusCode || 500).send({ success: false, error: error.message }));
  await app.ready();
  return app;
}

const ran = (pattern: RegExp) => statements.filter((st) => pattern.test(norm(st.sql)));

const manualProvider = {
  adapterName: 'orange_money',
  integrationType: 'manual',
  displayName: { fr: 'Orange Money' },
  config: { instructions: 'Envoyez au 690 00 00 00' },
};

describe('Commerce admin routes', () => {
  let app: FastifyInstance;
  const admin = { authorization: `Bearer ${signToken()}` };

  beforeAll(async () => { app = await buildApp(); });
  afterAll(async () => { await app.close(); });

  beforeEach(() => {
    vi.clearAllMocks();
    statements.length = 0;
    state = { provider: null, coupon: null, duplicate: false };
  });

  // -------------------------------------------------------------------------
  // Payment providers
  // -------------------------------------------------------------------------

  describe('payment providers', () => {
    it('is reserved to admins', async () => {
      const res = await app.inject({
        method: 'GET', url: '/admin/providers',
        headers: { authorization: `Bearer ${signToken({ role: 'learner' })}` },
      });
      expect(res.statusCode).toBe(403);
    });

    it('creates a manual provider under its own code, in the admin tenant', async () => {
      const res = await app.inject({ method: 'POST', url: '/admin/providers', headers: admin, payload: manualProvider });
      expect(res.statusCode).toBe(201);
      const [insert] = ran(/INSERT INTO academy_core\.payment_providers/);
      expect(insert.params.slice(0, 3)).toEqual(['tenant-1', 'orange_money', 'manual']);
    });

    it('encrypts secrets before storing them', async () => {
      await app.inject({
        method: 'POST', url: '/admin/providers', headers: admin,
        payload: { ...manualProvider, adapterName: 'notchpay', integrationType: 'api', config: { secrets: { apiKey: 'sk_live_123' } } },
      });
      const stored = JSON.parse(ran(/INSERT INTO academy_core\.payment_providers/)[0].params[6]);
      expect(stored.secrets.apiKey).toMatch(/^encrypted:/);
      expect(decryptProviderConfig(stored).secrets).toEqual({ apiKey: 'sk_live_123' });
    });

    it('rejects an invalid code', async () => {
      const res = await app.inject({
        method: 'POST', url: '/admin/providers', headers: admin,
        payload: { ...manualProvider, adapterName: 'Orange Money' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('rejects a built-in adapter with another integration type', async () => {
      const res = await app.inject({
        method: 'POST', url: '/admin/providers', headers: admin,
        payload: { ...manualProvider, adapterName: 'manual_transfer', integrationType: 'api' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 409 when the code is already used in the tenant', async () => {
      state.duplicate = true;
      const res = await app.inject({ method: 'POST', url: '/admin/providers', headers: admin, payload: manualProvider });
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('PROVIDER_EXISTS');
    });

    it('never sends secret values back', async () => {
      state.provider = {
        id: 'prov-1', adapter_name: 'notchpay', integration_type: 'api',
        config: { init: { method: 'POST' }, secrets: { apiKey: 'encrypted:abc' } },
      };
      const res = await app.inject({ method: 'GET', url: '/admin/providers/prov-1', headers: admin });
      expect(res.statusCode).toBe(200);
      expect(res.json().data.config).toEqual({ init: { method: 'POST' }, secrets: { apiKey: '' } });
    });

    it('keeps a stored secret sent back empty and drops removed ones', async () => {
      state.provider = {
        id: 'prov-1', adapter_name: 'notchpay', integration_type: 'api',
        config: { secrets: { apiKey: 'encrypted:keep-me', old: 'encrypted:gone' } },
      };
      const res = await app.inject({
        method: 'PUT', url: '/admin/providers/prov-1', headers: admin,
        payload: { config: { secrets: { apiKey: '', webhookKey: 'whsec_1' } } },
      });
      expect(res.statusCode).toBe(200);
      const update = ran(/^ ?UPDATE academy_core\.payment_providers/)[0];
      const stored = JSON.parse(update.params[0]);
      expect(stored.secrets.apiKey).toBe('encrypted:keep-me');
      expect(stored.secrets.old).toBeUndefined();
      expect(stored.secrets.webhookKey).toMatch(/^encrypted:/);
    });

    it('scopes updates to the admin tenant', async () => {
      const res = await app.inject({
        method: 'PUT', url: '/admin/providers/prov-other', headers: admin, payload: { isActive: false },
      });
      expect(res.statusCode).toBe(404);
      const [lookup] = ran(/FROM academy_core\.payment_providers WHERE id = \$1/);
      expect(norm(lookup.sql)).toContain('tenant_id = $2');
      expect(lookup.params).toEqual(['prov-other', 'tenant-1']);
    });

    it('deactivates instead of deleting', async () => {
      state.provider = { id: 'prov-1' };
      const res = await app.inject({ method: 'DELETE', url: '/admin/providers/prov-1', headers: admin });
      expect(res.statusCode).toBe(204);
      expect(norm(ran(/UPDATE academy_core\.payment_providers/)[0].sql)).toContain('is_active = false');
    });
  });

  // -------------------------------------------------------------------------
  // Adapter selection
  // -------------------------------------------------------------------------

  it('picks the adapter from the integration type for custom provider codes', () => {
    expect(getAdapter('orange_money', 'manual').integrationType).toBe('manual');
    expect(getAdapter('notchpay', 'api').adapterName).toBe('generic_api');
    expect(getAdapter('manual_transfer').integrationType).toBe('manual');
    expect(getAdapter('wallet', 'wallet').adapterName).toBe('wallet');
  });

  // -------------------------------------------------------------------------
  // Coupons
  // -------------------------------------------------------------------------

  describe('coupons', () => {
    it('rejects a percentage above 100', async () => {
      const res = await app.inject({
        method: 'POST', url: '/coupons/admin', headers: admin, payload: { kind: 'percent', value: 150 },
      });
      expect(res.statusCode).toBe(400);
    });

    it('deactivates a coupon of the tenant', async () => {
      state.coupon = { id: 'cp-1', used_count: 0 };
      const res = await app.inject({
        method: 'PUT', url: '/coupons/admin/cp-1', headers: admin, payload: { isActive: false },
      });
      expect(res.statusCode).toBe(200);
      const [update] = ran(/UPDATE academy_core\.coupons/);
      expect(update.params).toEqual([false, 'cp-1']);
    });

    it('refuses a max uses below what was already used', async () => {
      state.coupon = { id: 'cp-1', used_count: 5 };
      const res = await app.inject({
        method: 'PUT', url: '/coupons/admin/cp-1', headers: admin, payload: { maxUses: 3 },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('MAX_USES_TOO_LOW');
    });

    it('returns 404 for a coupon outside the tenant', async () => {
      const res = await app.inject({
        method: 'PUT', url: '/coupons/admin/cp-x', headers: admin, payload: { isActive: false },
      });
      expect(res.statusCode).toBe(404);
    });
  });

  it('scopes offer updates to the admin tenant', async () => {
    const res = await app.inject({
      method: 'PUT', url: '/offers/admin/offer-1', headers: admin, payload: { isActive: false },
    });
    expect(res.statusCode).toBe(200);
    const [update] = ran(/UPDATE academy_core\.offers/);
    expect(norm(update.sql)).toMatch(/WHERE id = \$2 AND tenant_id = \$3/);
    expect(update.params).toEqual([false, 'offer-1', 'tenant-1']);
  });
});
