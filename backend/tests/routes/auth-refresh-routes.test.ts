// ============================================================================
// Topnet Solutions Academy — Route Tests: long sign-in for the mobile app
// POST /auth/login (client: mobile) → refresh token; POST /auth/refresh;
// POST /auth/logout. Production mode, DB and refresh-token store mocked.
// ============================================================================
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import bcrypt from 'bcryptjs';

const TEST_SECRET = 'test-secret-for-refresh-routes';

const shared = vi.hoisted(() => ({ query: vi.fn(), queryOne: vi.fn() }));
const store = vi.hoisted(() => ({
  issueRefreshToken: vi.fn(),
  rotateRefreshToken: vi.fn(),
  revokeRefreshToken: vi.fn(),
  revokeAllRefreshTokens: vi.fn(),
}));

vi.mock('@topnet-academy/shared', async (importOriginal) => {
  const original = await importOriginal<typeof import('@topnet-academy/shared')>();
  return { ...original, query: shared.query, queryOne: shared.queryOne };
});
vi.mock('../../packages/academy-learning/src/services/refresh-tokens', () => store);

import authRoutes from '../../packages/academy-learning/src/routes/auth';

const account = {
  id: '6f1c2d3e-0000-4000-8000-000000000001',
  email: 'awa@example.com',
  first_name: 'Awa',
  last_name: 'Ndiaye',
  role: 'learner',
  tenant_id: '00000000-0000-0000-0000-000000000001',
  tenant_level: 'continental',
  preferred_language: 'fr',
  is_active: true,
};

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(fastifyJwt, { secret: TEST_SECRET, sign: { expiresIn: '24h' } });
  await app.register(authRoutes);
  await app.ready();
  return app;
}

describe('Auth routes — long sign-in (production mode)', () => {
  let app: FastifyInstance;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeAll(async () => {
    process.env.NODE_ENV = 'production';
    app = await buildApp();
  });

  afterAll(async () => {
    process.env.NODE_ENV = originalNodeEnv;
    await app.close();
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    const password_hash = await bcrypt.hash('Secret-2026', 4);
    shared.query.mockImplementation(async (sql: string) => (sql.includes('SELECT u.id') ? [{ ...account, password_hash }] : []));
    store.issueRefreshToken.mockResolvedValue('r'.repeat(43));
  });

  it('gives the mobile app a refresh token at sign-in, and a 24 h access token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'awa@example.com', password: 'Secret-2026', client: 'mobile' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.refreshToken).toBe('r'.repeat(43));
    expect(store.issueRefreshToken).toHaveBeenCalledWith(account.id);
    const claims = app.jwt.decode<{ exp: number; iat: number; sub: string }>(body.token)!;
    expect(claims.sub).toBe(account.id);
    expect(claims.exp - claims.iat).toBe(24 * 3600);
  });

  it('gives the website no refresh token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'awa@example.com', password: 'Secret-2026' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().refreshToken).toBeUndefined();
    expect(store.issueRefreshToken).not.toHaveBeenCalled();
  });

  it('trades a valid refresh token for a new pair with the current role', async () => {
    store.rotateRefreshToken.mockResolvedValue({
      status: 'ok',
      user: { ...account, role: 'trainer' },
      refreshToken: 'n'.repeat(43),
    });
    const res = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: 'o'.repeat(43) } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.refreshToken).toBe('n'.repeat(43));
    expect(body.user.role).toBe('trainer');
    expect(app.jwt.verify<{ role: string }>(body.token).role).toBe('trainer');
  });

  it.each(['invalid', 'reused', 'inactive'])('answers 401 REFRESH_INVALID for a %s token', async (status) => {
    store.rotateRefreshToken.mockResolvedValue({ status });
    const res = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: 'o'.repeat(43) } });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe('REFRESH_INVALID');
  });

  it('refuses a malformed refresh token without touching the store', async () => {
    const res = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: 'short' } });
    expect(res.statusCode).toBe(401);
    expect(store.rotateRefreshToken).not.toHaveBeenCalled();
  });

  it('revokes the refresh token at sign-out', async () => {
    store.revokeRefreshToken.mockResolvedValue(undefined);
    const res = await app.inject({ method: 'POST', url: '/auth/logout', payload: { refreshToken: 'o'.repeat(43) } });
    expect(res.statusCode).toBe(200);
    expect(store.revokeRefreshToken).toHaveBeenCalledWith('o'.repeat(43));
  });

  it('revokes every long sign-in when the password is reset', async () => {
    shared.queryOne.mockImplementation(async (sql: string) =>
      sql.includes('password_reset_tokens')
        ? { id: 'reset-1', user_id: account.id, expires_at: new Date(Date.now() + 3600_000), used_at: null }
        : { email: account.email, first_name: 'Awa', preferred_language: 'fr' },
    );
    const res = await app.inject({
      method: 'POST',
      url: '/auth/reset-password',
      payload: { token: 'reset-token', newPassword: 'New-Secret-2026' },
    });
    expect(res.statusCode).toBe(200);
    expect(store.revokeAllRefreshTokens).toHaveBeenCalledWith(account.id);
  });
});
