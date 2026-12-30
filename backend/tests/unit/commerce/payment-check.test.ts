// ============================================================================
// Topnet Solutions Academy — Unit Tests: payment status check + reconciler
// Provider lookup and adapter are faked; fulfillment and order updates are spies
// ============================================================================
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@fastify/rate-limit', () => ({ default: vi.fn() }));

const mockQuery = vi.fn();
const mockQueryOne = vi.fn();
vi.mock('@topnet-academy/shared', async (importOriginal) => {
  const original = await importOriginal<typeof import('@topnet-academy/shared')>();
  return {
    ...original,
    query: (...args: any[]) => mockQuery(...args),
    queryOne: (...args: any[]) => mockQueryOne(...args),
  };
});

const verifyPayment = vi.fn();
let integrationType = 'api';
vi.mock('../../../packages/academy-commerce/src/adapters/registry', () => ({
  getAdapter: () => ({ integrationType, verifyPayment }),
}));

const fulfillOrder = vi.fn().mockResolvedValue(true);
vi.mock('../../../packages/academy-commerce/src/services/fulfillment', () => ({
  fulfillOrder: (...args: any[]) => fulfillOrder(...args),
}));

const markAttemptFailed = vi.fn().mockResolvedValue(undefined);
vi.mock('../../../packages/academy-commerce/src/services/order-service', () => ({
  markAttemptFailed: (...args: any[]) => markAttemptFailed(...args),
}));

import {
  checkOrderPayment, reconcileProcessingPayments, reconcileStageDue,
} from '../../../packages/academy-commerce/src/services/payment-check';

const PROVIDER = { id: 'prov-1', adapter_name: 'nokash_mtn', integration_type: 'api', config: {} };
let refSeq = 0;
/** Each test uses its own provider ref: the 30 s throttle is per transaction */
const order = (over: Record<string, unknown> = {}) => ({
  id: 'ord-1', ref: 'TN261203-AB12C', status: 'processing', amount: 500, currency: 'XAF',
  provider_id: 'prov-1', provider_ref: `nk-${++refSeq}`, ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  integrationType = 'api';
  mockQueryOne.mockResolvedValue(PROVIDER);
});

describe('checkOrderPayment', () => {
  it('fulfills the order when the provider confirms the payment', async () => {
    const o = order();
    verifyPayment.mockResolvedValueOnce({ status: 'completed', providerRef: o.provider_ref });

    expect(await checkOrderPayment(o)).toEqual({ status: 'paid' });
    expect(fulfillOrder).toHaveBeenCalledWith({ orderRef: o.ref, method: 'nokash_mtn', providerRef: o.provider_ref });
  });

  it('reopens the order with the provider reason when the attempt failed', async () => {
    const o = order();
    verifyPayment.mockResolvedValueOnce({ status: 'failed', providerRef: o.provider_ref, reason: 'TIMEOUT' });

    expect(await checkOrderPayment(o)).toEqual({ status: 'failed', reason: 'TIMEOUT' });
    expect(markAttemptFailed).toHaveBeenCalledWith('ord-1', o.provider_ref, 'TIMEOUT');
    expect(fulfillOrder).not.toHaveBeenCalled();
  });

  it('asks the provider at most once per 30 s for the same transaction', async () => {
    const o = order();
    verifyPayment.mockResolvedValue({ status: 'pending', providerRef: o.provider_ref });

    await checkOrderPayment(o);
    expect(await checkOrderPayment(o)).toEqual({ status: 'processing' });
    expect(verifyPayment).toHaveBeenCalledTimes(1);
  });

  it('never calls the provider for a manual payment', async () => {
    integrationType = 'manual';
    expect(await checkOrderPayment(order({ status: 'awaiting' }))).toEqual({ status: 'awaiting' });
    expect(verifyPayment).not.toHaveBeenCalled();
  });

  it('keeps the order unchanged when the provider cannot be reached', async () => {
    verifyPayment.mockRejectedValueOnce(new Error('timeout'));
    expect(await checkOrderPayment(order())).toEqual({ status: 'processing' });
    expect(markAttemptFailed).not.toHaveBeenCalled();
  });
});

describe('reconcileProcessingPayments', () => {
  const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

  it('checks each stale attempt once per stage and counts the outcomes', async () => {
    const paid = order({ id: 'o-paid', ref: 'TN-PAID', attempt_at: minutesAgo(15) });
    const failed = order({ id: 'o-failed', ref: 'TN-FAILED', attempt_at: minutesAgo(15) });
    const waiting = order({ id: 'o-wait', ref: 'TN-WAIT', attempt_at: minutesAgo(15) });
    mockQuery.mockResolvedValueOnce([paid, failed, waiting]);
    verifyPayment
      .mockResolvedValueOnce({ status: 'completed', providerRef: paid.provider_ref })
      .mockResolvedValueOnce({ status: 'expired', providerRef: failed.provider_ref, reason: 'TIMEOUT' })
      .mockResolvedValueOnce({ status: 'pending', providerRef: waiting.provider_ref });

    expect(await reconcileProcessingPayments()).toEqual({ checked: 3, paid: 1, failed: 1 });
    const [sql] = mockQuery.mock.calls[0];
    expect(sql).toContain("o.status = 'processing'");
    expect(sql).toContain("INTERVAL '10 minutes'");

    // Still pending on the next run: not asked again before the next stage
    mockQuery.mockResolvedValueOnce([waiting]);
    expect(await reconcileProcessingPayments()).toEqual({ checked: 0, paid: 0, failed: 0 });
    expect(verifyPayment).toHaveBeenCalledTimes(3);
  });
});

describe('reconcileStageDue', () => {
  it('is due at 10 min, 1 h and 24 h only', () => {
    const now = Date.now();
    const at = (min: number) => new Date(now - min * 60_000);
    expect(reconcileStageDue('nk-stage-a', at(5), now)).toBe(0);
    expect(reconcileStageDue('nk-stage-a', at(11), now)).toBe(1);
    expect(reconcileStageDue('nk-stage-b', at(61), now)).toBe(2);
    expect(reconcileStageDue('nk-stage-c', at(25 * 60), now)).toBe(3);
  });
});
