// ============================================================================
// Topnet Solutions Academy — Route Tests: payment webhooks (NOKASH callbacks)
// SQL is faked: each statement is matched by pattern (no real DB); NOKASH
// Check Status 611 is faked through fetch.
// ============================================================================
import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import { createHmac } from 'crypto';

const I_KEY = 'nk-i-space-key';
const sign = (s: string) => `t=1,s=${createHmac('sha256', I_KEY).update(s).digest('hex')}`;

// ---------------------------------------------------------------------------
// Fake DB
// ---------------------------------------------------------------------------

let order: any;
const statements: { sql: string; params: any[] }[] = [];
const norm = (sql: string) => sql.replace(/\s+/g, ' ').trim();

function route(sql: string, params: any[] = []) {
  statements.push({ sql: norm(sql), params });
  const s = norm(sql);
  if (/FROM academy_core\.payment_providers WHERE tenant_id = \$1 AND adapter_name = \$2/.test(s)) {
    return [{
      id: 'prov-1', adapter_name: params[1], integration_type: 'api',
      config: { paymentMethod: 'MTN_MOMO', secrets: { iSpaceKey: I_KEY, appSpaceKey: 'app' } },
    }];
  }
  if (/FROM academy_core\.orders WHERE ref = \$1/.test(s)) return order && params[0] === order.ref ? [order] : [];
  if (/FROM academy_core\.orders WHERE provider_ref = \$1/.test(s)) return order && params[0] === order.provider_ref ? [order] : [];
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

const fulfillOrder = vi.fn().mockResolvedValue(true);
vi.mock('../../packages/academy-commerce/src/services/fulfillment', () => ({
  fulfillOrder: (...args: any[]) => fulfillOrder(...args),
}));

import { webhookRoutes } from '../../packages/academy-commerce/src/routes/webhooks';

const fetchMock = vi.fn();
function nokashStatus(data: Record<string, unknown>) {
  fetchMock.mockResolvedValueOnce({ status: 200, text: async () => JSON.stringify({ status: 'REQUEST_OK', data }) });
}

function callback(body: Record<string, unknown>, signature?: string) {
  const b = { amount: '500', statusReason: null, phone: '237670000000', ...body };
  return {
    method: 'POST' as const,
    url: '/webhooks/nokash_mtn/tenant-1',
    headers: {
      'content-type': 'application/json',
      'hmac-signature': signature ?? sign(`${b.id}:${b.amount}:${b.orderId}:${b.status}:${b.phone}`),
    },
    payload: JSON.stringify(b),
  };
}

describe('Payment webhooks — NOKASH', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(webhookRoutes, { prefix: '/webhooks' });
    await app.ready();
  });
  afterAll(async () => { await app.close(); });

  beforeEach(() => {
    statements.length = 0;
    fulfillOrder.mockClear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    order = {
      id: 'ord-1', ref: 'TN261203-AB12C', tenant_id: 'tenant-1', status: 'processing',
      amount: 500, currency: 'XAF', provider_ref: 'nk-2',
    };
  });

  it('answers 401 to a callback with a wrong signature and changes nothing', async () => {
    const res = await app.inject(callback({ id: 'nk-2', orderId: 'TN261203-AB12C-0a1b2c', status: 'SUCCESS' }, 't=1,s=deadbeef'));
    expect(res.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fulfillOrder).not.toHaveBeenCalled();
  });

  it('verifies a SUCCESS with Check Status 611, then fulfills the order', async () => {
    nokashStatus({ id: 'nk-2', orderId: 'TN261203-AB12C-0a1b2c', amount: '500', status: 'SUCCESS' });

    const res = await app.inject(callback({ id: 'nk-2', orderId: 'TN261203-AB12C-0a1b2c', status: 'SUCCESS' }));

    expect(res.statusCode).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toContain('transaction_id=nk-2');
    expect(fulfillOrder).toHaveBeenCalledWith(expect.objectContaining({ orderRef: 'TN261203-AB12C', providerRef: 'nk-2' }));
  });

  it('fulfills a payment confirmed late on an earlier attempt', async () => {
    nokashStatus({ id: 'nk-1', orderId: 'TN261203-AB12C-111111', amount: '500', status: 'SUCCESS' });

    await app.inject(callback({ id: 'nk-1', orderId: 'TN261203-AB12C-111111', status: 'SUCCESS' }));

    expect(fetchMock.mock.calls[0][0]).toContain('transaction_id=nk-1');
    expect(fulfillOrder).toHaveBeenCalledWith(expect.objectContaining({ providerRef: 'nk-1' }));
  });

  it('does not fulfill when NOKASH does not confirm the SUCCESS', async () => {
    nokashStatus({ id: 'nk-2', orderId: 'TN261203-AB12C-0a1b2c', amount: '500', status: 'PENDING' });
    await app.inject(callback({ id: 'nk-2', orderId: 'TN261203-AB12C-0a1b2c', status: 'SUCCESS' }));
    expect(fulfillOrder).not.toHaveBeenCalled();
  });

  it('ignores a duplicate callback for an order already paid', async () => {
    order.status = 'paid';
    const res = await app.inject(callback({ id: 'nk-2', orderId: 'TN261203-AB12C-0a1b2c', status: 'SUCCESS' }));
    expect(res.statusCode).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fulfillOrder).not.toHaveBeenCalled();
  });

  it('puts the order back to pending when the current attempt is canceled', async () => {
    const res = await app.inject(callback({ id: 'nk-2', orderId: 'TN261203-AB12C-0a1b2c', status: 'CANCELED', statusReason: 'TIMEOUT' }));

    expect(res.statusCode).toBe(200);
    const reset = statements.find((st) => /^UPDATE academy_core\.orders SET status = 'pending'/.test(st.sql));
    expect(reset?.params).toEqual(['ord-1', 'nk-2']);
    // The provider's reason is kept on the payment for the order page and support
    const failed = statements.find((st) => /^UPDATE academy_core\.payments SET status = 'failed'/.test(st.sql));
    expect(failed?.params).toEqual(['ord-1', 'nk-2', 'TIMEOUT']);
    expect(fulfillOrder).not.toHaveBeenCalled();
  });

  it('leaves the order alone when an older attempt fails', async () => {
    await app.inject(callback({ id: 'nk-1', orderId: 'TN261203-AB12C-111111', status: 'FAILED' }));
    expect(statements.some((st) => /^UPDATE academy_core\.orders/.test(st.sql))).toBe(false);
  });
});
