// bun system-rows.test.mjs: what each row of the System popup shows for its item's state: its
// title, its value in large type, the bar of what it measures, its line, its chart, whether it is
// dim and why; and the popup's height by its rows (no app).
import assert from "node:assert/strict";
import { systemRows, systemPopupSize } from "./system-rows.js";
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
const NOW = 100000;
const read = (share, ago) => ({ share, at: NOW - ago });
const SERIES = { cpu: [read(0.2, 95000), read(0.5, 35000), read(1.4, 5000), read(-1, 0)], memory: [read(0.8, 0)] };
const bar = (share, back, on = false) => ({ share, back, on });
const byId = (popup) => Object.fromEntries(popup.rows.map((row) => [row.id, row]));

// Every System item read: one row each, in the table's order, none for another Section's item.
// The header names the Mac with its memory. Shares are kept within 0 and 1.
{
  const popup = systemRows(SHOWN, SERIES, en, 48 * GiB);
  assert.deepEqual(popup.head, { title: "This Mac", detail: "48 GB", read: null });
  assert.deepEqual(popup.rows.map((row) => row.id), ["cpu", "memory", "pressure", "disk"]);
  const { cpu, memory, pressure, disk } = byId(popup);
  assert.deepEqual(cpu, { id: "cpu", title: "CPU", height: 82, big: "91%", rest: null, share: 0.91, line: null, chart: [bar(0.2, 3), bar(0.5, 2), bar(1, 1), bar(0, 0)], tone: "warn", dim: false, note: null, failed: false });
  assert.deepEqual([memory.title, memory.big, memory.rest, memory.share, memory.chart, memory.line], ["Memory", "41.4 GB", "/ 48 GB", 41.4 / 48, [bar(0.8, 0)], null]);
  assert.deepEqual([pressure.title, pressure.big, pressure.tone, pressure.chart], ["Memory pressure", "warning", "warn", null]);
  assert.deepEqual([disk.title, disk.big, disk.tone, disk.chart], ["Disk", "76%", null, null]);
  assert.deepEqual(disk.line, { label: "704 GB used", value: "222 GB free", rest: null, share: 0.7603, tone: null });
}

// The pressure level has no bar of its own: the row's bar is the swap's, under the swap's line, and
// doesn't take the level's color. The disk's bar measures the value beside it and does.
{
  const { pressure, disk } = byId(systemRows([
    item("pressure", "shown", { value: { level: "critical", swapUsed: 14.8 * GiB, swapTotal: 16 * GiB } }),
    item("disk", "shown", { value: { used: 0.95, free: 46 * GiB, total: 926 * GiB } }),
  ], SERIES, en));
  assert.deepEqual([pressure.tone, pressure.share, pressure.line], ["bad", null, { label: "Swap used", value: "14.8 GB", rest: "/ 16 GB", share: 14.8 / 16, tone: null }]);
  assert.deepEqual([disk.tone, disk.share, disk.line.share, disk.line.tone], ["warn", null, 0.95, "warn"]);
}

// In Korean.
{
  const { memory, pressure, disk } = byId(systemRows(SHOWN, SERIES, ko));
  assert.deepEqual([memory.title, memory.rest], ["메모리", "/ 48 GB"]);
  assert.deepEqual([pressure.title, pressure.big, pressure.line.label], ["메모리 압력", "경고", "스왑 사용량"]);
  assert.deepEqual([disk.title, disk.line.label, disk.line.value], ["디스크", "704 GB 사용", "222 GB 남음"]);
  assert.equal(systemRows(SHOWN, SERIES, ko).head.title, "이 Mac");
}

// A hidden item has no row. A failed read with nothing before: a dash, no bar, line or chart, dim,
// the reason as its note. A failed read after a good one keeps that value, dim, with the reason.
// A stale value is dim with its age, told apart from a failure. No swap: an empty bar. The header
// leaves out the memory it hasn't read.
{
  const msg = { key: "status.failed", args: { command: "df", code: 1, detail: "df: broke" } };
  const popup = systemRows([
    item("cpu", "none"),
    item("memory", "failed", { msg: { key: "status.noAnswer", args: { command: "vm_stat" } }, last: null }),
    item("pressure", "stale", { value: { level: "normal", swapUsed: 0, swapTotal: 0 }, age: 70000 }),
    item("disk", "failed", { msg, last: { used: 0.5, free: 400 * GiB, total: 800 * GiB } }),
  ], SERIES, en);
  assert.deepEqual(popup.head, { title: "This Mac", detail: null, read: null });
  const { cpu, memory, pressure, disk } = byId(popup);
  assert.equal(cpu, undefined);
  assert.deepEqual(memory, { id: "memory", title: "Memory", height: 82, big: "—", rest: null, share: null, line: null, chart: null, tone: null, dim: true, note: "vm_stat gave no answer", failed: true });
  assert.deepEqual([pressure.big, pressure.line.share, pressure.dim, pressure.note, pressure.failed], ["normal", 0, true, "Read 1 minute ago", false]);
  assert.deepEqual([disk.big, disk.line.share, disk.dim, disk.note, disk.failed], ["50%", 0.5, true, "df failed (exit 1): df: broke", true]);
}

// The Memory item hidden: no memory row, the header still names the memory read.
{
  const popup = systemRows(SHOWN.map((one) => (one.id === "memory" ? item("memory", "none") : one)), SERIES, en, 48 * GiB);
  assert.deepEqual(popup.head, { title: "This Mac", detail: "48 GB", read: null });
  assert.equal(byId(popup).memory, undefined);
}

// The bar the pointer is on, counted from the newest: lit in its own chart alone, and read out in
// the header with its item, its share and how long ago it was read. The same spot reads the next
// bar once a read is added. A spot with no bar, or on an item with no row, reads nothing.
{
  const at = (id, back, t = en, series = SERIES, items = SHOWN) => systemRows(items, series, t, 48 * GiB, { id, back, now: NOW });
  const lit = (popup) => popup.rows.map((row) => row.chart?.filter((one) => one.on).map((one) => one.back) ?? null);
  assert.deepEqual([at("cpu", 2).head.read, lit(at("cpu", 2))], ["CPU 50% · 35 seconds ago", [[2], [], null, null]]);
  assert.equal(at("cpu", 3, ko).head.read, "CPU 20% · 1분 전");
  assert.deepEqual([at("memory", 0, ko).head.read, lit(at("memory", 0))], ["메모리 80% · 0초 전", [[], [0], null, null]]);
  assert.equal(at("cpu", 2, en, { ...SERIES, cpu: [...SERIES.cpu, read(0.6, 0)] }).head.read, "CPU 100% · 5 seconds ago");
  assert.deepEqual([at("cpu", 4).head.read, lit(at("cpu", 4))], [null, [[], [], null, null]]);
  assert.equal(at("cpu", 0, en, SERIES, [item("cpu", "none"), SHOWN[2]]).head.read, null);
}

// Nothing read: no rows.
assert.deepEqual(systemRows([item("cpu", "none")], { cpu: [], memory: [] }, en).rows, []);

// The popup is as tall as its header and the rows it opens with; another Section's items add none.
assert.deepEqual(systemPopupSize(["model", "cpu", "memory", "pressure", "disk"]), { width: 620, height: 330 });
assert.deepEqual(systemPopupSize(["branch", "disk"]), { width: 620, height: 36 + 65 });

console.log("ok");
