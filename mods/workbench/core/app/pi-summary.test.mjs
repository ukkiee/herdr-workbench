// bun pi-summary.test.mjs: the Agent popup's This session for a Pi or omp session. The script runs
// in node on a record made under a temporary folder, with Pi's line types and keys and made-up
// values, and the mod takes its answer as it takes a Claude Code summary. The Agent Section's
// context (pi-session.js) is compared with the summary's on the same record.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { PI_SCRIPT, OMP_SCRIPT } from "./pi-summary.js";
import { SUMMARY_RULES, takeSummary } from "./session-helper.js";
import { takePiRecord } from "./pi-session.js";

const base = realpathSync(tempDir("pi-summary-"));
const T0 = Date.parse("2026-12-01T10:00:00.000Z");
const HOUR = 3600000;
const iso = (ms) => new Date(ms).toISOString();
function summarize(script, file, stamp = "", now = "") {
  const r = spawnSync("node", ["-e", script, file, JSON.stringify(SUMMARY_RULES), stamp, String(now)], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim());
}
const usage = (input, output, cacheRead, cacheWrite, more = {}) => ({ input, output, cacheRead, cacheWrite, totalTokens: input + output + cacheRead + cacheWrite,
  cost: { input: 1, output: 1, cacheRead: 1, cacheWrite: 1, total: 4 }, ...more });
const entry = (id, parentId, at, rest) => JSON.stringify({ id, parentId, timestamp: iso(at), ...rest });
const assistant = (id, parentId, at, u, extra = {}) => entry(id, parentId, at, { type: "message", message: { role: "assistant", content: [{ type: "text", text: "ok" }],
  api: "anthropic-messages", provider: "anthropic", model: "claude-opus-5-5", usage: u, stopReason: "stop", timestamp: at, ...extra } });
const result = (id, parentId, at, name, text, extra = {}) => entry(id, parentId, at, { type: "message", message: { role: "toolResult", toolCallId: "c-" + id, toolName: name,
  content: [{ type: "text", text }], isError: false, timestamp: at, ...extra } });
const BIG = "a".repeat(30000);

// Seven model calls, every one counted, tree branches and all:
//   1  a1: 100 in, 50 out, 1,000 read, 2,000 written: 3,150
//   2  a2: 10 in, 20 out, 3,000 read, 100 written of which 40 for an hour: 3,130
//   3  a3: aborted, a branch beside a2 (same parent): 5 in
//   4  a usage entry (cache warming): 500 read
//   5  the compaction's summary, two hours after a1: 200 in, 100 out
//   6  a4: 50 in, 10 out, 500 read, the first after the compaction: 560
//   7  a tool result's own model work: 7 in, 3 out
// 7,655 tokens: 372 in, 183 out, 5,000 read, 2,060 written for 5 minutes and 40 for an hour.
// The tool results: bash's same 30,000 characters twice, read's 12,000 once.
const record = join(base, "2026-12-01T10-00-00-000Z_s.jsonl");
writeFileSync(record, [
  JSON.stringify({ type: "session", version: 3, id: "s", timestamp: iso(T0), cwd: "/w" }),
  entry("k", null, T0, { type: "thinking_level_change", thinkingLevel: "high" }),
  entry("u", "k", T0, { type: "message", message: { role: "user", content: "go", timestamp: T0 } }),
  assistant("a1", "u", T0 + 1000, usage(100, 50, 1000, 2000), { stopReason: "toolUse" }),
  result("r1", "a1", T0 + 1500, "bash", BIG),
  assistant("a2", "r1", T0 + 2000, usage(10, 20, 3000, 100, { cacheWrite1h: 40 }), { stopReason: "toolUse" }),
  assistant("a3", "r1", T0 + 2200, usage(5, 0, 0, 0), { stopReason: "aborted" }),
  result("r2", "a2", T0 + 2500, "bash", BIG),
  entry("w", "r2", T0 + 3500, { type: "usage", kind: "cache_warm", provider: "anthropic", model: "claude-opus-5-5", usage: usage(0, 0, 500, 0) }),
  entry("c", "w", T0 + 2 * HOUR, { type: "compaction", summary: "s", firstKeptEntryId: "r2", tokensBefore: 3130, usage: usage(200, 100, 0, 0) }),
  assistant("a4", "c", T0 + 2 * HOUR + 1000, usage(50, 10, 500, 0)),
  result("r3", "a4", T0 + 2 * HOUR + 2000, "read", "y".repeat(12000), { usage: usage(7, 3, 0, 0) }),
].join("\n") + "\n");
const NOW = T0 + 2 * HOUR + 30000;

{
  const s = summarize(PI_SCRIPT, record, "", NOW);
  assert.equal(s.ok, true);
  assert.equal(s.requests, 7, "every call with usage, the abandoned branch's too");
  assert.deepEqual([s.priced, s.unit, s.costs, s.totals.cost, s.main.cost], [false, "tokens", null, null, null], "no money: the agents' own amounts aren't used");
  assert.deepEqual(s.totals, { input: 372, write5m: 2060, write1h: 40, read: 5000, output: 183, tokens: 7655, cost: null });
  assert.deepEqual([s.per, s.bars, s.marks], [1, [3150, 3130, 5, 500, 300, 560, 10], [false, false, false, false, false, true, false]]);
  assert.deepEqual([s.first, s.last], [T0 + 1000, T0 + 2 * HOUR + 2000]);
  assert.deepEqual(s.top.map((one) => [one.n, one.tokens, one.after]), [[1, 3150, false], [2, 3130, false], [6, 560, true], [4, 500, false], [5, 300, false]]);
  assert.deepEqual(s.top[1], { n: 2, at: T0 + 2000, model: "claude-opus-5-5", cost: null, parts: null, after: false, cold: false, tokens: 3130, input: 10, write: 100, read: 3000, output: 20 });
  assert.deepEqual(s.tools.map((one) => [one.name, one.chars, one.n]), [["bash", 30000, 2], ["bash", 30000, 4], ["read", 12000, 7]]);
  assert.deepEqual(s.hints, { cold: null, repeated: [{ name: "bash", chars: 30000, count: 2 }] });
  assert.deepEqual([s.compacted, s.compactions], [1, [{ at: T0 + 2 * HOUR, n: 5, trigger: null, pre: 3130, post: 0 }]]);
  assert.deepEqual([s.model, s.context, s.window], ["claude-opus-5-5", 560, null], "Pi's context: a4's whole usage");
  assert.equal(s.recent.minutes[0], 870, "the compaction, a4 and the tool's call in the last minute");
  assert.equal(s.recent.minutes.reduce((a, b) => a + b, 0), 870, "the rest is two hours old");
  assert.deepEqual([s.sub.files, s.sub.requests, s.main.tokens], [0, 0, 7655]);
  assert.ok(takeSummary(s), "the mod takes the answer");
  // omp counts what the request sent.
  assert.equal(summarize(OMP_SCRIPT, record, "", NOW).context, 550);
  // Unchanged since the stamp, and a record not there.
  assert.deepEqual(summarize(PI_SCRIPT, record, s.stamp), { ok: true, same: true, stamp: s.stamp });
  assert.deepEqual(summarize(PI_SCRIPT, join(base, "none.jsonl")), { ok: true, missing: true });
}

// The context right after a compaction is unknown until the next response, as Pi shows it.
{
  const cut = join(base, "cut.jsonl");
  const lines = readFileSync(record, "utf8").trim().split("\n");
  writeFileSync(cut, lines.slice(0, 10).join("\n") + "\n");
  assert.equal(summarize(PI_SCRIPT, cut).context, null);
}

// The Agent Section's context and the summary's are the same on the same record, for both agents.
{
  const text = readFileSync(record, "utf8");
  const chunk = { inode: "1", size: Buffer.byteLength(text), from: 0, text };
  for (const [kind, script] of [["pi", PI_SCRIPT], ["omp", OMP_SCRIPT]]) {
    assert.equal(takePiRecord(null, chunk, kind).context, summarize(script, record).context, kind);
  }
}
