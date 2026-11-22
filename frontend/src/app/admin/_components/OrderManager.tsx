'use client';
// ============================================================================
// Topnet Solutions Academy — Order Manager (Admin)
// List orders, validate/reject manual payments, refund paid orders
// ============================================================================
import { useState, useEffect, useCallback } from 'react';
import { Search, Check, X, RotateCcw, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { commerceApi } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/lib/store';

const STATUSES = ['pending', 'awaiting', 'processing', 'paid', 'rejected', 'canceled', 'refunded'] as const;

const STATUS_STYLES: Record<string, string> = {
  pending: 'text-yellow-700 bg-yellow-50 dark:bg-yellow-900/20 dark:text-yellow-400',
  awaiting: 'text-orange-700 bg-orange-50 dark:bg-orange-900/20 dark:text-orange-400',
  processing: 'text-blue-700 bg-blue-50 dark:bg-blue-900/20 dark:text-blue-400',
  paid: 'text-green-700 bg-green-50 dark:bg-green-900/20 dark:text-green-400',
  rejected: 'text-red-700 bg-red-50 dark:bg-red-900/20 dark:text-red-400',
  canceled: 'text-gray-600 bg-gray-100 dark:bg-gray-800 dark:text-gray-400',
  refunded: 'text-purple-700 bg-purple-50 dark:bg-purple-900/20 dark:text-purple-400',
};

function getLocalText(t: any, lang: string) {
  if (!t) return '';
  if (typeof t === 'string') return t;
  return t[lang] || t.fr || t.en || '';
}

type Action = { kind: 'refund' | 'reject'; order: any };

export default function OrderManager() {
  const { token } = useAuth();
  const t = useTranslations('admin.orders');
  const lang = useAuthStore((st) => st.language) || 'fr';
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [busyRef, setBusyRef] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState('');

  const fetchOrders = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await commerceApi.adminOrders(token, { status: status || undefined, q: query || undefined });
      setOrders(res.data || []);
    } catch {
      toast.error(t('loadError'));
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [token, status, query, t]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  // Debounce the search box
  useEffect(() => {
    const id = setTimeout(() => setQuery(search.trim()), 350);
    return () => clearTimeout(id);
  }, [search]);

  const approve = async (order: any) => {
    if (!token) return;
    setBusyRef(order.ref);
    try {
      await commerceApi.adminValidateOrder(token, order.ref, { approve: true });
      toast.success(t('approveDone'));
      await fetchOrders();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusyRef(null);
    }
  };

  const submitAction = async () => {
    if (!token || !action) return;
    const text = reason.trim();
    if (action.kind === 'refund' && text.length < 3) return;
    setBusyRef(action.order.ref);
    try {
      if (action.kind === 'refund') {
        const res: any = await commerceApi.adminRefundOrder(token, action.order.ref, { reason: text });
        const manual = (res.data?.refunds || []).some((r: any) => r.status === 'manual');
        toast.success(manual ? t('refundManual') : t('refundDone'), { duration: manual ? 8000 : 4000 });
      } else {
        await commerceApi.adminValidateOrder(token, action.order.ref, { approve: false, note: text || undefined });
        toast.success(t('rejectDone'));
      }
      setAction(null);
      setReason('');
      await fetchOrders();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusyRef(null);
    }
  };

  const formatAmount = (amount: number, currency: string) =>
    `${new Intl.NumberFormat(lang).format(amount)} ${currency}`;

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search')}
            className="w-full pl-9 pr-3 py-2 rounded-lg text-sm bg-white dark:bg-surface-dark-card border border-[var(--border)] focus:outline-none focus:ring-2 focus:ring-brand-navy/20"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm bg-white dark:bg-surface-dark-card border border-[var(--border)]"
        >
          <option value="">{t('allStatuses')}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-white dark:bg-surface-dark-card border border-[var(--border)] overflow-x-auto">
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-[var(--text-secondary)]" /></div>
        ) : orders.length === 0 ? (
          <p className="text-center text-sm text-[var(--text-secondary)] py-12">{t('empty')}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-[var(--text-secondary)] border-b border-[var(--border)]">
                <th className="px-4 py-3">{t('ref')}</th>
                <th className="px-4 py-3">{t('customer')}</th>
                <th className="px-4 py-3">{t('offer')}</th>
                <th className="px-4 py-3 text-right">{t('amount')}</th>
                <th className="px-4 py-3">{t('method')}</th>
                <th className="px-4 py-3">{t('statusLabel')}</th>
                <th className="px-4 py-3">{t('date')}</th>
                <th className="px-4 py-3 text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const busy = busyRef === o.ref;
                return (
                  <tr key={o.id} className="border-b border-[var(--border)] last:border-0">
                    <td className="px-4 py-3 font-mono text-xs">
                      {o.ref}
                      {o.installments_total > 1 && (
                        <span className="block text-[var(--text-secondary)]">
                          {t('installment', { no: o.installment_no, total: o.installments_total })}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[var(--text-primary)]">{o.first_name} {o.last_name}</div>
                      <div className="text-xs text-[var(--text-secondary)]">{o.email}</div>
                    </td>
                    <td className="px-4 py-3">{getLocalText(o.offer_name, lang)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">{formatAmount(o.amount, o.currency)}</td>
                    <td className="px-4 py-3 text-xs">
                      {o.payment_method || '—'}
                      {o.proof_ref && <span className="block text-[var(--text-secondary)]">{t('proof')}: {o.proof_ref}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span className={clsx('px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap', STATUS_STYLES[o.status])}>
                        {t(`status.${o.status}`)}
                      </span>
                      {o.status === 'refunded' && o.refund_status === 'manual' && (
                        <span className="block text-xs text-orange-600 mt-1">{t('refundToDo')}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">{new Date(o.created_at).toLocaleDateString(lang)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {o.status === 'awaiting' && (
                          <>
                            <button
                              onClick={() => approve(o)}
                              disabled={busy}
                              title={t('approve')}
                              className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 disabled:opacity-50"
                            >
                              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                            </button>
                            <button
                              onClick={() => { setAction({ kind: 'reject', order: o }); setReason(''); }}
                              disabled={busy}
                              title={t('reject')}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-50"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {o.status === 'paid' && o.installment_no === 1 && (
                          <button
                            onClick={() => { setAction({ kind: 'refund', order: o }); setReason(''); }}
                            disabled={busy}
                            title={t('refund')}
                            className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-purple-700 hover:bg-purple-50 dark:text-purple-400 dark:hover:bg-purple-900/20 disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />{t('refund')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Refund / reject dialog */}
      {action && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={() => !busyRef && setAction(null)}>
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-surface-dark-card p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-[var(--text-primary)]">
              {action.kind === 'refund' ? t('refundTitle', { ref: action.order.ref }) : t('rejectTitle', { ref: action.order.ref })}
            </h3>
            {action.kind === 'refund' && (
              <p className="text-sm text-[var(--text-secondary)]">
                {t('refundWarning', { amount: formatAmount(action.order.amount, action.order.currency) })}
              </p>
            )}
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder={action.kind === 'refund' ? t('refundReasonPlaceholder') : t('rejectReasonPlaceholder')}
              className="w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-surface-dark border border-[var(--border)] focus:outline-none focus:ring-2 focus:ring-brand-navy/20"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setAction(null)}
                disabled={!!busyRef}
                className="px-4 py-2 rounded-lg text-sm text-[var(--text-secondary)] hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                {t('cancel')}
              </button>
              <button
                onClick={submitAction}
                disabled={!!busyRef || (action.kind === 'refund' && reason.trim().length < 3)}
                className={clsx(
                  'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50',
                  action.kind === 'refund' ? 'bg-purple-600 hover:bg-purple-700' : 'bg-red-600 hover:bg-red-700',
                )}
              >
                {busyRef && <Loader2 className="w-4 h-4 animate-spin" />}
                {action.kind === 'refund' ? t('confirmRefund') : t('confirmReject')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
