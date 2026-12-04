// ============================================================================
// Topnet Solutions Academy — Route Tests: lesson file upload
// .sql / .txt files are accepted as UTF-8 text and stored as text/plain;
// the lesson keeps its existing content.
// ============================================================================
import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import jwt from 'jsonwebtoken';

const TEST_SECRET = 'test-secret-for-uploads';
const LESSON_ID = '66666666-6666-4666-8666-666666666666';
vi.mock('@fastify/rate-limit', () => ({ default: vi.fn() }));

const updates: any[][] = [];
vi.mock('@topnet-academy/shared', async (importOriginal) => {
  const original = await importOriginal<typeof import('@topnet-academy/shared')>();
  return {
    ...original,
    query: vi.fn(async () => []),
    queryOne: vi.fn(async (sql: string, params: any[]) => {
      if (/SELECT id, module_id, type, content FROM academy_core\.lessons/.test(sql)) {
        return { id: LESSON_ID, module_id: 'm1', type: 'text', content: { body: { fr: '<p>Intro</p>' } } };
      }
      if (/UPDATE academy_core\.lessons/.test(sql)) { updates.push(params); return { id: LESSON_ID }; }
      if (/FROM academy_core\.modules/.test(sql)) return { course_id: 'c1' };
      return null;
    }),
    cacheDel: vi.fn().mockResolvedValue(undefined),
    auditLog: vi.fn().mockResolvedValue(undefined),
    publishEvent: vi.fn().mockResolvedValue(undefined),
  };
});
vi.mock('../../packages/academy-course/src/services/course-resolver', () => ({
  resolveCourse: vi.fn(), invalidateResolvedCache: vi.fn().mockResolvedValue(undefined),
}));
const uploadFile = vi.fn(async (bucket: string, key: string) => `https://cdn.test/${bucket}/${key}`);
vi.mock('../../packages/academy-course/src/services/minio', () => ({
  uploadFile: (...args: any[]) => (uploadFile as any)(...args),
  BUCKETS: { VIDEOS: 'academy-videos', DOCUMENTS: 'academy-documents' },
  getSignedUrl: vi.fn(), deleteFile: vi.fn(), initBuckets: vi.fn(),
}));
vi.mock('../../packages/academy-course/src/services/document-converter', () => ({
  isConvertible: vi.fn(() => false), convertToPdf: vi.fn(),
}));

import { authPlugin } from '@topnet-academy/shared';
import { lessonRoutes } from '../../packages/academy-course/src/routes/lessons';

const token = jwt.sign({ sub: 'usr-1', email: 'a@x.cm', role: 'admin_continental', tenantId: 't1', tenantLevel: 'continental' }, TEST_SECRET);

function form(filename: string, contentType: string, content: Buffer | string) {
  const boundary = '----testboundary';
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`),
    Buffer.isBuffer(content) ? content : Buffer.from(content),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

describe('Lesson file upload', () => {
  let app: FastifyInstance;
  const upload = (filename: string, contentType: string, content: Buffer | string) => {
    const f = form(filename, contentType, content);
    return app.inject({ method: 'POST', url: `/${LESSON_ID}/upload`, headers: f.headers, payload: f.body });
  };

  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(fastifyJwt, { secret: TEST_SECRET });
    await app.register(authPlugin);
    await app.register(multipart);
    await app.register(lessonRoutes);
    await app.ready();
  });
  afterAll(async () => { await app.close(); });
  beforeEach(() => { updates.length = 0; uploadFile.mockClear(); });

  it('stores a .sql script as UTF-8 text and keeps the lesson content', async () => {
    const res = await upload('savoir-plus.sql', 'application/octet-stream', '-- Base « Savoir Plus »\nCREATE TABLE apprenant (id INT);\n');
    expect(res.statusCode).toBe(200);
    expect(uploadFile.mock.calls[0][0]).toBe('academy-documents');
    expect(uploadFile.mock.calls[0][1]).toMatch(/\.sql$/);
    expect(uploadFile.mock.calls[0][3]).toBe('text/plain; charset=utf-8');
    const content = JSON.parse(updates[0][1]);
    expect(content).toMatchObject({ documentType: 'text/plain', documentName: 'savoir-plus.sql', body: { fr: '<p>Intro</p>' } });
    expect(content.pdfPreviewUrl).toBeUndefined();
  });

  it('refuses a binary file renamed .sql', async () => {
    const res = await upload('evil.sql', 'application/sql', Buffer.from([0x4d, 0x5a, 0x00, 0x01, 0xff]));
    expect(res.statusCode).toBe(400);
    expect(uploadFile).not.toHaveBeenCalled();
  });

  it('refuses other file types', async () => {
    expect((await upload('run.sh', 'application/x-sh', 'echo hi')).statusCode).toBe(400);
    expect((await upload('notes.md', 'text/plain', '# notes')).statusCode).toBe(400);
  });
});
