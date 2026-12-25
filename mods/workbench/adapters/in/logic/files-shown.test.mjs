// node files-shown.test.mjs: a Files panel read that finds what is drawn asks for no redraw, and
// one that changes anything drawn does (no app, no git).
// - shownOf holds the rows in view alone, each with its git mark and dot: a big folder costs
//   no more to compare than a small one.
// - view-files.js: render keeps shownOf(this) before it draws, and the reads' redraws are the
//   ones sameShown lets through.
// - every field the reads set (refresh, and the methods of the file it calls), and every field
//   render and what it calls read, is in SHOWN, in PARTLY below (shownOf tells part of it) or in
//   LEFT_OUT with the reason it may be: a field in none of them would be one a read changes and
//   leaves undrawn.
// The panel class imports gpui-kit, so node can't load it: its text is read.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SHOWN, shownOf } from "./files-shown.js";
import { sameShown } from "./commit-shown.js";
import { markLookup, rankSearch, visibleRows } from "./files-tree.js";
import { letGo } from "./let-go.js";

// A panel showing a folder of `n` files and one open folder, five rows in view.
const list = (top = 0) => ({ top, drawn: (count) => Math.max(0, Math.min(count - top, 5)) });
const names = (n) => Array.from({ length: n }, (_, i) => `f${String(i).padStart(4, "0")}.txt`);
const entry = (name, dir = false) => ({ name, dir });
function panel({ files = names(20), marks = {}, query = "", top = 0, ...rest } = {}) { // rest: fields set as they are
  const p = Object.fromEntries(SHOWN.map((key) => [key, null]));
  const entries = new Map([["", [entry("src", true), ...files.map((name) => entry(name))]], ["src", [entry("b.txt")]]]);
  return Object.assign(p, {
    root: "/r", read: true, prefix: "", limited: false, gone: false, rows: visibleRows(entries, new Set(["src"]), new Set()), marks: markLookup(marks), list: list(top), found: list(),
    listed: query ? { ok: true, limited: false, files } : null, ranked: query ? rankSearch(files, query) : null, searching: () => Boolean(query), ...rest,
  });
}
const drawn = shownOf(panel());
assert.equal(sameShown(drawn, shownOf(panel())), true, "read again, nothing changed");
assert.equal(sameShown(null, drawn), false, "nothing drawn yet");
for (const [what, now] of Object.entries({
  "a file added": { files: names(21) },
  "a file gone": { files: names(19) },
  "a file renamed in view": { files: ["a.txt", ...names(20).slice(1)] },
  "a file's mark": { marks: { "f0001.txt": "modified" } },
  "a folder's dot": { marks: { "src/deep/x.txt": "added" } },
  "a folder being read": { rows: [{ path: "src/…", depth: 1, loading: true }, ...panel().rows.slice(1)] },
  "scrolled": { top: 1 },
})) assert.equal(sameShown(drawn, shownOf(panel(now))), false, what);
assert.equal(sameShown(drawn, shownOf(panel({ marks: { "f0015.txt": "modified" } }))), true, "a mark out of view");
for (const key of SHOWN) assert.equal(sameShown(drawn, shownOf(panel({ [key]: { changed: key } }))), false, `${key} changed`);

// Searching: the results in the tree's place, with what the notes under them tell.
const found = (rest) => shownOf(panel({ query: "f00", ...rest }));
assert.equal(sameShown(found(), found()), true);
assert.equal(sameShown(drawn, found()), false, "a search started");
for (const [what, now] of Object.entries({
  "another result": { files: ["f00.txt", ...names(20)] },
  "a result's mark": { marks: { "f0001.txt": "modified" } },
  "the list not in yet": { ranked: null },
  "the list failed": { listed: { ok: false } },
  "the list cut": { listed: { ok: true, limited: true } },
  "more matches than shown": { ranked: { ...rankSearch(names(20), "f00"), limited: true } },
  "scrolled": { found: list(1) },
})) assert.equal(sameShown(found(), found(now)), false, what);
assert.equal(sameShown(found(), found({ rows: [] })), true, "the tree isn't drawn while searching");

// A closed panel keeps none of the rows it drew (let-go.js empties one level of a plain object).
for (const last of [drawn, found()]) {
  assert.ok(JSON.stringify(last).includes("f0001.txt"));
  const closed = { drawn: last };
  letGo(closed);
  assert.equal(JSON.stringify(closed).includes(".txt"), false, "rows held by a closed panel");
}

// Only what is in view is asked for: as many marks for 5,000 rows as for 20.
const asked = (n) => {
  let marks = 0;
  const p = panel({ files: names(n) });
  p.marks = { mark: () => { marks++; return null; }, dot: () => false };
  shownOf(p);
  return marks;
};
assert.equal(asked(5000), asked(20));

const here = dirname(fileURLToPath(import.meta.url));
const panelText = readFileSync(join(here, "../panels/view-files.js"), "utf8").replaceAll("\r\n", "\n").split("\n").filter((line) => !/^\s*\/\//.test(line)).join("\n");

// The body of the class method `name(` at two spaces' indent, up to the next `  }` there,
// or of a method written on one line.
function methodBody(text, name) {
  const m = text.match(new RegExp(`\\n {2}${name}\\(.*\\) \\{\\n`));
  if (!m) return text.match(new RegExp(`\\n {2}${name}\\([^)]*\\) \\{ (.*) \\}\\n`))?.[1] ?? "";
  const from = m.index + m[0].length;
  const end = text.indexOf("\n  }", from);
  return text.slice(from, end < 0 ? text.length : end);
}
// The fields a body sets (`this.x =`, `this.x.clear(`…) and reads (`this.x` not called).
const sets = (body) => new Set([...body.matchAll(/\bthis\.(\w+)\s*=(?!=)/g), ...body.matchAll(/\bthis\.(\w+)\.(?:clear|add|delete|set|splice|push)\(/g)].map((m) => m[1]));
const reads = (body) => new Set([...body.matchAll(/\bthis\.(\w+)\b(?!\s*\()/g)].map((m) => m[1]));
// The methods of the file a body calls, and the ones they call.
function reached(body, skip) {
  const seen = new Map(), todo = [body];
  while (todo.length) {
    for (const m of todo.pop().matchAll(/\bthis\.(\w+)\(/g)) {
      const name = m[1], inner = skip.includes(name) || seen.has(name) ? "" : methodBody(panelText, name);
      if (!inner) continue;
      seen.set(name, inner);
      todo.push(inner);
    }
  }
  return seen;
}

// What shownOf tells part of: the rows or results in view with their marks, the list's state.
const PARTLY = ["rows", "marks", "list", "found", "listed", "ranked"];
// What the panel holds that shownOf may leave out, and why.
const LEFT_OUT = {
  drawn: "what the last frame drew",
  context: "the folder taken up; a move empties the panel, which root and read tell",
  on: "the folder's machine; nothing draws it, and it changes only with context",
  folders: "what rows is worked out from (rebuild)",
  entries: "what rows is worked out from (rebuild)",
  open: "what rows is worked out from (rebuild)",
  pending: "which presses still read; the folder's row says so, in rows",
  want: "a path to select once read; the choice it makes is current",
  revealing: "whether that path is a reveal's; nothing draws it",
  revealWaiting: "a request not taken up yet; nothing draws it",
  revealTaken: "the last request taken up; nothing draws it",
  marking: "the marks a menu waits for; nothing draws it",
  repoRoot: "where a menu's Show Diff looks; nothing draws it",
  errorFailure: "which failure the error strip shows; error is its words",
  closedFailures: "the failures closed by hand; error is what is left",
  loading: "whether a read runs; nothing draws it",
  again: "whether another read waits for this one; nothing draws it",
  listing: "whether the search list is being read; nothing draws it",
  listedAt: "when the search list came in; nothing draws it",
  arrived: "whether the folder is just moved to; nothing draws it",
  searchOn: "whether a search was on at the last letter; nothing draws it",
  saved: "the open folders of the folders left",
  seen: "the trees of the folders left",
  watching: "the watch's handle",
  peek: "the reads a peek puts off", away: "the reads put off while the window is unseen",
  stay: "the wait before a folder moved to is read",
  moving: "render's timer", relabeling: "render's timer", unpopping: "render's timer",
  popup: "the File popup this panel opened; nothing draws it",
  query: "the search box, which draws its own text; whether it holds any is searching",
  typing: "whether the search box has the keyboard; its focus and blur redraw",
  keysAt: "where the keyboard goes back to; nothing draws it",
  inputLang: "the language: a change of it redraws every copy (main.js)", lang: "as inputLang", t: "as inputLang",
  dark: "set by render from the theme",
  waits: "the skeletons' sizes, measured by render",
  handle: "the focus handle",
  bare: "set once, by init",
};

const problems = [];
const refresh = methodBody(panelText, "refresh"), readList = methodBody(panelText, "readList"), render = methodBody(panelText, "render");
if (!refresh || !readList || !render) problems.push("refresh, readList or render not found");
const setByRead = new Set([refresh, readList, ...reached(refresh + readList, ["refresh"]).values()].flatMap((body) => [...sets(body)]));
// What render's own handlers call runs on a press, not as it draws, but nothing is lost by asking it too.
const DRAWING = ["renderTree", "renderRow", "renderFound", "renderHit", "foundNotes", "renderSearchBox", "say", "searching"];
const bodies = DRAWING.map((name) => [name, methodBody(panelText, name)]);
for (const [name, body] of bodies) if (!body) problems.push(`${name} not found`);
for (const m of render.matchAll(/\bthis\.(render\w+|foundNotes|say|searching)\(/g)) if (!DRAWING.includes(m[1])) problems.push(`render calls ${m[1]}, which isn't read here`);
const readByRender = new Set([render, ...bodies.map(([, body]) => body)].flatMap((body) => [...reads(body)]));
// → the fields read or drawn that `shown` misses, one line each.
function missing(shown) {
  const out = [], known = (key) => shown.includes(key) || PARTLY.includes(key) || key in LEFT_OUT;
  for (const key of setByRead) if (!known(key)) out.push(`the read sets ${key}, which is neither shown nor left out`);
  for (const key of readByRender) if (!known(key)) out.push(`render reads ${key}, which is neither shown nor left out`);
  for (const key of [...shown, ...PARTLY]) if (key in LEFT_OUT) out.push(`${key} is both shown and left out`);
  return out;
}
problems.push(...missing(SHOWN));
assert.ok(setByRead.has("rows") && readByRender.has("rows"), "the scan finds the rows");
// render keeps what it draws before it draws anything.
const kept = render.indexOf("this.drawn = shownOf(this)");
if (kept < 0) problems.push("render doesn't keep shownOf(this) in this.drawn");
for (const mark of ["return ", "panelFrame("]) { const at = render.indexOf(mark, render.indexOf("const t = theme()")); if (at >= 0 && at < kept) problems.push(`render: ${mark.trim()} before this.drawn`); }
// The reads' redraws: only the ones that compare.
for (const [name, body] of Object.entries({ refresh, readList })) {
  const notifies = [...body.matchAll(/^.*cx\.notify\(\).*$/gm)].map((m) => m[0].trim());
  assert.ok(notifies.length > 0, `${name} redraws somewhere`);
  for (const line of notifies) if (line !== "if (!sameShown(this.drawn, shownOf(this))) cx.notify();") problems.push(`${name}: a redraw that doesn't compare: ${line}`);
}
assert.deepEqual(problems, []);

// The check finds a field left out: one the read sets, one only render reads.
assert.deepEqual(missing(SHOWN.filter((key) => key !== "gone")), ["the read sets gone, which is neither shown nor left out", "render reads gone, which is neither shown nor left out"]);
assert.deepEqual(missing(SHOWN.filter((key) => key !== "listedError")), ["the read sets listedError, which is neither shown nor left out", "render reads listedError, which is neither shown nor left out"]);

console.log("files-shown: ok");
