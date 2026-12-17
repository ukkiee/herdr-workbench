// bun opencode-summary.test.mjs: the Agent popup's This session for an OpenCode session. The script
// runs in node on a database made with the real sqlite3 in a temporary folder (the tables and
// columns of OpenCode 2.5.1's, made-up values), and the mod takes its answer as it takes the
// others. The Agent Section's context (opencode-session.js) is compared with the summary's on the
// same database.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { makeDb, session, message, part, tokens, tool } from "../../../../tools/opencode-db.mjs";
import { OPENCODE_SCRIPT } from "./opencode-summary.js";
import { SUMMARY_RULES, takeSummary, readSummary } from "./session-helper.js";
import { sessionSql, QUERY_SCRIPT, takeRow } from "./opencode-session.js";

const base = realpathSync(tempDir("opencode-summary-"));
const db = join(base, "opencode.db");
const T0 = 1797400000000;
function summarize(id, stamp = "", now = "") {
  const r = spawnSync("node", ["-e", OPENCODE_SCRIPT, db, JSON.stringify(SUMMARY_RULES), stamp, String(now), id], { encoding: "utf8" });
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
assert.deepEqual([s.requests, s.unit, s.priced, s.bars, s.marks], [3, "tokens", false, [1325, 35, 360], [false, false, true]]);
assert.deepEqual(s.totals, { input: 194, write5m: 200, write1h: 0, read: 1300, output: 41, tokens: 1735, cost: null });
assert.deepEqual(s.main, { tokens: 1720, cost: null });
assert.deepEqual(s.sub, { files: 2, requests: 1, tokens: 15, cost: null });
assert.deepEqual(s.top.map((one) => [one.n, one.tokens, one.after, one.input, one.write, one.read, one.output]),
  [[1, 1325, false, 100, 200, 1000, 25], [3, 360, true, 50, 0, 300, 10], [2, 35, false, 30, 0, 0, 5]]);
// A tool's result goes with the request after the response that called it.
assert.deepEqual(s.tools.map((one) => [one.name, one.chars, one.n]), [["read", 1200, 4], ["bash", 500, 2]]);
assert.deepEqual([s.compacted, s.compactions.map((one) => [one.n, one.trigger])], [1, [[2, "auto"]]]);
assert.deepEqual([s.context, s.model, s.window], [360, "claude-opus-5-5", null]);
assert.equal(s.recent.minutes.reduce((a, b) => a + b, 0), 1720, "every request within the hour");
// Unchanged: the stamp alone; a sub-agent's session changing changes it.
assert.deepEqual(summarize("ses_a", s.stamp), { ok: true, same: true, stamp: s.stamp });
session(db, { id: "ses_g", directory: "/w", parent: "ses_c", updated: T0 + 54000, tokens: [6, 0, 0, 0, 0] });
assert.equal(summarize("ses_a", s.stamp).totals.tokens, 1737);
// A session that isn't there, and no database: missing.
assert.deepEqual(summarize("ses_none"), { ok: true, missing: true });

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
