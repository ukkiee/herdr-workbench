// bun session-helper.test.mjs: the Agent popup's session summary. SESSION_SCRIPT runs in node on
// records made under a temporary folder, with the keys and number shapes of Claude Code's session
// records and made-up values; runHelper (node-helper.js) runs it through sh as the mod does, with
// a real exec and with stand-ins for node missing, a failure, a run past its time and a late answer.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { SESSION_SCRIPT, SUMMARY_RULES, SUMMARY_SCRIPTS, BARS, readSummary, summaryTarget, summaryDue, takeSummary, REREAD_MS, BUSY_MS } from "./session-helper.js";
import { CODEX_SCRIPT } from "./codex-summary.js";
import { OMP_SCRIPT } from "./pi-summary.js";
import { OPENCODE_SCRIPT } from "./opencode-summary.js";
import { windowOf } from "../domain/claude-models.js";
import { AGENT_READERS } from "../domain/agent-readers.js";
import { runHelper, checkNode, helperBusy, NO_NODE, OUTPUT_MAX } from "./node-helper.js";
import { costOf } from "../domain/claude-models.js";
import { takeRecord, answerLife, lookBack } from "./claude-session.js";

const base = realpathSync(tempDir("session-helper-"));
const T0 = Date.parse("2026-12-01T10:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();

// A real exec: sh and node as Herdr's exec runs them, with this process's PATH unless one is given.
const execWith = (PATH) => async (command, args, options) => {
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout, env: PATH ? { ...process.env, PATH } : process.env });
  if (r.error) throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
let clock = T0;
const port = { exec: execWith(null), now: () => clock };

// One response line: its usage, its model, the block it carries.
function answer({ id, request, at, model = "claude-opus-5-5", usage, block = { type: "text", text: "ok" }, ttl = "1h", sidechain = false }) {
  return JSON.stringify({ type: "assistant", timestamp: iso(at), requestId: request, isSidechain: sidechain, promptCacheRequested: ttl, message: { id, model, content: [block], usage } });
}
const usage = ({ input = 0, w5 = 0, w1 = 0, read = 0, output = 0, ...rest }) => ({ input_tokens: input, cache_creation_input_tokens: w5 + w1, cache_creation: { ephemeral_5m_input_tokens: w5, ephemeral_1h_input_tokens: w1 }, cache_read_input_tokens: read, output_tokens: output, ...rest });
const result = (toolId, text, at) => JSON.stringify({ type: "user", timestamp: iso(at), message: { role: "user", content: [{ type: "tool_result", tool_use_id: toolId, content: text }] } });
const write = (path, lines) => { writeFileSync(path, lines.join("\n") + "\n"); return path; };
const BIG = "a".repeat(30000);

function summarize(file, stamp = "", now = "") {
  const r = spawnSync("node", ["-e", SESSION_SCRIPT, file, JSON.stringify(SUMMARY_RULES), stamp, String(now)], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim());
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, what + ": " + a + " != " + b);

// A session of three requests on Opus 5.5 ($4 input, $5 / $8 cache writes, $0.20 cache read,
// $20 output per million) and one sub-agent request on Haiku 4.5 ($1 input, $5 output):
//   1  1,000 in, 100,000 written for an hour, 2,000 out: $0.844, written as two lines
//   2  500 in, 40,000 written, 100,000 read, 1,000 out, 30 s later: $0.362
//   3  100 in, 50,000 written, nothing read, 500 out, two hours later: $0.4104, of it $0.40 the
//      write of a cache gone cold
// The tool results of requests 1 and 2 are the same 30,000 characters; a compaction comes after
// request 2; a "<synthetic>" line counts nothing; the sub-agent's record repeats request 1's line.
const dir = join(base, "projects", "-work");
mkdirSync(join(dir, "s1", "subagents"), { recursive: true });
const record = write(join(dir, "s1.jsonl"), [
  JSON.stringify({ type: "api-request", id: "q1", timestamp: iso(T0) }),
  answer({ id: "m1", request: "r1", at: T0, usage: usage({ input: 1000, w1: 100000, output: 2000 }) }),
  answer({ id: "m1", request: "r1", at: T0, usage: usage({ input: 1000, w1: 100000, output: 2000 }), block: { type: "tool_use", id: "tu1", name: "Read", input: {} } }),
  result("tu1", BIG, T0 + 10000),
  answer({ id: "m2", request: "r2", at: T0 + 30000, usage: usage({ input: 500, w1: 40000, read: 100000, output: 1000 }), block: { type: "tool_use", id: "tu2", name: "Read", input: {} } }),
  result("tu2", BIG, T0 + 35000),
  JSON.stringify({ type: "system", subtype: "compact_boundary", timestamp: iso(T0 + 40000), compactMetadata: { trigger: "auto", preTokens: 140000, postTokens: 20000 } }),
  answer({ id: "s0", request: "r0", at: T0 + 41000, model: "<synthetic>", usage: usage({}) }),
  answer({ id: "m3", request: "r3", at: T0 + 2 * 3600000, usage: usage({ input: 100, w1: 50000, output: 500 }) }),
]);
write(join(dir, "s1", "subagents", "agent-a1.jsonl"), [
  answer({ id: "m1", request: "r1", at: T0, usage: usage({ input: 1000, w1: 100000, output: 2000 }) }),
  answer({ id: "a1", request: "ra1", at: T0 + 5000, model: "claude-haiku-4-5", ttl: "5m", sidechain: true, usage: usage({ input: 1000, output: 1000 }) }),
]);

{
  const s = summarize(record);
  assert.equal(s.ok, true);
  assert.equal(s.requests, 3, "a response written as two lines counts once; the synthetic line not at all");
  assert.equal(s.unit, "cost");
  assert.equal(s.per, 1);
  // A bar a request: its cache writes and output, each with its time and whether a compaction
  // came right before it (request 3).
  assert.deepEqual(s.bars, [
    { write: [100000, T0, false], output: [2000, T0, false] },
    { write: [40000, T0 + 30000, false], output: [1000, T0 + 30000, false] },
    { write: [50000, T0 + 2 * 3600000, true], output: [500, T0 + 2 * 3600000, true] },
  ]);
  assert.deepEqual(s.writes.map((one) => [one.n, one.write]), [[1, 100000], [3, 50000], [2, 40000]], "most written first");
  assert.deepEqual(s.outputs.map((one) => [one.n, one.output]), [[1, 2000], [2, 1000], [3, 500]], "most output first");
  // Request 3 writes after its predecessor's cache lifetime, as the cold hint counts; request 1
  // writes as much with no request before it, a first write.
  assert.deepEqual(s.writes.map((one) => [one.cold, one.after]), [[false, false], [true, true], [false, false]]);
  near(s.writes[0].cost, 0.844, "request 1, the whole request's dollars");
  near(s.writes[1].cost, 0.4104, "request 3");
  assert.deepEqual([s.writes[0].input, s.writes[0].read, s.writes[0].output, s.writes[0].tokens], [1000, 0, 2000, 103000]);
  assert.deepEqual(s.known, { input: true, write: true, read: true, output: true });
  near(s.main.cost, 1.6164, "the main thread");
  assert.deepEqual([s.sub.files, s.sub.requests, s.sub.tokens], [1, 1, 2000], "the sub-agent's repeat of request 1 counts once");
  near(s.sub.cost, 0.006, "the sub-agent");
  near(s.totals.cost, 1.6224, "every request");
  assert.deepEqual([s.totals.input, s.totals.write5m, s.totals.write1h, s.totals.read, s.totals.output], [2600, 0, 190000, 100000, 4500]);
  assert.deepEqual(s.compactions.map((one) => [one.n, one.trigger, one.pre, one.post]), [[2, "auto", 140000, 20000]]);
  assert.equal(s.compacted, 1);
  assert.deepEqual([s.hints.cold.count, s.hints.cold.tokens], [1, 50000]);
  near(s.hints.cold.cost, 0.4, "the cold write");
  assert.equal(s.model, "claude-opus-5-5");
  // The money by kind, every request's (the sub-agent's Haiku request too): input $0.0074, cache
  // writes $1.52, cache read $0.02, output $0.075. Each sum and the total are rounded to a
  // millionth, so they add up to the total within five half-millionths.
  [["input", 0.0074], ["write", 1.52], ["read", 0.02], ["output", 0.075]].forEach(([kind, v]) => near(s.costs[kind], v, "costs." + kind));
  assert.ok(Math.abs(s.costs.input + s.costs.write + s.costs.read + s.costs.output - s.totals.cost) <= 5e-6, "the kinds add up to the total");
  assert.deepEqual([s.first, s.last], [T0, T0 + 2 * 3600000], "the main thread's first and last request");
  // Each bar's first and last request's time and how many requests it holds; the context the
  // last main-thread request sent (input, cache writes and cache read).
  assert.deepEqual(s.spans, [[T0, T0, 1], [T0 + 30000, T0 + 30000, 1], [T0 + 2 * 3600000, T0 + 2 * 3600000, 1]]);
  assert.equal(s.context, 100 + 50000);
  // The last hour before the run, a minute a slot, newest first: request 3, ten minutes before.
  const ran = T0 + 2 * 3600000 + 10 * 60000 + 30000;
  const late = summarize(record, "", ran);
  assert.equal(late.recent.at, ran);
  assert.equal(late.recent.minutes.length, 60);
  near(late.recent.minutes[10], 0.4104, "request 3 in its minute");
  near(late.recent.minutes.reduce((a, v) => a + v, 0), 0.4104, "requests 1 and 2, two hours before, left out");
  assert.ok(JSON.stringify(s).length < 4096, "the answer stays small");
  assert.ok(takeSummary(s), "the mod takes the answer");

  // Unchanged records answer at once with the same stamp; a line added changes it.
  assert.deepEqual(summarize(record, s.stamp), { ok: true, same: true, stamp: s.stamp });
  appendFileSync(record, answer({ id: "m4", request: "r4", at: T0 + 2 * 3600000 + 1000, usage: usage({ read: 50000, output: 100 }) }) + "\n");
  const grown = summarize(record, s.stamp);
  assert.equal(grown.requests, 4);
  assert.notEqual(grown.stamp, s.stamp);
}

// The cache goes cold only past its predecessor's lifetime: a big write 10 s after an hour-long
// cache is no hint; one 6 minutes after a 5-minute cache is.
{
  const warm = summarize(write(join(dir, "warm.jsonl"), [
    answer({ id: "w1", request: "rw1", at: T0, usage: usage({ w1: 1000 }) }),
    answer({ id: "w2", request: "rw2", at: T0 + 10000, usage: usage({ w1: 50000 }) }),
  ]));
  assert.equal(warm.hints.cold, null);
  const cold = summarize(write(join(dir, "cold5m.jsonl"), [
    answer({ id: "c1", request: "rc1", at: T0, ttl: "5m", usage: usage({ w5: 1000 }) }),
    answer({ id: "c2", request: "rc2", at: T0 + 6 * 60000, ttl: "5m", usage: usage({ w5: 50000, read: 100 }) }),
  ]));
  assert.deepEqual([cold.hints.cold.count, cold.hints.cold.tokens], [1, 50000]);
  near(cold.hints.cold.cost, 0.25, "50,000 written for 5 minutes at $5");
}

// No record at the path: missing, not a failure.
assert.deepEqual(summarize(join(dir, "none.jsonl")), { ok: true, missing: true });

// Many requests: summed in runs of equal length, never more than BARS bars, the last one the rest.
{
  const lines = [];
  for (let i = 0; i < 150; i++) lines.push(answer({ id: "x" + i, request: "rx" + i, at: T0 + i * 1000, usage: usage({ output: 1000 }) }));
  const s = summarize(write(join(dir, "many.jsonl"), lines));
  assert.equal(s.requests, 150);
  assert.equal(s.per, 3);
  assert.equal(s.bars.length, 50);
  assert.ok(s.bars.length <= BARS);
  for (const [i, bar] of s.bars.entries()) assert.deepEqual(bar.output, [1000, T0 + 3 * i * 1000, false], "the first of three equals");
  assert.deepEqual([s.writes, s.outputs.map((one) => one.n)], [[], [1, 2, 3]], "no request wrote to the cache; three listed of equals, the first ones");
  assert.deepEqual(s.spans[1], [T0 + 3000, T0 + 5000, 3], "a bar's times are its first and last request's");
  assert.equal(s.spans.length, s.bars.length);
}

// A model with no price: tokens only. The bars and the costliest requests go by tokens.
{
  const s = summarize(write(join(dir, "unpriced.jsonl"), [
    answer({ id: "u1", request: "ru1", at: T0, model: "claude-unknown-1", usage: usage({ input: 10, output: 5 }) }),
    answer({ id: "u2", request: "ru2", at: T0 + 1000, usage: usage({ input: 100, output: 50 }) }),
  ]));
  assert.equal(s.unit, "tokens");
  assert.deepEqual(s.bars.map((one) => one.output[0]), [5, 50]);
  assert.equal(s.context, 100, "the context in tokens without a price too");
  assert.equal(s.totals.cost, null);
  assert.equal(s.costs, null, "no money by kind when a request has no price");
  assert.equal(s.main.cost, null);
  assert.deepEqual([s.first, s.last], [T0, T0 + 1000]);
  assert.deepEqual(s.outputs.map((one) => [one.n, one.cost]), [[2, 0.0014], [1, null]], "a request without a price has no dollars");
}

// The helper prices as the mod does (claude-models.js costOf): a long Haiku 5.5 prompt, a
// US-only request, a fast one (no price), Opus 4.6 and Fable 5.2.
{
  const cases = [
    ["claude-haiku-5-5", usage({ input: 150000, output: 1000 })],
    ["claude-opus-5-5", usage({ input: 1000, w5: 2000, read: 3000, output: 400, inference_geo: "us" })],
    ["claude-opus-5-5", usage({ input: 1000, output: 400, speed: "fast" })],
    ["claude-opus-4-6", usage({ input: 1000, w1: 2000, read: 3000, output: 400 })],
    ["claude-fable-5-2", { input_tokens: 10, cache_creation_input_tokens: 700, cache_read_input_tokens: 20, output_tokens: 30 }],
  ];
  for (const [i, [model, u]] of cases.entries()) {
    const s = summarize(write(join(dir, "prices-" + i + ".jsonl"), [answer({ id: "p" + i, request: "rp" + i, at: T0 + i, model, usage: u })]));
    const expected = costOf(model, u);
    if (expected === null) assert.equal(s.outputs[0].cost, null, model);
    else near(s.outputs[0].cost, expected, model + " " + i);
  }
}

// runHelper with a real exec: node runs the script through sh; without node on PATH, NO_NODE.
{
  const ran = await runHelper(port, "process.stdout.write(JSON.stringify({ ok: true, args: process.argv.slice(1) }) + '\\n')", ["a b", "c"]);
  assert.deepEqual(ran, { ok: true, value: { ok: true, args: ["a b", "c"] } });
  const none = await runHelper({ ...port, exec: execWith("/nowhere") }, "0", []);
  assert.deepEqual([none.ok, none.why, none.msg.key], [false, "noNode", "status.agent.noNode"]);
  assert.deepEqual(await checkNode(port), { ok: true });
  assert.equal((await checkNode({ ...port, exec: execWith("/nowhere") })).why, "noNode");
}

// Stand-ins: node missing on another machine, a script that failed, a rejected exec, no JSON,
// too much output.
{
  const said = (answer) => ({ ...port, exec: async () => answer });
  const remote = await runHelper(said({ code: 0, stdout: NO_NODE + "\n", stderr: "" }), "0", [], { on: "far" });
  assert.deepEqual([remote.why, remote.msg.key, remote.msg.args.machine], ["noNode", "status.agent.noNodeOn", "far"]);
  const failed = await runHelper(said({ code: 1, stdout: "", stderr: "SyntaxError: bad\n  at x" }), "0", []);
  assert.deepEqual([failed.why, failed.msg.key, failed.msg.args.detail], ["failed", "status.agent.failed", "SyntaxError: bad"]);
  const rejected = await runHelper({ ...port, exec: async () => { throw new Error("~herdr.exec~: far is unreachable".replaceAll("~", String.fromCharCode(96))); } }, "0", [], { on: "far" });
  assert.deepEqual([rejected.why, rejected.msg.args.detail], ["failed", "far is unreachable"]);
  const garbled = await runHelper(said({ code: 0, stdout: "not json\n", stderr: "" }), "0", []);
  assert.equal(garbled.why, "failed");
  const long = await runHelper(said({ code: 0, stdout: "x".repeat(OUTPUT_MAX + 1), stderr: "" }), "0", []);
  assert.deepEqual([long.why, long.msg.key], ["failed", "status.agent.tooLong"]);
}

// Past its time by the copy's clock: slow. While that exec is still out, a run on the same machine
// is busy at once and one on another machine runs; its late answer is dropped, and then the
// machine is free again.
{
  let settle = null, ring = null, stopped = 0;
  const hanging = { ...port, exec: () => new Promise((done) => { settle = done; }), wait: (ms, fn) => { ring = fn; return () => { stopped++; }; } };
  const running = runHelper(hanging, "0", [], { ms: 5000 });
  assert.equal(helperBusy(null), true);
  ring();
  const slow = await running;
  assert.deepEqual([slow.why, slow.msg.key, slow.msg.args.seconds], ["slow", "status.agent.slow", 5]);
  const busy = await runHelper(port, "0", []);
  assert.deepEqual([busy.why, busy.msg.key], ["busy", "status.agent.busy"]);
  const elsewhere = await runHelper({ ...port, exec: async () => ({ code: 0, stdout: "{}\n", stderr: "" }) }, "0", [], { on: "far" });
  assert.equal(elsewhere.ok, true);
  settle({ code: 0, stdout: '{"late":true}\n', stderr: "" });
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(helperBusy(null), false);
  assert.equal(stopped, 1, "the clock lets go once the exec answers");
  const after = await runHelper({ ...port, exec: async () => ({ code: 0, stdout: '{"fresh":true}\n', stderr: "" }) }, "0", []);
  assert.deepEqual(after, { ok: true, value: { fresh: true } });
}

// The target: a Claude Code session's record, on the machine of its space, or a Codex session's
// rollout, each with its kind; none before a session is found, and for an agent not read, a line
// that names it.
{
  const session = { account: "/h/.claude", sessionId: "s1", cwd: "/w", version: "2", path: record };
  const rollout = { account: "/h/.codex", path: "/h/.codex/sessions/2026/12/01/rollout-x.jsonl", id: "x", version: "0.1", turn: null };
  assert.deepEqual(summaryTarget({ address: "t1", kind: "claude", session }), { path: record, on: null, address: "t1", kind: "claude" });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "claude", machine: "far", session }), { path: record, on: "far", address: "t1", kind: "claude" });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "codex", session: rollout }), { path: rollout.path, on: null, address: "t1", kind: "codex" });
  assert.deepEqual(summaryTarget({ address: "t1", kind: null, unread: true, name: "OpenCode", session: null }), { none: { key: "status.agent.unread", args: { name: "OpenCode" } } });
  // omp: the record found, none written yet, none kept (--no-session), or one under another profile.
  assert.deepEqual(summaryTarget({ address: "t1", kind: "omp", session: { path: "/h/.omp/agent/sessions/--w--/a.jsonl" } }), { path: "/h/.omp/agent/sessions/--w--/a.jsonl", on: null, address: "t1", kind: "omp" });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "omp", session: null }), { none: { key: "status.agent.noRecordYet", args: {} } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "omp", session: null, unrecorded: { why: "off" } }), { none: { key: "status.agent.recordOff", args: { name: "omp" } } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "omp", session: null, unrecorded: { why: "off" } }, "My omp"), { none: { key: "status.agent.recordOff", args: { name: "My omp" } } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "omp", session: null, unrecorded: { why: "profile", profile: "work" } }), { none: { key: "status.agent.otherProfile", args: { name: "omp", profile: "work" } } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "omp", session: null, unrecorded: { why: "stdin" } }, "My omp"), { none: { key: "status.agent.otherInput", args: { name: "My omp" } } });
  // OpenCode: the database with the session's id; beside another OpenCode in its folder, or without
  // sqlite3, the reason.
  assert.deepEqual(summaryTarget({ address: "t1", kind: "opencode", session: { path: "/h/.local/share/opencode/opencode.db", id: "ses_1" } }),
    { path: "/h/.local/share/opencode/opencode.db", on: null, address: "t1", kind: "opencode", id: "ses_1" });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "opencode", session: null }), { none: { key: "status.agent.noRecordYet", args: {} } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "opencode", session: null, unrecorded: { why: "crowded", count: 3 } }), { none: { key: "status.agent.crowded", args: { name: "OpenCode", count: 3 } } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "opencode", session: null, unrecorded: { why: "noSqlite" } }, "My OpenCode"), { none: { key: "status.agent.noSqlite", args: { name: "My OpenCode" } } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "opencode", session: null, unrecorded: { why: "elsewhere", flag: "--server" } }), { none: { key: "status.agent.elsewhere", args: { name: "OpenCode", flag: "--server" } } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "opencode", session: null, unrecorded: { why: "archived" } }), { none: { key: "status.agent.archived", args: { name: "OpenCode" } } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "opencode", session: null, unrecorded: { why: "forks", count: 2 } }), { none: { key: "status.agent.forks", args: { name: "OpenCode", count: 2 } } });
  // omp takes a session file named without .jsonl (its --session): the breadcrumb names it.
  assert.deepEqual(summaryTarget({ address: "t1", kind: "omp", session: { path: "/w/.omp-sessions/work" } }), { path: "/w/.omp-sessions/work", on: null, address: "t1", kind: "omp" });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "claude", session: { path: "/w/work" } }), { none: { key: "status.agent.noSession", args: {} } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "codex", machine: "far", unread: true, name: "Codex", session: null }), { none: { key: "status.agent.unread", args: { name: "Codex" } } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "claude", session: null }), { none: { key: "status.agent.noSession", args: {} } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "codex", session: null }), { none: { key: "status.agent.noSession", args: {} } });
  assert.deepEqual(summaryTarget({ address: "t1", kind: "codex", session: rollout }, "Work Codex").kind, "codex");
  assert.equal(summaryTarget({ address: "t1", kind: "claude", machine: "far", session: { ...session, path: "-" } }).none.key, "status.agent.noSession");
  assert.equal(summaryTarget(null).none.key, "status.agent.noSession");
}

// Every entry of the agent reader table with summary has its helper script, and no other key
// has one: a Claude Code record goes to SESSION_SCRIPT, a Codex rollout to CODEX_SCRIPT.
{
  assert.deepEqual(Object.keys(SUMMARY_SCRIPTS).sort(), AGENT_READERS.filter((one) => one.summary).map((one) => one.key).sort());
  assert.equal(SUMMARY_SCRIPTS.claude, SESSION_SCRIPT);
  assert.equal(SUMMARY_SCRIPTS.codex, CODEX_SCRIPT);
  assert.equal(SUMMARY_SCRIPTS.omp, OMP_SCRIPT);
  assert.equal(SUMMARY_SCRIPTS.opencode, OPENCODE_SCRIPT);
}

// readSummary runs the target's kind's script: a Codex rollout summed up in tokens; a target of a
// kind with no script fails before anything runs.
{
  const rollout = write(join(base, "rollout-2026-12-01T10-00-00-c1.jsonl"), [
    JSON.stringify({ timestamp: iso(T0), type: "session_meta", payload: { id: "c1", source: "cli" } }),
    JSON.stringify({ timestamp: iso(T0), type: "token_usage_record", payload: { model: "gpt-test-1", usage: { input_tokens: 100, cached_input_tokens: 60, cache_write_input_tokens: 0, output_tokens: 10, reasoning_output_tokens: 0, total_tokens: 110 } } }),
  ]);
  const codex = await readSummary(port, { path: rollout, on: null, address: "t2", kind: "codex" }, null);
  assert.deepEqual([codex.fail, codex.summary.unit, codex.summary.requests, codex.summary.totals.read], [null, "tokens", 1, 60]);
  let ran = 0;
  const none = await readSummary({ ...port, exec: async () => { ran++; return { code: 0, stdout: "{}\n", stderr: "" }; } }, { path: rollout, on: null, address: "t2", kind: "amp" }, null);
  assert.deepEqual([ran, none.why, none.fail.key, none.summary], [0, "failed", "status.agent.failed", null]);
  // An omp record names no window: the mod's table gives one for a model it has, none for another.
  const ompRecord = (name, model) => write(join(base, name), [
    JSON.stringify({ type: "session", version: 3, id: "p", timestamp: iso(T0), cwd: "/w" }),
    JSON.stringify({ type: "message", id: "a", parentId: null, timestamp: iso(T0), message: { role: "assistant", content: [], provider: "x", model,
      usage: { input: 10, output: 5, cacheRead: 100, cacheWrite: 0, totalTokens: 115, cost: { total: 0 } }, stopReason: "stop", timestamp: T0 } }),
  ]);
  const known = await readSummary(port, { path: ompRecord("omp-k.jsonl", "claude-opus-5-5"), on: null, address: "t3", kind: "omp" }, null);
  assert.deepEqual([known.fail, known.summary.context, known.summary.window], [null, 110, windowOf("claude-opus-5-5").window]);
  const omp = await readSummary(port, { path: ompRecord("omp-a.jsonl", "gpt-test-1"), on: null, address: "t3", kind: "omp" }, null);
  assert.deepEqual([omp.fail, omp.summary.context, omp.summary.window], [null, 110, null]);
}

// readSummary: the first run sums up; a run within REREAD_MS isn't due; the next finds the
// records unchanged and keeps the summary; a failure keeps it too, with the reason.
{
  const target = { path: record, on: null, address: "t1", kind: "claude" };
  clock = T0;
  const first = await readSummary(port, target, null);
  assert.equal(first.fail, null);
  assert.equal(first.summary.requests, 4);
  assert.equal(summaryDue(first, target, T0 + REREAD_MS - 1), false);
  assert.equal(summaryDue(first, target, T0 + REREAD_MS), true);
  assert.equal(summaryDue(first, { ...target, path: join(dir, "many.jsonl") }, T0 + 1), true, "another record");
  clock = T0 + REREAD_MS;
  const again = await readSummary(port, target, first);
  assert.equal(again.summary, first.summary, "unchanged records: the same summary");
  assert.equal(again.at, T0 + REREAD_MS);
  const failed = await readSummary({ ...port, exec: async () => ({ code: 0, stdout: NO_NODE + "\n", stderr: "" }) }, target, again);
  assert.deepEqual([failed.why, failed.fail.key, failed.summary], ["noNode", "status.agent.noNode", first.summary]);
  const busy = { ...failed, why: "busy" };
  assert.equal(summaryDue(busy, target, failed.at + BUSY_MS - 1), false);
  assert.equal(summaryDue(busy, target, failed.at + BUSY_MS), true, "a busy run is tried again soon");
  const missing = await readSummary(port, { ...target, path: join(dir, "none.jsonl") }, again);
  assert.deepEqual([missing.missing, missing.summary, missing.fail], [true, null, null]);
}

// takeSummary refuses an answer of another shape.
{
  assert.equal(takeSummary({ ok: true, requests: 1 }), null);
  assert.equal(takeSummary(null), null);
}

// A bar's row is marked when that row's largest request came right after a compaction, counted
// from every compaction and not only the last ones the answer lists, as the lists' after is; a
// compaction with no request after it marks nothing.
{
  const many = join(dir, "marks.jsonl");
  const lines = [];
  for (let i = 0; i < 45; i++) {
    if (i % 2 === 0) lines.push(JSON.stringify({ type: "system", subtype: "compact_boundary", timestamp: iso(T0 + i * 1000), compactMetadata: {} }));
    lines.push(answer({ id: "k" + i, request: "rk" + i, at: T0 + i * 1000 + 500, usage: usage({ input: 10 + i, output: 10 }) }));
  }
  lines.push(JSON.stringify({ type: "system", subtype: "compact_boundary", timestamp: iso(T0 + 50000), compactMetadata: {} }));
  write(many, lines);
  const s = summarize(many);
  assert.deepEqual([s.per, s.compacted, s.compactions.length], [1, 24, 20], "23 compactions before requests and one at the end; the last 20 listed");
  const marks = s.bars.map((one) => one.output[2]);
  assert.deepEqual(marks, Array.from({ length: 45 }, (_, i) => i % 2 === 0));
  for (const one of s.outputs) assert.equal(marks[one.n - 1], one.after, "request " + one.n);
  assert.deepEqual(takeSummary(s).bars, s.bars);
  assert.equal(takeSummary({ ...s, bars: s.bars.slice(1) }), null, "a span a bar");
  assert.equal(takeSummary({ ...s, known: { ...s.known, write: undefined } }), null, "every kind recorded or not");
}

// The last request's terms: its cache lifetime, the model it asked for (a "[1m]" one widens the
// window readSummary gives), and what writing its 100,000 tokens of context to the cache again
// costs on its own terms: Sonnet 4.6 at $3.75 (5 minutes) and $6 (1 hour) per million, 1.1 times
// that for a US-only request, no list price in fast mode.
{
  const line = (name, more) => write(join(base, name), [JSON.stringify({ type: "assistant", timestamp: iso(T0), requestId: "q", promptCacheRequested: "5m", requestedModel: "claude-sonnet-4-6[1m]",
    message: { id: "p", model: "claude-sonnet-4-6", content: [], usage: usage({ input: 1000, w5: 99000, ...more }) } })]);
  const record = line("terms.jsonl", {});
  const s = takeSummary(summarize(record));
  assert.deepEqual([s.ttl, s.requested], ["5m", "claude-sonnet-4-6[1m]"]);
  near(s.rewrite["5m"], 0.375);
  near(s.rewrite["1h"], 0.6);
  const us = takeSummary(summarize(line("terms-us.jsonl", { inference_geo: "us" })));
  near(us.rewrite["5m"], 0.4125, "US-only at 1.1 times");
  assert.deepEqual(takeSummary(summarize(line("terms-fast.jsonl", { speed: "fast" }))).rewrite, { "5m": null, "1h": null }, "fast mode has no list price");
  const read = await readSummary(port, { path: record, on: null, address: "t1", kind: "claude" }, null);
  assert.deepEqual([read.summary.window, read.summary.compactAt], [1000000, 1000000], "Sonnet 4.6 asked for as [1m]");
  // A compaction after the last request leaves the context the one from before it; a request after it
  // is the context again.
  {
    const ask = (id, second) => JSON.stringify({ type: "assistant", timestamp: iso(T0 + second * 1000), requestId: id, message: { id, model: "claude-opus-5-5", content: [], usage: usage({ input: 1000, w5: 99000 }) } });
    const cut = JSON.stringify({ type: "system", subtype: "compact_boundary", timestamp: iso(T0 + 60000), compactMetadata: { trigger: "auto", preTokens: 100000, postTokens: 20000 } });
    const summed = async (name, lines, kind = "claude") => (await readSummary(port, { path: write(join(base, name), lines), on: null, address: "t1", kind }, null)).summary;
    const ended = await summed("compacted-last.jsonl", [ask("a", 0), cut]);
    assert.deepEqual([ended.justCompacted, ended.context], [{ at: T0 + 60000 }, 100000]);
    assert.equal((await summed("compacted-then.jsonl", [ask("a", 0), cut, ask("b", 90)])).justCompacted, null);
  }
  // A cache_creation with no number in it names no cache writes.
  const bare = write(join(base, "bare.jsonl"), [JSON.stringify({ type: "assistant", timestamp: iso(T0), requestId: "b", message: { id: "b", model: "claude-opus-5-5", content: [],
    usage: { input_tokens: 10, cache_creation: {}, cache_read_input_tokens: 0, output_tokens: 1 } } })]);
  assert.equal(takeSummary(summarize(bare)).known.write, false);
  // What the tab can't draw is no summary: compaction sizes that aren't numbers, a model that
  // isn't a name, a lifetime the record doesn't have.
  const raw = summarize(record);
  assert.ok(takeSummary(raw));
  assert.equal(takeSummary({ ...raw, compactions: [{ at: null, n: 0, trigger: null, pre: {}, post: "30000" }], compacted: 1 }), null, "compaction sizes");
  assert.equal(takeSummary({ ...raw, model: { id: "x" } }), null, "a model object");
  const { model: _model, ...noModel } = raw;
  assert.equal(takeSummary(noModel), null, "no model");
  assert.equal(takeSummary({ ...raw, ttl: "2h" }), null, "a lifetime");
  assert.equal(takeSummary({ ...raw, rewrite: { "5m": "1" } }), null, "a rewrite's dollars");
}

// The last request's cache lifetime and start, by the Status bar's rule (claude-session.js
// takeLine): its request line, linked by requestRef, gives both; else the response's own lifetime
// from its time; a record that tells none leaves the lifetime unknown (the bar assumes 5 minutes).
// The helper's copy and takeRecord agree on each record.
{
  const ask = (id, at, ttl) => JSON.stringify({ type: "api-request", id, timestamp: iso(at), cacheControl: ttl ? [{ type: "ephemeral", value: { ttl } }] : [], params: { model: "claude-opus-5-5" } });
  const reply = (ref, at, more = {}, use = { input_tokens: 10, cache_read_input_tokens: 0, output_tokens: 1 }) => JSON.stringify({ type: "assistant", timestamp: iso(at), requestId: "r-" + at, requestRef: ref,
    message: { id: "m-" + at, model: "claude-opus-5-5", content: [], usage: use }, ...more });
  const nested = (id, at) => JSON.stringify({ type: "progress", timestamp: iso(at), data: { request: { type: "api-request", id, timestamp: iso(at), cacheControl: [{ type: "ephemeral", value: { ttl: "5m" } }] },
    answer: { type: "assistant", requestRef: id, message: { id: "m-sub", model: "claude-opus-5-5", content: [], usage: usage({ input: 1, output: 1 }) } } } });
  const cases = [
    ["a 1-hour request line, a response that names none", [ask("q1", T0, "1h"), reply("q1", T0 + 2000)], "1h", T0],
    ["a 5-minute request line, a response that says 1 hour", [ask("q1", T0, "5m"), reply("q1", T0 + 2000, { promptCacheRequested: "1h" }, usage({ input: 10, w1: 500 }))], "5m", T0],
    ["neither", [reply(undefined, T0 + 2000)], null, T0 + 2000],
    ["a response 76 seconds after its request", [ask("q0", T0 - 600000, "5m"), ask("q1", T0, "1h"), reply("q1", T0 + 76000)], "1h", T0],
    ["no request line, a response that says 1 hour", [reply("gone", T0 + 2000, { promptCacheRequested: "1h" })], "1h", T0 + 2000],
    ["no request line, a 5-minute write", [reply(undefined, T0 + 2000, {}, usage({ input: 10, w5: 500 }))], "5m", T0 + 2000],
    ["no request line, no lifetime asked for, a 1-hour write alone", [reply(undefined, T0 + 2000, {}, usage({ input: 10, w1: 500 }))], "1h", T0 + 2000],
    // A response's tool input that holds a request's or a compaction's type is a response all the same.
    ["a tool input that reads as a request line", [ask("q1", T0, "1h"), reply("q1", T0 + 2000, {}, usage({ input: 10, w1: 20000 })), ask("q2", T0 + 60000, "5m"),
      reply("q2", T0 + 62000, { message: { id: "m-nested", model: "claude-opus-5-5", usage: usage({ input: 1, read: 20000, output: 1 }),
        content: [{ type: "tool_use", id: "tool-x", name: "save", input: { type: "api-request", id: "q2", next: { type: "system", subtype: "compact_boundary" } } }] } })], "5m", T0 + 60000],
    // The response names a request older than the newest: its own lifetime counts.
    ["a newer request of another lifetime after the one named", [ask("q1", T0, "1h"), ask("q2", T0 + 1000, "5m"), reply("q1", T0 + 2000)], "1h", T0],
    // The request named is found among the last REQUESTS_MAX (16): 15 more after it, it is; 16, not.
    ["15 requests between", [ask("q1", T0, "1h"), ...Array.from({ length: 15 }, (_, i) => ask("x" + i, T0 + 100 + i, "5m")), reply("q1", T0 + 2000)], "1h", T0],
    ["16 requests between", [ask("q1", T0, "1h"), ...Array.from({ length: 16 }, (_, i) => ask("x" + i, T0 + 100 + i, "5m")), reply("q1", T0 + 2000)], null, T0 + 2000, "limit"],
    // A progress line that holds a request and its response is a candidate, not a request line.
    ["a progress line that holds the request named, then a 5-minute response", [ask("q1", T0, "1h"), nested("q1", T0 + 1000),
      reply("q1", T0 + 76000, { promptCacheRequested: "5m" }, usage({ input: 10, w5: 500 }))], "1h", T0],
    ["15 requests and a progress line between", [ask("q1", T0, "1h"), ...Array.from({ length: 15 }, (_, i) => ask("x" + i, T0 + 100 + i, "5m")), nested("x9", T0 + 200),
      reply("q1", T0 + 2000)], "1h", T0],
    // One that holds the request alone reads as a request line to awk.
    ["a progress line that holds only the request named", [ask("q1", T0, "1h"), JSON.stringify({ type: "progress", timestamp: iso(T0 + 1000), data: { request: JSON.parse(ask("q1", T0 + 1000, "5m")) } }),
      reply("q1", T0 + 76000, { promptCacheRequested: "5m" }, usage({ input: 10, w5: 500 }))], "1h", T0, "limit"],
    // The response's own requestRef, though its tool input names another request first.
    ["a tool input's requestRef before the response's own", [ask("q1", T0, "1h"), ask("q2", T0 + 1000, "5m"), JSON.stringify({ type: "assistant", timestamp: iso(T0 + 2000), requestId: "r",
      message: { id: "m", model: "claude-opus-5-5", usage: usage({ input: 10, output: 1 }), content: [{ type: "tool_use", id: "t", name: "x", input: { requestRef: "q2" } }] }, requestRef: "q1" })], "1h", T0, "limit"],
    // A write split that isn't a number tells no lifetime, and nothing throws.
    ["a 1-hour write as a string", [reply(undefined, T0 + 2000, {}, { input_tokens: 10, cache_creation: { ephemeral_1h_input_tokens: "3" }, output_tokens: 1 })], null, T0 + 2000],
    ["a 1-hour write as an array", [reply(undefined, T0 + 2000, {}, { input_tokens: 10, cache_creation: { ephemeral_1h_input_tokens: [3] }, output_tokens: 1 })], null, T0 + 2000],
    ["a 1-hour write as an object", [reply(undefined, T0 + 2000, {}, { input_tokens: 10, cache_creation: { ephemeral_1h_input_tokens: { toString: "x" } }, output_tokens: 1 })], null, T0 + 2000],
  ];
  const barOf = (lines) => {
    const text = lines.join("\n") + "\n";
    return takeRecord(null, { inode: "1", size: Buffer.byteLength(text), from: 0, text }).last;
  };
  for (const [what, lines, ttl, from, limit] of cases) {
    const file = write(join(base, "life-" + cases.findIndex((one) => one[0] === what) + ".jsonl"), lines);
    const s = takeSummary(summarize(file));
    assert.deepEqual([s.ttl, s.cacheFrom], [ttl, from], what);
    const text = lines.join("\n") + "\n";
    const read = takeRecord(null, { inode: "1", size: Buffer.byteLength(text), from: 0, text }), bar = read.last;
    assert.deepEqual([bar.ttl, bar.cacheFrom], [s.ttl ?? "5m", s.cacheFrom], what + ": the Status bar reads the same");
    // The look before a read (and a remote read, with the same ANSWER_SH) links the request in sh.
    const size = Buffer.byteLength(text);
    const looked = await lookBack({ exec: execWith() }, file, { inode: String(statSync(file).ino), offset: size, start: size, tokens: 0, cost: 0, since: null, whole: false, last: null, seen: [], requests: [] }, null);
    if (!limit) assert.deepEqual([looked.ok, looked.record.last?.ttl, looked.record.last?.cacheFrom], [true, bar.ttl, bar.cacheFrom], what + ": a look back reads the same");
    else {
      // A known limit (docs/design.md, Status bar): awk picks the request line by its bytes, so a
      // look back may differ from the popup, but only between the response with its own request
      // line and the response alone, never another request's lifetime.
      const response = lines.findLast((line) => JSON.parse(line).type === "assistant"), ref = JSON.parse(response).requestRef;
      const own = lines.findLast((line) => { const one = JSON.parse(line); return one.type === "api-request" && one.id === ref; });
      const allowed = [barOf([own, response]), barOf([response])].map((one) => [one.ttl, one.cacheFrom]);
      assert.ok(looked.ok, what);
      assert.ok(allowed.some((one) => one[0] === looked.record.last?.ttl && one[1] === looked.record.last?.cacheFrom), `${what}: a look back reads ${looked.record.last?.ttl} from ${looked.record.last?.cacheFrom}`);
    }
    const answers = lines.filter((line) => JSON.parse(line).type === "assistant").length;
    assert.deepEqual([s.requests, read.seen.length], [answers, answers], what + ": every response counts");
  }
  assert.equal(answerLife({ promptCacheRequested: "2h", message: { usage: { cache_creation: { ephemeral_1h_input_tokens: 3 } } } }), "1h");
}

// The main thread's kinds come from its own requests: a sub-agent that writes to the cache doesn't
// make the main thread's writes recorded, though the session's totals hold them.
{
  const file = join(base, "sub-writes.jsonl");
  mkdirSync(join(base, "sub-writes", "subagents"), { recursive: true });
  write(file, [JSON.stringify({ type: "assistant", timestamp: iso(T0), requestId: "m", message: { id: "m", model: "claude-opus-5-5", content: [],
    usage: { input_tokens: 10, cache_read_input_tokens: 5, output_tokens: 1 } } })]);
  write(join(base, "sub-writes", "subagents", "agent-1.jsonl"), [answer({ id: "s", request: "s", at: T0 + 1000, usage: usage({ input: 1, w5: 700 }) })]);
  const s = takeSummary(summarize(file));
  assert.deepEqual([s.known.write, s.totals.write5m, s.sub.requests], [false, 700, 1]);
}

// A session on another machine: its record's times are by that machine's clock, and the cache is
// timed by this computer's, moved by how far the helper's now was from when its answer came. Here
// the helper runs by the real clock and this computer's is set two minutes off it either way; the
// run's own time is the slack.
{
  const ask = JSON.stringify({ type: "api-request", id: "q1", timestamp: iso(T0), cacheControl: [{ type: "ephemeral", value: { ttl: "5m" } }] });
  const reply = JSON.stringify({ type: "assistant", timestamp: iso(T0 + 2000), requestId: "r", requestRef: "q1", message: { id: "m", model: "claude-opus-5-5", content: [], usage: usage({ input: 10, w5: 50, output: 1 }) } });
  const file = write(join(base, "remote-clock.jsonl"), [ask, reply]);
  const was = clock;
  for (const off of [-120000, 120000]) {
    clock = Date.now() + off;
    const there = await readSummary(port, { path: file, on: "far", address: "t9", kind: "claude" }, null);
    assert.ok(Math.abs(there.summary.cacheFrom - (T0 + off)) < 5000, `a clock off by ${off} ms: ${there.summary.cacheFrom - T0}`);
    const here = await readSummary(port, { path: file, on: null, address: "t9", kind: "claude" }, null);
    assert.equal(here.summary.cacheFrom, T0, "this computer's record is by its own clock");
  }
  clock = was;
}

// A request wrote the cache again after it went cold only when it started past the known lifetime
// of the request before, counted from that one's start; with no lifetime known, neither way.
{
  const ask = (id, at, ttl) => JSON.stringify({ type: "api-request", id, timestamp: iso(at), cacheControl: ttl ? [{ type: "ephemeral", value: { ttl } }] : [] });
  const reply = (ref, at, use) => JSON.stringify({ type: "assistant", timestamp: iso(at), requestId: "r-" + at, requestRef: ref, message: { id: "m-" + at, model: "claude-opus-5-5", content: [], usage: use } });
  const cold = usage({ input: 10, w5: 20000, output: 1 });
  const cases = [
    ["no lifetime known, 6 minutes on", [reply(undefined, T0, usage({ input: 10, read: 5, output: 1 })), reply(undefined, T0 + 360000, cold)], false],
    ["5 minutes, the next started at 4 and answered at 6", [ask("q1", T0, "5m"), reply("q1", T0 + 1000, usage({ input: 10, w5: 5, output: 1 })), ask("q2", T0 + 240000, "5m"), reply("q2", T0 + 360000, cold)], false],
    ["5 minutes, the answer before took 2, the next started at 6", [ask("q1", T0, "5m"), reply("q1", T0 + 120000, usage({ input: 10, w5: 5, output: 1 })), ask("q2", T0 + 360000, "5m"), reply("q2", T0 + 362000, cold)], true],
  ];
  for (const [what, lines, gone] of cases) {
    const s = takeSummary(summarize(write(join(base, "cold-" + cases.findIndex((one) => one[0] === what) + ".jsonl"), lines)));
    assert.deepEqual([s.hints.cold?.count ?? 0, s.writes[0].cold], [gone ? 1 : 0, gone], what);
  }
}

// The session's whole make-up goes by every request counted (knownAll): a zero only a sub-agent's
// request names is a zero there, while the main thread's kinds stay unrecorded.
{
  const file = join(base, "sub-zero.jsonl");
  mkdirSync(join(base, "sub-zero", "subagents"), { recursive: true });
  write(file, [result("t", "x", T0)]);
  write(join(base, "sub-zero", "subagents", "agent-1.jsonl"), [answer({ id: "z", request: "z", at: T0 + 1000, usage: usage({ input: 10, output: 2 }) })]);
  const s = takeSummary(summarize(file));
  assert.deepEqual([s.requests, s.known, s.knownAll], [0, { input: false, write: false, read: false, output: false }, { input: true, write: true, read: true, output: true }]);
}

// A start that isn't a whole ms a Date can hold is no summary.
{
  const raw = summarize(write(join(base, "from-shape.jsonl"), [answer({ id: "f", request: "f", at: T0, usage: usage({ input: 10, w1: 5 }) })]));
  assert.ok(takeSummary(raw));
  assert.equal(takeSummary({ ...raw, cacheFrom: 1e30 }), null, "past what a Date holds");
  assert.equal(takeSummary({ ...raw, cacheFrom: T0 + 0.5 }), null, "a part of a ms");
  assert.equal(takeSummary({ ...raw, knownAll: { input: "yes" } }), null, "knownAll that isn't flags");
}

// A lifetime that isn't one of the two names, as a string, is no summary, and nothing throws.
{
  const raw = summarize(write(join(base, "ttl-shape.jsonl"), [answer({ id: "t", request: "t", at: T0, usage: usage({ input: 10, w1: 5 }) })]));
  assert.ok(takeSummary(raw));
  assert.equal(takeSummary({ ...raw, ttl: ["5m"] }), null, "an array");
  assert.equal(takeSummary({ ...raw, ttl: { toString: "5m" } }), null, "an object");
  assert.equal(takeSummary({ ...raw, cacheFrom: "1" }), null, "a start that isn't a time");
}

console.log("ok");
