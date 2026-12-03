// ============================================================================
// Topnet Solutions Academy — The downloadable course template imports cleanly
// ============================================================================
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { parseCourseText } from '@/lib/courseImport';

describe('public/modele-cours.md', () => {
  it('has no error and every lesson type', () => {
    const { course, issues } = parseCourseText(readFileSync(resolve(__dirname, '../../public/modele-cours.md'), 'utf-8'));
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
    const types = new Set(course.modules.flatMap((m) => m.lessons.map((l) => l.type)));
    expect([...types].sort()).toEqual(['document', 'practical', 'quiz', 'text', 'video']);
    expect(course.modules[1].lessons[1].quiz?.questions[0].options[1].text.en).toBe('An external role that interacts with the system');
  });
});
