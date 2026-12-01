// ============================================================================
// Refund Service — reverse a paid order (money + everything fulfillment granted)
// Runs under a row lock on the root order, so a refund can never happen twice.
// ============================================================================
import { transaction, publishEvent, TOPICS } from '@topnet-academy/shared';
import { getAdapter } from '../adapters/registry';
import type { RefundResult } from '../adapters/types';

export class RefundError extends Error {
  constructor(message: string, public readonly httpStatus: number) {
    super(message);
  }
}

interface RefundParams {
  orderRef: string;
  adminId: string;
  reason: string;
}

type RefundStatus = 'completed' | 'pending' | 'manual' | 'wallet' | 'none';

export interface RefundSummary {
  orderRef: string;
  refundedAmount: number;
  currency: string;
  refunds: { orderRef: string; amount: number; status: RefundStatus; refundRef?: string }[];
  revoked: {
    credits: number;
    days: number;
    vouchersDeactivated: number;
    vouchersAlreadyUsed: number;
    servicesCanceled: number;
  };
  installmentsCanceled: number;
}

/**
 * Refunds a paid order and every paid installment attached to it.
 * - Money: wallet payments are re-credited; API providers are refunded through
 *   their adapter when configured; anything else is flagged 'manual'.
 * - Grants: credits, unlimited days, unused vouchers and unscheduled services are revoked.
 * - Pending installments are canceled.
 * - Publishes ORDER_REFUNDED so academy-learning can revoke course access.
 */
export async function refundOrder(params: RefundParams): Promise<RefundSummary> {
  const { summary, event } = await transaction(async (client) => {
    const { rows: [order] } = await client.query(
      `SELECT * FROM academy_core.orders WHERE ref = $1 FOR UPDATE`,
      [params.orderRef],
    );
    if (!order) throw new RefundError('Order not found', 404);
    if (order.installment_no !== 1) {
      throw new RefundError('Refund the first installment of this purchase instead', 400);
    }
    if (order.status === 'refunded') throw new RefundError('Order already refunded', 409);
    if (order.status !== 'paid') throw new RefundError('Only paid orders can be refunded', 400);

    const { rows: children } = await client.query(
      `SELECT * FROM academy_core.orders WHERE parent_order_id = $1 FOR UPDATE`,
      [order.id],
    );
    const paidOrders = [order, ...children.filter((c: any) => c.status === 'paid')];
    const openInstallments = children.filter((c: any) => ['pending', 'awaiting', 'processing'].includes(c.status));

    // ---- 1. Cancel installments that were never paid ----------------------
    if (openInstallments.length > 0) {
      await client.query(
        `UPDATE academy_core.orders SET status = 'canceled', admin_note = $1, updated_at = NOW()
         WHERE id = ANY($2)`,
        [`Canceled by refund of ${order.ref}`, openInstallments.map((c: any) => c.id)],
      );
    }

    // ---- 2. Revoke what fulfillment granted --------------------------------
    const { rows: [offer] } = await client.query(
      `SELECT * FROM academy_core.offers WHERE id = $1`,
      [order.offer_id],
    );
    // Cart orders: courses bought as order lines
    const { rows: items } = await client.query(
      `SELECT course_id FROM academy_core.order_items WHERE order_id = $1`,
      [order.id],
    );
    const revoked: RefundSummary['revoked'] = {
      credits: 0, days: 0, vouchersDeactivated: 0, vouchersAlreadyUsed: 0, servicesCanceled: 0,
    };

    if (offer?.credits > 0) {
      // Credits already spent cannot be taken back; never go below zero
      const { rows: [wallet] } = await client.query(
        `SELECT id, credits FROM academy_core.user_wallets
         WHERE user_id = $1 AND tenant_id = $2 FOR UPDATE`,
        [order.user_id, order.tenant_id],
      );
      if (wallet) {
        const removed = Math.min(wallet.credits, offer.credits);
        await client.query(
          `UPDATE academy_core.user_wallets SET credits = credits - $1, updated_at = NOW() WHERE id = $2`,
          [removed, wallet.id],
        );
        revoked.credits = removed;
      }
    }

    if (offer?.days > 0) {
      await client.query(
        `UPDATE academy_core.user_wallets
         SET unlimited_until = unlimited_until - $1 * INTERVAL '1 day', updated_at = NOW()
         WHERE user_id = $2 AND tenant_id = $3 AND unlimited_until IS NOT NULL`,
        [offer.days, order.user_id, order.tenant_id],
      );
      revoked.days = offer.days;
    }

    const vouchers = await client.query(
      `UPDATE academy_core.coupons SET is_active = false
       WHERE source_order_id = $1 AND used_count = 0 AND is_active = true`,
      [order.id],
    );
    revoked.vouchersDeactivated = vouchers.rowCount ?? 0;
    const { rows: [used] } = await client.query(
      `SELECT COUNT(*)::int AS n FROM academy_core.coupons WHERE source_order_id = $1 AND used_count > 0`,
      [order.id],
    );
    revoked.vouchersAlreadyUsed = used?.n ?? 0;

    const services = await client.query(
      `UPDATE academy_core.purchased_services SET status = 'canceled', updated_at = NOW()
       WHERE order_id = $1 AND status IN ('to_schedule', 'scheduled')`,
      [order.id],
    );
    revoked.servicesCanceled = services.rowCount ?? 0;

    // ---- 3. Return the money last: the provider call is the only irreversible step
    const refunds: RefundSummary['refunds'] = [];
    for (const paid of paidOrders) {
      let status: RefundStatus = 'none';
      let refundRef: string | undefined;
      let raw: unknown;

      if (paid.amount <= 0) {
        status = 'none';
      } else if (paid.payment_method === 'wallet') {
        await client.query(
          `UPDATE academy_core.user_wallets SET credits = credits + $1, updated_at = NOW()
           WHERE user_id = $2 AND tenant_id = $3`,
          [paid.amount, paid.user_id, paid.tenant_id],
        );
        status = 'wallet';
      } else {
        const { rows: [provider] } = paid.provider_id
          ? await client.query(`SELECT * FROM academy_core.payment_providers WHERE id = $1`, [paid.provider_id])
          : { rows: [] as any[] };
        const adapter = provider ? getAdapter(provider.adapter_name, provider.integration_type) : null;

        if (adapter?.refundPayment && paid.provider_ref) {
          let result: RefundResult;
          try {
            result = await adapter.refundPayment({
              providerRef: paid.provider_ref,
              orderRef: paid.ref,
              amount: paid.amount,
              currency: paid.currency,
              reason: params.reason,
              provider: { id: provider.id, adapterName: provider.adapter_name, config: provider.config },
            });
          } catch (err: any) {
            throw new RefundError(`Payment provider refund failed: ${err.message}`, 502);
          }
          if (result.status === 'failed') {
            throw new RefundError(`Payment provider rejected the refund for ${paid.ref}`, 502);
          }
          status = result.status;
          refundRef = result.refundRef;
          raw = result.rawResponse;
        } else {
          status = 'manual';
        }
      }

      await client.query(
        `UPDATE academy_core.orders
         SET status = 'refunded', refunded_at = NOW(), refunded_by = $1, refund_reason = $2,
             refund_amount = $3, refund_status = $4, refund_ref = $5, updated_at = NOW()
         WHERE id = $6`,
        [params.adminId, params.reason, paid.amount, status, refundRef ?? null, paid.id],
      );
      await client.query(
        `INSERT INTO academy_core.payment_log
         (tenant_id, order_id, provider_adapter, event_type, direction, payload)
         VALUES ($1, $2, $3, 'refund', 'outbound', $4)`,
        [paid.tenant_id, paid.id, paid.payment_method || 'none',
         JSON.stringify({ status, refundRef, amount: paid.amount, reason: params.reason, adminId: params.adminId, raw })],
      );
      refunds.push({ orderRef: paid.ref, amount: paid.amount, status, refundRef });
    }

    const refundedAmount = refunds.reduce((sum, r) => sum + r.amount, 0);
    return {
      summary: {
        orderRef: order.ref,
        refundedAmount,
        currency: order.currency,
        refunds,
        revoked,
        installmentsCanceled: openInstallments.length,
      } satisfies RefundSummary,
      event: {
        tenantId: order.tenant_id as string,
        userId: order.user_id as string,
        payload: {
          orderRef: order.ref,
          offerId: order.offer_id,
          amount: refundedAmount,
          courseIds: [
            ...new Set([...((offer?.course_ids ?? []) as string[]), ...items.map((i: any) => i.course_id as string)]),
          ],
          assessmentIds: (offer?.assessment_ids ?? []) as string[],
          targetAssessmentId: order.target_assessment_id ?? null,
          reason: params.reason,
        },
      },
    };
  });

  try {
    await publishEvent(TOPICS.ORDER_REFUNDED, event.payload, event.tenantId, event.userId);
  } catch { /* Kafka non-blocking */ }

  return summary;
}
