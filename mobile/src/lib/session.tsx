// ============================================================================
// Topnet Academy mobile — signed-in learner
// The JWT lives in the device's secure storage (Keychain / Keystore). Browsing
// the catalog works signed out; learning screens ask to sign in.
// ============================================================================
import * as SecureStore from 'expo-secure-store';
import { createContext, use, useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';

import { api, setAuthToken, setUnauthorizedHandler } from '@/lib/api';

export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  preferredLanguage?: string;
}

interface Session {
  user: SessionUser | null;
  token: string | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  register: (input: { firstName: string; lastName: string; email: string; password: string }) => Promise<void>;
  signOut: () => void;
}

const KEY = 'topnet-session';
const SessionContext = createContext<Session | null>(null);

async function readStored(): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(KEY);
}

async function writeStored(value: string | null) {
  if (Platform.OS === 'web') {
    try {
      if (value === null) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, value);
    } catch {
      /* unavailable */
    }
    return;
  }
  if (value === null) await SecureStore.deleteItemAsync(KEY);
  else await SecureStore.setItemAsync(KEY, value);
}

/** Seconds since epoch at which the token expires, null if unreadable */
export function tokenExpiry(token: string): number | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(payload.padEnd(payload.length + ((4 - (payload.length % 4)) % 4), '=')));
    return typeof json.exp === 'number' ? json.exp : null;
  } catch {
    return null;
  }
}

function isExpired(token: string): boolean {
  const exp = tokenExpiry(token);
  return exp !== null && exp * 1000 <= Date.now() + 60_000;
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<{ user: SessionUser | null; token: string | null }>({ user: null, token: null });
  const [isLoading, setLoading] = useState(true);

  const apply = useCallback((token: string | null, user: SessionUser | null) => {
    setAuthToken(token);
    setState({ token, user });
    void writeStored(token && user ? JSON.stringify({ token, user }) : null);
  }, []);

  const signOut = useCallback(() => apply(null, null), [apply]);

  useEffect(() => {
    setUnauthorizedHandler(signOut);
    readStored()
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as { token: string; user: SessionUser };
        if (saved.token && !isExpired(saved.token)) apply(saved.token, saved.user);
        else void writeStored(null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => setUnauthorizedHandler(null);
  }, [apply, signOut]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const res = await api<{ token: string; user: SessionUser }>('/learning/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
        auth: false,
      });
      apply(res.token, res.user);
    },
    [apply],
  );

  const register = useCallback(
    async (input: { firstName: string; lastName: string; email: string; password: string }) => {
      const res = await api<{ token: string; user: SessionUser }>('/learning/auth/register', {
        method: 'POST',
        body: { ...input, email: input.email.trim() },
        auth: false,
      });
      apply(res.token, res.user);
    },
    [apply],
  );

  const value = useMemo<Session>(
    () => ({ ...state, isLoading, signIn, register, signOut }),
    [state, isLoading, signIn, register, signOut],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): Session {
  const ctx = use(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>');
  return ctx;
}
