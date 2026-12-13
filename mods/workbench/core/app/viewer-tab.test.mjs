// node --test: what a new tab's editor pane is given when it opens, and where the tab goes, without Herdr.
import { test } from "node:test";
import assert from "node:assert/strict";
import { handoffFile, handoffFrom, tabProps, viewerTabOf, tabName, placeAfter, newTabOf, ownTab, unplacedNotice, placeTab, placeNow } from "./viewer-tab.js";
import { editorKeyOf } from "./editor-start.js";
import { translator } from "../i18n/i18n.js";
import { machineOf } from "./machine.js";

const NOW = 1_800_000_000_000;
const FILE = "/work/notes/plan.md";
const EDIT = { disk: "# Plan\n", text: "# Plan!\n" };
// A handoff file as builds before drafts wrote it for a new tab (`at` in seconds).
const handoffOf = ({ id, file = FILE, edit = EDIT, at = NOW / 1000 }) => JSON.stringify({ id, file, at, edit });

test("a handoff an older build wrote for a new tab gives that tab the file and its edits", () => {
  assert.deepEqual(handoffFrom(handoffOf({ id: "1800000000000-500000000" }), { id: "1800000000000-500000000", now: NOW + 300 }), { file: FILE, edit: EDIT });
  assert.equal(handoffFile("1800000000000-500000000"), "handoff-1800000000000-500000000.json");
});

test("a conflict bar and a Korean path with quotes come through intact", () => {
  const file = '/work/내 문서/it\'s "final" a\\b 계획.md';
  const edit = { disk: "one\n", text: "mine\n", bar: { kind: "conflict", disk: "theirs\n" } };
  assert.deepEqual(handoffFrom(handoffOf({ id: "a1", file, edit }), { id: "a1", now: NOW }), { file, edit });
});

test("an old handoff is not taken, so a tab that comes back later does not take edits again", () => {
  const text = handoffOf({ id: "a1" });
  assert.notEqual(handoffFrom(text, { id: "a1", now: NOW + 20_000 }), null);
  assert.equal(handoffFrom(text, { id: "a1", now: NOW + 10 * 60_000 }), null);
});

test("a handoff for another tab is not taken", () => {
  assert.equal(handoffFrom(handoffOf({ id: "a1" }), { id: "b2", now: NOW }), null);
});

test("a new tab's props name its file and its editor id, and say the pane is alone in its tab", () => {
  const props = tabProps({ file: FILE, editor: "e1-x" });
  assert.deepEqual(props, { file: FILE, viewerTab: true, editor: "e1-x" });
  assert.deepEqual(viewerTabOf(props), { file: FILE, handoff: null });
  assert.equal(editorKeyOf(props), "e1-x", "its drafts and tabs are kept under its own id");
  // Two tabs of the same file from the same space are two panes with their own storage.
  assert.notEqual(editorKeyOf(tabProps({ file: FILE, space: "s1", editor: "e1-x" })), editorKeyOf(tabProps({ file: FILE, space: "s1", editor: "e1-y" })));
  // A new tab carries no handoff: unsaved edits go as a draft under its id.
  assert.equal("handoff" in tabProps({ file: FILE, handoff: "a1", editor: "e1-x" }), false);
});

test("the props of a tab saved before still name its handoff", () => {
  assert.deepEqual(viewerTabOf({ file: FILE, viewerTab: true, handoff: "a1" }), { file: FILE, handoff: "a1" });
});

test("a tab opened from a remote space's editor pane reads from the same machine", () => {
  const spaces = [{ id: "sp1", machine: null, tabs: [] }, { id: "linux-box/sp2", machine: "linux-box", tabs: [] }];
  const props = tabProps({ file: "/home/me/a.md", space: "sp2", editor: "e1-x" });
  assert.equal(props.space, "sp2");
  assert.deepEqual(machineOf(props, spaces), { machine: "linux-box", remote: true });
});

test("a tab opened from a pane without a space value has none either", () => {
  assert.equal("space" in tabProps({ file: FILE, space: null, editor: "e1-x" }), false);
  assert.equal("space" in tabProps({ file: FILE, editor: "e1-x" }), false);
});

test("the props of an editor pane beside a conversation are not those of a pane alone in its tab", () => {
  for (const props of [null, undefined, {}, { file: FILE }, { file: FILE, handoff: "a1" }]) {
    assert.equal(viewerTabOf(props), null, JSON.stringify(props));
  }
});

test("a handoff id that could reach outside the data folder is dropped", () => {
  assert.deepEqual(viewerTabOf({ file: FILE, viewerTab: true, handoff: "../escape" }), { file: FILE, handoff: null });
});

test("the tab is named by the file, as the header names it", () => {
  assert.equal(tabName("/work/notes/계획 v2.md"), "계획 v2.md");
});

const tab = (id, index) => ({ id, index, name: String(index) });
const space = (id, tabs) => ({ id, index: 1, name: id, tabs });
const BEFORE = [
  space("s1", [tab("t1", 1), tab("t2", 2), tab("t3", 3)]),
  space("s2", [tab("u1", 1)]),
];

test("the new tab goes after the tab the opener is in, named by its id, in the same space", () => {
  assert.deepEqual(placeAfter(BEFORE, { space: "s1", tab: "t2" }), { space: "s1", tab: "t2" });
  assert.deepEqual(placeAfter(BEFORE, { space: "s2", tab: "u1" }), { space: "s2", tab: "u1" });
});

test("without a known tab there is no place to put the new one", () => {
  assert.equal(placeAfter(BEFORE, null), null);
  assert.equal(placeAfter(BEFORE, { space: "s1", tab: "gone" }), null);
  assert.equal(placeAfter(BEFORE, { space: "gone", tab: "t2" }), null);
});

test("the tab that tab.new made is the one the space did not have before", () => {
  const after = [space("s1", [tab("t1", 1), tab("t2", 2), tab("t3", 3), tab("t9", 4)]), BEFORE[1]];
  assert.equal(newTabOf(BEFORE, after, "s1"), "t9");
});

test("no new tab yet, or one only in another space, is not taken for it", () => {
  assert.equal(newTabOf(BEFORE, BEFORE, "s1"), null);
  const elsewhere = [BEFORE[0], space("s2", [tab("u1", 1), tab("u2", 2)])];
  assert.equal(newTabOf(BEFORE, elsewhere, "s1"), null);
});

test("a new tab that never shows up in spaces() is announced by its name, not left silent", () => {
  const notice = unplacedNotice(FILE, translator("ko"));
  assert.equal(notice.level, "warning");
  assert.match(notice.title, /새 탭/);
  assert.match(notice.body, /plan\.md/);
});

test("the unplaced-tab notice in both languages names the tab by its file name", () => {
  assert.deepEqual(unplacedNotice(FILE, translator("ko")), {
    title: "새 탭으로 넘어가지 못했습니다",
    body: "'plan.md' 탭은 열었지만 지금 탭 바로 뒤로 옮기거나 보여 주지 못했습니다. 탭 막대에서 고르세요.",
    level: "warning",
  });
  assert.deepEqual(unplacedNotice(FILE, translator("en")), {
    title: "Couldn't switch to the new tab",
    body: "The 'plan.md' tab was opened but couldn't be moved right after this tab or shown. Pick it from the tab bar.",
    level: "warning",
  });
});

test("a pane alone in its tab renames the shown tab only when an editor pane is in it", () => {
  const panes = [
    { pane: "p1", terminal: "x1", tab: "t1", title: "zsh" },
    { pane: "p9", terminal: null, mod: "workbench", tab: "t9", title: "Workbench" },
  ];
  const records = { git: {} };
  assert.equal(ownTab({ space: "s1", tab: "t9" }, panes, records), "t9");
  assert.equal(ownTab({ space: "s1", tab: "t1" }, panes, records), null);
  assert.equal(ownTab(null, panes, records), null);
  // A tab of a git screen of this mod is not renamed.
  assert.equal(ownTab({ space: "s1", tab: "t9" }, panes, { git: { p9: { root: null, on: null, mod: "workbench" } } }), null);
  // A viewers' record some builds left is not read.
  assert.equal(ownTab({ space: "s1", tab: "t9" }, panes, { git: {}, viewers: {} }), "t9");
});

test("a missing or broken handoff is ignored", () => {
  for (const broken of [null, undefined, "", "not json", "null", "[]", '{"id":"a1"', "7"]) {
    assert.equal(handoffFrom(broken, { id: "a1", now: NOW }), null, String(broken));
  }
  const noFile = JSON.stringify({ id: "a1", at: NOW / 1000, edit: EDIT });
  assert.equal(handoffFrom(noFile, { id: "a1", now: NOW }), null);
  const relative = JSON.stringify({ id: "a1", at: NOW / 1000, file: "notes/plan.md", edit: EDIT });
  assert.equal(handoffFrom(relative, { id: "a1", now: NOW }), null);
});

test("placeTab says whether the new tab was moved and shown, refused, or never listed", async () => {
  const before = [{ id: "s1", tabs: [{ id: "t1", index: 1 }] }];
  const after = [{ id: "s1", tabs: [{ id: "t1", index: 1 }, { id: "t9", index: 2 }] }];
  const place = { space: "s1", tab: "t1" };
  const ran = [];
  const ok = { spaces: () => after, run: (command, args) => ran.push([command, args]), sleep: async () => {} };
  assert.equal(await placeTab(ok, { before, place }), "placed");
  assert.deepEqual(ran, [["tab.move", { id: "t9", index: 2 }], ["tab.select", { id: "t9" }]]);
  for (const refused of ["tab.move", "tab.select"]) {
    const run = (command) => { if (command === refused) throw new Error("refused"); };
    assert.equal(await placeTab({ ...ok, run }, { before, place }), "refused");
  }
  assert.equal(await placeTab({ ...ok, spaces: () => before }, { before, place }), "missing");
});

test("placeTab finds the tab it goes after again just before moving: a tab closed before it still leaves the new tab right after it", async () => {
  const before = [space("s1", [tab("a", 1), tab("t1", 2), tab("c", 3)])];
  const after = [space("s1", [tab("t1", 1), tab("c", 2), tab("t9", 3)])];
  const ran = [];
  const host = { spaces: () => after, run: (command, args) => ran.push([command, args]), sleep: async () => {} };
  assert.equal(await placeTab(host, { before, place: { space: "s1", tab: "t1" } }), "placed");
  assert.deepEqual(ran, [["tab.move", { id: "t9", index: 2 }], ["tab.select", { id: "t9" }]]);
});

test("a new tab listed before the tab it goes after moves to that tab's place, which it leaves to the new tab", async () => {
  const before = [space("s1", [tab("t1", 1), tab("t2", 2)])];
  const after = [space("s1", [tab("t9", 1), tab("t1", 2), tab("t2", 3)])];
  const ran = [];
  const host = { spaces: () => after, run: (command, args) => ran.push([command, args]), sleep: async () => {} };
  assert.equal(await placeTab(host, { before, place: { space: "s1", tab: "t1" } }), "placed");
  assert.deepEqual(ran[0], ["tab.move", { id: "t9", index: 2 }]);
});

test("placeTab moves nothing once the tab it goes after is gone, and says the tab is not placed", async () => {
  const before = [space("s1", [tab("t1", 1), tab("t2", 2)])];
  const after = [space("s1", [tab("t2", 1), tab("t9", 2)])];
  const ran = [];
  const host = { spaces: () => after, run: (command, args) => ran.push([command, args]), sleep: async () => {} };
  assert.equal(await placeTab(host, { before, place: { space: "s1", tab: "t1" } }), "missing");
  assert.deepEqual(ran, []);
});

test("placeNow places in one try, without waiting, and says null while spaces() does not list the new tab yet", () => {
  const before = [space("s1", [tab("t1", 1)])];
  const place = { space: "s1", tab: "t1" };
  const ran = [];
  const run = (command, args) => ran.push([command, args]);
  assert.equal(placeNow(before, run, { before, place }), null);
  assert.deepEqual(ran, []);
  assert.equal(placeNow([space("s1", [tab("t1", 1), tab("t9", 2)])], run, { before, place }), "placed");
  assert.deepEqual(ran, [["tab.move", { id: "t9", index: 2 }], ["tab.select", { id: "t9" }]]);
});

test("placeTab looks for the new tab only as long as it is given", async () => {
  const before = [space("s1", [tab("t1", 1)])];
  let waited = 0;
  let asked = 0;
  const host = { spaces: () => { asked++; return before; }, run: () => {}, sleep: async (ms) => { waited += ms; } };
  assert.equal(await placeTab(host, { before, place: { space: "s1", tab: "t1" }, wait: 200 }), "missing");
  assert.ok(waited <= 250, String(waited));
  assert.ok(asked <= 5, String(asked));
});


// A host whose focused() names the tab the user is on; `switchOn` names a command after which
// the user is on another tab.
function guardedHost({ focus = { space: "s1", tab: "t1" }, switchOn = null } = {}) {
  const ran = [];
  let shown = focus;
  return {
    ran,
    pick: (tab) => { shown = tab ? { space: "s1", tab } : null; },
    spaces: () => [space("s1", [tab("t1", 1), tab("t2", 2), tab("t9", 3)])],
    run: (command, args) => {
      ran.push([command, args]);
      if (command === switchOn) shown = { space: "s1", tab: "t2" };
    },
    focused: () => shown,
    sleep: async () => {},
  };
}
const GUARDED = { before: [space("s1", [tab("t1", 1), tab("t2", 2)])], place: { space: "s1", tab: "t1" } };

test("given focused(), placeTab places the tab while the clicked tab is still the shown one", async () => {
  const host = guardedHost();
  assert.equal(await placeTab(host, GUARDED), "placed");
  assert.deepEqual(host.ran, [["tab.move", { id: "t9", index: 2 }], ["tab.select", { id: "t9" }]]);
});

test("given focused(), placeTab runs neither command once the user is on another tab, or on none, and says the tab is left", async () => {
  for (const picked of ["t2", null]) {
    const host = guardedHost();
    host.pick(picked);
    assert.equal(await placeTab(host, GUARDED), "left", String(picked));
    assert.deepEqual(host.ran, [], String(picked));
  }
  const elsewhere = guardedHost({ focus: { space: "s2", tab: "t1" } });
  assert.equal(await placeTab(elsewhere, GUARDED), "left");
  assert.deepEqual(elsewhere.ran, []);
});

test("given focused(), placeTab looks again before tab.select: a tab the user picked after the move stays picked", async () => {
  const host = guardedHost({ switchOn: "tab.move" });
  assert.equal(await placeTab(host, GUARDED), "left");
  assert.deepEqual(host.ran, [["tab.move", { id: "t9", index: 2 }]]);
  assert.deepEqual(host.focused(), { space: "s1", tab: "t2" });
});

test("without focused(), placeTab places the tab whichever tab is shown, as an editor pane's new tab does", async () => {
  const host = guardedHost();
  host.pick("t2");
  delete host.focused;
  assert.equal(await placeTab(host, GUARDED), "placed");
  assert.deepEqual(host.ran, [["tab.move", { id: "t9", index: 2 }], ["tab.select", { id: "t9" }]]);
});
