'use client';
// ============================================================================
// Topnet Solutions Academy — Cart page
// Review paid courses, apply a coupon, checkout into an order then pay it
// on the existing order page (/orders/[ref]).
// ============================================================================
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShoppingCart, Trash2, Loader2, Tag, Lock, AlertTriangle, BookOpen, ArrowRight, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { useAuthStore } from '@/lib/store';
import { useCartStore, formatPrice } from '@/lib/cart';
import { cartApi, publicApi } from '@/lib/api';
import CheckoutSteps from '@/app/_components/checkout/CheckoutSteps';
import PaymentTrust, { PaymentMethodChips } from '@/app/_components/checkout/PaymentTrust';

function localText(t: any, lang: string): string {
  if (!t) return '';
  if (typeof t === 'string') return t;
  return t[lang] || t.fr || t.en || '';
}

export default function CartPage() {
  const t = useTranslations('cart');
  const tc = useTranslations('checkout');
  const tLevels = useTranslations('levels');
  const router = useRouter();
  const token = useAuthStore((s) => s.token);
  const hydrated = useAuthStore((s) => s._hydrated);
  const lang = useAuthStore((s) => s.language) || 'fr';
  const { cart, guestCourseIds, loading, refresh, remove } = useCartStore();
  const [guestCourses, setGuestCourses] = useState<any[]>([]);
  const [coupon, setCoupon] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  useEffect(() => {
    if (hydrated) refresh(token);
  }, [hydrated, token, refresh]);

  // Visitors: show the locally kept courses
  useEffect(() => {
    if (token || guestCourseIds.length === 0) {
      setGuestCourses([]);
      return;
    }
    Promise.all(guestCourseIds.map((id) => publicApi.course(id).then((r) => r.data).catch(() => null)))
      .then((rows) => setGuestCourses(rows.filter(Boolean)));
  }, [token, guestCourseIds]);

  const items = token
    ? cart.items
    : guestCourses.map((c) => ({
        id: c.id, courseId: c.id, title: c.title, slug: c.slug, thumbnailUrl: c.thumbnail_url,
        level: c.level, price: c.price, currency: c.currency, available: Boolean(c.is_paid && c.price), alreadyOwned: false,
      }));
  const payable = items.filter((i) => i.available);
  const currency = payable[0]?.currency || 'XAF';
  const subtotal = payable.reduce((sum, i) => sum + (i.price || 0), 0);
  const hasUnavailable = items.length !== payable.length;

  const handleRemove = async (courseId: string) => {
    setRemoving(courseId);
    try {
      await remove(token, courseId);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setRemoving(null);
    }
  };

  const handleCheckout = async () => {
    if (!token) {
      router.push(`/login?redirect=${encodeURIComponent('/cart')}`);
      return;
    }
    setCheckingOut(true);
    try {
      const res = await cartApi.checkout(token, { coupon: coupon.trim() || undefined });
      const order = res.data;
      await refresh(token);
      if (order.status === 'paid') {
        toast.success(t('paidWithCoupon'));
        router.push('/courses');
      } else {
        router.push(`/orders/${order.ref}`);
      }
    } catch (err: any) {
      if (err.code === 'CART_CHANGED') {
        toast.error(t('cartChanged'));
        await refresh(token);
      } else {
        toast.error(err.message);
      }
    } finally {
      setCheckingOut(false);
    }
  };

  const showSpinner = !hydrated || (loading && items.length === 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <CheckoutSteps current={0} />

      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">{t('title')}</h1>
          {items.length > 0 && (
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{t('itemsCount', { count: items.length })}</p>
          )}
        </div>
        {items.length > 0 && (
          <Link href="/catalog" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1B0CB3] dark:text-blue-300 hover:underline">
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {tc('continueShopping')}
          </Link>
        )}
      </div>

      {showSpinner ? (
        <div className="grid lg:grid-cols-3 gap-6 animate-pulse" aria-busy="true">
          <div className="lg:col-span-2 space-y-3">
            {[0, 1].map((i) => <div key={i} className="h-28 rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700" />)}
          </div>
          <div className="h-72 rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700" />
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 px-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700">
          <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-[#1B0CB3]/5 dark:bg-blue-500/10">
            <ShoppingCart className="w-9 h-9 text-[#1B0CB3] dark:text-blue-300" />
          </div>
          <p className="text-lg font-semibold text-gray-900 dark:text-white">{t('empty')}</p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 mb-6">{tc('emptyText')}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/catalog" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1B0CB3] text-white text-sm font-semibold hover:bg-[#0D0670] transition-colors">
              {t('browseCatalog')} <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </Link>
            <Link href="/shop" className="inline-flex items-center px-5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
              {t('seeOffers')}
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-6 items-start">
          {/* Lines */}
          <div className="lg:col-span-2 space-y-3">
            {hasUnavailable && (
              <div className="flex items-start gap-2 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-sm">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {t('unavailableNotice')}
              </div>
            )}
            {items.map((item) => (
              <article
                key={item.courseId}
                className={clsx(
                  'group flex gap-4 p-3 sm:p-4 rounded-2xl bg-white dark:bg-gray-800 border transition-shadow',
                  item.available
                    ? 'border-gray-100 dark:border-gray-700 hover:shadow-md'
                    : 'border-amber-200 dark:border-amber-800/60',
                )}
              >
                <Link
                  href={`/catalog/${item.slug || item.courseId}`}
                  className="relative w-28 sm:w-36 aspect-video rounded-xl overflow-hidden bg-gradient-to-br from-[#1B0CB3]/10 to-[#00B341]/10 shrink-0 flex items-center justify-center"
                >
                  {item.thumbnailUrl
                    ? <img src={item.thumbnailUrl} alt="" className="w-full h-full object-cover" />
                    : <BookOpen className="w-7 h-7 text-[#1B0CB3]/50" />}
                </Link>
                <div className="flex-1 min-w-0 flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/catalog/${item.slug || item.courseId}`} className="font-semibold text-gray-900 dark:text-white hover:text-[#1B0CB3] dark:hover:text-blue-300 line-clamp-2">
                      {localText(item.title, lang)}
                    </Link>
                    <span className={clsx(
                      'shrink-0 text-base font-bold',
                      item.available ? 'text-gray-900 dark:text-white' : 'text-gray-400 line-through',
                    )}>
                      {item.price ? formatPrice(item.price, item.currency, lang) : '—'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {item.level && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                        {tLevels(item.level)}
                      </span>
                    )}
                    {!item.available && (
                      <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                        {item.alreadyOwned ? t('alreadyOwned') : t('unavailable')}
                      </span>
                    )}
                  </div>
                  <div className="mt-auto pt-2 flex justify-end">
                    <button
                      onClick={() => handleRemove(item.courseId)}
                      disabled={removing === item.courseId}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-medium text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-50 transition-colors"
                      aria-label={t('remove')}
                    >
                      {removing === item.courseId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      {t('remove')}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Summary */}
          <aside className="lg:sticky lg:top-24 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
              <div className="p-5 space-y-4">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t('summary')}</h2>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between text-gray-600 dark:text-gray-300">
                    <dt>{t('itemsCount', { count: payable.length })}</dt>
                    <dd className="font-medium">{formatPrice(subtotal, currency, lang)}</dd>
                  </div>
                </dl>

                {token && (
                  <div>
                    <label htmlFor="cart-coupon" className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                      <Tag className="w-3.5 h-3.5" /> {t('coupon')}
                    </label>
                    <input
                      id="cart-coupon"
                      value={coupon}
                      onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                      placeholder={t('couponPlaceholder')}
                      maxLength={30}
                      className="w-full px-3 py-2.5 rounded-xl text-sm border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 uppercase tracking-wide focus:outline-none focus:ring-2 focus:ring-[#1B0CB3]/30 focus:border-[#1B0CB3]"
                    />
                    <p className="text-[11px] text-gray-400 mt-1">{t('couponHint')}</p>
                  </div>
                )}

                <div className="flex items-baseline justify-between border-t border-dashed border-gray-200 dark:border-gray-700 pt-4">
                  <span className="font-semibold text-gray-900 dark:text-white">{t('total')}</span>
                  <span className="text-2xl font-extrabold text-gray-900 dark:text-white">{formatPrice(subtotal, currency, lang)}</span>
                </div>

                <button
                  onClick={handleCheckout}
                  disabled={checkingOut || payable.length === 0}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-[#00B341] text-white font-semibold shadow-sm shadow-[#00B341]/30 hover:bg-[#009936] disabled:opacity-50 disabled:shadow-none transition-colors"
                >
                  {checkingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  {token ? t('checkout') : t('loginToCheckout')}
                </button>
                <p className="text-xs text-center text-gray-500 dark:text-gray-400">{t('secureNotice')}</p>
              </div>
              <div className="px-5 py-3 bg-gray-50 dark:bg-gray-900/40 border-t border-gray-100 dark:border-gray-700">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-2">{tc('acceptedMethods')}</p>
                <PaymentMethodChips />
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 p-5">
              <PaymentTrust />
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
