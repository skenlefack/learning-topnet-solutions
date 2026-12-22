-- ============================================================================
-- Migration 017: course passages indexed for the tutor copilot
-- Each lesson of the indexed paths is cut into passages; each passage keeps
-- its embedding (a vector computed by the self-hosted model) so the tutor can
-- find the passages that answer a learner's question. Postgres only stores
-- the vectors: the search runs in memory in academy-tutor (no pgvector).
-- ============================================================================

SET search_path TO academy_core, public;

CREATE TABLE IF NOT EXISTS tutor_chunks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    heading TEXT,
    content TEXT NOT NULL,
    -- sha256 of the model and the embedded text: an unchanged passage is not embedded again
    content_hash TEXT NOT NULL,
    model TEXT NOT NULL,
    embedding REAL[] NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (lesson_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_tutor_chunks_course ON tutor_chunks (course_id);
