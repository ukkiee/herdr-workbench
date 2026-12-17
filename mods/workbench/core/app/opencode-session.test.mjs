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
import { makeDb, session, message, tokens } from "../../../../tools/opencode-db.mjs";
import { findOpenCodeSession, argvOf } from "./opencode-session.js";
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

// The argv: the session --session or -s names, a subcommand, and a flag's word taken for no command.
assert.deepEqual(argvOf(["-s", "ses_1"]), { command: null, session: "ses_1", fork: false });
assert.deepEqual(argvOf(["--session=ses_2", "--fork"]), { command: null, session: "ses_2", fork: true });
assert.deepEqual(argvOf(["--prompt", "run", "/some/dir"]), { command: null, session: null, fork: false });
assert.deepEqual(argvOf(["serve", "--service"]).command, "serve");
assert.deepEqual(argvOf(["run", "-s", "ses_3", "fix it"]), { command: "run", session: "ses_3", fork: false });
assert.deepEqual(argvOf(["--", "-s", "x"]), { command: null, session: null, fork: false });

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
assert.deepEqual(r.pick, { pid: ME, since: T0 - 1000, session: "ses_a" });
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
assert.deepEqual([crowded.session, crowded.unrecorded, crowded.pick], [null, { why: "crowded", count: 2 }, { pid: ME, since: null, session: "ses_a" }]);
// The neighbour writes a session of the folder, then ends: it isn't taken; the one picked before stays.
session(db, { id: "ses_n", directory: cwd, updated: T0 + 180000 });
processes([[ME, cwd, "opencode"]]);
r = await find({ pick: crowded.pick, id: null, stamp: null }, T0 + 190000);
assert.deepEqual([r.session?.id, r.pick.since], ["ses_a", T0 + 190000]);
// A session of the folder written after that is this process's.
session(db, { id: "ses_b", directory: cwd, updated: T0 + 200000 });
r = await find({ pick: r.pick, id: "ses_a", stamp: "x" }, T0 + 210000);
assert.equal(r.session?.id, "ses_b");
// Another process in the terminal starts afresh from its own start.
processes([[ME, cwd, "opencode"]], "00:05");
r = await find({ pick: { pid: 1, since: 0, session: "ses_a" }, id: null, stamp: null }, T0 + 200000 + 5000);
assert.deepEqual([r.session?.id, r.pick.since], ["ses_b", T0 + 200000 - 1000]);

// --session names the session, beside a neighbour too; with --fork it names none.
processes([[ME, cwd, "opencode -s ses_other"], [5003, cwd, "opencode"]]);
r = await find(null, T0 + 300000, ["/opt/opencode/bin/opencode", "-s", "ses_other"]);
assert.deepEqual([r.session?.id, r.unrecorded], ["ses_other", undefined]);
r = await find(null, T0 + 300000, ["/opt/opencode/bin/opencode", "-s", "ses_other", "--fork"]);
assert.deepEqual(r.unrecorded, { why: "crowded", count: 2 });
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
console.log("ok");
