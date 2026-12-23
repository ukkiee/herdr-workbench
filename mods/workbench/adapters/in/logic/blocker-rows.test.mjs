// bun blocker-rows.test.mjs: the Blockers view's lines and words, what is picked, and the keyboard's way
// through long comments (no app).
import assert from "node:assert/strict";
import { picked, blockersNote, insteadOfBlockers, blockerLines, stopFrom, stopNear, readOn, measured, threadTip, LINE_H } from "./blocker-rows.js";
import { linesView } from "./pr-rows.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en"), ko = translator("ko");
const URL = "https://github.com/octo-org/demo/pull/46";
const thread = (n, rest = {}) => ({ key: `t${n}`, path: "src/a.js", line: n, outdated: false, url: `${URL}#discussion_r${n}`, more: false, comments: [{ author: "mona", text: `point ${n}` }], ...rest });
const check = (n) => ({ key: `c${n}`, name: `build ${n}`, url: null });
const read = (rest = {}) => ({ kind: "read", threads: [], checks: [], moreThreads: false, moreChecks: false, partial: null, ...rest });
const linesOf = (one, open = [], heights = new Map()) => blockerLines(one, { open: new Set(open), heights, url: URL, t: en });
const told = (lines) => lines.map((line) => [line.kind, line.count ?? line.url ?? line.key]);

// A section only with something in it, the checks first; a conversation's comments under it when open.
{
  assert.deepEqual(told(linesOf(read({ checks: [check(1)], threads: [thread(1), thread(2)] }), ["t2"])), [["head", "1"], ["check", "c1"], ["head", "2"], ["thread", "t1"], ["thread", "t2"], ["comment", "0:t2"]]);
  assert.deepEqual(told(linesOf(read({ checks: [check(1)] }))), [["head", "1"], ["check", "c1"]]);
  assert.deepEqual(told(linesOf(read({ threads: [thread(1)] }))), [["head", "1"], ["thread", "t1"]]);
}

// More than one answer holds: the number says so, and a line leads to the rest, also where none of those read is open.
{
  assert.deepEqual(told(linesOf(read({ checks: [check(1)], moreChecks: true, threads: [thread(1, { more: true })], moreThreads: true }), ["t1"])), [
    ["head", "1+"], ["check", "c1"], ["more", `${URL}/checks`], ["head", "1+"], ["thread", "t1"], ["comment", "0:t1"], ["more", `${URL}#discussion_r1`], ["more", URL],
  ]);
  assert.deepEqual(told(linesOf(read({ moreThreads: true }))), [["head", "0+"], ["more", URL]]);
  assert.deepEqual(told(linesOf(read({ partial: "why" }))), [["more", URL]]);
}

// The five states read differently, and only a whole answer says that nothing is left.
{
  const state = (one, failed = null) => ({ read: one, failed });
  const said = (one, t = en) => [insteadOfBlockers(one, "octo-home", t), blockersNote(one, "octo-home", t)];
  assert.deepEqual(said(state(null)), [{ text: "Reading what blocks it…", busy: true, failed: false }, ""]);
  assert.deepEqual(said(state(read()), ko), [{ text: "이제 실패한 검사와 남은 대화가 없습니다", busy: false, failed: false }, ""]);
  const down = { kind: "failed", detail: "HTTP 502" }, why = "Couldn't read what blocks it: HTTP 502";
  assert.deepEqual(said(state(null, down)), [{ text: why, busy: false, failed: true }, why]);
  assert.deepEqual(said(state(read({ threads: [thread(1)] }), down)), [null, why], "what was read before stays");
  assert.deepEqual(said(state(read({ partial: "lost" })), ko), [null, "일부만 읽었습니다: lost"]);
  assert.equal(insteadOfBlockers(state(read({ moreThreads: true })), "octo-home", en), null);
  assert.equal(blockersNote(state(null, { kind: "failed", detail: "HTTP 401", signIn: true }), "octo-home", en), "Check the sign-in of octo-home, then refresh: HTTP 401");
  assert.equal(blockersNote(state(null, { kind: "noGh" }), "octo-home", en), en("status.prNoGh"));
}

// All are picked but those taken out, so one that comes later is.
{
  const out = new Set(["t1"]);
  assert.deepEqual([picked(read({ checks: [check(1)], threads: [thread(1)] }), out).n, picked(read({ checks: [check(1)], threads: [thread(1), thread(2)] }), out).n, picked(null, out).n], [1, 2, 0]);
}

assert.equal(threadTip(thread(3, { outdated: true }), en), "src/a.js:3 · Outdated · @mona");

// The keyboard stops at neither a header nor a comment.
{
  const lines = linesOf(read({ checks: [check(1)], threads: [thread(1), thread(2)] }), ["t1"]);
  assert.deepEqual([[-1, 1], [1, 1], [3, 1], [5, 1], [5, -1], [1, -1]].map(([at, by]) => stopFrom(lines, at, by)), [1, 3, 5, 5, 3, 1]);
  assert.deepEqual([stopNear(lines, 4), stopNear(lines, 99), stopNear(lines, 0), stopNear([], 2)], [3, 5, 1, -1]);
}

// A comment longer than the view: ↓ turns its pages to its end before going on, and ↑ comes back the same way.
{
  const heights = new Map([["0:t1", 1000]]), room = 300;
  const lines = linesOf(read({ threads: [thread(1), thread(2)] }), ["t1"], heights);
  const [, first, , second] = lines.map((_, i) => i), end = lines[0].height + LINE_H + 1000;
  const down = [];
  for (let scroll = 0; scroll !== null && down.length < 20; scroll = readOn(lines, first, 1, scroll, room)) down.push(scroll);
  assert.deepEqual(down, [0, 260, 520, end - room]);
  // No text is passed over: a page starts before the one above it ended.
  for (let i = 1; i < down.length; i++) assert.ok(down[i] < down[i - 1] + room);
  const up = [];
  for (let scroll = end - room; scroll !== null && up.length < 20; scroll = readOn(lines, second, -1, scroll, room)) up.push(scroll);
  assert.equal(up.at(-1), lines[0].height, "to the conversation's own line");
  assert.equal(readOn(lines, first, -1, end - room, room), end - room - 260, "also with the keyboard still on it");
  // One that is all in view, or none at all, holds nobody up; neither does one scrolled away from.
  assert.deepEqual([readOn(lines, first, 1, 0, 2000), readOn(lines, second, 1, 0, 100), readOn(lines, first, 1, end + 5, room), readOn(lines, -1, 1, 0, room)], [null, null, null, null]);
}

// A long comment's height is guessed until drawn, more for a wider letter, and a measured one stands.
{
  const tall = (text, heights) => linesOf(read({ threads: [thread(1, { comments: [{ author: "mona", text }] })] }), ["t1"], heights)[2].height;
  assert.ok(tall("가".repeat(1000)) > tall("a".repeat(1000)));
  assert.ok(tall("a\nb\nc\nd") > tall("a b c d"));
  const heights = new Map();
  tall("short", heights);
  heights.set("0:t1", 77);
  assert.equal(tall("short", heights), 77);
  // Measured, what is read under the view's top stays where it is; one that starts in view moves nothing.
  const lines = linesOf(read({ threads: [thread(1), thread(2)] }), ["t1"], heights);
  assert.deepEqual([measured(lines, "0:t1", 177, 100), measured(lines, "0:t1", 177, 20), measured(lines, "gone", 5, 100)], [200, 20, 100]);
  assert.equal(linesView(lines, 0, 1000).total, lines.reduce((sum, line) => sum + line.height, 0));
}
console.log("ok");
