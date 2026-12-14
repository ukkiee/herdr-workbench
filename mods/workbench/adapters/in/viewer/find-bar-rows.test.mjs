// bun find-bar-rows.test.mjs: what the find bar draws from what it is given. Without the new parts
// it is the one row it has always been; with options it draws the three option buttons on or
// off; with replace a second row; an error takes the count's place and colors the input it is
// about. Herdr's element modules are stood in by ones that keep the tree, each element's id,
// tooltip, colors and click handler.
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
// Each element keeps its kind, its children, its id, tooltip, border and text colors, the
// input state it shows, and its click handler.
function element(kind, extra = {}) {
  const node = { kind, kids: [], id: null, tooltip: null, border: null, color: null, click: null, ...extra };
  const self = new Proxy({}, {
    get(_t, k) {
      if (k === "node") return node;
      if (k === "then" || typeof k === "symbol") return undefined;
      if (k === "when") return (on, fn) => (on ? fn(self) : self);
      if (k === "child") return (kid) => { node.kids.push(kid); return self; };
      if (k === "children") return (kids) => { node.kids.push(...kids); return self; };
      if (k === "id" || k === "tooltip") return (value) => { node[k] = value; return self; };
      if (k === "border_color") return (value) => { node.border = value; return self; };
      if (k === "text_color") return (value) => { node.color = value; return self; };
      if (k === "on_click") return (fn) => { node.click = fn; return self; };
      return () => self;
    },
  });
  return self;
}
const made = [];
const FAKES = {
  "gpui-kit": { div: () => element("div") },
  "gpui-base": {
    h_flex: () => element("h_flex"), v_flex: () => element("v_flex"),
    Input: { new: (state) => element("input", { state }) },
    InputState: {
      new: (options) => {
        const state = { options, handlers: {}, on(name, fn) { this.handlers[name] = fn; } };
        made.push(state);
        return state;
      },
    },
  },
};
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

const { renderFindBar, newReplaceInput, FIND_OPTIONS, FIND_ERRORS } = await import("./find-bar.js");
const { queryOf } = await import("../../../core/domain/find-query.js");
const { translator } = await import("../../../core/i18n/i18n.js");
const { findKeyLabels } = await import("../logic/editor-keys.js");

const T = { border: "border", accent: "accent", background: "background", dim: "dim", muted: "muted", foreground: "foreground", hover: "hover", selected: "selected", ansi1: "error" };
const ko = translator("ko"), en = translator("en");
const nodesIn = (el) => (el?.node ? [el.node, ...el.node.kids.flatMap(nodesIn)] : []);
const byId = (el, id) => nodesIn(el).find((node) => node.id === id);
const textOf = (node) => node.kids.filter((kid) => typeof kid === "string").join("");
// The box around an input state: the element whose child shows it.
const boxOf = (el, state) => nodesIn(el).find((node) => node.kids.some((kid) => kid?.node?.state === state));
const query = { name: "query" }, replacement = { name: "replacement" };
const calls = [];
const base = {
  input: query, label: "2/3",
  onPrevious: () => calls.push("previous"), onNext: () => calls.push("next"), onClose: () => calls.push("close"),
  keys: findKeyLabels("macos"),
};
const OPTION_IDS = ["side-viewer-find-match-case", "side-viewer-find-words", "side-viewer-find-regex"];
const REPLACE_IDS = ["side-viewer-find-replace", "side-viewer-find-replace-all"];

// The bar as the file view draws it today: one row, the count, ↑ ↓ ×, no options, no second row.
{
  const bar = renderFindBar(T, base, ko);
  assert.equal(bar.node.kind, "h_flex");
  for (const id of [...OPTION_IDS, ...REPLACE_IDS]) assert.equal(byId(bar, id), undefined, id);
  assert.ok(nodesIn(bar).some((node) => textOf(node) === "2/3"));
  assert.equal(boxOf(bar, query).border, "accent");
  assert.equal(byId(bar, "side-viewer-find-previous").tooltip, "이전 찾은 항목 (⇧F3)");
  assert.equal(byId(bar, "side-viewer-find-next").tooltip, "다음 찾은 항목 (⌘G)");
  assert.equal(byId(renderFindBar(T, base, en), "side-viewer-find-next").tooltip, "Next Occurrence (⌘G)");
  const windows = renderFindBar(T, { ...base, keys: findKeyLabels("windows") }, en);
  assert.deepEqual(["previous", "next", "close"].map((name) => byId(windows, `side-viewer-find-${name}`).tooltip), ["Previous Occurrence (Shift+F3)", "Next Occurrence (F3)", "Close (Esc)"]);
  assert.throws(() => renderFindBar(T, { ...base, keys: undefined }, ko), /key previous/);
  for (const id of ["side-viewer-find-previous", "side-viewer-find-next", "side-viewer-find-close"]) byId(bar, id).click(null, "cx");
  assert.deepEqual(calls.splice(0), ["previous", "next", "close"]);
}

// The bar's options are the ones queryOf reads: every one of them given makes a query, and
// leaving out any one throws there.
{
  const all = Object.fromEntries(FIND_OPTIONS.map((name) => [name, false]));
  assert.equal(queryOf({ text: "x", ...all }).ok, true);
  for (const name of FIND_OPTIONS) {
    const { [name]: _left, ...rest } = all;
    assert.throws(() => queryOf({ text: "x", ...rest }), new RegExp(name));
  }
}

// Options: each button shows its own state, and a press names its option.
{
  const pressed = [];
  const bar = renderFindBar(T, { ...base, options: { matchCase: true, words: false, regex: true }, onOption: (name, cx) => pressed.push([name, cx]) }, ko);
  const [matchCase, words, regex] = OPTION_IDS.map((id) => byId(bar, id));
  assert.deepEqual([matchCase, words, regex].map((node) => node.color), ["foreground", "muted", "foreground"]);
  assert.deepEqual([matchCase, words, regex].map((node) => node.tooltip), ["대/소문자 일치", "단어", "정규식"]);
  for (const node of [matchCase, words, regex]) node.click(null, "cx");
  assert.deepEqual(pressed, [["matchCase", "cx"], ["words", "cx"], ["regex", "cx"]]);
  assert.throws(() => renderFindBar(T, { ...base, options: { matchCase: true, words: false }, onOption: () => {} }, ko), /regex/);
  assert.throws(() => renderFindBar(T, { ...base, options: { matchCase: 1, words: false, regex: false }, onOption: () => {} }, ko), /matchCase/);
  assert.throws(() => renderFindBar(T, { ...base, options: { matchCase: false, words: false, regex: false } }, ko), /onOption/);
}

// The replace row: a second row with its input and buttons, whose presses reach the caller.
{
  const bar = renderFindBar(T, { ...base, replace: { input: replacement, onReplace: (cx) => calls.push(["replace", cx]), onReplaceAll: (cx) => calls.push(["all", cx]) } }, ko);
  assert.equal(bar.node.kind, "v_flex");
  assert.equal(bar.node.kids.length, 2);
  assert.ok(boxOf(bar.node.kids[1], replacement), "the replacement's input is in the second row");
  assert.deepEqual(REPLACE_IDS.map((id) => textOf(byId(bar.node.kids[1], id))), ["바꾸기", "모두 바꾸기"]);
  for (const id of REPLACE_IDS) byId(bar, id).click(null, "cx");
  assert.deepEqual(calls.splice(0), [["replace", "cx"], ["all", "cx"]]);
  assert.throws(() => renderFindBar(T, { ...base, replace: { input: replacement, onReplace: () => {} } }, ko), /onReplaceAll/);
  assert.throws(() => renderFindBar(T, { ...base, replace: { onReplace: () => {}, onReplaceAll: () => {} } }, ko), /input/);
}

// The replacement's input: its placeholder, and Enter replaces as the Replace button does.
{
  const replaced = [];
  const input = newReplaceInput(ko, (cx) => replaced.push(cx));
  assert.equal(made.at(-1), input);
  assert.equal(input.options.placeholder, "바꾸기");
  input.handlers.submit({ shift: false }, "cx");
  assert.deepEqual(replaced, ["cx"]);
  assert.throws(() => newReplaceInput(ko), /onReplace/);
  assert.equal(newReplaceInput(ko, () => {}, "$1").options.value, "$1", "it starts with the remembered replacement");
}

// An error takes the count's place in the error color, and colors the input it is about.
{
  const replace = { input: replacement, onReplace: () => {}, onReplaceAll: () => {} };
  const words = { invalid: "잘못된 패턴", vague: "모호한 패턴", slow: "패턴이 너무 오래 걸립니다", malformed: "형식이 잘못된 대체 문자열" };
  assert.deepEqual(FIND_ERRORS.slice().sort(), Object.keys(words).sort());
  for (const [error, said] of Object.entries(words)) {
    const bar = renderFindBar(T, { ...base, error, replace }, ko);
    const status = nodesIn(bar).find((node) => textOf(node) === said);
    assert.ok(status, error);
    assert.equal(status.color, "error");
    assert.ok(!nodesIn(bar).some((node) => textOf(node) === "2/3"), `${error} hides the count`);
    const failed = error === "malformed" ? replacement : query;
    const other = failed === query ? replacement : query;
    assert.equal(boxOf(bar, failed).border, "error", error);
    assert.equal(boxOf(bar, other).border, "accent", error);
  }
  assert.equal(nodesIn(renderFindBar(T, { ...base, error: "invalid" }, en)).some((node) => textOf(node) === "Bad pattern"), true);
  assert.equal(boxOf(renderFindBar(T, { ...base, error: null }, ko), query).border, "accent");
  assert.throws(() => renderFindBar(T, { ...base, error: "broken" }, ko), /broken/);
}

console.log("ok");
