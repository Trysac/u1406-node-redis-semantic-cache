import { SemanticCacheError, type SemanticCacheErrorCode } from "./errors.js";

/** Default maximum length, in characters, of a question. */
export const DEFAULT_MAX_QUESTION_LENGTH = 2000;
/** Default maximum length, in characters, of a stored answer. */
export const DEFAULT_MAX_ANSWER_LENGTH = 20000;
/** Largest accepted value for `maxQuestionLength`. */
export const MAX_QUESTION_LIMIT = 100000;
/** Largest accepted value for `maxAnswerLength`. */
export const MAX_ANSWER_LIMIT = 1000000;
/** Largest number of dimensions accepted for an embedding. */
export const MAX_EMBEDDING_DIMENSIONS = 4096;
/** Longest accepted prompt version, in characters. */
export const MAX_PROMPT_VERSION_LENGTH = 128;
/** Largest accepted number of entries kept by a store. */
export const MAX_STORE_ENTRIES = 1000000;
/** Largest number of sample questions accepted by `measureSavings`. */
export const MAX_SAVINGS_QUESTIONS = 10000;
/** Largest number of labelled pairs accepted by `evaluateThresholds`. */
export const MAX_EVALUATION_PAIRS = 10000;
/** Largest number of thresholds accepted by `evaluateThresholds`. */
export const MAX_EVALUATION_THRESHOLDS = 100;

/**
 * Asserts that `value` is a non-blank string of at most `max` characters.
 *
 * @param value - Untrusted value to check.
 * @param name - Label used in the error message.
 * @param max - Maximum length in characters.
 * @param code - Error code to raise when the check fails.
 * @throws {SemanticCacheError} With `code` when the check fails.
 */
export function assertText(
  value: unknown,
  name: string,
  max: number,
  code: SemanticCacheErrorCode,
): asserts value is string {
  if (typeof value !== "string" || value.trim() === "" || value.length > max) {
    throw new SemanticCacheError(
      code,
      `${name} must be a non-empty string of at most ${max} characters`,
    );
  }
}

/**
 * Asserts that `value` is an integer between 1 and `max`.
 *
 * @param value - Configuration value to check.
 * @param name - Option name used in the error message.
 * @param max - Largest accepted value.
 * @throws {SemanticCacheError} With code INVALID_CONFIG when the check fails.
 */
export function assertLimit(value: number, name: string, max: number): void {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new SemanticCacheError(
      "INVALID_CONFIG",
      `${name} must be an integer between 1 and ${max}`,
    );
  }
}
