// ============================================================================
// Lesson quiz helpers: pasting the writing format, validation, stored shape
// ============================================================================
import { describe, it, expect } from 'vitest';
import {
  parseQuizText, quizProblems, cleanLessonQuiz, toLessonQuiz,
} from '@/app/admin/_components/LessonQuizEditor';

const SAMPLE = `Q1. Qu'est-ce qu'un acteur en UML ?
- [ ] Une classe du système
- [x] Un rôle externe qui interagit avec le système
- [ ] Une méthode
Explication : un acteur est extérieur au système.

Q2. Quel diagramme montre les interactions dans le temps ?
- [ ] Diagramme de classes
- [X] Diagramme de séquence`;

describe('parseQuizText', () => {
  it('reads questions, answers, the right answer and the explanation', () => {
    const qs = parseQuizText(SAMPLE);
    expect(qs).toHaveLength(2);
    expect(qs[0].text.fr).toBe("Qu'est-ce qu'un acteur en UML ?");
    expect(qs[0].options.map((o) => o.isCorrect)).toEqual([false, true, false]);
    expect(qs[0].explanation?.fr).toBe('un acteur est extérieur au système.');
    expect(qs[1].options[1]).toMatchObject({ text: { fr: 'Diagramme de séquence' }, isCorrect: true });
  });

  it('ignores text that is not in the format', () => {
    expect(parseQuizText('juste du texte\nsans question')).toEqual([]);
  });
});

describe('quizProblems', () => {
  it('accepts complete questions', () => {
    expect(quizProblems({ passingScore: 70, questions: parseQuizText(SAMPLE) })).toEqual([]);
  });

  it('flags an empty quiz and incomplete questions by number', () => {
    expect(quizProblems({ passingScore: 70, questions: [] })).toEqual(['empty']);
    const qs = parseQuizText(SAMPLE);
    qs[1].options.forEach((o) => { o.isCorrect = false; }); // no right answer
    expect(quizProblems({ passingScore: 70, questions: qs })).toEqual(['2']);
  });
});

describe('stored shape', () => {
  it('round-trips through the lesson content and drops blank answers', () => {
    const quiz = { passingScore: 80, questions: parseQuizText(SAMPLE) };
    quiz.questions[0].options.push({ id: 'blank', text: {}, isCorrect: false });
    const stored = cleanLessonQuiz(quiz);
    expect(stored.questions[0].options).toHaveLength(3);
    expect(toLessonQuiz(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
  });

  it('gives defaults for a lesson without questions', () => {
    expect(toLessonQuiz(null)).toEqual({ passingScore: 70, questions: [] });
  });
});
