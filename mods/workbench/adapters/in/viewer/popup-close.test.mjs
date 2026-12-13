// bun popup-close.test.mjs: when a viewer popup goes, and when it stays. The second press of the
// double-click in the Files panel that opened it, landing beside it, does not close it (as
// diff-popup.js strayPress says), while a single press beside it goes on to Herdr, which closes
// it. Closed, a copy is never freed (its
// screen and the handlers it gave Herdr point at each other, and Herdr's engine frees no
// cycles), so after its close and main.js's letGo nothing it reaches still holds the file's text:
// not the code rows, not the parsed markdown, not the code cards. Herdr's modules are stood in;
// functions are not looked into, as their closures can't be.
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

// Each element keeps its kind, the calls made on it, its children, and its handlers.
function element(kind) {
  const node = { kind, calls: [], kids: [], id: null, tooltip: null, actions: {}, handlers: {} };
  const self = new Proxy({}, {
    get(_t, k) {
      if (k === "node") return node;
      if (k === "then" || typeof k === "symbol") return undefined;
      if (k === "when") return (on, fn) => (on ? fn(self) : self);
      if (k === "child") return (kid) => { node.kids.push(kid); return self; };
      if (k === "children") return (kids) => { node.kids.push(...kids); return self; };
      if (k === "id" || k === "tooltip") return (value) => { node[k] = value; return self; };
      if (k === "on_action") return (name, fn) => { node.actions[name] = fn; return self; };
      if (k === "on_mouse_down_out") return (fn) => { node.handlers[k] = fn; return self; };
      return () => { node.calls.push(k); return self; };
    },
  });
  return self;
}
let activeProps = {};
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: () => element("svg") },
  "gpui-base": {
    v_flex: () => element("v_flex"), h_flex: () => element("h_flex"),
    InputState: { new: () => ({ on() {}, value: () => "", focus() {}, release() {} }) },
  },
  herdr: {
    theme: () => new Proxy({}, { get: () => "#808080" }), settings: () => ({}), shared: () => null, setShared: () => {},
    props: () => activeProps, spaces: () => [], panes: () => [], focused: () => null, notify: () => {}, window: () => ({ platform: "macos" }),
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
const { letGo } = await import("../logic/let-go.js");
const { popupOf, popupExits, featuresOf } = await import("../../../core/app/viewer-popup.js");
const { translator } = await import("../../../core/i18n/i18n.js");

const cx = new Proxy({}, { get: (_t, k) => (k === "sleep" ? async () => {} : k === "then" ? undefined : ANY) });

// A line only the shown file holds.
const MARK = "only-in-the-file-a1b2c3";
const CODE = Array.from({ length: 2000 }, (_, i) => `const v${i + 1} = "${MARK}";`).join("\n");
const MARKDOWN = `# Notes\n\n${"Some words. ".repeat(200)}\n\n\`\`\`js\nconst x = "${MARK}";\n\`\`\`\n`;

// A Files panel popup over tab t1 of space s1, showing `file` with `content` read.
function popupOf_(file, content) {
  activeProps = { popup: true, overlay: "overlay-1", files: true, file, conversation: "p1", space: "s1" };
  const host = {
    spaces: () => [{ id: "s1", tabs: [{ id: "t1", index: 1 }] }], focused: () => ({ space: "s1", tab: "t1" }), panes: () => [],
    run: () => {}, notify: () => {}, close: () => {}, words: () => translator("en"),
  };
  const popup = Object.create(ViewerPopup.prototype);
  Object.assign(popup, { popup: popupOf(activeProps), features: featuresOf(activeProps), how: null, marks: null, exits: popupExits(host), space: "s1" });
  popup.view = new FileView(popup, { id: null, file: null }, cx);
  popup.view.file = file;
  popup.view.apply(file, { ...content, bytes: content.text.length }, cx);
  return popup;
}

// Where strings holding MARK are still reached from `root`, as paths of fields.
function holding(root) {
  const found = [];
  const seen = new Set();
  const queue = [[root, "popup"]];
  while (queue.length > 0) {
    const [value, path] = queue.shift();
    if (typeof value === "string") {
      if (value.includes(MARK)) found.push(path);
      continue;
    }
    if (value === null || typeof value !== "object" || seen.has(value)) continue;
    seen.add(value);
    if (value instanceof Map) {
      for (const [k, v] of value) queue.push([k, `${path}<key>`], [v, `${path}.get(${String(k).slice(0, 30)})`]);
      continue;
    }
    if (value instanceof Set) {
      for (const v of value) queue.push([v, `${path}<item>`]);
      continue;
    }
    for (const key of Object.getOwnPropertyNames(value)) {
      const d = Object.getOwnPropertyDescriptor(value, key);
      if ("value" in d) queue.push([d.value, `${path}.${key}`]);
    }
  }
  return found;
}

// Code shown as rows, and markdown shown as its rendering with a code card: once the popup
// has closed as main.js closes a copy (its close, then letGo), none of it is reached.
for (const [file, content] of [
  ["/demo/a.js", { state: "code", text: CODE, language: "javascript" }],
  ["/demo/notes.md", { state: "markdown", text: MARKDOWN, language: "markdown" }],
]) {
  const popup = popupOf_(file, content);
  assert.notDeepEqual(holding(popup), [], `${file}: the open popup holds the file`);
  await popup.close(cx);
  letGo(popup);
  assert.deepEqual(holding(popup), [], `${file}: the closed popup still holds the file's text`);
}

// A press beside the popup, through the handler on the root it draws: a double-click's second
// press stops there, a first press goes on.
{
  const popup = popupOf_("/demo/a.js", { state: "code", text: CODE, language: "javascript" });
  popup.view.header = () => ({ file: null, tr: translator("en") });
  popup.view.orphanShown = () => false;
  popup.view.renderBody = () => element("body");
  const out = popup.render(cx).node.handlers.on_mouse_down_out;
  assert.equal(typeof out, "function", "the popup takes the presses beside it");
  for (const [clicks, stops] of [[2, true], [1, false]]) {
    let stopped = false;
    out({ click_count: clicks }, new Proxy({}, { get: (_t, k) => (k === "stop_propagation" ? () => { stopped = true; } : k === "then" ? undefined : ANY) }));
    assert.equal(stopped, stops, `a press of click_count ${clicks} beside the popup ${stops ? "is kept from closing it" : "closes it"}`);
  }
}

console.log("ok");
