import { describe, expect, it } from "vitest";
import { createMemoryStore, DEFAULT_THRESHOLD, SemanticCache } from "../src/index.js";
import { errorCodeOf, tableEmbedder, unitVector } from "./support/vectors.js";

function cacheFor(
  table: Readonly<Record<string, readonly number[]>>,
  overrides: { readonly threshold?: number; readonly promptVersion?: string } = {},
): SemanticCache {
  return new SemanticCache({
    store: createMemoryStore(),
    embed: tableEmbedder(table),
    promptVersion: "p1",
    ...overrides,
  });
}

describe("SemanticCache lookup", () => {
  it("returns the stored answer when similarity meets the threshold", async () => {
    const cache = cacheFor({
      "reset password": unitVector(0),
      "reset my password": unitVector(4),
    });
    await cache.store("reset password", "Use the reset link.");
    const result = await cache.lookup("reset my password");
    expect(result).toMatchObject({ hit: true, answer: "Use the reset link." });
    if (result.hit) {
      expect(result.similarity).toBeCloseTo(Math.cos((4 * Math.PI) / 180), 10);
    }
  });

  it("misses below the threshold and reports the nearest similarity", async () => {
    const cache = cacheFor({
      "reset password": unitVector(0),
      "refund policy": unitVector(60),
    });
    await cache.store("reset password", "Use the reset link.");
    const result = await cache.lookup("refund policy");
    expect(result.hit).toBe(false);
    expect(result.similarity).toBeCloseTo(0.5, 10);
  });

  it("returns the nearest entry when several pass the threshold", async () => {
    const cache = cacheFor({
      a: unitVector(0),
      b: unitVector(8),
      query: unitVector(6),
    });
    await cache.store("a", "answer A");
    await cache.store("b", "answer B");
    expect(await cache.lookup("query")).toMatchObject({ hit: true, answer: "answer B" });
  });

  it("reports no similarity when the store is empty", async () => {
    const cache = cacheFor({ q: unitVector(0) });
    expect(await cache.lookup("q")).toEqual({ hit: false, similarity: null });
  });

  it("accepts a similarity equal to the threshold", async () => {
    const cache = cacheFor({ x: [1, 0], y: [1, 0] }, { threshold: 1 });
    await cache.store("x", "answer");
    expect(await cache.lookup("y")).toMatchObject({ hit: true, similarity: 1 });
  });

  it("honours a custom threshold", async () => {
    const cache = cacheFor(
      {
        base: unitVector(0),
        near: unitVector(5),
        farther: unitVector(10),
      },
      { threshold: 0.99 },
    );
    await cache.store("base", "answer");
    expect(await cache.lookup("near")).toMatchObject({ hit: true });
    expect(await cache.lookup("farther")).toMatchObject({ hit: false });
    expect(cache.threshold).toBe(0.99);
  });

  it("uses 0.9 as the documented default threshold", () => {
    expect(DEFAULT_THRESHOLD).toBe(0.9);
    expect(cacheFor({}).threshold).toBe(0.9);
  });

  it("returns the id of the matched entry from the id factory", async () => {
    const cache = new SemanticCache({
      store: createMemoryStore(),
      embed: tableEmbedder({ q: unitVector(0) }),
      promptVersion: "p1",
      createId: () => "fixed-id",
    });
    await cache.store("q", "answer");
    expect(await cache.lookup("q")).toMatchObject({ hit: true, id: "fixed-id" });
  });

  it("accepts asynchronous embedders", async () => {
    const sync = tableEmbedder({ q: unitVector(0) });
    const cache = new SemanticCache({
      store: createMemoryStore(),
      embed: async (text: string) => sync(text),
      promptVersion: "p1",
    });
    await cache.store("q", "answer");
    expect(await cache.lookup("q")).toMatchObject({ hit: true });
  });
});

describe("SemanticCache prompt versions", () => {
  it("invalidates older versions without deleting their entries", async () => {
    const store = createMemoryStore();
    const embed = tableEmbedder({ q: unitVector(0), "q again": unitVector(2) });
    const v1 = new SemanticCache({ store, embed, promptVersion: "v1" });
    await v1.store("q", "old answer");
    const v2 = new SemanticCache({ store, embed, promptVersion: "v2" });
    expect(await v2.lookup("q again")).toMatchObject({ hit: false });
    await v2.store("q", "new answer");
    expect(await v2.lookup("q again")).toMatchObject({ hit: true, answer: "new answer" });
    expect(await v1.lookup("q again")).toMatchObject({ hit: true, answer: "old answer" });
    expect(await v2.purgePromptVersion("v1")).toBe(1);
    expect(await v1.lookup("q again")).toMatchObject({ hit: false });
    expect(await v2.lookup("q again")).toMatchObject({ hit: true });
    expect(await v2.purgePromptVersion("v9")).toBe(0);
  });
});

describe("SemanticCache validation", () => {
  it("rejects blank or oversized questions and answers", async () => {
    const cache = cacheFor({ q: unitVector(0) });
    await expect(cache.lookup("   ")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(cache.lookup("a".repeat(2001))).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(cache.store("q", "")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(cache.store("q", "a".repeat(20001))).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
  });

  it("honours custom question and answer limits", async () => {
    const cache = new SemanticCache({
      store: createMemoryStore(),
      embed: tableEmbedder({ "123456": unitVector(0) }),
      promptVersion: "p1",
      maxQuestionLength: 5,
      maxAnswerLength: 3,
    });
    await expect(cache.lookup("123456")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(cache.store("q", "1234")).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("rejects invalid configuration with INVALID_CONFIG", () => {
    const base = { store: createMemoryStore(), embed: tableEmbedder({}), promptVersion: "p" };
    const bad = [
      { ...base, promptVersion: "" },
      { ...base, promptVersion: "v".repeat(129) },
      { ...base, threshold: Number.NaN },
      { ...base, threshold: 1.5 },
      { ...base, threshold: -2 },
      { ...base, maxQuestionLength: 0 },
      { ...base, maxQuestionLength: 100001 },
      { ...base, maxAnswerLength: 1000001 },
    ];
    for (const options of bad) {
      expect(errorCodeOf(() => new SemanticCache(options))).toBe("INVALID_CONFIG");
    }
  });

  it("rejects embeddings that are empty, non-finite or not arrays", async () => {
    const empty = new SemanticCache({
      store: createMemoryStore(),
      embed: () => [],
      promptVersion: "p1",
    });
    await expect(empty.store("q", "a")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(empty.lookup("q")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const nan = new SemanticCache({
      store: createMemoryStore(),
      embed: () => [Number.NaN],
      promptVersion: "p1",
    });
    await expect(nan.store("q", "a")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(nan.lookup("q")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const notArray = new SemanticCache({
      store: createMemoryStore(),
      embed: () => "oops" as unknown as number[],
      promptVersion: "p1",
    });
    await expect(notArray.lookup("q")).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("rejects an invalid prompt version on purge", async () => {
    const cache = cacheFor({});
    await expect(cache.purgePromptVersion("")).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});
