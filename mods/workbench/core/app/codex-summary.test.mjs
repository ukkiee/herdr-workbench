// bun codex-summary.test.mjs: the Agent popup's This session for a Codex session. CODEX_SCRIPT runs
// in node on rollouts made under a temporary folder, with the line types and keys of Codex's
// rollouts and made-up values, and the mod takes its answer as it takes a Claude Code summary.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { CODEX_SCRIPT } from "./codex-summary.js";
import { SUMMARY_RULES, takeSummary } from "./session-helper.js";
import { takeRollout } from "./codex-session.js";

const base = realpathSync(tempDir("codex-summary-"));
const T0 = Date.parse("2026-12-01T10:00:00.000Z");
const HOUR = 3600000;
const iso = (ms) => new Date(ms).toISOString();

function summarize(file, stamp = "", now = "") {
  const r = spawnSync("node", ["-e", CODEX_SCRIPT, file, JSON.stringify(SUMMARY_RULES), stamp, String(now)], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim());
}
const write = (path, lines) => { writeFileSync(path, lines.join("\n") + "\n"); return path; };
const line = (at, type, payload) => JSON.stringify({ timestamp: iso(at), type, payload });

// One request's usage as Codex writes it: input_tokens holds the cached and the written tokens,
// total_tokens is input plus output, and output holds the reasoning.
const usage = ({ input, cached = 0, written = 0, output, reasoning = 0 }) => ({ input_tokens: input, cached_input_tokens: cached, cache_write_input_tokens: written,
  output_tokens: output, reasoning_output_tokens: reasoning, total_tokens: input + output });
const record = (at, u, model = "gpt-test-1", turn = "t") => line(at, "token_usage_record", { thread_id: "s-1", turn_id: turn, session_id: "s-1", root_turn_id: turn, response_id: "r",
  model, usage: u, turn_token_usage: u, thread_token_usage: u });
const count = (at, last, total, window = 258400) => line(at, "event_msg", { type: "token_count", info: { total_token_usage: { ...last, total_tokens: total }, last_token_usage: last,
  last_usage_includes_reasoning: true, model_context_window: window }, rate_limits: null });
const call = (at, type, id, name, namespace) => line(at, "response_item", { type, call_id: id, name, ...(namespace ? { namespace } : {}), id: "i-" + id, status: "completed" });
const output = (at, type, id, value) => line(at, "response_item", { type, call_id: id, id: "o-" + id, output: value });
const BIG = "a".repeat(30000);
// Each bar's largest output: with a bar a request, each request's.
const outs = (s) => s.bars.map((one) => one.output[0]);

// A session of four requests on a model without a list price:
//   1  10,000 in of which 2,000 written to the cache, 500 out: 10,500
//   2  40,000 in of which 30,000 read from the cache, 1,000 out, 30 s later: 41,000
//   -  a compaction
//   3  5,000 in of which 4,000 read, 200 out, two hours after request 1: 5,200
//   4  6,000 in of which 5,800 read, 100 out, a second later, with no token_count after it: 6,100
// token_count follows requests 1 to 3, once twice with the same totals; the tool results are the
// same 30,000 characters twice from apply_patch (an array of text parts) and 12,000 characters
// once from exec_command (a string).
const rollout = join(base, "rollout-2026-12-01T10-00-00-s-1.jsonl");
const u1 = usage({ input: 10000, written: 2000, output: 500, reasoning: 100 });
const u2 = usage({ input: 40000, cached: 30000, output: 1000 });
const u3 = usage({ input: 5000, cached: 4000, output: 200 });
const u4 = usage({ input: 6000, cached: 5800, output: 100 });
const lines = [
  line(T0, "session_meta", { id: "s-1", source: "cli", cli_version: "0.0.1", timestamp: iso(T0) }),
  line(T0, "turn_context", { model: "gpt-test-1", effort: "high", turn_id: "t" }),
  line(T0, "event_msg", { type: "task_started", model_context_window: 200000, turn_id: "t" }),
  call(T0, "custom_tool_call", "c1", "apply_patch"),
  record(T0, u1),
  count(T0, u1, 10500),
  count(T0, u1, 10500),
  output(T0 + 5000, "custom_tool_call_output", "c1", [{ type: "input_text", text: BIG }]),
  call(T0 + 6000, "function_call", "f1", "exec_command"),
  record(T0 + 30000, u2),
  count(T0 + 30000, u2, 51500),
  output(T0 + 31000, "function_call_output", "f1", "x".repeat(12000)),
  call(T0 + 32000, "custom_tool_call", "c2", "apply_patch"),
  output(T0 + 33000, "custom_tool_call_output", "c2", [{ type: "input_text", text: BIG }]),
  line(T0 + 40000, "compacted", { message: "", window_number: 2, latest_token_usage_record: { model: "gpt-test-1", usage: u2 } }),
  record(T0 + 2 * HOUR, u3),
  count(T0 + 2 * HOUR, u3, 56700),
  record(T0 + 2 * HOUR + 1000, u4),
];
write(rollout, lines);

{
  const s = summarize(rollout);
  assert.equal(s.ok, true);
  assert.equal(s.requests, 4, "a request a token_usage_record; token_count lines add none");
  assert.deepEqual([s.unit, s.costs, s.totals.cost, s.main.cost], ["tokens", null, null, null], "no list prices: tokens");
  assert.deepEqual(s.bars.map((one) => [one.write[0], one.output[0]]), [[2000, 500], [0, 1000], [0, 200], [0, 100]]);
  // The written and the read tokens come out of input_tokens, so the kinds add up to total_tokens.
  assert.deepEqual([s.totals.input, s.totals.write5m, s.totals.write1h, s.totals.read, s.totals.output, s.totals.tokens], [19200, 2000, 0, 39800, 1800, 62800]);
  assert.equal(s.main.tokens, 62800);
  assert.deepEqual(s.sub, { files: 0, requests: 0, tokens: 0, cost: null });
  assert.deepEqual(s.writes.map((one) => [one.n, one.tokens, one.input, one.write, one.read, one.output]), [[1, 10500, 8000, 2000, 0, 500]],
    "only request 1 wrote to the cache");
  assert.deepEqual(s.outputs.map((one) => [one.n, one.tokens, one.output]), [[2, 41000, 1000], [1, 10500, 500], [3, 5200, 200]], "most output first, three of them");
  assert.deepEqual(s.outputs.map((one) => [one.after, one.cold, one.cost]), [[false, false, null], [false, false, null], [true, false, null]],
    "request 3 comes right after the compaction; no cache goes cold without a cache lifetime");
  assert.deepEqual([s.compacted, s.compactions.map((one) => one.n), s.bars.map((one) => one.output[2])], [1, [2], [false, false, true, false]]);
  assert.deepEqual(s.known, { input: true, write: true, read: true, output: true });
  assert.equal(s.context, 6100, "the last request's total_tokens: its input, cache reads and writes, and its output");
  assert.equal(s.window, 200000, "the last line is request 4's record: the window of its turn's task_started, not of the token_count before it");
  assert.equal(s.model, "gpt-test-1");
  assert.deepEqual([s.first, s.last], [T0, T0 + 2 * HOUR + 1000]);
  assert.deepEqual(s.hints, { cold: null });
  assert.ok(takeSummary(s), "the mod takes the answer");
  assert.equal(takeSummary(s).window, 200000);

  // The last hour: requests 3 and 4, ten minutes before the run.
  const late = summarize(rollout, "", T0 + 2 * HOUR + 10 * 60000 + 30000);
  assert.equal(late.recent.minutes[10], 11300);
  assert.equal(late.recent.minutes.reduce((a, v) => a + v, 0), 11300, "requests 1 and 2, two hours before, left out");

  // Unchanged: answered at once with the same stamp.
  assert.deepEqual(summarize(rollout, s.stamp), { ok: true, same: true, stamp: s.stamp });
}

// A rollout with no token_usage_record (written before Codex wrote them): a request a token_count
// whose totals grew, the same totals again counting none; the model from turn_context.
{
  const s = summarize(write(join(base, "rollout-old.jsonl"), [
    line(T0, "session_meta", { id: "s-2", source: "cli" }),
    line(T0, "turn_context", { model: "gpt-test-0", effort: "low" }),
    count(T0, u1, 10500, 128000),
    count(T0, u1, 10500, 128000),
    count(T0 + 1000, u2, 51500, 128000),
  ]));
  assert.deepEqual([s.requests, outs(s), s.model, s.window, s.context], [2, [500, 1000], "gpt-test-0", 128000, 41000]);
}

// A rollout begun before Codex wrote token_usage_record and gone on after an update: requests of
// 100, 200 and 300 tokens, the first two known by token_count alone, the third by its record and
// then its token_count, which counts no second time.
{
  const a = usage({ input: 90, output: 10 }), b = usage({ input: 180, output: 20 }), c = usage({ input: 270, output: 30 });
  const s = summarize(write(join(base, "rollout-mixed.jsonl"), [
    line(T0, "turn_context", { model: "gpt-test-0" }),
    count(T0, a, 100),
    count(T0 + 1000, b, 300),
    record(T0 + 2000, c),
    count(T0 + 2000, c, 600),
  ]));
  assert.deepEqual([s.requests, outs(s), s.totals.tokens, s.context], [3, [10, 20, 30], 600, 300]);
}

// A rollout an older Codex goes on after a newer one: its token_count lines have no record of their
// own, and each is a request (400 and 500 tokens, the second with the usage of the first record).
// A token_count right after a record that isn't that record's can't be told from one Codex wrote for
// it, so it counts none; a record with no token_count of its own doesn't hide the next record's.
{
  const u = (tokens) => usage({ input: tokens - 10, output: 10 });
  const back = (name, more) => summarize(write(join(base, name), [
    line(T0, "turn_context", { model: "gpt-test-1" }),
    record(T0, u(500)), count(T0, u(500), 500),
    record(T0 + 1000, u(200)), record(T0 + 2000, u(300)), count(T0 + 2000, u(300), 1000), count(T0 + 2000, u(300), 1000),
    ...more,
  ]));
  let s = back("rollout-back.jsonl", [count(T0 + 3000, u(400), 1400), count(T0 + 4000, u(500), 1900), count(T0 + 4000, u(500), 1900)]);
  assert.deepEqual([s.requests, s.totals.tokens], [5, 1900], "each request the older Codex made");
  // Gone on again by the newer one: its records count, their token_count lines don't.
  s = back("rollout-back-on.jsonl", [count(T0 + 3000, u(400), 1400), record(T0 + 4000, u(600)), count(T0 + 4000, u(600), 2000)]);
  assert.deepEqual([s.requests, s.totals.tokens], [5, 2000]);
  s = back("rollout-back-odd.jsonl", [record(T0 + 3000, u(600)), count(T0 + 3000, u(601), 1601)]);
  assert.deepEqual([s.requests, s.totals.tokens], [4, 1600]);
}

// An old rollout whose running totals start at 0 and go back: the first token_count (totals 0)
// and the one that drops from 5,000 to 4,000 are new starting points, not requests; the next one,
// grown by 1,000, is a request. A token_count whose totals grow with no input or output in its
// last usage (Codex filling the totals up to the window) is no request either.
{
  const zero = usage({ input: 0, output: 0 });
  const s = summarize(write(join(base, "rollout-reset.jsonl"), [
    line(T0, "turn_context", { model: "gpt-test-0" }),
    count(T0, zero, 0),
    count(T0 + 1000, usage({ input: 4800, output: 200 }), 5000),
    count(T0 + 2000, usage({ input: 3900, output: 100 }), 4000),
    count(T0 + 3000, usage({ input: 950, output: 50 }), 5000),
    count(T0 + 4000, { ...zero, total_tokens: 253400 }, 258400),
  ]));
  assert.deepEqual([s.requests, outs(s), s.totals.tokens], [2, [200, 50], 6000]);
}

// The context window goes with the line the context now comes from. A task_started of another
// model before that model's first request leaves the window of the last request's token_count; a
// record takes the window of its turn's task_started; a record of a turn with no task_started
// read has no window.
{
  const head = [
    line(T0, "event_msg", { type: "task_started", turn_id: "a", model_context_window: 200000 }),
    line(T0, "turn_context", { model: "gpt-test-1", turn_id: "a" }),
    record(T0 + 1000, u1, "gpt-test-1", "a"),
    count(T0 + 1000, u1, 10500, 200000),
    line(T0 + 2000, "event_msg", { type: "task_started", turn_id: "b", model_context_window: 400000 }),
    line(T0 + 2000, "turn_context", { model: "gpt-test-2", turn_id: "b" }),
  ];
  const before = summarize(write(join(base, "rollout-window-before.jsonl"), head));
  assert.deepEqual([before.context, before.window], [10500, 200000]);
  const after = summarize(write(join(base, "rollout-window-after.jsonl"), [...head, record(T0 + 3000, u2, "gpt-test-2", "b")]));
  assert.deepEqual([after.context, after.window, after.model], [41000, 400000, "gpt-test-2"]);
  const unknown = summarize(write(join(base, "rollout-window-unknown.jsonl"), [...head, record(T0 + 3000, u2, "gpt-test-2", "z")]));
  assert.deepEqual([unknown.context, unknown.window], [41000, null]);
}

// A Codex that writes no cache_write_input_tokens: the cache writes aren't recorded, which isn't
// zero written; no request is listed for them.
{
  const { cache_write_input_tokens: _, ...older } = u1;
  const s = summarize(write(join(base, "rollout-no-writes.jsonl"), [line(T0, "turn_context", { model: "gpt-test-1" }), record(T0, older)]));
  assert.deepEqual([s.known.write, s.known.read, s.totals.write5m, s.writes], [false, true, 0, []]);
  assert.equal(takeSummary(s).known.write, false);
}

// The context now is the Agent Section's context item (codex-session.js takeRollout) read from the
// same rollout: the two are written apart, one for node and one for the mod, so this ties them.
{
  const agentContext = (text) => takeRollout(null, { inode: 1, from: 0, size: Buffer.byteLength(text), text }).usage.context;
  const agentWindow = (text) => takeRollout(null, { inode: 1, from: 0, size: Buffer.byteLength(text), text }).usage.window;
  const both = (name, rows) => {
    const text = rows.join("\n") + "\n";
    return [summarize(write(join(base, name), rows)).context, agentContext(text)];
  };
  const [summary, agent] = both("rollout-same.jsonl", [...lines, count(T0 + 2 * HOUR + 1000, u4, 62800)]);
  assert.equal(summary, agent, "a rollout with token_usage_record lines");
  const [oldSummary, oldAgent] = both("rollout-same-old.jsonl", [line(T0, "turn_context", { model: "gpt-test-0" }), count(T0, u1, 10500), count(T0 + 1000, u2, 51500)]);
  assert.equal(oldSummary, oldAgent, "a rollout with token_count lines alone");

  // After a compaction Codex writes a token_count with no new request: last_token_usage holds only
  // its estimate of what is left (total_tokens 3,000) and the running totals stay. The context now
  // drops to it; the requests and bars stay as they were.
  const zero = usage({ input: 0, output: 0 });
  const compactedRows = [...lines, count(T0 + 2 * HOUR + 1000, u4, 62800),
    line(T0 + 2 * HOUR + 2000, "compacted", { message: "", window_number: 3 }),
    count(T0 + 2 * HOUR + 2000, { ...zero, total_tokens: 3000 }, 62800, 300000)];
  const after = summarize(write(join(base, "rollout-same-compacted.jsonl"), compactedRows));
  assert.deepEqual([after.requests, outs(after), after.context, after.window], [4, [500, 1000, 200, 100], 3000, 300000]);
  const compactedText = compactedRows.join("\n") + "\n";
  assert.deepEqual([after.context, after.window], [agentContext(compactedText), agentWindow(compactedText)], "the context now after a compaction");
}

// No rollout at the path: missing. A rollout Codex compressed after the session (.jsonl.zst
// beside where the .jsonl was) is read from the compressed copy; one that can't be read fails
// with the reason, not as an empty summary.
{
  assert.deepEqual(summarize(join(base, "rollout-none.jsonl")), { ok: true, missing: true });
  const moved = join(base, "rollout-moved.jsonl");
  // The node that runs CODEX_SCRIPT, not this test's runtime, decides whether zstd can be read, and
  // it also makes the compressed copy, so the test leans on no export of its own runtime.
  const zstd = spawnSync("node", ["-e", "process.stdout.write(typeof require('zlib').createZstdDecompress)"], { encoding: "utf8" }).stdout === "function";
  if (zstd) {
    const made = spawnSync("node", ["-e", "process.stdout.write(require('zlib').zstdCompressSync(require('fs').readFileSync(process.argv[1])))", rollout]);
    assert.equal(made.status, 0, String(made.stderr));
    writeFileSync(moved + ".zst", made.stdout);
    const s = summarize(moved);
    assert.deepEqual([s.requests, s.totals.tokens, s.window], [4, 62800, 200000]);
  } else {
    writeFileSync(moved + ".zst", readFileSync(rollout));
    const r = spawnSync("node", ["-e", CODEX_SCRIPT, moved, JSON.stringify(SUMMARY_RULES), "", ""], { encoding: "utf8" });
    assert.notEqual(r.status, 0, "a node without zstd can't read the compressed copy");
    assert.match(r.stderr, /zstd/, "and says why");
  }
  rmSync(moved + ".zst");
  const broken = join(base, "rollout-broken.jsonl");
  writeFileSync(broken + ".zst", "not zstd");
  const r = spawnSync("node", ["-e", CODEX_SCRIPT, broken, JSON.stringify(SUMMARY_RULES), "", ""], { encoding: "utf8" });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /\S/, "the reason is printed");
  rmSync(broken + ".zst");
}

console.log("ok");
