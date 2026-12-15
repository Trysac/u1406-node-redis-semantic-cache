# Security practices

This document describes the threat model of the library and the limits of what it defends against. The disclosure policy is in [../SECURITY.md](../SECURITY.md).

## Threat model

### Defended

- Oversized or blank questions and answers are rejected before embedding or storage (INVALID_INPUT).
- Embeddings must be non-empty arrays of at most 4096 finite numbers; anything else is rejected.
- Configuration values (threshold, lengths, capacities, namespace, prices) are validated and rejected with INVALID_CONFIG.
- Entries of different prompt versions never answer each other; the Redis index key encodes the version.
- Corrupt, non-JSON, malformed or oversized Redis entries are rejected with STORE_FAILURE instead of being returned.
- Error messages name the parameter and its limit; they do not repeat the input text.
- Redis key namespace is restricted to letters, digits, underscores and hyphens.

### Not defended

- Redis access control, authentication and transport encryption are the caller's responsibility; the library does not configure the client.
- Cached answers are returned as stored, without checking their content. Anyone able to write to the store can supply answers that will be served.
- Question text and answers are stored in plain text in the store, and the embeddings derived from questions are stored as well. The library does not encrypt or redact them.
- A similarity threshold does not guarantee a correct answer: a hit may return an answer to a different question when the threshold is too low. Use evaluateThresholds on your own questions.
- The bundled hash embedder is not a semantic model and is not suitable for production similarity.
- No rate limiting, quota or abuse control is performed.

### Limits of the implementation

- `lookup` reads all records of the prompt version and compares each one; cost grows linearly with the number of entries.
- The Redis store writes the entry and then the index membership in two separate commands, and eviction reads the whole version index on each write. A failure between commands can leave an entry without an index member, and concurrent writers can exceed `maxEntriesPerVersion` briefly.
- The in-memory store is limited to one process and is lost when the process stops.
- Limits are enforced on lengths of text in characters, not on bytes.

## Secrets

- No secrets, tokens or credentials belong in the repository, in logs or in stored entries.
- Redis credentials are supplied by the caller through their own client.

## Dependencies

- ioredis (>=5, <6) is the only allowed dependency and is used only by the real-Redis test.
- Commit the generated lock file so installs are reproducible.

## Publishing

- The package is prepared for publishing but has not been uploaded to a package registry.
