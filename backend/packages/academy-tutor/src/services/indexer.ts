// ============================================================================
// Indexer — keeps tutor_chunks in step with the lessons of the tutored paths
//
// Every lesson is cut into passages; a passage whose text (and model) did not
// change keeps its vector, the others are embedded again, and the passages of
// removed lessons or courses are deleted. Re-running it is cheap and safe.
// ============================================================================
import { createHash } from 'crypto';
import { query, transaction } from '@topnet-academy/shared';
import { chunkLesson, embedText } from './chunker';
import type { Embedder } from './embedder';
import type { StoredPassage } from './passage-store';

const TITLE = (alias: string) => `COALESCE(${alias}.title->>'fr', ${alias}.title->>'en', '')`;

/** Embedded and written this many passages at a time */
const WRITE_BATCH = 32;

export interface IndexStats {
  courses: number;
  lessons: number;
  passages: number;
  embedded: number;
  deleted: number;
  durationMs: number;
}

export type IndexProgress = (done: number, total: number) => void;

/** Published courses of the tutored categories, matched by their French name */
export async function tutoredCourseIds(categories: string[]): Promise<string[]> {
  const rows = await query<{ id: string }>(
    `SELECT c.id FROM academy_core.courses c
     JOIN academy_core.course_categories k ON k.id = c.category_id
     WHERE k.name->>'fr' = ANY($1) AND c.status = 'published'`,
    [categories],
  );
  return rows.map((r) => r.id);
}

export async function reindex(embedder: Embedder, categories: string[], onProgress?: IndexProgress): Promise<IndexStats> {
  const started = Date.now();
  const courseIds = await tutoredCourseIds(categories);
  // A misspelt category must not wipe the whole index
  if (!courseIds.length) throw new Error(`No published course in the categories: ${categories.join(', ')}`);
  const lessons = courseIds.length
    ? await query<any>(
      `SELECT l.id, l.type, l.content, m.course_id,
              ${TITLE('l')} AS lesson_title, ${TITLE('m')} AS module_title, ${TITLE('c')} AS course_title
       FROM academy_core.lessons l
       JOIN academy_core.modules m ON m.id = l.module_id
       JOIN academy_core.courses c ON c.id = m.course_id
       WHERE m.course_id = ANY($1)`,
      [courseIds],
    )
    : [];

  const existing = new Map<string, string>();
  for (const r of await query<any>(`SELECT lesson_id, chunk_index, content_hash FROM academy_core.tutor_chunks`)) {
    existing.set(`${r.lesson_id}:${r.chunk_index}`, r.content_hash);
  }

  // Every passage of the path, and those whose vector must be computed
  const wanted = new Set<string>();
  const todo: Array<{ lessonId: string; courseId: string; index: number; heading: string | null; text: string; embed: string; title: string; hash: string }> = [];
  let passages = 0;
  for (const l of lessons) {
    for (const chunk of chunkLesson({ type: l.type, content: l.content })) {
      passages++;
      const key = `${l.id}:${chunk.index}`;
      wanted.add(key);
      const embed = embedText(chunk, { course: l.course_title, module: l.module_title, lesson: l.lesson_title });
      const hash = createHash('sha256').update(`${embedder.model}\n${l.lesson_title}\n${embed}`).digest('hex');
      if (existing.get(key) !== hash) {
        todo.push({ lessonId: l.id, courseId: l.course_id, index: chunk.index, heading: chunk.heading, text: chunk.text, embed, title: l.lesson_title, hash });
      }
    }
  }

  onProgress?.(0, todo.length);
  for (let i = 0; i < todo.length; i += WRITE_BATCH) {
    const batch = todo.slice(i, i + WRITE_BATCH);
    const vectors = await embedder.embedPassages(batch.map((t) => t.embed), batch.map((t) => t.title));
    await transaction(async (client) => {
      for (let j = 0; j < batch.length; j++) {
        const t = batch[j];
        await client.query(
          `INSERT INTO academy_core.tutor_chunks
             (lesson_id, course_id, chunk_index, heading, content, content_hash, model, embedding, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::real[], NOW())
           ON CONFLICT (lesson_id, chunk_index) DO UPDATE SET
             course_id = EXCLUDED.course_id, heading = EXCLUDED.heading, content = EXCLUDED.content,
             content_hash = EXCLUDED.content_hash, model = EXCLUDED.model,
             embedding = EXCLUDED.embedding, updated_at = NOW()`,
          [t.lessonId, t.courseId, t.index, t.heading, t.text, t.hash, embedder.model, vectors[j]],
        );
      }
    });
    onProgress?.(Math.min(i + WRITE_BATCH, todo.length), todo.length);
  }

  // Passages of lessons that got shorter, were removed, or left the tutored paths
  const stale = [...existing.keys()].filter((key) => !wanted.has(key));
  for (let i = 0; i < stale.length; i += 500) {
    const part = stale.slice(i, i + 500).map((key) => key.split(':'));
    await query(
      `DELETE FROM academy_core.tutor_chunks t
       USING unnest($1::uuid[], $2::int[]) AS s(lesson_id, chunk_index)
       WHERE t.lesson_id = s.lesson_id AND t.chunk_index = s.chunk_index`,
      [part.map((p) => p[0]), part.map((p) => Number(p[1]))],
    );
  }

  return {
    courses: courseIds.length,
    lessons: lessons.length,
    passages,
    embedded: todo.length,
    deleted: stale.length,
    durationMs: Date.now() - started,
  };
}

/** The indexed passages of the current model, with where they sit in the path */
export async function loadPassages(model: string): Promise<StoredPassage[]> {
  const rows = await query<any>(
    `SELECT t.id, t.heading, t.content, t.embedding,
            l.id AS lesson_id, ${TITLE('l')} AS lesson_title, l.type AS lesson_type, l.sort_order AS lesson_sort,
            ${TITLE('m')} AS module_title, m.sort_order AS module_sort,
            c.id AS course_id, ${TITLE('c')} AS course_title, c.slug AS course_slug, c.sort_order AS course_sort
     FROM academy_core.tutor_chunks t
     JOIN academy_core.lessons l ON l.id = t.lesson_id
     JOIN academy_core.modules m ON m.id = l.module_id
     JOIN academy_core.courses c ON c.id = t.course_id
     WHERE t.model = $1 AND c.status = 'published'`,
    [model],
  );
  return rows.map((r) => ({
    id: r.id,
    heading: r.heading,
    text: r.content,
    vector: r.embedding,
    lesson: { id: r.lesson_id, title: r.lesson_title, type: r.lesson_type, sortOrder: r.lesson_sort },
    module: { title: r.module_title, sortOrder: r.module_sort },
    course: { id: r.course_id, title: r.course_title, slug: r.course_slug, sortOrder: r.course_sort },
  }));
}
