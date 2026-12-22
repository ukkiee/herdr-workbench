// What the PR button and the PR popup draw from the pull requests read (pr-list.js prModel): the
// button's face, the popup's lines with their heights, which of them are in view, and where a menu
// goes inside the popup. Also the shape of what the popup remembers (settings.json, PR_LIST_KEY).
// Pure: no `herdr`, tested by pr-rows.test.mjs.

import { textWidth, GIT_BUTTON } from "./ui-size.js";

// The popup's size as openOverlay is given it, px, and its parts' heights: the header, the line
// naming the accounts that couldn't be read, a group's header, a pull request's row.
export const PR_POPUP = { width: 620, height: 470 };
export const HEAD_H = 36, STRIP_H = 26, GROUP_H = 28, ROW_H = 44;
// A row's title size, the room its line has beside the reason, checks and age, and what each
// further line of a title shown whole adds.
export const TITLE = { text: 12.8, room: 370, line: 18 };
// A menu keeps this far from the popup's edges.
const EDGE = 6;

// ---- what the popup remembers

export const PR_LIST_KEY = "prList";
// hidden: { [address]: updatedAt }; folded: { [fold id]: boolean }, only what the person changed;
// account: the login shown, or null for all.
export const NO_LIST = { hidden: {}, folded: {}, account: null };

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const only = (value, type) => (isObject(value) ? Object.fromEntries(Object.entries(value).filter(([, one]) => typeof one === type)) : {});

// takePrList(value) → the settings value as { hidden, folded, account }: a part of another shape
// is the starting one, the others stay.
export const takePrList = (value) => ({
  hidden: only(value?.hidden, "string"),
  folded: only(value?.folded, "boolean"),
  account: typeof value?.account === "string" && value.account ? value.account : null,
});

// The folds shut until the person opens them. A group's quiet part and the hidden pull requests
// fold like a group, under ids of their own.
const SHUT = new Set(["team", "bot", "team-quiet", "bot-quiet", "hidden"]);
export const isFolded = (folded, id) => (Object.hasOwn(folded, id) ? folded[id] : SHUT.has(id));

// Changes to what the popup remembers, each (list) → list. One is made again on what the file
// holds when it is saved, so doing it twice gives what doing it once does.
export const hidePr = (url, updatedAt) => (list) => ({ ...list, hidden: { ...list.hidden, [url]: updatedAt } });
export const showPr = (url) => (list) => {
  const { [url]: _shown, ...hidden } = list.hidden;
  return { ...list, hidden };
};
export const foldAs = (id, shut) => (list) => ({ ...list, folded: { ...list.folded, [id]: shut } });
export const pickAccount = (login) => (list) => ({ ...list, account: login });
// dropHidden(was, left) → the change that takes out what `was` holds and `left` doesn't, or null
// when that is nothing. A pull request hidden again meanwhile, at another update, stays.
export function dropHidden(was, left) {
  const gone = Object.keys(was).filter((url) => !Object.hasOwn(left, url));
  if (!gone.length) return null;
  return (list) => ({ ...list, hidden: Object.fromEntries(Object.entries(list.hidden).filter(([url, at]) => !(gone.includes(url) && was[url] === at))) });
}

// ---- words

const REASONS = {
  conflict: "prs.conflict", checks: "prs.checks", changes: "prs.changes", threads: "prs.threads", behind: "prs.behind", ready: "prs.ready",
  running: "prs.running", review: "prs.review", blocked: "prs.blocked", unknown: "prs.unknown",
  asked: "prs.asked", assigned: "prs.assigned", author: "prs.author", draft: "prs.draft",
};
// reasonText(reason, t) → a row's reason in words, "" without one.
export const reasonText = (reason, t) => (reason && REASONS[reason.id] ? t(REASONS[reason.id], { n: reason.n ?? 0 }) : "");
// The theme color of each tone of a reason (pr-list.js).
export const REASON_COLORS = { bad: "ansi1", warn: "ansi3", good: "done", ask: "accent", muted: "muted" };

const AGES = [[24 * 3600000, "prs.days"], [3600000, "prs.hours"], [60000, "prs.minutes"]];
// ageOf(updatedAt, now, t) → how long ago, in the few characters the age column holds; "" for a
// time that can't be read. A clock behind GitHub's says "now".
export function ageOf(updatedAt, now, t) {
  const age = now - Date.parse(updatedAt);
  if (!Number.isFinite(age)) return "";
  const unit = AGES.find(([ms]) => age >= ms);
  return unit ? t(unit[1], { n: Math.floor(age / unit[0]) }) : t("prs.now");
}

// failedText(accounts, t) → the accounts that couldn't be read, each with why, or "".
export const failedText = (accounts, t) => accounts.filter((one) => one.failed !== null).map((one) => t("prs.accountFailed", { login: one.login, detail: one.failed })).join(" · ");

// rowTip(row, t) → a row's tooltip: everything the row may cut, and the accounts another person's
// pull request reached.
export function rowTip(row, t) {
  const who = row.mine ? row.login : `@${row.author.login}`;
  const through = row.mine ? [] : [t("prs.through", { logins: row.logins.join(", ") })];
  return [row.title, `${row.repo} #${row.number}`, who, `${row.branch} → ${row.base}`, ...through].join(" · ");
}

// ---- the button

// Under this window width (layout px) the button drops its word, so the tabs keep their room.
export const NARROW = 900;
export const isNarrow = (viewportWidth, zoom) => Number.isFinite(viewportWidth) && viewportWidth / zoom < NARROW;

// prFace(model, { t, counted, narrow }) → what the button shows, or null when there is nothing to
// read with (no gh, no account signed in): { label, count, dim, tip }. counted: false until what
// was hidden is known too: a number then would drop as soon as it is.
export function prFace(model, { t, counted = true, narrow = false }) {
  if (model.state === "noGh" || model.state === "signedOut") return null;
  const label = narrow ? "" : t("prs.button");
  if (model.state === "unread" || !counted) return { label, count: "", dim: false, tip: t("prs.tipUnread") };
  const count = model.turn > 0 ? String(model.turn) : "";
  const words = model.turn > 0 ? t("prs.tipTurn", { n: model.turn }) : t("prs.tipNone");
  if (model.state === "failed") return { label, count, dim: true, tip: t("prs.failed", { detail: model.detail ?? "" }) };
  // A number that may be short says why instead of claiming none.
  if (model.stale) return { label, count, dim: true, tip: failedText(model.accounts, t) };
  return { label, count, dim: false, tip: words };
}

// faceWidth(face) → about how many px the button takes, for a toolbar sharing its row out;
// 0 for none.
export function faceWidth(face) {
  if (!face) return 0;
  const texts = [face.label, face.count].filter(Boolean);
  return Math.ceil(GIT_BUTTON.pad * 2 + GIT_BUTTON.icon + texts.reduce((sum, text) => sum + GIT_BUTTON.gap + textWidth(text, GIT_BUTTON.text), 0));
}

// ---- the popup's lines

const GROUP_WORDS = { turn: "prs.turn", waiting: "prs.waiting", draft: "prs.drafts", team: "prs.team", bot: "prs.bot" };
// GitHub's own page for what a group left unread.
const REVIEWS = "https://github.com/pulls/review-requested";
const GROUP_PAGES = { turn: REVIEWS, team: REVIEWS, bot: REVIEWS };
const PAGE = "https://github.com/pulls";

const titleLines = (title) => Math.max(1, Math.ceil(textWidth(title, TITLE.text) / TITLE.room));
const prLine = (row, group, whole) => {
  const lines = row.url === whole ? titleLines(row.title) : 1;
  return { kind: "pr", key: `pr:${row.url}`, group, row, whole: row.url === whole, height: ROW_H + (lines - 1) * TITLE.line };
};

// prLines(model, { folded, whole, partial, t }) → the popup's lines, top to bottom, each
// { kind, key, height } and its own:
//   "group"  { id, label, count, side, open }   a group's header. count: "" while partial says the
//            group isn't read yet. side: the quiet pull requests a shut group holds
//   "pr"     { row, group, whole }              whole: its title is shown in full
//   "empty"  { label }                          nothing is the person's turn
//   "fold"   { id, label, open }                a group's quiet part, or the hidden pull requests
//   "more"   { label, url }                     what a group left unread, on GitHub
// whole: the address of the pull request shown in full, or null. partial: no read has asked for
// the team requests and bots yet. A group with nothing in it is left out but for the person's turn.
export function prLines(model, { folded, whole = null, partial = false, t }) {
  const lines = [];
  const quietWords = (n) => t("prs.quiet", { n });
  for (const { id, count, more, rows, quiet } of model.groups) {
    const unread = partial && (id === "team" || id === "bot") && count === 0;
    if (count === 0 && id !== "turn" && !unread) continue;
    const open = !isFolded(folded, id) && !unread;
    lines.push({ kind: "group", key: `group:${id}`, id, height: GROUP_H, label: t(GROUP_WORDS[id]), count: unread ? "" : String(count), side: !open && quiet.length ? quietWords(quiet.length) : "", open });
    if (!open) continue;
    if (count === 0 && more === 0) lines.push({ kind: "empty", key: `empty:${id}`, height: GROUP_H, label: t("prs.turnEmpty") });
    for (const row of rows) lines.push(prLine(row, id, whole));
    if (quiet.length) {
      const fold = `${id}-quiet`, shown = !isFolded(folded, fold);
      lines.push({ kind: "fold", key: `fold:${fold}`, id: fold, group: id, height: GROUP_H, label: quietWords(quiet.length), open: shown });
      if (shown) for (const row of quiet) lines.push(prLine(row, fold, whole));
    }
    // Not the count: the turn's leaves out what wasn't read.
    if (more > 0) lines.push({ kind: "more", key: `more:${id}`, group: id, height: GROUP_H, label: t("prs.more", { n: rows.length + quiet.length + more }), url: GROUP_PAGES[id] ?? PAGE });
  }
  if (model.hidden.length) {
    const shown = !isFolded(folded, "hidden");
    lines.push({ kind: "fold", key: "fold:hidden", id: "hidden", height: GROUP_H, label: t("prs.hidden", { n: model.hidden.length }), open: shown });
    if (shown) for (const row of model.hidden) lines.push(prLine(row, "hidden", whole));
  }
  return lines;
}

// linesView(lines, scroll, room) → { from, to, top, scroll, total, limit }: the lines in view
// (from up to, not including, to) in a list `room` px tall scrolled by `scroll`, where the first of
// them starts (top, px from the list's top, 0 or less), and the scroll kept within the list's end.
export function linesView(lines, scroll, room) {
  const total = lines.reduce((sum, line) => sum + line.height, 0);
  const limit = Math.max(0, total - room), kept = Math.max(0, Math.min(scroll, limit));
  let from = 0, y = 0;
  while (from < lines.length && y + lines[from].height <= kept) y += lines[from++].height;
  let to = from, end = y;
  while (to < lines.length && end < kept + room) end += lines[to++].height;
  return { from, to, top: y - kept, scroll: kept, total, limit };
}

// lineTop(lines, i) → px from the top of the lines to line i.
export const lineTop = (lines, i) => lines.slice(0, i).reduce((sum, line) => sum + line.height, 0);

// revealLine(lines, i, scroll, room) → the scroll that shows line i whole, moved as little as it can.
export function revealLine(lines, i, scroll, room) {
  const top = lineTop(lines, i), end = top + lines[i].height;
  return top < scroll ? top : end > scroll + room ? end - room : scroll;
}

// stepLine(lines, at, by) → the index the keyboard goes to from `at` (-1: nowhere yet): the next
// line `by` steps that takes a press, and the first pull request from nowhere. At an end it stays.
export function stepLine(lines, at, by) {
  if (at < 0) {
    const first = lines.findIndex((line) => line.kind === "pr");
    return first >= 0 ? first : lines.findIndex((line) => line.kind !== "empty");
  }
  for (let i = at + by; i >= 0 && i < lines.length; i += by) if (lines[i].kind !== "empty") return i;
  return at;
}

// menuSpot({ x, y, above }, { width, height }, box) → where a menu of that size opens inside the
// popup (box, its size) for a press at x, y: pulled left at the right edge, and at the bottom edge
// turned over to end at `above` (y when left out). One taller than the room over it is pulled up.
export function menuSpot({ x, y, above = y }, { width, height }, box = PR_POPUP) {
  const left = Math.max(EDGE, Math.min(x, box.width - EDGE - width));
  if (y + height <= box.height - EDGE) return { x: left, y };
  return { x: left, y: above - height >= EDGE ? above - height : Math.max(EDGE, box.height - EDGE - height) };
}
