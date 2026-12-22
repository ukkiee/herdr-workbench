// What the System popup shows in each of its rows, from the Status items' states
// (status-read.js statusItems) and the read history (keepReading's series): a row per System
// item that the Status bar would draw, in the table's order. Pure: no `herdr`, tested by
// system-rows.test.mjs.
//
// The warning colors and whether a row is dim come from the Status bar's own face of the item
// (status-face.js faceOf), so the bar and the popup never disagree.

import { faceOf, gb, percent, ageWords, ageSpan } from "./status-face.js";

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
// The disk's has what is used over its filled end and what is free over its empty one.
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
      line: { label: t("status.popup.used", { used: whole(v.total - v.free) }), value: t("status.popup.free", { free: whole(v.free) }), rest: null, share: v.used, tone },
    }),
  },
};

// rowOf(item, series, t) → { id, title, height, big, rest, share, line, chart, tone, dim, note,
// failed }, or null for an item with no row. big, rest: the value large and the small words after
// it, or null. share: the bar's under the value, 0..1, or null for none. line: { label, value,
// rest, share, tone }, a line and its bar beside the value (its rest null for none), or null.
// chart: the item's history, oldest first, each { share, back, on }: its share 0..1, how many
// readings after it, and whether the pointer is on it; or null (only CPU and memory have one).
// note: why the row is dim (the failed read's reason, or how long ago a stale value was read),
// failed telling the two apart.
function rowOf(item, series, t, pointed) {
  const kind = ROWS[item.id], face = kind ? faceOf(item, t) : null;
  if (!face) return null;
  const failed = item.state === "failed";
  const base = {
    id: item.id, title: t(kind.title), height: kind.height, rest: null, share: null, line: null, chart: null, tone: face.tone, dim: face.dim,
    note: failed ? t(item.msg.key, item.msg.args) : item.state === "stale" ? ageWords(item.age, t) : null, failed,
  };
  const value = failed ? item.last : item.value;
  if (!value) return { ...base, big: "—" };
  const on = pointed?.id === item.id ? pointed.back : null;
  const chart = series?.[item.id]?.map((one, i, all) => ({ share: clamp(one.share), back: all.length - 1 - i, on: all.length - 1 - i === on })) ?? null;
  const row = { ...base, ...kind.says(value, t, face.tone), chart };
  if (row.share !== null) row.share = clamp(row.share);
  if (row.line) row.line.share = clamp(row.line.share);
  return row;
}

// memoryTotal(kept) → the Mac's memory in bytes the last good System read found (keepReading's
// kept), or null. Kept whether the Memory item shows or not: the header names it either way.
export const memoryTotal = (kept) => kept?.last?.memory?.value?.total ?? null;

// The bar the pointer is on in words: its item, its share and how long ago it was read, or null
// for none.
function readOut(rows, series, t, pointed) {
  const row = rows.find((one) => one.id === pointed?.id), bar = row?.chart?.find((one) => one.on);
  if (!bar) return null;
  return t("status.popup.read", { title: row.title, percent: percent(bar.share), age: ageSpan(pointed.now - series[row.id].at(-1 - bar.back).at, t) });
}

// systemRows(items, series, t, total, pointed) → { head: { title, detail, read }, rows }. items:
// statusItems'. series: keepReading's. total: memoryTotal's. pointed: { id, back, now }, the bar
// the pointer is on (an item's id and how many readings came after the bar's) and the time, or
// null. Counted from the newest, as that end of a chart stands still: the pointer stays on one spot
// while the bars move past it. head.detail: the Mac's memory, once read. head.read: readOut's.
export function systemRows(items, series, t, total = null, pointed = null) {
  const rows = items.map((item) => rowOf(item, series, t, pointed)).filter(Boolean);
  return { head: { title: t("status.popup.title"), detail: Number.isFinite(total) ? `${gb(total)} GB` : null, read: readOut(rows, series, t, pointed) }, rows };
}

// systemPopupSize(ids) → { width, height }, px: the popup with a row for each System item of ids
// (another Section's are left out), so an item turned off leaves no empty room.
export const systemPopupSize = (ids) => ({ width: POPUP_W, height: ids.reduce((sum, id) => sum + (ROWS[id]?.height ?? 0), HEAD_H) });
