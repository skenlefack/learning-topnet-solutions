'use client';
// ============================================================================
// Topnet Solutions Academy — Price + "add to cart" / "buy now" for a paid course
// Works for visitors too (local cart merged on login).
// ============================================================================
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShoppingCart, Zap, Check, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { useAuthStore } from '@/lib/store';
import { useCartStore, formatPrice } from '@/lib/cart';

interface Props {
  courseId: string;
  price: number;
  currency: string;
  /** Called when the API says the user already has the course */
  onOwned?: () => void;
  className?: string;
}

export default function CoursePurchaseActions({ courseId, price, currency, onOwned, className }: Props) {
  const t = useTranslations('cart');
  const router = useRouter();
  const token = useAuthStore((s) => s.token);
  const lang = useAuthStore((s) => s.language) || 'fr';
  const add = useCartStore((s) => s.add);
  const inCart = useCartStore((s) =>
    token ? s.cart.items.some((i) => i.courseId === courseId) : s.guestCourseIds.includes(courseId));
  const [busy, setBusy] = useState<'add' | 'buy' | null>(null);

  const addToCart = async (then: 'stay' | 'cart') => {
    setBusy(then === 'cart' ? 'buy' : 'add');
    try {
      const code = await add(token, courseId);
      if (code === 'ALREADY_OWNED') {
        toast.success(t('alreadyOwned'));
        onOwned?.();
        return;
      }
      if (code === 'CURRENCY_MISMATCH') {
        toast.error(t('currencyMismatch'));
        return;
      }
      if (code) {
        toast.error(t('addError'));
        return;
      }
      if (then === 'cart') router.push('/cart');
      else toast.success(t('added'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={clsx('space-y-3', className)}>
      <p className="text-2xl font-bold text-gray-900 dark:text-white">{formatPrice(price, currency, lang)}</p>
      {inCart ? (
        <Link
          href="/cart"
          className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-semibold bg-[#00B341] text-white hover:bg-[#009936] transition-colors"
        >
          <Check className="w-4 h-4" /> {t('viewCart')}
        </Link>
      ) : (
        <>
          <button
            onClick={() => addToCart('cart')}
            disabled={busy !== null}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-semibold bg-[#00B341] text-white hover:bg-[#009936] disabled:opacity-60 transition-colors"
          >
            {busy === 'buy' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            {t('buyNow')}
          </button>
          <button
            onClick={() => addToCart('stay')}
            disabled={busy !== null}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold border border-[#1B0CB3] text-[#1B0CB3] dark:border-blue-400 dark:text-blue-400 hover:bg-[#1B0CB3]/5 disabled:opacity-60 transition-colors"
          >
            {busy === 'add' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingCart className="w-4 h-4" />}
            {t('addToCart')}
          </button>
        </>
      )}
    </div>
  );
}
