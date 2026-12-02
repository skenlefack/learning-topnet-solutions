'use client';
// ============================================================================
// Topnet Solutions Academy — Payment providers (Admin)
// Manual methods (Mobile Money, bank wire...) only need instructions; API and
// redirect merchants are described by the generic adapter config (endpoints,
// templates, mappings) plus secrets, which are write-only.
// ============================================================================
import { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Loader2, Power, Trash2, KeyRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { commerceApi } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/lib/store';
import MultiLangInput from '../MultiLangInput';
import {
  CURRENCIES, inputCls, getLocalText, cleanML, Modal, Field, Toggle, StatusBadge,
  PrimaryButton, SecondaryButton,
} from './ui';

const TYPES = ['manual', 'api', 'redirect', 'wallet'] as const;
type IntegrationType = typeof TYPES[number];

interface SecretRow { name: string; value: string; stored: boolean }

interface Form {
  id?: string;
  adapterName: string;
  integrationType: IntegrationType;
  displayName: Record<string, string>;
  description: Record<string, string>;
  logoUrl: string;
  currencies: string[];
  sortOrder: number;
  isActive: boolean;
  instructions: string;
  technical: string;
  secrets: SecretRow[];
}

const EMPTY: Form = {
  adapterName: '', integrationType: 'manual', displayName: {}, description: {}, logoUrl: '',
  currencies: ['XAF'], sortOrder: 0, isActive: true, instructions: '', technical: '', secrets: [],
};

const TECHNICAL_EXAMPLE = `{
  "init": {
    "method": "POST",
    "url": "https://api.example.com/payments",
    "headers": { "Authorization": "Bearer {{apiKey}}" },
    "bodyTemplate": { "amount": "{{amount}}", "currency": "{{currency}}", "reference": "{{orderRef}}", "callback": "{{callbackUrl}}" },
    "responseMapping": { "providerRef": "data.reference", "redirectUrl": "data.payment_url" }
  },
  "verify": {
    "method": "GET",
    "url": "https://api.example.com/payments/{{providerRef}}",
    "headers": { "Authorization": "Bearer {{apiKey}}" },
    "responseMapping": { "status": "data.status", "statusMap": { "complete": "completed", "failed": "failed" } }
  }
}`;

/** NOKASH payment methods (one provider each), handled by the built-in NOKASH adapter */
const NOKASH_PRESETS = {
  mtn: {
    adapterName: 'nokash_mtn', integrationType: 'api', method: 'MTN_MOMO',
    displayName: { fr: 'MTN Mobile Money', en: 'MTN Mobile Money', pt: 'MTN Mobile Money', ar: 'MTN Mobile Money' },
  },
  orange: {
    adapterName: 'nokash_orange', integrationType: 'api', method: 'ORANGE_MONEY',
    displayName: { fr: 'Orange Money', en: 'Orange Money', pt: 'Orange Money', ar: 'Orange Money' },
  },
  card: {
    adapterName: 'nokash_card', integrationType: 'redirect', method: 'I_CARD',
    displayName: { fr: 'Carte bancaire', en: 'Bank card', pt: 'Cartão bancário', ar: 'بطاقة بنكية' },
  },
} as const;

function nokashForm(key: keyof typeof NOKASH_PRESETS): Form {
  const p = NOKASH_PRESETS[key];
  return {
    ...EMPTY,
    adapterName: p.adapterName,
    integrationType: p.integrationType,
    displayName: { ...p.displayName },
    technical: JSON.stringify({ paymentMethod: p.method, country: 'CM' }, null, 2),
    secrets: ['iSpaceKey', 'appSpaceKey', 'integrationKey'].map((name) => ({ name, value: '', stored: false })),
  };
}

function slugify(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50);
}

export default function ProviderManager() {
  const { token, user } = useAuth();
  const t = useTranslations('admin.payments.providers');
  const tc = useTranslations('admin.payments');
  const lang = useAuthStore((st) => st.language) || 'fr';
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchProviders = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await commerceApi.adminProviders(token);
      setProviders(res.data || []);
    } catch {
      toast.error(tc('loadError'));
    } finally {
      setLoading(false);
    }
  }, [token, tc]);

  useEffect(() => { fetchProviders(); }, [fetchProviders]);

  const patch = (p: Partial<Form>) => setForm((f) => (f ? { ...f, ...p } : f));

  const openEdit = async (id: string) => {
    if (!token) return;
    setBusyId(id);
    try {
      const { data: p } = await commerceApi.adminProvider(token, id);
      const { secrets = {}, instructions = '', ...technical } = p.config || {};
      setForm({
        id: p.id,
        adapterName: p.adapter_name,
        integrationType: p.integration_type,
        displayName: p.display_name || {},
        description: p.description || {},
        logoUrl: p.logo_url || '',
        currencies: p.supported_currencies || ['XAF'],
        sortOrder: p.sort_order || 0,
        isActive: p.is_active,
        instructions: typeof instructions === 'string' ? instructions : '',
        technical: Object.keys(technical).length ? JSON.stringify(technical, null, 2) : '',
        secrets: Object.keys(secrets).map((name) => ({ name, value: '', stored: true })),
      });
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const buildConfig = (f: Form): Record<string, unknown> | null => {
    if (f.integrationType === 'manual') return f.instructions.trim() ? { instructions: f.instructions.trim() } : {};
    if (f.integrationType === 'wallet') return {};
    let technical: Record<string, unknown> = {};
    if (f.technical.trim()) {
      try {
        technical = JSON.parse(f.technical);
        if (!technical || typeof technical !== 'object' || Array.isArray(technical)) throw new Error();
      } catch {
        toast.error(t('invalidJson'));
        return null;
      }
    }
    const secrets = Object.fromEntries(
      f.secrets.filter((s) => s.name.trim()).map((s) => [s.name.trim(), s.value]),
    );
    return { ...technical, secrets };
  };

  const save = async () => {
    if (!token || !form) return;
    const displayName = cleanML(form.displayName);
    if (!displayName.fr && !displayName.en) return toast.error(t('nameRequired'));
    if (!/^[a-z0-9_]{2,50}$/.test(form.adapterName)) return toast.error(t('codeInvalid'));
    if (form.currencies.length === 0) return toast.error(t('currencyRequired'));
    if (form.secrets.some((s) => s.name.trim() && !s.stored && !s.value)) return toast.error(t('secretValueRequired'));
    const config = buildConfig(form);
    if (!config) return;

    const payload: Record<string, unknown> = {
      integrationType: form.integrationType,
      displayName,
      description: cleanML(form.description),
      logoUrl: form.logoUrl.trim() || null,
      supportedCurrencies: form.currencies,
      sortOrder: form.sortOrder,
      isActive: form.isActive,
      config,
    };
    setSaving(true);
    try {
      if (form.id) {
        await commerceApi.adminUpdateProvider(token, form.id, payload);
      } else {
        await commerceApi.adminCreateProvider(token, { ...payload, adapterName: form.adapterName });
      }
      toast.success(t('saved'));
      setForm(null);
      await fetchProviders();
    } catch (err: any) {
      toast.error(err.code === 'PROVIDER_EXISTS' ? t('codeTaken') : err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p: any) => {
    if (!token) return;
    setBusyId(p.id);
    try {
      await commerceApi.adminUpdateProvider(token, p.id, { isActive: !p.is_active });
      await fetchProviders();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const webhookUrl = form && typeof window !== 'undefined'
    ? `${window.location.origin}/api/commerce/webhooks/${form.adapterName || '<code>'}/${user?.tenantId || '<tenant>'}`
    : '';

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-[var(--text-secondary)] max-w-2xl">{t('intro')}</p>
        <PrimaryButton onClick={() => setForm({ ...EMPTY })}>
          <Plus className="w-4 h-4" />{t('add')}
        </PrimaryButton>
      </div>

      <div className="rounded-xl bg-white dark:bg-surface-dark-card border border-[var(--border)] overflow-x-auto">
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-[var(--text-secondary)]" /></div>
        ) : providers.length === 0 ? (
          <p className="text-center text-sm text-[var(--text-secondary)] py-12">{t('empty')}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-[var(--text-secondary)] border-b border-[var(--border)]">
                <th className="px-4 py-3">{t('name')}</th>
                <th className="px-4 py-3">{t('code')}</th>
                <th className="px-4 py-3">{t('type')}</th>
                <th className="px-4 py-3">{t('currencies')}</th>
                <th className="px-4 py-3">{tc('status')}</th>
                <th className="px-4 py-3 text-right">{tc('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {providers.map((p) => (
                <tr key={p.id} className="border-b border-[var(--border)] last:border-0">
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)]">{getLocalText(p.display_name, lang) || p.adapter_name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{p.adapter_name}</td>
                  <td className="px-4 py-3 text-xs">{t(`types.${p.integration_type}`)}</td>
                  <td className="px-4 py-3 text-xs">{(p.supported_currencies || []).join(', ')}</td>
                  <td className="px-4 py-3"><StatusBadge active={p.is_active} labels={[tc('active'), tc('inactive')]} /></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => openEdit(p.id)}
                        disabled={busyId === p.id}
                        title={tc('edit')}
                        className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
                      >
                        {busyId === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pencil className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => toggleActive(p)}
                        disabled={busyId === p.id}
                        title={p.is_active ? tc('deactivate') : tc('activate')}
                        className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
                      >
                        <Power className="w-4 h-4" />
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
          {!form.id && (
            <div className="rounded-lg border border-dashed border-[var(--border)] p-3">
              <p className="text-xs font-medium text-[var(--text-secondary)] mb-2">{t('nokashPresets')}</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(NOKASH_PRESETS) as (keyof typeof NOKASH_PRESETS)[]).map((key) => (
                  <button
                    key={key}
                    onClick={() => setForm(nokashForm(key))}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      form.adapterName === NOKASH_PRESETS[key].adapterName
                        ? 'border-brand-navy bg-brand-navy text-white'
                        : 'border-[var(--border)] text-[var(--text-primary)] hover:border-brand-navy/40'
                    }`}
                  >
                    {getLocalText(NOKASH_PRESETS[key].displayName, lang)}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-2">{t('nokashHint')}</p>
            </div>
          )}

          <Field label={t('type')} required>
            <select
              value={form.integrationType}
              disabled={!!form.id && ['manual_transfer', 'wallet'].includes(form.adapterName)}
              onChange={(e) => {
                const integrationType = e.target.value as IntegrationType;
                patch(integrationType === 'wallet' && !form.id ? { integrationType, adapterName: 'wallet' } : { integrationType });
              }}
              className={inputCls}
            >
              {TYPES.map((ty) => <option key={ty} value={ty}>{t(`types.${ty}`)}</option>)}
            </select>
            <p className="text-xs text-[var(--text-secondary)] mt-1">{t(`typeHints.${form.integrationType}`)}</p>
          </Field>

          <MultiLangInput
            label={t('name')}
            required
            value={form.displayName}
            onChange={(displayName) => patch(form.id || form.integrationType === 'wallet'
              ? { displayName }
              : { displayName, adapterName: slugify(displayName.fr || displayName.en || '') })}
          />

          <Field label={t('code')} required hint={form.id ? t('codeLocked') : t('codeHint')}>
            <input
              value={form.adapterName}
              disabled={!!form.id || form.integrationType === 'wallet'}
              onChange={(e) => patch({ adapterName: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
              maxLength={50}
              className={`${inputCls} font-mono disabled:opacity-60`}
            />
          </Field>

          <MultiLangInput
            label={t('description')}
            multiline
            rows={2}
            value={form.description}
            onChange={(description) => patch({ description })}
          />

          {form.integrationType === 'manual' && (
            <Field label={t('instructions')} hint={t('instructionsHint')}>
              <textarea
                value={form.instructions}
                onChange={(e) => patch({ instructions: e.target.value })}
                rows={3}
                maxLength={2000}
                placeholder={t('instructionsPlaceholder')}
                className={inputCls}
              />
            </Field>
          )}

          {(form.integrationType === 'api' || form.integrationType === 'redirect') && (
            <>
              <Field label={t('secrets')} hint={t('secretsHint')}>
                <div className="space-y-2">
                  {form.secrets.map((s, i) => (
                    <div key={i} className="flex gap-2">
                      <input
                        value={s.name}
                        disabled={s.stored}
                        onChange={(e) => patch({ secrets: form.secrets.map((x, j) => (j === i ? { ...x, name: e.target.value.replace(/[^A-Za-z0-9_]/g, '') } : x)) })}
                        placeholder={t('secretName')}
                        className={`${inputCls} font-mono w-2/5 disabled:opacity-60`}
                      />
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={s.value}
                        onChange={(e) => patch({ secrets: form.secrets.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })}
                        placeholder={s.stored ? t('secretKept') : t('secretValue')}
                        className={inputCls}
                      />
                      <button
                        onClick={() => patch({ secrets: form.secrets.filter((_, j) => j !== i) })}
                        title={tc('remove')}
                        className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => patch({ secrets: [...form.secrets, { name: '', value: '', stored: false }] })}
                    className="flex items-center gap-1.5 text-xs font-medium text-brand-navy dark:text-brand-gold"
                  >
                    <KeyRound className="w-3.5 h-3.5" />{t('addSecret')}
                  </button>
                </div>
              </Field>

              <Field label={t('technical')} hint={t('technicalHint')}>
                <textarea
                  value={form.technical}
                  onChange={(e) => patch({ technical: e.target.value })}
                  rows={10}
                  spellCheck={false}
                  placeholder={TECHNICAL_EXAMPLE}
                  className={`${inputCls} font-mono text-xs`}
                />
              </Field>

              <Field label={t('webhookUrl')} hint={t('webhookHint')}>
                <input readOnly value={webhookUrl} onFocus={(e) => e.target.select()} className={`${inputCls} font-mono text-xs`} />
              </Field>
            </>
          )}

          <Field label={t('currencies')} required>
            <div className="flex flex-wrap gap-4">
              {CURRENCIES.map((c) => (
                <Toggle
                  key={c}
                  label={c}
                  checked={form.currencies.includes(c)}
                  onChange={(on) => patch({ currencies: on ? [...form.currencies, c] : form.currencies.filter((x) => x !== c) })}
                />
              ))}
            </div>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={t('logoUrl')}>
              <input value={form.logoUrl} onChange={(e) => patch({ logoUrl: e.target.value })} placeholder="https://…" className={inputCls} />
            </Field>
            <Field label={tc('sortOrder')}>
              <input
                type="number"
                min={0}
                value={form.sortOrder}
                onChange={(e) => patch({ sortOrder: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                className={inputCls}
              />
            </Field>
          </div>

          <Toggle label={t('activeLabel')} checked={form.isActive} onChange={(isActive) => patch({ isActive })} />
        </Modal>
      )}
    </div>
  );
}
