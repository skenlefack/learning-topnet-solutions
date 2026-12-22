// ============================================================================
// Embedder — turns texts into vectors with our self-hosted model
//
// Talks to any OpenAI-compatible /embeddings endpoint: Ollama on a PC or the
// current server, vLLM or the shared AI gateway on the GPU server later.
// ============================================================================
import { prefixesFor, type EmbedPrefixes, type TutorConfig } from '../config';

export interface Embedder {
  readonly model: string;
  /** Vectors of course passages; `titles` fill the {title} of the passage prefix */
  embedPassages(texts: string[], titles?: string[]): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
}

const BATCH = 16;
const TIMEOUT_MS = 120_000;

export class OpenAICompatibleEmbedder implements Embedder {
  readonly model: string;
  private readonly prefixes: EmbedPrefixes;

  constructor(
    private readonly config: Pick<TutorConfig, 'aiBaseUrl' | 'aiApiKey' | 'embedModel'>,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.model = config.embedModel;
    this.prefixes = prefixesFor(config.embedModel);
  }

  async embedPassages(texts: string[], titles: string[] = []): Promise<number[][]> {
    const inputs = texts.map((t, i) => this.prefixes.passage.replace('{title}', titles[i] || 'none') + t);
    const out: number[][] = [];
    for (let i = 0; i < inputs.length; i += BATCH) {
      out.push(...await this.request(inputs.slice(i, i + BATCH)));
    }
    return out;
  }

  async embedQuery(text: string): Promise<number[]> {
    const [vector] = await this.request([this.prefixes.query + text]);
    return vector;
  }

  private async request(input: string[]): Promise<number[][]> {
    const res = await this.fetchImpl(`${this.config.aiBaseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.config.aiApiKey ? { Authorization: `Bearer ${this.config.aiApiKey}` } : {}),
      },
      body: JSON.stringify({ model: this.model, input }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Embedding server answered ${res.status}: ${detail.slice(0, 200)}`);
    }
    const body = await res.json() as { data?: Array<{ index: number; embedding: number[] }> };
    const data = [...(body.data ?? [])].sort((a, b) => a.index - b.index);
    if (data.length !== input.length) {
      throw new Error(`Embedding server returned ${data.length} vectors for ${input.length} texts`);
    }
    return data.map((d) => d.embedding);
  }
}
