// bun idle-reads.test.mjs: when the four screens that stay open (the Commit panel, the Files panel,
// the Log panel and the VCS widget block) read again without being asked, and when they don't.
// Each is made over a real repository with Herdr's modules stood in (as log-wait.test.mjs does):
// the clock, the timers, the folder watches and the window's visibility are this file's, and git
// is run for real and counted.
import "../../../../../tools/test-env.mjs";
import { tempDir } from "../../../../../tools/temp-dir.mjs";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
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

// ---- git, run for real and counted. refuse(args): git fails for those.

const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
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
let SPACES = [], FOCUSED = null;
const shared = new Map();
const FAKES = {
  "gpui-kit": { div: element, svg: element, image: element, list: element, View: class {} },
  "gpui-base": { h_flex: element, v_flex: element, InputState: { new: inputState }, Input: { new: element }, Popover: { new: element } },
  herdr: {
    exec, watchFolder, window: () => WINDOW, theme: () => new Proxy({}, { get: () => "#808080" }), settings: () => ({}), props: () => ({}),
    panes: () => [], focused: () => FOCUSED, spaces: () => SPACES, layout: () => null, machines: () => [],
    shared: (key) => shared.get(key) ?? null, setShared: (key, value) => { shared.set(key, value); },
    localStorage: { getItem: () => null, setItem: () => {} }, notify: () => {}, openOverlay: () => "overlay", closeOverlay: () => {}, run: () => {}, nextCommand: () => null,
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
const { translator } = await import("../../../core/i18n/i18n.js");

// ---- a screen open, with its own timers on the clock.

// Everything git was asked has answered, and nothing more is asked.
const settle = async () => { for (let calm = 0; calm < 3;) { await new Promise((done) => setTimeout(done, 1)); calm = running ? 0 : calm + 1; } };
let open = [];
async function screen(Screen, props = {}) {
  const timers = new Set(), one = { redraws: 0 };
  const timer = (ms, fn, every) => { const t = { due: clock + ms, ms, fn, every }; timers.add(t); return { cancel: () => timers.delete(t) }; };
  const cx = one.cx = new Proxy({}, {
    get: (_t, k) => (k === "spawn" ? (fn) => { fn(cx); return ANY; } : k === "notify" ? () => { one.redraws++; }
      : k === "timer" ? { after: (ms, fn) => timer(ms, fn, false), every: (ms, fn) => timer(ms, fn, true) } : k === "then" ? undefined : ANY),
  });
  const s = one.s = new Screen();
  Object.assign(s, { t: translator("en"), lang: "en", bus: { id: "copy", wait: () => new Promise(() => {}) }, locks: { holder: () => null, take: () => true, release: () => {} }, wait: () => () => {} });
  one.timers = timers;
  one.draw = () => { one.redraws = 0; return texts.get(s.render(cx)).join("\n"); };
  s.init(props, cx);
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
  open = []; watches = []; kept = new Map(); refuse = () => false; FOCUSED = null; WINDOW = { platform: "macos", visible: true, active: true };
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

console.log("idle-reads: ok");
