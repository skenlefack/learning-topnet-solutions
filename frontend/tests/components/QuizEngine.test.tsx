// ============================================================================
// Topnet Solutions Academy — Component Test: QuizEngine
// Question navigation, answer selection, server-side scoring and review
// ============================================================================
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { mockQuizLesson } from '../mocks/data';

// QuizEngine is defined inside the lesson page file, not exported separately.
// We need to test it through its parent page or re-create a minimal version.
// Since it's tightly coupled, we'll import the page and mock the hooks.

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useParams: () => ({ lessonId: 'lesson-003' }),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

// Mock useAuth hook
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    token: 'mock-token',
    user: { id: 'usr-001', role: 'learner' },
    isAuthenticated: true,
  }),
}));

// Mock the store
vi.mock('@/lib/store', () => ({
  useAuthStore: (selector: any) => {
    const state = {
      language: 'fr',
      user: { id: 'usr-001', firstName: 'Amina' },
      token: 'mock-token',
      theme: 'light',
    };
    return typeof selector === 'function' ? selector(state) : state;
  },
}));

// Mock the API
vi.mock('@/lib/api', () => ({
  lessonApi: {
    context: vi.fn().mockResolvedValue({
      data: {
        lesson: {
          id: 'lesson-003',
          title: { fr: 'Quiz Module 1' },
          type: 'quiz',
          course_id: 'course-001',
          content: {
            passingScore: 70,
            totalTime: null,
            questions: [
              {
                id: 'q1',
                text: { fr: "Quelle est la version actuelle d'ARIS ?" },
                options: [
                  { id: 'q1-a', text: { fr: 'ARIS 1.0' }, isCorrect: false },
                  { id: 'q1-b', text: { fr: 'ARIS 3.0' }, isCorrect: true },
                ],
                explanation: { fr: 'ARIS 3.0 est la version actuelle.' },
              },
              {
                id: 'q2',
                text: { fr: 'Combien de pays utilisent ARIS ?' },
                options: [
                  { id: 'q2-a', text: { fr: '10' }, isCorrect: false },
                  { id: 'q2-b', text: { fr: '55' }, isCorrect: true },
                ],
              },
            ],
          },
        },
        module: { id: 'mod-001', title: { fr: 'Module 1' } },
        course: { id: 'course-001', title: { fr: 'Intro ARIS' } },
        enrollment: { id: 'enroll-001' },
        progress: { is_completed: false },
        prev: null,
        next: 'lesson-004',
      },
    }),
    get: vi.fn(),
  },
  learningApi: {
    updateProgress: vi.fn().mockResolvedValue({ success: true }),
    submitQuiz: vi.fn(),
    videoHeartbeat: vi.fn().mockResolvedValue({ success: true }),
    videoResume: vi.fn().mockResolvedValue({ data: { position: 0 } }),
  },
  courseApi: {
    modules: vi.fn().mockResolvedValue({ data: [] }),
  },
}));

// Mock SWR to return data synchronously
vi.mock('swr', () => ({
  default: (key: any, fetcher: any, config?: any) => {
    if (!key) return { data: undefined, isLoading: false, mutate: vi.fn() };
    // Return mock quiz lesson context
    if (Array.isArray(key) && key[0] === 'lesson-ctx') {
      return {
        data: {
          data: {
            lesson: {
              id: 'lesson-003',
              title: { fr: 'Quiz Module 1' },
              type: 'quiz',
              course_id: 'course-001',
              content: {
                passingScore: 70,
                totalTime: null,
                questions: [
                  {
                    id: 'q1',
                    text: { fr: "Quelle est la version actuelle d'ARIS ?" },
                    options: [
                      { id: 'q1-a', text: { fr: 'ARIS 1.0' }, isCorrect: false },
                      { id: 'q1-b', text: { fr: 'ARIS 3.0' }, isCorrect: true },
                    ],
                    explanation: { fr: 'ARIS 3.0 est la version actuelle.' },
                  },
                  {
                    id: 'q2',
                    text: { fr: 'Combien de pays utilisent ARIS ?' },
                    // Several right answers: the server flags it, without the answers
                    multiple: true,
                    options: [
                      { id: 'q2-a', text: { fr: '10' } },
                      { id: 'q2-b', text: { fr: '55' } },
                      { id: 'q2-c', text: { fr: 'Plus de 50' } },
                    ],
                  },
                ],
              },
            },
            module: { id: 'mod-001', title: { fr: 'Module 1' } },
            course: { id: 'course-001', title: { fr: 'Intro ARIS' } },
            enrollment: { id: 'enroll-001' },
            progress: { is_completed: false },
            prev: null,
            next: 'lesson-004',
          },
        },
        isLoading: false,
        mutate: vi.fn(),
      };
    }
    return { data: undefined, isLoading: false, mutate: vi.fn() };
  },
}));

// Mock next/link
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

// Mock utils
vi.mock('@/lib/utils', () => ({
  t: (text: any, lang = 'fr') => {
    if (typeof text === 'string') return text;
    if (text && typeof text === 'object') return text[lang] || text.fr || text.en || '';
    return '';
  },
  formatDuration: (m: number) => `${m}min`,
}));

// Now import the page component
import LessonPlayerPage from '@/app/learn/[lessonId]/page';
import { learningApi } from '@/lib/api';

/** Server answer for a submission: right answers are q1-b, and q2-b + q2-c */
function serverResult(answers: Record<string, string | string[]>) {
  const right: Record<string, string[]> = { q1: ['q1-b'], q2: ['q2-b', 'q2-c'] };
  const results = Object.keys(right).map((questionId) => {
    const answer = answers[questionId];
    const chosen = Array.isArray(answer) ? answer : answer ? [answer] : [];
    return {
    questionId,
    chosenOptionIds: chosen,
    correct: chosen.length === right[questionId].length && chosen.every((id) => right[questionId].includes(id)),
    correctOptionIds: right[questionId],
    ...(questionId === 'q1' ? { explanation: { fr: 'ARIS 3.0 est la version actuelle.' } } : {}),
    };
  });
  const correctCount = results.filter((r) => r.correct).length;
  const score = Math.round((correctCount / 2) * 100);
  return { data: { score, passed: score >= 70, passingScore: 70, correctCount, total: 2, results } };
}

describe('QuizEngine', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the quiz with first question', async () => {
    render(<LessonPlayerPage />);

    // Should show question counter
    await waitFor(() => {
      expect(screen.getByText('Question 1/2')).toBeInTheDocument();
    });
  });

  it('displays question text in French', async () => {
    render(<LessonPlayerPage />);

    await waitFor(() => {
      expect(screen.getByText(/version actuelle/)).toBeInTheDocument();
    });
  });

  it('shows answer options as clickable buttons', async () => {
    render(<LessonPlayerPage />);

    await waitFor(() => {
      expect(screen.getByText('ARIS 1.0')).toBeInTheDocument();
      expect(screen.getByText('ARIS 3.0')).toBeInTheDocument();
    });
  });

  it('selects an answer without revealing the correction', async () => {
    render(<LessonPlayerPage />);
    await waitFor(() => expect(screen.getByText('ARIS 3.0')).toBeInTheDocument());

    fireEvent.click(screen.getByText('ARIS 1.0'));

    expect(screen.getByRole('radio', { name: /ARIS 1.0/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText('ARIS 3.0 est la version actuelle.')).not.toBeInTheDocument();
  });

  it('lets the learner change an answer', async () => {
    render(<LessonPlayerPage />);
    await waitFor(() => expect(screen.getByText('ARIS 1.0')).toBeInTheDocument());

    fireEvent.click(screen.getByText('ARIS 1.0'));
    fireEvent.click(screen.getByText('ARIS 3.0'));

    expect(screen.getByRole('radio', { name: /ARIS 3.0/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /ARIS 1.0/ })).toHaveAttribute('aria-checked', 'false');
  });

  it('navigates between questions with "Suivant" and "Précédent"', async () => {
    render(<LessonPlayerPage />);
    await waitFor(() => expect(screen.getByText('Question 1/2')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Suivant'));
    expect(screen.getByText('Question 2/2')).toBeInTheDocument();
    expect(screen.getByText(/Combien de pays/)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Précédent'));
    expect(screen.getByText('Question 1/2')).toBeInTheDocument();
  });

  it('offers to submit on the last question, once something is answered', async () => {
    render(<LessonPlayerPage />);
    await waitFor(() => expect(screen.getByText('Suivant')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Suivant'));
    expect(screen.getByText('Valider le quiz (0/2)')).toBeDisabled();

    fireEvent.click(screen.getByText('55'));
    expect(screen.getByText('Valider le quiz (1/2)')).not.toBeDisabled();
  });

  it('sends the answers to the server and shows its score and correction', async () => {
    vi.mocked(learningApi.submitQuiz).mockImplementation(async (_t, _id, answers) => serverResult(answers));
    render(<LessonPlayerPage />);
    await waitFor(() => expect(screen.getByText('ARIS 3.0')).toBeInTheDocument());

    fireEvent.click(screen.getByText('ARIS 3.0'));
    fireEvent.click(screen.getByText('Suivant'));
    fireEvent.click(screen.getByText('55'));
    fireEvent.click(screen.getByText('Plus de 50'));
    await act(async () => { fireEvent.click(screen.getByText('Valider le quiz (2/2)')); });

    expect(learningApi.submitQuiz).toHaveBeenCalledWith('mock-token', 'lesson-003', { q1: 'q1-b', q2: ['q2-b', 'q2-c'] });
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('Félicitations !')).toBeInTheDocument();
    expect(screen.getByText('ARIS 3.0 est la version actuelle.')).toBeInTheDocument();
  });

  it('shows checkboxes for a question with several right answers', async () => {
    render(<LessonPlayerPage />);
    await waitFor(() => expect(screen.getByText('Suivant')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Suivant'));

    expect(screen.getByText('Plusieurs réponses possibles : cochez toutes les bonnes réponses.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('55'));
    fireEvent.click(screen.getByText('Plus de 50'));
    expect(screen.getByRole('checkbox', { name: /55/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('checkbox', { name: /Plus de 50/ })).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByText('55'));
    expect(screen.getByRole('checkbox', { name: /55/ })).toHaveAttribute('aria-checked', 'false');
  });

  it('shows a failing score and lets the learner retry', async () => {
    vi.mocked(learningApi.submitQuiz).mockImplementation(async (_t, _id, answers) => serverResult(answers));
    render(<LessonPlayerPage />);
    await waitFor(() => expect(screen.getByText('ARIS 1.0')).toBeInTheDocument());

    fireEvent.click(screen.getByText('ARIS 1.0'));
    fireEvent.click(screen.getByText('Suivant'));
    fireEvent.click(screen.getByText('10'));
    await act(async () => { fireEvent.click(screen.getByText('Valider le quiz (2/2)')); });

    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByText('Essayez encore')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Recommencer'));
    expect(screen.getByText('Question 1/2')).toBeInTheDocument();
  });

  it('explains when the learner must enroll first', async () => {
    vi.mocked(learningApi.submitQuiz).mockRejectedValue(Object.assign(new Error('x'), { code: 'NOT_ENROLLED' }));
    render(<LessonPlayerPage />);
    await waitFor(() => expect(screen.getByText('ARIS 1.0')).toBeInTheDocument());

    fireEvent.click(screen.getByText('ARIS 1.0'));
    fireEvent.click(screen.getByText('Suivant'));
    await act(async () => { fireEvent.click(screen.getByText('Valider le quiz (1/2)')); });

    expect(screen.getByRole('alert')).toHaveTextContent('Inscrivez-vous au cours pour passer ce quiz.');
  });

  it('renders one progress dot per question', async () => {
    render(<LessonPlayerPage />);
    await waitFor(() => expect(screen.getByText('Question 1/2')).toBeInTheDocument());

    expect(screen.getAllByRole('button', { name: /^Question \d\/2$/ })).toHaveLength(2);
  });
});
