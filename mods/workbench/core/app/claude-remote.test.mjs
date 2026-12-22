// bun claude-remote.test.mjs: an Active session in a space of another machine, read there with one
// exec of REMOTE_SCRIPT. The exec stands in for Herdr's: it notes the machine it was asked to run
// on and runs the script here with HOME set to a temporary folder that plays the other machine's
// home, so the script's sh is what is tested. The record's lines are made up in the shape Claude
// Code writes them.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { readRemoteAgent, REMOTE_MS } from "./claude-remote.js";
import { agentValues } from "./status-agent.js";

const far = realpathSync(tempDir("claude-remote-"));
const T0 = Date.parse("2026-12-01T10:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();
const usage = { input_tokens: 2, cache_creation_input_tokens: 1000, cache_read_input_tokens: 120000, output_tokens: 300,
  cache_creation: { ephemeral_1h_input_tokens: 1000, ephemeral_5m_input_tokens: 0 } };
const request = (id, at) => JSON.stringify({ type: "api-request", id, timestamp: iso(at), cacheControl: [{ value: { type: "ephemeral", ttl: "1h" } }] });
const answer = (model, { id = "m1", ref = "r1", at = T0 + 5000, extra = {} } = {}) => JSON.stringify({ isSidechain: false, type: "assistant",
  message: { model, id, usage }, requestId: `q-${id}`, requestRef: ref, requestedModel: model, timestamp: iso(at), effort: "high", version: "2.1.345", ...extra });
// A record whose last usage lines are a sub-agent's and a synthetic one, after the main answer
// they must not hide, and a user line whose tool result holds the word "usage".
const RECORD = [
  request("r0", T0 - 60000), answer("claude-sonnet-5-5", { id: "m0", ref: "r0", at: T0 - 55000 }),
  request("r1", T0), answer("claude-opus-5-5"),
  JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", content: "grep '\"usage\"' found 3" }] }, toolUseResult: { usage: { input_tokens: 9 } } }),
  answer("claude-haiku-5-5", { id: "m2", extra: { isSidechain: true } }),
  answer("<synthetic>", { id: "m3" }),
  request("r2", T0 + 9000),
  "",
].join("\n");

function session(folder, pid, sessionId, cwd, updatedAt, record = RECORD) {
  mkdirSync(join(far, folder, "sessions"), { recursive: true });
  writeFileSync(join(far, folder, "sessions", `${pid}.json`), JSON.stringify({ pid, sessionId, cwd, startedAt: updatedAt - 1000, updatedAt, version: "2.1.345" }));
  const projects = join(far, folder, "projects", cwd.replace(/[^A-Za-z0-9]/g, "-"));
  mkdirSync(projects, { recursive: true });
  if (record !== null) writeFileSync(join(projects, `${sessionId}.jsonl`), record);
}
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0);
// Claude Code's settings file sits beside the folders and matches .claude* too.
writeFileSync(join(far, ".claude.json"), "{}");

let calls = [];
// held: when set, the exec's answer waits for held.release().
let held = null;
// The machine's clock: its date prints the bar's clock moved by skew, ms, as date +%s does.
let skew = 0;
const bin = join(far, "bin");
mkdirSync(bin);
writeFileSync(join(bin, "date"), "#!/bin/sh\nprintf '%s\\n' \"$FAR_NOW\"\n");
chmodSync(join(bin, "date"), 0o755);
// The exec's timeout stops the script as Herdr's does.
const run = (command, args, timeout) => {
  const r = spawnSync(command, args, { encoding: "utf8", timeout, env: { PATH: `${bin}:${process.env.PATH}`, HOME: far, FAR_NOW: String(Math.floor((clock + skew) / 1000)) } });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
let exec = async (command, args, options) => {
  calls.push({ command, args, options });
  if (!held) return run(command, args, options?.timeout);
  return new Promise((resolve) => { held.release = () => resolve(run(command, args, options?.timeout)); });
};
// The clock the bar hands in (clock.js): deadlines rung by hand here.
let deadlines = [];
const wait = (ms, ring) => { const one = { ms, ring, stopped: false }; deadlines.push(one); return () => { one.stopped = true; }; };
const claude = { key: "claude", name: "Claude Code", icon: "icons/claude.svg", tint: false, agent: true };
const agent = { address: "far/t3", pane: "far/p3", space: "far/s3", app: "claude-code", program: claude };
let terminals = [{ address: "far/t3", foreground: { pid: 35780, name: "claude" } }];
let clock = T0 + 60000;
const port = { exec: (...a) => exec(...a), wait, now: () => clock, home: () => "/Users/me", settings: () => null, snapshot: () => ({ visible: true }),
  readFile: async () => { throw new Error("a remote read reads no file of this computer"); },
  workspace: () => ({ terminals }) };

// One exec on the agent's machine, with the pid of its terminal there; the last answer of the
// main thread gives the model, context, cache (from its request's start) and version. The
// tokens of a whole session and the account's limits can't be told from one line: none.
let state = await readRemoteAgent(port, null, agent, "far");
assert.equal(calls.length, 1);
assert.equal(calls[0].command, "/bin/sh");
assert.deepEqual(calls[0].options, { on: "far", timeout: REMOTE_MS });
assert.ok(calls[0].args.includes("35780"));
assert.equal(REMOTE_MS, 5000);
assert.deepEqual([state.machine, state.pid, state.fail, state.session.sessionId, state.session.account], ["far", 35780, null, "aaaa-1111", join(far, ".claude")]);
let values = agentValues(state, agent, clock);
assert.deepEqual(values.model, { name: "Opus 5.5", model: "claude-opus-5-5", effort: "high", agent: "Claude Code", icon: "icons/claude.svg", tint: false });
assert.deepEqual(values.context, { used: 121002, window: 1000000, compactAt: 365000 });
assert.deepEqual(values.cache, { ttl: "1h", until: T0 + 3600000, left: 3600000 - 60000 });
assert.deepEqual(values.version, { version: "2.1.345", agent: "Claude Code" });
assert.deepEqual([values.tokens, values.limits], [null, null]);
assert.ok(deadlines.length === 1 && deadlines[0].ms === REMOTE_MS && deadlines[0].stopped, "the deadline was let go once exec answered");
// The state holds the last answer alone, not the record's lines.
assert.deepEqual(Object.keys(state.record), ["last"]);

// The machine's clock two minutes behind this computer's, or ahead: its record's times are by its
// clock, and the cache is timed by this computer's, from when the request started here.
for (const off of [-120000, 120000]) {
  skew = off;
  const there = await readRemoteAgent(port, null, agent, "far");
  assert.deepEqual(agentValues(there, agent, clock).cache, { ttl: "1h", until: T0 - off + 3600000, left: 3600000 - 60000 - off }, `a clock off by ${off} ms`);
}
skew = 0;

// A request line that holds a response's marks in its own fields is a candidate to awk, not a
// request line (a known limit, docs/design.md): the response's cache counts from its request's
// start or from its own time, and the response is still the one read.
{
  const odd = JSON.stringify({ type: "api-request", id: "r1", timestamp: iso(T0), cacheControl: [{ value: { type: "ephemeral", ttl: "1h" } }], params: { note: { type: "assistant", usage: 1 } } });
  session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, [odd, answer("claude-opus-5-5"), ""].join("\n"));
  const read = await readRemoteAgent(port, null, agent, "far");
  const got = agentValues(read, agent, clock);
  assert.ok([T0 + 3600000, T0 + 5000 + 3600000].includes(got.cache.until), `until ${got.cache.until}`);
  assert.equal(got.model.model, "claude-opus-5-5");
  session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0);
}

// A line that holds a request and its response inside it (a sub-agent's progress) is a candidate,
// not a request line: the response's cache still counts from its real request, as the popup and a
// local read count it. Past the last 16 requests the popup counts from the response's own time and
// awk may still link the request it names (a known limit, docs/design.md): either, never another.
{
  const progress = (id) => JSON.stringify({ type: "progress", data: { request: { type: "api-request", id, timestamp: iso(T0 + 1000) }, answer: { type: "assistant", requestRef: id, message: { usage } } } });
  const late = answer("claude-opus-5-5", { at: T0 + 76000, extra: { promptCacheRequested: "5m" } });
  const cacheOf = async (lines) => {
    session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, [...lines, ""].join("\n"));
    return agentValues(await readRemoteAgent(port, null, agent, "far"), agent, clock).cache;
  };
  const between = (count) => Array.from({ length: count }, (_, i) => request("x" + i, T0 + 100 + i));
  assert.equal((await cacheOf([request("r1", T0), progress("r1"), late])).until, T0 + 3600000, "a progress line that holds the request");
  assert.equal((await cacheOf([request("r1", T0), ...between(15), progress("x3"), answer("claude-opus-5-5")])).until, T0 + 3600000, "15 requests and a progress line between");
  const far16 = (await cacheOf([request("r1", T0), ...between(16), answer("claude-opus-5-5")])).until;
  assert.ok([T0 + 5000 + 3600000, T0 + 3600000].includes(far16), `16 requests between: until ${far16}`);
  session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0);
}

// Lines of 4 MiB that hold a request's or a response's marks inside them (a sub-agent's progress,
// a tool input naming another request) cost awk one pass each: the read ends well within
// REMOTE_MS, the cache counting from the response's own request.
{
  const pad = "p".repeat(4 * 1024 * 1024);
  const progress = JSON.stringify({ type: "progress", data: { request: { type: "api-request", id: "rn", timestamp: iso(T0) } }, pad });
  const twoRefs = answer("claude-opus-5-5", { id: "m0", ref: "r0", at: T0 - 50000, extra: { message: { model: "claude-opus-5-5", id: "m0", usage,
    content: [{ type: "tool_use", id: "t", name: "x", input: { requestRef: "rn", pad } }] } } });
  assert.ok(twoRefs.indexOf('"requestRef":"rn"') > 0 && twoRefs.indexOf('"requestRef":"rn"') < twoRefs.indexOf('"requestRef":"r0"'), "the tool input's requestRef comes first");
  session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, [request("r0", T0 - 60000), progress, twoRefs, request("r1", T0), answer("claude-opus-5-5"), ""].join("\n"));
  const began = performance.now();
  const read = await readRemoteAgent(port, null, agent, "far");
  const took = performance.now() - began;
  assert.equal(agentValues(read, agent, clock).cache.until, T0 + 3600000, "the cache counts from the request's start");
  assert.ok(took < 2000, `the remote read took ${Math.round(took)} ms`);
  session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0);
}

// Of several account folders whose sessions/ name the pid, the session updated last; a folder
// linked to another is the same one. The newer session's record has no answer yet: the name alone
// (the read there brings answers back, not requests) and the version, and no failure.
session(".claude-work", 35780, "bbbb-2222", "/home/someone/한글 폴더", T0 + 1000, [request("r9", T0), ""].join("\n"));
symlinkSync(join(far, ".claude-work"), join(far, ".claude-zlink"));
calls = [];
state = await readRemoteAgent(port, state, agent, "far");
assert.equal(calls.length, 1);
assert.deepEqual([state.session.sessionId, state.session.account, state.fail], ["bbbb-2222", join(far, ".claude-work"), null]);
values = agentValues(state, agent, clock);
const NAME_ALONE = { name: "Claude Code", model: null, effort: null, agent: null, icon: "icons/claude.svg", tint: false };
assert.deepEqual([values.model, values.context, values.version], [NAME_ALONE, null, { version: "2.1.345", agent: "Claude Code" }]);
session(".claude-work", 35780, "bbbb-2222", "/home/someone/한글 폴더", T0 - 1000, RECORD);
state = await readRemoteAgent(port, state, agent, "far");
assert.equal(state.session.sessionId, "aaaa-1111", "the older one now");

// More than RECORD_MAX after the last answer (one tool result can be larger): it is still found,
// with its request.
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, `${RECORD}${JSON.stringify({ type: "user", message: { content: "x".repeat(600 * 1024) } })}\n`);
state = await readRemoteAgent(port, state, agent, "far");
values = agentValues(state, agent, clock);
assert.deepEqual([state.fail, values.model?.name, values.cache?.until], [null, "Opus 5.5", T0 + 3600000]);
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0);

// The last line grep keeps holds an assistant message inside it (a sub-agent's progress): it is
// no response, and the answer before it is read.
const progress = JSON.stringify({ type: "progress", data: { message: { type: "assistant", isSidechain: false, message: { model: "claude-haiku-5-5", id: "mp", usage } } }, timestamp: iso(T0 + 8000) });
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, `${RECORD}${progress}\n`);
calls = [];
state = await readRemoteAgent(port, state, agent, "far");
assert.deepEqual([state.fail, agentValues(state, agent, clock).model?.name, calls.length], [null, "Opus 5.5", 1]);
// The last RECORD_MAX bytes start inside the last answer: its end alone matches, too few
// candidates to tell, so the same exec looks in the last LOOK_BACK bytes, where the answer is whole.
const cutAnswer = answer("claude-haiku-5-5", { id: "m9", ref: "r2", at: T0 + 9500 }).replace('{"isSidechain"', `{"parentUuid":"${"z".repeat(40 * 1024)}","isSidechain"`);
const afterCut = `${JSON.stringify({ type: "user", message: { content: "x".repeat(512 * 1024 - 20 * 1024) } })}\n`;
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, `${RECORD}${cutAnswer}\n${afterCut}`);
calls = [];
state = await readRemoteAgent(port, state, agent, "far");
assert.deepEqual([state.fail, agentValues(state, agent, clock).model?.name, calls.length], [null, "Haiku 5.5", 1]);
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0);
state = await readRemoteAgent(port, state, agent, "far");

// The last response is one block of 80 KiB: it is the one read, not the response before it.
const bigAnswer = answer("claude-haiku-5-5", { id: "m8", ref: "r2", at: T0 + 9500, extra: { pad: "y".repeat(80 * 1024) } });
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, `${RECORD}${bigAnswer}\n`);
state = await readRemoteAgent(port, state, agent, "far");
assert.deepEqual([state.fail, agentValues(state, agent, clock).model?.name], [null, "Haiku 5.5"]);
// One progress record after the record's sub-agent and synthetic lines, which are no candidates:
// the response is among the newest four candidates, found. Four, or a newer candidate longer than a
// line is taken: the response before them isn't shown as the last one, the name alone is.
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, `${RECORD}${progress}\n`);
calls = [];
state = await readRemoteAgent(port, state, agent, "far");
assert.deepEqual([state.fail, agentValues(state, agent, clock).model?.name, calls.length], [null, "Opus 5.5", 1]);
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, `${RECORD}${progress.concat("\n").repeat(4)}`);
state = await readRemoteAgent(port, state, agent, "far");
assert.deepEqual([state.fail, agentValues(state, agent, clock).model], [null, NAME_ALONE]);
const hugeAnswer = answer("claude-haiku-5-5", { id: "m8", ref: "r2", at: T0 + 9500, extra: { pad: "y".repeat(1100 * 1024) } });
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, `${RECORD}${hugeAnswer}\n`);
state = await readRemoteAgent(port, state, agent, "far");
assert.deepEqual([state.fail, agentValues(state, agent, clock).model], [null, NAME_ALONE]);
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0);
state = await readRemoteAgent(port, state, agent, "far");

// Six "<synthetic>" lines after the last answer, more than a look hands over: they are no
// candidates, and that answer is the one read.
const synthetics = Array.from({ length: 6 }, (_, i) => `${answer("<synthetic>", { id: `s${i}`, at: T0 + 9600 + i })}\n`).join("");
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, `${RECORD}${answer("claude-haiku-5-5", { id: "m7", ref: "r2", at: T0 + 9500 })}\n${synthetics}`);
state = await readRemoteAgent(port, state, agent, "far");
assert.deepEqual([state.fail, agentValues(state, agent, clock).model?.name], [null, "Haiku 5.5"]);
session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0);
state = await readRemoteAgent(port, state, agent, "far");

// A pid no account folder names: no session, no failure, nothing to show.
terminals = [{ address: "far/t3", foreground: { pid: 99999, name: "claude" } }];
const none = await readRemoteAgent(port, state, agent, "far");
assert.deepEqual([none.session, none.fail], [null, null]);
assert.equal(agentValues(none, agent, clock), null);
// No foreground process: nothing asked of the machine.
terminals = [{ address: "far/t3" }];
calls = [];
assert.deepEqual([(await readRemoteAgent(port, state, agent, "far")).pid, calls.length], [null, 0]);
terminals = [{ address: "far/t3", foreground: { pid: 35780, name: "claude" } }];

// A machine it can't reach: failed, with Herdr's reason in one line and the values read before.
const before = state;
exec = async () => { throw new Error("`herdr.exec`: far is unreachable: cannot reach far: ssh: connect to host 10.0.0.9 port 22: Operation timed out\nmore"); };
const lost = await readRemoteAgent(port, before, agent, "far");
assert.equal(lost.fail.key, "status.remoteFailed");
assert.deepEqual(lost.fail.args, { machine: "far", detail: "far is unreachable: cannot reach far: ssh: connect to host 10.0.0.9 port 22: Operation timed out" });
assert.equal(agentValues(lost, agent, clock).model.name, "Opus 5.5", "the values read before stay, to be drawn dim");
// A script that fails there: failed with what it printed.
exec = async () => ({ code: 2, stdout: "", stderr: "sh: tail: not found\n" });
assert.deepEqual((await readRemoteAgent(port, before, agent, "far")).fail, { key: "status.remoteFailed", args: { machine: "far", detail: "sh: tail: not found" } });

// No answer by REMOTE_MS: failed at the deadline, with the values before. While that exec is
// still out no other read starts; its late answer is dropped, and once it came the next read
// runs.
exec = async (command, args, options) => {
  calls.push({ command, args, options });
  return new Promise((resolve) => { held = { release: () => resolve(run(command, args)) }; });
};
calls = []; deadlines = [];
const going = readRemoteAgent(port, before, agent, "far");
await Promise.resolve();
assert.equal(deadlines.length, 1);
deadlines[0].ring();
const slow = await going;
assert.deepEqual(slow.fail, { key: "status.remoteSlow", args: { machine: "far", seconds: 5 } });
assert.equal(agentValues(slow, agent, clock).model.name, "Opus 5.5");
// Within a second, or the read is waiting on the exec still out.
const waiting = await Promise.race([readRemoteAgent(port, slow, agent, "far"), new Promise((go) => setTimeout(() => go({ fail: "it waited on the exec still out" }), 1000))]);
assert.deepEqual([waiting.fail, calls.length], [{ key: "status.remoteBusy", args: { machine: "far" } }, 1]);
held.release();
await new Promise((go) => setTimeout(go, 50));
assert.equal(slow.fail.key, "status.remoteSlow", "the late answer changed nothing");
exec = async (command, args, options) => { calls.push({ command, args, options }); return run(command, args); };
held = null;
const again = await readRemoteAgent(port, slow, agent, "far");
assert.deepEqual([again.fail, calls.length], [null, 2]);
// Nine account folders of their own whose sessions/ name the pid, each record ending in an answer of
// 950,000 bytes: only the session picked hands its candidates over, so the exec prints about one
// answer, well within Herdr's 8 MiB.
{
  const many = realpathSync(tempDir("claude-remote-many-"));
  const big = (i) => answer("claude-haiku-5-5", { id: `mb${i}`, ref: "r1", at: T0 + 9000 + i, extra: { pad: "y".repeat(950000) } });
  for (let i = 0; i < 9; i++) {
    const folder = join(many, `.claude-${i}`);
    mkdirSync(join(folder, "sessions"), { recursive: true });
    writeFileSync(join(folder, "sessions", "35780.json"), JSON.stringify({ pid: 35780, sessionId: `cccc-${i}`, cwd: "/home/someone/app", updatedAt: T0 + i, version: "2.1.345" }));
    mkdirSync(join(folder, "projects", "-home-someone-app"), { recursive: true });
    writeFileSync(join(folder, "projects", "-home-someone-app", `cccc-${i}.jsonl`), `${request("r1", T0)}\n${big(i)}\n`);
  }
  let printed = 0;
  const there = { ...port, exec: async (command, args) => {
    const r = spawnSync(command, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, env: { PATH: `${bin}:${process.env.PATH}`, HOME: many, FAR_NOW: String(Math.floor(clock / 1000)) } });
    printed = Buffer.byteLength(r.stdout ?? "");
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  const read = await readRemoteAgent(there, null, agent, "far");
  assert.deepEqual([read.fail, read.session.sessionId, read.record.last?.at], [null, "cccc-8", T0 + 9008]);
  assert.ok(printed < 2 * 1024 * 1024, `the exec printed ${printed} bytes`);
}

// Without awk on the machine the read fails, with the reason, and keeps what was read before:
// not a look that found no answer.
{
  const bare = realpathSync(tempDir("claude-remote-bin-"));
  for (const tool of ["tail", "head", "ls", "wc", "sed", "tr", "grep", "cat", "pwd"]) {
    const at = spawnSync("/bin/sh", ["-c", `command -v ${tool}`], { encoding: "utf8" }).stdout.trim();
    if (at.startsWith("/")) symlinkSync(at, join(bare, tool));
  }
  const noAwk = { ...port, exec: async (command, args) => {
    const r = spawnSync(command, args, { encoding: "utf8", env: { PATH: bare, HOME: far } });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  const failed = await readRemoteAgent(noAwk, before, agent, "far");
  assert.equal(failed.fail?.key, "status.remoteFailed");
  assert.equal(agentValues(failed, agent, clock).model.name, "Opus 5.5", "the values read before stay, to be drawn dim");
}

// The size of the record picked can't be read there: the read fails with the reason and keeps the
// values read before, rather than looking through no bytes and finding no answer. wc stands in
// for the real one and fails, as a read refused would: a permission bit doesn't stop root.
{
  const shims = realpathSync(tempDir("claude-remote-wc-"));
  writeFileSync(join(shims, "wc"), "#!/bin/sh\necho 'wc: stdin: read error' >&2; exit 1\n");
  chmodSync(join(shims, "wc"), 0o755);
  const noSize = { ...port, exec: async (command, args) => {
    const r = spawnSync(command, args, { encoding: "utf8", env: { PATH: `${shims}:${bin}:${process.env.PATH}`, HOME: far, FAR_NOW: String(Math.floor(clock / 1000)) } });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  const locked = await readRemoteAgent(noSize, before, agent, "far");
  assert.equal(locked.fail?.key, "status.remoteFailed");
  assert.match(locked.fail.args.detail, /wc: stdin: read error/);
  assert.equal(agentValues(locked, agent, clock).model.name, "Opus 5.5", "the values read before stay, to be drawn dim");
}

// A candidate's line that comes out short (tail failing after the candidates were picked): the read
// fails and keeps the values read before, rather than clearing the model. tail stands in for the
// real one there: its first call (the window the candidates are picked from) runs it.
{
  const shims = realpathSync(tempDir("claude-remote-tail-"));
  const realTail = spawnSync("/bin/sh", ["-c", "command -v tail"], { encoding: "utf8" }).stdout.trim();
  const count = join(shims, "count");
  writeFileSync(join(shims, "tail"), [
    "#!/bin/sh",
    "n=$(cat \"$TAIL_COUNT\" 2>/dev/null || echo 0); n=$((n + 1)); echo $n > \"$TAIL_COUNT\"",
    `[ "$n" -le 1 ] && exec ${realTail} "$@"`,
    "echo 'tail: read error' >&2; exit 1",
    "",
  ].join("\n"));
  chmodSync(join(shims, "tail"), 0o755);
  const shimmed = { ...port, exec: async (command, args) => {
    const r = spawnSync(command, args, { encoding: "utf8", env: { PATH: `${shims}:${bin}:${process.env.PATH}`, HOME: far, FAR_NOW: String(Math.floor(clock / 1000)), TAIL_COUNT: count } });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  const short = await readRemoteAgent(shimmed, before, agent, "far");
  assert.equal(short.fail?.key, "status.remoteFailed");
  assert.equal(agentValues(short, agent, clock).model.name, "Opus 5.5", "the values read before stay, to be drawn dim");
}

// An older candidate's line comes out short after the newest came out whole (the file cut short
// between the two): the read fails as a whole and keeps the values read before. tail stands in
// for the real one there and fails at the call that takes that line out: the window, then the
// newest candidate's request and line, then the older one's request and line.
{
  const shims = realpathSync(tempDir("claude-remote-tail-late-"));
  const realTail = spawnSync("/bin/sh", ["-c", "command -v tail"], { encoding: "utf8" }).stdout.trim();
  const count = join(shims, "count");
  writeFileSync(join(shims, "tail"), [
    "#!/bin/sh",
    "n=$(cat \"$TAIL_COUNT\" 2>/dev/null || echo 0); n=$((n + 1)); echo $n > \"$TAIL_COUNT\"",
    `[ "$n" -ne 5 ] && exec ${realTail} "$@"`,
    "echo 'tail: read error' >&2; exit 1",
    "",
  ].join("\n"));
  chmodSync(join(shims, "tail"), 0o755);
  const shimmed = { ...port, exec: async (command, args) => {
    const r = spawnSync(command, args, { encoding: "utf8", env: { PATH: `${shims}:${bin}:${process.env.PATH}`, HOME: far, FAR_NOW: String(Math.floor(clock / 1000)), TAIL_COUNT: count } });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  const late = await readRemoteAgent(shimmed, before, agent, "far");
  assert.equal(late.fail?.key, "status.remoteFailed");
  assert.equal(agentValues(late, agent, clock).model.name, "Opus 5.5", "the values read before stay, to be drawn dim");
}

// The record ends inside a candidate's line, one byte into a character of three (Claude Code still
// writing it): every byte awk counted comes out, so the read doesn't fail. The newest candidate
// can't be read whole, so the last response is unknown and none shows.
{
  const writing = Buffer.from(answer("claude-haiku-5-5", { id: "m7", ref: "r2", at: T0 + 9500, extra: { note: "가".repeat(10) } }));
  const into = writing.indexOf(Buffer.from("가")) + 1;
  session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0, Buffer.concat([Buffer.from(RECORD), writing.subarray(0, into)]));
  const writingNow = await readRemoteAgent(port, before, agent, "far");
  assert.deepEqual([writingNow.fail, writingNow.record?.last], [null, null]);
  session(".claude", 35780, "aaaa-1111", "/home/someone/app", T0);
}

console.log("ok");
