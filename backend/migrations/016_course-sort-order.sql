-- ============================================================================
-- Migration 016: display order of the courses
-- The catalog lists courses by category order, then by this number, so the
-- courses of a path appear in the order they should be followed.
-- ============================================================================

SET search_path TO academy_core, public;

ALTER TABLE courses ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_courses_sort_order ON courses (category_id, sort_order);
