// bun system-cells.test.mjs: what each cell of the System popup shows for its item's state: its
// title, its value in large type, its detail line, its meter, its chart, whether it is dim and
// why (no app).
import assert from "node:assert/strict";
import { systemCells, POPUP_CELLS } from "./system-cells.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en"), ko = translator("ko");
const GiB = 2 ** 30;
const item = (id, state, rest) => ({ id, section: "system", state, ...rest });
const SHOWN = [
  item("model", "none"),
  item("cpu", "shown", { value: { used: 0.91 } }),
  item("memory", "shown", { value: { used: 41.4 * GiB, total: 48 * GiB } }),
  item("pressure", "shown", { value: { level: "warning", swapUsed: 14.8 * GiB, swapTotal: 16 * GiB } }),
  item("disk", "shown", { value: { used: 0.7603, free: 222 * GiB, total: 926 * GiB } }),
];
const SERIES = { cpu: [0.2, 0.5, 1.4, -1], memory: [0.8] };
const byId = (popup) => Object.fromEntries(popup.cells.map((cell) => [cell.id, cell]));

// Every System item read: one cell each, in the table's order, none for another Section's item.
// The header names the Mac with its memory.
{
  const popup = systemCells(SHOWN, SERIES, en, 48 * GiB);
  assert.equal(POPUP_CELLS, 20);
  assert.deepEqual(popup.head, { title: "This Mac", detail: "48 GB" });
  assert.deepEqual(popup.cells.map((cell) => cell.id), ["cpu", "memory", "pressure", "disk"]);
  const cells = byId(popup);
  assert.deepEqual(cells.cpu, { id: "cpu", title: "CPU", big: "91%", detail: null, lit: 18, tone: "warn", chart: [0.2, 0.5, 1, 0], dim: false, note: null });
  assert.deepEqual([cells.memory.title, cells.memory.big, cells.memory.detail, cells.memory.lit, cells.memory.chart], ["Memory", "41.4 GB", "of 48 GB", 17, [0.8]]);
  assert.deepEqual([cells.pressure.title, cells.pressure.big, cells.pressure.detail, cells.pressure.lit, cells.pressure.tone, cells.pressure.chart],
    ["Memory pressure", "warning", "Swap 14.8 of 16 GB", 19, "warn", null]);
  assert.deepEqual([cells.disk.big, cells.disk.detail, cells.disk.lit, cells.disk.tone], ["76%", "222 GB free of 926 GB", 15, null]);
}

// In Korean.
{
  const cells = byId(systemCells(SHOWN, SERIES, ko));
  assert.deepEqual([cells.memory.title, cells.memory.detail], ["메모리", "48 GB 중"]);
  assert.deepEqual([cells.pressure.title, cells.pressure.big, cells.pressure.detail], ["메모리 압력", "경고", "스왑 16 GB 중 14.8 GB"]);
  assert.deepEqual([cells.disk.title, cells.disk.detail], ["디스크", "926 GB 중 222 GB 남음"]);
  assert.equal(systemCells(SHOWN, SERIES, ko).head.title, "이 Mac");
}

// A hidden item has no cell. A failed read with nothing before: a dash, no meter or chart, dim,
// the reason as its note. A failed read after a good one keeps that value, dim, with the reason.
// A stale value is dim with its age. The header leaves out the memory it hasn't read.
{
  const msg = { key: "status.failed", args: { command: "df", code: 1, detail: "df: broke" } };
  const popup = systemCells([
    item("cpu", "none"),
    item("memory", "failed", { msg: { key: "status.noAnswer", args: { command: "vm_stat" } }, last: null }),
    item("pressure", "stale", { value: { level: "normal", swapUsed: 0, swapTotal: 0 }, age: 70000 }),
    item("disk", "failed", { msg, last: { used: 0.5, free: 400 * GiB, total: 800 * GiB } }),
  ], SERIES, en);
  assert.deepEqual(popup.head, { title: "This Mac", detail: null });
  const cells = byId(popup);
  assert.equal(cells.cpu, undefined);
  assert.deepEqual(cells.memory, { id: "memory", title: "Memory", big: "—", detail: null, lit: null, tone: null, chart: null, dim: true, note: "vm_stat gave no answer" });
  assert.deepEqual([cells.pressure.big, cells.pressure.lit, cells.pressure.dim, cells.pressure.note], ["normal", 0, true, "Read 70 seconds ago"]);
  assert.deepEqual([cells.disk.big, cells.disk.dim, cells.disk.note], ["50%", true, "df failed (exit 1): df: broke"]);
}

// The Memory item hidden: no memory cell, the header still names the memory read.
{
  const popup = systemCells(SHOWN.map((one) => (one.id === "memory" ? item("memory", "none") : one)), SERIES, en, 48 * GiB);
  assert.deepEqual(popup.head, { title: "This Mac", detail: "48 GB" });
  assert.equal(byId(popup).memory, undefined);
}

// Nothing read: no cells.
assert.deepEqual(systemCells([item("cpu", "none")], { cpu: [], memory: [] }, en).cells, []);

console.log("ok");
