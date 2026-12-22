// ============================================================================
// Lesson chunker — cuts a lesson into passages the tutor can retrieve
//
// Pure functions: the indexer loads the lessons, these turn their content
// (HTML for text lessons, plain text for practical work, a description for
// videos) into passages of a few paragraphs, each under its section heading.
// Quizzes are never indexed: the tutor must not know the answers.
// ============================================================================

export interface LessonInput {
  type: string;
  content: any;
}

export interface Chunk {
  index: number;
  heading: string | null;
  text: string;
}

interface Block {
  kind: 'heading' | 'text' | 'code';
  text: string;
}

/** A passage aims at this many characters, and never exceeds MAX_CHARS */
export const TARGET_CHARS = 1200;
export const MAX_CHARS = 2000;
/** A short last block is repeated at the start of the next passage, for context */
const OVERLAP_MAX = 300;
const HEADING_MAX = 120;

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»',
  hellip: '…', mdash: '—', ndash: '–', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, '');
}

function localized(value: any): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value.fr || value.en || Object.values(value).find((v) => typeof v === 'string') as string || '';
}

const MARK_HEADING = '\u0001';
const MARK_CODE = '\u0002';

/** HTML of a text lesson → headings, paragraphs and code blocks */
export function htmlToBlocks(html: string): Block[] {
  const codes: string[] = [];
  let s = html.replace(/\r\n?/g, '\n');

  // Code blocks keep their line breaks: set them aside first
  s = s.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_m, inner: string) => {
    codes.push(decodeEntities(stripTags(inner.replace(/<br\s*\/?>/gi, '\n'))).replace(/^\n+|\s+$/g, ''));
    return `\n${MARK_CODE}${codes.length - 1}\n`;
  });

  // Headings: real ones, and paragraphs made only of a short bold text
  s = s.replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, (_m, inner: string) => `\n${MARK_HEADING}${stripTags(inner)}\n`);
  s = s.replace(/<p[^>]*>\s*<(strong|b)>([^<]*)<\/\1>\s*:?\s*<\/p>/gi, (m, _tag, inner: string) =>
    (inner.trim().length <= HEADING_MAX ? `\n${MARK_HEADING}${inner}\n` : m));

  s = s
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_m, inner: string) => `\`${stripTags(inner)}\``)
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/t[dh]>\s*<t[dh][^>]*>/gi, ' | ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|table|ul|ol|blockquote|section|h[1-6])>/gi, '\n');
  s = decodeEntities(stripTags(s));

  const blocks: Block[] = [];
  for (const raw of s.split('\n')) {
    const line = raw.replace(/[ \t ]+/g, ' ').trim();
    if (!line) continue;
    if (line.startsWith(MARK_HEADING)) {
      const text = line.slice(1).trim().replace(/\s*:$/, '');
      if (text) blocks.push({ kind: 'heading', text });
    } else if (line.startsWith(MARK_CODE)) {
      const code = codes[Number(line.slice(1))];
      if (code) blocks.push({ kind: 'code', text: code });
    } else {
      blocks.push({ kind: 'text', text: line });
    }
  }
  return blocks;
}

/** Plain text (practical work): paragraphs are separated by blank lines */
export function plainToBlocks(text: string): Block[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => ({ kind: 'text' as const, text: p }));
}

function looksLikeHtml(text: string): boolean {
  return /<(p|div|ul|ol|li|h[1-6]|pre|table|br)\b/i.test(text);
}

/** Text of a block too long for one passage, cut at line or sentence ends */
function splitLong(block: Block): Block[] {
  if (block.text.length <= MAX_CHARS) return [block];
  const pieces = block.kind === 'code'
    ? block.text.split('\n')
    : block.text.split(/(?<=[.!?;:])\s+|\n/);
  const out: Block[] = [];
  let current = '';
  for (const piece of pieces) {
    // A single piece longer than the limit (a minified line) is cut as is
    for (let i = 0; i < piece.length; i += MAX_CHARS) {
      const part = piece.slice(i, i + MAX_CHARS);
      const joined = current ? `${current}${block.kind === 'code' ? '\n' : ' '}${part}` : part;
      if (joined.length > TARGET_CHARS && current) {
        out.push({ kind: block.kind, text: current });
        current = part;
      } else {
        current = joined;
      }
    }
  }
  if (current) out.push({ kind: block.kind, text: current });
  return out;
}

function render(block: Block): string {
  return block.kind === 'code' ? `\`\`\`\n${block.text}\n\`\`\`` : block.text;
}

/** Blocks → passages of about TARGET_CHARS, each kept under its section heading */
export function chunkBlocks(blocks: Block[]): Chunk[] {
  const chunks: Chunk[] = [];
  let heading: string | null = null;
  let parts: string[] = [];
  let size = 0;
  let fresh = 0; // blocks added since the passage started (not counting the overlap)

  const flush = (keepOverlap: boolean) => {
    if (fresh > 0) chunks.push({ index: chunks.length, heading, text: parts.join('\n') });
    const last = parts[parts.length - 1];
    parts = keepOverlap && fresh > 0 && last && last.length <= OVERLAP_MAX ? [last] : [];
    size = parts.reduce((n, p) => n + p.length + 1, 0);
    fresh = 0;
  };

  for (const block of blocks) {
    if (block.kind === 'heading') {
      flush(false);
      heading = block.text;
      continue;
    }
    for (const piece of splitLong(block)) {
      const text = render(piece);
      if (fresh > 0 && size + text.length > TARGET_CHARS) flush(true);
      parts.push(text);
      size += text.length + 1;
      fresh++;
    }
  }
  flush(false);
  return chunks;
}

/** Passages of a lesson; none for quizzes, replays and documents without text */
export function chunkLesson(lesson: LessonInput): Chunk[] {
  const content = lesson.content || {};
  switch (lesson.type) {
    case 'text':
    case 'practical': {
      const body = localized(content.body);
      if (!body.trim()) return [];
      return chunkBlocks(looksLikeHtml(body) ? htmlToBlocks(body) : plainToBlocks(body));
    }
    case 'video': {
      const description = localized(content.description).trim();
      return description ? chunkBlocks([{ kind: 'text', text: `Vidéo : ${description}` }]) : [];
    }
    default:
      return [];
  }
}

export interface ChunkContext {
  course: string;
  module: string;
  lesson: string;
}

/** The text actually embedded: where the passage sits in the path, then the passage */
export function embedText(chunk: Chunk, ctx: ChunkContext): string {
  const where = [ctx.course, ctx.module, ctx.lesson, chunk.heading].filter(Boolean).join(' > ');
  return `${where}\n${chunk.text}`;
}
