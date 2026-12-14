// bun view-wiring.test.mjs: what the file view's own render wires up. The key bindings' actions
// reach the handlers render puts on the view's root, and a popup's Esc closes it through the
// host there; the code body render draws sits in a flex column, where its flex_1 gives it the
// height the column leaves. Herdr's modules are stood in by ones that keep the tree, the calls
// made on each element and its action handlers.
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
    InputState: { new: () => ({ on() {}, value: () => "", focus() {}, release() {} }) },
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

const { FileView } = await import("./file-view.js");
const { featuresOf } = await import("../../../core/app/viewer-popup.js");
const { EDITOR_ACTIONS } = await import("../logic/editor-keys.js");
const { translator } = await import("../../../core/i18n/i18n.js");

const propagated = [];
const cx = new Proxy({}, {
  get: (_t, k) => (k === "propagate" ? () => propagated.push("propagate") : k === "then" ? undefined : ANY),
});

// A view of a popup (featuresOf({ popup: true })) or of an editor pane, its header and its
// orphan band left out: only the root and the body are looked at.
function viewOf(popup, escapes) {
  const host = { words: () => translator("en"), features: featuresOf(popup ? { popup: true } : {}), escape: () => { escapes.push("escape"); return true; } };
  const view = new FileView(host, { id: null, file: null }, cx);
  view.header = () => ({ file: null, tr: translator("en") });
  view.orphanShown = () => false;
  return view;
}

// Esc through the root's handler: the first closes the find bar and gives its input's keyboard
// back; the next closes a popup through its host, and in an editor pane does nothing. No
// handler passes the action on.
for (const popup of [true, false]) {
  const escapes = [], released = [];
  const view = viewOf(popup, escapes);
  view.renderBody = () => element("body");
  view.find = { target: "rendering", input: { value: () => "", focus() {}, release: () => released.push("release") }, turns: { drop() {} }, matches: [], at: -1, count: 0, error: null, doc: null, highlights: null, anchor: null };
  const root = view.render(cx).node;
  const esc = root.actions[EDITOR_ACTIONS.closeFind];
  assert.equal(typeof esc, "function", "the root takes the Esc action");
  esc({}, cx);
  assert.equal(view.find, null, "the first Esc closes the find bar");
  assert.deepEqual([released, escapes], [["release"], []]);
  view.render(cx).node.actions[EDITOR_ACTIONS.closeFind]({}, cx);
  assert.deepEqual(escapes, popup ? ["escape"] : [], popup ? "the next Esc closes the popup" : "an editor pane's Esc with no bar does nothing");
}
assert.deepEqual(propagated, [], "no Esc goes on to Herdr");

const isFlex = (node) => node.kind === "v_flex" || node.kind === "h_flex" || node.calls.includes("flex");
// Each element sized by flex_1 under `el`, with the element it sits in.
function flexItems(el, parent = null, out = []) {
  if (!el?.node) return out;
  if (el.node.calls.includes("flex_1")) out.push({ node: el.node, parent });
  for (const kid of el.node.kids) flexItems(kid, el.node, out);
  return out;
}
const editorsIn = (el) => (el?.node ? [...(el.node.kind === "editor" ? [el] : []), ...el.node.kids.flatMap(editorsIn)] : []);

// The code view of a file shown with colors and of a large one shown without (the bar over
// it), each with and without the find bar's marks: in the drawn view, every flex_1 body sits in
// a flex container, and the editor is the content's.
for (const plain of [false, true]) {
  for (const marked of [false, true]) {
    const view = viewOf(false, []);
    view.content = { state: "code", file: "/demo/a.js", editor: { name: "state" }, plain };
    view.find = marked ? { target: "editor", marks: { shares: [0.25, 0.75], current: 0.75 }, input: { value: () => "", focus() {}, release() {} }, turns: { drop() {} }, matches: [], at: -1, count: 0, error: null } : null;
    const drawn = view.render(cx);
    const where = JSON.stringify({ plain, marked });
    const editors = editorsIn(drawn);
    assert.equal(editors.length, 1, where);
    assert.equal(editors[0].node.state, view.content.editor, where);
    const items = flexItems(drawn);
    assert.ok(items.length > 0, `${where}: the body is sized by flex_1`);
    for (const { node, parent } of items) assert.ok(isFlex(parent), `${where}: a flex_1 ${node.kind} sits in a ${parent.kind} that is not a flex container`);
  }
}

console.log("ok");
