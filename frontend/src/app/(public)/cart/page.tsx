'use client';
// ============================================================================
// Topnet Solutions Academy — Cart page
// Review paid courses, apply a coupon, checkout into an order then pay it
// on the existing order page (/orders/[ref]).
// ============================================================================
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShoppingCart, Trash2, Loader2, Tag, Lock, AlertTriangle, BookOpen } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { useAuthStore } from '@/lib/store';
import { useCartStore, formatPrice } from '@/lib/cart';
import { cartApi, publicApi } from '@/lib/api';

function localText(t: any, lang: string): string {
  if (!t) return '';
  if (typeof t === 'string') return t;
  return t[lang] || t.fr || t.en || '';
}

export default function CartPage() {
  const t = useTranslations('cart');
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
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2 mb-6">
        <ShoppingCart className="w-6 h-6" /> {t('title')}
      </h1>

      {showSpinner ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700">
          <ShoppingCart className="w-12 h-12 mx-auto text-gray-300 mb-3" />
          <p className="text-gray-600 dark:text-gray-300 mb-4">{t('empty')}</p>
          <Link href="/catalog" className="inline-flex px-4 py-2 rounded-lg bg-[#1B0CB3] text-white text-sm font-semibold hover:bg-[#0D0670]">
            {t('browseCatalog')}
          </Link>
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Lines */}
          <div className="lg:col-span-2 space-y-3">
            {hasUnavailable && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 text-sm">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {t('unavailableNotice')}
              </div>
            )}
            {items.map((item) => (
              <div
                key={item.courseId}
                className="flex gap-4 p-4 rounded-xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700"
              >
                <div className="w-24 h-16 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-700 shrink-0 flex items-center justify-center">
                  {item.thumbnailUrl
                    ? <img src={item.thumbnailUrl} alt="" className="w-full h-full object-cover" />
                    : <BookOpen className="w-6 h-6 text-gray-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <Link href={`/catalog/${item.slug || item.courseId}`} className="font-semibold text-gray-900 dark:text-white hover:underline line-clamp-2">
                    {localText(item.title, lang)}
                  </Link>
                  {!item.available && (
                    <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                      {item.alreadyOwned ? t('alreadyOwned') : t('unavailable')}
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-end justify-between">
                  <span className={item.available ? 'font-bold text-gray-900 dark:text-white' : 'text-gray-400 line-through'}>
                    {item.price ? formatPrice(item.price, item.currency, lang) : '—'}
                  </span>
                  <button
                    onClick={() => handleRemove(item.courseId)}
                    disabled={removing === item.courseId}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-50"
                    title={t('remove')}
                    aria-label={t('remove')}
                  >
                    {removing === item.courseId ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Summary */}
          <aside className="h-fit rounded-xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 p-5 space-y-4 lg:sticky lg:top-24">
            <h2 className="font-bold text-gray-900 dark:text-white">{t('summary')}</h2>
            <div className="flex justify-between text-sm text-gray-600 dark:text-gray-300">
              <span>{t('itemsCount', { count: payable.length })}</span>
              <span>{formatPrice(subtotal, currency, lang)}</span>
            </div>

            {token && (
              <div>
                <label className="flex items-center gap-1 text-xs font-medium text-gray-500 mb-1">
                  <Tag className="w-3.5 h-3.5" /> {t('coupon')}
                </label>
                <input
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value.toUpperCase())}
                  placeholder={t('couponPlaceholder')}
                  maxLength={30}
                  className="w-full px-3 py-2 rounded-lg text-sm border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 uppercase"
                />
                <p className="text-xs text-gray-400 mt-1">{t('couponHint')}</p>
              </div>
            )}

            <div className="flex justify-between font-bold text-lg text-gray-900 dark:text-white border-t border-gray-100 dark:border-gray-700 pt-3">
              <span>{t('total')}</span>
              <span>{formatPrice(subtotal, currency, lang)}</span>
            </div>

            <button
              onClick={handleCheckout}
              disabled={checkingOut || payable.length === 0}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#00B341] text-white font-semibold hover:bg-[#009936] disabled:opacity-50"
            >
              {checkingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              {token ? t('checkout') : t('loginToCheckout')}
            </button>
            <p className="text-xs text-center text-gray-400">{t('secureNotice')}</p>
          </aside>
        </div>
      )}
    </div>
  );
}
