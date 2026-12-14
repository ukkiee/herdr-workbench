// bun status-settings-rows.test.mjs: the Settings popup's model: every item of the table once,
// under its Section, in two columns; on or off as chosen; an item's reason line.
import assert from "node:assert/strict";
import { settingsModel, SETTINGS_COLUMNS, SETTINGS_POPUP } from "./status-settings-rows.js";
import { SECTIONS, STATUS_ITEMS } from "../../../core/domain/status-items.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en"), ko = translator("ko");
const none = STATUS_ITEMS.map((item) => ({ id: item.id, section: item.section, state: "none" }));

// Two columns holding every Section once.
assert.equal(SETTINGS_COLUMNS.length, 2);
assert.deepEqual(SETTINGS_COLUMNS.flat().sort(), [...SECTIONS].sort());
assert.deepEqual(SETTINGS_POPUP, { width: 620, height: 430 });

// Nothing chosen: all fourteen on, each under its own Section, in the table's order.
{
  const model = settingsModel(none, null, en);
  assert.deepEqual(model.head, { title: "Status bar", detail: "14 of 14 shown" });
  const sections = model.columns.flat();
  assert.deepEqual(sections.map((s) => [s.id, s.title]), [["agent", "Agent"], ["git", "Git"], ["system", "System"]]);
  const rows = sections.flatMap((s) => s.rows);
  assert.deepEqual(sections.map((s) => s.rows.map((r) => r.id)), [
    ["model", "context", "cache", "tokens", "limits", "version"],
    ["branch", "sync", "operation", "pr"],
    ["cpu", "memory", "pressure", "disk"],
  ]);
  assert.ok(rows.every((r) => r.on && r.why === null && r.title && !r.title.startsWith("status.")));
}

// Choices: off where chosen off; the count follows.
{
  const model = settingsModel(none, { cpu: false, pr: false, disk: true }, ko);
  const rows = Object.fromEntries(model.columns.flat().flatMap((s) => s.rows).map((r) => [r.id, r]));
  assert.equal(rows.cpu.on, false);
  assert.equal(rows.pr.on, false);
  assert.equal(rows.disk.on, true);
  assert.equal(model.head.detail, "14개 중 12개 보임");
  assert.equal(rows.pressure.title, "메모리 압력");
}

// An item's reader saying why it is hidden: that line under its row, in the copy's language.
{
  const items = none.map((item) => (item.id === "pr" ? { ...item, why: { key: "status.settings.saveFailed", args: { err: "gh" } } } : item));
  const rows = settingsModel(items, null, en).columns.flat().flatMap((s) => s.rows);
  assert.deepEqual(rows.filter((r) => r.why).map((r) => [r.id, r.why]), [["pr", "Couldn't save the choice: gh"]]);
}

console.log("ok");
