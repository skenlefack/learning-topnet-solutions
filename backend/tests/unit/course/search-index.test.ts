// ============================================================================
// Topnet Solutions Academy — Unit Tests: course search index
// ============================================================================
import { describe, it, expect } from 'vitest';
import {
  search,
  tokenize,
  normalize,
  type IndexedCourse,
  type SearchIndex,
} from '../../../packages/academy-course/src/services/search-index';

function course(id: string, title: string, extra: Partial<IndexedCourse> = {}): IndexedCourse {
  return {
    id,
    slug: id,
    title: { fr: title },
    description: { fr: '' },
    level: 'beginner',
    estimatedHours: 6,
    isPaid: true,
    price: 10000,
    currency: 'XAF',
    thumbnailUrl: null,
    tags: [],
    sortOrder: 1,
    category: { name: 'Bureautique', slug: 'bureautique' },
    modules: [],
    lessons: [],
    ...extra,
  };
}

const index: SearchIndex = {
  courses: [
    course('excel', 'Excel essentiel : tableaux et formules', { modules: ['Les fonctions de base'], lessons: ['Créer un tableau croisé dynamique'] }),
    course('excel-av', 'Excel avancé', { level: 'intermediate', sortOrder: 2, lessons: ['Power Query et tableaux croisés'] }),
    course('secu', 'Durcir les postes Windows', {
      category: { name: 'Cybersécurité défensive & gouvernance', slug: 'cybersecurite' },
      description: { fr: 'La sécurité des postes de travail' },
    }),
    course('ia', 'Découvrir l’intelligence artificielle générative', {
      category: { name: 'IA générative & productivité', slug: 'ia' },
    }),
  ],
  paths: [
    { id: 'p1', slug: 'bureautique', title: { fr: 'Parcours Bureautique' }, description: {}, tags: [], estimatedHours: 70, courseIds: ['excel', 'excel-av'] },
  ],
  offers: [{ code: 'BUR-PARCOURS', name: { fr: 'Parcours complet' }, price: 60000, currency: 'XAF', courseIds: ['excel', 'excel-av'] }],
  tracks: [
    { code: 'BUREAU', kind: 'track', name: { fr: 'Bureautique' }, shortName: { fr: 'Bureautique' }, category: 'Bureautique', prepCourse: null },
  ],
};

describe('normalize and tokenize', () => {
  it('ignores accents, case and filler words', () => {
    expect(normalize('Sécurité RÉSEAU')).toBe('securite reseau');
    expect(tokenize('Je veux apprendre les tableaux croisés')).toEqual(['tableaux', 'croises']);
  });
});

describe('search', () => {
  it('finds a course without accents and ranks the title match first', () => {
    const r = search(index, 'securite');
    expect(r.courses.map((c) => c.slug)).toEqual(['secu']);
  });

  it('requires every word, and matches lesson titles with plurals', () => {
    const r = search(index, 'tableau croise');
    expect(r.courses.map((c) => c.slug)).toEqual(['excel', 'excel-av']);
    expect(r.courses[0].matches.some((m) => m.type === 'lesson')).toBe(true);
    expect(r.partial).toBe(false);
  });

  it('finds a word inside a compound word of the category', () => {
    const r = search({ ...index, courses: [course('soc', 'Le centre opérationnel', {
      category: { name: 'Cybersécurité défensive & gouvernance', slug: 'cybersecurite' },
    })] }, 'securite');
    expect(r.courses.map((c) => c.slug)).toEqual(['soc']);
  });

  it('understands short forms like "IA"', () => {
    expect(search(index, 'ia').courses[0].slug).toBe('ia');
  });

  it('falls back to partial matches when no course has every word', () => {
    const r = search(index, 'excel kubernetes');
    expect(r.partial).toBe(true);
    expect(r.courses.length).toBe(2);
  });

  it('returns the path of the results with its complete offer, and the level test', () => {
    const r = search(index, 'excel');
    expect(r.paths[0]).toMatchObject({ slug: 'bureautique', matchedCourses: 2, offer: { code: 'BUR-PARCOURS', price: 60000 } });
    expect(r.tests.map((t) => t.code)).toEqual(['BUREAU']);
    expect(r.facets.levels).toEqual([{ level: 'beginner', count: 1 }, { level: 'intermediate', count: 1 }]);
  });

  it('lists a category when there is no query', () => {
    const r = search(index, '', { category: 'cybersecurite' });
    expect(r.courses.map((c) => c.slug)).toEqual(['secu']);
  });
});
