// ============================================================================
// Topnet Solutions Academy — Unit Tests: Order Fulfillment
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
  };
});

import { publishEvent, TOPICS } from '@topnet-academy/shared';
import { fulfillOrder } from '../../../packages/academy-commerce/src/services/fulfillment';

const mockPublish = vi.mocked(publishEvent);

let state: { order: any; offer: any; items: any[] };
const statements: string[] = [];

function route(sql: string) {
  const s = sql.replace(/\s+/g, ' ');
  statements.push(s);
  if (/FROM academy_core\.orders WHERE ref = \$1 FOR UPDATE/.test(s)) return { rows: state.order ? [state.order] : [] };
  if (/FROM academy_core\.offers WHERE id/.test(s)) return { rows: state.offer ? [state.offer] : [] };
  if (/FROM academy_core\.order_items/.test(s)) return { rows: state.items };
  return { rows: [], rowCount: 1 };
}

beforeEach(() => {
  vi.clearAllMocks();
  statements.length = 0;
  state = {
    order: {
      id: 'order-1', ref: 'CMD-001', tenant_id: 'tenant-1', user_id: 'user-1', offer_id: null,
      amount: 15000, total_amount: 15000, status: 'pending', installment_no: 1, installments_total: 1,
    },
    offer: null,
    items: [{ course_id: 'course-a' }, { course_id: 'course-b' }],
  };
  fakeClient.query.mockImplementation(async (sql: string) => route(sql));
});

const courseGrants = () => mockPublish.mock.calls
  .filter(([topic, payload]: any[]) => topic === TOPICS.ORDER_FULFILLED && payload.type === 'course_access')
  .map(([, payload]: any[]) => payload.courseId);

describe('fulfillOrder — cart orders', () => {
  it('marks the order paid and grants every purchased course', async () => {
    expect(await fulfillOrder({ orderRef: 'CMD-001', method: 'wallet' })).toBe(true);

    expect(statements.some((s) => /SET status = 'paid'/.test(s))).toBe(true);
    expect(courseGrants()).toEqual(['course-a', 'course-b']);
    expect(statements.some((s) => /FROM academy_core\.offers/.test(s))).toBe(false);
  });

  it('still publishes ORDER_PAID for an offer-less order', async () => {
    await fulfillOrder({ orderRef: 'CMD-001', method: 'wallet' });
    expect(mockPublish).toHaveBeenCalledWith(
      TOPICS.ORDER_PAID, expect.objectContaining({ orderRef: 'CMD-001' }), 'tenant-1', 'user-1',
    );
  });

  it('does nothing for a refunded order (late webhook)', async () => {
    state.order.status = 'refunded';
    expect(await fulfillOrder({ orderRef: 'CMD-001', method: 'wallet' })).toBe(false);
    expect(courseGrants()).toEqual([]);
  });

  it('is idempotent once paid', async () => {
    state.order.status = 'paid';
    expect(await fulfillOrder({ orderRef: 'CMD-001', method: 'wallet' })).toBe(true);
    expect(mockPublish).not.toHaveBeenCalled();
  });
});

describe('fulfillOrder — offer orders', () => {
  it('keeps granting the offer courses', async () => {
    state.order.offer_id = 'offer-1';
    state.items = [];
    state.offer = {
      id: 'offer-1', kind: 'course_access', credits: 0, days: 0, voucher_count: 0,
      services: [], course_ids: ['course-x'], assessment_ids: [],
    };
    await fulfillOrder({ orderRef: 'CMD-001', method: 'manual_transfer' });
    expect(courseGrants()).toEqual(['course-x']);
  });
});
