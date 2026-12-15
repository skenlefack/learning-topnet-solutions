'use client';
// ============================================================================
// Topnet Solutions Academy — Search assistant (right column of /search)
// A guided conversation that narrows the results: goal, current level and
// weekly time, then the best course or path among the results found. It
// drives the page filters (level) and points to the level test when the
// learner does not know their level.
// ============================================================================
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import clsx from 'clsx';
import { Compass, Sparkles, RotateCcw, ArrowRight, Route, BookOpen, ClipboardCheck } from 'lucide-react';
import type { SearchResult, SearchCourseHit, SearchPathHit } from '@/lib/api';

type Goal = 'job' | 'cert' | 'skill' | 'discover';
type Level = 'beginner' | 'some' | 'confirmed' | 'unknown';

const GOALS: { key: Goal; label: string }[] = [
  { key: 'job', label: 'Trouver un emploi' },
  { key: 'cert', label: 'Obtenir une certification' },
  { key: 'skill', label: 'Me perfectionner sur un sujet' },
  { key: 'discover', label: 'Découvrir un domaine' },
];

const LEVELS: { key: Level; label: string }[] = [
  { key: 'beginner', label: 'Je débute' },
  { key: 'some', label: 'J’ai des bases' },
  { key: 'confirmed', label: 'Je suis confirmé' },
  { key: 'unknown', label: 'Je ne sais pas' },
];

const PACES = [
  { hours: 3, label: '2 à 3 h par semaine' },
  { hours: 5, label: 'Environ 5 h' },
  { hours: 10, label: '10 h ou plus' },
];

/** Course levels that suit each answer */
export const LEVEL_FILTER: Record<Level, string[]> = {
  beginner: ['beginner'],
  some: ['beginner', 'intermediate'],
  confirmed: ['intermediate', 'advanced', 'expert'],
  unknown: [],
};

function fr(t: Record<string, string> | undefined | null): string {
  return (t && (t.fr || t.en || Object.values(t)[0])) || '';
}

function money(amount: number, currency = 'XAF'): string {
  return `${amount.toLocaleString('fr-FR')} ${currency === 'XAF' ? 'FCFA' : currency}`;
}

function weeks(hours: number, perWeek: number): string {
  const w = Math.max(1, Math.ceil(hours / perWeek));
  return w <= 8 ? `${w} semaine${w > 1 ? 's' : ''}` : `${Math.round(w / 4.3)} mois`;
}

interface Message { id: number; from: 'assistant' | 'user'; content: ReactNode; wide?: boolean }
interface Choice { key: string; label: string; onPick: () => void }
type Line = ReactNode | { wide: ReactNode };

interface Props {
  result: SearchResult | null;
  query: string;
  onLevels: (levels: string[]) => void;
  onTopic: (q: string) => void;
}

function CourseCardMini({ c, perWeek }: { c: SearchCourseHit; perWeek: number }) {
  return (
    <Link href={`/catalog/${c.slug}`} className="block rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-3 hover:shadow-md transition-shadow">
      <p className="text-[11px] uppercase tracking-wide text-[#1B0CB3] font-semibold flex items-center gap-1"><BookOpen className="w-3 h-3" /> Cours conseillé</p>
      <p className="text-sm font-semibold text-gray-900 dark:text-white mt-1 line-clamp-2">{fr(c.title)}</p>
      <p className="text-xs text-gray-500 mt-1">
        {c.estimatedHours ?? '-'} h, soit {weeks(c.estimatedHours ?? 1, perWeek)} à votre rythme ·{' '}
        <strong className="text-gray-800 dark:text-gray-200">{!c.isPaid ? 'Gratuit' : c.price ? money(c.price, c.currency) : 'Dans une offre'}</strong>
      </p>
      <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#00B341]">Voir le cours <ArrowRight className="w-3 h-3" /></span>
    </Link>
  );
}

function PathCardMini({ p, perWeek }: { p: SearchPathHit; perWeek: number }) {
  return (
    <Link href={`/paths/${p.slug}`} className="block rounded-xl border-2 border-[#00B341]/40 bg-[#00B341]/5 p-3 hover:shadow-md transition-shadow">
      <p className="text-[11px] uppercase tracking-wide text-[#009930] font-semibold flex items-center gap-1"><Route className="w-3 h-3" /> Parcours conseillé</p>
      <p className="text-sm font-semibold text-gray-900 dark:text-white mt-1">{fr(p.title)}</p>
      <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
        {p.courseCount} cours · {p.estimatedHours ?? '-'} h, soit environ {weeks(p.estimatedHours ?? 1, perWeek)} · certificat à la clé
      </p>
      {p.offer && (
        <p className="text-sm font-bold text-[#009930] mt-1">{money(p.offer.price, p.offer.currency)} <span className="text-xs font-normal text-gray-500">le parcours complet</span></p>
      )}
      <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#009930]">Découvrir le parcours <ArrowRight className="w-3 h-3" /></span>
    </Link>
  );
}

export default function SearchAssistant({ result, query, onLevels, onTopic }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState(false);
  const [choices, setChoices] = useState<Choice[]>([]);
  const answers = useRef<{ goal?: Goal; level?: Level; perWeek?: number }>({});
  const nextId = useRef(0);
  const run = useRef(0); // a new search restarts the conversation
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, typing, choices]);

  const say = async (lines: Line[], next: Choice[] = []) => {
    const mine = run.current;
    setChoices([]);
    for (const line of lines) {
      setTyping(true);
      await new Promise((r) => setTimeout(r, 600));
      if (mine !== run.current) return; // the search changed meanwhile
      setTyping(false);
      const wide = typeof line === 'object' && line !== null && 'wide' in (line as object);
      setMessages((m) => [...m, { id: nextId.current++, from: 'assistant', content: wide ? (line as { wide: ReactNode }).wide : (line as ReactNode), wide }]);
    }
    setChoices(next);
  };

  const answer = (label: string) => {
    setChoices([]);
    setMessages((m) => [...m, { id: nextId.current++, from: 'user', content: label }]);
  };

  // --- Steps ---------------------------------------------------------------

  const recommend = (r: SearchResult) => {
    const { goal = 'skill', level = 'some', perWeek = 5 } = answers.current;
    const allowed = LEVEL_FILTER[level];
    const fitting = r.courses.filter((c) => !allowed.length || allowed.includes(c.level));
    const course = (level === 'beginner' ? fitting.find((c) => !c.isPaid) : null) ?? fitting[0] ?? r.courses[0];
    const path = r.paths[0];
    const test = r.tests.find((t) => t.kind === 'track') ?? r.tests[0];
    const wantsPath = (goal === 'job' || goal === 'cert') && !!path;

    const lines: Line[] = [];
    if (wantsPath) {
      lines.push(goal === 'job'
        ? 'Pour décrocher un emploi, un parcours complet vaut mieux que des cours isolés : il couvre tout le métier et se termine par un projet et un certificat que vous pourrez montrer aux recruteurs.'
        : 'Pour une certification, je vous conseille le parcours complet : il se termine par un examen qui délivre un certificat vérifiable en ligne.');
      lines.push({ wide: <PathCardMini p={path} perWeek={perWeek} /> });
      if (course) lines.push('Et pour commencer dès aujourd’hui, voici le cours qui correspond le mieux à votre recherche :', { wide: <CourseCardMini c={course} perWeek={perWeek} /> });
    } else if (course) {
      lines.push(level === 'beginner'
        ? 'Voici le meilleur point de départ pour vous, à votre niveau :'
        : 'Voici le cours qui correspond le mieux à votre recherche et à votre niveau :');
      lines.push({ wide: <CourseCardMini c={course} perWeek={perWeek} /> });
      if (path && goal !== 'discover') lines.push('Si vous voulez aller plus loin, il fait partie de ce parcours certifiant :', { wide: <PathCardMini p={path} perWeek={perWeek} /> });
    } else {
      lines.push('Je n’ai pas trouvé de cours qui corresponde exactement. Essayez un mot plus général, ou parcourez le catalogue.');
    }
    if (level === 'unknown' && test) {
      lines.push({
        wide: (
          <Link href={`/skills/${test.code}`} className="block rounded-xl border border-[#1B0CB3]/30 bg-[#1B0CB3]/5 p-3 hover:shadow-md transition-shadow">
            <p className="text-[11px] uppercase tracking-wide text-[#1B0CB3] font-semibold flex items-center gap-1"><ClipboardCheck className="w-3 h-3" /> Test de niveau gratuit</p>
            <p className="text-sm font-semibold text-gray-900 dark:text-white mt-1">{fr(test.shortName) || fr(test.name)}</p>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">40 questions en version express : vous saurez exactement par quel cours commencer.</p>
          </Link>
        ),
      });
    }
    void say(lines, [
      { key: 'restart', label: 'Recommencer', onPick: () => { answer('Recommencer'); answers.current = {}; onLevels([]); void askGoal(r); } },
    ]);
  };

  const askPace = (r: SearchResult) => say(
    ['Combien de temps pouvez-vous consacrer à votre formation chaque semaine ?'],
    PACES.map((p) => ({
      key: String(p.hours),
      label: p.label,
      onPick: () => { answer(p.label); answers.current.perWeek = p.hours; recommend(r); },
    })),
  );

  const askLevel = (r: SearchResult) => say(
    [`Et sur ce sujet, où en êtes-vous ?`],
    LEVELS.map((l) => ({
      key: l.key,
      label: l.label,
      onPick: () => {
        answer(l.label);
        answers.current.level = l.key;
        const levels = LEVEL_FILTER[l.key];
        onLevels(levels);
        const shown = levels.length ? r.courses.filter((c) => levels.includes(c.level)).length : r.courses.length;
        void say([
          l.key === 'unknown'
            ? 'Pas de souci : je vous proposerai un test de niveau gratuit pour le savoir en quelques minutes.'
            : `C’est noté : j’ai filtré la liste sur les cours adaptés à votre niveau (${shown} cours).`,
        ]).then(() => askPace(r));
      },
    })),
  );

  const askGoal = (r: SearchResult) => say(
    ['Pour vous orienter, quel est votre objectif ?'],
    GOALS.map((g) => ({
      key: g.key,
      label: g.label,
      onPick: () => { answer(g.label); answers.current.goal = g.key; void askLevel(r); },
    })),
  );

  // Each new search starts a new conversation
  useEffect(() => {
    run.current++;
    setMessages([]);
    setChoices([]);
    setTyping(false);
    answers.current = {};
    if (!result) return;
    if (!query.trim()) {
      void say(
        ['Bonjour ! Je suis votre assistant d’orientation. Quel domaine vous intéresse ?'],
        result.facets.categories.slice(0, 8).map((c) => ({
          key: c.slug,
          label: c.name,
          onPick: () => { answer(c.name); onTopic(c.name); },
        })),
      );
      return;
    }
    const n = result.courses.length;
    void say([
      n === 0
        ? <>Je n’ai trouvé aucun cours pour « <strong>{query}</strong> ». Essayez un autre mot, par exemple un logiciel ou un métier.</>
        : <>J’ai trouvé <strong>{n} cours</strong>{result.paths.length ? <> et <strong>{result.paths.length} parcours</strong></> : null} pour « <strong>{query}</strong> ». Répondez à trois questions et je vous indique le meilleur choix pour vous.</>,
    ]).then(() => { if (n > 0) void askGoal(result); });
    // The conversation restarts only when the search itself changes
  }, [result, query]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <aside className="rounded-2xl border border-[#1B0CB3]/15 bg-white dark:bg-gray-800 shadow-sm overflow-hidden">
      <header className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-[#1B0CB3] to-[#0D0670] text-white">
        <div className="relative">
          <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center"><Compass className="w-5 h-5" /></div>
          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#00B341] border-2 border-[#0D0670]" />
        </div>
        <div>
          <p className="text-sm font-semibold flex items-center gap-1">Assistant d’orientation <Sparkles className="w-3.5 h-3.5 text-[#E8D9A0]" /></p>
          <p className="text-[11px] text-white/70">Je vous aide à choisir le bon cours ou parcours</p>
        </div>
      </header>

      <div role="log" aria-live="polite" className="p-3 space-y-2.5 max-h-[70vh] overflow-y-auto bg-gradient-to-b from-[#1B0CB3]/[0.03] to-transparent">
        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
              className={clsx('flex', m.from === 'user' ? 'justify-end' : 'justify-start')}>
              <div className={clsx('text-sm leading-relaxed',
                m.from === 'user' ? 'max-w-[85%] px-3 py-2 rounded-2xl rounded-br-sm bg-[#1B0CB3] text-white'
                  : m.wide ? 'w-full'
                    : 'max-w-[92%] px-3 py-2 rounded-2xl rounded-bl-sm bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-700 text-gray-800 dark:text-gray-100 shadow-sm')}>
                {m.content}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {typing && (
          <div className="flex" aria-label="L’assistant écrit">
            <div className="px-3 py-2.5 rounded-2xl rounded-bl-sm bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-700 flex gap-1">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="w-1.5 h-1.5 rounded-full bg-gray-400"
                  animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }} />
              ))}
            </div>
          </div>
        )}

        {choices.length > 0 && (
          <div className="flex flex-wrap justify-end gap-1.5 pt-1">
            {choices.map((c) => (
              <button key={c.key} onClick={c.onPick}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#1B0CB3]/30 bg-white dark:bg-gray-900 text-[#1B0CB3] dark:text-blue-300 text-xs font-medium hover:bg-[#1B0CB3] hover:text-white transition-colors">
                {c.key === 'restart' && <RotateCcw className="w-3 h-3" />}
                {c.label}
              </button>
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>
    </aside>
  );
}
