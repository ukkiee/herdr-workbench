// bun status-face.test.mjs: what the Status bar draws for an item's state: its icon, its value,
// how many meter cells are lit, whether it is dim, and its tooltip (no app).
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { faceOf, STATUS_ICONS, SETTINGS_ICON, CELLS } from "./status-face.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en"), ko = translator("ko");
const GiB = 2 ** 30;
const item = (id, state, rest) => ({ id, section: "system", state, ...rest });

// A hidden item draws nothing.
assert.equal(faceOf(item("cpu", "none"), en), null);

// Shown: the value as the chosen design writes it, the meter's lit cells out of six, the tooltip.
{
  assert.equal(CELLS, 6);
  assert.deepEqual(faceOf(item("cpu", "shown", { value: { used: 0.55 } }), en),
    { id: "cpu", icon: STATUS_ICONS.cpu, text: "55%", cells: 3, tone: null, dim: false, tip: "CPU 55% in use" });
  const memory = faceOf(item("memory", "shown", { value: { used: 40.8 * GiB, total: 48 * GiB } }), en);
  assert.deepEqual([memory.text, memory.cells, memory.tip], ["40.8G", 5, "Memory 40.8 of 48 GB in use"]);
  const pressure = faceOf(item("pressure", "shown", { value: { level: "normal", swapUsed: 14.8 * GiB, swapTotal: 16 * GiB } }), ko);
  assert.deepEqual([pressure.text, pressure.cells, pressure.tone, pressure.tip], ["14.8G", 6, null, "메모리 압력 보통 · 스왑 16 GB 중 14.8 GB 사용 중"]);
  const disk = faceOf(item("disk", "shown", { value: { used: 0.7603, free: 222 * GiB, total: 926 * GiB } }), en);
  assert.deepEqual([disk.text, disk.cells, disk.tip], ["76%", 5, "Disk 76% in use · 222 GB free"]);
  // No swap at all lights no cell.
  assert.equal(faceOf(item("pressure", "shown", { value: { level: "normal", swapUsed: 0, swapTotal: 0 } }), en).cells, 0);
}

// Warning colors: CPU from 85%, disk over 90%, memory pressure at warning and critical.
{
  assert.equal(faceOf(item("cpu", "shown", { value: { used: 0.84 } }), en).tone, null);
  assert.equal(faceOf(item("cpu", "shown", { value: { used: 0.85 } }), en).tone, "warn");
  assert.equal(faceOf(item("disk", "shown", { value: { used: 0.91, free: 1, total: 2 } }), en).tone, "warn");
  const level = (l) => faceOf(item("pressure", "shown", { value: { level: l, swapUsed: GiB, swapTotal: 2 * GiB } }), en);
  assert.deepEqual([level("warning").tone, level("critical").tone], ["warn", "bad"]);
  assert.equal(level("critical").tip, "Memory pressure critical · swap 1 of 2 GB in use");
}

// Stale: the value, dim, the tooltip saying how long ago it was read.
{
  const stale = faceOf(item("cpu", "stale", { value: { used: 0.2 }, age: 95000 }), en);
  assert.deepEqual([stale.text, stale.dim, stale.tip], ["20%", true, "CPU 20% in use · Read 95 seconds ago"]);
  assert.equal(faceOf(item("cpu", "stale", { value: { used: 0.2 }, age: 5 * 60000 + 2000 }), ko).tip, "CPU 20% 사용 중 · 5분 전에 읽은 값");
}

// Failed: the value read before, dim, the reason as the tooltip; without one a dash and no meter.
{
  const msg = { key: "status.failed", args: { command: "df", code: 1, detail: "df: /no/such/volume: No such file or directory" } };
  const kept = faceOf(item("disk", "failed", { msg, last: { used: 0.5, free: GiB, total: 2 * GiB } }), en);
  assert.deepEqual([kept.text, kept.cells, kept.dim, kept.tip], ["50%", 3, true, "df failed (exit 1): df: /no/such/volume: No such file or directory"]);
  const bare = faceOf(item("cpu", "failed", { msg: { key: "status.noAnswer", args: { command: "iostat" } }, last: null }), ko);
  assert.deepEqual([bare.text, bare.cells, bare.dim, bare.tip], ["—", null, true, "iostat의 답이 없습니다"]);
}

// The icons: Phosphor regular files under icons/phosphor/, each drawn by an item or the settings
// button, every file there in use, with the source's license and where they came from beside them.
{
  const here = dirname(fileURLToPath(import.meta.url));
  const home = join(here, "../../../../..");
  const folder = join(home, "mods/workbench/icons/phosphor");
  assert.deepEqual(Object.keys(STATUS_ICONS).sort(), ["cpu", "disk", "memory", "pressure"]);
  const drawn = [...Object.values(STATUS_ICONS), SETTINGS_ICON];
  for (const path of drawn) assert.ok(existsSync(join(home, path)), path);
  const files = readdirSync(join(folder, "regular")).map((name) => `mods/workbench/icons/phosphor/regular/${name}`).sort();
  assert.deepEqual(files, drawn.sort());
  assert.match(readFileSync(join(folder, "LICENSE"), "utf8"), /^MIT License\s+Copyright \(c\) 2023 Phosphor Icons/);
  assert.match(readFileSync(join(folder, "NOTICE.md"), "utf8"), /@phosphor-icons\/core.*2\.1\.1/);
}

console.log("ok");
