// bun claude-models.test.mjs: a Claude model's short name, its context window and auto-compact
// point by the model configuration rules, and what one request costs at list prices. The
// expected amounts are worked by hand from the API pricing page's table (PRICES_AS_OF).
import assert from "node:assert/strict";
import { modelName, windowOf, costOf, tokensOf, PRICES_AS_OF } from "./claude-models.js";

const K = 1000, M = 1000 * K;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≈ ${expected}`);

// Names: family and version, an unknown id as it is.
assert.equal(modelName("claude-opus-5-5"), "Opus 5.5");
assert.equal(modelName("claude-fable-5-2"), "Fable 5.2");
assert.equal(modelName("claude-opus-5"), "Opus 5");
assert.equal(modelName("claude-haiku-4-5-20251001"), "Haiku 4.5");
assert.equal(modelName("gpt-something"), "gpt-something");

// Windows: the current models run 1M and compact near 365K, idle ones from 200K; Opus 4.6 is 1M only as [1m];
// older models 200K; a model the rules don't name has none.
for (const id of ["claude-opus-5-5", "claude-fable-5-2", "claude-sonnet-5", "claude-haiku-5-5", "claude-opus-4-7"]) {
  assert.deepEqual(windowOf(id), { window: M, compactAt: 365 * K, idleFrom: 200 * K }, id);
}
assert.deepEqual(windowOf("claude-opus-4-6"), { window: 200 * K, compactAt: 200 * K, idleFrom: null });
assert.deepEqual(windowOf("claude-opus-4-6", "claude-opus-4-6[1m]"), { window: M, compactAt: M, idleFrom: null });
assert.deepEqual(windowOf("claude-sonnet-4-6", "claude-opus-4-6[1m]"), { window: 200 * K, compactAt: 200 * K, idleFrom: null }, "another model's [1m] doesn't count");
assert.deepEqual(windowOf("claude-haiku-4-5-20251001"), { window: 200 * K, compactAt: 200 * K, idleFrom: null });
assert.equal(windowOf("claude-mythos-5-2"), null);
assert.equal(windowOf("<synthetic>"), null);

// Cost: Opus 5.5 at $4 in, $5 5m write, $8 1h write, $0.20 read, $20 out per MTok.
const usage = { input_tokens: 2000, cache_creation_input_tokens: 30000, cache_read_input_tokens: 500000, output_tokens: 1000,
  cache_creation: { ephemeral_1h_input_tokens: 20000, ephemeral_5m_input_tokens: 10000 }, speed: "standard", inference_geo: "global" };
// 2000×4 + 10000×5 + 20000×8 + 500000×0.2 + 1000×20 = 8000 + 50000 + 160000 + 100000 + 20000 = 338000 → $0.338
near(costOf("claude-opus-5-5", usage), 0.338);
// US-only inference: 1.1 times.
near(costOf("claude-opus-5-5", { ...usage, inference_geo: "us" }), 0.3718);
// A write not split by lifetime is a 5-minute write: 30000×5 = 150000 + 8000 + 100000 + 20000 = 278000.
near(costOf("claude-opus-5-5", { ...usage, cache_creation: undefined }), 0.278);
// Haiku 5.5 over a 100K prompt costs its long-prompt prices: 2000×0.5 + 10000×0.625 + 20000×1 + 500000×0.05 + 1000×2.5 = 54750.
near(costOf("claude-haiku-5-5", usage), 0.05475);
// …and its short ones under it: 1000 in ×0.1 + 1000 out ×0.5 = 600.
near(costOf("claude-haiku-5-5", { input_tokens: 1000, output_tokens: 1000 }), 0.0006);
// No price: a model not on the table, fast mode, an unknown id.
assert.equal(costOf("claude-mythos-5-3", usage), null);
assert.equal(costOf("claude-opus-5-5", { ...usage, speed: "fast" }), null);
assert.equal(costOf("<synthetic>", usage), null);

assert.deepEqual(tokensOf(usage), { input: 2000, write5m: 10000, write1h: 20000, read: 500000, output: 1000 });
assert.match(PRICES_AS_OF, /^\d{4}-\d{2}-\d{2}$/);
console.log("ok");
