# Testing

## Tools

- [Vitest](https://vitest.dev/) runs the suites in `test/`.
- Coverage is collected with V8 (`@vitest/coverage-v8`) over `src/`.

## Commands

```sh
npm test            # vitest run with coverage
npx vitest          # watch mode while developing
REDIS_URL=redis://localhost:6379 npm test   # also runs the real-Redis test
```

## Test files

- `test/cache.test.ts`: lookup returns the stored answer at or above the threshold, misses below it and reports the nearest similarity; nearest entry wins among several hits; no similarity is reported for an empty store; a similarity equal to the threshold is a hit; custom threshold; `DEFAULT_THRESHOLD` is 0.9; custom id factory; asynchronous embedders; prompt-version invalidation with `purgePromptVersion`; blank and oversized questions and answers; custom length limits; invalid configuration raises INVALID_CONFIG; empty, non-finite or non-array embeddings are rejected.
- `test/embedding.test.ts`: `createHashEmbedder` vector size (64 by default), case and punctuation insensitivity, zero vector for text without letters or digits, identical texts have similarity 1, accented letters, and size bounds 1 to 4096.
- `test/evaluate.test.ts`: hit and false-hit counts at several thresholds on a fixed set of labelled pairs, pair counts and rates, the documented default 0.9 on that fixture set, zero rates for empty classes, boundary thresholds -1 and 1, and rejection of invalid pairs and thresholds.
- `test/index.test.ts`: the public entry point exports the documented API and `DEFAULT_THRESHOLD`.
- `test/redis-store.test.ts`: the Redis store against an in-memory fake client (key namespace, index encoding, sorting, pruning of missing entries, STORE_FAILURE for corrupt or oversized entries, per-version eviction, removal per version, namespace and capacity validation, and prompt-version isolation through SemanticCache). A second block runs one round trip against a real Redis server only when `REDIS_URL` is set; otherwise it is skipped with a console warning.
- `test/savings.test.ts`: hit rate, avoided calls and estimated cost saved; empty sample set; unknown and inherited model names rejected; invalid token counts and prices rejected; more than 10000 samples rejected before any cache call.
- `test/similarity.test.ts`: cosine similarity of known vectors, zero vectors, the 4096-dimension boundary, and rejection of invalid embeddings.
- `test/store.test.ts`: memory store ordering by write, replacement by id, FIFO eviction, removal per version, `maxEntries` validation, and `isCacheRecord` on valid and malformed values.
- `test/support/vectors.ts`: `unitVector(degrees)` and `tableEmbedder(table)`, deterministic helpers. Unknown texts throw so that a missing fixture fails.

## Rules

- Tests are deterministic: they use fixed embedding tables or the hash embedder, not a live model.
- The only external service touched is Redis, and only when `REDIS_URL` is set.
- Tests go through the public entry point, `src/index.ts`, where practical, and assert return values and thrown error codes.

## Reports

Coverage reports are written to `coverage/`.
