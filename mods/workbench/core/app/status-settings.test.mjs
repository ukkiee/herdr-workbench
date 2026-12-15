// bun status-settings.test.mjs: the four outcomes of reading the settings file and what each
// leaves the Status bar going by, choosing an item, and the choices reaching the items' states.
import assert from "node:assert/strict";
import { STATUS_KEY, NO_CHOICES, choicesOf, takeSettings, choose, savedWith, withPending, unsent } from "./status-settings.js";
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

console.log("ok");
