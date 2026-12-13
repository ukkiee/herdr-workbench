// node --test: an editor pane's tabs (preview and pinned tabs, reopening, closing, the
// restore text), without Herdr.
import "../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { noTabs, tabOf, previewTab, openPreview, openPinned, pin, activate, CLOSE_KINDS, closePlan, closeTabs, restoreText, readRestore } from "./editor-tabs.js";

const clean = () => false;
// A pane with the tabs `tabs` (written out by hand), `active` and `next`.
const paneOf = (tabs, active, next) => ({ tabs, active, next });

test("a pane starts with no tabs, no active tab and no preview tab", () => {
  assert.deepEqual(noTabs(), { tabs: [], active: null, next: 1 });
  assert.equal(previewTab(noTabs()), null);
});

test("preview opens keep at most one preview tab: the next file takes its place under a new id", () => {
  let pane = openPreview(noTabs(), "/w/a.js");
  assert.deepEqual(pane, paneOf([{ id: 1, file: "/w/a.js", pinned: false }], 1, 2));
  pane = openPreview(pane, "/w/b.js");
  assert.deepEqual(pane, paneOf([{ id: 2, file: "/w/b.js", pinned: false }], 2, 3));
  pane = openPreview(pane, "/w/c.js");
  assert.deepEqual(pane, paneOf([{ id: 3, file: "/w/c.js", pinned: false }], 3, 4));
});

test("a preview open replaces the preview tab where it stands, between pinned tabs", () => {
  const pane = paneOf([
    { id: 1, file: "/w/a.js", pinned: true },
    { id: 2, file: "/w/b.js", pinned: false },
    { id: 3, file: "/w/c.js", pinned: true },
  ], 3, 4);
  assert.deepEqual(openPreview(pane, "/w/d.js"), paneOf([
    { id: 1, file: "/w/a.js", pinned: true },
    { id: 4, file: "/w/d.js", pinned: false },
    { id: 3, file: "/w/c.js", pinned: true },
  ], 4, 5));
});

test("with only pinned tabs, a preview open adds the preview tab at the end", () => {
  const pane = paneOf([{ id: 1, file: "/w/a.js", pinned: true }, { id: 2, file: "/w/b.js", pinned: true }], 1, 3);
  assert.deepEqual(openPreview(pane, "/w/c.js"), paneOf([
    { id: 1, file: "/w/a.js", pinned: true },
    { id: 2, file: "/w/b.js", pinned: true },
    { id: 3, file: "/w/c.js", pinned: false },
  ], 3, 4));
});

test("a pinned preview loses its italics and stays in its place with its id", () => {
  const pane = paneOf([
    { id: 1, file: "/w/a.js", pinned: true },
    { id: 2, file: "/w/b.js", pinned: false },
    { id: 3, file: "/w/c.js", pinned: true },
  ], 1, 4);
  const pinned = pin(pane, 2);
  assert.deepEqual(pinned, paneOf([
    { id: 1, file: "/w/a.js", pinned: true },
    { id: 2, file: "/w/b.js", pinned: true },
    { id: 3, file: "/w/c.js", pinned: true },
  ], 1, 4));
  assert.equal(previewTab(pinned), null);
  // The next preview open makes a new preview tab instead of taking the pinned one.
  assert.deepEqual(openPreview(pinned, "/w/d.js").tabs.map((t) => [t.id, t.file, t.pinned]), [
    [1, "/w/a.js", true], [2, "/w/b.js", true], [3, "/w/c.js", true], [4, "/w/d.js", false],
  ]);
});

test("pinning a pinned tab or an id the pane does not hold changes nothing", () => {
  const pane = paneOf([{ id: 1, file: "/w/a.js", pinned: true }], 1, 2);
  assert.deepEqual(pin(pane, 1), paneOf([{ id: 1, file: "/w/a.js", pinned: true }], 1, 2));
  assert.deepEqual(pin(pane, 9), paneOf([{ id: 1, file: "/w/a.js", pinned: true }], 1, 2));
});

test("reopening an open file makes its tab active without a new tab, and leaves the preview tab alone", () => {
  const pane = paneOf([
    { id: 1, file: "/w/a.js", pinned: true },
    { id: 2, file: "/w/b.js", pinned: false },
  ], 2, 3);
  const want = paneOf([
    { id: 1, file: "/w/a.js", pinned: true },
    { id: 2, file: "/w/b.js", pinned: false },
  ], 1, 3);
  assert.deepEqual(openPreview(pane, "/w/a.js"), want);
  assert.deepEqual(openPinned(pane, "/w/a.js"), want);
  // The preview tab's own file, opened again as a preview, stays a preview.
  assert.deepEqual(openPreview(want, "/w/b.js"), pane);
});

test("opening the preview tab's file pinned pins that tab in its place", () => {
  const pane = paneOf([
    { id: 1, file: "/w/a.js", pinned: false },
    { id: 2, file: "/w/b.js", pinned: true },
  ], 2, 3);
  assert.deepEqual(openPinned(pane, "/w/a.js"), paneOf([
    { id: 1, file: "/w/a.js", pinned: true },
    { id: 2, file: "/w/b.js", pinned: true },
  ], 1, 3));
});

test("a pinned open of a new file adds a pinned tab at the end and keeps the preview tab", () => {
  const pane = paneOf([{ id: 1, file: "/w/a.js", pinned: false }], 1, 2);
  assert.deepEqual(openPinned(pane, "/w/b.js"), paneOf([
    { id: 1, file: "/w/a.js", pinned: false },
    { id: 2, file: "/w/b.js", pinned: true },
  ], 2, 3));
});

test("tabOf finds the tab of a file, activate shows a held tab only", () => {
  const pane = paneOf([{ id: 1, file: "/w/a.js", pinned: true }, { id: 2, file: "/w/b.js", pinned: false }], 1, 3);
  assert.deepEqual(tabOf(pane, "/w/b.js"), { id: 2, file: "/w/b.js", pinned: false });
  assert.equal(tabOf(pane, "/w/c.js"), null);
  assert.equal(activate(pane, 2).active, 2);
  assert.equal(activate(pane, 7).active, 1);
});

// Four tabs: a and c clean, b and d with unsaved edits.
const four = paneOf([
  { id: 1, file: "/w/a.js", pinned: true },
  { id: 2, file: "/w/b.js", pinned: true },
  { id: 3, file: "/w/c.js", pinned: true },
  { id: 4, file: "/w/d.js", pinned: false },
], 2, 5);
const unsavedBD = (id) => id === 2 || id === 4;

test("each close kind splits its tabs into those closed at once and those asked about", () => {
  assert.deepEqual(CLOSE_KINDS, ["this", "others", "left", "right", "all"]);
  assert.deepEqual(closePlan(four, "this", 3, unsavedBD), { close: [3], ask: [] });
  assert.deepEqual(closePlan(four, "this", 2, unsavedBD), { close: [], ask: [2] });
  assert.deepEqual(closePlan(four, "others", 2, unsavedBD), { close: [1, 3], ask: [4] });
  assert.deepEqual(closePlan(four, "right", 2, unsavedBD), { close: [3], ask: [4] });
  assert.deepEqual(closePlan(four, "right", 4, unsavedBD), { close: [], ask: [] });
  assert.deepEqual(closePlan(four, "left", 4, unsavedBD), { close: [1, 3], ask: [2] });
  assert.deepEqual(closePlan(four, "left", 1, unsavedBD), { close: [], ask: [] });
  assert.deepEqual(closePlan(four, "all", 3, unsavedBD), { close: [1, 3], ask: [2, 4] });
});

test("a close of an id the pane does not hold takes nothing; an unknown kind throws", () => {
  assert.deepEqual(closePlan(four, "all", 9, unsavedBD), { close: [], ask: [] });
  assert.throws(() => closePlan(four, "middle", 2, clean), /unknown kind "middle"/);
  assert.throws(() => closePlan(four, undefined, 2, clean), /unknown kind/);
});

test("cancelling while asked leaves the tab asked about and every tab after it as they were", () => {
  const plan = closePlan(four, "all", 1, unsavedBD);
  // The clean tabs go at once, then b is asked about and closed without saving, then the
  // answer about d is cancel: d stays.
  let pane = closeTabs(four, plan.close);
  pane = closeTabs(pane, [plan.ask[0]]);
  assert.deepEqual(pane, paneOf([{ id: 4, file: "/w/d.js", pinned: false }], 4, 5));
});

test("closing the active tab makes the tab to its right active, else the one to its left", () => {
  assert.equal(closeTabs(four, [2]).active, 3);
  assert.deepEqual(closeTabs(four, [2]).tabs.map((t) => t.id), [1, 3, 4]);
  assert.equal(closeTabs({ ...four, active: 4 }, [4]).active, 3);
  // With its right neighbours closed too, the nearest tab left standing on the right wins.
  assert.equal(closeTabs(four, [2, 3]).active, 4);
  assert.equal(closeTabs({ ...four, active: 3 }, [3, 4]).active, 2);
  assert.equal(closeTabs(four, [1, 2, 3, 4]).active, null);
});

test("closing tabs other than the active one keeps it active and keeps next", () => {
  assert.deepEqual(closeTabs(four, [1, 4]), paneOf([
    { id: 2, file: "/w/b.js", pinned: true },
    { id: 3, file: "/w/c.js", pinned: true },
  ], 2, 5));
  assert.deepEqual(closeTabs(four, [9]), four);
});

test("the restore text holds the tabs, the active file and the cursor lines of open files", () => {
  const text = restoreText(four, { "/w/a.js": 12, "/w/d.js": 1, "/w/gone.js": 4, "/w/c.js": 0, "/w/b.js": 2.5 });
  assert.deepEqual(JSON.parse(text), {
    v: 1,
    tabs: [
      { file: "/w/a.js", pinned: true },
      { file: "/w/b.js", pinned: true },
      { file: "/w/c.js", pinned: true },
      { file: "/w/d.js", pinned: false },
    ],
    active: "/w/b.js",
    lines: { "/w/a.js": 12, "/w/d.js": 1 },
  });
});

test("reading the restore text brings the tabs back with new ids in screen order", () => {
  const text = JSON.stringify({
    v: 1,
    tabs: [{ file: "/w/x.md", pinned: false }, { file: "/w/y.js", pinned: true }],
    active: "/w/y.js",
    lines: { "/w/y.js": 30 },
  });
  assert.deepEqual(readRestore(text), {
    pane: paneOf([{ id: 1, file: "/w/x.md", pinned: false }, { id: 2, file: "/w/y.js", pinned: true }], 2, 3),
    lines: { "/w/y.js": 30 },
  });
  assert.deepEqual(readRestore(JSON.stringify({ v: 1, tabs: [], active: null, lines: {} })), { pane: noTabs(), lines: {} });
});

test("a restore text of another version, shape or kind gives no tabs", () => {
  const good = { v: 1, tabs: [{ file: "/w/a.js", pinned: true }, { file: "/w/b.js", pinned: false }], active: "/w/a.js", lines: { "/w/a.js": 3 } };
  const empty = { pane: { tabs: [], active: null, next: 1 }, lines: {} };
  const bad = {
    "no text": null,
    "not JSON": "{v:1",
    "an array": "[]",
    "version 2": JSON.stringify({ ...good, v: 2 }),
    "version as text": JSON.stringify({ ...good, v: "1" }),
    "no lines": JSON.stringify({ v: 1, tabs: good.tabs, active: good.active }),
    "an extra field": JSON.stringify({ ...good, scroll: 0 }),
    "tabs not a list": JSON.stringify({ ...good, tabs: { 0: good.tabs[0] } }),
    "lines a list": JSON.stringify({ ...good, lines: [3] }),
    "a tab with an id": JSON.stringify({ ...good, tabs: [{ id: 1, file: "/w/a.js", pinned: true }] }),
    "a tab without pinned": JSON.stringify({ ...good, tabs: [{ file: "/w/a.js" }] }),
    "pinned as text": JSON.stringify({ ...good, tabs: [{ file: "/w/a.js", pinned: "yes" }] }),
    "a file as a number": JSON.stringify({ ...good, tabs: [{ file: 7, pinned: true }], active: null, lines: {} }),
    "an empty file": JSON.stringify({ ...good, tabs: [{ file: "", pinned: true }], active: null, lines: {} }),
    "a file twice": JSON.stringify({ ...good, tabs: [good.tabs[0], { file: "/w/a.js", pinned: false }] }),
    "two preview tabs": JSON.stringify({ ...good, tabs: [{ file: "/w/a.js", pinned: false }, { file: "/w/b.js", pinned: false }] }),
    "an active file no tab holds": JSON.stringify({ ...good, active: "/w/c.js" }),
    "no active file with tabs open": JSON.stringify({ ...good, active: null }),
    "a line for a closed file": JSON.stringify({ ...good, lines: { "/w/c.js": 3 } }),
    "a line of 0": JSON.stringify({ ...good, lines: { "/w/a.js": 0 } }),
    "a line as text": JSON.stringify({ ...good, lines: { "/w/a.js": "3" } }),
  };
  // The good text itself reads back, so each rejection above is the one change it makes.
  assert.equal(readRestore(JSON.stringify(good)).pane.tabs.length, 2);
  for (const [why, text] of Object.entries(bad)) assert.deepEqual(readRestore(text), empty, why);
});

test("a pane written as restore text reads back as the same files, preview tab, active tab and lines", () => {
  const back = readRestore(restoreText(four, { "/w/c.js": 40 }));
  assert.deepEqual(back, {
    pane: paneOf([
      { id: 1, file: "/w/a.js", pinned: true },
      { id: 2, file: "/w/b.js", pinned: true },
      { id: 3, file: "/w/c.js", pinned: true },
      { id: 4, file: "/w/d.js", pinned: false },
    ], 2, 5),
    lines: { "/w/c.js": 40 },
  });
});

test("every change leaves the pane it was given as it was", () => {
  const before = JSON.stringify(four);
  openPreview(four, "/w/e.js");
  openPinned(four, "/w/d.js");
  pin(four, 4);
  activate(four, 1);
  closeTabs(four, [2, 3]);
  assert.equal(JSON.stringify(four), before);
});

test("a preview open pins a preview tab that holds unsaved edits and adds the new preview at the end", () => {
  let pane = openPinned(noTabs(), "/w/a.js");
  pane = openPreview(pane, "/w/b.md");
  pane = openPinned(pane, "/w/c.js");
  // Tab 2 is the preview, with a checkbox click not saved yet.
  assert.deepEqual(openPreview(pane, "/w/d.md", (id) => id === 2), {
    tabs: [
      { id: 1, file: "/w/a.js", pinned: true },
      { id: 2, file: "/w/b.md", pinned: true },
      { id: 3, file: "/w/c.js", pinned: true },
      { id: 4, file: "/w/d.md", pinned: false },
    ],
    active: 4,
    next: 5,
  });
  assert.deepEqual(openPreview(pane, "/w/d.md", () => false).tabs.map((t) => t.file), ["/w/a.js", "/w/d.md", "/w/c.js"], "without edits it is replaced");
});
