// ============================================================================
// Tutor runtime — the loaded passages and the state of the indexing
// One instance per process: the routes search it, the indexer refreshes it.
// ============================================================================
import { loadConfig, type TutorConfig } from '../config';
import { OpenAICompatibleEmbedder, type Embedder } from './embedder';
import { PassageStore } from './passage-store';
import { loadPassages, reindex, type IndexStats } from './indexer';

export interface IndexingState {
  running: boolean;
  done: number;
  total: number;
  startedAt: string | null;
  finishedAt: string | null;
  stats: IndexStats | null;
  error: string | null;
}

export class TutorRuntime {
  store = new PassageStore([]);
  loadedAt: string | null = null;
  indexing: IndexingState = { running: false, done: 0, total: 0, startedAt: null, finishedAt: null, stats: null, error: null };

  constructor(
    readonly config: TutorConfig = loadConfig(),
    readonly embedder: Embedder = new OpenAICompatibleEmbedder(config),
  ) {}

  /** (Re)loads the passages of the current model from the database */
  async load(): Promise<number> {
    this.store = new PassageStore(await loadPassages(this.embedder.model));
    this.loadedAt = new Date().toISOString();
    return this.store.size;
  }

  /** Indexes the tutored paths, then reloads the passages; one run at a time */
  async reindex(): Promise<IndexStats> {
    if (this.indexing.running) throw new Error('Indexing already running');
    this.indexing = { running: true, done: 0, total: 0, startedAt: new Date().toISOString(), finishedAt: null, stats: null, error: null };
    try {
      const stats = await reindex(this.embedder, this.config.categories, (done, total) => {
        this.indexing.done = done;
        this.indexing.total = total;
      });
      await this.load();
      this.indexing.stats = stats;
      return stats;
    } catch (err: any) {
      this.indexing.error = err.message;
      throw err;
    } finally {
      this.indexing.running = false;
      this.indexing.finishedAt = new Date().toISOString();
    }
  }
}

export const runtime = new TutorRuntime();
