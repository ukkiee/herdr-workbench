// What the Status bar draws for one item's state (status-read.js statusItems): its icon, its
// value as text, the lit cells of its meter, its warning color, whether it is dim, and its
// tooltip in the copy's language. Pure: no `herdr`, tested by status-face.test.mjs.
//
// The icons are Phosphor's regular set, the package's bytes under icons/phosphor/ (see its
// NOTICE.md). svg() paints them in the text color.

import { ASSETS } from "../../../core/ports/mod-name.js";
import { formatMonthDay } from "../../../core/i18n/i18n.js";

const PHOSPHOR = `${ASSETS}icons/phosphor/regular/`;

export const STATUS_ICONS = {
  branch: `${PHOSPHOR}git-branch.svg`,
  sync: `${PHOSPHOR}arrow-up.svg`, // the commits to push; the ones to pull after BEHIND_ICON
  operation: `${PHOSPHOR}warning.svg`,
  pr: `${PHOSPHOR}git-pull-request.svg`, // open, draft and closed; a merged one draws MERGED_ICON
  model: `${PHOSPHOR}robot.svg`,
  context: `${PHOSPHOR}stack.svg`,
  cache: `${PHOSPHOR}timer.svg`,
  tokens: `${PHOSPHOR}coins.svg`,
  limits: `${PHOSPHOR}gauge.svg`,
  version: `${PHOSPHOR}tag.svg`,
  cpu: `${PHOSPHOR}cpu.svg`,
  memory: `${PHOSPHOR}memory.svg`,
  pressure: `${PHOSPHOR}pulse.svg`,
  disk: `${PHOSPHOR}database.svg`,
};
export const BEHIND_ICON = `${PHOSPHOR}arrow-down.svg`;
export const MERGED_ICON = `${PHOSPHOR}git-merge.svg`;
// The badge after a pull request's number: its checks (status-pr.js ciOf), each icon in a theme color.
export const CI_ICONS = {
  pass: `${PHOSPHOR}check-circle.svg`,
  fail: `${PHOSPHOR}x-circle.svg`,
  pending: `${PHOSPHOR}circle-notch.svg`,
  none: `${PHOSPHOR}circle-dashed.svg`,
};
export const CI_COLORS = { pass: "done", fail: "ansi1", pending: "working", none: "dim" };
export const CI_WORDS = { pass: "status.ciPass", fail: "status.ciFail", pending: "status.ciPending", none: "status.ciNone" };
// A pull request's icon color by its state: draft and closed share the open one's icon.
const PR_COLORS = { open: "done", draft: "dim", merged: "ansi5", closed: "ansi1" };
const PR_WORDS = { open: "status.prOpen", draft: "status.prDraft", merged: "status.prMerged", closed: "status.prClosed" };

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

// A count of tokens in a few characters: 950, 121K, 1.2M, 9.2B, 1.5T. A unit takes over where the
// one under it would need a fourth digit, so a sum fits a narrow column.
const TENTH_UNITS = [[1e5, "M"], [1e8, "B"], [1e11, "T"]];
export function compact(n) {
  if (n < 1000) return String(n);
  if (n < 999500) return `${Math.round(n / 1000)}K`;
  const last = TENTH_UNITS.length - 1;
  const at = TENTH_UNITS.findIndex(([step], i) => i === last || Math.round(n / step) < 10000);
  const [step, unit] = TENTH_UNITS[at];
  const tenths = Math.round(n / step);
  return tenths % 10 === 0 ? `${tenths / 10}${unit}` : `${(tenths / 10).toFixed(1)}${unit}`;
}
// Digits in groups of three: 1,234,567.
export const grouped = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const dollars = (n) => {
  const [whole, cents] = n.toFixed(2).split(".");
  return `$${grouped(Number(whole))}.${cents}`;
};
export const clock = (ms) => {
  const at = new Date(ms);
  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
};
const TTL_MS = { "5m": 5 * 60000, "1h": 60 * 60000 };

// A limit's reset by the local day it falls on: today the time (06:59), tomorrow "tomorrow" and
// the time, any other day the date and time (Dec 19 06:59). Days are counted from local
// midnights, as clock() reads local hours.
const dayStart = (ms, plus = 0) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus).getTime();
};
// daysAhead(at, now) → local days from now's day to at's: 0 today, 1 tomorrow. Rounded, as a day
// across a clock change is 23 or 25 hours long.
export const daysAhead = (at, now) => Math.round((dayStart(at) - dayStart(now)) / 86400000);
// nextDay(now) → the local midnight after now: when every daysAhead counted from now turns.
export const nextDay = (now) => dayStart(now, 1);
const resetWords = (at, now, t) => {
  const n = daysAhead(at, now);
  if (n === 0) return clock(at);
  if (n === 1) return t("status.resetTomorrow", { time: clock(at) });
  return t("status.resetOn", { date: formatMonthDay(at, t.lang), time: clock(at) });
};
// leftPercent(used) → the whole percent of a limit left: 100 less the percent used, kept within
// 0 to 100, as a share read can pass the limit. The Status bar and the Agent popup's Accounts tab
// both show a window by it, so the two screens agree.
export const leftPercent = (used) => 100 - Math.min(100, Math.max(0, percent(used)));
// Limits with this whole percent left or less warn, and with this or less show in the bad color.
const LEFT_WARN = 25, LEFT_BAD = 10;
// limitTone(left) → the warning color (TONE_COLORS) of a limit window with leftPercent left, or null.
export const limitTone = (left) => (left <= LEFT_BAD ? "bad" : left <= LEFT_WARN ? "warn" : null);
// windowTip(one, now, t) → a limit window in words: its share left and its reset, by the day it
// falls on, or that the reset has passed, the share then being the one before it.
// one: { id, used, resetsAt } (claude-limits.js).
export const windowTip = (one, now, t) => (one.resetsAt === null
  ? t("status.limitsWindowOnly", { window: one.id, percent: leftPercent(one.used) })
  : t(one.resetsAt <= now ? "status.limitsWindowReset" : "status.limitsWindow", { window: one.id, percent: leftPercent(one.used), time: resetWords(one.resetsAt, now, t) }));

// The cache item's time left: whole minutes, seconds in the last one.
const left = (ms) => (ms >= 60000 ? `${Math.floor(ms / 60000)}m` : ms > 0 ? `${Math.ceil(ms / 1000)}s` : "0m");
// How long ago, by one rule wherever an age shows: whole seconds under a minute, whole minutes
// under an hour, whole hours under a day, else whole days. Each unit: its milliseconds, its
// letter on the bar, and the message that writes it out.
const AGE_UNITS = [
  [24 * 3600000, "d", "status.ageDays"],
  [3600000, "h", "status.ageHours"],
  [60000, "m", "status.ageMinutes"],
  [1000, "s", "status.ageSeconds"],
];
const elapsed = (ms) => {
  const age = Math.max(0, ms);
  const [size, letter, key] = AGE_UNITS.find(([unit]) => age >= unit) ?? AGE_UNITS[AGE_UNITS.length - 1];
  return { n: Math.floor(age / size), letter, key };
};
// In a few characters: 45s, 3m, 16h, 2d.
export const ago = (ms) => {
  const { n, letter } = elapsed(ms);
  return `${n}${letter}`;
};
// Written out in the copy's language: "16 hours" | "16시간".
export const ageSpan = (ms, t) => {
  const { n, key } = elapsed(ms);
  return t(key, { n });
};

// Per item: the text, the share its meter shows (null: no meter), its warning color, and the
// tooltip; aged: the tooltip already says how old the value is, so a stale one adds no age and a
// failed read keeps it after the reason (the limits list windows the text leaves out). bright: the
// value is drawn as a fresh one however old it is or after a failed read, the tooltip saying both. A Git item may name its icon's
// theme color (iconColor) and draw icon-and-text parts in place of one icon and text (parts);
// the pr item names its icon (icon) and a badge after its text (badge). named: the tooltip holds
// the whole value, which the text may cut, so a failed read keeps it before the reason.
const FACES = {
  branch: (v, t) => ({ text: v.name, share: null, tone: null, named: true, tip: v.detached ? t("status.detached", { hash: v.name }) : t("status.branch", { name: v.name }) }),
  sync: (v, t) => ({
    text: "", share: null, tone: null,
    parts: [...(v.ahead > 0 ? [{ icon: STATUS_ICONS.sync, text: String(v.ahead) }] : []), ...(v.behind > 0 ? [{ icon: BEHIND_ICON, text: String(v.behind) }] : [])],
    tip: [...(v.ahead > 0 ? [t("status.ahead", { n: v.ahead })] : []), ...(v.behind > 0 ? [t("status.behind", { n: v.behind })] : [])].join(" · "),
  }),
  operation: (v, t) => ({ text: t(v.name.key, v.name.args), share: null, tone: null, iconColor: "ansi3", named: true, tip: t(v.name.key, v.name.args) }),
  pr: (v, t) => ({
    text: `#${v.number}`, share: null, tone: null,
    icon: v.state === "merged" ? MERGED_ICON : STATUS_ICONS.pr, iconColor: PR_COLORS[v.state],
    ...(v.ci ? { badge: { icon: CI_ICONS[v.ci], color: CI_COLORS[v.ci] } } : {}),
    tip: `${t("status.pr", { number: v.number, state: t(PR_WORDS[v.state]) })} · ${t(v.ci ? CI_WORDS[v.ci] : "status.ciUnknown")}`,
  }),
  // An agent whose records aren't read (status-agent.js agentValues) has no model: its name alone,
  // bright, as it never goes out of date.
  model: (v, t) => (v.model === null ? { text: v.name, share: null, tone: null, aged: true, bright: true, tip: v.name } : {
    text: v.effort ? `${v.name} · ${v.effort}` : v.name, share: null, tone: null,
    tip: v.effort ? t("status.model", { agent: v.agent, name: v.name, model: v.model, effort: v.effort }) : t("status.modelOnly", { agent: v.agent, name: v.name, model: v.model }),
  }),
  context: (v, t) => ({
    text: compact(v.used), share: v.window ? v.used / v.window : null, tone: v.compactAt && v.used >= 0.9 * v.compactAt ? "warn" : null,
    tip: !v.window ? t("status.contextOnly", { used: grouped(v.used) })
      : v.compactAt ? t("status.context", { used: grouped(v.used), window: compact(v.window), compact: compact(v.compactAt) })
        : t("status.contextWindow", { used: grouped(v.used), window: compact(v.window) }),
  }),
  // A Codex session's cache: { idle, agent }, how long ago its last response came, as Codex
  // records no cache lifetime.
  cache: (v, t) => (v.idle !== undefined ? {
    text: t("status.idleText", { time: ago(v.idle) }), share: null, tone: null,
    tip: t("status.idle", { agent: v.agent, age: ageSpan(v.idle, t) }),
  } : {
    text: left(v.left), share: null, tone: v.left <= 0.2 * (TTL_MS[v.ttl] ?? TTL_MS["5m"]) ? "warn" : null,
    tip: v.left > 0 ? t("status.cache", { ttl: v.ttl, n: Math.max(1, Math.floor(v.left / 60000)) }) : t("status.cacheCold", { ttl: v.ttl }),
  }),
  tokens: (v, t) => {
    const words = v.cost === null ? t(v.noCost ? "status.tokensCounted" : "status.tokensOnly", { tokens: grouped(v.tokens) }) : t("status.tokens", { tokens: grouped(v.tokens), priced: t("status.listPriced", { cost: dollars(v.cost) }), date: v.asOf });
    return {
      text: v.cost === null ? compact(v.tokens) : `${compact(v.tokens)} · ${dollars(v.cost)}`, share: null, tone: null,
      tip: v.since === null ? words : `${words} · ${t("status.since", { time: clock(v.since) })}`,
    };
  },
  // The text and the meter are the share left of the 7-day limit, which every plan has, else of
  // the longest there is (the windows go shortest first): a full meter for none used. Another
  // window joins the text once it warns, so the color, the window with the least left, has its
  // reason on the bar. The tooltip lists them all, the one on the bar first. Claude Code fetches them only every few hours, so a dim item would be dim
  // most of the time: the item stays bright, and a window whose reset has passed says so.
  limits: (v, t) => {
    const least = Math.min(...v.windows.map((one) => leftPercent(one.used)));
    // The clock the values were read by: fetchedAt + age is later when the fetch is stamped ahead
    // of it, as age stops at 0.
    const now = v.readAt;
    const main = v.windows.find((one) => one.id === "7d") ?? v.windows[v.windows.length - 1];
    const rest = v.windows.filter((one) => one !== main);
    const words = (one) => `${one.id} ${leftPercent(one.used)}%`;
    const windows = [main, ...rest].map((one) => windowTip(one, now, t));
    return {
      text: [main, ...rest.filter((one) => limitTone(leftPercent(one.used)) !== null)].map(words).join(" · "), share: leftPercent(main.used) / 100,
      tone: limitTone(least), aged: true, bright: true,
      tip: [...windows, ...(v.plan ? [t("status.limitsPlan", { plan: v.plan })] : []), t("status.fetched", { agent: v.agent, age: ageSpan(v.age, t) })].join(" · "),
    };
  },
  version: (v, t) => ({ text: v.version, share: null, tone: null, tip: t("status.version", { agent: v.agent, version: v.version }) }),
  cpu: (v, t) => ({ text: `${percent(v.used)}%`, share: v.used, tone: v.used >= 0.85 ? "warn" : null, tip: t("status.cpu", { percent: percent(v.used) }) }),
  memory: (v, t) => ({ text: `${(v.used / GiB).toFixed(1)}G`, share: v.used / v.total, tone: null, tip: t("status.memory", { used: gb(v.used), total: gb(v.total) }) }),
  pressure: (v, t) => ({
    text: `${(v.swapUsed / GiB).toFixed(1)}G`, share: v.swapTotal > 0 ? v.swapUsed / v.swapTotal : 0, tone: LEVEL_TONES[v.level] ?? null,
    tip: t("status.pressure", { level: t(LEVEL_WORDS[v.level]), used: gb(v.swapUsed), total: gb(v.swapTotal) }),
  }),
  disk: (v, t) => ({ text: `${percent(v.used)}%`, share: v.used, tone: v.used > 0.9 ? "warn" : null, tip: t("status.disk", { percent: percent(v.used), free: Math.round(v.free / GiB) }) }),
};

// How long ago a stale value was read, by ageSpan's rule.
export const ageWords = (ms, t) => t("status.readAgo", { age: ageSpan(ms, t) });

// faceOf(item, t) → { id, icon, image?, iconColor?, parts?, badge?, text, cells, tone, dim, tip }, or null
// for a hidden item. cells: null when there is no value to measure. tone: null | "warn" | "bad".
// image: true when the icon is Herdr's icon for the agent's program in its own colors (Herdr's
// Program.tint false). iconColor: the theme color the icon is drawn in, when not its Section's.
// parts: [{ icon, text }] drawn in place of icon and text. badge: { icon, color } drawn after the
// text in its own theme color.
export function faceOf(item, t) {
  const face = FACES[item.id];
  if (item.state === "none" || !face) return null;
  const value = item.state === "failed" ? item.last : item.value;
  const own = item.id === "model" && value?.icon;
  const base = { id: item.id, icon: own ? value.icon : STATUS_ICONS[item.id], ...(own && !value.tint ? { image: true } : {}) };
  if (!value) return { ...base, text: "—", cells: null, tone: null, dim: true, tip: t(item.msg.key, item.msg.args) };
  const { text, share, tone, tip, aged, bright, named, iconColor, parts, icon, badge } = face(value, t);
  const failure = item.state === "failed" ? t(item.msg.key, item.msg.args) : null;
  const words = failure !== null ? (named ? `${tip} · ${failure}` : aged ? `${failure} · ${tip}` : failure) : item.state === "stale" && !aged ? `${tip} · ${ageWords(item.age, t)}` : tip;
  return {
    ...base, ...(icon ? { icon } : {}), ...(iconColor ? { iconColor } : {}), ...(parts ? { parts } : {}), ...(badge ? { badge } : {}),
    text, cells: share === null ? null : cellsOf(share), tone, dim: !bright && item.state !== "shown", tip: words,
  };
}
