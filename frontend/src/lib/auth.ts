// ============================================================================
// Topnet Solutions Academy — JWT Auth Utilities
// Edge-compatible (jose) for use in middleware + API routes
// ============================================================================
import { jwtVerify } from 'jose';

export const AUTH_COOKIE_NAME = 'topnet-token';

// Tokens are issued by the backend services, so they must be verified with the
// same JWT_SECRET. In production there is no fallback: verification fails closed.
function getSecret(): Uint8Array | null {
  const raw = process.env.JWT_SECRET;
  if (raw) return new TextEncoder().encode(raw);
  if (process.env.NODE_ENV === 'production') return null;
  return new TextEncoder().encode('dev-secret');
}

export async function verifyToken(token: string): Promise<Record<string, unknown> | null> {
  const secret = getSecret();
  if (!secret) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function buildCookieHeader(token: string): string {
  return `${AUTH_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24}`;
}

export function buildClearCookieHeader(): string {
  return `${AUTH_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
