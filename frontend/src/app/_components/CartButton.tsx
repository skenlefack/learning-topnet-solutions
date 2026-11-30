'use client';
// ============================================================================
// Topnet Solutions Academy — Header cart button with item count
// ============================================================================
import { useEffect } from 'react';
import Link from 'next/link';
import { ShoppingCart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuthStore } from '@/lib/store';
import { useCartStore } from '@/lib/cart';

export default function CartButton({ className = '' }: { className?: string }) {
  const t = useTranslations('cart');
  const token = useAuthStore((s) => s.token);
  const hydrated = useAuthStore((s) => s._hydrated);
  const count = useCartStore((s) => s.cart.count);
  const refresh = useCartStore((s) => s.refresh);

  // Reload on login/logout (also merges a visitor cart into the account)
  useEffect(() => {
    if (hydrated) refresh(token);
  }, [hydrated, token, refresh]);

  return (
    <Link
      href="/cart"
      aria-label={t('title')}
      title={t('title')}
      className={`relative p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors ${className}`}
    >
      <ShoppingCart className="w-5 h-5" />
      {count > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-gold text-brand-navy text-[10px] font-bold flex items-center justify-center">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
