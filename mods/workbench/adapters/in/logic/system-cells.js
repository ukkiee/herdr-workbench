// What the System popup shows in each of its cells, from the Status items' states
// (status-read.js statusItems) and the read history (keepReading's series): a cell per System
// item that the Status bar would draw, in the table's order. Pure: no `herdr`, tested by
// system-cells.test.mjs.
//
// The warning colors and whether a cell is dim come from the Status bar's own face of the item
// (status-face.js faceOf), so the bar and the popup never disagree.

import { faceOf, gb, percent, ageWords } from "./status-face.js";

// The popup's size, px: a grid of two cells a row under a header.
export const SYSTEM_POPUP = { width: 620, height: 330 };

// A cell's meter is this many cells, lit for the share it shows.
export const POPUP_CELLS = 20;

const GiB = 2 ** 30;
const LEVEL_WORDS = { normal: "status.normal", warning: "status.warning", critical: "status.critical" };
const TITLES = { cpu: "status.popup.cpu", memory: "status.popup.memory", pressure: "status.popup.pressure", disk: "status.popup.disk" };

const clamp = (share) => Math.max(0, Math.min(1, Number.isFinite(share) ? share : 0));
const litOf = (share) => Math.round(clamp(share) * POPUP_CELLS);

// Per item, from a value: the large text, the detail line under it, and the meter's share.
const CELLS = {
  cpu: (v) => ({ big: `${percent(v.used)}%`, detail: null, share: v.used }),
  memory: (v, t) => ({ big: `${(v.used / GiB).toFixed(1)} GB`, detail: t("status.popup.of", { total: gb(v.total) }), share: v.used / v.total }),
  pressure: (v, t) => ({
    big: t(LEVEL_WORDS[v.level]), detail: t("status.popup.swap", { used: gb(v.swapUsed), total: gb(v.swapTotal) }),
    share: v.swapTotal > 0 ? v.swapUsed / v.swapTotal : 0,
  }),
  disk: (v, t) => ({ big: `${percent(v.used)}%`, detail: t("status.popup.free", { free: Math.round(v.free / GiB), total: Math.round(v.total / GiB) }), share: v.used }),
};

// cellOf(item, series, t) → { id, title, big, detail, lit, tone, chart, dim, note }, or null for
// an item with no cell. lit: the meter's lit cells of POPUP_CELLS, null with no value. chart:
// the item's history as shares 0..1, oldest first, or null (only CPU and memory have one).
// note: why the cell is dim (the failed read's reason, or how long ago a stale value was read).
function cellOf(item, series, t) {
  const make = CELLS[item.id], face = make ? faceOf(item, t) : null;
  if (!face) return null;
  const base = { id: item.id, title: t(TITLES[item.id]) };
  const note = item.state === "failed" ? t(item.msg.key, item.msg.args) : item.state === "stale" ? ageWords(item.age, t) : null;
  const value = item.state === "failed" ? item.last : item.value;
  if (!value) return { ...base, big: "—", detail: null, lit: null, tone: null, chart: null, dim: true, note };
  const { big, detail, share } = make(value, t);
  const chart = series?.[item.id] ? series[item.id].map(clamp) : null;
  return { ...base, big, detail, lit: litOf(share), tone: face.tone, chart, dim: face.dim, note };
}

// memoryTotal(kept) → the Mac's memory in bytes the last good System read found (keepReading's
// kept), or null. Kept whether the Memory item shows or not: the header names it either way.
export const memoryTotal = (kept) => kept?.last?.memory?.value?.total ?? null;

// systemCells(items, series, t, total) → { head: { title, detail }, cells }. items: statusItems'.
// series: keepReading's. total: memoryTotal's. head.detail: the Mac's memory, once read.
export function systemCells(items, series, t, total = null) {
  const cells = items.map((item) => cellOf(item, series, t)).filter(Boolean);
  return { head: { title: t("status.popup.title"), detail: Number.isFinite(total) ? `${gb(total)} GB` : null }, cells };
}
