// ============================================================================
// Course search — accent and case insensitive, ranked
//
// The catalogue is small (a few hundred courses): it is loaded once into an
// index (cached), and every query is scored in memory against the titles,
// keywords, category, summary, module and lesson titles of each course.
// Pure functions: the route builds the index from the database.
// ============================================================================

export interface IndexedCourse {
  id: string;
  slug: string;
  title: Record<string, string>;
  description: Record<string, string>;
  level: string;
  estimatedHours: number | null;
  isPaid: boolean;
  price: number | null;
  currency: string;
  thumbnailUrl: string | null;
  tags: string[];
  sortOrder: number;
  category: { name: string; slug: string } | null;
  modules: string[];
  lessons: string[];
}

export interface IndexedPath {
  id: string;
  slug: string;
  title: Record<string, string>;
  description: Record<string, string>;
  tags: string[];
  estimatedHours: number | null;
  courseIds: string[];
}

export interface IndexedOffer {
  code: string;
  name: Record<string, string>;
  price: number;
  currency: string;
  courseIds: string[];
}

export interface IndexedTrack {
  code: string;
  kind: 'track' | 'cert';
  name: Record<string, string>;
  shortName: Record<string, string>;
  category: string | null;   // job tracks: their course category
  prepCourse: string | null; // certification tracks: their preparation course
}

export interface SearchIndex {
  courses: IndexedCourse[];
  paths: IndexedPath[];
  offers: IndexedOffer[];
  tracks: IndexedTrack[];
}

export interface CourseHit {
  id: string;
  slug: string;
  title: Record<string, string>;
  description: Record<string, string>;
  level: string;
  estimatedHours: number | null;
  isPaid: boolean;
  price: number | null;
  currency: string;
  thumbnailUrl: string | null;
  category: { name: string; slug: string } | null;
  score: number;
  matches: Array<{ type: 'module' | 'lesson'; title: string }>;
}

export interface PathHit {
  id: string;
  slug: string;
  title: Record<string, string>;
  description: Record<string, string>;
  estimatedHours: number | null;
  courseCount: number;
  matchedCourses: number;
  score: number;
  offer: { code: string; name: Record<string, string>; price: number; currency: string } | null;
}

export interface SearchResult {
  query: string;
  partial: boolean; // no course matched every word: courses matching some of them
  courses: CourseHit[];
  paths: PathHit[];
  tests: Array<{ code: string; kind: 'track' | 'cert'; name: Record<string, string>; shortName: Record<string, string> }>;
  facets: {
    categories: Array<{ name: string; slug: string; count: number }>;
    levels: Array<{ level: string; count: number }>;
  };
}

// ---------------------------------------------------------------------------
// Text normalisation
// ---------------------------------------------------------------------------

const STOPWORDS = new Set([
  'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'd', 'l', 'et', 'ou', 'en', 'a', 'au', 'aux',
  'pour', 'par', 'sur', 'avec', 'dans', 'mon', 'ma', 'mes', 'son', 'sa', 'ses', 'ce', 'cet', 'cette',
  'je', 'veux', 'voudrais', 'apprendre', 'cours', 'formation', 'formations', 'comment', 'faire',
  'the', 'of', 'and', 'to', 'in', 'how', 'learn', 'course',
]);

// A few shorthands learners type, mapped to the words used in the courses
const SYNONYMS: Record<string, string[]> = {
  ia: ['intelligence', 'artificielle', 'ia'],
  ai: ['intelligence', 'artificielle', 'ia'],
  bd: ['donnees'],
  bdd: ['donnees'],
  sgbd: ['donnees'],
  cyber: ['cybersecurite', 'securite'],
  secu: ['securite'],
  reseau: ['reseau', 'reseaux'],
  web: ['web'],
  dev: ['developpement', 'developper'],
  pc: ['ordinateur', 'pc'],
  wifi: ['wi-fi', 'wifi'],
  marketing: ['marketing'],
  ppt: ['powerpoint'],
};

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[œ]/g, 'oe')
    .replace(/[æ]/g, 'ae')
    .replace(/[^a-z0-9+#.\- ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Light stemming: plural and a few French endings, so "réseaux" finds "réseau" */
function stem(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('eaux')) return word.slice(0, -1); // tableaux -> tableau, réseaux -> réseau
  if (word.endsWith('aux')) return `${word.slice(0, -3)}al`; // journaux -> journal
  return word.replace(/(es|s|x)$/, '');
}

export function tokenize(q: string): string[] {
  const words = normalize(q).split(' ')
    .map((w) => w.replace(/^[.\-]+|[.\-]+$/g, ''))
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  return [...new Set(words)];
}

/** Each query word, with the alternative stems that count as a match */
function variantsOf(word: string): string[] {
  const list = SYNONYMS[word] ?? [word];
  return [...new Set(list.map(stem))];
}

function wordsOf(text: string): string[] {
  return normalize(text).split(' ').map(stem);
}

/**
 * Does the text contain the word: whole words for short ones, prefixes from
 * 4 letters, and inside compound words from 6 ("sécurité" in "cybersécurité")
 */
function contains(words: string[], variant: string): boolean {
  if (variant.length < 4) return words.includes(variant);
  return words.some((w) => w.startsWith(variant)
    || (w.length >= 4 && variant.startsWith(w))
    || (variant.length >= 6 && w.includes(variant)));
}

function fr(t: Record<string, string> | undefined | null): string {
  return (t && (t.fr || t.en || Object.values(t)[0])) || '';
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

const WEIGHTS = { title: 10, tags: 6, category: 5, description: 3, module: 3, lesson: 1.5 };

interface Prepared {
  course: IndexedCourse;
  title: string[];
  tags: string[];
  category: string[];
  description: string[];
  modules: string[][];
  lessons: string[][];
}

const prepared = new WeakMap<SearchIndex, Prepared[]>();

function prepare(index: SearchIndex): Prepared[] {
  let p = prepared.get(index);
  if (!p) {
    p = index.courses.map((c) => ({
      course: c,
      title: wordsOf(fr(c.title)),
      tags: c.tags.flatMap(wordsOf),
      category: c.category ? wordsOf(c.category.name) : [],
      description: wordsOf(fr(c.description)),
      modules: c.modules.map(wordsOf),
      lessons: c.lessons.map(wordsOf),
    }));
    prepared.set(index, p);
  }
  return p;
}

function scoreCourse(p: Prepared, tokens: string[]): { score: number; found: number; matches: CourseHit['matches'] } {
  let score = 0;
  let found = 0;
  const matches: CourseHit['matches'] = [];
  for (const token of tokens) {
    const variants = variantsOf(token);
    const has = (words: string[]) => variants.some((v) => contains(words, v));
    let s = 0;
    if (has(p.title)) s += WEIGHTS.title;
    if (has(p.tags)) s += WEIGHTS.tags;
    if (has(p.category)) s += WEIGHTS.category;
    if (has(p.description)) s += WEIGHTS.description;
    const mods = p.modules.map((m, i) => (has(m) ? i : -1)).filter((i) => i >= 0);
    if (mods.length) s += WEIGHTS.module * Math.min(mods.length, 3);
    const less = p.lessons.map((l, i) => (has(l) ? i : -1)).filter((i) => i >= 0);
    if (less.length) s += WEIGHTS.lesson * Math.min(less.length, 4);
    if (s > 0) {
      found++;
      score += s;
      for (const i of mods.slice(0, 2)) matches.push({ type: 'module', title: p.course.modules[i] });
      for (const i of less.slice(0, 2)) matches.push({ type: 'lesson', title: p.course.lessons[i] });
    }
  }
  // De-duplicate the matched titles, keep the first few
  const seen = new Set<string>();
  const unique = matches.filter((m) => !seen.has(m.title) && seen.add(m.title)).slice(0, 3);
  return { score, found, matches: unique };
}

export function search(index: SearchIndex, q: string, opts: { category?: string } = {}): SearchResult {
  const tokens = tokenize(q);
  let pool = prepare(index);
  if (opts.category) pool = pool.filter((p) => p.course.category?.slug === opts.category);

  let partial = false;
  let scored: Array<{ p: Prepared; score: number; matches: CourseHit['matches'] }>;
  if (tokens.length === 0) {
    // No words: browse (e.g. a category), in path order
    scored = pool.map((p) => ({ p, score: 0, matches: [] }));
  } else {
    const all = pool.map((p) => ({ p, ...scoreCourse(p, tokens) }));
    scored = all.filter((s) => s.found === tokens.length);
    if (scored.length === 0) {
      // Nothing matches every word: rank by how many words match
      partial = true;
      scored = all.filter((s) => s.found > 0).map((s) => ({ ...s, score: s.score * (s.found / tokens.length) }));
    }
  }
  scored.sort((a, b) => b.score - a.score
    || (a.p.course.category?.name ?? '').localeCompare(b.p.course.category?.name ?? '')
    || a.p.course.sortOrder - b.p.course.sortOrder);

  const courses: CourseHit[] = scored.map(({ p, score, matches }) => {
    const { modules: _m, lessons: _l, tags: _t, sortOrder: _s, ...c } = p.course;
    return { ...c, score: Math.round(score * 10) / 10, matches };
  });

  // Paths: those holding the results, plus those whose own text matches
  const hitScore = new Map(courses.map((c) => [c.id, c.score || 1]));
  const paths: PathHit[] = index.paths
    .map((path) => {
      const inPath = path.courseIds.filter((id) => hitScore.has(id));
      const own = tokens.length
        ? tokens.filter((t) => variantsOf(t).some((v) => contains([...wordsOf(fr(path.title)), ...path.tags.flatMap(wordsOf)], v))).length
        : 0;
      const score = inPath.reduce((s, id) => s + (hitScore.get(id) ?? 0), 0) / Math.max(1, Math.sqrt(path.courseIds.length)) + own * 8;
      // The offer that sells the most of this path: the complete path offer
      const offer = index.offers
        .map((o) => ({ o, overlap: o.courseIds.filter((id) => path.courseIds.includes(id)).length }))
        .filter((x) => x.overlap > 0)
        .sort((a, b) => b.overlap - a.overlap || b.o.price - a.o.price)[0]?.o ?? null;
      return {
        id: path.id,
        slug: path.slug,
        title: path.title,
        description: path.description,
        estimatedHours: path.estimatedHours,
        courseCount: path.courseIds.length,
        matchedCourses: inPath.length,
        score: Math.round(score * 10) / 10,
        offer: offer ? { code: offer.code, name: offer.name, price: offer.price, currency: offer.currency } : null,
      };
    })
    .filter((p) => p.matchedCourses > 0 || p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  // Level tests: the job tests of the categories found, and the certifications prepared by the results
  // ... the job tests first, ordered by how many of the top results their category holds
  const top = courses.slice(0, 10);
  const catWeight = new Map<string, number>();
  top.forEach((c, i) => c.category && catWeight.set(c.category.name, (catWeight.get(c.category.name) ?? 0) + (10 - i)));
  const topSlugs = new Set(top.slice(0, 5).map((c) => c.slug));
  const weightOf = (t: IndexedTrack) => (t.kind === 'track' ? 100 + (catWeight.get(t.category ?? '') ?? 0) : 0);
  const tests = index.tracks
    .filter((t) => (t.kind === 'track' && t.category && catWeight.has(t.category)) || (t.prepCourse && topSlugs.has(t.prepCourse)))
    .sort((a, b) => weightOf(b) - weightOf(a))
    .slice(0, 3)
    .map(({ code, kind, name, shortName }) => ({ code, kind, name, shortName }));

  const catCount = new Map<string, { name: string; slug: string; count: number }>();
  const levelCount = new Map<string, number>();
  for (const c of courses) {
    if (c.category) {
      const e = catCount.get(c.category.slug) ?? { ...c.category, count: 0 };
      e.count++;
      catCount.set(c.category.slug, e);
    }
    levelCount.set(c.level, (levelCount.get(c.level) ?? 0) + 1);
  }

  return {
    query: q,
    partial,
    courses,
    paths,
    tests,
    facets: {
      categories: [...catCount.values()].sort((a, b) => b.count - a.count),
      levels: ['beginner', 'intermediate', 'advanced', 'expert']
        .filter((l) => levelCount.has(l))
        .map((level) => ({ level, count: levelCount.get(level)! })),
    },
  };
}
