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
import { INDEX_SCRIPT, INDEX_RULES, TODAY_ROWS, readUsage, usageDue, takeUsage, accountLimits, USAGE_MS, BEHIND_MS, BUSY_MS } from "./usage-index.js";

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
function run({ budget = 60000, file = indexFile, now = NOW, preload = null, list = folders } = {}) {
  const args = [...(preload ? ["-r", preload] : []), "-e", INDEX_SCRIPT, file, JSON.stringify(INDEX_RULES), list, String(budget), String(now)];
  const r = spawnSync("node", args, { encoding: "utf8", env });
  assert.equal(r.status, 0, r.stderr);
  const value = JSON.parse(r.stdout.trim());
  return value.broken ? value : takeUsage(value);
}
const rowOf = (usage, test) => usage.accounts.find(test);
const byPath = (path) => (one) => one.path === path;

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
assert.deepEqual(u.accounts.map((one) => [one.kind, one.path, one.other, one.unassigned]), [
  ["claude", claudeA, false, false], ["claude", claudeB, false, false], ["codex", codexA, false, false], ["codex", codexB, false, false],
  ["codex", null, true, false], ["claude", null, false, true], ["codex", null, false, true],
]);
{
  const a = rowOf(u, byPath(claudeA));
  // Today: a1, a2, the sub-agent's own (half the size) and the fork's own; a1 and a2 once each.
  assert.deepEqual([a.today[0], a.today[2]], [2000 + 2000 + 1000 + 2000, 0]);
  near(a.today[1], 3.5 * ONE, "account .claude today");
  assert.equal(a.week[0], 7000);
  assert.equal(a.month[0], 9000, "ten days ago is in 30 days, not in 7");
  assert.equal(a.all[0], 11000, "forty days ago only in all");
  const b = rowOf(u, byPath(claudeB));
  assert.deepEqual(b.today, [3000, 0, 3000], "a model with no list price: tokens, no dollars");
  const cx = rowOf(u, byPath(codexA));
  assert.deepEqual(cx.today, [250, 0, 250], "running totals count what they grew");
  assert.equal(cx.limits.raw.plan_type, "prolite");
  assert.equal(cx.limits.at, T + 2000, "the last limits");
  assert.deepEqual(rowOf(u, byPath(codexB)).all, [0, 0, 0]);
  assert.deepEqual(rowOf(u, (one) => one.other).today, [5, 0, 5]);
  const lostClaude = rowOf(u, (one) => one.unassigned && one.kind === "claude");
  assert.equal(lostClaude.today[0], 4000);
  const lostCodex = rowOf(u, (one) => one.unassigned && one.kind === "codex");
  assert.deepEqual([lostCodex.today[0], lostCodex.all[0]], [40, zstd ? 110 : 40], "the compressed rollout is read");
  assert.equal(u.total[0], 7000 + 3000 + 4000 + 250 + 40 + 5);
  // The last 30 days, oldest first, today last: every session but those of a Claude folder off
  // the list; a day with nothing is zero.
  assert.equal(u.days.length, 30);
  assert.deepEqual(u.days[29], u.total);
  assert.equal(u.days[19][0], 2000, "ten days ago");
  assert.deepEqual(u.days[18], [0, 0, 0]);
  assert.equal(u.skipped, 0);
}
// Today's sessions and projects, costliest first, then by tokens. A response copied into another
// record counts for the session its line names in the record read first, the newest: a1 and a2
// for the fork f, so a keeps only its sub-agent's own today.
assert.deepEqual(u.sessions.map((one) => [one.kind, one.project, one.tokens]), [
  ["claude", "/work/app", 6000], ["claude", "/work/site", 4000], ["claude", "/work/app", 1000], ["claude", "/work/app", 3000], ["codex", "/work/tool", 250], ["codex", "/work/tool", 40],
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
assert.equal(rowOf(u, byPath(claudeA)).today[0], 9000);
assert.equal(placeOf(fileA)[2], statSync(fileA).size, "read to its end");

// A line still being written (no line break yet) waits for the next run.
appendFileSync(fileA, answer({ session: "a", id: "m6", request: "r6", at: T + 400000 }));
u = run();
assert.equal(rowOf(u, byPath(claudeA)).today[0], 9000);
appendFileSync(fileA, "\n");
u = run();
assert.equal(rowOf(u, byPath(claudeA)).today[0], 11000);

// Deleted records: b's record and session-env go, its sums and its account stay, even when another
// account folder now holds a session-env of that id.
rmSync(fileB);
rmSync(join(claudeB, "session-env", "b"), { recursive: true });
mkdirSync(join(claudeA, "session-env", "b"), { recursive: true });
u = run();
assert.deepEqual(rowOf(u, byPath(claudeB)).today, [3000, 0, 3000]);
assert.equal(placeOf(fileB), undefined);

// A Claude account folder left out of the list keeps its own row after the folders, with the
// folder it was, apart from the Codex account no folder holds.
{
  const without = JSON.stringify(JSON.parse(folders).filter((one) => one.path !== claudeB));
  const left = run({ list: without });
  assert.deepEqual(left.accounts.map((one) => [one.kind, one.path, one.other, one.unassigned]), [
    ["claude", claudeA, false, false], ["codex", codexA, false, false], ["codex", codexB, false, false],
    ["claude", claudeB, true, false], ["codex", null, true, false], ["claude", null, false, true], ["codex", null, false, true],
  ]);
  assert.deepEqual(rowOf(left, (one) => one.other && one.kind === "claude").today, [3000, 0, 3000]);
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
assert.equal(rowOf(u, (one) => one.unassigned && one.kind === "claude").today[0], 6000);
const superseded = join(other, "c.jsonl.superseded-20261201T130000");
renameSync(moved, superseded);
u = run();
assert.equal(u.progress.read, 0);
assert.equal(placeOf(superseded)[2], statSync(superseded).size);
assert.equal(rowOf(u, (one) => one.unassigned && one.kind === "claude").today[0], 6000);

// An unassigned session whose account folder now holds its session-env alone takes that account.
mkdirSync(join(claudeA, "session-env", "c"), { recursive: true });
u = run();
assert.equal(rowOf(u, byPath(claudeA)).today[0], 17000);
assert.equal(rowOf(u, (one) => one.unassigned && one.kind === "claude"), undefined, "no row once nothing is unassigned");

// A Codex rollout compressed under another inode adds nothing: its session's totals were counted.
if (zstd) {
  writeFileSync(rolloutX + ".zst", zlib.zstdCompressSync(readFileSync(rolloutX)));
  rmSync(rolloutX);
  u = run();
  assert.deepEqual(rowOf(u, byPath(codexA)).today, [250, 0, 250]);
}

// A node without zstd skips compressed rollouts and says how many; a later node reads them.
const noZstd = join(base, "no-zstd.cjs");
writeFileSync(noZstd, "Object.defineProperty(require('zlib'), 'zstdDecompressSync', { value: undefined });\n");
if (zstd) {
  const fresh = join(base, "fresh", "usage-index.json");
  const partial = run({ file: fresh, preload: noZstd });
  assert.equal(partial.skipped, 2);
  assert.equal(rowOf(partial, byPath(codexA)).today[0], 0, "x is compressed now");
  const whole = run({ file: fresh });
  assert.equal(whole.skipped, 0);
  assert.equal(rowOf(whole, byPath(codexA)).today[0], 250);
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
