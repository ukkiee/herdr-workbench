// bun code-body-height.test.mjs: the code body (code-view.js renderCode) takes the height its
// column leaves, with or without a bar over it. An element sized by flex_1 grows only inside a flex container; inside a plain div
// its height is its content's, and the editor's own height is a line or two. Herdr's element
// modules are stood in by ones that keep the tree and the calls made on each element.
import assert from "node:assert/strict";

if (typeof Bun === "undefined") {
  console.log("skip: the stand-ins for Herdr's modules need bun");
  process.exit(0);
}

function element(kind) {
  const node = { kind, calls: [], kids: [] };
  const self = new Proxy(node, {
    get(_t, k) {
      if (k === "node") return node;
      if (k === "then" || typeof k === "symbol") return undefined;
      if (k === "when") return (on, fn) => (on ? fn(self) : self);
      if (k === "child") return (kid) => { node.kids.push(kid); return self; };
      if (k === "children") return (kids) => { node.kids.push(...kids); return self; };
      return (...args) => { node.calls.push(k, ...args.filter((a) => typeof a === "string")); return self; };
    },
  });
  return self;
}
Bun.plugin({
  setup(build) {
    build.module("gpui-kit", () => ({ loader: "object", exports: { div: () => element("div") } }));
    build.module("gpui-base", () => ({
      loader: "object",
      exports: { v_flex: () => element("v_flex"), h_flex: () => element("h_flex"), Editor: { new: (state) => Object.assign(element("editor"), { state }) } },
    }));
    // code-view.js draws its marks with code-rows.js, which reads the font from Herdr's settings.
    build.module("herdr", () => ({ loader: "object", exports: { settings: () => ({}) } }));
  },
});
const { renderCode } = await import("./code-view.js");

const isFlex = (node) => node.kind === "v_flex" || node.kind === "h_flex" || node.calls.includes("flex");
// Every element under `root` sized by flex_1, with the element it sits in.
function flexItems(root, parent = null, out = []) {
  const node = root.node;
  if (node.calls.includes("flex_1")) out.push({ node, parent });
  for (const kid of node.kids) if (kid?.node) flexItems(kid, node, out);
  return out;
}
const editorsIn = (root) => (root?.node ? [root.node.kind === "editor" ? root.node : null, ...root.node.kids.flatMap(editorsIn)].filter(Boolean) : []);
const content = { editor: { name: "state" } };
const marks = { shares: [0.25, 0.5], current: 0.5, tick: "#111", currentTick: "#222" };

// With a bar: a column that fills its place, the bar on top, the body a flex item of it.
for (const m of [null, marks]) {
  const bar = element("div").child("Large file");
  const view = renderCode({}, content, m, bar);
  assert.ok(isFlex(view.node) && view.node.calls.includes("size_full"), "the bar and the body share a column that fills its place");
  assert.equal(view.node.kids[0], bar, "the bar is on top");
  const items = flexItems(view);
  assert.ok(items.length > 0, "the body is sized by flex_1");
  for (const { node, parent } of items) assert.ok(parent && isFlex(parent), `a flex_1 ${node.kind} sits in a ${parent?.kind} that is not a flex container`);
  const editors = editorsIn(view);
  assert.equal(editors.length, 1);
  assert.equal(editors[0].state, content.editor);
  assert.ok(editors[0].calls.includes("size_full"), "the editor fills the body");
}

// Without a bar: the body itself, sized by flex_1 for the column it is put in, holding the
// editor and, with the find bar's marks, one mark per share and the current one.
{
  const plain = renderCode({}, content, null);
  assert.ok(plain.node.calls.includes("flex_1") && plain.node.calls.includes("min_h"));
  assert.equal(editorsIn(plain).length, 1);
  const marked = renderCode({}, content, marks);
  assert.equal(marked.node.kids.length, 1 + marks.shares.length + 1);
  assert.equal(renderCode({}, content, { ...marks, current: null }).node.kids.length, 1 + marks.shares.length);
}

// With change marks: the editor, then the change marks in their kinds' colors, then the find
// bar's marks over them; with or without a bar over the body.
{
  const t = { ansi2: "#0a0", ansi3: "#aa0", ansi4: "#00a", muted: "#888" };
  const changes = [{ top: 0, height: 0.1, kind: "modified" }, { top: 0.4, height: 0, kind: "deleted" }, { top: 0.6, height: 0.2, kind: "whitespace" }];
  const bgOf = (kid) => { const calls = kid?.node?.calls ?? []; const at = calls.indexOf("bg"); return at < 0 ? kid?.node?.kind : calls[at + 1]; };
  for (const bar of [null, element("div").child("Large file")]) {
    const view = renderCode(t, content, marks, bar, null, changes);
    const body = bar ? view.node.kids[1] : view;
    assert.deepEqual(body.node.kids.map(bgOf), ["editor", "#00a", "#888", "#aa0", "#111", "#111", "#222"]);
  }
  assert.deepEqual(renderCode(t, content, null, null, null, changes).node.kids.map(bgOf), ["editor", "#00a", "#888", "#aa0"]);
}

console.log("ok");
