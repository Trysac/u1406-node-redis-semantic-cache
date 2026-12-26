import { describe, expect, it } from "vitest";
import { DEFAULT_THRESHOLD, evaluateThresholds, type LabelledPair } from "../src/index.js";
import { errorCodeOf, tableEmbedder, unitVector } from "./support/vectors.js";

const embed = tableEmbedder({
  anchor: unitVector(0),
  "same-5": unitVector(5),
  "same-10": unitVector(10),
  "same-20": unitVector(20),
  "other-30": unitVector(30),
  "other-40": unitVector(40),
});

const pairs: LabelledPair[] = [
  { first: "anchor", second: "same-5", same: true },
  { first: "anchor", second: "same-10", same: true },
  { first: "anchor", second: "same-20", same: true },
  { first: "anchor", second: "other-30", same: false },
  { first: "anchor", second: "other-40", same: false },
];

describe("evaluateThresholds", () => {
  it("counts hits and false hits at several thresholds", () => {
    const rows = evaluateThresholds(pairs, embed, [0.8, 0.9, 0.95]);
    expect(
      rows.map((row) => ({ threshold: row.threshold, hits: row.hits, falseHits: row.falseHits })),
    ).toEqual([
      { threshold: 0.8, hits: 3, falseHits: 1 },
      { threshold: 0.9, hits: 3, falseHits: 0 },
      { threshold: 0.95, hits: 2, falseHits: 0 },
    ]);
  });

  it("reports pair counts and rates", () => {
    const [row] = evaluateThresholds(pairs, embed, [0.8]);
    expect(row).toMatchObject({
      samePairs: 3,
      differentPairs: 2,
      hitRate: 1,
      falseHitRate: 0.5,
    });
  });

  it("documents a default threshold that keeps the fixture false hits at zero", () => {
    expect(DEFAULT_THRESHOLD).toBe(0.9);
    const [row] = evaluateThresholds(pairs, embed, [DEFAULT_THRESHOLD]);
    expect(row).toMatchObject({ hits: 3, falseHits: 0, hitRate: 1, falseHitRate: 0 });
  });

  it("returns zero rates for a class of pairs that is empty", () => {
    const [row] = evaluateThresholds(pairs.slice(0, 3), embed, [0.9]);
    expect(row).toMatchObject({ differentPairs: 0, hitRate: 1, falseHitRate: 0 });
  });

  it("accepts the boundary thresholds -1 and 1", () => {
    expect(evaluateThresholds(pairs, embed, [-1, 1])).toHaveLength(2);
  });

  it("rejects invalid pairs and thresholds with INVALID_INPUT", () => {
    const tooMany = Array.from(
      { length: 10001 },
      (): LabelledPair => ({ first: "anchor", second: "same-5", same: true }),
    );
    const blank = [{ first: "  ", second: "same-5", same: true }];
    const notBoolean = [{ first: "anchor", second: "same-5", same: "yes" as unknown as boolean }];
    const badThresholds = [[], Array.from({ length: 101 }, () => 0.5), [2], [Number.NaN]];
    expect(errorCodeOf(() => evaluateThresholds([], embed, [0.9]))).toBe("INVALID_INPUT");
    expect(errorCodeOf(() => evaluateThresholds(tooMany, embed, [0.9]))).toBe("INVALID_INPUT");
    expect(errorCodeOf(() => evaluateThresholds(blank, embed, [0.9]))).toBe("INVALID_INPUT");
    expect(errorCodeOf(() => evaluateThresholds(notBoolean, embed, [0.9]))).toBe("INVALID_INPUT");
    for (const thresholds of badThresholds) {
      expect(errorCodeOf(() => evaluateThresholds(pairs, embed, thresholds))).toBe("INVALID_INPUT");
    }
  });
});
