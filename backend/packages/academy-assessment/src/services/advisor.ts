// ============================================================================
// Orientation advisor — turns a skill test result into a training plan
//
// Pure logic (no database access): the route loads the track, the courses of
// its category, the user's enrollments and the offers, then calls buildAdvice.
// The plan only ever contains real courses and offers with their real prices:
// the guided advisor of the result page, and later an AI chat, both read it.
// ============================================================================

export type CourseStatus =
  | 'priority'     // teaches a domain scored under 60 %
  | 'reinforce'    // teaches a domain scored 60-79 %
  | 'mastered'     // every domain it teaches is at 80 % or more
  | 'foundation'   // introduction course of the path (no domain of its own)
  | 'capstone'     // final project of the path (certification)
  | 'certprep'     // preparation course of the certification tested
  | 'next';        // not measured by the test, comes later in the path

export interface TrackMeta {
  category?: string;
  domainCourses?: Record<string, string[]>;
  relatedTrack?: string;     // cert tracks: job track whose path lays the groundwork
  prepCourse?: string;       // cert tracks: slug of the preparation course
  relatedCourses?: string[]; // cert tracks without a preparation course
}

export interface AdvisorCourse {
  id: string;
  slug: string;
  title: Record<string, string>;
  level: string;
  estimatedHours: number | null;
  isPaid: boolean;
  price: number | null;
  currency: string;
  thumbnailUrl: string | null;
  sortOrder: number;
}

export interface AdvisorOffer {
  code: string;
  name: Record<string, string>;
  tagline: Record<string, string>;
  price: number;
  currency: string;
  courseIds: string[];
  isHighlighted: boolean;
}

export interface AdvisorInput {
  track: { code: string; kind: 'track' | 'cert'; name: Record<string, string>; shortName: Record<string, string>; domains: Record<string, string>; meta: TrackMeta };
  baseTrack: { code: string; name: Record<string, string>; meta: TrackMeta } | null;
  attempt: { pct: number; skillLevel: string | null; readiness: number | null; readinessLevel: string | null; domainScores: Record<string, { pct: number; correct?: number; total?: number }> };
  pathCourses: AdvisorCourse[];     // published courses of the base track category, in path order
  extraCourses: AdvisorCourse[];    // courses named by the mapping outside that category
  path: { slug: string; title: Record<string, string>; estimatedHours: number | null } | null;
  ownedCourseIds: string[];
  offers: AdvisorOffer[];
  firstName: string | null;
}

export interface PlanCourse extends AdvisorCourse {
  status: CourseStatus;
  domains: string[];
  owned: boolean;
  score: number | null; // lowest score among the domains it teaches
}

export interface OfferChoice {
  code: string;
  name: Record<string, string>;
  tagline: Record<string, string>;
  price: number;
  currency: string;
  courseCount: number;
  unitTotal: number;       // what its unit-priced courses cost one by one
  savings: number;         // unitTotal - price, never negative
  coversPriority: number;  // how many priority courses it includes
  includesCapstone: boolean;
  isHighlighted: boolean;
}

export interface Advice {
  track: { code: string; kind: 'track' | 'cert'; name: Record<string, string>; shortName: Record<string, string> };
  firstName: string | null;
  score: { pct: number; level: string; readiness: number | null; readinessLevel: string | null };
  profile: 'beginner' | 'intermediate' | 'advanced';
  domains: Array<{ code: string; label: string; pct: number; status: 'strong' | 'average' | 'weak'; courses: string[] }>;
  courses: PlanCourse[];
  path: { slug: string; title: Record<string, string>; estimatedHours: number | null } | null;
  offers: { complete: OfferChoice | null; targeted: OfferChoice | null; all: OfferChoice[] };
  targetedCourseIds: string[]; // the courses of the "gaps only" plan, owned or free ones included
  targetedUnit: { courseIds: string[]; total: number; currency: string; hours: number } | null;
  freeCourse: PlanCourse | null;
  hours: { complete: number; targeted: number };
}

const PRIORITY_BELOW = 60;
const MASTERED_FROM = 80;

/** Beginners take the path from the start; others start where their gaps are */
export function profileFor(pct: number): Advice['profile'] {
  if (pct < 50) return 'beginner';
  if (pct < 68) return 'intermediate';
  return 'advanced';
}

function isCapstone(slug: string): boolean {
  return slug.startsWith('projet-final');
}

function domainStatus(pct: number): 'strong' | 'average' | 'weak' {
  if (pct >= MASTERED_FROM) return 'strong';
  if (pct >= PRIORITY_BELOW) return 'average';
  return 'weak';
}

/** Domains taught by each course, from the track's domain → courses mapping */
function coursesToDomains(meta: TrackMeta): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const [domain, slugs] of Object.entries(meta.domainCourses ?? {})) {
    for (const slug of slugs) map.set(slug, [...(map.get(slug) ?? []), domain]);
  }
  return map;
}

function hoursOf(courses: PlanCourse[]): number {
  return courses.reduce((sum, c) => sum + (c.owned ? 0 : c.estimatedHours ?? 0), 0);
}

export function buildAdvice(input: AdvisorInput): Advice {
  const { track, attempt } = input;
  const owned = new Set(input.ownedCourseIds);
  const scores = attempt.domainScores ?? {};
  const pctOf = (domain: string) => (scores[domain] ? Number(scores[domain].pct) || 0 : null);
  const isCert = track.kind === 'cert';
  const profile = profileFor(attempt.pct);

  // Domain diagnosis, weakest first
  const domains = Object.entries(track.domains ?? {})
    .filter(([code]) => scores[code])
    .map(([code, label]) => ({
      code,
      label,
      pct: pctOf(code) ?? 0,
      status: domainStatus(pctOf(code) ?? 0),
      courses: track.meta.domainCourses?.[code] ?? [],
    }))
    .sort((a, b) => a.pct - b.pct);

  const plan: PlanCourse[] = [];
  const add = (c: AdvisorCourse, status: CourseStatus, courseDomains: string[], score: number | null) => {
    if (plan.some((p) => p.id === c.id)) return;
    plan.push({ ...c, status, domains: courseDomains, owned: owned.has(c.id), score });
  };

  if (!isCert) {
    // Job track: walk the path in order and qualify each course by the scores of its domains
    const taught = coursesToDomains(track.meta);
    input.pathCourses.forEach((c, index) => {
      const ds = taught.get(c.slug) ?? [];
      const measured = ds.map(pctOf).filter((p): p is number => p !== null);
      const low = measured.length ? Math.min(...measured) : null;
      let status: CourseStatus;
      if (isCapstone(c.slug)) status = 'capstone';
      else if (low === null) status = index === 0 ? 'foundation' : 'next';
      else if (low < PRIORITY_BELOW) status = 'priority';
      else if (low < MASTERED_FROM) status = 'reinforce';
      else status = 'mastered';
      add(c, status, ds, low);
    });
    // Courses of other paths that also teach a weak domain (e.g. MongoDB for the data track)
    for (const c of input.extraCourses) {
      const ds = taught.get(c.slug) ?? [];
      const measured = ds.map(pctOf).filter((p): p is number => p !== null);
      const low = measured.length ? Math.min(...measured) : null;
      if (low !== null && low < PRIORITY_BELOW) add(c, 'priority', ds, low);
    }
  } else {
    // Certification: the preparation course first, then the job path when the bases are missing
    const prep = [...input.extraCourses, ...input.pathCourses].find((c) => c.slug === track.meta.prepCourse);
    if (prep) add(prep, 'certprep', Object.keys(track.domains ?? {}), attempt.pct);
    for (const slug of track.meta.relatedCourses ?? []) {
      const c = [...input.extraCourses, ...input.pathCourses].find((x) => x.slug === slug);
      if (c) add(c, 'priority', [], null);
    }
    input.pathCourses.forEach((c, index) => {
      if (isCapstone(c.slug)) add(c, 'capstone', [], null);
      else add(c, index === 0 ? 'foundation' : profile === 'beginner' ? 'reinforce' : 'next', [], null);
    });
  }

  // What to follow: priority gaps always; the rest depends on the level
  const targeted = plan.filter((c) =>
    c.status === 'priority' || c.status === 'certprep'
    || (c.status === 'reinforce' && profile !== 'advanced')
    || (c.status === 'foundation' && profile === 'beginner'));

  // Offers that sell at least one course of the plan
  const byId = new Map(plan.map((c) => [c.id, c]));
  const priorityIds = new Set(plan.filter((c) => c.status === 'priority' || c.status === 'certprep').map((c) => c.id));
  const choices: OfferChoice[] = input.offers
    .map((o) => {
      const inPlan = o.courseIds.map((id) => byId.get(id)).filter((c): c is PlanCourse => !!c);
      const unitTotal = inPlan.reduce((s, c) => s + (c.isPaid && c.price ? c.price : 0), 0);
      return {
        code: o.code,
        name: o.name,
        tagline: o.tagline,
        price: o.price,
        currency: o.currency,
        courseCount: o.courseIds.length,
        unitTotal,
        savings: Math.max(0, unitTotal - o.price),
        coversPriority: inPlan.filter((c) => priorityIds.has(c.id)).length,
        includesCapstone: inPlan.some((c) => c.status === 'capstone'),
        isHighlighted: o.isHighlighted,
        inPlanCount: inPlan.length,
      };
    })
    .filter((o) => o.inPlanCount > 0)
    .map(({ inPlanCount: _n, ...o }) => o);

  // Complete offer: the one that covers the most of the path (with the final project when sold)
  const complete = [...choices].sort((a, b) =>
    Number(b.includesCapstone) - Number(a.includesCapstone) || b.courseCount - a.courseCount || a.price - b.price)[0] ?? null;

  // Targeted: the cheapest offer that covers every priority course, if cheaper than buying them one by one
  const toBuy = targeted.filter((c) => !c.owned && c.isPaid);
  const unitBuyable = toBuy.filter((c) => c.price);
  const unitTotal = unitBuyable.reduce((s, c) => s + (c.price ?? 0), 0);
  const needed = toBuy.filter((c) => priorityIds.has(c.id)).length;
  const coveringPacks = choices
    .filter((o) => o !== complete && needed > 0 && o.coversPriority >= needed)
    .sort((a, b) => a.price - b.price);
  // ... and when the complete path costs no more than the gaps alone, it is the better buy
  const targetedOffer = coveringPacks.find((o) => o.price < unitTotal)
    ?? (complete && unitTotal > 0 && complete.price <= unitTotal ? complete : null);

  const free = plan.find((c) => !c.isPaid && !c.owned) ?? null;
  const currency = plan.find((c) => c.currency)?.currency ?? 'XAF';

  return {
    track: { code: track.code, kind: track.kind, name: track.name, shortName: track.shortName },
    firstName: input.firstName,
    score: {
      pct: attempt.pct,
      level: attempt.skillLevel ?? '',
      readiness: attempt.readiness,
      readinessLevel: attempt.readinessLevel,
    },
    profile,
    domains,
    courses: plan,
    path: input.path,
    offers: { complete, targeted: targetedOffer, all: choices },
    targetedCourseIds: targeted.map((c) => c.id),
    targetedUnit: unitBuyable.length
      ? { courseIds: unitBuyable.map((c) => c.id), total: unitTotal, currency, hours: hoursOf(targeted) }
      : null,
    freeCourse: free,
    hours: { complete: hoursOf(plan), targeted: hoursOf(targeted) },
  };
}
