import { describe, expect, it } from 'vitest';

import {
  hashToken,
  refreshDecision,
  REUSE_GRACE_SECONDS,
} from '../../../packages/academy-learning/src/services/refresh-tokens';

const now = new Date('2026-12-23T12:00:00Z');
const later = new Date('2027-02-01T00:00:00Z');
const secondsAgo = (s: number) => new Date(now.getTime() - s * 1000);

describe('refreshDecision', () => {
  it('rejects an unknown token', () => {
    expect(refreshDecision(null, now)).toBe('invalid');
  });

  it('rotates a live token', () => {
    expect(refreshDecision({ expires_at: later, revoked_at: null, replaced_by: null }, now)).toBe('rotate');
  });

  it('rejects an expired token', () => {
    expect(refreshDecision({ expires_at: secondsAgo(1), revoked_at: null, replaced_by: null }, now)).toBe('invalid');
  });

  it('accepts a token replaced moments ago (answer lost on a bad network)', () => {
    const row = { expires_at: later, revoked_at: secondsAgo(REUSE_GRACE_SECONDS - 5), replaced_by: 'next' };
    expect(refreshDecision(row, now)).toBe('rotate');
  });

  it('flags a replaced token presented after the grace period as reused', () => {
    const row = { expires_at: later, revoked_at: secondsAgo(REUSE_GRACE_SECONDS + 5), replaced_by: 'next' };
    expect(refreshDecision(row, now)).toBe('reused');
  });

  it('simply refuses a token revoked by a sign-out', () => {
    expect(refreshDecision({ expires_at: later, revoked_at: secondsAgo(5), replaced_by: null }, now)).toBe('invalid');
  });
});

describe('hashToken', () => {
  it('is a stable SHA-256 hex digest that hides the token', () => {
    const h = hashToken('abc');
    expect(h).toBe(hashToken('abc'));
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain('abc');
  });
});
