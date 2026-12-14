// bun find-rows.test.mjs: the find bar over code rows, a popup's code and an editor pane's
// preview past the preview limit. The find key opens it, Enter moves to the next match and
// scrolls its line into view, sideways too; a pattern runs only in the bar's turns
// (find-turns.js); only the text the rows show is searched; the replace key in the preview
// keeps the tab and gives it the editor, whose bar opens with its replace row on the same
// query and the current match selected, while a popup's replace key opens the find row alone;
// closing the bar takes only what it marked and scrolled to; an empty file finds nothing.
// Herdr's modules are stood in by ones that keep the tree and the action handlers, the editor
// by one that keeps its text and selection, and the host's timers by a queue the test runs.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (typeof Bun === "undefined") {
  console.log("skip: the stand-ins for Herdr's modules need bun");
  process.exit(0);
}

const MOD = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const ANY = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : k === Symbol.iterator ? function* () {} : ANY),
  apply: () => ANY,
  construct: () => ANY,
});
// Each element keeps its kind, the calls made on it with their arguments, its children, and
// its action handlers.
function element(kind) {
  const node = { kind, calls: [], kids: [], actions: {} };
  const self = new Proxy({}, {
    get(_t, k) {
      if (k === "node") return node;
      if (k === "then" || typeof k === "symbol") return undefined;
      if (k === "when") return (on, fn) => (on ? fn(self) : self);
      if (k === "child") return (kid) => { node.kids.push(kid); return self; };
      if (k === "children") return (kids) => { node.kids.push(...kids); return self; };
      if (k === "on_action") return (name, fn) => { node.actions[name] = fn; return self; };
      return (...args) => { node.calls.push([k, ...args]); return self; };
    },
  });
  return self;
}
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: () => element("svg") },
  "gpui-base": {
    v_flex: () => element("v_flex"), h_flex: () => element("h_flex"),
    Editor: { new: () => element("editor") },
    InputState: { new: (options) => newInput(options) },
  },
  herdr: {
    theme: () => new Proxy({}, { get: () => "#808080" }), settings: () => ({}), shared: () => null, setShared: () => {},
    props: () => ({}), spaces: () => [], panes: () => [], focused: () => null, notify: () => {}, window: () => ({ platform: "macos" }),
  },
};
// Every name the mod imports from Herdr's modules: the fake when there is one, else ANY.
const imported = {};
for (const path of readdirSync(MOD, { recursive: true }).filter((p) => p.endsWith(".js") && !p.startsWith("icons/"))) {
  for (const m of readFileSync(join(MOD, path), "utf8").matchAll(/import \{([^}]+)\} from "(gpui-kit|gpui-base|herdr)"/g)) {
    for (const name of m[1].split(",").map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)) (imported[m[2]] ??= new Set()).add(name);
  }
}
Bun.plugin({
  setup(build) {
    for (const [spec, names] of Object.entries(imported)) {
      build.module(spec, () => ({ loader: "object", exports: Object.fromEntries([...names].map((n) => [n, FAKES[spec]?.[n] ?? ANY])) }));
    }
  },
});

// An input state: its value, the handlers on it, and type(), which changes the value as a key
// press does, its change handler following.
function newInput({ value = "" } = {}) {
  return {
    text: value, handlers: {}, focused: 0, released: false,
    on(name, fn) { this.handlers[name] = fn; return true; },
    value() { return this.text; },
    set_selected_range() {},
    focus() { this.focused++; },
    release() { this.released = true; return true; },
    type(text) { this.text = text; this.handlers.change?.({}, cx); },
    submit(shift = false) { this.handlers.submit?.({ shift }, cx); },
  };
}

const { FileView, newFindMemory } = await import("./file-view.js");
const { featuresOf } = await import("../../../core/app/viewer-popup.js");
const { EDITOR_ACTIONS } = await import("../logic/editor-keys.js");
const { PREVIEW_BYTES } = await import("../../../core/domain/views.js");
const { SHOW_LINES } = await import("../logic/file-edit.js");
const { translator } = await import("../../../core/i18n/i18n.js");

// The host's timers: after(ms, fn) queues fn, which ring() runs for the 0 ms ones, in order.
// refuse(ms) true makes after throw, as Herdr does past its outstanding task limit.
let timers = [];
let refuse = () => false;
const cx = new Proxy({}, {
  get: (_t, k) => {
    if (k === "then") return undefined;
    if (k === "timer") {
      return {
        after(ms, fn) {
          if (refuse(ms)) throw new Error("cx.timer.after(ms, fn) exceeded the per-runtime outstanding host task limit of 1024");
          const timer = { ms, fn, cancelled: false };
          timers.push(timer);
          return { cancel() { timer.cancelled = true; } };
        },
        every: () => ({ cancel() {} }),
      };
    }
    return ANY;
  },
});
function ring() {
  for (let timer = timers.find((t) => t.ms === 0 && !t.cancelled); timer; timer = timers.find((t) => t.ms === 0 && !t.cancelled)) {
    timer.cancelled = true;
    timer.fn(cx);
  }
}

// An editor state of the host's: its text and selection (UTF-16 offsets).
function editorOf(value) {
  return {
    text: value, range: { start: 0, end: 0 },
    value() { return this.text; }, set_value(next) { this.text = next; this.range = { start: 0, end: 0 }; },
    selected_range() { return { ...this.range }; }, set_selected_range(next) { this.range = { start: next.start, end: next.end }; },
    replace() {}, release() {}, on: () => true, focus() {},
  };
}

const FILE = "/demo/app.js";
const FIT = 40;
// Line 2000 holds a tab and "target" twice; line 2500 holds "far" past the columns in view.
const LINES = Array.from({ length: 3000 }, (_, i) => `const v${i + 1} = ${i + 1};`);
LINES[1999] = "\tconst target = 1; // target";
LINES[2499] = `${"x".repeat(300)}far`;
const TEXT = LINES.join("\n");
assert.ok(TEXT.length > PREVIEW_BYTES, "the file is past the preview limit");

// A view of `text` shown as code rows FIT rows high: a popup's, or an editor pane's preview tab
// whose pin keeps the tab and repaints the view (editor-pane.js pin).
function rowsView(text, { popup = true, memory = newFindMemory() } = {}) {
  const host = {
    preview: !popup, editors: [], pinned: 0,
    words: () => translator("en"), features: featuresOf(popup ? { popup: true } : {}), escape: () => false,
    findMemory: memory, editorKey: null,
    previewing() { return popup ? null : this.preview; },
    makeEditor(_view, options) { const editor = editorOf(options.value); this.editors.push(editor); return editor; },
    freeEditor() {}, typed() {},
    pin(view, cx) { this.pinned++; this.preview = false; view.repaint(cx); },
  };
  const view = new FileView(host, { id: popup ? null : "t1", file: null }, cx);
  view.header = () => ({ file: null, tr: translator("en") });
  view.orphanShown = () => false;
  view.file = FILE;
  timers = [];
  view.apply(FILE, { state: "code", text, language: "javascript", bytes: text.length }, cx);
  assert.equal(view.rowsShown(), true, "the view shows rows");
  Object.assign(view.rows.list, { height: FIT * 20, fit: FIT });
  view.rows.width = 900;
  view.rows.aimNow();
  return { view, host, memory };
}
const press = (view, action) => view.render(cx).node.actions[action]({}, cx);
const bar = (view) => view.findBar(translator("en"));
const inView = (rows, row) => row >= rows.list.top && row < rows.list.top + rows.list.fit;

// The find key opens the bar on the rows; typing lands on the first match from the top of the
// view, its line marked and scrolled into view; Enter and Shift+Enter step, wrapping around.
{
  const { view } = rowsView(TEXT);
  press(view, EDITOR_ACTIONS.find);
  assert.equal(view.find?.target, "rows", "the find key opens the bar on the rows");
  view.find.input.type("target");
  ring();
  assert.equal(bar(view).label, "1/2");
  assert.equal(view.rows.mark, 1999, "the match's line is marked");
  assert.ok(inView(view.rows, 1999), "and in view");
  view.find.input.submit();
  ring();
  assert.equal(bar(view).label, "2/2");
  view.find.input.submit();
  ring();
  assert.equal(bar(view).label, "1/2", "Enter wraps around");
  view.find.input.submit(true);
  ring();
  assert.equal(bar(view).label, "2/2", "Shift+Enter goes back");
  view.find.input.type("v1 ");
  ring();
  assert.equal(bar(view).label, "1/1");
  assert.equal(view.rows.mark, 0);
  assert.ok(inView(view.rows, 0), "back up to the first line");
  press(view, EDITOR_ACTIONS.closeFind);
  assert.equal(view.find, null, "Esc closes the bar");
  assert.equal(view.rows.found, null, "and the rows paint no match");
}

// A match past the columns in view slides the rows sideways to show it.
{
  const { view } = rowsView(TEXT);
  press(view, EDITOR_ACTIONS.find);
  view.find.input.type("far");
  ring();
  const rows = view.rows;
  const from = LINES[2499].indexOf("far");
  assert.ok(rows.left > 0, "the rows slid sideways");
  assert.ok(from >= rows.left && from + 3 <= rows.left + rows.columns(), "the match is in the columns in view");
}

// A pattern runs in the bar's turns: with a clock that passes a turn's time at each read the
// search ends only in later turns, counting as it goes, and the count is every matching line.
{
  const realNow = Date.now;
  let time = realNow();
  Date.now = () => (time += 25);
  try {
    const { view } = rowsView(TEXT);
    press(view, EDITOR_ACTIONS.find);
    bar(view).onOption("regex", cx);
    view.find.input.type("v\\d*5 =");
    assert.ok(timers.some((t) => t.ms === 0 && !t.cancelled), "the search goes on in a later turn");
    assert.equal(view.find.searching, "type");
    ring();
    assert.equal(view.find.count, LINES.filter((line) => /v\d*5 =/.test(line)).length);
    assert.equal(view.rows.found.length, view.find.count, "the rows paint what the bar counts");
    view.find.input.type("(");
    ring();
    assert.equal(bar(view).error, "invalid");
    assert.equal(view.rows.found, null, "a bad pattern paints nothing");
  } finally {
    Date.now = realNow;
  }
}

// Only the text the rows show is searched: a line past the lines shown is not found.
{
  const text = `${"a\n".repeat(SHOW_LINES)}TAIL`;
  const { view } = rowsView(text);
  assert.equal(view.rows.cut, "lines");
  press(view, EDITOR_ACTIONS.find);
  view.find.input.type("TAIL");
  ring();
  assert.equal(bar(view).label, "0 results");
}

// A popup does not edit: its replace key opens the find row alone, and nothing is pinned.
{
  const { view, host } = rowsView(TEXT);
  press(view, EDITOR_ACTIONS.replace);
  assert.equal(view.find?.target, "rows");
  assert.equal(bar(view).replace, undefined);
  assert.equal(host.pinned, 0);
}

// The preview's replace key keeps the tab, as the rows' "edit" does, and the bar opens over its
// editor with the replace row, on the same query and options, the rows' current match selected.
{
  const memory = newFindMemory();
  const { view, host } = rowsView(TEXT, { popup: false, memory });
  press(view, EDITOR_ACTIONS.find);
  bar(view).onOption("matchCase", cx);
  view.find.input.type("target");
  ring();
  view.find.input.submit();
  ring();
  assert.equal(bar(view).label, "2/2");
  assert.equal(bar(view).replace, undefined, "the rows show no replace row");
  press(view, EDITOR_ACTIONS.replace);
  ring();
  assert.equal(host.pinned, 1, "the tab is kept");
  assert.equal(view.rowsShown(), false);
  const editor = host.editors.at(-1);
  assert.equal(view.content.editor, editor, "the rows gave way to the editor");
  assert.equal(view.find?.target, "editor");
  assert.ok(bar(view).replace, "the replace row shows");
  assert.equal(view.find.input.value(), "target", "the query stays");
  assert.equal(bar(view).options.matchCase, true, "the options stay");
  const second = TEXT.lastIndexOf("target");
  assert.deepEqual(editor.range, { start: second, end: second + 6 }, "the current match is selected");
  assert.equal(bar(view).label, "2/2");
}

// The preview's replace key with the bar closed opens the editor's bar on the last query.
{
  const memory = newFindMemory();
  memory.text = "const";
  const { view, host } = rowsView(TEXT, { popup: false, memory });
  press(view, EDITOR_ACTIONS.replace);
  ring();
  assert.equal(host.pinned, 1);
  assert.equal(view.find?.target, "editor");
  assert.equal(view.find.input.value(), "const");
  assert.ok(bar(view).replace);
}

// Esc takes the bar's place and its line's mark with it: opened again, a step starts from the
// top of the view, not from the match the closed bar was on.
{
  const lines = Array.from({ length: 300 }, (_, i) => `line ${i}`);
  lines[200] = "old";
  lines[2] = "new";
  lines[270] = "new";
  const { view } = rowsView(lines.join("\n"));
  press(view, EDITOR_ACTIONS.find);
  view.find.input.type("old");
  ring();
  assert.equal(view.rows.mark, 200);
  press(view, EDITOR_ACTIONS.closeFind);
  assert.equal(view.rows.mark, null, "the match's line is no longer marked");
  assert.equal(view.rows.place, null);
  view.rows.act("top");
  press(view, EDITOR_ACTIONS.find);
  view.find.input.type("new");
  ring();
  assert.equal(bar(view).label, "1/2");
  assert.equal(view.rows.mark, 2);
}

// A line the view was opened at keeps its mark when the bar closes without having landed.
{
  const { view } = rowsView(TEXT);
  view.rows.scrollToLine(100);
  press(view, EDITOR_ACTIONS.find);
  press(view, EDITOR_ACTIONS.closeFind);
  assert.equal(view.rows.mark, 99);
}

// A line the view was opened at keeps its mark when the bar landed elsewhere and closes.
{
  const { view } = rowsView(TEXT);
  view.rows.scrollToLine(100);
  press(view, EDITOR_ACTIONS.find);
  view.find.input.type("target");
  ring();
  assert.equal(view.rows.mark, 1999, "the match's line is marked while the bar is open");
  press(view, EDITOR_ACTIONS.closeFind);
  assert.equal(view.rows.mark, 99);
}

// A scroll the bar asked for before the rows had their height goes with the bar: reported
// after it closed, the height scrolls nowhere.
{
  const { view } = rowsView(TEXT);
  view.rows.list.height = 0;
  press(view, EDITOR_ACTIONS.find);
  view.find.input.type("target");
  ring();
  press(view, EDITOR_ACTIONS.closeFind);
  view.rows.list.height = FIT * 20;
  view.rows.aimNow();
  assert.equal(view.rows.list.top, 0);
  assert.equal(view.rows.mark, null);
}

// A refused search leaves nothing of the last query painted, current or marked; the next step
// finds again.
{
  const realNow = Date.now;
  let time = realNow();
  try {
    // The bar's turns read the clock they were made with.
    Date.now = () => (time += 25);
    const { view } = rowsView("a\nb\nb");
    press(view, EDITOR_ACTIONS.find);
    view.find.input.type("a");
    ring();
    assert.equal(view.rows.mark, 0);
    refuse = (ms) => ms === 0;
    view.find.input.type("b");
    assert.equal(view.rows.found, null, "no match painted");
    assert.equal(view.rows.at, -1);
    assert.equal(view.rows.mark, null, "no line marked");
    assert.equal(view.find.marks, null, "no mark beside");
    refuse = () => false;
    view.find.input.submit();
    ring();
    assert.equal(bar(view).label, "1/2");
    assert.equal(view.rows.mark, 1);
  } finally {
    refuse = () => false;
    Date.now = realNow;
  }
}

// An empty file shows no rows, and finds nothing in them.
{
  const { view } = rowsView("");
  press(view, EDITOR_ACTIONS.find);
  view.find.input.type("y");
  ring();
  assert.equal(bar(view).label, "0 results");
  assert.deepEqual(view.find.marks, { shares: [], current: null });
}

// The preview's replace key hands the editor the rows' bar's own query, not the one another
// tab of the pane typed since.
{
  const memory = newFindMemory();
  const { view, host } = rowsView(TEXT, { popup: false, memory });
  press(view, EDITOR_ACTIONS.find);
  view.find.input.type("target");
  ring();
  const other = rowsView(`other\n${TEXT}`, { popup: false, memory });
  press(other.view, EDITOR_ACTIONS.find);
  other.view.find.input.type("other");
  ring();
  assert.equal(memory.text, "other");
  press(view, EDITOR_ACTIONS.replace);
  ring();
  assert.equal(view.find?.target, "editor");
  assert.equal(view.find.input.value(), "target");
  const first = TEXT.indexOf("target");
  assert.deepEqual(host.editors.at(-1).range, { start: first, end: first + 6 });
  assert.equal(bar(view).label, "1/2");
}

// The marks place a match among the lines the rows draw: no line is drawn after a last line
// break, so y of x\ny\n is the middle of the second of two.
{
  const { view } = rowsView("x\ny\n");
  press(view, EDITOR_ACTIONS.find);
  view.find.input.type("y");
  ring();
  assert.equal(view.rows.rows.length, 2);
  assert.equal(view.find.marks.current, 0.75);
}

console.log("ok");
