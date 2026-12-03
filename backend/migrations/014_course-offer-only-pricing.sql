-- ============================================================================
-- Migration 014: paid courses without a unit price
-- A course included in an offer is paid even when it is not sold on its own:
-- is_paid = true with price NULL means "available only through offers".
-- A unit price, when set, stays positive; a free course has no price.
-- ============================================================================

SET search_path TO academy_core, public;

ALTER TABLE courses DROP CONSTRAINT IF EXISTS courses_price_check;
ALTER TABLE courses ADD CONSTRAINT courses_price_check
    CHECK ((price IS NULL OR price > 0) AND (is_paid OR price IS NULL));

-- Courses already included in an active offer can no longer be enrolled for free
UPDATE courses c SET is_paid = true, updated_at = NOW()
WHERE NOT c.is_paid
  AND EXISTS (SELECT 1 FROM offers o WHERE o.is_active AND c.id = ANY(o.course_ids));
