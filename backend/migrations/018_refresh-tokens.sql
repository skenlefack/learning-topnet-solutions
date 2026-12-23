-- ============================================================================
-- Migration 018: refresh tokens (long sign-in for the mobile app)
-- The access token (JWT) lasts 24 h; the app trades its refresh token for a
-- new pair. Only a SHA-256 of each refresh token is stored, so a database
-- leak gives no usable token. Each use replaces the token (rotation): a
-- replaced token presented again reveals a theft and revokes the whole family.
-- ============================================================================

SET search_path TO academy_core, public;

CREATE TABLE IF NOT EXISTS refresh_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    -- Where the sign-in happened ("mobile"), shown if sessions are ever listed
    client VARCHAR(30) NOT NULL DEFAULT 'mobile',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    -- The token that replaced this one at its last use
    replaced_by UUID REFERENCES refresh_tokens(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (user_id) WHERE revoked_at IS NULL;
