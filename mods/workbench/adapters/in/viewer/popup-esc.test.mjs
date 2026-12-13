// bun popup-esc.test.mjs: a Files panel popup tells the panel it closed, and whether Esc closed
// it, and the panel gives its search box the keyboard back only for Esc (view-files.js
// popupGone). An Esc pressed while the popup's new tab is being placed leaves the popup open,
// so the close that follows the placing is not Esc's. The Esc goes through the action handler
// the popup's file view puts on its root, the placing through popupExits with a host whose
// spaces() lists the new tab only once it is placed. Herdr's modules are stood in.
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
const shared = [];
let activeProps = {};
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: () => element("svg") },
  "gpui-base": {
    v_flex: () => element("v_flex"), h_flex: () => element("h_flex"),
    InputState: { new: () => ({ on() {}, value: () => "", focus() {}, release() {} }) },
  },
  herdr: {
    theme: () => new Proxy({}, { get: () => "#808080" }), settings: () => ({}), shared: () => null,
    setShared: (key, value) => shared.push({ key, value }), props: () => activeProps,
    spaces: () => [], panes: () => [], focused: () => null, notify: () => {}, window: () => ({ platform: "macos" }),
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

const { ViewerPopup } = await import("./file-popup.js");
const { FileView } = await import("./file-view.js");
const { default: FilesView } = await import("../panels/view-files.js");
const { popupOf, popupExits, featuresOf, POPUP_CLOSED_KEY } = await import("../../../core/app/viewer-popup.js");
const { EDITOR_ACTIONS } = await import("../logic/editor-keys.js");
const { translator } = await import("../../../core/i18n/i18n.js");

const cx = new Proxy({}, {
  get: (_t, k) => (k === "propagate" ? () => assert.fail("Esc went on to Herdr") : k === "sleep" ? async () => {} : k === "then" ? undefined : ANY),
});

// A Files panel popup over tab t1 of space s1 that opens /demo/a.js in a new tab (`placing`:
// tab.new makes t2, which spaces() lists only once `listed` is set), or closes at once.
async function run({ placing }) {
  activeProps = { popup: true, overlay: "overlay-1", files: true, file: "/demo/a.js", conversation: "p1", space: "s1" };
  shared.length = 0;
  const events = [];
  let listed = false;
  const host = {
    spaces: () => [{ id: "s1", tabs: [{ id: "t1", index: 1 }, ...(listed ? [{ id: "t2", index: 2 }] : [])] }],
    focused: () => ({ space: "s1", tab: "t1" }), panes: () => [],
    run: (name) => events.push(name), notify: () => events.push("notify"),
    close: () => events.push("closeOverlay"), words: () => translator("en"),
  };
  const popup = Object.create(ViewerPopup.prototype);
  Object.assign(popup, { popup: popupOf(activeProps), features: featuresOf(activeProps), how: null, marks: null, exits: popupExits(host) });
  const view = new FileView(popup, { id: null, file: null }, cx);
  view.header = () => ({ file: null, tr: translator("en") });
  view.orphanShown = () => false;
  view.renderBody = () => element("body");
  const place = placing ? popup.exits.toTab(activeProps.file, "s1") : null;
  if (placing) assert.equal(typeof place, "function", "the new tab is not listed yet: placing goes on in a task");
  view.render(cx).node.actions[EDITOR_ACTIONS.closeFind]({}, cx);
  const afterEsc = [...events];
  if (placing) {
    listed = true;
    await place(async () => {});
  }
  await popup.close(cx);
  const note = shared.find(({ key }) => key === POPUP_CLOSED_KEY)?.value;
  const focus = [];
  const panel = Object.create(FilesView.prototype);
  Object.assign(panel, { popup: { id: "overlay-1", at: 0, search: true }, query: { value: () => "a", focus: () => focus.push("search") } });
  panel.popupGone(note);
  return { afterEsc, events, note, focus };
}

// Esc with nothing being placed closes the popup, and the search box gets the keyboard back.
{
  const { afterEsc, note, focus } = await run({ placing: false });
  assert.deepEqual(afterEsc, ["closeOverlay"]);
  assert.equal(note.escaped, true);
  assert.deepEqual(focus, ["search"]);
}

// Esc while the new tab is being placed leaves the popup open; the placing shows the tab and
// closes the popup, and the search box is left as it was.
{
  const { afterEsc, events, note, focus } = await run({ placing: true });
  assert.deepEqual(afterEsc, ["tab.new"], "the popup stays while its new tab is placed");
  assert.deepEqual(events, ["tab.new", "tab.move", "tab.select", "closeOverlay"]);
  assert.equal(note.escaped, false, "the close that ends the placing is not Esc's");
  assert.deepEqual(focus, []);
}

console.log("ok");
