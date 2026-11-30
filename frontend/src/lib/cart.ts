// ============================================================================
// Topnet Solutions Academy — Cart Store (Zustand)
// Signed-in users: the cart lives on the server (commerce /cart).
// Visitors: course ids are kept locally and merged into the server cart on login.
// ============================================================================
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { cartApi, type CartData } from './api';

const EMPTY: CartData = { items: [], count: 0, subtotal: 0, currency: 'XAF' };

interface CartState {
  cart: CartData;
  guestCourseIds: string[];
  loading: boolean;
  /** Load the server cart, merging any visitor cart first */
  refresh: (token: string | null) => Promise<void>;
  /** Add a course; returns the API error code when refused (e.g. ALREADY_OWNED) */
  add: (token: string | null, courseId: string) => Promise<string | null>;
  remove: (token: string | null, courseId: string) => Promise<void>;
  reset: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      cart: EMPTY,
      guestCourseIds: [],
      loading: false,

      refresh: async (token) => {
        if (!token) {
          set({ cart: { ...EMPTY, count: get().guestCourseIds.length } });
          return;
        }
        set({ loading: true });
        try {
          // Merge the visitor cart; courses already owned or free are skipped by the API
          const pending = get().guestCourseIds;
          for (const courseId of pending) {
            await cartApi.add(token, courseId).catch(() => null);
          }
          if (pending.length) set({ guestCourseIds: [] });
          const res = await cartApi.get(token);
          set({ cart: res.data });
        } catch {
          // Keep the last known cart on network errors
        } finally {
          set({ loading: false });
        }
      },

      add: async (token, courseId) => {
        if (!token) {
          const ids = get().guestCourseIds;
          if (!ids.includes(courseId)) set({ guestCourseIds: [...ids, courseId] });
          set({ cart: { ...EMPTY, count: get().guestCourseIds.length } });
          return null;
        }
        try {
          const res = await cartApi.add(token, courseId);
          set({ cart: res.data });
          return null;
        } catch (err: any) {
          return err?.code || 'ERROR';
        }
      },

      remove: async (token, courseId) => {
        if (!token) {
          const ids = get().guestCourseIds.filter((id) => id !== courseId);
          set({ guestCourseIds: ids, cart: { ...EMPTY, count: ids.length } });
          return;
        }
        const res = await cartApi.remove(token, courseId);
        set({ cart: res.data });
      },

      reset: () => set({ cart: EMPTY }),
    }),
    {
      name: 'topnet-academy-cart',
      // Only the visitor cart is persisted; the server cart is reloaded
      partialize: (state) => ({ guestCourseIds: state.guestCourseIds }),
    },
  ),
);

export function formatPrice(amount: number, currency: string, lang = 'fr'): string {
  try {
    return new Intl.NumberFormat(lang, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${new Intl.NumberFormat(lang).format(amount)} ${currency}`;
  }
}
