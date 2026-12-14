// bun find-wiring.test.mjs: the file view's find bar over a code editor. Replace puts one match's
// replacement in with set_selected_range and replace, Replace All the span from the first match
// to the last with one replace, and neither puts anything in when the text changed under its
// search or the replacement is malformed; the replace row is only in a view that edits; an
// option finds again; the query and the options outlive the bar, for every view of the host;
// the keys reach the bar through the root's actions. Herdr's modules are stood in by ones that
// keep the tree and the action handlers, the editor by one that keeps the calls made on it, and
// the host's timers by a queue the test runs.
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
// Each element keeps its kind, the calls made on it, its children, and its id, tooltip and
// action handlers.
function element(kind) {
  const node = { kind, calls: [], kids: [], id: null, tooltip: null, actions: {} };
  const self = new Proxy({}, {
    get(_t, k) {
      if (k === "node") return node;
      if (k === "then" || typeof k === "symbol") return undefined;
      if (k === "when") return (on, fn) => (on ? fn(self) : self);
      if (k === "child") return (kid) => { node.kids.push(kid); return self; };
      if (k === "children") return (kids) => { node.kids.push(...kids); return self; };
      if (k === "id" || k === "tooltip") return (value) => { node[k] = value; return self; };
      if (k === "on_action") return (name, fn) => { node.actions[name] = fn; return self; };
      return () => { node.calls.push(k); return self; };
    },
  });
  return self;
}
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: () => element("svg") },
  "gpui-base": {
    v_flex: () => element("v_flex"), h_flex: () => element("h_flex"),
    Editor: { new: (state) => { const editor = element("editor"); editor.node.state = state; return editor; } },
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
  const input = {
    text: value, handlers: {}, focused: 0, released: false,
    on(name, fn) { this.handlers[name] = fn; return true; },
    value() { return this.text; },
    set_selected_range() {},
    focus() { this.focused++; },
    release() { this.released = true; return true; },
    type(text) { this.text = text; this.handlers.change?.({}, cx); },
    submit(shift = false) { this.handlers.submit?.({ shift }, cx); },
  };
  return input;
}

const { FileView, newFindMemory } = await import("./file-view.js");
const { featuresOf } = await import("../../../core/app/viewer-popup.js");
const { EDITOR_ACTIONS } = await import("../logic/editor-keys.js");
const { translator } = await import("../../../core/i18n/i18n.js");

// The host's timers: after(ms, fn) queues fn, which the test runs with ring(); cancel() drops it.
let timers = [];
const cx = new Proxy({}, {
  get: (_t, k) => {
    if (k === "then") return undefined;
    if (k === "timer") {
      return {
        after(ms, fn) {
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
// Runs the 0 ms timers (the find turns and what follows a replace) until none is left.
function ring() {
  for (let timer = timers.find((t) => t.ms === 0 && !t.cancelled); timer; timer = timers.find((t) => t.ms === 0 && !t.cancelled)) {
    timer.cancelled = true;
    timer.fn(cx);
  }
}

// The editor: its text and selection, and the calls that change them, in order. Its change
// event comes inside replace() ("now") or not at all ("never"): which one Herdr does is not
// known, and the view takes the edit either way.
function newEditor(text, change) {
  const editor = {
    text, range: { start: 0, end: 0 }, calls: [], view: null,
    value() { return this.text; },
    selected_range() { return { ...this.range }; },
    set_selected_range(range) { this.calls.push(["select", range.start, range.end]); this.range = { start: range.start, end: range.end }; },
    replace(put) {
      this.calls.push(["replace", put]);
      this.text = this.text.slice(0, this.range.start) + put + this.text.slice(this.range.end);
      const at = this.range.start + put.length;
      this.range = { start: at, end: at };
      if (change === "now") this.view.edited(this, cx);
    },
    focus() {},
  };
  return editor;
}

// A view showing `text` in a code editor, in a host that edits (an editor pane) or not (a
// popup). Hosts of one memory are an editor pane's tabs.
function codeView(text, { popup = false, change = "now", memory = newFindMemory() } = {}) {
  const typed = [];
  const host = {
    words: () => translator("en"), features: featuresOf(popup ? { popup: true } : {}), escape: () => false,
    findMemory: memory, typed: (view) => typed.push(view), previewing: () => false,
  };
  const view = new FileView(host, { id: null, file: null }, cx);
  view.header = () => ({ file: null, tr: translator("en") });
  view.orphanShown = () => false;
  view.renderBody = () => ANY;
  const editor = newEditor(text, change);
  editor.view = view;
  view.file = "/demo/a.js";
  view.content = { state: "code", file: "/demo/a.js", text, editor };
  timers = [];
  return { view, editor, typed, memory };
}
// Presses a key: the action its binding sends, through the root's handler as Herdr calls it.
const press = (view, action) => view.render(cx).node.actions[action]({}, cx);
const bar = (view) => view.findBar(translator("en"));
const selected = (editor) => editor.text.slice(editor.range.start, editor.range.end);

// Replace: the selection is a match, so set_selected_range on it and one replace; the next
// match is selected once the following turn has found again. The edit is typing: the host
// hears it (pin, unsaved mark), whether the editor's change came or not.
for (const change of ["now", "never"]) {
  const { view, editor, typed } = codeView("let a = 1; let b = a + a;", { change });
  press(view, EDITOR_ACTIONS.replace);
  assert.ok(bar(view).replace, "the replace key shows the replace row");
  view.find.input.type("a");
  view.find.replaceInput.type("x");
  ring();
  assert.deepEqual(editor.range, { start: 4, end: 5 }, "on the first a");
  editor.calls = [];
  bar(view).replace.onReplace(cx);
  assert.deepEqual(editor.calls, [["select", 4, 5], ["replace", "x"]], `${change}: replace is the last call of its step`);
  ring();
  assert.equal(editor.text, "let x = 1; let b = a + a;");
  assert.equal(selected(editor), "a", `${change}: the next match is selected`);
  assert.deepEqual(editor.range, { start: 19, end: 20 });
  assert.equal(typed.length > 0, true, `${change}: the replace is taken as typing`);
  assert.equal(bar(view).label, "1/2");
}

// A selection that is no match is not replaced: Replace only moves to the next match.
{
  const { view, editor } = codeView("one two one");
  press(view, EDITOR_ACTIONS.replace);
  view.find.input.type("one");
  view.find.replaceInput.type("1");
  editor.range = { start: 4, end: 7 };
  editor.calls = [];
  bar(view).replace.onReplace(cx);
  ring();
  assert.deepEqual(editor.calls.filter(([call]) => call === "replace"), []);
  assert.equal(editor.text, "one two one");
  assert.deepEqual(editor.range, { start: 8, end: 11 });
}

// Replace All: one replace, over the span from the first match's start to the last one's end,
// with what a replace of every match in the whole text gives; then the bar counts none.
for (const regex of [false, true]) {
  const text = "a1 b22 c c333 end";
  const { view, editor, memory } = codeView(text);
  press(view, EDITOR_ACTIONS.replace);
  if (regex) bar(view).onOption("regex", cx);
  view.find.input.type(regex ? "([a-z])(\\d+)" : "c");
  view.find.replaceInput.type(regex ? "$2\\U$1" : "k");
  ring();
  editor.calls = [];
  bar(view).replace.onReplaceAll(cx);
  const replaces = editor.calls.filter(([call]) => call === "replace");
  assert.equal(replaces.length, 1, `regex ${regex}: one replace`);
  assert.deepEqual(editor.calls.at(-1)[0], "replace", "replace is the last call of its step");
  const [first, last] = regex ? [0, 13] : [7, 10];
  assert.deepEqual(editor.calls.filter(([call]) => call === "select")[0], ["select", first, last]);
  const whole = regex ? text.replace(/([a-z])(\d+)/g, (_m, l, d) => d + l.toUpperCase()) : text.replaceAll("c", "k");
  assert.equal(editor.text, whole);
  ring();
  assert.equal(bar(view).label, "0 results");
  assert.equal(memory.options.regex, regex);
}

// Replace All puts nothing in when the text is no longer the one its search started on: here the
// search goes on in later turns (the clock moves past a turn's time at each read; the bar's
// turns read it from when the bar opens), and the text changes before it ends.
{
  const realNow = Date.now;
  let time = realNow();
  Date.now = () => (time += 25);
  try {
    const { view, editor } = codeView("x ".repeat(50));
    press(view, EDITOR_ACTIONS.replace);
    view.find.input.type("x");
    view.find.replaceInput.type("y");
    ring();
    editor.calls = [];
    bar(view).replace.onReplaceAll(cx);
    assert.deepEqual(editor.calls, [], "the search is not done in the press");
    assert.ok(timers.some((t) => t.ms === 0 && !t.cancelled), "the search goes on in a later turn");
    editor.text = `z${editor.text}`;
    ring();
    assert.deepEqual(editor.calls.filter(([call]) => call === "replace"), []);
    assert.equal(editor.text, `z${"x ".repeat(50)}`);
  } finally {
    Date.now = realNow;
  }
}

// A malformed replacement replaces nothing, and the bar says so on the replacement's input,
// until it is typed in again.
for (const all of [false, true]) {
  const { view, editor } = codeView("ab ab");
  press(view, EDITOR_ACTIONS.replace);
  bar(view).onOption("regex", cx);
  view.find.input.type("(a)b");
  view.find.input.submit();
  ring();
  view.find.replaceInput.type("$2");
  editor.calls = [];
  if (all) bar(view).replace.onReplaceAll(cx);
  else bar(view).replace.onReplace(cx);
  ring();
  assert.deepEqual(editor.calls.filter(([call]) => call === "replace"), [], `all ${all}`);
  assert.equal(bar(view).error, "malformed");
  view.find.replaceInput.type("$1");
  assert.equal(bar(view).error, null);
}

// A view that does not edit (a popup) has no replace row: the replace key opens the find row.
{
  const { view } = codeView("abc abc", { popup: true });
  press(view, EDITOR_ACTIONS.replace);
  assert.ok(view.find, "the bar opens");
  assert.equal(bar(view).replace, undefined);
  view.find.input.type("abc");
  ring();
  assert.equal(bar(view).label, "1/2");
}

// The find key shows the find row alone, the replace key both.
{
  const { view } = codeView("abc");
  press(view, EDITOR_ACTIONS.replace);
  assert.ok(bar(view).replace);
  press(view, EDITOR_ACTIONS.find);
  assert.equal(bar(view).replace, undefined);
  press(view, EDITOR_ACTIONS.replace);
  assert.ok(bar(view).replace);
}

// An option finds again: match case, words and regex each change the count at once.
{
  const { view } = codeView("Find find finder FIND");
  press(view, EDITOR_ACTIONS.find);
  view.find.input.type("find");
  ring();
  assert.equal(view.find.count, 4);
  bar(view).onOption("matchCase", cx);
  ring();
  assert.equal(view.find.count, 2);
  bar(view).onOption("words", cx);
  ring();
  assert.equal(view.find.count, 1);
  bar(view).onOption("matchCase", cx);
  bar(view).onOption("regex", cx);
  view.find.input.type("f.nd");
  ring();
  assert.equal(view.find.count, 3);
  view.find.input.type("(");
  ring();
  assert.equal(bar(view).error, "invalid");
}

// The query, the replacement and the options outlive the bar, and a view of the same host (an
// editor pane's other tab) opens on them too. Opened on the last query, the bar counts and
// leaves the selection; the next key with the bar closed opens it on that query and selects
// the next match, the keyboard left in the editor.
{
  const memory = newFindMemory();
  const first = codeView("Alpha alpha ALPHA", { memory });
  press(first.view, EDITOR_ACTIONS.replace);
  first.view.find.input.type("alpha");
  first.view.find.replaceInput.type("beta");
  bar(first.view).onOption("matchCase", cx);
  ring();
  const input = first.view.find.input;
  press(first.view, EDITOR_ACTIONS.closeFind);
  assert.equal(first.view.find, null);
  assert.ok(input.released);
  press(first.view, EDITOR_ACTIONS.replace);
  assert.equal(first.view.find.input.text, "alpha");
  assert.equal(first.view.find.replaceInput.text, "beta");
  assert.equal(bar(first.view).options.matchCase, true);

  const other = codeView("alpha ALPHA alpha", { memory });
  other.editor.range = { start: 3, end: 3 };
  press(other.view, EDITOR_ACTIONS.findNext);
  ring();
  assert.ok(other.view.find, "the next key opened the bar");
  assert.equal(other.view.find.input.text, "alpha");
  assert.equal(other.view.find.input.focused, 0, "the keyboard stays in the editor");
  assert.deepEqual(other.editor.range, { start: 12, end: 17 }, "the next match with match case on");
  press(other.view, EDITOR_ACTIONS.findPrevious);
  ring();
  assert.deepEqual(other.editor.range, { start: 0, end: 5 });
  press(other.view, EDITOR_ACTIONS.closeFind);
  press(other.view, EDITOR_ACTIONS.find);
  ring();
  assert.deepEqual(other.editor.range, { start: 0, end: 5 }, "the bar opened on the last query counts and leaves the selection");
  assert.equal(bar(other.view).label, "1/2");
}

console.log("ok");
