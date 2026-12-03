// ============================================================================
// Auth store hydration: pages that wait for _hydrated (cart, cart button,
// locale sync) must not wait forever when a session is already stored.
// ============================================================================
import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('useAuthStore hydration', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('sets _hydrated when a session is already in localStorage', async () => {
    localStorage.setItem('topnet-academy-auth', JSON.stringify({
      state: { token: 'tok', isAuthenticated: true, user: { id: 'u1' }, language: 'fr', theme: 'light', _hydrated: false },
      version: 0,
    }));

    const { useAuthStore } = await import('@/lib/store');

    expect(useAuthStore.getState().token).toBe('tok');
    expect(useAuthStore.getState()._hydrated).toBe(true);
  });

  it('sets _hydrated for a visitor with nothing stored', async () => {
    const { useAuthStore } = await import('@/lib/store');
    expect(useAuthStore.getState()._hydrated).toBe(true);
  });
});
