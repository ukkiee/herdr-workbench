// bun pi-guess.test.mjs: how a Pi terminal leads to its session record, a guess by folder and time.
// The finds run through sh as the mod does, on session folders and records made under a temporary
// folder, with stand-ins for ps and lsof that print what the real ones print, and for stat in GNU
// and BSD form; the records have the header and line types of Pi's session format, and made-up values.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, realpathSync, rmSync, lutimesSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { findPiGuess, piArgv, piFolder, HEADER_MAX } from "./pi-guess.js";
import { readerByKey } from "../domain/agent-readers.js";

const base = realpathSync(tempDir("pi-guess-"));
const home = join(base, "home");
const bin = join(base, "bin");
const gnu = join(base, "gnu");
const bsd = join(base, "bsd");
const oldGnu = join(base, "old-gnu");
for (const dir of [bin, gnu, bsd, oldGnu]) mkdirSync(dir, { recursive: true });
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
// stat in GNU form (-c, %Y %n and %.9Y for the time to the nanosecond; -f reads file systems, so it
// fails here), in BSD form (-f, %m %N and %.9Fm; no -c), and an old GNU one that prints whole
// seconds for %.9Y too; each failing like a too long argument list when given more files than "max"
// names. Each reads a link itself unless given -L first, as the real ones do. Perl reads the times,
// so none depends on the host's stat.
const fakeStat = (way, fine, time, name, refusal, whole = false) => [
  "#!/bin/sh",
  "d=$(dirname \"$0\")",
  "of=lstat; [ \"$1\" = -L ] && { of=stat; shift; }",
  "[ \"$1\" = \"" + way + "\" ] || { echo \"" + refusal + "\" >&2; exit 1; }",
  "fmt=$2; shift 2",
  "if [ -f \"$d/max\" ] && [ $# -gt \"$(cat \"$d/max\")\" ]; then echo 'stat: Argument list too long' >&2; exit 126; fi",
  "exec perl -MTime::HiRes -e 'my $f = shift; my $bad = 0; for my $p (@ARGV) { my @s = Time::HiRes::'$of'($p); if (!@s) { print STDERR \"stat: $p: No such file or directory\\n\"; $bad = 1; next } "
    + "my $o = $f; my $t = " + (whole ? "int($s[9])" : "sprintf(\"%.9f\", $s[9])") + "; $o =~ s/" + fine.replace(".", "\\.") + "/$t/g; my $w = int($s[9]); $o =~ s/" + time + "/$w/g; $o =~ s/" + name + "/$p/g; print \"$o\\n\" } exit $bad' \"$fmt\" \"$@\"",
].join("\n") + "\n";
writeFileSync(join(gnu, "stat"), fakeStat("-c", "%.9Y", "%Y", "%n", "stat: cannot read file system information for '%m %N': No such file or directory"));
writeFileSync(join(bsd, "stat"), fakeStat("-f", "%.9Fm", "%m", "%N", "stat: illegal option -- c"));
writeFileSync(join(oldGnu, "stat"), fakeStat("-c", "%.9Y", "%Y", "%n", "stat: cannot read file system information for '%m %N': No such file or directory", true));
for (const one of [join(bin, "ps"), join(bin, "lsof"), join(gnu, "stat"), join(bsd, "stat"), join(oldGnu, "stat")]) chmodSync(one, 0o755);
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
assert.deepEqual(r.pick, { pid: ME, since: T0 - 1000, session: null, neighbour: false, from: null, named: null, continued: null, cwd: null });

// The process started at T0 - 1000 (elapsed 1:40 at T0 + 100 s, less a second for ps's whole
// seconds): of the records changed since, the newest whose header names the folder. A record of
// /a/b-like twin folder (another header cwd) and one older than the process don't count.
const old = record("2026-12-14T00-00-00-000Z_old.jsonl", T0 - 5000);
const mine = record("2026-12-14T00-00-01-000Z_mine.jsonl", T0 + 20000);
const twin = record("2026-12-14T00-00-02-000Z_twin.jsonl", T0 + 30000, join(base, "twin"));
r = await find(null, T0 + 100000);
assert.deepEqual([r.ok, r.session, r.unrecorded, r.seen], [true, { path: mine }, undefined, []]);
assert.deepEqual(r.pick, { pid: ME, since: T0 - 1000, session: mine, neighbour: false, from: T0 + 100000, named: null, continued: null, cwd });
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
assert.deepEqual(r.pick, { pid: ME, since: null, session: next, neighbour: true, from: T0 + 100000, named: null, continued: null, cwd });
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
// or by the start of its id; --continue (-c) takes the session folder's newest one, older too.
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
assert.deepEqual([r.session, r.pick.since], [{ path: twin }, 0], "the newest of the session folder, the twin's too, as Pi continues it");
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
// From here, records of a folder of their own. write(path, at, header, lines): a record with the
// header given and its other lines, last changed at (ms, to the millisecond).
processes([[ME, cwd]]);
const sub = join(base, "sub");
const subFolder = join(home, ".pi", "agent", "sessions", piFolder(sub));
const headOf = (id, where = sub) => ({ type: "session", version: 3, id, timestamp: new Date(T0).toISOString(), cwd: where });
const said = (at) => ({ type: "message", id: "u1", parentId: null, timestamp: new Date(at).toISOString(), message: { role: "user", content: "hi", timestamp: at } });
function write(path, at, header, lines = [said(at)]) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, [header, ...lines].map((one) => JSON.stringify(one)).join("\n") + "\n");
  utimesSync(path, at / 1000, at / 1000);
  return path;
}
processes([[ME, sub]]);
const S = T0 + 300000;

// A neighbour wrote its last record at S + 0.3 s and ended; the read after it, at S + 0.8 s, is the
// time from which records are new. The neighbour's record isn't taken though it is of the same
// second, with GNU, BSD and the host's stat; one written at S + 0.9 s is.
const n1 = write(join(subFolder, "2026-12-14T01-00-00-300Z_n1.jsonl"), S + 300, headOf("n1"));
const left = { pid: ME, since: null, session: null, neighbour: true, from: null };
for (const dir of [gnu, bsd, null]) {
  statDir = dir;
  r = await find(left, S + 800);
  assert.deepEqual([r.ok, r.session, r.pick.since], [true, null, S + 800], "the neighbour's record, " + dir);
}
const n2 = write(join(subFolder, "2026-12-14T01-00-00-900Z_n2.jsonl"), S + 900, headOf("n2"));
for (const dir of [gnu, bsd, null]) {
  statDir = dir;
  assert.equal((await find({ ...left, since: S + 800 }, S + 2000)).session?.path, n2, "after the cutoff, " + dir);
}
// A stat that tells whole seconds alone can't place S + 0.9 s after S + 0.8 s: nothing is picked in
// that second; a record of the next second is.
statDir = oldGnu;
r = await find({ ...left, since: S + 800 }, S + 2000);
assert.deepEqual([r.ok, r.session], [true, null], "whole seconds: none in the cutoff's second");
const n3 = write(join(subFolder, "2026-12-14T01-00-01-500Z_n3.jsonl"), S + 1500, headOf("n3"));
assert.equal((await find({ ...left, since: S + 800 }, S + 2000)).session?.path, n3, "whole seconds: the next second");
statDir = null;
for (const one of [n1, n2, n3]) rmSync(one);

// Pi reads an id from the record's header, not its name (findById in core/session-manager.js),
// the exact id before one it starts (resolveSessionPath in main.js): "dev" is dev's record though
// dev-main's is newer, and a record renamed is still found by its id.
const dev = write(join(subFolder, "2026-12-14T01-09-00-000Z_dev.jsonl"), S + 4000, headOf("dev"));
const devMain = write(join(subFolder, "2026-12-14T01-10-00-000Z_dev-main.jsonl"), S + 5000, headOf("dev-main"));
const renamed = write(join(subFolder, "renamed.jsonl"), S + 3000, headOf("u7"));
assert.equal((await find(null, S + 6000, ["pi", "--session", "dev"])).session?.path, dev, "the exact id first");
assert.equal((await find(null, S + 6000, ["pi", "--session", "dev-m"])).session?.path, devMain, "then the start of one");
assert.equal((await find(null, S + 6000, ["pi", "--session", "u"])).session?.path, renamed, "a renamed record by its start");
assert.equal((await find(null, S + 6000, ["pi", "--session-id", "u7"])).session?.path, renamed, "a renamed record by its id");
assert.equal((await find(null, S + 6000, ["pi", "--session-id", "dev-"])).session, null, "--session-id: the whole id alone");

// Beside another Pi, a named record is told by its name only once the name names one: an id of
// no record is crowded, not guessed.
processes([[ME, sub], [5151, sub]]);
r = await find(null, S + 6000, ["pi", "--session", "zz"]);
assert.deepEqual([r.ok, r.session, r.unrecorded], [true, null, { why: "crowded", count: 2 }]);
r = await find(null, S + 6000, ["pi", "--session", "dev"]);
assert.deepEqual([r.session?.path, r.unrecorded], [dev, undefined]);
processes([[ME, sub]]);

// A record opened by its path keeps its session folder: Pi's /new and /fork write beside it
// (SessionManager.open takes the file's folder), and the next one there is followed.
const notesDir = join(base, "notes");
const notes = write(join(notesDir, "notes.jsonl"), S - 60000, headOf("nt"));
r = await find(null, S + 6000, ["pi", "--session", notes]);
assert.equal(r.session?.path, notes);
const fresh = write(join(notesDir, "2026-12-14T01-20-00-000Z_nn.jsonl"), S + 8000, headOf("nn"));
r = await find(r.pick, S + 9000, ["pi", "--session", notes]);
assert.equal(r.session?.path, fresh, "followed beside the record opened");

// A path is read as Pi's resolvePath reads it (utils/paths.js): ~ is the home, and a file URL its
// path, decoded.
const tilde = write(join(home, "pi notes.jsonl"), S - 1000, headOf("tl"));
assert.equal((await find(null, S + 6000, ["pi", "--session", "~/pi notes.jsonl"])).session?.path, tilde);
const spaced = write(join(base, "a dir", "u.jsonl"), S - 1000, headOf("ul"));
assert.equal((await find(null, S + 6000, ["pi", "--session", pathToFileURL(spaced).href])).session?.path, spaced);

// --continue takes what Pi's continueRecent takes: the newest record of the session folder with a
// header, whichever folder the header names (/s/x and /s-x share one), and keeps it.
const sx = join(base, "s", "x");
const sxFolder = join(home, ".pi", "agent", "sessions", piFolder(sx));
assert.equal(piFolder(sx), piFolder(join(base, "s-x")));
write(join(sxFolder, "2026-12-14T00-50-00-000Z_o1.jsonl"), S - 50000, headOf("o1", sx));
const twinNew = write(join(sxFolder, "2026-12-14T00-51-00-000Z_t1.jsonl"), S - 40000, headOf("t1", join(base, "s-x")));
processes([[ME, sx]]);
r = await find(null, S + 6000, ["pi", "-c"]);
assert.equal(r.session?.path, twinNew, "the folder's newest, as Pi continues it");
assert.equal((await find(r.pick, S + 7000, ["pi", "-c"])).session?.path, twinNew, "kept");
processes([[ME, sub]]);

// A header longer than the part read is a failure, not a record of another folder.
const long = write(join(subFolder, "2026-12-14T02-00-00-000Z_lg.jsonl"), S + 20000, { ...headOf("lg"), pad: "x".repeat(HEADER_MAX) });
r = await find(null, S + 30000);
assert.deepEqual([r.ok, r.msg?.key], [false, "status.recordFailed"], "a header past the cap");
rmSync(long);

// A record named by its path behind a folder that can't be searched is a failure, not one gone.
const inLocked = write(join(base, "locked", "in", "x.jsonl"), S, headOf("lk"));
chmodSync(join(base, "locked", "in"), 0o000);
r = await find(null, S + 6000, ["pi", "--session", inLocked]);
chmodSync(join(base, "locked", "in"), 0o755);
assert.deepEqual([r.ok, r.msg?.key], [false, "status.recordFailed"], "an explicit record behind a closed folder");

// A record of another folder opened by its path: Pi writes the next ones beside it, naming that
// folder (SessionManager.open), so a Pi running in that folder may write them too. It is a
// neighbour: the record opened stays, and a newer one there isn't followed.
{
  const other = join(base, "other");
  const otherFolder = join(home, ".pi", "agent", "sessions", piFolder(other));
  const opened = write(join(otherFolder, "2026-12-14T03-00-00-000Z_op.jsonl"), S + 40000, headOf("op", other));
  processes([[ME, sub], [5151, other]]);
  r = await find(null, S + 50000, ["pi", "--session", opened]);
  assert.deepEqual([r.session?.path, r.unrecorded, r.pick.neighbour, r.seen], [opened, undefined, true, [5151]], "the opened folder's Pi is a neighbour");
  write(join(otherFolder, "2026-12-14T03-01-00-000Z_on.jsonl"), S + 60000, headOf("on", other));
  r = await find(r.pick, S + 70000, ["pi", "--session", opened]);
  assert.equal(r.session?.path, opened, "not followed to the record the other Pi may have written");
}

// --continue's record is no record the argv names: beside another Pi none is told (crowded), and
// alone again the record it continued stands.
{
  processes([[ME, sx]]);
  r = await find(null, S + 6000, ["pi", "-c"]);
  assert.deepEqual([r.session?.path, r.pick.named], [twinNew, null]);
  processes([[ME, sx], [5151, sx]]);
  const crowdedC = await find(r.pick, S + 7000, ["pi", "-c"]);
  assert.deepEqual([crowdedC.session, crowdedC.unrecorded], [null, { why: "crowded", count: 2 }], "-c beside another Pi");
  processes([[ME, sx]]);
  assert.equal((await find(crowdedC.pick, S + 8000, ["pi", "-c"])).session?.path, twinNew, "the record continued, alone again");
}

// A print run with a record named by its path reads that record alone: a file beside it whose first
// line is past HEADER_MAX doesn't fail it.
{
  const printDir = join(base, "print");
  const printed = write(join(printDir, "mine.jsonl"), S, headOf("pm", printDir));
  writeFileSync(join(printDir, "data.jsonl"), "x".repeat(HEADER_MAX + 10) + "\n");
  processes([[ME, printDir]]);
  const argv = ["pi", "-p", "hi", "--session", "./mine.jsonl"];
  r = await find(null, S + 1000, argv);
  assert.deepEqual([r.ok, r.session?.path], [true, printed], "-p --session: the file named alone");
  assert.deepEqual([(await find(r.pick, S + 2000, argv)).session?.path], [printed]);
}

// An id is compared as the parsed header's: spaces in the header's JSON don't hide it.
{
  processes([[ME, sub]]);
  const spacedId = join(subFolder, "spaced.jsonl");
  writeFileSync(spacedId, '{"type": "session", "version": 3, "id": "target", "cwd": ' + JSON.stringify(sub) + "}\n");
  utimesSync(spacedId, (S + 100) / 1000, (S + 100) / 1000);
  assert.equal((await find(null, S + 6000, ["pi", "--session-id", "target"])).session?.path, spacedId, "--session-id");
  assert.equal((await find(null, S + 6000, ["pi", "--session", "targ"])).session?.path, spacedId, "--session, the start");
  rmSync(spacedId);
}

// A session folder that is a symlink is read through it, as Pi reads and writes through it.
{
  const linked = join(base, "linked");
  const realSessions = join(base, "real-sessions");
  const linkedFolder = join(home, ".pi", "agent", "sessions", piFolder(linked));
  mkdirSync(realSessions, { recursive: true });
  symlinkSync(realSessions, linkedFolder);
  write(join(realSessions, "2026-12-14T04-00-00-000Z_lk.jsonl"), S + 1000, headOf("lk", linked));
  processes([[ME, linked]]);
  assert.equal((await find(null, S + 2000)).session?.path, join(linkedFolder, "2026-12-14T04-00-00-000Z_lk.jsonl"));
}

// An id is looked for in the headers of the whole session folder, read in batches of STAT_BATCH
// with one head each: of 2,200 records, the newest's id is found in the first batch and the look
// stops there; an id of none reads all 9 batches (2,200 / 256, rounded up), within the exec's
// time; the exact id stands before newer ones it starts (id219 before id2190…id2199).
{
  const crowdDir = join(base, "crowd");
  const crowdFolder = join(home, ".pi", "agent", "sessions", piFolder(crowdDir));
  mkdirSync(crowdFolder, { recursive: true });
  for (let i = 0; i < 2200; i++) {
    const path = join(crowdFolder, "r" + i + ".jsonl");
    writeFileSync(path, JSON.stringify({ type: "session", version: 3, id: "id" + i, timestamp: new Date(S).toISOString(), cwd: crowdDir }) + "\n");
    utimesSync(path, (S + i * 1000) / 1000, (S + i * 1000) / 1000);
  }
  // head counted: a line per run, its first argument.
  const counted = join(base, "counted");
  mkdirSync(counted, { recursive: true });
  const realHead = spawnSync("/bin/sh", ["-c", "command -v head"], { encoding: "utf8" }).stdout.trim();
  writeFileSync(join(counted, "head"), "#!/bin/sh\nprintf '%s\\n' \"$1\" >> \"$(dirname \"$0\")/runs\"\nexec " + realHead + " \"$@\"\n");
  chmodSync(join(counted, "head"), 0o755);
  const lineRuns = () => readFileSync(join(counted, "runs"), "utf8").split("\n").filter((one) => one === "-n").length;
  processes([[ME, crowdDir]]);
  statDir = counted;
  writeFileSync(join(counted, "runs"), "");
  r = await find(null, S + 2300000, ["pi", "--session-id", "id2199"]);
  assert.deepEqual([r.ok, r.session?.path, lineRuns()], [true, join(crowdFolder, "r2199.jsonl"), 1], "the newest's id: one batch");
  writeFileSync(join(counted, "runs"), "");
  r = await find(null, S + 2300000, ["pi", "--session-id", "none"]);
  assert.deepEqual([r.ok, r.session, lineRuns()], [true, null, 9], "an id of none: every batch");
  r = await find(null, S + 2300000, ["pi", "--session", "id219"]);
  assert.deepEqual([r.ok, r.session?.path], [true, join(crowdFolder, "r219.jsonl")], "the exact id before newer ones it starts");
  statDir = null;
}
// The start of an id that several records have names none for sure: Pi takes the one with the last
// message, which a record's time doesn't tell. It is the guess then: nothing until Pi writes, and
// its record once it does; beside another Pi, crowded. One session under two names is one.
{
  const dir = join(base, "starts");
  const starts = join(home, ".pi", "agent", "sessions", piFolder(dir));
  const one = write(join(starts, "one.jsonl"), S + 1000, headOf("abc-1", dir));
  write(join(starts, "two.jsonl"), S + 2000, headOf("abc-2", dir));
  processes([[ME, dir]], "00:10");
  const argv = ["pi", "--session", "abc"];
  r = await find(null, S + 60000, argv);
  assert.deepEqual([r.ok, r.session], [true, null], "two records start with it: neither");
  const other = write(join(starts, "other.jsonl"), S + 60500, headOf("zzz-1", dir));
  assert.equal((await find(null, S + 60800, argv)).session, null, "nor another record written since");
  rmSync(other);
  write(one, S + 61000, headOf("abc-1", dir));
  assert.equal((await find(r.pick, S + 62000, argv)).session?.path, one, "the one Pi wrote to");
  processes([[ME, dir], [5151, dir]], "00:10");
  assert.deepEqual((await find(null, S + 62000, argv)).unrecorded, { why: "crowded", count: 2 });
  processes([[ME, dir]], "00:10");
  write(join(starts, "copy.jsonl"), S + 3000, headOf("xyz-1", dir));
  write(join(starts, "copy 2.jsonl"), S + 4000, headOf("xyz-1", dir));
  assert.equal((await find(null, S + 62000, ["pi", "--session", "xyz"])).session?.path, join(starts, "copy 2.jsonl"), "one id twice");
}

// A record that is a symlink to a file is one of the folder's, by the time the file was written, as
// Pi lists it; a link to nothing or to a folder isn't.
for (const way of [gnu, bsd, null]) {
  const dir = join(base, "links " + (way ? way.slice(-3) : "host"));
  const links = join(home, ".pi", "agent", "sessions", piFolder(dir));
  const plain = write(join(links, "plain.jsonl"), S + 1000, headOf("pl", dir));
  symlinkSync(write(join(base, "kept elsewhere", piFolder(dir), "target.jsonl"), S + 2000, headOf("tg", dir)), join(links, "linked.jsonl"));
  // The link itself is older than the process.
  lutimesSync(join(links, "linked.jsonl"), new Date(S - 3600000), new Date(S - 3600000));
  symlinkSync(join(base, "nowhere.jsonl"), join(links, "gone.jsonl"));
  symlinkSync(base, join(links, "folder.jsonl"));
  processes([[ME, dir]]);
  statDir = way;
  r = await find(null, S + 10000);
  assert.deepEqual([r.ok, r.session?.path], [true, join(links, "linked.jsonl")], "a linked record, " + dir);
  // The file behind the link was written before plain's next message: that one is followed.
  write(plain, S + 11000, headOf("pl", dir));
  assert.equal((await find(r.pick, S + 12000)).session?.path, plain, "by the file's time, " + dir);
  statDir = null;
}

// --mode json prints without -p and doesn't switch records; --mode rpc does with -p too
// (resolveAppMode in Pi's main.js).
{
  const dir = join(base, "modes");
  const modes = join(home, ".pi", "agent", "sessions", piFolder(dir));
  const began = write(join(modes, "began.jsonl"), S + 1000, headOf("m1", dir));
  processes([[ME, dir]]);
  const picks = {};
  const lines = { json: ["pi", "--mode", "json", "hi"], text: ["pi", "--mode", "text"], rpc: ["pi", "-p", "--mode", "rpc"], textp: ["pi", "--mode", "text", "-p", "hi"] };
  for (const [name, argv] of Object.entries(lines)) picks[name] = (await find(null, S + 10000, argv)).pick;
  const later = write(join(modes, "later.jsonl"), S + 20000, headOf("m2", dir));
  const now = {};
  for (const [name, argv] of Object.entries(lines)) now[name] = (await find(picks[name], S + 30000, argv)).session?.path;
  assert.deepEqual(now, { json: began, text: later, rpc: later, textp: began });
}

// An id inside another part of a newer header doesn't end the look: the record whose own id it is
// lies in an older batch, and is found; an id no record has is none, not a failure.
{
  const dir = join(base, "nested");
  const nested = join(home, ".pi", "agent", "sessions", piFolder(dir));
  const own = write(join(nested, "own.jsonl"), S + 1000, headOf("deep", dir));
  write(join(nested, "newer.jsonl"), S + 2000, { ...headOf("other", dir), parent: { id: "deep" } });
  write(join(nested, "newest.jsonl"), S + 3000, { ...headOf("third", dir), parent: { id: "nobody" } });
  processes([[ME, dir]]);
  r = await find(null, S + 10000, ["pi", "--session-id", "deep"], { batch: 1 });
  assert.deepEqual([r.ok, r.session?.path], [true, own], "the record whose own id it is");
  r = await find(null, S + 10000, ["pi", "--session-id", "nobody"], { batch: 1 });
  assert.deepEqual([r.ok, r.session], [true, null], "no record's own id");
}
console.log("ok");
