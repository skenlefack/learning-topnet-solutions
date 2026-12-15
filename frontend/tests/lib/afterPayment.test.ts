import { describe, it, expect, beforeEach } from 'vitest';
import { safeNext, rememberNext, recallNext } from '@/lib/afterPayment';

describe('afterPayment', () => {
  beforeEach(() => sessionStorage.clear());

  it('accepts only internal paths', () => {
    expect(safeNext('/skills/BUREAU?format=complet')).toBe('/skills/BUREAU?format=complet');
    expect(safeNext('https://evil.example')).toBeNull();
    expect(safeNext('//evil.example')).toBeNull();
    expect(safeNext('/\\evil.example')).toBeNull();
    expect(safeNext(null)).toBeNull();
  });

  it('recalls the page to return to for an order, query string first', () => {
    rememberNext('ORD-1', '/skills/DB?format=complet');
    expect(recallNext('ORD-1', null)).toBe('/skills/DB?format=complet');
    expect(recallNext('ORD-1', '/skills/IOT')).toBe('/skills/IOT');
    expect(recallNext('ORD-2', null)).toBeNull();
  });

  it('never stores an external address', () => {
    rememberNext('ORD-3', 'https://evil.example');
    expect(recallNext('ORD-3', null)).toBeNull();
  });
});
