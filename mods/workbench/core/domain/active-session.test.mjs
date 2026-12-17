// bun active-session.test.mjs: which agent the Agent Section follows (the Active session) as the
// focus moves, panes close and agents move between spaces. Herdr's focused(), agents() and
// spaces() are given as plain values in the shapes herdr.d.ts gives them.
import assert from "node:assert/strict";
import { followAgent, agentKind } from "./active-session.js";

const claude = { key: "claude", agent: true };
const shell = { key: "shell", agent: false };
const agent = (address, pane, space, app = "claude-code", program = claude) => ({ address, pane, space, app, program, status: "idle" });
const spaces = [{ id: "s1", machine: null }, { id: "s2", machine: null }];
const focus = (space, pane, terminal = null) => ({ space, tab: `${space}-tab`, pane, terminal, shown: null, agent: null, cwd: "/w" });

let memory = {};
const step = (focused, agents) => {
  const next = followAgent(memory, { focused, agents, spaces });
  memory = next.memory;
  return next.agent?.address ?? null;
};

const a = agent("t1", "p1", "s1"), b = agent("t2", "p2", "s1"), c = agent("t3", "p3", "s2");
let agents = [a, b, c];

// The focused pane's agent; then, on a shell pane of the same space, the agent focused last there.
assert.equal(step(focus("s1", "p1"), agents), "t1");
assert.equal(step(focus("s1", "shell-pane"), agents), "t1");
assert.equal(step(focus("s1", "p2"), agents), "t2");
assert.equal(step(focus("s1", "shell-pane"), agents), "t2");

// Another space has its own: none focused there yet, so none; coming back finds the one before.
assert.equal(step(focus("s2", "shell-2"), agents), null);
assert.equal(step(focus("s2", "p3"), agents), "t3");
assert.equal(step(focus("s1", "shell-pane"), agents), "t2");

// The followed agent's pane closes: nothing, and it isn't brought back by a later agent list.
agents = [a, c];
assert.equal(step(focus("s1", "shell-pane"), agents), null);
assert.equal(step(focus("s1", "shell-pane"), [a, b, c]), null);

// The followed agent moves to another space: nothing in the space it left.
agents = [a, b, c];
assert.equal(step(focus("s1", "p1"), agents), "t1");
agents = [{ ...a, space: "s2" }, b, c];
assert.equal(step(focus("s1", "shell-pane"), agents), null);

// A layout terminal block has focus with no pane: its terminal names the agent.
assert.equal(step(focus("s1", null, "t2"), [a, b, c]), "t2");

// No focus (the app just started): nothing, and what was remembered stays.
const before = memory;
assert.equal(step(null, agents), null);
assert.equal(memory, before);

// Focusing the same agent again keeps the same memory object: render calls this every draw.
memory = {};
step(focus("s1", "p1"), [a]);
const kept = memory;
step(focus("s1", "p1"), [a]);
assert.equal(memory, kept);

// A space no longer listed is forgotten.
memory = { gone: "t9", s1: "t1" };
followAgent(memory, { focused: focus("s1", "p1"), agents: [a], spaces });
assert.deepEqual(followAgent(memory, { focused: focus("s1", "p1"), agents: [a], spaces }).memory, { s1: "t1" });

// Which agent it is: Claude Code by its report or its program, Codex likewise, else none.
assert.equal(agentKind(a), "claude");
assert.equal(agentKind(agent("t", "p", "s", null, claude)), "claude");
assert.equal(agentKind(agent("t", "p", "s", "codex", { key: "codex", agent: true })), "codex");
assert.equal(agentKind(agent("t", "p", "s", "opencode", { key: "agent", agent: true })), null);
assert.equal(agentKind(agent("t", "p", "s", "pi", { key: "agent", agent: true })), "pi");
assert.equal(agentKind(agent("t", "p", "s", null, shell)), null);
assert.equal(agentKind(null), null);
console.log("ok");
