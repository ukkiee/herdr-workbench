// bun opencode-summary.test.mjs: the Agent popup's This session for an OpenCode session. The script
// runs in node on a database made with the real sqlite3 in a temporary folder (the tables and
// columns of OpenCode 2.5.1's, made-up values), and the mod takes its answer as it takes the
// others. The Agent Section's context (opencode-session.js) is compared with the summary's on the
// same database.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { makeDb, session, message, part, tokens, tool, sql } from "../../../../tools/opencode-db.mjs";
import { OPENCODE_SCRIPT } from "./opencode-summary.js";
import { SUMMARY_RULES, takeSummary, readSummary } from "./session-helper.js";
import { sessionSql, QUERY_SCRIPT, takeRow } from "./opencode-session.js";

const base = realpathSync(tempDir("opencode-summary-"));
let db = join(base, "opencode.db");
const T0 = 1797400000000;
const run = (id, stamp, now) => spawnSync("node", ["-e", OPENCODE_SCRIPT, db, JSON.stringify(SUMMARY_RULES), stamp, String(now), id], { encoding: "utf8" });
function summarize(id, stamp = "", now = "") {
  const r = run(id, stamp, now);
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim());
}
const OPUS = { id: "claude-opus-5-5", providerID: "anthropic", variant: "high" };
const assistant = (at, t, content = []) => ({ agent: "build", model: OPUS, content, ...(t ? { tokens: t } : {}), time: { created: at, completed: at + 1000 } });

// ses_a's model calls, in order:
//   1  seq 2: 100 in, 20 out, 5 reasoning, 1,000 read, 200 written: 1,325; it called bash (500 characters)
//   2  seq 3: the compaction's own call: 30 in, 5 out: 35
//   3  seq 4: 50 in, 10 out, 300 read: 360, the first after the compaction; its read result
//      (1,200 characters) is in session_part
//      seq 5: a failed response with no tokens: no request
// Its sub-agent ses_c (one response) and ses_c's ses_g. The totals are the sessions' columns:
// ses_a 180 in, 35 out, 5 reasoning, 1,300 read, 200 written; ses_c 10 in, 1 out; ses_g 4 in.
makeDb(db);
session(db, { id: "ses_a", directory: "/w", updated: T0 + 50000, tokens: [180, 35, 5, 1300, 200] });
session(db, { id: "ses_c", directory: "/w", parent: "ses_a", updated: T0 + 52000, tokens: [10, 1, 0, 0, 0] });
session(db, { id: "ses_g", directory: "/w", parent: "ses_c", updated: T0 + 53000, tokens: [4, 0, 0, 0, 0] });
message(db, "ses_a", 1, "user", { text: "go", time: { created: T0 } });
message(db, "ses_a", 2, "assistant", assistant(T0 + 10000, tokens(100, 20, 5, 1000, 200), [tool("bash", "x".repeat(500), T0 + 11000)]));
message(db, "ses_a", 3, "compaction", { status: "completed", reason: "auto", summary: "s", model: OPUS, tokens: tokens(30, 5, 0, 0, 0), time: { created: T0 + 20000 } });
const four = message(db, "ses_a", 4, "assistant", assistant(T0 + 30000, tokens(50, 10, 0, 300, 0)));
part(db, "ses_a", four, 0, "tool", tool("read", "y".repeat(1200), T0 + 31000));
message(db, "ses_a", 5, "assistant", { ...assistant(T0 + 40000, null), error: { type: "x" } });
message(db, "ses_c", 1, "assistant", assistant(T0 + 15000, tokens(10, 1, 0, 0, 0)));

const s = summarize("ses_a", "", T0 + 60000);
const taken = takeSummary(s);
assert.ok(taken, "takeSummary takes the answer");
assert.deepEqual([s.requests, s.unit, s.bars.map((one) => [one.write[0], one.output[0], one.output[2]])], [3, "tokens", [[200, 25, false], [0, 5, false], [0, 10, true]]]);
assert.deepEqual(s.totals, { input: 194, write5m: 200, write1h: 0, read: 1300, output: 41, tokens: 1735, cost: null });
assert.deepEqual(s.main, { tokens: 1720, cost: null });
assert.deepEqual(s.sub, { files: 2, requests: 1, tokens: 15, cost: null });
assert.deepEqual(s.writes.map((one) => [one.n, one.tokens, one.after, one.input, one.write, one.read, one.output]), [[1, 1325, false, 100, 200, 1000, 25]]);
assert.deepEqual(s.outputs.map((one) => [one.n, one.output, one.after]), [[1, 25, false], [3, 10, true], [2, 5, false]]);
assert.deepEqual(s.known, { input: true, write: true, read: true, output: true });
assert.deepEqual([s.compacted, s.compactions.map((one) => [one.n, one.trigger])], [1, [[2, "auto"]]]);
assert.deepEqual([s.context, s.model, s.window], [360, "claude-opus-5-5", null]);
assert.equal(s.recent.minutes.reduce((a, b) => a + b, 0), 1720, "every request within the hour");
// Unchanged: the stamp alone; a sub-agent's session changing changes it.
assert.deepEqual(summarize("ses_a", s.stamp), { ok: true, same: true, stamp: s.stamp });
session(db, { id: "ses_g", directory: "/w", parent: "ses_c", updated: T0 + 54000, tokens: [6, 0, 0, 0, 0] });
assert.equal(summarize("ses_a", s.stamp).totals.tokens, 1737);
// The stamp changes with what OpenCode writes without touching the sessions' times: usage
// recorded (projector.ts applyUsage), a message updated (a compaction ending), a tool part updated.
{
  let stamp = summarize("ses_a").stamp;
  sql(db, "UPDATE session_v2 SET tokens_input = tokens_input + 1 WHERE id = 'ses_a';");
  // 181 own + 10 (ses_c) + 6 (ses_g, changed above).
  assert.equal(summarize("ses_a", stamp).totals.input, 197);
  stamp = summarize("ses_a").stamp;
  sql(db, "UPDATE session_message SET time_updated = 5 WHERE id = 'ses_a-3';");
  assert.equal(summarize("ses_a", stamp).same, undefined);
  stamp = summarize("ses_a").stamp;
  sql(db, `UPDATE session_part SET time_updated = 5, data = json_set(data, '$.state.content[0].text', '${"z".repeat(1300)}') WHERE message_id = '${four}';`);
  assert.equal(summarize("ses_a", stamp).same, undefined);
  sql(db, "UPDATE session_v2 SET tokens_input = tokens_input - 1 WHERE id = 'ses_a';");
}
// A session that isn't there, and no database: missing.
assert.deepEqual(summarize("ses_none"), { ok: true, missing: true });

// A fork: OpenCode copies the parent's settled messages into it with their usage and starts its
// token columns at 0 (projector.ts projectFork). The copies stand for the context, not as the
// fork's requests. ses_f copies ses_a up to seq 4, then makes one request of its own:
// 70 in, 10 out, 400 read: 480.
session(db, { id: "ses_f", directory: "/w", created: T0 + 70000, updated: T0 + 80000, tokens: [70, 10, 0, 400, 0], fork: { from: "ses_a", boundary: { type: "before", messageID: "ses_a-5" } } });
for (const seq of [1, 2, 3, 4]) sql(db, `INSERT INTO session_message SELECT 'fk_' || seq, 'ses_f', type, seq, time_created, time_updated, data FROM session_message WHERE id = 'ses_a-${seq}';`);
// A part of a copy is the parent's too.
part(db, "ses_f", "fk_4", 0, "tool", tool("read", "y".repeat(1200), T0 + 31000));
{
  const fresh = summarize("ses_f", "", T0 + 90000);
  assert.deepEqual([fresh.requests, fresh.bars, fresh.outputs.length, fresh.compacted, fresh.context, fresh.totals.tokens], [0, [], 0, 0, 360, 480]);
  message(db, "ses_f", 6, "assistant", assistant(T0 + 75000, tokens(70, 10, 0, 400, 0), [tool("edit", "e".repeat(100), T0 + 76000)]), { created: T0 + 75000 });
  const f = summarize("ses_f", "", T0 + 90000);
  assert.deepEqual([f.requests, f.bars.map((one) => one.output[0]), f.outputs.map((one) => [one.n, one.tokens]), f.main.tokens, f.compacted, f.context],
    [1, [10], [[1, 480]], 480, 0, 480]);
  assert.equal(f.recent.minutes.reduce((a, b) => a + b, 0), 480);
}

// A revert staged before a finished compaction: the record still holds the compaction and the
// requests after it, so they are drawn and the compaction is counted and marked; the context is
// the last response before the revert's message. ses_r: seq 1 (100 in), seq 2 (200 in), seq 3 the
// compaction's call (30 in), seq 4 (40 in); the revert back to seq 2.
session(db, { id: "ses_r", directory: "/w", updated: T0, tokens: [370, 0, 0, 0, 0], revert: { messageID: "ses_r-2" } });
message(db, "ses_r", 1, "assistant", assistant(T0 + 1000, tokens(100, 0, 0, 0, 0)));
message(db, "ses_r", 2, "assistant", assistant(T0 + 2000, tokens(200, 0, 0, 0, 0)));
message(db, "ses_r", 3, "compaction", { status: "completed", reason: "auto", model: OPUS, tokens: tokens(30, 0, 0, 0, 0), time: { created: T0 + 3000 } });
message(db, "ses_r", 4, "assistant", assistant(T0 + 4000, tokens(40, 0, 0, 0, 0)));
{
  const r = summarize("ses_r", "", T0 + 10000);
  assert.deepEqual([r.requests, r.spans.map((one) => one[0]), r.bars.map((one) => one.output[2]), r.compacted, r.compactions.map((one) => one.n), r.context],
    [4, [T0 + 1000, T0 + 2000, T0 + 3000, T0 + 4000], [false, false, false, true], 1, [3], 100]);
  const q = spawnSync("/bin/sh", ["-c", QUERY_SCRIPT, "sh", db, sessionSql({ id: "ses_r" })], { encoding: "utf8" });
  assert.equal(takeRow(JSON.parse(q.stdout.split("\n")[1])).context, r.context);
}

// Sub-agents' requests by the parent's rule: a response or a compaction with tokens. ses_p's
// ses_q made only a compaction's call (5 in); ses_q2 a response with all-zero tokens: 1 request.
session(db, { id: "ses_p", directory: "/w", updated: T0, tokens: [1, 0, 0, 0, 0] });
session(db, { id: "ses_q", directory: "/w", parent: "ses_p", updated: T0, tokens: [5, 0, 0, 0, 0] });
session(db, { id: "ses_q2", directory: "/w", parent: "ses_p", updated: T0, tokens: [0, 0, 0, 0, 0] });
message(db, "ses_q", 1, "compaction", { status: "completed", reason: "auto", tokens: tokens(5, 0, 0, 0, 0), time: { created: T0 } });
message(db, "ses_q2", 1, "assistant", assistant(T0, tokens(0, 0, 0, 0, 0)));
assert.deepEqual(summarize("ses_p").sub, { files: 2, requests: 1, tokens: 5, cost: null });

// Recorded kinds: known from the session's counted requests alone, knownAll with sub-agents'
// counted requests too. A sub-agent's explicit 0 cache read is recorded; one left out is not. A
// response with all-zero tokens isn't a request, so its cache fields record nothing.
session(db, { id: "ses_k0", directory: "/w", updated: T0, tokens: [0, 0, 0, 0, 0] });
session(db, { id: "ses_k0s", directory: "/w", parent: "ses_k0", updated: T0, tokens: [10, 25, 0, 0, 0] });
message(db, "ses_k0", 1, "assistant", assistant(T0, tokens(0, 0, 0, 0, 0)));
message(db, "ses_k0s", 1, "assistant", assistant(T0, tokens(10, 25, 0, 0, 0)));
session(db, { id: "ses_k1", directory: "/w", updated: T0, tokens: [0, 0, 0, 0, 0] });
session(db, { id: "ses_k1s", directory: "/w", parent: "ses_k1", updated: T0, tokens: [10, 25, 0, 0, 0] });
message(db, "ses_k1s", 1, "assistant", assistant(T0, { input: 10, output: 25 }));
{
  const none = { input: false, write: false, read: false, output: false };
  const zero = takeSummary(summarize("ses_k0"));
  assert.deepEqual([zero.known, zero.knownAll], [none, { input: true, write: true, read: true, output: true }]);
  const left = takeSummary(summarize("ses_k1"));
  assert.deepEqual([left.known, left.knownAll], [none, { input: true, write: false, read: false, output: true }]);
}

// A database whose folder can't be searched fails the run instead of telling "missing".
{
  const shut = join(base, "shut");
  mkdirSync(shut);
  const kept = db;
  db = join(shut, "opencode.db");
  makeDb(db);
  chmodSync(shut, 0o000);
  try {
    const r = run("ses_a", "", "");
    assert.equal(r.status, 1, r.stdout);
  } finally {
    chmodSync(shut, 0o755);
    db = kept;
  }
}

// The Agent Section reads the same context from the same database.
const q = spawnSync("/bin/sh", ["-c", QUERY_SCRIPT, "sh", db, sessionSql({ id: "ses_a" })], { encoding: "utf8" });
const row = takeRow(JSON.parse(q.stdout.split("\n")[1]));
assert.deepEqual([row.context, row.contextModel], [s.context, s.model]);

// readSummary hands the session's id to the script, which runs as the mod runs it.
const exec = async (command, args, options) => {
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
const kept = await readSummary({ exec, now: () => T0 + 60000 }, { path: db, on: null, address: "t1", kind: "opencode", id: "ses_c" }, null);
assert.deepEqual([kept.fail, kept.summary.requests, kept.summary.sub.files, kept.summary.totals.tokens], [null, 1, 1, 17]);
console.log("ok");
