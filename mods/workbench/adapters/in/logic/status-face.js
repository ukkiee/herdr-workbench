// What the Status bar draws for one item's state (status-read.js statusItems): its icon, its
// value as text, the lit cells of its meter, its warning color, whether it is dim, and its
// tooltip in the copy's language. Pure: no `herdr`, tested by status-face.test.mjs.
//
// The icons are Phosphor's regular set, the package's bytes under icons/phosphor/ (see its
// NOTICE.md). svg() paints them in the text color.

import { ASSETS } from "../../../core/ports/mod-name.js";

const PHOSPHOR = `${ASSETS}icons/phosphor/regular/`;

export const STATUS_ICONS = {
  cpu: `${PHOSPHOR}cpu.svg`,
  memory: `${PHOSPHOR}memory.svg`,
  pressure: `${PHOSPHOR}pulse.svg`,
  disk: `${PHOSPHOR}database.svg`,
};

// The Status bar's settings button at its right end, which opens the Settings popup.
export const SETTINGS_ICON = `${PHOSPHOR}sliders-horizontal.svg`;

// A meter is this many cells, lit for the share it shows.
export const CELLS = 6;

const GiB = 2 ** 30;
const LEVEL_WORDS = { normal: "status.normal", warning: "status.warning", critical: "status.critical" };
const LEVEL_TONES = { warning: "warn", critical: "bad" };
// The theme color each warning tone is drawn in, on the bar and in the System popup.
export const TONE_COLORS = { warn: "ansi3", bad: "ansi1" };

// One decimal, without a trailing ".0": 40.8, 48.
export const gb = (bytes) => {
  const tenths = Math.round((bytes / GiB) * 10);
  return tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(1);
};
export const percent = (share) => Math.round(share * 100);
const cellsOf = (share) => Math.max(0, Math.min(CELLS, Math.round((Number.isFinite(share) ? share : 0) * CELLS)));

// Per item: the text, the share its meter shows, its warning color, and the tooltip.
const FACES = {
  cpu: (v, t) => ({ text: `${percent(v.used)}%`, share: v.used, tone: v.used >= 0.85 ? "warn" : null, tip: t("status.cpu", { percent: percent(v.used) }) }),
  memory: (v, t) => ({ text: `${(v.used / GiB).toFixed(1)}G`, share: v.used / v.total, tone: null, tip: t("status.memory", { used: gb(v.used), total: gb(v.total) }) }),
  pressure: (v, t) => ({
    text: `${(v.swapUsed / GiB).toFixed(1)}G`, share: v.swapTotal > 0 ? v.swapUsed / v.swapTotal : 0, tone: LEVEL_TONES[v.level] ?? null,
    tip: t("status.pressure", { level: t(LEVEL_WORDS[v.level]), used: gb(v.swapUsed), total: gb(v.swapTotal) }),
  }),
  disk: (v, t) => ({ text: `${percent(v.used)}%`, share: v.used, tone: v.used > 0.9 ? "warn" : null, tip: t("status.disk", { percent: percent(v.used), free: Math.round(v.free / GiB) }) }),
};

// How long ago a stale value was read: seconds under two minutes, else whole minutes.
export function ageWords(ms, t) {
  const seconds = Math.floor(ms / 1000);
  return seconds < 120 ? t("status.seconds", { n: seconds }) : t("status.minutes", { n: Math.floor(seconds / 60) });
}

// faceOf(item, t) → { id, icon, text, cells, tone, dim, tip }, or null for a hidden item.
// cells: null when there is no value to measure. tone: null | "warn" | "bad".
export function faceOf(item, t) {
  const face = FACES[item.id];
  if (item.state === "none" || !face) return null;
  const base = { id: item.id, icon: STATUS_ICONS[item.id] };
  const value = item.state === "failed" ? item.last : item.value;
  if (!value) return { ...base, text: "—", cells: null, tone: null, dim: true, tip: t(item.msg.key, item.msg.args) };
  const { text, share, tone, tip } = face(value, t);
  const words = item.state === "failed" ? t(item.msg.key, item.msg.args) : item.state === "stale" ? `${tip} · ${ageWords(item.age, t)}` : tip;
  return { ...base, text, cells: cellsOf(share), tone, dim: item.state !== "shown", tip: words };
}
