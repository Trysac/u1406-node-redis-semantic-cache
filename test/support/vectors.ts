import { SemanticCacheError } from "../../src/index.js";

/** Unit vector at the given angle in degrees, so its cosine with [1, 0] is cos(angle). */
export function unitVector(degrees: number): number[] {
  const radians = (degrees * Math.PI) / 180;
  return [Math.cos(radians), Math.sin(radians)];
}

/** Embedder backed by a fixed table. Unknown texts throw so that a missing fixture fails loudly. */
export function tableEmbedder(
  table: Readonly<Record<string, readonly number[]>>,
): (text: string) => readonly number[] {
  return (text: string): readonly number[] => {
    const vector = table[text];
    if (vector === undefined) {
      throw new Error("test fixture missing for this text");
    }
    return vector;
  };
}

/** Returns the SemanticCacheError code thrown by `fn`, "none" when it does not throw. */
export function errorCodeOf(fn: () => unknown): string {
  try {
    fn();
    return "none";
  } catch (error) {
    return error instanceof SemanticCacheError ? error.code : "unexpected";
  }
}
