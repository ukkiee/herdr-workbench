// bun pi-summary.test.mjs: the Agent popup's This session for an omp session. The script runs in
// node on a record made under a temporary folder, with the line types and keys of Pi's session
// format (which omp writes) and made-up values, and the mod takes its answer as it takes a Claude
// Code summary. The Agent Section's context (pi-session.js) is compared with the summary's on the
// same record.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { OMP_SCRIPT, PI_SCRIPT } from "./pi-summary.js";
import { SUMMARY_RULES, takeSummary } from "./session-helper.js";
import { takePiRecord, contextOf } from "./pi-session.js";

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
  const s = summarize(OMP_SCRIPT, record, "", NOW);
  assert.equal(s.ok, true);
  assert.equal(s.requests, 7, "every call with usage, the abandoned branch's too");
  assert.deepEqual([s.unit, s.costs, s.totals.cost, s.main.cost], ["tokens", null, null, null], "no money: the agents' own amounts aren't used");
  assert.deepEqual(s.totals, { input: 372, write5m: 2060, write1h: 40, read: 5000, output: 183, tokens: 7655, cost: null });
  assert.deepEqual([s.per, s.bars.map((one) => [one.write[0], one.output[0], one.output[2]])],
    [1, [[2000, 50, false], [100, 20, false], [0, 0, false], [0, 0, false], [0, 100, false], [0, 10, true], [0, 3, false]]]);
  assert.deepEqual([s.first, s.last], [T0 + 1000, T0 + 2 * HOUR + 2000]);
  assert.deepEqual(s.writes.map((one) => [one.n, one.tokens, one.write]), [[1, 3150, 2000], [2, 3130, 100]], "only the calls that wrote to the cache");
  assert.deepEqual(s.writes[1], { n: 2, at: T0 + 2000, cost: null, after: false, cold: false, tokens: 3130, input: 10, write: 100, read: 3000, output: 20 });
  assert.deepEqual(s.outputs.map((one) => [one.n, one.output, one.after]), [[5, 100, false], [1, 50, false], [2, 20, false]]);
  assert.deepEqual([s.hints, s.known], [{ cold: null }, { input: true, write: true, read: true, output: true }]);
  assert.deepEqual([s.compacted, s.compactions], [1, [{ at: T0 + 2 * HOUR, n: 5, trigger: null, pre: 3130, post: 0 }]]);
  assert.deepEqual([s.model, s.context, s.window], ["claude-opus-5-5", 550, null], "omp's context: what a4 sent");
  assert.equal(s.recent.minutes[0], 870, "the compaction, a4 and the tool's call in the last minute");
  assert.equal(s.recent.minutes.reduce((a, b) => a + b, 0), 870, "the rest is two hours old");
  assert.deepEqual([s.sub.files, s.sub.requests, s.main.tokens], [0, 0, 7655]);
  assert.ok(takeSummary(s), "the mod takes the answer");
  // Unchanged since the stamp, and a record not there.
  assert.deepEqual(summarize(OMP_SCRIPT, record, s.stamp), { ok: true, same: true, stamp: s.stamp });
  assert.deepEqual(summarize(OMP_SCRIPT, join(base, "none.jsonl")), { ok: true, missing: true });
}

// The context right after a compaction is unknown until the next response, as omp shows it.
{
  const cut = join(base, "cut.jsonl");
  const lines = readFileSync(record, "utf8").trim().split("\n");
  writeFileSync(cut, lines.slice(0, 10).join("\n") + "\n");
  assert.equal(summarize(OMP_SCRIPT, cut).context, null);
}

// The Agent Section's context and the summary's are the same on the same record.
{
  const text = readFileSync(record, "utf8");
  const chunk = { inode: "1", size: Buffer.byteLength(text), from: 0, text };
  assert.equal(takePiRecord(null, chunk).context, summarize(OMP_SCRIPT, record).context);
}

// omp's calls in the popup (pi-session.test.mjs has the same record): an assistant response whose
// usage carries orchestration (100 in, 20 out, plus 25 in and 5 out: 150, as omp's totalTokens), a
// model_usage entry (50), a task result whose usage under details sums its sub-agents' 4 + 3
// requests (360), a second response (215). 775 tokens in the session; the task's 360 are the
// sub-agents' 7 requests, not one request of the session's own: 3 requests, 415 tokens, so no bar,
// costliest request or average holds them. /clear's reset_boundary empties the context and is no
// compaction. A compaction that records tokensAfter keeps it.
{
  const u = (input, output, cacheRead, more = {}) => ({ input, output, cacheRead, cacheWrite: 0, totalTokens: input + output + cacheRead, cost: { total: 0 }, ...more });
  const ompAssistant = (id, parent, at, model, usage) => entry(id, parent, at, { type: "message", message: { role: "assistant", content: [], api: "openai-responses", provider: "openai", model, usage, stopReason: "stop", timestamp: at } });
  const o = join(base, "omp.jsonl");
  const lines = [
    JSON.stringify({ type: "session", version: 3, id: "o", timestamp: iso(T0), cwd: "/w" }),
    ompAssistant("o1", null, T0 + 1000, "gpt-test-1", u(100, 20, 0, { orchestration: { input: 25, output: 5 }, totalTokens: 150 })),
    entry("mu", "o1", T0 + 1100, { type: "model_usage", purpose: "title", api: "openai-responses", provider: "openai", model: "tiny-1", usage: u(40, 10, 0), stopReason: "stop" }),
    entry("tr", "o1", T0 + 1200, { type: "message", message: { role: "toolResult", toolCallId: "t", toolName: "task", content: [{ type: "text", text: "done" }], details: { usage: u(300, 60, 0), results: [{ requests: 4, usage: u(200, 40, 0) }, { requests: 3, usage: u(100, 20, 0) }] }, isError: false, timestamp: T0 + 1200 } }),
    ompAssistant("o2", "tr", T0 + 2000, "gpt-test-2", u(10, 5, 200)),
  ];
  writeFileSync(o, lines.join("\n") + "\n");
  let s = summarize(OMP_SCRIPT, o, "", T0 + 3000);
  assert.deepEqual([s.requests, s.totals.tokens, s.bars.map((one) => one.output[0]), s.context, s.model], [3, 775, [25, 10, 5], 210, "gpt-test-2"]);
  assert.deepEqual([s.totals.input, s.totals.output, s.totals.read], [475, 100, 200], "orchestration's tokens in their kinds");
  assert.deepEqual([s.main.tokens, s.sub], [415, { files: 0, requests: 7, tokens: 360, cost: null }]);
  assert.deepEqual(s.outputs.map((one) => one.tokens), [150, 50, 215], "the task's total is no listed request");
  assert.ok(takeSummary(s), "the mod takes the answer");
  // A task result that names no request counts: its sub-agent runs, at least one.
  const counted = (details) => {
    const task = entry("tr", null, T0 + 1200, { type: "message", message: { role: "toolResult", toolCallId: "t", toolName: "task", content: [], details, isError: false, timestamp: T0 + 1200 } });
    writeFileSync(o, [lines[0], task].join("\n") + "\n");
    return summarize(OMP_SCRIPT, o, "", T0 + 3000);
  };
  assert.deepEqual([counted({ usage: u(300, 60, 0), results: [{}, {}] }).sub.requests, counted({ usage: u(300, 60, 0) }).sub.requests], [2, 1]);
  assert.deepEqual([counted({ usage: u(300, 60, 0) }).requests, counted({ usage: u(300, 60, 0) }).totals.tokens], [0, 360]);
  writeFileSync(o, [...lines, entry("rb", "o2", T0 + 2500, { type: "reset_boundary" })].join("\n") + "\n");
  s = summarize(OMP_SCRIPT, o, "", T0 + 3000);
  assert.deepEqual([s.totals.tokens, s.context, s.compacted], [775, null, 0]);
  writeFileSync(o, [...lines, entry("c", "o2", T0 + 2500, { type: "compaction", summary: "s", firstKeptEntryId: "o2", tokensBefore: 9000, tokensAfter: 1200 })].join("\n") + "\n");
  assert.deepEqual(summarize(OMP_SCRIPT, o, "", T0 + 3000).compactions, [{ at: T0 + 2500, n: 3, trigger: null, pre: 9000, post: 1200 }]);
}

// The model the popup's window goes by is the response's whose context it shows, not a later
// usage entry's on another model, as on the bar (pi-session.js contextModel).
{
  const w = join(base, "window.jsonl");
  writeFileSync(w, [
    JSON.stringify({ type: "session", version: 3, id: "w", timestamp: iso(T0), cwd: "/w" }),
    assistant("a1", null, T0 + 1000, usage(10, 20, 3000, 100)),
    entry("x", "a1", T0 + 2000, { type: "usage", kind: "side", provider: "openai", model: "gpt-side-1", usage: usage(5, 5, 0, 0) }),
  ].join("\n") + "\n");
  const s = summarize(OMP_SCRIPT, w, "", T0 + 3000);
  assert.deepEqual([s.model, s.context], ["claude-opus-5-5", 3110]);
}

// Pi's context is the last response's whole usage: totalTokens, else input, output, cache read and
// cache write (calculateContextTokens in Pi's core/compaction/compaction.js), none for 0 or an
// aborted response; a context edit after it leaves it unknown, as a compaction does
// (estimateProjectedContextTokens there). omp counts what the request sent, past a context edit too.
// The Agent Section and the summary agree.
{
  const pi = join(base, "2026-12-01T11-00-00-000Z_p.jsonl");
  const head = [
    JSON.stringify({ type: "session", version: 3, id: "p", timestamp: iso(T0), cwd: "/w" }),
    entry("u", null, T0, { type: "message", message: { role: "user", content: "go", timestamp: T0 } }),
    // 40 in, 12 out, 900 read, 30 written: 982 as Pi's totalTokens, 970 sent.
    assistant("a1", "u", T0 + 1000, usage(40, 12, 900, 30)),
    // totalTokens 0: Pi adds the four up, 982 again.
    assistant("a2", "a1", T0 + 2000, usage(40, 12, 900, 30, { totalTokens: 0 })),
  ];
  writeFileSync(pi, head.join("\n") + "\n");
  const chunk = () => { const text = readFileSync(pi, "utf8"); return { inode: "1", size: Buffer.byteLength(text), from: 0, text }; };
  assert.deepEqual([summarize(PI_SCRIPT, pi).context, takePiRecord(null, chunk(), "pi").context], [982, 982]);
  assert.deepEqual([summarize(OMP_SCRIPT, pi).context, takePiRecord(null, chunk(), "omp").context], [970, 970]);
  assert.equal(contextOf({ role: "assistant", usage: usage(1, 1, 0, 0), stopReason: "aborted" }, "pi"), null);
  assert.equal(contextOf({ role: "assistant", usage: usage(0, 0, 0, 0), stopReason: "stop" }, "pi"), null);
  writeFileSync(pi, [...head, entry("e", "a2", T0 + 3000, { type: "context_edit", targetId: "a1" })].join("\n") + "\n");
  assert.deepEqual([summarize(PI_SCRIPT, pi).context, takePiRecord(null, chunk(), "pi").context], [null, null]);
  assert.deepEqual([summarize(OMP_SCRIPT, pi).context, takePiRecord(null, chunk(), "omp").context], [970, 970]);
}

// Pi's context is the active branch's: from the last entry written up its parents (buildSessionPath
// in Pi's core/session-manager.js). After /tree goes back to a1 and writes a branch summary there,
// the 9,000 of the branch left aren't the context, a1's 100 are; every call still counts in the
// tokens: 100 + 9,000 + the summary's 10. The Agent Section, read in two parts, and the summary agree.
{
  const tree = join(base, "2026-12-01T12-00-00-000Z_t.jsonl");
  const head = [
    JSON.stringify({ type: "session", version: 3, id: "t", timestamp: iso(T0), cwd: "/w" }),
    entry("u1", null, T0, { type: "message", message: { role: "user", content: "go", timestamp: T0 } }),
    assistant("a1", "u1", T0 + 1000, usage(100, 0, 0, 0)),
    entry("u2", "a1", T0 + 2000, { type: "message", message: { role: "user", content: "more", timestamp: T0 + 2000 } }),
    assistant("a2", "u2", T0 + 3000, usage(9000, 0, 0, 0)),
  ];
  const back = entry("b", "a1", T0 + 4000, { type: "branch_summary", fromId: "a2", summary: "left", usage: usage(5, 5, 0, 0) });
  writeFileSync(tree, head.join("\n") + "\n");
  const chunk = (from = 0) => { const text = readFileSync(tree, "utf8"); return { inode: "1", size: Buffer.byteLength(text), from, text: Buffer.from(text).subarray(from).toString() }; };
  const before = takePiRecord(null, chunk(), "pi");
  assert.equal(before.context, 9000);
  writeFileSync(tree, [...head, back].join("\n") + "\n");
  const after = takePiRecord(before, chunk(before.offset), "pi");
  const s = summarize(PI_SCRIPT, tree);
  assert.deepEqual([after.context, s.context], [100, 100], "the active branch's context");
  assert.deepEqual([after.tokens, s.totals.tokens], [9110, 9110], "every branch's tokens");
}
// The session's kinds come from its own calls: a task result's sub-agent usage names cache writes
// the session's calls don't, so its writes stay unrecorded; an output only its orchestration names
// is recorded.
{
  const own = (id, at, u) => entry(id, null, at, { type: "message", message: { role: "assistant", content: [], api: "openai-responses", provider: "openai", model: "gpt-test-1", usage: u, stopReason: "stop", timestamp: at } });
  const file = join(base, "kinds.jsonl");
  writeFileSync(file, [
    JSON.stringify({ type: "session", version: 3, id: "k", timestamp: iso(T0), cwd: "/w" }),
    own("k1", T0 + 1000, { input: 10, cacheRead: 0, totalTokens: 17, orchestration: { output: 7 } }),
    entry("kt", "k1", T0 + 1200, { type: "message", message: { role: "toolResult", toolCallId: "t", toolName: "task", content: [], details: { usage: usage(1, 1, 0, 50) }, isError: false, timestamp: T0 + 1200 } }),
  ].join("\n") + "\n");
  const s = takeSummary(summarize(OMP_SCRIPT, file));
  assert.deepEqual([s.known.write, s.totals.write5m, s.known.output, s.outputs.map((one) => one.output)], [false, 50, true, [7]]);
  assert.equal(s.knownAll.write, true, "the session's whole make-up names the sub-agents' writes");
}
// Only calls counted name kinds: an error's empty usage that names cache fields leaves them
// unrecorded; zeros only a task result's usage names are recorded in the whole make-up alone.
{
  const own = (id, at, u) => entry(id, null, at, { type: "message", message: { role: "assistant", content: [], api: "anthropic-messages", provider: "anthropic", model: "claude-opus-5-5", usage: u, stopReason: "stop", timestamp: at } });
  const file = join(base, "kinds-zero.jsonl");
  writeFileSync(file, [
    JSON.stringify({ type: "session", version: 3, id: "z", timestamp: iso(T0), cwd: "/w" }),
    own("z1", T0 + 1000, { input: 10, output: 2, totalTokens: 12 }),
    own("z2", T0 + 2000, { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0 }),
    entry("zt", "z1", T0 + 3000, { type: "message", message: { role: "toolResult", toolCallId: "t", toolName: "task", content: [], details: { usage: usage(5, 5, 0, 0) }, isError: false, timestamp: T0 + 3000 } }),
  ].join("\n") + "\n");
  const s = takeSummary(summarize(OMP_SCRIPT, file));
  assert.deepEqual([s.requests, s.known, s.knownAll], [1, { input: true, write: false, read: false, output: true }, { input: true, write: true, read: true, output: true }]);
}
console.log("ok");
