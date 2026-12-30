// ============================================================================
// Payment check — asks the provider for the status of an order's current
// attempt, then fulfills it or reopens the order. Used by the order page
// (GET /payments/:ref/verify) and by the background reconciler, which covers
// payments whose callback never arrived and whose page was closed.
// ============================================================================
import { query, queryOne } from '@topnet-academy/shared';
import { getAdapter } from '../adapters/registry';
import { fulfillOrder } from './fulfillment';
import { markAttemptFailed } from './order-service';

/** Providers ask not to poll a transaction more than every 30 s (NOKASH Check Status 611) */
const VERIFY_INTERVAL_MS = 30_000;
const lastVerify = new Map<string, number>();

export function verifyAllowed(providerRef: string, now = Date.now()): boolean {
  const last = lastVerify.get(providerRef);
  if (last && now - last < VERIFY_INTERVAL_MS) return false;
  lastVerify.set(providerRef, now);
  if (lastVerify.size > 5000) {
    for (const [k, t] of lastVerify) if (now - t >= VERIFY_INTERVAL_MS) lastVerify.delete(k);
  }
  return true;
}

export interface CheckResult {
  /** 'paid', 'failed' (attempt failed, order reopened) or the order's unchanged status */
  status: string;
  reason?: string | null;
}

/** One status check of the order's current attempt (no-op for manual providers or when throttled) */
export async function checkOrderPayment(order: any): Promise<CheckResult> {
  if (order.status === 'paid') return { status: 'paid' };
  if (!order.provider_id || !order.provider_ref) return { status: order.status };

  const provider = await queryOne<any>(
    `SELECT * FROM academy_core.payment_providers WHERE id = $1`,
    [order.provider_id],
  );
  if (!provider) return { status: order.status };

  const adapter = getAdapter(provider.adapter_name, provider.integration_type);
  if (adapter.integrationType === 'manual' || !verifyAllowed(order.provider_ref)) {
    return { status: order.status };
  }

  try {
    const result = await adapter.verifyPayment({
      providerRef: order.provider_ref,
      orderRef: order.ref,
      expectedAmount: order.amount,
      expectedCurrency: order.currency,
      provider: { id: provider.id, adapterName: provider.adapter_name, config: provider.config },
    });

    if (result.status === 'completed') {
      await fulfillOrder({ orderRef: order.ref, method: provider.adapter_name, providerRef: order.provider_ref });
      return { status: 'paid' };
    }

    if ((result.status === 'failed' || result.status === 'expired') && order.status === 'processing') {
      console.log(`[Verify] ${order.ref} ${result.status}${result.reason ? ` (${result.reason})` : ''}`);
      await markAttemptFailed(order.id, order.provider_ref, result.reason);
      return { status: 'failed', reason: result.reason ?? null };
    }
  } catch (err: any) {
    console.warn(`[Verify] ${order.ref} status check failed: ${err.message}`);
  }
  return { status: order.status };
}

/**
 * Safety net for callbacks that never arrived. NOKASH blocks IPs that poll its
 * status API on a timer, so each attempt is checked only a few times, once it
 * reaches each of these ages (no callback by then).
 */
const RECONCILE_AGES_MS = [10 * 60_000, 60 * 60_000, 24 * 60 * 60_000];
const reconciled = new Map<string, number>();

/** Checks the reconciler owes this attempt at this age (0, or the next stage number) */
export function reconcileStageDue(providerRef: string, attemptAt: Date | string, now = Date.now()): number {
  const age = now - new Date(attemptAt).getTime();
  const reached = RECONCILE_AGES_MS.filter((ms) => age >= ms).length;
  return reached > (reconciled.get(providerRef) ?? 0) ? reached : 0;
}

/**
 * Orders still "processing" whose current attempt started 10 minutes to 2 days
 * ago and is due a check at its age.
 */
export async function reconcileProcessingPayments(limit = 50): Promise<{ checked: number; paid: number; failed: number }> {
  const orders = await query<any>(
    `SELECT o.*, p.created_at AS attempt_at FROM academy_core.orders o
     JOIN academy_core.payments p ON p.order_id = o.id AND p.provider_ref = o.provider_ref
     WHERE o.status = 'processing' AND o.provider_ref IS NOT NULL
       AND p.created_at < NOW() - INTERVAL '10 minutes'
       AND p.created_at > NOW() - INTERVAL '2 days'
     ORDER BY o.created_at
     LIMIT $1`,
    [limit],
  );
  const totals = { checked: 0, paid: 0, failed: 0 };
  const now = Date.now();
  for (const order of orders) {
    const stage = reconcileStageDue(order.provider_ref, order.attempt_at, now);
    if (!stage) continue;
    reconciled.set(order.provider_ref, stage);
    const { status } = await checkOrderPayment(order);
    totals.checked++;
    if (status === 'paid') totals.paid++;
    if (status === 'failed') totals.failed++;
  }
  if (reconciled.size > 5000) {
    for (const ref of [...reconciled.keys()].slice(0, reconciled.size - 5000)) reconciled.delete(ref);
  }
  return totals;
}

/** Runs the reconciler every intervalMs (one run at a time); returns a stop function */
export function startPaymentReconciler(intervalMs = 5 * 60_000): () => void {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const t = await reconcileProcessingPayments();
      if (t.paid || t.failed) console.log(`[Reconciler] checked ${t.checked}, paid ${t.paid}, failed ${t.failed}`);
    } catch (err: any) {
      console.warn(`[Reconciler] run failed: ${err.message}`);
    } finally {
      running = false;
    }
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
