// bun diff-nav-scene.test.mjs: moving through a diff without closing it, on the Diff screen
// (view-diff.js) drawn over real repositories, with Herdr's modules stood in (as
// pr-popup-scene.test.mjs does): from change to change by key, button and command, the line
// that says the next press goes on, and in a Diff popup from file to file of the list it was
// opened from, with reads that answer late or not at all.
import "../../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tempDir } from "../../../../../tools/temp-dir.mjs";

if (typeof Bun === "undefined") {
  console.log("skip: the stand-ins for Herdr's modules need bun");
  process.exit(0);
}

const here = dirname(fileURLToPath(import.meta.url));
const MOD = join(here, "../../..");

const ANY = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? (hint) => (hint === "number" ? 0 : "") : k === "then" ? undefined : k === Symbol.iterator ? function* () {} : ANY),
  apply: () => ANY,
  construct: () => ANY,
});
const nodes = new WeakMap();
function element(kind, arg) {
  const node = { kind, arg, calls: {}, children: [] };
  const self = new Proxy({}, {
    get(_t, k) {
      if (k === "then" || typeof k === "symbol") return undefined;
      if (k === "when") return (on, fn) => (on ? fn(self) : self);
      if (k === "map") return (fn) => fn(self);
      if (k === "child") return (c) => { node.children.push(c); return self; };
      if (k === "children") return (cs) => { node.children.push(...cs); return self; };
      return (...args) => { node.calls[k] = args; return self; };
    },
  });
  nodes.set(self, node);
  return self;
}
const view = (el) => nodes.get(el);
function find(el, prefix, out = []) {
  const node = view(el) ?? (Array.isArray(el?.children) ? el : undefined);
  if (!node) return out;
  if (String(node.calls.id?.[0] ?? "").startsWith(prefix)) out.push(node);
  for (const c of node.children) find(c, prefix, out);
  return out;
}
const textOf = (node) => node.children.map((c) => (typeof c === "string" ? c : view(c) ? textOf(view(c)) : "")).join("");

// ---- git, run for real. A gate on a file's path holds that file's diff until it opens, and
// says how it ends then: "ok", "fail" (git refuses).

const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const gates = new Map();
const gate = (path) => { let open; const one = { asked: 0, wait: new Promise((done) => { open = done; }) }; one.open = open; gates.set(path, one); return one; };
let running = 0, held = 0, asked = [], most = 0;
async function exec(cmd, args = [], { cwd } = {}) {
  const path = args.at(-1), one = gates.get(path);
  running++;
  try {
    if (args.includes("diff")) asked.push(path);
    if (one) {
      one.asked++; held++; most = Math.max(most, held);
      let how;
      try { how = await one.wait; } finally { held--; }
      if (how === "fail") return { code: 128, stdout: "", stderr: "fatal: late " + path };
    }
    return await new Promise((resolve, reject) => {
      execFile(cmd, args, { cwd, env, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err && typeof err.code !== "number") return reject(err);
        resolve({ code: err ? err.code : 0, stdout, stderr });
      });
    });
  } finally { running--; }
}

// ---- Herdr

let platform = "macos", overlays = [], did = [], watches = [];
const kept = new Map(); // the files the mod keeps for itself, by path
const shared = new Map();
const COLORS = new Proxy({}, { get: (_t, k) => String(k) });
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: (path) => element("svg", path), image: (path) => element("image", path), View: class {} },
  "gpui-base": { h_flex: () => element("h_flex"), v_flex: () => element("v_flex") },
  herdr: {
    exec, window: () => ({ platform, visible: true, active: true }), theme: () => COLORS, settings: () => ({}),
    panes: () => [{ pane: "p1", terminal: "t1", tab: "tab1", cwd: "/w" }], focused: () => ({ pane: "p1", terminal: "t1" }), spaces: () => [], layout: () => null, machines: () => [],
    shared: (key) => shared.get(key) ?? null, setShared: (key, value) => { shared.set(key, value); },
    localStorage: { getItem: () => null, setItem: () => {} }, notify: () => {},
    openOverlay: (spec) => { overlays.push(spec); return "overlay-" + overlays.length; }, closeOverlay: (id) => { did.push(["close", id]); },
    run: (name, args) => { did.push([name, args]); },
    appHome: () => join(REPO, ".git"), readTextFile: async (path) => kept.get(path) ?? null, writeTextFile: async (path, text) => { kept.set(path, text); },
    watchFolder: (dir) => {
      const one = { dir, live: true };
      watches.push(one);
      return Object.assign(new Promise((done) => { one.change = (paths) => { one.live = false; done(paths); }; }), { cancel: () => { one.live = false; } });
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

const { default: DiffView, openDiff } = await import("./view-diff.js");
const { FileDiff, openFileDiff } = await import("./view-compare-files.js");
const { letGo } = await import("../logic/let-go.js");
const { translator } = await import("../../../core/i18n/i18n.js");

function host() {
  // Timers as Herdr keeps them: rung by a check, unless cancelled. refuses: the host takes no
  // more tasks.
  const h = { timers: [], notified: 0, stopped: false, refuses: false };
  const timer = (one) => {
    if (h.refuses) throw new Error("outstanding host task limit reached (1024)");
    h.timers.push(one);
    return { cancel: () => { one.off = true; } };
  };
  h.cx = new Proxy({}, {
    get: (_t, k) => {
      if (k === "spawn") return (fn) => { if (h.refuses) throw new Error("outstanding host task limit reached (1024)"); fn(h.cx); return ANY; };
      if (k === "notify") return () => { h.notified++; };
      if (k === "timer") return { every: (ms, fn) => timer({ every: ms, fn }), after: (ms, fn) => timer({ after: ms, fn }) };
      if (k === "stop_propagation") return () => { h.stopped = true; };
      return k === "then" ? undefined : ANY;
    },
  });
  h.live = (kind, ms) => h.timers.filter((one) => one[kind] === ms && !one.off);
  // Rings the one-shot timers set for ms once.
  h.ring = async (ms) => { for (const one of h.live("after", ms)) { one.off = true; one.fn(h.cx); } await h.settle(); };
  h.poll = async () => { for (const one of h.live("every", 10000)) one.fn(h.cx); await h.settle(); };
  // Until no git runs but what a gate holds.
  h.settle = async () => { for (let calm = 0; calm < 3;) { await new Promise((done) => setImmediate(done)); calm = running === held ? calm + 1 : 0; } };
  return h;
}

const SCREENS = { diff: DiffView, "compare-diff": FileDiff };
let size = { width: 1200, height: 200 }; // the room under the header: 10 rows
// A copy of the Diff screen with props, its first read answered and drawn.
async function open(props, { lang = "en", overlay = null } = {}) {
  const h = host(), screen = new SCREENS[props.view ?? "diff"]();
  Object.assign(screen, { t: translator(lang), lang, bus: { id: "popup" } });
  screen.init(overlay ? { ...props, overlay } : props, h.cx);
  const one = { h, screen };
  await h.ring(0);
  draw(one);
  return one;
}
// The popup openDiff or openFileDiff opened last, as Herdr starts it.
const openPopup = (options) => { const spec = overlays.at(-1); return open(spec.props, { overlay: "overlay-" + overlays.length, ...options }); };
const STRIP = 26;
// Draws until the sizes the app measures have settled: the line under the diff takes its height
// from the body.
function draw({ screen, h }) {
  let root;
  for (let i = 0; i < 4; i++) {
    root = screen.render(h.cx);
    const height = size.height - (find(root, "diff-end").length ? STRIP : 0);
    find(root, "diff-body")[0].calls.on_size_change[0]({ width: size.width, height }, h.cx);
    find(root, "diff-rows")[0]?.calls.on_size_change?.[0]({ width: size.width, height }, h.cx);
  }
  return root;
}
function press(one, keystroke, { is_held } = {}) {
  one.h.stopped = false;
  view(draw(one)).calls.on_key_down[0]({ keystroke, key: keystroke.split("-").pop(), is_held }, one.h.cx);
}
const button = (one, id) => find(draw(one), id)[0];
const click = (one, id) => button(one, id).calls.on_click[0]({ click_count: 1 }, one.h.cx);
const off = (one, id) => !button(one, id).calls.on_click;
// The rows drawn, each { text, now }: now, whether the band of the change it is at is on it.
function rowsIn(one) {
  const list = find(draw(one), "diff-rows")[0];
  if (!list) return [];
  return view(list.children[0]).children.map((el) => {
    const node = view(el);
    return { text: textOf(node), now: node.children.some((c) => view(c)?.calls.absolute && view(c).calls.w?.[0] === 3 && view(c).calls.bg?.[0] === "accent") };
  });
}
const band = (one) => rowsIn(one).map((row, i) => (row.now ? one.screen.list.top + i : -1)).filter((i) => i >= 0);
const topOf = (one) => { draw(one); return one.screen.list.top; };
const said = (one) => find(draw(one), "diff-end").map(textOf).join("");
const headOf = (one) => textOf(view(view(draw(one)).children[0]));
const nameOf = (one) => one.screen.path;
const waiting = (one) => find(draw(one), "diff-body")[0];

// ---- the repository

const REPO = realpathSync(tempDir("workbench-diff-nav-"));
const git = (...args) => execFileSync("git", args, { cwd: REPO, env, encoding: "utf8" }).trim();
const lines = (n, change = {}) => Array.from({ length: n }, (_, i) => change[i + 1] ?? "line " + (i + 1)).join("\n") + "\n";
const put = (name, text) => writeFileSync(join(REPO, name), text);
git("init", "-q", "-b", "main");
git("config", "user.name", "Test"); git("config", "user.email", "test@example.com");
put("a.txt", lines(200)); put("b.txt", lines(200)); put("c.bin", "\0one"); put("d.txt", lines(30)); put("e.txt", lines(30)); put("same.txt", lines(5)); put("end.txt", "one\ntwo"); put("old.txt", lines(12));
git("add", "."); git("commit", "-qm", "one");
const FIRST = git("rev-parse", "HEAD");
put("b.txt", lines(200, { 100: "in the commit" })); git("mv", "old.txt", "new.txt"); put("new.txt", lines(12, { 6: "six" }));
git("add", "."); git("commit", "-qm", "two");
const SECOND = git("rev-parse", "HEAD");
// a.txt's rows: a hunk of one change (rows 4-5), another (13-14), one of two changes parted by two
// lines (22-23, 26-27) and one at the end (35-36); 38 rows.
const A = { 5: "five", 60: "sixty", 120: "one two zero", 123: "one two three", 199: "almost" };
put("a.txt", lines(200, A)); put("c.bin", "\0two"); put("d.txt", lines(30, { 1: "first", 30: "last" })); put("e.txt", lines(30, { 15: "fifteen" })); put("end.txt", "one\nTWO");
const target = (path, rest = {}) => ({ root: REPO, on: null, path, commit: null, status: "modified", oldPath: null, ...rest });
const CHANGES = [[4, 5], [13, 14], [22, 23], [26, 27], [35, 36]];

// ---- from change to change

{
  // Opened at the top, at the first change, which the band says.
  const one = await open(target("a.txt"));
  assert.equal(one.screen.rows.length, 38);
  assert.equal(topOf(one), 0);
  assert.deepEqual(band(one), CHANGES[0]);

  // Each press goes to the next one, its first line under three lines of context, and doesn't
  // scroll for one that is all in view. At the end of the file the list can't go further, and
  // the band alone moves.
  const steps = [];
  for (let i = 0; i < 4; i++) { press(one, "f7"); steps.push([topOf(one), band(one)]); }
  assert.deepEqual(steps, [[10, CHANGES[1]], [19, CHANGES[2]], [19, CHANGES[3]], [28, CHANGES[4]]]);
  assert.equal(one.h.stopped, true, "the key goes no further");
  press(one, "shift-f7");
  assert.deepEqual([topOf(one), band(one)], [23, CHANGES[3]]);
  // The editor pane's keys do the same, and so do the buttons and the commands.
  press(one, "ctrl-alt-shift-up"); assert.deepEqual(band(one), CHANGES[2]);
  press(one, "ctrl-alt-shift-down"); assert.deepEqual(band(one), CHANGES[3]);
  click(one, "diff-prev-change"); assert.deepEqual(band(one), CHANGES[2]);
  click(one, "diff-next-change"); assert.deepEqual(band(one), CHANGES[3]);
  one.screen.command("diff-prev-change", one.h.cx); assert.deepEqual(band(one), CHANGES[2]);
  one.screen.command("diff-next-change", one.h.cx); assert.deepEqual(band(one), CHANGES[3]);

  // Scrolled away from it by hand, the view decides: the next is the first change that starts
  // from the top line down, the one before the last that starts above it.
  press(one, "home"); assert.deepEqual([topOf(one), band(one)], [0, []]);
  press(one, "f7"); assert.deepEqual(band(one), CHANGES[0]);
  press(one, "end"); assert.deepEqual(topOf(one), 28);
  press(one, "shift-f7"); assert.deepEqual(band(one), CHANGES[3]);
  // Still in view after a scroll, it is the change that counts.
  press(one, "down"); press(one, "down");
  assert.deepEqual(band(one), CHANGES[3]);
  press(one, "f7"); assert.deepEqual(band(one), CHANGES[4]);
}
{
  // A taller window: three changes in the last view, and only the band moves.
  size = { width: 1200, height: 400 };
  const one = await open(target("a.txt"));
  press(one, "end");
  const steps = [];
  for (let i = 0; i < 3; i++) { press(one, "f7"); steps.push([topOf(one), band(one)]); }
  assert.deepEqual(steps, [[18, CHANGES[2]], [18, CHANGES[3]], [18, CHANGES[4]]]);
  size = { width: 1200, height: 200 };
}
{
  // The first and the last line of a file changed.
  const one = await open(target("d.txt"));
  assert.deepEqual(band(one), [1, 2]);
  press(one, "f7");
  assert.deepEqual(band(one), [one.screen.rows.length - 2, one.screen.rows.length - 1]);
}
{
  // "No newline at end of file" parts no change.
  const one = await open(target("end.txt"));
  assert.deepEqual(one.screen.rows.map((r) => r.kind), ["hunk", "context", "del", "note", "add", "note"]);
  assert.deepEqual(band(one), [2, 3, 4]);
}
{
  // Read again with lines put in above it, the change it is at is the one nearest the same line,
  // and the list stays where it was.
  const one = await open(target("e.txt"));
  put("e.txt", lines(30, { 2: "two", 15: "fifteen", 25: "twenty-five" }));
  await one.h.poll();
  assert.equal(one.screen.changes.length, 3);
  assert.equal(topOf(one), 0);
  press(one, "f7");
  assert.equal(rowsIn(one).filter((row) => row.now).map((row) => row.text).join(" ").includes("fifteen"), false, "from line 15's change on to the next");
  assert.ok(rowsIn(one).some((row) => row.now && row.text.includes("twenty-five")));
  put("e.txt", lines(30, { 15: "fifteen" }));
}

// ---- the end of the diff, with no other file

for (const [lang, last, first] of [["en", "This is the last change", "This is the first change"], ["ko", "마지막 변경입니다", "첫 변경입니다"]]) {
  const one = await open(target("same.txt"), { lang });
  // A diff with no change is at its end both ways.
  assert.deepEqual(rowsIn(one), []);
  assert.equal(said(one), "");
  press(one, "f7"); assert.equal(said(one), last);
  press(one, "f7"); assert.equal(said(one), last, "and it goes nowhere");
  press(one, "shift-f7"); assert.equal(said(one), first);
  assert.deepEqual([off(one, "diff-next-change"), off(one, "diff-prev-change")], [true, true]);
  assert.equal(find(draw(one), "diff-next-file").length, 0, "no files to go through");
}
{
  // The line takes its height from the diff, and the last change stays in view above it.
  const one = await open(target("a.txt"));
  press(one, "end"); press(one, "f7");
  assert.deepEqual(band(one), CHANGES[4]);
  assert.equal(off(one, "diff-next-change"), false, "there is the file to mark as read");
  assert.equal(off(one, "diff-prev-change"), false);
  press(one, "f7");
  assert.equal(said(one), "Press again to mark as read");
  assert.deepEqual(band(one), CHANGES[4]);
  // Scrolling takes it away: the wheel, the arrow keys, also where the list can't move.
  find(draw(one), "diff-rows")[0].calls.on_scroll_wheel[0]({ delta: { x: 0, y: 40 } }, one.h.cx);
  assert.equal(said(one), "");
  press(one, "end"); press(one, "f7"); assert.notEqual(said(one), "");
  press(one, "end"); assert.equal(said(one), "");
}
{
  // Nothing read yet: no change to go to, and nothing is said of one.
  const hold = gate("a.txt"), one = await open(target("a.txt"));
  press(one, "f7");
  assert.equal(said(one), "");
  assert.equal(off(one, "diff-next-change"), true);
  hold.open("ok"); gates.clear(); await one.h.settle();
  assert.deepEqual(band(one), CHANGES[0]);
}

// ---- the tooltips name each way and its key, by platform and language

const tipOf = (one, id) => button(one, id).calls.tooltip[0];

// ---- from file to file, in the popup

// The list a panel would hand over: a.txt, b.txt as the second commit has it, c.bin, d.txt, and
// e.txt.
const LIST = [target("a.txt"), target("b.txt", { commit: SECOND }), target("c.bin"), target("d.txt"), target("e.txt")];
const popupAt = async (at, options, list = LIST) => {
  kept.clear();
  openDiff(list[at], { files: { total: list.length, at, target: (i) => ({ ...list[i], mark: "changes" }), by: "opener" } });
  return openPopup(options);
};
const moves = () => { const out = []; for (const value of shared.values()) for (const e of value?.events ?? []) if (e.type === "diff-moved") out.push(e); return out; };

{
  shared.clear();
  const one = await popupAt(0);
  assert.ok(headOf(one).startsWith("1 / 5"), headOf(one));
  assert.deepEqual([off(one, "diff-prev-file"), off(one, "diff-next-file")], [true, false]);
  press(one, "right"); press(one, "right");
  press(one, "ctrl-shift-right");
  // The header is the new file's at once, and none of the file before is left under it.
  assert.equal(nameOf(one), "b.txt");
  assert.ok(headOf(one).startsWith("2 / 5b.txt"), headOf(one));
  assert.deepEqual(rowsIn(one), []);
  await one.h.settle();
  // Its first change under three lines of context, at the left edge.
  assert.equal(one.screen.left, 0);
  assert.deepEqual([topOf(one), band(one)], [0, [4, 5]]);
  assert.ok(headOf(one).includes(FIRST.slice(0, 7) + " → " + SECOND.slice(0, 7)), "compared as the commit's file: " + headOf(one));
  click(one, "diff-next-file"); await one.h.settle();
  assert.equal(nameOf(one), "c.bin");
  assert.ok(textOf(waiting(one)).includes("Binary file"));
  one.screen.command("diff-next-file", one.h.cx); await one.h.settle();
  assert.equal(nameOf(one), "d.txt");
  assert.ok(headOf(one).includes("HEAD → Working Tree"));
  press(one, "ctrl-shift-right"); await one.h.settle();
  // The last one: no turning round.
  assert.deepEqual([off(one, "diff-prev-file"), off(one, "diff-next-file")], [false, true]);
  press(one, "ctrl-shift-right"); await one.h.settle();
  assert.equal(nameOf(one), "e.txt");
  one.screen.command("diff-prev-file", one.h.cx); await one.h.settle();
  assert.equal(nameOf(one), "d.txt");
  assert.deepEqual(band(one), [1, 2], "the file before opens at its first change too");
  // The opener hears of each move.
  assert.deepEqual(moves().map((e) => [e.to, e.root, e.on, e.path, e.commit, e.mark]), [
    ["opener", REPO, null, "b.txt", SECOND, "changes"], ["opener", REPO, null, "c.bin", null, "changes"], ["opener", REPO, null, "d.txt", null, "changes"],
    ["opener", REPO, null, "e.txt", null, "changes"], ["opener", REPO, null, "d.txt", null, "changes"]]);
}
{
  // Past the last change: the first press says where the next one goes, the second goes, to the
  // first change there. A binary file has none, so it is at its end both ways.
  const one = await popupAt(0);
  press(one, "end"); press(one, "f7");
  assert.deepEqual(band(one), CHANGES[4]);
  assert.equal(off(one, "diff-next-change"), false, "there is a file to go on to");
  press(one, "f7");
  assert.equal(said(one), "Press again to mark as read and go to the next file: b.txt");
  assert.equal(nameOf(one), "a.txt");
  // Something else in between: it counts from the start.
  for (const other of ["up", "shift-f7", "left"]) {
    press(one, other); assert.equal(said(one), "", other);
    press(one, "end"); while (band(one)[0] !== CHANGES[4][0]) press(one, "f7");
    press(one, "f7"); assert.notEqual(said(one), "", other); assert.equal(nameOf(one), "a.txt", other);
  }
  // Held down, a key goes no further than that line.
  press(one, "f7", { is_held: true }); press(one, "f7", { is_held: true });
  assert.equal(nameOf(one), "a.txt");
  assert.notEqual(said(one), "");
  press(one, "f7"); await one.h.settle();
  assert.equal(nameOf(one), "b.txt");
  assert.equal(said(one), "");
  assert.deepEqual(band(one), [4, 5]);
  press(one, "f7"); press(one, "f7"); await one.h.settle();
  assert.equal(nameOf(one), "c.bin");
  press(one, "f7"); assert.equal(said(one), "Press again to mark as read and go to the next file: d.txt");
  press(one, "shift-f7"); assert.equal(said(one), "Press again to go to the previous file: b.txt", "the other way starts over");
  press(one, "shift-f7"); await one.h.settle();
  assert.equal(nameOf(one), "b.txt");
}
{
  // Going back past the first change lands on the last change of the file before.
  const one = await popupAt(1, { lang: "ko" });
  press(one, "shift-f7");
  assert.equal(said(one), "한 번 더 누르면 이전 파일로 갑니다: a.txt");
  press(one, "shift-f7"); await one.h.settle();
  assert.equal(nameOf(one), "a.txt");
  assert.deepEqual([topOf(one), band(one)], [28, CHANGES[4]]);
  // At the list's ends there is no file to name.
  press(one, "home"); press(one, "f7"); press(one, "shift-f7");
  assert.equal(said(one), "첫 변경입니다");
  press(one, "shift-f7"); assert.equal(nameOf(one), "a.txt");
}
{
  // A file key held down goes to one file.
  const one = await popupAt(0);
  press(one, "ctrl-shift-right"); press(one, "ctrl-shift-right", { is_held: true });
  assert.equal(nameOf(one), "b.txt");
  await one.h.settle();
}
{
  // Windows and Linux: their own file keys, and the tooltips name them.
  const ways = ["diff-prev-change", "diff-next-change", "diff-prev-file", "diff-next-file"];
  const mac = await popupAt(0, { lang: "ko" });
  assert.deepEqual(ways.map((id) => tipOf(mac, id)), ["이전 변경 (⇧F7)", "다음 변경 (F7)", "이전 파일 (⌃⇧←)", "다음 파일 (⌃⇧→)"]);
  platform = "windows";
  const one = await popupAt(0);
  assert.deepEqual(ways.map((id) => tipOf(one, id)), ["Previous Change (Shift+F7)", "Next Change (F7)", "Previous File (Alt+Shift+←)", "Next File (Alt+Shift+→)"]);
  press(one, "ctrl-shift-right"); assert.equal(nameOf(one), "a.txt");
  press(one, "alt-shift-right"); assert.equal(nameOf(one), "b.txt");
  await one.h.settle();
  press(one, "alt-shift-left"); assert.equal(nameOf(one), "a.txt");
  await one.h.settle();
  platform = "macos";
}
{
  // Only a popup goes from file to file.
  openDiff(LIST[0], { tab: true, files: { total: 5, at: 0, target: (i) => LIST[i], by: "opener" } });
  const tab = did.findLast(([name]) => name === "tab.new");
  assert.ok(tab && !("files" in tab[1].props), "a tab's props hold no list: " + JSON.stringify(tab?.[1]?.props));
  const one = await open({ ...LIST[0], view: "diff" });
  press(one, "ctrl-shift-right"); one.screen.command("diff-next-file", one.h.cx);
  assert.equal(nameOf(one), "a.txt");
  assert.equal(find(draw(one), "diff-next-file").length, 0);
}
{
  // A comparison of two revisions goes the same way, each file under its own old name.
  const list = [{ path: "b.txt" }, { path: "new.txt", oldPath: "old.txt" }].map((f) => ({ root: REPO, on: null, from: FIRST, to: SECOND, ...f }));
  openFileDiff(list[0], { files: { total: 2, at: 0, target: (i) => list[i], by: "opener" } });
  const one = await openPopup();
  assert.ok(headOf(one).startsWith("1 / 2b.txt"));
  assert.deepEqual(band(one), [4, 5]);
  press(one, "f7"); press(one, "f7"); await one.h.settle();
  assert.equal(nameOf(one), "new.txt");
  assert.equal(one.screen.oldPath, "old.txt");
  assert.deepEqual(band(one).length, 2, "compared with its old name: one line changed");
  press(one, "ctrl-shift-left"); await one.h.settle();
  assert.equal(one.screen.oldPath, null);
}

// ---- reads that answer late

for (const how of ["ok", "fail", "throws"]) {
  // The file before answers after the one shown: nothing of it shows, whatever it says.
  const late = how === "throws" ? null : gate("a.txt");
  openDiff(LIST[0], { files: { total: 5, at: 0, target: (i) => LIST[i], by: "opener" } });
  const h = host(), screen = new DiffView(), one = { h, screen };
  Object.assign(screen, { t: translator("en"), lang: "en", bus: { id: "popup" } });
  let refuse;
  const read = screen.read;
  if (how === "throws") screen.read = (git) => (screen.path === "a.txt" ? new Promise((_done, no) => { refuse = no; }) : read.call(screen, git));
  screen.init({ ...overlays.at(-1).props, overlay: "o" }, h.cx);
  await h.ring(0);
  press(one, "ctrl-shift-right"); await h.settle();
  assert.deepEqual(band(one), [4, 5], how + ": b.txt is read while a.txt still is");
  const before = rowsIn(one);
  if (late) late.open(how); else refuse(new Error("late boom"));
  gates.clear(); await h.settle();
  assert.deepEqual(rowsIn(one), before, how);
  assert.equal(find(draw(one), "diff-error").length, 0, how + ": its failure isn't this file's");
  assert.equal(nameOf(one), "b.txt");
  // Back on it, it is read again.
  screen.read = read;
  press(one, "ctrl-shift-left"); await h.settle();
  assert.deepEqual(band(one), CHANGES[0], how);
}
{
  // Five quick moves: two reads at a time, and the file stopped at is read when one ends.
  const list = Array.from({ length: 6 }, (_, i) => target("n" + i + ".txt"));
  for (let i = 0; i < 6; i++) put("n" + i + ".txt", "n" + i + "\n");
  git("add", "-N", ...list.map((f) => f.path));
  const one = await popupAt(0, {}, list);
  const holds = list.slice(1).map((f) => gate(f.path));
  most = 0; asked = [];
  for (let i = 0; i < 5; i++) press(one, "ctrl-shift-right");
  await one.h.settle();
  assert.equal(nameOf(one), "n5.txt");
  assert.deepEqual(holds.map((g) => g.asked > 0), [true, true, false, false, false], "two going");
  holds[0].open("ok"); await one.h.settle();
  assert.deepEqual(holds.map((g) => g.asked > 0), [true, true, false, false, true], "then the last one, none between");
  assert.equal(most, 2);
  holds[4].open("ok"); await one.h.settle();
  assert.ok(rowsIn(one).some((row) => row.text.includes("n5")));
  holds[1].open("fail"); await one.h.settle();
  assert.ok(rowsIn(one).some((row) => row.text.includes("n5")));
  assert.equal(find(draw(one), "diff-error").length, 0);
  gates.clear();
  for (const f of list) rmSync(join(REPO, f.path));
  git("reset", "-q");
}
{
  // Waiting for the new file: an empty body for 150 ms, then the skeleton. An answer before that
  // shows at once and the skeleton never comes.
  const isBare = (one) => waiting(one).children.every((c) => view(c)?.children.length === 0 && Object.keys(view(c).calls).length <= 2);
  const one = await popupAt(0), hold = gate("d.txt");
  assert.ok(!isBare(one));
  press(one, "ctrl-shift-right"); press(one, "ctrl-shift-right"); press(one, "ctrl-shift-right");
  await one.h.settle();
  assert.equal(nameOf(one), "d.txt");
  assert.ok(isBare(one), "empty at first");
  await one.h.ring(150);
  assert.ok(!isBare(one), "then the skeleton");
  assert.deepEqual(rowsIn(one), []);
  hold.open("ok"); gates.clear(); await one.h.settle();
  assert.deepEqual(band(one), [1, 2]);
  press(one, "ctrl-shift-left"); await one.h.settle();
  const texts = textOf(waiting(one));
  await one.h.ring(150);
  assert.equal(textOf(waiting(one)), texts);
}
{
  // A read that never answers: six seconds after the move the new file is read once more.
  const one = await popupAt(0), hold = gate("d.txt");
  for (let i = 0; i < 3; i++) press(one, "ctrl-shift-right");
  await one.h.settle();
  assert.equal(one.h.live("after", 6000).length, 1, "one look for the file shown, none for those before");
  const asks = hold.asked;
  await one.h.ring(6000);
  assert.equal(hold.asked, asks + 1);
  hold.open("ok"); gates.clear(); await one.h.settle();
}

// ---- what follows a working file

{
  // From a working file to a commit's: no folder watch and no ten-second reads. Back: both, for
  // the file shown.
  watches = [];
  const one = await popupAt(0);
  const watching = () => watches.filter((w) => w.live).length;
  assert.deepEqual([watching(), one.h.live("every", 10000).length], [1, 1]);
  press(one, "ctrl-shift-right"); await one.h.settle();
  assert.equal(one.screen.commit, SECOND);
  assert.deepEqual([watching(), one.h.live("every", 10000).length], [0, 0]);
  asked = []; one.screen.event({ type: "changed", root: REPO }, one.h.cx); await one.h.settle();
  assert.deepEqual(asked, [], "a commit's diff is read once");
  press(one, "ctrl-shift-right"); press(one, "ctrl-shift-right"); await one.h.settle();
  assert.equal(nameOf(one), "d.txt");
  assert.deepEqual([watching(), one.h.live("every", 10000).length], [1, 1]);
  draw(one); asked = [];
  watches.findLast((w) => w.live).change([join(REPO, "a.txt")]); await one.h.settle();
  assert.deepEqual(asked, [], "a change to the file before is nothing to this one");
  watches.findLast((w) => w.live).change([join(REPO, "d.txt")]); await one.h.settle();
  assert.deepEqual([...new Set(asked)], ["d.txt"]);
}
{
  // Between two working files the watch and the timer stay one each.
  watches = [];
  const one = await popupAt(3);
  press(one, "ctrl-shift-right"); await one.h.settle();
  assert.deepEqual([watches.filter((w) => w.live).length, one.h.live("every", 10000).length], [1, 1]);
}
{
  // A file committed or rolled back meanwhile says there is no difference, and the way goes on.
  const one = await popupAt(3);
  git("commit", "-qm", "e", "--", "e.txt");
  press(one, "ctrl-shift-right"); await one.h.settle();
  assert.ok(textOf(waiting(one)).includes("Contents are identical"));
  assert.ok(headOf(one).startsWith("5 / 5"));
  press(one, "ctrl-shift-left"); await one.h.settle();
  assert.equal(nameOf(one), "d.txt");
}

// ---- moving the file shown out of the popup, and closing

// A new pane's or tab's props without what ui.js adds for the screen to find its pane by.
const saved = ({ claim: _claim, existing: _existing, tabName: _name, ...props }) => props;

{
  const one = await popupAt(0);
  press(one, "ctrl-shift-right"); await one.h.settle();
  did = [];
  click(one, "diff-beside");
  const split = did.find(([name]) => name === "pane.split")[1];
  assert.deepEqual(saved(split.props), { ...LIST[1], view: "diff", beside: "p1" }, "the file shown, and no list");
  assert.deepEqual(did.at(-1), ["close", one.screen.overlay]);
}
{
  const one = await popupAt(1);
  press(one, "ctrl-shift-left"); await one.h.settle();
  did = [];
  click(one, "diff-new-tab");
  assert.deepEqual(saved(did.find(([name]) => name === "tab.new")[1].props), { ...LIST[0], view: "diff" });
  assert.equal(did.find(([name]) => name === "tab.new")[1].name, "a.txt");
}
{
  // A closed copy does nothing more: no key, no command, no answer that lands after.
  shared.clear();
  const one = await popupAt(0), hold = gate("b.txt");
  press(one, "ctrl-shift-right"); await one.h.settle();
  const count = moves().length;
  const keys = view(one.screen.render(one.h.cx)).calls.on_key_down[0];
  one.screen.close(one.h.cx); letGo(one.screen);
  assert.deepEqual(one.screen.files?.list ?? [], [], "the list goes with the rest");
  asked = [];
  hold.open("ok"); gates.clear(); await one.h.settle();
  assert.deepEqual(one.screen.rows, []);
  assert.equal(one.screen.result, null);
  for (const keystroke of ["ctrl-shift-right", "f7", "f7"]) keys({ keystroke }, one.h.cx);
  for (const name of ["diff-next-file", "diff-prev-file", "diff-next-change"]) one.screen.command(name, one.h.cx);
  for (const ms of [0, 150, 6000]) await one.h.ring(ms);
  await one.h.settle();
  assert.deepEqual(asked, []);
  assert.equal(moves().length, count);
}
{
  // The host takes no more tasks: the move is made, and once it takes them the file is read.
  const one = await popupAt(0);
  one.h.refuses = true;
  press(one, "ctrl-shift-right");
  assert.equal(nameOf(one), "b.txt");
  assert.deepEqual(rowsIn(one), []);
  one.h.refuses = false;
  click(one, "diff-refresh"); await one.h.settle();
  assert.deepEqual(band(one), [4, 5]);
}
console.log("ok");
