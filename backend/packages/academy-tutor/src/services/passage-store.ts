// ============================================================================
// Passage store — in-memory semantic search over the indexed passages
//
// A path holds a few thousand passages: their vectors fit in a few MB, so the
// search is a plain cosine similarity in memory (no vector database). A small
// bonus for the question's exact words helps with code names (useEffect,
// git rebase) that vectors alone can miss. Pure: the route loads the rows.
// ============================================================================

export interface PassageMeta {
  id: string;
  heading: string | null;
  text: string;
  lesson: { id: string; title: string; type: string; sortOrder: number };
  module: { title: string; sortOrder: number };
  course: { id: string; title: string; slug: string; sortOrder: number };
}

export interface StoredPassage extends PassageMeta {
  vector: ArrayLike<number>;
}

export interface PassageHit extends PassageMeta {
  score: number;
}

export interface SearchOptions {
  /** Number of passages returned */
  k?: number;
  /** Passages kept per lesson, so one long lesson does not fill the answer */
  perLesson?: number;
  /** The course the learner is in: its passages rank a little higher */
  courseId?: string;
}

const WORD_BONUS = 0.06;
const COURSE_BONUS = 0.03;

const STOPWORDS = new Set([
  'les', 'des', 'une', 'pour', 'par', 'sur', 'avec', 'dans', 'est', 'que', 'qui', 'quoi', 'comment',
  'pourquoi', 'quand', 'faire', 'fait', 'mon', 'mes', 'son', 'ses', 'cette', 'ces', 'pas', 'plus',
  'entre', 'difference', 'quel', 'quelle', 'quels', 'quelles', 'veut', 'dire', 'peut', 'aux', 'the', 'and',
]);

export function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** The question's meaningful words: 3 letters or more, or code-like (c#, .env) */
export function queryWords(query: string): string[] {
  const words = fold(query).split(/[^a-z0-9_#.+\-]+/).map((w) => w.replace(/^[.\-]+|[.\-]+$/g, ''));
  return [...new Set(words.filter((w) => (w.length >= 3 || /[#+.]/.test(w)) && !STOPWORDS.has(w)))];
}

function normalized(vector: ArrayLike<number>): Float32Array {
  const v = Float32Array.from(vector);
  let norm = 0;
  for (let i = 0; i < v.length; i++) norm += v[i] * v[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= norm;
  return v;
}

export class PassageStore {
  private readonly items: Array<{ meta: PassageMeta; vector: Float32Array; folded: string }>;
  readonly dims: number;

  constructor(passages: StoredPassage[]) {
    this.dims = passages[0]?.vector.length ?? 0;
    this.items = passages
      .filter((p) => p.vector.length === this.dims)
      .map(({ vector, ...meta }) => ({
        meta,
        vector: normalized(vector),
        folded: fold(`${meta.lesson.title} ${meta.heading ?? ''} ${meta.text}`),
      }));
  }

  get size(): number {
    return this.items.length;
  }

  search(queryVector: ArrayLike<number>, query: string, opts: SearchOptions = {}): PassageHit[] {
    const { k = 6, perLesson = 2, courseId } = opts;
    if (!this.items.length || queryVector.length !== this.dims) return [];
    const q = normalized(queryVector);
    const words = queryWords(query);

    const scored = this.items.map((item) => {
      let score = 0;
      for (let i = 0; i < q.length; i++) score += q[i] * item.vector[i];
      if (words.length) score += WORD_BONUS * (words.filter((w) => item.folded.includes(w)).length / words.length);
      if (courseId && item.meta.course.id === courseId) score += COURSE_BONUS;
      return { item, score };
    }).sort((a, b) => b.score - a.score);

    const perLessonCount = new Map<string, number>();
    const hits: PassageHit[] = [];
    for (const { item, score } of scored) {
      const n = perLessonCount.get(item.meta.lesson.id) ?? 0;
      if (n >= perLesson) continue;
      perLessonCount.set(item.meta.lesson.id, n + 1);
      hits.push({ ...item.meta, score: Math.round(score * 1000) / 1000 });
      if (hits.length >= k) break;
    }
    return hits;
  }
}
