// ============================================================================
// Where to go once an order is paid (e.g. back to the skill test being bought)
// Kept per order in sessionStorage: card and Mobile Money payments may leave
// the order page and come back without the query string.
// ============================================================================

/** Only internal paths: never an open redirect to another site */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return null;
  return next;
}

export function rememberNext(orderRef: string, next: string | null): void {
  const safe = safeNext(next);
  if (!safe) return;
  try {
    sessionStorage.setItem(`order-next:${orderRef}`, safe);
  } catch {
    // Private mode: the query string still carries it
  }
}

export function recallNext(orderRef: string, fromQuery: string | null): string | null {
  const direct = safeNext(fromQuery);
  if (direct) return direct;
  try {
    return safeNext(sessionStorage.getItem(`order-next:${orderRef}`));
  } catch {
    return null;
  }
}
