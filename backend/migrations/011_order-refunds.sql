-- ============================================================================
-- Migration 011: Order Refunds
-- Tracks who refunded an order, when, why, how much, and the provider outcome.
-- ============================================================================

SET search_path TO academy_core, public;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS refunded_by UUID REFERENCES users(id),
    ADD COLUMN IF NOT EXISTS refund_reason TEXT,
    ADD COLUMN IF NOT EXISTS refund_amount INTEGER,
    -- completed | pending | manual (admin refunds outside the platform) | wallet
    ADD COLUMN IF NOT EXISTS refund_status VARCHAR(20),
    ADD COLUMN IF NOT EXISTS refund_ref VARCHAR(200);

CREATE INDEX IF NOT EXISTS idx_orders_refunded ON orders(refunded_at DESC) WHERE refunded_at IS NOT NULL;
