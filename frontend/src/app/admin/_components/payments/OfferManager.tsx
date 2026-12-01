'use client';
// ============================================================================
// Topnet Solutions Academy — Offers (Admin)
// Plans and packs sold on /shop. What a paid order grants comes from the
// fulfillment fields (credits, unlimited days, vouchers, course access).
// Single courses are sold through their own price and the cart instead.
// ============================================================================
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, Pencil, Loader2, Power, Star, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { commerceApi, courseApi } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/lib/store';
import MultiLangInput from '../MultiLangInput';
import {
  CURRENCIES, inputCls, getLocalText, cleanML, Modal, Field, Toggle, StatusBadge,
  PrimaryButton, SecondaryButton,
} from './ui';

const KINDS = ['course_access', 'pack', 'credits', 'unlimited_pass', 'test_unlock', 'service'] as const;

interface Form {
  id?: string;
  code: string;
  kind: string;
  name: Record<string, string>;
  tagline: Record<string, string>;
  description: Record<string, string>;
  price: string;
  currency: string;
  credits: string;
  days: string;
  voucherCount: string;
  courseIds: string[];
  maxInstallments: string;
  features: string;
  isHighlighted: boolean;
  isActive: boolean;
  sortOrder: string;
}

const EMPTY: Form = {
  code: '', kind: 'course_access', name: {}, tagline: {}, description: {}, price: '', currency: 'XAF',
  credits: '0', days: '0', voucherCount: '0', courseIds: [], maxInstallments: '1', features: '',
  isHighlighted: false, isActive: true, sortOrder: '0',
};

const int = (v: string) => Math.max(0, parseInt(v, 10) || 0);

export default function OfferManager() {
  const { token } = useAuth();
  const t = useTranslations('admin.payments.offers');
  const tc = useTranslations('admin.payments');
  const lang = useAuthStore((st) => st.language) || 'fr';
  const [offers, setOffers] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form | null>(null);
  const [courseSearch, setCourseSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchOffers = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await commerceApi.adminOffers(token);
      setOffers(res.data || []);
    } catch {
      toast.error(tc('loadError'));
    } finally {
      setLoading(false);
    }
  }, [token, tc]);

  useEffect(() => { fetchOffers(); }, [fetchOffers]);

  // Course picker data, loaded the first time the form opens
  useEffect(() => {
    if (!form || !token || courses.length) return;
    courseApi.list(token, { limit: 100 })
      .then((res: any) => setCourses(res.data || []))
      .catch(() => setCourses([]));
  }, [form, token, courses.length]);

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    return q ? courses.filter((c) => getLocalText(c.title, lang).toLowerCase().includes(q)) : courses;
  }, [courses, courseSearch, lang]);

  const patch = (p: Partial<Form>) => setForm((f) => (f ? { ...f, ...p } : f));

  const openEdit = (o: any) => setForm({
    id: o.id,
    code: o.code,
    kind: o.kind,
    name: o.name || {},
    tagline: o.tagline || {},
    description: o.description || {},
    price: String(o.price),
    currency: o.currency,
    credits: String(o.credits || 0),
    days: String(o.days || 0),
    voucherCount: String(o.voucher_count || 0),
    courseIds: o.course_ids || [],
    maxInstallments: String(o.max_installments || 1),
    features: (o.features || []).join('\n'),
    isHighlighted: o.is_highlighted,
    isActive: o.is_active,
    sortOrder: String(o.sort_order || 0),
  });

  const save = async () => {
    if (!token || !form) return;
    const name = cleanML(form.name);
    if (!name.fr && !name.en) return toast.error(t('nameRequired'));
    if (!form.id && !/^[A-Za-z0-9_-]{1,30}$/.test(form.code)) return toast.error(t('codeInvalid'));
    if (form.price === '' || int(form.price) !== Number(form.price)) return toast.error(t('priceRequired'));
    const maxInstallments = Math.min(12, Math.max(1, int(form.maxInstallments)));

    const payload: Record<string, unknown> = {
      kind: form.kind,
      name,
      tagline: cleanML(form.tagline),
      description: cleanML(form.description),
      price: int(form.price),
      currency: form.currency,
      credits: int(form.credits),
      days: int(form.days),
      voucherCount: int(form.voucherCount),
      courseIds: form.courseIds,
      maxInstallments,
      features: form.features.split('\n').map((f) => f.trim()).filter(Boolean),
      isHighlighted: form.isHighlighted,
      isActive: form.isActive,
      sortOrder: int(form.sortOrder),
    };
    setSaving(true);
    try {
      if (form.id) {
        await commerceApi.adminUpdateOffer(token, form.id, payload);
      } else {
        await commerceApi.adminCreateOffer(token, { ...payload, code: form.code });
      }
      toast.success(t('saved'));
      setForm(null);
      await fetchOffers();
    } catch (err: any) {
      toast.error(err.status === 409 ? t('codeTaken') : err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (o: any) => {
    if (!token) return;
    setBusyId(o.id);
    try {
      await commerceApi.adminUpdateOffer(token, o.id, { isActive: !o.is_active });
      await fetchOffers();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const grants = (o: any) => {
    const parts: string[] = [];
    if (o.course_ids?.length) parts.push(t('grantCourses', { count: o.course_ids.length }));
    if (o.credits > 0) parts.push(t('grantCredits', { count: o.credits }));
    if (o.days > 0) parts.push(t('grantDays', { count: o.days }));
    if (o.voucher_count > 0) parts.push(t('grantVouchers', { count: o.voucher_count }));
    return parts.join(' · ') || '—';
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-[var(--text-secondary)] max-w-2xl">{t('intro')}</p>
        <PrimaryButton onClick={() => { setCourseSearch(''); setForm({ ...EMPTY }); }}>
          <Plus className="w-4 h-4" />{t('add')}
        </PrimaryButton>
      </div>

      <div className="rounded-xl bg-white dark:bg-surface-dark-card border border-[var(--border)] overflow-x-auto">
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-[var(--text-secondary)]" /></div>
        ) : offers.length === 0 ? (
          <p className="text-center text-sm text-[var(--text-secondary)] py-12">{t('empty')}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-[var(--text-secondary)] border-b border-[var(--border)]">
                <th className="px-4 py-3">{t('name')}</th>
                <th className="px-4 py-3">{t('kind')}</th>
                <th className="px-4 py-3 text-right">{t('price')}</th>
                <th className="px-4 py-3">{t('grants')}</th>
                <th className="px-4 py-3">{tc('status')}</th>
                <th className="px-4 py-3 text-right">{tc('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {offers.map((o) => (
                <tr key={o.id} className="border-b border-[var(--border)] last:border-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      {o.is_highlighted && <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />}
                      {getLocalText(o.name, lang)}
                    </div>
                    <div className="font-mono text-xs text-[var(--text-secondary)]">{o.code}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">{t(`kinds.${o.kind}`)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {new Intl.NumberFormat(lang).format(o.price)} {o.currency}
                    {o.max_installments > 1 && (
                      <span className="block text-xs text-[var(--text-secondary)]">{t('installmentsShort', { count: o.max_installments })}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">{grants(o)}</td>
                  <td className="px-4 py-3"><StatusBadge active={o.is_active} labels={[tc('active'), tc('inactive')]} /></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => { setCourseSearch(''); openEdit(o); }}
                        title={tc('edit')}
                        className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-gray-100 dark:hover:bg-gray-800"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => toggleActive(o)}
                        disabled={busyId === o.id}
                        title={o.is_active ? tc('deactivate') : tc('activate')}
                        className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
                      >
                        {busyId === o.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Power className="w-4 h-4" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {form && (
        <Modal
          wide
          title={form.id ? t('editTitle') : t('addTitle')}
          onClose={() => !saving && setForm(null)}
          footer={(
            <>
              <SecondaryButton onClick={() => setForm(null)} disabled={saving}>{tc('cancel')}</SecondaryButton>
              <PrimaryButton onClick={save} disabled={saving}>
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}{tc('save')}
              </PrimaryButton>
            </>
          )}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={t('code')} required hint={form.id ? t('codeLocked') : t('codeHint')}>
              <input
                value={form.code}
                disabled={!!form.id}
                onChange={(e) => patch({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })}
                maxLength={30}
                className={`${inputCls} font-mono disabled:opacity-60`}
              />
            </Field>
            <Field label={t('kind')} required>
              <select value={form.kind} onChange={(e) => patch({ kind: e.target.value })} className={inputCls}>
                {KINDS.map((k) => <option key={k} value={k}>{t(`kinds.${k}`)}</option>)}
              </select>
            </Field>
          </div>

          <MultiLangInput label={t('name')} required value={form.name} onChange={(name) => patch({ name })} />
          <MultiLangInput label={t('tagline')} value={form.tagline} onChange={(tagline) => patch({ tagline })} />
          <MultiLangInput label={t('description')} multiline rows={3} value={form.description} onChange={(description) => patch({ description })} />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label={t('price')} required>
              <input type="number" min={0} value={form.price} onChange={(e) => patch({ price: e.target.value })} className={inputCls} />
            </Field>
            <Field label={t('currency')}>
              <select value={form.currency} onChange={(e) => patch({ currency: e.target.value })} className={inputCls}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label={t('maxInstallments')} hint={t('maxInstallmentsHint')}>
              <input type="number" min={1} max={12} value={form.maxInstallments} onChange={(e) => patch({ maxInstallments: e.target.value })} className={inputCls} />
            </Field>
          </div>

          <div className="rounded-xl border border-[var(--border)] p-4 space-y-4">
            <p className="text-sm font-semibold text-[var(--text-primary)]">{t('grantsTitle')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label={t('credits')} hint={t('creditsHint')}>
                <input type="number" min={0} value={form.credits} onChange={(e) => patch({ credits: e.target.value })} className={inputCls} />
              </Field>
              <Field label={t('days')} hint={t('daysHint')}>
                <input type="number" min={0} value={form.days} onChange={(e) => patch({ days: e.target.value })} className={inputCls} />
              </Field>
              <Field label={t('vouchers')} hint={t('vouchersHint')}>
                <input type="number" min={0} value={form.voucherCount} onChange={(e) => patch({ voucherCount: e.target.value })} className={inputCls} />
              </Field>
            </div>

            <Field label={t('courses', { count: form.courseIds.length })} hint={t('coursesHint')}>
              <input
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                placeholder={t('searchCourses')}
                className={`${inputCls} mb-2`}
              />
              <div className="max-h-44 overflow-y-auto rounded-lg border border-[var(--border)] divide-y divide-[var(--border)]">
                {filteredCourses.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] p-3">{t('noCourses')}</p>
                ) : filteredCourses.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <input
                      type="checkbox"
                      checked={form.courseIds.includes(c.id)}
                      onChange={(e) => patch({
                        courseIds: e.target.checked ? [...form.courseIds, c.id] : form.courseIds.filter((id) => id !== c.id),
                      })}
                      className="rounded"
                    />
                    <span className="flex-1 truncate">{getLocalText(c.title, lang)}</span>
                    {c.status !== 'published' && <span className="text-xs text-[var(--text-secondary)]">{c.status}</span>}
                  </label>
                ))}
              </div>
            </Field>
          </div>

          <Field label={t('features')} hint={t('featuresHint')}>
            <textarea value={form.features} onChange={(e) => patch({ features: e.target.value })} rows={4} className={inputCls} />
          </Field>

          <div className="flex flex-wrap items-end gap-6">
            <Field label={tc('sortOrder')}>
              <input type="number" min={0} value={form.sortOrder} onChange={(e) => patch({ sortOrder: e.target.value })} className={`${inputCls} w-28`} />
            </Field>
            <Toggle label={t('highlighted')} checked={form.isHighlighted} onChange={(isHighlighted) => patch({ isHighlighted })} />
            <Toggle label={t('activeLabel')} checked={form.isActive} onChange={(isActive) => patch({ isActive })} />
          </div>
        </Modal>
      )}
    </div>
  );
}
