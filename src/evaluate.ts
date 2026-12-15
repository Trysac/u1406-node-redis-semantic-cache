import { SemanticCacheError } from "./errors.js";
import {
  assertText,
  DEFAULT_MAX_QUESTION_LENGTH,
  MAX_EVALUATION_PAIRS,
  MAX_EVALUATION_THRESHOLDS,
} from "./limits.js";
import { cosineSimilarity } from "./similarity.js";

/** A pair of questions with the label saying whether they mean the same thing. */
export interface LabelledPair {
  readonly first: string;
  readonly second: string;
  readonly same: boolean;
}

/** Hit and false-hit counts at one threshold. */
export interface ThresholdRow {
  readonly threshold: number;
  /** Same-intent pairs whose similarity reaches the threshold. */
  readonly hits: number;
  /** Different-intent pairs whose similarity reaches the threshold. */
  readonly falseHits: number;
  readonly samePairs: number;
  readonly differentPairs: number;
  /** hits divided by samePairs, 0 when there are no same-intent pairs. */
  readonly hitRate: number;
  /** falseHits divided by differentPairs, 0 when there are no different-intent pairs. */
  readonly falseHitRate: number;
}

/**
 * Counts hits and false hits of labelled question pairs at each threshold, so a threshold can be
 * chosen from measurements.
 *
 * @param pairs - Labelled pairs, 1 to 10000 items.
 * @param embed - Synchronous embedder used for both questions of every pair.
 * @param thresholds - Thresholds to evaluate, 1 to 100 finite values between -1 and 1.
 * @returns One row per threshold, in the given order.
 * @throws {SemanticCacheError} With code INVALID_INPUT for invalid pairs or thresholds.
 */
export function evaluateThresholds(
  pairs: readonly LabelledPair[],
  embed: (text: string) => readonly number[],
  thresholds: readonly number[],
): ThresholdRow[] {
  if (pairs.length === 0 || pairs.length > MAX_EVALUATION_PAIRS) {
    throw new SemanticCacheError(
      "INVALID_INPUT",
      `pairs must contain between 1 and ${MAX_EVALUATION_PAIRS} items`,
    );
  }
  if (thresholds.length === 0 || thresholds.length > MAX_EVALUATION_THRESHOLDS) {
    throw new SemanticCacheError(
      "INVALID_INPUT",
      `thresholds must contain between 1 and ${MAX_EVALUATION_THRESHOLDS} values`,
    );
  }
  for (const threshold of thresholds) {
    if (!Number.isFinite(threshold) || threshold < -1 || threshold > 1) {
      throw new SemanticCacheError(
        "INVALID_INPUT",
        "thresholds must be finite numbers between -1 and 1",
      );
    }
  }
  const scored = pairs.map((pair) => {
    assertText(pair.first, "pair first text", DEFAULT_MAX_QUESTION_LENGTH, "INVALID_INPUT");
    assertText(pair.second, "pair second text", DEFAULT_MAX_QUESTION_LENGTH, "INVALID_INPUT");
    if (typeof pair.same !== "boolean") {
      throw new SemanticCacheError("INVALID_INPUT", "pair same flag must be a boolean");
    }
    return {
      same: pair.same,
      similarity: cosineSimilarity(embed(pair.first), embed(pair.second)),
    };
  });
  const samePairs = scored.filter((item) => item.same).length;
  const differentPairs = scored.length - samePairs;
  return thresholds.map((threshold) => {
    let hits = 0;
    let falseHits = 0;
    for (const item of scored) {
      if (item.similarity >= threshold) {
        if (item.same) {
          hits += 1;
        } else {
          falseHits += 1;
        }
      }
    }
    return {
      threshold,
      hits,
      falseHits,
      samePairs,
      differentPairs,
      hitRate: ratio(hits, samePairs),
      falseHitRate: ratio(falseHits, differentPairs),
    };
  });
}

function ratio(part: number, whole: number): number {
  return whole === 0 ? 0 : part / whole;
}
