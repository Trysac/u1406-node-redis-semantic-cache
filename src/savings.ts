import type { SemanticCache } from "./cache.js";
import { SemanticCacheError } from "./errors.js";
import { MAX_SAVINGS_QUESTIONS } from "./limits.js";

/** Price of one model, per 1000 input and output tokens, in the currency of your choice. */
export interface ModelPrice {
  readonly inputPer1kTokens: number;
  readonly outputPer1kTokens: number;
}

/** Prices keyed by model name. */
export type PriceTable = Readonly<Record<string, ModelPrice>>;

/** One sample question with the model and token counts an uncached call would use. */
export interface SampleQuestion {
  readonly question: string;
  readonly model: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
}

/** Savings measured over a sample question set. */
export interface SavingsReport {
  readonly total: number;
  readonly hits: number;
  readonly misses: number;
  /** hits divided by total, 0 for an empty set. */
  readonly hitRate: number;
  /** Model calls avoided, equal to hits. */
  readonly avoidedCalls: number;
  /** Estimated cost of the avoided calls, from the price table. */
  readonly estimatedCostSaved: number;
}

const MAX_TOKENS_PER_CALL = 10000000;

/**
 * Runs a sample question set through the cache. A hit avoids a model call and adds its estimated
 * cost to the savings; a miss calls `answerFor` and stores the answer for later questions.
 *
 * @param cache - Cache to measure.
 * @param samples - Sample questions, at most 10000.
 * @param prices - Price table; every sample model must have an entry.
 * @param answerFor - Produces the answer for a question that misses the cache.
 * @returns The savings report.
 * @throws {SemanticCacheError} With code INVALID_INPUT for invalid samples and INVALID_CONFIG for
 * invalid prices. Validation happens before any cache call.
 */
export async function measureSavings(
  cache: SemanticCache,
  samples: readonly SampleQuestion[],
  prices: PriceTable,
  answerFor: (question: string) => Promise<string>,
): Promise<SavingsReport> {
  if (samples.length > MAX_SAVINGS_QUESTIONS) {
    throw new SemanticCacheError(
      "INVALID_INPUT",
      `samples must contain at most ${MAX_SAVINGS_QUESTIONS} questions`,
    );
  }
  assertPrices(prices);
  const plan = samples.map((sample) => ({ sample, avoidedCost: avoidedCostOf(sample, prices) }));
  let hits = 0;
  let misses = 0;
  let estimatedCostSaved = 0;
  for (const { sample, avoidedCost } of plan) {
    const result = await cache.lookup(sample.question);
    if (result.hit) {
      hits += 1;
      estimatedCostSaved += avoidedCost;
    } else {
      misses += 1;
      const answer = await answerFor(sample.question);
      await cache.store(sample.question, answer);
    }
  }
  const total = plan.length;
  return {
    total,
    hits,
    misses,
    hitRate: total === 0 ? 0 : hits / total,
    avoidedCalls: hits,
    estimatedCostSaved,
  };
}

function assertPrices(prices: PriceTable): void {
  for (const price of Object.values(prices)) {
    if (!isNonNegative(price.inputPer1kTokens) || !isNonNegative(price.outputPer1kTokens)) {
      throw new SemanticCacheError("INVALID_CONFIG", "prices must be finite numbers of at least 0");
    }
  }
}

function isNonNegative(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

function avoidedCostOf(sample: SampleQuestion, prices: PriceTable): number {
  const price = Object.hasOwn(prices, sample.model) ? prices[sample.model] : undefined;
  if (price === undefined) {
    throw new SemanticCacheError("INVALID_INPUT", "sample model has no entry in the price table");
  }
  assertTokenCount(sample.inputTokens, "inputTokens");
  assertTokenCount(sample.outputTokens, "outputTokens");
  return (
    (sample.inputTokens / 1000) * price.inputPer1kTokens +
    (sample.outputTokens / 1000) * price.outputPer1kTokens
  );
}

function assertTokenCount(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_TOKENS_PER_CALL) {
    throw new SemanticCacheError(
      "INVALID_INPUT",
      `${name} must be an integer between 0 and ${MAX_TOKENS_PER_CALL}`,
    );
  }
}
