// node --test: closing an editor pane's file tabs: the tab menu, the tabs still asked about
// after an answer, and the pane closed with the last tab.
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { tabMenu, askedAfter, besideProps, pressOf, paneToClose } from "./tab-close.js";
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

test("the tab menu lists this, other, all, left and right closes, a line, then Keep Tab Open", () => {
  assert.deepEqual(shape(tabMenu(three, 2, en)), [
    ["Close Tab", "this", false, false],
    ["Close Other Tabs", "others", false, false],
    ["Close All Tabs", "all", false, false],
    ["Close Tabs to the Left", "left", false, false],
    ["Close Tabs to the Right", "right", false, false],
    ["Keep Tab Open", "keep", true, true],
  ]);
  assert.deepEqual(tabMenu(three, 2, ko).map((it) => it.label), [
    "탭 닫기", "다른 탭 닫기", "모든 탭 닫기", "왼쪽 탭 닫기", "오른쪽 탭 닫기", "탭을 열린 상태로 유지",
  ]);
});

test("a close with no tab to take is disabled, and Keep Tab Open is there for the preview only", () => {
  const disabled = (pane, id) => tabMenu(pane, id, en).filter((it) => it.disabled).map((it) => it.value);
  assert.deepEqual(disabled(three, 1), ["left", "keep"]);
  assert.deepEqual(disabled(three, 3), ["right"]);
  assert.deepEqual(disabled(paneOf([{ id: 5, file: "/w/a.js", pinned: false }], 5), 5), ["others", "left", "right"]);
  assert.deepEqual(disabled(three, 7), ["this", "others", "all", "left", "right", "keep"]);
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
