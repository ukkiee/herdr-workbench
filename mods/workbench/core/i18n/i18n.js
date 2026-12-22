// The words on the mod's screens in English and Korean: which language to use, the
// sentence a message key stands for, and times written the way each language writes them.
// No `herdr` import: node tests it (i18n.test.mjs). ui.js and the side viewer
// (side-viewer.js) run the commands that read the system's language and hand their output
// here: the language is decided by systemLang alone.
//
// In the side viewer's modules `t` is the theme, so a translator there is always called `tr`.
// Its pure modules take one as their last argument and throw without it (wordsOf).

import * as ui from "./messages-ui.js";
import * as restore from "./messages-restore.js";
import * as branches from "./messages-branches.js";
import * as filters from "./messages-filters.js";
import * as commit from "./messages-commit.js";
import * as log from "./messages-log.js";
import * as dialogs from "./messages-dialogs.js";
import * as files from "./messages-files.js";
import * as gitConsole from "./messages-console.js";
import * as conflicts from "./messages-conflicts.js";
import * as ops from "./messages-ops.js";
import * as compare from "./messages-compare.js";
import * as reset from "./messages-reset.js";
import * as revision from "./messages-revision.js";
import * as stash from "./messages-stash.js";
import * as vcs from "./messages-vcs.js";
import * as vcsOps from "./messages-vcs-ops.js";
import * as rewrite from "./messages-rewrite.js";
import * as smart from "./messages-smart.js";
import * as graph from "./messages-graph.js";
import * as refs from "./messages-refs.js";
import * as remote from "./messages-remote.js";
import * as pick from "./messages-pick.js";
import * as merge from "./messages-merge.js";
import * as interactive from "./messages-interactive.js";
import * as worktree from "./messages-worktree.js";
import * as branchTree from "./messages-branch-tree.js";
import * as patch from "./messages-patch.js";
import * as header from "./messages-header.js";
import * as body from "./messages-body.js";
import * as alerts from "./messages-alerts.js";
import * as picker from "./messages-picker.js";
import * as find from "./messages-find.js";
import * as editor from "./messages-editor.js";
import * as status from "./messages-status.js";
import * as prs from "./messages-prs.js";

export const LANGS = ["en", "ko"];

// pickLang(tags) → "ko" | "en": Korean when the first preferred language is Korean
// ("ko-KR", "ko", "ko_KR.UTF-8"), English for anything else, nothing, or what can't be read.
export function pickLang(tags) {
  const first = Array.isArray(tags) ? String(tags[0] ?? "") : "";
  return /^ko(?:$|[-_.@])/i.test(first.trim()) ? "ko" : "en";
}

// readAppleLanguages(stdout) → the tags in `defaults read -g AppleLanguages` output, in
// order: '(\n    "ko-KR",\n    en\n)' → ["ko-KR", "en"]. [] for anything else (the
// command's error text, an empty answer).
export function readAppleLanguages(text) {
  const s = String(text ?? "").trim();
  if (!s.startsWith("(") || !s.endsWith(")")) return [];
  return s.slice(1, -1).split(",").map((part) => part.trim().replace(/^"(.*)"$/s, "$1")).filter(Boolean);
}

// readLocaleEnv(stdout) → [the locale] from LC_ALL, LC_MESSAGES and LANG printed one per
// line in that order: the first one set wins, as it does for programs' messages.
export function readLocaleEnv(text) {
  const first = String(text ?? "").split("\n").map((line) => line.trim()).find(Boolean);
  return first ? [first] : [];
}

// systemLang(platform, read) → "ko" | "en" | null: the language of the window's computer.
// platform: the window's ("macos" | "linux" | "windows"). read: { code, stdout } of the
// command that asks that system (ui.js readSystemLang), null when it couldn't run.
// Windows answers with one culture name ("ko-KR\r\n"); an empty answer there is not known,
// unlike Linux where no locale variable set means the default, English.
// null: not known (no window to ask about yet, or the command failed or said nothing),
// which is not English: the copy keeps its language and asks again.
export function systemLang(platform, read) {
  if (platform !== "macos" && platform !== "linux" && platform !== "windows") return null;
  if (!read || read.code !== 0) return null;
  if (platform === "macos") return pickLang(readAppleLanguages(read.stdout));
  const tags = readLocaleEnv(read.stdout);
  if (platform === "windows" && !tags.length) return null;
  return pickLang(tags);
}

// The side viewer asks again while the language isn't known: the first asks come quickly,
// then it keeps asking at a slow pace until it gets an answer.
const ASK_AGAIN = [1000, 3000, 10000];
const ASK_LATER = 15000;

// askAgainAfter(attempt) → how long to wait (ms) before asking again after `attempt` (from 0)
// asks went unanswered.
export const askAgainAfter = (attempt) => ASK_AGAIN[attempt] ?? ASK_LATER;

// ---- sentences

// Every message table, one per screen area (messages-<area>.js, each exporting
// { en, ko }, keys starting with "<area>."). Every area's table is listed here: a
// screen's words go into its own area's file, and this list stays as it is. A table
// that isn't listed is never used: i18n.test.mjs finds every
// messages-*.js in the folder and fails when one of its keys doesn't come out of `t`.
// GIT_TABLES are the git screens' areas, VIEWER_TABLES the side viewer's (the viewer, the
// path picker and the link handler), whose sentences are all plain strings.
export const GIT_TABLES = [ui, restore, branches, filters, commit, log, dialogs, files, gitConsole, conflicts, ops, compare, reset, revision, stash, vcs, vcsOps, rewrite, smart, graph, refs, remote, pick, merge, interactive, worktree, branchTree, patch, status, prs];
export const VIEWER_TABLES = [header, body, alerts, picker, find, editor];
export const TABLES = [...GIT_TABLES, ...VIEWER_TABLES];

// One value per key and language: a sentence, or for English words that change with a
// count, { one, other } (chosen by args.n: one when it is 1). Placeholders are {name},
// filled from args.
const merged = (tables, lang) => Object.assign({}, ...tables.map((table) => table?.[lang] ?? {}));

// translator(lang, tables?) → t(key, args?): the sentence for `key` in `lang` (English
// when the language isn't one we have). A key no table has comes back as the key itself,
// so a missing sentence shows on screen instead of a blank; a placeholder with no value
// stays as written ("{name}"). t.lang: the language it speaks.
export function translator(lang, tables = TABLES) {
  const l = LANGS.includes(lang) ? lang : "en", words = merged(tables, l);
  const t = (key, args = {}) => {
    let value = words[key];
    if (value && typeof value === "object") value = args?.n === 1 && "one" in value ? value.one : value.other;
    if (typeof value !== "string") return String(key);
    return value.replace(/\{(\w+)\}/g, (whole, name) => (args && args[name] !== undefined && args[name] !== null ? String(args[name]) : whole));
  };
  t.lang = l;
  return t;
}

// A module that writes its own sentences (a reason a path was skipped, why a write was
// refused) returns them in English, and with them msg: { key, args }: the key
// in a messages-<area>.js table, args plain JSON for its placeholders. The key is written
// as a string literal right after `msg: { key: ` so i18n.test.mjs can find it in the source.
//
// sentence(t, msg, text) → the sentence for msg in t's language, else `text` as it came
// (git's own words, or a result without msg). Never undefined.
export function sentence(t, msg, text) {
  if (msg && typeof msg.key === "string" && typeof t === "function") return t(msg.key, msg.args ?? {});
  return String(text ?? "");
}

// The translator a side viewer's pure module speaks with. A missing one throws rather than
// falling back to English: a fallback would leave a forgotten `tr` silently English on a
// Korean system, while a throw makes the unit test of that path fail.
export function wordsOf(tr) {
  if (typeof tr !== "function") throw new TypeError("no translator (tr) was passed");
  return tr;
}

// ---- times

// Written out by hand: the app's runtime has no Intl, and toLocale* ignore the language.
const pad2 = (n) => String(n).padStart(2, "0");
const hour12 = (d) => d.getHours() % 12 || 12;
const CLOCK = {
  en: (d) => `${hour12(d)}:${pad2(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}`,
  ko: (d) => `${d.getHours() < 12 ? "오전" : "오후"} ${hour12(d)}:${pad2(d.getMinutes())}`,
};
const DAY = {
  en: (d) => `${d.getMonth() + 1}/${d.getDate()}/${pad2(d.getFullYear() % 100)}`,
  ko: (d) => `${pad2(d.getFullYear() % 100)}. ${d.getMonth() + 1}. ${d.getDate()}.`,
};
const MONTH_DAY = {
  en: (d) => `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()]} ${d.getDate()}`,
  ko: (d) => `${d.getMonth() + 1}월 ${d.getDate()}일`,
};
const WEEKDAY = {
  en: (d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()],
  ko: (d) => ["일", "월", "화", "수", "목", "금", "토"][d.getDay()],
};
const WORDS = {
  en: { moments: "Moments ago", minutes: (n) => `${n} ${n === 1 ? "minute" : "minutes"} ago`, today: "Today", yesterday: "Yesterday", sep: ", " },
  ko: { moments: "방금 전", minutes: (n) => `${n}분 전`, today: "오늘", yesterday: "어제", sep: " " },
};
const known = (lang) => (LANGS.includes(lang) ? lang : "en");

// formatDateTime(seconds, lang) → the day and time, local: "11/9/26, 9:05 AM" |
// "26. 11. 9. 오전 9:05". seconds: unix seconds.
export function formatDateTime(seconds, lang) {
  const l = known(lang), d = new Date(seconds * 1000);
  return `${DAY[l](d)}${WORDS[l].sep}${CLOCK[l](d)}`;
}

// formatMonthDay(ms, lang) → the local month and day without the year: "Dec 19" | "12월 19일".
export function formatMonthDay(ms, lang) {
  return MONTH_DAY[known(lang)](new Date(ms));
}

// formatWeekday(ms, lang) → the local day of the week, short: "Wed" | "수".
export function formatWeekday(ms, lang) {
  return WEEKDAY[known(lang)](new Date(ms));
}

// formatDay(seconds, lang, now?) → the local day: "Today" | "오늘", "Yesterday" | "어제",
// else the date "11/9/26" | "26. 11. 9.". A day after now's (another clock) is a date.
// now: a Date.
export function formatDay(seconds, lang, now = new Date()) {
  const l = known(lang), w = WORDS[l], then = new Date(seconds * 1000);
  const start = (y, m, d) => new Date(y, m, d).getTime();
  const day = start(then.getFullYear(), then.getMonth(), then.getDate());
  if (day === start(now.getFullYear(), now.getMonth(), now.getDate())) return w.today;
  if (day === start(now.getFullYear(), now.getMonth(), now.getDate() - 1)) return w.yesterday;
  return DAY[l](then);
}

// formatTime(seconds, lang, now?) → how long ago, local: within the hour "25 minutes ago" |
// "25분 전" (under a minute "Moments ago" | "방금 전"), then "Today 2:30 PM" | "오늘 오후
// 2:30", "Yesterday 11:06 PM" | "어제 오후 11:06", else formatDateTime. A time ahead of
// `now` (another machine's clock) is never "minutes ago". now: a Date.
export function formatTime(seconds, lang, now = new Date()) {
  const l = known(lang), w = WORDS[l];
  const then = new Date(seconds * 1000), ago = now.getTime() - then.getTime();
  if (ago >= 0 && ago < 60000) return w.moments;
  if (ago >= 0 && ago < 3600000) return w.minutes(Math.floor(ago / 60000));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (then >= today) return `${w.today} ${CLOCK[l](then)}`;
  if (then >= yesterday) return `${w.yesterday} ${CLOCK[l](then)}`;
  return formatDateTime(seconds, l);
}
