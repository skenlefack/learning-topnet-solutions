'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { commerceApi } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { formatPrice } from '@/lib/cart';
import { ArrowLeft, ExternalLink, Copy, Smartphone, RefreshCw } from 'lucide-react';
import { ORDER_STATUS, localText, orderTitle } from '../status';

/** Providers ask not to poll a transaction more often (NOKASH: 30 s) */
const VERIFY_EVERY_MS = 30_000;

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

export default function OrderDetailPage() {
  const t = useTranslations('orders');
  const { ref } = useParams<{ ref: string }>();
  const [data, setData] = useState<{ order: any; providers: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [payLoading, setPayLoading] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [proofRef, setProofRef] = useState('');
  const [error, setError] = useState('');
  const [payResult, setPayResult] = useState<any>(null);
  const [changeMethod, setChangeMethod] = useState(false);
  const [checking, setChecking] = useState(false);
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

  const checkPayment = useCallback(async () => {
    if (!token || !ref) return;
    setChecking(true);
    try {
      const res = await commerceApi.verifyPayment(token, ref) as any;
      const status = res.data?.status;
      if (status === 'failed') {
        setError(t('payFailed'));
        setPayResult(null);
      }
      if (status === 'paid' || status === 'failed') await loadOrder();
    } catch {
      /* keep waiting */
    } finally {
      setChecking(false);
    }
  }, [token, ref, loadOrder, t]);

  // Payment in progress (phone confirmation, card page): poll until final
  const processing = data?.order?.status === 'processing';
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(checkPayment, VERIFY_EVERY_MS);
    return () => clearInterval(timer);
  }, [processing, checkPayment]);

  const handlePay = async () => {
    if (!token || !selectedProvider) return;
    setPayLoading(true);
    setError('');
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
      loadOrder();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setPayLoading(false);
    }
  };

  const price = (amount: number) => formatPrice(amount, data?.order?.currency || 'XAF', lang);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  const order = data?.order;
  const providers = data?.providers || [];

  if (!order) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center text-gray-500">
        {t('notFound')}
      </div>
    );
  }

  const canPay = ['pending', 'awaiting'].includes(order.status) || (order.status === 'processing' && changeMethod);
  const selectedProviderObj = providers.find((p: any) => p.id === selectedProvider);
  const isManual = selectedProviderObj?.integration_type === 'manual';
  const phoneRequired = isPhonePayment(selectedProviderObj);
  const operator = phoneRequired ? cameroonOperator(payerPhone) : null;
  const providerOperator = !phoneRequired ? null
    : /orange/.test(selectedProviderObj.adapter_name) ? 'orange'
    : /mtn|momo/.test(selectedProviderObj.adapter_name) ? 'mtn' : null;
  const wrongOperator = !!operator && !!providerOperator && operator !== providerOperator;
  const phoneMissing = phoneRequired && payerPhone.replace(/\D/g, '').length < 9;
  const statusCfg = order.status !== 'pending' ? ORDER_STATUS[order.status] : undefined;
  const StatusIcon = statusCfg?.icon;
  const instructions = localText(selectedProviderObj?.description, lang);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <button
        onClick={() => router.push('/orders')}
        className="flex items-center gap-2 text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white mb-6"
      >
        <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {t('title')}
      </button>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-8">
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">
              {orderTitle(order, lang)}
            </h1>
            <p className="text-sm text-gray-500 mt-1">{t('ref', { ref: order.ref })}</p>
          </div>
          {statusCfg && StatusIcon && (
            <span className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-sm font-medium ${statusCfg.color}`}>
              <StatusIcon className="w-4 h-4" /> {t(`status.${order.status}`)}
            </span>
          )}
        </div>

        {/* Amount */}
        <div className="text-3xl font-bold text-gray-900 dark:text-white mb-1">
          {price(order.amount)}
        </div>
        {order.discount > 0 && (
          <p className="text-sm text-green-600 mb-4">{t('discount', { amount: price(order.discount) })}</p>
        )}
        {order.installments_total > 1 && (
          <p className="text-sm text-gray-500 mb-4">
            {t('installment', { no: order.installment_no, total: order.installments_total })}
          </p>
        )}

        {/* Sponsor link */}
        {order.sponsor_token && canPay && (
          <div className="mb-6 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-2">
              {t('sponsorLink')}
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs bg-white dark:bg-gray-800 px-3 py-2 rounded border truncate">
                {typeof window !== 'undefined' ? `${window.location.origin}/sponsor/${order.sponsor_token}` : ''}
              </code>
              <button
                onClick={() => navigator.clipboard.writeText(`${window.location.origin}/sponsor/${order.sponsor_token}`)}
                className="p-2 text-gray-500 hover:text-gray-700"
                title={t('copy')}
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Payment in progress */}
        {order.status === 'processing' && !changeMethod && (
          <div className="border-t border-gray-100 dark:border-gray-700 pt-6 mt-6">
            <div className="flex items-start gap-4 p-4 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                <Smartphone className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-blue-900 dark:text-blue-200">{t('waitingTitle')}</p>
                <p className="text-sm text-blue-800 dark:text-blue-300 mt-1">{t('waitingText')}</p>
                <div className="flex flex-wrap gap-2 mt-4">
                  <button
                    onClick={checkPayment}
                    disabled={checking}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />{t('checkNow')}
                  </button>
                  <button
                    onClick={() => setChangeMethod(true)}
                    className="px-4 py-2 rounded-lg border border-blue-300 dark:border-blue-700 text-sm font-medium text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/40"
                  >
                    {t('changeMethod')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Payment form */}
        {canPay && (
          <div className="border-t border-gray-100 dark:border-gray-700 pt-6 mt-6">
            <h2 className="font-semibold text-gray-900 dark:text-white mb-4">
              {t('choosePayment')}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
              {providers.map((p: any) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedProvider(p.id)}
                  className={`p-3 rounded-lg border text-start transition-all ${
                    selectedProvider === p.id
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20'
                      : 'border-gray-200 dark:border-gray-600 hover:border-gray-300'
                  }`}
                >
                  <p className="font-medium text-sm text-gray-900 dark:text-white">
                    {localText(p.display_name, lang) || p.adapter_name}
                  </p>
                  {localText(p.description, lang) && (
                    <p className="text-xs text-gray-500 mt-0.5">{localText(p.description, lang)}</p>
                  )}
                </button>
              ))}
            </div>

            {selectedProvider && (
              <div className="space-y-4">
                {/* Provider instructions */}
                {isManual && instructions && (
                  <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg text-sm text-yellow-800 dark:text-yellow-300">
                    {instructions}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t('payerName')}</label>
                    <input type="text" value={payerName} onChange={(e) => setPayerName(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {phoneRequired ? `${t('momoPhone')} *` : t('payerPhone')}
                    </label>
                    <input type="tel" value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)}
                      placeholder={phoneRequired ? '6XX XX XX XX' : undefined}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm" />
                  </div>
                </div>

                {phoneRequired && (
                  <p className={`text-xs ${wrongOperator ? 'text-red-600 dark:text-red-400' : 'text-gray-500'}`}>
                    {wrongOperator ? t(operator === 'mtn' ? 'wrongOperatorMtn' : 'wrongOperatorOrange') : t('momoHint')}
                  </p>
                )}

                {isManual && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('proofRef')} *
                    </label>
                    <input type="text" value={proofRef} onChange={(e) => setProofRef(e.target.value)}
                      placeholder={t('proofPlaceholder')}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm" />
                  </div>
                )}

                {error && (
                  <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-sm text-red-600 dark:text-red-400">
                    {error}
                  </div>
                )}

                {payResult?.instructions && (
                  <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg text-sm text-blue-700 dark:text-blue-300">
                    {payResult.instructions}
                  </div>
                )}

                <button
                  onClick={handlePay}
                  disabled={payLoading || (isManual && proofRef.length < 4) || phoneMissing || wrongOperator}
                  className="w-full py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {payLoading ? (
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white" />
                  ) : (
                    <>
                      <ExternalLink className="w-4 h-4" />
                      {t('pay', { amount: price(order.amount) })}
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {order.admin_note && (
          <div className="mt-6 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg text-sm text-gray-600 dark:text-gray-300">
            <strong>{t('adminNote')}</strong> {order.admin_note}
          </div>
        )}
      </div>
    </div>
  );
}
