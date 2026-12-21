// bun codex-session.test.mjs: finding a Codex session's rollout from its process and reading
// it. The rollouts are real files under a temporary home, held open by a real process so lsof
// lists them, and read by the readers' sh scripts; their lines are Codex's shapes cut down by
// hand, with made-up ids and values.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, realpathSync, symlinkSync, writeFileSync, appendFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { readAccounts } from "./agent-accounts.js";
import { findRollout, readRollout, takeRollout, limitsOf, headOf, planName } from "./codex-session.js";

const home = realpathSync(tempDir("codex-session-"));
const day = join(home, ".codex", "sessions", "2026", "12", "01");
mkdirSync(day, { recursive: true });
// A second account folder whose sessions/ is the first one's, through a link.
mkdirSync(join(home, ".codex-2"));
symlinkSync(join(home, ".codex", "sessions"), join(home, ".codex-2", "sessions"));

const T0 = Date.parse("2026-12-01T10:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();
const meta = (id, source) => JSON.stringify({ timestamp: iso(T0), type: "session_meta",
  payload: { id, timestamp: iso(T0), cwd: "/work/app", cli_version: "0.180.0", source, base_instructions: { text: "x".repeat(2000) } } });
const turn = (model, effort, at) => JSON.stringify({ timestamp: iso(at), type: "turn_context", payload: { turn_id: "t", cwd: "/work/app", model, effort } });
const used = (input, cached, output) => ({ input_tokens: input, cached_input_tokens: cached, cache_write_input_tokens: 0, output_tokens: output, reasoning_output_tokens: 0, total_tokens: input + output });
const response = (model, at, last, total, limits) => [
  JSON.stringify({ timestamp: iso(at), type: "token_usage_record", payload: { model, usage: last, thread_token_usage: total } }),
  JSON.stringify({ timestamp: iso(at), type: "event_msg", payload: { type: "token_count",
    info: { total_token_usage: total, last_token_usage: last, model_context_window: 258400 }, rate_limits: limits } }),
];
const weekly = (percent) => ({ limit_id: "codex", primary: { used_percent: percent, window_minutes: 10080, resets_at: 1796000000 }, secondary: null, plan_type: "pro" });
const lines = (...all) => `${all.flat().join("\n")}\n`;

const own = join(day, "rollout-2026-12-01T10-00-00-0000aaaa-0000-7000-8000-000000000001.jsonl");
const guardian = join(day, "rollout-2026-12-01T10-00-05-0000aaaa-0000-7000-8000-000000000002.jsonl");
writeFileSync(own, lines(meta("s-own", "cli"), turn("gpt-test-1", "high", T0 + 1000),
  response("gpt-test-1", T0 + 5000, used(30000, 0, 200), used(30000, 0, 200), weekly(11))));
writeFileSync(guardian, lines(meta("s-guardian", { subagent: { other: "guardian" } }), turn("gpt-test-mini", "low", T0 + 6000)));

let execs = 0;
const exec = async (command, args, options) => {
  execs++;
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout, env: options?.env ?? process.env });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
const port = { exec };

// A process that holds the files open, as codex holds its rollouts; ended by its own pid.
const holders = [];
async function hold(...paths) {
  const redirects = paths.map((_, i) => `${i + 3}>>"$${i + 1}"`).join(" ");
  const child = spawn("/bin/sh", ["-c", `exec ${redirects} sleep 60`, "sh", ...paths], { stdio: "ignore" });
  holders.push(child);
  // Until lsof lists the last one.
  for (let i = 0; i < 100; i++) {
    const listed = spawnSync("lsof", ["-p", String(child.pid), "-Fn"], { encoding: "utf8" }).stdout ?? "";
    if (paths.every((path) => listed.includes(realpathSync(path)))) return child.pid;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("the holder never opened its files");
}
const release = (pid) => holders.find((child) => child.pid === pid)?.kill();

try {
  const accounts = (await readAccounts(port, home, null)).accounts;
  assert.deepEqual(accounts.map((one) => [one.kind, one.path, one.sessions]),
    [["codex", join(home, ".codex"), join(home, ".codex", "sessions")], ["codex", join(home, ".codex-2"), join(home, ".codex", "sessions")]],
    "two account folders, one sessions/ through a link");

  // The process holds its own rollout and a sub-agent's: its own is the one with source "cli",
  // found once, in the first account folder that holds it.
  const pid = await hold(own, guardian);
  execs = 0;
  const found = await findRollout(port, accounts, pid, null);
  assert.equal(found.ok, true);
  assert.deepEqual(found.session, { account: join(home, ".codex"), path: own, id: "s-own", version: "0.180.0", turn: { model: "gpt-test-1", effort: "high" } });
  assert.equal(execs, 2, "lsof, then the first lines");
  assert.deepEqual(Object.keys(found.heads).sort(), [guardian, own].sort());
  // Opened through the linked folder: lsof gives the real path, the same rollout and account.
  const viaLink = await hold(own.replace("/.codex/", "/.codex-2/"));
  assert.deepEqual([(await findRollout(port, accounts, viaLink, null)).session?.path, (await findRollout(port, accounts, viaLink, null)).session?.account], [own, join(home, ".codex")]);
  release(viaLink);
  // Read again: the first lines already met aren't read again.
  execs = 0;
  const again = await findRollout(port, accounts, pid, found.heads);
  assert.deepEqual([again.session.path, execs], [own, 1]);

  // The rollout's tail: the model, effort, the session's tokens, the last response's context
  // against the window, when it came, and the limits it carried.
  let read = await readRollout(port, own, null);
  let record = takeRollout(null, read.chunk);
  assert.deepEqual(record.turn, { model: "gpt-test-1", effort: "high" });
  assert.equal(record.model, "gpt-test-1");
  assert.deepEqual(record.usage, { at: T0 + 5000, tokens: 30200, context: 30200, window: 258400 });
  assert.deepEqual(limitsOf(record.limits), { windows: [{ id: "7d", used: 0.11, resetsAt: 1796000000 * 1000 }], plan: "Pro 200", fetchedAt: T0 + 5000 });

  // Lines added since: only they are read; a new turn's model and effort, the running totals.
  const before = statSync(own).size;
  appendFileSync(own, lines(turn("gpt-test-2", "xhigh", T0 + 60000),
    response("gpt-test-2", T0 + 65000, used(40000, 30000, 500), used(70000, 30000, 700), { ...weekly(12), primary: { ...weekly(12).primary }, secondary: { used_percent: 40, window_minutes: 300, resets_at: 1795000000 } })));
  read = await readRollout(port, own, record);
  assert.equal(read.chunk.from, before, "from where the last read stopped");
  record = takeRollout(record, read.chunk);
  assert.deepEqual([record.turn.effort, record.model, record.usage.tokens, record.usage.context], ["xhigh", "gpt-test-2", 70700, 40500]);
  // Both windows, the shorter first, named by their length.
  assert.deepEqual(limitsOf(record.limits).windows.map((one) => [one.id, one.used]), [["5h", 0.4], ["7d", 0.12]]);
  // A token_count with no rate_limits keeps the ones before; one without info keeps the usage.
  appendFileSync(own, lines(JSON.stringify({ timestamp: iso(T0 + 70000), type: "event_msg", payload: { type: "token_count", info: null, rate_limits: null } })));
  record = takeRollout(record, (await readRollout(port, own, record)).chunk);
  assert.deepEqual([record.usage.tokens, limitsOf(record.limits).windows.length], [70700, 2]);

  // A read that starts in the middle of a big rollout skips the line it cut.
  const text = `cut line"}\n${lines(response("gpt-test-2", T0 + 80000, used(1, 0, 1), used(9, 0, 9), null))}`;
  const tail = takeRollout(null, { inode: "7", size: 10 + text.length, from: 10, text });
  assert.deepEqual([tail.usage.tokens, tail.limits], [18, null]);

  // Limits in a shape it doesn't know: none, not a guess.
  assert.equal(limitsOf({ at: T0, raw: { primary: { used_percent: "11" }, secondary: null } }), null);
  assert.equal(limitsOf(null), null);

  // Two of the session's own rollouts held at once (two "cli"): no session can be told.
  const other = join(day, "rollout-2026-12-01T11-00-00-0000aaaa-0000-7000-8000-000000000003.jsonl");
  writeFileSync(other, lines(meta("s-other", "cli")));
  const both = await hold(own, other);
  assert.deepEqual((await findRollout(port, accounts, both, null)).session, null);
  release(both);

  // A rollout outside every Codex account folder: not this computer's Codex records.
  const stray = join(home, "elsewhere", "rollout-2026-12-01T12-00-00-0000aaaa-0000-7000-8000-000000000004.jsonl");
  mkdirSync(join(home, "elsewhere"));
  writeFileSync(stray, lines(meta("s-stray", "cli")));
  const away = await hold(stray);
  assert.deepEqual((await findRollout(port, accounts, away, null)).session, null);
  // The person removed the account folder that holds it: none either.
  const kept = (await readAccounts(port, home, { remove: [join(home, ".codex")] })).accounts;
  assert.deepEqual((await findRollout(port, kept, pid, null)).session?.account, join(home, ".codex-2"), "the linked folder still reaches it");
  release(away);

  // A rollout whose first line isn't written yet is no session, and is read again next time.
  const fresh = join(day, "rollout-2026-12-01T13-00-00-0000aaaa-0000-7000-8000-000000000005.jsonl");
  writeFileSync(fresh, "");
  const starting = await hold(fresh);
  const early = await findRollout(port, accounts, starting, null);
  assert.deepEqual([early.session, early.heads], [null, {}]);
  writeFileSync(fresh, lines(meta("s-fresh", "cli")));
  assert.equal((await findRollout(port, accounts, starting, early.heads)).session.id, "s-fresh");

  // A rollout it can't read: a failure, not a guess.
  chmodSync(fresh, 0o000);
  const denied = await findRollout(port, accounts, starting, null);
  chmodSync(fresh, 0o600);
  assert.deepEqual([denied.ok, denied.msg.key], [false, "status.recordFailed"]);
  release(starting);

  // A process that is gone holds nothing: no session, no failure.
  release(pid);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const gone = await findRollout(port, accounts, pid, found.heads);
  assert.deepEqual([gone.ok, gone.session], [true, null]);

  // Without lsof: a failure that says so.
  const bare = { exec: (command, args, options) => exec(command, args, { ...options, env: { PATH: "/nonexistent" } }) };
  const nolsof = await findRollout(bare, accounts, process.pid, null);
  assert.deepEqual([nolsof.ok, nolsof.msg.args.detail], [false, "lsof is not on PATH"]);

  // A first line that is no session_meta, or a source left out: unknown, not "cli".
  assert.equal(headOf(JSON.stringify({ type: "event_msg" }), null), null);
  assert.equal(headOf(JSON.stringify({ type: "session_meta", payload: { id: "x" } }), null), null);
  assert.equal(headOf(meta("x", "exec"), null).cli, false);
} finally {
  for (const child of holders) child.kill();
}

// A plan id as Codex records it shows by the name Codex itself gives it; an id with no known
// name shows as recorded.
{
  const shown = ["free", "go", "plus", "pro", "prolite", "promax"].map(planName);
  assert.deepEqual(shown, ["Free", "Go", "Plus", "Pro 200", "Pro 100", "Pro 500"]);
  assert.deepEqual(["team", "business", "toString"].map(planName), ["team", "business", "toString"]);
  const raw = (plan_type) => ({ at: T0, raw: { primary: { used_percent: 5, window_minutes: 300, resets_at: null }, plan_type } });
  assert.deepEqual([limitsOf(raw("prolite")).plan, limitsOf(raw("enterprise")).plan, limitsOf(raw("")).plan, limitsOf(raw(undefined)).plan], ["Pro 100", "enterprise", null, null]);
}
console.log("ok");
