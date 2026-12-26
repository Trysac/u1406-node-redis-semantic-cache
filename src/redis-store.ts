import { SemanticCacheError } from "./errors.js";
import { assertLimit, MAX_STORE_ENTRIES } from "./limits.js";
import { type CacheRecord, type CacheStore, isCacheRecord } from "./store.js";

/**
 * Minimal Redis command surface used by the store. A thin adapter around an ioredis client can
 * provide it; the store never imports the client library itself.
 */
export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<unknown>;
  sadd(key: string, member: string): Promise<number>;
  smembers(key: string): Promise<string[]>;
  srem(key: string, member: string): Promise<number>;
  del(key: string): Promise<number>;
}

/** Options of createRedisStore. */
export interface RedisStoreOptions {
  /** Redis command surface. */
  readonly client: RedisLike;
  /** Key prefix of 1 to 64 letters, digits, underscores or hyphens. Defaults to `semcache`. */
  readonly namespace?: string;
  /** Entries kept per prompt version; the oldest are evicted first. Defaults to 1000. */
  readonly maxEntriesPerVersion?: number;
}

const DEFAULT_NAMESPACE = "semcache";
const NAMESPACE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const DEFAULT_MAX_ENTRIES_PER_VERSION = 1000;
const MAX_STORED_ENTRY_CHARS = 2000000;

/**
 * Creates a CacheStore that keeps records in Redis. Each record is stored as JSON under
 * `<namespace>:entry:<id>`, and a set `<namespace>:index:<encoded version>` lists the ids of one
 * prompt version. Stale index members are pruned on read, and writes evict the oldest records of a
 * version beyond `maxEntriesPerVersion`.
 *
 * @param options - Client, optional namespace and per-version capacity.
 * @returns A CacheStore backed by the given client.
 * @throws {SemanticCacheError} With code INVALID_CONFIG for an invalid namespace or capacity.
 */
export function createRedisStore(options: RedisStoreOptions): CacheStore {
  const namespace = options.namespace ?? DEFAULT_NAMESPACE;
  if (!NAMESPACE_PATTERN.test(namespace)) {
    throw new SemanticCacheError(
      "INVALID_CONFIG",
      "namespace must be 1 to 64 letters, digits, underscores or hyphens",
    );
  }
  const maxEntriesPerVersion = options.maxEntriesPerVersion ?? DEFAULT_MAX_ENTRIES_PER_VERSION;
  assertLimit(maxEntriesPerVersion, "maxEntriesPerVersion", MAX_STORE_ENTRIES);
  const { client } = options;
  const indexKey = (promptVersion: string): string =>
    `${namespace}:index:${encodeURIComponent(promptVersion)}`;
  const entryKey = (id: string): string => `${namespace}:entry:${id}`;

  const loadVersion = async (promptVersion: string): Promise<CacheRecord[]> => {
    const key = indexKey(promptVersion);
    const ids = await client.smembers(key);
    const records: CacheRecord[] = [];
    for (const id of ids) {
      const raw = await client.get(entryKey(id));
      if (raw === null) {
        await client.srem(key, id);
      } else {
        records.push(parseRecord(raw));
      }
    }
    return records.sort((a, b) => a.sequence - b.sequence);
  };

  return {
    async put(record: CacheRecord): Promise<void> {
      await client.set(entryKey(record.id), JSON.stringify(record));
      const key = indexKey(record.promptVersion);
      await client.sadd(key, record.id);
      const records = await loadVersion(record.promptVersion);
      const excess = records.length - maxEntriesPerVersion;
      for (const stale of records.slice(0, Math.max(excess, 0))) {
        await client.del(entryKey(stale.id));
        await client.srem(key, stale.id);
      }
    },
    list: loadVersion,
    async removePromptVersion(promptVersion: string): Promise<number> {
      const key = indexKey(promptVersion);
      const ids = await client.smembers(key);
      let removed = 0;
      for (const id of ids) {
        removed += await client.del(entryKey(id));
      }
      await client.del(key);
      return removed;
    },
  };
}

function parseRecord(raw: string): CacheRecord {
  if (raw.length > MAX_STORED_ENTRY_CHARS) {
    throw new SemanticCacheError("STORE_FAILURE", "stored cache entry exceeds the size limit");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new SemanticCacheError("STORE_FAILURE", "stored cache entry is not valid JSON");
  }
  if (!isCacheRecord(parsed)) {
    throw new SemanticCacheError("STORE_FAILURE", "stored cache entry has an invalid shape");
  }
  return parsed;
}
