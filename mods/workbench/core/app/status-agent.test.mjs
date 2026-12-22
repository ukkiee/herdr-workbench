// bun status-agent.test.mjs: the Agent Section's read and values for the Active session. The
// account folders and the record are real files under a temporary home, read by the readers'
// sh scripts; Herdr's focus, agents and terminals are stand-ins in their shapes.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { readAgent, agentValues, activeAgent, machineOf, noteFocus, limitsFailure, readsNow, ACCOUNTS_MS, AGENT_READS } from "./status-agent.js";
import { AGENT_READERS } from "../domain/agent-readers.js";
import { LIMITS_MS } from "./claude-limits.js";
import { RECORD_MAX } from "./claude-session.js";
import { summaryTarget } from "./session-helper.js";
import { ACCOUNTS_SCRIPT } from "./agent-accounts.js";
import { QUERY_SCRIPT as OC_QUERY } from "./opencode-session.js";
import { PROCS_SCRIPT as OC_FIND } from "./session-guess.js";
import { piFolder } from "./pi-guess.js";
import { makeDb, session as ocSession } from "../../../../tools/opencode-db.mjs";

const home = realpathSync(tempDir("status-agent-"));
mkdirSync(join(home, ".claude", "sessions"), { recursive: true });
const folder = join(home, ".claude", "projects", "-work-app");
mkdirSync(folder, { recursive: true });
writeFileSync(join(home, ".claude", "sessions", "4242.json"), JSON.stringify({ pid: 4242, sessionId: "1111-2222", cwd: "/work/app", version: "2.1.300" }));
const record = join(folder, "1111-2222.jsonl");

const T0 = Date.parse("2026-12-01T10:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();
const usage = { input_tokens: 2, cache_creation_input_tokens: 1000, cache_read_input_tokens: 120000, output_tokens: 300,
  cache_creation: { ephemeral_1h_input_tokens: 1000, ephemeral_5m_input_tokens: 0 }, service_tier: "standard", speed: "standard", inference_geo: "global" };
const lines = (model) => [
  JSON.stringify({ type: "api-request", id: "r1", timestamp: iso(T0), cacheControl: [{ value: { type: "ephemeral", ttl: "1h" } }] }),
  JSON.stringify({ type: "assistant", isSidechain: false, message: { model, id: "m1", usage }, requestId: "q1", requestRef: "r1",
    requestedModel: model, promptCacheRequested: "1h", timestamp: iso(T0 + 5000), effort: "high", version: "2.1.300" }),
  "",
].join("\n");
writeFileSync(record, lines("claude-opus-5-5"));
// The default account's limits beside its folder, in the shape Claude Code writes.
const FETCHED = T0 - 10 * 60000;
const usageFile = (fetchedAtMs, plan = "Max") => `${JSON.stringify({
  oauthAccount: { planDisplayName: plan },
  cachedUsageUtilization: { fetchedAtMs, utilization: { five_hour: null, seven_day: { utilization: 13, resets_at: "2026-12-05T09:00:00+00:00" } } },
}, null, 2)}\n`;
writeFileSync(join(home, ".claude.json"), usageFile(FETCHED));

let execs = 0;
const exec = async (command, args, options) => {
  execs++;
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
const readFile = async (path) => { try { return readFileSync(path, "utf8"); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };

const claude = { key: "claude", name: "Claude Code", icon: "icons/claude.svg", tint: false, agent: true };
const agent = (address, pane, space, extra = {}) => ({ address, pane, space, app: "claude-code", program: claude, status: "idle", ...extra });
const spaces = [{ id: "s1", machine: null }, { id: "s2", machine: null }, { id: "far/s3", machine: "far" }];
const terminals = [{ address: "t1", pid: 100, foreground: { pid: 4242, name: "claude" } }];
let ws = { focused: { space: "s1", pane: "p1", terminal: "t1" }, agents: [agent("t1", "p1", "s1")], spaces, terminals };
let clock = T0 + 60000;
const port = { exec, readFile, now: () => clock, home: () => home, workspace: () => ws, settings: () => null, snapshot: () => ({ visible: true }) };

// The focused Claude Code agent of this computer is followed; its record gives every value.
let kept = noteFocus({}, port);
let active = activeAgent(kept, port);
assert.equal(active.address, "t1");
let state = await readAgent(port, null, active);
assert.equal(state.pid, 4242, "the foreground pid terminals() gives");
let values = agentValues(state, active, clock);
assert.deepEqual(values.model, { name: "Opus 5.5", model: "claude-opus-5-5", effort: "high", agent: "Claude Code", icon: "icons/claude.svg", tint: false });
assert.deepEqual(values.context, { used: 121002, window: 1000000, compactAt: 365000 });
// The cache from the request's start (T0) for an hour; read a minute later: 59 minutes left.
assert.deepEqual(values.cache, { ttl: "1h", until: T0 + 3600000, left: 3600000 - 60000 });
assert.equal(values.tokens.tokens, 121302);
// 2×4 + 1000×8 + 120000×0.2 + 300×20 = 38008 per million at Opus 5.5's list prices.
assert.ok(Math.abs(values.tokens.cost - 0.038008) < 1e-9);
assert.equal(values.tokens.since, null);
assert.match(values.tokens.asOf, /^\d{4}-\d{2}-\d{2}$/);
assert.deepEqual(values.version, { version: "2.1.300", agent: "Claude Code" });
assert.deepEqual(values.limits, { windows: [{ id: "7d", used: 0.13, resetsAt: Date.parse("2026-12-05T09:00:00Z") }], scoped: [], plan: "Max", fetchedAt: FETCHED,
  age: clock - FETCHED, readAt: clock, agent: "Claude Code" });
// Read before the fetch's stamp (the clock moved back): no age, and the clock it was read by.
assert.deepEqual([agentValues(state, active, FETCHED - 60000).limits.age, agentValues(state, active, FETCHED - 60000).limits.readAt], [0, FETCHED - 60000]);

// Read again within LIMITS_MS: the record's new bytes alone.
execs = 0;
state = await readAgent(port, state, active);
assert.equal(execs, 1);

// Read again an hour on: the account folders again (past ACCOUNTS_MS), the limits (past
// LIMITS_MS) and the record's new bytes (none), and the cache runs down by the clock.
clock += 3600000;
execs = 0;
state = await readAgent(port, state, active);
assert.equal(execs, 3);
assert.ok(LIMITS_MS < 3600000);
assert.equal(agentValues(state, active, clock).cache.left, 0);

// No foreground process in terminals(): no session, nothing read past the account folders.
ws = { ...ws, terminals: [{ address: "t1", pid: 100 }] };
execs = 0;
const nopid = await readAgent(port, state, active);
assert.deepEqual([nopid.pid, nopid.session, nopid.fail, execs], [null, null, null, 0]);
assert.equal(agentValues(nopid, active, clock), null);
ws = { ...ws, terminals };

// A model without a list price: tokens, no amount.
writeFileSync(record, lines("claude-unknown-9"));
const unpriced = agentValues(await readAgent(port, null, active), active, clock);
assert.equal(unpriced.tokens.cost, null);
assert.equal(unpriced.tokens.tokens, 121302);
assert.equal(unpriced.context.window, null, "no window rule for it");
writeFileSync(record, lines("claude-opus-5-5"));

// A record it can't read: a failure, kept with the values read before.
chmodSync(record, 0o000);
const broken = await readAgent(port, state, active);
chmodSync(record, 0o600);
assert.equal(broken.fail.key, "status.recordFailed");
assert.equal(agentValues(broken, active, clock).model.name, "Opus 5.5");

// Limits it can't read: the failure kept apart from the record's, with the limits read before;
// read again, they come back.
chmodSync(join(home, ".claude.json"), 0o000);
clock += LIMITS_MS;
const unread = await readAgent(port, state, active);
chmodSync(join(home, ".claude.json"), 0o600);
assert.deepEqual([unread.fail, unread.limits.fail.key, agentValues(unread, active, clock).limits.plan], [null, "status.limitsFailed", "Max"]);
clock += LIMITS_MS;
assert.equal((await readAgent(port, unread, active)).limits.fail, null);

// A session in another account folder reads that folder's own .claude.json; with none there, a
// failure of its own and nothing of the first account's.
mkdirSync(join(home, ".claude-work", "sessions"), { recursive: true });
mkdirSync(join(home, ".claude-work", "projects", "-work-app"), { recursive: true });
writeFileSync(join(home, ".claude-work", "sessions", "4343.json"), JSON.stringify({ pid: 4343, sessionId: "3333", cwd: "/work/app" }));
writeFileSync(join(home, ".claude-work", "projects", "-work-app", "3333.jsonl"), lines("claude-opus-5-5"));
ws = { ...ws, agents: [...ws.agents, agent("t2", "p2", "s1")], terminals: [...terminals, { address: "t2", pid: 101, foreground: { pid: 4343, name: "claude" } }] };
const work = { ...active, address: "t2", pane: "p2" };
clock += ACCOUNTS_MS;
const bare = await readAgent(port, state, work);
assert.deepEqual([bare.session.account, bare.limits.fail?.key, agentValues(bare, work, clock).limits], [join(home, ".claude-work"), "status.limitsNoFile", null]);
writeFileSync(join(home, ".claude-work", ".claude.json"), usageFile(clock - 60000, "Pro"));
clock += LIMITS_MS;
assert.equal(agentValues(await readAgent(port, bare, work), work, clock).limits.plan, "Pro");
ws = { ...ws, agents: ws.agents.filter((one) => one.address !== "t2"), terminals };

// No session file for the process: nothing to show, and no failure.
writeFileSync(join(home, ".claude", "sessions", "4242.json"), JSON.stringify({ pid: 1, sessionId: "x", cwd: "/x" }));
const none = await readAgent(port, null, active);
assert.equal(none.fail, null);
assert.equal(agentValues(none, active, clock), null);
writeFileSync(join(home, ".claude", "sessions", "4242.json"), JSON.stringify({ pid: 4242, sessionId: "1111-2222", cwd: "/work/app", version: "2.1.300" }));

// A session Claude Code just started has no record until the first message: the model item is the
// name alone, beside the version and limits, and a press opens This session on the record to come.
// Once the message is sent its request line names the model and effort asked for, shown before the
// response; then the response's values take over, the context, cache and tokens with them.
{
  writeFileSync(join(home, ".claude", "sessions", "4242.json"), JSON.stringify({ pid: 4242, sessionId: "5555-6666", cwd: "/work/app", version: "2.1.339" }));
  const fresh = join(folder, "5555-6666.jsonl");
  const unsent = await readAgent(port, null, active);
  assert.deepEqual([unsent.fail, unsent.record], [null, null]);
  const before = agentValues(unsent, active, clock);
  assert.deepEqual(before.model, { name: "Claude Code", model: null, effort: null, agent: null, icon: "icons/claude.svg", tint: false });
  assert.deepEqual([before.context, before.cache, before.tokens, before.version], [null, null, null, { version: "2.1.339", agent: "Claude Code" }]);
  assert.equal(before.limits.plan, "Max");
  assert.equal(summaryTarget(unsent).path, fresh);
  writeFileSync(fresh, JSON.stringify({ type: "api-request", id: "r9", timestamp: iso(clock), params: { model: "claude-opus-5-5", output_config: { effort: "xhigh" } },
    cacheControl: [{ value: { type: "ephemeral", ttl: "1h" } }] }) + "\n");
  const sent = await readAgent(port, unsent, active);
  const asked = agentValues(sent, active, clock);
  assert.deepEqual(asked.model, { name: "Opus 5.5", model: "claude-opus-5-5", effort: "xhigh", agent: "Claude Code", icon: "icons/claude.svg", tint: false });
  assert.deepEqual([asked.context, asked.cache, asked.tokens], [null, null, null]);
  appendFileSync(fresh, lines("claude-opus-5-5"));
  const answered = agentValues(await readAgent(port, sent, active), active, clock);
  assert.deepEqual([answered.model.effort, answered.context.used], ["high", 121002], "the response's effort and context");
  writeFileSync(join(home, ".claude", "sessions", "4242.json"), JSON.stringify({ pid: 4242, sessionId: "1111-2222", cwd: "/work/app", version: "2.1.300" }));
}

// The account folders are listed again only after ACCOUNTS_MS or when the person's choices change.
assert.ok(ACCOUNTS_MS >= 60000);

// Focus on a shell of the same space keeps the agent; its pane closed, nothing; a Codex agent of
// this computer: followed. A Claude Code agent on another machine is followed and read there, with
// one exec on that machine (claude-remote.test.mjs reads what it answers); one in a space not
// listed, nothing.
ws = { ...ws, focused: { space: "s1", pane: "shell", terminal: "t9" } };
kept = noteFocus(kept, port);
assert.equal(activeAgent(kept, port)?.address, "t1");
ws = { ...ws, agents: [] };
assert.equal(activeAgent(noteFocus(kept, port), port), null);
ws = { ...ws, focused: { space: "far/s3", pane: "far/p3", terminal: "far/t3" }, agents: [agent("far/t3", "far/p3", "far/s3")],
  terminals: [...terminals, { address: "far/t3", foreground: { pid: 35780, name: "claude" } }] };
const remote = activeAgent(noteFocus(kept, port), port);
assert.deepEqual([remote?.address, machineOf(port, remote), machineOf(port, active)], ["far/t3", "far", null]);
const asked = [];
const farPort = { ...port, exec: async (command, args, options) => { asked.push(options); return { code: 0, stdout: "", stderr: "" }; } };
const far = await readAgent(farPort, state, remote);
assert.deepEqual([asked.map((one) => one.on), far.machine, far.session, far.fail, far.accounts], [["far"], "far", null, null, state.accounts]);
// Back on this computer's agent: read here again, its account's limits too.
const back = await readAgent(port, far, active);
assert.deepEqual([back.machine, back.session.sessionId, back.limits.account, back.fail], [undefined, "1111-2222", join(home, ".claude"), null]);
ws = { ...ws, spaces: spaces.filter((one) => one.id !== "far/s3") };
assert.equal(activeAgent(noteFocus(kept, port), port), null);
ws = { ...ws, spaces, terminals };
ws = { ...ws, focused: { space: "s2", pane: "p4", terminal: "t4" }, agents: [agent("t4", "p4", "s2", { app: "codex", program: { key: "codex", agent: true } })] };
assert.equal(activeAgent(noteFocus(kept, port), port)?.address, "t4");

// A Codex agent: its process holds its rollout open under ~/.codex/sessions, reached by a second
// account folder too through a link. Its rollout gives every value, its limits included, and
// the cache item says how long ago the last response came.
{
  const day = join(home, ".codex", "sessions", "2026", "12", "01");
  mkdirSync(day, { recursive: true });
  mkdirSync(join(home, ".codex-2"));
  symlinkSync(join(home, ".codex", "sessions"), join(home, ".codex-2", "sessions"));
  const rollout = join(day, "rollout-2026-12-01T10-00-00-0000aaaa-0000-7000-8000-000000000001.jsonl");
  const total = (input, output) => ({ input_tokens: input, cached_input_tokens: 0, output_tokens: output, total_tokens: input + output });
  const count = (at, last, sum, percent) => JSON.stringify({ timestamp: iso(at), type: "event_msg", payload: { type: "token_count",
    info: { total_token_usage: sum, last_token_usage: last, model_context_window: 258400 },
    rate_limits: { primary: { used_percent: percent, window_minutes: 10080, resets_at: 1796000000 }, secondary: null, plan_type: "pro" } } });
  writeFileSync(rollout, `${[
    JSON.stringify({ timestamp: iso(T0), type: "session_meta", payload: { id: "s-own", cli_version: "0.180.0", source: "cli" } }),
    JSON.stringify({ timestamp: iso(T0), type: "turn_context", payload: { model: "gpt-test-1", effort: "high" } }),
    JSON.stringify({ timestamp: iso(T0 + 5000), type: "token_usage_record", payload: { model: "gpt-test-1" } }),
    count(T0 + 5000, total(30000, 200), total(30000, 200), 11),
  ].join("\n")}\n`);
  const holder = spawn("/bin/sh", ["-c", 'exec 3>>"$1" sleep 60', "sh", rollout], { stdio: "ignore" });
  try {
    for (let i = 0; i < 100 && !(spawnSync("lsof", ["-p", String(holder.pid), "-Fn"], { encoding: "utf8" }).stdout ?? "").includes(rollout); i++) await new Promise((resolve) => setTimeout(resolve, 50));
    const codex = { key: "codex", name: "Codex", icon: "icons/codex.svg", tint: true, agent: true };
    ws = { focused: { space: "s2", pane: "p5", terminal: "t5" }, agents: [agent("t5", "p5", "s2", { app: "codex", program: codex })], spaces,
      terminals: [{ address: "t5", foreground: { pid: holder.pid, name: "codex" } }] };
    const one = activeAgent(noteFocus({}, port), port);
    clock = T0 + 65000;
    execs = 0;
    let read = await readAgent(port, null, one);
    assert.equal(execs, 4, "the account folders, lsof, the first lines, the rollout");
    assert.deepEqual([read.kind, read.session.path, read.session.account, read.fail], ["codex", rollout, join(home, ".codex"), null]);
    const values = agentValues(read, one, clock);
    assert.deepEqual(values.model, { name: "gpt-test-1", model: "gpt-test-1", effort: "high", agent: "Codex", icon: "icons/codex.svg", tint: true });
    assert.deepEqual(values.context, { used: 30200, window: 258400, compactAt: null });
    assert.deepEqual(values.cache, { idle: 60000, at: T0 + 5000, agent: "Codex" });
    assert.deepEqual(values.tokens, { tokens: 30200, cost: null, since: null, asOf: values.tokens.asOf });
    assert.deepEqual(values.limits, { windows: [{ id: "7d", used: 0.11, resetsAt: 1796000000 * 1000 }], plan: "Pro 200", fetchedAt: T0 + 5000, age: 60000, readAt: clock, agent: "Codex" });
    assert.deepEqual(values.version, { version: "0.180.0", agent: "Codex" });
    assert.equal(limitsFailure(read), null);
    // Read again: lsof and the rollout's new bytes; the totals are the session's.
    appendFileSync(rollout, `${count(T0 + 70000, total(40000, 500), total(70000, 700), 12)}\n`);
    execs = 0;
    read = await readAgent(port, read, one);
    assert.equal(execs, 2);
    assert.deepEqual([agentValues(read, one, clock).tokens.tokens, agentValues(read, one, clock).limits.windows[0].used], [70700, 0.12]);
    // A rollout it can't read: the failure on the limits too, with the values read before.
    chmodSync(rollout, 0o000);
    const broken = await readAgent(port, read, one);
    chmodSync(rollout, 0o600);
    assert.equal(limitsFailure(broken).key, "status.recordFailed");
    assert.equal(agentValues(broken, one, clock).tokens.tokens, 70700);
    // On another machine a Codex agent is followed but not read: no command and no file, Herdr's
    // name and icon alone on the model item.
    ws = { ...ws, focused: { space: "far/s3", pane: "far/p6", terminal: "far/t6" }, agents: [agent("far/t6", "far/p6", "far/s3", { app: "codex", program: codex })] };
    const far = activeAgent(noteFocus({}, port), port);
    assert.equal(far?.address, "far/t6");
    const calls = [];
    const quiet = { ...port, exec: async (...args) => { calls.push(args); return { code: 1, stdout: "", stderr: "" }; }, readFile: async (path) => { calls.push([path]); return null; } };
    const unread = await readAgent(quiet, read, far);
    assert.deepEqual(calls, []);
    assert.deepEqual([unread.unread, unread.kind, unread.name, unread.session, unread.fail], [true, "codex", "Codex", null, null]);
    assert.deepEqual(agentValues(unread, far, clock), { model: { name: "Codex", model: null, effort: null, agent: null, icon: "icons/codex.svg", tint: true },
      context: null, cache: null, tokens: null, limits: null, version: null });
    assert.equal(limitsFailure(unread), null);
  } finally {
    holder.kill();
  }
}

// An agent Herdr knows that the table doesn't read (Amp): followed, and its read runs no command and
// reads no file, the Claude Code path above included. Its values are Herdr's name and icon for the
// program on the model item alone. Back on the Claude Code agent, that one is read as before.
{
  const pi = { key: "amp", name: "Amp", icon: "icons/amp.svg", tint: true, agent: true };
  ws = { focused: { space: "s1", pane: "p8", terminal: "t8" }, agents: [agent("t8", "p8", "s1", { app: "amp", program: pi })], spaces,
    terminals: [{ address: "t8", foreground: { pid: 8080, name: "node" } }] };
  const one = activeAgent(noteFocus({}, port), port);
  assert.equal(one?.address, "t8");
  const calls = [];
  const quiet = { ...port, exec: async (...args) => { calls.push(args); return { code: 1, stdout: "", stderr: "" }; }, readFile: async (path) => { calls.push([path]); return null; } };
  const read = await readAgent(quiet, state, one);
  assert.deepEqual(calls, [], "no account folders, session file or record read");
  assert.deepEqual([read.unread, read.kind, read.name, read.pid, read.session, read.fail], [true, null, "Amp", 8080, null, null]);
  assert.deepEqual(agentValues(read, one, clock), { model: { name: "Amp", model: null, effort: null, agent: null, icon: "icons/amp.svg", tint: true },
    context: null, cache: null, tokens: null, limits: null, version: null });
  assert.equal(limitsFailure(read), null);
  assert.equal(readsNow(read, one, quiet), true);
  ws = { focused: { space: "s1", pane: "p1", terminal: "t1" }, agents: [agent("t1", "p1", "s1")], spaces, terminals };
  const claudeAgent = activeAgent(noteFocus({}, port), port);
  assert.equal(readsNow(read, claudeAgent, port), false, "another program in another terminal");
  const again = await readAgent(port, read, claudeAgent);
  assert.deepEqual([again.unread, again.kind, again.session?.sessionId, again.fail, again.accounts], [undefined, "claude", "1111-2222", null, state.accounts]);
}

// Amp, then Gemini in the same terminal, with no foreground pid from Herdr for either: neither
// is read and the pid is the same, but the read of Amp isn't Gemini's.
{
  const pi = { key: "amp", name: "Amp", icon: "icons/amp.svg", tint: true, agent: true };
  const gemini = { key: "gemini", name: "Gemini", icon: "icons/gemini.svg", tint: true, agent: true };
  ws = { focused: { space: "s1", pane: "p8", terminal: "t8" }, agents: [agent("t8", "p8", "s1", { app: "amp", program: pi })], spaces, terminals: [{ address: "t8" }] };
  const first = activeAgent(noteFocus({}, port), port);
  const read = await readAgent(port, null, first);
  assert.deepEqual([read.kind, read.pid, readsNow(read, first, port)], [null, null, true]);
  ws = { ...ws, agents: [agent("t8", "p8", "s1", { app: "gemini", program: gemini })] };
  assert.equal(readsNow(read, activeAgent(noteFocus({}, port), port), port), false, "Gemini in place of Amp");
}

// Two agents that report no app under one of Herdr's shared keys differ by the name alone.
for (const key of ["program", "agent"]) {
  const named = (name) => ({ key, name, icon: "icons/terminal.svg", tint: true, agent: true });
  const shown = (name) => {
    ws = { focused: { space: "s1", pane: "p8", terminal: "t8" }, agents: [agent("t8", "p8", "s1", { app: null, program: named(name) })], spaces, terminals: [{ address: "t8" }] };
    return activeAgent(noteFocus({}, port), port);
  };
  const read = await readAgent(port, null, shown("first"));
  assert.deepEqual([read.name, readsNow(read, shown("first"), port)], ["first", true]);
  assert.equal(readsNow(read, shown("second"), port), false, key + ": another agent");
}

// omp of this computer: the process's tty leads to the record (pi-session.js), whose last response
// gives the model, its thinking level and the context, with the window the mod's table has for the
// model; the tokens are every call's, with no money; the cache item says how long ago the last
// response came. No limits and no version: the record carries neither.
{
  const bin = join(home, "fake-bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "ps"), '#!/bin/sh\ncat "$(dirname "$0")/tty"\n');
  chmodSync(join(bin, "ps"), 0o755);
  writeFileSync(join(bin, "tty"), "ttys007\n");
  writeFileSync(join(bin, "lsof"), '#!/bin/sh\ncat "$(dirname "$0")/stdin" 2>/dev/null\n');
  chmodSync(join(bin, "lsof"), 0o755);
  const faked = async (command, args, options) => {
    execs++;
    const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout, env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  };
  const piPort = { ...port, exec: faked };
  const cwd = join(home, "omp-work");
  const at = Date.parse("2026-12-01T19:00:00");
  const write = (agentDir, name, model) => {
    const dir = join(home, agentDir, "sessions", "--omp-work--");
    mkdirSync(dir, { recursive: true });
    const path = join(dir, name);
    writeFileSync(path, [
      JSON.stringify({ type: "session", version: 3, id: "s", timestamp: iso(at), cwd }),
      JSON.stringify({ type: "thinking_level_change", id: "k", parentId: null, timestamp: iso(at), thinkingLevel: "high" }),
      JSON.stringify({ type: "message", id: "a", parentId: "k", timestamp: iso(at + 1000), message: { role: "assistant", content: [], provider: "anthropic", model,
        usage: { input: 10, output: 90, cacheRead: 5000, cacheWrite: 900, totalTokens: 6000, cost: { total: 1 } }, stopReason: "stop", timestamp: at + 1000 } }),
    ].join("\n") + "\n");
    return path;
  };
  const ompProgram = { key: "omp", name: "omp", icon: "icons/omp.svg", tint: true, agent: true };
  // omp: by the breadcrumb of the process's tty; its context is what the request sent.
  const ompRecord = write(".omp/agent", "2026-12-01T10-00-00-000Z_o.jsonl", "gpt-test-1");
  mkdirSync(join(home, ".omp", "agent", "terminal-sessions"), { recursive: true });
  writeFileSync(join(home, ".omp", "agent", "terminal-sessions", "ttys007"), `${cwd}\n${ompRecord}\n`);
  const argv = ["/opt/bin/bun", "/opt/bin/omp"];
  ws = { focused: { space: "s1", pane: "p11", terminal: "t11" }, agents: [agent("t11", "p11", "s1", { app: "omp", program: ompProgram }), agent("t12", "p12", "s1", { app: "omp", program: ompProgram })], spaces,
    terminals: [{ address: "t11", cwd: "/elsewhere", foreground: { pid: 9292, name: "bun", cwd, argv } }, { address: "t12", foreground: { pid: 9393, name: "bun", cwd, argv } }] };
  const omp = activeAgent(noteFocus({}, port), port);
  clock = at + 61000;
  execs = 0;
  let read = await readAgent(piPort, null, omp);
  assert.deepEqual([read.kind, read.session?.path, read.unrecorded, read.fail], ["omp", ompRecord, null, null], "two omp in one folder are told apart by their tty");
  assert.equal(execs, 2, "the find, the record: omp has no account folders to list");
  // A listing of Claude Code's or Codex's account folders that fails or times out doesn't hold up
  // an omp read, which never lists them.
  const listingFails = { ...piPort, exec: async (command, args, options) => {
    if (args?.[1] === ACCOUNTS_SCRIPT) throw new Error("timed out after 10000 ms");
    return faked(command, args, options);
  } };
  const unblocked = await readAgent(listingFails, null, omp);
  assert.deepEqual([unblocked.session?.path, unblocked.fail], [ompRecord, null], "an omp read goes on without the account folders");
  const ompValues = agentValues(read, omp, clock);
  assert.deepEqual(ompValues.model, { name: "gpt-test-1", model: "gpt-test-1", provider: "anthropic", effort: "high", agent: "omp", icon: "icons/omp.svg", tint: true });
  assert.deepEqual(ompValues.context, { used: 5910, window: null, compactAt: null }, "what the request sent; no window in the record or the table");
  assert.deepEqual(ompValues.cache, { idle: 60000, at: at + 1000, agent: "omp" });
  assert.deepEqual(ompValues.tokens, { tokens: 6000, cost: null, since: null, asOf: ompValues.tokens.asOf, noCost: true }, "no money counted: not a model without a price");
  assert.deepEqual([ompValues.limits, ompValues.version, limitsFailure(read)], [null, null, null]);
  // Run with --no-session (a word of the argv, not of a prompt): no record will come, and the reason
  // goes to This session; nothing is run for it.
  ws = { ...ws, terminals: [{ address: "t11", foreground: { pid: 9292, name: "bun", cwd, argv: [...argv, "--no-session"] } }, ws.terminals[1]] };
  execs = 0;
  read = await readAgent(piPort, read, omp);
  assert.deepEqual([read.session, read.record, read.unrecorded, read.fail, execs], [null, null, { why: "off" }, null, 0]);
  assert.deepEqual(summaryTarget(read), { none: { key: "status.agent.recordOff", args: { name: "omp" } } });
  assert.deepEqual(agentValues(read, omp, clock).model, { name: "omp", model: null, effort: null, agent: null, icon: "icons/omp.svg", tint: true }, "the name, which a press opens");
  ws = { ...ws, terminals: [{ address: "t11", foreground: { pid: 9292, name: "bun", cwd, argv: [...argv, "--profile", "work"] } }, ws.terminals[1]] };
  read = await readAgent(piPort, read, omp);
  assert.deepEqual([read.session, read.unrecorded], [null, { why: "profile", profile: "work" }]);
  assert.deepEqual(summaryTarget(read, "My omp"), { none: { key: "status.agent.otherProfile", args: { name: "My omp", profile: "work" } } });
  ws = { ...ws, terminals: [{ address: "t11", foreground: { pid: 9292, name: "bun", cwd, argv: [...argv, "explain --no-session"] } }, ws.terminals[1]] };
  read = await readAgent(piPort, read, omp);
  assert.deepEqual([read.session?.path, read.unrecorded], [ompRecord, null]);
  // Herdr tells no folder: the reason is the argv's all the same; without one, nothing is found.
  for (const [words, unrecorded] of [[["--no-session"], { why: "off" }], [["--profile", "work"], { why: "profile", profile: "work" }], [[], null]]) {
    ws = { ...ws, terminals: [{ address: "t11", foreground: { pid: 9292, name: "bun", argv: [...argv, ...words] } }, ws.terminals[1]] };
    read = await readAgent(piPort, read, omp);
    assert.deepEqual([read.session, read.unrecorded, read.fail], [null, unrecorded, null], words.join(" "));
  }
  // Another omp in the terminal, with a file as its input: the breadcrumb is the one before's.
  ws = { ...ws, terminals: [{ address: "t11", foreground: { pid: 9292, name: "bun", cwd, argv } }, ws.terminals[1]] };
  read = await readAgent(piPort, read, omp);
  assert.equal(read.session?.path, ompRecord);
  writeFileSync(join(bin, "stdin"), "p9494\nf0\nn/dev/null\n");
  ws = { ...ws, terminals: [{ address: "t11", foreground: { pid: 9494, name: "bun", cwd, argv: [...argv, "-p", "hi"] } }, ws.terminals[1]] };
  read = await readAgent(piPort, read, omp);
  assert.deepEqual([read.session, read.record, read.unrecorded], [null, null, { why: "stdin" }]);
  assert.deepEqual(summaryTarget(read), { none: { key: "status.agent.otherInput", args: { name: "omp" } } });
  rmSync(join(bin, "stdin"));
  // Not written yet.
  writeFileSync(join(home, ".omp", "agent", "terminal-sessions", "ttys007"), `${cwd}\n${ompRecord}.new\nfresh\n`);
  read = await readAgent(piPort, read, omp);
  assert.deepEqual([read.session, read.record, read.fail], [null, null, null]);
  assert.deepEqual(agentValues(read, omp, clock), { model: { name: "omp", model: null, effort: null, agent: null, icon: "icons/omp.svg", tint: true }, context: null, cache: null, tokens: null, limits: null, version: null });
  // With no foreground process there is no agent to name.
  assert.equal(agentValues({ ...read, pid: null }, omp, clock), null);
  // A record read whose bytes hold no response yet (none written, or none found before them):
  // the name alone, so the session stays one a press opens.
  const bare = agentValues({ ...read, session: { path: ompRecord }, record: { inode: "1", offset: 9, whole: false, since: null, tokens: 0, model: null, effort: null, context: null, contextModel: null, at: null } }, omp, clock);
  assert.deepEqual(bare, { model: { name: "omp", model: null, effort: null, agent: null, icon: "icons/omp.svg", tint: true }, context: null, cache: null, tokens: null, limits: null, version: null });
  // The same for a record read from its start that holds only its header and setup entries: no
  // response and nothing counted is no token item either.
  const setupOnly = agentValues({ ...read, session: { path: ompRecord }, record: { inode: "1", offset: 400, whole: true, since: null, tokens: 0, model: null, effort: "high", context: null, contextModel: null, at: null } }, omp, clock);
  assert.deepEqual(setupOnly, bare, "a whole record with no response: the name alone");

  // On Windows it isn't read: the name and icon alone, as an agent the table doesn't read, and
  // no command runs.
  const windows = { ...piPort, snapshot: () => ({ visible: true, platform: "windows" }) };
  execs = 0;
  read = await readAgent(windows, null, omp);
  assert.deepEqual([read.unread, read.kind, read.name, execs], [true, "omp", "omp", 0]);
  assert.deepEqual(agentValues(read, omp, clock).model, { name: "omp", model: null, effort: null, agent: null, icon: "icons/omp.svg", tint: true });
}

// Every entry of the reader table has its read and values here, and a read on another machine
// exactly when the table says it is read there.
assert.deepEqual(Object.keys(AGENT_READS).sort(), AGENT_READERS.map((one) => one.key).sort());
for (const one of AGENT_READERS) {
  assert.deepEqual([typeof AGENT_READS[one.key].read, typeof AGENT_READS[one.key].values], ["function", "function"], one.key);
  assert.equal(typeof AGENT_READS[one.key].remote === "function", one.remote, one.key);
}

// The person's account folders: a removed folder's session isn't the Active session's from the
// next read on (the choices changed, so the folders are listed again at once); an added folder's
// is; a folder linked to one in the list counts once.
{
  const me = realpathSync(tempDir("status-agent-folders-"));
  const work = join(me, "work-claude");
  mkdirSync(join(work, "sessions"), { recursive: true });
  mkdirSync(join(work, "projects", "-work-app"), { recursive: true });
  writeFileSync(join(work, "sessions", "5151.json"), JSON.stringify({ pid: 5151, sessionId: "3333-4444", cwd: "/work/app", version: "2.1.301" }));
  writeFileSync(join(work, "projects", "-work-app", "3333-4444.jsonl"), lines("claude-opus-5-5"));
  symlinkSync(work, join(me, ".claude"));
  let saved = null;
  const mine = { ...port, home: () => me, settings: () => saved };
  ws = { focused: { space: "s1", pane: "p7", terminal: "t7" }, agents: [agent("t7", "p7", "s1")], spaces, terminals: [{ address: "t7", foreground: { pid: 5151, name: "claude" } }] };
  const one = activeAgent(noteFocus({}, mine), mine);
  let read = await readAgent(mine, null, one);
  assert.equal(read.session.account, join(me, ".claude"), "found under the home");
  saved = { accounts: { add: [], remove: [join(me, ".claude")] } };
  read = await readAgent(mine, read, one);
  assert.deepEqual([read.session, read.fail], [null, null], "removed: no session");
  saved = { accounts: { add: [work], remove: [join(me, ".claude")] } };
  read = await readAgent(mine, read, one);
  assert.equal(read.session, null, "the same real folder, still removed");
  saved = { accounts: { add: [work], remove: [] } };
  read = await readAgent(mine, read, one);
  assert.equal(read.session.account, join(me, ".claude"), "one folder for one real path, the found one");
  assert.deepEqual(read.accounts.list.map((a) => a.path), [join(me, ".claude")]);
  const second = join(me, "elsewhere", "agent-two");
  mkdirSync(join(second, "sessions"), { recursive: true });
  mkdirSync(join(second, "projects", "-work-app"), { recursive: true });
  writeFileSync(join(second, "sessions", "5151.json"), JSON.stringify({ pid: 5151, sessionId: "5555-6666", cwd: "/work/app", version: "2.1.302" }));
  writeFileSync(join(second, "projects", "-work-app", "5555-6666.jsonl"), lines("claude-opus-5-5"));
  saved = { cpu: false, accounts: { add: [second], remove: [join(me, ".claude")] } };
  read = await readAgent(mine, read, one);
  assert.deepEqual([read.session.account, read.session.sessionId], [second, "5555-6666"], "added: found there");
}
// The last response followed by more than RECORD_MAX (one tool result can be larger): the
// model, context, cache and tokens show on the first read, and after a read that skipped what was
// added past RECORD_MAX.
{
  ws = { focused: { space: "s1", pane: "p1", terminal: "t1" }, agents: [agent("t1", "p1", "s1")], spaces, terminals };
  const big = `${JSON.stringify({ type: "user", message: { content: "x".repeat(RECORD_MAX) } })}\n`;
  writeFileSync(record, lines("claude-opus-5-5") + big);
  const one = activeAgent(noteFocus({}, port), port);
  const first = await readAgent(port, null, one);
  const firstValues = agentValues(first, one, clock);
  assert.deepEqual([first.fail, firstValues.model?.name, firstValues.context?.used, firstValues.tokens?.tokens, firstValues.tokens?.since], [null, "Opus 5.5", 121002, 121302, T0 + 5000]);
  appendFileSync(record, big);
  const skipped = await readAgent(port, first, one);
  assert.ok(skipped.record.offset > first.record.offset);
  assert.deepEqual([skipped.fail, agentValues(skipped, one, clock).model?.name], [null, "Opus 5.5"]);
}
// A visit to an agent the table doesn't read keeps where the Claude Code read stopped: back on the
// same terminal and process, the record is read on from there, so what was counted further back
// than RECORD_MAX from its end still counts. While Amp is followed, none of it shows.
{
  const near = { focused: { space: "s1", pane: "p1", terminal: "t1" }, agents: [agent("t1", "p1", "s1")], spaces, terminals };
  ws = near;
  const pad = `${JSON.stringify({ type: "user", message: { content: "x".repeat(RECORD_MAX / 2) } })}\n`;
  const second = lines("claude-opus-5-5").replaceAll('"m1"', '"m2"').replaceAll('"q1"', '"q2"').replaceAll('"r1"', '"r2"');
  writeFileSync(record, lines("claude-opus-5-5") + pad);
  const one = activeAgent(noteFocus({}, port), port);
  const first = await readAgent(port, null, one);
  appendFileSync(record, pad + second);
  const both = await readAgent(port, first, one);
  // Two responses of 121302 tokens each, counted from the record's start.
  assert.deepEqual([agentValues(both, one, clock).tokens.tokens, agentValues(both, one, clock).tokens.since], [242604, null]);
  const other = { key: "amp", name: "Amp", icon: "icons/amp.svg", tint: true, agent: true };
  ws = { focused: { space: "s1", pane: "p8", terminal: "t8" }, agents: [agent("t8", "p8", "s1", { app: "amp", program: other })], spaces,
    terminals: [{ address: "t8", foreground: { pid: 8080, name: "node" } }] };
  const piAgent = activeAgent(noteFocus({}, port), port);
  const away = await readAgent(port, both, piAgent);
  assert.deepEqual(agentValues(away, piAgent, clock), { model: { name: "Amp", model: null, effort: null, agent: null, icon: "icons/amp.svg", tint: true },
    context: null, cache: null, tokens: null, limits: null, version: null });
  assert.deepEqual([away.session, away.record, limitsFailure(away)], [null, null, null]);
  ws = near;
  const back = await readAgent(port, away, one);
  assert.deepEqual([back.unread, back.fail, agentValues(back, one, clock).tokens.tokens, back.record.offset], [undefined, null, 242604, both.record.offset]);
  writeFileSync(record, lines("claude-opus-5-5"));
}
// The look before the new bytes fails once, after more than LOOK_BACK was added past the last
// response: that read fails with the response before drawn dim, and the next one, which can't reach
// it any more, still has it.
{
  ws = { focused: { space: "s1", pane: "p1", terminal: "t1" }, agents: [agent("t1", "p1", "s1")], spaces, terminals };
  writeFileSync(record, lines("claude-opus-5-5"));
  const one = activeAgent(noteFocus({}, port), port);
  const first = await readAgent(port, null, one);
  assert.equal(agentValues(first, one, clock).model?.name, "Opus 5.5");
  const mib = `${JSON.stringify({ type: "user", message: { content: "x".repeat(1024 * 1024) } })}\n`;
  appendFileSync(record, mib.repeat(17 + 1));
  let refused = 0;
  const refusing = { ...port, exec: async (command, args, options) => {
    if (String(args[1]).startsWith("f=$1; known=") && refused++ === 0) throw new Error("too many execs");
    return exec(command, args, options);
  } };
  const failed = await readAgent(refusing, first, one);
  assert.deepEqual([failed.fail?.key, agentValues(failed, one, clock).model?.name], ["status.recordFailed", "Opus 5.5"]);
  const retried = await readAgent(refusing, failed, one);
  assert.deepEqual([refused, retried.fail, agentValues(retried, one, clock).model?.name], [2, null, "Opus 5.5"]);
  writeFileSync(record, lines("claude-opus-5-5"));
}
// OpenCode of this computer: ps and lsof, then sqlite3 once (opencode-session.js), stood in here
// with their answers. The session's values; another OpenCode in the folder, the reason a press
// opens; a failed read keeps what the reads before picked.
{
  const ocProgram = { key: "opencode", name: "OpenCode", icon: "icons/opencode.svg", tint: true, agent: true };
  ws = { focused: { space: "s1", pane: "p9", terminal: "t9" }, agents: [agent("t9", "p9", "s1", { app: "opencode", program: ocProgram })], spaces,
    terminals: [{ address: "t9", foreground: { pid: 9090, name: "opencode", argv: ["/opt/bin/opencode"], cwd: "/w" } }] };
  const one = activeAgent(noteFocus({}, port), port);
  let procs = "@@procs\n9090\t100\t/w\t/opt/bin/opencode\n";
  let rows = `@@rows\n${JSON.stringify({ id: "ses_a", stamp: "1:1:1", same: 0, model: { id: "claude-opus-5-5", providerID: "anthropic", variant: "high" },
    at: clock - 60000, context: 360, contextModel: "claude-opus-5-5", tokens: 1735 })}\n`;
  const asked = [];
  const ocPort = { ...port, exec: async (_command, args) => {
    asked.push(args[1] === OC_FIND ? "find" : args[1] === OC_QUERY ? "query" : "other");
    if (args[1] === OC_FIND) return { code: 0, stdout: procs, stderr: "" };
    if (args[1] === OC_QUERY) return { code: 0, stdout: rows, stderr: "" };
    return { code: 1, stdout: "", stderr: "unexpected" };
  } };
  let read = await readAgent(ocPort, null, one);
  assert.deepEqual([read.kind, read.session, read.fail, asked], ["opencode", { path: join(home, ".local/share/opencode/opencode.db"), id: "ses_a" }, null, ["find", "query"]],
    "no account folders: the find and one query");
  const values = agentValues(read, one, clock);
  assert.deepEqual(values.model, { name: "Opus 5.5", model: "claude-opus-5-5", provider: "anthropic", effort: "high", agent: "OpenCode", icon: "icons/opencode.svg", tint: true });
  assert.deepEqual([values.context.used, values.cache, values.tokens.tokens, values.tokens.noCost, values.limits, values.version],
    [360, { idle: 60000, at: clock - 60000, agent: "OpenCode" }, 1735, true, null, null]);
  assert.deepEqual(summaryTarget(read).id, "ses_a");
  // The stamp unchanged: the values read before stand.
  rows = `@@rows\n${JSON.stringify({ id: "ses_a", stamp: "1:1:1", same: 1 })}\n`;
  read = await readAgent(ocPort, read, one);
  assert.equal(agentValues(read, one, clock).tokens.tokens, 1735);
  // A failed read keeps the pick and shows as a failure.
  const pick = read.picks.opencode.t9[9090];
  procs = "";
  const failed = await readAgent({ ...ocPort, exec: async () => ({ code: 4, stdout: "", stderr: "ps: boom" }) }, read, one);
  assert.deepEqual([failed.fail?.key, failed.picks.opencode.t9[9090]], ["status.recordFailed", pick]);
  // Another OpenCode in the folder: the name alone, and This session says why.
  procs = "@@procs\n9090\t100\t/w\t/opt/bin/opencode\n9191\t50\t/w\t/opt/bin/opencode\n";
  read = await readAgent(ocPort, failed, one);
  assert.deepEqual([read.session, read.waiting, read.unrecorded], [null, true, { why: "crowded", count: 2 }]);
  assert.deepEqual(agentValues(read, one, clock).model, { name: "OpenCode", model: null, effort: null, agent: null, icon: "icons/opencode.svg", tint: true });
  assert.deepEqual(summaryTarget(read).none, { key: "status.agent.crowded", args: { name: "OpenCode", count: 2 } });
}
// Each OpenCode terminal keeps its own pick while focus moves: A picks its session, B starts in the
// same folder, both are read while crowded, B writes a session and ends; back on A, A's session,
// not B's. The query runs on a real database; ps and lsof are stood in.
{
  const ocProgram = { key: "opencode", name: "OpenCode", icon: "icons/opencode.svg", tint: true, agent: true };
  const a = agent("t9", "p9", "s1", { app: "opencode", program: ocProgram });
  const b = agent("t8", "p8", "s1", { app: "opencode", program: ocProgram });
  ws = { focused: { space: "s1", pane: "p9", terminal: "t9" }, agents: [a, b], spaces,
    terminals: [{ address: "t9", foreground: { pid: 9090, name: "opencode", argv: ["/opt/bin/opencode"], cwd: "/w2" } },
      { address: "t8", foreground: { pid: 8080, name: "opencode", argv: ["/opt/bin/opencode"], cwd: "/w2" } }] };
  mkdirSync(join(home, ".local/share/opencode"), { recursive: true });
  const dbFile = join(home, ".local/share/opencode/opencode.db");
  makeDb(dbFile);
  ocSession(dbFile, { id: "ses_a", directory: "/w2", updated: clock - 30000 });
  let procs = "@@procs\n9090\t100\t/w2\t/opt/bin/opencode\n";
  const ocPort = { ...port, exec: async (command, args, options) => {
    if (args[1] === OC_FIND) return { code: 0, stdout: procs, stderr: "" };
    const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  let read = await readAgent(ocPort, null, a);
  assert.equal(read.session?.id, "ses_a");
  procs = "@@procs\n9090\t100\t/w2\t/opt/bin/opencode\n8080\t5\t/w2\t/opt/bin/opencode\n";
  read = await readAgent(ocPort, read, a);
  assert.deepEqual(read.unrecorded, { why: "crowded", count: 2 });
  read = await readAgent(ocPort, read, b);
  assert.deepEqual(read.unrecorded, { why: "crowded", count: 2 });
  ocSession(dbFile, { id: "ses_b", directory: "/w2", updated: clock + 5000 });
  procs = "@@procs\n9090\t110\t/w2\t/opt/bin/opencode\n";
  clock += 10000;
  read = await readAgent(ocPort, read, a);
  assert.equal(read.session?.id, "ses_a");
}
// The overlap is remembered for both terminals whichever is read: A picks its session, focus moves
// straight to B, whose read alone sees both; B writes a session and ends; back on A, A's session.
{
  const ocProgram = { key: "opencode", name: "OpenCode", icon: "icons/opencode.svg", tint: true, agent: true };
  const a = agent("t9", "p9", "s1", { app: "opencode", program: ocProgram });
  const b = agent("t8", "p8", "s1", { app: "opencode", program: ocProgram });
  ws = { focused: { space: "s1", pane: "p9", terminal: "t9" }, agents: [a, b], spaces,
    terminals: [{ address: "t9", foreground: { pid: 9090, name: "opencode", argv: ["/opt/bin/opencode"], cwd: "/w3" } },
      { address: "t8", foreground: { pid: 8080, name: "opencode", argv: ["/opt/bin/opencode"], cwd: "/w3" } }] };
  const dbFile = join(home, ".local/share/opencode/opencode.db");
  ocSession(dbFile, { id: "ses_w3a", directory: "/w3", updated: clock - 30000 });
  let procs = "@@procs\n9090\t100\t/w3\t/opt/bin/opencode\n";
  const ocPort = { ...port, exec: async (command, args, options) => {
    if (args[1] === OC_FIND) return { code: 0, stdout: procs, stderr: "" };
    const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  let read = await readAgent(ocPort, null, a);
  assert.equal(read.session?.id, "ses_w3a");
  procs = "@@procs\n9090\t100\t/w3\t/opt/bin/opencode\n8080\t5\t/w3\t/opt/bin/opencode\n";
  read = await readAgent(ocPort, read, b);
  assert.deepEqual([read.unrecorded, read.picks.opencode.t9[9090].neighbour], [{ why: "crowded", count: 2 }, true]);
  ocSession(dbFile, { id: "ses_w3b", directory: "/w3", updated: clock + 5000 });
  procs = "@@procs\n9090\t110\t/w3\t/opt/bin/opencode\n";
  clock += 10000;
  read = await readAgent(ocPort, read, a);
  assert.equal(read.session?.id, "ses_w3a");
}
// A pick is marked by its own pid too, not only by the terminal's foreground process: OpenCode A
// is suspended (its shell in the foreground, ps still lists A beside B); the read of B marks A's
// pick; B writes a session and ends; back on A, A's session, not B's.
{
  const ocProgram = { key: "opencode", name: "OpenCode", icon: "icons/opencode.svg", tint: true, agent: true };
  const a = agent("t9", "p9", "s1", { app: "opencode", program: ocProgram });
  const b = agent("t8", "p8", "s1", { app: "opencode", program: ocProgram });
  const running = { address: "t9", foreground: { pid: 9090, name: "opencode", argv: ["/opt/bin/opencode"], cwd: "/w4" } };
  const other = { address: "t8", foreground: { pid: 8080, name: "opencode", argv: ["/opt/bin/opencode"], cwd: "/w4" } };
  ws = { focused: { space: "s1", pane: "p9", terminal: "t9" }, agents: [a, b], spaces, terminals: [running, other] };
  const dbFile = join(home, ".local/share/opencode/opencode.db");
  ocSession(dbFile, { id: "ses_w4a", directory: "/w4", updated: clock - 30000 });
  let procs = "@@procs\n9090\t100\t/w4\t/opt/bin/opencode\n";
  const ocPort = { ...port, exec: async (command, args, options) => {
    if (args[1] === OC_FIND) return { code: 0, stdout: procs, stderr: "" };
    const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  let read = await readAgent(ocPort, null, a);
  assert.equal(read.session?.id, "ses_w4a");
  ws = { ...ws, terminals: [{ address: "t9", foreground: { pid: 7070, name: "zsh", argv: ["-zsh"], cwd: "/w4" } }, other] };
  procs = "@@procs\n9090\t100\t/w4\t/opt/bin/opencode\n8080\t5\t/w4\t/opt/bin/opencode\n";
  read = await readAgent(ocPort, read, b);
  assert.deepEqual([read.unrecorded, read.picks.opencode.t9[9090].pid, read.picks.opencode.t9[9090].neighbour], [{ why: "crowded", count: 2 }, 9090, true]);
  ocSession(dbFile, { id: "ses_w4b", directory: "/w4", updated: clock + 5000 });
  procs = "@@procs\n9090\t110\t/w4\t/opt/bin/opencode\n";
  clock += 10000;
  ws = { ...ws, terminals: [running, other] };
  read = await readAgent(ocPort, read, a);
  assert.equal(read.session?.id, "ses_w4a");
}
console.log("ok");

// Pi of this computer: the record is a guess by folder and time (pi-guess.js), read as omp's but for
// the context, which is Pi's own (the last response's whole usage). Two Pi terminals in one folder:
// the read of B sees A too and marks A's terminal, which had picked nothing yet; B writes a record
// and ends; back on A, B's record isn't taken for A's, while a record written after that is.
{
  const piProgram = { key: "pi", name: "Pi", icon: "icons/pi.svg", tint: true, agent: true };
  const a = agent("t9", "p9", "s1", { app: "pi", program: piProgram });
  const b = agent("t8", "p8", "s1", { app: "pi", program: piProgram });
  const w = join(home, "pi 작업");
  ws = { focused: { space: "s1", pane: "p8", terminal: "t8" }, agents: [a, b], spaces,
    terminals: [{ address: "t9", foreground: { pid: 9090, name: "pi", argv: ["pi"], cwd: w } },
      { address: "t8", foreground: { pid: 8080, name: "pi", argv: ["pi"], cwd: w } }] };
  const folder = join(home, ".pi/agent/sessions", piFolder(w));
  mkdirSync(folder, { recursive: true });
  // 40 in, 12 out, 900 read, 30 written: 982 tokens, Pi's context.
  const rec = (name, at) => {
    const path = join(folder, name);
    writeFileSync(path, [JSON.stringify({ type: "session", version: 3, id: name, timestamp: new Date(at).toISOString(), cwd: w }),
      JSON.stringify({ type: "message", id: "a1", parentId: null, timestamp: new Date(at).toISOString(), message: { role: "assistant", content: [], provider: "anthropic",
        model: "claude-opus-5-5", usage: { input: 40, output: 12, cacheRead: 900, cacheWrite: 30, totalTokens: 982 }, stopReason: "stop", timestamp: at } })].join("\n") + "\n");
    utimesSync(path, at / 1000, at / 1000);
    return path;
  };
  let procs = `@@procs\n9090\t100\t${w}\tpi\n8080\t50\t${w}\tpi\n`;
  const piPort = { ...port, exec: async (command, args, options) => {
    if (args[1] === OC_FIND) return { code: 0, stdout: procs, stderr: "" };
    const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  let read = await readAgent(piPort, null, b);
  assert.deepEqual([read.kind, read.session, read.waiting, read.unrecorded], ["pi", null, true, { why: "crowded", count: 2 }]);
  assert.deepEqual(read.picks.pi.t9, { 9090: { pid: 9090, session: null, since: null, neighbour: true } });
  rec("2026-12-01T10-00-00-000Z_b.jsonl", clock + 5000);
  procs = `@@procs\n9090\t110\t${w}\tpi\n`;
  clock += 10000;
  read = await readAgent(piPort, read, a);
  assert.deepEqual([read.session, read.waiting, read.unrecorded], [null, true, null]);
  const mine = rec("2026-12-01T10-01-00-000Z_a.jsonl", clock + 5000);
  clock += 10000;
  read = await readAgent(piPort, read, a);
  assert.deepEqual([read.session, read.fail], [{ path: mine }, null]);
  const values = agentValues(read, a, clock);
  assert.deepEqual([values.model.name, values.context.used, values.tokens.tokens, values.tokens.noCost], ["Opus 5.5", 982, 982, true]);
  assert.equal(summaryTarget(read).path, mine);
}

// Two agents of a guessed kind in one terminal: A picks its record and is suspended, B runs in the
// same terminal and folder, and B's read sees A beside it, which marks A's pick; B writes its own
// and ends; A back in the foreground keeps its own, and B's pick ends with B. Pi, then OpenCode.
{
  const piProgram = { key: "pi", name: "Pi", icon: "icons/pi.svg", tint: true, agent: true };
  const a = agent("t7", "p7", "s1", { app: "pi", program: piProgram });
  const w = join(home, "pi fg");
  const folder = join(home, ".pi/agent/sessions", piFolder(w));
  mkdirSync(folder, { recursive: true });
  const rec = (name, at) => {
    const path = join(folder, name);
    writeFileSync(path, JSON.stringify({ type: "session", version: 3, id: name, timestamp: new Date(at).toISOString(), cwd: w }) + "\n"
      + JSON.stringify({ type: "message", id: "u1", parentId: null, timestamp: new Date(at).toISOString(), message: { role: "user", content: "hi", timestamp: at } }) + "\n");
    utimesSync(path, at / 1000, at / 1000);
    return path;
  };
  const front = (pid) => ({ address: "t7", foreground: { pid, name: "pi", argv: ["pi"], cwd: w } });
  ws = { focused: { space: "s1", pane: "p7", terminal: "t7" }, agents: [a], spaces, terminals: [front(9090)] };
  let procs = `@@procs\n9090\t100\t${w}\tpi\n`;
  const piPort = { ...port, exec: async (command, args, options) => {
    if (args[1] === OC_FIND) return { code: 0, stdout: procs, stderr: "" };
    const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  const mine = rec("2026-12-01T11-00-00-000Z_fa.jsonl", clock - 5000);
  let read = await readAgent(piPort, null, a);
  assert.equal(read.session?.path, mine);
  ws = { ...ws, terminals: [front(8080)] };
  procs = `@@procs\n9090\t105\t${w}\tpi\n8080\t5\t${w}\tpi\n`;
  read = await readAgent(piPort, read, a);
  assert.deepEqual(read.unrecorded, { why: "crowded", count: 2 });
  rec("2026-12-01T11-01-00-000Z_fb.jsonl", clock + 5000);
  procs = `@@procs\n9090\t115\t${w}\tpi\n`;
  ws = { ...ws, terminals: [front(9090)] };
  clock += 10000;
  read = await readAgent(piPort, read, a);
  assert.deepEqual([read.session?.path, Object.keys(read.picks.pi.t7)], [mine, ["9090"]], "Pi: A's own record");
}
{
  const ocProgram = { key: "opencode", name: "OpenCode", icon: "icons/opencode.svg", tint: true, agent: true };
  const a = agent("t6", "p6", "s1", { app: "opencode", program: ocProgram });
  const front = (pid) => ({ address: "t6", foreground: { pid, name: "opencode", argv: ["/opt/bin/opencode"], cwd: "/w5" } });
  ws = { focused: { space: "s1", pane: "p6", terminal: "t6" }, agents: [a], spaces, terminals: [front(9191)] };
  const dbFile = join(home, ".local/share/opencode/opencode.db");
  ocSession(dbFile, { id: "ses_fa", directory: "/w5", updated: clock - 30000 });
  let procs = "@@procs\n9191\t100\t/w5\t/opt/bin/opencode\n";
  const ocPort = { ...port, exec: async (command, args, options) => {
    if (args[1] === OC_FIND) return { code: 0, stdout: procs, stderr: "" };
    const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  let read = await readAgent(ocPort, null, a);
  assert.equal(read.session?.id, "ses_fa");
  ws = { ...ws, terminals: [front(8181)] };
  procs = "@@procs\n9191\t105\t/w5\t/opt/bin/opencode\n8181\t5\t/w5\t/opt/bin/opencode\n";
  read = await readAgent(ocPort, read, a);
  assert.deepEqual(read.unrecorded, { why: "crowded", count: 2 });
  ocSession(dbFile, { id: "ses_fb", directory: "/w5", updated: clock + 5000 });
  procs = "@@procs\n9191\t115\t/w5\t/opt/bin/opencode\n";
  ws = { ...ws, terminals: [front(9191)] };
  clock += 10000;
  read = await readAgent(ocPort, read, a);
  assert.deepEqual([read.session?.id, Object.keys(read.picks.opencode.t6)], ["ses_fa", ["9191"]], "OpenCode: A's own session");
}

// What a read saw beside its process stays known for the other's next read, wherever that one is
// and however the read ends. Each case runs the real finds on real records; ps and lsof are stood in.
{
  const piProgram = { key: "pi", name: "Pi", icon: "icons/pi.svg", tint: true, agent: true };
  const a = agent("t5", "p5", "s1", { app: "pi", program: piProgram });
  const b = agent("t4", "p4", "s1", { app: "pi", program: piProgram });
  // room(name) → a folder of its own: its records, its terminals' foregrounds and its processes.
  const room = (name) => {
    const w = join(home, name);
    const folder = join(home, ".pi/agent/sessions", piFolder(w));
    mkdirSync(folder, { recursive: true });
    const one = { folder, procs: "" };
    one.rec = (id, at) => {
      const path = join(folder, id + ".jsonl");
      writeFileSync(path, JSON.stringify({ type: "session", version: 3, id, timestamp: iso(at), cwd: w }) + "\n"
        + JSON.stringify({ type: "message", id: "a1", parentId: null, timestamp: iso(at), message: { role: "assistant", content: [], provider: "anthropic",
          model: "claude-opus-5-5", usage: { input: 40, output: 12, cacheRead: 900, cacheWrite: 30, totalTokens: 982 }, stopReason: "stop", timestamp: at } }) + "\n");
      utimesSync(path, at / 1000, at / 1000);
      return path;
    };
    one.front = (address, pid, argv = ["pi"]) => ({ address, foreground: { pid, name: argv[0], argv, cwd: w } });
    one.running = (...pids) => { one.procs = "@@procs\n" + pids.map((pid) => pid + "\t100\t" + w + "\tpi\n").join(""); };
    one.port = { ...port, exec: async (command, args, options) => {
      if (args[1] === OC_FIND) return one.procs === null ? { code: 4, stdout: "", stderr: "ps: boom" } : { code: 0, stdout: one.procs, stderr: "" };
      const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
      return { code: r.status, stdout: r.stdout, stderr: r.stderr };
    } };
    return one;
  };

  // A Pi suspended before the bar ever read it has no pick: B's read alone sees it, in B's terminal
  // or behind the shell of another. B writes and ends; A back in front doesn't take B's record,
  // and takes its own once written.
  for (const where of ["t4", "t5"]) {
    const here = room("pi unread " + where);
    const mine = { ...a, address: where };
    const behind = where === "t5" ? [here.front("t5", 7070, ["-zsh"])] : [];
    ws = { focused: { space: "s1", pane: "p4", terminal: "t4" }, agents: [a, b], spaces, terminals: [here.front("t4", 8080), ...behind] };
    here.running(9090, 8080);
    let read = await readAgent(here.port, null, b);
    assert.deepEqual(read.unrecorded, { why: "crowded", count: 2 });
    here.rec("theirs", clock + 5000);
    here.running(9090);
    clock += 10000;
    ws = { ...ws, terminals: [here.front(where, 9090)] };
    read = await readAgent(here.port, read, mine);
    assert.equal(read.session, null, "suspended unread in " + where + ": not the neighbour's record");
    const own = here.rec("own", clock + 5000);
    clock += 10000;
    read = await readAgent(here.port, read, mine);
    assert.equal(read.session?.path, own, "suspended unread in " + where + ": its own once written");
  }

  // The processes are listed and then the records can't be read: that the two ran side by side is
  // still remembered, so the record named stays once the neighbour, which wrote another, has ended.
  {
    const here = room("pi failed look");
    const named = here.rec("named", clock - 60000);
    const argv = ["pi", "--session", named];
    ws = { focused: { space: "s1", pane: "p5", terminal: "t5" }, agents: [a, b], spaces, terminals: [here.front("t5", 9090, argv), here.front("t4", 8080)] };
    here.running(9090);
    let read = await readAgent(here.port, null, a);
    assert.equal(read.session?.path, named);
    here.running(9090, 8080);
    clock += 5000;
    chmodSync(here.folder, 0o000);
    read = await readAgent(here.port, read, a);
    chmodSync(here.folder, 0o755);
    assert.equal(read.fail?.key, "status.recordFailed");
    here.rec("theirs", clock + 1000);
    here.running(9090);
    clock += 5000;
    read = await readAgent(here.port, read, a);
    assert.equal(read.session?.path, named, "a failed look keeps the neighbour seen");
  }

  // Another Pi in the terminal whose first find fails: the values before are the other process's,
  // so none stand beside the new pid. The same process's own do.
  {
    const here = room("pi second");
    here.rec("first", clock - 5000);
    ws = { focused: { space: "s1", pane: "p5", terminal: "t5" }, agents: [a], spaces, terminals: [here.front("t5", 9090)] };
    here.running(9090);
    let read = await readAgent(here.port, null, a);
    assert.equal(agentValues(read, a, clock).context.used, 982);
    here.procs = null;
    read = await readAgent(here.port, read, a);
    assert.deepEqual([read.fail?.key, agentValues(read, a, clock).context.used], ["status.recordFailed", 982], "the same process: its last values");
    ws = { ...ws, terminals: [here.front("t5", 8080)] };
    read = await readAgent(here.port, read, a);
    assert.deepEqual([read.pid, read.fail?.key, agentValues(read, a, clock)], [8080, "status.recordFailed", null], "another process: none of the first one's");
  }
}
// The same for OpenCode, whose query fails after the processes are listed.
{
  const ocProgram = { key: "opencode", name: "OpenCode", icon: "icons/opencode.svg", tint: true, agent: true };
  const a = agent("t3", "p3", "s1", { app: "opencode", program: ocProgram });
  ws = { focused: { space: "s1", pane: "p3", terminal: "t3" }, agents: [a], spaces,
    terminals: [{ address: "t3", foreground: { pid: 9292, name: "opencode", argv: ["/opt/bin/opencode", "-s", "ses_n0"], cwd: "/w6" } }] };
  const dbFile = join(home, ".local/share/opencode/opencode.db");
  ocSession(dbFile, { id: "ses_n0", directory: "/w6", updated: clock - 30000 });
  const alone = "@@procs\n9292\t100\t/w6\t/opt/bin/opencode -s ses_n0\n";
  let procs = alone, broken = false;
  const ocPort = { ...port, exec: async (command, args, options) => {
    if (args[1] === OC_FIND) return { code: 0, stdout: procs, stderr: "" };
    if (broken) return { code: 5, stdout: "", stderr: "database is locked" };
    const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  let read = await readAgent(ocPort, null, a);
  assert.equal(read.session?.id, "ses_n0");
  procs = alone + "8282\t5\t/w6\t/opt/bin/opencode\n";
  broken = true;
  clock += 5000;
  read = await readAgent(ocPort, read, a);
  assert.equal(read.fail?.key, "status.recordFailed");
  ocSession(dbFile, { id: "ses_n1", directory: "/w6", updated: clock + 1000 });
  procs = alone;
  broken = false;
  clock += 5000;
  read = await readAgent(ocPort, read, a);
  assert.equal(read.session?.id, "ses_n0", "OpenCode: a failed query keeps the neighbour seen");
}
// A neighbour's words are Herdr's when it runs in a terminal's foreground: one word "models
// experiment" is the TUI in that folder, not the command models, which ps's text can't tell.
{
  const ocProgram = { key: "opencode", name: "OpenCode", icon: "icons/opencode.svg", tint: true, agent: true };
  const a = agent("t3", "p3", "s1", { app: "opencode", program: ocProgram });
  const beside = async (words, more = []) => {
    ws = { focused: { space: "s1", pane: "p3", terminal: "t3" }, agents: [a], spaces,
      terminals: [{ address: "t3", foreground: { pid: 9292, name: "opencode", argv: ["/opt/bin/opencode"], cwd: "/w7" } },
        { address: "t2", foreground: { pid: 8282, name: "opencode", argv: ["/opt/bin/opencode", ...words], cwd: "/w7" } }, ...more] };
    const ocPort = { ...port, exec: async (_command, args) => (args[1] === OC_FIND
      ? { code: 0, stdout: "@@procs\n9292\t100\t/w7\t/opt/bin/opencode\n8282\t5\t/w7\t/opt/bin/opencode models experiment\n", stderr: "" }
      : { code: 0, stdout: "@@rows\n", stderr: "" }) };
    return (await readAgent(ocPort, null, a)).unrecorded;
  };
  assert.deepEqual(await beside(["models experiment"]), { why: "crowded", count: 2 });
  assert.equal(await beside(["models", "experiment"]), null);
  // Another machine's process may have the same pid: its words are not this one's.
  const far = { address: "m/t2", foreground: { pid: 8282, name: "opencode", argv: ["/opt/bin/opencode", "models"], cwd: "/w7" } };
  assert.deepEqual(await beside(["models experiment"], [far]), { why: "crowded", count: 2 });
}
