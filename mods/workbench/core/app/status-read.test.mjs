// bun status-read.test.mjs: which Status items show and in what state (shown, none, failed,
// stale), when the Status bar reads, and what a read keeps. Readings are given as the System
// read returns them (status-system.js); the clock, the window and the settings are stand-ins.
import assert from "node:assert/strict";
import { statusItems, keepReading, readStatus, dueRead, STALE_MS, FAST_MS, SLOW_MS, STUCK_MS, SERIES } from "./status-read.js";
import { STATUS_ITEMS } from "../domain/status-items.js";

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
  const port = portAt(4000, { exec: async () => { calls++; return { code: 0, stdout: "", stderr: "" }; } });
  const kept = await readStatus(port, keepReading(null, reading(1000)));
  assert.equal(calls, 1);
  const items = byId(statusItems(kept, port));
  // Nothing answered for any command: each item fails and keeps the value read before.
  assert.equal(items.cpu.state, "failed");
  assert.equal(items.cpu.msg.key, "status.noAnswer");
  assert.deepEqual(items.cpu.last, { used: 0.55 });
}

console.log("ok");

// Each good read adds its CPU share and memory share to a short history, oldest first, for the
// System popup's charts: two minutes of reads while the window is in front. A failed reading
// adds nothing to its own history; only the last SERIES stay.
{
  assert.equal(SERIES * FAST_MS, 120000);
  assert.deepEqual(keepReading(null, null).series, { cpu: [], memory: [] });
  let kept = keepReading(null, reading(1000));
  kept = keepReading(kept, reading(6000, { cpu: ok({ used: 0.2 }), memory: failed("vm_stat") }));
  assert.deepEqual(kept.series, { cpu: [0.55, 0.2], memory: [40 / 48] });
  for (let i = 0; i < SERIES + 5; i++) kept = keepReading(kept, reading(10000 + i * 5000, { cpu: ok({ used: i / 100 }) }));
  assert.equal(kept.series.cpu.length, SERIES);
  assert.equal(kept.series.cpu[0], 5 / 100);
  assert.equal(kept.series.cpu.at(-1), (SERIES + 4) / 100);
}
