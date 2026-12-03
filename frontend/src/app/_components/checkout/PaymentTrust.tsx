'use client';
// ============================================================================
// Topnet Solutions Academy — Reassurance block shown next to the checkout:
// secure payment, accepted methods, immediate access
// ============================================================================
import { ShieldCheck, Zap, Headphones } from 'lucide-react';
import { useTranslations } from 'next-intl';

/** Accepted methods, drawn as plain colored chips (no third-party logos) */
export function PaymentMethodChips({ className = '' }: { className?: string }) {
  const t = useTranslations('checkout');
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#FFCC00] text-[#1d1d1b]">MTN MoMo</span>
      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#FF7900] text-white">Orange Money</span>
      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
        {t('bankCard')}
      </span>
    </div>
  );
}

export default function PaymentTrust() {
  const t = useTranslations('checkout');
  const items = [
    { icon: ShieldCheck, title: t('trustSecureTitle'), text: t('trustSecureText') },
    { icon: Zap, title: t('trustInstantTitle'), text: t('trustInstantText') },
    { icon: Headphones, title: t('trustSupportTitle'), text: t('trustSupportText') },
  ];

  return (
    <ul className="space-y-3">
      {items.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#00B341]/10 text-[#00B341]">
            <Icon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">{title}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
