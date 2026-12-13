// node --test: an editor pane's file tabs: the tab menu, the tabs still asked about
// after an answer, and the pane closed with the last tab.
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { tabMenu, liveMenu, askedAfter, besideProps, pressOf, paneToClose, TAB_FILE_ACTIONS } from "./tab-close.js";
import { MENUS } from "./file-menus.js";
import { FILE_ACTIONS } from "../shared/file-actions.js";
import { registerTab } from "./focus-repo.js";
import { familyOf } from "../../../core/app/pane-family.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en");
const ko = translator("ko");
const paneOf = (tabs, active) => ({ tabs, active, next: 9 });
// Three tabs: a and b pinned, c the preview.
const three = paneOf([
  { id: 1, file: "/w/a.js", pinned: true },
  { id: 2, file: "/w/b.js", pinned: true },
  { id: 3, file: "/w/c.js", pinned: false },
], 2);
const shape = (items) => items.map((it) => [it.label, it.value, it.disabled, it.rule === true]);

// This Mac's window and file, as the editor pane hands them (openTabMenu).
const MAC = { remote: false, platform: "macos" };

test("a tab's menu on this Mac: the closes, Copy Path, Keep Tab Open, the places, then Diff and History", () => {
  assert.deepEqual(shape(tabMenu(three, 2, en, MAC)), [
    ["Close Tab", "this", false, false],
    ["Close Other Tabs", "others", false, false],
    ["Close All Tabs", "all", false, false],
    ["Close Tabs to the Left", "left", false, false],
    ["Close Tabs to the Right", "right", false, false],
    ["Copy Path", "path", false, true],
    ["Keep Tab Open", "keep", true, true],
    ["Select File in Files Panel", "revealInFiles", false, true],
    ["Reveal in Finder", "reveal", false, false],
    ["Open in Associated Application", "defaultApp", false, false],
    ["Compare with Same Repository Version", "diff", true, true],
    ["Show History", "history", true, false],
  ]);
  assert.deepEqual(tabMenu(three, 2, ko, MAC).map((it) => it.label), [
    "탭 닫기", "다른 탭 닫기", "모든 탭 닫기", "왼쪽 탭 닫기", "오른쪽 탭 닫기", "경로 복사", "탭을 열린 상태로 유지",
    "파일 패널에서 파일 선택", "Finder에서 표시", "연결된 애플리케이션에서 열기", "동일한 저장소 버전과 비교", "기록 표시",
  ]);
});

test("a close with no tab to take is disabled, and Keep Tab Open is on for the preview only", () => {
  const disabled = (pane, id) => tabMenu(pane, id, en, MAC, { diff: true, repo: true }).filter((it) => it.disabled).map((it) => it.value);
  assert.deepEqual(disabled(three, 1), ["left", "keep"]);
  assert.deepEqual(disabled(three, 3), ["right"]);
  assert.deepEqual(disabled(paneOf([{ id: 5, file: "/w/a.js", pinned: false }], 5), 5), ["others", "left", "right"]);
  assert.deepEqual(disabled(three, 7), ["this", "others", "all", "left", "right", "keep"]);
});

test("Finder and the default app are left out for another machine's file and one whose machine is not known", () => {
  const values = (place) => tabMenu(three, 2, en, place).map((it) => it.value);
  const elsewhere = ["this", "others", "all", "left", "right", "path", "keep", "revealInFiles", "diff", "history"];
  assert.deepEqual(values({ remote: true, platform: "macos" }), elsewhere);
  assert.deepEqual(values({ remote: null, platform: "macos" }), elsewhere);
  assert.deepEqual(values({}), elsewhere);
});

test("Diff and History turn on with the git facts, and the rows stay the same for the menu's live update", () => {
  const rows = (git) => tabMenu(three, 2, en, MAC, git);
  const on = (git) => rows(git).filter((it) => ["diff", "history"].includes(it.value) && !it.disabled).map((it) => it.value);
  assert.deepEqual(on({}), []);
  assert.deepEqual(on({ diff: true, repo: true }), ["diff", "history"]);
  assert.deepEqual(on({ diff: false, repo: true }), ["history"]);
  assert.deepEqual(on({ diff: false, repo: false }), []);
  const first = rows({}).map((it) => it.value);
  for (const git of [{ diff: true, repo: true }, { diff: false, repo: true }, { diff: false, repo: false }]) {
    assert.deepEqual(rows(git).map((it) => it.value), first, JSON.stringify(git));
  }
});

test("the open menu's Diff and History turn on once the git facts are read, whichever comes first", () => {
  const on = (rows) => rows.filter((it) => ["diff", "history"].includes(it.value) && !it.disabled).map((it) => it.value);
  const rowsOf = (git) => tabMenu(three, 2, en, MAC, git);
  // The menu opens, then the facts come.
  const late = liveMenu(rowsOf), sent = [];
  assert.deepEqual(on(late.rows()), []);
  late.open((rows) => sent.push(on(rows)));
  assert.deepEqual(sent, [], "nothing is sent before the facts are read");
  late.settle({ diff: true, repo: true });
  assert.deepEqual(sent, [["diff", "history"]]);
  // The facts come before the menu has opened: the menu opens with them, and is sent them too.
  const early = liveMenu(rowsOf), got = [];
  early.settle({ diff: false, repo: true });
  assert.deepEqual(on(early.rows()), ["history"]);
  early.open((rows) => got.push(on(rows)));
  assert.deepEqual(got, [["history"]]);
});

test("every file pick of the tab menu is one file-actions.js carries out, and is in the tab menu", () => {
  for (const id of TAB_FILE_ACTIONS) {
    assert.ok(FILE_ACTIONS.includes(id), id);
    assert.ok(MENUS.tab.includes(id), id);
  }
});

test("after an answer, the tabs clean by now close and the unsaved ones are asked about in order", () => {
  const unsaved = (id) => id === 2 || id === 4;
  const four = paneOf([...three.tabs, { id: 4, file: "/w/d.js", pinned: true }], 1);
  assert.deepEqual(askedAfter(four, [1, 2, 3, 4], unsaved), { close: [3], ask: [2, 4] });
  assert.deepEqual(askedAfter(four, [2], unsaved), { close: [], ask: [] });
  // A tab closed meanwhile drops out.
  assert.deepEqual(askedAfter(paneOf(four.tabs.filter((t) => t.id !== 4), 1), [1, 4, 3], unsaved), { close: [3], ask: [] });
});

// Herdr's panes() for one tab "t1": a terminal (the conversation) and mod panes.
const term = (pane, tab = "t1") => ({ pane, terminal: `term-${pane}`, tab, title: "zsh", name: null, focused: false, zoomed: false });
const modPane = (pane, tab = "t1") => ({ pane, terminal: null, mod: "workbench", tab, title: "Workbench", name: null, focused: true, zoomed: false });
const beside = { file: "/w/a.js", space: "s1", conversation: "p1", id: "1765400000-beside-42" };

test("only an editor pane split beside a conversation counts as beside", () => {
  assert.equal(besideProps(beside), true);
  assert.equal(besideProps({ file: "/w/a.js", viewerTab: true }), false);
  assert.equal(besideProps({}), false);
  assert.equal(besideProps(null), false);
  assert.equal(besideProps({ file: "/w/a.js", conversation: "p1" }), false);
});

// The press in tab "t1" and the close after it, panes() read at each.
const closing = (atPress, atClose, props = beside) =>
  paneToClose({ props, press: pressOf({ focused: { tab: "t1", pane: null }, panes: atPress }), panes: atClose });

test("the last tab closes a beside pane while its Herdr tab holds another pane", () => {
  const panes = [term("p1"), modPane("p2"), term("p9", "t2")];
  assert.deepEqual(pressOf({ focused: { tab: "t1", pane: "p2" }, panes }), { tab: "t1", pane: "p2" });
  assert.equal(closing(panes, panes), "p2");
  // Another tab's pane of this mod does not count.
  assert.equal(closing([...panes, modPane("p8", "t2")], [...panes, modPane("p8", "t2")]), "p2");
});

test("the pane stays when it is its tab's only pane, not beside, or not told apart", () => {
  // The conversation closed: the editor pane is the tab's only pane.
  const alone = [modPane("p2"), term("p9", "t2")];
  assert.equal(closing(alone, alone), null);
  // A viewer tab and a layout's block.
  const panes = [term("p1"), modPane("p2")];
  assert.equal(closing(panes, panes, { file: "/w/a.js", viewerTab: true }), null);
  assert.equal(closing(panes, panes, {}), null);
  // Two editor panes in the tab: which one is this is not known.
  const two = [...panes, modPane("p3")];
  assert.equal(closing(two, two), null);
  // No tab was focused in the press.
  assert.deepEqual(pressOf({ focused: null, panes }), { tab: null, pane: null });
  assert.equal(paneToClose({ props: beside, press: pressOf({ focused: null, panes }), panes }), null);
});

test("a pane of this mod beside it keeps it, whatever the git screens' record says", () => {
  const panes = [term("p1"), modPane("p2"), modPane("p3")];
  const records = { git: { p3: { root: "/r", on: null, claim: "c", mod: "workbench" } } };
  assert.equal(familyOf(panes[2], records), "git");
  assert.equal(closing(panes, panes), null);
});

test("a git screen that recorded the editor pane as its own is never closed for it", () => {
  // The git screen G is split beside the terminal while only the editor pane E is listed: its
  // guess (focus-repo.js paneBeside) records E as the git screen, and G reads as unrecorded.
  const e = modPane("e"), g = modPane("g");
  const found = registerTab({}, { props: { root: "/repo", view: "compare", beside: "p1", claim: "g1", existing: [] }, panes: [term("p1"), e] });
  assert.equal(found.pane, "e");
  const panes = [term("p1"), e, g];
  assert.equal(familyOf(e, { git: found.record }), "git");
  assert.equal(familyOf(g, { git: found.record }), "viewer");
  assert.equal(closing(panes, panes), null);
  // G opened between the press and the close.
  assert.equal(closing([term("p1"), e], panes), null);
});

test("a pane that left its tab after the press takes no other screen with it", () => {
  // At the press E is the one pane of this mod in t1; by the close it is in t2, and a git
  // screen is the one pane of this mod left beside the terminal in t1.
  const atPress = [term("p1"), modPane("e")];
  const atClose = [term("p1"), modPane("g"), modPane("e", "t2"), term("p9", "t2")];
  assert.equal(closing(atPress, atClose), null);
  // A pane of this mod that is gone by the close is not closed either.
  assert.equal(closing(atPress, [term("p1")]), null);
});
