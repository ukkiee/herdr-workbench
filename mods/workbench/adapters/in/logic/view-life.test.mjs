// node --test: what a file view and an editor pane let go of when they go, and the check a
// late answer of a view's makes (view-life.js).
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { letGoView, askLink, stillAsked, releasePane } from "./view-life.js";
import { parseMemo, parsedOf } from "./markdown-chunks.js";
import { CardEditors } from "./card-pool.js";
import { watchSettled } from "../../out/folder-watch.js";

// Herdr's watchFolder as herdr.d.ts has it: a promise per call, resolved by a change or by its
// cancel() (with []). `pending` counts the calls neither.
function fakeWatch() {
  const calls = new Set();
  const watchFolder = (dir) => {
    let call;
    const p = new Promise((resolve) => { call = { dir, resolve }; });
    calls.add(call);
    p.cancel = () => { if (calls.delete(call)) call.resolve([]); };
    return p;
  };
  const change = (paths) => { for (const c of calls) { calls.delete(c); c.resolve(paths); } };
  return { watchFolder, change, pending: () => calls.size };
}
const cx = { spawn: (body) => { body(cx); }, timer: { after: () => { throw new Error("no timer here"); } } };
const settle = () => new Promise((go) => setImmediate(go));

// A file view as file-view.js makes one, its parts holding the view through the closures it
// gives them: the shared parse, the chunks' drawing, the image copies' callbacks.
function viewOf(file) {
  const view = { file, gone: false, linkTurn: 0, loads: 0, parses: parseMemo() };
  const parse = (text) => parsedOf(view.parses, text);
  view.codeCards = { parse, editors: { spare: [] }, cards: [] };
  view.document = { parse, draw: () => view.file, ring: () => {}, actions: [() => view.file] };
  view.images = { sweep: async () => view, dropOlder: async () => view, access: () => view, parse, changed: () => { view.loads++; }, found: new Map([["/w/a.png", { path: "p", size: null }]]), pending: new Set(["/w/b.png"]), rooms: new Map([["k", 300]]), file, text: "x" };
  view.written = { text: "typed ".repeat(500), disk: "disk ".repeat(500) };
  view.diskMark = { disk: "disk ".repeat(500), mark: "m" };
  view.rows = { painting: true, stop() { this.painting = false; } };
  view.changes = { recount: () => { view.loads++; } };
  return view;
}

test("a view that goes empties its parse memo and leaves its parts no way back to it", () => {
  const view = viewOf("/w/doc.md");
  const text = "# Title\n\n```js\nx()\n```\n".repeat(200);
  view.codeCards.parse(text);
  assert.equal(view.parses.length, 1);
  const rows = view.rows;
  letGoView(view);
  assert.equal(view.parses.length, 0);
  assert.equal(rows.painting, false);
  assert.equal(view.rows, null);
  assert.deepEqual([view.written, view.diskMark], [null, null]);
  // Each part's callbacks reach nothing of the view's now, and parse nothing.
  for (const parse of [view.codeCards.parse, view.document.parse, view.images.parse]) assert.deepEqual(parse(text).blocks, []);
  assert.equal(view.parses.length, 0);
  assert.equal(view.document.draw({}), null);
  assert.deepEqual(view.document.actions, []);
  assert.equal(view.images.access(), null);
  assert.equal(view.codeCards.editors, null);
  view.images.changed("/w/a.png", cx);
  view.changes.recount(cx);
  assert.equal(view.loads, 0);
  assert.deepEqual([view.images.found.size, view.images.pending.size, view.images.rooms.size, view.images.text], [0, 0, 0, null]);
});

test("a copy that ends after the view went finds what it calls and settles", async () => {
  const view = viewOf("/w/doc.md");
  letGoView(view);
  assert.equal(await view.images.dropOlder("p"), undefined);
  assert.equal(await view.images.sweep(), undefined);
});

// A preview tab in a quiet folder, then another file's preview in another quiet folder: the
// first view's folder watch waits for a change that never comes.
test("a view that goes lets go of its folder watch at once, and a late change loads nothing", async () => {
  const w = fakeWatch();
  const view = viewOf("/w/a/doc.md");
  view.folderWatch = watchSettled(w.watchFolder, "/w/a", { settle: 0, wakes: () => true, wake: () => { view.loads++; } }, cx);
  await settle();
  assert.equal(w.pending(), 1);
  letGoView(view);
  await settle();
  assert.equal(w.pending(), 0);
  assert.equal(view.folderWatch, null);
  w.change(["/w/a/doc.md"]);
  await settle();
  assert.equal(view.loads, 0);
  assert.equal(w.pending(), 0);
});

// A link in another machine's document waits for that machine's home folder.
test("a link's late answer acts only for the view that asked, while it shows that file and no link since", () => {
  const view = viewOf("/r/a.md");
  const ask = askLink(view);
  assert.equal(stillAsked(view, ask, view), true);
  // The tab closed meanwhile.
  view.gone = true;
  assert.equal(stillAsked(view, ask, view), false);
  // Another link followed since.
  const other = viewOf("/r/a.md");
  const first = askLink(other);
  const second = askLink(other);
  assert.deepEqual([stillAsked(other, first, other), stillAsked(other, second, other)], [false, true]);
  // The popup showed another file since (its own link, or back).
  const moved = viewOf("/r/a.md");
  const asked = askLink(moved);
  moved.file = "/r/b.md";
  assert.equal(stillAsked(moved, asked, moved), false);
});

// A pinned tab follows a link to another machine's file, and another tab is picked while the
// home folder is asked: the tab that asked is still open, on the same file, with no link since.
test("a link's late answer acts only while its view is still the pane's active tab", () => {
  const pinned = viewOf("/r/looking.md");
  const picked = viewOf("/r/c.md");
  const ask = askLink(pinned);
  assert.equal(stillAsked(pinned, ask, picked), false);
  assert.equal(stillAsked(pinned, ask, null), false);
  // Picked back before the answer: it acts.
  assert.equal(stillAsked(pinned, ask, pinned), true);
});

// Editors as the pane holds them: each made once, nothing usable once released.
function editor(name) {
  return { name, released: 0, release() { this.released++; if (this.released > 1) throw new Error(`${name} released twice`); } };
}

// An editor pane with a pinned tab's view holding its editor, the preview editor parked, an
// empty view and code card editors parked: a view that goes hands its editor back to the pane,
// which releases it, as editor-pane.js freeEditor does for a tab closed.
function paneOf() {
  const pane = { views: new Map(), slots: new Map(), parked: null, blank: null, disposed: [] };
  const viewWith = (id, held) => ({
    id,
    dispose(_cx, park) {
      pane.disposed.push([id, park]);
      if (!held) return;
      pane.slots.delete(held);
      held.release();
    },
  });
  const own = editor("pinned");
  pane.slots.set(own, { view: "v1", editor: own });
  pane.views.set(1, viewWith(1, own));
  const parked = editor("parked");
  pane.parked = { view: null, editor: parked };
  pane.slots.set(parked, pane.parked);
  pane.blank = viewWith("blank", null);
  const cards = [editor("card-js"), editor("card-sh")];
  pane.cardEditors = new CardEditors(() => null);
  pane.cardEditors.park(cards.map((e, i) => ({ editor: e, language: ["javascript", "bash"][i] })), "look");
  return { pane, editors: [own, parked, ...cards] };
}

test("a pane that goes lets go of every view and every editor it holds, each once", () => {
  const { pane, editors } = paneOf();
  releasePane(pane, cx);
  assert.deepEqual(pane.disposed, [[1, false], ["blank", false]]);
  assert.deepEqual(editors.map((e) => [e.name, e.released]), [["pinned", 1], ["parked", 1], ["card-js", 1], ["card-sh", 1]]);
  assert.deepEqual([pane.views.size, pane.slots.size, pane.parked, pane.blank, pane.cardEditors.spare.length], [0, 0, null, null, 0]);
});
