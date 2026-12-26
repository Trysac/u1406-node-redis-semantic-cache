import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type CacheRecord, createRedisStore, type RedisLike, SemanticCache } from "../src/index.js";
import { errorCodeOf, tableEmbedder, unitVector } from "./support/vectors.js";

interface FakeRedis extends RedisLike {
  readonly values: Map<string, string>;
  readonly sets: Map<string, Set<string>>;
}

function createFakeRedis(): FakeRedis {
  const values = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  return {
    values,
    sets,
    get: async (key) => values.get(key) ?? null,
    set: async (key, value) => {
      values.set(key, value);
      return "OK";
    },
    sadd: async (key, member) => {
      const set = sets.get(key) ?? new Set<string>();
      sets.set(key, set);
      const added = !set.has(member);
      set.add(member);
      return added ? 1 : 0;
    },
    smembers: async (key) => [...(sets.get(key) ?? [])],
    srem: async (key, member) => (sets.get(key)?.delete(member) === true ? 1 : 0),
    del: async (key) => {
      const existed = values.delete(key) || sets.delete(key);
      return existed ? 1 : 0;
    },
  };
}

function record(id: string, promptVersion: string, sequence: number): CacheRecord {
  return { id, sequence, promptVersion, embedding: [1, 0], answer: `answer ${id}` };
}

describe("createRedisStore with an in-memory fake client", () => {
  it("stores entries under the namespace and lists them by prompt version", async () => {
    const client = createFakeRedis();
    const store = createRedisStore({ client, namespace: "test-ns" });
    await store.put(record("a", "v1", 1));
    await store.put(record("b", "v2", 2));
    await store.put(record("c", "v1", 3));
    expect((await store.list("v1")).map((item) => item.id)).toEqual(["a", "c"]);
    expect(client.values.has("test-ns:entry:a")).toBe(true);
    expect([...client.values.keys()].every((key) => key.startsWith("test-ns:"))).toBe(true);
  });

  it("uses the semcache namespace by default", async () => {
    const client = createFakeRedis();
    await createRedisStore({ client }).put(record("a", "v1", 1));
    expect(client.values.has("semcache:entry:a")).toBe(true);
  });

  it("encodes prompt versions in index keys", async () => {
    const client = createFakeRedis();
    const store = createRedisStore({ client });
    await store.put(record("x", "v:1/beta", 1));
    expect(client.sets.has("semcache:index:v%3A1%2Fbeta")).toBe(true);
    expect(await store.list("v:1/beta")).toHaveLength(1);
  });

  it("sorts listed records by sequence", async () => {
    const client = createFakeRedis();
    const store = createRedisStore({ client });
    await store.put(record("late", "v1", 3));
    await store.put(record("early", "v1", 1));
    expect((await store.list("v1")).map((item) => item.id)).toEqual(["early", "late"]);
  });

  it("prunes index members whose record is missing", async () => {
    const client = createFakeRedis();
    const store = createRedisStore({ client });
    await client.sadd("semcache:index:v1", "ghost");
    expect(await store.list("v1")).toEqual([]);
    expect(client.sets.get("semcache:index:v1")?.has("ghost")).toBe(false);
  });

  it("reports corrupt stored entries as STORE_FAILURE", async () => {
    const client = createFakeRedis();
    const store = createRedisStore({ client });
    await client.sadd("semcache:index:v1", "bad");
    await client.set("semcache:entry:bad", "not json");
    await expect(store.list("v1")).rejects.toMatchObject({ code: "STORE_FAILURE" });
  });

  it("reports entries with an invalid shape as STORE_FAILURE", async () => {
    const client = createFakeRedis();
    const store = createRedisStore({ client });
    await client.sadd("semcache:index:v1", "bad");
    await client.set("semcache:entry:bad", JSON.stringify({ id: "bad" }));
    await expect(store.list("v1")).rejects.toMatchObject({ code: "STORE_FAILURE" });
  });

  it("refuses oversized stored entries before parsing them", async () => {
    const client = createFakeRedis();
    const store = createRedisStore({ client });
    await client.sadd("semcache:index:v1", "big");
    await client.set("semcache:entry:big", "x".repeat(2000001));
    await expect(store.list("v1")).rejects.toMatchObject({ code: "STORE_FAILURE" });
  });

  it("evicts the oldest records beyond maxEntriesPerVersion", async () => {
    const client = createFakeRedis();
    const store = createRedisStore({ client, maxEntriesPerVersion: 2 });
    await store.put(record("a", "v1", 1));
    await store.put(record("b", "v1", 2));
    await store.put(record("c", "v1", 3));
    expect((await store.list("v1")).map((item) => item.id)).toEqual(["b", "c"]);
    expect(client.values.has("semcache:entry:a")).toBe(false);
  });

  it("removes one prompt version and reports the count", async () => {
    const client = createFakeRedis();
    const store = createRedisStore({ client });
    await store.put(record("a", "v1", 1));
    await store.put(record("b", "v1", 2));
    await store.put(record("c", "v2", 3));
    expect(await store.removePromptVersion("v1")).toBe(2);
    expect(await store.list("v1")).toEqual([]);
    expect(await store.list("v2")).toHaveLength(1);
    expect(await store.removePromptVersion("unknown")).toBe(0);
  });

  it("validates the namespace and the per-version capacity", () => {
    const client = createFakeRedis();
    for (const namespace of ["", "bad:ns", "x".repeat(65)]) {
      expect(errorCodeOf(() => createRedisStore({ client, namespace }))).toBe("INVALID_CONFIG");
    }
    expect(errorCodeOf(() => createRedisStore({ client, maxEntriesPerVersion: 0 }))).toBe(
      "INVALID_CONFIG",
    );
  });

  it("works behind SemanticCache and keeps prompt versions apart", async () => {
    const client = createFakeRedis();
    const embed = tableEmbedder({
      "How to reset": unitVector(0),
      "How to reset again": unitVector(4),
    });
    const v1 = new SemanticCache({
      store: createRedisStore({ client }),
      embed,
      promptVersion: "v1",
    });
    await v1.store("How to reset", "Use the link");
    expect(await v1.lookup("How to reset again")).toMatchObject({
      hit: true,
      answer: "Use the link",
    });
    const v2 = new SemanticCache({
      store: createRedisStore({ client }),
      embed,
      promptVersion: "v2",
    });
    expect(await v2.lookup("How to reset again")).toMatchObject({ hit: false });
  });
});

function adaptIoredis(client: Redis): RedisLike {
  return {
    get: (key) => client.get(key),
    set: (key, value) => client.set(key, value),
    sadd: (key, member) => client.sadd(key, member),
    smembers: (key) => client.smembers(key),
    srem: (key, member) => client.srem(key, member),
    del: (key) => client.del(key),
  };
}

const redisUrl = process.env.REDIS_URL;
if (redisUrl === undefined) {
  console.warn("REDIS_URL is not set: skipping the real Redis tests.");
}
const describeWithRedis = redisUrl === undefined ? describe.skip : describe;

describeWithRedis("createRedisStore against a real Redis (REDIS_URL)", () => {
  let client: Redis | undefined;

  beforeAll(() => {
    client = new Redis(redisUrl ?? "");
  });

  afterAll(async () => {
    await client?.quit();
  });

  it("round-trips a cache entry through the server", async () => {
    if (client === undefined) {
      throw new Error("Redis client was not initialised");
    }
    const store = createRedisStore({
      client: adaptIoredis(client),
      namespace: `test-${randomUUID()}`,
    });
    const cache = new SemanticCache({
      store,
      embed: tableEmbedder({
        "How to reset": unitVector(0),
        "How to reset again": unitVector(4),
      }),
      promptVersion: "v1",
    });
    await cache.store("How to reset", "Use the link");
    expect(await cache.lookup("How to reset again")).toMatchObject({ hit: true });
    expect(await cache.purgePromptVersion("v1")).toBe(1);
  });
});
