/** Stable, machine-readable error codes raised by the library. */
export type SemanticCacheErrorCode = "INVALID_INPUT" | "INVALID_CONFIG" | "STORE_FAILURE";

/**
 * Base error of the library. The `code` is stable across releases. Messages never contain input
 * text, secrets or more than 200 characters of input.
 */
export class SemanticCacheError extends Error {
  /** Stable machine-readable code. */
  readonly code: SemanticCacheErrorCode;

  /**
   * @param code - Stable error code.
   * @param message - Human-readable description that never includes input text.
   */
  constructor(code: SemanticCacheErrorCode, message: string) {
    super(message);
    this.name = "SemanticCacheError";
    this.code = code;
  }
}
