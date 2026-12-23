// ============================================================================
// Topnet Academy mobile — courses kept on the phone for offline study
// A downloaded course keeps its page, its outline, every lesson (as the
// player receives it) and its PDF documents in the app's own storage. Lessons
// completed offline wait in a queue and are sent once the network is back.
// Android / iOS only: the web preview has no file system.
// ============================================================================
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { api, apiData, ApiError } from '@/lib/api';
import type { CourseDetail } from '@/lib/content';

export const OFFLINE_SUPPORTED = Platform.OS !== 'web';

const root = () => new Directory(Paths.document, 'offline');
const courseDir = (courseId: string) => new Directory(root(), courseId);

export interface OfflineCourse {
  courseId: string;
  slug: string;
  title: unknown;
  enrollmentId: string;
  downloadedAt: string;
  lessonCount: number;
  bytes: number;
}

interface OfflineIndex {
  courses: Record<string, OfflineCourse>;
  /** lessonId → courseId */
  lessons: Record<string, string>;
}

interface PendingCompletion {
  lessonId: string;
  enrollmentId: string;
  at: string;
}

/** Network down (not an answer from the server) */
export function isNetworkError(err: unknown) {
  return err instanceof ApiError && err.code === 'NETWORK';
}

// ---------------------------------------------------------------------------
// Small JSON files
// ---------------------------------------------------------------------------

async function readJson<T>(file: File): Promise<T | null> {
  if (!OFFLINE_SUPPORTED || !file.exists) return null;
  try {
    return JSON.parse(await file.text()) as T;
  } catch {
    return null;
  }
}

async function writeJson(file: File, data: unknown) {
  file.create({ intermediates: true, overwrite: true });
  await file.write(JSON.stringify(data));
}

const indexFile = () => new File(root(), 'index.json');
const pendingFile = () => new File(root(), 'pending.json');
const lessonFile = (courseId: string, lessonId: string) => new File(courseDir(courseId), `lesson-${lessonId}.json`);

async function readIndex(): Promise<OfflineIndex> {
  return (await readJson<OfflineIndex>(indexFile())) ?? { courses: {}, lessons: {} };
}

// Index updates run one after another (downloads and deletions can overlap)
let indexQueue: Promise<unknown> = Promise.resolve();
function updateIndex(change: (index: OfflineIndex) => void): Promise<void> {
  const run = indexQueue.then(async () => {
    const index = await readIndex();
    change(index);
    await writeJson(indexFile(), index);
  });
  indexQueue = run.catch(() => undefined);
  return run;
}

export async function offlineCourses(): Promise<Record<string, OfflineCourse>> {
  return (await readIndex()).courses;
}

export async function offlineCourse(idOrSlug: string): Promise<OfflineCourse | null> {
  const { courses } = await readIndex();
  return courses[idOrSlug] ?? Object.values(courses).find((c) => c.slug === idOrSlug) ?? null;
}

// ---------------------------------------------------------------------------
// Download / remove
// ---------------------------------------------------------------------------

interface OutlineLike {
  lessons: { id: string }[] | null;
}

/**
 * Keeps a course on the phone: page, outline, every lesson and its PDF.
 * A lesson whose document cannot be fetched is kept without it.
 */
export async function downloadCourse(
  course: CourseDetail,
  enrollmentId: string,
  onProgress: (done: number, total: number) => void,
): Promise<OfflineCourse> {
  const dir = courseDir(course.id);
  dir.create({ intermediates: true, idempotent: true });

  const outline = await apiData<OutlineLike[]>(`/courses/modules/course/${course.id}`);
  const lessonIds = outline.flatMap((m) => (m.lessons ?? []).map((l) => l.id));
  await writeJson(new File(dir, 'course.json'), course);
  await writeJson(new File(dir, 'outline.json'), outline);

  let done = 0;
  onProgress(done, lessonIds.length);
  const queue = [...lessonIds];
  // Three lessons at a time: fast on a good network, gentle on a weak one
  let failed = false;
  const worker = async () => {
    for (let id = queue.shift(); id && !failed; id = queue.shift()) {
      const ctx = await apiData<any>(`/learning/lessons/${id}/context`);
      const doc = ctx.lesson?.content?.documentUrl as string | undefined;
      if (doc) {
        try {
          const ext = (doc.split('?')[0].match(/\.\w{2,5}$/) ?? ['.pdf'])[0];
          const target = new File(dir, `doc-${id}${ext}`);
          if (!target.exists) await File.downloadFileAsync(doc, target);
          ctx.lesson.content.localDocumentUri = target.uri;
        } catch {
          /* kept without its document */
        }
      }
      await writeJson(lessonFile(course.id, id), ctx);
      onProgress(++done, lessonIds.length);
    }
  };
  // One failure stops the others: the download is restarted as a whole
  await Promise.all(
    [worker(), worker(), worker()].map((w) =>
      w.catch((err) => {
        failed = true;
        throw err;
      }),
    ),
  );

  const entry: OfflineCourse = {
    courseId: course.id,
    slug: course.slug,
    title: course.title,
    enrollmentId,
    downloadedAt: new Date().toISOString(),
    lessonCount: lessonIds.length,
    bytes: dir.size ?? 0,
  };
  await updateIndex((index) => {
    index.courses[course.id] = entry;
    for (const id of lessonIds) index.lessons[id] = course.id;
  });
  return entry;
}

export async function removeCourse(courseId: string) {
  await updateIndex((index) => {
    delete index.courses[courseId];
    for (const [lessonId, cid] of Object.entries(index.lessons)) if (cid === courseId) delete index.lessons[lessonId];
  });
  const dir = courseDir(courseId);
  if (dir.exists) dir.delete();
}

// ---------------------------------------------------------------------------
// Reading offline copies
// ---------------------------------------------------------------------------

export async function offlineCourseDetail(idOrSlug: string): Promise<CourseDetail | null> {
  const entry = await offlineCourse(idOrSlug);
  return entry ? readJson<CourseDetail>(new File(courseDir(entry.courseId), 'course.json')) : null;
}

export async function offlineOutline<T>(courseId: string): Promise<T | null> {
  return readJson<T>(new File(courseDir(courseId), 'outline.json'));
}

export async function offlineLesson<T>(lessonId: string): Promise<T | null> {
  const courseId = (await readIndex()).lessons[lessonId];
  return courseId ? readJson<T>(lessonFile(courseId, lessonId)) : null;
}

/** A lesson read online refreshes its offline copy (progress, corrections) */
export async function refreshOfflineLesson(lessonId: string, ctx: any) {
  if (!OFFLINE_SUPPORTED) return;
  const courseId = (await readIndex()).lessons[lessonId];
  if (!courseId) return;
  const previous = await readJson<any>(lessonFile(courseId, lessonId));
  const local = previous?.lesson?.content?.localDocumentUri;
  if (local && ctx.lesson?.content)
    ctx = { ...ctx, lesson: { ...ctx.lesson, content: { ...ctx.lesson.content, localDocumentUri: local } } };
  await writeJson(lessonFile(courseId, lessonId), ctx);
}

/** Completed lessons of a downloaded course, as last known plus those waiting to be sent */
export async function offlineCompleted(enrollmentId: string): Promise<Set<string> | null> {
  const { courses, lessons } = await readIndex();
  const course = Object.values(courses).find((c) => c.enrollmentId === enrollmentId);
  if (!course) return null;
  const done = new Set<string>();
  for (const [lessonId, courseId] of Object.entries(lessons)) {
    if (courseId !== course.courseId) continue;
    const ctx = await readJson<any>(lessonFile(courseId, lessonId));
    if (ctx?.progress?.is_completed) done.add(lessonId);
  }
  for (const p of await pending()) if (p.enrollmentId === enrollmentId) done.add(p.lessonId);
  return done;
}

// ---------------------------------------------------------------------------
// "My courses" list, kept for offline launches
// ---------------------------------------------------------------------------

export async function saveEnrollments(list: unknown) {
  if (OFFLINE_SUPPORTED) await writeJson(new File(root(), 'enrollments.json'), list).catch(() => undefined);
}

export async function offlineEnrollments<T>(): Promise<T | null> {
  return readJson<T>(new File(root(), 'enrollments.json'));
}

// ---------------------------------------------------------------------------
// Lessons completed offline
// ---------------------------------------------------------------------------

async function pending(): Promise<PendingCompletion[]> {
  return (await readJson<PendingCompletion[]>(pendingFile())) ?? [];
}

let pendingQueue: Promise<unknown> = Promise.resolve();
function updatePending(change: (list: PendingCompletion[]) => PendingCompletion[]): Promise<void> {
  const run = pendingQueue.then(async () => writeJson(pendingFile(), change(await pending())));
  pendingQueue = run.catch(() => undefined);
  return run;
}

/** Records a completion made offline, and marks the offline copy of the lesson */
export async function queueCompletion(lessonId: string, enrollmentId: string) {
  await updatePending((list) =>
    list.some((p) => p.lessonId === lessonId)
      ? list
      : [...list, { lessonId, enrollmentId, at: new Date().toISOString() }],
  );
  const courseId = (await readIndex()).lessons[lessonId];
  if (!courseId) return;
  const ctx = await readJson<any>(lessonFile(courseId, lessonId));
  if (ctx) {
    ctx.progress = { ...(ctx.progress ?? { lesson_id: lessonId }), is_completed: true };
    await writeJson(lessonFile(courseId, lessonId), ctx);
  }
}

export async function pendingCount() {
  return OFFLINE_SUPPORTED ? (await pending()).length : 0;
}

/**
 * Sends the completions made offline. Stops at the first network failure;
 * a completion the server refuses (course left, lesson removed) is dropped.
 * Returns how many were sent.
 */
export async function flushPending(): Promise<number> {
  if (!OFFLINE_SUPPORTED) return 0;
  const list = await pending();
  let sent = 0;
  for (const p of list) {
    try {
      await api('/learning/progress', {
        method: 'POST',
        body: { lessonId: p.lessonId, enrollmentId: p.enrollmentId, isCompleted: true },
      });
      sent++;
    } catch (err) {
      if (isNetworkError(err) || (err instanceof ApiError && (err.status === 401 || err.status >= 500))) break;
      sent++;
    }
    await updatePending((all) => all.filter((x) => x.lessonId !== p.lessonId));
  }
  return sent;
}
