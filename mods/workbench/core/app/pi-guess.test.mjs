// bun pi-guess.test.mjs: how a Pi terminal leads to its session record, a guess by folder and time.
// The finds run through sh as the mod does, on session folders and records made under a temporary
// folder, with stand-ins for ps and lsof that print what the real ones print, and for stat in GNU
// and BSD form; the records have the header and line types of Pi's session format, and made-up values.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { findPiGuess, piArgv, piFolder } from "./pi-guess.js";
import { readerByKey } from "../domain/agent-readers.js";

const base = realpathSync(tempDir("pi-guess-"));
const home = join(base, "home");
const bin = join(base, "bin");
const gnu = join(base, "gnu");
const bsd = join(base, "bsd");
for (const dir of [bin, gnu, bsd]) mkdirSync(dir, { recursive: true });
const reader = readerByKey("pi");

// ps and lsof as in opencode-session.test.mjs: ps's own process's elapsed time (exit 1 with nothing
// while "gone" is there, a refusal while "denied" is), this user's processes, and their args; lsof
// the processes' folders. Pi names its process "pi" (process.title), which ps shows as its comm.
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
// stat in GNU form (-c, %Y %n; -f reads file systems, so it fails here) and in BSD form (-f, %m %N;
// no -c), each failing like a too long argument list when given more files than "max" names. Perl
// reads the times, so neither depends on the host's stat.
const fakeStat = (way, time, name, refusal) => [
  "#!/bin/sh",
  "d=$(dirname \"$0\")",
  "[ \"$1\" = \"" + way + "\" ] || { echo \"" + refusal + "\" >&2; exit 1; }",
  "fmt=$2; shift 2",
  "if [ -f \"$d/max\" ] && [ $# -gt \"$(cat \"$d/max\")\" ]; then echo 'stat: Argument list too long' >&2; exit 126; fi",
  "exec perl -e 'my $f = shift; my $bad = 0; for my $p (@ARGV) { my @s = stat $p; if (!@s) { print STDERR \"stat: $p: No such file or directory\\n\"; $bad = 1; next } "
    + "my $o = $f; $o =~ s/" + time + "/$s[9]/g; $o =~ s/" + name + "/$p/g; print \"$o\\n\" } exit $bad' \"$fmt\" \"$@\"",
].join("\n") + "\n";
writeFileSync(join(gnu, "stat"), fakeStat("-c", "%Y", "%n", "stat: cannot read file system information for '%m %N': No such file or directory"));
writeFileSync(join(bsd, "stat"), fakeStat("-f", "%m", "%N", "stat: illegal option -- c"));
for (const one of [join(bin, "ps"), join(bin, "lsof"), join(gnu, "stat"), join(bsd, "stat")]) chmodSync(one, 0o755);
const fake = (name, text) => writeFileSync(join(bin, name), text);
const flag = (name, on) => (on ? writeFileSync(join(bin, name), "") : rmSync(join(bin, name), { force: true }));
// procs: [pid, folder]; the first is the terminal's.
function processes(procs, etime = "01:40") {
  fake("etime", etime + "\n");
  fake("comm", procs.map(([pid]) => pid + " pi\n").join("") + "99 /bin/zsh\n");
  fake("list", procs.map(([pid]) => pid + " " + etime + " pi\n").join(""));
  fake("cwds", procs.map(([pid, cwd]) => "p" + pid + "\nfcwd\n" + (cwd === null ? "" : "n" + cwd + "\n")).join(""));
}
let statDir = null;
const exec = async (command, args, options) => {
  const PATH = [statDir, bin, process.env.PATH].filter(Boolean).join(":");
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout, env: { ...process.env, PATH } });
  if (r.error) throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
const port = { exec };
const T0 = 1797400000000;
const ME = 4242;
const cwd = join(base, "작업 repo");
const folder = join(home, ".pi", "agent", "sessions", piFolder(cwd));
const find = (pick, now, argv = ["pi"], options) => findPiGuess(port, reader, home, ME, argv, { pick }, now, options);
// record(name, at, header cwd): a record of Pi's format, its header naming the folder, last
// changed at (ms, whole seconds kept).
function record(name, at, where = cwd, dir = folder) {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, name);
  writeFileSync(path, JSON.stringify({ type: "session", version: 3, id: name.split("_")[1]?.replace(".jsonl", "") ?? name, timestamp: new Date(at).toISOString(), cwd: where }) + "\n"
    + JSON.stringify({ type: "message", id: "a1", parentId: null, timestamp: new Date(at).toISOString(), message: { role: "user", content: "hi" } }) + "\n");
  utimesSync(path, at / 1000, at / 1000);
  return path;
}

// The session folder's name: the path without its leading separator, every /, \ and : a dash
// (getDefaultSessionDirPath in Pi's core/session-manager.js), so /a-b and /a/b share one.
assert.equal(piFolder("/Users/me/작업 repo"), "--Users-me-작업 repo--");
assert.equal(piFolder("/a-b"), piFolder("/a/b"));

// The argv as Pi's parseArgs reads it (cli/args.js): a flag's value is the next word whatever it
// is, "--name=value" is an unknown flag, and after "--" every word is a message.
const NONE = { off: false, dir: null, session: null, sessionId: null, fork: null, continued: false, resume: false, print: false };
assert.deepEqual(piArgv(["--no-session"]), { ...NONE, off: true });
assert.deepEqual(piArgv(["--no-session=1"]), NONE);
assert.deepEqual(piArgv(["--name", "--no-session"]), NONE);
assert.deepEqual(piArgv(["--", "--no-session"]), NONE);
assert.deepEqual(piArgv(["-p", "--no-session"]), { ...NONE, off: true, print: true });
assert.deepEqual(piArgv(["-p", "hello", "-c"]), { ...NONE, print: true, continued: true });
assert.deepEqual(piArgv(["--session-dir", "/elsewhere"]), { ...NONE, dir: "/elsewhere" });
assert.deepEqual(piArgv(["--session", "a/b.jsonl", "--session-id", "u1", "--fork", "x", "-r"]),
  { ...NONE, session: "a/b.jsonl", sessionId: "u1", fork: "x", resume: true });
assert.deepEqual(piArgv(["--model", "-c", "--unknown", "--session", "s"]), { ...NONE, session: "s" });

// No session folder yet: no session and no reason, so "first message" stands.
processes([[ME, cwd]]);
let r = await find(null, T0 + 100000);
assert.deepEqual([r.ok, r.session, r.unrecorded], [true, null, undefined]);
assert.deepEqual(r.pick, { pid: ME, since: T0 - 1000, session: null, neighbour: false, from: null });

// The process started at T0 - 1000 (elapsed 1:40 at T0 + 100 s, less a second for ps's whole
// seconds): of the records changed since, the newest whose header names the folder. A record of
// /a/b-like twin folder (another header cwd) and one older than the process don't count.
const old = record("2026-12-14T00-00-00-000Z_old.jsonl", T0 - 5000);
const mine = record("2026-12-14T00-00-01-000Z_mine.jsonl", T0 + 20000);
record("2026-12-14T00-00-02-000Z_twin.jsonl", T0 + 30000, join(base, "twin"));
r = await find(null, T0 + 100000);
assert.deepEqual([r.ok, r.session, r.unrecorded, r.seen], [true, { path: mine }, undefined, []]);
assert.deepEqual(r.pick, { pid: ME, since: T0 - 1000, session: mine, neighbour: false, from: T0 + 100000 });
const first = r.pick;

// GNU stat and BSD stat each pick the same record, with one record or more.
for (const dir of [gnu, bsd]) {
  statDir = dir;
  assert.deepEqual((await find(null, T0 + 100000)).session, { path: mine }, dir);
}
const lone = join(home, ".pi", "agent", "sessions", piFolder(join(base, "lone")));
record("2026-12-14T00-00-09-000Z_lone.jsonl", T0 + 9000, join(base, "lone"), lone);
processes([[ME, join(base, "lone")]]);
for (const dir of [gnu, bsd, null]) {
  statDir = dir;
  assert.deepEqual((await find(null, T0 + 100000)).session?.path, join(lone, "2026-12-14T00-00-09-000Z_lone.jsonl"), "one record, " + dir);
}
statDir = null;
processes([[ME, cwd]]);

// The records are given to stat in batches: with at most 2 a run, the newest of 5 is still found.
const many = join(base, "many");
const manyFolder = join(home, ".pi", "agent", "sessions", piFolder(many));
for (let i = 1; i <= 5; i++) record("2026-12-14T00-00-0" + i + "-000Z_m" + i + ".jsonl", T0 + i * 1000, many, manyFolder);
processes([[ME, many]]);
statDir = gnu;
writeFileSync(join(gnu, "max"), "2\n");
assert.equal((await find(null, T0 + 100000, ["pi"], { batch: 2 })).session?.path, join(manyFolder, "2026-12-14T00-00-05-000Z_m5.jsonl"));
r = await find(null, T0 + 100000, ["pi"], { batch: 3 });
assert.deepEqual([r.ok, r.msg?.key], [false, "status.recordFailed"], "a run past the limit fails, not 'no record'");
rmSync(join(gnu, "max"));
statDir = null;
processes([[ME, cwd]]);

// The pick is kept, and a record this process writes later (Pi's /new) is followed.
const next = record("2026-12-14T00-02-00-000Z_next.jsonl", T0 + 120000);
r = await find(first, T0 + 130000);
assert.deepEqual([r.session, r.pick.session, r.pick.from], [{ path: next }, next, T0 + 100000]);
const followed = r.pick;

// Another Pi in the folder: none is picked, and the reason says how many; its pid is seen.
processes([[ME, cwd], [5151, cwd]]);
r = await find(followed, T0 + 140000);
assert.deepEqual([r.ok, r.session, r.unrecorded, r.seen], [true, null, { why: "crowded", count: 2 }, [5151]]);
assert.deepEqual(r.pick, { pid: ME, since: null, session: next, neighbour: true, from: T0 + 100000 });
// One whose folder lsof doesn't name may be this one: it crowds too.
processes([[ME, cwd], [5151, null]]);
assert.deepEqual((await find(followed, T0 + 140000)).unrecorded, { why: "crowded", count: 2 });

// The neighbour writes its own record and ends: this process stays on its own, not the newer one.
const theirs = record("2026-12-14T00-02-30-000Z_theirs.jsonl", T0 + 150000);
processes([[ME, cwd]]);
r = await find({ ...followed, since: null, neighbour: true }, T0 + 160000);
assert.deepEqual([r.session, r.pick.neighbour, r.pick.since], [{ path: next }, true, T0 + 160000]);

// Seen before its first record, the neighbour is remembered too: once it has ended, its record,
// written before this read, isn't taken; a record written after it is.
r = await find({ pid: ME, since: null, session: null, neighbour: true, from: null }, T0 + 160000);
assert.deepEqual([r.session, r.pick.since], [null, T0 + 160000]);
const after = record("2026-12-14T00-03-00-000Z_after.jsonl", T0 + 170000);
r = await find(r.pick, T0 + 175000);
assert.deepEqual([r.session, r.pick.session], [{ path: after }, after]);
rmSync(after);
rmSync(theirs);

// --no-session keeps no record: the reason, and no command runs.
let ran = 0;
const counting = { exec: async (...args) => { ran++; return exec(...args); } };
r = await findPiGuess(counting, reader, home, ME, ["pi", "--no-session"], { pick: null }, T0 + 100000);
assert.deepEqual([r.ok, r.session, r.pick, r.unrecorded, ran], [true, null, null, { why: "off" }, 0]);
// --session-dir keeps it elsewhere.
r = await findPiGuess(counting, reader, home, ME, ["pi", "--session-dir", "/x"], { pick: null }, T0 + 100000);
assert.deepEqual([r.unrecorded, ran], [{ why: "elsewhere", flag: "--session-dir" }, 0]);

// --session names the record, older than the process too, by path (from the process's folder)
// or by the start of its id; --continue (-c) takes the folder's newest one, older too.
assert.deepEqual((await find(null, T0 + 100000, ["pi", "--session", old])).session, { path: old });
assert.deepEqual((await find(null, T0 + 100000, ["pi", "--session", "./x.jsonl"])).pick.session, null, "not written yet");
mkdirSync(cwd, { recursive: true });
const there = record("x.jsonl", T0 - 9000, cwd, cwd);
assert.deepEqual((await find(null, T0 + 100000, ["pi", "--session", "./x.jsonl"])).session, { path: there });
rmSync(there);
assert.deepEqual((await find(null, T0 + 100000, ["pi", "--session", "ol"])).session, { path: old });
assert.deepEqual((await find(null, T0 + 100000, ["pi", "--session-id", "old"])).session, { path: old });
// --session-id with no record of that id yet: none until Pi writes it, no guess.
assert.deepEqual((await find(null, T0 + 100000, ["pi", "--session-id", "u9"])).session, null);
// The named record stands beside another Pi: it is told by its name, not guessed.
processes([[ME, cwd], [5151, cwd]]);
r = await find(null, T0 + 100000, ["pi", "--session", old]);
assert.deepEqual([r.session, r.unrecorded, r.pick.neighbour], [{ path: old }, undefined, true]);
processes([[ME, cwd]]);
rmSync(next);
r = await find(null, T0 + 100000, ["pi", "-c"]);
assert.deepEqual([r.session, r.pick.since], [{ path: mine }, 0]);
// A print run (-p) doesn't switch: a newer record of the folder isn't followed.
r = await find(null, T0 + 100000, ["pi", "-p", "hi"]);
const newer = record("2026-12-14T00-04-00-000Z_newer.jsonl", T0 + 200000);
assert.deepEqual((await find(r.pick, T0 + 210000, ["pi", "-p", "hi"])).session, { path: mine });
rmSync(newer);

// Failures are told apart from "no record yet": a header that can't be read (not an older record
// taken), a session folder that can't be read, ps failing, and a folder lsof doesn't name.
const locked = record("2026-12-14T00-01-00-000Z_locked.jsonl", T0 + 60000);
chmodSync(locked, 0o000);
r = await find(null, T0 + 100000);
assert.deepEqual([r.ok, r.msg?.key], [false, "status.recordFailed"]);
chmodSync(locked, 0o644);
rmSync(locked);
chmodSync(folder, 0o000);
r = await find(null, T0 + 100000);
assert.deepEqual([r.ok, r.msg?.key], [false, "status.recordFailed"]);
chmodSync(folder, 0o755);
flag("denied", true);
assert.equal((await find(null, T0 + 100000)).ok, false);
flag("denied", false);
processes([[ME, null]]);
assert.equal((await find(null, T0 + 100000)).ok, false);
// The process gone: no session and no pick.
flag("gone", true);
r = await find(first, T0 + 100000);
assert.deepEqual([r.ok, r.session, r.pick], [true, null, null]);
flag("gone", false);
console.log("ok");
