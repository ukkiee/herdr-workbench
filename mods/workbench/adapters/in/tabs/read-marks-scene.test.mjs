// bun read-marks-scene.test.mjs: marking files as read on the Diff screen (view-diff.js) and in the
// Commit panel (view-commit.js), and the two following each other. Both are drawn over real
// repositories with Herdr's modules stood in (as diff-nav-scene.test.mjs does), and the marks
// are kept in a real file.
import "../../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

// ---- git, run for real. refuse(args): git fails for those.

const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z", GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z" };
let running = 0, calls = [], refuse = () => false;
async function exec(cmd, args = [], { cwd } = {}) {
  running++; calls.push(args);
  try {
    if (refuse(args)) return { code: 128, stdout: "", stderr: "fatal: refused" };
    return await new Promise((resolve, reject) => {
      execFile(cmd, args, { cwd, env, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err && typeof err.code !== "number") return reject(err);
        resolve({ code: err ? err.code : 0, stdout, stderr });
      });
    });
  } finally { running--; }
}
// The commands that read the versions of files with a mark (file-versions.js).
const versionReads = () => calls.filter((args) => args.includes("core.bigFileThreshold=1") || args.includes("gittools-versions"));

// ---- Herdr

const HOME = realpathSync(tempDir("workbench-marks-home-"));
let overlays = [], onWrite = null;
const shared = new Map();
const COLORS = new Proxy({}, { get: (_t, k) => String(k) });
const textOr = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null);
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: (path) => element("svg", path), image: (path) => element("image", path), View: class {} },
  "gpui-base": { h_flex: () => element("h_flex"), v_flex: () => element("v_flex") },
  herdr: {
    exec, window: () => ({ platform: "macos", visible: true, active: true }), theme: () => COLORS, settings: () => ({}),
    panes: () => [{ pane: "p1", terminal: "t1", tab: "tab1", cwd: "/w" }], focused: () => ({ pane: "p1", terminal: "t1" }), spaces: () => [], layout: () => null, machines: () => [],
    shared: (key) => shared.get(key) ?? null, setShared: (key, value) => { shared.set(key, value); },
    localStorage: { getItem: () => null, setItem: () => {} }, notify: () => {},
    openOverlay: (spec) => { overlays.push(spec); return "overlay-" + overlays.length; }, closeOverlay: () => {}, run: () => {},
    watchFolder: () => Object.assign(new Promise(() => {}), { cancel: () => {} }),
    appHome: () => HOME,
    readTextFile: async (path) => textOr(path),
    // Refused when the file isn't what the writer read.
    writeTextFile: async (path, text, expected) => {
      const hook = onWrite; onWrite = null; hook?.(path);
      if (textOr(path) !== expected) throw new Error("the file changed");
      writeFileSync(path, text);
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
const { FileDiff } = await import("./view-compare-files.js");
const { default: CommitView } = await import("../panels/view-commit.js");
const { markKeeper } = await import("../shared/read-state.js");
const { makeGit } = await import("../../out/git.js");
const { letGo } = await import("../logic/let-go.js");
const { translator } = await import("../../../core/i18n/i18n.js");

// ---- the copies open, each with its own timers. What one posts reaches the others when told.

let copies = [], answers = new Map(), told = 0, ids = 0;
const settle = async () => { for (let calm = 0; calm < 3;) { await new Promise((done) => setTimeout(done, 1)); calm = running ? 0 : calm + 1; } };
function hostOf() {
  const h = { timers: [], notified: 0 };
  const timer = (one) => { h.timers.push(one); return { cancel: () => { one.off = true; } }; };
  h.cx = new Proxy({}, {
    get: (_t, k) => {
      if (k === "spawn") return (fn) => { fn(h.cx); return ANY; };
      if (k === "notify") return () => { h.notified++; };
      if (k === "timer") return { every: (ms, fn) => timer({ every: ms, fn }), after: (ms, fn) => timer({ after: ms, fn }) };
      return k === "then" ? undefined : ANY;
    },
  });
  h.ring = async (ms) => { for (const one of h.timers.filter((t) => t.after === ms && !t.off)) { one.off = true; one.fn(h.cx); } await settle(); };
  h.poll = async () => { for (const one of h.timers.filter((t) => t.every === 10000 && !t.off)) one.fn(h.cx); await settle(); };
  return h;
}
async function copyOf(Screen, props, { lang = "en" } = {}) {
  const h = hostOf(), screen = new Screen(), id = "copy-" + ++ids;
  const wait = (key) => new Promise((done) => answers.set(key, done));
  Object.assign(screen, { t: translator(lang), lang, bus: { id, wait }, locks: { holder: () => null, take: () => true, release: () => {} } });
  screen.init(props, h.cx);
  const one = { h, screen };
  copies.push(one);
  await h.ring(0);
  await tell();
  draw(one);
  return one;
}
// Hands every copy what was posted since the last time, as their buses do.
async function tell() {
  await settle();
  for (;;) {
    const events = [...shared.values()].flatMap((v) => v?.events ?? []).filter((e) => e.seq > told).sort((a, b) => a.seq - b.seq);
    if (!events.length) return;
    for (const { seq, ...e } of events) { told = seq; for (const one of copies) one.screen.event(e, one.h.cx); }
    await settle();
  }
}
const fresh = () => { copies = []; overlays = []; calls = []; };
const SIZE = { width: 1200, height: 200 };
function draw({ screen, h }) {
  let root;
  for (let i = 0; i < 4; i++) {
    root = screen.render(h.cx);
    if (!(screen instanceof DiffView)) return root;
    const height = SIZE.height - (find(root, "diff-end").length ? 26 : 0);
    find(root, "diff-body")[0].calls.on_size_change[0]({ width: SIZE.width, height }, h.cx);
    find(root, "diff-rows")[0]?.calls.on_size_change?.[0]({ width: SIZE.width, height }, h.cx);
  }
  return root;
}
// A press, and everything it started, in every copy.
const strike = (one, keystroke, { is_held } = {}) => view(draw(one)).calls.on_key_down[0]({ keystroke, key: keystroke.split("-").pop(), is_held }, one.h.cx);
const press = async (one, keystroke, options) => { strike(one, keystroke, options); await tell(); };
const toggle = (one) => find(draw(one), "diff-toggle-read")[0];
const click = async (one) => { toggle(one).calls.on_click[0]({ click_count: 1 }, one.h.cx); await tell(); };
const isOn = (one) => toggle(one).calls.bg?.[0] === "selected";
const isOff = (one) => !toggle(one).calls.on_click;
const said = (one) => find(draw(one), "diff-end").map(textOf).join("");
const strip = (one) => find(draw(one), "diff-error").map(textOf).join("");
// To the last change, and the press past it.
const toEnd = async (one) => { await press(one, "end"); for (let i = 0; i < 9 && !said(one); i++) await press(one, "f7"); };

// ---- the repositories

const { APP_FOLDER } = await import("../../../core/ports/mod-name.js");
const MARKS = join(HOME, APP_FOLDER, "read-marks.json");
const saved = () => JSON.parse(readFileSync(MARKS, "utf8")).repos;
const lines = (n, change = {}) => Array.from({ length: n }, (_, i) => change[i + 1] ?? "line " + (i + 1)).join("\n") + "\n";
let REPO;
const git = (...args) => execFileSync("git", args, { cwd: REPO, env, encoding: "utf8", stdio: "pipe" }).trim();
const put = (name, text) => { mkdirSync(dirname(join(REPO, name)), { recursive: true }); writeFileSync(join(REPO, name), text); };
function repository() {
  REPO = realpathSync(tempDir("workbench-marks-"));
  rmSync(MARKS, { force: true });
  git("init", "-q", "-b", "main"); git("config", "user.name", "Test"); git("config", "user.email", "test@example.com");
  for (const name of ["a.txt", "b.txt", "c.txt", "d.txt", "src/deep/e.txt", "src/f.txt"]) put(name, lines(40));
  git("add", "."); git("commit", "-qm", "one");
  for (const name of ["a.txt", "b.txt", "c.txt", "d.txt", "src/deep/e.txt", "src/f.txt"]) put(name, lines(40, { 20: "twenty in " + name }));
  put("new.txt", "new\n"); put("src/more.txt", "more\n");
  fresh();
}
const target = (path, rest = {}) => ({ root: REPO, on: null, path, commit: null, status: "modified", oldPath: null, ...rest });
const popup = async (at, names, options) => {
  const list = names.map((name) => target(name));
  openDiff(list[at], { files: { total: list.length, at, target: (i) => ({ ...list[i], mark: "changes" }), by: "opener" } });
  return copyOf(DiffView, { ...overlays.at(-1).props, overlay: "overlay-" + overlays.length }, options);
};
const markOf = (path, repo = [null, REPO]) => saved()[JSON.stringify(repo)]?.[path] ?? null;

// ---- the Commit panel's rows

const panelOf = (options) => copyOf(CommitView, { folder: REPO }, options);
const rowOf = (one, id) => one.screen.rows.findIndex((r) => r.id === id);
const rowEl = (one, id) => { const i = rowOf(one, id); assert.notEqual(i, -1, "no row " + id); return view(one.screen.renderRow(i, COLORS)); };
// "read", "changed" or null: what the end of the row shows.
const markIn = (one, id) => { const el = rowEl(one, id); return find(el, "commit-read-").length ? "read" : find(el, "commit-changed-").length ? "changed" : null; };
const marksIn = (one) => Object.fromEntries(one.screen.rows.filter((r) => r.kind === "file").map((r) => [r.path, markIn(one, r.id)]).filter(([, state]) => state));
// The menu of a row: its labels, and a pick. An open menu keeps every tooltip away (ui.js tip),
// so one only looked at is closed (labelsOf).
async function menuOf(one, id) {
  overlays = [];
  rowEl(one, id).calls.on_mouse_down[1]({}, one.h.cx);
  await settle();
  const { items, key } = overlays.at(-1)?.props ?? { items: [] };
  const labels = items.map((it) => it.label);
  return { labels, pick: async (label) => { answers.get(key)(items.find((it) => it.label === label)?.value ?? null); await tell(); } };
}

const labelsOf = async (one, id) => { const menu = await menuOf(one, id); if (menu.labels.length) await menu.pick(null); return menu.labels; };

// ==== the Diff screen

{
  // The toggle, the key and the command, in a popup, a pane and a tab alike; the mark is the
  // version the diff shows, and the other copies follow.
  repository();
  const one = await popup(0, ["a.txt", "b.txt"]), pane = await copyOf(DiffView, { ...target("a.txt"), beside: "p1" }), tab = await copyOf(DiffView, { ...target("a.txt"), tabName: "a.txt" });
  assert.deepEqual([isOn(one), isOff(one)], [false, false]);
  assert.equal(toggle(one).calls.tooltip[0], "Mark as Read (V)");
  const kids = view(view(draw(one)).children[0]).children.map((c) => view(c));
  assert.equal(find(kids[0], "diff-next-file").length, 1);
  assert.equal(kids[1].calls.id[0].startsWith("diff-toggle-read"), true, "after the arrows, before the file's icon");
  assert.equal(kids[2].kind, "image");
  await press(one, "v");
  assert.deepEqual([one, pane, tab].map(isOn), [true, true, true]);
  assert.equal(toggle(one).calls.tooltip[0], "Mark as Unread (V)");
  assert.deepEqual(markOf("a.txt").slice(0, 3), [git("rev-parse", "HEAD:a.txt"), git("hash-object", "a.txt"), "100644"]);
  assert.ok(Math.abs(markOf("a.txt")[3] - Date.now()) < 60000);
  await press(one, "v", { is_held: true });
  assert.equal(isOn(one), true, "a key held down does nothing more");
  await click(pane);
  assert.deepEqual([one, pane, tab].map(isOn), [false, false, false]);
  assert.deepEqual(saved(), {});
  tab.screen.command("diff-toggle-read", tab.h.cx); await tell();
  assert.deepEqual([one, pane, tab].map(isOn), [true, true, true]);
  await press(one, "ㅍ");
  assert.equal(isOn(tab), false);
}
{
  // The file changes after it was drawn and before the press: what was read is what was shown.
  repository();
  const one = await copyOf(DiffView, target("a.txt")), panel = await panelOf(), shown = git("hash-object", "a.txt");
  put("a.txt", lines(40, { 20: "changed meanwhile" }));
  await press(one, "v");
  assert.equal(markOf("a.txt")[1], shown);
  await panel.h.poll();
  assert.equal(markIn(panel, "changes:a.txt"), "changed");
  await one.h.poll();
  assert.equal(isOn(one), false, "the diff read again is another version");
  // Marked again it is read; and so it is when it is put back to what was read.
  await press(one, "v"); assert.equal(isOn(one), true); assert.equal(markIn(panel, "changes:a.txt"), "read");
  put("a.txt", lines(40, { 20: "again" })); await one.h.poll(); assert.equal(isOn(one), false);
  put("a.txt", lines(40, { 20: "changed meanwhile" })); await one.h.poll(); assert.equal(isOn(one), true);
}
{
  // Not on a commit's file or a comparison of two revisions, and faint for what can't be marked.
  repository();
  const HEAD = git("rev-parse", "HEAD");
  for (const one of [await copyOf(DiffView, target("a.txt", { commit: HEAD })), await copyOf(FileDiff, { ...target("a.txt"), from: HEAD })]) {
    assert.equal(toggle(one), undefined);
    await press(one, "v"); one.screen.command("diff-toggle-read", one.h.cx); await tell();
    await toEnd(one);
    assert.equal(said(one), "This is the last change");
    await press(one, "f7");
  }
  mkdirSync(join(REPO, "nested")); execFileSync("git", ["init", "-q"], { cwd: join(REPO, "nested"), env });
  const nested = await copyOf(DiffView, target("nested/", { status: "unversioned" }));
  assert.equal(isOff(nested), true);
  await press(nested, "v");
  git("checkout", "-q", "a.txt");
  const same = await copyOf(DiffView, target("a.txt"));
  assert.equal(isOff(same), true, "no difference to have read");
  await press(same, "v");
  assert.equal(existsSync(MARKS), false);
}
{
  // Past the last change, the second press marks the file and goes to the next unread one.
  repository();
  const names = ["a.txt", "b.txt", "c.txt", "d.txt"], one = await popup(0, names);
  const other = await copyOf(DiffView, target("b.txt")); await press(other, "v");
  await toEnd(one);
  assert.equal(said(one), "Press again to mark as read and go to the next file: c.txt", "b.txt is read");
  await press(one, "f7", { is_held: true });
  assert.deepEqual([one.screen.path, markOf("a.txt")], ["a.txt", null], "a key held down marks nothing");
  await press(one, "f7");
  assert.equal(one.screen.path, "c.txt");
  assert.ok(markOf("a.txt"));
  // Going back marks nothing, and neither do the keys from file to file.
  await press(one, "home"); await press(one, "shift-f7"); await press(one, "shift-f7");
  if (one.screen.path === "c.txt") await press(one, "shift-f7");
  assert.equal(one.screen.path, "b.txt");
  await press(one, "ctrl-shift-right"); await press(one, "ctrl-shift-right");
  assert.equal(one.screen.path, "d.txt");
  assert.equal(markOf("c.txt"), null);
  // The last of the list: it is marked, and stays shown.
  await toEnd(one);
  assert.equal(said(one), "Press again to mark as read");
  await press(one, "f7");
  assert.deepEqual([one.screen.path, isOn(one), said(one)], ["d.txt", true, ""]);
  await press(one, "f7"); assert.equal(said(one), "This is the last change");
  await press(one, "f7"); assert.equal(isOn(one), true);
  // A read file: on to the one after it, as it says, marking nothing.
  await press(one, "ctrl-shift-left"); await press(one, "ctrl-shift-left");
  assert.equal(one.screen.path, "b.txt");
  const before = markOf("b.txt");
  await toEnd(one); assert.equal(said(one), "Press again to go to the next file: c.txt");
  await press(one, "f7"); assert.equal(one.screen.path, "c.txt");
  assert.deepEqual(markOf("b.txt"), before);
}
{
  // Every other file is read: on to the next one. One changed since it was read is not read.
  repository();
  const names = ["a.txt", "b.txt", "c.txt"];
  for (const name of ["b.txt", "c.txt"]) await press(await copyOf(DiffView, target(name)), "v");
  let one = await popup(0, names, { lang: "ko" });
  await toEnd(one);
  assert.equal(said(one), "한 번 더 누르면 읽음으로 표시하고 다음 파일로 갑니다: b.txt");
  put("c.txt", lines(40, { 3: "three" }));
  one = await popup(0, names, { lang: "ko" });
  await toEnd(one);
  assert.equal(said(one), "한 번 더 누르면 읽음으로 표시하고 다음 파일로 갑니다: c.txt");
  assert.equal(toggle(one).calls.tooltip[0], "읽음으로 표시 (V)");
  // A pane has no list: the file is marked where it is.
  const pane = await copyOf(DiffView, target("a.txt"), { lang: "ko" });
  await toEnd(pane); assert.equal(said(pane), "한 번 더 누르면 읽음으로 표시합니다");
  // Another version is read in between: what the line said is over.
  put("a.txt", lines(40, { 30: "thirty" })); await pane.h.poll();
  assert.equal(said(pane), "");
  assert.equal(markOf("a.txt"), null);
  await toEnd(pane); await press(pane, "f7");
  assert.equal(isOn(pane), true);
}
{
  // A diff cut short isn't marked on the way past its end, only by hand.
  repository();
  put("a.txt", Array.from({ length: 6000 }, (_, i) => "other " + i).join("\n") + "\n");
  const one = await popup(0, ["a.txt", "b.txt"]);
  assert.equal(one.screen.result.truncated, true);
  await toEnd(one);
  assert.equal(said(one), "Press again to go to the next file: b.txt");
  await press(one, "f7");
  assert.equal(one.screen.path, "b.txt");
  assert.equal(existsSync(MARKS), false);
  await press(one, "ctrl-shift-left"); await press(one, "v");
  assert.equal(isOn(one), true);
}
{
  // A marks file that isn't one is left as it is, and the screen says the mark wasn't saved.
  repository();
  mkdirSync(dirname(MARKS), { recursive: true }); writeFileSync(MARKS, "{ broken");
  const one = await copyOf(DiffView, target("a.txt")), panel = await panelOf();
  await press(one, "v");
  assert.equal(isOn(one), false);
  assert.ok(strip(one).includes("read-marks.json isn't a file of read marks"), strip(one));
  await (await menuOf(panel, "changes:a.txt")).pick("Mark as Read");
  assert.ok(find(draw(panel), "commit-write-error").map(textOf).join("").includes("nothing was marked"));
  assert.equal(readFileSync(MARKS, "utf8"), "{ broken");
}
{
  // Two copies marking at once: a write made in between is read again, and both marks stay.
  repository();
  const a = await copyOf(DiffView, target("a.txt")), b = await copyOf(DiffView, target("b.txt"));
  strike(a, "v"); strike(b, "v"); await tell();
  assert.ok(markOf("a.txt") && markOf("b.txt"));
  await press(a, "v");
  onWrite = (path) => { const all = JSON.parse(textOr(path)); all.repos[JSON.stringify(["far", REPO])] = { "a.txt": ["1", "2", "100644", Date.now()] }; writeFileSync(path, JSON.stringify(all)); };
  await press(a, "v");
  assert.ok(markOf("a.txt") && markOf("b.txt") && markOf("a.txt", ["far", REPO]), "another machine's file of the same path has its own");
}

// ==== the Commit panel

{
  // The rows' ends, the groups' counts, the menus. Nothing of it touches Included.
  repository();
  const panel = await panelOf();
  assert.deepEqual(marksIn(panel), {});
  assert.equal(versionReads().length, 0, "no marks, no git for them");
  const bare = calls.length; await panel.h.poll(); const each = calls.length - bare;
  assert.equal(textOf(rowEl(panel, "g:changes")).includes("read"), false);
  panel.screen.toggleCheck(panel.screen.rows[rowOf(panel, "changes:b.txt")]);
  const picked = [...panel.screen.picked];
  let menu = await menuOf(panel, "changes:a.txt");
  assert.deepEqual(menu.labels, ["Show Diff", "Mark as Read", "Rollback…"]);
  await menu.pick("Mark as Read");
  assert.deepEqual(marksIn(panel), { "a.txt": "read" });
  assert.ok(textOf(rowEl(panel, "g:changes")).endsWith("6 files · 1 read"), textOf(rowEl(panel, "g:changes")));
  assert.deepEqual(await labelsOf(panel, "changes:a.txt"), ["Show Diff", "Mark as Unread", "Rollback…"]);
  const check = find(rowEl(panel, "changes:a.txt"), "commit-read-")[0];
  assert.equal(check.calls.text_color[0], "dim");
  // Changed since: the dot, its words, both menu items; the count is of the read ones.
  put("a.txt", lines(40, { 1: "one" })); await panel.h.poll();
  const dot = find(rowEl(panel, "changes:a.txt"), "commit-changed-")[0];
  assert.equal(dot.calls.tooltip[0], "Changed since you read it");
  assert.equal(view(dot.children[0]).calls.bg[0], "accent");
  assert.equal(textOf(rowEl(panel, "g:changes")).includes("read"), false);
  menu = await menuOf(panel, "changes:a.txt");
  assert.deepEqual(menu.labels, ["Show Diff", "Mark as Read", "Mark as Unread", "Rollback…"]);
  await menu.pick("Mark as Unread");
  assert.deepEqual(marksIn(panel), {});
  assert.deepEqual([...panel.screen.picked], picked);
  // No mark again: a read costs what it did.
  const from = calls.length; await panel.h.poll();
  assert.equal(calls.length - from, each);
}
{
  // A folder and a group stand for all the files under them, a folded one's too.
  repository();
  const panel = await panelOf(), { screen } = panel;
  screen.setGrouped(true);
  screen.toggleOpen(screen.rows[rowOf(panel, "changes:src/")]);
  let menu = await menuOf(panel, "changes:src/");
  assert.deepEqual(menu.labels, ["Mark as Read", "Rollback…"]);
  await menu.pick("Mark as Read");
  assert.deepEqual(Object.keys(saved()[JSON.stringify([null, REPO])]).sort(), ["src/deep/e.txt", "src/f.txt"]);
  screen.toggleOpen(screen.rows[rowOf(panel, "changes:src/")]);
  assert.equal(markIn(panel, "changes:src/f.txt"), "read");
  assert.equal(screen.closed.unversioned, true);
  menu = await menuOf(panel, "g:unversioned");
  assert.deepEqual(menu.labels, ["Mark as Read"]);
  await menu.pick("Mark as Read");
  assert.ok(textOf(rowEl(panel, "g:unversioned")).endsWith("2 files · 2 read"));
  await (await menuOf(panel, "g:changes")).pick("Mark as Read");
  assert.ok(textOf(rowEl(panel, "g:changes")).endsWith("6 files · 6 read"));
  await (await menuOf(panel, "g:changes")).pick("Mark as Unread");
  assert.deepEqual(Object.keys(saved()[JSON.stringify([null, REPO])]).sort(), ["new.txt", "src/more.txt"]);
  // The Last commit group has none of it.
  screen.form.amending = () => true;
  screen.last = { hash: git("rev-parse", "HEAD"), subject: "one", files: [{ path: "a.txt", status: "added" }] };
  screen.rebuild();
  assert.deepEqual(await labelsOf(panel, "last:a.txt"), ["Show Diff"]);
  assert.deepEqual(await labelsOf(panel, "g:last"), []);
  assert.equal(markIn(panel, "last:a.txt"), null);
}
{
  // What can't be marked is said, and the rest of the group is marked.
  repository();
  mkdirSync(join(REPO, "nested")); execFileSync("git", ["init", "-q"], { cwd: join(REPO, "nested"), env });
  const panel = await panelOf();
  await (await menuOf(panel, "g:unversioned")).pick("Mark as Read");
  assert.ok(markOf("new.txt"));
  assert.ok(find(draw(panel), "commit-write-error").map(textOf).join("").includes("couldn't be told: 1"));
}
{
  // Marks that couldn't be saved are said on the repository they were for, not on the one the
  // panel shows by then.
  repository();
  const panel = await panelOf(), { screen, h } = panel;
  const files = screen.changes.slice(0, 1), { repo } = screen;
  mkdirSync(dirname(MARKS), { recursive: true }); writeFileSync(MARKS, "[]");
  screen.markFiles(repo, files, true, h.cx);
  await settle();
  assert.ok(screen.writeError);
  screen.writeError = null;
  screen.markFiles(repo, files, true, h.cx);
  screen.move("elsewhere");
  await settle();
  assert.equal(screen.writeError, null);
}
{
  // The Diff popup and another window's panel are followed; the panel shown again has its marks
  // before anything is read.
  repository();
  const panel = await panelOf(), far = await panelOf(), one = await popup(0, ["a.txt", "b.txt"]);
  await press(one, "v");
  assert.deepEqual([marksIn(panel), marksIn(far)], [{ "a.txt": "read" }, { "a.txt": "read" }]);
  await (await menuOf(far, "changes:a.txt")).pick("Mark as Unread");
  assert.deepEqual([marksIn(panel), isOn(one)], [{}, false]);
  await press(one, "v");
  const { screen } = panel, context = screen.context;
  screen.move("elsewhere");
  assert.equal(screen.marks.states.size, 0);
  screen.move(context);
  assert.deepEqual(marksIn(panel), { "a.txt": "read" });
}
{
  // What happens to a mark as the file goes on: committed, committed in part, HEAD moved, stashed.
  repository();
  const panel = await panelOf(), mark = async (id) => (await menuOf(panel, id)).pick("Mark as Read");
  for (const name of ["a.txt", "b.txt", "c.txt", "d.txt"]) await mark("changes:" + name);
  // Stashed and brought back: read as before.
  git("stash", "push", "-q", "--", "d.txt"); await panel.h.poll();
  assert.equal(rowOf(panel, "changes:d.txt"), -1);
  git("stash", "pop", "-q"); await panel.h.poll();
  assert.equal(markIn(panel, "changes:d.txt"), "read");
  // Committed as it was read, and changed again: the mark is gone from the file too.
  git("commit", "-qm", "two", "--", "a.txt"); put("a.txt", lines(40, { 2: "two" })); await panel.h.poll();
  assert.equal(markIn(panel, "changes:a.txt"), null);
  assert.equal(markOf("a.txt"), null);
  // Another part of the file committed: HEAD's side is another now.
  const whole = readFileSync(join(REPO, "b.txt"), "utf8");
  put("b.txt", lines(40, { 1: "one" })); git("commit", "-qm", "three", "--", "b.txt"); put("b.txt", whole); await panel.h.poll();
  assert.equal(markIn(panel, "changes:b.txt"), "changed");
  // HEAD moved with these files the same in it.
  put("other.txt", "o\n"); git("add", "other.txt"); git("commit", "-qm", "four"); await panel.h.poll();
  assert.equal(markIn(panel, "changes:c.txt"), "read");
  // Deleted, a new mode, a link and a file git doesn't track: marked and changed alike.
  rmSync(join(REPO, "c.txt")); chmodSync(join(REPO, "d.txt"), 0o755); rmSync(join(REPO, "src/f.txt")); symlinkSync("a.txt", join(REPO, "src/f.txt")); await panel.h.poll();
  assert.deepEqual([markIn(panel, "changes:c.txt"), markIn(panel, "changes:d.txt")], ["changed", "changed"]);
  await mark("g:changes"); await mark("g:unversioned");
  assert.ok(Object.values(marksIn(panel)).every((state) => state === "read"));
  put("new.txt", "newer\n"); panel.screen.closed.unversioned = false; panel.screen.rebuild(); await panel.h.poll();
  assert.deepEqual(Object.entries(marksIn(panel)).filter(([, state]) => state === "changed"), [["new.txt", "changed"]]);
}
{
  // The same path in another worktree has its own mark.
  repository();
  const main = REPO; await press(await copyOf(DiffView, target("a.txt")), "v");
  const tree = realpathSync(tempDir("workbench-marks-tree-")) + "/tree"; git("worktree", "add", "-q", tree, "-b", "side");
  REPO = tree; put("a.txt", readFileSync(join(main, "a.txt"), "utf8"));
  const panel = await panelOf();
  assert.deepEqual(marksIn(panel), {});
}
{
  // Git can't say which version a file is: what was shown stays, and no strip comes.
  repository();
  const panel = await panelOf();
  await (await menuOf(panel, "changes:a.txt")).pick("Mark as Read");
  refuse = (args) => args.includes("core.bigFileThreshold=1");
  put("a.txt", lines(40, { 7: "seven" })); await panel.h.poll();
  assert.deepEqual([marksIn(panel), panel.screen.error, panel.screen.writeError], [{ "a.txt": "read" }, null, null]);
  const late = await panelOf();
  assert.deepEqual(marksIn(late), {}, "never read here: nothing is drawn");
  refuse = () => false;
  await panel.h.poll();
  assert.deepEqual(marksIn(panel), { "a.txt": "changed" });
}
{
  // An answer for a folder left is dropped, and a closed copy does nothing.
  repository();
  const panel = await panelOf(), one = await copyOf(DiffView, target("a.txt"));
  await press(one, "v");
  panel.h.poll(); panel.screen.move("elsewhere"); await settle();
  assert.equal(panel.screen.marks.states.size, 0);
  for (const { screen, h } of [panel, one]) { screen.close?.(h.cx); letGo(screen); }
  await settle();
  calls = [];
  const drawn = [panel.h.notified, one.h.notified];
  for (const { screen, h } of [panel, one]) screen.event({ type: "read-marks", root: REPO, on: null, by: "other" }, h.cx);
  await settle();
  assert.deepEqual([calls.length, panel.h.notified, one.h.notified], [0, ...drawn]);
}
{
  // After a slow read the next one waits, however often it is asked; a mark is read at once.
  repository();
  await press(await copyOf(DiffView, target("a.txt")), "v");
  let time = 1000, used = 0;
  const h = hostOf(), keeper = markKeeper("me", { now: () => time });
  const ask = () => ({ git: makeGit(exec, null, {}), repo: { root: REPO, on: null }, files: [target("a.txt")], before: new Map() });
  const read = async (options) => { keeper.read(h.cx, ask, () => { used++; }, options); await settle(); };
  await read(); await read(); assert.equal(used, 2);
  refuse = () => { time += 1000; return false; };
  await read(); assert.equal(used, 3);
  refuse = () => false;
  await read(); await read();
  assert.equal(used, 3);
  assert.deepEqual(h.timers.map((one) => one.after), [9000], "one read, once ten times what the slow one took is over");
  await read({ soon: true }); assert.equal(used, 4);
  await h.ring(9000); assert.equal(used, 5);
}
console.log("read-marks-scene: ok");
