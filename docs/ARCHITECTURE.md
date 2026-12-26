# Architecture

## Overview

`@trysac/node-redis-semantic-cache` is a small TypeScript library published as ES modules with type declarations. The core is `SemanticCache`: it embeds a question, reads the stored entries of the same prompt version, computes the cosine similarity against each one and returns the nearest answer when that similarity is at or above the threshold. Storage sits behind the `CacheStore` interface, with an in-memory and a Redis-backed implementation.

## Modules

| Module | Responsibility |
|---|---|
| `src/index.ts` | Public entry point; re-exports the public API. |
| `src/cache.ts` | `SemanticCache` (lookup, store, purgePromptVersion) and `DEFAULT_THRESHOLD`. |
| `src/store.ts` | `CacheRecord` and `CacheStore` types, `createMemoryStore` with FIFO eviction, `isCacheRecord`. |
| `src/redis-store.ts` | `createRedisStore` over the `RedisLike` interface; key layout and eviction. |
| `src/embedding.ts` | `createHashEmbedder`, a deterministic bag-of-words embedder for tests and offline use. |
| `src/similarity.ts` | `assertEmbedding` and `cosineSimilarity`. |
| `src/evaluate.ts` | `evaluateThresholds`: hit and false-hit counts per threshold. |
| `src/savings.ts` | `measureSavings`: hit rate, avoided calls and estimated cost saved. |
| `src/limits.ts` | Shared limits, `assertText` and `assertLimit`. |
| `src/errors.ts` | `SemanticCacheError` with the codes INVALID_INPUT, INVALID_CONFIG and STORE_FAILURE. |

## Data flow

- `store(question, answer)`: validates both texts, embeds the question, takes a monotonic sequence number, and writes a record with the cache's prompt version to the store.
- `lookup(question)`: validates the question, embeds it, lists the records of the current prompt version, and returns the record with the highest cosine similarity if that similarity is at or above the threshold.

## Redis key layout

Each record is stored as JSON under `<namespace>:entry:<id>`. The set `<namespace>:index:<encoded prompt version>` lists the ids of one version; the version is encoded with encodeURIComponent. Reads drop index members whose entry is missing. Writes evict the oldest records by sequence beyond `maxEntriesPerVersion`.

## Boundaries

- The core imports no Redis client. ioredis (version 5.x) is the only allowed dependency and is used only by the real-Redis test.
- The library makes no network or model calls. It calls only the embedder supplied by the caller and the `answerFor` function passed to `measureSavings`.
- Errors are thrown as `SemanticCacheError` with a stable code.

## Distribution

The package is prepared for publishing, but nothing has been uploaded to a package registry.
