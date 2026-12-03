// ============================================================================
// Topnet Solutions Academy — Course import from the writing format
// A course is written once in a text file (or Word, read as raw text):
//
//   # COURS : Modélisation UML
//   Slug : modelisation-uml          Niveau : Débutant      Tarif : Payant – 5000 XAF
//   ## Résumé        FR : … / EN : …
//   ## Description   [FR] … [EN] …   (light Markdown)
//   ## MODULE 1 : Introduction (45 min)
//   ### LEÇON 1.1 : Pourquoi modéliser ? [Texte – 15 min]
//
// parseCourseText() turns it into the course / modules / lessons the admin
// API creates, plus the problems found, with their line numbers.
// ============================================================================
import { parseQuizText, quizProblems, type LessonQuiz } from '@/app/admin/_components/LessonQuizEditor';

export type ImportLang = 'fr' | 'en' | 'pt' | 'ar';
export type LangText = Partial<Record<ImportLang, string>>;
export type ImportLessonType = 'text' | 'video' | 'document' | 'quiz' | 'practical';

export interface ImportLesson {
  line: number;
  title: LangText;
  type: ImportLessonType;
  durationMinutes?: number;
  /** HTML for a text lesson, plain text for a practical one, summary of a video */
  body?: LangText;
  videoUrl?: string;
  /** Document lesson: name of the file to attach */
  fileName?: string;
  quiz?: LessonQuiz;
}

export interface ImportModule {
  line: number;
  title: LangText;
  estimatedMinutes?: number;
  lessons: ImportLesson[];
}

export interface ImportedCourse {
  title: LangText;
  slug: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'expert';
  category?: string;
  estimatedHours?: number;
  passingScore: number;
  tags: string[];
  isPaid: boolean;
  /** Unit price in XAF; null = sold only through offers */
  price: number | null;
  imageName?: string;
  /** Short summary shown in the course header */
  summary: LangText;
  descriptionHtml: LangText;
  modules: ImportModule[];
}

export type ImportIssueCode =
  | 'noTitle' | 'noSlug' | 'badSlug' | 'badLevel' | 'badPrice' | 'badNumber' | 'unknownSection'
  | 'noModules' | 'emptyModule' | 'lessonOutsideModule' | 'badLessonHeader' | 'unknownType'
  | 'videoPending' | 'badVideoUrl' | 'documentFile' | 'quizEmpty' | 'quizIncomplete';

export interface ImportIssue {
  line: number;
  level: 'error' | 'warning';
  code: ImportIssueCode;
  /** Value shown in the message (lesson title, wrong value…) */
  detail?: string;
}

const LANGS: ImportLang[] = ['fr', 'en', 'pt', 'ar'];

/** Lowercase, no accents, single spaces: keys and keywords compare loosely */
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function slugify(text: string): string {
  return norm(text).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 200);
}

const LEVELS: Record<string, ImportedCourse['level']> = {
  debutant: 'beginner', beginner: 'beginner', iniciante: 'beginner',
  intermediaire: 'intermediate', intermediate: 'intermediate', intermedio: 'intermediate',
  avance: 'advanced', advanced: 'advanced', avancado: 'advanced',
  expert: 'expert', especialista: 'expert',
};

const LESSON_TYPES: Record<string, ImportLessonType> = {
  texte: 'text', text: 'text', texto: 'text',
  video: 'video',
  document: 'document', doc: 'document', documento: 'document', pdf: 'document', fichier: 'document',
  quiz: 'quiz', qcm: 'quiz', test: 'quiz', evaluation: 'quiz',
  pratique: 'practical', practical: 'practical', tp: 'practical', exercice: 'practical', pratica: 'practical',
};

/** "15 min", "1 h", "1 h 30", "1h30" → minutes */
export function parseMinutes(value: string): number | undefined {
  const v = norm(value);
  const h = /(\d+(?:[.,]\d+)?)\s*h(?:eures?|ours?|r?s?)?\s*(\d+)?/.exec(v);
  if (h) return Math.round(parseFloat(h[1].replace(',', '.')) * 60 + (h[2] ? parseInt(h[2], 10) : 0)) || undefined;
  const m = /(\d+)/.exec(v);
  return m ? parseInt(m[1], 10) || undefined : undefined;
}

// ---------------------------------------------------------------------------
// Light Markdown → HTML (lesson bodies, description)
// ---------------------------------------------------------------------------

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function inline(text: string): string {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, '<img src="$2" alt="$1" />')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_([^_\s][^_]*)_(?!\w)/g, '$1<em>$2</em>');
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;

export function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let para: string[] = [];
  let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
  let table: string[][] | null = null;

  const flushPara = () => { if (para.length) out.push(`<p>${para.map(inline).join('<br />')}</p>`); para = []; };
  const flushList = () => {
    if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`);
    list = null;
  };
  const flushTable = () => {
    if (table?.length) {
      const [head, ...rows] = table;
      out.push(`<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead>`
        + `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    }
    table = null;
  };
  const flushAll = () => { flushPara(); flushList(); flushTable(); };
  const nextNonBlank = (i: number) => { for (let j = i + 1; j < lines.length; j++) if (lines[j].trim()) return lines[j]; return ''; };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      flushAll();
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith('```'); i++) code.push(lines[i]);
      out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }
    if (!trimmed) {
      // A list written with blank lines between items (Word) stays one list
      const next = nextNonBlank(i);
      const sameList = list && (list.tag === 'ul' ? BULLET.test(next) : NUMBERED.test(next));
      if (!sameList) flushAll();
      continue;
    }
    const heading = /^(#{3,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      flushAll();
      const level = Math.min(6, heading[1].length === 3 ? 3 : heading[1].length - 1);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    if (trimmed.startsWith('|')) {
      flushPara(); flushList();
      const cells = trimmed.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue; // | --- | --- |
      (table ??= []).push(cells);
      continue;
    }
    flushTable();
    const bullet = BULLET.exec(line);
    const numbered = !bullet && NUMBERED.exec(line);
    if (bullet || numbered) {
      flushPara();
      const tag = bullet ? 'ul' : 'ol';
      if (list && list.tag !== tag) flushList();
      (list ??= { tag, items: [] }).items.push((bullet || numbered as RegExpExecArray)[1]);
      continue;
    }
    if (trimmed.startsWith('>')) {
      flushAll();
      out.push(`<blockquote><p>${inline(trimmed.replace(/^>\s?/, ''))}</p></blockquote>`);
      continue;
    }
    flushList();
    para.push(trimmed);
  }
  flushAll();
  return out.join('\n');
}

// ---------------------------------------------------------------------------
// Course file
// ---------------------------------------------------------------------------

const COURSE_RE = /^#\s+(?:COURS|COURSE|CURSO)\s*:\s*(.+)$/i;
const MODULE_RE = /^##\s+(?:MODULE|M[OÓ]DULO)\s*[\d.]*\s*[:–—-]\s*(.+)$/i;
const LESSON_RE = /^###\s+(?:LE[ÇC]ON|LESSON|LI[ÇC][ÃA]O)\b\s*[\d.]*\s*[:–—-]?\s*(.*)$/i;
const SECTION_RE = /^##\s+(.+)$/;
const LANG_MARK_RE = /^\[(FR|EN|PT|AR)\]\s*(.*)$/i;
const LANG_LINE_RE = /^(FR|EN|PT|AR)\s*:\s*(.*)$/i;
const TITLE_TR_RE = /^Titre\s*\(?\s*(EN|PT|AR)\s*\)?\s*:\s*(.+)$/i;
const KEY_VALUE_RE = /^([^:]{2,40}?)\s*:\s*(.*)$/;

/** Text split by [FR] / [EN] markers (text before any marker is French) */
function byLanguage(lines: string[]): Partial<Record<ImportLang, string[]>> {
  const parts: Partial<Record<ImportLang, string[]>> = {};
  let lang: ImportLang = 'fr';
  for (const line of lines) {
    const mark = LANG_MARK_RE.exec(line.trim());
    if (mark) {
      lang = mark[1].toLowerCase() as ImportLang;
      if (mark[2]) (parts[lang] ??= []).push(mark[2]);
      continue;
    }
    (parts[lang] ??= []).push(line);
  }
  return parts;
}

function mapLangs(parts: Partial<Record<ImportLang, string[]>>, render: (text: string) => string): LangText {
  const out: LangText = {};
  for (const lang of LANGS) {
    const text = parts[lang]?.join('\n').trim();
    if (text) out[lang] = render(text);
  }
  return out;
}

export function parseCourseText(raw: string): { course: ImportedCourse; issues: ImportIssue[] } {
  const issues: ImportIssue[] = [];
  const issue = (line: number, level: ImportIssue['level'], code: ImportIssueCode, detail?: string) =>
    issues.push({ line, level, code, detail });

  const course: ImportedCourse = {
    title: {}, slug: '', level: 'beginner', passingScore: 70, tags: [],
    isPaid: false, price: null, summary: {}, descriptionHtml: {}, modules: [],
  };
  const descriptionLines: string[] = [];
  let section: 'header' | 'summary' | 'description' | 'module' | 'lesson' | 'other' = 'header';
  let summaryLang: ImportLang | null = null;
  let currentModule: ImportModule | null = null;
  let lesson: (ImportLesson & { raw: string[] }) | null = null;
  let titleLine = 0;

  const finishLesson = () => {
    if (!lesson) return;
    const { raw: body, ...done } = lesson;
    finalizeLesson(done, body, issue);
    currentModule?.lessons.push(done);
    lesson = null;
  };

  const lines = raw.replace(/\r\n?/g, '\n').replace(/ /g, ' ').split('\n');
  lines.forEach((rawLine, idx) => {
    const n = idx + 1;
    const line = rawLine.replace(/\s+$/, '');
    const trimmed = line.trim();

    if (/^-{3,}$/.test(trimmed) || /^_{3,}$/.test(trimmed)) return; // separators

    // ---- Structure ----
    const courseTitle = COURSE_RE.exec(trimmed);
    if (courseTitle) {
      course.title.fr = courseTitle[1].trim();
      titleLine = n;
      section = 'header';
      return;
    }
    const lessonHead = LESSON_RE.exec(trimmed);
    if (lessonHead) {
      finishLesson();
      section = 'lesson';
      const bracket = /^(.*?)\s*\[([^\]]+)\]\s*$/.exec(lessonHead[1]);
      if (!currentModule) issue(n, 'error', 'lessonOutsideModule', lessonHead[1]);
      if (!bracket) {
        issue(n, 'error', 'badLessonHeader', lessonHead[1]);
        lesson = { line: n, title: { fr: lessonHead[1].trim() }, type: 'text', raw: [] };
        return;
      }
      const [typeWord, ...rest] = bracket[2].split(/\s*[–—,;-]\s*/);
      const type = LESSON_TYPES[norm(typeWord)];
      if (!type) issue(n, 'error', 'unknownType', typeWord);
      lesson = {
        line: n,
        title: { fr: bracket[1].trim() },
        type: type || 'text',
        durationMinutes: rest.length ? parseMinutes(rest.join(' ')) : undefined,
        raw: [],
      };
      return;
    }
    const moduleHead = MODULE_RE.exec(trimmed);
    if (moduleHead) {
      finishLesson();
      section = 'module';
      const withDuration = /^(.*?)\s*\(([^)]*\d[^)]*)\)\s*$/.exec(moduleHead[1]);
      currentModule = {
        line: n,
        title: { fr: (withDuration ? withDuration[1] : moduleHead[1]).trim() },
        estimatedMinutes: withDuration ? parseMinutes(withDuration[2]) : undefined,
        lessons: [],
      };
      course.modules.push(currentModule);
      return;
    }
    const sectionHead = SECTION_RE.exec(trimmed);
    if (sectionHead) {
      finishLesson();
      currentModule = null;
      const name = norm(sectionHead[1]);
      if (/^(resume|summary|resumo)$/.test(name)) section = 'summary';
      else if (/^(description|descricao)$/.test(name)) section = 'description';
      else { section = 'other'; issue(n, 'warning', 'unknownSection', sectionHead[1]); }
      summaryLang = null;
      return;
    }

    // ---- Title translations (course, module or lesson) ----
    const titleTr = TITLE_TR_RE.exec(trimmed);
    if (titleTr && section !== 'description') {
      const target = section === 'lesson' && lesson ? lesson.title : section === 'module' && currentModule ? currentModule.title : course.title;
      target[titleTr[1].toLowerCase() as ImportLang] = titleTr[2].trim();
      return;
    }

    // ---- Content ----
    switch (section) {
      case 'header': {
        const kv = KEY_VALUE_RE.exec(trimmed);
        if (kv) applyHeaderField(course, norm(kv[1]), kv[2].trim(), n, issue);
        return;
      }
      case 'summary': {
        const tr = LANG_LINE_RE.exec(trimmed);
        if (tr) {
          summaryLang = tr[1].toLowerCase() as ImportLang;
          course.summary[summaryLang] = tr[2].trim();
        } else if (trimmed) {
          const lang = summaryLang ?? 'fr';
          course.summary[lang] = `${course.summary[lang] ?? ''} ${trimmed}`.trim();
        }
        return;
      }
      case 'description':
        descriptionLines.push(line);
        return;
      case 'lesson':
        lesson?.raw.push(line);
        return;
      default:
        return; // module lines outside a lesson, unknown sections
    }
  });
  finishLesson();

  course.descriptionHtml = mapLangs(byLanguage(descriptionLines), markdownToHtml);

  // ---- Checks ----
  if (!course.title.fr) issue(1, 'error', 'noTitle');
  if (!course.slug && course.title.fr) {
    course.slug = slugify(course.title.fr);
    issue(titleLine || 1, 'warning', 'noSlug', course.slug);
  }
  if (course.slug && !/^[a-z0-9-]{3,255}$/.test(course.slug)) issue(titleLine || 1, 'error', 'badSlug', course.slug);
  if (course.modules.length === 0) issue(1, 'error', 'noModules');
  for (const m of course.modules) {
    if (m.lessons.length === 0) issue(m.line, 'warning', 'emptyModule', m.title.fr);
  }
  issues.sort((a, b) => a.line - b.line);
  return { course, issues };
}

function applyHeaderField(
  course: ImportedCourse,
  key: string,
  value: string,
  line: number,
  issue: (line: number, level: ImportIssue['level'], code: ImportIssueCode, detail?: string) => void,
) {
  if (!value) return;
  switch (key) {
    case 'slug':
    case 'adresse':
      course.slug = value.toLowerCase();
      return;
    case 'niveau':
    case 'level':
    case 'nivel': {
      const level = LEVELS[norm(value)];
      if (level) course.level = level;
      else issue(line, 'error', 'badLevel', value);
      return;
    }
    case 'categorie':
    case 'category':
    case 'categoria':
      course.category = value;
      return;
    case 'duree':
    case 'duration':
    case 'duracao': {
      const minutes = parseMinutes(value);
      if (minutes) course.estimatedHours = Math.round((minutes / 60) * 10) / 10;
      else issue(line, 'error', 'badNumber', value);
      return;
    }
    case 'score de reussite':
    case 'note de reussite':
    case 'passing score': {
      const score = parseInt(value, 10);
      if (score >= 0 && score <= 100) course.passingScore = score;
      else issue(line, 'error', 'badNumber', value);
      return;
    }
    case 'mots-cles':
    case 'mots cles':
    case 'tags':
    case 'keywords':
      course.tags = value.split(/[,;]/).map((tag) => tag.trim().toLowerCase()).filter(Boolean);
      return;
    case 'tarif':
    case 'prix':
    case 'price': {
      const v = norm(value);
      if (/^(gratuit|free|gratuito)/.test(v)) {
        course.isPaid = false;
        course.price = null;
        return;
      }
      course.isPaid = true;
      const amount = /(\d[\d\s.]*)/.exec(v);
      course.price = amount ? parseInt(amount[1].replace(/[\s.]/g, ''), 10) || null : null;
      if (!/^(payant|paid|pago)/.test(v) && !amount) issue(line, 'error', 'badPrice', value);
      return;
    }
    case 'image':
      course.imageName = value;
      return;
    default:
      return; // free notes in the header are ignored
  }
}

function finalizeLesson(
  lesson: ImportLesson,
  body: string[],
  issue: (line: number, level: ImportIssue['level'], code: ImportIssueCode, detail?: string) => void,
) {
  const name = lesson.title.fr;
  switch (lesson.type) {
    case 'text':
      lesson.body = mapLangs(byLanguage(body), markdownToHtml);
      return;
    case 'practical':
      lesson.body = mapLangs(byLanguage(body), (text) => text);
      return;
    case 'video': {
      const rest: string[] = [];
      for (const line of body) {
        const link = /^\s*(?:Lien|Link|URL|Vid[ée]o)\s*:\s*(.+)$/i.exec(line);
        const summary = /^\s*(?:R[ée]sum[ée]|Summary|Resumo)\s*:\s*(.*)$/i.exec(line);
        // "[À COMPLÉTER]": the video is still to be shot
        if (link) lesson.videoUrl = /^\[.*\]$/.test(link[1].trim()) ? undefined : link[1].trim();
        else rest.push(summary ? summary[1] : line);
      }
      const text = mapLangs(byLanguage(rest), (t) => t);
      if (Object.keys(text).length) lesson.body = text;
      if (!lesson.videoUrl) issue(lesson.line, 'warning', 'videoPending', name);
      else if (!/^https?:\/\/\S+$/i.test(lesson.videoUrl)) issue(lesson.line, 'error', 'badVideoUrl', lesson.videoUrl);
      return;
    }
    case 'document': {
      for (const line of body) {
        const file = /^\s*(?:Fichier|File|Arquivo)\s*:\s*(.+)$/i.exec(line);
        if (file) lesson.fileName = file[1].trim();
      }
      issue(lesson.line, 'warning', 'documentFile', lesson.fileName || name);
      return;
    }
    case 'quiz': {
      let passingScore = 70;
      const questionsText: string[] = [];
      for (const line of body) {
        const score = /^\s*(?:Note|Score) de r[ée]ussite\s*:\s*(\d+)/i.exec(line) || /^\s*Passing score\s*:\s*(\d+)/i.exec(line);
        if (score) passingScore = Math.min(100, parseInt(score[1], 10));
        else questionsText.push(line);
      }
      lesson.quiz = { passingScore, questions: parseQuizText(questionsText.join('\n')) };
      const problems = quizProblems(lesson.quiz);
      if (problems[0] === 'empty') issue(lesson.line, 'error', 'quizEmpty', name);
      else if (problems.length) issue(lesson.line, 'error', 'quizIncomplete', `${name} (Q${problems.join(', Q')})`);
      return;
    }
  }
}
