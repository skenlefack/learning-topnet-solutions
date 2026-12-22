// ============================================================================
// Topnet Solutions Academy — Unit Tests: tutor learner profile
// ============================================================================
import { describe, it, expect } from 'vitest';
import { buildLearnerProfile, type ProfileInput, type ProfileLessonRow } from '../../../packages/academy-tutor/src/services/learner-profile';

const now = new Date('2026-12-22T10:00:00Z');

function lesson(id: string, courseId: string, sort: number, type = 'text', passingScore: number | null = null): ProfileLessonRow {
  return { id, courseId, title: `Leçon ${id}`, type, moduleSort: 1, lessonSort: sort, isRequired: true, passingScore };
}

function input(extra: Partial<ProfileInput> = {}): ProfileInput {
  return {
    firstName: 'Awa',
    paths: ['Développement web Full Stack'],
    courses: [
      { id: 'c1', title: 'Découvrir le web', slug: 'decouvrir', sortOrder: 1 },
      { id: 'c2', title: 'HTML et CSS', slug: 'html-css', sortOrder: 2 },
      { id: 'c3', title: 'JavaScript moderne', slug: 'js', sortOrder: 3 },
    ],
    lessons: [
      lesson('a1', 'c1', 1),
      lesson('b1', 'c2', 1), lesson('b2', 'c2', 2), lesson('bq', 'c2', 3, 'quiz', 80), lesson('b3', 'c2', 4),
      lesson('cq', 'c3', 1, 'quiz', null),
    ],
    enrollments: [
      { courseId: 'c1', status: 'completed', progressPercent: 100, startedAt: null, completedAt: null },
      { courseId: 'c2', status: 'active', progressPercent: 40.4, startedAt: null, completedAt: null },
      { courseId: 'c3', status: 'active', progressPercent: 5, startedAt: null, completedAt: null },
    ],
    progress: [
      { lessonId: 'a1', isCompleted: true, score: null, attempts: 0, updatedAt: '2026-12-01T09:00:00Z' },
      { lessonId: 'b1', isCompleted: true, score: null, attempts: 0, updatedAt: '2026-12-10T09:00:00Z' },
      { lessonId: 'bq', isCompleted: false, score: 50, attempts: 2, updatedAt: '2026-12-13T09:00:00Z' },
      { lessonId: 'cq', isCompleted: true, score: 75, attempts: 4, updatedAt: '2026-12-05T09:00:00Z' },
    ],
    tests: [{
      trackName: 'Développeur web Full Stack',
      score: 52.4,
      skillLevel: 'Intermédiaire',
      submittedAt: '2026-11-30T12:00:00Z',
      domainScores: { JS: { pct: 35 }, SEC: { pct: 45 }, HTML: { pct: 85 } },
      domainLabels: { JS: 'JavaScript', SEC: 'Sécurité' },
    }],
    now,
    ...extra,
  };
}

describe('buildLearnerProfile', () => {
  it('follows the courses of the path and the next lesson to take', () => {
    const p = buildLearnerProfile(input());
    expect(p.courses.map((c) => [c.id, c.status, c.progressPercent])).toEqual([
      ['c1', 'completed', 100], ['c2', 'in_progress', 40], ['c3', 'in_progress', 5],
    ]);
    expect(p.courses[1].nextLesson).toEqual({ id: 'b2', title: 'Leçon b2' });
    expect(p.courses[0].nextLesson).toBeNull();
  });

  it('takes the course worked on most recently as the current one', () => {
    expect(buildLearnerProfile(input()).currentCourseId).toBe('c2');
  });

  it('lists failed quizzes first, then quizzes passed after many tries', () => {
    const { difficulties } = buildLearnerProfile(input());
    expect(difficulties.map((d) => [d.lessonId, d.passed, d.bestScore, d.passingScore, d.attempts])).toEqual([
      ['bq', false, 50, 80, 2],
      ['cq', true, 75, 70, 4], // no passing score stored: 70 %
    ]);
  });

  it('keeps the weak domains of the latest level test', () => {
    const { levelTest } = buildLearnerProfile(input());
    expect(levelTest).toMatchObject({ score: 52, level: 'Intermédiaire' });
    expect(levelTest!.weakDomains).toEqual([{ label: 'JavaScript', pct: 35 }, { label: 'Sécurité', pct: 45 }]);
  });

  it('counts the days since the last activity', () => {
    const p = buildLearnerProfile(input());
    expect(p.lastActivityAt).toBe('2026-12-13T09:00:00Z');
    expect(p.inactiveDays).toBe(9);
  });

  it('writes a French brief for the model', () => {
    expect(buildLearnerProfile(input()).brief).toBe([
      'Apprenant : Awa. Parcours suivi : Développement web Full Stack.',
      'Cours en cours : « HTML et CSS » (40 %, prochaine leçon : « Leçon b2 »).',
      'Autres cours commencés : « JavaScript moderne » (5 %).',
      'Cours terminés : « Découvrir le web ».',
      'Difficultés repérées : quiz « Leçon bq » pas encore réussi (meilleur score 50 %, seuil 80 %, 2 essais) ; quiz « Leçon cq » réussi après 4 essais.',
      'Test de niveau « Développeur web Full Stack » du 30 novembre 2026 : 52 %, niveau Intermédiaire. Points faibles : JavaScript (35 %), Sécurité (45 %).',
      'Dernière activité : il y a 9 jours.',
    ].join('\n'));
  });

  it('describes a learner who has not started yet', () => {
    const p = buildLearnerProfile(input({ firstName: null, enrollments: [], lessons: [], progress: [], tests: [] }));
    expect(p.currentCourseId).toBeNull();
    expect(p.courses.every((c) => c.status === 'not_enrolled')).toBe(true);
    expect(p.brief).toBe('Apprenant : prénom inconnu. Parcours suivi : Développement web Full Stack.\nInscrit à aucun cours du parcours pour le moment.');
  });
});
