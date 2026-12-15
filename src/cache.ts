import { randomUUID } from "node:crypto";
import { SemanticCacheError } from "./errors.js";
import {
  assertLimit,
  assertText,
  DEFAULT_MAX_ANSWER_LENGTH,
  DEFAULT_MAX_QUESTION_LENGTH,
  MAX_ANSWER_LIMIT,
  MAX_PROMPT_VERSION_LENGTH,
  MAX_QUESTION_LIMIT,
} from "./limits.js";
import { assertEmbedding, cosineSimilarity } from "./similarity.js";
import type { CacheRecord, CacheStore } from "./store.js";

/**
 * Default similarity threshold. On the bundled fixture set (see test/evaluate.test.ts) 0.9 accepts
 * every same-intent pair and rejects the different-intent pairs. This is a fixture result, not a
 * general accuracy claim; measure with evaluateThresholds on your own questions.
 */
export const DEFAULT_THRESHOLD = 0.9;

/** Maps a question to its embedding. Synchronous and asynchronous embedders are both accepted. */
export type Embedder = (text: string) => readonly number[] | PromiseLike<readonly number[]>;

/** Options of SemanticCache. */
export interface SemanticCacheOptions {
  /** Storage backend, for example createMemoryStore() or createRedisStore(). */
  readonly store: CacheStore;
  /** Question embedder. */
  readonly embed: Embedder;
  /** Prompt version; entries written under another version are never returned. */
  readonly promptVersion: string;
  /** Minimum cosine similarity for a hit, between -1 and 1. Defaults to DEFAULT_THRESHOLD. */
  readonly threshold?: number;
  /** Longest accepted question, in characters. Defaults to 2000. */
  readonly maxQuestionLength?: number;
  /** Longest accepted answer, in characters. Defaults to 20000. */
  readonly maxAnswerLength?: number;
  /** Identifier factory for new entries. Defaults to randomUUID. */
  readonly createId?: () => string;
}

/** Outcome of a lookup. */
export type LookupResult =
  | {
      readonly hit: true;
      readonly answer: string;
      readonly similarity: number;
      readonly id: string;
    }
  | { readonly hit: false; readonly similarity: number | null };

/**
 * Semantic cache for LLM answers. A lookup embeds the question, finds the stored entry of the same
 * prompt version with the highest cosine similarity and returns its answer when that similarity is
 * at or above the threshold.
 */
export class SemanticCache {
  /** Similarity threshold in use. */
  readonly threshold: number;
  /** Prompt version in use. */
  readonly promptVersion: string;
  private readonly backend: CacheStore;
  private readonly embed: Embedder;
  private readonly maxQuestionLength: number;
  private readonly maxAnswerLength: number;
  private readonly createId: () => string;
  private sequence = 0;

  /**
   * @param options - Store, embedder, prompt version and optional limits.
   * @throws {SemanticCacheError} With code INVALID_CONFIG for an invalid option.
   */
  constructor(options: SemanticCacheOptions) {
    assertText(options.promptVersion, "promptVersion", MAX_PROMPT_VERSION_LENGTH, "INVALID_CONFIG");
    const threshold = options.threshold ?? DEFAULT_THRESHOLD;
    if (!Number.isFinite(threshold) || threshold < -1 || threshold > 1) {
      throw new SemanticCacheError(
        "INVALID_CONFIG",
        "threshold must be a finite number between -1 and 1",
      );
    }
    const maxQuestionLength = options.maxQuestionLength ?? DEFAULT_MAX_QUESTION_LENGTH;
    const maxAnswerLength = options.maxAnswerLength ?? DEFAULT_MAX_ANSWER_LENGTH;
    assertLimit(maxQuestionLength, "maxQuestionLength", MAX_QUESTION_LIMIT);
    assertLimit(maxAnswerLength, "maxAnswerLength", MAX_ANSWER_LIMIT);
    this.promptVersion = options.promptVersion;
    this.threshold = threshold;
    this.maxQuestionLength = maxQuestionLength;
    this.maxAnswerLength = maxAnswerLength;
    this.backend = options.store;
    this.embed = options.embed;
    this.createId = options.createId ?? randomUUID;
  }

  /**
   * Looks up a question. Returns the answer of the nearest entry of the same prompt version when
   * its similarity is at or above the threshold; otherwise reports the nearest similarity.
   *
   * @param question - Question text, 1 to maxQuestionLength characters after trimming.
   * @throws {SemanticCacheError} With code INVALID_INPUT for a bad question or embedding.
   */
  async lookup(question: string): Promise<LookupResult> {
    assertText(question, "question", this.maxQuestionLength, "INVALID_INPUT");
    const query: unknown = await this.embed(question);
    assertEmbedding(query, "embedding");
    const candidates = await this.backend.list(this.promptVersion);
    let best: { readonly record: CacheRecord; readonly similarity: number } | undefined;
    for (const record of candidates) {
      const similarity = cosineSimilarity(query, record.embedding);
      if (best === undefined || similarity > best.similarity) {
        best = { record, similarity };
      }
    }
    if (best === undefined) {
      return { hit: false, similarity: null };
    }
    if (best.similarity >= this.threshold) {
      return {
        hit: true,
        answer: best.record.answer,
        similarity: best.similarity,
        id: best.record.id,
      };
    }
    return { hit: false, similarity: best.similarity };
  }

  /**
   * Stores an answer for a question under this cache's prompt version.
   *
   * @param question - Question text, 1 to maxQuestionLength characters after trimming.
   * @param answer - Answer text, 1 to maxAnswerLength characters after trimming.
   * @throws {SemanticCacheError} With code INVALID_INPUT for a bad question, answer or embedding.
   */
  async store(question: string, answer: string): Promise<void> {
    assertText(question, "question", this.maxQuestionLength, "INVALID_INPUT");
    assertText(answer, "answer", this.maxAnswerLength, "INVALID_INPUT");
    const embedding: unknown = await this.embed(question);
    assertEmbedding(embedding, "embedding");
    this.sequence = Math.max(this.sequence + 1, Date.now() * 1000);
    await this.backend.put({
      id: this.createId(),
      sequence: this.sequence,
      promptVersion: this.promptVersion,
      embedding: [...embedding],
      answer,
    });
  }

  /**
   * Removes the entries of one prompt version. Entries of other versions are left untouched.
   *
   * @param promptVersion - Prompt version whose entries are removed.
   * @returns The number of removed entries.
   * @throws {SemanticCacheError} With code INVALID_INPUT for an invalid version name.
   */
  async purgePromptVersion(promptVersion: string): Promise<number> {
    assertText(promptVersion, "promptVersion", MAX_PROMPT_VERSION_LENGTH, "INVALID_INPUT");
    return this.backend.removePromptVersion(promptVersion);
  }
}
