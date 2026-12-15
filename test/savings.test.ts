import { describe, expect, it } from "vitest";
import {
  createMemoryStore,
  measureSavings,
  type PriceTable,
  type SampleQuestion,
  SemanticCache,
} from "../src/index.js";
import { tableEmbedder, unitVector } from "./support/vectors.js";

const embed = tableEmbedder({
  "how do I reset password": unitVector(0),
  "how can I reset my password": unitVector(5),
  "what is the capital of France": unitVector(70),
  "capital of France, please": unitVector(73),
});

const prices: PriceTable = {
  m1: { inputPer1kTokens: 0.01, outputPer1kTokens: 0.03 },
  m2: { inputPer1kTokens: 0.002, outputPer1kTokens: 0.002 },
};

const base: SampleQuestion = {
  question: "how do I reset password",
  model: "m1",
  inputTokens: 1000,
  outputTokens: 500,
};

const samples: SampleQuestion[] = [
  base,
  { question: "how can I reset my password", model: "m1", inputTokens: 1000, outputTokens: 500 },
  { question: "what is the capital of France", model: "m2", inputTokens: 200, outputTokens: 100 },
  { question: "capital of France, please", model: "m2", inputTokens: 200, outputTokens: 100 },
];

function newCache(): SemanticCache {
  return new SemanticCache({ store: createMemoryStore(), embed, promptVersion: "p1" });
}

async function answer(question: string): Promise<string> {
  return `answer for ${question}`;
}

describe("measureSavings", () => {
  it("reports hit rate, avoided calls and estimated cost saved", async () => {
    let calls = 0;
    const report = await measureSavings(newCache(), samples, prices, async (question) => {
      calls += 1;
      return answer(question);
    });
    expect(calls).toBe(2);
    expect(report.total).toBe(4);
    expect(report.hits).toBe(2);
    expect(report.misses).toBe(2);
    expect(report.hitRate).toBe(0.5);
    expect(report.avoidedCalls).toBe(2);
    expect(report.estimatedCostSaved).toBeCloseTo(0.0256, 10);
  });

  it("returns an empty report for an empty sample set", async () => {
    const report = await measureSavings(newCache(), [], prices, answer);
    expect(report).toEqual({
      total: 0,
      hits: 0,
      misses: 0,
      hitRate: 0,
      avoidedCalls: 0,
      estimatedCostSaved: 0,
    });
  });

  it("rejects a model that is missing from the price table, including inherited names", async () => {
    const unknown = [{ ...base, model: "m9" }];
    const inherited = [{ ...base, model: "toString" }];
    await expect(measureSavings(newCache(), unknown, prices, answer)).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    await expect(measureSavings(newCache(), inherited, prices, answer)).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
  });

  it("rejects token counts that are negative, fractional or too large", async () => {
    const bad = [
      [{ ...base, inputTokens: -1 }],
      [{ ...base, inputTokens: 1.5 }],
      [{ ...base, outputTokens: 10000001 }],
      [{ ...base, outputTokens: Number.NaN }],
    ];
    for (const batch of bad) {
      await expect(measureSavings(newCache(), batch, prices, answer)).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
    }
  });

  it("rejects prices that are negative or not finite", async () => {
    const badPrices: PriceTable[] = [
      { m1: { inputPer1kTokens: -1, outputPer1kTokens: 0 } },
      { m1: { inputPer1kTokens: 0, outputPer1kTokens: Number.POSITIVE_INFINITY } },
    ];
    for (const table of badPrices) {
      await expect(measureSavings(newCache(), samples, table, answer)).rejects.toMatchObject({
        code: "INVALID_CONFIG",
      });
    }
  });

  it("rejects more samples than the limit before calling the cache", async () => {
    const tooMany = Array.from({ length: 10001 }, () => base);
    await expect(measureSavings(newCache(), tooMany, prices, answer)).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
  });
});
