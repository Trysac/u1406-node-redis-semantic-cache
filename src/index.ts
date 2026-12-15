/**
 * Public entry point of node-redis-semantic-cache.
 *
 * A semantic cache for LLM answers: it reuses a stored answer when a new question is close enough
 * by embedding similarity, with a tunable threshold, invalidation by prompt version and a savings
 * report.
 */

export {
  DEFAULT_THRESHOLD,
  type Embedder,
  type LookupResult,
  SemanticCache,
  type SemanticCacheOptions,
} from "./cache.js";
export { createHashEmbedder } from "./embedding.js";
export { SemanticCacheError, type SemanticCacheErrorCode } from "./errors.js";
export { evaluateThresholds, type LabelledPair, type ThresholdRow } from "./evaluate.js";
export { createRedisStore, type RedisLike, type RedisStoreOptions } from "./redis-store.js";
export {
  type ModelPrice,
  measureSavings,
  type PriceTable,
  type SampleQuestion,
  type SavingsReport,
} from "./savings.js";
export { cosineSimilarity } from "./similarity.js";
export {
  type CacheRecord,
  type CacheStore,
  createMemoryStore,
  DEFAULT_MAX_STORE_ENTRIES,
} from "./store.js";
