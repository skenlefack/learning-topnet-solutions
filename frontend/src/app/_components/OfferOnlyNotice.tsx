'use client';
// ============================================================================
// Topnet Solutions Academy — Paid course without a unit price: it is sold only
// through offers, so point the learner to them (or to the shop).
// ============================================================================
import Link from 'next/link';
import { Package, ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuthStore } from '@/lib/store';
import { formatPrice } from '@/lib/cart';
import { t as localText } from '@/lib/utils';

interface Offer {
  code: string;
  name: Record<string, string>;
  price: number;
  currency: string;
}

export default function OfferOnlyNotice({ offers }: { offers?: Offer[] }) {
  const t = useTranslations('cart');
  const lang = useAuthStore((s) => s.language) || 'fr';

  return (
    <div className="space-y-3 text-left">
      <p className="text-xs text-[var(--text-secondary,#6c757d)] leading-relaxed">{t('offerOnlyText')}</p>
      {offers && offers.length > 0 ? (
        <ul className="space-y-2">
          {offers.map((o) => (
            <li key={o.code}>
              <Link
                href={`/shop/${o.code}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#dee2e6] px-3 py-2.5 text-sm hover:border-[#1B0CB3] transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Package className="w-4 h-4 shrink-0 text-[#1B0CB3]" />
                  <span className="truncate font-medium">{localText(o.name, lang)}</span>
                </span>
                <span className="shrink-0 font-bold">{formatPrice(o.price, o.currency, lang)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Link
          href="/shop"
          className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-semibold bg-[#1B0CB3] text-white hover:bg-[#1509a0] transition-colors"
        >
          {t('seeOffers')} <ArrowRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}
