import { describe, expect, it } from "vitest";
import { type CacheRecord, createMemoryStore, isCacheRecord } from "../src/store.js";
import { errorCodeOf } from "./support/vectors.js";

function record(id: string, promptVersion = "v1", sequence = 1): CacheRecord {
  return { id, sequence, promptVersion, embedding: [1, 0], answer: `answer ${id}` };
}

describe("createMemoryStore", () => {
  it("lists the records of one prompt version in write order", async () => {
    const store = createMemoryStore();
    await store.put(record("a"));
    await store.put(record("b", "v2"));
    await store.put(record("c"));
    expect((await store.list("v1")).map((item) => item.id)).toEqual(["a", "c"]);
    expect(await store.list("unknown")).toEqual([]);
  });

  it("replaces a record that is put again with the same id", async () => {
    const store = createMemoryStore();
    await store.put(record("a"));
    await store.put({ ...record("a"), answer: "updated" });
    const listed = await store.list("v1");
    expect(listed).toHaveLength(1);
    expect(listed[0]?.answer).toBe("updated");
  });

  it("evicts the oldest records beyond maxEntries", async () => {
    const store = createMemoryStore({ maxEntries: 2 });
    await store.put(record("a"));
    await store.put(record("b"));
    await store.put(record("c"));
    expect((await store.list("v1")).map((item) => item.id)).toEqual(["b", "c"]);
  });

  it("removes only the records of the named prompt version", async () => {
    const store = createMemoryStore();
    await store.put(record("a", "v1"));
    await store.put(record("b", "v2"));
    await store.put(record("c", "v1"));
    expect(await store.removePromptVersion("v1")).toBe(2);
    expect(await store.list("v1")).toEqual([]);
    expect(await store.list("v2")).toHaveLength(1);
    expect(await store.removePromptVersion("v1")).toBe(0);
  });

  it("validates maxEntries", () => {
    for (const bad of [0, 1.5, 1000001]) {
      expect(errorCodeOf(() => createMemoryStore({ maxEntries: bad }))).toBe("INVALID_CONFIG");
    }
    expect(errorCodeOf(() => createMemoryStore())).toBe("none");
  });
});

describe("isCacheRecord", () => {
  it("accepts well-formed records", () => {
    expect(isCacheRecord(record("a"))).toBe(true);
  });

  it("rejects malformed values", () => {
    const valid = record("a");
    const cases: unknown[] = [
      null,
      "text",
      { ...valid, id: "" },
      { ...valid, id: 7 },
      { ...valid, sequence: 1.5 },
      { ...valid, promptVersion: 3 },
      { ...valid, answer: 42 },
      { ...valid, answer: "x".repeat(1000001) },
      { ...valid, embedding: [] },
      { ...valid, embedding: [Number.NaN] },
    ];
    for (const value of cases) {
      expect(isCacheRecord(value)).toBe(false);
    }
  });
});
