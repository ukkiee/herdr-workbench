// bun idle-reads.test.mjs: when the four screens that stay open (the Commit panel, the Files panel,
// the Log panel and the VCS widget block) read again without being asked, and when they don't.
// Each is made over a real repository with Herdr's modules stood in (as log-wait.test.mjs does):
// the clock, the timers, the folder watches and the window's visibility are this file's, and git
// is run for real and counted.
import "../../../../../tools/test-env.mjs";
import { tempDir } from "../../../../../tools/temp-dir.mjs";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (typeof Bun === "undefined") {
  console.log("skip: the stand-ins for Herdr's modules need bun");
  process.exit(0);
}

const here = dirname(fileURLToPath(import.meta.url));
const MOD = join(here, "../../..");

// Anything: each property and each call gives it back, so a chain of calls never throws.
const ANY = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? (hint) => (hint === "number" ? 0 : "") : k === "then" ? undefined : k === Symbol.iterator ? function* () {} : ANY),
  apply: () => ANY,
  construct: () => ANY,
});
// An element takes any call; what the checks read is the screens' own fields, and how often they
// ask for a redraw. It keeps the texts put in it.
const texts = new WeakMap();
function element() {
  const held = [];
  const put = (c) => { if (typeof c === "string") held.push(c); else if (texts.has(c)) held.push(...texts.get(c)); };
  const self = new Proxy({}, {
    get(_t, k) {
      if (k === "then" || typeof k === "symbol") return undefined;
      if (k === "when") return (on, fn) => (on ? fn(self) : self);
      if (k === "map") return (fn) => fn(self);
      if (k === "child") return (c) => { put(c); return self; };
      if (k === "children") return (list) => { for (const c of list ?? []) put(c); return self; };
      return () => self;
    },
  });
  texts.set(self, held);
  return self;
}
function inputState({ value = "" } = {}) {
  const on = {};
  const state = { value: () => value, set_value: (v) => { value = String(v); }, on: (e, f) => { on[e] = f; return true; }, fire: (e, cx) => on[e]?.({}, cx) };
  return new Proxy(state, { get: (t, k) => (k in t ? t[k] : k === "then" ? undefined : ANY) });
}

// ---- git, run for real and counted. refuse(args): git fails for those. held(args, folder): a
// promise their answer waits for, or nothing; one held doesn't keep settle() waiting.

const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
let running = 0, calls = [], folders = [], refuse = () => false, held = () => null;
async function exec(cmd, args = [], { cwd } = {}) {
  // The Log panel's PR button asks GitHub through a script that runs gh: never from a test.
  if (cmd !== "git" && args.some((arg) => /\bgh\b/.test(arg))) return { code: 127, stdout: "", stderr: "" };
  // Nor the clipboard, which a file menu asks for Paste.
  if (cmd.endsWith("osascript")) return { code: 1, stdout: "", stderr: "" };
  // The folder read: git runs in it, the script that lists one is given it.
  const folder = cwd ?? args.find((arg) => arg.startsWith("/"));
  running++; calls.push(args); folders.push(folder);
  try {
    const wait = held(args, folder);
    if (wait) { running--; await wait; running++; }
    if (refuse(args)) return { code: 128, stdout: "", stderr: "fatal: refused" };
    return await new Promise((resolve, reject) => {
      execFile(cmd, args, { cwd, env, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err && typeof err.code !== "number") return reject(err);
        resolve({ code: err ? err.code : 0, stdout, stderr });
      });
    });
  } finally { running--; }
}

// ---- Herdr: the clock, the folder watches, the window.

const T0 = Date.now();
let clock = 0;
Date.now = () => T0 + clock;
// herdr's watchFolder: a promise per call, answered by touch(paths) or by its cancel(). What
// changes while no call waits is kept for the next one, as the app does.
let watches = [], kept = new Map();
function watchFolder(dir) {
  let call;
  const p = new Promise((resolve) => { call = { dir, resolve }; });
  p.cancel = () => { watches = watches.filter((w) => w !== call); call.resolve([]); };
  if (kept.has(dir)) { call.resolve(kept.get(dir)); kept.delete(dir); } else watches.push(call);
  return p;
}
const under = (dir, path) => path === dir || path.startsWith(`${dir}/`);
let WINDOW = { platform: "macos", visible: true, active: true };
let SPACES = [], FOCUSED = null, overlays = [];
const shared = new Map();
const FAKES = {
  "gpui-kit": { div: element, svg: element, image: element, list: element, View: class {} },
  "gpui-base": { h_flex: element, v_flex: element, InputState: { new: inputState }, Input: { new: element }, Popover: { new: element } },
  herdr: {
    exec, watchFolder, window: () => WINDOW, theme: () => new Proxy({}, { get: () => "#808080" }), settings: () => ({}), props: () => ({}),
    panes: () => [], focused: () => FOCUSED, spaces: () => SPACES, layout: () => null, machines: () => [],
    shared: (key) => shared.get(key) ?? null, setShared: (key, value) => { shared.set(key, value); },
    localStorage: { getItem: () => null, setItem: () => {} }, notify: () => {}, openOverlay: (o) => { overlays.push(o); return "overlay"; }, closeOverlay: () => {}, run: () => {}, nextCommand: () => null,
    appHome: () => HOME, readTextFile: async () => null, writeTextFile: async () => {},
  },
};
const HOME = realpathSync(tempDir("workbench-idle-home-"));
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
const { default: Commit } = await import("./view-commit.js");
const { default: Files } = await import("./view-files.js");
const { WATCH_GAP } = await import("../../out/folder-watch.js");
const { default: Log } = await import("./view-log.js");
const { default: WidgetBlock } = await import("./view-vcs-widget.js");
const { translator } = await import("../../../core/i18n/i18n.js");

// ---- a screen open, with its own timers on the clock.

// Everything git was asked has answered, and nothing more is asked.
const settle = async () => { for (let calm = 0; calm < 3;) { await new Promise((done) => setTimeout(done, 1)); calm = running ? 0 : calm + 1; } };
let open = [], refuseTimers = () => false;
async function screen(Screen, props = {}) {
  const timers = new Set(), one = { redraws: 0 };
  const timer = (ms, fn, every) => { if (refuseTimers(ms)) throw new Error("exceeded the per-runtime outstanding host task limit of 1024"); const t = { due: clock + ms, ms, fn, every }; timers.add(t); return { cancel: () => timers.delete(t) }; };
  const cx = one.cx = new Proxy({}, {
    get: (_t, k) => (k === "spawn" ? (fn) => { fn(cx); return ANY; } : k === "notify" ? () => { one.redraws++; } : k === "write_to_clipboard" ? (text) => { one.copied = text; }
      : k === "timer" ? { after: (ms, fn) => timer(ms, fn, false), every: (ms, fn) => timer(ms, fn, true) } : k === "then" ? undefined : ANY),
  });
  const s = one.s = new Screen();
  Object.assign(s, { t: translator("en"), lang: "en", bus: { id: "copy", wait: () => new Promise((resolve) => { one.answer = resolve; }) }, locks: { holder: () => null, take: () => true, release: () => {} }, wait: () => () => {} });
  one.timers = timers;
  one.draw = () => { one.redraws = 0; one.text = texts.get(s.render(cx)).join("\n"); };  s.init(props, cx);
  // Room for every row.
  for (const list of [s.list, s.found]) if (list) { list.fit = 100; list.height = 2400; }
  open.push(one);
  await advance(0);
  one.draw();
  await advance(0);
  one.draw();
  return one;
}
// The clock goes on by ms, each timer run at its time and what it started answered. Every screen
// that asks for a redraw meanwhile is drawn, as the app does.
let drawn = 0;
async function advance(ms) {
  const end = clock + ms;
  await settle();
  for (;;) {
    for (const one of open) if (one.redraws) { drawn++; one.draw(); }
    const next = open.flatMap((one) => [...one.timers].map((t) => ({ t, one }))).filter(({ t }) => t.due <= end).sort((a, b) => a.t.due - b.t.due)[0];
    if (!next) break;
    const { t, one } = next;
    clock = Math.max(clock, t.due);
    if (t.every) t.due += t.ms; else one.timers.delete(t);
    t.fn(one.cx);
    await settle();
  }
  clock = end;
}
// Paths changed on disk, as the watches over them tell it.
async function touch(...paths) {
  const waiting = watches;
  watches = [];
  for (const w of waiting) {
    const mine = paths.filter((p) => under(w.dir, p));
    if (mine.length || !paths.length) w.resolve(mine); else watches.push(w);
  }
  await advance(0);
}
// The git commands run while fn does, and the redraws asked for.
async function during(fn) {
  calls = []; drawn = 0;
  await fn();
  return { reads: calls.length, redraws: drawn };
}

let REPO;
const git = (...args) => execFileSync("git", args, { cwd: REPO, env, encoding: "utf8", stdio: "pipe" }).trim();
const put = (name, text) => { mkdirSync(dirname(join(REPO, name)), { recursive: true }); writeFileSync(join(REPO, name), text); };
function repository() {
  REPO = realpathSync(tempDir("workbench-idle-"));
  git("init", "-q", "-b", "main");
  put("a.txt", "a\n"); put("src/b.txt", "b\n");
  git("add", "."); git("commit", "-qm", "one");
  put("a.txt", "changed\n");
  open = []; watches = []; kept = new Map(); refuse = () => false; held = () => null; refuseTimers = () => false; FOCUSED = null; WINDOW = { platform: "macos", visible: true, active: true };
  SPACES = [{ id: "s1", active: true, folder: REPO, machine: null }];
}

// ==== What git and other programs write inside .git without moving anything a panel shows wakes
// neither panel that watches the whole folder; a change of its state, of a file, or one that
// can't be told does.
for (const [what, Screen] of [["the Commit panel", Commit], ["the Files panel", Files]]) {
  repository();
  await screen(Screen);
  assert.ok(watches.some((w) => w.dir === REPO), `${what} watches the folder`);
  const reads = async (...paths) => { const { reads } = await during(() => touch(...paths)); await advance(2000); return reads > 0; };
  assert.equal(await reads(`${REPO}/.git/fsmonitor--daemon/cookies/1`, `${REPO}/.git/objects/ab/cd`, `${REPO}/.git/index.lock`), false, `${what}: nothing it shows moved`);
  for (const paths of [[`${REPO}/.git/index`], [`${REPO}/.git/objects/ab/cd`, `${REPO}/a.txt`], [`${REPO}/.git`], [REPO], []]) {
    assert.equal(await reads(...paths), true, `${what}: ${JSON.stringify(paths.map((p) => p.slice(REPO.length)))} is read`);
  }
}

// ==== The Files panel: a read that finds what is drawn draws nothing, one that finds a change does.
{
  repository();
  put("src/b.txt", "b\n"); mkdirSync(join(REPO, "empty"));
  const files = await screen(Files);
  const names = () => files.s.rows.map((r) => r.path);
  const poll = () => during(() => advance(10000));
  const settled = async (what) => { const { reads, redraws } = await poll(); assert.ok(reads > 0, `${what}: the timer reads`); assert.equal(redraws, 0, `${what}: nothing changed, nothing drawn`); };
  const change = async (what, make, check) => {
    make();
    const { redraws } = await poll();
    assert.equal(redraws, 1, `${what}: drawn once`);
    check();
    await settled(`after ${what}`);
  };
  await settled("as it opened");
  await change("a file added", () => put("new.txt", "new\n"), () => assert.ok(names().includes("new.txt")));
  await change("a file renamed", () => renameSync(join(REPO, "new.txt"), join(REPO, "old.txt")), () => assert.deepEqual([names().includes("old.txt"), names().includes("new.txt")], [true, false]));
  await change("a file deleted", () => rmSync(join(REPO, "old.txt")), () => assert.equal(names().includes("old.txt"), false));
  await change("a mark gone", () => put("a.txt", "a\n"), () => assert.equal(files.s.marks.mark("a.txt"), null));
  await change("a folder's dot", () => put("src/b.txt", "changed\n"), () => assert.equal(files.s.marks.dot("src"), true));
  await change("a failed read", () => { refuse = () => true; }, () => assert.ok(files.s.rootError));
  await change("the read back", () => { refuse = () => false; }, () => assert.deepEqual([files.s.rootError, names().includes("a.txt")], [null, true]));
  // An entry another dialog made is selected by the read its event asks for.
  put("src/made.txt", "made\n");
  files.s.event({ type: "files-changed", on: null, folder: join(REPO, "src"), path: join(REPO, "src/made.txt") }, files.cx);
  await advance(0);
  assert.deepEqual([files.s.current, files.redraws], ["src/made.txt", 0]);
  assert.match(files.text, /made\.txt/, "drawn with its folder open");
  // A folder pressed while the timer's read runs: both land, and the frame shows the later.
  files.s.toggle("empty", files.cx);
  files.s.refresh(files.cx);
  put("empty/late.txt", "late\n");
  await advance(0);
  await poll();
  assert.match(files.text, /late\.txt/);
  // Another folder: its skeleton at the next frame, its tree once read.
  const other = realpathSync(tempDir("workbench-idle-other-"));
  writeFileSync(join(other, "elsewhere.txt"), "");
  SPACES = [{ ...SPACES[0], folder: other }];
  files.draw();
  await advance(1000);
  assert.match(files.text, /elsewhere\.txt/);
  assert.doesNotMatch(files.text, /made\.txt/);
}
// Searching, the list read again with the timer draws only what it changed.
{
  repository();
  const files = await screen(Files);
  files.s.query.set_value("txt"); files.s.query.fire("change", files.cx);
  await advance(0);
  assert.match(files.text, /b\.txt/);
  await advance(10000);
  const same = await during(() => advance(10000));
  assert.ok(same.reads > 0);
  assert.equal(same.redraws, 0);
  put("src/c.txt", "c\n");
  assert.ok((await during(() => advance(10000))).redraws > 0);
  assert.match(files.text, /c\.txt/);
}

// ==== A folder written to all the time is read at its first change and then once a WATCH_GAP,
// and what changed last is drawn.
{
  repository();
  const files = await screen(Files);
  await advance(2000);
  const statuses = () => calls.filter((args) => args.includes("status")).length;
  calls = [];
  put("first.txt", ""); await touch(join(REPO, "first.txt"));
  assert.equal(statuses(), 1, "the first change is read at once");
  assert.match(files.text, /first\.txt/);
  const step = WATCH_GAP / 10;
  for (let i = 0; i < 30; i++) { put(`log-${i}.txt`, ""); await touch(join(REPO, `log-${i}.txt`)); await advance(step); }
  assert.equal(statuses(), 1 + 3, "30 changes over 3 gaps");
  await advance(WATCH_GAP);
  assert.match(files.text, /log-29\.txt/, "the last change is drawn");
  const after = statuses();
  assert.ok(after <= 1 + 4);
  await advance(3 * WATCH_GAP);
  assert.equal(statuses(), after, "and then nothing is read");
}

// ==== The window hidden, covered or asleep: the timers and the watches read nothing, and once it is
// seen again what they left is read once, within 1 s. What is asked for by name still reads: the
// first read, a folder moved to, a command, "changed" after a write.
const PEEK = { space: "s1", tab: "c1", pane: null, terminal: "t9", cwd: "/elsewhere", shown: null, agent: null };
const seen = (visible) => { WINDOW = { platform: "macos", visible, active: visible }; };
const LEFT = 2000; // past the timers' last ring, so none is due in the second a check waits
for (const [what, Screen] of [["the Commit panel", Commit], ["the Files panel", Files], ["the Log panel", Log], ["the VCS widget block", WidgetBlock]]) {
  repository();
  const one = await screen(Screen);
  await advance(10000); await advance(10000); await advance(LEFT);
  const reads = async (fn) => (await during(fn)).reads;
  const terminal = () => touch(join(REPO, "a.txt"), join(REPO, ".git/index"), join(REPO, ".git/HEAD"));
  // Refresh, or for the Files panel, which has none, a dialog's word that it made a file. The block
  // has no command.
  const ask = () => (Screen === Files ? one.s.event({ type: "files-changed", on: null, folder: REPO, path: join(REPO, "a.txt") }, one.cx)
    : Screen === WidgetBlock ? one.s.event({ type: "changed" }, one.cx) : one.s.command("refresh", one.cx));
  await advance(8000 - LEFT);
  const poll = await reads(() => advance(LEFT + LEFT));
  assert.ok(poll > 0, `${what}: the timer reads while the window shows`);

  seen(false);
  assert.equal(await reads(async () => { await terminal(); await advance(30000); await terminal(); await advance(LEFT); }), 0, `${what}: unseen, neither the watch nor the timer reads`);
  seen(true);
  assert.equal(await reads(() => advance(1000)), poll, `${what}: seen again, read once within 1 s`);
  assert.equal(await reads(() => advance(LEFT)), 0, `${what}: and not again`);

  // Asked for by name.
  seen(false);
  await advance(10000);
  assert.ok(await reads(async () => { ask(); await advance(0); }) > 0, `${what}: a command reads unseen`);
  if (Screen !== Files) assert.ok(await reads(async () => { one.s.event({ type: "changed", root: REPO }, one.cx); await advance(0); }) > 0, `${what}: a write's "changed" reads unseen`);
  // That read has what the timer left, so nothing is left to read.
  seen(true);
  assert.equal(await reads(() => advance(1000)), 0, `${what}: nothing left since that read`);

  // A peek over it as well, whichever ends first: read once. The timer last rang LEFT ago, and
  // rings no more in the 3 s looked at.
  await advance(10000 + LEFT - 8000);
  for (const [order, first, last] of [["the peek first", () => { FOCUSED = null; }, () => seen(true)], ["the window first", () => seen(true), () => { FOCUSED = null; }], ["both", () => {}, () => { FOCUSED = null; seen(true); }]]) {
    FOCUSED = PEEK;
    await advance(10000);
    seen(false);
    await advance(10000);
    calls = [];
    first(); await advance(1500);
    last(); await advance(1500);
    assert.equal(calls.length, poll, `${what}, under a peek and unseen, ${order}`);
    await advance(7000);
  }

  // Another folder followed meanwhile is read, and so is a copy's first folder.
  seen(false);
  const old = REPO, others = open;
  repository(); open = others; seen(false);
  one.draw();
  assert.ok(await reads(() => advance(1000)) > 0, `${what}: a folder moved to is read unseen`);
  assert.notEqual(REPO, old);
  assert.ok(await reads(() => screen(Screen)) > 0, `${what}: a first read is made unseen`);
  // Herdr not telling whether it shows is no reason to rest.
  open = [open[0]]; await advance(10000); WINDOW = null;
  assert.ok(await reads(() => advance(10000)) > 0, `${what}: no window told, read`);
}

// A folder moved to that no frame took up, as an unseen window draws none: the Log panel doesn't go on
// checking the refs of the repository it left, and follows once the window is seen.
{
  repository();
  const one = await screen(Log), others = open, draw = one.draw;
  await advance(LEFT);
  seen(false);
  one.draw = () => { one.redraws = 0; };
  const left = one.s.repo.root;
  repository(); open = others; seen(false);
  await during(() => advance(30000));
  assert.equal(calls.filter((args) => args.includes("for-each-ref") || args.includes("gittools-refs")).length, 0, "the repository left isn't read");
  one.draw = draw; seen(true); one.draw();
  await advance(2000);
  assert.deepEqual([one.s.repo.root === REPO, one.s.repo.root === left], [true, false]);
}

// A write's "changed" that met the repository's lock is read once the lock is let go of, also unseen
// and with no frame drawn since to take it up.
for (const [what, Screen] of [["the Commit panel", Commit], ["the Log panel", Log], ["the VCS widget block", WidgetBlock]]) {
  repository();
  const one = await screen(Screen);
  await advance(LEFT);
  seen(false);
  one.draw = () => { one.redraws = 0; };
  one.s.locks.holder = () => ({ copy: "another", work: { key: "ui.fetching" } });
  assert.equal((await during(async () => { one.s.event({ type: "changed", root: REPO }, one.cx); await advance(10000); })).reads, 0, `${what}: not while it writes`);
  one.s.locks.holder = () => null;
  assert.ok((await during(() => advance(10000))).reads > 0, `${what}: once it is done`);
  assert.equal((await during(() => advance(10000))).reads, 0, `${what}: and then it rests`);
}

// A linked worktree's own git folder, watched apart by the Commit panel, wakes nothing unseen either.
{
  repository();
  const main = REPO, linked = join(realpathSync(tempDir("workbench-idle-linked-")), "linked");
  git("worktree", "add", "-q", "-b", "linked", linked);
  SPACES = [{ ...SPACES[0], folder: linked }];
  await screen(Commit);
  await advance(LEFT);
  const head = () => touch(join(main, ".git/worktrees/linked/HEAD"));
  assert.ok((await during(head)).reads > 0, "seen: its HEAD moved, read");
  await advance(LEFT);
  seen(false);
  assert.equal((await during(async () => { await head(); await advance(LEFT); })).reads, 0);
  seen(true);
  assert.ok((await during(() => advance(1000))).reads > 0);
}

// ==== Another folder followed: one move is read at once. Moves that follow each other within DWELL
// ms read the first folder and the last, once that one has stayed DWELL ms, and none passed
// through. An answer that comes for a folder left since is dropped.
{
  const { DWELL } = await import("../logic/later.js");
  const shows = { root: (s) => s.repo?.root ?? null, files: (s) => (s.rows.length ? s.root : null), widget: (s) => s.widget.repo?.root ?? null };
  for (const [what, Screen, shown] of [["the Commit panel", Commit, shows.root], ["the Files panel", Files, shows.files], ["the Log panel", Log, shows.root], ["the VCS widget block", WidgetBlock, shows.widget]]) {
    const [A, B, C, D, E] = [1, 2, 3, 4, 5].map(() => { repository(); return REPO; });
    const one = await screen(Screen);
    await advance(LEFT);
    const go = async (folder) => { SPACES = [{ ...SPACES[0], folder }]; one.draw(); await advance(0); };
    const read = (folder) => folders.includes(folder);
    const watched = (folder) => watches.some((w) => under(folder, w.dir));
    assert.equal(shown(one.s), E, `${what} shows its first folder`);

    folders = [];
    await go(A);
    assert.equal(shown(one.s), A, `${what}: one move is read and shown with no wait`);
    await advance(DWELL);

    // B's answers come only once the panel is on C, and C is only passed through.
    let letGo;
    const answers = new Promise((done) => { letGo = done; });
    folders = [];
    held = (_args, folder) => (folder === B ? answers : null);
    await go(B);
    assert.ok(read(B), `${what}: a move DWELL ms after the last is one move again`);
    await advance(100);
    await go(C);
    letGo();
    await advance(100);
    assert.notEqual(shown(one.s), B, `${what}: an answer for the folder left is dropped`);
    await go(D);
    await advance(DWELL - 1);
    assert.deepEqual([read(C), read(D)], [false, false], `${what}: moves in a row wait`);
    await advance(1);
    assert.deepEqual([read(C), shown(one.s)], [false, D], `${what}: the last is read, the one passed through never`);
    assert.deepEqual([B, C].filter(watched), [], `${what}: nor is one left watched`);

    // Host timers refused: the move that waits is taken up by the next frame once its time is up.
    await advance(DWELL);
    await go(A);
    folders = [];
    refuseTimers = (ms) => ms > 0;
    await go(B);
    await advance(DWELL);
    assert.equal(read(B), false, `${what}: no timer to read it`);
    one.draw();
    await advance(0);
    assert.equal(shown(one.s), B, `${what}: read at the next frame`);
    refuseTimers = () => false;

    // Moved under a peek: read with no more wait once the peek is closed.
    await advance(DWELL);
    folders = [];
    FOCUSED = PEEK;
    await go(C);
    await advance(1000);
    assert.equal(read(C), false, `${what}: nothing under a peek`);
    FOCUSED = null;
    one.draw();
    await advance(0);
    assert.equal(shown(one.s), C, `${what}: read once it closes`);
  }
}

// ==== The Files panel's first look at a folder waits MARKS_WAIT ms for git's marks, then draws the
// folder without them; the marks color it when they come.
{
  const { MARKS_WAIT } = await import("./view-files.js");
  const marked = (one) => one.text.split("\n").includes("M");
  // git status answers when told to, for the folders `which` names.
  const slow = (which = () => true) => {
    const gate = {};
    const answers = new Promise((done) => { gate.answer = async () => { done(); await advance(0); }; });
    held = (args, folder) => (args.includes("status") && which(folder) ? answers : null);
    return gate;
  };
  const names = (one) => one.s.rows.map((r) => r.path);
  const states = () => { const rows = shared.get([...shared.keys()].find((k) => k.endsWith("menu-rows")))?.states; return rows && Object.fromEntries(overlays.at(-1).props.items.map((it, i) => [it.value, !rows[i].disabled])); };
  const opened = () => Object.fromEntries(overlays.at(-1).props.items.map((it) => [it.value, !it.disabled]));
  const gitItems = (on) => [on.diff, on.history, on.relative];

  // Slow marks: files first, then their colors, and two draws in all.
  {
    repository();
    const gate = slow();
    const one = await screen(Files);
    await advance(MARKS_WAIT - 1);
    assert.deepEqual(names(one), [], "still waiting for both");
    drawn = 0;
    await advance(1);
    assert.deepEqual([names(one), one.text.includes("a.txt"), marked(one), drawn], [["src", "a.txt"], true, false, 1], "the folder without its marks");
    await gate.answer();
    assert.deepEqual([names(one), marked(one), drawn], [["src", "a.txt"], true, 2], "then the marks");
    // Read again, the marks shown stay until the new ones are in.
    const again = slow();
    await advance(10000);
    assert.equal(one.s.loading, true);
    await advance(MARKS_WAIT * 2);
    assert.deepEqual([marked(one), drawn], [true, 2], "a reread draws nothing without its marks");
    await again.answer();
    assert.deepEqual([marked(one), drawn], [true, 2]);
  }

  // Marks in time: one draw, colors and all.
  {
    repository();
    const gate = slow();
    const one = await screen(Files);
    drawn = 0;
    await advance(MARKS_WAIT - 1);
    await gate.answer();
    assert.deepEqual([names(one).length, marked(one), drawn], [2, true, 1]);
    await advance(MARKS_WAIT);
    assert.equal(drawn, 1, "and none after it");
  }

  // No timer from the host: both together, as they come.
  {
    repository();
    const gate = slow();
    refuseTimers = (ms) => ms === MARKS_WAIT;
    const one = await screen(Files);
    await advance(MARKS_WAIT * 5);
    assert.deepEqual(names(one), []);
    await gate.answer();
    assert.deepEqual([names(one).length, marked(one)], [2, true]);
  }

  // Closed before the marks came: the closed copy holds none of them.
  {
    const { letGo } = await import("../logic/let-go.js");
    repository();
    const gate = slow();
    const one = await screen(Files);
    await advance(MARKS_WAIT);
    assert.ok(one.s.marking);
    one.s.close(one.cx);
    letGo(one.s);
    await gate.answer();
    assert.equal(one.s.marking, null);
  }

  // git fails: the folder stays, with no marks.
  {
    repository();
    const gate = slow();
    const one = await screen(Files);
    await advance(MARKS_WAIT);
    refuse = (args) => args.includes("status");
    await gate.answer();
    assert.deepEqual([names(one).length, marked(one), one.s.error, one.s.loading], [2, false, null, false]);
  }

  // Moved on before the marks came: they don't reach the next folder, and the folder left, never
  // read whole, starts again from its skeleton.
  {
    repository();
    const left = REPO;
    repository();
    put("a.txt", "a\n");
    const next = REPO, go = async (one, folder) => { SPACES = [{ ...SPACES[0], folder }]; one.draw(); await advance(0); };
    SPACES = [{ ...SPACES[0], folder: left }];
    const gate = slow((folder) => folder === left);
    const one = await screen(Files);
    await advance(MARKS_WAIT);
    assert.equal(names(one).length, 2);
    await go(one, next);
    assert.deepEqual([one.s.root, one.s.repoRoot, marked(one)], [next, next, false]);
    await gate.answer();
    assert.deepEqual([one.s.root, one.s.repoRoot, marked(one)], [next, next, false], "the late marks are dropped");
    await advance(1000);
    slow((folder) => folder === left);
    await go(one, left);
    assert.deepEqual([one.s.root, names(one)], [left, []]);
  }

  // A path to select, the name dialog's or a reveal's, is selected with the whole read.
  {
    repository();
    const gate = slow();
    const one = await screen(Files);
    one.s.want = "a.txt";
    await advance(MARKS_WAIT);
    assert.deepEqual(names(one), []);
    await gate.answer();
    assert.deepEqual([names(one).length, one.s.current], [2, "a.txt"]);
  }

  // An unfolded folder that can't be read: its error, closed before the marks come, stays closed.
  {
    repository();
    const [dir, folder] = [REPO, join(REPO, "src")];
    const one = await screen(Files);
    put("lib/d.txt", "d\n");
    one.s.toggle("src", one.cx);
    await advance(1000);
    SPACES = [{ ...SPACES[0], folder }]; one.draw(); await advance(1000);
    one.s.seen.clear(); // as after many folders since: its unfolded folders are kept, its tree isn't
    const gate = slow();
    refuse = (args) => args.includes(folder) || args.includes(join(dir, "lib"));
    SPACES = [{ ...SPACES[0], folder: dir }]; one.draw(); await advance(MARKS_WAIT);
    assert.deepEqual([names(one), Boolean(one.s.error)], [["lib", "src", "a.txt"], true]);
    one.s.closeError(one.cx);
    // Another one, unfolded meanwhile, fails too: its error isn't taken off by the marks.
    one.s.toggle("lib", one.cx);
    await advance(0);
    const error = one.s.error;
    assert.ok(error);
    await gate.answer();
    assert.deepEqual([one.s.error, marked(one)], [error, true]);
  }

  // A right-click before the marks: what needs git is listed off, and on once git says so. The
  // panel's folder is inside the repository, so Copy Relative Path isn't known before then either.
  // A press opens the file, which says nothing of git.
  for (const [what, name, fails, on, copied, after = MARKS_WAIT] of [
    ["a changed file", "b.txt", false, [true, true, true], "src/b.txt"],
    ["a file as committed", "c.txt", false, [false, true, true], "src/c.txt"],
    // Only the status fails: the repository, and so the path from its root, is known.
    ["git failing", "b.txt", true, [false, true, true], "src/b.txt"],
    // Before the tree is drawn: a search's result can be right-clicked then.
    ["a result before the tree", "b.txt", false, [true, true, true], "src/b.txt", MARKS_WAIT - 1],
  ]) {
    repository();
    put("src/c.txt", "c\n"); git("add", "src/c.txt"); git("commit", "-qm", "two", "src/c.txt");
    put("src/b.txt", "changed\n");
    SPACES = [{ ...SPACES[0], folder: join(REPO, "src") }];
    const gate = slow();
    const one = await screen(Files);
    await advance(after);
    one.s.showPopup({ root: one.s.root, on: null, path: name }, false);
    assert.deepEqual([overlays.at(-1).props.git, overlays.at(-1).props.diff], [null, null]);
    one.s.rowMenu(name, false, one.cx);
    await advance(0);
    assert.deepEqual(gitItems(opened()), [false, false, false], `${what}: off while git is read`);
    refuse = (args) => fails && args.includes("status");
    await gate.answer();
    assert.deepEqual(gitItems(states()), on, `${what}: as git says`);
    one.answer("relative");
    await advance(0);
    assert.equal(one.copied, copied, what);
    // Asked again, the menu opens with what is known.
    one.s.rowMenu(name, false, one.cx);
    assert.deepEqual(gitItems(opened()).map(Boolean), on, `${what}: the next menu`);
  }
}

// The commit menu's facts, read ahead for the commit picked, wait DWELL ms from every pick.
{
  const { DWELL } = await import("../logic/later.js");
  repository();
  git("commit", "-qam", "two");
  globalThis.window = ANY; // the graph's lines paint through the app's window
  const log = await screen(Log);
  await advance(LEFT);
  const [newer, older] = log.s.list.rows.map((r) => r.commit.hash);
  for (const hash of [newer, older]) {
    log.s.pick(hash, log.cx);
    await advance(DWELL - 1);
    const kept = log.s.facts.size();
    await advance(1);
    assert.equal(log.s.facts.size(), kept + 1, "read once the pick has stayed");
    await advance(DWELL);
  }
  delete globalThis.window;
}

console.log("idle-reads: ok");
