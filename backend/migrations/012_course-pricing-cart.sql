-- ============================================================================
-- Migration 012: Course pricing + shopping cart
-- A course is free or paid (price set by its creator). Paid courses are bought
-- through a server-side cart; checkout creates a regular order whose lines are
-- stored in order_items, so payment, fulfillment and refunds reuse the existing
-- order flow. Cart orders have no offer (offer_id is NULL).
-- ============================================================================

SET search_path TO academy_core, public;

-- Course pricing ------------------------------------------------------------
ALTER TABLE courses
    ADD COLUMN IF NOT EXISTS is_paid BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS price INTEGER,
    ADD COLUMN IF NOT EXISTS currency VARCHAR(3) NOT NULL DEFAULT 'XAF';

ALTER TABLE courses DROP CONSTRAINT IF EXISTS courses_price_check;
ALTER TABLE courses ADD CONSTRAINT courses_price_check
    CHECK (NOT is_paid OR (price IS NOT NULL AND price > 0));

-- Orders without an offer (cart checkout) ------------------------------------
ALTER TABLE orders ALTER COLUMN offer_id DROP NOT NULL;

-- Cart: one per user and tenant ----------------------------------------------
CREATE TABLE IF NOT EXISTS carts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    user_id UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (tenant_id, user_id)
);

CREATE TABLE IF NOT EXISTS cart_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cart_id UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    added_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (cart_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_cart_items_cart ON cart_items(cart_id);

-- Order lines: price and title are snapshotted at checkout -------------------
CREATE TABLE IF NOT EXISTS order_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES courses(id),
    title JSONB NOT NULL DEFAULT '{}',
    unit_price INTEGER NOT NULL,
    currency VARCHAR(3) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (order_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_course ON order_items(course_id);
