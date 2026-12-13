// node --test: what an editor pane's tab does about its draft: whether a read takes the whole
// file, whether the tab counts as unsaved, which answers the question takes, and whether the
// pane's close writes the text once more.
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { probeFor, tabUnsaved, answerable, lastWrite, lookTold, Landed, DRAFT_STATES } from "./draft-tab.js";
import { openPreview, closePlan } from "../../../core/domain/editor-tabs.js";

const PROBE = { size: 12, time: 34 };

test("a tab still looking for its draft reads the whole file every time, unchanged or not", () => {
  assert.equal(probeFor({ opened: false, state: "unread", probed: PROBE }), null, "a look that failed looks again at the next read");
  assert.equal(probeFor({ opened: false, state: "looking", probed: PROBE }), null);
  assert.equal(probeFor({ opened: false, state: "read", probed: PROBE }), PROBE, "once read, an unchanged file is not read again");
  assert.equal(probeFor({ opened: true, state: "read", probed: PROBE }), null);
  assert.deepEqual(DRAFT_STATES, ["looking", "read", "unread"]);
});

test("a tab not shown counts as unsaved while the pane's starting list may hold its draft", () => {
  const noView = (start, key = "k1") => tabUnsaved({ state: null, edited: false, start, key });
  assert.equal(noView(null), true, "the list has not answered: it may");
  assert.equal(noView({ failure: "Permission denied" }), true, "the list failed: it may");
  assert.equal(noView({ keys: ["k1"] }), true);
  assert.equal(noView({ keys: ["k2"] }), false);
  assert.equal(tabUnsaved({ state: "looking", edited: false, start: { keys: ["k1"] }, key: "k1" }), true, "shown, still looking");
  assert.equal(tabUnsaved({ state: "unread", edited: false, start: { keys: ["k1"] }, key: "k1" }), true, "a look that failed");
  assert.equal(tabUnsaved({ state: "read", edited: false, start: { keys: ["k1"] }, key: "k1" }), false, "read and clean: the list is old news");
  assert.equal(tabUnsaved({ state: "read", edited: true, start: { keys: [] }, key: "k1" }), true);
});

test("a close takes the tabs of the press and asks about each one whose draft may be on disk", () => {
  const pane = { tabs: [{ id: 1, file: "/w/a.md", pinned: true }, { id: 2, file: "/w/b.md", pinned: true }], active: 1, next: 3 };
  const start = { keys: ["key-b"] };
  const keyOf = { 1: "key-a", 2: "key-b" };
  const unsaved = (id) => tabUnsaved({ state: null, edited: false, start, key: keyOf[id] });
  assert.deepEqual(closePlan(pane, "all", 1, unsaved), { close: [1], ask: [2] });
  assert.deepEqual(closePlan(pane, "all", 1, (id) => tabUnsaved({ state: null, edited: false, start: null, key: keyOf[id] })), { close: [], ask: [1, 2] }, "no answer yet: every tab is asked about");
});

test("a preview restored with a draft on disk keeps its place: the next preview opens beside it", () => {
  const pane = { tabs: [{ id: 1, file: "/w/a.md", pinned: false }, { id: 2, file: "/w/b.md", pinned: true }], active: 2, next: 3 };
  const held = (id) => tabUnsaved({ state: null, edited: false, start: { keys: ["key-a"] }, key: id === 1 ? "key-a" : "key-b" });
  assert.deepEqual(openPreview(pane, "/w/c.md", held).tabs, [
    { id: 1, file: "/w/a.md", pinned: true },
    { id: 2, file: "/w/b.md", pinned: true },
    { id: 3, file: "/w/c.md", pinned: false },
  ]);
  const clean = (id) => tabUnsaved({ state: null, edited: false, start: { keys: [] }, key: id === 1 ? "key-a" : "key-b" });
  assert.deepEqual(openPreview(pane, "/w/c.md", clean).tabs[0], { id: 3, file: "/w/c.md", pinned: false }, "no draft: the preview is taken");
});

test("until the asked tab has looked for its draft the question takes only Cancel", () => {
  for (const state of [null, "looking"]) {
    assert.equal(answerable("cancel", state), true);
    assert.equal(answerable("save", state), false, String(state));
    assert.equal(answerable("discard", state), false, String(state));
  }
  for (const state of ["read", "unread"]) {
    assert.equal(answerable("save", state), true, state);
    assert.equal(answerable("discard", state), true, state);
  }
});

test("a closing pane writes the edits once more unless the last write known landed holds them", () => {
  const entry = { disk: "disk", text: "typed" };
  assert.equal(lastWrite({ entry: null, landed: null }), false, "no edits");
  assert.equal(lastWrite({ entry, landed: null }), true, "nothing landed yet, or a write still under way");
  assert.equal(lastWrite({ entry, landed: { disk: "disk", text: "typ" } }), true, "a write under way of newer typing");
  assert.equal(lastWrite({ entry, landed: { disk: "other", text: "typed" } }), true);
  assert.equal(lastWrite({ entry, landed: { disk: "disk", text: "typed" } }), false);
});

test("a draft known on disk stops counting once a write or a drop is handed to the line", () => {
  const A = { text: "A", disk: "base" }, B = { text: "B", disk: "base" };
  const landed = new Landed();
  landed.landed(landed.handed(), A);
  assert.deepEqual(landed.value, A);
  assert.equal(lastWrite({ entry: A, landed: landed.value }), false, "the same text is on disk");
  landed.handed();
  assert.equal(landed.value, null, "a drop handed: A may be gone");
  assert.equal(lastWrite({ entry: A, landed: landed.value }), true, "typed back to A after the drop: written at close");
  const a = landed.handed();
  landed.handed();
  landed.landed(a, A);
  assert.equal(landed.value, null, "A landed after B was handed: B's write deletes it");
  landed.read(B);
  assert.deepEqual(landed.value, B, "a draft read from disk counts at once");
});

test("the pane hears of a look that ends: the first, read or failed, and a later one that reads", () => {
  assert.equal(lookTold("looking", "read"), true);
  assert.equal(lookTold("looking", "unread"), true);
  assert.equal(lookTold("unread", "read"), true, "read on a retry: a question waiting on a clean tab closes it");
  assert.equal(lookTold("unread", "unread"), false);
  assert.equal(lookTold("read", "read"), false);
});
