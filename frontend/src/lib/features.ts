// Feature switches, read at build time.

/** Live classes need a BigBlueButton server; hidden until one exists (NEXT_PUBLIC_LIVE_ENABLED=true). */
export const LIVE_ENABLED = process.env.NEXT_PUBLIC_LIVE_ENABLED === 'true';
