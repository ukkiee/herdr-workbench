// bun code-rows-find.test.mjs: where the find bar's matches fall in code rows. A match's UTF-16
// offsets become a row and the columns its characters are drawn at, tabs expanded by the rule
// expandTabs draws them with; the rows search only the text they show (codeLines' cut); the
// view slides sideways to a match out of view; and a row paints each match in view behind its
// text, the current one in its own color, with the marks beside the rows. Herdr's modules are
// stood in by ones that keep the tree.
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
  "gpui-kit": { div: () => element("div") },
  "gpui-base": { v_flex: () => element("v_flex"), h_flex: () => element("h_flex") },
  herdr: { settings: () => ({}) },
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

const { expandTabs, tabColumns, shownSource, rowOf, rowFinds, leftFor, changeMark, findMark, CodeRows } = await import("./code-rows.js");
const findMarkCalls = () => findMark(0.3, false, "#ff0").node.calls;
const { codeLines } = await import("../logic/file-edit.js");

// An offset's column is the length of the line before it once its tabs are expanded, for every
// offset of lines with tabs after ASCII, Hangul and a character outside the BMP.
for (const line of ["\tab", "a\tb\t\tc", "ab\t", "한\t글\tx", "😀\tz", "no tabs", "\t\t", ""]) {
  const offsets = Array.from({ length: line.length + 1 }, (_, i) => i);
  assert.deepEqual(tabColumns(line, offsets), offsets.map((o) => expandTabs(line.slice(0, o)).length), JSON.stringify(line));
}
assert.deepEqual(tabColumns("a\tb", [2]), [4], "a tab after one column fills to the stop at 4");
assert.deepEqual(tabColumns("\t\tx", [1, 2, 3]), [4, 8, 9]);
assert.deepEqual(tabColumns("ab", [5]), [2], "an offset past the end is the end");
assert.throws(() => tabColumns("a\tb", [2, 1]), RangeError);

// The rows search the text they show: all of it, or its start up to the end of the last line
// shown when codeLines cut it; each line starts in it where shownSource says.
for (const [text, limits] of [
  ["a\nb\n", {}], ["a\r\nbc\r\nd", {}], ["one\ntwo\nthree", { lines: 2 }], ["abcdef\nghij", { chars: 8 }], ["x\r\ny\r\nz", { lines: 2 }], ["", {}],
]) {
  const { lines, cut } = codeLines(text, limits);
  const { starts, source } = shownSource(text, lines, cut);
  assert.equal(starts.length, lines.length);
  lines.forEach((line, i) => assert.equal(text.slice(starts[i], starts[i] + line.length), line, `${JSON.stringify(text)} line ${i}`));
  assert.ok(text.startsWith(source), "the source is the start of the text");
  if (cut) assert.equal(source.length, starts.at(-1) + lines.at(-1).length, "a cut text ends with its last line shown");
  else assert.equal(source, text);
}
assert.equal(shownSource("one\ntwo\nthree", ...Object.values(codeLines("one\ntwo\nthree", { lines: 2 }))).source, "one\ntwo");
assert.equal(shownSource("abcdef\nghij", ...Object.values(codeLines("abcdef\nghij", { chars: 8 }))).source, "abcdef\ngh");

assert.deepEqual([0, 3, 4, 7, 8, 100].map((offset) => rowOf([0, 4, 8], offset)), [0, 0, 1, 1, 2, 2]);
assert.equal(rowOf([], 0), -1);

// A row's matches in expanded columns: the tab before them moves them, the current one is
// marked, a match over a line break has a part on each line, and the view's columns cut them.
{
  const line = "\tfoo foo";
  const matches = [{ start: 2, end: 5 }, { start: 11, end: 14 }, { start: 15, end: 18 }, { start: 40, end: 41 }];
  assert.deepEqual(rowFinds({ line, start: 10, matches, at: 2, from: 0, to: 100 }),
    [{ from: 4, to: 7, current: false }, { from: 8, to: 11, current: true }]);
  assert.deepEqual(rowFinds({ line, start: 10, matches, at: 2, from: 5, to: 9 }),
    [{ from: 5, to: 7, current: false }, { from: 8, to: 9, current: true }]);
  assert.deepEqual(rowFinds({ line, start: 10, matches: [{ start: 0, end: 2 }], at: 0, from: 0, to: 100 }), []);
  const across = [{ start: 1, end: 5 }];
  assert.deepEqual(rowFinds({ line: "ab", start: 0, matches: across, at: 0, from: 0, to: 100 }), [{ from: 1, to: 2, current: true }]);
  assert.deepEqual(rowFinds({ line: "cdef", start: 3, matches: across, at: 0, from: 0, to: 100 }), [{ from: 0, to: 2, current: true }]);
  // A match on the line break alone shows on neither line.
  assert.deepEqual(rowFinds({ line: "ab", start: 0, matches: [{ start: 2, end: 3 }], at: 0, from: 0, to: 100 }), []);
  // Matches that touch paint as one, apart from the current one.
  const each = Array.from({ length: 6 }, (_, i) => ({ start: i, end: i + 1 }));
  assert.deepEqual(rowFinds({ line: "abcdef", start: 0, matches: each, at: 3, from: 0, to: 100 }),
    [{ from: 0, to: 3, current: false }, { from: 3, to: 4, current: true }, { from: 4, to: 6, current: false }]);
  // At most `most` parts: the current one always, then the first others.
  const spaced = Array.from({ length: 10 }, (_, i) => ({ start: 2 * i, end: 2 * i + 1 }));
  const line10 = "b ".repeat(10);
  const parts = (at, most) => rowFinds({ line: line10, start: 0, matches: spaced, at, from: 0, to: 100, most }).map((p) => (p.current ? `[${p.from}]` : p.from)).join(" ");
  assert.equal(parts(-1, 3), "0 2 4");
  assert.equal(parts(8, 3), "0 2 [16]");
  assert.equal(parts(1, 3), "0 [2] 4");
  assert.equal(parts(8, Infinity), "0 2 4 6 8 10 12 14 [16] 18");
  // A match past the columns in view is left out, and so is one left of them.
  assert.equal(rowFinds({ line: line10, start: 0, matches: spaced, at: -1, from: 4, to: 9 }).map((p) => p.from).join(" "), "4 6 8");
}

// A row scrolled right starts from the first match in view, through tabs too: every `from`
// gives the parts a view from column 0 gives, cut to the columns in view.
{
  const line = "aa\t\ta\taa a\t a";
  const matches = [...line.matchAll(/a/g)].map((m) => ({ start: m.index, end: m.index + 1 }));
  const whole = rowFinds({ line, start: 0, matches, at: -1, from: 0, to: 100 });
  const width = expandTabs(line).length;
  for (let from = 0; from <= width + 1; from++) {
    const cut = whole.map((part) => ({ ...part, from: Math.max(part.from, from) })).filter((part) => part.to > part.from);
    assert.deepEqual(rowFinds({ line, start: 0, matches, at: -1, from, to: 100 }), cut, `from ${from}`);
  }
}

// The view slides only for a match out of view, and then shows all of it, within 0..most.
for (const [view, from, to] of [
  [{ left: 0, columns: 80, most: 500 }, 10, 13], [{ left: 0, columns: 80, most: 500 }, 200, 203],
  [{ left: 300, columns: 80, most: 500 }, 10, 13], [{ left: 0, columns: 80, most: 500 }, 75, 85], [{ left: 40, columns: 80, most: 500 }, 0, 3],
]) {
  const left = leftFor(view, from, to);
  assert.ok(left >= 0 && left <= view.most, `${from}: ${left} in 0..most`);
  assert.ok(from >= left && to <= left + view.columns, `${from}..${to} shows from ${left}`);
  if (from >= view.left && to <= view.left + view.columns) assert.equal(left, view.left, "a match in view leaves the view");
}
assert.equal(leftFor({ left: 0, columns: 80, most: 50 }, 200, 203), 50, "never past the most");
assert.equal(leftFor({ left: 300, columns: 80, most: 500 }, 11, 17), 0, "back to the line's start when its first view shows the match");
assert.equal(leftFor({ left: 300, columns: 80, most: 500 }, 100, 106), 92, "a match past the first view still a step in");

// A row draws a layer per match in view behind its text: the columns before it and its own,
// in the row's expanded text, the current match in the current color; and the marks beside.
{
  const timers = { after: () => ({ cancel() {} }) };
  const cx = new Proxy({}, { get: (_t, k) => (k === "then" ? undefined : k === "timer" ? timers : ANY) });
  const t = new Proxy({}, { get: (_t, k) => `theme-${String(k)}` });
  const rows = new CodeRows("rows", {});
  const text = "x\n\tfoo bar foo\ny";
  rows.show(text, "/demo/a.txt");
  Object.assign(rows.list, { height: 400, fit: 20 });
  rows.width = 800;
  const matches = [{ start: 3, end: 6 }, { start: 11, end: 14 }];
  rows.showFound(matches, 1);
  assert.equal(rows.mark, 1, "the current match's line is marked");
  const colors = { match: "M", current: "C", tick: "T", currentTick: "K" };
  const tree = rows.render(t, cx, { shares: [0.5], current: 0.5, colors });
  const all = [];
  const walk = (el) => { if (el?.node) { all.push(el.node); el.node.kids.forEach(walk); } };
  walk(tree);
  const painted = (color) => all.filter((n) => n.calls.some(([k, v]) => k === "bg" && v === color));
  const expanded = expandTabs("\tfoo bar foo");
  for (const [color, match] of [["M", matches[0]], ["C", matches[1]]]) {
    const [piece] = painted(color);
    assert.ok(piece, `a piece painted ${color}`);
    const layer = all.find((n) => n.kids.some((k) => k?.node === piece));
    const [from, to] = tabColumns("\tfoo bar foo", [match.start - 2, match.end - 2]);
    assert.equal(piece.kids.join(""), expanded.slice(from, to), `${color}: the match's own text`);
    const before = layer.kids.filter((k) => k?.node !== piece).map((k) => (typeof k === "string" ? k : k.node.kids.join(""))).join("");
    assert.equal(before, expanded.slice(0, from), `${color}: the columns before it`);
    assert.ok(layer.calls.some(([k, v]) => k === "text_color" && /^#[0-9a-f]{6}00$/i.test(v)), "the layer's text draws nothing");
  }
  assert.equal(painted("T").length, 1, "one mark per slice");
  assert.equal(painted("K").length, 1, "the current match's mark");
  rows.showFound(null, -1);
  const plain = [];
  const walkPlain = (el) => { if (el?.node) { plain.push(el.node); el.node.kids.forEach(walkPlain); } };
  walkPlain(rows.render(t, cx, null));
  assert.equal(plain.filter((n) => n.calls.some(([k, v]) => k === "bg" && (v === "M" || v === "C"))).length, 0, "no matches: nothing painted");
}

// A change mark sits on the left half of the find marks' strip, 3 px wide, at its share of the
// height and as tall as its share, never under 2 px, and takes no mouse events, so the
// scrollbar under it still takes the presses and drags.
{
  const calls = changeMark(0.3, 0.1, "#0f0").node.calls;
  const set = Object.fromEntries(calls.map(([k, ...args]) => [k, args]));
  assert.ok("absolute" in set);
  assert.deepEqual([set.right, set.w, set.top, set.h, set.min_h, set.bg], [[3], [3], ["30.000%"], ["10.000%"], [2], ["#0f0"]]);
  assert.deepEqual(calls.filter(([k]) => k.startsWith("on_")), [], "no mouse handlers");
  const find = Object.fromEntries(findMarkCalls().map(([k, ...args]) => [k, args]));
  assert.deepEqual([find.right, find.w], [[0], [6]], "the find marks take the whole strip");
}

// The rows draw the change marks (colored by kind) before the find marks, so a find mark is
// drawn over a change mark where they meet; with no changes there are none.
{
  const timers = { after: () => ({ cancel() {} }) };
  const cx = new Proxy({}, { get: (_t, k) => (k === "then" ? undefined : k === "timer" ? timers : ANY) });
  const t = new Proxy({}, { get: (_t, k) => `theme-${String(k)}` });
  const rows = new CodeRows("rows", {});
  rows.show("a\nb\nc\nd", "/demo/a.txt");
  Object.assign(rows.list, { height: 400, fit: 20 });
  rows.width = 800;
  const changes = [{ top: 0, height: 0.25, kind: "added" }, { top: 0.5, height: 0, kind: "deleted" }];
  const colors = { match: "M", current: "C", tick: "T", currentTick: "K" };
  const bgOf = (kid) => kid?.node?.calls.find(([k]) => k === "bg")?.[1] ?? null;
  const kids = rows.render(t, cx, { shares: [0.5], current: 0.5, colors }, changes).node.kids.map(bgOf).filter(Boolean);
  assert.deepEqual(kids, ["theme-ansi2", "theme-muted", "T", "K"]);
  assert.deepEqual(rows.render(t, cx, null, changes).node.kids.map(bgOf).filter(Boolean), ["theme-ansi2", "theme-muted"]);
  assert.deepEqual(rows.render(t, cx, null).node.kids.map(bgOf).filter(Boolean), []);
}

console.log("ok");
