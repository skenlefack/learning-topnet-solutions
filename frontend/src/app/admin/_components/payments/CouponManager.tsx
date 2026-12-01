'use client';
// ============================================================================
// Topnet Solutions Academy — Coupons (Admin)
// Discount codes (percent / fixed amount) apply at checkout; credit vouchers
// are redeemed into the learner's wallet. Batches generate random codes.
// ============================================================================
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, Pencil, Loader2, Power, Copy, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { commerceApi } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/lib/store';
import {
  inputCls, Modal, Field, StatusBadge, PrimaryButton, SecondaryButton,
} from './ui';

const KINDS = ['percent', 'fixed_amount', 'credit'] as const;
type Kind = typeof KINDS[number];

interface CreateForm {
  kind: Kind;
  value: string;
  code: string;
  count: string;
  maxUses: string;
  expiresAt: string;
  org: string;
}

interface EditForm { id: string; code: string; usedCount: number; maxUses: string; expiresAt: string; org: string }

const EMPTY: CreateForm = { kind: 'percent', value: '', code: '', count: '1', maxUses: '1', expiresAt: '', org: '' };

/** yyyy-mm-dd (date input) → end of that day, local time, as ISO */
function endOfDayIso(date: string) {
  return date ? new Date(`${date}T23:59:59`).toISOString() : null;
}

function toDateInput(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function CouponManager() {
  const { token } = useAuth();
  const t = useTranslations('admin.payments.coupons');
  const tc = useTranslations('admin.payments');
  const lang = useAuthStore((st) => st.language) || 'fr';
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [create, setCreate] = useState<CreateForm | null>(null);
  const [edit, setEdit] = useState<EditForm | null>(null);
  const [created, setCreated] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchCoupons = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await commerceApi.adminCoupons(token);
      setCoupons(res.data || []);
    } catch {
      toast.error(tc('loadError'));
    } finally {
      setLoading(false);
    }
  }, [token, tc]);

  useEffect(() => { fetchCoupons(); }, [fetchCoupons]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return coupons;
    return coupons.filter((c) => c.code.toLowerCase().includes(q) || (c.org || '').toLowerCase().includes(q));
  }, [coupons, search]);

  const formatValue = (c: { kind: string; value: number }) => {
    if (c.kind === 'percent') return `${c.value} %`;
    if (c.kind === 'credit') return t('creditsValue', { count: c.value });
    return new Intl.NumberFormat(lang).format(c.value);
  };

  const isExpired = (c: any) => !!c.expires_at && new Date(c.expires_at) < new Date();

  const submitCreate = async () => {
    if (!token || !create) return;
    const value = parseInt(create.value, 10);
    const count = parseInt(create.count, 10) || 1;
    const maxUses = parseInt(create.maxUses, 10) || 1;
    if (!value || value < 1) return toast.error(t('valueRequired'));
    if (create.kind === 'percent' && value > 100) return toast.error(t('percentMax'));
    if (count < 1 || count > 200) return toast.error(t('countRange'));

    setSaving(true);
    try {
      const res: any = await commerceApi.adminCreateCoupons(token, {
        kind: create.kind,
        value,
        maxUses,
        count,
        code: count === 1 && create.code.trim() ? create.code.trim() : undefined,
        expiresAt: endOfDayIso(create.expiresAt) || undefined,
        org: create.org.trim(),
      });
      setCreate(null);
      setCreated(res.data?.codes || []);
      await fetchCoupons();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const submitEdit = async () => {
    if (!token || !edit) return;
    const maxUses = parseInt(edit.maxUses, 10);
    if (!maxUses || maxUses < Math.max(1, edit.usedCount)) return toast.error(t('maxUsesTooLow', { used: edit.usedCount }));
    setSaving(true);
    try {
      await commerceApi.adminUpdateCoupon(token, edit.id, {
        maxUses,
        expiresAt: endOfDayIso(edit.expiresAt),
        org: edit.org.trim(),
      });
      toast.success(t('saved'));
      setEdit(null);
      await fetchCoupons();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: any) => {
    if (!token) return;
    setBusyId(c.id);
    try {
      await commerceApi.adminUpdateCoupon(token, c.id, { isActive: !c.is_active });
      await fetchCoupons();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t('copied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  };

  const patchCreate = (p: Partial<CreateForm>) => setCreate((f) => (f ? { ...f, ...p } : f));
  const patchEdit = (p: Partial<EditForm>) => setEdit((f) => (f ? { ...f, ...p } : f));

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search')}
            className={`${inputCls} pl-9`}
          />
        </div>
        <PrimaryButton onClick={() => setCreate({ ...EMPTY })}>
          <Plus className="w-4 h-4" />{t('add')}
        </PrimaryButton>
      </div>

      <div className="rounded-xl bg-white dark:bg-surface-dark-card border border-[var(--border)] overflow-x-auto">
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-[var(--text-secondary)]" /></div>
        ) : visible.length === 0 ? (
          <p className="text-center text-sm text-[var(--text-secondary)] py-12">{t('empty')}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-[var(--text-secondary)] border-b border-[var(--border)]">
                <th className="px-4 py-3">{t('code')}</th>
                <th className="px-4 py-3">{t('kind')}</th>
                <th className="px-4 py-3 text-right">{t('value')}</th>
                <th className="px-4 py-3 text-right">{t('uses')}</th>
                <th className="px-4 py-3">{t('expiresAt')}</th>
                <th className="px-4 py-3">{t('org')}</th>
                <th className="px-4 py-3">{tc('status')}</th>
                <th className="px-4 py-3 text-right">{tc('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => (
                <tr key={c.id} className="border-b border-[var(--border)] last:border-0">
                  <td className="px-4 py-3 font-mono text-xs">
                    <button onClick={() => copy(c.code)} className="inline-flex items-center gap-1.5 hover:text-brand-navy dark:hover:text-brand-gold" title={t('copy')}>
                      {c.code}<Copy className="w-3 h-3 opacity-60" />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-xs">{t(`kinds.${c.kind}`)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">{formatValue(c)}</td>
                  <td className="px-4 py-3 text-right text-xs">{c.used_count} / {c.max_uses}</td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">
                    {c.expires_at ? new Date(c.expires_at).toLocaleDateString(lang) : '—'}
                    {isExpired(c) && <span className="block text-orange-600">{t('expired')}</span>}
                  </td>
                  <td className="px-4 py-3 text-xs">{c.org || '—'}</td>
                  <td className="px-4 py-3"><StatusBadge active={c.is_active} labels={[tc('active'), tc('inactive')]} /></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => setEdit({
                          id: c.id, code: c.code, usedCount: c.used_count, maxUses: String(c.max_uses),
                          expiresAt: toDateInput(c.expires_at), org: c.org || '',
                        })}
                        title={tc('edit')}
                        className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-gray-100 dark:hover:bg-gray-800"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => toggleActive(c)}
                        disabled={busyId === c.id}
                        title={c.is_active ? tc('deactivate') : tc('activate')}
                        className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
                      >
                        {busyId === c.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Power className="w-4 h-4" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {create && (
        <Modal
          title={t('addTitle')}
          onClose={() => !saving && setCreate(null)}
          footer={(
            <>
              <SecondaryButton onClick={() => setCreate(null)} disabled={saving}>{tc('cancel')}</SecondaryButton>
              <PrimaryButton onClick={submitCreate} disabled={saving}>
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}{t('generate')}
              </PrimaryButton>
            </>
          )}
        >
          <Field label={t('kind')} required hint={t(`kindHints.${create.kind}`)}>
            <select value={create.kind} onChange={(e) => patchCreate({ kind: e.target.value as Kind })} className={inputCls}>
              {KINDS.map((k) => <option key={k} value={k}>{t(`kinds.${k}`)}</option>)}
            </select>
          </Field>
          <Field
            label={create.kind === 'percent' ? t('valuePercent') : create.kind === 'credit' ? t('valueCredits') : t('valueAmount')}
            required
            hint={create.kind === 'fixed_amount' ? t('valueAmountHint') : undefined}
          >
            <input
              type="number"
              min={1}
              max={create.kind === 'percent' ? 100 : undefined}
              value={create.value}
              onChange={(e) => patchCreate({ value: e.target.value })}
              className={inputCls}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label={t('count')} hint={t('countHint')}>
              <input type="number" min={1} max={200} value={create.count} onChange={(e) => patchCreate({ count: e.target.value })} className={inputCls} />
            </Field>
            <Field label={t('maxUses')} hint={t('maxUsesHint')}>
              <input type="number" min={1} value={create.maxUses} onChange={(e) => patchCreate({ maxUses: e.target.value })} className={inputCls} />
            </Field>
          </div>
          {create.count === '1' && (
            <Field label={t('customCode')} hint={t('customCodeHint')}>
              <input
                value={create.code}
                onChange={(e) => patchCreate({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })}
                maxLength={30}
                placeholder="RENTREE2026"
                className={`${inputCls} font-mono`}
              />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Field label={t('expiresAt')}>
              <input type="date" value={create.expiresAt} onChange={(e) => patchCreate({ expiresAt: e.target.value })} className={inputCls} />
            </Field>
            <Field label={t('org')}>
              <input value={create.org} onChange={(e) => patchCreate({ org: e.target.value })} maxLength={200} className={inputCls} />
            </Field>
          </div>
        </Modal>
      )}

      {edit && (
        <Modal
          title={t('editTitle', { code: edit.code })}
          onClose={() => !saving && setEdit(null)}
          footer={(
            <>
              <SecondaryButton onClick={() => setEdit(null)} disabled={saving}>{tc('cancel')}</SecondaryButton>
              <PrimaryButton onClick={submitEdit} disabled={saving}>
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}{tc('save')}
              </PrimaryButton>
            </>
          )}
        >
          <Field label={t('maxUses')} hint={t('alreadyUsed', { count: edit.usedCount })}>
            <input type="number" min={Math.max(1, edit.usedCount)} value={edit.maxUses} onChange={(e) => patchEdit({ maxUses: e.target.value })} className={inputCls} />
          </Field>
          <Field label={t('expiresAt')} hint={t('expiresHint')}>
            <input type="date" value={edit.expiresAt} onChange={(e) => patchEdit({ expiresAt: e.target.value })} className={inputCls} />
          </Field>
          <Field label={t('org')}>
            <input value={edit.org} onChange={(e) => patchEdit({ org: e.target.value })} maxLength={200} className={inputCls} />
          </Field>
        </Modal>
      )}

      {created && (
        <Modal
          title={t('createdTitle', { count: created.length })}
          onClose={() => setCreated(null)}
          footer={(
            <>
              <SecondaryButton onClick={() => copy(created.join('\n'))}>{t('copyAll')}</SecondaryButton>
              <PrimaryButton onClick={() => setCreated(null)}>{tc('close')}</PrimaryButton>
            </>
          )}
        >
          <textarea readOnly value={created.join('\n')} rows={Math.min(12, created.length + 1)} className={`${inputCls} font-mono text-xs`} />
        </Modal>
      )}
    </div>
  );
}
