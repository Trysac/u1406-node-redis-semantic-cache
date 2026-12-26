# Project record: node-redis-semantic-cache

## Objective

Provide a semantic cache for LLM answers. A new question reuses a stored answer when its embedding is close enough to a stored question's embedding, with a tunable similarity threshold, invalidation by prompt version, a Redis-backed store and a report of hits, false hits and estimated savings. The intended users are developers of LLM applications who want to reduce repeated model calls.

## Scope

In scope:

- The public API documented in the README: `SemanticCache`, the in-memory and Redis stores, the hash embedder, `evaluateThresholds`, `measureSavings`, `cosineSimilarity` and `DEFAULT_THRESHOLD`.
- Prompt-version keyed entries, with purge of one version at a time.
- Threshold measurement on labelled pairs and savings measurement from a price table.

Out of scope:

- Calling any language model or generating answers. The caller supplies the embedder and the answer function.
- Providing a semantic embedding model. The bundled hash embedder is deterministic and intended for tests and offline use only.
- Bundling a Redis client. The store accepts any object implementing the RedisLike interface.
- Expiry or time-to-live of entries; the store has no TTL.
- Automatic threshold tuning; thresholds are chosen by the caller from measurements.
- Publishing to a package registry; the package is prepared but not uploaded.

## Timeline

| Date | Milestone |
|---|---|
| 2026 | Repository created from the factory utility template. |

## Effort metrics

Measured values only. Leave "pending measurement" until a real figure is recorded; never estimate here.

| Metric | Value | Source |
|---|---|---|
| Tokens (input / output) | 344030 / 236875 | factory ledger |
| Hours (human) | pending measurement | time log |
| Cost (USD) | 0.2755 | factory ledger |

## Factory run u1406 (measured from API usage)

| Date (UTC) | Phase | Model | Batch | Input | Output | Cache write | Cache read | Cost (USD) |
|---|---|---|---|---|---|---|---|---|
| 2026-12-15 | generation | claude-haiku-5-5 | yes | 971 | 128000 | 5622 | 0 | 0.0326 |
| 2026-12-15 | generation | claude-haiku-5-5 | yes | 971 | 91953 | 0 | 5622 | 0.0231 |
| 2026-12-15 | fix-1 | claude-sonnet-5-5 | yes | 14 | 1734 | 30103 | 124764 | 0.0751 |
| 2026-12-15 | audit | claude-sonnet-5-5 | yes | 8 | 1212 | 28791 | 56782 | 0.0665 |
| 2026-12-15 | fix-2 | claude-sonnet-5-5 | yes | 14 | 1939 | 28894 | 120366 | 0.0735 |
| 2026-12-15 | docs | claude-haiku-5-5 | yes | 34518 | 12037 | 0 | 0 | 0.0047 |

Total: $0.2755. Prices: Anthropic list prices. Providers serve the current version of each model id, so the date tells which version answered; versions, launch stages and price sources per line are in the factory's model register (docs/MODELS.md).

### Run summary

| Field | Value |
|---|---|
| Configuration | config-3 |
| Generation model | claude-haiku-5-5 |
| Generation effort | medium |
| Fix rounds | 2 |
| Elapsed (queue to ready) | 138.9 min |

| Round | Gate results |
|---|---|
| 0 | lint+format ok, types failed |
| 1 | lint+format ok, types ok, security ok, semgrep ok, tests ok, docs ok, secrets ok, audit ok, osv ok |
| 2 | lint+format ok, types ok, security ok, semgrep ok, tests ok, docs ok, secrets ok, audit ok, osv ok |
