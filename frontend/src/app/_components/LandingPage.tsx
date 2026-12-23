'use client';
// ============================================================================
// Topnet Solutions Academy — Landing Page (Public Home)
// Full e-learning homepage: navbar, hero slider, search, top 5 paths, categories, courses,
// login/register modal, footer — design aligned with topnet-solutions.com
// ============================================================================
import { Suspense, useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { motion, AnimatePresence, animate, useInView, useMotionValue, useMotionTemplate, useSpring, useTransform } from 'framer-motion';
import {
  Loader2, Mail, Lock, AlertTriangle, ArrowRight, Search,
  ChevronLeft, ChevronRight, X, Menu, Play, Users, BookOpen,
  Award, Globe, ShieldCheck,
  User, Layers, Target, Sparkles, Clock, GraduationCap, Route, ClipboardCheck, Trophy,
  BadgeCheck, ExternalLink, ArrowUp, Code2, Megaphone, BarChart3, Smartphone, FileSpreadsheet,
  Palette, Cloud, TrendingUp, Flame, Crown,
  icons as lucideIcons, type LucideIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useAuthStore } from '@/lib/store';
import { publicApi, categoryApi } from '@/lib/api';
import { formatPrice } from '@/lib/cart';
import { useLandingData } from './LandingData';
import { toPopularPaths, type PopularPath } from '@/lib/popular-paths';

// ═══════════════════════════════════════════════════════════════════════════
// DATA
// ═══════════════════════════════════════════════════════════════════════════

const SLIDE_IMAGES = [
  '/slider1.jpg',
  '/slider2.jpg',
  '/slider3.jpg',
  '/slider4.jpg',
  '/slider5.jpg',
];

const LEVEL_COLORS: Record<string, string> = {
  beginner: '#00B341',
  intermediate: '#1B0CB3',
  advanced: '#A09060',
  expert: '#0D0670',
};

const NAV_LINKS = [
  { key: 'home', href: '#' },
  { key: 'courses', href: '#courses' },
  { key: 'categories', href: '#categories' },
  { key: 'about', href: '#about' },
];

// ═══════════════════════════════════════════════════════════════════════════
// NAVBAR
// ═══════════════════════════════════════════════════════════════════════════

const LANGUAGES = [
  { code: 'fr' as const, label: 'Français', short: 'FR' },
  { code: 'en' as const, label: 'English', short: 'EN' },
  { code: 'ar' as const, label: 'العربية', short: 'AR' },
  { code: 'pt' as const, label: 'Português', short: 'PT' },
];

function Navbar({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  const t_nav = useTranslations('landingNav');
  const { language, setLanguage } = useAuthStore();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);
  const currentLang = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) setLangOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handler, { passive: true });
    return () => window.removeEventListener('scroll', handler);
  }, []);

  return (
    <>
      {/* Top accent bar */}
      <div className="h-1 bg-gradient-to-r from-[#1B0CB3] via-[#00B341] to-[#A09060]" />

      <nav
        className={clsx(
          'sticky top-0 z-50 transition-all duration-300',
          scrolled
            ? 'bg-white/95 backdrop-blur-md shadow-[0_2px_15px_rgba(0,0,0,0.06)]'
            : 'bg-white',
        )}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            {/* Logo */}
            <div className="flex items-center gap-3">
              <Image src="/logo-topnet.jpg" alt="Topnet Solutions" width={160} height={160} className="w-[160px] h-auto object-contain" />
              <span className="text-lg font-bold text-[#00B341]">Academy</span>
            </div>

            {/* Desktop nav */}
            <div className="hidden md:flex items-center gap-8">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.key}
                  href={link.href}
                  className="text-sm font-medium text-[#495057] hover:text-[#1B0CB3] transition-colors"
                >
                  {t_nav(link.key)}
                </a>
              ))}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3">
              <button
                onClick={onSignup}
                className="hidden sm:inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold border border-[#1B0CB3] text-[#1B0CB3] hover:bg-[#1B0CB3]/5 transition-colors"
              >
                {t_nav('signup')}
              </button>
              <button
                onClick={onLogin}
                className="hidden sm:inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-[#1B0CB3] text-white hover:bg-[#0D0670] transition-colors"
              >
                {t_nav('login')}
              </button>
              {/* Language selector */}
              <div className="relative" ref={langRef}>
                <button
                  onClick={() => setLangOpen(!langOpen)}
                  className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-[#495057] hover:bg-gray-100 transition-colors"
                  aria-label="Select language"
                >
                  <Globe className="w-4 h-4" />
                  <span>{currentLang.short}</span>
                </button>
                <AnimatePresence>
                  {langOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 top-full mt-1 w-36 py-1 rounded-lg shadow-lg bg-white border border-gray-200 z-50"
                    >
                      {LANGUAGES.map((lang) => (
                        <button
                          key={lang.code}
                          onClick={() => { setLanguage(lang.code); setLangOpen(false); }}
                          className={clsx(
                            'w-full flex items-center gap-2 px-3 py-2 text-sm',
                            language === lang.code
                              ? 'bg-[#1B0CB3]/5 text-[#1B0CB3] font-medium'
                              : 'text-[#495057] hover:bg-gray-50',
                          )}
                        >
                          <span className="text-xs font-bold w-5">{lang.short}</span>
                          {lang.label}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="md:hidden p-2 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <Menu className="w-5 h-5 text-[#495057]" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile menu */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="md:hidden border-t border-[#dee2e6] overflow-hidden bg-white"
            >
              <div className="px-4 py-4 space-y-2">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.key}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="block px-3 py-2 rounded-lg text-sm font-medium text-[#495057] hover:bg-[#f8f9fa]"
                  >
                    {t_nav(link.key)}
                  </a>
                ))}
                {/* Mobile language selector */}
                <div className="flex gap-2 mt-2">
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => { setLanguage(lang.code); setMobileOpen(false); }}
                      className={clsx(
                        'flex-1 py-2 rounded-lg text-xs font-semibold transition-colors',
                        language === lang.code
                          ? 'bg-[#1B0CB3] text-white'
                          : 'border border-gray-300 text-[#495057] hover:bg-gray-50',
                      )}
                    >
                      {lang.short}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => { setMobileOpen(false); onSignup(); }}
                  className="w-full mt-2 py-2.5 rounded-lg text-sm font-semibold border border-[#1B0CB3] text-[#1B0CB3]"
                >
                  {t_nav('signup')}
                </button>
                <button
                  onClick={() => { setMobileOpen(false); onLogin(); }}
                  className="w-full mt-2 py-2.5 rounded-lg text-sm font-semibold bg-[#1B0CB3] text-white"
                >
                  {t_nav('login')}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// HERO SLIDER
// ═══════════════════════════════════════════════════════════════════════════

function HeroSlider({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  const t_hero = useTranslations('hero');
  const [current, setCurrent] = useState(0);

  const SLIDES = [
    { title: t_hero('slide1Title'), subtitle: t_hero('slide1Subtitle'), cta: t_hero('slide1CTA'), image: SLIDE_IMAGES[0] },
    { title: t_hero('slide2Title'), subtitle: t_hero('slide2Subtitle'), cta: t_hero('slide2CTA'), image: SLIDE_IMAGES[1] },
    { title: t_hero('slide3Title'), subtitle: t_hero('slide3Subtitle'), cta: t_hero('slide3CTA'), image: SLIDE_IMAGES[2] },
    { title: t_hero('slide4Title'), subtitle: t_hero('slide4Subtitle'), cta: t_hero('slide4CTA'), image: SLIDE_IMAGES[3] },
    { title: t_hero('slide5Title'), subtitle: t_hero('slide5Subtitle'), cta: t_hero('slide5CTA'), image: SLIDE_IMAGES[4] },
  ];

  const next = useCallback(() => setCurrent((c) => (c + 1) % SLIDE_IMAGES.length), []);
  const prev = useCallback(() => setCurrent((c) => (c - 1 + SLIDE_IMAGES.length) % SLIDE_IMAGES.length), []);

  useEffect(() => {
    const timer = setInterval(next, 6000);
    return () => clearInterval(timer);
  }, [next]);

  return (
    <section className="relative overflow-hidden">
      <AnimatePresence mode="wait">
        <motion.div
          key={current}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }}
          className="relative"
        >
          {/* Background image with overlay */}
          <div className="absolute inset-0">
            <Image
              src={SLIDES[current].image}
              alt=""
              fill
              sizes="100vw"
              quality={60}
              className="object-cover"
              priority={current === 0}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#1B0CB3]/85 via-[#0D0670]/75 to-[#1B0CB3]/60" />
          </div>

          {/* Decorative circles */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute -right-20 -top-20 w-96 h-96 rounded-full bg-white/[0.04]" />
            <div className="absolute -left-10 bottom-0 w-72 h-72 rounded-full bg-[#00B341]/[0.08]" />
            <div className="absolute right-1/3 bottom-10 w-48 h-48 rounded-full bg-white/[0.03]" />
          </div>

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="max-w-3xl"
            >
              {/* The page's main heading (one H1 per page) */}
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight mb-4">
                {SLIDES[current].title}
              </h1>
              <p className="text-lg text-white/70 mb-8 max-w-2xl leading-relaxed">
                {SLIDES[current].subtitle}
              </p>
              <div className="flex flex-wrap gap-4">
                <button
                  onClick={onLogin}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold bg-[#00B341] text-white hover:bg-[#009930] transition-colors"
                >
                  {SLIDES[current].cta}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={onSignup}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold border border-white/30 text-white hover:bg-white/10 transition-colors"
                >
                  {t_hero('freeSignup')}
                </button>
              </div>
            </motion.div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Slider controls */}
      <button
        onClick={prev}
        className="absolute left-4 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors backdrop-blur-sm"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        onClick={next}
        className="absolute right-4 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors backdrop-blur-sm"
      >
        <ChevronRight className="w-5 h-5" />
      </button>

      {/* Dots */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex gap-2">
        {SLIDE_IMAGES.map((_, i) => (
          <button
            key={i}
            onClick={() => setCurrent(i)}
            className={clsx(
              'h-2 rounded-full transition-all duration-300',
              i === current ? 'w-8 bg-[#00B341]' : 'w-2 bg-white/40 hover:bg-white/60',
            )}
          />
        ))}
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// SEARCH BAR
// ═══════════════════════════════════════════════════════════════════════════

function SearchSection() {
  const t_sections = useTranslations('sections');
  const router = useRouter();
  const [query, setQuery] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  return (
    <section className="relative -mt-8 z-30 max-w-3xl mx-auto px-4">
      <form onSubmit={submit} role="search" className="bg-white rounded-2xl shadow-[0_1rem_3rem_rgba(0,0,0,0.1)] p-2">
        <div className="flex items-center gap-3">
          <Search className="w-5 h-5 text-[#adb5bd] ml-4 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t_sections('searchPlaceholder')}
            aria-label={t_sections('searchPlaceholder')}
            className="flex-1 py-3.5 text-sm text-[#212529] placeholder:text-[#adb5bd] focus:outline-none bg-transparent"
          />
          <button type="submit" className="px-6 py-3 rounded-xl text-sm font-semibold bg-[#1B0CB3] text-white hover:bg-[#0D0670] transition-colors shrink-0">
            {t_sections('search')}
          </button>
        </div>
      </form>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// STATS BAR
// ═══════════════════════════════════════════════════════════════════════════

function StatsBar({ onSignup }: { onSignup: () => void }) {
  const router = useRouter();
  const t_stats = useTranslations('stats');
  const [data, setData] = useState<{ courses: number; enrollments: number; certifications: number; paths: number } | null>(null);

  useEffect(() => {
    publicApi.stats()
      .then((res) => setData(res.data))
      .catch(() => setData({ courses: 0, enrollments: 0, certifications: 0, paths: 0 }));
  }, []);

  const stats = [
    { icon: BookOpen, value: data?.courses ?? '—', label: t_stats('coursesLabel'), color: '#1B0CB3', bg: 'from-[#1B0CB3]/10 to-[#1B0CB3]/5' },
    { icon: Users, value: data?.enrollments ?? '—', label: t_stats('learnersLabel'), color: '#00B341', bg: 'from-[#00B341]/10 to-[#00B341]/5' },
    { icon: Layers, value: data?.paths ?? '—', label: t_stats('pathsLabel'), color: '#0D0670', bg: 'from-[#0D0670]/10 to-[#0D0670]/5' },
    { icon: Award, value: data?.certifications ?? '—', label: t_stats('certificatesLabel'), color: '#A09060', bg: 'from-[#A09060]/10 to-[#A09060]/5' },
  ];

  return (
    <section className="py-14 bg-[#f8f9fa]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 lg:gap-5">
          {stats.map((s, i) => (
            <motion.div
              key={i}
              whileHover={{ y: -4, scale: 1.02 }}
              transition={{ duration: 0.2 }}
              className={clsx(
                'relative overflow-hidden rounded-2xl bg-white p-6 text-center',
                'shadow-[0_4px_20px_rgba(0,0,0,0.06)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.12)]',
                'border border-gray-100 transition-shadow duration-300',
              )}
            >
              {/* Decorative gradient top bar */}
              <div className="absolute top-0 left-0 right-0 h-1 rounded-t-2xl" style={{ background: `linear-gradient(90deg, ${s.color}, ${s.color}88)` }} />

              <div
                className={clsx('w-14 h-14 rounded-xl flex items-center justify-center mx-auto mb-3 bg-gradient-to-br', s.bg)}
              >
                <s.icon className="w-7 h-7" style={{ color: s.color }} />
              </div>
              <div className="text-3xl font-extrabold text-[#212529] mb-1">
                {typeof s.value === 'number' ? s.value.toLocaleString('fr-FR') : s.value}
              </div>
              <div className="text-xs font-semibold text-[#6c757d] uppercase tracking-wide">{s.label}</div>
            </motion.div>
          ))}

          {/* 5th card — Test de niveau CTA */}
          <motion.div
            whileHover={{ y: -4, scale: 1.02 }}
            transition={{ duration: 0.2 }}
            className={clsx(
              'relative overflow-hidden rounded-2xl p-6 text-center cursor-pointer',
              'bg-gradient-to-br from-[#1B0CB3] to-[#0D0670]',
              'shadow-[0_4px_20px_rgba(27,12,179,0.2)] hover:shadow-[0_8px_30px_rgba(27,12,179,0.35)]',
              'border border-[#1B0CB3]/20 transition-shadow duration-300',
            )}
            onClick={() => router.push('/skills')}
          >
            {/* Decorative circles */}
            <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/[0.06]" />
            <div className="absolute -left-4 -bottom-4 w-16 h-16 rounded-full bg-[#00B341]/[0.1]" />

            <div className="relative z-10">
              <div className="w-14 h-14 rounded-xl flex items-center justify-center mx-auto mb-3 bg-white/15 backdrop-blur-sm">
                <Target className="w-7 h-7 text-white" />
              </div>
              <div className="text-lg font-extrabold text-white mb-1">
                {t_stats('testTitle')}
              </div>
              <div className="text-[11px] font-medium text-white/70 mb-3">{t_stats('testDesc')}</div>
              <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-[#00B341] text-white hover:bg-[#009930] transition-colors">
                {t_stats('testCTA')}
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// POPULAR PATHS (Top 5)
// ═══════════════════════════════════════════════════════════════════════════

/** Cover colors and icon per path theme, matched on the slug */
const POPULAR_THEMES: Array<{ match: RegExp; from: string; to: string; icon: LucideIcon }> = [
  { match: /ia-generative|intelligence-artificielle/, from: '#7C3AED', to: '#1B0CB3', icon: Sparkles },
  { match: /full-stack|developpement-web/, from: '#0EA5E9', to: '#1B0CB3', icon: Code2 },
  { match: /marketing|digital/, from: '#EC4899', to: '#F97316', icon: Megaphone },
  { match: /cyber/, from: '#00B341', to: '#0D0670', icon: ShieldCheck },
  { match: /donnees|bi-/, from: '#06B6D4', to: '#2563EB', icon: BarChart3 },
  { match: /mobile/, from: '#F97316', to: '#DB2777', icon: Smartphone },
  { match: /bureautique/, from: '#22C55E', to: '#15803D', icon: FileSpreadsheet },
  { match: /design/, from: '#F43F5E', to: '#A855F7', icon: Palette },
  { match: /cloud/, from: '#38BDF8', to: '#6366F1', icon: Cloud },
];
const POPULAR_DEFAULT_THEME = { from: '#1B0CB3', to: '#0D0670', icon: GraduationCap };
const POPULAR_AUTOPLAY_MS = 5000;

function popularTheme(slug: string) {
  return POPULAR_THEMES.find((th) => th.match.test(slug)) ?? POPULAR_DEFAULT_THEME;
}

function PopularPathCard({ path, lang }: { path: PopularPath; lang: string }) {
  const t_sections = useTranslations('sections');
  const theme = popularTheme(path.slug);
  const title = getLocalText(path.title as any, lang).replace(/^Parcours\s+/i, '');
  const description = getLocalText((path.description ?? undefined) as any, lang);
  // Tags the title already says ("ia-generative" under "IA générative") are skipped
  const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const foldedTitle = fold(title).replace(/[^a-z0-9]+/g, '-');
  const tags = path.tags
    .filter((tg) => !PATH_HIDDEN_TAGS.includes(tg) && !foldedTitle.includes(fold(tg)))
    .slice(0, 3);
  const Icon = theme.icon;

  return (
    <Link
      href={`/paths/${path.slug}`}
      data-popular-card
      className="group relative snap-start shrink-0 w-[82vw] max-w-[340px] sm:w-[340px] flex flex-col rounded-3xl overflow-hidden bg-white border border-gray-100 shadow-[0_10px_40px_-16px_rgba(13,6,112,0.35)] hover:shadow-[0_28px_60px_-18px_rgba(13,6,112,0.5)] transition-all duration-300 hover:-translate-y-2 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#1B0CB3]/30"
    >
      {/* Cover: theme gradient, big rank numeral, icon */}
      <div className="relative h-48 overflow-hidden" style={{ background: `linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%)` }}>
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '18px 18px' }} />
        <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-white/10 blur-2xl transition-transform duration-700 group-hover:scale-125" />
        <span
          aria-hidden
          className="absolute -left-2 -bottom-10 text-[190px] leading-none font-black select-none text-transparent transition-transform duration-500 group-hover:-translate-y-2"
          style={{ WebkitTextStroke: '3px rgba(255,255,255,0.45)' }}
        >
          {path.rank}
        </span>
        <div className="absolute right-5 bottom-5 w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-lg transition-transform duration-500 group-hover:rotate-6 group-hover:scale-110">
          <Icon className="w-8 h-8 text-white" />
        </div>
        <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wide bg-white text-[#0D0670] shadow-md">
          {path.rank === 1 ? <Crown className="w-3.5 h-3.5 text-[#F59E0B]" /> : <TrendingUp className="w-3.5 h-3.5" style={{ color: theme.from }} />}
          {t_sections('popularRank', { rank: path.rank })}
        </div>
        <div className="absolute top-4 right-4 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide bg-black/25 text-white backdrop-blur-sm">
          <Award className="w-3 h-3" />
          {t_sections('popularCertified')}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 flex flex-col p-6">
        <h3 className="text-lg font-extrabold text-[#212529] leading-snug line-clamp-2 group-hover:text-[#1B0CB3] transition-colors">
          {title}
        </h3>
        {description && <p className="mt-2 text-sm text-[#6c757d] leading-relaxed line-clamp-2">{description}</p>}

        {tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {tags.map((tg) => (
              <span key={tg} className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#f1f3f9] text-[#495057]">
                {tg.replace(/-/g, ' ')}
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center gap-4 text-xs font-semibold text-[#6c757d]">
          <span className="inline-flex items-center gap-1.5"><BookOpen className="w-4 h-4" style={{ color: theme.from }} />{path.course_count} {t_sections('pathsCourses')}</span>
          {path.estimated_hours > 0 && (
            <span className="inline-flex items-center gap-1.5"><Clock className="w-4 h-4" style={{ color: theme.from }} />{path.estimated_hours} h</span>
          )}
          {path.learner_count != null && (
            <span className="inline-flex items-center gap-1.5"><Users className="w-4 h-4" style={{ color: theme.from }} />{t_sections('popularLearners', { count: path.learner_count })}</span>
          )}
        </div>

        <div className="mt-auto pt-5 flex items-end justify-between gap-3 border-t border-gray-100 mt-5">
          <div>
            {path.price != null && path.currency ? (
              <>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#adb5bd]">{t_sections('popularFrom')}</div>
                <div className="text-xl font-black text-[#0D0670]">{formatPrice(path.price, path.currency, lang)}</div>
              </>
            ) : (
              <div className="text-sm font-bold text-[#00B341]">{t_sections('popularCertificate')}</div>
            )}
          </div>
          <span
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold text-white transition-all duration-300 group-hover:gap-2.5"
            style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.to})` }}
          >
            {t_sections('popularDiscover')}
            <ArrowRight className="w-4 h-4" />
          </span>
        </div>
      </div>
    </Link>
  );
}

function PopularPathsSection() {
  const t_sections = useTranslations('sections');
  const language = useAuthStore((s) => s.language);
  const initial = useLandingData().popularPaths;
  const [paths, setPaths] = useState<PopularPath[]>(initial ?? []);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useInView(sectionRef, { margin: '-120px' });

  useEffect(() => {
    if (initial) return; // already read on the server
    Promise.all([
      fetch('/api/courses/paths/popular?limit=5').then((r) => r.json()),
      fetch('/api/commerce/offers/public').then((r) => r.json()).catch(() => ({ data: [] })),
    ])
      .then(([popular, offers]) => setPaths(toPopularPaths(popular.data, offers.data)))
      .catch(() => {});
  }, [initial]);

  const scrollToCard = useCallback((index: number) => {
    const track = trackRef.current;
    const cards = track?.querySelectorAll<HTMLElement>('[data-popular-card]');
    if (!track || !cards?.length) return;
    const i = (index + cards.length) % cards.length;
    track.scrollTo({ left: cards[i].offsetLeft - track.offsetLeft, behavior: 'smooth' });
  }, []);

  // The active card follows the scroll position (arrows, swipe or autoplay)
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onScroll = () => {
      const cards = track.querySelectorAll<HTMLElement>('[data-popular-card]');
      let best = 0;
      cards.forEach((c, i) => {
        if (Math.abs(c.offsetLeft - track.offsetLeft - track.scrollLeft) < Math.abs(cards[best].offsetLeft - track.offsetLeft - track.scrollLeft)) best = i;
      });
      // At the right end the last card may not reach the left edge
      if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 4) best = cards.length - 1;
      setActive(best);
    };
    track.addEventListener('scroll', onScroll, { passive: true });
    return () => track.removeEventListener('scroll', onScroll);
  }, [paths.length]);

  // Autoplay while visible, not hovered, and motion is welcome
  useEffect(() => {
    if (paused || !inView || paths.length < 2) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => scrollToCard(active + 1), POPULAR_AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [active, paused, inView, paths.length, scrollToCard]);

  if (paths.length === 0) return null;

  return (
    <section
      ref={sectionRef}
      id="popular-paths"
      className="relative py-16 lg:py-20 bg-white overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
    >
      {/* Soft color glows */}
      <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#7C3AED]/10 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 right-0 w-[28rem] h-[28rem] rounded-full bg-[#00B341]/10 blur-3xl pointer-events-none" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider bg-gradient-to-r from-[#F97316] to-[#EC4899] text-white shadow-md">
              <Flame className="w-3.5 h-3.5" />
              {t_sections('popularBadge')}
            </span>
            <h2 className="mt-4 text-3xl lg:text-4xl font-black text-[#212529] leading-tight">
              {t_sections('popularTitlePrefix')}{' '}
              <span className="bg-gradient-to-r from-[#1B0CB3] via-[#7C3AED] to-[#EC4899] bg-clip-text text-transparent">
                {t_sections('popularHighlight')}
              </span>
            </h2>
            <p className="mt-3 text-[#6c757d] leading-relaxed">{t_sections('popularDesc')}</p>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/#paths" className="hidden sm:inline-flex items-center gap-1.5 text-sm font-bold text-[#1B0CB3] hover:gap-2.5 transition-all mr-2">
              {t_sections('popularAll')}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={() => scrollToCard(active - 1)}
              aria-label={t_sections('popularPrev')}
              className="w-11 h-11 rounded-full border border-gray-200 bg-white flex items-center justify-center text-[#0D0670] shadow-sm hover:bg-[#1B0CB3] hover:text-white hover:border-[#1B0CB3] transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => scrollToCard(active + 1)}
              aria-label={t_sections('popularNext')}
              className="w-11 h-11 rounded-full border border-gray-200 bg-white flex items-center justify-center text-[#0D0670] shadow-sm hover:bg-[#1B0CB3] hover:text-white hover:border-[#1B0CB3] transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Track: native scroll with snap, swipeable on touch screens */}
        <div
          ref={trackRef}
          className="flex gap-5 lg:gap-6 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-8 pt-2 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {paths.map((p) => (
            <PopularPathCard key={p.id} path={p} lang={language} />
          ))}
        </div>

        {/* Progress: one bar per path, the active one fills until the next slide */}
        <div className="flex items-center justify-center gap-2">
          {paths.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => scrollToCard(i)}
              aria-label={t_sections('popularRank', { rank: p.rank })}
              className={clsx('relative h-1.5 rounded-full overflow-hidden bg-gray-200 transition-all duration-300', i === active ? 'w-12' : 'w-6 hover:bg-gray-300')}
            >
              {i === active && (
                <motion.span
                  key={`${active}-${paused}-${inView}`}
                  className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#1B0CB3] to-[#7C3AED]"
                  initial={{ width: paused || !inView ? '100%' : '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: paused || !inView ? 0 : POPULAR_AUTOPLAY_MS / 1000, ease: 'linear' }}
                />
              )}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// CATEGORIES
// ═══════════════════════════════════════════════════════════════════════════

const FALLBACK_CATEGORY_COLORS = ['#1B0CB3', '#00B341', '#A09060', '#0D0670'];

function resolveCategoryIcon(name?: string): LucideIcon {
  return (name && (lucideIcons as Record<string, LucideIcon>)[name]) || BookOpen;
}

// Animated number that counts up once the element scrolls into view
function CountUp({ value, duration = 1.2 }: { value: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const controls = animate(0, value, {
      duration,
      ease: 'easeOut',
      onUpdate: (v) => setDisplay(Math.round(v)),
    });
    return () => controls.stop();
  }, [inView, value, duration]);

  return <span ref={ref}>{display}</span>;
}

function CategoryCard({
  cat, index, total, featured, lang,
}: { cat: any; index: number; total: number; featured: boolean; lang: string }) {
  const t_sections = useTranslations('sections');
  const color: string = cat.color || FALLBACK_CATEGORY_COLORS[index % FALLBACK_CATEGORY_COLORS.length];
  const Icon = resolveCategoryIcon(cat.icon);
  const count: number = cat.course_count || 0;
  const share = total > 0 ? Math.round((count / total) * 100) : 0;
  const description = getLocalText(cat.description, lang);

  // Spotlight that follows the cursor
  const mouseX = useMotionValue(-200);
  const mouseY = useMotionValue(-200);
  const spotlight = useMotionTemplate`radial-gradient(320px circle at ${mouseX}px ${mouseY}px, ${color}22, transparent 70%)`;

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.5, delay: Math.min(index * 0.07, 0.5), ease: 'easeOut' }}
      className={clsx(featured && 'sm:col-span-2 lg:row-span-2')}
    >
      <Link href={`/category/${cat.slug || cat.id}`} className="block h-full focus:outline-none group">
        <motion.div
          onMouseMove={handleMove}
          onMouseLeave={() => { mouseX.set(-200); mouseY.set(-200); }}
          whileHover={{ y: -6 }}
          transition={{ type: 'spring', stiffness: 300, damping: 22 }}
          className={clsx(
            'relative h-full overflow-hidden rounded-2xl p-[1.5px]',
            'shadow-[0_4px_20px_rgba(0,0,0,0.05)] hover:shadow-[0_20px_45px_-12px_rgba(13,6,112,0.25)]',
            'transition-shadow duration-300 group-focus-visible:ring-2 group-focus-visible:ring-[#1B0CB3]',
          )}
          style={{ background: `linear-gradient(135deg, ${color}55, #dee2e6 40%, #dee2e6 60%, ${color}33)` }}
        >
          {/* Gradient border revealed on hover */}
          <div
            className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
            style={{ background: `linear-gradient(135deg, ${color}, #00B341 50%, ${color})` }}
          />

          <div
            className={clsx(
              'relative h-full rounded-[15px] overflow-hidden flex flex-col',
              featured ? 'p-7 lg:p-8 text-white' : 'p-6 bg-white',
            )}
            style={featured ? { background: `linear-gradient(140deg, ${color} 0%, #0D0670 100%)` } : undefined}
          >
            {/* Cursor spotlight */}
            {!featured && (
              <motion.div className="pointer-events-none absolute inset-0" style={{ background: spotlight }} />
            )}

            {/* Watermark icon */}
            <Icon
              className={clsx(
                'pointer-events-none absolute transition-transform duration-700 ease-out group-hover:rotate-12 group-hover:scale-110',
                featured ? '-right-8 -bottom-8 w-56 h-56 text-white/[0.08]' : '-right-5 -bottom-5 w-28 h-28',
              )}
              style={featured ? undefined : { color: `${color}0d` }}
            />

            {featured && (
              <>
                <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-white/[0.06]" />
                <div className="absolute -left-10 bottom-10 w-40 h-40 rounded-full bg-[#00B341]/20 blur-2xl" />
              </>
            )}

            <div className="relative z-10 flex items-start justify-between gap-3 mb-5">
              <div
                className={clsx(
                  'rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6',
                  featured ? 'w-16 h-16 bg-white/15 backdrop-blur-sm ring-1 ring-white/25' : 'w-14 h-14',
                )}
                style={featured ? undefined : { background: `linear-gradient(135deg, ${color}26, ${color}0d)`, boxShadow: `inset 0 0 0 1px ${color}22` }}
              >
                <Icon className={featured ? 'w-8 h-8 text-white' : 'w-7 h-7'} style={featured ? undefined : { color }} />
              </div>

              {featured ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#00B341] text-white shadow-lg shadow-[#00B341]/30">
                  <Sparkles className="w-3.5 h-3.5" />
                  {t_sections('categoriesPopular')}
                </span>
              ) : (
                <span
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums"
                  style={{ color, backgroundColor: `${color}12` }}
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
              )}
            </div>

            <div className="relative z-10 flex-1">
              <h3
                className={clsx(
                  'font-bold leading-snug mb-2 transition-colors',
                  featured ? 'text-2xl lg:text-3xl text-white' : 'text-base text-[#212529] group-hover:text-[#1B0CB3]',
                )}
              >
                {getLocalText(cat.name, lang)}
              </h3>
              {description && (
                <p
                  className={clsx(
                    'leading-relaxed',
                    featured ? 'text-sm text-white/75 line-clamp-4 max-w-md' : 'text-xs text-[#6c757d] line-clamp-2',
                  )}
                >
                  {description}
                </p>
              )}
            </div>

            {/* Footer: count, share bar, CTA */}
            <div className="relative z-10 mt-6">
              <div className="flex items-end justify-between mb-2">
                <div className="flex items-baseline gap-1.5">
                  <span className={clsx('font-extrabold tabular-nums', featured ? 'text-4xl text-white' : 'text-2xl text-[#212529]')}>
                    <CountUp value={count} />
                  </span>
                  <span className={clsx('text-xs font-medium', featured ? 'text-white/70' : 'text-[#6c757d]')}>
                    {t_sections('coursesAvailable')}
                  </span>
                </div>
                <span className={clsx('text-[11px] font-semibold tabular-nums', featured ? 'text-white/60' : 'text-[#adb5bd]')}>
                  {share}% {t_sections('categoriesShare')}
                </span>
              </div>

              <div className={clsx('h-1.5 rounded-full overflow-hidden', featured ? 'bg-white/15' : 'bg-[#f1f3f5]')}>
                <motion.div
                  initial={{ width: 0 }}
                  whileInView={{ width: `${Math.max(share, 4)}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 1.1, delay: 0.2 + Math.min(index * 0.07, 0.5), ease: 'easeOut' }}
                  className="h-full rounded-full"
                  style={{ background: featured ? 'linear-gradient(90deg, #00B341, #ffffff)' : `linear-gradient(90deg, ${color}, ${color}99)` }}
                />
              </div>

              <div
                className={clsx(
                  'mt-5 inline-flex items-center gap-2 text-sm font-semibold',
                  featured
                    ? 'px-5 py-2.5 rounded-xl bg-white text-[#0D0670] shadow-lg group-hover:bg-[#00B341] group-hover:text-white transition-colors'
                    : 'text-[#1B0CB3]',
                )}
              >
                {t_sections('categoriesExplore')}
                <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1.5 rtl:rotate-180 rtl:group-hover:-translate-x-1.5" />
              </div>
            </div>
          </div>
        </motion.div>
      </Link>
    </motion.div>
  );
}

function CategoriesSection() {
  const t_sections = useTranslations('sections');
  const language = useAuthStore((s) => s.language);
  const initial = useLandingData().categories;
  const [categories, setCategories] = useState<any[]>(initial ?? []);
  const [loading, setLoading] = useState(!initial);

  useEffect(() => {
    if (initial) return; // already read on the server
    categoryApi.list()
      .then((res: any) => setCategories(res.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [initial]);

  // Most popular category first — it becomes the featured tile
  const sorted = [...categories].sort((a, b) => (b.course_count || 0) - (a.course_count || 0));
  const totalCourses = sorted.reduce((sum, c) => sum + (c.course_count || 0), 0);

  return (
    <section id="categories" className="relative py-20 lg:py-24 bg-[#f8f9fa] overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0 pointer-events-none">
        <div
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage: 'radial-gradient(#1B0CB3 0.8px, transparent 0.8px)',
            backgroundSize: '22px 22px',
            maskImage: 'radial-gradient(ellipse at top, black 20%, transparent 70%)',
            WebkitMaskImage: 'radial-gradient(ellipse at top, black 20%, transparent 70%)',
          }}
        />
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-[#1B0CB3]/[0.07] blur-3xl" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-[#00B341]/[0.08] blur-3xl" />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-14"
        >
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest text-[#1B0CB3] bg-white border border-[#1B0CB3]/15 shadow-sm mb-5">
            <span className="relative flex w-2 h-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-[#00B341] opacity-75 animate-ping" />
              <span className="relative inline-flex w-2 h-2 rounded-full bg-[#00B341]" />
            </span>
            {t_sections('categoriesBadge')}
          </span>
          <h2 className="text-3xl lg:text-5xl font-extrabold text-[#212529] tracking-tight mb-4">
            {t_sections('categoriesTitlePrefix')}{' '}
            <span className="relative inline-block">
              <span className="bg-gradient-to-r from-[#1B0CB3] via-[#00B341] to-[#A09060] bg-clip-text text-transparent">
                {t_sections('categoriesHighlight')}
              </span>
              <motion.svg
                viewBox="0 0 200 12"
                preserveAspectRatio="none"
                className="absolute left-0 -bottom-2 w-full h-3"
                aria-hidden
              >
                <motion.path
                  d="M2 9 Q 50 2, 100 7 T 198 5"
                  fill="none"
                  stroke="#00B341"
                  strokeWidth="3"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 1, delay: 0.4, ease: 'easeInOut' }}
                />
              </motion.svg>
            </span>
          </h2>
          <p className="text-[#6c757d] text-base lg:text-lg max-w-2xl mx-auto">
            {t_sections('categoriesDesc')}
          </p>

          {!loading && sorted.length > 0 && (
            <div className="mt-8 inline-flex items-center divide-x divide-[#dee2e6] rounded-2xl bg-white border border-[#dee2e6]/70 shadow-sm">
              <div className="px-6 py-3 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-[#1B0CB3] tabular-nums"><CountUp value={sorted.length} /></span>
                <span className="text-xs font-semibold uppercase tracking-wide text-[#6c757d]">{t_sections('categoriesStatCategories')}</span>
              </div>
              <div className="px-6 py-3 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-[#00B341] tabular-nums"><CountUp value={totalCourses} /></span>
                <span className="text-xs font-semibold uppercase tracking-wide text-[#6c757d]">{t_sections('categoriesStatCourses')}</span>
              </div>
            </div>
          )}
        </motion.div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className={clsx(
                  'rounded-2xl bg-white border border-[#dee2e6]/60 p-6 animate-pulse',
                  i === 0 ? 'sm:col-span-2 lg:row-span-2 min-h-[260px]' : 'min-h-[220px]',
                )}
              >
                <div className="w-14 h-14 rounded-2xl bg-gray-100 mb-5" />
                <div className="h-4 w-2/3 bg-gray-200 rounded mb-3" />
                <div className="h-3 w-full bg-gray-100 rounded mb-2" />
                <div className="h-3 w-1/2 bg-gray-100 rounded" />
              </div>
            ))}
          </div>
        ) : sorted.length === 0 ? (
          <div className="text-center py-12">
            <Layers className="w-12 h-12 text-[#dee2e6] mx-auto mb-4" />
            <p className="text-[#6c757d] text-sm">{t_sections('categoriesEmpty')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 auto-rows-fr gap-5">
            {sorted.map((cat, i) => (
              <CategoryCard
                key={cat.id}
                cat={cat}
                index={i}
                total={totalCourses}
                featured={i === 0 && sorted.length > 2}
                lang={language}
              />
            ))}
          </div>
        )}

        {!loading && sorted.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="mt-12 text-center"
          >
            <Link
              href="/catalog"
              className="group inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#1B0CB3] to-[#0D0670] shadow-[0_10px_30px_-10px_rgba(27,12,179,0.6)] hover:shadow-[0_14px_36px_-10px_rgba(27,12,179,0.75)] hover:-translate-y-0.5 transition-all"
            >
              {t_sections('categoriesSeeCatalog')}
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 rtl:rotate-180" />
            </Link>
          </motion.div>
        )}
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// COURSES
// ═══════════════════════════════════════════════════════════════════════════

function getLocalText(text: Record<string, string> | string | undefined, lang: string = 'fr'): string {
  if (!text) return '';
  if (typeof text === 'string') return text;
  return text[lang] || text.fr || text.en || Object.values(text)[0] || '';
}

const COURSE_LEVELS = ['beginner', 'intermediate', 'advanced', 'expert'] as const;
const NEW_COURSE_DAYS = 30;

function CourseCard({
  course, index, category, lang, onSignup,
}: { course: any; index: number; category?: any; lang: string; onSignup: () => void }) {
  const t_sections = useTranslations('sections');
  const t_levels = useTranslations('levels');
  const levelColor = LEVEL_COLORS[course.level] || '#1B0CB3';
  const accent: string = category?.color || levelColor;
  const title = getLocalText(course.title, lang);
  const description = getLocalText(course.description, lang);
  const href = `/catalog/${course.slug || course.id}`;
  const isNew = course.published_at
    && Date.now() - new Date(course.published_at).getTime() < NEW_COURSE_DAYS * 24 * 3600 * 1000;
  const price = !course.is_paid
    ? t_sections('coursesFree')
    : course.price
      ? formatPrice(Number(course.price), course.currency || 'XAF', lang)
      : t_sections('coursesPremium');

  // 3D tilt following the cursor
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rotateX = useSpring(useTransform(py, [0, 1], [6, -6]), { stiffness: 200, damping: 20 });
  const rotateY = useSpring(useTransform(px, [0, 1], [-6, 6]), { stiffness: 200, damping: 20 });
  const glareX = useTransform(px, (v) => `${v * 100}%`);
  const glareY = useTransform(py, (v) => `${v * 100}%`);
  const glare = useMotionTemplate`radial-gradient(400px circle at ${glareX} ${glareY}, rgba(255,255,255,0.18), transparent 60%)`;

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - rect.left) / rect.width);
    py.set((e.clientY - rect.top) / rect.height);
  };
  const handleLeave = () => { px.set(0.5); py.set(0.5); };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 30, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.45, delay: Math.min(index * 0.08, 0.4), ease: 'easeOut' }}
      style={{ perspective: 1000 }}
    >
      <motion.div
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        whileHover={{ y: -6 }}
        className={clsx(
          'group relative h-full flex flex-col rounded-2xl overflow-hidden bg-white border border-[#dee2e6]/70',
          'shadow-[0_4px_20px_rgba(0,0,0,0.05)] hover:shadow-[0_24px_50px_-16px_rgba(13,6,112,0.3)] transition-shadow duration-300',
        )}
      >
        {/* Accent bar that grows on hover */}
        <div
          className="absolute top-0 left-0 h-1 w-0 group-hover:w-full transition-all duration-500 z-20"
          style={{ background: `linear-gradient(90deg, ${accent}, #00B341)` }}
        />

        {/* Cover */}
        <Link href={href} className="relative block aspect-[16/9] overflow-hidden">
          {course.thumbnail_url ? (
            <Image
              src={course.thumbnail_url}
              alt={title}
              fill
              sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-110"
            />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{ background: `linear-gradient(135deg, ${accent} 0%, #0D0670 100%)` }}
            >
              <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/[0.08]" />
              <div className="absolute -left-6 -bottom-12 w-36 h-36 rounded-full bg-[#00B341]/20 blur-xl" />
              <BookOpen className="relative w-14 h-14 text-white/80 transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0D0670]/80 via-[#0D0670]/10 to-transparent" />
          <motion.div className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: glare }} />

          {/* Badges */}
          <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {isNew && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide bg-[#00B341] text-white shadow-lg shadow-[#00B341]/30">
                  <Sparkles className="w-3 h-3" />
                  {t_sections('coursesNew')}
                </span>
              )}
              {category && (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/95 text-[#212529] shadow-sm backdrop-blur-sm max-w-[180px] truncate">
                  {getLocalText(category.name, lang)}
                </span>
              )}
            </div>
            <span
              className={clsx(
                'shrink-0 px-2.5 py-1 rounded-full text-xs font-extrabold shadow-sm',
                course.is_paid ? 'bg-white text-[#0D0670]' : 'bg-[#00B341] text-white',
              )}
            >
              {price}
            </span>
          </div>

          {/* Level on the image bottom */}
          <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold text-white bg-black/30 backdrop-blur-sm">
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: levelColor, boxShadow: `0 0 0 2px ${levelColor}55` }} />
            {(COURSE_LEVELS as readonly string[]).includes(course.level) ? t_levels(course.level) : course.level}
          </div>

          {/* Play hint */}
          <div className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-white flex items-center justify-center shadow-lg opacity-0 translate-y-3 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
            <Play className="w-4 h-4 text-[#1B0CB3] fill-[#1B0CB3] ml-0.5" />
          </div>
        </Link>

        {/* Body */}
        <div className="flex-1 flex flex-col p-5">
          <Link href={href}>
            <h3 className="text-base font-bold text-[#212529] leading-snug line-clamp-2 mb-2 group-hover:text-[#1B0CB3] transition-colors">
              {title}
            </h3>
          </Link>
          {description && (
            <p className="text-xs text-[#6c757d] leading-relaxed line-clamp-2 mb-4">{description}</p>
          )}

          <div className="mt-auto grid grid-cols-3 gap-2 mb-5">
            {[
              { icon: Clock, value: course.estimated_hours ? `${course.estimated_hours}h` : '—' },
              { icon: Layers, value: `${course.module_count || 0}`, label: t_sections('coursesModules') },
              { icon: Users, value: (course.enrollment_count || 0).toLocaleString(lang), label: t_sections('coursesLearners') },
            ].map((m, i) => (
              <div key={i} className="flex flex-col items-center justify-center rounded-xl bg-[#f8f9fa] py-2 group-hover:bg-[#1B0CB3]/[0.04] transition-colors">
                <m.icon className="w-3.5 h-3.5 mb-1" style={{ color: accent }} />
                <span className="text-sm font-bold text-[#212529] tabular-nums leading-none">{m.value}</span>
                {m.label && <span className="text-[10px] text-[#adb5bd] mt-0.5">{m.label}</span>}
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <Link
              href={href}
              className="flex-1 py-2.5 rounded-xl text-xs font-semibold text-center text-[#495057] border border-[#dee2e6] hover:border-[#1B0CB3]/40 hover:text-[#1B0CB3] transition-colors"
            >
              {t_sections('coursesViewDetails')}
            </Link>
            <button
              onClick={onSignup}
              className="group/btn flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-[#1B0CB3] to-[#0D0670] shadow-[0_8px_20px_-8px_rgba(27,12,179,0.6)] hover:shadow-[0_10px_24px_-8px_rgba(27,12,179,0.8)] transition-shadow"
            >
              {t_sections('enrollCourse')}
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover/btn:translate-x-1 rtl:rotate-180" />
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function CoursesSection({ onSignup }: { onLogin: () => void; onSignup: () => void }) {
  const t_sections = useTranslations('sections');
  const t_levels = useTranslations('levels');
  const language = useAuthStore((s) => s.language);
  const initial = useLandingData();
  const [level, setLevel] = useState<string>('all');
  const [courses, setCourses] = useState<any[]>(initial.courses ?? []);
  const [categories, setCategories] = useState<Record<string, any>>(
    Object.fromEntries((initial.categories ?? []).map((c: any) => [c.id, c])),
  );
  const [loading, setLoading] = useState(!initial.courses);
  // The first list (all levels, French) comes from the server
  const serverList = useRef(!!initial.courses);

  useEffect(() => {
    if (initial.categories) return;
    categoryApi.list()
      .then((res: any) => setCategories(Object.fromEntries((res.data || []).map((c: any) => [c.id, c]))))
      .catch(() => {});
  }, [initial.categories]);

  useEffect(() => {
    if (serverList.current && level === 'all' && language === 'fr') {
      serverList.current = false;
      return;
    }
    serverList.current = false;
    let cancelled = false;
    setLoading(true);
    publicApi.courses({ limit: 6, lang: language, ...(level !== 'all' && { level }) })
      .then((res) => { if (!cancelled) setCourses(res.data || []); })
      .catch(() => { if (!cancelled) setCourses([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [level, language]);

  const filters = [
    { key: 'all', label: t_sections('coursesAllLevels'), color: '#1B0CB3' },
    ...COURSE_LEVELS.map((l) => ({ key: l, label: t_levels(l), color: LEVEL_COLORS[l] })),
  ];

  return (
    <section id="courses" className="relative py-20 lg:py-24 bg-white overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-20 -right-40 w-[28rem] h-[28rem] rounded-full bg-[#1B0CB3]/[0.05] blur-3xl" />
        <div className="absolute bottom-0 -left-40 w-[28rem] h-[28rem] rounded-full bg-[#A09060]/[0.07] blur-3xl" />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 mb-10"
        >
          <div>
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest text-[#00B341] bg-[#00B341]/[0.08] border border-[#00B341]/20 mb-5">
              <Sparkles className="w-3.5 h-3.5" />
              {t_sections('coursesBadge')}
            </span>
            <h2 className="text-3xl lg:text-5xl font-extrabold text-[#212529] tracking-tight mb-4">
              {t_sections('coursesTitlePrefix')}{' '}
              <span className="bg-gradient-to-r from-[#1B0CB3] via-[#00B341] to-[#A09060] bg-clip-text text-transparent">
                {t_sections('coursesHighlight')}
              </span>
            </h2>
            <p className="text-[#6c757d] text-base lg:text-lg max-w-2xl">
              {t_sections('expertDeveloped')}
            </p>
          </div>
          <Link
            href="/catalog"
            className="group hidden sm:inline-flex self-start lg:self-auto items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-[#1B0CB3] border border-[#1B0CB3]/20 hover:bg-[#1B0CB3] hover:text-white transition-colors"
          >
            {t_sections('seeAll')}
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 rtl:rotate-180" />
          </Link>
        </motion.div>

        {/* Level filters */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-8 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none]">
          {filters.map((f) => {
            const active = level === f.key;
            return (
              <button
                key={f.key}
                onClick={() => setLevel(f.key)}
                className={clsx(
                  'relative shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-colors',
                  active ? 'text-white' : 'text-[#495057] bg-[#f8f9fa] hover:bg-[#f1f3f5]',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="course-level-pill"
                    className="absolute inset-0 rounded-full shadow-md"
                    style={{ backgroundColor: f.color }}
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  />
                )}
                {f.key !== 'all' && (
                  <span className="relative w-2 h-2 rounded-full" style={{ backgroundColor: active ? '#fff' : f.color }} />
                )}
                <span className="relative">{f.label}</span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-2xl overflow-hidden bg-white border border-[#dee2e6]/60 animate-pulse">
                <div className="aspect-[16/9] bg-gray-100" />
                <div className="p-5 space-y-3">
                  <div className="h-4 bg-gray-200 rounded w-3/4" />
                  <div className="h-3 bg-gray-100 rounded w-full" />
                  <div className="grid grid-cols-3 gap-2">
                    <div className="h-12 bg-gray-100 rounded-xl" />
                    <div className="h-12 bg-gray-100 rounded-xl" />
                    <div className="h-12 bg-gray-100 rounded-xl" />
                  </div>
                  <div className="h-10 bg-gray-100 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : courses.length === 0 ? (
          <div className="text-center py-16 rounded-2xl border border-dashed border-[#dee2e6]">
            <BookOpen className="w-12 h-12 text-[#dee2e6] mx-auto mb-4" />
            <p className="text-[#6c757d] text-sm">
              {level === 'all' ? t_sections('noCourses') : t_sections('coursesNoneForLevel')}
            </p>
          </div>
        ) : (
          <motion.div layout className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <AnimatePresence>
              {courses.map((course, i) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  index={i}
                  category={categories[course.category_id]}
                  lang={language}
                  onSignup={onSignup}
                />
              ))}
            </AnimatePresence>
          </motion.div>
        )}

        <div className="sm:hidden mt-8 text-center">
          <Link href="/catalog" className="inline-flex items-center gap-2 text-sm font-semibold text-[#1B0CB3]">
            {t_sections('seeAll')} <ArrowRight className="w-4 h-4 rtl:rotate-180" />
          </Link>
        </div>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// CERTIFICATION PATHS
// ═══════════════════════════════════════════════════════════════════════════

const PATH_ACCENTS = ['#00B341', '#1B0CB3', '#A09060', '#0D0670'];
const PATH_HIDDEN_TAGS = ['certifiant'];
const PATH_MAX_SEGMENTS = 14;

function PathCard({ path, index, lang, onSignup }: { path: any; index: number; lang: string; onSignup: () => void }) {
  const t_sections = useTranslations('sections');
  const accent = PATH_ACCENTS[index % PATH_ACCENTS.length];
  const title = getLocalText(path.title, lang);
  const description = getLocalText(path.description, lang);
  const href = `/paths/${path.slug || path.id}`;
  const courseCount: number = path.course_count || 0;
  const hours = Math.round(parseFloat(path.estimated_hours) || 0);
  const tags: string[] = (path.tags || []).filter((t: string) => !PATH_HIDDEN_TAGS.includes(t)).slice(0, 3);
  const segments = Math.min(courseCount, PATH_MAX_SEGMENTS);

  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.55, delay: Math.min(index * 0.12, 0.5), ease: 'easeOut' }}
    >
      <motion.div
        whileHover={{ y: -8 }}
        transition={{ type: 'spring', stiffness: 300, damping: 22 }}
        className="group relative h-full flex flex-col rounded-3xl overflow-hidden bg-white shadow-[0_10px_40px_-12px_rgba(0,0,0,0.45)] hover:shadow-[0_30px_60px_-15px_rgba(0,0,0,0.6)] transition-shadow duration-300"
      >
        {/* Cover */}
        <Link href={href} className="relative block h-44 overflow-hidden">
          {path.thumbnail_url ? (
            <Image
              src={path.thumbnail_url}
              alt={title}
              fill
              sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-110"
            />
          ) : (
            <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${accent} 0%, #0D0670 100%)` }}>
              <div
                className="absolute inset-0 opacity-20"
                style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '16px 16px' }}
              />
              <GraduationCap className="absolute -right-6 -bottom-8 w-44 h-44 text-white/10 transition-transform duration-700 group-hover:-rotate-12 group-hover:scale-110" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />

          {/* Certificate ribbon */}
          <div className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wide bg-white/95 text-[#0D0670] shadow-lg">
            <Award className="w-3.5 h-3.5" style={{ color: accent }} />
            {t_sections('pathsCertificate')}
          </div>

          {/* Number */}
          <div className="absolute top-4 left-4 w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-md ring-1 ring-white/30 flex items-center justify-center text-white font-extrabold tabular-nums">
            {String(index + 1).padStart(2, '0')}
          </div>

          {tags.length > 0 && (
            <div className="absolute bottom-3 left-4 right-4 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span key={tag} className="px-2 py-0.5 rounded-md text-[11px] font-semibold text-white bg-white/15 backdrop-blur-sm">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </Link>

        {/* Body */}
        <div className="flex-1 flex flex-col p-6">
          <Link href={href}>
            <h3 className="text-lg font-bold text-[#212529] leading-snug mb-2 line-clamp-2 group-hover:text-[#1B0CB3] transition-colors">
              {title}
            </h3>
          </Link>
          {description && (
            <p className="text-sm text-[#6c757d] leading-relaxed line-clamp-3 mb-5">{description}</p>
          )}

          <div className="mt-auto flex items-center gap-5 mb-5">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${accent}15` }}>
                <BookOpen className="w-4 h-4" style={{ color: accent }} />
              </div>
              <div className="leading-tight">
                <div className="text-base font-extrabold text-[#212529] tabular-nums"><CountUp value={courseCount} /></div>
                <div className="text-[11px] text-[#adb5bd]">{t_sections('pathsCourses')}</div>
              </div>
            </div>
            {hours > 0 && (
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${accent}15` }}>
                  <Clock className="w-4 h-4" style={{ color: accent }} />
                </div>
                <div className="leading-tight">
                  <div className="text-base font-extrabold text-[#212529] tabular-nums"><CountUp value={hours} /></div>
                  <div className="text-[11px] text-[#adb5bd]">{t_sections('pathsHours')}</div>
                </div>
              </div>
            )}
          </div>

          {/* Journey: one segment per course, lighting up in sequence on hover */}
          {segments > 0 && (
            <div className="mb-6">
              <div className="flex items-center gap-1">
                {Array.from({ length: segments }).map((_, i) => (
                  <span
                    key={i}
                    className="h-2 flex-1 rounded-full bg-[#e9ecef] transition-colors duration-300"
                    style={{ transitionDelay: `${i * 45}ms` }}
                  >
                    <span
                      className="block h-full w-full rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                      style={{ backgroundColor: accent, transitionDelay: `${i * 45}ms` }}
                    />
                  </span>
                ))}
                <span
                  className="relative overflow-hidden ml-1 w-7 h-7 rounded-full flex items-center justify-center bg-[#e9ecef] text-[#adb5bd] group-hover:text-white transition-all duration-300 group-hover:scale-110"
                  style={{ transitionDelay: `${segments * 45}ms` }}
                >
                  <Trophy className="w-3.5 h-3.5 relative z-10" />
                  <span
                    className="absolute inset-0 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                    style={{ backgroundColor: accent, transitionDelay: `${segments * 45}ms` }}
                  />
                </span>
              </div>
              <div className="mt-2 text-[11px] font-medium text-[#adb5bd]">
                {t_sections('pathsJourney', { count: courseCount })}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <Link
              href={href}
              className="flex-1 py-3 rounded-xl text-sm font-semibold text-center text-[#495057] border border-[#dee2e6] hover:border-[#1B0CB3]/40 hover:text-[#1B0CB3] transition-colors"
            >
              {t_sections('pathsView')}
            </Link>
            <button
              onClick={onSignup}
              className="group/btn flex-1 inline-flex items-center justify-center gap-1.5 py-3 rounded-xl text-sm font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5"
              style={{ background: `linear-gradient(135deg, ${accent}, #0D0670)` }}
            >
              {t_sections('pathsStart')}
              <ArrowRight className="w-4 h-4 transition-transform group-hover/btn:translate-x-1 rtl:rotate-180" />
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function PathsSection({ onSignup }: { onSignup: () => void }) {
  const t_sections = useTranslations('sections');
  const language = useAuthStore((s) => s.language);
  const initial = useLandingData().paths;
  const [paths, setPaths] = useState<any[]>(initial ?? []);

  useEffect(() => {
    if (initial) return; // already read on the server
    fetch('/api/courses/paths/public')
      .then(r => r.json())
      .then(res => setPaths(res.data || []))
      .catch(() => {});
  }, [initial]);

  if (paths.length === 0) return null;

  const steps = [
    { icon: Route, title: t_sections('pathsStep1'), desc: t_sections('pathsStep1Desc') },
    { icon: BookOpen, title: t_sections('pathsStep2'), desc: t_sections('pathsStep2Desc') },
    { icon: ClipboardCheck, title: t_sections('pathsStep3'), desc: t_sections('pathsStep3Desc') },
    { icon: Award, title: t_sections('pathsStep4'), desc: t_sections('pathsStep4Desc') },
  ];

  return (
    <section id="paths" className="relative py-20 lg:py-28 overflow-hidden bg-[#0D0670]">
      {/* Background decoration */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-br from-[#1B0CB3] via-[#0D0670] to-[#070340]" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
            WebkitMaskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
          }}
        />
        <motion.div
          animate={{ scale: [1, 1.15, 1], opacity: [0.35, 0.55, 0.35] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-40 -right-20 w-[32rem] h-[32rem] rounded-full bg-[#00B341]/30 blur-3xl"
        />
        <motion.div
          animate={{ scale: [1, 1.2, 1], opacity: [0.25, 0.45, 0.25] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
          className="absolute -bottom-40 -left-20 w-[30rem] h-[30rem] rounded-full bg-[#A09060]/25 blur-3xl"
        />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-14"
        >
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest text-white bg-white/10 border border-white/20 backdrop-blur-sm mb-5">
            <GraduationCap className="w-4 h-4 text-[#00B341]" />
            {t_sections('pathsBadge')}
          </span>
          <h2 className="text-3xl lg:text-5xl font-extrabold text-white tracking-tight mb-4">
            {t_sections('pathsTitlePrefix')}{' '}
            <span className="bg-gradient-to-r from-[#00B341] via-[#7CE3A1] to-[#D9C98F] bg-clip-text text-transparent">
              {t_sections('pathsHighlight')}
            </span>
          </h2>
          <p className="text-white/70 text-base lg:text-lg max-w-2xl mx-auto">
            {t_sections('pathsDesc')}
          </p>
        </motion.div>

        {/* How it works */}
        <div className="relative mb-16">
          <div className="hidden lg:block absolute top-7 left-[12.5%] right-[12.5%] h-0.5 bg-white/10">
            <motion.div
              initial={{ scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 1.4, delay: 0.3, ease: 'easeInOut' }}
              className="h-full origin-left rtl:origin-right bg-gradient-to-r from-[#00B341] via-[#7CE3A1] to-[#D9C98F]"
            />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-4">
            {steps.map((step, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.3 + i * 0.25 }}
                className="relative flex flex-col items-center text-center group/step"
              >
                <div className="relative w-14 h-14 rounded-2xl flex items-center justify-center bg-white/10 ring-1 ring-white/20 backdrop-blur-md mb-3 transition-all duration-300 group-hover/step:bg-[#00B341] group-hover/step:ring-[#00B341] group-hover/step:scale-110">
                  <step.icon className="w-6 h-6 text-white" />
                  <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#00B341] text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-[#0D0670]">
                    {i + 1}
                  </span>
                </div>
                <div className="text-sm font-bold text-white">{step.title}</div>
                <div className="text-xs text-white/55 mt-0.5">{step.desc}</div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Path cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {paths.map((path: any, i: number) => (
            <PathCard key={path.id} path={path} index={i} lang={language} onSignup={onSignup} />
          ))}
        </div>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// ABOUT / CTA
// ═══════════════════════════════════════════════════════════════════════════

function AboutSection({ onLogin }: { onLogin: () => void }) {
  const t_about = useTranslations('about');

  const features = [
    { icon: GraduationCap, title: t_about('feature1'), desc: t_about('feature1Desc'), color: '#1B0CB3' },
    { icon: BadgeCheck, title: t_about('feature2'), desc: t_about('feature2Desc'), color: '#00B341' },
    { icon: Clock, title: t_about('feature3'), desc: t_about('feature3Desc'), color: '#A09060' },
    { icon: Globe, title: t_about('feature4'), desc: t_about('feature4Desc'), color: '#0D0670' },
  ];

  return (
    <section id="about" className="relative py-20 lg:py-28 bg-white overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[60rem] h-px bg-gradient-to-r from-transparent via-[#dee2e6] to-transparent" />
        <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#00B341]/[0.07] blur-3xl" />
        <div className="absolute -bottom-24 right-0 w-96 h-96 rounded-full bg-[#1B0CB3]/[0.06] blur-3xl" />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
        {/* Text */}
        <motion.div
          initial={{ opacity: 0, x: -30 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest text-[#1B0CB3] bg-[#1B0CB3]/[0.06] border border-[#1B0CB3]/15 mb-6">
            <Sparkles className="w-3.5 h-3.5 text-[#00B341]" />
            {t_about('badge')}
          </span>
          <h2 className="text-3xl lg:text-[2.75rem] font-extrabold text-[#212529] tracking-tight leading-tight mb-5">
            {t_about('title')}
          </h2>
          <div className="h-1.5 w-24 rounded-full bg-gradient-to-r from-[#1B0CB3] via-[#00B341] to-[#A09060] mb-6" />
          <p className="text-[#6c757d] text-base lg:text-lg leading-relaxed mb-8 max-w-xl">
            {t_about('description')}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={onLogin}
              className="group inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-white bg-[#00B341] hover:bg-[#009930] shadow-[0_10px_30px_-10px_rgba(0,179,65,0.7)] hover:-translate-y-0.5 transition-all"
            >
              {t_about('startNow')}
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 rtl:rotate-180" />
            </button>
            <a
              href="https://topnet-solutions.com"
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-[#1B0CB3] border border-[#1B0CB3]/20 hover:bg-[#1B0CB3]/5 transition-colors"
            >
              {t_about('visitWebsite')}
              <ExternalLink className="w-4 h-4 opacity-60 group-hover:opacity-100 transition-opacity" />
            </a>
          </div>
        </motion.div>

        {/* Logo + features */}
        <div className="relative">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="relative mb-4 rounded-3xl bg-white border border-[#dee2e6]/70 shadow-[0_20px_50px_-20px_rgba(13,6,112,0.25)] p-6 flex items-center justify-center"
          >
            <div className="absolute inset-x-6 top-0 h-1 rounded-b-full bg-gradient-to-r from-[#1B0CB3] via-[#00B341] to-[#A09060]" />
            <Image src="/logo-topnet.jpg" alt="Topnet Solutions" width={240} height={240} className="w-[200px] h-auto object-contain" />
          </motion.div>

          <div className="grid grid-cols-2 gap-4">
            {features.map((f, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.15 + i * 0.1 }}
                whileHover={{ y: -4 }}
                className="group rounded-2xl bg-[#f8f9fa] hover:bg-white border border-transparent hover:border-[#dee2e6] p-5 hover:shadow-[0_16px_40px_-16px_rgba(13,6,112,0.25)] transition-all duration-300"
              >
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center mb-3 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
                  style={{ backgroundColor: `${f.color}14` }}
                >
                  <f.icon className="w-5 h-5" style={{ color: f.color }} />
                </div>
                <div className="text-sm font-bold text-[#212529] mb-1">{f.title}</div>
                <div className="text-xs text-[#6c757d] leading-relaxed">{f.desc}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// FOOTER
// ═══════════════════════════════════════════════════════════════════════════

function FooterColumn({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  return (
    <div>
      <h4 className="text-xs font-bold uppercase tracking-widest text-[#212529] mb-5">{title}</h4>
      <ul className="space-y-3">
        {links.map((link) => (
          <li key={link.href + link.label}>
            <Link
              href={link.href}
              className="group inline-flex items-center gap-2 text-sm text-[#6c757d] hover:text-[#1B0CB3] transition-colors"
            >
              <span className="h-px w-0 bg-[#00B341] transition-all duration-300 group-hover:w-3" />
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Footer() {
  const t_footer = useTranslations('footer');
  const router = useRouter();
  const { language, setLanguage } = useAuthStore();
  const initial = useLandingData().categories;
  const topFive = (list: any[]) => [...list].sort((a, b) => (b.course_count || 0) - (a.course_count || 0)).slice(0, 5);
  const [categories, setCategories] = useState<any[]>(initial ? topFive(initial) : []);
  const [certNumber, setCertNumber] = useState('');

  useEffect(() => {
    if (initial) return; // already read on the server
    categoryApi.list()
      .then((res: any) => setCategories(topFive(res.data || [])))
      .catch(() => {});
  }, [initial]);

  const verify = (e: React.FormEvent) => {
    e.preventDefault();
    const value = certNumber.trim();
    if (value) router.push(`/verify/${encodeURIComponent(value)}`);
  };

  const columns = [
    {
      title: t_footer('training'),
      links: [
        { label: t_footer('catalog'), href: '/catalog' },
        { label: t_footer('paths'), href: '/#paths' },
        { label: t_footer('skillsTests'), href: '/skills' },
        { label: t_footer('shop'), href: '/shop' },
      ],
    },
    {
      title: t_footer('categoriesTitle'),
      links: categories.map((c) => ({ label: getLocalText(c.name, language), href: `/category/${c.slug || c.id}` })),
    },
    {
      title: t_footer('myAccount'),
      links: [
        { label: t_footer('dashboard'), href: '/dashboard' },
        { label: t_footer('myCertificates'), href: '/certificates' },
        { label: t_footer('login'), href: '/login' },
        { label: t_footer('signup'), href: '/register' },
      ],
    },
  ].filter((col) => col.links.length > 0);

  return (
    <footer className="relative bg-[#f8f9fa] overflow-hidden">
      <div className="h-1 bg-gradient-to-r from-[#1B0CB3] via-[#00B341] to-[#A09060]" />
      <div className="absolute -bottom-40 -right-40 w-[30rem] h-[30rem] rounded-full bg-[#1B0CB3]/[0.04] blur-3xl pointer-events-none" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-10">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-12 gap-10">
          {/* Brand + certificate check */}
          <div className="col-span-2 md:col-span-3 lg:col-span-4">
            <div className="flex items-center gap-3 mb-4">
              <Image src="/logo-topnet.jpg" alt="Topnet Solutions" width={140} height={140} className="w-[140px] h-auto object-contain" />
              <span className="text-base font-bold text-[#00B341]">Academy</span>
            </div>
            <p className="text-sm leading-relaxed text-[#6c757d] mb-6 max-w-sm">
              {t_footer('brandTagline')}
            </p>

            <form onSubmit={verify} className="rounded-2xl bg-white border border-[#dee2e6]/70 p-4 shadow-sm max-w-sm">
              <div className="flex items-center gap-2 mb-1">
                <ShieldCheck className="w-4 h-4 text-[#00B341]" />
                <span className="text-sm font-bold text-[#212529]">{t_footer('verifyTitle')}</span>
              </div>
              <p className="text-xs text-[#6c757d] mb-3">{t_footer('verifyHint')}</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={certNumber}
                  onChange={(e) => setCertNumber(e.target.value)}
                  placeholder={t_footer('verifyPlaceholder')}
                  aria-label={t_footer('verifyPlaceholder')}
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-xl text-sm bg-[#f8f9fa] border border-[#dee2e6] text-[#212529] placeholder:text-[#adb5bd] focus:outline-none focus:ring-2 focus:ring-[#1B0CB3]/20 focus:border-[#1B0CB3] transition-all"
                />
                <button
                  type="submit"
                  disabled={!certNumber.trim()}
                  className="shrink-0 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#1B0CB3] hover:bg-[#0D0670] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {t_footer('verifyButton')}
                </button>
              </div>
            </form>
          </div>

          {/* Link columns */}
          {columns.map((col) => (
            <div key={col.title} className="lg:col-span-2 lg:col-start-auto">
              <FooterColumn title={col.title} links={col.links} />
            </div>
          ))}

          {/* Topnet Solutions */}
          <div className="lg:col-span-2">
            <h4 className="text-xs font-bold uppercase tracking-widest text-[#212529] mb-5">Topnet Solutions</h4>
            <a
              href="https://topnet-solutions.com"
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-2 text-sm text-[#6c757d] hover:text-[#1B0CB3] transition-colors"
            >
              topnet-solutions.com
              <ExternalLink className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" />
            </a>
            <div className="mt-6 flex flex-wrap gap-1.5">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => setLanguage(lang.code)}
                  title={lang.label}
                  className={clsx(
                    'px-2.5 py-1 rounded-lg text-xs font-bold transition-colors',
                    language === lang.code
                      ? 'bg-[#1B0CB3] text-white'
                      : 'bg-white border border-[#dee2e6] text-[#6c757d] hover:border-[#1B0CB3]/40 hover:text-[#1B0CB3]',
                  )}
                >
                  {lang.short}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="relative border-t border-[#dee2e6]/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6c757d]">
          <p>
            &copy; {new Date().getFullYear()} {t_footer('copyright')}
            <span className="mx-2">·</span>
            <Link href="/confidentialite" className="hover:text-[#1B0CB3] transition-colors">
              {t_footer('privacy')}
            </Link>
          </p>
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="group inline-flex items-center gap-2 font-semibold text-[#495057] hover:text-[#1B0CB3] transition-colors"
          >
            {t_footer('backToTop')}
            <span className="w-8 h-8 rounded-full bg-white border border-[#dee2e6] flex items-center justify-center group-hover:bg-[#1B0CB3] group-hover:border-[#1B0CB3] transition-colors">
              <ArrowUp className="w-4 h-4 group-hover:text-white transition-transform group-hover:-translate-y-0.5" />
            </span>
          </button>
        </div>
      </div>
    </footer>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// LOGIN MODAL
// ═══════════════════════════════════════════════════════════════════════════

function LoginModal({ open, onClose, initialMode }: { open: boolean; onClose: () => void; initialMode?: 'login' | 'register' }) {
  const t_login = useTranslations('login');
  const router = useRouter();
  const searchParams = useSearchParams();
  const setAuth = useAuthStore((s) => s.setAuth);

  // Modes: 'login' | 'register' | 'forgot' | 'reset'
  const resetToken = searchParams.get('reset');
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'reset'>(resetToken ? 'reset' : (initialMode || 'login'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Auto-open modal if reset token in URL
  useEffect(() => {
    if (resetToken) setMode('reset');
  }, [resetToken]);

  // Sync initialMode when modal opens
  useEffect(() => {
    if (open && initialMode && !resetToken) {
      setMode(initialMode);
      setError(null);
      setSuccess(null);
    }
  }, [open, initialMode, resetToken]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/learning/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        credentials: 'include',
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || t_login('invalidCredentials'));
        setLoading(false);
        return;
      }

      setAuth(data.user, data.token);
      document.cookie = `topnet-token=${data.token}; path=/; max-age=${60 * 60 * 24}; samesite=lax`;
      toast.success(t_login('welcome', { name: data.user.firstName }));
      const redirect = searchParams.get('redirect') || '/dashboard';
      router.replace(redirect);
    } catch {
      toast.error(t_login('networkError'));
      setError(t_login('networkError'));
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/learning/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, email, password }),
        credentials: 'include',
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 409) {
          setError(t_login('emailExists'));
        } else {
          setError(data.error || t_login('registerError'));
        }
        setLoading(false);
        return;
      }

      setAuth(data.user, data.token);
      document.cookie = `topnet-token=${data.token}; path=/; max-age=${60 * 60 * 24}; samesite=lax`;
      toast.success(t_login('registerSuccess'));
      const redirect = searchParams.get('redirect') || '/dashboard';
      router.replace(redirect);
    } catch {
      toast.error(t_login('networkError'));
      setError(t_login('networkError'));
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      await fetch('/api/learning/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      setSuccess(t_login('resetEmailSent'));
    } catch {
      setError(t_login('networkError'));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const res = await fetch('/api/learning/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t_login('resetFailed'));
      } else {
        setSuccess(t_login('resetSuccess'));
        setTimeout(() => { setMode('login'); setSuccess(null); }, 2000);
      }
    } catch {
      setError(t_login('networkError'));
    } finally {
      setLoading(false);
    }
  };

  const inputClass = "w-full pl-11 pr-4 py-3 rounded-lg text-sm bg-white border border-[#ced4da] text-[#212529] placeholder:text-[#adb5bd] focus:outline-none focus:ring-2 focus:ring-[rgba(27,12,179,0.25)] focus:border-[#1B0CB3] transition-all";

  const isOpen = open || mode === 'reset';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
        >
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={mode !== 'reset' ? onClose : undefined} />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.25 }}
            className="relative w-full max-w-md bg-white rounded-2xl shadow-[0_1rem_3rem_rgba(0,0,0,0.15)] overflow-hidden"
          >
            {/* Modal top accent */}
            <div className="h-1 bg-gradient-to-r from-[#1B0CB3] via-[#00B341] to-[#A09060]" />

            <button
              onClick={() => { if (mode === 'forgot') { setMode('login'); setError(null); setSuccess(null); } else onClose(); }}
              className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-[#f8f9fa] transition-colors z-10"
            >
              <X className="w-4 h-4 text-[#6c757d]" />
            </button>

            <div className="p-8">
              <div className="flex items-center gap-3 mb-6">
                <Image src="/logo-topnet.jpg" alt="Topnet Solutions" width={140} height={140} className="w-[140px] h-auto object-contain" />
                <div>
                  <h2 className="text-lg font-bold text-[#212529]">
                    {mode === 'register' ? t_login('registerTitle') : mode === 'forgot' ? t_login('forgotTitle') : mode === 'reset' ? t_login('resetTitle') : t_login('title')}
                  </h2>
                  <p className="text-xs text-[#6c757d]">
                    {mode === 'register' ? t_login('registerSubtitle') : mode === 'forgot' ? t_login('forgotSubtitle') : mode === 'reset' ? t_login('resetSubtitle') : t_login('subtitle')}
                  </p>
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2 p-3 mb-5 rounded-lg bg-[#dc3545]/5 border border-[#dc3545]/20">
                  <AlertTriangle className="w-4 h-4 text-[#dc3545] shrink-0" />
                  <p className="text-sm text-[#dc3545]">{error}</p>
                </div>
              )}

              {success && (
                <div className="flex items-center gap-2 p-3 mb-5 rounded-lg bg-[#00B341]/5 border border-[#00B341]/20">
                  <Mail className="w-4 h-4 text-[#00B341] shrink-0" />
                  <p className="text-sm text-[#00B341]">{success}</p>
                </div>
              )}

              {/* LOGIN FORM */}
              {mode === 'login' && (
                <>
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label htmlFor="modal-email" className="block text-sm font-medium text-[#495057] mb-1.5">{t_login('email')}</label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#adb5bd]" />
                        <input id="modal-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t_login('emailPlaceholder')} required className={inputClass} />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="modal-password" className="block text-sm font-medium text-[#495057] mb-1.5">{t_login('password')}</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#adb5bd]" />
                        <input id="modal-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required className={inputClass} />
                      </div>
                    </div>
                    <button type="submit" disabled={loading} className="w-full py-3 rounded-lg text-sm font-semibold bg-[#1B0CB3] text-white hover:bg-[#0D0670] disabled:opacity-60 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2">
                      {loading ? <><Loader2 className="w-4 h-4 animate-spin" />{t_login('submitting')}</> : <>{t_login('submit')}<ArrowRight className="w-4 h-4" /></>}
                    </button>
                  </form>
                  <button onClick={() => { setMode('forgot'); setError(null); setSuccess(null); }} className="mt-3 w-full text-center text-xs text-[#1B0CB3] font-semibold hover:underline">
                    {t_login('forgotPassword')}
                  </button>
                  <div className="mt-4 pt-4 border-t border-[#dee2e6]/60 text-center">
                    <span className="text-xs text-[#6c757d]">{t_login('noAccount')} </span>
                    <button onClick={() => { setMode('register'); setError(null); setSuccess(null); }} className="text-xs text-[#1B0CB3] font-semibold hover:underline">
                      {t_login('signup')}
                    </button>
                  </div>
                </>
              )}

              {/* REGISTER FORM */}
              {mode === 'register' && (
                <>
                  <form onSubmit={handleRegister} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-firstName" className="block text-sm font-medium text-[#495057] mb-1.5">{t_login('firstName')}</label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#adb5bd]" />
                          <input id="reg-firstName" type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder={t_login('firstNamePlaceholder')} required className={inputClass} />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="reg-lastName" className="block text-sm font-medium text-[#495057] mb-1.5">{t_login('lastName')}</label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#adb5bd]" />
                          <input id="reg-lastName" type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder={t_login('lastNamePlaceholder')} required className={inputClass} />
                        </div>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="reg-email" className="block text-sm font-medium text-[#495057] mb-1.5">{t_login('email')}</label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#adb5bd]" />
                        <input id="reg-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t_login('emailPlaceholder')} required className={inputClass} />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="reg-password" className="block text-sm font-medium text-[#495057] mb-1.5">{t_login('password')}</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#adb5bd]" />
                        <input id="reg-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t_login('newPasswordPlaceholder')} required minLength={8} className={inputClass} />
                      </div>
                    </div>
                    <button type="submit" disabled={loading} className="w-full py-3 rounded-lg text-sm font-semibold bg-[#1B0CB3] text-white hover:bg-[#0D0670] disabled:opacity-60 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2">
                      {loading ? <><Loader2 className="w-4 h-4 animate-spin" />{t_login('registering')}</> : <>{t_login('registerSubmit')}<ArrowRight className="w-4 h-4" /></>}
                    </button>
                  </form>
                  <div className="mt-4 pt-4 border-t border-[#dee2e6]/60 text-center">
                    <span className="text-xs text-[#6c757d]">{t_login('hasAccount')} </span>
                    <button onClick={() => { setMode('login'); setError(null); setSuccess(null); }} className="text-xs text-[#1B0CB3] font-semibold hover:underline">
                      {t_login('signinLink')}
                    </button>
                  </div>
                </>
              )}

              {/* FORGOT PASSWORD FORM */}
              {mode === 'forgot' && !success && (
                <form onSubmit={handleForgot} className="space-y-4">
                  <div>
                    <label htmlFor="forgot-email" className="block text-sm font-medium text-[#495057] mb-1.5">{t_login('email')}</label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#adb5bd]" />
                      <input id="forgot-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t_login('emailPlaceholder')} required className={inputClass} />
                    </div>
                  </div>
                  <button type="submit" disabled={loading} className="w-full py-3 rounded-lg text-sm font-semibold bg-[#1B0CB3] text-white hover:bg-[#0D0670] disabled:opacity-60 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2">
                    {loading ? <><Loader2 className="w-4 h-4 animate-spin" /></> : <>{t_login('sendResetLink')}<ArrowRight className="w-4 h-4" /></>}
                  </button>
                  <button type="button" onClick={() => { setMode('login'); setError(null); }} className="w-full text-center text-xs text-[#6c757d] hover:underline">
                    {t_login('backToLogin')}
                  </button>
                </form>
              )}

              {/* RESET PASSWORD FORM */}
              {mode === 'reset' && !success && (
                <form onSubmit={handleReset} className="space-y-4">
                  <div>
                    <label htmlFor="new-password" className="block text-sm font-medium text-[#495057] mb-1.5">{t_login('newPassword')}</label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#adb5bd]" />
                      <input id="new-password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={t_login('newPasswordPlaceholder')} required minLength={8} className={inputClass} />
                    </div>
                  </div>
                  <button type="submit" disabled={loading} className="w-full py-3 rounded-lg text-sm font-semibold bg-[#1B0CB3] text-white hover:bg-[#0D0670] disabled:opacity-60 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2">
                    {loading ? <><Loader2 className="w-4 h-4 animate-spin" /></> : <>{t_login('resetPassword')}<ArrowRight className="w-4 h-4" /></>}
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════════════════════════════════════

function LandingPage() {
  const router = useRouter();
  const openLogin = useCallback(() => { router.push('/login'); }, [router]);
  const openSignup = useCallback(() => { router.push('/register'); }, [router]);

  return (
    <div className="min-h-screen bg-[#f0f0f5]">
      <Navbar onLogin={openLogin} onSignup={openSignup} />
      <HeroSlider onLogin={openLogin} onSignup={openSignup} />
      <SearchSection />
      <StatsBar onSignup={openSignup} />
      <PopularPathsSection />
      <CategoriesSection />
      <CoursesSection onLogin={openLogin} onSignup={openSignup} />
      <PathsSection onSignup={openSignup} />
      <AboutSection onLogin={openLogin} />
      <Footer />
    </div>
  );
}

export default function LandingPageWrapper() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f0f0f5]">
          <Loader2 className="w-8 h-8 animate-spin text-[#1B0CB3]" />
        </div>
      }
    >
      <LandingPage />
    </Suspense>
  );
}
