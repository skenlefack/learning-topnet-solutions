// ============================================================================
// Topnet Academy mobile — API client
// Same backend as the website (learning.topnet-solutions.com/api/...), with the
// JWT of the signed-in learner as a Bearer token. The JWT lasts 24 h: it is
// renewed with the refresh token (long sign-in) before it expires, or after a
// 401, by one call shared by every request waiting for it. A network failure
// never signs the learner out: only the server refusing the refresh does.
// ============================================================================

export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || 'https://learning.topnet-solutions.com').replace(
  /\/$/,
  '',
);

/** Secure storage entry of the session (JWT, refresh token, account) */
export const SESSION_STORAGE_KEY = 'topnet-session';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export interface Tokens {
  token: string;
  refreshToken: string | null;
}

/** What /auth/login, /auth/register and /auth/refresh answer */
export interface AuthResponse<U> {
  token: string;
  refreshToken?: string;
  user: U;
}

let tokens: Tokens | null = null;
let onRefreshed: ((res: AuthResponse<unknown>) => void) | null = null;
let onUnauthorized: (() => void) | null = null;
let refreshing: Promise<void> | null = null;

/** Set by the session provider: every call then carries the token */
export function setTokens(next: Tokens | null) {
  tokens = next;
}

export function getRefreshToken() {
  return tokens?.refreshToken ?? null;
}

/** Session hooks: new tokens to save; the sign-in is over (refused by the server) */
export function setSessionHandlers(handlers: {
  onRefreshed: ((res: AuthResponse<unknown>) => void) | null;
  onUnauthorized: (() => void) | null;
}) {
  onRefreshed = handlers.onRefreshed;
  onUnauthorized = handlers.onUnauthorized;
}

/** Seconds since epoch at which a JWT expires (null: no expiry or unreadable) */
export function tokenExpiry(token: string): number | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(payload.padEnd(payload.length + ((4 - (payload.length % 4)) % 4), '=')));
    return typeof json.exp === 'number' ? json.exp : null;
  } catch {
    return null;
  }
}

/** Expired, or expiring within the next minute */
export function isExpired(token: string): boolean {
  const exp = tokenExpiry(token);
  return exp !== null && exp * 1000 <= Date.now() + 60_000;
}

function signedOut() {
  tokens = null;
  onUnauthorized?.();
}

/** Renews the JWT with the refresh token; concurrent callers share one call */
function refreshSession(): Promise<void> {
  if (refreshing) return refreshing;
  const refreshToken = tokens?.refreshToken;
  if (!refreshToken) {
    signedOut();
    return Promise.resolve();
  }
  refreshing = (async () => {
    let res: Response;
    try {
      res = await fetch(`${SITE_URL}/api/learning/auth/refresh`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // Offline: keep the session, the next call tries again
      throw new ApiError('Connexion impossible. Vérifiez votre accès à internet.', 0, 'NETWORK');
    }
    if (res.status === 401) {
      signedOut();
      return;
    }
    if (!res.ok) throw new ApiError('Service momentanément indisponible.', res.status);
    const body = (await res.json()) as AuthResponse<unknown>;
    tokens = { token: body.token, refreshToken: body.refreshToken ?? refreshToken };
    onRefreshed?.(body);
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** A JWT valid for at least a minute (renewed if needed), or null if signed out */
async function validToken(): Promise<string | null> {
  if (tokens && isExpired(tokens.token)) await refreshSession();
  return tokens?.token ?? null;
}

/** Authorization header for requests made outside api() (file downloads) */
export async function authHeaders(): Promise<Record<string, string>> {
  const token = await validToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

type Params = Record<string, string | number | boolean | undefined | null>;

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; params?: Params; auth?: boolean } = {},
): Promise<T> {
  const { method = 'GET', body, params, auth = true } = options;
  const qs = params
    ? Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&')
    : '';
  const url = `${SITE_URL}/api${path}${qs ? `?${qs}` : ''}`;

  const send = async (token: string | null) => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      return await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError('Connexion impossible. Vérifiez votre accès à internet.', 0, 'NETWORK');
    }
  };

  const token = auth ? await validToken() : null;
  let res = await send(token);

  // Token refused (revoked, or the clock of the phone is off): renew once, retry
  if (res.status === 401 && token && tokens?.token === token) {
    await refreshSession();
    if (tokens && tokens.token !== token) res = await send(tokens.token);
  } else if (res.status === 401 && token && tokens && tokens.token !== token) {
    // Renewed by another call meanwhile
    res = await send(tokens.token);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new ApiError(err?.error || `Erreur ${res.status}`, res.status, err?.code);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** Most endpoints answer { success, data } */
export async function apiData<T>(path: string, options?: Parameters<typeof api>[1]): Promise<T> {
  const json = await api<{ data: T }>(path, options);
  return json.data;
}
