import { SemanticCacheError } from "./errors.js";
import { MAX_EMBEDDING_DIMENSIONS } from "./limits.js";

/**
 * Asserts that `value` is an embedding: a non-empty array of at most MAX_EMBEDDING_DIMENSIONS
 * finite numbers.
 *
 * @param value - Untrusted value to check.
 * @param name - Label used in the error message.
 * @throws {SemanticCacheError} With code INVALID_INPUT when the check fails.
 */
export function assertEmbedding(value: unknown, name: string): asserts value is readonly number[] {
  if (!Array.isArray(value)) {
    throw new SemanticCacheError("INVALID_INPUT", `${name} must be an array of numbers`);
  }
  if (value.length === 0 || value.length > MAX_EMBEDDING_DIMENSIONS) {
    throw new SemanticCacheError(
      "INVALID_INPUT",
      `${name} must have between 1 and ${MAX_EMBEDDING_DIMENSIONS} dimensions`,
    );
  }
  for (const component of value) {
    if (typeof component !== "number" || !Number.isFinite(component)) {
      throw new SemanticCacheError("INVALID_INPUT", `${name} must contain only finite numbers`);
    }
  }
}

/**
 * Cosine similarity of two embeddings, clamped to the range [-1, 1]. Returns 0 when either vector
 * is all zeros.
 *
 * @param a - First embedding.
 * @param b - Second embedding, with the same number of dimensions as `a`.
 * @returns The cosine similarity.
 * @throws {SemanticCacheError} With code INVALID_INPUT for empty, oversized, non-finite or
 * mismatched embeddings.
 */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  assertEmbedding(a, "first embedding");
  assertEmbedding(b, "second embedding");
  if (a.length !== b.length) {
    throw new SemanticCacheError(
      "INVALID_INPUT",
      "embeddings must have the same number of dimensions",
    );
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (normA === 0 || normB === 0) {
    return 0;
  }
  const value = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.min(1, Math.max(-1, value));
}
