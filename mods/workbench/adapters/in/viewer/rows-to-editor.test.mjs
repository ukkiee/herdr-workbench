// bun rows-to-editor.test.mjs: a preview tab's code rows (code past views.js PREVIEW_BYTES)
// giving way to the editor when the tab is kept (file-view.js repaint) keep the place the rows
// showed: the line the file was opened at while it is still in view, else the middle line of
// the rows in view, gets the editor's cursor, which the editor scrolls to. A kept tab's editor
// without colors giving way to a colored one (colorsOn) hands it its cursor's place the same way,
// also in an editor pane's tab, whose change marks count the new editor's text.
// Herdr's modules are stood in; the host hands out editors that keep their text and selection,
// and cx runs timers as steps of their own.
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

const FAKES = {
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

const { FileView } = await import("./file-view.js");
const { featuresOf } = await import("../../../core/app/viewer-popup.js");
const { PREVIEW_BYTES, COLOR_BYTES } = await import("../../../core/domain/views.js");
const { translator } = await import("../../../core/i18n/i18n.js");
const { makeHeadWatches } = await import("../../out/head-watch.js");

// A step is one call from Herdr into the mod: an event, or a timer's turn. Herdr stops a step
// that has run past its limit at the JS it runs next, a native call such as EditorState.new
// not being cut (docs/herdr-mod-platform.md). A step stopped here throws STOPPED at its next
// call on an editor, which no catch of the mod's may keep going: `step` passes it on.
const STOPPED = new Error("interrupted");
let spent = false;
const timers = [];
const cx = new Proxy({}, {
  get: (_t, k) => (k === "then" ? undefined : k === "timer" ? { after: (_ms, fn) => timers.push(fn), every: () => ANY } : ANY),
});
function step(run) {
  spent = false;
  try {
    run();
  } catch (error) {
    if (error !== STOPPED) throw error;
  }
  spent = false;
}
// Runs `run` as a step, then every timer it set, each as a step of its own.
function steps(run) {
  step(run);
  while (timers.length) step(() => timers.shift()(cx));
}

const FILE = "/demo/app.js";
const LINES = 3000;
const TEXT = Array.from({ length: LINES }, (_, i) => `const v${i + 1} = ${i + 1};`).join("\n");
assert.ok(TEXT.length > PREVIEW_BYTES, "the file is past the preview limit");

// An editor state of the host's: its text and its selection (UTF-16 offsets). Any call on it in
// a step that has run past the limit stops the step.
function editorOf(value) {
  let text = value, range = { start: 0, end: 0 };
  const live = (fn) => (...args) => {
    if (spent) throw STOPPED;
    return fn(...args);
  };
  return {
    value: live(() => text), set_value: live((next) => { text = next; range = { start: 0, end: 0 }; }),
    selected_range: live(() => range), set_selected_range: live((next) => { range = { ...next }; }),
    replace: live(() => {}), release: () => {}, on: () => true,
  };
}

// An editor pane's view of FILE in the preview tab, shown as rows FIT rows high, the file opened
// at `opened` (or at the top). `keep()` makes the tab a kept one, as Edit and a double press do
// (editor-pane.js pin): its view repaints.
const FIT = 40;
function previewOf(opened) {
  const host = {
    preview: true, editors: [],
    words: () => translator("en"), features: featuresOf({}), editorKey: null,
    previewing() { return this.preview; },
    makeEditor(_view, options) { const editor = editorOf(options.value); this.editors.push(editor); return editor; },
    freeEditor() {}, pin() {}, typed() {},
  };
  const view = new FileView(host, { id: "t1", file: null }, cx);
  view.file = FILE;
  if (opened) view.aimAt(opened, 1, cx);
  view.apply(FILE, { state: "code", text: TEXT, language: "javascript", bytes: TEXT.length }, cx);
  assert.equal(view.rowsShown(), true, "the preview shows rows");
  assert.equal(host.editors.length, 0, "the preview makes no editor");
  // The rows' first size report (code-rows.js render): FIT rows fit, and a line asked for scrolls.
  Object.assign(view.rows.list, { height: FIT * 20, fit: FIT });
  view.rows.aimNow();
  const keep = () => {
    host.preview = false;
    steps(() => view.repaint(cx));
    assert.equal(host.editors.length, 1, "the kept tab gets an editor");
    assert.equal(view.content.editor, host.editors[0]);
    const editor = host.editors[0];
    return editor.value().slice(0, editor.selected_range().start).split("\n").length;
  };
  return { view, keep };
}

// Opened at a line: the editor's cursor is on that line.
{
  const { keep } = previewOf(1000);
  assert.equal(keep(), 1000, "the editor starts at the line the file was opened at");
}

// Scrolled: the cursor is on a line that was in view, not on the first line.
{
  const { view, keep } = previewOf(null);
  view.rows.list.scrollTo(1500, LINES);
  const line = keep();
  assert.ok(line >= 1501 && line <= 1500 + FIT, `the editor starts in the rows that were in view (lines 1501 to ${1500 + FIT}), not at line ${line}`);
}

// Opened at a line, then scrolled away from it: the rows in view count, not the opened line.
{
  const { view, keep } = previewOf(1000);
  view.rows.list.scrollTo(2200, LINES);
  const line = keep();
  assert.ok(line >= 2201 && line <= 2200 + FIT, `the editor starts in the rows that were in view (lines 2201 to ${2200 + FIT}), not at line ${line}`);
}

// A kept tab's code past COLOR_BYTES opens in an editor without colors; "turn colors on"
// (colorsOn) gives it a new editor, whose cursor goes where the cursor was in the editor before,
// counted in that editor's text, unsaved edits included. Making that colored editor runs the
// step past Herdr's limit (about a second for 200 KB of JS, docs/herdr-mod-platform.md).
const BIG = Array.from({ length: 8000 }, (_, i) => `const big${i + 1} = ${i + 1};`).join("\n");
assert.ok(BIG.length > COLOR_BYTES, "the file is past the color limit");

// The 1-based line and column of an editor's cursor.
function placeOf(editor) {
  const before = editor.value().slice(0, editor.selected_range().start).split("\n");
  return { line: before.length, column: before.at(-1).length + 1 };
}

// The UTF-16 offset of 1-based `line` and `column` in `text`.
function offsetOf(text, line, column) {
  const lines = text.split("\n");
  return lines.slice(0, line - 1).reduce((sum, l) => sum + l.length + 1, 0) + column - 1;
}

// marks: the host is an editor pane's, which watches HEAD for the change marks (change-track.js);
// its git finds no repository.
function keptOf({ marks = false } = {}) {
  const host = {
    editors: [],
    words: () => translator("en"), features: featuresOf({}), editorKey: null,
    previewing() { return false; },
    makeEditor(_view, options) {
      const editor = editorOf(options.value);
      this.editors.push(editor);
      if (options.language && options.value.length > COLOR_BYTES) spent = true;
      return editor;
    },
    freeEditor() {}, pin() {}, typed() {},
  };
  if (marks) {
    host.gitOf = () => ({ read: async () => ({ ok: false, code: 128, out: "", err: "fatal: not a git repository (or any of the parent directories): .git" }) });
    host.heads = makeHeadWatches({ gitOf: host.gitOf });
  }
  const view = new FileView(host, { id: "t1", file: null }, cx);
  view.file = FILE;
  view.apply(FILE, { state: "code", text: BIG, language: "javascript", bytes: BIG.length }, cx);
  assert.equal(host.editors.length, 1, "the kept tab gets an editor");
  assert.equal(view.content.plain, true, "the editor has no colors");
  // The steps the first showing set run before colors are asked for, as they do in the app.
  steps(() => {});
  const colorsOn = () => {
    steps(() => view.colorsOn(cx));
    assert.equal(host.editors.length, 2, "colors on makes a new editor");
    assert.equal(view.content.editor, host.editors[1]);
    assert.equal(view.content.plain, false, "the new editor has colors");
    return placeOf(host.editors[1]);
  };
  return { view, editor: host.editors[0], colorsOn };
}

// The cursor moved down the file: the colored editor's cursor is on the same line and column.
{
  const { editor, colorsOn } = keptOf();
  const at = offsetOf(BIG, 5000, 7);
  editor.set_selected_range({ start: at, end: at });
  assert.deepEqual(colorsOn(), { line: 5000, column: 7 }, "the colored editor keeps the cursor's place");
}

// Unsaved lines typed above the cursor: the place is counted in the edited text, which the
// colored editor shows.
{
  const { view, editor, colorsOn } = keptOf();
  const text = "// one\n// two\n// three\n" + BIG;
  editor.set_value(text);
  view.edited(editor, cx);
  const at = offsetOf(text, 6003, 4);
  editor.set_selected_range({ start: at, end: at });
  const place = colorsOn();
  assert.equal(view.content.editor.value(), text, "the colored editor shows the unsaved edits");
  assert.deepEqual(place, { line: 6003, column: 4 }, "the colored editor keeps the cursor's place in the edited text");
}

// The same in an editor pane's tab: the change marks count the colored editor's text in the
// next step, with the cursor, not in the step that made it.
{
  const { view, editor, colorsOn } = keptOf({ marks: true });
  assert.ok(view.changes, "the view follows its changes");
  const at = offsetOf(BIG, 5000, 7);
  editor.set_selected_range({ start: at, end: at });
  assert.deepEqual(colorsOn(), { line: 5000, column: 7 }, "the colored editor keeps the cursor's place");
}

// Code within the limits whose long words would take as long to color as a large file's: rows in
// the preview tab, an editor without colors in a kept one, each under a line that says why.
{
  const WORDS = Array(10).fill("x".repeat(1000)).join("\n");
  const said = [];
  const tr = translator("en");
  for (const [preview, body, words] of [[true, "rows", "editor.rows.words"], [false, "plain", "editor.plain.words"]]) {
    const host = {
      words: () => tr, features: featuresOf({}), editorKey: null, previewing: () => preview,
      makeEditor: (_view, options) => editorOf(options.value), freeEditor() {}, pin() {}, typed() {},
    };
    const view = new FileView(host, { id: "t1", file: null }, cx);
    view.file = FILE;
    const shows = (text) => {
      steps(() => view.apply(FILE, { state: "code", text, language: "javascript", bytes: text.length }, cx));
      view.renderBar = (_t, note) => { said.push(note); return ANY; };
      view.renderBody(ANY, tr, cx);
      return said.pop();
    };
    assert.equal(shows(WORDS), tr(words));
    assert.equal(view.content[body], true);
    assert.equal(shows(BIG), tr(preview ? "editor.rows.note" : "editor.plain.note"), "a large file is called one");
  }
}

console.log("ok");
