// bun status-read.test.mjs: which Status items show and in what state (shown, none, failed,
// stale), when the Status bar reads, and what a read keeps. Readings are given as the System
// read returns them (status-system.js); the clock, the window and the settings are stand-ins.
import assert from "node:assert/strict";
import { statusItems, keepReading, keepAgent, systemKept, readStatus, dueRead, ages, STALE_MS, FAST_MS, SLOW_MS, STUCK_MS, SERIES } from "./status-read.js";
import { STATUS_ITEMS } from "../domain/status-items.js";
import { noteFocus, readAgent, activeAgent, programOf } from "./status-agent.js";
import { LIMITS_STALE_MS } from "./claude-limits.js";

const MAC = { platform: "macos", visible: true, active: true };
const portAt = (now, { snapshot = MAC, settings = null, exec } = {}) =>
  ({ now: () => now, snapshot: () => snapshot, settings: () => settings, readFile: null, exec: exec ?? (async () => { throw new Error("no exec here"); }) });

const ok = (value) => ({ ok: true, value });
const failed = (command) => ({ ok: false, msg: { key: "status.failed", args: { command, code: 1, detail: `${command}: broke` } } });
const reading = (at, parts = {}) => ({
  at, cpu: ok({ used: 0.55 }), memory: ok({ used: 40 * 2 ** 30, total: 48 * 2 ** 30 }),
  pressure: ok({ level: "normal", swapUsed: 2 ** 30, swapTotal: 16 * 2 ** 30 }), disk: ok({ used: 0.76, free: 2 ** 38, total: 2 ** 40 }), ...parts,
});
const byId = (items) => Object.fromEntries(items.map((item) => [item.id, item]));

// Before any read every item is hidden, and the list is the table's, in its order.
{
  const items = statusItems(keepReading(null, null), portAt(0));
  assert.deepEqual(items.map((item) => item.id), STATUS_ITEMS.map((item) => item.id));
  assert.deepEqual(items.filter((item) => item.state !== "none").map((item) => item.id), []);
}

// A read shows the System items with their values; the Agent and Git items have no reader yet.
{
  const kept = keepReading(null, reading(1000));
  const items = byId(statusItems(kept, portAt(2000)));
  assert.deepEqual(items.cpu, { id: "cpu", section: "system", state: "shown", value: { used: 0.55 } });
  assert.equal(items.disk.state, "shown");
  for (const id of ["model", "context", "branch", "pr"]) assert.equal(items[id].state, "none", id);
}

// The Git Section's states come as the bar decided them (status-git.js gitStates), on any
// platform; an item turned off stays hidden.
{
  const git = { branch: { state: "shown", value: { name: "main", detached: false } }, sync: { state: "none" }, operation: { state: "none" } };
  const items = byId(statusItems(keepReading(null, null), portAt(0, { snapshot: { ...MAC, platform: "linux" } }), git));
  assert.deepEqual(items.branch, { id: "branch", section: "git", state: "shown", value: { name: "main", detached: false } });
  assert.deepEqual([items.sync.state, items.operation.state, items.pr.state, items.cpu.state], ["none", "none", "none", "none"]);
  const off = byId(statusItems(keepReading(null, null), portAt(0, { settings: { branch: false } }), git));
  assert.equal(off.branch.state, "none");
}

// A reading that fails is failed, with its reason; the value read before stays with it, to be
// drawn dim. A failure with nothing read before has no value. The next good read clears it.
{
  let kept = keepReading(null, reading(1000));
  kept = keepReading(kept, reading(6000, { disk: failed("df") }));
  const items = byId(statusItems(kept, portAt(6500)));
  assert.deepEqual(items.disk, { id: "disk", section: "system", state: "failed", msg: failed("df").msg, last: { used: 0.76, free: 2 ** 38, total: 2 ** 40 } });
  assert.equal(items.cpu.state, "shown");
  const fresh = byId(statusItems(keepReading(null, reading(1000, { cpu: failed("iostat") })), portAt(1500)));
  assert.equal(fresh.cpu.state, "failed");
  assert.equal(fresh.cpu.last, null);
  kept = keepReading(kept, reading(11000));
  assert.equal(byId(statusItems(kept, portAt(11500))).disk.state, "shown");
}

// A value read longer ago than STALE_MS is stale, with its age: the window was hidden, or the
// reads stopped answering.
{
  const kept = keepReading(null, reading(1000));
  assert.equal(byId(statusItems(kept, portAt(1000 + STALE_MS))).cpu.state, "shown");
  const late = byId(statusItems(kept, portAt(1001 + STALE_MS))).cpu;
  assert.deepEqual(late, { id: "cpu", section: "system", state: "stale", value: { used: 0.55 }, age: STALE_MS + 1 });
  assert.ok(STALE_MS > SLOW_MS, "a window behind others reads every SLOW_MS without going stale");
}

// An item the person turned off is hidden whatever was read; on another platform than macOS
// the System items have nothing to show.
{
  const kept = keepReading(null, reading(1000));
  const items = byId(statusItems(kept, portAt(1500, { settings: { cpu: false } })));
  assert.equal(items.cpu.state, "none");
  assert.equal(items.memory.state, "shown");
  const linux = statusItems(kept, portAt(1500, { snapshot: { platform: "linux", visible: true, active: true } }));
  assert.deepEqual(linux.filter((item) => item.state !== "none"), []);
}

// When to read: only while the window shows, on macOS, with a System item turned on; every
// FAST_MS while the window is in front, every SLOW_MS behind others; never while a read is
// going, unless it has gone STUCK_MS without an answer.
{
  const none = keepReading(null, null);
  assert.equal(dueRead(none, portAt(0), null), true, "the first read");
  assert.equal(dueRead(none, portAt(0, { snapshot: { ...MAC, visible: false } }), null), false, "hidden window");
  assert.equal(dueRead(none, portAt(0, { snapshot: null }), null), false, "no window (herdr-app check)");
  assert.equal(dueRead(none, portAt(0, { snapshot: { ...MAC, platform: "windows" } }), null), false);
  const off = Object.fromEntries(["cpu", "memory", "pressure", "disk"].map((id) => [id, false]));
  assert.equal(dueRead(none, portAt(0, { settings: off }), null), false, "every System item off");

  const kept = keepReading(none, reading(10000));
  assert.equal(dueRead(kept, portAt(10000 + FAST_MS - 1500), null), false);
  // A timer that rings a little early still reads on its tick.
  assert.equal(dueRead(kept, portAt(10000 + FAST_MS - 400), null), true);
  const behind = { ...MAC, active: false };
  assert.equal(dueRead(kept, portAt(10000 + FAST_MS, { snapshot: behind }), null), false);
  assert.equal(dueRead(kept, portAt(10000 + SLOW_MS, { snapshot: behind }), null), true);
  assert.equal(dueRead(kept, portAt(30000), 25000), false, "a read is going");
  assert.equal(dueRead(kept, portAt(25000 + STUCK_MS), 25000), true, "the read going never answered");
}

// readStatus reads the System Section once through the port and keeps what it read.
{
  let calls = 0;
  const port = portAt(1000 + FAST_MS, { exec: async () => { calls++; return { code: 0, stdout: "", stderr: "" }; } });
  const kept = await readStatus(port, keepReading(null, reading(1000)));
  assert.equal(calls, 1);
  const items = byId(statusItems(kept, port));
  // Nothing answered for any command: each item fails and keeps the value read before.
  assert.equal(items.cpu.state, "failed");
  assert.equal(items.cpu.msg.key, "status.noAnswer");
  assert.deepEqual(items.cpu.last, { used: 0.55 });
}

// The Agent Section: its items show the Active session's values once a read of that agent kept
// them. The state is what status-agent.js readAgent returns; Herdr's focus and agents are given.
const T0 = Date.parse("2026-12-01T10:00:00.000Z");
const claude = { key: "claude", name: "Claude Code", icon: "icons/claude.svg", tint: false, agent: true };
const ws = (focus) => ({
  focused: { space: "s1", pane: focus, terminal: null }, spaces: [{ id: "s1", machine: null }], terminals: [],
  agents: [{ address: "t1", pane: "p1", space: "s1", app: "claude-code", program: claude }, { address: "t2", pane: "p2", space: "s1", app: "claude-code", program: claude }],
});
const agentPort = (now, focus = "p1", extra = {}) => ({ ...portAt(now, extra), workspace: () => ws(focus), home: () => "/home/x" });
const LIMITS = { windows: [{ id: "5h", used: 0.42, resetsAt: T0 + 3600000 }, { id: "7d", used: 0.135, resetsAt: null }], plan: "Max", fetchedAt: T0 };
const limitsRead = (fail = null, account = "/home/x/.claude") => ({ account, at: T0, limits: LIMITS, fail });
const agentState = (at, fail = null, limits = limitsRead()) => ({
  address: "t1", program: programOf(ws("p1").agents[0]), kind: "claude", accounts: null, pid: 4242, at, fail, limits,
  session: { account: "/home/x/.claude", sessionId: "s", cwd: "/w", version: "2.1.300", path: "/home/x/.claude/projects/-w/s.jsonl" },
  record: { inode: "1", offset: 10, tokens: 121302, cost: 0.038008, since: null, whole: true, seen: [], requests: [],
    last: { model: "claude-opus-5-5", requested: "claude-opus-5-5", effort: "high", version: "2.1.300", at: T0 + 5000, context: 121002, cacheFrom: T0, ttl: "1h" } },
});
const agentIds = ["model", "context", "cache", "tokens", "limits", "version"];
{
  // The bar notes the focus on every draw (noteFocus): the agent focused last stays followed.
  const kept = noteFocus(keepAgent(keepReading(null, null), agentState(T0 + 60000)), agentPort(T0));
  const items = byId(statusItems(kept, agentPort(T0 + 60000)));
  for (const id of agentIds) assert.equal(items[id].state, "shown", id);
  assert.deepEqual(items.cache.value, { ttl: "1h", until: T0 + 3600000, left: 3540000 });
  assert.equal(items.model.value.name, "Opus 5.5");
  // On a shell pane of the same space the same agent's values stay.
  assert.equal(byId(statusItems(kept, agentPort(T0 + 60000, "shell"))).model.state, "shown");
  // Another agent focused: its values aren't read yet, so nothing.
  for (const item of statusItems(kept, agentPort(T0 + 60000, "p2")).filter((one) => one.section === "agent")) assert.equal(item.state, "none", item.id);
  // Turned off: hidden.
  assert.equal(byId(statusItems(kept, agentPort(T0 + 60000, "p1", { settings: { tokens: false } }))).tokens.state, "none");
  // Read longer ago than STALE_MS: stale, with its age.
  const late = byId(statusItems(kept, agentPort(T0 + 60001 + STALE_MS)));
  assert.equal(late.tokens.state, "stale");
  assert.equal(late.tokens.age, STALE_MS + 1);
}
// A failed read: each item failed with its reason, the values read before kept to draw dim. A
// failure before anything was read shows on the model item alone.
{
  const msg = { key: "status.recordFailed", args: { detail: "denied" } };
  const items = byId(statusItems(keepAgent(null, agentState(T0, msg)), agentPort(T0)));
  for (const id of agentIds.filter((one) => one !== "limits")) assert.equal(items[id].state, "failed", id);
  assert.equal(items.limits.state, "shown", "the limits have their own read");
  assert.deepEqual(items.model.msg, msg);
  assert.equal(items.tokens.last.tokens, 121302);
  const first = { ...agentState(T0, msg), session: null, record: null };
  const early = byId(statusItems(keepAgent(null, first), agentPort(T0)));
  assert.deepEqual([early.model.state, early.model.last, early.context.state], ["failed", null, "none"]);
}
// The limits go by their own read and by when Claude Code fetched them: shown, stale past
// LIMITS_STALE_MS with that age, failed with the value before when their read failed, none
// when what was read is another account's or nothing was read.
{
  const kept = noteFocus(keepAgent(null, agentState(T0)), agentPort(T0));
  const limitsAt = (state, now) => byId(statusItems(keepAgent(null, state), agentPort(now))).limits;
  assert.deepEqual(byId(statusItems(kept, agentPort(T0 + 60000))).limits,
    { id: "limits", section: "agent", state: "shown", value: { ...LIMITS, age: 60000, readAt: T0 + 60000, agent: "Claude Code" } });
  const old = limitsAt(agentState(T0 + LIMITS_STALE_MS), T0 + LIMITS_STALE_MS + 1);
  assert.deepEqual([old.state, old.age, old.value.age], ["stale", LIMITS_STALE_MS + 1, LIMITS_STALE_MS + 1]);
  const msg = { key: "status.limitsNoFile", args: { file: "/home/x/.claude.json" } };
  const lost = limitsAt(agentState(T0, null, limitsRead(msg)), T0);
  assert.deepEqual([lost.state, lost.msg, lost.last.plan], ["failed", msg, "Max"]);
  const never = limitsAt(agentState(T0, null, { ...limitsRead(msg), limits: null }), T0);
  assert.deepEqual([never.state, never.last], ["failed", null]);
  assert.equal(limitsAt(agentState(T0, null, limitsRead(null, "/home/x/.claude-work")), T0).state, "none", "another account's");
  assert.equal(limitsAt(agentState(T0, null, null), T0).state, "none");
}
// When to read the agent: at once when the Active session is another than the one read, then
// on the same periods as the System Section; not at all with every Agent item off or no agent.
{
  const read = keepAgent(keepReading(null, reading(T0)), agentState(T0));
  assert.equal(dueRead(read, agentPort(T0 + 1000, "p2"), null), true, "another agent");
  assert.equal(dueRead(read, agentPort(T0 + 1000, "p1"), null), false);
  assert.equal(dueRead(read, agentPort(T0 + FAST_MS, "p1", { snapshot: { ...MAC, platform: "linux" } }), null), true, "the agent is read off macOS too");
  const off = Object.fromEntries(agentIds.map((id) => [id, false]));
  assert.equal(dueRead(keepReading(null, reading(T0)), agentPort(T0 + 1000, "p2", { settings: off }), null), false);
}
// Another program in the terminal read (Amp, then Gemini, neither read, no pid from Herdr): what was
// read for Amp doesn't show for Gemini, which is read at once. The same for two programs Herdr's
// table doesn't list, which share its key "program" and differ by what they report.
{
  const program = (key, name) => ({ key, name, icon: `icons/${key}.svg`, tint: true, agent: true });
  const on = (app, one) => ({ ...portAt(T0 + 1000), home: () => "/home/x", workspace: () => ({ focused: { space: "s1", pane: "p1", terminal: null },
    spaces: [{ id: "s1", machine: null }], terminals: [], agents: [{ address: "t1", pane: "p1", space: "s1", app, program: one }] }) });
  for (const [first, second, name] of [
    [on("amp", program("amp", "Amp")), on("gemini", program("gemini", "Gemini")), "Amp"],
    [on("alpha", program("program", "alpha")), on("beta", program("program", "beta")), "alpha"],
  ]) {
    const firstRead = await readAgent(first, null, activeAgent(noteFocus({}, first), first));
    const kept = noteFocus(keepAgent(keepReading(null, reading(T0 + 1000)), firstRead), first);
    assert.deepEqual([byId(statusItems(kept, first)).model.value?.name, dueRead(kept, first, null)], [name, false]);
    assert.deepEqual([byId(statusItems(kept, second)).model.state, dueRead(kept, second, null)], ["none", true], name);
  }
}
// readStatus reads only what is due: the agent at once on a change, the System Section on its period.
{
  const execs = [];
  const port = { ...agentPort(T0 + 1000, "p2"), exec: async (command, args) => { execs.push(args[1]); throw new Error("no exec here"); } };
  const kept = await readStatus(port, keepAgent(keepReading(null, reading(T0)), agentState(T0)));
  assert.equal(execs.length, 1, "the account folders, which then fail");
  assert.equal(kept.agent.address, "t2");
  assert.equal(kept.agent.fail.key, "status.accountsFailed");
  assert.equal(kept.asked, T0, "no System read");
}

// An agent in a space of another machine: the model, context, cache and version from its last
// answer, no tokens or limits (claude-remote.js). A failed read there (a machine it can't reach)
// keeps the values before, drawn dim with the reason. It is read on the same periods, only
// while the window shows.
{
  const farWs = { focused: { space: "far/s3", pane: "far/p3", terminal: null }, spaces: [{ id: "far/s3", machine: "far" }], terminals: [],
    agents: [{ address: "far/t3", pane: "far/p3", space: "far/s3", app: "claude-code", program: claude }] };
  const farPort = (now, extra = {}) => ({ ...portAt(now, extra), workspace: () => farWs, home: () => "/home/x" });
  const local = agentState(T0);
  const remote = (at, fail = null) => ({ address: "far/t3", program: programOf(farWs.agents[0]), kind: "claude", machine: "far", accounts: null, pid: 35780, at, fail, limits: null,
    session: { ...local.session, account: "/home/someone/.claude", path: "/home/someone/.claude/projects/-w/s.jsonl" }, record: { last: local.record.last } });
  const kept = noteFocus(keepAgent(keepReading(null, reading(T0)), remote(T0)), farPort(T0));
  const items = byId(statusItems(kept, farPort(T0 + 60000)));
  assert.deepEqual(agentIds.map((id) => items[id].state), ["shown", "shown", "shown", "none", "none", "shown"]);
  assert.equal(items.model.value.name, "Opus 5.5");
  assert.deepEqual(items.cache.value, { ttl: "1h", until: T0 + 3600000, left: 3540000 });
  const msg = { key: "status.remoteFailed", args: { machine: "far", detail: "far is unreachable: cannot reach far: ssh: timed out" } };
  const lost = byId(statusItems(noteFocus(keepAgent(null, remote(T0, msg)), farPort(T0)), farPort(T0)));
  assert.deepEqual(agentIds.map((id) => lost[id].state), ["failed", "failed", "failed", "none", "none", "failed"]);
  assert.deepEqual([lost.model.msg, lost.model.last.name], [msg, "Opus 5.5"]);
  assert.equal(dueRead(kept, farPort(T0 + FAST_MS - 1500), null), false);
  assert.equal(dueRead(kept, farPort(T0 + FAST_MS), null), true);
  assert.equal(dueRead(kept, farPort(T0 + FAST_MS, { snapshot: { ...MAC, active: false } }), null), false, "behind other windows: SLOW_MS");
  assert.equal(dueRead(kept, farPort(T0 + SLOW_MS, { snapshot: { ...MAC, active: false } }), null), true);
  assert.equal(dueRead(kept, farPort(T0 + SLOW_MS, { snapshot: { ...MAC, visible: false } }), null), false, "hidden window");
}

// Each good read adds its CPU share and memory share, with its time, to a short history, oldest
// first, for the System popup's charts: two minutes of reads while the window is in front. A failed reading
// adds nothing to its own history; only the last SERIES stay.
{
  assert.equal(SERIES * FAST_MS, 120000);
  assert.deepEqual(keepReading(null, null).series, { cpu: [], memory: [] });
  let kept = keepReading(null, reading(1000));
  kept = keepReading(kept, reading(6000, { cpu: ok({ used: 0.2 }), memory: failed("vm_stat") }));
  assert.deepEqual(kept.series, { cpu: [{ share: 0.55, at: 1000 }, { share: 0.2, at: 6000 }], memory: [{ share: 40 / 48, at: 1000 }] });
  for (let i = 0; i < SERIES + 5; i++) kept = keepReading(kept, reading(10000 + i * 5000, { cpu: ok({ used: i / 100 }) }));
  assert.equal(kept.series.cpu.length, SERIES);
  assert.equal(kept.series.cpu[0].share, 5 / 100);
  assert.equal(kept.series.cpu.at(-1).share, (SERIES + 4) / 100);
}

// What the System popup is handed: the System part of what the bar kept, without the agent read
// or the focus memory, and the popup's System items and charts the same as from the whole.
{
  const whole = noteFocus(keepAgent(keepReading(keepReading(null, reading(T0)), reading(T0 + FAST_MS)), agentState(T0)), agentPort(T0));
  const part = systemKept(whole);
  assert.deepEqual(Object.keys(part).sort(), ["asked", "fail", "last", "series"]);
  assert.deepEqual(part.series, whole.series);
  const systemPort = portAt(T0 + FAST_MS);
  const system = (items) => items.filter((item) => item.section === "system");
  assert.deepEqual(system(statusItems(part, systemPort)), system(statusItems(whole, systemPort)));
  assert.equal(system(statusItems(part, systemPort)).length, 4);
  // keepAgent keeps the history: an agent read between two System reads loses no chart point.
  assert.equal(whole.series.cpu.length, 2);
}

// What can draw otherwise as time goes with nothing read: a System or Agent value shown or stale,
// and an Agent value drawn dim after a failed read (its idle time and age count from now). Git
// states, items with nothing, and a System value dim after a failure don't.
{
  const one = (section, state, extra = {}) => [{ id: "x", section, state, ...extra }];
  assert.equal(ages(one("system", "shown")), true);
  assert.equal(ages(one("system", "stale")), true);
  assert.equal(ages(one("agent", "shown")), true);
  assert.equal(ages(one("agent", "failed", { last: { idle: 1 } })), true);
  assert.equal(ages(one("agent", "failed", { last: null })), false);
  assert.equal(ages(one("system", "failed", { last: 1 })), false);
  assert.equal(ages(one("git", "shown")), false);
  assert.equal(ages([...one("git", "shown"), ...one("system", "none")]), false);
}

console.log("ok");
