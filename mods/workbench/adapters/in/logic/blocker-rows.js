// What the PR popup's Blockers view draws from what was read of one pull request (blockers-read.js): its
// lines with their heights, what is picked to copy, and the words in the list's place. Also how the
// keyboard goes through them. pr-rows.js has what is common to the popup's two lists (linesView, …).
// Pure: no `herdr`, tested by blocker-rows.test.mjs.

import { textWidth } from "./ui-size.js";
import { PR_POPUP, COLUMNS, GROUP_H, failedText, lineTop } from "./pr-rows.js";
import { placeText } from "../../../core/domain/blockers.js";

// The row of buttons at the view's bottom, and a line of the list, px.
export const BAR_H = 44, LINE_H = 30;
// A comment under its conversation, px: where it starts, its text and that text's line, its author's line, and
// the room under it.
export const COMMENT = { indent: 48, text: 12.8, line: 19, author: 18, end: 10 };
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

// picked(read, out) → what is copied: { checks, threads, n }. out: the keys the person took out, so one that a
// later read brings is in.
export function picked(read, out) {
  const [checks, threads] = [read?.checks ?? [], read?.threads ?? []].map((list) => list.filter((one) => !out.has(one.key)));
  return { checks, threads, n: checks.length + threads.length };
}

// blockersNote(state, login, t) → the words of the line under the header, or "": why the last read failed, or why
// it isn't all. state: pr-state.js prBlockers.
export function blockersNote({ read, failed }, login, t) {
  if (failed?.kind === "noGh") return t("status.prNoGh");
  if (failed) return failed.signIn ? failedText([{ login, failed: failed.detail, signIn: true }], t) : t("prs.blockersFailed", { detail: failed.detail });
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

// blockerLines(read, { open, heights, url, t }) → the lines, top to bottom, each { kind, key, height } and its own:
//   "head"     { label, count }       a section's, there with something in it. count: "100+" where there are more
//   "check"    { check }              a failed check
//   "thread"   { thread, open }       an open conversation
//   "comment"  { comment }            one of an open line's comments
//   "more"     { label, url }         what one answer didn't hold, or what is missing, on GitHub
// open: the keys of the conversations opened. heights: a Map by line key of the comments' heights as measured, to
// which a guess is added for each one not drawn yet. url: the pull request's.
export function blockerLines(read, { open, heights, url, t }) {
  const lines = [];
  const head = (key, label, list, more) => lines.push({ kind: "head", key, height: GROUP_H, label, count: more ? `${list.length}+` : String(list.length) });
  const seeAll = (key, to) => lines.push({ kind: "more", key: `more:${key}`, height: LINE_H, label: t("prs.seeAll"), url: to });
  if (read.checks.length || read.moreChecks) {
    head("checks", t("prs.failedChecks"), read.checks, read.moreChecks);
    for (const check of read.checks) lines.push({ kind: "check", key: check.key, height: LINE_H, check });
    if (read.moreChecks) seeAll("checks", `${url}/checks`);
  }
  if (read.threads.length || read.moreThreads) {
    head("threads", t("prs.openThreads"), read.threads, read.moreThreads);
    for (const thread of read.threads) {
      const shown = open.has(thread.key);
      lines.push({ kind: "thread", key: thread.key, height: LINE_H, thread, open: shown });
      if (!shown) continue;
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

// readOn(lines, at, by, scroll, room) → the scroll that shows the next page of the comments between line `at` and the
// one `by` steps from it, or null when the keyboard is to go on: they are read to that end, or out of view.
export function readOn(lines, at, by, scroll, room) {
  if (at < 0) return null;
  const own = lines[at + 1]?.kind === "comment", page = Math.max(COMMENT.line, room - LAP);
  let after = at + 1;
  while (lines[after]?.kind === "comment") after++;
  const top = lineTop(lines, at), end = lineTop(lines, after);
  if (by > 0) return own && top <= scroll + room && scroll < end && end > scroll + room ? Math.min(scroll + page, end - room) : null;
  if (own && top < scroll && scroll < end) return Math.max(scroll - page, top);
  const before = stopFrom(lines, at, -1), start = lineTop(lines, before);
  return before < at && lines[at - 1].kind === "comment" && start < scroll && scroll <= top ? Math.max(scroll - page, start) : null;
}

// measured(lines, key, height, scroll) → the scroll once the comment `key` turned out to be `height` px tall:
// one that starts over the view's top grows or shrinks upward, so what is being read stays put.
export function measured(lines, key, height, scroll) {
  const i = lines.findIndex((line) => line.key === key);
  return i >= 0 && lineTop(lines, i) < scroll ? Math.max(0, scroll + height - lines[i].height) : scroll;
}

// threadTip(thread, t) → a conversation's tooltip: what its line may cut.
export const threadTip = (thread, t) => [placeText(thread), ...(thread.outdated ? [t("prs.outdated")] : []), `@${thread.comments[0].author}`].join(" · ");
