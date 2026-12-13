// bun save-tip.test.mjs: the save button's tooltip names the save key of the window's platform,
// the key the editor binds (editor-keys.js): Cmd+S on macOS, Ctrl+S on Windows and Linux, in
// each language. Herdr's element modules are stood in by ones that keep each element's id and
// tooltip.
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
  "gpui-base": { h_flex: () => element("h_flex"), v_flex: () => element("v_flex") },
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

const { renderHeader } = await import("./header.js");
const { featuresOf } = await import("../../../core/app/viewer-popup.js");
const { translator } = await import("../../../core/i18n/i18n.js");

const nodesIn = (el) => (el?.node ? [el.node, ...el.node.kids.flatMap(nodesIn)] : []);
function saveTip(platform, lang) {
  const header = renderHeader({}, {
    file: "/demo/a.js", state: "code", platform, features: featuresOf({}),
    status: { kind: "edited", message: "Edited", tip: "Edited", buttons: ["save"] }, tr: translator(lang),
  });
  return nodesIn(header).find((node) => node.id === "side-viewer-save")?.tooltip;
}

for (const [platform, en, ko] of [
  ["macos", "Save (⌘S)", "저장 (⌘S)"],
  ["windows", "Save (Ctrl+S)", "저장 (Ctrl+S)"],
  ["linux", "Save (Ctrl+S)", "저장 (Ctrl+S)"],
  [null, "Save (⌘S)", "저장 (⌘S)"],
]) {
  assert.equal(saveTip(platform, "en"), en, String(platform));
  assert.equal(saveTip(platform, "ko"), ko, String(platform));
}

console.log("ok");
