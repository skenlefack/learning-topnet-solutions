// ============================================================================
// Topnet Academy mobile — content helpers and shapes of the API data
// ============================================================================
import { Brand } from '@/constants/theme';

export type LocalText = Record<string, string> | string | null | undefined;

export interface Category {
  id: string;
  slug: string;
  name: LocalText;
  description: LocalText;
  icon: string | null;
  color: string | null;
  course_count: number;
}

export interface CourseSummary {
  id: string;
  slug: string;
  title: LocalText;
  description: LocalText;
  level: string | null;
  estimated_hours: string | number | null;
  thumbnail_url: string | null;
  category_id: string | null;
  is_paid: boolean;
  module_count?: number;
  enrollment_count?: number;
}

export interface CourseModule {
  id: string;
  title: LocalText;
  description: LocalText;
  sort_order: number;
  estimated_minutes: number | null;
  lesson_count: number;
}

export interface CourseDetail extends CourseSummary {
  passing_score: number | null;
  prerequisites: LocalText;
  modules: CourseModule[];
}

export interface PopularPath {
  id: string;
  slug: string;
  rank: number;
  title: LocalText;
  description: LocalText;
  tags: string[];
  course_count: number;
  estimated_hours: string | number | null;
  learner_count: number | null;
}

export function text(value: LocalText, lang = 'fr'): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value[lang] || value.fr || value.en || Object.values(value)[0] || '';
}

/** Plain text from the HTML of rich descriptions */
export function plain(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hours(value: string | number | null | undefined): number {
  return Math.round(parseFloat(String(value ?? 0)) || 0);
}

export const LEVEL_LABELS: Record<string, string> = {
  beginner: 'Débutant',
  intermediate: 'Intermédiaire',
  advanced: 'Avancé',
  expert: 'Expert',
};

/** Cover colors per path theme, matched on the slug (same as the website) */
const PATH_THEMES: { match: RegExp; from: string; to: string; icon: string }[] = [
  { match: /ia-generative|intelligence-artificielle/, from: '#7C3AED', to: Brand.blue, icon: 'Sparkles' },
  { match: /full-stack|developpement-web/, from: '#0EA5E9', to: Brand.blue, icon: 'Code2' },
  { match: /marketing|digital/, from: '#EC4899', to: '#F97316', icon: 'Megaphone' },
  { match: /cyber/, from: Brand.green, to: Brand.night, icon: 'ShieldCheck' },
  { match: /donnees|bi-/, from: '#06B6D4', to: '#2563EB', icon: 'BarChart3' },
  { match: /mobile/, from: '#F97316', to: '#DB2777', icon: 'Smartphone' },
  { match: /bureautique/, from: '#22C55E', to: '#15803D', icon: 'FileSpreadsheet' },
  { match: /design/, from: '#F43F5E', to: '#A855F7', icon: 'Palette' },
  { match: /cloud/, from: '#38BDF8', to: '#6366F1', icon: 'Cloud' },
];

export function pathTheme(slug: string) {
  return PATH_THEMES.find((t) => t.match.test(slug)) ?? { from: Brand.blue, to: Brand.night, icon: 'GraduationCap' };
}

/**
 * HTML for a lesson body: kept as is when it is already HTML; plain text
 * (practical work: blank-line paragraphs, "1." / "-" lists, **bold**) is
 * turned into paragraphs and lists
 */
export function lessonHtml(value: string): string {
  // Bodies may keep literal "\n" between their HTML blocks
  if (/<(p|div|ul|ol|h[1-6]|table|br|pre)\b/i.test(value)) return value.replace(/>\s*(\n)+\s*</g, '>\n<');
  const inline = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  return value
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split('\n').filter((l) => l.trim());
      if (lines.length && lines.every((l) => /^\s*\d+[.)]\s/.test(l))) {
        return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)]\s/, ''))}</li>`).join('')}</ol>`;
      }
      if (lines.length && lines.every((l) => /^\s*[-•*]\s/.test(l))) {
        return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-•*]\s/, ''))}</li>`).join('')}</ul>`;
      }
      return `<p>${lines.map(inline).join('<br>')}</p>`;
    })
    .join('');
}
