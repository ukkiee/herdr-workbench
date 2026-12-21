// bun summary-shape.test.mjs: the four session helpers answer the parts summary-shape.js makes in
// one shape. Each runs in node on a record of its own agent's format holding the same requests and
// a compaction (made-up values, no list price), and the mod takes each answer; the chart's bars,
// the lists, the minutes and the kinds recorded are the same. Two sets of requests: three, a bar
// each; and enough for three a bar, where a bar's first request, its largest write and its largest
// output are three requests and only the write came right after the compaction.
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
// The lines of a record: each request's, with the compaction's before request cut.
const around = (requests, cut, one, compaction) => [...requests.slice(0, cut).map(one), compaction, ...requests.slice(cut).map((r, i) => one(r, cut + i))];

function claude(tag, requests, cut, compacted) {
  const answer = ([at, input, w, read, output], i) => JSON.stringify({ type: "assistant", timestamp: iso(at), requestId: "r" + i, promptCacheRequested: "5m",
    message: { id: "m" + i, model: "claude-unknown-1", content: [{ type: "text", text: "ok" }],
      usage: { input_tokens: input, cache_creation_input_tokens: w, cache_creation: { ephemeral_5m_input_tokens: w, ephemeral_1h_input_tokens: 0 }, cache_read_input_tokens: read, output_tokens: output } } });
  return write(tag + "claude.jsonl", around(requests, cut, answer, JSON.stringify({ type: "system", subtype: "compact_boundary", timestamp: iso(compacted), compactMetadata: {} })));
}
function codex(tag, requests, cut, compacted) {
  const record = ([at, input, w, read, output]) => JSON.stringify({ timestamp: iso(at), type: "token_usage_record", payload: { model: "gpt-test-1",
    usage: { input_tokens: input + w + read, cached_input_tokens: read, cache_write_input_tokens: w, output_tokens: output, reasoning_output_tokens: 0, total_tokens: input + w + read + output } } });
  return write(tag + "rollout-shape.jsonl", around(requests, cut, record, JSON.stringify({ timestamp: iso(compacted), type: "compacted", payload: { message: "" } })));
}
function omp(tag, requests, cut, compacted) {
  const head = JSON.stringify({ type: "session", version: 3, id: "s", timestamp: iso(T0), cwd: "/w" });
  const reply = ([at, input, w, read, output], i) => JSON.stringify({ type: "message", id: "a" + i, parentId: i ? "a" + (i - 1) : null, timestamp: iso(at),
    message: { role: "assistant", content: [], provider: "x", model: "m-1", usage: { input, output, cacheRead: read, cacheWrite: w, totalTokens: input + w + read + output }, stopReason: "stop", timestamp: at } });
  return write(tag + "omp.jsonl", [head, ...around(requests, cut, reply,
    JSON.stringify({ type: "compaction", id: "c", parentId: "a" + (cut - 1), timestamp: iso(compacted), summary: "s", firstKeptEntryId: "a" + (cut - 1), tokensBefore: 0 }))]);
}
function opencode(tag, requests, cut, compacted) {
  const db = join(base, tag + "opencode.db");
  makeDb(db);
  const sum = (k) => requests.reduce((s, one) => s + one[k], 0);
  session(db, { id: "ses_s", directory: "/w", updated: NOW, tokens: [sum(1), sum(4), 0, sum(3), sum(2)] });
  const reply = (seq, [at, input, w, read, output]) => message(db, "ses_s", seq, "assistant",
    { agent: "build", model: { id: "m-1", providerID: "x" }, content: [], tokens: tokens(input, output, 0, read, w), time: { created: at, completed: at + 1 } });
  requests.forEach((one, i) => {
    if (i === cut) message(db, "ses_s", 1000, "compaction", { status: "completed", reason: "auto", time: { created: compacted } });
    reply(i < cut ? i + 1 : 1001 + i, one);
  });
  return [db, "ses_s"];
}

function summarize(kind, file, id = "") {
  const r = spawnSync("node", ["-e", SUMMARY_SCRIPTS[kind], file, JSON.stringify(SUMMARY_RULES), "", String(NOW), id], { encoding: "utf8" });
  assert.equal(r.status, 0, kind + ": " + r.stderr);
  const taken = takeSummary(JSON.parse(r.stdout.trim()));
  assert.ok(taken, kind + ": the mod takes the answer");
  return taken;
}

const answersOf = (tag, requests, cut, compacted) => ({
  claude: summarize("claude", claude(tag, requests, cut, compacted)), codex: summarize("codex", codex(tag, requests, cut, compacted)),
  omp: summarize("omp", omp(tag, requests, cut, compacted)), opencode: summarize("opencode", ...opencode(tag, requests, cut, compacted)),
});
const answers = answersOf("", REQUESTS, 2, COMPACTED);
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

// Three requests a bar: in the first bar the first request is small, the second writes the most and
// came right after the compaction, the third outputs the most. Each row keeps its own largest
// request, with that request's time and mark, not the bar's first.
{
  const many = Array.from({ length: 121 }, (_, i) => [T0 + i * 1000, 1, 10, 0, 5]);
  many[1] = [T0 + 1000, 1, 500, 0, 5];
  many[2] = [T0 + 2000, 1, 10, 0, 700];
  const shaped = answersOf("many-", many, 1, T0 + 500);
  for (const [kind, s] of Object.entries(shaped)) {
    assert.equal(s.per, 3, kind);
    assert.deepEqual(s.bars[0].write, [500, T0 + 1000, true], kind + ": the bar's largest write, its time, after the compaction");
    assert.deepEqual(s.bars[0].output, [700, T0 + 2000, false], kind + ": the bar's largest output, its time, not marked");
    assert.deepEqual(s.spans[0], [T0, T0 + 2000, 3], kind + ": the bar spans its three requests");
    assert.deepEqual(s.bars, shaped.claude.bars, kind + ": the same bars as Claude Code's");
  }
}

console.log("ok");
