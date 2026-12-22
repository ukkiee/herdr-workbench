// What the System popup shows in each of its rows, from the Status items' states
// (status-read.js statusItems) and the read history (keepReading's series): a row per System
// item that the Status bar would draw, in the table's order. Pure: no `herdr`, tested by
// system-rows.test.mjs.
//
// The warning colors and whether a row is dim come from the Status bar's own face of the item
// (status-face.js faceOf), so the bar and the popup never disagree.

import { faceOf, gb, percent, ageWords } from "./status-face.js";

// The popup's width and its header's height, px.
export const POPUP_W = 620, HEAD_H = 36;
// A row's height, px: one with a chart, and one with a line and a bar in the chart's place.
const CHART_ROW_H = 82, LINE_ROW_H = 65;

const GiB = 2 ** 30;
const LEVEL_WORDS = { normal: "status.normal", warning: "status.warning", critical: "status.critical" };

const clamp = (share) => Math.max(0, Math.min(1, Number.isFinite(share) ? share : 0));
const whole = (bytes) => Math.round(bytes / GiB);

// Per item: its title, its row's height, and from a value what the row says (rowOf). The bar in the
// pressure's row measures the swap, not the level, so it keeps the plain color when the level warns.
const ROWS = {
  cpu: { title: "status.popup.cpu", height: CHART_ROW_H, says: (v) => ({ big: `${percent(v.used)}%`, share: v.used }) },
  memory: { title: "status.popup.memory", height: CHART_ROW_H, says: (v) => ({ big: `${(v.used / GiB).toFixed(1)} GB`, rest: `/ ${gb(v.total)} GB`, share: v.used / v.total }) },
  pressure: {
    title: "status.popup.pressure", height: LINE_ROW_H,
    says: (v, t) => ({
      big: t(LEVEL_WORDS[v.level]),
      line: { label: t("status.popup.swap"), value: `${gb(v.swapUsed)} GB`, rest: `/ ${gb(v.swapTotal)} GB`, share: v.swapTotal > 0 ? v.swapUsed / v.swapTotal : 0, tone: null },
    }),
  },
  disk: {
    title: "status.popup.disk", height: LINE_ROW_H,
    says: (v, t, tone) => ({
      big: `${percent(v.used)}%`,
      line: { label: t("status.popup.free", { free: whole(v.free) }), value: null, rest: t("status.popup.total", { total: whole(v.total) }), share: v.used, tone },
    }),
  },
};

// rowOf(item, series, t) → { id, title, height, big, rest, share, line, chart, tone, dim, note,
// failed }, or null for an item with no row. big, rest: the value large and the small words after
// it, or null. share: the bar's under the value, 0..1, or null for none. line: { label, value,
// rest, share, tone }, a line and its bar beside the value, or null. chart: the item's history as
// shares 0..1, oldest first, or null (only CPU and memory have one). note: why the row is dim (the
// failed read's reason, or how long ago a stale value was read), failed telling the two apart.
function rowOf(item, series, t) {
  const kind = ROWS[item.id], face = kind ? faceOf(item, t) : null;
  if (!face) return null;
  const failed = item.state === "failed";
  const base = {
    id: item.id, title: t(kind.title), height: kind.height, rest: null, share: null, line: null, chart: null, tone: face.tone, dim: face.dim,
    note: failed ? t(item.msg.key, item.msg.args) : item.state === "stale" ? ageWords(item.age, t) : null, failed,
  };
  const value = failed ? item.last : item.value;
  if (!value) return { ...base, big: "—" };
  const row = { ...base, ...kind.says(value, t, face.tone), chart: series?.[item.id]?.map(clamp) ?? null };
  if (row.share !== null) row.share = clamp(row.share);
  if (row.line) row.line.share = clamp(row.line.share);
  return row;
}

// memoryTotal(kept) → the Mac's memory in bytes the last good System read found (keepReading's
// kept), or null. Kept whether the Memory item shows or not: the header names it either way.
export const memoryTotal = (kept) => kept?.last?.memory?.value?.total ?? null;

// systemRows(items, series, t, total) → { head: { title, detail }, rows }. items: statusItems'.
// series: keepReading's. total: memoryTotal's. head.detail: the Mac's memory, once read.
export function systemRows(items, series, t, total = null) {
  const rows = items.map((item) => rowOf(item, series, t)).filter(Boolean);
  return { head: { title: t("status.popup.title"), detail: Number.isFinite(total) ? `${gb(total)} GB` : null }, rows };
}

// systemPopupSize(ids) → { width, height }, px: the popup with a row for each System item of ids
// (another Section's are left out), so an item turned off leaves no empty room.
export const systemPopupSize = (ids) => ({ width: POPUP_W, height: ids.reduce((sum, id) => sum + (ROWS[id]?.height ?? 0), HEAD_H) });
