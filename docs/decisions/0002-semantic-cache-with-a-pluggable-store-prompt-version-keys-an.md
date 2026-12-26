# Semantic cache with a pluggable store, prompt-version keys and fixture-checked threshold

Status: accepted (generated, pending human review)

## Context

LLM applications repeat near-identical questions. A semantic cache can reuse an answer when a new question's embedding is close enough, but a loose threshold returns wrong answers and stale answers survive prompt changes. The library must run offline in tests, support Redis in production, and report hits, false hits and savings.

## Decision

SemanticCache embeds the question, scans the entries of the same prompt version and returns the nearest answer when cosine similarity is at or above a threshold (default 0.9). Entries carry their prompt version, so changing the version makes older entries unreachable, and purgePromptVersion removes one version only. Storage is a small CacheStore interface with an in-memory FIFO implementation and a Redis implementation over a minimal RedisLike command surface, so the core does not import a Redis client. Threshold selection and savings are measured by evaluateThresholds and measureSavings over labelled pairs and sample sets, with all tests using deterministic fixtures.

## Consequences

Lookups scan all entries of one prompt version, so cost grows with the number of entries; capacity limits bound it (default 10000 in memory, 1000 per version in Redis). Redis writes are not atomic across the entry and index keys, so a crash can leave a stale index member, which reads prune. The default threshold is a fixture result, not a general accuracy claim, and must be re-measured on each application's questions. Embedders must be supplied by the application; the bundled hash embedder is for tests and demos only.
