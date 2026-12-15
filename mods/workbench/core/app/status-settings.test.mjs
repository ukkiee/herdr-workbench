// bun status-settings.test.mjs: the four outcomes of reading the settings file and what each
// leaves the Status bar going by, choosing an item, and the choices reaching the items' states.
import assert from "node:assert/strict";
import { STATUS_KEY, NO_CHOICES, choicesOf, takeSettings, choose, savedWith, withPending, unsent, FOLDERS_KEY, NO_FOLDERS, foldersOf, takeFolders, withoutFolder, withFolder, addedFolder, forgotFolder } from "./status-settings.js";
import { statusItems, keepReading } from "./status-read.js";
import { STATUS_ITEMS } from "../domain/status-items.js";

const FILE = "/home/app/workbench/settings.json";
const before = { choices: { cpu: false }, reason: null };

// No file: every item at its default, whatever was taken before.
assert.deepEqual(takeSettings({ state: "missing", file: FILE }, before), NO_CHOICES);

// The file's choices: only the table's ids given true or false count.
assert.deepEqual(
  takeSettings({ state: "ok", file: FILE, value: { other: 1, [STATUS_KEY]: { disk: false, pr: true, nope: false, cpu: "no" } } }, null),
  { choices: { disk: false, pr: true }, reason: null },
);
// A settings file without the key: nothing chosen.
assert.deepEqual(takeSettings({ state: "ok", file: FILE, value: { other: 1 } }, before), NO_CHOICES);

// A file that isn't one JSON object, or a key that isn't an object: defaults, and the reason
// naming the file, and the key for a key.
const broken = { choices: null, reason: { key: "status.settings.broken", args: { file: FILE } } };
assert.deepEqual(takeSettings({ state: "broken", file: FILE }, before), broken);
for (const value of [[false], null, "off", 1]) {
  assert.deepEqual(takeSettings({ state: "ok", file: FILE, value: { [STATUS_KEY]: value } }, before),
    { choices: null, reason: { key: "status.settings.keyBroken", args: { file: FILE, key: STATUS_KEY } } }, String(value));
}

// A read that failed keeps what was taken before; with nothing before, the defaults.
assert.equal(takeSettings({ state: "error", file: FILE, err: "EACCES" }, before), before);
assert.deepEqual(takeSettings({ state: "error", file: FILE, err: "EACCES" }, null), NO_CHOICES);

// Any other outcome is refused.
assert.throws(() => takeSettings({ state: "gone", file: FILE }, before), TypeError);
assert.throws(() => takeSettings(null, before), TypeError);

// choose: one item turned on or off, the rest kept; a junk value starts from nothing.
assert.deepEqual(choose({ cpu: false }, "disk", false), { cpu: false, disk: false });
assert.deepEqual(choose({ cpu: false }, "cpu", true), { cpu: true });
assert.deepEqual(choose("junk", "model", false), { model: false });
assert.throws(() => choose(null, "nope", false), TypeError);
assert.throws(() => choose(null, "cpu", "off"), TypeError);
assert.equal(choicesOf(null), null);

// savedWith: the presses over what the file holds; nothing held is a start; a value that isn't
// choices is left as it is (null).
assert.deepEqual(savedWith({ pr: true, cpu: true }, { cpu: false }), { pr: true, cpu: false });
assert.deepEqual(savedWith(undefined, { cpu: false }), { cpu: false });
for (const value of [[false], null, "off"]) assert.equal(savedWith(value, { cpu: false }), null, String(value));

// withPending: what shows, the presses over the choices; with none, the choices as they are.
assert.deepEqual(withPending({ cpu: false, disk: false }, { disk: true }), { cpu: false, disk: true });
assert.deepEqual(withPending(null, { disk: false }), { disk: false });
assert.equal(withPending(null, {}), null);
assert.equal(before.choices, withPending(before.choices, {}));

// unsent: a save leaves the items pressed again to another choice since it was sent.
assert.deepEqual(unsent({ cpu: true, disk: false }, { cpu: false, disk: false }), { cpu: true });
assert.deepEqual(unsent({ cpu: false }, { cpu: false }), {});

// The choices reach the items: an item turned off is none even with a fresh value read.
const GiB = 2 ** 30;
const kept = keepReading(null, {
  at: 1000,
  cpu: { ok: true, value: { used: 0.2 } },
  memory: { ok: true, value: { used: 8 * GiB, total: 16 * GiB } },
  pressure: { ok: true, value: { level: "normal", swapUsed: 0, swapTotal: GiB } },
  disk: { ok: true, value: { used: 0.5, free: 100 * GiB, total: 200 * GiB } },
});
const port = (choices) => ({ settings: () => choices, snapshot: () => ({ platform: "macos", visible: true }), now: () => 2000 });
const states = (choices) => Object.fromEntries(statusItems(kept, port(choices)).map((item) => [item.id, item.state]));
assert.equal(states(null).cpu, "shown");
const off = takeSettings({ state: "ok", file: FILE, value: { [STATUS_KEY]: choose(null, "cpu", false) } }, null);
assert.deepEqual(states(off.choices), { ...states(null), cpu: "none" });
assert.equal(STATUS_ITEMS.length, 14);

// The account folders added and removed, under their own key of the same file. Only absolute
// paths count, each once; a value that isn't one is left out and counted.
assert.equal(FOLDERS_KEY, "accountFolders");
assert.notEqual(FOLDERS_KEY, STATUS_KEY);
assert.deepEqual(foldersOf({ add: ["/Users/me/work-claude", "/Users/me/work-claude"], remove: ["/Users/me/.claude-old"] }),
  { folders: { add: ["/Users/me/work-claude"], remove: ["/Users/me/.claude-old"] }, dropped: 0 });
assert.deepEqual(foldersOf({ add: ["relative/x", 3, "/Users/me/a\nb", "/Users/me/ok"], remove: "/Users/me/.codex" }),
  { folders: { add: ["/Users/me/ok"], remove: [] }, dropped: 4 });
assert.deepEqual(foldersOf({}), { folders: { add: [], remove: [] }, dropped: 0 });
assert.equal(foldersOf(["/Users/me/x"]), null);
assert.equal(foldersOf(null), null);

// The four outcomes of a read, as for the items' choices; the items' key doesn't touch them.
{
  const kept = { folders: { add: [], remove: ["/Users/me/.claude"] }, reason: null };
  const ok = (value) => takeFolders({ state: "ok", file: FILE, value }, kept);
  assert.deepEqual(takeFolders({ state: "missing", file: FILE }, kept), NO_FOLDERS);
  assert.deepEqual(takeFolders({ state: "broken", file: FILE }, kept), NO_FOLDERS);
  assert.equal(takeFolders({ state: "error", file: FILE, err: "EACCES" }, kept), kept);
  assert.deepEqual(takeFolders({ state: "error", file: FILE, err: "EACCES" }, null), NO_FOLDERS);
  assert.deepEqual(ok({ [STATUS_KEY]: { cpu: false } }), NO_FOLDERS);
  assert.deepEqual(ok({ [FOLDERS_KEY]: { remove: ["/Users/me/.claude"] } }), { folders: { add: [], remove: ["/Users/me/.claude"] }, reason: null });
  assert.deepEqual(ok({ [FOLDERS_KEY]: { add: ["~/x", "/Users/me/y"] } }),
    { folders: { add: ["/Users/me/y"], remove: [] }, reason: { key: "status.folders.dropped", args: { file: FILE, count: 1 } } });
  assert.deepEqual(ok({ [FOLDERS_KEY]: "/Users/me/y" }), { folders: null, reason: { key: "status.folders.notObject", args: { file: FILE } } });
  assert.throws(() => takeFolders({ state: "gone", file: FILE }, kept), TypeError);
  // A broken items' key leaves the folders alone, and the other way round.
  assert.deepEqual(ok({ [STATUS_KEY]: [false], [FOLDERS_KEY]: { add: ["/Users/me/y"] } }).folders, { add: ["/Users/me/y"], remove: [] });
  assert.deepEqual(takeSettings({ state: "ok", file: FILE, value: { [STATUS_KEY]: { cpu: false }, [FOLDERS_KEY]: 7 } }, null), { choices: { cpu: false }, reason: null });
}

// Removing a folder, putting it back (by its path or its real path), adding one, forgetting one;
// nothing left to keep: undefined, so the key leaves the file.
{
  const row = { path: "/Users/me/.claude-link", real: "/Users/me/.claude" };
  const off = withoutFolder(null, row);
  assert.deepEqual(off, { add: [], remove: ["/Users/me/.claude-link"] });
  assert.deepEqual(withoutFolder(off, row), off);
  assert.equal(withFolder(off, row), undefined);
  assert.equal(withFolder({ add: [], remove: ["/Users/me/.claude"] }, row), undefined, "removed by its real path");
  assert.deepEqual(withFolder({ add: ["/Users/me/w"], remove: ["/Users/me/.claude", "/Users/me/.codex"] }, row), { add: ["/Users/me/w"], remove: ["/Users/me/.codex"] });
  assert.equal(withFolder({ add: [], remove: ["/Users/me/.claude-alias"] }, { ...row, removedBy: ["/Users/me/.claude-alias"] }), undefined, "removed by another path to it");
  assert.deepEqual(addedFolder(null, "/Users/me/w"), { add: ["/Users/me/w"], remove: [] });
  assert.deepEqual(addedFolder({ add: ["/Users/me/w"], remove: ["/Users/me/w"] }, "/Users/me/w"), { add: ["/Users/me/w"], remove: [] });
  assert.equal(forgotFolder({ add: ["/Users/me/w"], remove: ["/Users/me/w"] }, "/Users/me/w"), undefined);
  assert.throws(() => addedFolder(null, "relative"), TypeError);
}

console.log("ok");
