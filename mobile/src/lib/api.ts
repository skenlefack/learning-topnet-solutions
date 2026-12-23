// ============================================================================
// Topnet Academy mobile — API client
// Same backend as the website (learning.topnet-solutions.com/api/...), with the
// JWT of the signed-in learner as a Bearer token.
// ============================================================================

export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || 'https://learning.topnet-solutions.com').replace(
  /\/$/,
  '',
);

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

/** Set by the session provider: every call then carries the token */
export function setAuthToken(token: string | null) {
  authToken = token;
}

/** Authorization header for requests made outside api() (file downloads) */
export function authHeaders(): Record<string, string> {
  return authToken ? { Authorization: `Bearer ${authToken}` } : {};
}

/** Called once when the API refuses the token (expired or revoked) */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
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

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && authToken) headers.Authorization = `Bearer ${authToken}`;

  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('Connexion impossible. Vérifiez votre accès à internet.', 0, 'NETWORK');
  }

  if (res.status === 401 && auth && authToken) onUnauthorized?.();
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
