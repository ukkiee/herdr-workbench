// What the PR popup's Blockers view draws from what was read of one pull request (blockers-read.js): its
// lines with their heights, what is picked to copy, and the words in the list's place. Also what is open from the
// start and how the keyboard goes through the lines. pr-rows.js has what is common to the popup's two lists (linesView, …).
// Pure: no `herdr`, tested by blocker-rows.test.mjs.

import { textWidth } from "./ui-size.js";
import { PR_POPUP, COLUMNS, GROUP_H, failedText, lineTop } from "./pr-rows.js";
import { placeText } from "../../../core/domain/blockers.js";
import { checkTold } from "../../../core/domain/check-log.js";

// The row of buttons at the view's bottom, and a line of the list, px.
export const BAR_H = 44, LINE_H = 30;
// A comment under its conversation, px: where it starts, its text and that text's line, its author's line, and
// the room under it.
export const COMMENT = { indent: 48, text: 12.8, line: 19, author: 18, end: 10 };
// A check's log under its line, px: its text and that text's line, and the room between the frame and the text.
export const LOG = { text: 11.5, line: 16, padX: 8, padY: 6 };
// A letter of the log's font is about this much of its size wide.
const MONO = 0.6;
// What stays in view when the keyboard turns a page of a long comment.
const LAP = 40;

// A comment's height until it has been drawn and measured: by its first letters, as a comment may be as long
// as a book.
const SAMPLE = 40;
const COMMENT_ROOM = PR_POPUP.width - COMMENT.indent - COLUMNS.pad;
function guessedHeight(text) {
  const letter = text ? textWidth(text.slice(0, SAMPLE), COMMENT.text) / Math.min(SAMPLE, text.length) : 0;
  const rows = text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length * letter) / COMMENT_ROOM)), 0);
  return COMMENT.author + rows * COMMENT.line + COMMENT.end;
}

// A log's height until it is measured.
function guessedLog({ lines, cut }) {
  const row = (COMMENT_ROOM - 2 * LOG.padX) / (LOG.text * MONO);
  const rows = lines.reduce((sum, { text }) => sum + Math.max(1, Math.ceil(text.length / row)), cut ? 1 : 0);
  return rows * LOG.line + 2 * LOG.padY + COMMENT.end;
}

// logRuns(lines) → [{ text, error }]: neighbors of one kind as one text, as each text drawn costs a render time.
export function logRuns(lines) {
  const runs = [];
  for (const { text, error } of lines) {
    if (runs.at(-1)?.error === error) runs.at(-1).texts.push(text);
    else runs.push({ error, texts: [text] });
  }
  return runs.map(({ error, texts }) => ({ error, text: texts.join("\n") }));
}

// openAtFirst(read) → the key of the line that is open from the start, or null: the only conversation, or the only
// failed check when nothing else blocks.
export function openAtFirst(read) {
  if (read.threads.length === 1) return read.threads[0].key;
  const [check] = read.checks, alone = read.checks.length === 1 && !read.threads.length && !read.moreChecks && !read.moreThreads && read.partial === null;
  return alone && check.id !== null ? check.key : null;
}

// toldOf(asked) → { reading, answer, words } of an open check. asked: pr-state.js prCheck's. words: check-log.js checkTold's,
// which is what the lines show and what is copied.
export const toldOf = (asked) => ({ reading: !asked || asked.since !== null, answer: asked?.answer ?? null, words: checkTold(asked?.answer) });

// picked(read, out) → what is copied: { checks, threads, n }. out: the keys the person took out, so one that a
// later read brings is in.
export function picked(read, out) {
  const [checks, threads] = [read?.checks ?? [], read?.threads ?? []].map((list) => list.filter((one) => !out.has(one.key)));
  return { checks, threads, n: checks.length + threads.length };
}

const signInText = (detail, login, t) => failedText([{ login, failed: detail, signIn: true }], t);

// Why the annotations or the log of a check couldn't be read, each reason once: [{ id, text }].
function whyUnread({ notes, log }, login, t) {
  const said = (half, key) => (half.gone === "noGh" ? t("status.prNoGh") : half.signIn ? signInText(half.detail, login, t) : t(key, { detail: half.detail }));
  if (!notes.ok && !log.ok && notes.detail === log.detail) return [{ id: "both", text: said(log, "prs.blockersFailed") }];
  return [[notes, "prs.notesFailed"], [log, "prs.logFailed"]].filter(([half]) => !half.ok).map(([half, key]) => ({ id: key, text: said(half, key) }));
}

// What an open check says beside its own words: [{ id, text, busy, bad }].
function besideWords(check, { reading, answer, words }, login, t) {
  const say = (id, { bad = false, busy = false } = {}) => ({ id, text: t(id), bad, busy });
  const more = answer?.notes.ok && answer.notes.more ? [say("prs.notesMore")] : [];
  if (reading) return [...more, say("prs.checkReading", { busy: true })];
  const unread = whyUnread(answer, login, t).map((one) => ({ ...one, bad: true, busy: false }));
  const { log } = answer, none = !unread.length && !words.notes.length && !words.log;
  return [
    ...more, ...unread,
    ...(check.actions && log.ok && log.lines === null ? [say("prs.logNone")] : []),
    ...(none ? [say(log.lines ? "prs.noText" : "prs.seeWhy")] : []),
  ];
}

// blockersNote(state, login, t) → the words of the line under the header, or "": why the last read failed, or why
// it isn't all. state: pr-state.js prBlockers.
export function blockersNote({ read, failed }, login, t) {
  if (failed?.kind === "noGh") return t("status.prNoGh");
  if (failed) return failed.signIn ? signInText(failed.detail, login, t) : t("prs.blockersFailed", { detail: failed.detail });
  return read && read.partial !== null ? t("prs.blockersPartial", { detail: read.partial }) : "";
}

// insteadOfBlockers(state, login, t) → { text, busy, failed } to show in the list's place, as pr-rows.js insteadOf, or
// null when there is a list. Only a whole answer says that nothing is left.
export function insteadOfBlockers(state, login, t) {
  const { read, failed } = state;
  if (!read) return failed ? { text: blockersNote(state, login, t), busy: false, failed: true } : { text: t("prs.blockersReading"), busy: true, failed: false };
  if (read.checks.length || read.threads.length || read.moreChecks || read.moreThreads || read.partial !== null) return null;
  return { text: t("prs.blockersNone"), busy: false, failed: false };
}

// blockerLines(read, { open, told, heights, url, login, t }) → the lines, top to bottom, each { kind, key, height } and its own:
//   "head"     { label, count }       a section's, there with something in it. count: "100+" where there are more
//   "check"    { check, open }        a failed check. open: undefined for one with nothing to open
//   "note"     { text }               an open check's annotation
//   "said"     { text, bad, busy }    what else there is to say of it: that it is being read, or why it isn't
//   "log"      { runs, cut }          the end of its log (logRuns)
//   "thread"   { thread, open }       an open conversation
//   "comment"  { comment }            one of an open line's comments
//   "more"     { label, url }         what one answer didn't hold, or what is missing, on GitHub
// open: the keys of the lines opened. told: a Map by an open check's key of toldOf's. heights: a Map by line key of the
// heights as measured of what stands under a line, to which a guess is added for each one not drawn yet. url,
// login: the pull request's.
export function blockerLines(read, { open, told, heights, url, login, t }) {
  const lines = [];
  const under = (kind, key, guess, own) => {
    if (!heights.has(key)) heights.set(key, guess());
    lines.push({ kind, key, height: heights.get(key), ...own });
  };
  const head = (key, label, list, more) => lines.push({ kind: "head", key, height: GROUP_H, label, count: more ? `${list.length}+` : String(list.length) });
  const seeAll = (key, to) => lines.push({ kind: "more", key: `more:${key}`, height: LINE_H, label: t("prs.seeAll"), url: to });
  if (read.checks.length || read.moreChecks) {
    head("checks", t("prs.failedChecks"), read.checks, read.moreChecks);
    for (const check of read.checks) {
      const { key, id } = check, shown = id === null ? undefined : open.has(key), one = shown ? told.get(key) : null;
      lines.push({ kind: "check", key, height: LINE_H, check, open: shown });
      if (!one) continue;
      // By the run's number, not the check's key: another run's words have heights of their own.
      one.words.notes.forEach((text, i) => under("note", `note:${i}:${id}`, () => guessedHeight(text) - COMMENT.author, { text }));
      for (const { id: which, ...said } of besideWords(check, one, login, t)) under("said", `said:${which}:${id}`, () => guessedHeight(said.text) - COMMENT.author, said);
      const { log } = one.words;
      if (log) under("log", `log:${id}`, () => guessedLog(log), { runs: logRuns(log.lines), cut: log.cut });
    }
    if (read.moreChecks) seeAll("checks", `${url}/checks`);
  }
  if (read.threads.length || read.moreThreads) {
    head("threads", t("prs.openThreads"), read.threads, read.moreThreads);
    for (const thread of read.threads) {
      const shown = open.has(thread.key);
      lines.push({ kind: "thread", key: thread.key, height: LINE_H, thread, open: shown });
      if (!shown) continue;
      // Thousands at most, so each costs as little as it can.
      thread.comments.forEach((comment, i) => {
        const key = `${i}:${thread.key}`;
        if (!heights.has(key)) heights.set(key, guessedHeight(comment.text));
        lines.push({ kind: "comment", key, height: heights.get(key), comment });
      });
      if (thread.more) seeAll(thread.key, thread.url ?? url);
    }
    if (read.moreThreads) seeAll("threads", url);
  }
  if (read.partial !== null && !read.moreChecks && !read.moreThreads) seeAll("rest", url);
  return lines;
}

const STOPS = ["check", "thread", "more"];
export const isStop = (line) => STOPS.includes(line?.kind);
// What stands under an open line and belongs to it.
const UNDER = ["comment", "note", "said", "log"];
const isUnder = (line) => UNDER.includes(line?.kind);

// openEnd(lines, i) → px from the top of the lines to the end of line i and what stands under it.
export function openEnd(lines, i) {
  let after = i + 1;
  while (isUnder(lines[after])) after++;
  return lineTop(lines, after);
}

// endShown(lines, key, scroll, room) → the scroll that shows the end of what stands under the open line `key`, where a log has
// why it failed: with the line over it where both fit, moved as little as it can.
export function endShown(lines, key, scroll, room) {
  const i = lines.findIndex((line) => line.key === key);
  if (i < 0 || !lines[i].open) return scroll;
  const top = lineTop(lines, i), end = openEnd(lines, i);
  if (end - top > room) return end - room;
  return top < scroll ? top : Math.max(scroll, end - room);
}

// openShown(lines, i, scroll, room) → whether any of line i or of what stands under it is in view.
export const openShown = (lines, i, scroll, room) => lineTop(lines, i) < scroll + room && scroll < openEnd(lines, i);

// stopFrom(lines, at, by) → the index of the next line `by` steps that the keyboard goes to, the first one from
// nowhere (-1), or `at` at an end.
export function stopFrom(lines, at, by) {
  if (at < 0) return lines.findIndex(isStop);
  for (let i = at + by; i >= 0 && i < lines.length; i += by) if (isStop(lines[i])) return i;
  return at;
}

// stopNear(lines, i) → the index that stands for a line gone from index i, or -1.
export function stopNear(lines, i) {
  for (let at = Math.min(i, lines.length - 1); at >= 0; at--) if (isStop(lines[at])) return at;
  return stopFrom(lines, -1, 1);
}

// readOn(lines, at, by, scroll, room) → the scroll that shows the next page of what stands between line `at` and the
// one `by` steps from it, or null when the keyboard is to go on: they are read to that end, or out of view.
export function readOn(lines, at, by, scroll, room) {
  if (at < 0) return null;
  const own = isUnder(lines[at + 1]), page = Math.max(COMMENT.line, room - LAP);
  const top = lineTop(lines, at), end = openEnd(lines, at);
  if (by > 0) return own && top <= scroll + room && scroll < end && end > scroll + room ? Math.min(scroll + page, end - room) : null;
  if (own && top < scroll && scroll < end) return Math.max(scroll - page, top);
  const before = stopFrom(lines, at, -1), start = lineTop(lines, before);
  return before < at && isUnder(lines[at - 1]) && start < scroll && scroll <= top ? Math.max(scroll - page, start) : null;
}

// measured(lines, key, height, scroll) → the scroll once the comment or log `key` turned out to be `height` px tall:
// one that starts over the view's top grows or shrinks upward, so what is being read stays put.
export function measured(lines, key, height, scroll) {
  const i = lines.findIndex((line) => line.key === key);
  return i >= 0 && lineTop(lines, i) < scroll ? Math.max(0, scroll + height - lines[i].height) : scroll;
}

// threadTip(thread, t) → a conversation's tooltip: what its line may cut.
export const threadTip = (thread, t) => [placeText(thread), ...(thread.outdated ? [t("prs.outdated")] : []), `@${thread.comments[0].author}`].join(" · ");
