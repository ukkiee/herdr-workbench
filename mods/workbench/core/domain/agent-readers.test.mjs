// bun agent-readers.test.mjs: which entry of the agent reader table a Herdr agent is read by, by
// its program's key, else by what it reported; an agent the table has no entry for is read by none.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { AGENT_READERS, readerOf, readerByKey } from "./agent-readers.js";

const agent = (app, program) => ({ address: "t1", pane: "p1", space: "s1", app, program });

assert.equal(readerOf(agent("claude-code", { key: "claude", name: "Claude Code" }))?.key, "claude");
assert.equal(readerOf(agent("codex", { key: "codex", name: "Codex" }))?.key, "codex");
// Herdr's program key alone, before the agent reported itself.
assert.equal(readerOf(agent(null, { key: "codex" }))?.key, "codex");
// A program the person added to Herdr's table under another key runs Claude Code: its report says so.
assert.equal(readerOf(agent("claude-code", { key: "claude-alt", name: "Claude Alt" }))?.key, "claude");
// An agent Herdr knows that the table doesn't read, and a fallback program with an unknown report.
assert.equal(readerOf(agent("pi", { key: "pi", name: "Pi" })), null);
assert.equal(readerOf(agent("pi", { key: "agent", name: "Agent" })), null);
assert.equal(readerOf(agent(null, null)), null);
assert.equal(readerOf(null), null);

assert.equal(readerByKey("codex"), readerOf(agent("codex", { key: "codex" })));
assert.equal(readerByKey("pi"), null);
assert.equal(readerByKey(null), null);

// Each entry is found by its own key and report, and no two share one: the first entry would
// shadow the second.
for (const one of AGENT_READERS) {
  assert.equal(readerOf(agent(one.app, { key: one.key })), one);
  assert.equal(readerOf(agent(one.app, { key: "agent" })), one);
}
for (const field of ["key", "app", "folder"]) {
  const values = AGENT_READERS.map((one) => one[field]);
  assert.equal(new Set(values).size, values.length, field);
}
// No account folder name starts with another's: a .codex-2 folder would be read as both.
for (const a of AGENT_READERS) for (const b of AGENT_READERS) if (a !== b) assert.ok(!a.folder.startsWith(b.folder), `${a.folder} starts with ${b.folder}`);
