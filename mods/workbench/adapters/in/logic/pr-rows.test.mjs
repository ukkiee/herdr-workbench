// bun pr-rows.test.mjs: what the PR button shows for what was read, the PR popup's lines and which
// of them are in view, the keyboard's steps, a menu's place, and what the popup remembers (no app).
import assert from "node:assert/strict";
import {
  PR_POPUP, NO_LIST, takePrList, isFolded, hidePr, showPr, foldAs, pickAccount, dropHidden,
  reasonText, REASON_COLORS, ageOf, rowTip, isNarrow, NARROW, prFace, faceWidth, prLines, linesView, lineTop, revealLine, stepLine, menuSpot,
} from "./pr-rows.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en"), ko = translator("ko");
const NOW = Date.parse("2026-05-20T12:00:00Z");
const row = (n, rest = {}) => ({
  url: `https://github.com/octo-org/paper/pull/${n}`, number: n, repo: "octo-org/paper", title: `Change ${n}`, branch: `fix/${n}`, base: "main",
  fork: false, draft: false, mine: true, login: "octo-home", logins: ["octo-home"], author: { login: "octo-home", bot: false },
  reason: { id: "ready" }, tone: "good", ci: "pass", updatedAt: "2026-05-20T11:48:00Z", ...rest,
});
const group = (id, rows = [], quiet = [], more = 0) => ({ id, rows, quiet, more, count: rows.length + quiet.length + more });
const model = (groups = {}, rest = {}) => ({
  state: "shown", detail: null, turn: groups.turn?.count ?? 0, stale: false,
  accounts: [{ login: "octo-home", count: 3, failed: null }, { login: "octo-work", count: 2, failed: null }],
  groups: ["turn", "waiting", "draft", "team", "bot"].map((id) => groups[id] ?? group(id)), hidden: [], ...rest,
});
const keys = (lines) => lines.map((line) => line.key.replace(/https:.*\//, ""));

// The settings value: a part of another shape is the starting one, the others stay.
{
  assert.deepEqual(takePrList(undefined), NO_LIST);
  assert.deepEqual(takePrList([1]), NO_LIST);
  assert.deepEqual(takePrList({ hidden: { a: "2026", b: 3 }, folded: "no", account: "octo-work" }), { hidden: { a: "2026" }, folded: {}, account: "octo-work" });
  assert.deepEqual(takePrList({ hidden: [], folded: { team: false, bot: "x" }, account: 7 }), { hidden: {}, folded: { team: false }, account: null });
}

// The three groups with the person's own start open, the others' requests shut, until changed.
{
  assert.deepEqual(["turn", "waiting", "draft", "team", "bot", "team-quiet", "hidden"].map((id) => isFolded({}, id)), [false, false, false, true, true, true, true]);
  assert.deepEqual([isFolded({ team: false }, "team"), isFolded({ turn: true }, "turn")], [false, true]);
}

// Each change made twice gives what it gives once, and leaves the rest.
{
  const list = { hidden: { a: "1" }, folded: { team: false }, account: "octo-work" };
  for (const [change, expected] of [
    [hidePr("b", "2"), { ...list, hidden: { a: "1", b: "2" } }],
    [showPr("a"), { ...list, hidden: {} }],
    [foldAs("turn", true), { ...list, folded: { team: false, turn: true } }],
    [pickAccount(null), { ...list, account: null }],
  ]) {
    assert.deepEqual(change(list), expected);
    assert.deepEqual(change(change(list)), expected);
  }
  // One hidden again since, at a newer update, isn't let go of with the old one.
  const drop = dropHidden({ a: "1", b: "2" }, { b: "2" });
  assert.deepEqual(drop({ ...list, hidden: { a: "1", b: "2" } }).hidden, { b: "2" });
  assert.deepEqual(drop({ ...list, hidden: { a: "9" } }).hidden, { a: "9" });
  assert.equal(dropHidden({ a: "1" }, { a: "1" }), null);
}

// Every reason the groups give has words in both languages and a color.
{
  const words = { conflict: "충돌", checks: "검사 실패", changes: "변경 요청", threads: "대화 3개 남음", behind: "업데이트 필요", ready: "병합 가능", running: "검사 중", review: "승인 필요", blocked: "막힘", unknown: "확인 중", author: "수정 대기", draft: "초안" };
  for (const [id, said] of Object.entries(words)) assert.equal(reasonText({ id, n: 3 }, ko), said);
  for (const id of [...Object.keys(words), "asked", "assigned"]) assert.ok(reasonText({ id, n: 3 }, en) && !reasonText({ id, n: 3 }, en).startsWith("prs."), id);
  assert.equal(reasonText({ id: "threads", n: 1 }, en), "1 open conversation");
  assert.equal(reasonText(null, en), "");
  assert.deepEqual(Object.keys(REASON_COLORS).sort(), ["ask", "bad", "good", "muted", "warn"]);
}

// An age in whole minutes, hours or days; "now" under a minute and for a clock behind.
{
  const ago = (ms) => ageOf(new Date(NOW - ms).toISOString(), NOW, ko);
  assert.deepEqual([ago(59000), ago(-5000), ago(12 * 60000), ago(119 * 60000), ago(24 * 3600000), ago(42 * 86400000)], ["방금", "방금", "12분", "1시간", "1일", "42일"]);
  assert.equal(ageOf("soon", NOW, ko), "");
}

// A row's tooltip holds all of it, and which accounts another person's reached.
{
  assert.equal(rowTip(row(7), en), "Change 7 · octo-org/paper #7 · octo-home · fix/7 → main");
  assert.equal(rowTip(row(7, { mine: false, author: { login: "mona", bot: false }, logins: ["octo-home", "octo-work"] }), en),
    "Change 7 · octo-org/paper #7 · @mona · fix/7 → main · for octo-home, octo-work");
}

// The button: its word alone until something is read and what was hidden is known, the number of
// the person's turn, no number for none, and nothing at all with no gh or no account. A read that
// failed dims it and says why, and never shows a zero.
{
  const face = (one, rest) => prFace(one, { t: en, ...rest });
  assert.equal(face(model({}, { state: "noGh" })), null);
  assert.equal(face(model({}, { state: "signedOut" })), null);
  assert.deepEqual([face(model({}, { state: "unread" })).label, face(model({}, { state: "unread" })).count], ["PR", ""]);
  assert.equal(face(model({}, { turn: 4 }), { counted: false }).count, "");
  assert.deepEqual(face(model({}, { turn: 4 })), { label: "PR", count: "4", dim: false, tip: "4 pull requests are waiting for you" });
  assert.deepEqual(face(model({}, { turn: 0 })), { label: "PR", count: "", dim: false, tip: "No pull request is waiting for you" });
  assert.deepEqual(face(model({}, { turn: 4 }), { narrow: true }).label, "");
  const half = [{ login: "octo-home", count: 3, failed: null }, { login: "octo-work", count: 2, failed: "HTTP 502" }];
  assert.deepEqual(face(model({}, { turn: 2, stale: true, accounts: half })), { label: "PR", count: "2", dim: true, tip: "Couldn't read octo-work: HTTP 502" });
  const failed = face(model({}, { state: "failed", detail: "no network", stale: true }));
  assert.deepEqual([failed.dim, failed.count, failed.tip], [true, "", "Couldn't read the pull requests: no network"]);
  assert.equal(faceWidth(null), 0);
  assert.ok(faceWidth(face(model({}, { turn: 4 }))) > faceWidth(face(model({}, { turn: 4 }), { narrow: true })));
}

// Narrow by the window's width in layout px, so by Herdr's zoom too; an unknown width isn't.
assert.deepEqual([isNarrow(NARROW - 1, 1), isNarrow(NARROW, 1), isNarrow(NARROW, 2), isNarrow(undefined, 1)], [true, false, true, false]);

// The lines: an open group's rows under its header, a shut one's header alone with its quiet ones
// counted on it, an empty group left out but for the person's turn, which says so.
{
  const some = model({ waiting: group("waiting", [row(1), row(2)]), team: group("team", [row(3)], [row(4), row(5)]) });
  const lines = prLines(some, { folded: {}, t: ko });
  assert.deepEqual(keys(lines), ["group:turn", "empty:turn", "group:waiting", "pr:1", "pr:2", "group:team"]);
  assert.equal(lines[1].label, "지금 내 차례인 PR이 없습니다");
  assert.deepEqual([lines[5].label, lines[5].count, lines[5].side, lines[5].open], ["팀 요청", "3", "14일 넘게 조용함 2", false]);
  // Open, the quiet ones fold once more under the rest.
  const open = prLines(some, { folded: { team: false, waiting: true }, t: ko });
  assert.deepEqual(keys(open), ["group:turn", "empty:turn", "group:waiting", "group:team", "pr:3", "fold:team-quiet"]);
  assert.equal(open[3].side, "");
  assert.deepEqual(keys(prLines(some, { folded: { team: false, waiting: true, "team-quiet": false }, t: ko })).slice(-3), ["fold:team-quiet", "pr:4", "pr:5"]);
}

// Before a read has asked for them, the team requests and bots have a header that claims no number.
{
  const lines = prLines(model({ turn: group("turn", [row(1)]) }), { folded: { team: false }, partial: true, t: en });
  assert.deepEqual(keys(lines), ["group:turn", "pr:1", "group:team", "group:bot"]);
  assert.deepEqual(lines.slice(2).map((line) => [line.count, line.open]), [["", false], ["", false]]);
}

// What a group left unread is one line to GitHub's page, and hidden ones fold at the very end.
{
  const lines = prLines(model({ team: group("team", [row(1)], [], 12) }, { hidden: [row(8)] }), { folded: { team: false }, t: en });
  assert.deepEqual(keys(lines), ["group:turn", "empty:turn", "group:team", "pr:1", "more:team", "fold:hidden"]);
  assert.deepEqual([lines[4].label, lines[4].url], ["See all 13 on GitHub", "https://github.com/pulls/review-requested"]);
  assert.equal(lines[5].label, "Hidden PRs 1");
  // The turn's count leaves out the requests not read, so they are told of by the line alone, and
  // nothing says that no pull request waits.
  const turn = prLines(model({ turn: { ...group("turn", [], [], 7), count: 0 } }), { folded: {}, t: en });
  assert.deepEqual(keys(turn), ["group:turn", "more:turn"]);
  assert.deepEqual([turn[0].count, turn[1].label], ["0", "See all 7 on GitHub"]);
  assert.equal(keys(prLines(model({}, { hidden: [row(8)] }), { folded: { hidden: false }, t: en })).at(-1), "pr:8");
}

// A title shown whole gives its row the lines it needs; the others stay 44 px.
{
  const long = row(2, { title: "한 줄에 다 들어가지 않는 긴 제목을 ".repeat(5) });
  const lines = prLines(model({ turn: group("turn", [row(1), long]) }), { folded: {}, whole: long.url, t: en }).filter((line) => line.kind === "pr");
  assert.equal(lines[0].height, 44);
  assert.ok(lines[1].height > 44 + 18, String(lines[1].height));
  assert.deepEqual(lines.map((line) => line.whole), [false, true]);
}

// Only the lines in view, whatever their heights, and never past the list's end.
{
  const lines = [28, 44, 44, 44, 28, 44].map((height, i) => ({ kind: i % 4 ? "pr" : "group", key: String(i), height }));
  assert.deepEqual(linesView(lines, 0, 100), { from: 0, to: 3, top: 0, scroll: 0, total: 232, limit: 132 });
  assert.deepEqual(linesView(lines, 30, 100), { from: 1, to: 4, top: -2, scroll: 30, total: 232, limit: 132 });
  assert.deepEqual(linesView(lines, 999, 100), { from: 3, to: 6, top: -16, scroll: 132, total: 232, limit: 132 });
  assert.deepEqual(linesView(lines, 50, 400), { from: 0, to: 6, top: 0, scroll: 0, total: 232, limit: 0 });
  assert.equal(linesView([], 10, 100).to, 0);
  assert.deepEqual([lineTop(lines, 0), lineTop(lines, 4)], [0, 160]);
  assert.deepEqual([revealLine(lines, 0, 30, 100), revealLine(lines, 1, 10, 100), revealLine(lines, 5, 0, 100)], [0, 10, 132]);
}

// The keyboard starts on the first pull request, steps over the line that says nothing is there,
// and stays at the ends.
{
  const lines = ["group", "empty", "group", "pr", "pr"].map((kind, i) => ({ kind, key: String(i), height: 28 }));
  assert.equal(stepLine(lines, -1, 1), 3);
  assert.equal(stepLine(lines, 0, 1), 2);
  assert.equal(stepLine(lines, 2, -1), 0);
  assert.deepEqual([stepLine(lines, 4, 1), stepLine(lines, 0, -1)], [4, 0]);
  assert.equal(stepLine(lines.slice(0, 2), -1, 1), 0);
  assert.equal(stepLine([], -1, 1), -1);
}

// A menu stays inside the popup: pulled left at the right edge, turned over at the bottom one.
{
  const size = { width: 220, height: 120 };
  assert.deepEqual(menuSpot({ x: 40, y: 60 }, size), { x: 40, y: 60 });
  const inside = ({ x, y }) => x >= 0 && y >= 0 && x + size.width <= PR_POPUP.width && y + size.height <= PR_POPUP.height;
  for (const x of [0, 300, 619]) for (const y of [0, 200, 400, 469]) assert.ok(inside(menuSpot({ x, y }, size)), `${x}, ${y}`);
  assert.equal(menuSpot({ x: 40, y: 430 }, size).y, 310);
  assert.equal(menuSpot({ x: 40, y: 430, above: 400 }, size).y, 280);
  assert.equal(menuSpot({ x: 40, y: 400 }, { width: 220, height: 440 }).y, 24);
}

console.log("ok");
