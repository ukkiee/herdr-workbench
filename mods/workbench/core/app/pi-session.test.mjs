// bun pi-session.test.mjs: how a Pi or omp terminal leads to its session record, and what the Agent
// Section takes from the record. The find runs through sh as the mod does, on folders and records
// made under a temporary folder, with a stand-in ps for the process's tty and start (and the real
// ps once, for the start's format); the records have Pi's line types and keys and made-up values.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, mkdirSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { piFolder, findPiSession, startOf, readPiRecord, takePiRecord, contextOf, lookBackPi, usageTokens } from "./pi-session.js";
import { readerByKey } from "../domain/agent-readers.js";

const base = realpathSync(tempDir("pi-session-"));
const home = join(base, "home");
const bin = join(base, "bin");
mkdirSync(bin, { recursive: true });
// ps stands in for the real one: it prints what the test wrote for the fields asked (tty= with
// args=, or lstart=), and exits 1 with nothing printed, as ps does for a pid that is gone, while
// the file "gone" is there; with the file "denied", it fails to run, as when its run is refused.
writeFileSync(join(bin, "ps"), '#!/bin/sh\nd=$(dirname "$0"); [ -f "$d/gone" ] && exit 1; [ -f "$d/denied" ] && { echo "sh: ps: Operation not permitted" >&2; exit 126; }; case "$*" in *tty=*) cat "$d/tty";; *lstart=*) cat "$d/lstart";; esac\n');
chmodSync(join(bin, "ps"), 0o755);
// stat counts its runs, and with the file "gnu" answers as GNU stat does: -c with its format, and
// -f (file system status there) with a file system's lines for each file and a failure.
writeFileSync(join(bin, "stat"), [
  "#!/bin/sh",
  'd=$(dirname "$0"); echo x >> "$d/stat-runs"',
  '[ -f "$d/gnu" ] || exec /usr/bin/stat "$@"',
  'case $1 in',
  '  -c) shift 2; exec /usr/bin/stat -f "%m %N" "$@";;',
  '  -f) shift 2; for f; do printf \'  File: "%s"\\n    ID: 0        Namelen: 255     Type: ext2/ext3\\n\' "$f"; done; echo "stat: cannot read file system information for \'%m\'" >&2; exit 1;;',
  'esac',
].join("\n") + "\n");
chmodSync(join(bin, "stat"), 0o755);
const fake = (field, text) => writeFileSync(join(bin, field), text);
const statRuns = () => { try { return readFileSync(join(bin, "stat-runs"), "utf8").split("\n").filter(Boolean).length; } catch { return 0; } };
const psGone = (gone) => (gone ? writeFileSync(join(bin, "gone"), "") : rmSync(join(bin, "gone"), { force: true }));
const execWith = (PATH) => async (command, args, options) => {
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout, env: { ...process.env, PATH } });
  if (r.error) throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
const port = { exec: execWith(`${bin}:${process.env.PATH}`) };
const realPort = { exec: execWith(process.env.PATH) };
const pi = readerByKey("pi"), omp = readerByKey("omp");
const iso = (ms) => new Date(ms).toISOString();

// Pi's rule for the session folder: the leading separator gone, /, \ and : each a dash.
assert.equal(piFolder("/Users/me/work/app"), "--Users-me-work-app--");
assert.equal(piFolder("/a/b:c\\d"), "--a-b-c-d--");

// ps lstart in the C locale is local time; a single-digit day is padded with a space.
assert.equal(startOf("Thu Dec 17 11:29:48 2026"), Date.parse("2026-12-17T11:29:48"));
assert.equal(startOf("Mon Dec  7 09:05:01 2026"), Date.parse("2026-12-07T09:05:01"));
assert.equal(startOf(""), null);
assert.equal(startOf("yesterday"), null);

// omp: the breadcrumb of the foreground process's tty names the session file.
{
  const cwd = join(base, "repo");
  const crumbs = join(home, ".omp", "agent", "terminal-sessions");
  mkdirSync(crumbs, { recursive: true });
  const file = join(home, ".omp", "agent", "sessions", piFolder(cwd), "2026-12-17T02-00-00-000Z_s1.jsonl");
  fake("tty", "ttys012\n");
  writeFileSync(join(crumbs, "ttys012"), `${cwd}\n${file}\ncwdstat 1 2\n`);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd), { ok: true, session: { path: file } });
  // A session file named relative to the breadcrumb's folder.
  writeFileSync(join(crumbs, "ttys012"), `${cwd}\n.omp-sessions/work.jsonl\n`);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd), { ok: true, session: { path: join(cwd, ".omp-sessions", "work.jsonl") } });
  // Not written yet: "fresh".
  writeFileSync(join(crumbs, "ttys012"), `${cwd}\n${file}\nfresh\ncwdstat 1 2\n`);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd), { ok: true, session: null });
  // A breadcrumb of another folder: an omp this terminal ran before, elsewhere.
  writeFileSync(join(crumbs, "ttys012"), `${join(base, "other")}\n${file}\n`);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd), { ok: true, session: null });
  // A process run without saving its session (--no-session) leaves the breadcrumb of the omp
  // before it in place: that one isn't this session's.
  writeFileSync(join(crumbs, "ttys012"), `${cwd}\n${file}\n`);
  fake("tty", "ttys012  /opt/bin/bun /opt/bin/omp --no-session\n");
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd), { ok: true, session: null });
  fake("tty", "ttys012  /opt/bin/bun /opt/bin/omp --model x\n");
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd), { ok: true, session: { path: file } });
  // Linux: ps names the tty pts/3, omp's breadcrumb pts-3 (its terminal id: /dev/ dropped, every / a dash).
  writeFileSync(join(crumbs, "pts-3"), `${cwd}\n${file}\n`);
  fake("tty", "pts/3    omp\n");
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd), { ok: true, session: { path: file } });
  // The process is gone (ps prints nothing and exits 1): no record to tell, not a failure.
  psGone(true);
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd), { ok: true, session: null });
  psGone(false);
  // ps that can't run is a failure, not "no process".
  writeFileSync(join(bin, "denied"), "");
  const noPs = await findPiSession(port, omp, home, 4242, cwd);
  rmSync(join(bin, "denied"));
  assert.deepEqual([noPs.ok, noPs.msg?.key], [false, "status.recordFailed"]);
  // No breadcrumb for the tty, and no tty at all.
  fake("tty", "ttys099\n");
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd), { ok: true, session: null });
  fake("tty", "??\n");
  assert.deepEqual(await findPiSession(port, omp, home, 4242, cwd), { ok: true, session: null });
  // A breadcrumb it can't read is a failure, not "no record".
  fake("tty", "ttys012\n");
  chmodSync(join(crumbs, "ttys012"), 0o000);
  const failed = await findPiSession(port, omp, home, 4242, cwd);
  chmodSync(join(crumbs, "ttys012"), 0o600);
  assert.equal(failed.ok, false);
  assert.equal(failed.msg.key, "status.recordFailed");
}

// Pi: the newest record in the terminal folder's session folder changed since the process started.
{
  const cwd = join(base, "pi-repo");
  const folder = join(home, ".pi", "agent", "sessions", piFolder(cwd));
  const started = Date.parse("2026-12-17T11:00:00");
  fake("lstart", "Thu Dec 17 11:00:00 2026\n");
  // No session folder yet: Pi writes none before the first message.
  assert.deepEqual(await findPiSession(port, pi, home, 4242, cwd), { ok: true, session: null });
  mkdirSync(folder, { recursive: true });
  // A record starts with Pi's session header, which names the folder it was started in.
  const at = (name, ms, where = cwd) => {
    const path = join(folder, name);
    writeFileSync(path, JSON.stringify({ type: "session", version: 3, id: name, timestamp: iso(ms), cwd: where }) + "\n");
    utimesSync(path, ms / 1000, ms / 1000);
    return path;
  };
  at("2026-12-16T09-00-00-000Z_old.jsonl", started - 3600000);
  assert.deepEqual(await findPiSession(port, pi, home, 4242, cwd), { ok: true, session: null }, "only a record from before the start");
  const one = at("2026-12-17T02-00-05-000Z_one.jsonl", started + 5000);
  assert.deepEqual(await findPiSession(port, pi, home, 4242, cwd), { ok: true, session: { path: one } });
  const two = at("2026-12-17T02-10-00-000Z_two.jsonl", started + 600000);
  assert.deepEqual(await findPiSession(port, pi, home, 4242, cwd), { ok: true, session: { path: two } }, "the newest of two");
  // Written in the second the process started counts.
  const same = at("2026-12-17T02-00-00-000Z_same.jsonl", started + 900000);
  utimesSync(same, started / 1000, started / 1000);
  assert.deepEqual(await findPiSession(port, pi, home, 4242, cwd), { ok: true, session: { path: two } });
  // Another folder whose session folder has the same name (/a-b and /a/b both make --a-b--): its
  // newer record isn't this terminal's.
  at("2026-12-17T02-20-00-000Z_else.jsonl", started + 1200000, cwd.replace(/-repo$/, "/repo"));
  assert.deepEqual(await findPiSession(port, pi, home, 4242, cwd), { ok: true, session: { path: two } }, "the header's cwd decides");
  // One stat for every record, not one a record (and one more that picks the format).
  for (let i = 0; i < 30; i++) at(`2026-12-16T08-00-${String(i).padStart(2, "0")}-000Z_x.jsonl`, started - 7200000);
  rmSync(join(bin, "stat-runs"), { force: true });
  assert.deepEqual(await findPiSession(port, pi, home, 4242, cwd), { ok: true, session: { path: two } });
  assert.ok(statRuns() <= 2, `stat ran ${statRuns()} times`);
  // GNU stat: -f is about file systems there, and prints for each record before it fails.
  writeFileSync(join(bin, "gnu"), "");
  assert.deepEqual(await findPiSession(port, pi, home, 4242, cwd), { ok: true, session: { path: two } }, "GNU stat's format");
  rmSync(join(bin, "gnu"));
  // The process is gone: ps prints nothing and exits 1.
  psGone(true);
  assert.deepEqual(await findPiSession(port, pi, home, 4242, cwd), { ok: true, session: null });
  psGone(false);
  // ps that can't run is a failure.
  writeFileSync(join(bin, "denied"), "");
  const noPs = await findPiSession(port, pi, home, 4242, cwd);
  rmSync(join(bin, "denied"));
  assert.deepEqual([noPs.ok, noPs.msg?.key], [false, "status.recordFailed"]);
}

// The real ps's start of a process just started is read as about now.
{
  const cwd = join(base, "pi-real");
  const child = spawn("/bin/sleep", ["30"], { stdio: "ignore" });
  try {
    const folder = join(home, ".pi", "agent", "sessions", piFolder(cwd));
    mkdirSync(folder, { recursive: true });
    const path = join(folder, "now.jsonl");
    const head = JSON.stringify({ type: "session", version: 3, id: "s", timestamp: new Date().toISOString(), cwd }) + "\n";
    writeFileSync(path, head);
    const later = Date.now() / 1000 + 5;
    utimesSync(path, later, later);
    const early = join(folder, "early.jsonl");
    writeFileSync(early, head);
    utimesSync(early, Date.now() / 1000 - 60, Date.now() / 1000 - 60);
    assert.deepEqual(await findPiSession(realPort, pi, home, child.pid, cwd), { ok: true, session: { path } });
  } finally {
    child.kill();
  }
  // The real ps on a process that has ended: no record, not a failure.
  await new Promise((done) => (child.exitCode !== null || child.signalCode !== null ? done() : child.once("exit", done)));
  assert.deepEqual(await findPiSession(realPort, pi, home, child.pid, cwd), { ok: true, session: null });
  assert.deepEqual(await findPiSession(realPort, omp, home, child.pid, cwd), { ok: true, session: null });
}

// What the Agent Section takes from a record. Five responses on one model, with the cache:
//   a1  100 in, 50 out, 1,000 read, 2,000 written: 3,150, context 3,150 (omp: 3,100 sent)
//   a2  10 in, 20 out, 3,000 read, 100 written, thinking "high": 3,130, context 3,130 (omp 3,110)
//   a3  aborted, on another branch of the tree (its parent a1's tool result): 5 in, counted, no context
// then a compaction whose summary took 200 in and 100 out, then
//   a4  50 in, 10 out, 500 read: 560, context 560 (omp 550)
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
  const taken = takePiRecord(null, read.chunk, "pi");
  assert.deepEqual([taken.whole, taken.since, taken.tokens, taken.context, taken.effort, taken.at], [true, T0 + 1000, 6285, 3130, "high", T0 + 3000]);
  assert.deepEqual(taken.model, { model: "claude-test-1", provider: "anthropic" });
  assert.equal(takePiRecord(null, read.chunk, "omp").context, 3110, "omp counts what was sent");
  // Read on: a compaction leaves the context unknown until the next response.
  appendFileSync(record, entry("c1", "a2", T0 + 4000, { type: "compaction", summary: "s", firstKeptEntryId: "a2", tokensBefore: 3130, usage: usage(200, 100, 0, 0) }) + "\n");
  read = await readPiRecord(realPort, record, taken);
  const compacted = takePiRecord(taken, read.chunk, "pi");
  assert.deepEqual([compacted.tokens, compacted.context, compacted.at], [6585, null, T0 + 3000]);
  appendFileSync(record, assistant("a4", "c1", T0 + 5000, usage(50, 10, 500, 0)) + "\n");
  read = await readPiRecord(realPort, record, compacted);
  const after = takePiRecord(compacted, read.chunk, "pi");
  assert.deepEqual([after.tokens, after.context, after.at, after.since, after.whole], [7145, 560, T0 + 5000, T0 + 1000, true]);
  assert.equal(takePiRecord(null, (await readPiRecord(realPort, record, null)).chunk, "omp").context, 550);
  // A read that starts past the record's start counts from the first call it reads whole.
  const tail = takePiRecord(null, (await readPiRecord(realPort, record, null, { max: 1200 })).chunk, "pi");
  assert.equal(tail.whole, false);
  assert.ok(tail.tokens < 7145 && tail.since > T0 + 1000, "counted from the bytes read");
}

// omp's context: the snapshot's prompt, less what history rewrites removed; usage.contextTokens
// when the provider gave it; nothing for an aborted or failed response.
assert.equal(contextOf("omp", { role: "assistant", usage: usage(10, 5, 90, 0), contextSnapshot: { promptTokens: 4000, historyRewriteTokensRemoved: 500 } }), 3500);
assert.equal(contextOf("omp", { role: "assistant", usage: { ...usage(10, 5, 90, 0), contextTokens: 777 } }), 777);
assert.equal(contextOf("omp", { role: "assistant", usage: usage(0, 40, 0, 0) }), null, "output alone tells no context");
assert.equal(contextOf("omp", { role: "assistant", usage: { input: 0, output: 40, cacheRead: 0, cacheWrite: 0, totalTokens: 100 } }), 100, "no prompt tokens: the whole usage");
assert.equal(contextOf("omp", { role: "assistant", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 900, orchestration: { input: 900 } } }), null, "orchestration alone is no context");
assert.equal(contextOf("pi", { role: "assistant", usage: usage(1, 2, 3, 4), stopReason: "error" }), null);
assert.equal(contextOf("pi", { role: "assistant", usage: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } }), 10, "no totalTokens: the parts added");
assert.equal(contextOf("pi", { role: "assistant" }), null);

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
  let taken = takePiRecord(null, (await readPiRecord(realPort, o, null)).chunk, "omp");
  assert.deepEqual([taken.tokens, taken.context, taken.effort, taken.model?.model, taken.contextModel], [775, 210, "high", "gpt-test-2", "gpt-test-2"]);
  assert.equal(usageTokens(u(100, 20, 0, { orchestration: { input: 25, output: 5 }, totalTokens: 150 })), 150, "omp's total, orchestration in");
  appendFileSync(o, entry("k2", "o2", T0 + 3000, { type: "thinking_level_change", thinkingLevel: null, configured: null }) + "\n");
  taken = takePiRecord(taken, (await readPiRecord(realPort, o, taken)).chunk, "omp");
  assert.equal(taken.effort, null, "an unset level clears the one shown");
  appendFileSync(o, entry("rb", "k2", T0 + 4000, { type: "reset_boundary" }) + "\n");
  taken = takePiRecord(taken, (await readPiRecord(realPort, o, taken)).chunk, "omp");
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
  const taken = takePiRecord(null, (await readPiRecord(realPort, big, null)).chunk, "pi");
  assert.deepEqual([taken.whole, taken.model, taken.at, taken.since], [false, null, null, null]);
  const looked = await lookBackPi(realPort, big, taken, "pi");
  assert.equal(looked.ok, true);
  assert.deepEqual([looked.record.model, looked.record.effort, looked.record.context, looked.record.at, looked.record.tokens, looked.record.looked],
    [{ model: "claude-test-1", provider: "anthropic" }, "low", 3150, T0 + 1000, 0, true]);
  assert.equal((await lookBackPi({ exec: () => { throw new Error("looked again"); } }, big, looked.record, "pi")).record, looked.record, "once");
  // A compaction after that response: the context stays unknown.
  appendFileSync(big, entry("c1", "r1", T0 + 2000, { type: "compaction", summary: "s", firstKeptEntryId: "r1", tokensBefore: 9000 }) + "\n"
    + entry("r2", "c1", T0 + 2500, { type: "message", message: { role: "toolResult", toolCallId: "c2", toolName: "bash", content: [{ type: "text", text: "y".repeat(600 * 1024) }], isError: false, timestamp: T0 + 2500 } }) + "\n");
  const again = takePiRecord(null, (await readPiRecord(realPort, big, null)).chunk, "pi");
  const after = (await lookBackPi(realPort, big, again, "pi")).record;
  assert.deepEqual([after.model?.model, after.context], ["claude-test-1", null]);
}
