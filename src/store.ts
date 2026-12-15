import { assertLimit, MAX_ANSWER_LIMIT, MAX_STORE_ENTRIES } from "./limits.js";
import { assertEmbedding } from "./similarity.js";

/** One cached answer with the embedding of its question and the prompt version it belongs to. */
export interface CacheRecord {
  /** Unique identifier of the entry. */
  readonly id: string;
  /** Monotonic write order used to break ties and to evict the oldest entries first. */
  readonly sequence: number;
  /** Prompt version the answer was produced with. */
  readonly promptVersion: string;
  /** Embedding of the question. */
  readonly embedding: readonly number[];
  /** Cached answer text. */
  readonly answer: string;
}

/** Storage backend of the semantic cache. */
export interface CacheStore {
  /** Stores or replaces a record. */
  put(record: CacheRecord): Promise<void>;
  /** Lists the records of one prompt version in write order. */
  list(promptVersion: string): Promise<readonly CacheRecord[]>;
  /** Removes the records of one prompt version and returns how many were removed. */
  removePromptVersion(promptVersion: string): Promise<number>;
}

/** Default number of entries kept by the in-memory store. */
export const DEFAULT_MAX_STORE_ENTRIES = 10000;

/**
 * Checks that an unknown value has the shape of a CacheRecord.
 *
 * @param value - Untrusted value, for example parsed from storage.
 * @returns True when the value is a well-formed record.
 */
export function isCacheRecord(value: unknown): value is CacheRecord {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  try {
    assertEmbedding(candidate.embedding, "embedding");
  } catch {
    return false;
  }
  return (
    typeof candidate.id === "string" &&
    candidate.id !== "" &&
    typeof candidate.sequence === "number" &&
    Number.isSafeInteger(candidate.sequence) &&
    typeof candidate.promptVersion === "string" &&
    typeof candidate.answer === "string" &&
    candidate.answer.length <= MAX_ANSWER_LIMIT
  );
}

/**
 * Creates an in-memory store. When more than `maxEntries` records are held, the oldest written
 * records are evicted first (FIFO).
 *
 * @param options - Optional `maxEntries`, an integer between 1 and 1000000 (default 10000).
 * @returns A CacheStore that lives in the current process.
 * @throws {SemanticCacheError} With code INVALID_CONFIG when `maxEntries` is out of range.
 */
export function createMemoryStore(options: { readonly maxEntries?: number } = {}): CacheStore {
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_STORE_ENTRIES;
  assertLimit(maxEntries, "maxEntries", MAX_STORE_ENTRIES);
  const records = new Map<string, CacheRecord>();
  return {
    async put(record: CacheRecord): Promise<void> {
      records.delete(record.id);
      records.set(record.id, record);
      while (records.size > maxEntries) {
        const oldest = records.keys().next().value;
        if (oldest !== undefined) {
          records.delete(oldest);
        }
      }
    },
    async list(promptVersion: string): Promise<readonly CacheRecord[]> {
      return [...records.values()].filter((record) => record.promptVersion === promptVersion);
    },
    async removePromptVersion(promptVersion: string): Promise<number> {
      let removed = 0;
      for (const [id, record] of records) {
        if (record.promptVersion === promptVersion) {
          records.delete(id);
          removed += 1;
        }
      }
      return removed;
    },
  };
}
