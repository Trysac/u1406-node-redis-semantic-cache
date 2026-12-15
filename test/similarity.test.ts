import { describe, expect, it } from "vitest";
import { cosineSimilarity } from "../src/index.js";
import { errorCodeOf } from "./support/vectors.js";

describe("cosineSimilarity", () => {
  it("returns 1 for identical directions and -1 for opposite ones", () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBe(1);
    expect(cosineSimilarity([2, 0], [-1, 0])).toBe(-1);
  });

  it("returns 0 for orthogonal vectors", () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
  });

  it("matches the closed form for a 45 degree angle", () => {
    expect(cosineSimilarity([1, 1], [1, 0])).toBeCloseTo(Math.SQRT1_2, 12);
  });

  it("returns 0 when either vector is all zeros", () => {
    expect(cosineSimilarity([0, 0], [1, 0])).toBe(0);
    expect(cosineSimilarity([1, 0], [0, 0])).toBe(0);
  });

  it("accepts the largest allowed dimension and rejects one more", () => {
    expect(cosineSimilarity(new Array<number>(4096).fill(1), new Array<number>(4096).fill(1))).toBe(
      1,
    );
    const tooBig = new Array<number>(4097).fill(1);
    expect(errorCodeOf(() => cosineSimilarity(tooBig, tooBig))).toBe("INVALID_INPUT");
  });

  it("rejects empty, mismatched, non-array, non-finite and non-numeric embeddings", () => {
    expect(errorCodeOf(() => cosineSimilarity([], []))).toBe("INVALID_INPUT");
    expect(errorCodeOf(() => cosineSimilarity([1], [1, 0]))).toBe("INVALID_INPUT");
    expect(errorCodeOf(() => cosineSimilarity("ab" as unknown as number[], [1]))).toBe(
      "INVALID_INPUT",
    );
    expect(errorCodeOf(() => cosineSimilarity([Number.NaN], [1]))).toBe("INVALID_INPUT");
    expect(errorCodeOf(() => cosineSimilarity([Number.POSITIVE_INFINITY], [1]))).toBe(
      "INVALID_INPUT",
    );
    expect(errorCodeOf(() => cosineSimilarity(["1" as unknown as number], [1]))).toBe(
      "INVALID_INPUT",
    );
  });
});
