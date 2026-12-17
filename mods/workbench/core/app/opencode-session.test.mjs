// bun opencode-session.test.mjs: how an OpenCode terminal leads to its session in OpenCode's
// database, and what the Agent Section takes from the session. The find runs through sh as the mod
// does, with stand-in ps and lsof for the processes, on databases made with the real sqlite3 in a
// temporary folder: the tables and columns of OpenCode 2.5.1's, made-up values.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { makeDb, session, message, tokens, sql } from "../../../../tools/opencode-db.mjs";
import { findOpenCodeSession, argvOf, writesSessions } from "./opencode-session.js";
import { readerByKey } from "../domain/agent-readers.js";

const base = realpathSync(tempDir("opencode-session-"));
const home = join(base, "home");
const bin = join(base, "bin");
const empty = join(base, "empty");
mkdirSync(join(home, ".local", "share", "opencode"), { recursive: true });
mkdirSync(bin, { recursive: true });
mkdirSync(empty, { recursive: true });
const db = join(home, ".local", "share", "opencode", "opencode.db");
const reader = readerByKey("opencode");
// ps and lsof stand in for the real ones, printing what the test wrote: ps's own process's elapsed
// time (exit 1 with nothing while "gone" is there, a refusal while "denied" is), this user's
// processes, and their args; lsof the processes' folders.
writeFileSync(join(bin, "ps"), [
  "#!/bin/sh",
  "d=$(dirname \"$0\")",
  "case \"$*\" in",
  "  *'etime= -p'*) [ -f \"$d/gone\" ] && exit 1; [ -f \"$d/denied\" ] && { echo 'ps: Operation not permitted' >&2; exit 126; }; cat \"$d/etime\";;",
  "  *comm=*) cat \"$d/comm\";;",
  "  *args=*) cat \"$d/list\";;",
  "esac",
].join("\n") + "\n");
writeFileSync(join(bin, "lsof"), "#!/bin/sh\ncat \"$(dirname \"$0\")/cwds\"\n");
chmodSync(join(bin, "ps"), 0o755);
chmodSync(join(bin, "lsof"), 0o755);
const fake = (name, text) => writeFileSync(join(bin, name), text);
const flag = (name, on) => (on ? writeFileSync(join(bin, name), "") : rmSync(join(bin, name), { force: true }));
// procs: [pid, folder, args]; the first is the terminal's.
function processes(procs, etime = "01:40") {
  fake("etime", etime + "\n");
  fake("comm", procs.map(([pid]) => `${pid} /opt/opencode/bin/opencode\n`).join("") + "99 /bin/zsh\n");
  fake("list", procs.map(([pid, , args]) => `${pid} ${etime} ${args}\n`).join(""));
  fake("cwds", procs.map(([pid, cwd]) => `p${pid}\nfcwd\nn${cwd}\n`).join(""));
}
// The query runs without sqlite3 on its PATH while noSqlite is set.
let noSqlite = false;
const exec = async (command, args, options) => {
  const PATH = noSqlite && args[1].includes("sqlite3 -init") ? empty : `${bin}:${process.env.PATH}`;
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout, env: { ...process.env, PATH } });
  if (r.error) throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
const port = { exec };
const T0 = 1797400000000;
const cwd = join(base, "repo");
const ME = 4242;
const TUI = ["/opt/opencode/bin/opencode"];
const find = (kept, now, argv = TUI, at = home) => findOpenCodeSession(port, reader, at, ME, argv, kept, now);
const assistant = (model, at, t) => ({ agent: "build", model, content: [], ...(t ? { tokens: t } : {}), time: { created: at, ...(t ? { completed: at + 2000 } : {}) } });
const OPUS = { id: "claude-opus-5-5", providerID: "anthropic", variant: "high" };

// The argv as OpenCode 2.5.1's parser reads it (packages/cli-rs/crates/cli/src/parse.rs): the
// session --session or -s names, inline values of long and short flags, a boolean's literal value,
// --continue (-c), --server, run's --worktree (-w), a subcommand, and a flag's word taken for no command.
const ROOT0 = { command: null, session: null, fork: false, continued: false, server: null, worktree: null };
assert.deepEqual(argvOf(["-s", "ses_1"]), { ...ROOT0, session: "ses_1" });
assert.deepEqual(argvOf(["-s=ses_a"]), { ...ROOT0, session: "ses_a" });
assert.deepEqual(argvOf(["--session=ses_2"]), { ...ROOT0, session: "ses_2" });
assert.deepEqual(argvOf(["--prompt", "run", "/some/dir"]), ROOT0);
assert.deepEqual(argvOf(["serve", "--service"]).command, "serve");
assert.deepEqual(argvOf(["--log-level", "debug", "run"]).command, "run");
assert.deepEqual(argvOf(["run", "-s", "ses_3", "fix it"]), { ...ROOT0, command: "run", session: "ses_3" });
assert.deepEqual(argvOf(["run", "-s", "ses_a", "--fork=false"]), { ...ROOT0, command: "run", session: "ses_a" });
assert.deepEqual(argvOf(["run", "-s", "ses_a", "--fork", "false"]), { ...ROOT0, command: "run", session: "ses_a" });
assert.deepEqual(argvOf(["run", "--fork", "-s", "ses_a"]), { ...ROOT0, command: "run", session: "ses_a", fork: true });
assert.deepEqual(argvOf(["mini", "--no-fork", "-c"]), { ...ROOT0, command: "mini", continued: true });
assert.deepEqual(argvOf(["-cs", "ses_x"]), { ...ROOT0, session: "ses_x", continued: true });
assert.deepEqual(argvOf(["-c", "false"]), ROOT0);
assert.deepEqual(argvOf(["--server=http://h:4096"]), { ...ROOT0, server: "http://h:4096" });
assert.deepEqual(argvOf(["run", "--server", "http://h:4096", "hi"]), { ...ROOT0, command: "run", server: "http://h:4096" });
assert.deepEqual(argvOf(["run", "-w", "fix it"]), { ...ROOT0, command: "run", worktree: "" });
assert.deepEqual(argvOf(["run", "--worktree=feat"]), { ...ROOT0, command: "run", worktree: "feat" });
assert.deepEqual(argvOf(["--", "-s", "x"]), ROOT0);
// A neighbour seen by ps: its args are one text, so only a non-writing subcommand right after the
// program word clears it; anything else may write sessions.
assert.deepEqual([writesSessions("/opt/opencode/bin/opencode serve --port 1"), writesSessions("opencode session list"),
  writesSessions("opencode --prompt please serve lunch"), writesSessions("opencode"), writesSessions("opencode run hi")], [false, false, true, true, true]);

// No database yet: no session and no reason, so "first message" stands.
processes([[ME, cwd, "opencode"]]);
let r = await find(null, T0 + 100000);
assert.deepEqual([r.ok, r.session, r.unrecorded], [true, null, undefined]);

makeDb(db);
// The process started at T0 - 1000 (elapsed 1:40 at T0 + 100 s, less a second for ps's whole seconds).
session(db, { id: "ses_old", directory: cwd, updated: T0 - 5000, tokens: [9, 9, 9, 9, 9] });
session(db, { id: "ses_a", directory: cwd, updated: T0 + 50000, tokens: [180, 35, 5, 1300, 200], model: { id: "gpt-test-1", providerID: "x" } });
session(db, { id: "ses_c", directory: cwd, parent: "ses_a", updated: T0 + 52000, tokens: [10, 1, 0, 0, 0] });
session(db, { id: "ses_g", directory: cwd, parent: "ses_c", updated: T0 + 53000, tokens: [4, 0, 0, 0, 0] });
session(db, { id: "ses_arch", directory: cwd, updated: T0 + 60000, archived: T0 + 60000 });
session(db, { id: "ses_other", directory: join(base, "other"), updated: T0 + 70000, tokens: [1, 0, 0, 0, 0] });
message(db, "ses_a", 1, "user", { text: "secret prompt", time: { created: T0 + 9000 } });
message(db, "ses_a", 2, "assistant", assistant(OPUS, T0 + 10000, tokens(100, 20, 5, 1000, 200)));
message(db, "ses_a", 3, "compaction", { status: "completed", reason: "auto", summary: "s", tokens: tokens(30, 5, 0, 0, 0), time: { created: T0 + 20000 } });
const four = message(db, "ses_a", 4, "assistant", assistant(OPUS, T0 + 30000, tokens(50, 10, 0, 300, 0)));
message(db, "ses_a", 5, "assistant", assistant({ ...OPUS, variant: "max" }, T0 + 40000, null));

// The newest top-level, unarchived session of the folder updated since the process started.
r = await find(null, T0 + 100000);
assert.deepEqual(r.session, { path: db, id: "ses_a" });
assert.deepEqual(r.pick, { pid: ME, since: T0 - 1000, session: "ses_a", neighbour: false });
// The last response's model and variant; the context of the last response with tokens after the
// compaction: 50 + 10 + 300; the time it started (it didn't complete); the tokens of ses_a and its
// sub-agents' sessions two deep: 1,720 + 11 + 4.
assert.deepEqual({ ...r.record, stamp: undefined }, { stamp: undefined, model: { model: "claude-opus-5-5", provider: "anthropic" }, effort: "max",
  context: 360, contextModel: "claude-opus-5-5", at: T0 + 40000, tokens: 1735 });
// The same stamp: nothing read again.
const first = r;
r = await find({ pick: first.pick, id: "ses_a", stamp: first.record.stamp }, T0 + 110000);
assert.deepEqual([r.session?.id, r.record], ["ses_a", undefined]);
// A sub-agent's session that changes changes the stamp.
session(db, { id: "ses_g", directory: cwd, parent: "ses_c", updated: T0 + 120000, tokens: [6, 0, 0, 0, 0] });
r = await find({ pick: first.pick, id: "ses_a", stamp: first.record.stamp }, T0 + 130000);
assert.equal(r.record?.tokens, 1737);
// A revert back to the response after the compaction: no response with tokens before it, so no context.
session(db, { id: "ses_a", directory: cwd, updated: T0 + 140000, tokens: [180, 35, 5, 1300, 200], revert: { messageID: four } });
r = await find({ pick: first.pick, id: "ses_a", stamp: first.record.stamp }, T0 + 150000);
assert.deepEqual([r.record?.context, r.record?.contextModel], [null, null]);
session(db, { id: "ses_a", directory: cwd, updated: T0 + 140000, tokens: [180, 35, 5, 1300, 200] });

// Another OpenCode in the folder: none picked and the reason kept, the session picked before kept
// for later. A server, or an OpenCode in another folder, isn't one.
processes([[ME, cwd, "opencode"], [5001, cwd, "/opt/opencode/bin/opencode serve --service"], [5002, join(base, "other"), "opencode"]]);
r = await find({ pick: first.pick, id: "ses_a", stamp: "" }, T0 + 160000);
assert.deepEqual([r.session?.id, r.unrecorded], ["ses_a", undefined]);
processes([[ME, cwd, "opencode"], [5003, cwd, "/opt/opencode/bin/opencode --prompt hi"]]);
const crowded = await find({ pick: r.pick, id: "ses_a", stamp: "" }, T0 + 170000);
assert.deepEqual([crowded.session, crowded.unrecorded, crowded.pick], [null, { why: "crowded", count: 2 }, { pid: ME, since: null, session: "ses_a", neighbour: true }]);
// The neighbour writes a session of the folder, then ends: it isn't taken; the one picked before stays.
session(db, { id: "ses_n", directory: cwd, updated: T0 + 180000 });
processes([[ME, cwd, "opencode"]]);
r = await find({ pick: crowded.pick, id: null, stamp: null }, T0 + 190000);
assert.deepEqual([r.session?.id, r.pick.since], ["ses_a", T0 + 190000]);
// A neighbour was seen since the pick: the session picked stays while it is unarchived in the
// folder, a newer one beside it too, as another client may have written it and ended between two
// reads.
session(db, { id: "ses_b", directory: cwd, updated: T0 + 200000 });
r = await find({ pick: r.pick, id: "ses_a", stamp: "x" }, T0 + 210000);
assert.equal(r.session?.id, "ses_a");
// Archived, it no longer stands: the newest session changed since the neighbour left is taken,
// not the neighbour's.
session(db, { id: "ses_a", directory: cwd, updated: T0 + 140000, tokens: [180, 35, 5, 1300, 200], archived: T0 + 205000 });
r = await find({ pick: r.pick, id: "ses_a", stamp: "x" }, T0 + 210000);
assert.equal(r.session?.id, "ses_b");
session(db, { id: "ses_a", directory: cwd, updated: T0 + 140000, tokens: [180, 35, 5, 1300, 200] });
// Another process in the terminal starts afresh from its own start.
processes([[ME, cwd, "opencode"]], "00:05");
r = await find({ pick: { pid: 1, since: 0, session: "ses_a" }, id: null, stamp: null }, T0 + 200000 + 5000);
assert.deepEqual([r.session?.id, r.pick.since], ["ses_b", T0 + 200000 - 1000]);

// No other OpenCode seen in the folder since the pick: a top-level unarchived session of the folder
// written later than the one picked is taken, so the TUI's new session, or one it switches to and
// writes to, is followed. Once a neighbour is seen, the pick stays for the process, after the
// neighbour ends too.
{
  const dir = join(base, "follow");
  // Started at T0 + 489 s: 10 s elapsed at T0 + 500 s, less a second.
  processes([[ME, dir, "opencode"]], "00:10");
  session(db, { id: "ses_f0", directory: dir, updated: T0 + 400000 });
  session(db, { id: "ses_f1", directory: dir, updated: T0 + 495000 });
  let f = await find(null, T0 + 500000);
  assert.deepEqual([f.session?.id, f.pick], ["ses_f1", { pid: ME, since: T0 + 489000, session: "ses_f1", neighbour: false }]);
  // A new session in the TUI, written to: followed.
  session(db, { id: "ses_f2", directory: dir, updated: T0 + 510000 });
  f = await find({ pick: f.pick, id: "ses_f1", stamp: "x" }, T0 + 520000);
  assert.deepEqual([f.session?.id, f.pick.session], ["ses_f2", "ses_f2"]);
  // Back on ses_f1 and written to: followed back. A child session newer than both isn't a candidate.
  session(db, { id: "ses_f1", directory: dir, updated: T0 + 530000 });
  session(db, { id: "ses_f1c", directory: dir, parent: "ses_f1", updated: T0 + 535000 });
  f = await find({ pick: f.pick, id: "ses_f2", stamp: "x" }, T0 + 540000);
  assert.equal(f.session?.id, "ses_f1");
  // Another OpenCode comes: none while it runs, the pick kept and the neighbour remembered.
  processes([[ME, dir, "opencode"], [5005, dir, "opencode"]], "00:10");
  const busy = await find({ pick: f.pick, id: "ses_f1", stamp: "x" }, T0 + 550000);
  assert.deepEqual([busy.session, busy.pick], [null, { pid: ME, since: null, session: "ses_f1", neighbour: true }]);
  // It writes ses_f3 and ends; a session written after it left isn't followed either.
  session(db, { id: "ses_f3", directory: dir, updated: T0 + 555000 });
  processes([[ME, dir, "opencode"]], "00:10");
  f = await find({ pick: busy.pick, id: null, stamp: null }, T0 + 560000);
  assert.deepEqual([f.session?.id, f.pick], ["ses_f1", { pid: ME, since: T0 + 560000, session: "ses_f1", neighbour: true }]);
  session(db, { id: "ses_f4", directory: dir, updated: T0 + 570000 });
  f = await find({ pick: f.pick, id: "ses_f1", stamp: "x" }, T0 + 580000);
  assert.equal(f.session?.id, "ses_f1");
}
// A neighbour seen before anything was picked: once it ends, the first pick is a session changed
// since then, and a later one is followed.
{
  const dir = join(base, "follow-late");
  processes([[ME, dir, "opencode"], [5006, dir, "opencode"]], "00:10");
  session(db, { id: "ses_l0", directory: dir, updated: T0 + 495000 });
  const busy = await find(null, T0 + 500000);
  assert.deepEqual([busy.session, busy.pick], [null, { pid: ME, since: null, session: null, neighbour: false }]);
  processes([[ME, dir, "opencode"]], "00:10");
  session(db, { id: "ses_l1", directory: dir, updated: T0 + 515000 });
  let f = await find({ pick: busy.pick, id: null, stamp: null }, T0 + 510000);
  assert.deepEqual([f.session?.id, f.pick], ["ses_l1", { pid: ME, since: T0 + 510000, session: "ses_l1", neighbour: false }]);
  session(db, { id: "ses_l2", directory: dir, updated: T0 + 525000 });
  f = await find({ pick: f.pick, id: "ses_l1", stamp: "x" }, T0 + 530000);
  assert.equal(f.session?.id, "ses_l2");
}
// The session --session names, or --continue takes, is the first pick; a session of the folder
// written later than it, and since the start, is followed as well. One older than the start isn't.
{
  const dir = join(base, "follow-named");
  const named = ["/opt/opencode/bin/opencode", "-s", "ses_m0"];
  processes([[ME, dir, "opencode -s ses_m0"]], "00:10");
  session(db, { id: "ses_m0", directory: dir, updated: T0 + 100000 });
  session(db, { id: "ses_m1", directory: dir, updated: T0 + 300000 });
  let f = await find(null, T0 + 500000, named);
  assert.deepEqual([f.session?.id, f.pick], ["ses_m0", { pid: ME, since: T0 + 489000, session: "ses_m0", neighbour: false }]);
  f = await find({ pick: f.pick, id: "ses_m0", stamp: "x" }, T0 + 505000, named);
  assert.equal(f.session?.id, "ses_m0");
  session(db, { id: "ses_m2", directory: dir, updated: T0 + 510000 });
  f = await find({ pick: f.pick, id: "ses_m0", stamp: "x" }, T0 + 520000, named);
  assert.equal(f.session?.id, "ses_m2");
  // With a neighbour from the first read, the named session stays.
  processes([[ME, dir, "opencode -s ses_m0"], [5007, dir, "opencode"]], "00:10");
  f = await find(null, T0 + 530000, named);
  assert.deepEqual([f.session?.id, f.pick.neighbour], ["ses_m0", true]);
  processes([[ME, dir, "opencode -s ses_m0"]], "00:10");
  f = await find({ pick: f.pick, id: "ses_m0", stamp: "x" }, T0 + 540000, named);
  assert.equal(f.session?.id, "ses_m0");

  const cdir = join(base, "follow-continue");
  const continued = ["/opt/opencode/bin/opencode", "--continue"];
  processes([[ME, cdir, "opencode --continue"]], "00:10");
  session(db, { id: "ses_q0", directory: cdir, updated: T0 + 100000 });
  f = await find(null, T0 + 500000, continued);
  assert.deepEqual([f.session?.id, f.pick.since], ["ses_q0", 0]);
  session(db, { id: "ses_q1", directory: cdir, updated: T0 + 510000 });
  f = await find({ pick: f.pick, id: "ses_q0", stamp: "x" }, T0 + 520000, continued);
  assert.equal(f.session?.id, "ses_q1");
}

// --session names the session, beside a neighbour too; with --fork it names none.
processes([[ME, cwd, "opencode -s ses_other"], [5003, cwd, "opencode"]]);
r = await find(null, T0 + 300000, ["/opt/opencode/bin/opencode", "-s", "ses_other"]);
assert.deepEqual([r.session?.id, r.unrecorded], ["ses_other", undefined]);
r = await find(null, T0 + 300000, ["/opt/opencode/bin/opencode", "run", "-s", "ses_other", "--fork"]);
assert.deepEqual(r.unrecorded, { why: "crowded", count: 2 });
// -s=<id> and --fork=false name it too.
r = await find(null, T0 + 300000, ["/opt/opencode/bin/opencode", "run", "-s=ses_other", "--fork=false", "hi"]);
assert.deepEqual([r.session?.id, r.unrecorded], ["ses_other", undefined]);
// A neighbour whose args ps can't split for sure (a quoted prompt holding "serve") counts.
processes([[ME, cwd, "opencode"], [5004, cwd, "/opt/opencode/bin/opencode --prompt please serve lunch"]]);
r = await find(null, T0 + 300000);
assert.deepEqual(r.unrecorded, { why: "crowded", count: 2 });

// --continue opens the folder's newest top-level unarchived session, one older than the process
// too; the TUI's --continue wins over its --session (OpenCode's startup.rs run), run's --session
// over its --continue (target.rs select_session).
{
  const dir = join(base, "cont");
  session(db, { id: "ses_k1", directory: dir, updated: T0 - 90000 });
  session(db, { id: "ses_k2", directory: dir, updated: T0 - 80000 });
  session(db, { id: "ses_k3", directory: dir, updated: T0 - 70000, archived: T0 - 70000 });
  session(db, { id: "ses_k4", directory: dir, parent: "ses_k2", updated: T0 - 60000 });
  processes([[ME, dir, "opencode -c"]], "00:01");
  r = await find(null, T0 + 1000, ["/opt/opencode/bin/opencode", "--continue"]);
  assert.deepEqual([r.session?.id, r.pick.session, r.pick.since], ["ses_k2", "ses_k2", 0]);
  // Kept on the next read, as any pick.
  r = await find({ pick: r.pick, id: "ses_k2", stamp: "x" }, T0 + 2000, ["/opt/opencode/bin/opencode", "--continue"]);
  assert.equal(r.session?.id, "ses_k2");
  r = await find(null, T0 + 1000, ["/opt/opencode/bin/opencode", "-c", "-s", "ses_k1"]);
  assert.equal(r.session?.id, "ses_k2");
  r = await find(null, T0 + 1000, ["/opt/opencode/bin/opencode", "run", "-c", "-s", "ses_k1", "hi"]);
  assert.equal(r.session?.id, "ses_k1");
  // Forking the continued one makes a new session: none of the folder changed since the start.
  r = await find(null, T0 + 1000, ["/opt/opencode/bin/opencode", "run", "-c", "--fork", "hi"]);
  assert.equal(r.session, null);
}

// Another server, or run's new worktree: the session isn't in this database or folder, so none
// is guessed and the reason is kept.
processes([[ME, cwd, "opencode"]]);
r = await find(null, T0 + 300000, ["/opt/opencode/bin/opencode", "--server", "http://h:4096"]);
assert.deepEqual([r.ok, r.session, r.unrecorded], [true, null, { why: "elsewhere", flag: "--server" }]);
r = await find(null, T0 + 300000, ["/opt/opencode/bin/opencode", "run", "-w", "hi"]);
assert.deepEqual([r.ok, r.session, r.unrecorded], [true, null, { why: "elsewhere", flag: "--worktree" }]);

// The stamp: OpenCode records usage without touching the session's time (projector.ts applyUsage),
// and ends a compaction by updating its message alone; both change it. It holds the session's id,
// so another session with the same times isn't taken for the one read before.
{
  const dir = join(base, "stamp");
  processes([[ME, dir, "opencode"]]);
  session(db, { id: "ses_s1", directory: dir, updated: T0 + 1000, tokens: [10, 0, 0, 0, 0] });
  message(db, "ses_s1", 1, "assistant", assistant(OPUS, T0 + 500, tokens(10, 0, 0, 0, 0)), { created: T0 + 500 });
  message(db, "ses_s1", 2, "compaction", { status: "running", reason: "auto", time: { created: T0 + 600 } }, { created: T0 + 600 });
  const one = await find(null, T0 + 2000);
  assert.deepEqual([one.session?.id, one.record?.tokens, one.record?.context], ["ses_s1", 10, 10]);
  sql(db, "UPDATE session_v2 SET tokens_input = 25 WHERE id = 'ses_s1';");
  const used = await find({ pick: one.pick, id: "ses_s1", stamp: one.record.stamp }, T0 + 3000);
  assert.equal(used.record?.tokens, 25);
  sql(db, `UPDATE session_message SET time_updated = ${T0 + 700}, data = json_set(data, '$.status', 'completed') WHERE id = 'ses_s1-2';`);
  const compacted = await find({ pick: used.pick, id: "ses_s1", stamp: used.record.stamp }, T0 + 4000);
  assert.deepEqual([compacted.record !== undefined, compacted.record?.context], [true, null]);
  // ses_s2 has ses_s1's times and tokens; the read before was ses_s1's.
  session(db, { id: "ses_s2", directory: dir, updated: T0 + 1000, tokens: [25, 0, 0, 0, 0] });
  message(db, "ses_s2", 1, "assistant", assistant(OPUS, T0 + 500, tokens(10, 0, 0, 0, 0)), { created: T0 + 500 });
  message(db, "ses_s2", 2, "compaction", { status: "completed", reason: "auto", time: { created: T0 + 600 } }, { created: T0 + 600, updated: T0 + 700 });
  const other = await find({ pick: null, id: "ses_s1", stamp: compacted.record.stamp }, T0 + 4000, ["/opt/opencode/bin/opencode", "-s", "ses_s2"]);
  assert.deepEqual([other.session?.id, other.record?.model?.model, other.record?.tokens], ["ses_s2", "claude-opus-5-5", 25]);
}
// A named session that isn't written yet: none.
processes([[ME, cwd, "opencode"]]);
r = await find(null, T0 + 300000, ["/opt/opencode/bin/opencode", "--session=ses_new"]);
assert.deepEqual([r.ok, r.session], [true, null]);

// The process gone: no session, no pick.
flag("gone", true);
r = await find(null, T0 + 300000);
assert.deepEqual(r, { ok: true, session: null, pick: null });
flag("gone", false);

// Failures, told apart from "none": ps refused, no folder from lsof, a locked database, a file
// that isn't a database. Without sqlite3, the reason.
flag("denied", true);
r = await find(null, T0 + 300000);
assert.deepEqual([r.ok, r.msg.key], [false, "status.recordFailed"]);
assert.match(r.msg.args.detail, /not permitted/);
flag("denied", false);
fake("cwds", "");
r = await find(null, T0 + 300000);
assert.deepEqual([r.ok, r.msg.args.detail], [false, `lsof names no folder for ${ME}`]);
processes([[ME, cwd, "opencode"]]);
noSqlite = true;
r = await find(null, T0 + 300000);
assert.deepEqual([r.ok, r.session, r.unrecorded], [true, null, { why: "noSqlite" }]);
noSqlite = false;
{
  const holder = spawn("sqlite3", ["-init", "/dev/null", db], { stdio: ["pipe", "ignore", "ignore"] });
  holder.stdin.write("BEGIN EXCLUSIVE;\n");
  await new Promise((resolve) => setTimeout(resolve, 300));
  try {
    r = await find(null, T0 + 300000);
    assert.equal(r.ok, false);
    assert.match(r.msg.args.detail, /locked/);
  } finally {
    holder.stdin.end();
    await new Promise((resolve) => holder.on("close", resolve));
  }
}
const junkHome = join(base, "junk");
mkdirSync(join(junkHome, ".local", "share", "opencode"), { recursive: true });
writeFileSync(join(junkHome, ".local", "share", "opencode", "opencode.db"), "not a database\n".repeat(100));
r = await find(null, T0 + 300000, TUI, junkHome);
assert.equal(r.ok, false);
// A database whose folder can't be searched isn't "no database": the read fails.
const shut = join(home, ".local", "share", "opencode");
chmodSync(shut, 0o000);
try {
  r = await find(null, T0 + 300000);
  assert.deepEqual([r.ok, r.msg?.key], [false, "status.recordFailed"]);
} finally {
  chmodSync(shut, 0o755);
}
console.log("ok");
