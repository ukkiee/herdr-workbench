// bun summary-shape.test.mjs: the four session helpers answer the parts summary-shape.js makes in
// one shape. Each runs in node on a record of its own agent's format holding the same three
// requests and a compaction before the third (made-up values, no list price), and the mod takes
// each answer; the chart's bars, the lists, the minutes and the kinds recorded are the same.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { makeDb, session, message, tokens } from "../../../../tools/opencode-db.mjs";
import { SUMMARY_RULES, SUMMARY_SCRIPTS, takeSummary } from "./session-helper.js";

const base = realpathSync(tempDir("summary-shape-"));
const T0 = Date.parse("2026-12-01T10:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();
const NOW = T0 + 10 * 60000;
// The requests: [time, input outside the cache, cache write, cache read, output]; the compaction
// comes between the second and the third. The second writes the most, so the lists' order isn't
// the requests'.
const REQUESTS = [[T0, 100, 1000, 0, 50], [T0 + 60000, 10, 2000, 1000, 300], [T0 + 120000, 5, 0, 1200, 20]];
const COMPACTED = T0 + 90000;
const write = (name, lines) => { const at = join(base, name); writeFileSync(at, lines.join("\n") + "\n"); return at; };

function claude() {
  const answer = ([at, input, w, read, output], i) => JSON.stringify({ type: "assistant", timestamp: iso(at), requestId: "r" + i, promptCacheRequested: "5m",
    message: { id: "m" + i, model: "claude-unknown-1", content: [{ type: "text", text: "ok" }],
      usage: { input_tokens: input, cache_creation_input_tokens: w, cache_creation: { ephemeral_5m_input_tokens: w, ephemeral_1h_input_tokens: 0 }, cache_read_input_tokens: read, output_tokens: output } } });
  return write("claude.jsonl", [answer(REQUESTS[0], 0), answer(REQUESTS[1], 1),
    JSON.stringify({ type: "system", subtype: "compact_boundary", timestamp: iso(COMPACTED), compactMetadata: {} }), answer(REQUESTS[2], 2)]);
}
function codex() {
  const record = ([at, input, w, read, output]) => JSON.stringify({ timestamp: iso(at), type: "token_usage_record", payload: { model: "gpt-test-1",
    usage: { input_tokens: input + w + read, cached_input_tokens: read, cache_write_input_tokens: w, output_tokens: output, reasoning_output_tokens: 0, total_tokens: input + w + read + output } } });
  return write("rollout-shape.jsonl", [record(REQUESTS[0]), record(REQUESTS[1]), JSON.stringify({ timestamp: iso(COMPACTED), type: "compacted", payload: { message: "" } }), record(REQUESTS[2])]);
}
function omp() {
  const head = JSON.stringify({ type: "session", version: 3, id: "s", timestamp: iso(T0), cwd: "/w" });
  const reply = ([at, input, w, read, output], i) => JSON.stringify({ type: "message", id: "a" + i, parentId: i ? "a" + (i - 1) : null, timestamp: iso(at),
    message: { role: "assistant", content: [], provider: "x", model: "m-1", usage: { input, output, cacheRead: read, cacheWrite: w, totalTokens: input + w + read + output }, stopReason: "stop", timestamp: at } });
  return write("omp.jsonl", [head, reply(REQUESTS[0], 0), reply(REQUESTS[1], 1),
    JSON.stringify({ type: "compaction", id: "c", parentId: "a1", timestamp: iso(COMPACTED), summary: "s", firstKeptEntryId: "a1", tokensBefore: 0 }), reply(REQUESTS[2], 2)]);
}
function opencode() {
  const db = join(base, "opencode.db");
  makeDb(db);
  const sum = (k) => REQUESTS.reduce((s, one) => s + one[k], 0);
  session(db, { id: "ses_s", directory: "/w", updated: NOW, tokens: [sum(1), sum(4), 0, sum(3), sum(2)] });
  const reply = (seq, [at, input, w, read, output]) => message(db, "ses_s", seq, "assistant",
    { agent: "build", model: { id: "m-1", providerID: "x" }, content: [], tokens: tokens(input, output, 0, read, w), time: { created: at, completed: at + 1 } });
  reply(1, REQUESTS[0]);
  reply(2, REQUESTS[1]);
  message(db, "ses_s", 3, "compaction", { status: "completed", reason: "auto", time: { created: COMPACTED } });
  reply(4, REQUESTS[2]);
  return [db, "ses_s"];
}

function summarize(kind, file, id = "") {
  const r = spawnSync("node", ["-e", SUMMARY_SCRIPTS[kind], file, JSON.stringify(SUMMARY_RULES), "", String(NOW), id], { encoding: "utf8" });
  assert.equal(r.status, 0, kind + ": " + r.stderr);
  const taken = takeSummary(JSON.parse(r.stdout.trim()));
  assert.ok(taken, kind + ": the mod takes the answer");
  return taken;
}

const answers = { claude: summarize("claude", claude()), codex: summarize("codex", codex()), omp: summarize("omp", omp()), opencode: summarize("opencode", ...opencode()) };
// What the record's requests make, worked out from REQUESTS by hand: a bar a request, its write
// and output with its time; the third comes right after the compaction.
const at = REQUESTS.map((one) => one[0]);
const item = (i) => {
  const [time, input, w, read, output] = REQUESTS[i];
  return { n: i + 1, at: time, after: i === 2, cold: false, input, write: w, read, output, tokens: input + w + read + output, cost: null };
};
const expected = {
  requests: 3, per: 1, first: T0, last: T0 + 120000, compacted: 1,
  bars: [0, 1, 2].map((i) => ({ write: [REQUESTS[i][2], at[i], i === 2], output: [REQUESTS[i][4], at[i], i === 2] })),
  spans: at.map((time) => [time, time, 1]),
  writes: [item(1), item(0)],
  outputs: [item(1), item(0), item(2)],
  known: { input: true, write: true, read: true, output: true },
};
const minutes = Array.from({ length: 60 }, () => 0);
for (const i of [0, 1, 2]) minutes[Math.floor((NOW - at[i]) / 60000)] += item(i).tokens;
for (const [kind, s] of Object.entries(answers)) {
  for (const [key, value] of Object.entries(expected)) assert.deepEqual(s[key], value, kind + ": " + key);
  assert.deepEqual(s.recent.minutes, minutes, kind + ": the minutes, in tokens");
  assert.equal(s.unit, "tokens", kind);
  assert.deepEqual(Object.keys(s).sort(), Object.keys(answers.claude).sort(), kind + ": the same fields");
}

console.log("ok");
