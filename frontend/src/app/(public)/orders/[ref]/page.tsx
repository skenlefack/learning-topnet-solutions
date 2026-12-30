'use client';
// ============================================================================
// Topnet Solutions Academy — Order page: choose a payment method, follow the
// payment (phone confirmation, card page, manual review) and see the result.
// ============================================================================
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import clsx from 'clsx';
import {
  ArrowLeft, Copy, Check, Smartphone, RefreshCw, CreditCard, Landmark, Wallet, Lock,
  CheckCircle2, XCircle, AlertTriangle, Clock, Loader2, ShieldCheck, BookOpen, Package, Info, PlayCircle,
} from 'lucide-react';
import { commerceApi } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { formatPrice } from '@/lib/cart';
import { recallNext } from '@/lib/afterPayment';
import CheckoutSteps from '@/app/_components/checkout/CheckoutSteps';
import PaymentTrust from '@/app/_components/checkout/PaymentTrust';
import { ORDER_STATUS, localText, orderTitle } from '../status';

/** Providers ask not to poll a transaction more often (NOKASH: 30 s) */
// The provider's callback settles the order on our server: the page only re-reads
// the order from us. NOKASH blocks IPs that poll its status API on a timer, so it
// is asked only when the learner presses "check now".
const RELOAD_EVERY_MS = 5_000;

/** NOKASH mobile money providers (nokash_mtn, nokash_orange…): the payer confirms on the phone */
function isPhonePayment(p: any): boolean {
  return !!p && p.integration_type !== 'manual' && /^nokash/.test(p.adapter_name) && !/card|carte|visa/.test(p.adapter_name);
}

/** Operator of a Cameroonian number when its prefix says it for sure */
function cameroonOperator(raw: string): 'mtn' | 'orange' | null {
  const d = raw.replace(/\D/g, '').replace(/^00/, '').replace(/^237(?=6\d{8}$)/, '');
  const m = /^6(\d)(\d)\d{6}$/.exec(d);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (a === 7 || (a === 5 && b <= 4) || (a === 8 && b <= 3)) return 'mtn';
  if (a === 9 || (a === 5 && b >= 5) || (a === 8 && b >= 6)) return 'orange';
  return null;
}

type MethodKind = 'mtn' | 'orange' | 'card' | 'wallet' | 'manual' | 'other';

function methodKind(p: any): MethodKind {
  const name = String(p?.adapter_name || '');
  if (p?.integration_type === 'manual') return 'manual';
  if (/wallet/.test(name)) return 'wallet';
  if (/card|carte|visa/.test(name)) return 'card';
  if (/orange/.test(name)) return 'orange';
  if (/mtn|momo/.test(name)) return 'mtn';
  return 'other';
}

/** Colored tile standing for the method (plain shapes, no third-party logos) */
function MethodTile({ kind }: { kind: MethodKind }) {
  if (kind === 'mtn') {
    return <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFCC00] text-[#1d1d1b] text-xs font-black">MTN</span>;
  }
  if (kind === 'orange') {
    return <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FF7900] text-white text-xs font-black">OM</span>;
  }
  const Icon = kind === 'card' ? CreditCard : kind === 'wallet' ? Wallet : kind === 'manual' ? Landmark : CreditCard;
  return (
    <span className={clsx(
      'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
      kind === 'card' ? 'bg-[#1B0CB3] text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300',
    )}>
      <Icon className="w-5 h-5" />
    </span>
  );
}

/** Provider reason (NOKASH statusReason…) → message key */
function failureKey(reason?: string | null): string {
  const r = String(reason || '').toUpperCase();
  if (/INSUFFICIENT|BALANCE|FUNDS|SOLDE/.test(r)) return 'failInsufficient';
  if (/TIMEOUT|EXPIRED/.test(r)) return 'failTimeout';
  if (/CANCEL|REJECT|DECLIN|REFUS/.test(r)) return 'failCanceled';
  return 'payFailed';
}

function useElapsed(since: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since]);
  if (!since) return '0:00';
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function OrderDetailPage() {
  const t = useTranslations('orders');
  const tc = useTranslations('checkout');
  const { ref } = useParams<{ ref: string }>();
  const nextParam = useSearchParams().get('next');
  // Page to return to once paid (e.g. the skill test being bought)
  const [nextAfterPaid, setNextAfterPaid] = useState<string | null>(null);
  useEffect(() => { if (ref) setNextAfterPaid(recallNext(ref, nextParam)); }, [ref, nextParam]);
  const [data, setData] = useState<{ order: any; providers: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [payLoading, setPayLoading] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [proofRef, setProofRef] = useState('');
  const [error, setError] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const [payResult, setPayResult] = useState<any>(null);
  const [changeMethod, setChangeMethod] = useState(false);
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [waitingSince, setWaitingSince] = useState<number | null>(null);
  const router = useRouter();
  const { token } = useAuthStore();
  const lang = useAuthStore((s) => s.language) || 'fr';

  const loadOrder = useCallback(async () => {
    if (!token || !ref) return;
    try {
      const res = await commerceApi.order(token, ref) as any;
      setData(res.data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, ref]);

  useEffect(() => { loadOrder(); }, [loadOrder]);

  const order = data?.order;
  const processing = order?.status === 'processing';

  // Failed last attempt (reported by the provider's callback): explain it
  useEffect(() => {
    if (order?.status === 'pending' && order?.last_payment?.status === 'failed') {
      setFailure(failureKey(order.last_payment.reason));
    }
  }, [order?.status, order?.last_payment?.status, order?.last_payment?.reason]);

  useEffect(() => {
    if (!processing) { setWaitingSince(null); return; }
    setWaitingSince((prev) => prev ?? Date.now());
  }, [processing]);

  const checkPayment = useCallback(async () => {
    if (!token || !ref) return;
    setChecking(true);
    try {
      const res = await commerceApi.verifyPayment(token, ref) as any;
      const status = res.data?.status;
      if (status === 'failed') {
        setFailure(failureKey(res.data?.reason));
        setPayResult(null);
      }
      // Any final state (or a failure already applied by the callback): reload
      if (status !== 'processing') await loadOrder();
    } catch {
      /* keep waiting */
    } finally {
      setChecking(false);
    }
  }, [token, ref, loadOrder]);

  // Payment in progress (phone confirmation, card page): re-read the order until the callback settles it
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(loadOrder, RELOAD_EVERY_MS);
    return () => clearInterval(timer);
  }, [processing, loadOrder]);

  const elapsed = useElapsed(waitingSince);

  const handlePay = async () => {
    if (!token || !selectedProvider) return;
    setPayLoading(true);
    setError('');
    setFailure(null);
    try {
      const res = await commerceApi.payOrder(token, ref, {
        providerId: selectedProvider,
        payerName: payerName || undefined,
        payerPhone: payerPhone || undefined,
        proofRef: proofRef || undefined,
      }) as any;

      if (res.data?.redirectUrl) {
        window.location.href = res.data.redirectUrl;
        return;
      }
      setPayResult(res.data);
      setChangeMethod(false);
      setWaitingSince(Date.now());
      loadOrder();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setPayLoading(false);
    }
  };

  const copy = (key: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    }).catch(() => {});
  };

  const price = (amount: number) => formatPrice(amount, order?.currency || 'XAF', lang);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 animate-pulse" aria-busy="true">
        <div className="h-12 max-w-xl mx-auto rounded-xl bg-gray-200/70 dark:bg-gray-800 mb-8" />
        <div className="grid lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 h-96 rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700" />
          <div className="lg:col-span-2 h-72 rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700" />
        </div>
      </div>
    );
  }

  const providers = data?.providers || [];

  if (!order) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800">
          <Package className="w-7 h-7 text-gray-400" />
        </div>
        <p className="font-semibold text-gray-900 dark:text-white">{t('notFound')}</p>
        <Link href="/orders" className="mt-4 inline-flex text-sm font-medium text-[#1B0CB3] hover:underline">{t('title')}</Link>
      </div>
    );
  }

  const isPaid = order.status === 'paid';
  const canPay = ['pending', 'awaiting'].includes(order.status) || (processing && changeMethod);
  const selectedProviderObj = providers.find((p: any) => p.id === selectedProvider);
  const isManual = selectedProviderObj?.integration_type === 'manual';
  const phoneRequired = isPhonePayment(selectedProviderObj);
  const operator = phoneRequired ? cameroonOperator(payerPhone) : null;
  const providerOperator = !phoneRequired ? null
    : /orange/.test(selectedProviderObj.adapter_name) ? 'orange'
    : /mtn|momo/.test(selectedProviderObj.adapter_name) ? 'mtn' : null;
  const wrongOperator = !!operator && !!providerOperator && operator !== providerOperator;
  const phoneMissing = phoneRequired && payerPhone.replace(/\D/g, '').length < 9;
  const statusCfg = ORDER_STATUS[order.status];
  const StatusIcon = statusCfg?.icon;
  const instructions = localText(selectedProviderObj?.description, lang);
  const waitingKind = methodKind(providers.find((p: any) => p.id === order.provider_id));
  const items: any[] = order.items || [];
  const sponsorUrl = order.sponsor_token && typeof window !== 'undefined'
    ? `${window.location.origin}/sponsor/${order.sponsor_token}` : '';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <CheckoutSteps current={isPaid ? 2 : 1} done={isPaid} />

      <button
        onClick={() => router.push('/orders')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white mb-5"
      >
        <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {t('title')}
      </button>

      <div className="grid lg:grid-cols-5 gap-6 items-start">
        {/* ── Payment ─────────────────────────────────────────────── */}
        <section className="lg:col-span-3 space-y-4">
          {/* Paid */}
          {isPaid && (
            <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 p-8 text-center">
              <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-[#00B341]/10">
                <CheckCircle2 className="w-11 h-11 text-[#00B341]" />
              </div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{tc('paidTitle')}</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2 max-w-md mx-auto">{tc('paidText')}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {/* Bought for a skill test: straight back to it */}
                {nextAfterPaid ? (
                  <Link href={nextAfterPaid} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00B341] text-white text-sm font-semibold hover:bg-[#009930] transition-colors">
                    <PlayCircle className="w-4 h-4" /> {nextAfterPaid.startsWith('/skills/') ? 'Commencer mon test' : 'Continuer'}
                  </Link>
                ) : (
                  <Link href="/courses" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1B0CB3] text-white text-sm font-semibold hover:bg-[#0D0670] transition-colors">
                    <BookOpen className="w-4 h-4" /> {tc('goToCourses')}
                  </Link>
                )}
                <Link href="/orders" className="inline-flex items-center px-5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-600 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                  {t('title')}
                </Link>
              </div>
            </div>
          )}

          {/* Final states other than paid */}
          {['rejected', 'canceled', 'refunded'].includes(order.status) && statusCfg && StatusIcon && (
            <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 p-6 flex items-start gap-4">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${statusCfg.color}`}>
                <StatusIcon className="w-5 h-5" />
              </span>
              <div>
                <p className="font-semibold text-gray-900 dark:text-white">{t(`status.${order.status}`)}</p>
                {order.admin_note && <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{order.admin_note}</p>}
              </div>
            </div>
          )}

          {/* Manual payment under review */}
          {order.status === 'awaiting' && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-5 flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-amber-900 dark:text-amber-200">{t('status.awaiting')}</p>
                <p className="text-sm text-amber-800 dark:text-amber-300 mt-0.5">{tc('awaitingText')}</p>
              </div>
            </div>
          )}

          {/* Waiting for the phone confirmation / card page */}
          {processing && !changeMethod && (
            <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 overflow-hidden">
              <div className="p-6 sm:p-8 text-center bg-gradient-to-b from-[#1B0CB3]/5 to-transparent dark:from-blue-500/10">
                <div className="relative mx-auto mb-5 h-20 w-20">
                  <span className="absolute inset-0 rounded-full bg-[#1B0CB3]/15 animate-ping" />
                  <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-[#1B0CB3] text-white shadow-lg shadow-[#1B0CB3]/30">
                    {waitingKind === 'card' ? <CreditCard className="w-9 h-9" /> : <Smartphone className="w-9 h-9" />}
                  </span>
                </div>
                <h1 className="text-xl font-bold text-gray-900 dark:text-white">{t('waitingTitle')}</h1>
                <p className="text-sm text-gray-600 dark:text-gray-300 mt-2 max-w-md mx-auto">{t('waitingText')}</p>
                <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 px-3 py-1 text-xs font-medium text-gray-600 dark:text-gray-300 tabular-nums">
                  <Clock className="w-3.5 h-3.5" /> {tc('waitingFor', { time: elapsed })}
                </p>
              </div>

              {waitingKind !== 'card' && (
                <ol className="px-6 sm:px-8 py-5 grid sm:grid-cols-3 gap-4 border-t border-gray-100 dark:border-gray-700">
                  {(['waitStep1', 'waitStep2', 'waitStep3'] as const).map((key, i) => (
                    <li key={key} className="flex items-start gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1B0CB3]/10 text-[#1B0CB3] dark:text-blue-300 text-xs font-bold">{i + 1}</span>
                      <span className="text-sm text-gray-700 dark:text-gray-300">{tc(key)}</span>
                    </li>
                  ))}
                </ol>
              )}

              {(waitingKind === 'mtn' || waitingKind === 'orange') && (
                <div className="mx-6 sm:mx-8 mb-5 flex items-start gap-2 rounded-xl bg-gray-50 dark:bg-gray-900/50 p-3 text-xs text-gray-600 dark:text-gray-400">
                  <Info className="w-4 h-4 shrink-0 mt-px" />
                  <span>{tc(waitingKind === 'mtn' ? 'noPromptMtn' : 'noPromptOrange')}</span>
                </div>
              )}

              <div className="px-6 sm:px-8 pb-6 flex flex-col sm:flex-row gap-2">
                <button
                  onClick={checkPayment}
                  disabled={checking}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#1B0CB3] text-white text-sm font-semibold hover:bg-[#0D0670] disabled:opacity-60 transition-colors"
                >
                  <RefreshCw className={clsx('w-4 h-4', checking && 'animate-spin')} /> {t('checkNow')}
                </button>
                <button
                  onClick={() => setChangeMethod(true)}
                  className="flex-1 px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-600 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                >
                  {t('changeMethod')}
                </button>
              </div>
            </div>
          )}

          {/* Payment form */}
          {canPay && (
            <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 p-5 sm:p-6">
              {failure && (
                <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-4">
                  <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-semibold text-red-800 dark:text-red-300">{tc('failTitle')}</p>
                    <p className="text-red-700 dark:text-red-400 mt-0.5">{t(failure)}</p>
                  </div>
                </div>
              )}

              <h1 className="text-lg font-bold text-gray-900 dark:text-white">{t('choosePayment')}</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 mb-5">{tc('chooseText')}</p>

              <div role="radiogroup" aria-label={t('choosePayment')} className="space-y-2.5">
                {providers.map((p: any) => {
                  const selected = selectedProvider === p.id;
                  const description = localText(p.description, lang);
                  return (
                    <button
                      key={p.id}
                      role="radio"
                      aria-checked={selected}
                      onClick={() => { setSelectedProvider(p.id); setError(''); }}
                      className={clsx(
                        'w-full flex items-center gap-4 p-3.5 rounded-xl border-2 text-start transition-all',
                        selected
                          ? 'border-[#1B0CB3] bg-[#1B0CB3]/[0.03] dark:bg-blue-500/10 shadow-sm'
                          : 'border-gray-100 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-500',
                      )}
                    >
                      <MethodTile kind={methodKind(p)} />
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold text-sm text-gray-900 dark:text-white">
                          {localText(p.display_name, lang) || p.adapter_name}
                        </span>
                        {description && p.integration_type !== 'manual' && (
                          <span className="block text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">{description}</span>
                        )}
                      </span>
                      <span className={clsx(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
                        selected ? 'border-[#1B0CB3] bg-[#1B0CB3]' : 'border-gray-300 dark:border-gray-600',
                      )}>
                        {selected && <span className="h-2 w-2 rounded-full bg-white" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedProvider && (
                <div className="mt-5 pt-5 border-t border-gray-100 dark:border-gray-700 space-y-4">
                  {isManual && instructions && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200 whitespace-pre-line">
                      <Info className="w-4 h-4 shrink-0 mt-0.5" /> <span>{instructions}</span>
                    </div>
                  )}

                  {(phoneRequired || isManual) && (
                    <div>
                      <label htmlFor="payer-phone" className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                        {phoneRequired ? t('momoPhone') : t('payerPhone')}{phoneRequired && <span className="text-red-500"> *</span>}
                      </label>
                      <div className={clsx(
                        'flex items-stretch rounded-xl border bg-white dark:bg-gray-900 overflow-hidden focus-within:ring-2',
                        wrongOperator
                          ? 'border-red-400 focus-within:ring-red-200'
                          : 'border-gray-200 dark:border-gray-600 focus-within:ring-[#1B0CB3]/25 focus-within:border-[#1B0CB3]',
                      )}>
                        <span className="flex items-center px-3 text-sm font-medium text-gray-500 bg-gray-50 dark:bg-gray-800 border-e border-gray-200 dark:border-gray-600" dir="ltr">
                          +237
                        </span>
                        <input
                          id="payer-phone"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel-national"
                          dir="ltr"
                          value={payerPhone}
                          onChange={(e) => setPayerPhone(e.target.value)}
                          placeholder="6XX XX XX XX"
                          className="flex-1 min-w-0 px-3 py-3 text-base tracking-wide bg-transparent focus:outline-none"
                        />
                        {operator && !wrongOperator && (
                          <span className="flex items-center pe-3">
                            <span className={clsx(
                              'px-2 py-0.5 rounded-md text-[11px] font-bold',
                              operator === 'mtn' ? 'bg-[#FFCC00] text-[#1d1d1b]' : 'bg-[#FF7900] text-white',
                            )}>
                              {operator === 'mtn' ? 'MTN' : 'Orange'}
                            </span>
                          </span>
                        )}
                      </div>
                      {phoneRequired && (
                        <p className={clsx('mt-1.5 text-xs', wrongOperator ? 'text-red-600 dark:text-red-400 font-medium' : 'text-gray-500 dark:text-gray-400')}>
                          {wrongOperator ? t(operator === 'mtn' ? 'wrongOperatorMtn' : 'wrongOperatorOrange') : t('momoHint')}
                        </p>
                      )}
                    </div>
                  )}

                  {isManual && (
                    <>
                      <div>
                        <label htmlFor="payer-name" className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">{t('payerName')}</label>
                        <input id="payer-name" type="text" value={payerName} onChange={(e) => setPayerName(e.target.value)}
                          className="w-full px-3 py-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B0CB3]/25 focus:border-[#1B0CB3]" />
                      </div>
                      <div>
                        <label htmlFor="proof-ref" className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                          {t('proofRef')} <span className="text-red-500">*</span>
                        </label>
                        <input id="proof-ref" type="text" value={proofRef} onChange={(e) => setProofRef(e.target.value)}
                          placeholder={t('proofPlaceholder')}
                          className="w-full px-3 py-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B0CB3]/25 focus:border-[#1B0CB3]" />
                      </div>
                    </>
                  )}

                  {methodKind(selectedProviderObj) === 'card' && (
                    <p className="flex items-start gap-2 text-xs text-gray-500 dark:text-gray-400">
                      <Lock className="w-3.5 h-3.5 shrink-0 mt-px" /> {tc('cardRedirect')}
                    </p>
                  )}

                  {error && (
                    <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-400">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
                    </div>
                  )}

                  {payResult?.instructions && (
                    <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 text-sm text-blue-700 dark:text-blue-300">
                      {payResult.instructions}
                    </div>
                  )}

                  <button
                    onClick={handlePay}
                    disabled={payLoading || (isManual && proofRef.length < 4) || phoneMissing || wrongOperator}
                    className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#00B341] text-white font-semibold text-base shadow-sm shadow-[#00B341]/30 hover:bg-[#009936] disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed transition-colors"
                  >
                    {payLoading
                      ? <Loader2 className="w-5 h-5 animate-spin" />
                      : <><Lock className="w-4 h-4" /> {t('pay', { amount: price(order.amount) })}</>}
                  </button>
                  <p className="flex items-center justify-center gap-1.5 text-xs text-gray-400">
                    <ShieldCheck className="w-3.5 h-3.5" /> {tc('securedBy')}
                  </p>
                </div>
              )}

              {processing && changeMethod && (
                <button onClick={() => setChangeMethod(false)} className="mt-4 text-sm font-medium text-[#1B0CB3] dark:text-blue-300 hover:underline">
                  {tc('backToWaiting')}
                </button>
              )}
            </div>
          )}
        </section>

        {/* ── Order summary ───────────────────────────────────────── */}
        <aside className="lg:col-span-2 lg:sticky lg:top-24 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-bold text-gray-900 dark:text-white">{tc('summaryTitle')}</h2>
                {statusCfg && StatusIcon && (
                  <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${statusCfg.color}`}>
                    <StatusIcon className="w-3.5 h-3.5" /> {t(`status.${order.status}`)}
                  </span>
                )}
              </div>
              <button
                onClick={() => copy('ref', order.ref)}
                className="mt-2 inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 font-mono"
                title={t('copy')}
              >
                {t('ref', { ref: order.ref })}
                {copied === 'ref' ? <Check className="w-3.5 h-3.5 text-[#00B341]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="p-5 space-y-3">
              {items.length > 0 ? (
                <ul className="space-y-2.5">
                  {items.map((item) => (
                    <li key={item.courseId} className="flex items-start justify-between gap-3 text-sm">
                      <span className="flex items-start gap-2 min-w-0">
                        <BookOpen className="w-4 h-4 text-[#1B0CB3] dark:text-blue-300 shrink-0 mt-0.5" />
                        <span className="text-gray-700 dark:text-gray-200 line-clamp-2">{localText(item.title, lang)}</span>
                      </span>
                      <span className="shrink-0 font-medium text-gray-900 dark:text-white">{price(item.unitPrice)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex items-start gap-2 text-sm">
                  <Package className="w-4 h-4 text-[#1B0CB3] dark:text-blue-300 shrink-0 mt-0.5" />
                  <span className="font-medium text-gray-800 dark:text-gray-100">{orderTitle(order, lang)}</span>
                </div>
              )}

              {order.discount > 0 && (
                <div className="flex justify-between text-sm text-[#00B341]">
                  <span>{tc('discountLabel')}</span>
                  <span className="font-medium">−{price(order.discount)}</span>
                </div>
              )}
              {order.installments_total > 1 && (
                <p className="text-xs text-gray-500">{t('installment', { no: order.installment_no, total: order.installments_total })}</p>
              )}

              <div className="flex items-baseline justify-between border-t border-dashed border-gray-200 dark:border-gray-700 pt-3">
                <span className="font-semibold text-gray-900 dark:text-white">{tc('totalToPay')}</span>
                <span className="text-2xl font-extrabold text-gray-900 dark:text-white">{price(order.amount)}</span>
              </div>
            </div>

            {order.sponsor_token && canPay && sponsorUrl && (
              <div className="px-5 py-4 bg-gray-50 dark:bg-gray-900/40 border-t border-gray-100 dark:border-gray-700">
                <p className="text-xs font-semibold text-gray-600 dark:text-gray-300 mb-2">{t('sponsorLink')}</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-w-0 truncate text-[11px] bg-white dark:bg-gray-800 px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700">
                    {sponsorUrl}
                  </code>
                  <button onClick={() => copy('sponsor', sponsorUrl)} className="p-2 rounded-lg text-gray-500 hover:bg-white dark:hover:bg-gray-800" title={t('copy')}>
                    {copied === 'sponsor' ? <Check className="w-4 h-4 text-[#00B341]" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {order.admin_note && !['rejected', 'canceled', 'refunded'].includes(order.status) && (
              <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300">
                <strong>{t('adminNote')}</strong> {order.admin_note}
              </div>
            )}
          </div>

          {!isPaid && (
            <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 p-5">
              <PaymentTrust />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
