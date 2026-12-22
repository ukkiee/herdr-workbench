// bun pi-session.test.mjs: how an omp terminal leads to its session record, and what the Agent
// Section takes from the record. The find runs through sh as the mod does, on folders and records
// made under a temporary folder, with a stand-in ps for the process's tty (and the real ps once,
// for a process that has ended); the records have the line types and keys of Pi's session format,
// which omp writes, and made-up values.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, mkdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { findPiSession, readPiRecord, takePiRecord, contextOf, lookBackPi, usageTokens, LOOK_LINE } from "./pi-session.js";
import { readerByKey } from "../domain/agent-readers.js";

const base = realpathSync(tempDir("pi-session-"));
const home = join(base, "home");
const bin = join(base, "bin");
mkdirSync(bin, { recursive: true });
// ps stands in for the real one: it prints the tty the test wrote, and exits 1 with nothing printed,
// as ps does for a pid that is gone, while the file "gone" is there; with the file "denied", it
// fails to run, as when its run is refused.
writeFileSync(join(bin, "ps"), '#!/bin/sh\nd=$(dirname "$0"); [ -f "$d/gone" ] && exit 1; [ -f "$d/denied" ] && { echo "sh: ps: Operation not permitted" >&2; exit 126; }; cat "$d/tty"\n');
chmodSync(join(bin, "ps"), 0o755);
const fake = (field, text) => writeFileSync(join(bin, field), text);
// lsof tells the standard input the test wrote, nothing without one, and the f field only when it
// is asked for, as on Linux.
writeFileSync(join(bin, "lsof"), '#!/bin/sh\ncase "$*" in *-Ffn*) cat "$(dirname "$0")/stdin";; *) grep -v "^f" "$(dirname "$0")/stdin";; esac 2>/dev/null\n');
chmodSync(join(bin, "lsof"), 0o755);
// head and awk stand in for the real ones too: each runs the real one, and fails as a read error
// does while the file "<name>fail" is there.
for (const name of ["head", "awk"]) {
  const real = spawnSync("/bin/sh", ["-c", `command -v ${name}`], { encoding: "utf8" }).stdout.trim();
  writeFileSync(join(bin, name), `#!/bin/sh\n[ -f "$(dirname "$0")/${name}fail" ] && { echo "${name}: Input/output error" >&2; exit 1; }\nexec ${real} "$@"\n`);
  chmodSync(join(bin, name), 0o755);
}
const failing = (name, on) => (on ? writeFileSync(join(bin, `${name}fail`), "") : rmSync(join(bin, `${name}fail`), { force: true }));
const psGone = (gone) => (gone ? writeFileSync(join(bin, "gone"), "") : rmSync(join(bin, "gone"), { force: true }));
const execWith = (PATH) => async (command, args, options) => {
  // Herdr's exec takes up to 8 MiB of output (docs/herdr-mod-platform.md), more than spawnSync's default.
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout, env: { ...process.env, PATH }, maxBuffer: 8 * 1024 * 1024 });
  if (r.error) throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
const port = { exec: execWith(`${bin}:${process.env.PATH}`) };
const realPort = { exec: execWith(process.env.PATH) };
const omp = readerByKey("omp");
// The session folder omp names a folder's records by: the path without its leading /, every / a dash.
const sessionFolder = (cwd) => `--${cwd.replace(/^\//, "").replaceAll("/", "-")}--`;
// The foreground process's argv, as Herdr's terminals() gives it.
const OMP = ["/opt/bin/bun", "/opt/bin/omp"];
const iso = (ms) => new Date(ms).toISOString();

// omp: the breadcrumb of the foreground process's tty names the session file.
{
  const cwd = join(base, "repo");
  const crumbs = join(home, ".omp", "agent", "terminal-sessions");
  mkdirSync(crumbs, { recursive: true });
  const file = join(home, ".omp", "agent", "sessions", sessionFolder(cwd), "2026-12-17T02-00-00-000Z_s1.jsonl");
  fake("tty", "ttys012\n");
  writeFileSync(join(crumbs, "ttys012"), `${cwd}\n${file}\ncwdstat 1 2\n`);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, OMP), { ok: true, session: { path: file } });
  // A session file named relative to the breadcrumb's folder.
  writeFileSync(join(crumbs, "ttys012"), `${cwd}\n.omp-sessions/work.jsonl\n`);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, OMP), { ok: true, session: { path: join(cwd, ".omp-sessions", "work.jsonl") } });
  // Not written yet: "fresh".
  writeFileSync(join(crumbs, "ttys012"), `${cwd}\n${file}\nfresh\ncwdstat 1 2\n`);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, OMP), { ok: true, session: null });
  // A breadcrumb of another folder: an omp this terminal ran before, elsewhere.
  writeFileSync(join(crumbs, "ttys012"), `${join(base, "other")}\n${file}\n`);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, OMP), { ok: true, session: null });
  // A process run without saving its session (--no-session) writes no breadcrumb and leaves the
  // one of the omp before it in place: that one isn't this session's, and the find says why. The
  // option is one of the argv's words, not a word inside a prompt; after "--" every word is a prompt.
  writeFileSync(join(crumbs, "ttys012"), `${cwd}\n${file}\n`);
  const off = { ok: true, session: null, unrecorded: { why: "off" } };
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--no-session"]), off);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--model", "x", "--no-session", "hi"]), off);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "explain --no-session to me"]), { ok: true, session: { path: file } });
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--", "--no-session"]), { ok: true, session: { path: file } });
  // Whether --plan takes the next word depends on omp's extensions, which the argv doesn't tell: a run
  // that keeps no record either way it is read shows none.
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--plan", "--", "--no-session"]), off);
  assert.equal((await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--plan", "--profile", "--no-session"])).session, null);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--plan", "small", "--", "--no-session"]), { ok: true, session: { path: file } });
  // omp's parser: --no-session=<anything> is --no-session; a flag that takes a value takes the next
  // word whatever it is, "--" and --no-session included (but --plan and --resume only a word that
  // isn't a flag).
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--no-session=true"]), off);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--no-session=false"]), off);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--system-prompt", "--", "--no-session"]), off);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--system-prompt", "--no-session"]), { ok: true, session: { path: file } });
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--system-prompt=be brief", "--no-session"]), off);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--plan", "--no-session"]), off);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--resume", "--no-session"]), off);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "-e", "--no-session"]), { ok: true, session: { path: file } });
  // A profile other than the default writes its breadcrumbs under the profile: the default's one here
  // is another session's. "default" (or an empty name) is the default profile.
  const work = { ok: true, session: null, unrecorded: { why: "profile", profile: "work" } };
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--profile", "work"]), work);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--profile=work", "hi"]), work);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--profile", "default"]), { ok: true, session: { path: file } });
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--", "--profile", "work"]), { ok: true, session: { path: file } });
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, [...OMP, "--system-prompt", "--profile", "work"]), { ok: true, session: { path: file } });
  // One folder by two paths (as /tmp and /private/tmp on macOS): the breadcrumb's and the
  // terminal's folder are compared as the folders they resolve to.
  mkdirSync(cwd, { recursive: true });
  const linked = join(base, "repo-link");
  symlinkSync(cwd, linked);
  writeFileSync(join(crumbs, "ttys012"), `${linked}\n${file}\n`);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, OMP), { ok: true, session: { path: file } });
  writeFileSync(join(crumbs, "ttys012"), `${cwd}\n${file}\n`);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, linked, OMP), { ok: true, session: { path: file } });
  // A breadcrumb that is there and readable but whose read fails is a failure, not "no record".
  failing("head", true);
  const headFailed = await findPiSession(port, omp, home, 4242, cwd, OMP);
  failing("head", false);
  assert.deepEqual([headFailed.ok, headFailed.msg?.key], [false, "status.recordFailed"]);
  // Linux: ps names the tty pts/3, omp's breadcrumb pts-3 (its terminal id: /dev/ dropped, every / a dash).
  writeFileSync(join(crumbs, "pts-3"), `${cwd}\n${file}\n`);
  fake("tty", "pts/3\n");
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, OMP), { ok: true, session: { path: file } });
  // The process is gone (ps prints nothing and exits 1): no record to tell, not a failure.
  psGone(true);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, OMP), { ok: true, session: null });
  psGone(false);
  // ps that can't run is a failure, not "no process".
  writeFileSync(join(bin, "denied"), "");
  const noPs = await findPiSession(port, omp, home, 4242, cwd, OMP);
  rmSync(join(bin, "denied"));
  assert.deepEqual([noPs.ok, noPs.msg?.key], [false, "status.recordFailed"]);
  // No breadcrumb for the tty, and no tty at all.
  fake("tty", "ttys099\n");
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, OMP), { ok: true, session: null });
  fake("tty", "??\n");
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd, OMP), { ok: true, session: null });
  // A breadcrumb it can't read is a failure, not "no record"; nor is one behind a folder that can't be
  // searched. root reads both.
  fake("tty", "ttys012\n");
  if (process.getuid?.() === 0) console.log("skip: running as root, so a breadcrumb without permissions can't be tried");
  else for (const [shut, mode] of [[join(crumbs, "ttys012"), 0o600], [crumbs, 0o755], [join(home, ".omp", "agent"), 0o755]]) {
    chmodSync(shut, 0o000);
    const failed = await findPiSession(port, omp, home, 4242, cwd, OMP);
    chmodSync(shut, mode);
    assert.deepEqual([failed.ok, failed.msg?.key], [false, "status.recordFailed"], shut);
  }
  // No agent folder at all: none.
  assert.deepEqual(await findPiSession(port, omp, join(base, "nohome"), 4242, cwd, OMP), { ok: true, session: null });
}

// omp names its breadcrumb by its standard input's terminal, not the one ps tells: with a file or a
// pipe there, the breadcrumb of that terminal is an earlier session's. lsof tells the input (its real
// answer for /dev/null, a pipe and a terminal); one that tells nothing leaves the breadcrumb trusted.
{
  const cwd = join(base, "repo");
  const crumb = join(home, ".omp", "agent", "terminal-sessions", "ttys012");
  const file = join(home, "s.jsonl");
  writeFileSync(crumb, cwd + "\n" + file + "\n");
  fake("tty", "ttys012\n");
  const with0 = async (text) => { fake("stdin", text); return findPiSession(port, omp, home, 4242, cwd, [...OMP, "-p", "hi"]); };
  const piped = { ok: true, session: null, unrecorded: { why: "stdin" } };
  assert.deepEqual(await with0("p4242\nf0\nn/dev/null\n"), piped);
  assert.deepEqual(await with0("p4242\nf0\nn->0x8d1f0c5e2a7b9c31\n"), piped);
  assert.deepEqual(await with0("p4242\nf0\nn/dev/ttys012\n"), { ok: true, session: { path: file } });
  assert.deepEqual(await with0(""), { ok: true, session: { path: file } });
}

// The real ps on a process that has ended: no record, not a failure. Where ps can't run at all (a
// sandbox), that is a failure, so there is nothing to try.
if (spawnSync("ps", ["-o", "pid=", "-p", String(process.pid)]).status !== 0) console.log("skip: ps can't run here, so the real one can't be tried");
else {
  const child = spawn("/bin/sleep", ["30"], { stdio: "ignore" });
  child.kill();
  await new Promise((done) => (child.exitCode !== null || child.signalCode !== null ? done() : child.once("exit", done)));
  assert.deepEqual(await findPiSession(realPort, omp, home, child.pid, join(base, "repo"), OMP), { ok: true, session: null });
}

// What the Agent Section takes from a record. Responses on one model, with the cache; the context
// is what a request sent (input, cache read and cache write):
//   a1  100 in, 50 out, 1,000 read, 2,000 written: 3,150, context 3,100
//   a2  10 in, 20 out, 3,000 read, 100 written, thinking "high": 3,130, context 3,110
//   a3  aborted, on another branch of the tree (its parent a1's tool result): 5 in, counted, no context
// then a compaction whose summary took 200 in and 100 out, then
//   a4  50 in, 10 out, 500 read: 560, context 550
const T0 = Date.parse("2026-12-17T02:00:00.000Z");
const usage = (input, output, cacheRead, cacheWrite) => ({ input, output, cacheRead, cacheWrite, totalTokens: input + output + cacheRead + cacheWrite,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } });
const entry = (id, parentId, at, rest) => JSON.stringify({ id, parentId, timestamp: iso(at), ...rest });
const assistant = (id, parentId, at, u, extra = {}) => entry(id, parentId, at, { type: "message", message: { role: "assistant", content: [{ type: "text", text: "ok" }],
  api: "anthropic-messages", provider: "anthropic", model: "claude-test-1", usage: u, stopReason: "stop", timestamp: at, ...extra } });
const record = join(base, "record.jsonl");
writeFileSync(record, [
  JSON.stringify({ type: "session", version: 3, id: "s1", timestamp: iso(T0), cwd: "/w" }),
  entry("m0", null, T0, { type: "model_change", provider: "anthropic", modelId: "claude-test-1" }),
  entry("k0", "m0", T0, { type: "thinking_level_change", thinkingLevel: "medium" }),
  entry("u1", "k0", T0, { type: "message", message: { role: "user", content: "hi", timestamp: T0 } }),
  assistant("a1", "u1", T0 + 1000, usage(100, 50, 1000, 2000), { stopReason: "toolUse" }),
  entry("r1", "a1", T0 + 1500, { type: "message", message: { role: "toolResult", toolCallId: "c1", toolName: "bash", content: [{ type: "text", text: "x".repeat(500) }], isError: false, timestamp: T0 + 1500 } }),
  assistant("a2", "r1", T0 + 2000, usage(10, 20, 3000, 100), { thinkingLevel: "high" }),
  assistant("a3", "r1", T0 + 3000, usage(5, 0, 0, 0), { stopReason: "aborted" }),
].join("\n") + "\n");
{
  let read = await readPiRecord(realPort, record, null);
  assert.equal(read.ok, true);
  const taken = takePiRecord(null, read.chunk);
  assert.deepEqual([taken.whole, taken.since, taken.tokens, taken.context, taken.effort, taken.at], [true, T0 + 1000, 6285, 3110, "high", T0 + 3000]);
  assert.deepEqual(taken.model, { model: "claude-test-1", provider: "anthropic" });
  // Read on: a compaction leaves the context unknown until the next response.
  appendFileSync(record, entry("c1", "a2", T0 + 4000, { type: "compaction", summary: "s", firstKeptEntryId: "a2", tokensBefore: 3130, usage: usage(200, 100, 0, 0) }) + "\n");
  read = await readPiRecord(realPort, record, taken);
  const compacted = takePiRecord(taken, read.chunk);
  assert.deepEqual([compacted.tokens, compacted.context, compacted.at], [6585, null, T0 + 3000]);
  appendFileSync(record, assistant("a4", "c1", T0 + 5000, usage(50, 10, 500, 0)) + "\n");
  read = await readPiRecord(realPort, record, compacted);
  const after = takePiRecord(compacted, read.chunk);
  assert.deepEqual([after.tokens, after.context, after.at, after.since, after.whole], [7145, 550, T0 + 5000, T0 + 1000, true]);
  // A read that starts past the record's start counts from the first call it reads whole.
  const tail = takePiRecord(null, (await readPiRecord(realPort, record, null, { max: 1200 })).chunk);
  assert.equal(tail.whole, false);
  assert.ok(tail.tokens < 7145 && tail.since > T0 + 1000, "counted from the bytes read");
}

// omp's context: the snapshot's prompt, less what history rewrites removed; usage.contextTokens
// when the provider gave it; nothing for an aborted or failed response.
assert.equal(contextOf({ role: "assistant", usage: usage(10, 5, 90, 0), contextSnapshot: { promptTokens: 4000, historyRewriteTokensRemoved: 500 } }), 3500);
assert.equal(contextOf({ role: "assistant", usage: { ...usage(10, 5, 90, 0), contextTokens: 777 } }), 777);
assert.equal(contextOf({ role: "assistant", usage: usage(0, 40, 0, 0) }), null, "output alone tells no context");
assert.equal(contextOf({ role: "assistant", usage: { input: 0, output: 40, cacheRead: 0, cacheWrite: 0, totalTokens: 100 } }), 100, "no prompt tokens: the whole usage");
assert.equal(contextOf({ role: "assistant", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 900, orchestration: { input: 900 } } }), null, "orchestration alone is no context");
assert.equal(contextOf({ role: "assistant", usage: usage(1, 2, 3, 4), stopReason: "error" }), null);
assert.equal(contextOf({ role: "assistant", usage: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } }), 8, "no totalTokens: the prompt's parts added");
assert.equal(contextOf({ role: "assistant" }), null);

// omp's other model calls and its usage shapes, in an omp record:
//   o1  100 in, 20 out, and 25 in and 5 out of orchestration: totalTokens 150, context 100 sent
//   a model_usage entry (an auxiliary call): 40 in, 10 out: 50
//   a task tool's result, its usage under details: 300 in, 60 out: 360
//   o2  on gpt-test-2, 10 in, 5 out, 200 read: 215, context 210
// 775 tokens; then the thinking level unset (null), then /clear's reset_boundary.
{
  const u = (input, output, cacheRead, more = {}) => ({ input, output, cacheRead, cacheWrite: 0, totalTokens: input + output + cacheRead, cost: { total: 0 }, ...more });
  const o = join(base, "omp.jsonl");
  const ompAssistant = (id, parent, at, model, usage) => entry(id, parent, at, { type: "message", message: { role: "assistant", content: [], api: "openai-responses", provider: "openai", model, usage, stopReason: "stop", timestamp: at } });
  writeFileSync(o, [
    JSON.stringify({ type: "session", version: 3, id: "o", timestamp: iso(T0), cwd: "/w" }),
    ompAssistant("o1", null, T0 + 1000, "gpt-test-1", u(100, 20, 0, { orchestration: { input: 25, output: 5 }, totalTokens: 150 })),
    entry("mu", "o1", T0 + 1100, { type: "model_usage", purpose: "title", api: "openai-responses", provider: "openai", model: "tiny-1", usage: u(40, 10, 0), stopReason: "stop" }),
    entry("tr", "o1", T0 + 1200, { type: "message", message: { role: "toolResult", toolCallId: "t", toolName: "task", content: [{ type: "text", text: "done" }], details: { usage: u(300, 60, 0) }, isError: false, timestamp: T0 + 1200 } }),
    entry("k1", "tr", T0 + 1300, { type: "thinking_level_change", thinkingLevel: "high", configured: "high" }),
    ompAssistant("o2", "k1", T0 + 2000, "gpt-test-2", u(10, 5, 200)),
  ].join("\n") + "\n");
  let taken = takePiRecord(null, (await readPiRecord(realPort, o, null)).chunk);
  assert.deepEqual([taken.tokens, taken.context, taken.effort, taken.model?.model, taken.contextModel], [775, 210, "high", "gpt-test-2", "gpt-test-2"]);
  assert.equal(usageTokens(u(100, 20, 0, { orchestration: { input: 25, output: 5 }, totalTokens: 150 })), 150, "omp's total, orchestration in");
  appendFileSync(o, entry("k2", "o2", T0 + 3000, { type: "thinking_level_change", thinkingLevel: null, configured: null }) + "\n");
  taken = takePiRecord(taken, (await readPiRecord(realPort, o, taken)).chunk);
  assert.equal(taken.effort, null, "an unset level clears the one shown");
  appendFileSync(o, entry("rb", "k2", T0 + 4000, { type: "reset_boundary" }) + "\n");
  taken = takePiRecord(taken, (await readPiRecord(realPort, o, taken)).chunk);
  assert.deepEqual([taken.tokens, taken.context, taken.model?.model], [775, null, "gpt-test-2"], "a reset empties the context, the tokens stay");
}

// A tail that holds no response (one tool result larger than the read) looks once before it, and
// takes the last response there: its model, level, context and time, with nothing more counted.
{
  const big = join(base, "big.jsonl");
  writeFileSync(big, [
    JSON.stringify({ type: "session", version: 3, id: "b", timestamp: iso(T0), cwd: "/w" }),
    assistant("a1", null, T0 + 1000, usage(100, 50, 1000, 2000), { stopReason: "toolUse", thinkingLevel: "low" }),
    entry("r1", "a1", T0 + 1500, { type: "message", message: { role: "toolResult", toolCallId: "c1", toolName: "bash", content: [{ type: "text", text: "z".repeat(600 * 1024) }], isError: false, timestamp: T0 + 1500 } }),
  ].join("\n") + "\n");
  const taken = takePiRecord(null, (await readPiRecord(realPort, big, null)).chunk);
  assert.deepEqual([taken.whole, taken.model, taken.at, taken.since], [false, null, null, null]);
  const looked = await lookBackPi(realPort, big, taken);
  assert.equal(looked.ok, true);
  assert.deepEqual([looked.record.model, looked.record.effort, looked.record.context, looked.record.at, looked.record.tokens, looked.record.looked],
    [{ model: "claude-test-1", provider: "anthropic" }, "low", 3100, T0 + 1000, 0, true]);
  assert.equal((await lookBackPi({ exec: () => { throw new Error("looked again"); } }, big, looked.record)).record, looked.record, "once");
  // A compaction after that response: the context stays unknown.
  appendFileSync(big, entry("c1", "r1", T0 + 2000, { type: "compaction", summary: "s", firstKeptEntryId: "r1", tokensBefore: 9000 }) + "\n"
    + entry("r2", "c1", T0 + 2500, { type: "message", message: { role: "toolResult", toolCallId: "c2", toolName: "bash", content: [{ type: "text", text: "y".repeat(600 * 1024) }], isError: false, timestamp: T0 + 2500 } }) + "\n");
  const again = takePiRecord(null, (await readPiRecord(realPort, big, null)).chunk);
  const after = (await lookBackPi(realPort, big, again)).record;
  assert.deepEqual([after.model?.model, after.context], ["claude-test-1", null]);
}

// The tail's own events are newer than the response found before it, so they win: a level change
// there keeps its level, and a reset or a compaction there leaves the context unknown.
{
  const head = [
    JSON.stringify({ type: "session", version: 3, id: "n", timestamp: iso(T0), cwd: "/w" }),
    assistant("a1", null, T0 + 1000, usage(100, 50, 1000, 2000), { stopReason: "toolUse", thinkingLevel: "low" }),
    entry("r1", "a1", T0 + 1500, { type: "message", message: { role: "toolResult", toolCallId: "c1", toolName: "bash", content: [{ type: "text", text: "z".repeat(600 * 1024) }], isError: false, timestamp: T0 + 1500 } }),
  ];
  const looked = async (...more) => {
    const path = join(base, "newer.jsonl");
    writeFileSync(path, [...head, ...more].join("\n") + "\n");
    const taken = takePiRecord(null, (await readPiRecord(realPort, path, null)).chunk);
    return (await lookBackPi(realPort, path, taken)).record;
  };
  const level = entry("k1", "r1", T0 + 2000, { type: "thinking_level_change", thinkingLevel: "high" });
  const reset = entry("rb", "k1", T0 + 2500, { type: "reset_boundary" });
  let after = await looked(level);
  assert.deepEqual([after.model?.model, after.effort, after.context, after.at], ["claude-test-1", "high", 3100, T0 + 1000]);
  after = await looked(level, reset);
  assert.deepEqual([after.model?.model, after.effort, after.context, after.contextModel], ["claude-test-1", "high", null, null]);
  after = await looked(entry("k1", "r1", T0 + 2000, { type: "thinking_level_change", thinkingLevel: null }));
  assert.equal(after.effort, null, "an unset level in the tail stays unset");
}

// A read past the record's start that begins right after a newline begins with a whole line: that
// line counts. One that begins inside a line drops the part.
{
  const path = join(base, "edge.jsonl");
  const a1 = assistant("a1", null, T0 + 1000, usage(100, 50, 1000, 2000));
  const a2 = assistant("a2", "a1", T0 + 2000, usage(10, 20, 3000, 100), { thinkingLevel: "high" });
  writeFileSync(path, [JSON.stringify({ type: "session", version: 3, id: "e", timestamp: iso(T0), cwd: "/w" }), a1, a2].join("\n") + "\n");
  const whole = takePiRecord(null, (await readPiRecord(realPort, path, null, { max: Buffer.byteLength(a2) + 1 })).chunk);
  assert.deepEqual([whole.whole, whole.tokens, whole.model?.model, whole.context, whole.since], [false, 3130, "claude-test-1", 3110, T0 + 2000]);
  const cut = takePiRecord(null, (await readPiRecord(realPort, path, null, { max: Buffer.byteLength(a2) + 3 })).chunk);
  assert.deepEqual([cut.tokens, cut.model?.model], [3130, "claude-test-1"], "the end of a1's line alone is dropped");
}

// lookBackPi finds each of the model, the level and the context on its own: the newest line before
// the bytes read that tells it, unless the bytes read already did. Records here: a1 on claude-test-1
// (context 3,100, level "low"), then what each case adds, read from where the last lines start.
//   a2  claude-test-2, 10 in, 20 out, 3,000 read, 100 written: 3,130, context 3,110
//   a2x claude-test-2, failed (stopReason "error"), 5 in: no context
{
  const a1 = assistant("a1", null, T0 + 1000, usage(100, 50, 1000, 2000), { stopReason: "toolUse", thinkingLevel: "low" });
  const a2 = assistant("a2", "a1", T0 + 2000, usage(10, 20, 3000, 100), { model: "claude-test-2" });
  const a2x = assistant("a2", "a1", T0 + 2000, usage(5, 0, 0, 0), { model: "claude-test-2", stopReason: "error" });
  const write = (name, lines) => {
    const path = join(base, name);
    writeFileSync(path, [JSON.stringify({ type: "session", version: 3, id: "f", timestamp: iso(T0), cwd: "/w" }), ...lines].join("\n") + "\n");
    return path;
  };
  // The tail: the last lines given, from their start.
  const tailOf = async (path, last) => takePiRecord(null, (await readPiRecord(realPort, path, null, { max: last.reduce((n, line) => n + Buffer.byteLength(line) + 1, 0) })).chunk);
  const fields = (r) => [r.model?.model ?? null, r.effort, r.context, r.contextModel];

  // A level change just before a tail that holds a response naming no level.
  let path = write("level.jsonl", [a1, entry("k1", "a1", T0 + 1500, { type: "thinking_level_change", thinkingLevel: "high" }), a2]);
  let taken = await tailOf(path, [a2]);
  assert.deepEqual([taken.whole, taken.tokens, ...fields(taken)], [false, 3130, "claude-test-2", null, 3110, "claude-test-2"]);
  let looked = await lookBackPi(realPort, path, taken);
  assert.deepEqual([looked.ok, ...fields(looked.record), looked.record.tokens], [true, "claude-test-2", "high", 3110, "claude-test-2", 3130], "the level from before, the rest from the tail");

  // A tail with a failed response alone: its model, and the context of the last response that told one.
  path = write("failed.jsonl", [a1, a2x]);
  looked = await lookBackPi(realPort, path, await tailOf(path, [a2x]));
  assert.deepEqual(fields(looked.record), ["claude-test-2", "low", 3100, "claude-test-1"]);
  // ... unless a reset came between them: the context stays unknown.
  path = write("reset.jsonl", [a1, entry("rb", "a1", T0 + 1500, { type: "reset_boundary" }), a2x]);
  looked = await lookBackPi(realPort, path, await tailOf(path, [a2x]));
  assert.deepEqual(fields(looked.record), ["claude-test-2", "low", null, null]);
  // Each is told by its own last line, however many of the others' came after it: a level set before
  // six responses, a context before six failed ones, a model before six level changes.
  const levelK = (id, level) => entry(id, "a1", T0 + 1500, { type: "thinking_level_change", thinkingLevel: level });
  const six = (line) => Array.from({ length: 6 }, () => line);
  path = write("many-responses.jsonl", [a1, levelK("k1", "high"), ...six(a2), a2x]);
  looked = await lookBackPi(realPort, path, await tailOf(path, [a2x]));
  assert.deepEqual(fields(looked.record), ["claude-test-2", "high", 3110, "claude-test-2"]);
  path = write("many-failed.jsonl", [a1, ...six(a2x), a2x]);
  looked = await lookBackPi(realPort, path, await tailOf(path, [a2x]));
  assert.deepEqual(fields(looked.record), ["claude-test-2", "low", 3100, "claude-test-1"]);
  path = write("many-levels.jsonl", [a1, ...six(levelK("k1", "high")), levelK("k2", "max")]);
  looked = await lookBackPi(realPort, path, await tailOf(path, [levelK("k2", "max")]));
  assert.deepEqual(fields(looked.record), ["claude-test-1", "max", 3100, "claude-test-1"]);
  // A failed response before the level changes is still the last model; the context is the one's before it.
  path = write("many-after-failed.jsonl", [a1, a2x, ...six(levelK("k1", "high")), levelK("k2", "max")]);
  looked = await lookBackPi(realPort, path, await tailOf(path, [levelK("k2", "max")]));
  assert.deepEqual(fields(looked.record), ["claude-test-2", "max", 3100, "claude-test-1"]);
  // A reset among them still leaves the context unknown.
  path = write("many-reset.jsonl", [a1, entry("rb", "a1", T0 + 1500, { type: "reset_boundary" }), ...six(a2x), a2x]);
  looked = await lookBackPi(realPort, path, await tailOf(path, [a2x]));
  assert.deepEqual(fields(looked.record), ["claude-test-2", "low", null, null]);
  // A line too long to take that sets the level: unknown, not the level before it.
  const wide = assistant("a2", "a1", T0 + 2000, usage(10, 20, 3000, 100), { model: "claude-test-2", thinkingLevel: "high", content: [{ type: "text", text: "w".repeat(LOOK_LINE) }] });
  path = write("many-wide.jsonl", [a1, wide, ...six(a2), a2x]);
  looked = await lookBackPi(realPort, path, await tailOf(path, [a2x]));
  assert.deepEqual(fields(looked.record), ["claude-test-2", null, 3110, "claude-test-2"]);
  // A level unset in the tail stays unset.
  const unset = entry("k1", "a1", T0 + 1500, { type: "thinking_level_change", thinkingLevel: null });
  path = write("unset.jsonl", [a1, unset, a2x]);
  looked = await lookBackPi(realPort, path, await tailOf(path, [unset, a2x]));
  assert.deepEqual(fields(looked.record), ["claude-test-2", null, 3100, "claude-test-1"]);
}

// A tail that starts inside the newest response: the look before it reads that line to its end,
// and takes it, not the response before it. When that line can't be taken whole (longer than
// LOOK_LINE) the response stays unknown.
{
  const a1 = assistant("a1", null, T0 + 1000, usage(100, 50, 1000, 2000), { stopReason: "toolUse", thinkingLevel: "low" });
  const r1 = entry("r1", "a2", T0 + 2500, { type: "message", message: { role: "toolResult", toolCallId: "c1", toolName: "bash", content: [{ type: "text", text: "ok" }], isError: false, timestamp: T0 + 2500 } });
  const across = async (name, a2) => {
    const path = join(base, name);
    writeFileSync(path, [JSON.stringify({ type: "session", version: 3, id: "x", timestamp: iso(T0), cwd: "/w" }), a1, a2, r1].join("\n") + "\n");
    // Ten bytes into a2's line.
    const taken = takePiRecord(null, (await readPiRecord(realPort, path, null, { max: Buffer.byteLength(a2) - 10 + 1 + Buffer.byteLength(r1) + 1 })).chunk);
    assert.deepEqual([taken.whole, taken.model, taken.tokens], [false, null, 0], "a2's part is dropped");
    return { path, taken };
  };
  const a2 = assistant("a2", "a1", T0 + 2000, usage(10, 20, 3000, 100), { model: "claude-test-2", thinkingLevel: "high" });
  const { path, taken } = await across("across.jsonl", a2);
  // A failed read (awk here) is a failure, and isn't kept as looked: the next read looks again.
  failing("awk", true);
  const failed = await lookBackPi(port, path, taken);
  failing("awk", false);
  assert.deepEqual([failed.ok, failed.msg?.key, failed.record.looked, failed.record.model], [false, "status.recordFailed", undefined, null]);
  const looked = await lookBackPi(realPort, path, failed.record);
  assert.deepEqual([looked.ok, looked.record.looked, looked.record.model?.model, looked.record.effort, looked.record.context, looked.record.at],
    [true, true, "claude-test-2", "high", 3110, T0 + 2000]);
  const long = assistant("a2", "a1", T0 + 2000, usage(10, 20, 3000, 100), { model: "claude-test-2", content: [{ type: "text", text: "w".repeat(LOOK_LINE) }] });
  const big = await across("across-long.jsonl", long);
  const unknown = (await lookBackPi(realPort, big.path, big.taken)).record;
  assert.deepEqual([unknown.model, unknown.effort, unknown.context, unknown.looked], [null, null, null, true], "not a1's");
}

// Pi: a tail that holds no whole entry (one tool result longer than the read) leaves the active
// branch unknown, not one without a response: the look before it takes the context of the last
// response there, 100 + 50 + 1000 + 2000 = 3150 (Pi's totalTokens).
{
  const path = join(base, "pi-big.jsonl");
  writeFileSync(path, [
    JSON.stringify({ type: "session", version: 3, id: "pb", timestamp: iso(T0), cwd: "/w" }),
    assistant("a1", null, T0 + 1000, usage(100, 50, 1000, 2000), { stopReason: "toolUse" }),
    entry("r1", "a1", T0 + 1500, { type: "message", message: { role: "toolResult", toolCallId: "c1", toolName: "bash", content: [{ type: "text", text: "z".repeat(600 * 1024) }], isError: false, timestamp: T0 + 1500 } }),
  ].join("\n") + "\n");
  const taken = takePiRecord(null, (await readPiRecord(realPort, path, null)).chunk, "pi");
  assert.deepEqual([taken.whole, taken.toldContext], [false, false]);
  const looked = (await lookBackPi(realPort, path, taken, { kind: "pi" })).record;
  assert.deepEqual([looked.model?.model, looked.context], ["claude-test-1", 3150]);
}
