-- ============================================================================
-- Migration 015: questions drawn for a path exam attempt
-- The path exam is scored against the questions it was given (an unanswered
-- question counts as wrong), not against the answers the client sends back.
-- ============================================================================

SET search_path TO academy_core, public;

ALTER TABLE assessment_attempts ADD COLUMN IF NOT EXISTS question_ids UUID[];
