// ============================================================================
// Index the tutored paths from the command line
//   npm run reindex --workspace=packages/academy-tutor
// Uses the same variables as the service (DATABASE_URL, AI_BASE_URL,
// AI_EMBED_MODEL, TUTOR_CATEGORIES). A running service picks the new passages
// up on its next start, or at once with POST /admin/reindex.
// ============================================================================
import { getPool } from '@topnet-academy/shared';
import { TutorRuntime } from '../services/runtime';

async function main() {
  const runtime = new TutorRuntime();
  console.log(`Paths: ${runtime.config.categories.join(', ')}`);
  console.log(`Model: ${runtime.embedder.model} at ${runtime.config.aiBaseUrl}`);

  let last = -1;
  const timer = setInterval(() => {
    const { done, total } = runtime.indexing;
    if (done !== last) console.log(`  ${done}/${total} passages embedded`);
    last = done;
  }, 5000);

  try {
    const stats = await runtime.reindex();
    console.log(`Done in ${Math.round(stats.durationMs / 1000)} s: ${stats.courses} courses, ${stats.lessons} lessons, `
      + `${stats.passages} passages (${stats.embedded} embedded, ${stats.deleted} deleted)`);
  } finally {
    clearInterval(timer);
    await getPool().end();
  }
}

main().catch((err) => {
  console.error(`Indexing failed: ${err.message}`);
  process.exit(1);
});
