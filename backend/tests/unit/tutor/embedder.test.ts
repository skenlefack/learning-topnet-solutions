// ============================================================================
// Topnet Solutions Academy — Unit Tests: tutor embedder (OpenAI-compatible)
// ============================================================================
import { describe, it, expect, vi } from 'vitest';
import { OpenAICompatibleEmbedder } from '../../../packages/academy-tutor/src/services/embedder';
import { loadConfig, prefixesFor } from '../../../packages/academy-tutor/src/config';

function fakeServer() {
  const calls: Array<{ url: string; headers: any; body: any }> = [];
  const fetchImpl = vi.fn(async (url: any, init: any) => {
    const body = JSON.parse(init.body);
    calls.push({ url: String(url), headers: init.headers, body });
    // Answer out of order: the embedder must sort by index
    const data = body.input.map((_t: string, index: number) => ({ index, embedding: [index, body.input.length] })).reverse();
    return new Response(JSON.stringify({ data }), { status: 200 });
  });
  return { calls, fetchImpl: fetchImpl as unknown as typeof fetch };
}

describe('config', () => {
  it('defaults to a local Ollama and the Full Stack pilot path', () => {
    const c = loadConfig({});
    expect(c.aiBaseUrl).toBe('http://localhost:11434/v1');
    expect(c.embedModel).toBe('embeddinggemma');
    expect(c.categories).toEqual(['Développement web Full Stack']);
    expect(loadConfig({ AI_BASE_URL: 'http://ai:8000/v1/', TUTOR_CATEGORIES: 'A, B' })).toMatchObject({ aiBaseUrl: 'http://ai:8000/v1', categories: ['A', 'B'] });
  });

  it('knows the prefixes of the embedding models trained with them', () => {
    expect(prefixesFor('embeddinggemma:300m').query).toBe('task: search result | query: ');
    expect(prefixesFor('multilingual-e5-small').passage).toBe('passage: ');
    expect(prefixesFor('bge-m3')).toEqual({ query: '', passage: '' });
  });
});

describe('OpenAICompatibleEmbedder', () => {
  it('sends passages in batches, with the model prefixes, and keeps the order', async () => {
    const { calls, fetchImpl } = fakeServer();
    const embedder = new OpenAICompatibleEmbedder({ aiBaseUrl: 'http://ai/v1', aiApiKey: 'k', embedModel: 'embeddinggemma' }, fetchImpl);
    const texts = Array.from({ length: 20 }, (_v, i) => `t${i}`);
    const vectors = await embedder.embedPassages(texts, texts.map((t) => `titre ${t}`));

    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe('http://ai/v1/embeddings');
    expect(calls[0].headers.Authorization).toBe('Bearer k');
    expect(calls[0].body.model).toBe('embeddinggemma');
    expect(calls[0].body.input[0]).toBe('title: titre t0 | text: t0');
    expect(vectors).toHaveLength(20);
    expect(vectors[0]).toEqual([0, 16]);
    expect(vectors[17]).toEqual([1, 4]);
  });

  it('prefixes the question and sends no key when there is none', async () => {
    const { calls, fetchImpl } = fakeServer();
    const embedder = new OpenAICompatibleEmbedder({ aiBaseUrl: 'http://ai/v1', aiApiKey: null, embedModel: 'embeddinggemma' }, fetchImpl);
    await embedder.embedQuery('Qu’est-ce que le DOM ?');
    expect(calls[0].body.input).toEqual(['task: search result | query: Qu’est-ce que le DOM ?']);
    expect(calls[0].headers.Authorization).toBeUndefined();
  });

  it('reports a server error or a wrong number of vectors', async () => {
    const failing = vi.fn(async () => new Response('model not found', { status: 404 })) as unknown as typeof fetch;
    await expect(new OpenAICompatibleEmbedder({ aiBaseUrl: 'http://ai/v1', aiApiKey: null, embedModel: 'm' }, failing).embedQuery('x'))
      .rejects.toThrow('Embedding server answered 404: model not found');

    const short = vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 })) as unknown as typeof fetch;
    await expect(new OpenAICompatibleEmbedder({ aiBaseUrl: 'http://ai/v1', aiApiKey: null, embedModel: 'm' }, short).embedQuery('x'))
      .rejects.toThrow('returned 0 vectors for 1 texts');
  });
});
