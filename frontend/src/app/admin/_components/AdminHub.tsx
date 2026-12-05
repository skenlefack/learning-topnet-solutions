'use client';
// ============================================================================
// Topnet Solutions Academy — Admin hub
// Landing page of the back-office: KPIs + one stat card per admin section
// ============================================================================
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import {
  ArrowUpRight, ArrowLeft, AlertCircle, Radio, Sparkles,
  Users, BookOpen, Award, Video, BarChart3, ShoppingCart, CreditCard,
  Palette, Route, ListChecks, Globe2, TrendingUp, Wallet,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useAuthStore } from '@/lib/store';
import { adminApi } from '@/lib/api';
import { formatPrice } from '@/lib/cart';
import { LIVE_ENABLED } from '@/lib/features';

export type AdminSection =
  | 'categories' | 'courses' | 'paths' | 'quiz'
  | 'users' | 'sessions' | 'certificates'
  | 'orders' | 'payments'
  | 'analytics' | 'tenants';

type Overview = Record<string, number> & { revenue_currency?: string };

interface SectionDef {
  key: AdminSection;
  titleKey: string;
  icon: typeof Users;
  /** Tailwind gradient for the icon tile and the hover glow */
  gradient: string;
  glow: string;
  value: (o: Overview, fmt: Fmt) => string;
  details: (o: Overview, t: T, fmt: Fmt) => string[];
}

type T = ReturnType<typeof useTranslations>;
type Fmt = { n: (v?: number) => string; money: (v?: number, c?: string) => string };

const ALL_SECTIONS: { group: string; items: SectionDef[] }[] = [
  {
    group: 'catalog',
    items: [
      {
        key: 'courses', titleKey: 'tabCourses', icon: BookOpen,
        gradient: 'from-[#1B0CB3] to-[#4F46E5]', glow: 'group-hover:shadow-indigo-500/20',
        value: (o, f) => f.n(o.courses),
        details: (o, t, f) => [t('hub.published', { count: f.n(o.courses_published) }), t('hub.drafts', { count: f.n(o.courses_draft) })],
      },
      {
        key: 'categories', titleKey: 'tabCategories', icon: Palette,
        gradient: 'from-[#A09060] to-[#C9B57A]', glow: 'group-hover:shadow-amber-500/20',
        value: (o, f) => f.n(o.categories),
        details: (_o, t) => [t('hub.inCatalog')],
      },
      {
        key: 'paths', titleKey: 'tabPaths', icon: Route,
        gradient: 'from-[#0EA5E9] to-[#1B0CB3]', glow: 'group-hover:shadow-sky-500/20',
        value: (o, f) => f.n(o.paths),
        details: (o, t, f) => [t('hub.published', { count: f.n(o.paths_published) })],
      },
      {
        key: 'quiz', titleKey: 'tabQuiz', icon: ListChecks,
        gradient: 'from-[#8B5CF6] to-[#6366F1]', glow: 'group-hover:shadow-violet-500/20',
        value: (o, f) => f.n(o.assessments),
        details: (o, t, f) => [t('hub.questions', { count: f.n(o.questions) })],
      },
    ],
  },
  {
    group: 'people',
    items: [
      {
        key: 'users', titleKey: 'tabUsers', icon: Users,
        gradient: 'from-[#00B341] to-[#10B981]', glow: 'group-hover:shadow-emerald-500/20',
        value: (o, f) => f.n(o.users),
        details: (o, t, f) => [t('hub.active', { count: f.n(o.users_active) }), t('hub.newThisMonth', { count: f.n(o.users_month) })],
      },
      {
        key: 'sessions', titleKey: 'tabSessions', icon: Video,
        gradient: 'from-[#F43F5E] to-[#EC4899]', glow: 'group-hover:shadow-rose-500/20',
        value: (o, f) => f.n(o.sessions_upcoming),
        details: (o, t, f) => [t('hub.upcoming'), t('hub.liveNow', { count: f.n(o.sessions_live) })],
      },
      {
        key: 'certificates', titleKey: 'tabCertificates', icon: Award,
        gradient: 'from-[#F59E0B] to-[#A09060]', glow: 'group-hover:shadow-amber-500/20',
        value: (o, f) => f.n(o.certificates),
        details: (o, t, f) => [t('hub.issued'), t('hub.thisMonth', { count: f.n(o.certificates_month) })],
      },
    ],
  },
  {
    group: 'commerce',
    items: [
      {
        key: 'orders', titleKey: 'tabOrders', icon: ShoppingCart,
        gradient: 'from-[#1B0CB3] to-[#00B341]', glow: 'group-hover:shadow-indigo-500/20',
        value: (o, f) => f.n(o.orders),
        details: (o, t, f) => [t('hub.toValidate', { count: f.n(o.orders_awaiting) }), t('hub.revenueMonth', { amount: f.money(o.revenue_month, o.revenue_currency) })],
      },
      {
        key: 'payments', titleKey: 'tabPayments', icon: CreditCard,
        gradient: 'from-[#0D9488] to-[#00B341]', glow: 'group-hover:shadow-teal-500/20',
        value: (o, f) => f.n(o.providers_active),
        details: (o, t, f) => [t('hub.providers'), t('hub.couponsOffers', { coupons: f.n(o.coupons_active), offers: f.n(o.offers_active) })],
      },
    ],
  },
  {
    group: 'insights',
    items: [
      {
        key: 'analytics', titleKey: 'tabAnalyticsFull', icon: BarChart3,
        gradient: 'from-[#6366F1] to-[#0EA5E9]', glow: 'group-hover:shadow-indigo-500/20',
        value: (o) => `${o.completion_rate ?? 0}%`,
        details: (o, t, f) => [t('hub.completion'), t('hub.enrollments', { count: f.n(o.enrollments) })],
      },
      {
        key: 'tenants', titleKey: 'tabTenants', icon: Globe2,
        gradient: 'from-[#0D0670] to-[#1B0CB3]', glow: 'group-hover:shadow-indigo-500/20',
        value: (o, f) => f.n(o.tenants),
        details: (o, t, f) => [t('hub.countries', { count: f.n(o.tenants_countries) })],
      },
    ],
  },
];

// Live sessions are hidden while no BigBlueButton server exists
export const SECTIONS = ALL_SECTIONS.map(g => ({
  ...g, items: g.items.filter(i => LIVE_ENABLED || i.key !== 'sessions'),
}));

export const SECTION_KEYS = SECTIONS.flatMap(g => g.items.map(i => i.key));

export function findSection(key: string) {
  return SECTIONS.flatMap(g => g.items).find(i => i.key === key);
}

// ---------------------------------------------------------------------------
// Hub
// ---------------------------------------------------------------------------

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.05 } } };
const rise = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
};

export function AdminHub({ onOpen }: { onOpen: (key: AdminSection) => void }) {
  const t = useTranslations('admin');
  const { user, token } = useAuth();
  const lang = useAuthStore((s) => s.language) || 'fr';
  const [overview, setOverview] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!token) return;
    adminApi.overview(token)
      .then((res: any) => setOverview(res.data || {}))
      .catch(() => setFailed(true));
  }, [token]);

  const fmt: Fmt = {
    n: (v) => (v == null ? '—' : new Intl.NumberFormat(lang).format(v)),
    money: (v, c) => formatPrice(v || 0, c || 'XAF', lang),
  };
  const o = overview || ({} as Overview);
  const loading = !overview && !failed;

  const scopeLabel = user?.tenantLevel === 'continental' ? t('scopeContinental')
    : user?.tenantLevel === 'rec' ? t('scopeRec')
      : t('scopeCountry');

  const kpis = [
    { label: t('hub.kpiUsers'), value: fmt.n(o.users), icon: Users },
    { label: t('hub.kpiCourses'), value: fmt.n(o.courses_published), icon: BookOpen },
    { label: t('hub.kpiRevenue'), value: fmt.money(o.revenue_month, o.revenue_currency), icon: Wallet },
    { label: t('hub.kpiCompletion'), value: `${o.completion_rate ?? 0}%`, icon: TrendingUp },
  ];

  return (
    <motion.div variants={stagger} initial="hidden" animate="visible" className="space-y-8 max-w-7xl mx-auto">
      {/* Hero */}
      <motion.section
        variants={rise}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1B0CB3] via-[#140A8F] to-[#0D0670] p-6 sm:p-8 text-white shadow-xl shadow-indigo-900/20"
      >
        <div className="pointer-events-none absolute -top-24 -end-16 h-72 w-72 rounded-full bg-[#00B341]/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 start-1/3 h-72 w-72 rounded-full bg-[#A09060]/25 blur-3xl" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)', backgroundSize: '22px 22px' }}
        />

        <div className="relative flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium ring-1 ring-white/20 backdrop-blur">
              <Sparkles className="w-3.5 h-3.5 text-[#7CF0A8]" />
              {t('scope')} · {scopeLabel}
            </span>
            <h1 className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight">{t('title')}</h1>
            <p className="mt-2 max-w-xl text-sm sm:text-base text-indigo-100/90">
              {t('hub.greeting', { name: user?.firstName || '' })}
            </p>
          </div>
        </div>

        <div className="relative mt-8 grid grid-cols-2 lg:grid-cols-4 gap-3">
          {kpis.map(k => (
            <div key={k.label} className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur-md">
              <div className="flex items-center gap-2 text-xs text-indigo-100/80">
                <k.icon className="w-4 h-4" /> {k.label}
              </div>
              <div className={clsx('mt-2 text-2xl font-bold tabular-nums truncate', loading && 'animate-pulse text-white/40')}>
                {loading ? '•••' : k.value}
              </div>
            </div>
          ))}
        </div>
      </motion.section>

      {/* Attention needed */}
      {(o.orders_awaiting > 0 || (LIVE_ENABLED && o.sessions_live > 0)) && (
        <motion.div variants={rise} className="flex flex-wrap gap-2">
          {o.orders_awaiting > 0 && (
            <button
              onClick={() => onOpen('orders')}
              className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100 dark:bg-amber-900/20 dark:text-amber-300 dark:ring-amber-800 transition-colors"
            >
              <AlertCircle className="w-4 h-4" /> {t('hub.alertOrders', { count: o.orders_awaiting })}
            </button>
          )}
          {LIVE_ENABLED && o.sessions_live > 0 && (
            <button
              onClick={() => onOpen('sessions')}
              className="inline-flex items-center gap-2 rounded-full bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100 dark:bg-rose-900/20 dark:text-rose-300 dark:ring-rose-800 transition-colors"
            >
              <Radio className="w-4 h-4 animate-pulse" /> {t('hub.alertLive', { count: o.sessions_live })}
            </button>
          )}
        </motion.div>
      )}

      {failed && (
        <div className="rounded-2xl p-4 bg-red-50 dark:bg-red-900/20 text-sm text-red-600 dark:text-red-400">
          {t('hub.loadError')}
        </div>
      )}

      {/* Section cards */}
      {SECTIONS.map(group => (
        <motion.section key={group.group} variants={rise} className="space-y-3">
          <h2 className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
            {t(`hub.groups.${group.group}`)}
            <span className="h-px flex-1 bg-gradient-to-r from-[var(--border)] to-transparent rtl:bg-gradient-to-l" />
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {group.items.map(s => (
              <motion.button
                key={s.key}
                variants={rise}
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onOpen(s.key)}
                className={clsx(
                  'group relative overflow-hidden rounded-2xl p-5 text-start',
                  'bg-white dark:bg-surface-dark-card border border-[var(--border)]',
                  'shadow-sm hover:shadow-xl transition-shadow duration-300',
                  s.glow,
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/40',
                )}
              >
                <div className={clsx(
                  'pointer-events-none absolute -top-16 -end-16 h-40 w-40 rounded-full bg-gradient-to-br opacity-[0.08] blur-2xl transition-opacity duration-300 group-hover:opacity-20',
                  s.gradient,
                )} />

                <div className="relative flex items-start justify-between">
                  <div className={clsx('flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg', s.gradient)}>
                    <s.icon className="w-5 h-5" />
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-primary)] text-[var(--text-secondary)] transition-all duration-300 group-hover:bg-brand-navy group-hover:text-white dark:group-hover:bg-brand-gold dark:group-hover:text-gray-900">
                    <ArrowUpRight className="w-4 h-4 transition-transform duration-300 group-hover:rotate-45 rtl:-scale-x-100" />
                  </span>
                </div>

                <div className="relative mt-5">
                  <div className="text-sm font-medium text-[var(--text-secondary)]">{t(s.titleKey)}</div>
                  <div className={clsx('mt-1 text-3xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]', loading && 'animate-pulse text-[var(--text-secondary)]/40')}>
                    {loading ? '••' : s.value(o, fmt)}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(loading ? [] : s.details(o, t, fmt)).map(d => (
                      <span key={d} className="rounded-full bg-[var(--bg-primary)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
              </motion.button>
            ))}
          </div>
        </motion.section>
      ))}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Sub-page frame with back button
// ---------------------------------------------------------------------------

export function AdminSectionPage({
  section, onBack, children,
}: { section: AdminSection; onBack: () => void; children: React.ReactNode }) {
  const t = useTranslations('admin');
  const def = findSection(section)!;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6 max-w-7xl mx-auto"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className={clsx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg', def.gradient)}>
            <def.icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <nav className="text-xs text-[var(--text-secondary)]">
              <button onClick={onBack} className="hover:text-[var(--text-primary)] hover:underline">{t('title')}</button>
              <span className="mx-1.5">/</span>
              <span>{t(def.titleKey)}</span>
            </nav>
            <h1 className="truncate text-xl sm:text-2xl font-bold text-[var(--text-primary)]">{t(def.titleKey)}</h1>
          </div>
        </div>

        <button
          onClick={onBack}
          aria-label={t('hub.back')}
          className="group inline-flex shrink-0 items-center gap-2 rounded-full border border-[var(--border)] bg-white dark:bg-surface-dark-card px-3 sm:px-4 py-2 text-sm font-medium text-[var(--text-primary)] shadow-sm hover:shadow-md hover:border-brand-navy/30 transition-all"
        >
          <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5 rtl:rotate-180 rtl:group-hover:translate-x-0.5" />
          <span className="hidden sm:inline">{t('hub.back')}</span>
        </button>
      </div>

      <p className="-mt-2 text-sm text-[var(--text-secondary)]">{t(`hub.desc.${section}`)}</p>

      {children}
    </motion.div>
  );
}
