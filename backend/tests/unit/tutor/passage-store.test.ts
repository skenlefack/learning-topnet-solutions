// ============================================================================
// Topnet Solutions Academy — Unit Tests: tutor passage store
// ============================================================================
import { describe, it, expect } from 'vitest';
import { PassageStore, queryWords, type StoredPassage } from '../../../packages/academy-tutor/src/services/passage-store';

function passage(id: string, lessonId: string, vector: number[], text = 'texte', courseId = 'c1'): StoredPassage {
  return {
    id,
    heading: null,
    text,
    vector,
    lesson: { id: lessonId, title: `Leçon ${lessonId}`, type: 'text', sortOrder: 1 },
    module: { title: 'Module', sortOrder: 1 },
    course: { id: courseId, title: `Cours ${courseId}`, slug: courseId, sortOrder: 1 },
  };
}

describe('queryWords', () => {
  it('keeps meaningful and code-like words, accent-folded', () => {
    expect(queryWords('Quelle est la différence entre let et const en JavaScript ?')).toEqual(['let', 'const', 'javascript']);
    expect(queryWords('Comment configurer le fichier .env avec C# ?')).toEqual(['configurer', 'fichier', 'env', 'c#']);
  });
});

describe('PassageStore', () => {
  const store = new PassageStore([
    passage('p1', 'l1', [1, 0, 0]),
    passage('p2', 'l1', [0.9, 0.1, 0]),
    passage('p3', 'l1', [0.8, 0.2, 0]),
    passage('p4', 'l2', [0, 1, 0], 'useEffect et les effets de bord', 'c2'),
    passage('p5', 'l3', [0, 0, 1]),
  ]);

  it('ranks by cosine similarity, whatever the vector length', () => {
    const hits = store.search([10, 0, 0], 'question', { k: 2 });
    expect(hits.map((h) => h.id)).toEqual(['p1', 'p2']);
    expect(hits[0].score).toBeCloseTo(1, 3);
  });

  it('keeps at most perLesson passages of one lesson', () => {
    const hits = store.search([1, 0.05, 0], 'question', { k: 4, perLesson: 2 });
    expect(hits.filter((h) => h.lesson.id === 'l1')).toHaveLength(2);
    expect(hits).toHaveLength(4);
  });

  it('gives a bonus to passages holding the exact words', () => {
    const hits = store.search([0, 0.5, 0.5], 'à quoi sert useEffect', { k: 2 });
    expect(hits[0].id).toBe('p4');
  });

  it('favours the learner current course on a tie', () => {
    const tie = new PassageStore([passage('a', 'l1', [1, 0], 't', 'c1'), passage('b', 'l2', [1, 0], 't', 'c2')]);
    expect(tie.search([1, 0], 'x', { courseId: 'c2' })[0].id).toBe('b');
  });

  it('returns nothing for an empty store or a vector of another size', () => {
    expect(new PassageStore([]).search([1, 0], 'x')).toEqual([]);
    expect(store.search([1, 0], 'x')).toEqual([]);
  });

  it('never returns the vectors', () => {
    expect(store.search([1, 0, 0], 'x', { k: 1 })[0]).not.toHaveProperty('vector');
  });
});
