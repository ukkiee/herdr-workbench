// What the PR button and the PR popup draw from the pull requests read (pr-list.js prModel): the
// button's face, the popup's lines with their heights, which of them are in view, and where a menu
// goes inside the popup. Also the shape of what the popup remembers (settings.json, PR_LIST_KEY).
// Pure: no `herdr`, tested by pr-rows.test.mjs.

import { textWidth, GIT_BUTTON } from "./ui-size.js";
import { prSearch, teamGroup } from "../../../core/domain/pr-list.js";
import { treesByBranch, worktreeOf, homeOf } from "../../../core/domain/pr-worktree.js";

// The popup's size as openOverlay is given it, px, and its parts' heights: the header, the line
// naming the accounts that couldn't be read, a group's header, a pull request's row.
export const PR_POPUP = { width: 620, height: 470 };
export const HEAD_H = 36, STRIP_H = 26, GROUP_H = 28, ROW_H = 44;
// A row's title size, and what each further line of a title shown whole adds.
export const TITLE = { text: 12.8, line: 18 };
// A row's columns, px: where its text starts, the gap between them, its two buttons (each, and the
// room between the two), the most its reason takes, the checks, the age and the padding at its end.
// The title has what they leave.
export const COLUMNS = { indent: 26, gap: 8, button: 22, buttonGap: 2, reason: 170, ci: 14, age: 44, pad: 14 };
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
// fold like a group, under ids of their own. A team's quiet part has its mark before the team's key: after
// it, it would be the id of another team's group ("shop-quiet").
const SHUT = new Set(["team", "bot", "team-quiet", "bot-quiet", "hidden"]);
const TEAM = teamGroup(""), TEAM_QUIET = "team-quiet:";
const quietFold = (id) => (id.startsWith(TEAM) ? TEAM_QUIET + id.slice(TEAM.length) : `${id}-quiet`);
export const isFolded = (folded, id) => (Object.hasOwn(folded, id) ? folded[id] : SHUT.has(id) || id.startsWith(TEAM) || id.startsWith(TEAM_QUIET));

// Changes to what the popup remembers, each (list) → list. One is made again on what the file
// holds when it is saved, so doing it twice gives what doing it once does.
export const hidePr = (url, updatedAt) => (list) => ({ ...list, hidden: { ...list.hidden, [url]: updatedAt } });
export const showPr = (url) => (list) => {
  const { [url]: _shown, ...hidden } = list.hidden;
  return { ...list, hidden };
};
// changed: entries of hidden (pr-list.js changedHidden). One hidden again since, at another update, stays.
export const showChanged = (changed) => (list) => ({ ...list, hidden: Object.fromEntries(Object.entries(list.hidden).filter(([url, at]) => changed[url] !== at)) });
export const foldAs = (id, shut) => (list) => ({ ...list, folded: { ...list.folded, [id]: shut } });
export const pickAccount = (login) => (list) => ({ ...list, account: login });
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

// failedText(accounts, t) → the accounts that couldn't be read, each with why, or "". One whose
// sign-in failed says what to do: reading it again alone changes nothing.
export const failedText = (accounts, t) => accounts.filter((one) => one.failed !== null).map((one) => t(one.signIn ? "prs.accountSignIn" : "prs.accountFailed", { login: one.login, detail: one.failed })).join(" · ");

// "Steam" ends in the letters but not in the word; "CoreTeam" is the word by its capital.
const SAYS_TEAM = /팀$|Team$|\b[Tt][Ee][Aa][Mm]$/;
// teamLabels(teams, t) → a Map by key of what each team ({ key, name }) shown together is called: its name
// followed by "team", unless it ends so already, or for two that would read the same, each one's key.
export function teamLabels(teams, t) {
  const labels = new Map(teams.map(({ key, name }) => [key, SAYS_TEAM.test(name) ? name : t("prs.teamName", { name })]));
  const said = [...labels.values()];
  return new Map([...labels].map(([key, label]) => [key, said.indexOf(label) === said.lastIndexOf(label) ? label : key]));
}

// treeLabel(tree, t) → what a row says of the worktree its branch is checked out in (pr-worktree.js
// worktreeOf): that it is the current branch, or the worktree's folder name.
export const treeLabel = (tree, t) => (tree.current ? t("prs.current") : tree.path.split("/").filter(Boolean).at(-1) ?? tree.path);

// rowPlaces(lines, places, before?) → { trees, … }, trees a Map by address of each pull request's
// { tree, home }: the worktree its branch is checked out in, or with none the repository one can be made
// in; null for neither.
//   places: pr-worktree.js placesOf's. before: the last answer, which comes back while places is the same
//   object and the lines hold the same pull requests: the popup makes its lines again at every fold, and
//   hundreds of rows over hundreds of worktrees would cost each of those draws.
export function rowPlaces(lines, places, before = null) {
  const rows = lines.filter((line) => line.kind === "pr").map(({ row }) => row);
  if (before?.places === places && before.rows.length === rows.length && rows.every((row, i) => PLACED_BY.every((key) => row[key] === before.rows[i][key]))) return before;
  const byBranch = treesByBranch(places);
  const of = (row) => { const tree = worktreeOf(row, places, byBranch); return { tree, home: tree ? null : homeOf(row, places) }; };
  return { places, rows, trees: new Map(rows.map((row) => [row.url, of(row)])) };
}
// What a row's place is told from.
const PLACED_BY = ["url", "branch", "headRepo", "fork"];

const AGENT_WORDS = { blocked: "prs.agentBlocked", done: "prs.agentDone", working: "prs.agentWorking", idle: "prs.agentIdle" };

// rowTip(row, t, tree, agents) → a row's tooltip: everything the row may cut, the accounts another person's
// pull request reached, the user's teams it asks, where its branch is checked out (tree, or null) and the
// agents there (pr-worktree.js agentsIn), each with its state.
export function rowTip(row, t, tree = null, agents = []) {
  const who = row.mine ? row.login : `@${row.author.login}`;
  const through = row.mine ? [] : [t("prs.through", { logins: row.logins.join(", ") })];
  const asks = row.teams.length ? [t("prs.asks", { n: row.teams.length, names: [...teamLabels(row.teams, t).values()].join(", ") })] : [];
  const at = tree ? [t(tree.current ? "prs.currentAt" : "prs.worktreeAt", { path: tree.path, machine: tree.on ?? t("prs.here") })] : [];
  const states = agents.length ? [agents.map(({ name, status }) => `${name ?? t("prs.agent")} ${t(AGENT_WORDS[status])}`).join(", ")] : [];
  return [row.title, `${row.repo} #${row.number}`, who, `${row.branch} → ${row.base}`, ...through, ...asks, ...at, ...states].join(" · ");
}

// readFailed(model, t) → why the read brought nothing: each account's reason, else the whole read's.
const readFailed = (model, t) => failedText(model.accounts, t) || t("prs.failed", { detail: model.detail ?? "" });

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
  if (model.state === "failed") return { label, count, dim: true, tip: readFailed(model, t) };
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
const OVER_WORDS = { mine: "prs.overMine", direct: "prs.overDirect", assigned: "prs.overAssigned", requested: "prs.overRequested", reviewed: "prs.overReviewed" };
// GitHub's own page of a search.
const pageOf = ({ login, list }) => `https://github.com/pulls?q=${encodeURIComponent(prSearch(list, login))}`;

// About how many px a text takes in the row's size. The person's font may give every letter one width,
// so a narrow letter counts as much as any other.
const rowText = (text) => Math.max(textWidth(text, TITLE.text), [...text].length * 0.61 * TITLE.text);
// The px a title's line has beside the row's other columns, with that reason among them.
function titleRoom(reason) {
  const { indent, gap, button, buttonGap, ci, age, pad } = COLUMNS;
  return PR_POPUP.width - indent - 2 * button - buttonGap - ci - age - pad - 3 * gap - (reason ? gap + Math.min(COLUMNS.reason, rowText(reason)) : 0);
}
const prLine = (row, group, whole, t) => {
  const lines = row.url === whole ? Math.max(1, Math.ceil(rowText(row.title) / titleRoom(reasonText(row.reason, t)))) : 1;
  return { kind: "pr", key: `pr:${row.url}`, group, row, whole: row.url === whole, height: ROW_H + (lines - 1) * TITLE.line };
};

// Whether an account shown couldn't be read, or not whole. only: the login shown, or null for all.
const missed = (model, only) => model.accounts.some((one) => one.failed !== null && (only === null || one.login === only));

// insteadOf(model, { only, reading, t }) → { text, busy, failed } to show in the list's place, or null
// when there is a list: nothing read yet, no gh or account, or no pull request to list, folded away
// ones aside. failed: the words are of a read that failed. only: the login shown, or null for all.
// One that couldn't be read is said to have failed, never to have none.
export function insteadOf(model, { only, reading, t }) {
  const say = (text, { busy = false, failed = false } = {}) => ({ text, busy, failed });
  if (model.state === "unread") return say(t("prs.reading"), { busy: true });
  if (model.state === "noGh") return say(t("status.prNoGh"));
  if (model.state === "signedOut") return say(t("status.prSignedOut"));
  if (model.state === "failed") return say(readFailed(model, t), { failed: true });
  if (model.over.length || model.hidden.length || model.groups.some((group) => group.count > 0)) return null;
  if (missed(model, only)) return say(failedText(model.accounts, t), { failed: true });
  // The team requests and bots, not asked for yet, have headers that say so.
  if (model.partial) return null;
  return say(t(reading ? "prs.reading" : "prs.nothing"), { busy: reading });
}

// prLines(model, { only, folded, whole, t }) → the popup's lines, top to bottom, each
// { kind, key, height } and its own:
//   "group"  { id, label, count, side, open, tip }   a group's header. tip: a team's name whole, why
//            the teams of the requests in "team" aren't known, or "". count: "" while the
//            model's partial says the group isn't all read, "—" for a turn of none that isn't known, as
//            an account shown couldn't be read. side: the quiet ones a shut group holds.
//            The hidden pull requests are the last one
//   "pr"     { row, group, whole }              whole: its title is shown in full
//   "empty"  { label }                          nothing is the person's turn, or that isn't known
//   "fold"   { id, label, open }                a group's quiet part
//   "more"   { label, url }                     a search past its page, on GitHub
// only: the login shown, or null for all. whole: the address of the pull request shown in full, or
// null. A group with nothing in it is left out but for the person's turn.
export function prLines(model, { only = null, folded, whole = null, t }) {
  const lines = [];
  const quietWords = (n) => t("prs.quiet", { n });
  const names = teamLabels(model.groups.map((group) => group.team).filter(Boolean), t);
  for (const { id, count, rows, quiet, team, failed = [] } of model.groups) {
    const label = team ? names.get(team.key) : t(GROUP_WORDS[id]);
    const tip = team ? label : failed.map((one) => t("prs.teamsFailed", one)).join(" · ");
    const unread = model.partial && (Boolean(team) || id === "team" || id === "bot"), unsure = id === "turn" && count === 0 && missed(model, only);
    if (count === 0 && id !== "turn" && !unread) continue;
    const open = !isFolded(folded, id) && !(unread && count === 0);
    lines.push({ kind: "group", key: `group:${id}`, id, height: GROUP_H, label, tip, count: unread ? "" : unsure ? "—" : String(count), side: !open && !unread && quiet.length ? quietWords(quiet.length) : "", open });
    if (!open) continue;
    // A search past its page may hold one: nothing is claimed then.
    if (unsure || (count === 0 && !model.over.length)) lines.push({ kind: "empty", key: `empty:${id}`, height: GROUP_H, label: t(unsure ? "prs.turnUnsure" : "prs.turnEmpty") });
    for (const row of rows) lines.push(prLine(row, id, whole, t));
    if (quiet.length) {
      const fold = quietFold(id), shown = !isFolded(folded, fold);
      lines.push({ kind: "fold", key: `fold:${fold}`, id: fold, group: id, height: GROUP_H, label: quietWords(quiet.length), open: shown });
      if (shown) for (const row of quiet) lines.push(prLine(row, fold, whole, t));
    }
  }
  for (const one of model.over) lines.push({ kind: "more", key: `more:${one.login}:${one.list}`, height: GROUP_H, label: t(OVER_WORDS[one.list], { login: one.login, n: one.total }), url: pageOf(one) });
  if (model.hidden.length) {
    const shown = !isFolded(folded, "hidden");
    lines.push({ kind: "group", key: "group:hidden", id: "hidden", height: GROUP_H, label: t("prs.hidden"), tip: "", count: String(model.hidden.length), side: "", open: shown });
    if (shown) for (const row of model.hidden) lines.push(prLine(row, "hidden", whole, t));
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

// lineShown(lines, i, scroll, room) → whether line i is in view, by its middle.
export function lineShown(lines, i, scroll, room) {
  const middle = lineTop(lines, i) + lines[i].height / 2;
  return middle >= scroll && middle <= scroll + room;
}

// lineNear(lines, i) → the index that stands for a line gone from index i: the pull request now there
// or right above, else the closest line above that takes a press, or -1.
export function lineNear(lines, i) {
  let at = Math.min(i, lines.length - 1);
  const pr = [at, at - 1].find((one) => lines[one]?.kind === "pr");
  if (pr !== undefined) return pr;
  while (at >= 0 && lines[at].kind === "empty") at--;
  return at;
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
