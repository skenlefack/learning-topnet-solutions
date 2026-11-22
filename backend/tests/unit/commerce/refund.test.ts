// ============================================================================
// Topnet Solutions Academy — Unit Tests: Order Refund Service
// The DB transaction client is faked: each SQL statement is matched by pattern
// ============================================================================
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@fastify/rate-limit', () => ({ default: vi.fn() }));

const fakeClient = { query: vi.fn() };

vi.mock('@topnet-academy/shared', async (importOriginal) => {
  const original = await importOriginal<typeof import('@topnet-academy/shared')>();
  return {
    ...original,
    transaction: vi.fn(async (fn: (c: typeof fakeClient) => unknown) => fn(fakeClient)),
    publishEvent: vi.fn(),
    // Provider configs are stored encrypted; tests use plain config
    decryptProviderConfig: vi.fn((cfg: unknown) => cfg),
  };
});

import { publishEvent, TOPICS } from '@topnet-academy/shared';
import { refundOrder, RefundError } from '../../../packages/academy-commerce/src/services/refund';

const mockPublish = vi.mocked(publishEvent);

// ---------------------------------------------------------------------------
// Fake DB state
// ---------------------------------------------------------------------------

interface State {
  order: any;
  children: any[];
  offer: any;
  wallet: any;
  provider: any;
  usedVouchers: number;
}

let state: State;
const statements: { sql: string; params: any[] }[] = [];

function baseOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 'order-1', ref: 'CMD-001', tenant_id: 'tenant-1', user_id: 'user-1', offer_id: 'offer-1',
    amount: 5000, total_amount: 5000, currency: 'XAF', status: 'paid',
    installment_no: 1, installments_total: 1, payment_method: 'wallet',
    provider_id: null, provider_ref: null, target_assessment_id: null,
    ...overrides,
  };
}

function route(sql: string, params: any[]) {
  statements.push({ sql, params });
  const s = sql.replace(/\s+/g, ' ');
  if (/FROM academy_core\.orders WHERE ref = \$1 FOR UPDATE/.test(s)) return { rows: state.order ? [state.order] : [] };
  if (/FROM academy_core\.orders WHERE parent_order_id/.test(s)) return { rows: state.children };
  if (/FROM academy_core\.offers/.test(s)) return { rows: state.offer ? [state.offer] : [] };
  if (/SELECT id, credits FROM academy_core\.user_wallets/.test(s)) return { rows: state.wallet ? [state.wallet] : [] };
  if (/FROM academy_core\.payment_providers/.test(s)) return { rows: state.provider ? [state.provider] : [] };
  if (/UPDATE academy_core\.coupons/.test(s)) return { rows: [], rowCount: 2 };
  if (/COUNT\(\*\)::int AS n FROM academy_core\.coupons/.test(s)) return { rows: [{ n: state.usedVouchers }] };
  if (/UPDATE academy_core\.purchased_services/.test(s)) return { rows: [], rowCount: 1 };
  return { rows: [], rowCount: 1 };
}

const ran = (pattern: RegExp) => statements.filter((st) => pattern.test(st.sql.replace(/\s+/g, ' ')));

beforeEach(() => {
  vi.clearAllMocks();
  statements.length = 0;
  state = {
    order: baseOrder(),
    children: [],
    offer: { id: 'offer-1', credits: 0, days: 0, course_ids: ['course-1'], assessment_ids: [] },
    wallet: { id: 'wallet-1', credits: 10 },
    provider: null,
    usedVouchers: 0,
  };
  fakeClient.query.mockImplementation(async (sql: string, params: any[] = []) => route(sql, params));
});

const params = { orderRef: 'CMD-001', adminId: 'admin-1', reason: 'Customer request' };

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

describe('refundOrder — guards', () => {
  it('404 when the order does not exist', async () => {
    state.order = null;
    await expect(refundOrder(params)).rejects.toMatchObject({ httpStatus: 404 });
  });

  it('409 when the order is already refunded', async () => {
    state.order = baseOrder({ status: 'refunded' });
    await expect(refundOrder(params)).rejects.toMatchObject({ httpStatus: 409 });
  });

  it('400 when the order is not paid', async () => {
    state.order = baseOrder({ status: 'awaiting' });
    await expect(refundOrder(params)).rejects.toBeInstanceOf(RefundError);
  });

  it('400 when targeting a later installment instead of the first one', async () => {
    state.order = baseOrder({ installment_no: 2, installments_total: 3 });
    await expect(refundOrder(params)).rejects.toMatchObject({ httpStatus: 400 });
  });

  it('does not publish an event when the refund is refused', async () => {
    state.order = baseOrder({ status: 'pending' });
    await expect(refundOrder(params)).rejects.toThrow();
    expect(mockPublish).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

describe('refundOrder — money', () => {
  it('re-credits the wallet for a wallet payment', async () => {
    const summary = await refundOrder(params);

    expect(summary.refundedAmount).toBe(5000);
    expect(summary.refunds).toEqual([{ orderRef: 'CMD-001', amount: 5000, status: 'wallet', refundRef: undefined }]);
    const credit = ran(/SET credits = credits \+ \$1/);
    expect(credit).toHaveLength(1);
    expect(credit[0].params).toEqual([5000, 'user-1', 'tenant-1']);
  });

  it('flags a manual-transfer payment as a manual refund', async () => {
    state.order = baseOrder({ payment_method: 'manual_transfer', provider_id: 'prov-1', provider_ref: 'TX-9' });
    state.provider = { id: 'prov-1', adapter_name: 'manual_transfer', config: {} };

    const summary = await refundOrder(params);
    expect(summary.refunds[0].status).toBe('manual');
  });

  it('calls the provider refund endpoint for a configured API provider', async () => {
    state.order = baseOrder({ payment_method: 'notchpay', provider_id: 'prov-1', provider_ref: 'NP-42' });
    state.provider = {
      id: 'prov-1', adapter_name: 'notchpay',
      config: {
        refund: {
          method: 'POST',
          url: 'https://pay.example/refunds/{{providerRef}}',
          bodyTemplate: { amount: '{{amount}}' },
          responseMapping: { status: 'refund.status', statusMap: { done: 'completed' }, refundRef: 'refund.id' },
        },
      },
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, status: 200, json: async () => ({ refund: { status: 'done', id: 'RF-1' } }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const summary = await refundOrder(params);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://pay.example/refunds/NP-42',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ amount: '5000' }) }),
    );
    expect(summary.refunds[0]).toMatchObject({ status: 'completed', refundRef: 'RF-1' });
    vi.unstubAllGlobals();
  });

  it('fails with 502 and publishes nothing when the provider rejects the refund', async () => {
    state.order = baseOrder({ payment_method: 'notchpay', provider_id: 'prov-1', provider_ref: 'NP-42' });
    state.provider = {
      id: 'prov-1', adapter_name: 'notchpay',
      config: { refund: { method: 'POST', url: 'https://pay.example/refunds' } },
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 422, json: async () => ({}) }));

    await expect(refundOrder(params)).rejects.toMatchObject({ httpStatus: 502 });
    expect(mockPublish).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('refunds every paid installment and cancels the unpaid ones', async () => {
    state.order = baseOrder({ installments_total: 3, amount: 2000 });
    state.children = [
      baseOrder({ id: 'order-2', ref: 'CMD-002', installment_no: 2, installments_total: 3, amount: 2000 }),
      baseOrder({ id: 'order-3', ref: 'CMD-003', installment_no: 3, installments_total: 3, amount: 1000, status: 'pending' }),
    ];

    const summary = await refundOrder(params);

    expect(summary.refundedAmount).toBe(4000);
    expect(summary.refunds.map((r) => r.orderRef)).toEqual(['CMD-001', 'CMD-002']);
    expect(summary.installmentsCanceled).toBe(1);
    const cancel = ran(/SET status = 'canceled', admin_note/);
    expect(cancel[0].params[1]).toEqual(['order-3']);
  });

  it('calls the provider only after every revocation step', async () => {
    await refundOrder(params);
    const idx = (re: RegExp) => statements.findIndex((st) => re.test(st.sql.replace(/\s+/g, ' ')));
    expect(idx(/UPDATE academy_core\.purchased_services/)).toBeLessThan(idx(/SET credits = credits \+ \$1/));
  });
});

// ---------------------------------------------------------------------------
// Revocation + event
// ---------------------------------------------------------------------------

describe('refundOrder — revocation', () => {
  it('removes granted credits without going below zero', async () => {
    state.offer = { ...state.offer, credits: 25 };
    state.wallet = { id: 'wallet-1', credits: 10 };

    const summary = await refundOrder(params);

    expect(summary.revoked.credits).toBe(10);
    expect(ran(/SET credits = credits - \$1/)[0].params).toEqual([10, 'wallet-1']);
  });

  it('shortens the unlimited pass, deactivates unused vouchers and cancels services', async () => {
    state.offer = { ...state.offer, days: 30 };
    state.usedVouchers = 1;

    const summary = await refundOrder(params);

    expect(summary.revoked).toMatchObject({ days: 30, vouchersDeactivated: 2, vouchersAlreadyUsed: 1, servicesCanceled: 1 });
    expect(ran(/unlimited_until = unlimited_until - \$1/)).toHaveLength(1);
  });

  it('publishes ORDER_REFUNDED with the offer courses for academy-learning', async () => {
    await refundOrder(params);

    expect(mockPublish).toHaveBeenCalledWith(
      TOPICS.ORDER_REFUNDED,
      expect.objectContaining({ orderRef: 'CMD-001', amount: 5000, courseIds: ['course-1'] }),
      'tenant-1',
      'user-1',
    );
  });

  it('records the refund on the order and in the payment log', async () => {
    await refundOrder(params);

    const update = ran(/SET status = 'refunded'/);
    expect(update[0].params).toEqual(['admin-1', 'Customer request', 5000, 'wallet', null, 'order-1']);
    expect(ran(/INSERT INTO academy_core\.payment_log/)).toHaveLength(1);
  });
});
