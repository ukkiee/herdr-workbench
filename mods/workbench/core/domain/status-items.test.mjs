// bun status-items.test.mjs: the Status bar's item table, the one list the Status bar and its
// settings read (no app, no git).
import assert from "node:assert/strict";
import { STATUS_ITEMS, SECTIONS, itemShown } from "./status-items.js";

// Every item the Status bar knows, in the order it draws them, each with its Section. The
// order is the one the chosen design lists; Git's sync and operation sit right after branch,
// whose chip they were part of there.
{
  assert.deepEqual(SECTIONS, ["agent", "git", "system"]);
  assert.deepEqual(STATUS_ITEMS.map((item) => [item.id, item.section]), [
    ["model", "agent"], ["context", "agent"], ["cache", "agent"], ["tokens", "agent"], ["limits", "agent"], ["version", "agent"],
    ["branch", "git"], ["sync", "git"], ["operation", "git"], ["pr", "git"],
    ["cpu", "system"], ["memory", "system"], ["pressure", "system"], ["disk", "system"],
  ]);
}

// Every item is shown by default: the chosen design turns on all fourteen.
{
  assert.deepEqual(STATUS_ITEMS.filter((item) => item.shown !== true).map((item) => item.id), []);
  assert.equal(new Set(STATUS_ITEMS.map((item) => item.id)).size, STATUS_ITEMS.length, "ids are unique");
}

// Whether an item shows: the saved choice for its id when there is one, else its default.
// Nothing saved, or a saved store that holds other ids only, keeps the defaults.
{
  const cpu = STATUS_ITEMS.find((item) => item.id === "cpu");
  assert.equal(itemShown(cpu, null), true);
  assert.equal(itemShown(cpu, {}), true);
  assert.equal(itemShown(cpu, { disk: false }), true);
  assert.equal(itemShown(cpu, { cpu: false }), false);
  assert.equal(itemShown({ ...cpu, shown: false }, { cpu: true }), true);
  // A saved value that is not a yes or a no is not a choice: the default stands.
  assert.equal(itemShown(cpu, { cpu: "no" }), true);
}

console.log("ok");
