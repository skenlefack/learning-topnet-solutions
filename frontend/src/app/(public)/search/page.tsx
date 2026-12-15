'use client';
// ============================================================================
// Topnet Solutions Academy — Search results (public)
// Search box, filters (category, level, price, sort), matching paths and
// courses, and the orientation assistant in the right column.
// ============================================================================
import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import clsx from 'clsx';
import {
  Search, Clock, BookOpen, Route, ArrowRight, X, Loader2, ClipboardCheck, SlidersHorizontal, Layers, PlayCircle,
} from 'lucide-react';
import { searchApi, type SearchResult, type SearchCourseHit } from '@/lib/api';
import SearchAssistant from './_components/SearchAssistant';

const LEVEL_LABELS: Record<string, string> = {
  beginner: 'Débutant', intermediate: 'Intermédiaire', advanced: 'Avancé', expert: 'Expert',
};
const LEVEL_COLORS: Record<string, string> = {
  beginner: '#1B0CB3', intermediate: '#009930', advanced: '#00B341', expert: '#0D0670',
};
const SUGGESTIONS = ['Excel', 'Cybersécurité', 'Python', 'Réseaux', 'Marketing digital', 'IA générative', 'Power BI', 'Réparation smartphone'];

type Price = 'all' | 'free' | 'paid';
type Sort = 'relevance' | 'short' | 'cheap';

function fr(t: Record<string, string> | undefined | null): string {
  return (t && (t.fr || t.en || Object.values(t)[0])) || '';
}

function money(amount: number, currency = 'XAF'): string {
  return `${amount.toLocaleString('fr-FR')} ${currency === 'XAF' ? 'FCFA' : currency}`;
}

/** Highlights the query words in a text, accents ignored */
function Highlight({ text, query }: { text: string; query: string }) {
  const words = query.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
  if (!words.length) return <>{text}</>;
  const plain = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // NFD keeps one combining mark per accented letter: map positions back to the original text
  const map: number[] = [];
  let i = 0;
  for (const ch of text) {
    const n = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').length || 1;
    for (let k = 0; k < n; k++) map.push(i);
    i += ch.length;
  }
  const marks: Array<[number, number]> = [];
  for (const w of words) {
    let from = 0;
    let at: number;
    while ((at = plain.indexOf(w, from)) >= 0) {
      marks.push([map[at] ?? at, (map[at + w.length - 1] ?? at + w.length - 1) + 1]);
      from = at + w.length;
    }
  }
  if (!marks.length) return <>{text}</>;
  marks.sort((a, b) => a[0] - b[0]);
  const out: React.ReactNode[] = [];
  let pos = 0;
  marks.forEach(([s, e], k) => {
    if (s < pos) return;
    out.push(text.slice(pos, s), <mark key={k} className="bg-[#E8D9A0]/60 text-inherit rounded px-0.5">{text.slice(s, e)}</mark>);
    pos = e;
  });
  out.push(text.slice(pos));
  return <>{out}</>;
}

function CourseResult({ c, query }: { c: SearchCourseHit; query: string }) {
  const color = LEVEL_COLORS[c.level] || '#1B0CB3';
  return (
    <Link href={`/catalog/${c.slug}`} className="group flex flex-col sm:flex-row gap-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200/70 dark:border-gray-700 p-3 hover:shadow-lg hover:-translate-y-0.5 transition-all">
      <div className="relative w-full sm:w-48 aspect-video sm:aspect-auto sm:h-28 shrink-0 rounded-xl overflow-hidden bg-gray-100">
        {c.thumbnailUrl ? (
          <Image src={c.thumbnailUrl} alt="" fill sizes="(max-width: 640px) 100vw, 192px" className="object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <div className="w-full h-full" style={{ background: `linear-gradient(135deg, ${color}25, ${color}08)` }} />
        )}
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[11px] font-medium text-white" style={{ backgroundColor: color }}>
          {LEVEL_LABELS[c.level] || c.level}
        </span>
      </div>
      <div className="flex-1 min-w-0">
        {c.category && <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1B0CB3]/80">{c.category.name}</p>}
        <h3 className="text-[15px] font-semibold text-gray-900 dark:text-white mt-0.5 line-clamp-2 group-hover:text-[#1B0CB3]">
          <Highlight text={fr(c.title)} query={query} />
        </h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2"><Highlight text={fr(c.description)} query={query} /></p>
        {c.matches.length > 0 && (
          <ul className="mt-2 space-y-0.5">
            {c.matches.slice(0, 2).map((m) => (
              <li key={m.title} className="text-xs text-gray-600 dark:text-gray-300 flex items-start gap-1.5">
                {m.type === 'module' ? <Layers className="w-3 h-3 mt-0.5 text-gray-400 shrink-0" /> : <PlayCircle className="w-3 h-3 mt-0.5 text-gray-400 shrink-0" />}
                <span className="line-clamp-1"><span className="text-gray-400">{m.type === 'module' ? 'Module' : 'Leçon'} :</span> <Highlight text={m.title} query={query} /></span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-3 mt-2 text-xs text-gray-500">
          <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {c.estimatedHours ?? '-'} h</span>
          <span className="ml-auto font-semibold text-gray-900 dark:text-white">
            {!c.isPaid ? <span className="text-[#009930]">Gratuit</span> : c.price ? money(c.price, c.currency) : 'Dans une offre'}
          </span>
        </div>
      </div>
    </Link>
  );
}

export default function SearchPage() {
  const router = useRouter();
  const params = useSearchParams();
  const query = params.get('q') ?? '';
  const [input, setInput] = useState(query);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const [levels, setLevels] = useState<string[]>([]);
  const [price, setPrice] = useState<Price>('all');
  const [sort, setSort] = useState<Sort>('relevance');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setInput(query);
    setLoading(true);
    setFailed(false);
    setCategory(null);
    setLevels([]);
    setPrice('all');
    setShowAll(false);
    searchApi.search({ q: query })
      .then((res) => setResult(res.data))
      .catch(() => { setFailed(true); setResult(null); })
      .finally(() => setLoading(false));
  }, [query]);

  const go = (q: string) => {
    const v = q.trim();
    router.push(v ? `/search?q=${encodeURIComponent(v)}` : '/search');
  };

  const courses = useMemo(() => {
    let list = result?.courses ?? [];
    if (category) list = list.filter((c) => c.category?.slug === category);
    if (levels.length) list = list.filter((c) => levels.includes(c.level));
    if (price === 'free') list = list.filter((c) => !c.isPaid);
    if (price === 'paid') list = list.filter((c) => c.isPaid);
    if (sort === 'short') list = [...list].sort((a, b) => (a.estimatedHours ?? 99) - (b.estimatedHours ?? 99));
    if (sort === 'cheap') list = [...list].sort((a, b) => (a.isPaid ? a.price ?? 1e9 : 0) - (b.isPaid ? b.price ?? 1e9 : 0));
    return list;
  }, [result, category, levels, price, sort]);

  const visible = showAll ? courses : courses.slice(0, 12);
  const filtered = !!category || levels.length > 0 || price !== 'all';

  return (
    <div>
      {/* Search hero */}
      <section className="bg-gradient-to-br from-[#1B0CB3] via-[#140a8f] to-[#0D0670] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <h1 className="text-2xl sm:text-3xl font-bold">Trouvez la formation qu’il vous faut</h1>
          <p className="text-white/70 text-sm mt-1">Un logiciel, un métier, une certification : cherchez parmi tous nos cours et parcours.</p>
          <form onSubmit={(e) => { e.preventDefault(); go(input); }} className="mt-5 flex items-center gap-2 bg-white rounded-2xl p-1.5 shadow-xl max-w-3xl">
            <Search className="w-5 h-5 text-gray-400 ml-3 shrink-0" />
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ex. : Excel, cybersécurité, réparer un smartphone…"
              aria-label="Rechercher un cours"
              className="flex-1 min-w-0 py-3 text-sm text-gray-900 placeholder:text-gray-400 bg-transparent focus:outline-none"
            />
            {input && (
              <button type="button" onClick={() => { setInput(''); go(''); }} aria-label="Effacer" className="p-1 text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
            )}
            <button type="submit" className="px-5 py-3 rounded-xl bg-[#00B341] hover:bg-[#009930] text-sm font-semibold transition-colors">Rechercher</button>
          </form>
          <div className="mt-4 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => go(s)} className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs transition-colors">{s}</button>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Results */}
        <main className="lg:col-span-2 space-y-6 min-w-0">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-20 text-gray-500"><Loader2 className="w-5 h-5 animate-spin" /> Recherche en cours…</div>
          ) : failed ? (
            <div className="rounded-2xl bg-white dark:bg-gray-800 border p-8 text-center text-sm text-gray-500">La recherche est momentanément indisponible. Réessayez dans un instant.</div>
          ) : result && (
            <>
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  {query
                    ? <>{courses.length} cours {filtered && <span className="font-normal text-gray-500">(filtrés)</span>} pour « {query} »</>
                    : <>Tous nos cours ({courses.length})</>}
                </h2>
                {result.partial && courses.length > 0 && (
                  <p className="text-xs text-amber-700 mt-1">Aucun cours ne contient tous vos mots : voici ceux qui en contiennent une partie.</p>
                )}
              </div>

              {/* Filters */}
              {result.courses.length > 0 && (
                <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-200/70 dark:border-gray-700 p-4 space-y-3">
                  <p className="text-xs font-semibold text-gray-500 flex items-center gap-1.5"><SlidersHorizontal className="w-3.5 h-3.5" /> Affiner</p>
                  {result.facets.categories.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {result.facets.categories.map((c) => (
                        <button key={c.slug} onClick={() => setCategory(category === c.slug ? null : c.slug)}
                          className={clsx('px-2.5 py-1 rounded-full text-xs border transition-colors',
                            category === c.slug ? 'bg-[#1B0CB3] text-white border-[#1B0CB3]' : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:border-[#1B0CB3]/50')}>
                          {c.name} <span className="opacity-60">{c.count}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {result.facets.levels.map((l) => {
                      const on = levels.includes(l.level);
                      return (
                        <button key={l.level} onClick={() => setLevels(on ? levels.filter((x) => x !== l.level) : [...levels, l.level])}
                          className={clsx('px-2.5 py-1 rounded-full text-xs border transition-colors',
                            on ? 'bg-[#009930] text-white border-[#009930]' : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:border-[#009930]/50')}>
                          {LEVEL_LABELS[l.level] || l.level} <span className="opacity-60">{l.count}</span>
                        </button>
                      );
                    })}
                    <span className="mx-1 h-4 w-px bg-gray-200 dark:bg-gray-600" />
                    {([['all', 'Tous les prix'], ['free', 'Gratuits'], ['paid', 'Payants']] as const).map(([k, label]) => (
                      <button key={k} onClick={() => setPrice(k)}
                        className={clsx('px-2.5 py-1 rounded-full text-xs border transition-colors',
                          price === k ? 'bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900' : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300')}>
                        {label}
                      </button>
                    ))}
                    <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Trier"
                      className="ml-auto text-xs rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent px-2 py-1 text-gray-700 dark:text-gray-300">
                      <option value="relevance">Les plus pertinents</option>
                      <option value="short">Les plus courts</option>
                      <option value="cheap">Les moins chers</option>
                    </select>
                  </div>
                  {filtered && (
                    <button onClick={() => { setCategory(null); setLevels([]); setPrice('all'); }} className="text-xs text-[#1B0CB3] hover:underline">
                      Effacer les filtres
                    </button>
                  )}
                </div>
              )}

              {/* Paths */}
              {query && result.paths.length > 0 && (
                <section>
                  <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5"><Route className="w-4 h-4 text-[#009930]" /> Parcours certifiants</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {result.paths.slice(0, 2).map((p) => (
                      <Link key={p.id} href={`/paths/${p.slug}`} className="group rounded-2xl p-4 border-2 border-[#00B341]/30 bg-gradient-to-br from-[#00B341]/5 to-white dark:to-gray-800 hover:shadow-lg transition-shadow">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white group-hover:text-[#009930]">{fr(p.title)}</p>
                        <p className="text-xs text-gray-500 mt-1">{p.courseCount} cours · {p.estimatedHours ?? '-'} h · certificat · {p.matchedCourses} cours liés à votre recherche</p>
                        <div className="flex items-center justify-between mt-3">
                          {p.offer ? <span className="text-sm font-bold text-[#009930]">{money(p.offer.price, p.offer.currency)}</span> : <span />}
                          <span className="text-xs font-semibold text-[#009930] flex items-center gap-1">Découvrir <ArrowRight className="w-3.5 h-3.5" /></span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* Courses */}
              {courses.length > 0 ? (
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5"><BookOpen className="w-4 h-4 text-[#1B0CB3]" /> Cours</h3>
                  {visible.map((c) => <CourseResult key={c.id} c={c} query={query} />)}
                  {courses.length > visible.length && (
                    <button onClick={() => setShowAll(true)} className="w-full py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-medium text-[#1B0CB3] hover:bg-white dark:hover:bg-gray-800">
                      Voir les {courses.length - visible.length} autres cours
                    </button>
                  )}
                </section>
              ) : (
                <div className="rounded-2xl bg-white dark:bg-gray-800 border border-gray-200/70 dark:border-gray-700 p-8 text-center">
                  <Search className="w-10 h-10 mx-auto text-gray-300" />
                  <p className="mt-3 text-sm text-gray-700 dark:text-gray-300 font-medium">
                    {filtered ? 'Aucun cours ne correspond à ces filtres.' : `Aucun cours trouvé pour « ${query} ».`}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">Essayez un mot plus général, ou l’une des suggestions ci-dessus.</p>
                  <Link href="/catalog" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#1B0CB3] hover:underline">Parcourir le catalogue <ArrowRight className="w-4 h-4" /></Link>
                </div>
              )}

              {/* Level tests */}
              {query && result.tests.length > 0 && (
                <section className="rounded-2xl border border-[#1B0CB3]/15 bg-[#1B0CB3]/[0.04] p-4">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-1.5"><ClipboardCheck className="w-4 h-4 text-[#1B0CB3]" /> Pas sûr de votre niveau ?</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">Passez un test de niveau : vous saurez par quel cours commencer.</p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    {result.tests.map((t) => (
                      <Link key={t.code} href={`/skills/${t.code}`} className="px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-[#1B0CB3]/20 text-xs font-medium text-[#1B0CB3] hover:bg-[#1B0CB3] hover:text-white transition-colors">
                        {fr(t.shortName) || fr(t.name)}
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </main>

        {/* Assistant */}
        <div className="lg:sticky lg:top-20">
          <SearchAssistant result={loading ? null : result} query={query} onLevels={setLevels} onTopic={go} />
        </div>
      </div>
    </div>
  );
}
