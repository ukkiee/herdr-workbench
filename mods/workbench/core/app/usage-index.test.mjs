// bun usage-index.test.mjs: the usage index behind the Agent popup's Today and Accounts tabs.
// INDEX_SCRIPT runs in node on account folders made under a temporary folder, with the keys and
// number shapes of Claude Code's records and Codex's rollouts and made-up values; the account
// folders come from agent-accounts.js readAccounts as the mod finds them. readUsage runs it
// through sh as the mod does, with a real exec and with stand-ins for node missing, a failure,
// a run past its time and a busy computer.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import zlib from "node:zlib";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { readAccounts } from "./agent-accounts.js";
import { modelName } from "../domain/claude-models.js";
import { INDEX_SCRIPT, INDEX_RULES, TODAY_ROWS, MODEL_ROWS, MODEL_IDS, MODEL_MAX, ACCOUNT_ROWS, readUsage, usageDue, takeUsage, accountLimits, USAGE_MS, BEHIND_MS, BUSY_MS } from "./usage-index.js";

const base = realpathSync(tempDir("usage-index-"));
const home = join(base, "home");
const DAY = 86400000;
const NOW = Date.parse("2026-12-01T12:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();
// Days are local days: the helper runs with TZ=UTC here, so they are the UTC dates.
const env = { ...process.env, TZ: "UTC" };
const execReal = async (command, args, options) => {
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout, env });
  if (r.error) throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};

// Two Claude accounts sharing one projects/ through a link, two Codex accounts sharing one
// sessions/ the same way, each Codex one signed in to its own account.
const claudeA = join(home, ".claude"), claudeB = join(home, ".claude-2");
const codexA = join(home, ".codex"), codexB = join(home, ".codex-2");
const projects = join(claudeA, "projects", "-work-app"), other = join(claudeA, "projects", "-work-site");
for (const dir of [projects, other, join(claudeA, "sessions"), join(claudeA, "session-env"), join(claudeB, "sessions"), join(claudeB, "session-env"), join(codexA, "sessions", "2026", "12", "01"), join(codexA, "sessions", "2026", "05", "04"), codexB]) mkdirSync(dir, { recursive: true });
symlinkSync(join(claudeA, "projects"), join(claudeB, "projects"));
symlinkSync(join(codexA, "sessions"), join(codexB, "sessions"));
writeFileSync(join(codexA, "auth.json"), JSON.stringify({ tokens: { account_id: "acct-one", access_token: "x" } }));
writeFileSync(join(codexB, "auth.json"), JSON.stringify({ tokens: { account_id: "acct-two", access_token: "x" } }));

const read = await readAccounts({ exec: execReal }, home, null);
assert.equal(read.ok, true);
const accounts = read.accounts;
assert.deepEqual(accounts.map((one) => [one.kind, one.path]), [["claude", claudeA], ["claude", claudeB], ["codex", codexA], ["codex", codexB]]);
const folders = JSON.stringify(accounts.map(({ kind, path, sessions, projects }) => ({ kind, path, sessions, projects })));

// One response line of a Claude Code record.
function answer({ session, id, request, at, model = "claude-opus-5-5", input = 1000, output = 1000, cwd = "/work/app" }) {
  return JSON.stringify({ type: "assistant", sessionId: session, cwd, timestamp: iso(at), requestId: request,
    message: { id, model, content: [{ type: "text", text: "ok" }], usage: { input_tokens: input, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: output } } });
}
// One token_count line of a Codex rollout: the session's running totals.
const counted = (at, total, limits = null) => JSON.stringify({ timestamp: iso(at), type: "event_msg",
  payload: { type: "token_count", info: { total_token_usage: { input_tokens: total - 10, cached_input_tokens: 0, output_tokens: 10, reasoning_output_tokens: 0, total_tokens: total } }, rate_limits: limits } });
const meta = (id, at, account) => JSON.stringify({ timestamp: iso(at), type: "session_meta", payload: { id, timestamp: iso(at), cwd: "/work/tool", source: "cli", ...(account ? { creator_account_id: account } : {}) } });
const lines = (path, list) => { writeFileSync(path, list.join("\n") + "\n"); return path; };
const LIMITS = { primary: { used_percent: 24, window_minutes: 10080, resets_at: 1765000000 }, secondary: null, plan_type: "prolite" };

// Opus 5.5 at $4 input and $20 output a million: 1,000 in and 1,000 out is $0.024.
const ONE = 0.024;
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, what + ": " + a + " != " + b);

// Session "a" (account .claude): three requests today, one written as two lines, one ten days ago
// and one forty days ago. Its sub-agent repeats request a1 and adds one. Session "b" (.claude-2)
// on a model with no list price. Session "c" in no account's session-env. Session "f", a fork of
// "a" in .claude, repeats a1 and a2 and adds one.
const T = NOW - 3600000;
const fileA = lines(join(projects, "a.jsonl"), [
  answer({ session: "a", id: "m1", request: "r1", at: T }),
  answer({ session: "a", id: "m1", request: "r1", at: T }),
  answer({ session: "a", id: "m2", request: "r2", at: T + 60000 }),
  answer({ session: "a", id: "m3", request: "r3", at: NOW - 10 * DAY }),
  answer({ session: "a", id: "m4", request: "r4", at: NOW - 40 * DAY }),
  answer({ session: "a", id: "s0", request: "r0", at: T, model: "<synthetic>" }),
]);
mkdirSync(join(projects, "a", "subagents"), { recursive: true });
lines(join(projects, "a", "subagents", "agent-1.jsonl"), [
  answer({ session: "a", id: "m1", request: "r1", at: T }),
  answer({ session: "a", id: "sa", request: "rsa", at: T + 1000, input: 500, output: 500 }),
]);
const fileB = lines(join(projects, "b.jsonl"), [answer({ session: "b", id: "mb", request: "rb", at: T, model: "claude-mystery-9", input: 3000, output: 0 })]);
const fileC = lines(join(other, "c.jsonl"), [answer({ session: "c", id: "mc", request: "rc", at: T, cwd: "/work/site", input: 2000, output: 2000 })]);
lines(join(projects, "f.jsonl"), [
  answer({ session: "f", id: "m1", request: "r1", at: T }),
  answer({ session: "f", id: "m2", request: "r2", at: T + 60000 }),
  answer({ session: "f", id: "mf", request: "rf", at: T + 120000 }),
]);
for (const [folder, session] of [[claudeA, "a"], [claudeB, "b"], [claudeA, "f"]]) mkdirSync(join(folder, "session-env", session), { recursive: true });
// Newest first: the fork, then the sub-agent, then a.
for (const [path, minutes] of [[fileA, 30], [join(projects, "a", "subagents", "agent-1.jsonl"), 20], [join(projects, "f.jsonl"), 10]]) utimesSync(path, (NOW - minutes * 60000) / 1000, (NOW - minutes * 60000) / 1000);

// Codex: rollout x of acct-one counts 100, the same 100 again, then 250; rollout y of no account
// 40; an old compressed rollout z of no account 70; rollout w of an account no folder is signed in
// to, 5.
const rolloutX = lines(join(codexA, "sessions", "2026", "12", "01", "rollout-2026-12-01T10-00-00-x.jsonl"), [meta("x", T, "acct-one"), counted(T, 100, LIMITS), counted(T + 1000, 100), counted(T + 2000, 250, LIMITS)]);
lines(join(codexA, "sessions", "2026", "12", "01", "rollout-2026-12-01T10-05-00-y.jsonl"), [meta("y", T, null), counted(T, 40)]);
lines(join(codexA, "sessions", "2026", "12", "01", "rollout-2026-12-01T10-06-00-w.jsonl"), [meta("w", T, "acct-gone"), counted(T, 5)]);
const zstd = typeof zlib.zstdCompressSync === "function";
if (zstd) writeFileSync(join(codexA, "sessions", "2026", "05", "04", "rollout-2026-05-04T10-00-00-z.jsonl.zst"), zlib.zstdCompressSync(Buffer.from([meta("z", NOW - 200 * DAY, null), counted(NOW - 200 * DAY, 70)].join("\n") + "\n")));

const indexFile = join(base, "app", "workbench", "usage-index.json");
function run({ budget = 60000, file = indexFile, now = NOW, preload = null, list = folders, rules = INDEX_RULES, tz = "UTC" } = {}) {
  const args = [...(preload ? ["-r", preload] : []), "-e", INDEX_SCRIPT, file, JSON.stringify(rules), list, String(budget), String(now)];
  const r = spawnSync("node", args, { encoding: "utf8", env: { ...env, TZ: tz } });
  assert.equal(r.status, 0, r.stderr);
  const value = JSON.parse(r.stdout.trim());
  return value.broken ? value : takeUsage(value);
}
const rowOf = (usage, test) => usage.accounts.find(test);
const byPath = (path) => (one) => one.path === path;
// A model's row (model null: the agent's tokens of no model named), and the tokens of a span over
// every model row.
const modelOf = (usage, kind, model) => usage.models.find((one) => one.kind === kind && one.model === model && !one.rest);
const allModels = (usage, span) => usage.models.reduce((sum, one) => sum + one[span], 0);
const OPUS = "claude-opus-5-5";

// The first index: every account folder a row, then the Codex account no folder holds, then the
// sessions of no account; a response counts once across lines, forks and sub-agents.
let u = run();
assert.ok(u, "the answer has the tabs' shape");
assert.equal(u.done, true);
assert.equal(u.today, "2026-12-01");
assert.equal(u.ends, Date.parse("2026-12-02T00:00:00.000Z"), "the end of node's local day, not this process's");
assert.equal(u.started, NOW);
assert.equal(u.began, new Date(NOW).toISOString().slice(0, 10), "the day it began on node's calendar, which runs in UTC here");
assert.ok(takeUsage({ ok: true, ...u }));
assert.equal(takeUsage({ ok: true, ...u, began: "12/01/2026" }), null, "a start day not of the helper's shape");
assert.equal(u.since, zstd ? "2026-05-15" : "2026-10-22");
// The account folders, each with its limits; a Codex account no folder holds is listed only with
// limits, and sessions of no account have none.
assert.deepEqual(u.accounts.map((one) => [one.kind, one.path, one.other]), [
  ["claude", claudeA, false], ["claude", claudeB, false], ["codex", codexA, false], ["codex", codexB, false],
]);
{
  // Opus today: a's sub-agent's own (half the size), the fork's a1, a2 and own, c's; a1 and a2 once
  // each, whatever the account.
  const opus = modelOf(u, "claude", OPUS);
  assert.equal(opus.today, 1000 + 2000 * 3 + 4000);
  assert.equal(opus.week, 11000);
  assert.equal(opus.month, 13000, "ten days ago is in 30 days, not in 7");
  assert.equal(opus.all, 15000, "forty days ago only in all");
  assert.deepEqual(modelOf(u, "claude", "claude-mystery-9").all, 3000, "a model with no list price counts its tokens");
  const cx = rowOf(u, byPath(codexA));
  assert.equal(cx.limits.raw.plan_type, "prolite");
  assert.equal(cx.limits.at, T + 2000, "the last limits");
  // No turn_context in these rollouts: x's growth, y's and w's are of no model named.
  const codex = modelOf(u, "codex", null);
  assert.deepEqual([codex.today, codex.all], [250 + 40 + 5, zstd ? 365 : 295], "running totals count what they grew; the compressed rollout is read");
  assert.equal(u.total[0], 7000 + 3000 + 4000 + 250 + 40 + 5);
  assert.equal(allModels(u, "today"), u.total[0], "the models sum to today's total");
  // The last 30 days, oldest first, today last: every session but those of a Claude folder off
  // the list; a day with nothing is zero.
  assert.equal(u.days.length, 30);
  assert.deepEqual(u.days[29], u.total);
  assert.equal(u.days[19][0], 2000, "ten days ago");
  assert.deepEqual(u.days[18], [0, 0, 0]);
  assert.equal(u.skipped, 0);
}
// Today's sessions and projects, most tokens first, then by dollars. A response copied into another
// record counts for the session its line names in the record read first, the newest: a1 and a2
// for the fork f, so a keeps only its sub-agent's own today.
assert.deepEqual(u.sessions.map((one) => [one.kind, one.project, one.tokens]), [
  ["claude", "/work/app", 6000], ["claude", "/work/site", 4000], ["claude", "/work/app", 3000], ["claude", "/work/app", 1000], ["codex", "/work/tool", 250], ["codex", "/work/tool", 40],
]);
assert.equal(TODAY_ROWS, 6);
assert.equal(u.moreSessions, 1);
assert.deepEqual(u.projects.map((one) => [one.project, one.sessions, one.tokens]), [["/work/app", 3, 10000], ["/work/site", 1, 4000], ["/work/tool", 3, 295]]);
assert.equal(u.sessions[0].start, T);
assert.equal(u.sessions[0].account, claudeA);
assert.equal(u.sessions[1].account, null);

const indexOf = () => JSON.parse(readFileSync(indexFile, "utf8"));
const placeOf = (path) => indexOf().files[path];

// Growing: a new response appended to a is the only thing read and counted again.
const m5 = answer({ session: "a", id: "m5", request: "r5", at: T + 300000 }) + "\n";
appendFileSync(fileA, m5);
assert.ok(placeOf(fileA)[2] < statSync(fileA).size);
u = run();
assert.equal(u.progress.read, Buffer.byteLength(m5), "only the new line is read");
assert.equal(modelOf(u, "claude", OPUS).today, 13000);
assert.equal(placeOf(fileA)[2], statSync(fileA).size, "read to its end");

// A line still being written (no line break yet) waits for the next run.
appendFileSync(fileA, answer({ session: "a", id: "m6", request: "r6", at: T + 400000 }));
u = run();
assert.equal(modelOf(u, "claude", OPUS).today, 13000);
appendFileSync(fileA, "\n");
u = run();
assert.equal(modelOf(u, "claude", OPUS).today, 15000);

// Deleted records: b's record and session-env go, its sums and its account stay, even when another
// account folder now holds a session-env of that id.
rmSync(fileB);
rmSync(join(claudeB, "session-env", "b"), { recursive: true });
mkdirSync(join(claudeA, "session-env", "b"), { recursive: true });
u = run();
assert.equal(modelOf(u, "claude", "claude-mystery-9").today, 3000);
assert.equal(u.sessions.find((one) => one.tokens === 3000 && one.kind === "claude").account, claudeB);
assert.equal(placeOf(fileB), undefined);

// A Claude account folder left out of the list keeps its own row after the folders, with the
// folder it was, apart from the Codex account no folder holds.
{
  const without = JSON.stringify(JSON.parse(folders).filter((one) => one.path !== claudeB));
  const left = run({ list: without });
  assert.deepEqual(left.accounts.map((one) => [one.kind, one.path, one.other]), [
    ["claude", claudeA, false], ["codex", codexA, false], ["codex", codexB, false], ["claude", claudeB, true],
  ]);
  assert.equal(modelOf(left, "claude", "claude-mystery-9").today, 3000, "the models count a folder off the list");
  assert.equal(left.days[29][0], u.total[0] - 3000, "a Claude folder off the list counts in no day");
  // Nor in today's sum, sessions or projects: Today draws them with the chart.
  assert.deepEqual(left.total, left.days[29]);
  assert.equal(left.sessions.length + left.moreSessions, u.sessions.length + u.moreSessions - 1, "b left out");
  assert.equal(left.sessions.some((one) => one.account === claudeB), false);
  const app = (usage) => usage.projects.find((one) => one.project === "/work/app");
  assert.deepEqual([app(left).tokens, app(left).sessions], [app(u).tokens - 3000, app(u).sessions - 1]);
  u = run();
  assert.equal(rowOf(u, byPath(claudeB)).other, false, "listed again, a folder of the list");
}

// Renamed records: Claude Code moves c aside under the same inode and goes on writing it; the
// new name goes on from the old one's place, and only the new response counts.
const ino = statSync(fileC).ino, size = statSync(fileC).size;
const moved = join(other, "c.orphaned-20261201T120000-1.jsonl");
renameSync(fileC, moved);
const mc2 = answer({ session: "c", id: "mc2", request: "rc2", at: T + 1000, cwd: "/work/site" }) + "\n";
appendFileSync(moved, mc2);
const beforeRename = indexOf();
u = run();
assert.equal(u.progress.read, Buffer.byteLength(mc2), "the moved record goes on from its place");
assert.deepEqual(placeOf(moved).slice(0, 3), [ino, statSync(moved).size, statSync(moved).size]);
assert.equal(beforeRename.files[fileC][2], size);
assert.equal(modelOf(u, "claude", OPUS).today, 17000);
const superseded = join(other, "c.jsonl.superseded-20261201T130000");
renameSync(moved, superseded);
u = run();
assert.equal(u.progress.read, 0);
assert.equal(placeOf(superseded)[2], statSync(superseded).size);
assert.equal(modelOf(u, "claude", OPUS).today, 17000);

// An unassigned session whose account folder now holds its session-env alone takes that account.
mkdirSync(join(claudeA, "session-env", "c"), { recursive: true });
u = run();
assert.equal(u.sessions.find((one) => one.project === "/work/site").account, claudeA);

// A Codex rollout compressed under another inode adds nothing: its session's totals were counted.
if (zstd) {
  writeFileSync(rolloutX + ".zst", zlib.zstdCompressSync(readFileSync(rolloutX)));
  rmSync(rolloutX);
  u = run();
  assert.equal(modelOf(u, "codex", null).today, 295);
}

// A node without zstd skips compressed rollouts and says how many; a later node reads them.
const noZstd = join(base, "no-zstd.cjs");
writeFileSync(noZstd, "Object.defineProperty(require('zlib'), 'zstdDecompressSync', { value: undefined });\n");
if (zstd) {
  const fresh = join(base, "fresh", "usage-index.json");
  const partial = run({ file: fresh, preload: noZstd });
  assert.equal(partial.skipped, 2);
  assert.equal(modelOf(partial, "codex", null).today, 45, "x is compressed now");
  const whole = run({ file: fresh });
  assert.equal(whole.skipped, 0);
  assert.equal(modelOf(whole, "codex", null).today, 295);
}

// A first index split over runs: a record larger than one read, a budget of 1 ms. Each run reads
// at least one chunk and says how much is left, and the sums end as one run's.
const big = join(base, "big");
mkdirSync(join(big, ".claude", "projects", "-big"), { recursive: true });
mkdirSync(join(big, ".claude", "sessions"), { recursive: true });
const pad = "x".repeat(2000);
const bigLines = [];
for (let i = 0; i < 6000; i++) bigLines.push(answer({ session: "g", id: "g" + i, request: "q" + i, at: T, cwd: "/work/" + pad }));
lines(join(big, ".claude", "projects", "-big", "g.jsonl"), bigLines);
const bigAccounts = JSON.stringify([{ kind: "claude", path: join(big, ".claude"), sessions: null, projects: join(big, ".claude", "projects") }]);
function runBig(file, budget) {
  const r = spawnSync("node", ["-e", INDEX_SCRIPT, file, JSON.stringify(INDEX_RULES), bigAccounts, String(budget), String(NOW)], { encoding: "utf8", env });
  assert.equal(r.status, 0, r.stderr);
  return takeUsage(JSON.parse(r.stdout.trim()));
}
const once = runBig(join(big, "once.json"), 60000);
assert.equal(once.done, true);
const lefts = [];
let step;
do {
  step = runBig(join(big, "steps.json"), 1);
  lefts.push(step.progress.left);
} while (!step.done && lefts.length < 20);
assert.ok(lefts.length >= 3, "split over runs: " + lefts.length);
assert.ok(lefts.slice(0, -1).every((left, i) => left > 0 && (i === 0 || left < lefts[i - 1])), "less left each run: " + lefts);
assert.equal(step.progress.left, 0);
assert.deepEqual(step.total, once.total);
assert.equal(step.total[0], 6000 * 2000);
// v 1's index of the same records. v 1 kept the sums, places, keys and Codex running totals as
// this format does, without the tokens by model and without a rollout's model at its place.
function asV1(file) {
  const o = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(o.lent, undefined);
  const files = Object.fromEntries(Object.entries(o.files).map(([at, e]) => [at, e.slice(0, Math.min(e.length, 4))]));
  writeFileSync(file, JSON.stringify({ v: 1, started: o.started, files, keys: o.keys, codex: o.codex, sessions: o.sessions, limits: o.limits }));
}
// Each agent's tokens of a day by model add up to its sessions' tokens of that day, every day of
// the index: on a copy, run once with each day as today.
function balanced(file, options = {}) {
  const days = new Set(Object.values(JSON.parse(readFileSync(file, "utf8")).sessions).flatMap((s) => Object.keys(s.d)));
  const copy = file + ".check";
  for (const d of days) {
    writeFileSync(copy, readFileSync(file));
    const usage = run({ ...options, file: copy, budget: 1, now: Date.parse(d + "T12:00:00.000Z") });
    const saved = JSON.parse(readFileSync(copy, "utf8"));
    for (const kind of ["claude", "codex"]) {
      const want = Object.values(saved.sessions).filter((s) => s.k === kind).reduce((sum, s) => sum + (s.d[d] ? s.d[d][0] : 0), 0);
      const got = usage.models.filter((one) => one.kind === kind).reduce((sum, one) => sum + one.today, 0);
      assert.equal(got, want, kind + "'s models on " + d);
    }
  }
  rmSync(copy, { force: true });
}
// While v 1's files are lent their models over runs, the sums stay v 1's and the models add up to
// them, the part not read yet as Unknown model; once read whole none of it is.
{
  const file = join(big, "moving.json");
  writeFileSync(file, readFileSync(join(big, "once.json")));
  asV1(file);
  const totals = [], unknown = [];
  let moving;
  do {
    moving = runBig(file, 1);
    totals.push(moving.total[0]);
    unknown.push(modelOf(moving, "claude", null)?.today ?? 0);
    assert.equal(allModels(moving, "today"), 6000 * 2000, "the models' sum while lent");
    if (!moving.done) balanced(file, { list: bigAccounts });
  } while (!moving.done && totals.length < 20);
  assert.ok(totals.length >= 3, "lent over runs: " + totals.length);
  assert.ok(unknown[0] > 0 && unknown[0] < 6000 * 2000, "part lent after the first run: " + unknown);
  assert.ok(totals.every((n) => n === 6000 * 2000), "today's sum while lent: " + totals);
  assert.equal(modelOf(moving, "claude", null), undefined);
  assert.equal(modelOf(moving, "claude", OPUS).today, 6000 * 2000);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).lent, undefined, "the lent state dropped once done");
}

// Models: a Claude response counts for the model it names, the ids of one name (a date-stamped
// id and the plain one) in one row, the most used id first; a Codex token_count for the last
// turn_context before it in its rollout, or for no model named before the first.
const modelsHome = join(base, "models");
const mProjects = join(modelsHome, ".claude", "projects", "-m");
mkdirSync(mProjects, { recursive: true });
mkdirSync(join(modelsHome, ".codex", "sessions"), { recursive: true });
lines(join(mProjects, "m.jsonl"), [
  answer({ session: "m", id: "d1", request: "q1", at: T, model: "claude-opus-5-5-20261120" }),
  answer({ session: "m", id: "d2", request: "q2", at: T, model: "claude-sonnet-5-5", input: 500, output: 500 }),
  answer({ session: "m", id: "d3", request: "q3", at: NOW - 29 * DAY, model: OPUS, output: 0 }),
  answer({ session: "m", id: "d4", request: "q4", at: NOW - 30 * DAY, model: "claude-haiku-5-5", input: 100, output: 0 }),
]);
const turn = (at, model) => JSON.stringify({ timestamp: iso(at), type: "turn_context", payload: { cwd: "/work/tool", model } });
lines(join(modelsHome, ".codex", "sessions", "rollout-2026-12-01T10-00-00-m.jsonl"), [
  meta("m", T, null), counted(T, 100), turn(T, "gpt-a"), counted(T + 1000, 300), turn(T + 1500, "gpt-b"), counted(T + 2000, 1000),
]);
const modelsList = JSON.stringify([
  { kind: "claude", path: join(modelsHome, ".claude"), sessions: null, projects: join(modelsHome, ".claude", "projects") },
  { kind: "codex", path: join(modelsHome, ".codex"), sessions: join(modelsHome, ".codex", "sessions"), projects: null },
]);
{
  const m = run({ file: join(modelsHome, "index.json"), list: modelsList });
  const tokens = (kind, model) => { const one = modelOf(m, kind, model); return one && [one.today, one.week, one.month, one.all]; };
  assert.deepEqual(tokens("claude", "claude-opus-5-5-20261120"), [2000, 2000, 3000, 3000], "29 days ago is the first day of the 30");
  assert.deepEqual(modelOf(m, "claude", "claude-opus-5-5-20261120").ids, ["claude-opus-5-5-20261120", OPUS]);
  assert.deepEqual(tokens("claude", "claude-sonnet-5-5"), [1000, 1000, 1000, 1000]);
  assert.equal(tokens("claude", OPUS), undefined);
  assert.deepEqual(tokens("claude", "claude-haiku-5-5"), [0, 0, 0, 100], "30 days ago is before them");
  assert.deepEqual(tokens("codex", null), [100, 100, 100, 100], "before the first turn_context");
  assert.deepEqual(tokens("codex", "gpt-a"), [200, 200, 200, 200]);
  assert.deepEqual(tokens("codex", "gpt-b"), [700, 700, 700, 700]);
  assert.equal(tokens("claude", null), undefined);
  // At most so many names; an agent's others are summed in one row that says how many.
  assert.deepEqual([INDEX_RULES.models, INDEX_RULES.ids, INDEX_RULES.idMax, INDEX_RULES.accounts], [MODEL_ROWS, MODEL_IDS, MODEL_MAX, ACCOUNT_ROWS]);
  const few = run({ file: join(modelsHome, "few.json"), list: modelsList, rules: { ...INDEX_RULES, models: 3 } });
  assert.deepEqual(few.models.filter((one) => one.model !== null).map((one) => one.model), ["claude-opus-5-5-20261120", "claude-sonnet-5-5", "gpt-b"]);
  const rest = (kind) => few.models.find((one) => one.kind === kind && one.rest > 0);
  assert.deepEqual([rest("codex").rest, rest("codex").today, rest("codex").all], [1, 200, 200]);
  assert.deepEqual([rest("claude").rest, rest("claude").month, rest("claude").all], [1, 0, 100]);
  for (const span of ["today", "week", "month", "all"]) assert.equal(allModels(few, span), allModels(m, span), span + " kept whole");
}

// A Codex rollout read over several runs goes on with the model of the place it stopped at.
{
  const home2 = join(base, "resume");
  const dir = join(home2, ".codex", "sessions");
  mkdirSync(dir, { recursive: true });
  const fill = "x".repeat(2000);
  const step = (i) => JSON.stringify({ timestamp: iso(T + i), type: "event_msg", payload: { type: "token_count", info: { total_token_usage: { total_tokens: (i + 1) * 10 }, fill } } });
  const all = [meta("r", T, null), turn(T, "gpt-a")];
  for (let i = 0; i < 3000; i++) { if (i === 2500) all.push(turn(T + i, "gpt-b")); all.push(step(i)); }
  const rollout = lines(join(dir, "rollout-2026-12-01T10-00-00-r.jsonl"), all);
  const list = JSON.stringify([{ kind: "codex", path: join(home2, ".codex"), sessions: dir, projects: null }]);
  const file = join(home2, "index.json");
  const runs = [];
  let m;
  do { m = run({ file, list, budget: 1 }); runs.push(JSON.parse(readFileSync(file, "utf8")).files[rollout][2]); } while (!m.done && runs.length < 10);
  assert.ok(runs.length >= 2 && runs[0] < statSync(rollout).size, "read over runs: " + runs);
  assert.equal(modelOf(m, "codex", "gpt-a").all, 25000);
  assert.equal(modelOf(m, "codex", "gpt-b").all, 5000);
  assert.equal(modelOf(m, "codex", null), undefined, "no token after the first run lost its model");
}

// A place of its own for each case: a Claude folder and a Codex one.
function place(name) {
  const root = join(base, name);
  const claude = join(root, ".claude"), dir = join(claude, "projects", "-p"), codex = join(root, ".codex", "sessions");
  mkdirSync(dir, { recursive: true });
  mkdirSync(codex, { recursive: true });
  const list = JSON.stringify([
    { kind: "claude", path: claude, sessions: null, projects: join(claude, "projects") },
    { kind: "codex", path: join(root, ".codex"), sessions: codex, projects: null },
  ]);
  return { dir, codex, list, file: join(root, "index.json") };
}
const touch = (path, ms) => utimesSync(path, ms / 1000, ms / 1000);

// A Claude response whose usage is all zeros makes a day's sum of no tokens: that session isn't one
// used today, in the lists or their counts, and its folder isn't a project used today.
{
  const h = place("zero-tokens");
  touch(lines(join(h.dir, "Z.jsonl"), [answer({ session: "Z", id: "z1", request: "z1", at: T, input: 0, output: 0, cwd: "/work/zero" })]), T);
  touch(lines(join(h.dir, "U.jsonl"), [answer({ session: "U", id: "u1", request: "u1", at: T, cwd: "/work/used" })]), T);
  const m = run({ file: h.file, list: h.list });
  assert.deepEqual(m.sessions.map((one) => [one.project, one.tokens]), [["/work/used", 2000]]);
  assert.deepEqual([m.moreSessions, m.projects.map((one) => one.project), m.moreProjects], [0, ["/work/used"], 0]);
  assert.equal(m.total[0], 2000);
}

// From v 1: a forked record whose copy of a response v 1 counted is read under another session.
// v 1 counted the response for A (2,000) and the fork's own one (500) for B; the sums go on as v 1
// would, and the copy isn't counted again nor makes Unknown model.
{
  const h = place("fork");
  touch(lines(join(h.dir, "A.jsonl"), [answer({ session: "A", id: "r1", request: "r1", at: T })]), T);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  touch(lines(join(h.dir, "B.jsonl"), [answer({ session: "B", id: "r1", request: "r1", at: T }), answer({ session: "B", id: "r2", request: "r2", at: T + 1000, input: 250, output: 250 })]), T + 2000);
  const m = run({ file: h.file, list: h.list });
  assert.deepEqual(m.sessions.map((one) => one.tokens), [2000, 500]);
  assert.equal(m.total[0], 2500);
  near(m.total[1], ONE * 1.25, "today's dollars as v 1");
  assert.deepEqual([modelOf(m, "claude", OPUS).today, modelOf(m, "claude", OPUS).all], [2500, 2500]);
  assert.equal(modelOf(m, "claude", null), undefined, "no Unknown model");
  assert.equal(m.done, true);
  balanced(h.file, { list: h.list });
}

// From v 1: one of a session's two records of a day is deleted and the other gets a new response.
// The sums are v 1's 700 + 300 and the new 900; the deleted 700 is Unknown model.
{
  const h = place("deleted");
  const gone = lines(join(h.dir, "s.jsonl"), [answer({ session: "s", id: "a", request: "a", at: T, input: 350, output: 350 })]);
  mkdirSync(join(h.dir, "s", "subagents"), { recursive: true });
  const kept = lines(join(h.dir, "s", "subagents", "agent-1.jsonl"), [answer({ session: "s", id: "b", request: "b", at: T + 1000, input: 150, output: 150 })]);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  rmSync(gone);
  appendFileSync(kept, answer({ session: "s", id: "c", request: "c", at: T + 2000, input: 450, output: 450 }) + "\n");
  const m = run({ file: h.file, list: h.list });
  assert.equal(m.total[0], 1900);
  near(m.total[1], 950 * (4 + 20) / 1e6, "today's dollars");
  assert.equal(modelOf(m, "claude", OPUS).today, 1200);
  assert.equal(modelOf(m, "claude", null).today, 700);
  balanced(h.file, { list: h.list });
}

// From v 1: a folder taken off the list while moving and ticked again, and a compressed rollout a
// node with no zstd skips and a later one reads, count once.
{
  const h = place("unticked");
  lines(join(h.dir, "k.jsonl"), [answer({ session: "k", id: "k", request: "k", at: T })]);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  const off = run({ file: h.file, list: JSON.stringify([JSON.parse(h.list)[1]]) });
  assert.equal(modelOf(off, "claude", OPUS).all, 2000, "lent its model off the list too");
  const back = run({ file: h.file, list: h.list });
  assert.equal(back.total[0], 2000);
  assert.equal(allModels(back, "all"), 2000);
  balanced(h.file, { list: h.list });
}
if (zstd) {
  const h = place("zst");
  writeFileSync(join(h.codex, "rollout-2026-12-01T10-00-00-z.jsonl.zst"), zlib.zstdCompressSync(Buffer.from([meta("z", T, null), turn(T, "gpt-a"), counted(T, 1250)].join("\n") + "\n")));
  run({ file: h.file, list: h.list });
  asV1(h.file);
  const without = run({ file: h.file, list: h.list, preload: noZstd });
  assert.equal(without.skipped, 1);
  assert.equal(without.total[0], 1250);
  assert.equal(modelOf(without, "codex", null).all, 1250, "a file this node can't read is Unknown model");
  const later = run({ file: h.file, list: h.list });
  assert.equal(later.total[0], 1250);
  assert.equal(allModels(later, "all"), 1250);
  balanced(h.file, { list: h.list });
}

// From v 1: one Codex session in two rollouts, yesterday's (gpt-x, running total 100) and
// today's (gpt-y, 140), both counted by v 1. The days stay 100 and 40, and the models go with them.
{
  const h = place("rollouts");
  const Y = T - DAY;
  touch(lines(join(h.codex, "rollout-2026-11-30T10-00-00-q.jsonl"), [meta("q", Y, null), turn(Y, "gpt-x"), counted(Y, 100)]), Y);
  run({ file: h.file, list: h.list });
  touch(lines(join(h.codex, "rollout-2026-12-01T10-00-00-q.jsonl"), [meta("q", T, null), turn(T, "gpt-y"), counted(T, 140)]), T);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  const m = run({ file: h.file, list: h.list });
  assert.deepEqual(m.days.map((one) => one[0]), [100, 40]);
  assert.deepEqual([modelOf(m, "codex", "gpt-x").today, modelOf(m, "codex", "gpt-x").all], [0, 100]);
  assert.deepEqual([modelOf(m, "codex", "gpt-y").today, modelOf(m, "codex", "gpt-y").all], [40, 40]);
  assert.equal(modelOf(m, "codex", null), undefined);
  // It goes on with the model at v 1's place: a later turn_context-less growth is gpt-y's.
  appendFileSync(join(h.codex, "rollout-2026-12-01T10-00-00-q.jsonl"), counted(T + 1000, 200) + "\n");
  assert.equal(modelOf(run({ file: h.file, list: h.list }), "codex", "gpt-y").today, 100);
  balanced(h.file, { list: h.list });
}

// From v 1 counted in another time zone: the lent models of a day moved past v 1's sums are cut to
// them, so a day never holds more by model than its sums. v 1 counted in UTC 2,000 on 11-30 and
// 2,000 on 12-01; in Seoul both responses are of 12-01, lent 4,000 against v 1's 2,000.
{
  const h = place("zone");
  lines(join(h.dir, "z.jsonl"), [answer({ session: "z", id: "z1", request: "z1", at: Date.parse("2026-11-30T20:00:00.000Z") }), answer({ session: "z", id: "z2", request: "z2", at: Date.parse("2026-12-01T05:00:00.000Z") })]);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  const m = run({ file: h.file, list: h.list, tz: "Asia/Seoul" });
  assert.equal(allModels(m, "all"), 4000);
  assert.equal(modelOf(m, "claude", OPUS).all, 2000, "12-01's lent 4,000 cut to v 1's 2,000");
  assert.equal(modelOf(m, "claude", null).all, 2000, "11-30 has no lent model");
  balanced(h.file, { list: h.list, tz: "Asia/Seoul" });
}

// A model row is the ids of one name, then the limit: 39 models of 220 tokens, Opus 5.5 200 and
// its "[1m]" 70 are 40 names, Opus first with 270.
{
  const h = place("names");
  const many = [];
  for (let i = 0; i < 39; i++) many.push(answer({ session: "n", id: "n" + i, request: "n" + i, at: T, model: "model-" + i, input: 110, output: 110 }));
  many.push(answer({ session: "n", id: "o1", request: "o1", at: T, model: OPUS, input: 100, output: 100 }));
  many.push(answer({ session: "n", id: "o2", request: "o2", at: T, model: OPUS + "[1m]", input: 35, output: 35 }));
  lines(join(h.dir, "n.jsonl"), many);
  const m = run({ file: h.file, list: h.list });
  const named = m.models.filter((one) => one.model !== null);
  assert.equal(named.length, MODEL_ROWS);
  assert.deepEqual([named[0].model, named[0].ids, named[0].today], [OPUS, [OPUS, OPUS + "[1m]"], 270]);
  assert.equal(m.models.some((one) => one.rest > 0), false);
}

// A Codex turn_context that names no model: what grows after it is of no model named.
{
  const h = place("turns");
  lines(join(h.codex, "rollout-2026-12-01T10-00-00-t.jsonl"), [meta("t", T, null), counted(T, 10), turn(T, "gpt-x"), counted(T + 1, 110), turn(T + 2), counted(T + 3, 310)]);
  const m = run({ file: h.file, list: h.list });
  assert.equal(modelOf(m, "codex", "gpt-x").all, 100);
  assert.equal(modelOf(m, "codex", null).all, 210);
}

// Model ids that name a property every object has count as any other, read back from the index too.
{
  const h = place("own");
  const ids = ["constructor", "toString", "__proto__", "gpt-xyz"];
  const record = lines(join(h.dir, "o.jsonl"), ids.map((id, i) => answer({ session: "o", id: "o" + i, request: "o" + i, at: T, model: id, input: 50, output: 50 })));
  run({ file: h.file, list: h.list });
  appendFileSync(record, answer({ session: "o", id: "o9", request: "o9", at: T, model: "constructor", input: 50, output: 50 }) + "\n");
  const m = run({ file: h.file, list: h.list });
  assert.deepEqual(ids.map((id) => modelOf(m, "claude", id)?.today), [200, 100, 100, 100]);
  assert.equal(modelOf(m, "claude", null), undefined);
  balanced(h.file, { list: h.list });
}

// A Codex account no folder holds has its limits' card only once it has used tokens, and the
// accounts never pass ACCOUNT_ROWS.
{
  const h = place("others");
  lines(join(h.codex, "rollout-2026-12-01T10-00-00-i.jsonl"), [meta("i", T, "acct-idle"), JSON.stringify({ timestamp: iso(T), type: "event_msg", payload: { type: "token_count", info: null, rate_limits: LIMITS } })]);
  lines(join(h.codex, "rollout-2026-12-01T10-00-00-u.jsonl"), [meta("u", T, "acct-used"), counted(T, 50, LIMITS)]);
  const m = run({ file: h.file, list: h.list });
  assert.deepEqual(m.accounts.map((one) => [one.kind, one.other]), [["claude", false], ["codex", false], ["codex", true]]);
  for (let i = 0; i < 70; i++) lines(join(h.codex, "rollout-2026-12-01T11-00-00-a" + i + ".jsonl"), [meta("a" + i, T, "acct-" + i), counted(T, 10, LIMITS)]);
  const many = run({ file: h.file, list: h.list });
  assert.ok(many, "the answer has the tabs' shape");
  assert.equal(many.accounts.length, ACCOUNT_ROWS);
}

// A session's dollars of a day add each request's, rounded to millionths after each: Opus 5.5's
// 738 input tokens are $0.002952, then Haiku 5.5's 20,475 are $0.0020475: $0.005.
{
  const h = place("cents");
  lines(join(h.dir, "c.jsonl"), [answer({ session: "c", id: "p1", request: "p1", at: T, input: 738, output: 0 }), answer({ session: "c", id: "p2", request: "p2", at: T + 1000, model: "claude-haiku-5-5", input: 20475, output: 0 })]);
  assert.equal(run({ file: h.file, list: h.list }).total[1], 0.005);
}

// takeUsage takes the model rows the helper makes and no more: MODEL_ROWS of a model, ids of
// MODEL_MAX at most, MODEL_IDS of them led by the row's model, one rest and one Unknown row an agent.
{
  const row = (model, ids = model === null ? [] : [model], rest = 0, kind = "claude") => ({ kind, model, ids, rest, today: 1, week: 1, month: 1, all: 1 });
  const full = { ok: true, ...u, models: [...Array.from({ length: MODEL_ROWS }, (_, i) => row("m" + i)), row(null, [], 3), row(null), row(null, [], 2, "codex"), row(null, [], 0, "codex")] };
  assert.ok(takeUsage(full));
  const bad = {
    "a model row past MODEL_ROWS": [...full.models.slice(1, MODEL_ROWS), row("a"), row("b"), row(null)],
    "an id past MODEL_MAX": [row("x".repeat(MODEL_MAX + 1))],
    "more ids than MODEL_IDS": [row("m", Array.from({ length: MODEL_IDS + 1 }, (_, i) => (i ? "m" + i : "m")))],
    "ids not led by the model": [row("m", ["n", "m"])],
    "two rest rows of an agent": [row(null, [], 1), row(null, [], 2)],
    "two Unknown rows of an agent": [row(null), row(null)],
    "ids on a row of no model": [row(null, ["m"])],
  };
  for (const [why, models] of Object.entries(bad)) assert.equal(takeUsage({ ...full, models }), null, why);
  assert.ok(takeUsage({ ...full, models: [row("x".repeat(MODEL_MAX))] }), "an id of MODEL_MAX");
}

// A fake clock for budgets: each Date.now() is 1 ms later, so where a run stops depends on the
// reads it makes alone. With a budget of 1 a run reads one chunk or file and stops before the next.
const clockFile = join(base, "clock.cjs");
writeFileSync(clockFile, "let t = 1e12; Date.now = () => (t += 1);\n");
// The same index as the build before models leaves it (v 1, no m) and as this one does once its
// models are lent (m, no lent): from the first the lent reading runs, from the second it doesn't.
function asLent(file) {
  asV1(file);
  const o = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file + ".done", JSON.stringify({ ...o, m: {} }));
}
const sums = (file) => { const o = JSON.parse(readFileSync(file, "utf8")); return JSON.stringify([o.sessions, o.codex, o.keys.length, Object.entries(o.files).map(([at, e]) => [at, e.slice(0, 4)])]); };

// The lent reading never changes what the new records count: an index whose lent reading is
// still to come and one with none count alike, run by run, to the same budget. A rollout of
// yesterday larger than one read grows while v 1's share of it is still to be lent, then a
// rollout of today of the same session passes its total: yesterday keeps 170 and today 30.
{
  const h = place("order");
  const Y = T - DAY;
  const fill = JSON.stringify({ type: "filler", fill: "x".repeat(5 << 20) });
  const a = lines(join(h.codex, "rollout-2026-11-30T10-00-00-o.jsonl"), [meta("o", Y, null), turn(Y, "gpt-x"), counted(Y, 120), fill]);
  touch(a, Y);
  run({ file: h.file, list: h.list });
  asLent(h.file);
  appendFileSync(a, counted(Y + 5000, 170) + "\n");
  touch(a, Y + 5000);
  const both = (then) => [h.file, h.file + ".done"].map((file) => run({ file, list: h.list, budget: 1, preload: clockFile })).map(then);
  let ran = both((u) => u);
  assert.equal(sums(h.file), sums(h.file + ".done"), "the first run");
  touch(lines(join(h.codex, "rollout-2026-12-01T10-00-00-o.jsonl"), [meta("o", T, null), turn(T, "gpt-y"), counted(T, 200)]), T);
  for (let i = 0; i < 20 && !ran.every((u) => u.done); i++) {
    ran = both((u) => u);
    assert.equal(sums(h.file), sums(h.file + ".done"), "run " + (i + 2));
  }
  assert.ok(ran.every((u) => u.done));
  for (const u of ran) assert.deepEqual(u.days.slice(-2).map((one) => one[0]), [170, 30]);
  assert.equal(JSON.parse(readFileSync(h.file, "utf8")).lent, undefined);
  balanced(h.file, { list: h.list });
}

// The file stays one the build before models reads: v 1, its fields of its types, an entry's
// first places its own. What that build counts after (here: a session's bucket grown and a
// rollout's place moved on, the rest of each entry kept) is Unknown model, a rollout's model at
// its old place isn't taken for the new one, and the lent reading goes on.
{
  const h = place("back");
  const r = lines(join(h.codex, "rollout-2026-12-01T10-00-00-b.jsonl"), [meta("b", T, null), turn(T, "gpt-x"), counted(T, 100)]);
  lines(join(h.dir, "b.jsonl"), [answer({ session: "b", id: "b1", request: "b1", at: T })]);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  run({ file: h.file, list: h.list, budget: 1, preload: clockFile });
  const o = JSON.parse(readFileSync(h.file, "utf8"));
  assert.equal(o.v, 1);
  assert.ok(Number.isFinite(o.started) && typeof o.keys === "string" && [o.files, o.codex, o.sessions, o.limits].every((v) => v && typeof v === "object" && !Array.isArray(v)));
  assert.ok(o.lent, "the lent reading is still to finish");
  const entry = o.files[r];
  assert.ok(Number.isInteger(entry[0]) && Number.isInteger(entry[1]) && Number.isInteger(entry[2]) && entry[3] === "b");
  // The older build: 300 more on the session's day, the rollout grown and read on, its place moved.
  appendFileSync(r, counted(T + 1000, 400) + "\n");
  o.sessions["x:b"].d["2026-12-01"][0] += 300;
  o.sessions["x:b"].d["2026-12-01"][2] += 300;
  o.codex.b = 400;
  o.files[r] = [entry[0], statSync(r).size, statSync(r).size, ...entry.slice(3)];
  writeFileSync(h.file, JSON.stringify(o));
  appendFileSync(r, counted(T + 2000, 450) + "\n");
  const m = run({ file: h.file, list: h.list });
  assert.equal(m.done, true);
  assert.equal(m.total[0], 2000 + 450);
  assert.equal(modelOf(m, "codex", "gpt-x").today, 100, "v 1's share lent");
  assert.equal(modelOf(m, "codex", null).today, 350, "the older build's 300 and the 50 after its place");
  assert.equal(modelOf(m, "claude", OPUS).today, 2000);
  balanced(h.file, { list: h.list });
}

// The lent reading counts only responses among v 1's keys, each once. v 1 counted X 700 in a file
// since written over in place by another response, Y 700, which is also in a new file: Y is new
// (700) and v 1's X, read nowhere now, Unknown model (700).
{
  const h = place("rewritten");
  const at = join(h.dir, "w.jsonl");
  lines(at, [answer({ session: "w", id: "x1", request: "x1", at: T, model: "model-x", input: 350, output: 350 })]);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  const ino = statSync(at).ino;
  writeFileSync(at, answer({ session: "w", id: "y1", request: "y1", at: T, model: "model-y", input: 350, output: 350 }) + "\n");
  assert.equal(statSync(at).ino, ino);
  lines(join(h.dir, "v.jsonl"), [answer({ session: "v", id: "y1", request: "y1", at: T, model: "model-y", input: 350, output: 350 })]);
  const m = run({ file: h.file, list: h.list });
  assert.equal(m.total[0], 1400);
  assert.equal(modelOf(m, "claude", "model-y").today, 700);
  assert.equal(modelOf(m, "claude", "model-x"), undefined);
  assert.equal(modelOf(m, "claude", null).today, 700);
}

// A response copied into two records v 1 read is lent once, in one run or over two (the keys not
// lent yet are kept between runs): X 1,000 and Y 500, not X 1,200 and Y 300.
for (const budget of [60000, 1]) {
  const h = place("lent-once-" + budget);
  touch(lines(join(h.dir, "A.jsonl"), [answer({ session: "A", id: "r1", request: "r1", at: T, model: "model-x", input: 500, output: 500 })]), T);
  touch(lines(join(h.dir, "B.jsonl"), [answer({ session: "B", id: "r1", request: "r1", at: T, model: "model-x", input: 500, output: 500 }), answer({ session: "B", id: "r2", request: "r2", at: T, model: "model-y", input: 250, output: 250 })]), T + 1000);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  let m, runs = 0;
  do { m = run({ file: h.file, list: h.list, budget, preload: clockFile }); runs++; } while (!m.done && runs < 10);
  if (budget === 1) assert.ok(runs >= 2, "lent over runs: " + runs);
  assert.deepEqual([modelOf(m, "claude", "model-x").today, modelOf(m, "claude", "model-y").today], [1000, 500], "budget " + budget);
  assert.equal(modelOf(m, "claude", null), undefined);
}

// A Codex session's lent totals count up to v 1's (cap): its rollout grew to 250 under gpt-y and
// is compressed, another session's is gone. gpt-x keeps v 1's 100, gpt-y has the 150 counted
// since, and the gone session's 200 is Unknown model; gpt-y lent past the cap would take 150 of it.
if (zstd) {
  const h = place("cap");
  const a = lines(join(h.codex, "rollout-2026-12-01T10-00-00-ca.jsonl"), [meta("ca", T, null), turn(T, "gpt-x"), counted(T, 100)]);
  const b = lines(join(h.codex, "rollout-2026-12-01T10-00-00-cb.jsonl"), [meta("cb", T, null), turn(T, "gpt-z"), counted(T, 200)]);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  appendFileSync(a, turn(T + 1, "gpt-y") + "\n" + counted(T + 2, 250) + "\n");
  writeFileSync(a + ".zst", zlib.zstdCompressSync(readFileSync(a)));
  rmSync(a);
  rmSync(b);
  const m = run({ file: h.file, list: h.list });
  assert.deepEqual(["gpt-x", "gpt-y", null].map((model) => modelOf(m, "codex", model)?.today), [100, 150, 200]);
}

// A file of the lent reading that fails to be read counts as unreadable and is tried again next
// run, its bytes not said read; after LEND_TRIES runs its share is left to Unknown model.
{
  const failing = join(base, "eio.cjs");
  writeFileSync(failing, "const fs = require('fs'), read = fs.readSync; fs.readSync = function (fd, buf, off, len, pos) { if (pos === 0) throw Object.assign(new Error('read failed'), { code: 'EIO' }); return read.apply(fs, arguments); };\n");
  const h = place("eio");
  lines(join(h.codex, "rollout-2026-12-01T10-00-00-e.jsonl"), [meta("e", T, null), turn(T, "gpt-x"), counted(T, 100)]);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  const copy = h.file + ".copy";
  writeFileSync(copy, readFileSync(h.file));
  const failed = run({ file: h.file, list: h.list, preload: failing });
  assert.deepEqual([failed.done, failed.unreadable, failed.progress.read], [false, 1, 0]);
  assert.ok(failed.progress.left > 0 && failed.progress.left <= failed.progress.bytes);
  assert.equal(modelOf(failed, "codex", null).today, 100);
  const again = run({ file: h.file, list: h.list });
  assert.deepEqual([again.done, again.unreadable, modelOf(again, "codex", "gpt-x").today], [true, 0, 100]);
  let u;
  for (let i = 0; i < INDEX_RULES.tries; i++) u = run({ file: copy, list: h.list, preload: failing });
  assert.deepEqual([u.done, u.unreadable, modelOf(u, "codex", null).today], [true, 1, 100], "given up after the tries");
  assert.equal(JSON.parse(readFileSync(copy, "utf8")).lent, undefined);
}

// A rollout of the lent reading moved to its compressed copy, whose stat fails for a moment, is
// tried again as its own path is; the copy failing in the list and in the lent reading is one
// path unreadable.
if (zstd) {
  const h = place("zst-eio");
  const a = lines(join(h.codex, "rollout-2026-12-01T10-00-00-z.jsonl"), [meta("z", T, null), turn(T, "gpt-z"), counted(T, 100)]);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  writeFileSync(a + ".zst", zlib.zstdCompressSync(readFileSync(a)));
  renameSync(a, a + ".gone");
  const failing = join(base, "stat-eio.cjs");
  writeFileSync(failing, "const fs = require('fs'), stat = fs.statSync; fs.statSync = function (p) { if (p === " + JSON.stringify(a + ".zst") + ") throw Object.assign(new Error('stat failed'), { code: 'EIO' }); return stat.apply(fs, arguments); };\n");
  const failed = run({ file: h.file, list: h.list, preload: failing });
  assert.deepEqual([failed.done, failed.unreadable, modelOf(failed, "codex", null).today], [false, 1, 100]);
  const again = run({ file: h.file, list: h.list });
  assert.deepEqual([again.done, again.unreadable, modelOf(again, "codex", "gpt-z")?.today], [true, 0, 100]);
}

// A rollout that grew fails in the new records' reading and in the lent one: one file unreadable.
{
  const h = place("eio-twice");
  const a = lines(join(h.codex, "rollout-2026-12-01T10-00-00-t.jsonl"), [meta("t", T, null), turn(T, "gpt-x"), counted(T, 100)]);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  appendFileSync(a, counted(T + 1000, 170) + "\n");
  const failing = join(base, "eio-all.cjs");
  writeFileSync(failing, "const fs = require('fs'); fs.readSync = () => { throw Object.assign(new Error('read failed'), { code: 'EIO' }); };\n");
  const u = run({ file: h.file, list: h.list, preload: failing });
  assert.deepEqual([u.done, u.unreadable], [false, 1]);
}

// The lent reading's progress keeps the measure it began with: files of other sizes lent one a
// run, the records as they are, show less left each run and never a smaller whole.
{
  const h = place("steps");
  const fill = JSON.stringify({ type: "filler", v: "x".repeat(2050) });
  for (let i = 0; i < 4; i++) touch(lines(join(h.dir, "s" + i + ".jsonl"), [answer({ session: "s", id: "s" + i, request: "s" + i, at: T, input: 100, output: 0 }), ...Array(i === 0 ? 1800 : 10).fill(fill)]), NOW - (50 - i) * 1000);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  const shown = [];
  let m;
  do {
    m = run({ file: h.file, list: "[]", preload: clockFile, budget: 1 });
    shown.push(m.progress);
  } while (!m.done && shown.length < 20);
  assert.ok(shown.length >= 3, "over runs: " + shown.length);
  assert.ok(shown.every((p) => p.bytes === shown[0].bytes), JSON.stringify(shown));
  assert.ok(shown.slice(1).every((p, i) => p.left < shown[i].left), JSON.stringify(shown));
}

// The progress keeps the lent reading's measure until the new records are read too: a file v 1
// read is gone before the lent reading, so it has nothing to lend, while new records are read one
// a run; what is shown read never goes back.
{
  const h = place("gone-measure");
  const gone = lines(join(h.dir, "g.jsonl"), [answer({ session: "g", id: "g", request: "g", at: T, input: 100, output: 0 }), JSON.stringify({ type: "filler", v: "x".repeat(100000) })]);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  renameSync(gone, gone + ".gone");
  for (let i = 0; i < 4; i++) touch(lines(join(h.dir, "n" + i + ".jsonl"), [answer({ session: "n", id: "n" + i, request: "n" + i, at: T, input: 100, output: 0 })]), NOW - (10 + i) * 1000);
  const shown = [];
  let m;
  do {
    m = run({ file: h.file, list: h.list, preload: clockFile, budget: 1 });
    shown.push(m.progress);
  } while (!m.done && shown.length < 20);
  const part = (p) => (p.bytes - p.left) / p.bytes;
  assert.ok(shown.length >= 3, "over runs: " + shown.length);
  assert.ok(shown.slice(1).every((p, i) => part(p) >= part(shown[i])), JSON.stringify(shown));
  assert.equal(JSON.parse(readFileSync(h.file, "utf8")).lent, undefined, "the lent state dropped once done");
}

// A run for a tab with no sums to draw (readUsage's lend false) reads the new records alone: the
// lent state stays as it is, the record v 1 read whole isn't opened, and the new records count as
// in a run that lends. The run after lends with the budget left. Another lend value is refused
// before the index is touched.
{
  const h = place("lend-later");
  const old = lines(join(h.dir, "o.jsonl"), [answer({ session: "o", id: "o1", request: "o1", at: T })]);
  touch(old, T);
  run({ file: h.file, list: h.list });
  asV1(h.file);
  const fresh = lines(join(h.dir, "n.jsonl"), [answer({ session: "n", id: "n1", request: "n1", at: T, input: 300, output: 200 })]);
  touch(fresh, T + 1000);
  writeFileSync(h.file + ".lend", readFileSync(h.file));
  const opens = join(base, "opens.cjs");
  writeFileSync(opens, "const fs = require('fs'); const seen = []; for (const k of ['openSync', 'readFileSync']) { const f = fs[k]; fs[k] = function (at) { seen.push(String(at)); return f.apply(this, arguments); }; } process.on('exit', () => process.stderr.write(JSON.stringify(seen)));");
  const traced = async (file, lend) => {
    let seen = null;
    const exec = async (command, args, options) => {
      const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout, env: { ...env, NODE_OPTIONS: "--require " + opens } });
      seen = JSON.parse(r.stderr);
      return { code: r.status, stdout: r.stdout, stderr: "" };
    };
    const kept = await readUsage({ exec, now: () => NOW }, file, JSON.parse(h.list), null, { lend });
    assert.equal(kept.fail, null);
    return { usage: kept.usage, seen, lent: JSON.parse(readFileSync(file, "utf8")).lent };
  };
  const later = await traced(h.file, false);
  assert.equal(later.usage.done, false, "behind while the lent reading waits");
  assert.ok(later.seen.includes(fresh), "the new record read");
  assert.ok(!later.seen.includes(old), "the record v 1 read whole not opened");
  assert.ok(later.lent && Object.values(later.lent.files).every((le) => le[2] === 0), "nothing lent yet");
  assert.deepEqual(later.lent.m, {});
  assert.equal(later.usage.progress.left, statSync(old).size, "what is left is the lent reading");
  // readUsage runs on the clock's day, so the spans are all.
  assert.equal(modelOf(later.usage, "claude", OPUS).all, 500);
  assert.equal(modelOf(later.usage, "claude", null).all, 2000, "v 1's share Unknown model until lent");
  const lending = await traced(h.file + ".lend", true);
  assert.equal(sums(h.file), sums(h.file + ".lend"), "the new records count alike");
  assert.deepEqual([later.usage.total, later.usage.days], [lending.usage.total, lending.usage.days]);
  const again = await traced(h.file, false);
  assert.ok(!again.seen.includes(old));
  assert.deepEqual(again.lent, later.lent, "the lent state as it was");
  const refused = spawnSync("node", ["-e", INDEX_SCRIPT, h.file, JSON.stringify(INDEX_RULES), h.list, "60000", String(NOW), "soon"], { encoding: "utf8", env });
  assert.equal(refused.status, 1);
  assert.deepEqual(JSON.parse(readFileSync(h.file, "utf8")).lent, later.lent, "a refused run leaves the index");
  const next = await traced(h.file, true);
  assert.ok(next.seen.includes(old), "the run after lends");
  assert.equal(next.usage.done, true);
  assert.equal(next.lent, undefined);
  assert.equal(modelOf(next.usage, "claude", OPUS).all, 2500);
  assert.equal(modelOf(next.usage, "claude", null), undefined);
}

// A rollout's model is the last turn_context line's before each token_count, past many of them;
// "turn_context" as a key of another line names none.
{
  const h = place("turn-lines");
  const keyed = JSON.stringify({ timestamp: iso(T), type: "event_msg", payload: { type: "note", turn_context: 1 } });
  lines(join(h.codex, "rollout-2026-12-01T10-00-00-c.jsonl"), [meta("c", T, null), turn(T, "gpt-a"), counted(T, 100), ...Array(500).fill(turn(T, "gpt-a")), turn(T, "gpt-b"), keyed,
    counted(T + 1000, 150), counted(T + 2000, 180), turn(T, ""), counted(T + 3000, 200)]);
  const m = run({ file: h.file, list: h.list });
  assert.deepEqual(["gpt-a", "gpt-b", null].map((model) => modelOf(m, "codex", model)?.all), [100, 80, 20]);
}

// A line quoting "turn_context" many times is parsed once, and what follows it is the model of the
// turn_context line before it.
{
  const h = place("turn-quoted");
  const quoted = JSON.stringify({ timestamp: iso(T), type: "response_item", payload: { type: "message", id: "quoted-line", role: "user", content: Array(50).fill({ type: "input_text", text: "turn_context" }) } });
  lines(join(h.codex, "rollout-2026-12-01T10-00-00-q.jsonl"), [meta("q", T, null), turn(T, "gpt-q"), quoted, counted(T, 100)]);
  const counter = join(base, "parses.cjs");
  writeFileSync(counter, "const parse = JSON.parse; let n = 0; JSON.parse = function (text) { if (typeof text === 'string' && text.includes('quoted-line')) n++; return parse.apply(this, arguments); }; process.on('exit', () => process.stderr.write('parsed ' + n));");
  const r = spawnSync("node", ["-r", counter, "-e", INDEX_SCRIPT, h.file, JSON.stringify(INDEX_RULES), h.list, "60000", String(NOW)], { encoding: "utf8", env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr.trim(), "parsed 1");
  assert.equal(modelOf(takeUsage(JSON.parse(r.stdout.trim())), "codex", "gpt-q").all, 100);
  // While no model is known both marks are looked for, and a line quoting both is parsed once still.
  const both = JSON.stringify({ timestamp: iso(T), type: "response_item", payload: { type: "message", id: "quoted-line", role: "user", content: Array(50).fill(["turn_context", "thread_settings_applied"]).flat().map((text) => ({ type: "input_text", text })) } });
  const g = place("turn-quoted-both");
  lines(join(g.codex, "rollout-2026-12-01T10-00-00-b.jsonl"), [meta("b", T, null), both, counted(T, 100)]);
  const r2 = spawnSync("node", ["-r", counter, "-e", INDEX_SCRIPT, g.file, JSON.stringify(INDEX_RULES), g.list, "60000", String(NOW)], { encoding: "utf8", env });
  assert.equal(r2.status, 0, r2.stderr);
  assert.equal(r2.stderr.trim(), "parsed 1");
  assert.equal(modelOf(takeUsage(JSON.parse(r2.stdout.trim())), "codex", null).all, 100);
}

// A sub-agent's rollout names its model in a thread_settings_applied event before the running
// total it carries over and before its first turn_context: that total is the event's model. One
// after a token_count leaves that count of no model named; one naming no model sets none; one
// while a turn_context's model is known changes nothing, and one after a turn_context naming none
// names the model again. The same read new and lent from v 1.
{
  const h = place("settings");
  const settings = (at, model) => JSON.stringify({ timestamp: iso(at), type: "event_msg", payload: { type: "thread_settings_applied", thread_id: "s", thread_settings: { model, cwd: "/work/tool" } } });
  lines(join(h.codex, "rollout-2026-12-01T10-00-00-s.jsonl"), [meta("s", T, null), settings(T, "gpt-s"), counted(T, 500), turn(T, "gpt-t"), counted(T + 1000, 600),
    settings(T + 1500, undefined), counted(T + 2000, 650), settings(T + 3000, "gpt-u"), counted(T + 4000, 700), turn(T + 5000, ""), settings(T + 5000, "gpt-w"), counted(T + 6000, 760)]);
  lines(join(h.codex, "rollout-2026-12-01T10-00-00-v.jsonl"), [meta("v", T, null), counted(T, 40), settings(T, "gpt-v"), counted(T + 1, 70)]);
  const expect = (m, how) => assert.deepEqual(["gpt-s", "gpt-t", "gpt-u", "gpt-w", "gpt-v", null].map((model) => modelOf(m, "codex", model)?.all), [500, 200, undefined, 60, 30, 40], how);
  expect(run({ file: h.file, list: h.list }), "read new");
  asV1(h.file);
  const lentRun = run({ file: h.file, list: h.list });
  assert.equal(JSON.parse(readFileSync(h.file, "utf8")).lent, undefined);
  expect(lentRun, "lent");
  // Lent to its end, a rollout keeps the model there for what it grows by next.
  appendFileSync(join(h.codex, "rollout-2026-12-01T10-00-00-v.jsonl"), counted(T + 2, 90) + "\n");
  assert.equal(modelOf(run({ file: h.file, list: h.list }), "codex", "gpt-v").all, 50);
  balanced(h.file, { list: h.list });
}

// The lent reading's bytes are in the progress, of a folder off the list too: bytes cover what
// is left, and what is left shrinks to 0 run by run.
{
  const file = join(big, "off.json");
  writeFileSync(file, readFileSync(join(big, "once.json")));
  asV1(file);
  const off = JSON.stringify([{ kind: "claude", path: join(big, ".other"), sessions: null, projects: join(big, ".other", "projects") }]);
  const steps = [];
  let m;
  do {
    const r = spawnSync("node", ["-r", clockFile, "-e", INDEX_SCRIPT, file, JSON.stringify(INDEX_RULES), off, "1", String(NOW)], { encoding: "utf8", env });
    m = takeUsage(JSON.parse(r.stdout.trim()));
    steps.push(m.progress);
  } while (!m.done && steps.length < 20);
  const size = statSync(join(big, ".claude", "projects", "-big", "g.jsonl")).size;
  assert.ok(steps.length >= 2, "over runs: " + steps.length);
  assert.ok(steps.every((p) => p.bytes === size), JSON.stringify(steps));
  assert.ok(steps.slice(0, -1).every((p, i) => p.left > 0 && p.left <= p.bytes && p.read > 0 && (i === 0 || p.left < steps[i - 1].left)), JSON.stringify(steps));
  assert.equal(steps[0].read + steps[0].left, size);
  assert.equal(modelOf(m, "claude", OPUS).all, 6000 * 2000);
}

// The helper names a model's row as modelName does, and sums the ids of one name before the limit:
// a raw "Opus 5.5" is Opus 5.5's, "opus-5.5" a name of its own. 39 models of 220, Opus 5.5 200 and
// "Opus 5.5" 70 are 40 names; "opus-5.5" makes 41, one in the rest.
{
  const ids = [OPUS, "Opus 5.5", "opus-5.5", OPUS + "[1m]", OPUS + "-20261120", "claude-sonnet-5", "claude-sonnet-5-0", "claude-fable-5-2", "gpt-5.5", "constructor"];
  const h = place("same-names");
  lines(join(h.dir, "s.jsonl"), ids.map((model, i) => answer({ session: "s", id: "s" + i, request: "s" + i, at: T, model, input: 5 + i, output: 0 })));
  const m = run({ file: h.file, list: h.list });
  const rows = m.models.filter((one) => one.model !== null);
  for (const row of rows) for (const id of row.ids) assert.equal(modelName(id), modelName(row.model), row.model + " holds " + id);
  assert.equal(new Set(rows.map((row) => modelName(row.model))).size, rows.length, "one row a name");
  assert.equal(new Set(ids.map(modelName)).size, rows.length);
  const many = (extra, name) => {
    const h2 = place(name);
    const list = [];
    for (let i = 0; i < 39; i++) list.push(answer({ session: "n", id: "n" + i, request: "n" + i, at: T, model: "model-" + i, input: 110, output: 110 }));
    list.push(answer({ session: "n", id: "o1", request: "o1", at: T, model: OPUS, input: 100, output: 100 }));
    extra.forEach((model, i) => list.push(answer({ session: "n", id: "e" + i, request: "e" + i, at: T, model, input: 35, output: 35 })));
    lines(join(h2.dir, "n.jsonl"), list);
    return run({ file: h2.file, list: h2.list });
  };
  const forty = many(["Opus 5.5"], "names-raw");
  assert.equal(forty.models.filter((one) => one.model !== null).length, MODEL_ROWS);
  assert.deepEqual(modelOf(forty, "claude", OPUS).ids, [OPUS, "Opus 5.5"]);
  assert.equal(modelOf(forty, "claude", OPUS).today, 270);
  assert.equal(forty.models.some((one) => one.rest > 0), false);
  const more = many(["opus-5.5"], "names-key");
  assert.equal(modelOf(more, "claude", OPUS).today, 200);
  const rest = more.models.find((one) => one.rest > 0);
  assert.deepEqual([rest.rest, rest.today], [1, 70]);
}

// The answer fits what the helper may print and loses nothing shown: 64 account folders of long
// paths, 40 models (39 of the longest ids, Opus 5.5 of MODEL_IDS ids) and long projects. The
// folders' rows name their place, readUsage gives their paths back, and the models keep their rows
// and ids.
const longModels = () => {
  const list = [];
  for (let j = 0; j < MODEL_ROWS - 1; j++) list.push(answer({ session: "w" + j, id: "w" + j, request: "w" + j, at: T, model: "custom-" + String(j).padStart(MODEL_MAX - 7, "x"), input: 100 + j, output: 0, cwd: "/work/" + String(j).padStart(394, "w") }));
  for (let k = 1; k <= MODEL_IDS; k++) list.push(answer({ session: "o", id: "o" + k, request: "o" + k, at: T, model: OPUS + "-2026110" + k, input: 1000, output: 0 }));
  return list;
};
const longTokens = Array.from({ length: MODEL_ROWS - 1 }, (_, j) => 100 + j).reduce((s, v) => s + v, 0) + 1000 * MODEL_IDS;
{
  const h = place("wide");
  // Folders that aren't there, of one length wherever the test runs.
  const long = (i) => join("/", "d".repeat(200), "d".repeat(200), "d".repeat(200), "a".repeat(260) + "-" + String(i).padStart(2, "0"));
  const wide = JSON.parse(h.list).concat(Array.from({ length: 62 }, (_, i) => ({ kind: "claude", path: long(i), real: long(i), sessions: null, projects: join(long(i), "projects") })));
  lines(join(h.dir, "w.jsonl"), longModels());
  let longest = 0;
  const exec = (command, args, options) => {
    longest = Math.max(longest, ...args.map((arg) => Buffer.byteLength(arg)));
    return execReal(command, args, options);
  };
  const kept = await readUsage({ exec, now: () => NOW }, h.file, wide, null);
  assert.equal(kept.fail, null);
  assert.ok(longest < 128 * 1024, "Linux takes no argument of 128 KiB: " + longest);
  const m = kept.usage;
  assert.deepEqual(m.accounts.map((one) => one.path), wide.map((one) => one.path));
  assert.equal(m.models.filter((one) => one.model !== null).length, MODEL_ROWS);
  assert.equal(m.models.some((one) => one.rest > 0), false);
  assert.ok(m.models.some((one) => one.ids.length === MODEL_IDS), "a row keeps its ids");
  assert.equal(allModels(m, "all"), longTokens);
  const small = run({ file: h.file + ".small", list: h.list });
  assert.equal(allModels(small, "all"), longTokens);
}

// Past that, the least used models go into their agent's rest row, then the accounts no folder
// holds go, the last listed first, and every token stays in a row: 30 Codex accounts no folder
// holds, with long limits.
{
  const h = place("wider");
  lines(join(h.dir, "w.jsonl"), longModels());
  const huge = { ...LIMITS, primary: { ...LIMITS.primary, note: "z".repeat(2600) } };
  for (let i = 0; i < 30; i++) lines(join(h.codex, "rollout-2026-12-01T10-00-" + String(i).padStart(2, "0") + "-k.jsonl"), [meta("k" + i, T, "acct-k" + i), counted(T, 10, huge)]);
  const kept = await readUsage({ exec: execReal, now: () => NOW }, h.file, JSON.parse(h.list), null);
  assert.equal(kept.fail, null);
  const m = kept.usage;
  assert.deepEqual(m.accounts.filter((one) => !one.other).map((one) => one.path), JSON.parse(h.list).map((one) => one.path));
  const others = m.accounts.filter((one) => one.other).length;
  assert.ok(others > 0 && others < 30, "accounts no folder holds: " + others);
  assert.equal(m.models.every((one) => one.model === null), true, "the models went into the rest first");
  assert.equal(allModels(m, "all"), longTokens + 30 * 10);
}

// A folder's row names its place only where that is shorter than its path: an answer one character
// too long, with 26 short paths and one long one, fits by placing the long one alone and keeps
// every path, model and id.
{
  const h = place("short-paths");
  const projectsOf = join(h.dir, "..");
  const short = Array.from({ length: 26 }, (_, i) => "/s/" + String.fromCharCode(97 + i)).concat("/" + "l".repeat(150))
    .map((path, i) => ({ kind: "claude", path, sessions: null, projects: i === 0 ? projectsOf : path + "/projects" }));
  lines(join(h.dir, "s.jsonl"), [OPUS, OPUS + "-20261101", "claude-sonnet-5"].map((model, i) => answer({ session: "s", id: "s" + i, request: "s" + i, at: T, model, input: 100 + i, output: 0 })));
  const helper = (file, outMax) => {
    const r = spawnSync("node", ["-r", clockFile, "-e", INDEX_SCRIPT, file, JSON.stringify({ ...INDEX_RULES, outMax }), JSON.stringify(short), "60000", String(NOW)], { encoding: "utf8", env });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const whole = helper(h.file, 1e9);
  const outMax = whole.length + 16 - 1;
  const cut = helper(h.file + ".cut", outMax);
  assert.ok(cut.length + 16 <= outMax, cut.length + " of " + outMax);
  const was = JSON.parse(whole), now = JSON.parse(cut);
  assert.deepEqual(now.accounts.map((one) => one.path), short.map((one, i) => (i < 26 ? one.path : null)));
  assert.deepEqual(now.models, was.models);
  assert.ok(was.models.some((one) => one.ids.length > 1), "a row of two ids");
}

// A file of another format is left as it is.
{
  const other = join(base, "v3.json");
  writeFileSync(other, JSON.stringify({ v: 3, started: NOW, files: {}, keys: "", codex: {}, sessions: {}, limits: {} }));
  assert.deepEqual(run({ file: other }), { ok: true, broken: true });
}

// A file that isn't the index is left as it is.
const broken = join(base, "broken.json");
writeFileSync(broken, "{ not json");
assert.deepEqual(run({ file: broken }), { ok: true, broken: true });
assert.equal(readFileSync(broken, "utf8"), "{ not json");

// readUsage through sh with a real exec, then stand-ins.
let clock = NOW;
const port = { exec: execReal, now: () => clock };
{
  const kept = await readUsage(port, indexFile, accounts, null);
  assert.equal(kept.fail, null);
  assert.equal(kept.usage.done, true);
  assert.equal(kept.at, NOW);
}
const sayJson = (value) => async () => ({ code: 0, stdout: JSON.stringify(value) + "\n", stderr: "" });
const fake = (exec, wait = null) => ({ exec, now: () => clock, wait });
const before = { at: NOW - USAGE_MS, usage: { done: true }, fail: null, why: null };
{
  const kept = await readUsage(fake(async () => ({ code: 0, stdout: "@@no-node\n", stderr: "" })), indexFile, accounts, null);
  assert.equal(kept.why, "noNode");
  assert.equal(kept.fail.key, "status.agent.noNode");
}
{
  const kept = await readUsage(fake(async () => ({ code: 1, stdout: "", stderr: "EACCES: permission denied\n" })), indexFile, accounts, before);
  assert.deepEqual([kept.why, kept.fail.key, kept.fail.args.detail], ["failed", "status.usage.failed", "EACCES: permission denied"]);
  assert.deepEqual(kept.usage, before.usage, "a failed run keeps the sums before it");
}
{
  let ring = null, late = null;
  const slow = fake(() => new Promise((done) => { late = done; }), (_ms, fn) => { ring = fn; return () => {}; });
  const pending = readUsage(slow, indexFile, accounts, null);
  ring();
  const kept = await pending;
  assert.deepEqual([kept.why, kept.fail.key], ["slow", "status.usage.slow"]);
  const busy = await readUsage(fake(sayJson({})), indexFile, accounts, null);
  assert.equal(busy.why, "busy", "the slow run is still out on this computer");
  late({ code: 0, stdout: "{}\n", stderr: "" });
}
await new Promise((done) => setTimeout(done, 0));
{
  const kept = await readUsage(fake(sayJson({ ok: true, broken: true })), indexFile, accounts, null);
  assert.deepEqual([kept.why, kept.fail.key, kept.fail.args.file], ["broken", "status.usage.broken", indexFile]);
  const odd = await readUsage(fake(sayJson({ ok: true, done: "yes" })), indexFile, accounts, null);
  assert.equal(odd.why, "failed");
}

// When the next run is due.
assert.equal(usageDue(null, NOW), true);
assert.equal(usageDue({ at: NOW, usage: { done: true }, fail: null, why: null }, NOW + USAGE_MS - 1), false);
assert.equal(usageDue({ at: NOW, usage: { done: true }, fail: null, why: null }, NOW + USAGE_MS), true);
assert.equal(usageDue({ at: NOW, usage: { done: false }, fail: null, why: null }, NOW + BEHIND_MS), true, "behind: again at once");
assert.equal(usageDue({ at: NOW, usage: { done: false }, fail: null, why: null }, NOW + BEHIND_MS - 1), false);
assert.equal(usageDue({ at: NOW, usage: null, fail: {}, why: "busy" }, NOW + BUSY_MS), true);
assert.equal(usageDue({ at: NOW, usage: { done: false }, fail: {}, why: "failed" }, NOW + BEHIND_MS), false, "a failure waits USAGE_MS");

// Each Claude account's limits, read again after a minute; a failed read keeps the last.
{
  writeFileSync(join(home, ".claude.json"), '{\n  "cachedUsageUtilization": {"fetchedAtMs": 1764000000000, "utilization": {"five_hour": null, "seven_day": {"utilization": 40, "resets_at": null}}},\n  "oauthAccount": {"planDisplayName": "Max"}\n}\n');
  let kept = await accountLimits(port, home, accounts, null, NOW);
  assert.deepEqual(Object.keys(kept), [claudeA, claudeB]);
  assert.deepEqual(kept[claudeA].limits.windows, [{ id: "7d", used: 0.4, resetsAt: null }]);
  assert.equal(kept[claudeB].fail.key, "status.limitsNoFile");
  rmSync(join(home, ".claude.json"));
  const again = await accountLimits(port, home, accounts, kept, NOW + 1000);
  assert.equal(again[claudeA], kept[claudeA], "within a minute nothing is read");
  kept = await accountLimits(port, home, accounts, kept, NOW + 60000);
  assert.equal(kept[claudeA].fail.key, "status.limitsNoFile");
  assert.deepEqual(kept[claudeA].limits.windows, [{ id: "7d", used: 0.4, resetsAt: null }]);
}

// An account folder that is a link, led to another account after the folders were found: its
// limits are read in the folder found (its real path), the account they are kept for, not in the
// one the link leads to now.
{
  const one = join(base, "account-one"), two = join(base, "account-two"), link = join(base, "account-link");
  for (const [dir, used] of [[one, 40], [two, 90]]) {
    mkdirSync(dir);
    writeFileSync(join(dir, ".claude.json"), `{\n  "cachedUsageUtilization": {"fetchedAtMs": 1764000000000, "utilization": {"five_hour": null, "seven_day": {"utilization": ${used}, "resets_at": null}}},\n  "oauthAccount": {"planDisplayName": "Max"}\n}\n`);
  }
  symlinkSync(one, link);
  const found = { kind: "claude", path: link, real: realpathSync(link), sessions: null, projects: null };
  rmSync(link);
  symlinkSync(two, link);
  const kept = await accountLimits(port, home, [found], null, NOW);
  assert.deepEqual(kept[link].limits.windows, [{ id: "7d", used: 0.4, resetsAt: null }]);
}

// The same for the index: a Claude session is the account's whose folder found holds its
// session-env, and a Codex session's the folder's that was signed in to its account when found,
// wherever the links lead by the time the helper runs.
{
  const there = join(base, "moved");
  const dirOf = (name) => join(there, name);
  for (const dir of ["claude-one/projects/-work-app", "claude-one/session-env/moved", "claude-two/projects", "claude-two/session-env", "codex-one/sessions", "codex-one/archived_sessions", "codex-two/sessions"]) mkdirSync(dirOf(dir), { recursive: true });
  for (const id of ["one", "two"]) writeFileSync(dirOf(`codex-${id}/auth.json`), JSON.stringify({ tokens: { account_id: "moved-" + id, access_token: "x" } }));
  lines(dirOf("claude-one/projects/-work-app/moved.jsonl"), [answer({ session: "moved", id: "mv", request: "rv", at: T })]);
  lines(dirOf("codex-one/sessions/rollout-2026-12-01T10-00-00-mv.jsonl"), [meta("mv", T, "moved-one"), counted(T, 30, LIMITS)]);
  lines(dirOf("codex-one/archived_sessions/rollout-2026-12-01T10-01-00-ma.jsonl"), [meta("ma", T, "moved-one"), counted(T, 12)]);
  const link = { claude: dirOf(".claude"), codex: dirOf(".codex") };
  for (const kind of ["claude", "codex"]) symlinkSync(dirOf(kind + "-one"), link[kind]);
  const found = (await readAccounts({ exec: execReal }, there, null)).accounts;
  assert.deepEqual(found.map((one) => one.path), [link.claude, link.codex]);
  for (const kind of ["claude", "codex"]) { rmSync(link[kind]); symlinkSync(dirOf(kind + "-two"), link[kind]); }
  // The helper's clock is its next argument.
  const at = { ...port, exec: (command, args, options) => execReal(command, [...args, String(NOW)], options) };
  const { usage, fail } = await readUsage(at, join(there, "index.json"), found, null);
  assert.equal(fail, null);
  assert.deepEqual(usage.sessions.map((one) => [one.account, one.tokens]), [[link.claude, 2000], [link.codex, 30], [link.codex, 12]]);
  assert.deepEqual(usage.accounts.map((one) => [one.path, one.other, one.limits?.raw.plan_type ?? null]), [[link.claude, false, null], [link.codex, false, "prolite"]]);
}

assert.ok(!existsSync(indexFile + ".tmp-" + process.pid));
// The chart's days start at the earlier of the day the index began and the first day it counts,
// at most USAGE_DAYS back: the days it watched with nothing used are days of zero.
{
  const empty = join(base, "empty");
  mkdirSync(join(empty, ".claude", "projects"), { recursive: true });
  const list = JSON.stringify([{ kind: "claude", path: join(empty, ".claude"), sessions: null, projects: join(empty, ".claude", "projects") }]);
  const file = join(empty, "index.json");
  assert.equal(run({ file, list }).days.length, 1, "made today");
  const later = run({ file, list, now: NOW + 5 * DAY });
  assert.deepEqual(later.days, Array.from({ length: 6 }, () => [0, 0, 0]), "five days watched and today");
  assert.equal(run({ file, list, now: NOW + 40 * DAY }).days.length, 30);
}

console.log("ok");
