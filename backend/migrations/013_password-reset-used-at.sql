-- ============================================================================
-- Migration 013: password_reset_tokens.used_at
-- Databases whose table predates migration 006 have a boolean "used" column
-- instead of "used_at" (CREATE TABLE IF NOT EXISTS skipped it), which broke
-- the forgot-password flow.
-- ============================================================================

SET search_path TO academy_core, public;

ALTER TABLE password_reset_tokens ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'academy_core'
      AND table_name = 'password_reset_tokens'
      AND column_name = 'used'
  ) THEN
    UPDATE password_reset_tokens SET used_at = created_at WHERE used AND used_at IS NULL;
  END IF;
END $$;
