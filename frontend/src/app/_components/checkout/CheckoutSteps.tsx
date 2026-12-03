'use client';
// ============================================================================
// Topnet Solutions Academy — Checkout progress: Cart → Payment → Confirmation
// ============================================================================
import { Check } from 'lucide-react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';

const STEPS = ['stepCart', 'stepPayment', 'stepDone'] as const;

/** current: 0 = cart, 1 = payment, 2 = confirmation (2 with done = all completed) */
export default function CheckoutSteps({ current, done = false }: { current: 0 | 1 | 2; done?: boolean }) {
  const t = useTranslations('checkout');

  return (
    <ol className="flex items-center w-full max-w-xl mx-auto mb-8" aria-label={t('progress')}>
      {STEPS.map((key, i) => {
        const complete = i < current || (done && i === current);
        const active = i === current && !done;
        return (
          <li key={key} className={clsx('flex items-center', i < STEPS.length - 1 && 'flex-1')}>
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <span
                className={clsx(
                  'flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold transition-colors',
                  complete && 'bg-[#00B341] text-white',
                  active && 'bg-[#1B0CB3] text-white ring-4 ring-[#1B0CB3]/15',
                  !complete && !active && 'bg-white dark:bg-gray-800 text-gray-400 border border-gray-200 dark:border-gray-700',
                )}
                aria-current={active ? 'step' : undefined}
              >
                {complete ? <Check className="w-4 h-4" strokeWidth={3} /> : i + 1}
              </span>
              <span className={clsx(
                'text-xs font-medium whitespace-nowrap',
                active ? 'text-[#1B0CB3] dark:text-blue-300' : complete ? 'text-gray-700 dark:text-gray-200' : 'text-gray-400',
              )}>
                {t(key)}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <span className={clsx(
                'h-0.5 flex-1 mx-2 sm:mx-3 -mt-5 rounded-full',
                i < current ? 'bg-[#00B341]' : 'bg-gray-200 dark:bg-gray-700',
              )} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
