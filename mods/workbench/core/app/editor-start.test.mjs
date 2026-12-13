// node --test: an editor pane's key from its props, the tabs it starts with, the cursor line kept
// for each tab, and the list of open panes' keys (no app).
import { test } from "node:test";
import assert from "node:assert/strict";
import { RESTORE_KEY, editorId, editorKeyOf, paneStart, opensInEditor, startTabs, readStored, keepRestore, lineOf, liveKeys, withLive, withoutLive } from "./editor-start.js";
import { noTabs, openPreview, openPinned, restoreText } from "../domain/editor-tabs.js";

test("a new pane's editor id differs by time and by chance, and holds only id characters", () => {
  const ids = [editorId(1765400000000, 0.5), editorId(1765400000000, 0.25), editorId(1765400000001, 0.5)];
  assert.equal(new Set(ids).size, 3);
  for (const id of ids) assert.match(id, /^[A-Za-z0-9_-]+$/);
  assert.equal(RESTORE_KEY, "editor-tabs");
});

test("the key is the editor prop, else the old beside pane's opening id, else the old viewer tab's props", () => {
  assert.equal(editorKeyOf({ file: "/w/a.md", space: "s1", conversation: "p7", id: "1-beside-2", editor: "e1-x" }), "e1-x");
  assert.equal(editorKeyOf({ file: "/w/a.md", viewerTab: true, editor: "e1-y" }), "e1-y");
  assert.equal(editorKeyOf({ file: "/w/a.md", space: "s1", conversation: "p7", id: "1-beside-2" }), "beside:1-beside-2");
  // An old viewer tab: the same props give the same key in any key order, other props another.
  const tab = editorKeyOf({ file: "/w/a.md", viewerTab: true, space: "s1" });
  assert.equal(tab, 'tab:[["file","/w/a.md"],["space","s1"],["viewerTab",true]]');
  assert.equal(editorKeyOf({ space: "s1", viewerTab: true, file: "/w/a.md" }), tab);
  assert.notEqual(editorKeyOf({ file: "/w/b.md", viewerTab: true, space: "s1" }), tab);
  assert.notEqual(editorKeyOf({ file: "/w/a.md", viewerTab: true, handoff: "h1", space: "s1" }), tab);
});

test("a layout block, a pane without props and an editor prop that is no id keep nothing", () => {
  for (const props of [{}, null, undefined, [], "x", { file: "/w/a.md" }, { file: "/w/a.md", space: "s1" }]) {
    assert.equal(editorKeyOf(props), null, JSON.stringify(props));
  }
  // A beside pane without its opening id, a viewer tab without its file.
  assert.equal(editorKeyOf({ file: "/w/a.md", conversation: "p7" }), null);
  assert.equal(editorKeyOf({ file: "/w/a.md", conversation: "p7", id: "" }), null);
  assert.equal(editorKeyOf({ viewerTab: true }), null);
  // An editor prop given wins even when it is unusable: the pane keeps nothing rather than
  // mixing its storage with another pane's.
  for (const editor of ["", "a/b", "../x", 7, null]) {
    assert.equal(editorKeyOf({ file: "/w/a.md", conversation: "p7", id: "1-beside-2", editor }), null, String(editor));
  }
});

test("a pane with a restore text starts with its tabs, active tab and lines, not the props' file", () => {
  let pane = openPinned(noTabs(), "/w/a.md");
  pane = openPinned(pane, "/w/b.md");
  pane = openPreview(pane, "/w/c.md");
  const stored = restoreText({ ...pane, active: 2 }, { "/w/b.md": 40, "/w/c.md": 3 });
  assert.deepEqual(startTabs({ stored: { text: stored }, file: "/w/a.md" }), {
    pane: {
      tabs: [{ id: 1, file: "/w/a.md", pinned: true }, { id: 2, file: "/w/b.md", pinned: true }, { id: 3, file: "/w/c.md", pinned: false }],
      active: 2, next: 4,
    },
    lines: { "/w/b.md": 40, "/w/c.md": 3 },
    keeps: true,
  });
  // Every tab closed before the restart: none comes back, the props' file included.
  assert.deepEqual(startTabs({ stored: { text: restoreText(noTabs(), {}) }, file: "/w/a.md" }), { pane: { tabs: [], active: null, next: 1 }, lines: {}, keeps: true });
});

test("a pane without a restore text, or with one that is not, opens the props' file pinned", () => {
  const first = { pane: { tabs: [{ id: 1, file: "/w/a.md", pinned: true }], active: 1, next: 2 }, lines: {}, keeps: true };
  assert.deepEqual(startTabs({ stored: null, file: "/w/a.md" }), first);
  for (const stored of ["", "not json", '{"v":2,"tabs":[],"active":null,"lines":{}}', '{"v":1,"tabs":[{"file":"/w/x.md","pinned":true}],"active":"/w/y.md","lines":{}}']) {
    assert.deepEqual(startTabs({ stored: { text: stored }, file: "/w/a.md" }), first, stored);
  }
  assert.deepEqual(startTabs({ stored: { text: null }, file: "/w/a.md" }), first, "no restore text yet");
  assert.deepEqual(startTabs({ stored: null, file: null }), { pane: { tabs: [], active: null, next: 1 }, lines: {}, keeps: true });
});

test("the cursor's line counts the line ends before it", () => {
  const text = "ab\ncd\n\nef";
  assert.equal(lineOf(text, 0), 1);
  assert.equal(lineOf(text, 2), 1, "on the line end itself");
  assert.equal(lineOf(text, 3), 2);
  assert.equal(lineOf(text, 7), 4);
  assert.equal(lineOf(text, 99), 4, "past the end: the last line");
  assert.equal(lineOf("", 0), 1);
  assert.equal(lineOf("a\r\nb", 3), 2, "a CRLF line end is one line end");
});

test("the open panes are those of this run: a key another run left behind is none", () => {
  assert.deepEqual(withLive(undefined, "e1", "r2"), { e1: "r2" });
  assert.deepEqual(withLive({ e1: "r2" }, "e2", "r2"), { e1: "r2", e2: "r2" });
  // A key left by the run before (a pane closed without its close, then a restart) goes when
  // a pane of this run joins, and never counts as open.
  assert.deepEqual(withLive({ e1: "r1", e2: "r2" }, "e3", "r2"), { e2: "r2", e3: "r2" });
  assert.deepEqual(liveKeys({ e1: "r1", e2: "r2" }, "r2"), ["e2"]);
  assert.deepEqual(withLive({ e1: "r1" }, "e1", "r2"), { e1: "r2" }, "the same pane started again");
  assert.deepEqual(withLive({ e1: "r2" }, null, "r2"), { e1: "r2" });
  assert.deepEqual(withoutLive({ e1: "r2", e2: "r2" }, "e1"), { e2: "r2" });
  assert.deepEqual(withoutLive({ e2: "r2" }, "e1"), { e2: "r2" });
  for (const value of [["e1"], "e1", null, { e1: true }]) assert.deepEqual(liveKeys(value, "r2"), [], JSON.stringify(value));
});

// The props Herdr kept from panes and tabs of before come back unchanged after an update; each
// kind opens as an editor pane with its file as the first tab, or as none.
test("a pane beside a conversation from before keeps its opening id and opens its file pinned", () => {
  const start = paneStart({ file: "/w/a.md", space: "s1", conversation: "p7", id: "1-beside-2" });
  assert.deepEqual(start, { key: "beside:1-beside-2", file: "/w/a.md", handoff: null, ownTab: false });
  assert.deepEqual(startTabs({ stored: null, file: start.file }).pane, { tabs: [{ id: 1, file: "/w/a.md", pinned: true }], active: 1, next: 2 });
});

test("a tab of before keeps its props as its key, opens its file pinned and takes its handoff", () => {
  assert.deepEqual(paneStart({ file: "/w/a.md", viewerTab: true, handoff: "h1", space: "s1" }), {
    key: 'tab:[["file","/w/a.md"],["handoff","h1"],["space","s1"],["viewerTab",true]]',
    file: "/w/a.md", handoff: "h1", ownTab: true,
  });
  assert.deepEqual(paneStart({ file: "/w/a.md", viewerTab: true }), { key: 'tab:[["file","/w/a.md"],["viewerTab",true]]', file: "/w/a.md", handoff: null, ownTab: true });
  // A handoff id that could name another path is none.
  assert.equal(paneStart({ file: "/w/a.md", viewerTab: true, handoff: "../x" }).handoff, null);
  // A tab opened now carries its editor id, which is its key.
  assert.deepEqual(paneStart({ file: "/w/a.md", viewerTab: true, editor: "e1-y", space: "s1" }), { key: "e1-y", file: "/w/a.md", handoff: null, ownTab: true });
});

test("a layout block, with no props or a start file alone, keeps nothing and opens empty or on its file", () => {
  for (const props of [{}, null, undefined, "x", []]) {
    assert.deepEqual(paneStart(props), { key: null, file: null, handoff: null, ownTab: false }, JSON.stringify(props));
  }
  assert.deepEqual(startTabs({ stored: null, file: paneStart({}).file }).pane, { tabs: [], active: null, next: 1 });
  assert.deepEqual(paneStart({ file: "/w/a.md" }), { key: null, file: "/w/a.md", handoff: null, ownTab: false });
  assert.equal(paneStart({ file: "" }).file, null);
});

test("a Revision file tab of a file on disk offers Open in Editor; a commit's file does not", () => {
  assert.equal(opensInEditor({ view: "compare-file", root: "/w", on: null, path: "src/a.js", rev: null, line: 1, at: 1 }), true);
  assert.equal(opensInEditor({ view: "compare-file", root: "/w", path: "src/a.js" }), true, "saved before rev was kept");
  assert.equal(opensInEditor({ view: "compare-file", root: "/w", on: "m1", path: "src/a.js", rev: null }), true);
  assert.equal(opensInEditor({ view: "compare-file", root: "/w", path: "src/a.js", rev: "abc1234" }), false);
  for (const props of [{ root: "/w" }, { path: "a.js" }, { root: "", path: "a.js" }, { root: "/w", path: 7 }, null, []]) {
    assert.equal(opensInEditor(props), false, JSON.stringify(props));
  }
});

test("a restore text that could not be read is not none: the pane opens its file and does not write over it", () => {
  const broken = { getItem: () => { throw new Error("storage unavailable"); } };
  assert.deepEqual(readStored(broken), { failure: "storage unavailable" });
  assert.deepEqual(readStored({ getItem: (key) => (key === "editor-tabs" ? "saved" : null) }), { text: "saved" });
  assert.deepEqual(readStored({ getItem: () => null }), { text: null });
  assert.deepEqual(startTabs({ stored: { failure: "storage unavailable" }, file: "/w/first.md" }), {
    pane: { tabs: [{ id: 1, file: "/w/first.md", pinned: true }], active: 1, next: 2 },
    lines: {},
    keeps: false,
  });
});

test("the restore text last written changes only once a write lands, so a failed one is tried again", () => {
  const writes = [];
  let refuse = true;
  const storage = {
    setItem: (key, text) => {
      if (refuse) throw new Error("quota");
      writes.push([key, text]);
    },
  };
  assert.equal(keepRestore(storage, "old", "new"), "old", "refused: still the old text on disk");
  refuse = false;
  assert.equal(keepRestore(storage, "old", "new"), "new");
  assert.deepEqual(writes, [["editor-tabs", "new"]]);
  assert.equal(keepRestore(storage, "new", "new"), "new");
  assert.equal(writes.length, 1, "the same text is not written twice");
});
