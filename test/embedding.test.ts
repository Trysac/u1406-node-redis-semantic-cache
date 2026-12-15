import { describe, expect, it } from "vitest";
import { cosineSimilarity, createHashEmbedder } from "../src/index.js";
import { errorCodeOf } from "./support/vectors.js";

describe("createHashEmbedder", () => {
  it("returns vectors of the configured size, 64 by default", () => {
    expect(createHashEmbedder()("reset my password")).toHaveLength(64);
    expect(createHashEmbedder(8)("reset my password")).toHaveLength(8);
  });

  it("ignores case and punctuation", () => {
    const embed = createHashEmbedder(128);
    expect(embed("Hello, world!")).toEqual(embed("hello WORLD"));
  });

  it("maps text without letters or digits to the zero vector", () => {
    const vector = createHashEmbedder(16)("?!  ...");
    expect(vector.every((value) => value === 0)).toBe(true);
  });

  it("gives identical texts a cosine similarity of 1", () => {
    const embed = createHashEmbedder(256);
    expect(
      cosineSimilarity(embed("how do I reset my password"), embed("how do I reset my password")),
    ).toBe(1);
  });

  it("treats accented letters as letters", () => {
    const embed = createHashEmbedder(64);
    expect(embed("Café")).toEqual(embed("café"));
    expect(embed("café").some((value) => value !== 0)).toBe(true);
  });

  it("accepts the boundary sizes and rejects sizes outside 1 to 4096", () => {
    expect(createHashEmbedder(1)("a")).toHaveLength(1);
    expect(createHashEmbedder(4096)("a")).toHaveLength(4096);
    for (const bad of [0, 1.5, 4097, Number.NaN]) {
      expect(errorCodeOf(() => createHashEmbedder(bad))).toBe("INVALID_CONFIG");
    }
  });
});
