// ============================================================================
// Tutor configuration
//
// The models run on our own AI server (Ollama today, vLLM on the GPU server
// later) behind an OpenAI-compatible API: changing server or model is only a
// matter of these variables. No external AI service is ever called.
// ============================================================================

export interface EmbedPrefixes {
  /** Put before a learner's question */
  query: string;
  /** Put before a course passage; {title} is replaced by the lesson title */
  passage: string;
}

/** Instruction prefixes some embedding models were trained with */
const KNOWN_PREFIXES: Array<{ match: RegExp; prefixes: EmbedPrefixes }> = [
  { match: /embeddinggemma/i, prefixes: { query: 'task: search result | query: ', passage: 'title: {title} | text: ' } },
  { match: /e5/i, prefixes: { query: 'query: ', passage: 'passage: ' } },
];

export function prefixesFor(model: string): EmbedPrefixes {
  return KNOWN_PREFIXES.find((k) => k.match.test(model))?.prefixes ?? { query: '', passage: '' };
}

export interface TutorConfig {
  aiBaseUrl: string;
  aiApiKey: string | null;
  embedModel: string;
  /** French names of the course categories the tutor covers (the pilot paths) */
  categories: string[];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): TutorConfig {
  return {
    aiBaseUrl: (env.AI_BASE_URL || 'http://localhost:11434/v1').replace(/\/+$/, ''),
    aiApiKey: env.AI_API_KEY || null,
    embedModel: env.AI_EMBED_MODEL || 'embeddinggemma',
    categories: (env.TUTOR_CATEGORIES || 'Développement web Full Stack')
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean),
  };
}
