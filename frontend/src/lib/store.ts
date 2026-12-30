// ============================================================================
// Topnet Solutions Academy — Auth Store (Zustand)
// Persisted to localStorage with hydration tracking
// ============================================================================
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  tenantId: string;
  tenantLevel: string;
  preferredLanguage: string;
  avatarUrl?: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  _hydrated: boolean;
  setHydrated: () => void;
  setAuth: (user: User, token: string) => void;
  logout: () => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  language: 'fr' | 'en';
  setLanguage: (lang: 'fr' | 'en') => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      _hydrated: false,
      setHydrated: () => set({ _hydrated: true }),
      setAuth: (user, token) => set({ user, token, isAuthenticated: true }),
      logout: () => set({ user: null, token: null, isAuthenticated: false }),
      theme: 'light',
      toggleTheme: () => set({ theme: get().theme === 'light' ? 'dark' : 'light' }),
      language: 'fr',
      setLanguage: (lang) => {
        const current = get().language;
        set({ language: lang });
        if (typeof window !== 'undefined' && current !== lang) {
          document.cookie = `topnet-locale=${lang}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
          window.location.reload();
        }
      },
    }),
    {
      name: 'topnet-academy-auth',
      // v1: only French and English remain; Arabic/Portuguese fall back to French
      version: 1,
      migrate: (persisted: any) => ({
        ...persisted,
        language: persisted?.language === 'en' ? 'en' : 'fr',
      }),
      // localStorage is synchronous: rehydration runs while create() is still
      // executing, before useAuthStore is assigned, so the callback must use the
      // store's own setter (useAuthStore.setState threw and the error was
      // swallowed, leaving _hydrated false: the cart page spun forever)
      onRehydrateStorage: (state) => () => {
        state.setHydrated();
      },
    },
  )
);
