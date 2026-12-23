// ============================================================================
// Topnet Academy mobile — signed-in learner
// The JWT and the refresh token (60-day sign-in, renewed at each use) live in
// the device's secure storage (Keychain / Keystore). Browsing
// the catalog works signed out; learning screens ask to sign in.
// ============================================================================
import * as SecureStore from 'expo-secure-store';
import { createContext, use, useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';

import { queryClient } from '@/lib/queries';
import {
  api,
  getRefreshToken,
  isExpired,
  SESSION_STORAGE_KEY as KEY,
  setSessionHandlers,
  setTokens,
  type AuthResponse,
} from '@/lib/api';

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
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  register: (input: { firstName: string; lastName: string; email: string; password: string }) => Promise<void>;
  signOut: () => void;
}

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

interface Stored {
  token: string;
  refreshToken?: string | null;
  user: SessionUser;
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isLoading, setLoading] = useState(true);

  const apply = useCallback((stored: Stored | null) => {
    setTokens(stored ? { token: stored.token, refreshToken: stored.refreshToken ?? null } : null);
    setUser(stored?.user ?? null);
    // Signed out: nothing of this learner stays in memory for the next account
    if (!stored) queryClient.clear();
    void writeStored(stored ? JSON.stringify(stored) : null);
  }, []);

  /** Revokes the long sign-in of this phone, then forgets it */
  const signOut = useCallback(() => {
    const refreshToken = getRefreshToken();
    if (refreshToken) {
      void api('/learning/auth/logout', { method: 'POST', body: { refreshToken }, auth: false }).catch(() => {});
    }
    apply(null);
  }, [apply]);

  useEffect(() => {
    setSessionHandlers({
      // Renewed tokens (and the account as it is now) are kept for the next launch
      onRefreshed: (res) => {
        const next = res as AuthResponse<SessionUser>;
        apply({ token: next.token, refreshToken: next.refreshToken ?? getRefreshToken(), user: next.user });
      },
      onUnauthorized: () => apply(null),
    });
    readStored()
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as Stored;
        // An expired JWT is renewed on the first call when a refresh token exists
        if (saved.token && (saved.refreshToken || !isExpired(saved.token))) apply(saved);
        else void writeStored(null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => setSessionHandlers({ onRefreshed: null, onUnauthorized: null });
  }, [apply]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const res = await api<AuthResponse<SessionUser>>('/learning/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password, client: 'mobile' },
        auth: false,
      });
      apply({ token: res.token, refreshToken: res.refreshToken ?? null, user: res.user });
    },
    [apply],
  );

  const register = useCallback(
    async (input: { firstName: string; lastName: string; email: string; password: string }) => {
      const res = await api<AuthResponse<SessionUser>>('/learning/auth/register', {
        method: 'POST',
        body: { ...input, email: input.email.trim(), client: 'mobile' },
        auth: false,
      });
      apply({ token: res.token, refreshToken: res.refreshToken ?? null, user: res.user });
    },
    [apply],
  );

  const value = useMemo<Session>(
    () => ({ user, isLoading, signIn, register, signOut }),
    [user, isLoading, signIn, register, signOut],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): Session {
  const ctx = use(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>');
  return ctx;
}
