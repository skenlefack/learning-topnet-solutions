// ============================================================================
// Topnet Solutions Academy — refresh tokens (long sign-in for the mobile app)
// Opaque random tokens; only their SHA-256 is stored. Each use replaces the
// token (rotation). A replaced token presented again means it was copied:
// every token of the user is revoked — except within a short grace period,
// for a phone that lost the answer to its previous refresh on a bad network.
// ============================================================================
import crypto from 'crypto';
import { query, transaction } from '@topnet-academy/shared';

/** Sliding lifetime: each refresh gives 60 more days */
export const REFRESH_TOKEN_DAYS = 60;
/** A replaced token still accepted this long after its replacement */
export const REUSE_GRACE_SECONDS = 120;

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function newToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export interface TokenUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  tenant_id: string;
  tenant_level: string;
  preferred_language: string;
  is_active: boolean;
}

interface StoredToken {
  id: string;
  user_id: string;
  client: string;
  expires_at: Date;
  revoked_at: Date | null;
  replaced_by: string | null;
}

/** What to do with a presented token, from its stored row */
export function refreshDecision(
  row: Pick<StoredToken, 'expires_at' | 'revoked_at' | 'replaced_by'> | null,
  now: Date = new Date(),
): 'rotate' | 'invalid' | 'reused' {
  if (!row) return 'invalid';
  if (row.expires_at.getTime() <= now.getTime()) return 'invalid';
  if (!row.revoked_at) return 'rotate';
  // Replaced moments ago: the phone never received the new token
  if (row.replaced_by && now.getTime() - row.revoked_at.getTime() <= REUSE_GRACE_SECONDS * 1000) return 'rotate';
  // Revoked by a sign-out or a password change: simply refused
  if (!row.replaced_by) return 'invalid';
  return 'reused';
}

async function insertToken(client: any, userId: string, kind: string): Promise<{ id: string; token: string }> {
  const token = newToken();
  const { rows } = await client.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, client, expires_at)
     VALUES ($1, $2, $3, NOW() + make_interval(days => $4))
     RETURNING id`,
    [userId, hashToken(token), kind, REFRESH_TOKEN_DAYS],
  );
  return { id: rows[0].id, token };
}

/** A new refresh token at sign-in */
export async function issueRefreshToken(userId: string, kind = 'mobile'): Promise<string> {
  return transaction(async (client) => (await insertToken(client, userId, kind)).token);
}

export type RotateResult =
  | { status: 'ok'; user: TokenUser; refreshToken: string }
  | { status: 'invalid' | 'reused' | 'inactive' };

/** Trades a refresh token for a new one, with the user's current data */
export async function rotateRefreshToken(token: string): Promise<RotateResult> {
  return transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, user_id, client, expires_at, revoked_at, replaced_by
       FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE`,
      [hashToken(token)],
    );
    const row: StoredToken | null = rows[0] ?? null;
    const decision = refreshDecision(row);
    if (decision === 'invalid') return { status: 'invalid' as const };
    if (decision === 'reused') {
      await client.query(
        'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
        [row!.user_id],
      );
      return { status: 'reused' as const };
    }

    const { rows: users } = await client.query(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.role, u.tenant_id,
              u.preferred_language, u.is_active, t.level AS tenant_level
       FROM users u JOIN tenants t ON t.id = u.tenant_id
       WHERE u.id = $1`,
      [row!.user_id],
    );
    const user: TokenUser | undefined = users[0];
    if (!user || !user.is_active) {
      await client.query(
        'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
        [row!.user_id],
      );
      return { status: 'inactive' as const };
    }

    // Within the grace period the unused replacement is dropped
    if (row!.replaced_by) {
      await client.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL', [
        row!.replaced_by,
      ]);
    }
    const next = await insertToken(client, user.id, row!.client);
    await client.query(
      `UPDATE refresh_tokens
       SET revoked_at = COALESCE(revoked_at, NOW()), replaced_by = $2, last_used_at = NOW()
       WHERE id = $1`,
      [row!.id, next.id],
    );
    return { status: 'ok' as const, user, refreshToken: next.token };
  });
}

/** Sign-out on one device */
export async function revokeRefreshToken(token: string): Promise<void> {
  await query('UPDATE academy_core.refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL', [
    hashToken(token),
  ]);
}

/** Password changed, account disabled: every device signs in again */
export async function revokeAllRefreshTokens(userId: string): Promise<void> {
  await query('UPDATE academy_core.refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [
    userId,
  ]);
}
