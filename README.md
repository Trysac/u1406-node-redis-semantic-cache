# node-redis-semantic-cache

Semantic cache for LLM answers. LLM apps pay again for questions that are almost the same as earlier ones. SemanticCache reuses a stored answer when the cosine similarity between the new question's embedding and a stored question's embedding is at or above a tunable threshold (default 0.9). Entries are keyed by prompt version, and evaluateThresholds and measureSavings report false hits and savings so the threshold can be measured instead of guessed.

Requires Node.js 20 or newer. Licensed under MIT.

## Installation

```sh
npm install @trysac/node-redis-semantic-cache
```

The Redis store needs an object implementing the RedisLike interface (get, set, sadd, smembers, srem, del), for example a thin adapter around an ioredis 5.x client. The library core does not import ioredis.

## Usage

```ts
import { createHashEmbedder, createMemoryStore, SemanticCache } from "@trysac/node-redis-semantic-cache";

const cache = new SemanticCache({ store: createMemoryStore(), embed: createHashEmbedder(256), promptVersion: "2024-06-01" });
await cache.store("How do I reset my password?", "Use the reset link on the login page.");
const result = await cache.lookup("how do I reset my password");
console.log(result.hit ? result.answer : "miss");
```

For Redis, pass `createRedisStore({ client })` as the store, where `client` implements RedisLike. The embedder is any function that maps text to an array of finite numbers; createHashEmbedder is deterministic and not a semantic model, so use a real embedding model in production.

## API

| Name | Purpose |
| --- | --- |
| `SemanticCache` | Constructor options `store`, `embed`, `promptVersion`, optional `threshold`, `maxQuestionLength`, `maxAnswerLength`, `createId`. Methods `lookup`, `store`, `purgePromptVersion`. |
| `createMemoryStore` | In-memory store, options `{ maxEntries }` (default 10000), FIFO eviction. |
| `createRedisStore` | Redis-backed store, options `client`, `namespace` (default `semcache`), `maxEntriesPerVersion` (default 1000). |
| `createHashEmbedder` | Deterministic bag-of-words embedder, `dimensions` (default 64). For tests and offline use. |
| `evaluateThresholds` | Hits and false hits of labelled question pairs at each given threshold. |
| `measureSavings` | Hit rate, avoided calls and estimated cost saved for a sample set and a price table. |
| `cosineSimilarity` | Cosine similarity of two embeddings, clamped to [-1, 1]; 0 when a vector is all zeros. |
| `DEFAULT_THRESHOLD` | Default threshold, 0.9. A result on the bundled fixture set, not a general accuracy claim. |

`lookup` returns `{ hit: true, answer, similarity, id }` when the nearest entry of the same prompt version reaches the threshold. Otherwise it returns `{ hit: false, similarity }`, where `similarity` is `null` if the version has no entries.

`purgePromptVersion(version)` returns the number of removed entries. Entries of other versions are not touched.

### Errors

All errors are `SemanticCacheError` with a stable `code`:

- `INVALID_INPUT`: blank or oversized question or answer, invalid embedding, unknown sample model, invalid token count, invalid evaluation pairs or thresholds.
- `INVALID_CONFIG`: invalid threshold, prompt version, length limit, namespace, capacity, dimensions or price.
- `STORE_FAILURE`: a stored Redis entry is oversized, not valid JSON, or has an invalid shape.

### Limits

- Question: 1 to `maxQuestionLength` characters after trimming (default 2000, maximum 100000).
- Answer: 1 to `maxAnswerLength` characters after trimming (default 20000, maximum 1000000).
- Prompt version: at most 128 characters.
- Embedding: 1 to 4096 finite numbers.
- Threshold: finite, between -1 and 1.
- Memory store `maxEntries` and Redis `maxEntriesPerVersion`: integers from 1 to 1000000.
- Redis namespace: 1 to 64 letters, digits, underscores or hyphens.
- Redis stored entries larger than 2000000 characters are rejected.
- `evaluateThresholds`: 1 to 10000 pairs and 1 to 100 thresholds.
- `measureSavings`: at most 10000 sample questions; token counts are integers from 0 to 10000000.

See [docs/SECURITY.md](docs/SECURITY.md) for the threat model and the limits of what the library defends against.

## How to verify

```
npm install
npm test
REDIS_URL=redis://localhost:6379 npm test
```

Without `REDIS_URL` the real Redis test is skipped with a console warning; the in-memory fake client is used for all other Redis tests. Tests never call a live model.
