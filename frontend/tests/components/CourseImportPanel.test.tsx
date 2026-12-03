// ============================================================================
// Topnet Solutions Academy — Component Test: CourseImportPanel
// File → preview → course, modules and lessons created through the API
// ============================================================================
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({
  create: vi.fn(),
  createModule: vi.fn(),
  createLesson: vi.fn(),
  uploadLessonFile: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  courseApi: api,
  categoryApi: { list: vi.fn().mockResolvedValue({ data: [{ id: 'cat-1', name: { fr: 'Génie logiciel' } }] }) },
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ token: 'test-token' }) }));
vi.mock('react-hot-toast', () => ({ __esModule: true, default: { success: vi.fn(), error: vi.fn() } }));

import CourseImportPanel from '@/app/admin/_components/CourseImportPanel';

const COURSE = `# COURS : Modélisation UML
Slug : modelisation-uml
Niveau : Débutant
Catégorie : Génie logiciel
Tarif : Payant – 5000 XAF

## MODULE 1 : Introduction (45 min)
### LEÇON 1.1 : Pourquoi modéliser ? [Texte – 15 min]
Du **texte**.
### LEÇON 1.2 : Quiz [Quiz – 5 min]
Q1. Deux plus deux ?
- [ ] 3
- [x] 4
`;

const upload = (container: HTMLElement, text: string) => {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File([text], 'uml.md', { type: 'text/markdown' })] } });
};

describe('CourseImportPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.create.mockResolvedValue({ data: { id: 'course-1' } });
    api.createModule.mockResolvedValue({ data: { id: 'module-1' } });
    api.createLesson.mockResolvedValue({ data: { id: 'lesson-x' } });
  });

  it('previews the file and creates the draft course, its module and lessons', async () => {
    const onDone = vi.fn();
    const { container } = render(<CourseImportPanel onBack={vi.fn()} onDone={onDone} />);
    upload(container, COURSE);

    await screen.findByText('Modélisation UML');
    expect(screen.getByText('5 000 XAF')).toBeInTheDocument();
    await screen.findByText('Génie logiciel');

    fireEvent.click(screen.getByRole('button', { name: /Créer le cours/ }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());

    expect(api.create).toHaveBeenCalledWith('test-token', expect.objectContaining({
      title: { fr: 'Modélisation UML' }, slug: 'modelisation-uml', status: 'draft',
      isPaid: true, price: 5000, categoryId: 'cat-1',
    }));
    expect(api.createModule).toHaveBeenCalledWith('test-token', expect.objectContaining({
      courseId: 'course-1', title: { fr: 'Introduction' }, estimatedMinutes: 45, sortOrder: 0,
    }));
    const lessons = api.createLesson.mock.calls.map((c) => c[1]);
    expect(lessons[0]).toMatchObject({ moduleId: 'module-1', type: 'text', content: { body: { fr: '<p>Du <strong>texte</strong>.</p>' } }, durationMinutes: 15 });
    expect(lessons[1]).toMatchObject({ type: 'quiz', sortOrder: 1 });
    expect(lessons[1].content.questions[0].options[1]).toMatchObject({ isCorrect: true, text: { fr: '4' } });
  });

  it('lists the errors and blocks the creation', async () => {
    const { container } = render(<CourseImportPanel onBack={vi.fn()} onDone={vi.fn()} />);
    upload(container, '# COURS : Sans module\nNiveau : Facile');

    await screen.findByText(/Niveau « Facile » inconnu/);
    expect(screen.getByText(/Aucun module/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Créer le cours/ })).toBeDisabled();
    expect(api.create).not.toHaveBeenCalled();
  });
});
