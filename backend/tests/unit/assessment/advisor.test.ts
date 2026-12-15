// ============================================================================
// Topnet Solutions Academy — Unit Tests: Orientation advisor
// buildAdvice() is pure: these tests feed it a small path and check the plan.
// ============================================================================
import { describe, it, expect } from 'vitest';
import {
  buildAdvice,
  profileFor,
  type AdvisorCourse,
  type AdvisorInput,
} from '../../../packages/academy-assessment/src/services/advisor';

function course(n: number, slug: string, price: number | null, hours = 6): AdvisorCourse {
  return {
    id: `00000000-0000-0000-0000-00000000000${n}`,
    slug,
    title: { fr: slug },
    level: 'intermediate',
    estimatedHours: hours,
    isPaid: price !== 0,
    price: price === 0 ? null : price,
    currency: 'XAF',
    thumbnailUrl: null,
    sortOrder: n,
  };
}

const intro = course(1, 'decouvrir-x', 0, 5);
const word = course(2, 'word', 7500);
const excel = course(3, 'excel', 10000);
const ppt = course(4, 'powerpoint', 7500);
const capstone = course(5, 'projet-final-x', null);

function input(scores: Record<string, number>, pct: number, extra: Partial<AdvisorInput> = {}): AdvisorInput {
  return {
    track: {
      code: 'BUREAU',
      kind: 'track',
      name: { fr: 'Bureautique' },
      shortName: { fr: 'Bureautique' },
      domains: { WORD: 'Word', EXCEL: 'Excel', PPT: 'PowerPoint' },
      meta: { category: 'Bureautique', domainCourses: { WORD: ['word'], EXCEL: ['excel'], PPT: ['powerpoint'] } },
    },
    baseTrack: null,
    attempt: {
      pct,
      skillLevel: 'Intermédiaire',
      readiness: null,
      readinessLevel: null,
      domainScores: Object.fromEntries(Object.entries(scores).map(([d, p]) => [d, { pct: p }])),
    },
    pathCourses: [intro, word, excel, ppt, capstone],
    extraCourses: [],
    path: { slug: 'bureautique', title: { fr: 'Parcours' }, estimatedHours: 29 },
    ownedCourseIds: [],
    offers: [
      { code: 'FULL', name: { fr: 'Parcours' }, tagline: {}, price: 20000, currency: 'XAF', courseIds: [word.id, excel.id, ppt.id, capstone.id], isHighlighted: true },
      { code: 'PACK', name: { fr: 'Pack' }, tagline: {}, price: 15000, currency: 'XAF', courseIds: [word.id, excel.id], isHighlighted: false },
    ],
    firstName: 'Awa',
    ...extra,
  };
}

describe('profileFor', () => {
  it('maps the score to beginner, intermediate or advanced', () => {
    expect(profileFor(30)).toBe('beginner');
    expect(profileFor(55)).toBe('intermediate');
    expect(profileFor(80)).toBe('advanced');
  });
});

describe('buildAdvice', () => {
  it('qualifies each course of the path by the score of the domain it teaches', () => {
    const advice = buildAdvice(input({ WORD: 40, EXCEL: 70, PPT: 90 }, 60));
    const status = Object.fromEntries(advice.courses.map((c) => [c.slug, c.status]));
    expect(status).toEqual({
      'decouvrir-x': 'foundation',
      word: 'priority',
      excel: 'reinforce',
      powerpoint: 'mastered',
      'projet-final-x': 'capstone',
    });
    expect(advice.domains[0]).toMatchObject({ code: 'WORD', status: 'weak' });
  });

  it('picks the offer with the final project as the complete offer, with its savings', () => {
    const advice = buildAdvice(input({ WORD: 40, EXCEL: 70, PPT: 90 }, 60));
    expect(advice.offers.complete).toMatchObject({ code: 'FULL', includesCapstone: true, unitTotal: 25000, savings: 5000 });
  });

  it('proposes a pack for the gaps only when it costs less than the courses one by one', () => {
    // Intermediate: word (priority) + excel (reinforce) = 17 500 one by one; the pack costs 15 000
    const advice = buildAdvice(input({ WORD: 40, EXCEL: 70, PPT: 90 }, 60));
    expect(advice.targetedUnit).toMatchObject({ total: 17500 });
    expect(advice.offers.targeted?.code).toBe('PACK');

    // Advanced: only word is a gap; 7 500 alone is cheaper than the pack
    const advanced = buildAdvice(input({ WORD: 40, EXCEL: 85, PPT: 90 }, 75));
    expect(advanced.targetedUnit).toMatchObject({ total: 7500 });
    expect(advanced.offers.targeted).toBeNull();
  });

  it('recommends the complete path for the gaps when it costs less than buying them one by one', () => {
    // Beginner: every course is targeted (25 000 one by one), the complete offer costs 20 000
    const advice = buildAdvice(input({ WORD: 20, EXCEL: 30, PPT: 40 }, 25, {
      offers: [{ code: 'FULL', name: { fr: 'Parcours' }, tagline: {}, price: 20000, currency: 'XAF', courseIds: [word.id, excel.id, ppt.id, capstone.id], isHighlighted: true }],
    }));
    expect(advice.targetedUnit).toMatchObject({ total: 25000 });
    expect(advice.offers.targeted?.code).toBe('FULL');
  });

  it('leaves out of the cost the courses the learner already has', () => {
    const advice = buildAdvice(input({ WORD: 40, EXCEL: 50, PPT: 90 }, 55, { ownedCourseIds: [word.id] }));
    expect(advice.courses.find((c) => c.slug === 'word')?.owned).toBe(true);
    expect(advice.targetedUnit).toMatchObject({ total: 10000 });
  });

  it('starts beginners with the free introduction course', () => {
    const advice = buildAdvice(input({ WORD: 20, EXCEL: 30, PPT: 25 }, 25));
    expect(advice.profile).toBe('beginner');
    expect(advice.freeCourse?.slug).toBe('decouvrir-x');
  });

  it('puts the preparation course first for a certification test', () => {
    const prep = course(6, 'preparation-cert', 15000);
    const advice = buildAdvice({
      ...input({}, 45),
      track: {
        code: 'CERT', kind: 'cert', name: { fr: 'Cert' }, shortName: { fr: 'Cert' }, domains: { D1: 'Domaine 1' },
        meta: { relatedTrack: 'BUREAU', prepCourse: 'preparation-cert' },
      },
      extraCourses: [prep],
    });
    expect(advice.courses[0]).toMatchObject({ slug: 'preparation-cert', status: 'certprep' });
  });
});
