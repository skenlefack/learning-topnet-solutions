'use client';
// ============================================================================
// Topnet Solutions Academy — Payment settings (Admin)
// Payment methods, discount codes and the offers sold on /shop
// ============================================================================
import { useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import ProviderManager from './ProviderManager';
import CouponManager from './CouponManager';
import OfferManager from './OfferManager';

const SECTIONS = ['providers', 'coupons', 'offers'] as const;
type Section = typeof SECTIONS[number];

export default function PaymentSettings() {
  const t = useTranslations('admin.payments');
  const [section, setSection] = useState<Section>('providers');

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-800 p-1">
        {SECTIONS.map((s) => (
          <button
            key={s}
            onClick={() => setSection(s)}
            className={clsx(
              'px-4 py-1.5 rounded-md text-sm font-medium transition-colors',
              section === s
                ? 'bg-white dark:bg-surface-dark-card text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            {t(`sections.${s}`)}
          </button>
        ))}
      </div>
      {section === 'providers' && <ProviderManager />}
      {section === 'coupons' && <CouponManager />}
      {section === 'offers' && <OfferManager />}
    </div>
  );
}
