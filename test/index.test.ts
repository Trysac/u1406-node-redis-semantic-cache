import { describe, expect, it } from "vitest";
import * as api from "../src/index.js";

describe("public entry point", () => {
  it("exports the documented API", () => {
    expect(typeof api.SemanticCache).toBe("function");
    expect(typeof api.createMemoryStore).toBe("function");
    expect(typeof api.createRedisStore).toBe("function");
    expect(typeof api.createHashEmbedder).toBe("function");
    expect(typeof api.evaluateThresholds).toBe("function");
    expect(typeof api.measureSavings).toBe("function");
    expect(typeof api.cosineSimilarity).toBe("function");
    expect(api.DEFAULT_THRESHOLD).toBe(0.9);
    expect(new api.SemanticCacheError("INVALID_INPUT", "x").code).toBe("INVALID_INPUT");
  });
});
