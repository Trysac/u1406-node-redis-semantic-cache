import { assertLimit, MAX_EMBEDDING_DIMENSIONS } from "./limits.js";

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/**
 * Deterministic bag-of-words embedder. Each token (letters and digits, case-insensitive) is hashed
 * into one of `dimensions` buckets and adds a signed count to it. It is meant for tests, demos and
 * offline use; it is not a semantic model.
 *
 * @param dimensions - Vector size, an integer between 1 and 4096. Defaults to 64.
 * @returns A function mapping text to an embedding of exactly `dimensions` numbers.
 * @throws {SemanticCacheError} With code INVALID_CONFIG when `dimensions` is out of range.
 */
export function createHashEmbedder(dimensions = 64): (text: string) => number[] {
  assertLimit(dimensions, "dimensions", MAX_EMBEDDING_DIMENSIONS);
  return (text: string): number[] => {
    const vector = new Array<number>(dimensions).fill(0);
    const tokens = text
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((token) => token.length > 0);
    for (const token of tokens) {
      const hash = fnv1a(token);
      const index = hash % dimensions;
      const sign = ((hash >>> 16) & 1) === 1 ? 1 : -1;
      vector[index] = (vector[index] ?? 0) + sign;
    }
    return vector;
  };
}

function fnv1a(token: string): number {
  let hash = FNV_OFFSET_BASIS;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}
