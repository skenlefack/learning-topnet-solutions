'use client';
// ============================================================================
// Topnet Solutions Academy — Orientation advisor (end of a skill test)
// A guided conversation: diagnosis of the result, three questions (goal, time,
// format), then a training plan built by the API from real courses and offers.
// The conversation is a plain list of messages, so an AI chat can later append
// its own answers to the same thread.
// ============================================================================
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import {
  GraduationCap, Sparkles, Clock, CheckCircle2, AlertTriangle, TrendingUp, Award,
  ShoppingCart, PlayCircle, RotateCcw, ArrowRight, Loader2, Target, BookOpen,
} from 'lucide-react';
import { skillsApi, learningApi, type SkillAdvice, type AdvisorPlanCourse, type AdvisorCourseStatus } from '@/lib/api';
import { useCartStore } from '@/lib/cart';

// ---------------------------------------------------------------------------
// Wording
// ---------------------------------------------------------------------------

type Goal = 'job' | 'cert' | 'grow' | 'switch';
type Mode = 'complete' | 'targeted';

const GOALS: { key: Goal; label: string }[] = [
  { key: 'job', label: 'Décrocher un emploi' },
  { key: 'cert', label: 'Obtenir une certification' },
  { key: 'grow', label: 'Progresser dans mon poste' },
  { key: 'switch', label: 'Me reconvertir' },
];

const PACES: { hours: number; label: string }[] = [
  { hours: 3, label: '2 à 3 h par semaine' },
  { hours: 5, label: 'Environ 5 h par semaine' },
  { hours: 10, label: '10 h ou plus par semaine' },
];

const STATUS: Record<AdvisorCourseStatus, { label: string; className: string }> = {
  priority: { label: 'Priorité', className: 'bg-red-50 text-red-700 border-red-200' },
  certprep: { label: 'Préparation à l’examen', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  reinforce: { label: 'À renforcer', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  foundation: { label: 'Les bases', className: 'bg-sky-50 text-sky-700 border-sky-200' },
  next: { label: 'Pour aller plus loin', className: 'bg-gray-50 text-gray-600 border-gray-200' },
  mastered: { label: 'Déjà acquis', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  capstone: { label: 'Projet final et certificat', className: 'bg-violet-50 text-violet-700 border-violet-200' },
};

function fr(t: Record<string, string> | undefined | null): string {
  return (t && (t.fr || t.en || Object.values(t)[0])) || '';
}

function money(amount: number, currency = 'XAF'): string {
  return `${amount.toLocaleString('fr-FR')} ${currency === 'XAF' ? 'FCFA' : currency}`;
}

function duration(hours: number, perWeek: number): string {
  const weeks = Math.max(1, Math.ceil(hours / perWeek));
  if (weeks <= 8) return `${weeks} semaine${weeks > 1 ? 's' : ''}`;
  const months = Math.round(weeks / 4.3);
  return `${months} mois`;
}

function list(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

function diagnosis(a: SkillAdvice): string {
  const strong = a.domains.filter((d) => d.status === 'strong').slice(-3).reverse().map((d) => d.label.toLowerCase());
  const weak = a.domains.filter((d) => d.status === 'weak').slice(0, 3).map((d) => d.label.toLowerCase());
  const level = a.score.level ? ` : niveau ${a.score.level}` : '';
  const head = `Vous obtenez ${a.score.pct} %${level}.`;
  if (a.track.kind === 'cert' && a.score.readiness != null) {
    const ready = a.score.readiness >= 80
      ? 'vous êtes proche du niveau attendu le jour de l’examen'
      : 'il reste du chemin avant de vous présenter à l’examen officiel';
    return `${head} Votre indice de préparation est de ${a.score.readiness} %, ${ready}.${weak.length ? ` Les domaines à travailler en priorité : ${list(weak)}.` : ''}`;
  }
  if (a.profile === 'beginner') {
    return `${head} C’est un vrai point de départ : les bases sont à construire${weak.length ? `, notamment en ${list(weak)}` : ''}. Bonne nouvelle, notre parcours est conçu exactement pour cela, pas à pas.`;
  }
  if (a.profile === 'intermediate') {
    return `${head} Vous avez des acquis${strong.length ? ` solides en ${list(strong)}` : ''}.${weak.length ? ` Quelques domaines freinent encore votre progression : ${list(weak)}.` : ''}`;
  }
  return `${head} Très beau résultat${strong.length ? `, vous êtes à l’aise en ${list(strong)}` : ''}.${weak.length ? ` Pour viser l’excellence, il vous reste ${list(weak)}.` : ' Il vous reste à le prouver par une certification.'}`;
}

function goalReply(goal: Goal, a: SkillAdvice): string {
  const cert = a.track.kind === 'cert';
  switch (goal) {
    case 'job':
      return 'Excellent objectif. Les recruteurs regardent surtout ce que vous savez faire : le parcours se termine par un projet réaliste et un certificat vérifiable, à présenter en entretien.';
    case 'cert':
      return cert
        ? 'Parfait. Le cours de préparation suit le programme officiel de l’examen, domaine par domaine, avec des examens blancs pour vous entraîner.'
        : 'Parfait. Le parcours complet se termine par un projet, une soutenance et un examen qui délivrent le certificat Topnet Solutions, vérifiable en ligne.';
    case 'grow':
      return 'Bonne idée : en ciblant vos points faibles, vous gagnez vite en efficacité au quotidien, sans réapprendre ce que vous maîtrisez déjà.';
    default:
      return 'Une reconversion se prépare pas à pas : le parcours part des bases et vous accompagne jusqu’à un projet complet, idéal pour un premier portfolio.';
  }
}

function suggestedMode(goal: Goal, a: SkillAdvice): Mode {
  if (goal === 'switch' || goal === 'job' || a.profile === 'beginner') return 'complete';
  return 'targeted';
}

// ---------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------

function CourseRow({ c }: { c: AdvisorPlanCourse }) {
  const s = STATUS[c.status];
  return (
    <li className={clsx('flex items-start gap-3 py-2.5', c.status === 'mastered' && 'opacity-60')}>
      <BookOpen className="w-4 h-4 mt-0.5 text-[#1B0CB3] shrink-0" />
      <div className="flex-1 min-w-0">
        <Link href={`/courses/${c.id}`} className="text-sm font-medium text-gray-900 dark:text-white hover:text-[#1B0CB3] line-clamp-2">
          {fr(c.title)}
        </Link>
        <div className="flex flex-wrap items-center gap-1.5 mt-1">
          <span className={clsx('px-2 py-0.5 rounded-full border text-[11px] font-medium', s.className)}>{s.label}</span>
          {c.score != null && c.status !== 'certprep' && (
            <span className="text-[11px] text-gray-500">votre score : {c.score} %</span>
          )}
          {c.owned && <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[11px]">Déjà inscrit</span>}
        </div>
      </div>
      <div className="text-right shrink-0">
        <p className="text-xs text-gray-500 flex items-center gap-1 justify-end"><Clock className="w-3 h-3" />{c.estimatedHours ?? '-'} h</p>
        <p className="text-xs font-semibold text-gray-800 dark:text-gray-200 mt-0.5">
          {!c.isPaid ? 'Gratuit' : c.price ? money(c.price, c.currency) : 'Dans l’offre'}
        </p>
      </div>
    </li>
  );
}

interface PlanProps {
  advice: SkillAdvice;
  mode: Mode;
  perWeek: number;
  token: string;
}

function PlanCard({ advice, mode, perWeek, token }: PlanProps) {
  const router = useRouter();
  const addToCart = useCartStore((s) => s.add);
  const [busy, setBusy] = useState<string | null>(null);

  const targetedIds = new Set(advice.targetedCourseIds);
  const courses = mode === 'complete' ? advice.courses : advice.courses.filter((c) => targetedIds.has(c.id));
  const hours = mode === 'complete' ? advice.hours.complete : advice.hours.targeted;
  const offer = mode === 'complete' ? advice.offers.complete : advice.offers.targeted;
  const unit = mode === 'targeted' ? advice.targetedUnit : null;

  const startFree = async () => {
    if (!advice.freeCourse) return;
    setBusy('free');
    try {
      await learningApi.enroll(token, advice.freeCourse.id);
      toast.success('Inscription réussie, bonne formation !');
    } catch {
      // Already enrolled: the course page opens all the same
    }
    router.push(`/courses/${advice.freeCourse.id}`);
  };

  const buyUnits = async () => {
    if (!unit) return;
    setBusy('cart');
    for (const id of unit.courseIds) {
      const error = await addToCart(token, id);
      if (error && error !== 'ALREADY_OWNED') toast.error('Un cours n’a pas pu être ajouté au panier.');
    }
    router.push('/cart');
  };

  return (
    <div className="mt-2 rounded-2xl border border-[#1B0CB3]/15 bg-white dark:bg-gray-900 overflow-hidden shadow-sm">
      <div className="px-4 py-3 bg-gradient-to-r from-[#1B0CB3] to-[#0D0670] text-white">
        <p className="text-xs uppercase tracking-wide text-white/70">Votre plan personnalisé</p>
        <p className="font-semibold">
          {mode === 'complete'
            ? (advice.path ? fr(advice.path.title) : `Parcours ${fr(advice.track.shortName)}`)
            : 'Combler vos points faibles'}
        </p>
      </div>

      <div className="px-4 pt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-gray-50 dark:bg-gray-800 py-2">
          <p className="text-lg font-bold text-gray-900 dark:text-white">{courses.length}</p>
          <p className="text-[11px] text-gray-500">cours</p>
        </div>
        <div className="rounded-lg bg-gray-50 dark:bg-gray-800 py-2">
          <p className="text-lg font-bold text-gray-900 dark:text-white">{hours} h</p>
          <p className="text-[11px] text-gray-500">de formation</p>
        </div>
        <div className="rounded-lg bg-gray-50 dark:bg-gray-800 py-2">
          <p className="text-lg font-bold text-gray-900 dark:text-white">{duration(hours, perWeek)}</p>
          <p className="text-[11px] text-gray-500">à votre rythme</p>
        </div>
      </div>

      <ul className="px-4 divide-y divide-gray-100 dark:divide-gray-800 max-h-80 overflow-y-auto">
        {courses.map((c) => <CourseRow key={c.id} c={c} />)}
      </ul>

      <div className="px-4 py-4 border-t border-gray-100 dark:border-gray-800 space-y-3">
        {offer && (
          <div className="rounded-xl border-2 border-[#00B341]/40 bg-[#00B341]/5 p-3">
            {mode === 'targeted' && offer.code === advice.offers.complete?.code && advice.targetedUnit && (
              <p className="mb-2 text-xs font-semibold text-[#009930]">
                Bon plan : le parcours complet coûte moins cher que ces cours achetés séparément
                ({money(advice.targetedUnit.total, advice.targetedUnit.currency)}).
              </p>
            )}
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-white">{fr(offer.name)}</p>
                {fr(offer.tagline) && <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">{fr(offer.tagline)}</p>}
              </div>
              <div className="text-right shrink-0">
                <p className="text-lg font-bold text-[#009930]">{money(offer.price, offer.currency)}</p>
                {offer.savings > 0 && (
                  <p className="text-[11px] text-gray-500">
                    <span className="line-through">{money(offer.unitTotal, offer.currency)}</span> à l’unité
                  </p>
                )}
              </div>
            </div>
            {offer.savings > 0 && (
              <p className="mt-2 text-xs font-medium text-[#009930]">
                Vous économisez {money(offer.savings, offer.currency)}
                {offer.includesCapstone ? ', et le projet final avec la certification est inclus.' : '.'}
              </p>
            )}
            <Link
              href={`/shop/${offer.code}`}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#00B341] hover:bg-[#009930] text-white text-sm font-semibold transition-colors"
            >
              Je choisis cette formation <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {!offer && unit && unit.total > 0 && (
          <button
            onClick={buyUnits}
            disabled={busy !== null}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#00B341] hover:bg-[#009930] text-white text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {busy === 'cart' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingCart className="w-4 h-4" />}
            Ajouter {unit.courseIds.length > 1 ? `ces ${unit.courseIds.length} cours` : 'ce cours'} au panier : {money(unit.total, unit.currency)}
          </button>
        )}

        {advice.freeCourse && (
          <button
            onClick={startFree}
            disabled={busy !== null}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-[#1B0CB3] text-[#1B0CB3] hover:bg-[#1B0CB3]/5 text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {busy === 'free' ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlayCircle className="w-4 h-4" />}
            Commencer gratuitement : {fr(advice.freeCourse.title).split(':')[0]}
          </button>
        )}

        {!offer && !(unit && unit.total > 0) && !advice.freeCourse && (
          <Link href="/catalog" className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#1B0CB3] text-white text-sm font-semibold">
            Voir le catalogue <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Conversation
// ---------------------------------------------------------------------------

interface Message {
  id: number;
  from: 'advisor' | 'user';
  content: ReactNode;
  wide?: boolean; // a card (the plan) rather than a speech bubble
}

/** What the advisor says: a bubble, or a wide card */
type Line = ReactNode | { wide: ReactNode };

interface Choice {
  key: string;
  label: string;
  hint?: string;
  onPick: () => void;
}

const TYPING_MS = 700;

export default function OrientationAdvisor({ attemptId, token }: { attemptId: string; token: string }) {
  const [advice, setAdvice] = useState<SkillAdvice | null>(null);
  const [failed, setFailed] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState(false);
  const [choices, setChoices] = useState<Choice[]>([]);
  const answers = useRef<{ goal?: Goal; perWeek?: number; mode?: Mode }>({});
  const nextId = useRef(0);
  const started = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    skillsApi.advice(token, attemptId)
      .then((res) => setAdvice(res.data))
      .catch(() => setFailed(true));
  }, [token, attemptId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, typing, choices]);

  const push = (message: Omit<Message, 'id'>) =>
    setMessages((m) => [...m, { ...message, id: nextId.current++ }]);

  /** The advisor "types" each line in turn, then offers the next choices */
  const say = async (lines: Line[], next: Choice[] = []) => {
    setChoices([]);
    for (const line of lines) {
      setTyping(true);
      await new Promise((r) => setTimeout(r, TYPING_MS));
      setTyping(false);
      const wide = typeof line === 'object' && line !== null && 'wide' in (line as object);
      push({ from: 'advisor', content: wide ? (line as { wide: ReactNode }).wide : (line as ReactNode), wide });
    }
    setChoices(next);
  };

  const answer = (label: string) => {
    setChoices([]);
    push({ from: 'user', content: label });
  };

  // --- Steps: goal → pace → format → plan --------------------------------

  const askGoal = (a: SkillAdvice) => say(
    ['Pour vous orienter au mieux : quel est votre objectif principal ?'],
    GOALS.map((g) => ({
      key: g.key,
      label: g.label,
      onPick: () => {
        answer(g.label);
        answers.current.goal = g.key;
        void say([goalReply(g.key, a)]).then(() => askPace(a));
      },
    })),
  );

  const askPace = (a: SkillAdvice, thenPlan = false) => say(
    ['Combien de temps pouvez-vous consacrer à votre formation chaque semaine ?'],
    PACES.map((p) => ({
      key: String(p.hours),
      label: p.label,
      onPick: () => {
        answer(p.label);
        answers.current.perWeek = p.hours;
        void (thenPlan ? showPlan(a) : askMode(a));
      },
    })),
  );

  const askMode = (a: SkillAdvice) => {
    // Nothing to target (all mastered, or nothing measured): straight to the complete path
    if (a.targetedCourseIds.length === 0) {
      answers.current.mode = 'complete';
      return showPlan(a);
    }
    const suggested = suggestedMode(answers.current.goal ?? 'grow', a);
    const pick = (mode: Mode, label: string) => () => {
      answer(label);
      answers.current.mode = mode;
      void showPlan(a);
    };
    return say(
      ['Dernière question : comment préférez-vous avancer ?'],
      [
        { key: 'complete', label: 'Le parcours complet certifiant', hint: suggested === 'complete' ? 'Conseillé' : undefined, onPick: pick('complete', 'Le parcours complet certifiant') },
        { key: 'targeted', label: 'Seulement mes points faibles', hint: suggested === 'targeted' ? 'Conseillé' : undefined, onPick: pick('targeted', 'Seulement mes points faibles') },
      ],
    );
  };

  const showPlan = (a: SkillAdvice) => {
    const { goal = 'grow', perWeek = 5, mode = 'complete' } = answers.current;
    const hours = mode === 'complete' ? a.hours.complete : a.hours.targeted;
    const closing = goal === 'switch' || a.profile === 'beginner'
      ? 'Le plus important, c’est de commencer : le premier cours est gratuit, lancez-vous dès aujourd’hui.'
      : goal === 'cert'
        ? 'Avec une préparation régulière, vous mettez toutes les chances de votre côté le jour de l’examen.'
        : 'Chaque semaine compte : en vous y mettant maintenant, vous verrez vite la différence dans votre travail.';
    const other: Mode = mode === 'complete' ? 'targeted' : 'complete';
    const canSwitch = other === 'targeted' ? a.targetedCourseIds.length > 0 : a.courses.length > 0;

    return say([
      <>
        Voici ce que je vous propose : <strong>{hours} heures</strong> de formation, soit environ{' '}
        <strong>{duration(hours, perWeek)}</strong> à raison de {perWeek} h par semaine.
      </>,
      { wide: <PlanCard advice={a} mode={mode} perWeek={perWeek} token={token} /> },
      closing,
    ], [
      ...(canSwitch ? [{
        key: 'other',
        label: other === 'complete' ? 'Voir le parcours complet' : 'Voir seulement mes points faibles',
        onPick: () => {
          answer(other === 'complete' ? 'Montrez-moi le parcours complet' : 'Montrez-moi seulement mes points faibles');
          answers.current.mode = other;
          void showPlan(a);
        },
      }] : []),
      {
        key: 'pace',
        label: 'Changer mon rythme',
        onPick: () => {
          answer('Je voudrais changer mon rythme');
          void askPace(a, true);
        },
      },
      {
        key: 'restart',
        label: 'Recommencer',
        onPick: () => {
          answer('Recommencer');
          answers.current = {};
          void askGoal(a);
        },
      },
    ]);
  };

  // Opening: greeting and diagnosis, once the plan is loaded
  useEffect(() => {
    if (!advice || started.current) return;
    started.current = true;
    const weak = advice.domains.filter((d) => d.status === 'weak');
    const strong = advice.domains.filter((d) => d.status === 'strong');
    const shown = [...strong.slice(-2).reverse(), ...weak.slice(0, 3)];
    void say([
      <>
        Bonjour{advice.firstName ? ` ${advice.firstName}` : ''} ! Je suis votre conseiller d’orientation Topnet.
        J’ai analysé vos réponses au test <strong>{fr(advice.track.shortName) || fr(advice.track.name)}</strong>.
      </>,
      diagnosis(advice),
      ...(shown.length > 0 ? [
        <div key="domains" className="space-y-2 min-w-[240px]">
          {shown.map((d) => (
            <div key={d.code}>
              <div className="flex justify-between gap-3 text-xs mb-0.5">
                <span className="flex items-center gap-1">
                  {d.status === 'strong'
                    ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    : <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />}
                  {d.label}
                </span>
                <span className="font-semibold">{d.pct} %</span>
              </div>
              <div className="h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                <div className={clsx('h-full rounded-full', d.status === 'strong' ? 'bg-emerald-500' : 'bg-red-500')} style={{ width: `${d.pct}%` }} />
              </div>
            </div>
          ))}
        </div>,
      ] : []),
    ]).then(() => askGoal(advice));
    // The steps only read refs and the loaded advice: the opening runs once
  }, [advice]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) return null;

  return (
    <section className="mt-8 rounded-2xl border border-[#1B0CB3]/15 bg-gradient-to-b from-[#1B0CB3]/[0.04] to-transparent p-4 sm:p-6">
      <header className="flex items-center gap-3 mb-4">
        <div className="relative">
          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#1B0CB3] to-[#00B341] flex items-center justify-center shadow-md">
            <GraduationCap className="w-6 h-6 text-white" />
          </div>
          <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#00B341] border-2 border-white" />
        </div>
        <div>
          <h3 className="font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
            Votre conseiller d’orientation <Sparkles className="w-4 h-4 text-[#A09060]" />
          </h3>
          <p className="text-xs text-gray-500">Un plan de formation sur mesure, d’après votre résultat</p>
        </div>
      </header>

      {!advice ? (
        <div className="flex items-center gap-2 text-sm text-gray-500 py-6 justify-center">
          <Loader2 className="w-4 h-4 animate-spin" /> Analyse de votre résultat…
        </div>
      ) : (
        <div role="log" aria-live="polite" className="space-y-3">
          <AnimatePresence initial={false}>
            {messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className={clsx('flex', m.from === 'user' ? 'justify-end' : 'justify-start')}
              >
                <div
                  className={clsx(
                    'max-w-[92%] sm:max-w-[85%] text-sm leading-relaxed',
                    m.from === 'user'
                      ? 'px-4 py-2 rounded-2xl rounded-br-sm bg-[#1B0CB3] text-white'
                      : m.wide
                        ? 'w-full max-w-full'
                        : 'px-4 py-2.5 rounded-2xl rounded-bl-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 border border-gray-100 dark:border-gray-700 shadow-sm',
                  )}
                >
                  {m.content}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {typing && (
            <div className="flex justify-start" aria-label="Le conseiller écrit">
              <div className="px-4 py-3 rounded-2xl rounded-bl-sm bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 flex gap-1">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="w-1.5 h-1.5 rounded-full bg-gray-400"
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }}
                  />
                ))}
              </div>
            </div>
          )}

          {choices.length > 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-wrap justify-end gap-2 pt-1">
              {choices.map((c) => (
                <button
                  key={c.key}
                  onClick={c.onPick}
                  className="group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#1B0CB3]/30 bg-white dark:bg-gray-900 text-[#1B0CB3] dark:text-blue-300 text-sm font-medium hover:bg-[#1B0CB3] hover:text-white hover:border-[#1B0CB3] transition-colors"
                >
                  {c.key === 'restart' ? <RotateCcw className="w-3.5 h-3.5" />
                    : c.key === 'pace' ? <Clock className="w-3.5 h-3.5" />
                      : c.key === 'other' ? <Target className="w-3.5 h-3.5" />
                        : c.key === 'cert' ? <Award className="w-3.5 h-3.5" />
                          : c.key === 'grow' ? <TrendingUp className="w-3.5 h-3.5" /> : null}
                  {c.label}
                  {c.hint && (
                    <span className="ml-1 px-1.5 py-0.5 rounded-full bg-[#00B341] text-white text-[10px] font-semibold group-hover:bg-white group-hover:text-[#009930]">
                      {c.hint}
                    </span>
                  )}
                </button>
              ))}
            </motion.div>
          )}
          <div ref={endRef} />
        </div>
      )}
    </section>
  );
}
