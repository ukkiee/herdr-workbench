// bun pr-rows.test.mjs: what the PR button shows for what was read, the PR popup's lines and which
// of them are in view, the keyboard's steps, a menu's place, and what the popup remembers (no app).
import assert from "node:assert/strict";
import {
  PR_POPUP, NO_LIST, takePrList, isFolded, hidePr, showPr, showChanged, foldAs, pickAccount,
  reasonText, REASON_COLORS, ageOf, teamLabels, rowTip, treeLabel, rowPlaces, isNarrow, NARROW, prFace, faceWidth, insteadOf, prLines, linesView, lineTop, lineShown, lineNear, revealLine, stepLine, menuSpot,
} from "./pr-rows.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en"), ko = translator("ko");
const NOW = Date.parse("2026-05-20T12:00:00Z");
const row = (n, rest = {}) => ({
  url: `https://github.com/octo-org/paper/pull/${n}`, number: n, repo: "octo-org/paper", title: `Change ${n}`, branch: `fix/${n}`, base: "main",
  fork: false, draft: false, mine: true, login: "octo-home", logins: ["octo-home"], author: { login: "octo-home", bot: false },
  reason: { id: "ready" }, tone: "good", ci: "pass", updatedAt: "2026-05-20T11:48:00Z", teams: [], ...rest,
});
const group = (id, rows = [], quiet = []) => ({ id, rows, quiet, count: rows.length + quiet.length });
const model = (groups = {}, rest = {}) => ({
  state: "shown", detail: null, turn: groups.turn?.count ?? 0, stale: false,
  accounts: [{ login: "octo-home", count: 3, failed: null }, { login: "octo-work", count: 2, failed: null }],
  groups: ["turn", "waiting", "draft", "team", "bot"].map((id) => groups[id] ?? group(id)), over: [], partial: false, hidden: [], ...rest,
});
const team = (key, name) => ({ key, name });
// A model with a group for each of `teams` ([team, rows, quiet?]) where prModel puts them.
const divided = (teams, groups = {}, rest = {}) => {
  const one = model(groups, rest), at = one.groups.findIndex((group) => group.id === "team");
  one.groups.splice(at, 0, ...teams.map(([team, rows, quiet]) => ({ ...group(`team:${team.key}`, rows, quiet), team })));
  return one;
};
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
  // A team's group too, each by itself.
  assert.deepEqual([isFolded({}, "team:octo-org/shop"), isFolded({ "team:octo-org/shop": false }, "team:octo-org/shop"), isFolded({ "team:octo-org/shop": false, team: false }, "team:octo-org/pay")], [true, false, true]);
}

// Each change made twice gives what it gives once, and leaves the rest.
{
  const list = { hidden: { a: "1" }, folded: { team: false }, account: "octo-work" };
  for (const [change, expected] of [
    [hidePr("b", "2"), { ...list, hidden: { a: "1", b: "2" } }],
    [showPr("a"), { ...list, hidden: {} }],
    [showChanged({ a: "1" }), { ...list, hidden: {} }],
    [showChanged({ a: "0", c: "1" }), list],
    [foldAs("turn", true), { ...list, folded: { team: false, turn: true } }],
    [pickAccount(null), { ...list, account: null }],
  ]) {
    assert.deepEqual(change(list), expected);
    assert.deepEqual(change(change(list)), expected);
  }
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

// A team's name in words: "team" follows it but where it ends so already, in either language. Two that would
// read the same are told apart by their organization, both of them.
{
  const said = (t, ...teams) => [...teamLabels(teams, t).values()];
  const named = (...names) => names.map((name, i) => team(`octo-org/t${i}`, name));
  assert.deepEqual(said(ko, ...named("디자인", "플랫폼 팀", "결제팀", "Core Team", "infra TEAM", "Shop")), ["디자인 팀", "플랫폼 팀", "결제팀", "Core Team", "infra TEAM", "Shop 팀"]);
  assert.deepEqual(said(en, ...named("Steam", "core-team", "CoreTeam")), ["Steam team", "core-team", "CoreTeam"], "the word itself, not letters of another");
  assert.deepEqual(said(en, ...named("디자인", "플랫폼 팀", "Core Team", "Shop", "$& {name}")), ["디자인 team", "플랫폼 팀", "Core Team", "Shop team", "$& {name} team"]);
  assert.deepEqual(said(en, team("octo-org/shop", "Shop"), team("octo-org/pay", "Pay"), team("octo-corp/shop", "Shop")), ["octo-org/shop", "Pay team", "octo-corp/shop"]);
  assert.deepEqual(said(ko, team("octo-org/a", "디자인"), team("octo-corp/b", "디자인 팀")), ["octo-org/a", "octo-corp/b"], "the same once in words");
}

// A row's tooltip names every team of the user's that it asks.
{
  const asks = row(7, { mine: false, author: { login: "mona", bot: false }, teams: [team("octo-org/pay", "Payments"), team("octo-org/shop", "Shop")] });
  assert.equal(rowTip(asks, en), "Change 7 · octo-org/paper #7 · @mona · fix/7 → main · for octo-home · Your teams: Payments team, Shop team");
  assert.equal(rowTip({ ...asks, teams: asks.teams.slice(1) }, en), "Change 7 · octo-org/paper #7 · @mona · fix/7 → main · for octo-home · Your team: Shop team");
  assert.ok(rowTip(asks, ko).endsWith(" · 내 팀: Payments 팀, Shop 팀"));
}

// The worktree a row's branch is checked out in: the followed one says so, another one its folder's name.
// The tooltip has the whole path and the machine.
{
  const tree = (rest) => ({ on: null, path: "/work/paper-tags", branch: "fix/7", current: false, held: false, ...rest });
  assert.deepEqual([treeLabel(tree(), en), treeLabel(tree({ current: true }), en), treeLabel(tree({ current: true }), ko)], ["paper-tags", "Current branch", "현재 브랜치"]);
  assert.equal(rowTip(row(7), en, tree()), "Change 7 · octo-org/paper #7 · octo-home · fix/7 → main · Worktree: /work/paper-tags (this computer)");
  assert.equal(rowTip(row(7), ko, tree({ on: "far", current: true })), "Change 7 · octo-org/paper #7 · octo-home · fix/7 → main · 현재 브랜치: /work/paper-tags (far)");
}

// After the worktree each agent there, by its program's name and in words how it is; one with no name is an agent.
{
  const tree = { on: null, path: "/work/paper-tags", branch: "fix/7", current: false, held: false };
  const agents = [["blocked", "Claude Code"], ["done", "Codex"], ["working", "Claude Code"], ["idle", null]].map(([status, name]) => ({ address: status, status, name }));
  assert.ok(rowTip(row(7), en, tree, agents).endsWith(" · Worktree: /work/paper-tags (this computer) · Claude Code needs you, Codex done, Claude Code working, agent idle"));
  assert.ok(rowTip(row(7), ko, tree, agents).endsWith(" · 워크트리: /work/paper-tags (이 컴퓨터) · Claude Code 답을 기다림, Codex 끝남, Claude Code 작업 중, 에이전트 쉬는 중"));
  assert.equal(rowTip(row(7), en, tree, []), rowTip(row(7), en, tree));
}

// Each row's worktree, or where one can be made, never both.
{
  const repo = { on: null, root: "/work/paper", current: false, remotes: [{ name: "origin", repo: "octo-org/paper" }], worktrees: [{ on: null, path: "/work/paper", branch: "fix/1", upstream: null, current: false, held: true }] };
  const lines = prLines(model({ turn: group("turn", [row(1, { headRepo: "octo-org/paper" }), row(2, { headRepo: "octo-org/paper" }), row(3, { headRepo: "mona/paper", fork: true })]) }), { folded: {}, t: en });
  const places = [repo], placed = rowPlaces(lines, places), got = placed.trees;
  assert.deepEqual([1, 2, 3].map((n) => { const { tree, home } = got.get(row(n).url); return [tree?.path ?? null, home]; }),
    [["/work/paper", null], [null, { root: "/work/paper", on: null, remote: "origin" }], [null, null]]);

  // Worked out again only for other places or other rows.
  const rows = (...prs) => prLines(model({ turn: group("turn", prs) }), { folded: {}, t: en });
  const same = () => rows(...[1, 2].map((n) => row(n, { headRepo: "octo-org/paper" })));
  const first = rowPlaces(same(), places);
  assert.equal(rowPlaces(same(), places, first).trees, first.trees);
  assert.equal(rowPlaces(same(), [], first).trees.get(row(1).url).tree, null);
  const turned = rowPlaces(rows(row(1, { headRepo: "octo-org/paper" }), row(2, { headRepo: "octo-org/paper", branch: "fix/1" })), places, first);
  assert.equal(turned.trees.get(row(2).url).tree?.path, "/work/paper");
  assert.equal(rowPlaces(rows(row(1, { headRepo: "octo-org/paper" })), places, first).trees.size, 1);
}

// A long list doesn't look through every worktree for each of its rows.
{
  let looks = 0;
  const N = 60, trees = Array.from({ length: N }, (_, i) => ({ on: null, path: `/work/${i}`, get branch() { looks++; return `fix/${i}`; }, upstream: null, current: false, held: false }));
  const lines = prLines(model({ turn: group("turn", Array.from({ length: N }, (_, i) => row(i, { headRepo: "octo-org/paper" }))) }), { folded: {}, t: en });
  const { trees: got } = rowPlaces(lines, [{ on: null, root: "/work", current: false, remotes: [{ name: "origin", repo: "octo-org/paper" }], worktrees: trees }]);
  assert.equal(got.get(row(N - 1).url).tree.path, `/work/${N - 1}`);
  assert.ok(looks < N * 10, `${looks} looks for ${N} rows`);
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
  const failed = face(model({}, { state: "failed", detail: "no network", stale: true, accounts: [] }));
  assert.deepEqual([failed.dim, failed.count, failed.tip], [true, "", "Couldn't read the pull requests: no network"]);
  // Each account's own reason, once the accounts are known.
  const each = half.map((one, i) => ({ ...one, failed: ["HTTP 502", "HTTP 403"][i] }));
  assert.equal(face(model({}, { state: "failed", detail: "HTTP 502", stale: true, accounts: each })).tip, "Couldn't read octo-home: HTTP 502 · Couldn't read octo-work: HTTP 403");
  // One whose sign-in was refused says what to do about it.
  const refused = model({}, { stale: true, accounts: [{ ...half[0], failed: "HTTP 502" }, { ...half[1], failed: "gh: Bad credentials (HTTP 401)", signIn: true }] });
  assert.equal(face(refused).tip, "Couldn't read octo-home: HTTP 502 · Check the sign-in of octo-work, then refresh: gh: Bad credentials (HTTP 401)");
  assert.equal(prFace(refused, { t: ko }).tip, "octo-home 계정을 읽지 못했습니다: HTTP 502 · octo-work 계정의 로그인을 확인한 뒤 새로고침: gh: Bad credentials (HTTP 401)");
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
  assert.deepEqual([lines[5].label, lines[5].count, lines[5].side, lines[5].open], ["팀 요청", "3", "14일 넘게 갱신 없음 · 2개", false]);
  // Open, the quiet ones fold once more under the rest.
  const open = prLines(some, { folded: { team: false, waiting: true }, t: ko });
  assert.deepEqual(keys(open), ["group:turn", "empty:turn", "group:waiting", "group:team", "pr:3", "fold:team-quiet"]);
  assert.equal(open[3].side, "");
  assert.deepEqual(keys(prLines(some, { folded: { team: false, waiting: true, "team-quiet": false }, t: ko })).slice(-3), ["fold:team-quiet", "pr:4", "pr:5"]);
}

// Each team's requests are a group under its name, folded by itself, its quiet ones once more inside; those of
// no known team keep theirs after them.
{
  const shop = team("octo-org/shop", "Shop"), long = team("octo-org/shop-quiet", "Shop-quiet");
  const some = divided([[shop, [row(1)], [row(2)]], [long, [row(3)]]], { team: group("team", [row(4)]) });
  const shut = prLines(some, { folded: { turn: true }, t: ko });
  assert.deepEqual(keys(shut), ["group:turn", "group:team:octo-org/shop", "group:team:octo-org/shop-quiet", "group:team"]);
  assert.deepEqual(shut.slice(1).map((line) => [line.label, line.count, line.side, line.open]), [["Shop 팀", "2", "14일 넘게 갱신 없음 · 1개", false], ["Shop-quiet 팀", "1", "", false], ["팀 요청", "1", "", false]]);
  const open = prLines(some, { folded: { turn: true, [shut[1].id]: false }, t: en });
  assert.deepEqual(open.map((line) => line.kind), ["group", "group", "pr", "fold", "group", "group"]);
  assert.equal(open[3].open, false, "the quiet ones start shut");
  // What is quiet of one team folds apart from another team's group, whatever the two are called.
  const quiet = prLines(some, { folded: { turn: true, [shut[1].id]: false, [open[3].id]: false }, t: en });
  assert.deepEqual(quiet.map((line) => [line.kind, line.open]), [["group", false], ["group", true], ["pr", undefined], ["fold", true], ["pr", undefined], ["group", false], ["group", false]]);
  // Two shown with one name are both told by their organization.
  const twins = prLines(divided([[team("octo-corp/shop", "Shop"), [row(1)]], [shop, [row(2)]]]), { folded: {}, t: en });
  assert.deepEqual(twins.slice(-2).map((line) => line.label), ["octo-corp/shop", "octo-org/shop"]);
  // While an account shown wasn't asked for its requests, the numbers aren't known.
  const partial = prLines(divided([[shop, [row(1)], [row(2)]]], { turn: group("turn", [row(9)]) }, { partial: true }), { folded: {}, t: en });
  assert.deepEqual(partial.filter((line) => line.kind === "group").map((line) => [line.label, line.count, line.side]), [["Your turn", "1", ""], ["Shop team", "", ""], ["Team requests", "", ""], ["Bots", "", ""]]);
}

// Why the teams couldn't be read is on the header of the requests they leave without one; a team's own header has
// its whole name, which the header may cut.
{
  const failed = [{ login: "octo-home", detail: "no scope" }, { login: "octo-work", detail: "HTTP 502" }];
  const tipOf = (one, t, label) => prLines(one, { folded: {}, t }).find((line) => line.label === label).tip;
  const some = divided([[team("octo-org/shop", "Shop"), [row(1)]]], { team: { ...group("team", [row(4)]), failed } });
  assert.equal(tipOf(some, en, "Team requests"), "Couldn't read the teams of octo-home: no scope · Couldn't read the teams of octo-work: HTTP 502");
  assert.equal(tipOf(some, ko, "팀 요청"), "octo-home 계정의 팀을 읽지 못했습니다: no scope · octo-work 계정의 팀을 읽지 못했습니다: HTTP 502");
  assert.deepEqual([tipOf(some, en, "Shop team"), tipOf(some, en, "Your turn")], ["Shop team", ""]);
  assert.equal(tipOf(divided([], { team: { ...group("team", [row(4)]), failed: [] } }), en, "Team requests"), "");
}

// An account shown couldn't be read: a turn of none isn't known, so none is claimed, also past a
// search's page. An account that was read, shown alone, has none; and those read count.
{
  const accounts = [{ login: "octo-home", count: 1, failed: null }, { login: "octo-work", count: null, failed: "HTTP 502" }];
  const turnOf = (one, { only = null, folded = {}, t = en } = {}) => {
    const [head, next] = prLines(one, { only, folded, t });
    return [head.count, next?.kind === "empty" ? next.label : null];
  };
  const waiting = { waiting: group("waiting", [row(1)]) }, half = model(waiting, { stale: true, accounts });
  assert.deepEqual(turnOf(half), ["—", "Some accounts couldn't be checked"]);
  assert.deepEqual(turnOf(half, { t: ko }), ["—", "일부 계정을 확인하지 못했습니다"]);
  assert.deepEqual(turnOf(half, { folded: { turn: true } }), ["—", null]);
  assert.deepEqual(turnOf(half, { only: "octo-home" }), ["0", "Nothing is waiting for you"]);
  assert.deepEqual(turnOf(half, { only: "octo-work" }), ["—", "Some accounts couldn't be checked"]);
  assert.deepEqual(turnOf(model(waiting, { stale: true, accounts, over: [{ login: "octo-home", list: "mine", total: 80 }] })), ["—", "Some accounts couldn't be checked"]);
  assert.deepEqual(turnOf(model({ turn: group("turn", [row(2)]) }, { stale: true, accounts })), ["1", null]);
}

// Before a read has asked for them, the team requests and bots have a header that claims no number,
// also over a bot that asked the person directly, which is read already.
{
  const lines = prLines(model({ turn: group("turn", [row(1)]), bot: group("bot", [row(2)], [row(3)]) }, { partial: true }), { folded: { team: false }, t: en });
  assert.deepEqual(keys(lines), ["group:turn", "pr:1", "group:team", "group:bot"]);
  assert.deepEqual(lines.slice(2).map((line) => [line.count, line.side, line.open]), [["", "", false], ["", "", false]]);
  const open = prLines(model({ bot: group("bot", [row(2)]) }, { partial: true }), { folded: { bot: false }, t: en });
  assert.deepEqual([open.at(-2).count, keys(open).at(-1)], ["", "pr:2"]);
}

// Words stand in the list's place only when no pull request is there, whatever is folded away. One
// that couldn't be read is never said to have none.
{
  const instead = (one, { only = null, reading = false } = {}) => insteadOf(one, { only, reading, t: en });
  const none = { text: "No open pull requests", busy: false, failed: false };
  assert.deepEqual(instead(model()), none);
  assert.deepEqual(instead(model(), { reading: true }), { text: "Reading pull requests…", busy: true, failed: false });
  assert.deepEqual([instead(model({}, { state: "failed", detail: "offline", accounts: [] })).failed, instead(model({}, { state: "noGh" })).failed], [true, false]);
  assert.equal(instead(model({ turn: group("turn", [row(1)]) })), null);
  assert.equal(instead(model({}, { hidden: [row(1)] })), null);
  assert.equal(instead(model({}, { over: [{ login: "octo-home", list: "reviewed", total: 80 }] })), null);
  assert.equal(instead(model({}, { partial: true })), null, "the team requests may hold one");
  const accounts = [{ login: "octo-home", count: 0, failed: null }, { login: "octo-work", count: 0, failed: "HTTP 502" }];
  const half = model({}, { stale: true, accounts }), said = { text: "Couldn't read octo-work: HTTP 502", busy: false, failed: true };
  assert.deepEqual([instead(half), instead(half, { only: "octo-work" }), instead(half, { only: "octo-home" })], [said, said, none]);
}

// Each search past its page is one line to GitHub's page of that search, for that account, after the
// groups; the hidden ones fold at the very end.
{
  const over = [{ login: "octo-home", list: "assigned", total: 57 }, { login: "octo-work", list: "reviewed", total: 80 }];
  const lines = prLines(model({ team: group("team", [row(1)]) }, { over, hidden: [row(8)] }), { folded: { team: false }, t: en });
  assert.deepEqual(keys(lines), ["group:turn", "group:team", "pr:1", "more:octo-home:assigned", "more:octo-work:reviewed", "group:hidden"], "nothing says that no pull request waits");
  assert.deepEqual(lines.slice(3, 5).map((line) => line.label), ["octo-home: 57 assigned to you · See all on GitHub", "octo-work: 80 you reviewed · See all on GitHub"]);
  const page = new URL(lines[3].url);
  assert.deepEqual([page.origin + page.pathname, page.searchParams.get("q")], ["https://github.com/pulls", "is:pr is:open assignee:octo-home -author:octo-home archived:false sort:updated-desc"]);
  for (const t of [en, ko]) for (const list of ["mine", "direct", "assigned", "requested", "reviewed"]) {
    const { label } = prLines(model({}, { over: [{ login: "octo-home", list, total: 57 }] }), { folded: {}, t }).at(-1);
    assert.ok(label.startsWith("octo-home") && label.includes("57") && label.includes("GitHub"), label);
  }
  assert.deepEqual([lines[5].label, lines[5].count], ["Hidden PRs", "1"]);
  assert.equal(keys(prLines(model({}, { hidden: [row(8)] }), { folded: { hidden: false }, t: en })).at(-1), "pr:8");
}

// A title shown whole gives its row the lines it needs beside its own reason; the others stay 44 px.
{
  const shown = (one) => prLines(model({ turn: group("turn", [row(1), one]) }), { folded: {}, whole: one.url, t: en }).filter((line) => line.kind === "pr");
  const lines = shown(row(2, { title: "한 줄에 다 들어가지 않는 긴 제목을 ".repeat(5) }));
  assert.equal(lines[0].height, 44);
  assert.ok(lines[1].height > 44 + 18, String(lines[1].height));
  assert.deepEqual(lines.map((line) => line.whole), [false, true]);
  // 50 letters: about 390 px in a font of one width, which fit beside no reason but not beside this.
  const title = "Fix sidebar width when switching to the active tab";
  const heights = [null, { id: "threads", n: 2 }].map((reason) => shown(row(2, { title, reason }))[1].height);
  assert.deepEqual(heights, [44, 62]);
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

// A line is in view by its middle, and one that is gone hands over to the pull request in its place
// or right above it, else to the closest line that takes a press.
{
  const lines = ["group", "pr", "pr", "group", "empty"].map((kind, i) => ({ kind, key: String(i), height: 40 }));
  assert.deepEqual([19, 21, 0].map((scroll) => lineShown(lines, 0, scroll, 100)), [true, false, true]);
  assert.deepEqual([lineShown(lines, 2, 0, 100), lineShown(lines, 2, 0, 99)], [true, false]);
  assert.deepEqual([1, 3, 4, 9].map((i) => lineNear(lines, i)), [1, 2, 3, 3]);
  assert.equal(lineNear([], 3), -1);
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
