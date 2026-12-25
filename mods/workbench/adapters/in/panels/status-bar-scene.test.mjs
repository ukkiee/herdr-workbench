// bun status-bar-scene.test.mjs: the Status bar copy (view-status-bar.js) draws the System Section from one read of
// recorded command output, reads only while the window shows and on macOS, keeps one timer for
// it, and draws a failed read dim with its reason; it draws the Agent Section for a focused Claude
// Code agent from its session record and for a Codex agent from its rollout, and drops it when
// the agent's pane closes or is on another machine; the Settings
// popup lists the Agent Section's items, and one turned off there leaves the bar. Its Git Section
// reads a throwaway repository with real git, from a timer and only while the window shows, again
// at once on its repository's `changed` from the bus, and a
// press on a Git item opens the VCS widget's popup right over it. The pr item reads the branch's
// pull request with a stand-in gh, from a timer, again at once on another branch, and a press on
// it opens the pull request. Every item and the settings button fills the bar, so a popup opened
// from one ends 2 px above it. Herdr's modules are stood in (as
// vcs-popup-keys.test.mjs does); every element records what was set on it.
import "../../../../../tools/test-env.mjs";
import { tempDir } from "../../../../../tools/temp-dir.mjs";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (typeof Bun === "undefined") {
  console.log("skip: the stand-ins for Herdr's modules need bun");
  process.exit(0);
}

const here = dirname(fileURLToPath(import.meta.url));
const MOD = join(here, "../../..");

// What SYSTEM_SCRIPT printed on a Mac (macOS 27.0, arm64, 48 GB), whole.
const BUNDLE = "@@iostat\n      cpu    load average\n us sy id   1m   5m   15m\n 10  8 82  8.90 12.16 9.98\n 18 11 71  8.90 12.16 9.98\n\n@@exit 0\n@@vm_stat\nMach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free:                                    10809.\nPages active:                                 687882.\nPages inactive:                               686030.\nPages speculative:                              2615.\nPages throttled:                                   0.\nPages wired down:                             653117.\nPages purgeable:                               23294.\n\"Translation faults\":                   125945137440.\nPages copy-on-write:                     13772325110.\nPages zero filled:                       39545933213.\nPages reactivated:                        6928950908.\nPages purged:                              551205494.\nFile-backed pages:                            340811.\nAnonymous pages:                             1035716.\nPages stored in compressor:                  2038762.\nPages occupied by compressor:                1046548.\nDecompressions:                           5971216268.\nCompressions:                             6782057135.\nPageins:                                  3374752925.\nPageouts:                                    1782639.\nSwapins:                                    78888278.\nSwapouts:                                  100774592.\nPages tagged:                                 294971.\nPages tagged resident:                        256446.\nPages tagged compressed:                       38525.\nPages tag-storage:                             98304.\nPages tag-storage holding tags:                13922.\nPages tag-storage free:                           39.\nPages tag-storage non-tag pageable:            84229.\nPages tag-storage non-tag wired:                  20.\nBytes of compressed tags:                    6114880.\nTagged compressions:                        68417279.\nTagged decompressions:                      66155873.\n\n@@exit 0\n@@sysctl\n51539607552\n1\ntotal = 16384.00M  used = 15130.00M  free = 1254.00M  (encrypted)\n\n@@exit 0\n@@df\nFilesystem   1024-blocks      Used Available Capacity  iused      ifree %iused  Mounted on\n/dev/disk3s5   971298980 692499020 232749856    75% 21788799 2327498560    1%   /System/Volumes/Data\n\n@@exit 0";

const ANY = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? (hint) => (hint === "number" ? 0 : "") : k === "then" ? undefined : k === Symbol.iterator ? function* () {} : ANY),
  apply: () => ANY,
  construct: () => ANY,
});
// Each element keeps its kind, the calls made on it and its children.
const nodes = new WeakMap();
function element(kind, arg) {
  const node = { kind, arg, calls: {}, children: [] };
  const self = new Proxy({}, {
    get(_t, k) {
      if (k === "then" || typeof k === "symbol") return undefined;
      if (k === "when") return (on, fn) => (on ? fn(self) : self);
      if (k === "child") return (c) => { node.children.push(c); return self; };
      if (k === "children") return (cs) => { node.children.push(...cs); return self; };
      return (...args) => { node.calls[k] = args; return self; };
    },
  });
  nodes.set(self, node);
  return self;
}
const view = (el) => nodes.get(el);
// Every element under el (el included) whose id starts with prefix.
function find(el, prefix, out = []) {
  const node = view(el);
  if (!node) return out;
  if (String(node.calls.id?.[0] ?? "").startsWith(prefix)) out.push(node);
  for (const c of node.children) find(c, prefix, out);
  return out;
}
const textOf = (node) => node.children.map((c) => (typeof c === "string" ? c : textOf(view(c)))).join("");
const kindsOf = (node, kind, out = []) => {
  if (node.kind === kind) out.push(node);
  for (const c of node.children) if (view(c)) kindsOf(view(c), kind, out);
  return out;
};

let win = { platform: "macos", visible: true, active: true };
let execs = [];
let answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
// gitGate(args): when set, every git call goes to it instead of running (a scene holds or fails them).
let gitGate = null;
// git runs for real (the runner starts it through env), wherever `on` says: this computer
// stands in for the space's machine.
const isGit = (args) => args[0] === "git" || (args[0] === "env" && args[1].includes("git"));
const runGit = (cmd, args, { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
let overlays = [];
// What Herdr's settings() answers: its zoom, when set.
let appSettings = {};
// Herdr's focus and agents: none until a scene below puts an agent in front.
let ws = { focused: null, agents: [], spaces: [], terminals: [] };
let files = {};
// holdReads: the next file reads wait in heldReads until let go.
let holdReads = false;
const heldReads = [];
const HOME = tempDir("status-bar-");
const COLORS = { chrome: "#111", muted: "#888", foreground: "#eee", accent: "#0af", border: "#333", ansi1: "#f00", ansi3: "#ff0", ansi4: "#00f", ansi5: "#f0f", ansi2: "#0f0", ansi6: "#0ff", done: "#0d0", dim: "#555", blocked: "#fa0" };
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: (path) => element("svg", path), image: (path) => element("image", path), View: class {} },
  "gpui-base": { h_flex: () => element("h_flex"), v_flex: () => element("v_flex") },
  herdr: {
    exec: (...args) => { execs.push(args); return isGit(args) ? (gitGate ? gitGate(args) : runGit(...args)) : answer(...args); },
    window: () => win, theme: () => COLORS, settings: () => appSettings,
    focused: () => ws.focused, agents: () => ws.agents, spaces: () => ws.spaces, terminals: () => ws.terminals, home: () => "/home/someone",
    // No layout and no pane folder: the Git Section follows a folder only where a case gives one.
    panes: () => [], machines: () => [], layout: () => null,
    readTextFile: async (path) => { if (holdReads) await new Promise((go) => heldReads.push(go)); return files[path] ?? null; }, appHome: () => HOME,
    writeTextFile: async (path, text, expected) => {
      if ((files[path] ?? null) !== expected) throw new Error("the file changed");
      files[path] = text;
      return null;
    },
    openOverlay: (spec) => { overlays.push(spec); return `overlay-${overlays.length}`; }, closeOverlay: () => {},
    shared: () => null, setShared: () => {}, localStorage: { getItem: () => null, setItem: () => {} },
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

const { default: StatusBar, CHOICES_EVENT, loadChoices, statusBarElement, forgetStatusMemory, latestKept } = await import("./view-status-bar.js");
const { FAST_MS } = await import("../../../core/app/status-read.js");
const { default: StatusSettings } = await import("../dialogs/view-status-settings.js");
const { translator } = await import("../../../core/i18n/i18n.js");

// The host's context: tasks run when settle() waits for them; timers are kept, to ring by hand.
// room: how many more timers the host takes before it refuses them, past its limit.
function host(room = Infinity) {
  const h = { tasks: [], timers: [], notified: 0, room };
  const take = (timer) => {
    if (h.room <= 0) throw new Error("cx.timer.after(ms, fn) exceeded the per-runtime outstanding host task limit of 1024");
    h.room--;
    h.timers.push(timer);
  };
  h.cx = new Proxy({}, {
    get: (_t, k) => {
      if (k === "spawn") return (fn) => {
        // refuse: the host refuses the next task, as past its limit of outstanding tasks.
        if (h.refuse) { h.refuse = false; throw new Error("too many host tasks"); }
        h.tasks.push(fn(h.cx));
        return ANY;
      };
      if (k === "stop_propagation") return () => {};
      if (k === "notify") return () => { h.notified++; };
      if (k === "timer") return { every: (ms, fn) => { take({ every: ms, fn }); return ANY; }, after: (ms, fn) => { take({ after: ms, fn }); return { cancel() {} }; } };
      return k === "then" ? undefined : ANY;
    },
  });
  h.settle = async () => { while (h.tasks.length) { const now = h.tasks; h.tasks = []; await Promise.all(now); } };
  return h;
}
// keep: the copy starts with what the copies before kept (module state); else as the first one does.
function open(lang = "en", { keep = false, room } = {}) {
  if (!keep) forgetStatusMemory();
  const h = host(room);
  const bar = new StatusBar();
  bar.t = translator(lang);
  bar.lang = lang;
  bar.init({ view: "status-bar" }, h.cx);
  return { bar, h };
}
const items = (bar, h) => find(bar.render(h.cx), "status-item-");
// Rings the copy's timers of one kind ("after" or "every") and period.
const ring = (h, kind, ms) => { for (const one of h.timers.filter((t) => t[kind] === ms)) one.fn(h.cx); };
const FIRST_LOOK = 6000;

// The bar laid out as GPUI does it for the calls the stand-in records, for the press Herdr hands
// a handler (the pressed element's own box): h(n), size(n) and h_full() set a height, any other
// element is as tall as its tallest child (a text line is LINE times its size), and a row's
// items_center() puts each child in the middle of the row's height. The bar is a block
// BAR_HEIGHT px tall at the bottom of a WINDOW_H px window.
const LINE = 1.5, WINDOW_H = 1025, BAR_H = 26;
const { popupPress } = await import("../logic/popup-press.js");
function heightOf(node, room, text) {
  if (node.calls.h) return node.calls.h[0];
  if (node.calls.size) return node.calls.size[0];
  if (node.calls.h_full) return room;
  const size = node.calls.text_size?.[0] ?? text;
  let tall = 0;
  for (const c of node.children) tall = Math.max(tall, typeof c === "string" ? size * LINE : view(c) ? heightOf(view(c), room, size) : 0);
  return tall;
}
// barBoxes(drawn) → every element of the drawn bar with a left press, { node, id, top, height }
// in layout px from the bar's top.
function barBoxes(drawn, node = drawn, top = 0, height = drawn.calls.h[0], text = 12, out = []) {
  if (node.calls.on_mouse_down?.[0] === "left") out.push({ node, id: node.calls.id[0].split("~")[0], top, height });
  const size = node.calls.text_size?.[0] ?? text;
  for (const c of node.children) {
    const child = view(c);
    if (!child) continue;
    const tall = heightOf(child, height, size);
    barBoxes(drawn, child, node.calls.items_center ? top + (height - tall) / 2 : top, tall, size, out);
  }
  return out;
}
const barTop = (zoom) => WINDOW_H - BAR_H * zoom;
// pressOf(box, zoom) → the press in the middle of that element, in window px, as Herdr hands it.
function pressOf(box, zoom) {
  const local = { x: 4, y: (box.height * zoom) / 2 };
  const y = barTop(zoom) + box.top * zoom;
  return { position: { x: 900, y: y + local.y }, local_position: local, bounds: { x: 896, y, width: 40 * zoom, height: box.height * zoom } };
}
// gapAbove(at, height, zoom) → window px between the bottom of a popup opened at `at` with that
// layout height and the bar's top.
const gapAbove = (at, height, zoom) => barTop(zoom) - (at.y + height * zoom);

// One read on opening, from a timer and not from init, through one exec; the System Section's four items, each an icon, a
// six-cell meter and its value, with its tooltip. The Agent and Git zone isn't drawn.
{
  execs = [];
  const { bar, h } = open();
  assert.equal(h.tasks.length, 0, "nothing started from init");
  assert.equal(execs.length, 0);
  ring(h, "after", 0);
  await h.settle();
  assert.equal(execs.length, 1);
  assert.equal(execs[0][0], "/bin/sh");
  // One repeating timer for the System reads (the Git Section keeps its own, every POLL).
  assert.equal(h.timers.filter((one) => one.every === FAST_MS).length, 1, "one repeating timer for the System reads");
  // The first read answered: the first look reads nothing more.
  ring(h, "after", FIRST_LOOK);
  await h.settle();
  assert.equal(execs.length, 1);
  const drawn = bar.render(h.cx);
  assert.equal(view(drawn).calls.h[0], 26);
  assert.deepEqual(find(drawn, "status-left"), []);
  const shown = items(bar, h);
  assert.deepEqual(shown.map((n) => n.calls.id[0].split("~")[0]), ["status-item-cpu", "status-item-memory", "status-item-pressure", "status-item-disk"]);
  const parts = shown.map((n) => ({
    icon: kindsOf(n, "svg")[0].arg.split("/").at(-1), text: textOf(n),
    lit: kindsOf(n, "div").filter((d) => d.calls.w?.[0] === 3).map((d) => d.calls.bg[0]), tip: n.calls.tooltip?.[0], dim: "opacity" in n.calls,
  }));
  assert.deepEqual(parts.map((p) => [p.icon, p.text, p.dim]), [["cpu.svg", "29%", false], ["memory.svg", "41.4G", false], ["pulse.svg", "14.8G", false], ["database.svg", "76%", false]]);
  for (const p of parts) assert.equal(p.lit.length, 6);
  assert.deepEqual(parts.map((p) => p.lit.filter((c) => c === COLORS.accent).length), [2, 5, 6, 5]);
  assert.equal(parts[3].tip, "Disk 76% in use · 222 GB free");
  // Every icon is the item's Phosphor file in the System Section's color, the theme's cyan.
  for (const n of shown) assert.equal(kindsOf(n, "svg")[0].calls.text_color[0], COLORS.ansi6);
}

// A hidden window and `herdr-app check` (no window) read nothing; the timer reads once the
// window shows again, and not again before its period.
{
  execs = [];
  win = { platform: "macos", visible: false, active: false };
  const { bar, h } = open();
  ring(h, "after", 0);
  await h.settle();
  assert.equal(execs.length, 0);
  assert.deepEqual(items(bar, h), []);
  win = null;
  const none = open();
  ring(none.h, "after", 0);
  await none.h.settle();
  assert.equal(execs.length, 0);
  win = { platform: "macos", visible: true, active: true };
  ring(h, "every", 5000);
  await h.settle();
  assert.equal(execs.length, 1);
  ring(h, "every", 5000);
  await h.settle();
  assert.equal(execs.length, 1, "read again only after the period");
}

// On another platform nothing is read or drawn.
{
  execs = [];
  win = { platform: "linux", visible: true, active: true };
  const { bar, h } = open();
  ring(h, "after", 0);
  await h.settle();
  assert.equal(execs.length, 0);
  assert.deepEqual(items(bar, h), []);
  win = { platform: "macos", visible: true, active: true };
}

// A first read that never answers (a copy started when the layout is switched back to) is made
// again once at the first look; its late answer is dropped.
{
  execs = [];
  let release;
  answer = () => new Promise((resolve) => { release = resolve; });
  const { bar, h } = open();
  ring(h, "after", 0);
  // The choices are read first; the read that never answers starts once they are.
  for (let i = 0; i < 20; i++) await new Promise((go) => setTimeout(go, 0));
  assert.equal(execs.length, 1);
  const stuck = h.tasks;
  h.tasks = [];
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
  ring(h, "every", 5000);
  assert.equal(execs.length, 1, "the period doesn't read past a read going");
  ring(h, "after", FIRST_LOOK);
  await h.settle();
  assert.equal(execs.length, 2);
  assert.deepEqual(items(bar, h).map((n) => textOf(n)), ["29%", "41.4G", "14.8G", "76%"]);
  release({ code: 1, stdout: "", stderr: "late" });
  await Promise.all(stuck);
  assert.deepEqual(items(bar, h).map((n) => [textOf(n), "opacity" in n.calls]), [["29%", false], ["41.4G", false], ["14.8G", false], ["76%", false]]);
}

// An exec that can't start: each item dim, a dash and no meter, the reason as its tooltip, in
// the copy's language.
{
  answer = async () => { throw new Error("cannot run /bin/sh"); };
  const { bar, h } = open("ko");
  ring(h, "after", 0);
  await h.settle();
  const shown = items(bar, h);
  assert.equal(shown.length, 4);
  for (const n of shown) {
    assert.equal(textOf(n), "—");
    assert.deepEqual(n.calls.opacity, [0.5]);
    assert.equal(kindsOf(n, "div").filter((d) => d.calls.w?.[0] === 3).length, 0);
    assert.equal(n.calls.tooltip[0], "시스템 명령을 실행할 수 없습니다: cannot run /bin/sh");
  }
}

// Nothing on screen can turn stale (another platform): the timer neither reads nor draws again.
// With values shown, each tick draws again, so a value read too long ago turns stale on screen.
{
  win = { platform: "linux", visible: true, active: true };
  const { h } = open();
  ring(h, "after", 0);
  await h.settle();
  const before = h.notified;
  ring(h, "every", 5000);
  ring(h, "every", 5000);
  await h.settle();
  assert.equal(h.notified, before, "no redraw with nothing to turn stale");
  win = { platform: "macos", visible: true, active: true };
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
  const shown = open();
  ring(shown.h, "after", 0);
  await shown.h.settle();
  const drawn = shown.h.notified;
  ring(shown.h, "every", 5000);
  await shown.h.settle();
  assert.equal(shown.h.notified, drawn + 1);
}

// The host refuses the read's task (past its limit of outstanding tasks): the refusal is thrown,
// and the next tick reads rather than wait out STUCK_MS as though a read were going.
{
  execs = [];
  win = { platform: "macos", visible: false, active: false };
  const { h } = open();
  ring(h, "after", 0);
  await h.settle();
  win = { platform: "macos", visible: true, active: true };
  h.refuse = true;
  assert.throws(() => ring(h, "every", 5000), /too many host tasks/);
  assert.equal(execs.length, 0);
  ring(h, "every", 5000);
  await h.settle();
  assert.equal(execs.length, 1, "read on the next tick");
}

// Memory pressure at warning with no swap used: no meter cell lit, the warning color on the item
// all the same.
{
  answer = async () => ({ code: 0, stdout: BUNDLE.replace("51539607552\n1\ntotal = 16384.00M  used = 15130.00M  free = 1254.00M", "51539607552\n2\ntotal = 0.00M  used = 0.00M  free = 0.00M"), stderr: "" });
  const { bar, h } = open();
  ring(h, "after", 0);
  await h.settle();
  const pressure = items(bar, h).find((n) => n.calls.id[0].startsWith("status-item-pressure"));
  assert.equal(textOf(pressure), "0.0G");
  const cells = kindsOf(pressure, "div").filter((d) => d.calls.w?.[0] === 3).map((d) => d.calls.bg[0]);
  assert.deepEqual(cells, Array(6).fill(COLORS.border), "no swap drawn as used");
  const colors = [pressure, ...kindsOf(pressure, "div"), ...kindsOf(pressure, "svg")].map((n) => n.calls.text_color?.[0]);
  assert.ok(colors.includes(COLORS.ansi3), "the warning color shows");
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
}

// The Agent Section: a Claude Code agent focused in a space of this computer. Its session file,
// record and account limits answer as the readers' scripts print them (agent-accounts.js,
// claude-session.js, claude-limits.js); the record's lines and the limits have Claude Code's
// keys with made-up values.
{
  // Half a minute ago: the hour-long cache has 59 whole minutes left while the scene runs.
  const T0 = Date.now() - 30000;
  const iso = (ms) => new Date(ms).toISOString();
  const usage = { input_tokens: 2, cache_creation_input_tokens: 1000, cache_read_input_tokens: 120000, output_tokens: 300,
    cache_creation: { ephemeral_1h_input_tokens: 1000, ephemeral_5m_input_tokens: 0 }, speed: "standard", inference_geo: "global" };
  const record = [
    JSON.stringify({ type: "api-request", id: "r1", timestamp: iso(T0), cacheControl: [{ value: { type: "ephemeral", ttl: "1h" } }] }),
    JSON.stringify({ type: "assistant", isSidechain: false, message: { model: "claude-opus-5-5", id: "m1", usage }, requestId: "q1", requestRef: "r1",
      requestedModel: "claude-opus-5-5", timestamp: iso(T0 + 5000), effort: "high", version: "2.1.300" }),
    "",
  ].join("\n");
  // What awk prints of the account's .claude.json: its two top-level keys, indented as Claude Code writes them.
  const limits = JSON.stringify({
    oauthAccount: { planDisplayName: "Max" },
    cachedUsageUtilization: { fetchedAtMs: T0 - 210000, utilization: { five_hour: { utilization: 34, resets_at: iso(T0 + 3600000) }, seven_day: { utilization: 61, resets_at: iso(T0 + 3 * 86400000) } } },
  }, null, 2).split("\n").slice(1, -1).join("\n");
  let usageAsked = null;
  files = { "/home/someone/.claude/sessions/4242.json": JSON.stringify({ pid: 4242, sessionId: "1111-2222", cwd: "/work/app", version: "2.1.300" }) };
  const program = { key: "claude", name: "Claude Code", icon: "icons/claude.svg", tint: false, agent: true };
  ws = {
    focused: { space: "s1", tab: "s1-t", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/work/app" },
    agents: [{ address: "t1", pane: "p1", space: "s1", app: "claude-code", program, status: "idle" }],
    spaces: [{ id: "s1", machine: null }], terminals: [{ address: "t1", foreground: { pid: 4242 } }],
  };
  const scripts = [];
  answer = async (command, args) => {
    const script = args[1];
    scripts.push(script.split("\n")[0].slice(0, 12));
    if (script.startsWith("home=")) return { code: 0, stdout: "found\t/home/someone/.claude\t/home/someone/.claude\t/home/someone/.claude/sessions\t/home/someone/.claude/projects\n", stderr: "" };
    if (script.startsWith("set -f")) return { code: 0, stdout: `@@record 77 ${record.length} 0\n${record}`, stderr: "" };
    if (script.startsWith("f=$1")) { usageAsked = args[3]; return { code: 0, stdout: `@@usage\n${limits}\n`, stderr: "" }; }
    return { code: 0, stdout: BUNDLE, stderr: "" };
  };
  const { bar, h } = open();
  // No folder: this scene is the Agent Section's (a folder would add the Git Section's place).
  bar.where = () => ({ folder: null, on: null, space: "s1" });
  ring(h, "after", 0);
  await h.settle();
  assert.deepEqual(scripts, ["home=$1; shi", "f=$1", "set -f", "printf '@@io"], "one read at a time: the account folders, the limits, the record, then the System Section");
  assert.equal(usageAsked, "/home/someone/.claude.json", "the default account's file beside its folder");
  const drawn = bar.render(h.cx);
  const left = find(drawn, "status-left")[0];
  const agentItems = left.children.map(view).filter((n) => String(n.calls.id?.[0] ?? "").startsWith("status-item-"));
  assert.deepEqual(agentItems.map((n) => n.calls.id[0].split("~")[0]), ["status-item-model", "status-item-context", "status-item-cache", "status-item-tokens", "status-item-limits", "status-item-version"]);
  const parts = agentItems.map((n) => ({ text: textOf(n), icon: (kindsOf(n, "image")[0] ?? kindsOf(n, "svg")[0]).arg, kind: (kindsOf(n, "image")[0] ?? kindsOf(n, "svg")[0]).kind }));
  assert.deepEqual(parts.map((p) => p.text), ["Opus 5.5 · high", "121K", "59m", "121K · $0.04", "7d 39%", "2.1.300"]);
  // The model item draws Herdr's icon for the program in its own colors; the others their Phosphor file.
  assert.deepEqual([parts[0].kind, parts[0].icon], ["image", "icons/claude.svg"]);
  assert.deepEqual(parts.slice(1).map((p) => p.icon.split("/").at(-1)), ["stack.svg", "timer.svg", "coins.svg", "gauge.svg", "tag.svg"]);
  // The context meter: 121K of a 1M window lights one cell.
  assert.equal(kindsOf(agentItems[1], "div").filter((d) => d.calls.w?.[0] === 3 && d.calls.bg?.[0] === COLORS.accent).length, 1);
  assert.equal(agentItems[3].calls.tooltip[0].startsWith("121,302 tokens · $0.04 at API list prices ("), true);
  // The limits: the 7-day window's meter (61% used, 39% left, lights two cells), the 5-hour one after it in the
  // tooltip (its reset may fall after midnight), the plan and the age, not dim.
  assert.equal(kindsOf(agentItems[4], "div").filter((d) => d.calls.w?.[0] === 3 && d.calls.bg?.[0] === COLORS.accent).length, 2);
  assert.match(agentItems[4].calls.tooltip[0], /^7d limit 39% left, resets [A-Z][a-z]{2} \d{1,2} \d\d:\d\d · 5h limit 66% left, resets (tomorrow )?\d\d:\d\d · Max plan · Fetched by Claude Code 4 minutes ago$/);
  assert.equal("opacity" in agentItems[4].calls, false);
  assert.equal(find(drawn, "status-item-").length, 10, "the System Section's four stay on the right");

  // Every Agent item fills the bar: the Agent popup a press on one opens ends 2 px above the bar,
  // at zoom 1 and 0.9.
  for (const zoom of [1, 0.9]) {
    appSettings = { zoom };
    const boxes = barBoxes(view(bar.render(h.cx))).filter((b) => agentItems.some((n) => n.calls.id[0].split("~")[0] === b.id));
    assert.equal(boxes.length, 6);
    for (const b of boxes) {
      bar.presses = popupPress();
      bar.bus = { wait: () => new Promise(() => {}) };
      const before = overlays.length;
      b.node.calls.on_mouse_down[1](pressOf(b, zoom), h.cx);
      assert.equal(overlays.length, before + 1, `${b.id} opens a popup`);
      const spec = overlays.at(-1);
      assert.equal(spec.props.view, "agent-popup");
      // The limits item opens the popup on Accounts, the other Agent items on This session.
      assert.equal(spec.props.tab, b.id === "status-item-limits" ? "accounts" : "session", b.id);
      assert.ok(Math.abs(gapAbove(spec.at, spec.height, zoom) - 2) <= 0.5, `zoom ${zoom}, ${b.id}: ${gapAbove(spec.at, spec.height, zoom)} px above the bar`);
    }
  }
  appSettings = {};
  bar.presses = popupPress();

  // The Settings popup, opened from the bar's button: the Agent Section's six items in its left
  // column, every one on. The context item turned off there leaves the bar at once; the other
  // Agent items and the System Section stay, and the choice is saved.
  bar.bus = { id: "bar", wait: () => new Promise(() => {}) };
  overlays = [];
  const PRESS = { position: { x: 1892, y: 880 }, local_position: { x: 4, y: 6 }, bounds: { width: 12, height: 26 } };
  const button = find(bar.render(h.cx), "status-settings").find((n) => n.calls.id[0].split("~")[0] === "status-settings");
  button.calls.on_mouse_down[1](PRESS, h.cx);
  assert.equal(overlays.length, 1);
  const ph = host();
  const popup = new StatusSettings();
  Object.assign(popup, { t: translator("en"), lang: "en", bus: bar.bus });
  popup.init({ ...overlays[0].props, overlay: "overlay-1" }, ph.cx);
  ring(ph, "after", 0);
  await ph.settle();
  const shownIn = (el) => find(el, "status-settings-count").map(textOf)[0];
  const agentSection = find(popup.render(ph.cx), "status-settings-section-agent")[0];
  const agentRows = agentSection.children.flatMap((c) => find(c, "status-settings-row-"));
  assert.deepEqual(agentRows.map((n) => n.calls.id[0].split("~")[0]), ["model", "context", "cache", "tokens", "limits", "version"].map((id) => `status-settings-row-${id}`));
  assert.equal(shownIn(popup.render(ph.cx)), "14 of 14 on");
  agentRows[1].calls.on_mouse_down[1](PRESS, ph.cx);
  const ids = () => items(bar, h).map((n) => n.calls.id[0].split("~")[0].slice("status-item-".length));
  assert.deepEqual(ids(), ["model", "cache", "tokens", "limits", "version", "cpu", "memory", "pressure", "disk"]);
  await ph.settle();
  // The bar that opened the popup saves the press (SAVE_EVENT).
  bar.event({ type: "status-save", owner: "bar" }, h.cx);
  await h.settle();
  assert.equal(shownIn(popup.render(ph.cx)), "13 of 14 on");
  const saved = Object.entries(files).find(([path]) => path.startsWith(HOME) && path.endsWith("/settings.json"));
  assert.deepEqual(JSON.parse(saved[1]), { statusItems: { context: false } });

  // The terminal runs another process since the bar was drawn: a press opens no popup on the
  // session read before, and asks for a read at once. Codex in its place, then back: read again,
  // the items are the first one's. Another Claude Code (a pid the read didn't see): read, it has no
  // session file, so the Agent items go.
  {
    const PRESS0 = { position: { x: 120, y: 880 }, local_position: { x: 20, y: 6 }, bounds: { width: 60, height: 26 } };
    const modelItem = () => items(bar, h).find((n) => n.calls.id[0].split("~")[0] === "status-item-model");
    const readAsked = async (mark) => { for (const one of h.timers.slice(mark)) if (one.after === 0) one.fn(h.cx); await h.settle(); };
    const first = ws;
    const pressAfter = async (swap, restore) => {
      const drawn = modelItem();
      ws = { ...first, ...swap };
      const before = overlays.length, mark = h.timers.length;
      bar.presses = popupPress();
      drawn.calls.on_mouse_down[1](PRESS0, h.cx);
      assert.equal(overlays.length, before, "no popup on the session read before");
      assert.ok(h.timers.slice(mark).some((one) => one.after === 0), "a read asked at once");
      if (restore) ws = first;
      execs = [];
      await readAsked(mark);
    };
    const recordRead = () => execs.some((one) => one[1][1].startsWith("set -f"));
    await pressAfter({ agents: [{ ...first.agents[0], app: "codex", program: { ...program, key: "codex", name: "Codex" } }] }, true);
    assert.ok(recordRead(), "the session's record is read again");
    assert.equal(textOf(modelItem()), "Opus 5.5 · high", "read again on the first one");
    await pressAfter({ terminals: [{ address: "t1", foreground: { pid: 5151 } }] }, false);
    assert.equal(modelItem(), undefined, "read at once: no session for that pid");
    ws = first;
  }

  // The agent's pane closes: the Agent Section goes at the next draw, without a read.
  ws = { ...ws, focused: { ...ws.focused, pane: "shell", terminal: "t9" }, agents: [] };
  assert.deepEqual(find(bar.render(h.cx), "status-left"), []);
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// ---- the Git Section

process.env.GIT_CONFIG_GLOBAL = "/dev/null";
process.env.GIT_CONFIG_NOSYSTEM = "1";
const tmp = realpathSync(tempDir("status-bar-git-"));
const raw = (cwd, args) => execFileSync("git", args, {
  cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" },
}).trim();
const commit = (cwd, text) => { writeFileSync(join(cwd, "a.txt"), `${text}\n`); raw(cwd, ["commit", "-q", "-am", text]); };
// main: one commit to push.
const origin = join(tmp, "origin.git"), repo = join(tmp, "repo");
raw(tmp, ["init", "-q", "--bare", "-b", "main", origin]);
raw(tmp, ["clone", "-q", origin, repo]);
writeFileSync(join(repo, "a.txt"), "m1\n");
raw(repo, ["add", "-A"]);
raw(repo, ["commit", "-q", "-m", "m1"]);
raw(repo, ["push", "-q", "-u", "origin", "main"]);
commit(repo, "l1");

// The bar on a space of another machine, following `repo` there.
function openOn(lang = "en") {
  const opened = open(lang);
  opened.bar.where = () => ({ folder: repo, on: "m2", space: "s1" });
  return opened;
}
// Rings the timers `which` picks, then those of them set meanwhile (a read held until the choices
// are read is taken up from a 0 ms timer), until none is new.
const ringGit = async (h, which) => {
  const rung = new Set();
  for (;;) {
    const due = h.timers.filter((one) => which(one) && !rung.has(one));
    if (!due.length) return;
    for (const one of due) { rung.add(one); one.fn(h.cx); }
    await h.settle();
  }
};
// git, then the pull request read render asks for once the branch is known: a copy that starts
// shows the Git Section once both answered.
const readGitAndPr = async (bar, h) => { await ringGit(h, (one) => one.after === 0); bar.render(h.cx); await ringGit(h, (one) => one.after === 0); };
const gitExecs = () => execs.filter(isGit);
const idOf = (n) => n.calls.id[0].split("~")[0];

// The host refuses the timers the copy starts with, all or past the first ones: a later draw, once
// it takes them again, sets the ones refused, each once, and the copy reads as any other. So does
// the VCS widget's block.
for (const room of [0, 2, 5]) {
  execs = [];
  const { bar, h } = open("en", { room });
  bar.where = () => ({ folder: repo, on: "m2", space: "s1" });
  bar.render(h.cx);
  await ringGit(h, (one) => one.after === 0);
  h.room = Infinity;
  bar.render(h.cx);
  await ringGit(h, (one) => one.after === 0);
  bar.render(h.cx);
  await ringGit(h, (one) => one.after === 0);
  const set = (kind, ms) => h.timers.filter((one) => one[kind] === ms).length;
  assert.deepEqual([set("after", FIRST_LOOK), set("after", 2 * FIRST_LOOK), set("every", FAST_MS), set("every", 10000)], [2, 1, 1, 1], `room for ${room}`);
  assert.ok(gitExecs().length > 0, "the Git Section is read");
  assert.ok(execs.some((one) => !isGit(one)), "the System Section is read");
}
{
  execs = [];
  const { default: VcsWidgetBlock } = await import("./view-vcs-widget.js");
  const h = host(0), block = new VcsWidgetBlock();
  Object.assign(block, { t: translator("en"), lang: "en", where: () => ({ folder: repo, on: "m2", space: "s1" }) });
  block.init({}, h.cx);
  h.room = Infinity;
  block.render(h.cx);
  await ringGit(h, (one) => one.after === 0);
  assert.deepEqual(h.timers.filter((one) => one.after === FIRST_LOOK || one.every).map((one) => one.after ?? one.every), [FIRST_LOOK, 10000]);
  assert.ok(gitExecs().length > 0);
}

// Nothing is read from init: the first read comes from a timer. Then the branch, its icon in
// the accent, and the commit to push; no operation. Every git call runs on the space's machine.
{
  execs = [];
  const { bar, h } = openOn();
  await h.settle();
  assert.equal(gitExecs().length, 0, "no git read from init");
  await ringGit(h, (one) => one.after === 0);
  assert.ok(gitExecs().length > 0);
  assert.deepEqual(gitExecs().filter((args) => args[2]?.on !== "m2"), [], "every git call on the space's machine");
  // The pull request read render asks for once the branch is known: the Section shows with it.
  items(bar, h);
  await ringGit(h, (one) => one.after === 0);
  const drawn = Object.fromEntries(items(bar, h).map((n) => [idOf(n), n]));
  assert.deepEqual(Object.keys(drawn).filter((id) => /branch|sync|operation/.test(id)), ["status-item-branch", "status-item-sync"]);
  const branch = drawn["status-item-branch"];
  assert.equal(textOf(branch), "main");
  assert.equal(kindsOf(branch, "svg")[0].arg.split("/").at(-1), "git-branch.svg");
  assert.equal(kindsOf(branch, "svg")[0].calls.text_color[0], COLORS.accent);
  assert.equal(branch.calls.tooltip?.[0], "Branch main");
  const sync = drawn["status-item-sync"];
  assert.deepEqual([kindsOf(sync, "svg").map((s) => s.arg.split("/").at(-1)), textOf(sync)], [["arrow-up.svg"], "1"]);

  // A press on a Git item opens the VCS widget's popup right over it, its left edge on the
  // item's, on the repository the bar shows. A press while it is open closes it and opens no other.
  const answers = [];
  bar.bus = { id: "bar", wait: () => new Promise((resolve) => answers.push(resolve)) };
  overlays = [];
  const press = { position: { x: 120, y: 880 }, local_position: { x: 20, y: 6 }, bounds: { width: 60, height: 26 } };
  const pressOn = (id) => find(bar.render(h.cx), id)[0].calls.on_mouse_down[1](press, h.cx);
  pressOn("status-item-branch");
  await Promise.resolve();
  assert.equal(overlays.length, 1);
  assert.equal(overlays[0].props.view, "vcs-popup");
  assert.deepEqual([overlays[0].props.root, overlays[0].props.on], [repo, "m2"]);
  assert.deepEqual(overlays[0].at, { x: 100, y: 874 - 520 - 2 });
  // At Herdr's zoom 0.9 the 380×520 popup is drawn 342×468 window px: its left edge stays on the
  // item's and its bottom 2 px above it.
  appSettings = { zoom: 0.9 };
  assert.deepEqual(bar.popupAt(press), { x: 100, y: 874 - 468 - 2 });
  appSettings = {};
  // The Git items fill the bar: the popup a press on one opens ends 2 px above the bar, at zoom 1
  // and 0.9.
  for (const zoom of [1, 0.9]) {
    appSettings = { zoom };
    const boxes = barBoxes(view(bar.render(h.cx))).filter((b) => ["status-item-branch", "status-item-sync"].includes(b.id));
    assert.equal(boxes.length, 2);
    for (const b of boxes) {
      const gap = gapAbove(bar.popupAt(pressOf(b, zoom)), overlays[0].height, zoom);
      assert.ok(Math.abs(gap - 2) <= 0.5, `zoom ${zoom}, ${b.id}: ${gap} px above the bar`);
    }
  }
  appSettings = {};
  pressOn("status-item-sync");
  await Promise.resolve();
  assert.equal(overlays.length, 1, "the press that closes the popup opens none");
  answers[0](null);
  await h.settle();
}

// A merge stopped on a conflict: the operation, named as the VCS widget names it, in the
// warning color, in place of the branch and its count.
{
  const other = join(tmp, "other");
  raw(tmp, ["clone", "-q", origin, other]);
  commit(other, "theirs");
  raw(other, ["push", "-q", "origin", "HEAD:main"]);
  raw(repo, ["fetch", "-q"]);
  assert.throws(() => raw(repo, ["merge", "-q", "origin/main"]));
  const { bar, h } = openOn("ko");
  await readGitAndPr(bar, h);
  const git = items(bar, h).filter((n) => /branch|sync|operation/.test(idOf(n)));
  assert.deepEqual(git.map((n) => idOf(n)), ["status-item-operation"]);
  assert.equal(textOf(git[0]), translator("ko")("ops.merging", { name: "main" }));
  assert.equal(kindsOf(git[0], "svg")[0].calls.text_color[0], COLORS.ansi3);
  raw(repo, ["merge", "--abort"]);
}

// A hidden window reads no git; once it shows again the read held back is made.
{
  execs = [];
  win = { platform: "macos", visible: false, active: false };
  const { bar, h } = openOn();
  await ringGit(h, (one) => one.after === 0);
  assert.equal(gitExecs().length, 0, "no git read while the window is hidden");
  win = { platform: "macos", visible: true, active: true };
  await ringGit(h, (one) => one.every === 1000);
  assert.ok(gitExecs().length > 0, "read once it shows");
  await readGitAndPr(bar, h);
  assert.equal(textOf(find(bar.render(h.cx), "status-item-branch")[0]), "main");
}

// A git write elsewhere tells every screen with its repository's `changed` on the bus, as the
// VCS widget block hears it: the Git items are read again at once, with no timer rung. A
// `changed` for another repository reads nothing. A space of another machine has no watch on
// the git folder, so only the bus or the POLL brings a commit made outside.
{
  const heard = join(tmp, "heard");
  raw(tmp, ["clone", "-q", origin, heard]);
  commit(heard, "h1");
  const { bar, h } = open();
  bar.where = () => ({ folder: heard, on: "m2", space: "s1" });
  await readGitAndPr(bar, h);
  const ahead = () => textOf(find(bar.render(h.cx), "status-item-sync")[0]);
  const count = () => raw(heard, ["rev-list", "--count", "@{u}..HEAD"]);
  assert.equal(ahead(), count());
  commit(heard, "h2");
  execs = [];
  bar.event({ type: "changed", root: repo }, h.cx);
  await h.settle();
  assert.equal(gitExecs().length, 0, "another repository's changed reads nothing");
  bar.event({ type: "changed", root: heard, by: "commit" }, h.cx);
  await h.settle();
  assert.ok(gitExecs().length > 0, "its repository's changed reads git");
  assert.equal(ahead(), count(), "the commit made outside shows");
}

// The pr item. A clone whose remote is on GitHub; gh is stood in (status-pr.test.mjs checks
// what it is asked and answers), here answering one open pull request with passing checks.
const ghRepo = join(tmp, "gh-repo");
raw(tmp, ["clone", "-q", origin, ghRepo]);
raw(ghRepo, ["remote", "set-url", "origin", "https://github.com/octo-home/demo.git"]);
const ghAsked = (one) => one[0] === "sh" && one[1][0] === "-c" && one[1].includes("api");
const ghAnswer = async (cmd, args) => {
  if (cmd === "open") return { code: 0, stdout: "", stderr: "" };
  if (cmd !== "sh") return { code: 0, stdout: BUNDLE, stderr: "" };
  const path = args[args.indexOf("--include") + 1];
  const http = (data) => ({ code: 0, stdout: `HTTP/2.0 200 OK\nContent-Type: application/json\n\n${JSON.stringify(data)}\n`, stderr: "" });
  if (path.includes("/pulls?")) return http([{ number: 12, state: "open", draft: false, merged: false, url: "https://github.com/octo-home/demo/pull/12", sha: "b".repeat(40) }]);
  if (path.endsWith("/check-runs?per_page=100")) return http({ total: 1, runs: [["completed", "success"]] });
  if (path.endsWith("/status")) return http({ state: "pending", total: 0 });
  return { code: 1, stdout: "", stderr: "unexpected" };
};

// Not read from init nor before the repository's branch is known; then from a timer, once, on
// this computer; drawn as its number, its icon in the open state's color and the checks' badge.
// Within PR_MS nothing reads it again; another branch reads at once, asking for that branch.
// A press opens the pull request in the browser (macOS: `open`, on this computer).
{
  execs = [];
  answer = ghAnswer;
  const { bar, h } = open();
  bar.where = () => ({ folder: ghRepo, on: "m2", space: "s1" });
  await h.settle();
  assert.equal(execs.filter(ghAsked).length, 0, "no read from init");
  await ringGit(h, (one) => one.after === 0);
  bar.render(h.cx); // the branch is known: render asks for the read, in a timer
  await ringGit(h, (one) => one.after === 0);
  const asked = execs.filter(ghAsked);
  assert.equal(asked.length, 3, "the pull requests, then the checks' two");
  assert.ok(asked.every((one) => one[2]?.on === undefined), "gh runs on this computer");
  assert.ok(asked[0][1].some((a) => a.startsWith("repos/octo-home/demo/pulls?head=octo-home%3Amain&")));
  const pr = find(bar.render(h.cx), "status-item-pr")[0];
  assert.equal(textOf(pr), "#12");
  const icons = kindsOf(pr, "svg");
  assert.deepEqual(icons.map((s) => s.arg.split("/").at(-1)), ["git-pull-request.svg", "check-circle.svg"]);
  assert.deepEqual(icons.map((s) => s.calls.text_color[0]), [COLORS.done, COLORS.done]);
  assert.equal(pr.calls.tooltip?.[0], "Pull request #12 · open · checks passed");
  // It fills the bar as the other items do: its top is the bar's.
  const prBox = barBoxes(view(bar.render(h.cx))).find((b) => b.id === "status-item-pr");
  assert.deepEqual([prBox.top, prBox.height], [0, BAR_H]);
  const order = items(bar, h).map((n) => idOf(n)).filter((id) => /branch|sync|pr$/.test(id));
  assert.deepEqual(order, ["status-item-branch", "status-item-pr"], "after the Git items, in the table's order");

  await ringGit(h, (one) => one.every === FAST_MS);
  assert.equal(execs.filter(ghAsked).length, 3, "not again within PR_MS");

  execs = [];
  pr.calls.on_mouse_down[1]({ position: { x: 300, y: 880 } }, h.cx);
  await h.settle();
  assert.deepEqual(execs.filter((one) => one[0] === "open").map((one) => one[1]), [["https://github.com/octo-home/demo/pull/12"]]);

  raw(ghRepo, ["checkout", "-q", "-b", "next"]);
  execs = [];
  await ringGit(h, (one) => one.every === 10000);
  bar.render(h.cx);
  await ringGit(h, (one) => one.after === 0);
  const again = execs.filter(ghAsked);
  assert.ok(again.length > 0, "another branch reads at once");
  assert.ok(again[0][1].some((a) => a.startsWith("repos/octo-home/demo/pulls?head=octo-home%3Anext&")));
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
}

// The branch has no pull request: the pr item hides, and the Settings popup says why on its row.
{
  answer = async (cmd, args) => {
    if (cmd === "sh" && args[args.indexOf("--include") + 1]?.includes("/pulls?")) return { code: 0, stdout: "HTTP/2.0 200 OK\nContent-Type: application/json\n\n[]\n", stderr: "" };
    return ghAnswer(cmd, args);
  };
  const { bar, h } = open();
  bar.where = () => ({ folder: ghRepo, on: "m2", space: "s1" });
  await ringGit(h, (one) => one.after === 0);
  bar.render(h.cx);
  await ringGit(h, (one) => one.after === 0);
  assert.deepEqual(items(bar, h).map(idOf).filter((id) => id === "status-item-pr"), []);
  bar.bus = { wait: () => new Promise(() => {}) };
  overlays = [];
  const PRESS = { position: { x: 1892, y: 880 }, local_position: { x: 4, y: 6 }, bounds: { width: 12, height: 26 } };
  find(bar.render(h.cx), "status-settings").find((n) => idOf(n) === "status-settings").calls.on_mouse_down[1](PRESS, h.cx);
  assert.equal(overlays.length, 1);
  for (const [lang, words] of [["en", "No pull request · next"], ["ko", "풀 리퀘스트 없음 · next"]]) {
    const ph = host();
    const popup = new StatusSettings();
    Object.assign(popup, { t: translator(lang), lang, bus: bar.bus });
    popup.init({ ...overlays[0].props, overlay: "overlay-1" }, ph.cx);
    const drawn = popup.render(ph.cx);
    assert.deepEqual(find(drawn, "status-settings-why-").map((n) => [idOf(n), textOf(n)]), [["status-settings-why-pr", words]]);
  }
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
}

// Items turned off are not read: with the pr item off no gh runs; with every Git item off, once
// the choices are read (here by another copy), no git runs either, until one is turned on again.
{
  const SAVED = join(HOME, "workbench/settings.json");
  files = { [SAVED]: JSON.stringify({ statusItems: { pr: false } }) };
  execs = [];
  answer = ghAnswer;
  const { bar, h } = open();
  bar.where = () => ({ folder: ghRepo, on: "m2", space: "s1" });
  await ringGit(h, (one) => one.after === 0);
  bar.render(h.cx);
  await ringGit(h, (one) => one.after === 0);
  assert.ok(gitExecs().length > 0, "the Git items still read");
  assert.equal(execs.filter(ghAsked).length, 0, "no gh with the pr item off");

  files = { [SAVED]: JSON.stringify({ statusItems: { branch: false, sync: false, operation: false, pr: false } }) };
  await loadChoices();
  execs = [];
  const quiet = open();
  quiet.bar.where = () => ({ folder: ghRepo, on: "m2", space: "s1" });
  await ringGit(quiet.h, (one) => one.after === 0);
  await ringGit(quiet.h, (one) => one.every === 10000);
  await ringGit(quiet.h, (one) => one.every === 1000);
  assert.equal(gitExecs().length, 0, "no git with every Git item off");

  files = {};
  quiet.bar.event({ type: CHOICES_EVENT }, quiet.h.cx);
  await quiet.h.settle();
  await ringGit(quiet.h, (one) => one.every === 1000);
  assert.ok(gitExecs().length > 0, "read once an item is on again");
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
}

// The choices are read before any Section: with every Git item off in the file, no git and no gh
// run at all. While the read of the choices hasn't answered, none run either; a copy whose two
// reads of them never answer reads by the choices it has (here every item on) at LAST_LOOK.
{
  const SAVED = join(HOME, "workbench/settings.json");
  files = {};
  await loadChoices();
  files = { [SAVED]: JSON.stringify({ statusItems: { branch: false, sync: false, operation: false, pr: false } }) };
  execs = [];
  answer = ghAnswer;
  const off = open();
  off.bar.where = () => ({ folder: ghRepo, on: "m2", space: "s1" });
  await ringGit(off.h, (one) => one.after === 0);
  off.bar.render(off.h.cx);
  await ringGit(off.h, (one) => one.after === 0);
  await ringGit(off.h, (one) => "every" in one);
  assert.equal(gitExecs().length, 0, "no git with every Git item off");
  assert.equal(execs.filter(ghAsked).length, 0, "no gh with the pr item off");

  files = {};
  await loadChoices();
  execs = [];
  holdReads = true;
  heldReads.splice(0);
  const { bar, h } = open();
  bar.where = () => ({ folder: ghRepo, on: "m2", space: "s1" });
  const flush = async () => { for (let i = 0; i < 20; i++) await new Promise((go) => setTimeout(go, 0)); };
  const ringNow = async (which) => { for (const one of h.timers.filter(which)) one.fn(h.cx); await flush(); h.tasks = []; };
  await ringNow((one) => one.after === 0);
  bar.render(h.cx);
  await ringNow((one) => one.after === 0);
  await ringNow((one) => "every" in one);
  await ringNow((one) => one.after === FIRST_LOOK);
  assert.ok(heldReads.length >= 2, "the choices read twice");
  assert.equal(gitExecs().length, 0, "no git before the choices");
  assert.equal(execs.filter(ghAsked).length, 0, "no gh before the choices");
  holdReads = false;
  await ringGit(h, (one) => one.after > FIRST_LOOK);
  await ringGit(h, (one) => one.after === 0);
  assert.ok(gitExecs().length > 0, "git read at the last look");
  bar.render(h.cx);
  await ringGit(h, (one) => one.after === 0);
  assert.ok(execs.filter(ghAsked).length > 0, "gh read at the last look");
  heldReads.splice(0);
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
}

// The host refuses the pull request read's task: the refusal is thrown, and the next look reads
// rather than wait out the stuck time as though a read were going.
{
  files = {};
  await loadChoices();
  execs = [];
  answer = ghAnswer;
  const { bar, h } = open();
  bar.where = () => ({ folder: ghRepo, on: "m2", space: "s1" });
  await ringGit(h, (one) => one.after === 0);
  assert.equal(execs.filter(ghAsked).length, 0, "nothing asked yet");
  h.refuse = true;
  assert.throws(() => bar.prTick(h.cx), /too many host tasks/);
  bar.prTick(h.cx);
  await h.settle();
  assert.ok(execs.filter(ghAsked).length > 0, "read on the next look");
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
}

// A folder that is no repository: no Git item.
{
  const { bar, h } = open();
  bar.where = () => ({ folder: tmp, on: null, space: "s1" });
  await ringGit(h, (one) => one.after === 0);
  assert.deepEqual(items(bar, h).filter((n) => /branch|sync|operation/.test(idOf(n))), []);
}

// The Agent Section for a Claude Code agent in a space of another machine: one exec there (on
// its machine, the pid its terminal has there), answered as REMOTE_SCRIPT prints it (made-up
// values in Claude Code's keys). The model, context, cache and version show; the tokens and the
// limits don't. A machine it can't reach: the values dim, Herdr's reason in the tooltip.
{
  // The context item turned off above is turned on again: nothing saved.
  files = {};
  const T0 = Date.now() - 30000;
  const iso = (ms) => new Date(ms).toISOString();
  const usage = { input_tokens: 2, cache_creation_input_tokens: 1000, cache_read_input_tokens: 120000, output_tokens: 300,
    cache_creation: { ephemeral_1h_input_tokens: 1000, ephemeral_5m_input_tokens: 0 } };
  const printed = [
    "@@session\t/home/far/.claude\t/home/far/.claude/projects/-home-far-app/aaaa-1111.jsonl",
    JSON.stringify({ pid: 35780, sessionId: "aaaa-1111", cwd: "/home/far/app", updatedAt: T0, version: "2.1.345" }),
    // The session picked, then one candidate with its request line, as ANSWER_SH's batch prints them.
    "@@answer\t/home/far/.claude",
    "@@cand 400 300",
    JSON.stringify({ type: "api-request", id: "r1", timestamp: iso(T0), cacheControl: [{ value: { type: "ephemeral", ttl: "1h" } }] }),
    JSON.stringify({ isSidechain: false, type: "assistant", message: { model: "claude-opus-5-5", id: "m1", usage }, requestId: "q1", requestRef: "r1",
      timestamp: iso(T0 + 5000), effort: "high", version: "2.1.345" }),
    "",
  ].join("\n");
  const program = { key: "claude", name: "Claude Code", icon: "icons/claude.svg", tint: false, agent: true };
  ws = {
    focused: { space: "far/s3", tab: "far/s3-t", pane: "far/p3", terminal: "far/t3", shown: null, agent: null, cwd: "/home/far/app" },
    agents: [{ address: "far/t3", pane: "far/p3", space: "far/s3", app: "claude-code", program, status: "idle" }],
    spaces: [{ id: "far/s3", machine: "far" }], terminals: [{ address: "far/t3", foreground: { pid: 35780 } }],
  };
  const asked = [];
  answer = async (command, args, options) => {
    asked.push({ on: options?.on ?? null, pid: options?.on ? args[3] : null });
    return options?.on === "far" ? { code: 0, stdout: printed, stderr: "" } : { code: 0, stdout: BUNDLE, stderr: "" };
  };
  const { bar, h } = open();
  // No folder: this scene is the Agent Section's (a folder would add the Git Section's place).
  bar.where = () => ({ folder: null, on: null, space: null });
  ring(h, "after", 0);
  await h.settle();
  assert.deepEqual(asked, [{ on: "far", pid: "35780" }, { on: null, pid: null }], "one exec on the machine, then the System Section here");
  const agentOf = (drawn) => (find(drawn, "status-left")[0]?.children ?? []).map(view).filter((n) => String(n.calls.id?.[0] ?? "").startsWith("status-item-"));
  const shown = agentOf(bar.render(h.cx));
  assert.deepEqual(shown.map((n) => n.calls.id[0].split("~")[0].slice("status-item-".length)), ["model", "context", "cache", "version"]);
  assert.deepEqual(shown.map((n) => [textOf(n), "opacity" in n.calls]), [["Opus 5.5 · high", false], ["121K", false], ["59m", false], ["2.1.345", false]]);

  answer = async (command, args, options) => {
    if (options?.on === "far") throw new Error("`herdr.exec`: far is unreachable: cannot reach far: ssh: connect to host far port 22: Operation timed out");
    return { code: 0, stdout: BUNDLE, stderr: "" };
  };
  const second = open();
  second.bar.where = () => ({ folder: null, on: null, space: null });
  // What the first copy read, a period ago: due again.
  second.bar.kept = { ...second.bar.kept, agent: { ...bar.kept.agent, at: Date.now() - 6000 } };
  ring(second.h, "after", 0);
  await second.h.settle();
  const dim = agentOf(second.bar.render(second.h.cx));
  assert.deepEqual(dim.map((n) => [textOf(n), n.calls.opacity?.[0]]), [["Opus 5.5 · high", 0.5], ["121K", 0.5], ["59m", 0.5], ["2.1.345", 0.5]]);
  assert.equal(dim[0].calls.tooltip[0], "Couldn't read the session record on far: far is unreachable: cannot reach far: ssh: connect to host far port 22: Operation timed out");
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// The Agent Section for a focused Codex agent: its process holds its rollout open (lsof), and
// the rollout's first lines and tail answer as the readers' scripts print them (codex-session.js),
// with Codex's keys and made-up values. The cache item says how long ago the last response
// came; the limits are the rollout's, its plan by the name Codex shows (prolite: Pro 100). On another machine the Codex agent, and an agent the reader
// table doesn't read, show Herdr's name and icon alone.
{
  const T0 = Date.now() - 90000;
  const iso = (ms) => new Date(ms).toISOString();
  const path = "/home/someone/.codex/sessions/2026/12/01/rollout-2026-12-01T10-00-00-0000aaaa-0000-7000-8000-000000000001.jsonl";
  const meta = JSON.stringify({ type: "session_meta", payload: { id: "s-own", cli_version: "0.180.0", source: "cli" } });
  const turn = JSON.stringify({ type: "turn_context", payload: { model: "gpt-test-1", effort: "high" } });
  const window = (percent, minutes, ms) => ({ used_percent: percent, window_minutes: minutes, resets_at: Math.floor((T0 + ms) / 1000) });
  const rollout = [
    JSON.stringify({ timestamp: iso(T0), type: "token_usage_record", payload: { model: "gpt-test-1" } }),
    JSON.stringify({ timestamp: iso(T0), type: "event_msg", payload: { type: "token_count",
      info: { total_token_usage: { total_tokens: 1234567 }, last_token_usage: { total_tokens: 129200 }, model_context_window: 258400 },
      rate_limits: { primary: window(41, 10080, 3 * 86400000), secondary: window(82, 300, 3600000), plan_type: "prolite" } } }),
    "",
  ].join("\n");
  files = {};
  const program = { key: "codex", name: "Codex", icon: "icons/codex.svg", tint: true, agent: true };
  ws = {
    focused: { space: "s1", tab: "s1-t", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/work/app" },
    agents: [{ address: "t1", pane: "p1", space: "s1", app: "codex", program, status: "idle" }],
    spaces: [{ id: "s1", machine: null }, { id: "far/s2", machine: "far" }], terminals: [{ address: "t1", foreground: { pid: 5151 } }],
  };
  const scripts = [];
  let asked = null;
  answer = async (command, args) => {
    const script = args[1];
    scripts.push(script.split("\n")[0].slice(0, 10));
    if (script.startsWith("home=")) return { code: 0, stdout: "found\t/home/someone/.codex\t/home/someone/.codex\t/home/someone/.codex/sessions\t-\n", stderr: "" };
    if (script.startsWith("command -v")) { asked = args[3]; return { code: 0, stdout: `@@open\n${path}\n`, stderr: "" }; }
    if (script.startsWith("for f; do")) return { code: 0, stdout: `@@file ${path}\n${meta}\n\n${turn}\n`, stderr: "" };
    if (script.startsWith("set -f")) return { code: 0, stdout: `@@record 78 ${rollout.length} 0\n${rollout}`, stderr: "" };
    return { code: 0, stdout: BUNDLE, stderr: "" };
  };
  const { bar, h } = open();
  // No folder: this scene is the Agent Section's (a folder would add the Git Section's place).
  bar.where = () => ({ folder: null, on: null, space: null });
  ring(h, "after", 0);
  await h.settle();
  assert.deepEqual(scripts, ["home=$1; s", "command -v", "for f; do", "set -f", "printf '@@"], "one read at a time: the account folders, lsof, the first lines, the rollout, then the System Section");
  assert.equal(asked, "5151", "lsof asks about the foreground pid terminals() gives");
  const left = find(bar.render(h.cx), "status-left")[0];
  const agentItems = left.children.map(view).filter((n) => String(n.calls.id?.[0] ?? "").startsWith("status-item-"));
  assert.deepEqual(agentItems.map((n) => [n.calls.id[0].split("~")[0].slice("status-item-".length), textOf(n)]),
    [["model", "gpt-test-1 · high"], ["context", "129K"], ["cache", "1m ago"], ["tokens", "1.2M"], ["limits", "7d 59% · 5h 18%"], ["version", "0.180.0"]]);
  // Herdr's one-color icon for the program, in the Section's color; the context meter half lit.
  assert.deepEqual([kindsOf(agentItems[0], "svg")[0].arg, kindsOf(agentItems[0], "image").length], ["icons/codex.svg", 0]);
  assert.equal(kindsOf(agentItems[1], "div").filter((d) => d.calls.w?.[0] === 3 && d.calls.bg?.[0] === COLORS.accent).length, 3);
  assert.match(agentItems[2].calls.tooltip[0], /^Last response from Codex 1 minute ago · Codex records no cache lifetime$/);
  assert.equal(agentItems[3].calls.tooltip[0], "1,234,567 tokens · no list price for this model");
  // The 7-day window first; the 5-hour one's 18% left warns, in the color of the week's meter (59% left lights four cells).
  assert.match(agentItems[4].calls.tooltip[0], /^7d limit 59% left, resets [A-Z][a-z]{2} \d{1,2} \d\d:\d\d · 5h limit 18% left, resets (tomorrow )?\d\d:\d\d · Pro 100 plan · Fetched by Codex 1 minute ago$/);
  assert.equal(kindsOf(agentItems[4], "div").filter((d) => d.calls.w?.[0] === 3 && d.calls.bg?.[0] === COLORS.ansi3).length, 4);
  // A press on the model item opens the Agent popup on the rollout, summed up as a Codex session's.
  bar.presses = popupPress();
  bar.bus = { wait: () => new Promise(() => {}) };
  const opened = overlays.length;
  agentItems[0].calls.on_mouse_down[1]({ position: { x: 120, y: 880 }, local_position: { x: 20, y: 6 }, bounds: { width: 60, height: 26 } }, h.cx);
  assert.equal(overlays.length, opened + 1);
  assert.deepEqual(overlays.at(-1).props.target, { path, on: null, address: "t1", kind: "codex" });

  // The same agent seen in a space of another machine, then Amp in this computer's space: the model
  // item alone with Herdr's name and icon for the program, not dim, and no command run for the
  // agent. A press opens the Agent popup on a target that says the tab doesn't read its records.
  const amp = { key: "amp", name: "Amp", icon: "icons/amp.svg", tint: true, agent: true };
  for (const [address, space, extra, name] of [["far/t2", "far/s2", { app: "codex", program }, "Codex"], ["t3", "s1", { app: "amp", program: amp }, "Amp"]]) {
    const pane = address.replace("t", "p");
    ws = { ...ws, focused: { ...ws.focused, space, pane, terminal: address }, agents: [{ address, pane, space, status: "idle", ...extra }],
      terminals: [{ address: "t1", foreground: { pid: 5151 } }, { address, foreground: { pid: 6161 } }] };
    scripts.length = 0;
    bar.render(h.cx);
    ring(h, "after", 0);
    await h.settle();
    assert.deepEqual(scripts.filter((one) => !one.startsWith("printf '@@")), [], `${name}: no command for the agent`);
    const shown = find(bar.render(h.cx), "status-left")[0].children.map(view).filter((n) => String(n.calls.id?.[0] ?? "").startsWith("status-item-"));
    assert.deepEqual(shown.map((n) => [n.calls.id[0].split("~")[0].slice("status-item-".length), textOf(n), "opacity" in n.calls]), [["model", name, false]]);
    assert.equal(kindsOf(shown[0], "svg")[0].arg, extra.program.icon);
    bar.presses = popupPress();
    bar.bus = { wait: () => new Promise(() => {}) };
    const before = overlays.length;
    shown[0].calls.on_mouse_down[1]({ position: { x: 120, y: 880 }, local_position: { x: 20, y: 6 }, bounds: { width: 60, height: 26 } }, h.cx);
    assert.equal(overlays.length, before + 1, `${name}: the press opens the Agent popup`);
    assert.deepEqual([overlays.at(-1).props.view, overlays.at(-1).props.target], ["agent-popup", { none: { key: "status.agent.unread", args: { name } } }]);
  }
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// An omp agent with no record told: its breadcrumb isn't there before the first message, and one
// run with --no-session writes none at all. The model item shows Herdr's name and icon for the
// program, and a press opens the Agent popup on the reason.
{
  const omp = { key: "omp", name: "omp", icon: "icons/omp.svg", tint: true, agent: true };
  answer = async (command, args) => {
    const script = args[1];
    if (script.startsWith("home=")) return { code: 0, stdout: "", stderr: "" };
    if (script.startsWith("pid=")) return { code: 0, stdout: "@@none\n", stderr: "" };
    return { code: 0, stdout: BUNDLE, stderr: "" };
  };
  const scenes = [
    ["omp", { agents: [{ address: "t1", pane: "p1", space: "s1", app: "omp", program: omp, status: "idle" }],
      terminals: [{ address: "t1", foreground: { pid: 7171, cwd: "/work/app" } }] }, { key: "status.agent.noRecordYet", args: {} }],
    ["omp", { agents: [{ address: "t1", pane: "p1", space: "s1", app: "omp", program: omp, status: "idle" }],
      terminals: [{ address: "t1", foreground: { pid: 7272, cwd: "/work/app", argv: ["omp", "--no-session"] } }] }, { key: "status.agent.recordOff", args: { name: "omp" } }],
  ];
  for (const [name, extra, why] of scenes) {
    files = {};
    ws = { focused: { space: "s1", tab: "s1-t", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/work/app" }, spaces: [{ id: "s1", machine: null }], ...extra };
    const { bar, h } = open();
    bar.where = () => ({ folder: null, on: null, space: null });
    ring(h, "after", 0);
    await h.settle();
    const shown = find(bar.render(h.cx), "status-left")[0].children.map(view).filter((n) => String(n.calls.id?.[0] ?? "").startsWith("status-item-"));
    assert.deepEqual(shown.map((n) => [n.calls.id[0].split("~")[0].slice("status-item-".length), textOf(n)]), [["model", name]], name);
    const press = shown[0].calls.on_mouse_down;
    assert.ok(press, `${name}: the model item takes a press`);
    bar.presses = popupPress();
    bar.bus = { wait: () => new Promise(() => {}) };
    const before = overlays.length;
    press[1]({ position: { x: 120, y: 880 }, local_position: { x: 20, y: 6 }, bounds: { width: 60, height: 26 } }, h.cx);
    assert.equal(overlays.length, before + 1, `${name}: the press opens the Agent popup`);
    assert.deepEqual([overlays.at(-1).props.view, overlays.at(-1).props.target], ["agent-popup", { none: why }]);
  }
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// Where a popup opened from the bar ends: 2 px above the bar's top, at zoom 1 and 0.9, from a
// System item, the settings button or a right press on the bar (barBoxes).
{
  const { systemPopupSize } = await import("../logic/system-rows.js");
  const systemSize = systemPopupSize(["cpu", "memory", "pressure", "disk"]);
  const { SETTINGS_POPUP } = await import("../logic/status-settings-rows.js");
  const wrong = [];
  for (const zoom of [1, 0.9]) {
    appSettings = { zoom };
    const { bar, h } = open();
    ring(h, "after", 0);
    await h.settle();
    const drawn = view(bar.render(h.cx));
    const boxes = barBoxes(drawn);
    assert.deepEqual(boxes.map((b) => b.id), ["status-item-cpu", "status-item-memory", "status-item-pressure", "status-item-disk", "status-settings"]);
    // The right press on the bar: the element pressed is the whole bar.
    boxes.push({ node: drawn, id: "status-bar", top: 0, height: BAR_H, right: true });
    for (const b of boxes) {
      const before = overlays.length;
      // A fresh copy for each press: a press while a popup is open only closes it.
      bar.presses = popupPress();
      bar.bus = { wait: () => new Promise(() => {}) };
      const handler = b.node.calls.on_mouse_down;
      assert.equal(handler[0], b.right ? "right" : "left");
      handler[1](pressOf(b, zoom), h.cx);
      assert.equal(overlays.length, before + 1, `${b.id} opens a popup`);
      const spec = overlays.at(-1);
      assert.equal(spec.height, (b.id.startsWith("status-item-") ? systemSize : SETTINGS_POPUP).height);
      const gap = gapAbove(spec.at, spec.height, zoom);
      if (Math.abs(gap - 2) > 0.5) wrong.push(`zoom ${zoom}, ${b.id}: popup ends ${gap} px above the bar`);
    }
  }
  appSettings = {};
  assert.deepEqual(wrong, []);
}

// A long branch name and an operation named after it: each text is cut at a cap no common name
// reaches, ending in an ellipsis, and the tooltip keeps the whole name. The Agent and Git zone
// gives way when the bar is narrow, so the System Section and the settings button stay in it.
{
  const { faceOf } = await import("../logic/status-face.js");
  const { textWidth } = await import("../logic/ui-size.js");
  const en = translator("en");
  const long = `feat/${"long-branch-name-".repeat(12)}end`;
  const git = (id, value) => ({ section: "git", face: faceOf({ id, section: "git", state: "shown", value }, en) });
  const faces = [
    git("branch", { name: long, detached: false }),
    git("operation", { name: { key: "ops.merging", args: { name: long } } }),
    { section: "system", face: faceOf({ id: "cpu", section: "system", state: "shown", value: { used: 0.5 } }, en) },
  ];
  const drawn = statusBarElement(COLORS, faces, null, {}, { press: () => {}, tip: "Settings" });
  for (const id of ["status-item-branch", "status-item-operation"]) {
    const item = find(drawn, id)[0];
    const text = kindsOf(item, "div").find((d) => d.children.some((c) => typeof c === "string"));
    const cap = text.calls.max_w?.[0];
    assert.ok(cap >= textWidth("feature/ABC-1234-short-summary", 12) && cap < textWidth(long, 12), `${id}: text capped at ${cap}`);
    assert.ok("truncate" in text.calls, `${id}: cut with an ellipsis`);
    assert.ok(item.calls.tooltip[0].includes(long), `${id}: the tooltip keeps the whole name`);
  }
  const zoneOf = (id) => find(drawn, id).find((n) => idOf(n) === id);
  const left = zoneOf("status-left");
  assert.ok(!("flex_none" in left.calls) && left.calls.min_w?.[0] === 0 && "overflow_hidden" in left.calls, "the left zone may shrink");
  assert.ok("flex_none" in zoneOf("status-right").calls && "flex_none" in zoneOf("status-settings").calls, "the System Section and the button keep their width");
}

// ---- Moving the focus. On an agent or a folder the focus moves to, the bar draws at once what it
// drew there last, at full strength and inert (no press, no tooltip), or else what it drew the frame
// before the move; this visit's reads all answering bring back the read faces and the presses.
const AGENT_IDS = ["model", "context", "cache", "tokens", "limits", "version"];
const GIT_IDS = ["branch", "sync", "operation", "pr"];
const look = (n) => ({ id: idOf(n).slice("status-item-".length), text: textOf(n), press: Boolean(n.calls.on_mouse_down), tip: Boolean(n.calls.tooltip), dim: "opacity" in n.calls });
const sectionOf = (drawn, ids) => find(drawn, "status-item-").filter((n) => ids.includes(idOf(n).slice("status-item-".length))).map(look);
const flushAll = async () => { for (let i = 0; i < 20; i++) await new Promise((go) => setTimeout(go, 0)); };
const PRESS_AT = { position: { x: 120, y: 880 }, local_position: { x: 20, y: 6 }, bounds: { width: 60, height: 26 } };

// Two Claude Code agents, A in space s1 and B in s2, each with its own session and record (B's
// effort differs, so its model item reads otherwise); s3 has none.
const T0 = Date.now() - 30000;
const isoAt = (ms) => new Date(ms).toISOString();
const recordOf = (effort) => {
  const usage = { input_tokens: 2, cache_creation_input_tokens: 1000, cache_read_input_tokens: 120000, output_tokens: 300,
    cache_creation: { ephemeral_1h_input_tokens: 1000, ephemeral_5m_input_tokens: 0 }, speed: "standard", inference_geo: "global" };
  return [
    JSON.stringify({ type: "api-request", id: "r1", timestamp: isoAt(T0), cacheControl: [{ value: { type: "ephemeral", ttl: "1h" } }] }),
    JSON.stringify({ type: "assistant", isSidechain: false, message: { model: "claude-opus-5-5", id: "m1", usage }, requestId: "q1", requestRef: "r1",
      requestedModel: "claude-opus-5-5", timestamp: isoAt(T0 + 5000), effort, version: "2.1.300" }),
    "",
  ].join("\n");
};
const RECORDS = { "1111-2222": recordOf("high"), "3333-4444": recordOf("low"), "5555-6666": recordOf("max") };
const sessionFile = (pid, id) => JSON.stringify({ pid, sessionId: id, cwd: "/work/app", version: "2.1.300" });
const twoAgents = () => {
  files = { "/home/someone/.claude/sessions/4242.json": sessionFile(4242, "1111-2222"), "/home/someone/.claude/sessions/4343.json": sessionFile(4343, "3333-4444") };
  answer = async (_command, args) => {
    const script = args[1];
    if (script.startsWith("home=")) return { code: 0, stdout: "found\t/home/someone/.claude\t/home/someone/.claude\t/home/someone/.claude/sessions\t/home/someone/.claude/projects\n", stderr: "" };
    if (script.startsWith("set -f")) {
      const record = RECORDS[Object.keys(RECORDS).find((id) => String(args[3]).includes(id))];
      return record ? { code: 0, stdout: `@@record 77 ${record.length} 0\n${record}`, stderr: "" } : { code: 0, stdout: "@@missing\n", stderr: "" };
    }
    if (script.startsWith("f=$1")) return { code: 0, stdout: `@@usage\n${LIMITS}\n`, stderr: "" };
    return { code: 0, stdout: BUNDLE, stderr: "" };
  };
};
// What awk prints of the account's .claude.json, as in the Agent Section's scene above.
const LIMITS = JSON.stringify({
  oauthAccount: { planDisplayName: "Max" },
  cachedUsageUtilization: { fetchedAtMs: T0 - 210000, utilization: { five_hour: { utilization: 34, resets_at: isoAt(T0 + 3600000) }, seven_day: { utilization: 61, resets_at: isoAt(T0 + 3 * 86400000) } } },
}, null, 2).split("\n").slice(1, -1).join("\n");
const program = { key: "claude", name: "Claude Code", icon: "icons/claude.svg", tint: false, agent: true };
const AGENTS = {
  agents: [{ address: "t1", pane: "p1", space: "s1", app: "claude-code", program, status: "idle" }, { address: "t2", pane: "p2", space: "s2", app: "claude-code", program, status: "idle" }],
  spaces: [{ id: "s1", machine: null }, { id: "s2", machine: null }, { id: "s3", machine: null }],
  terminals: [{ address: "t1", foreground: { pid: 4242 } }, { address: "t2", foreground: { pid: 4343 } }],
};
const focusOn = (space, pane, terminal) => { ws = { ...AGENTS, focused: { space, tab: `${space}-t`, pane, terminal, shown: null, agent: null, cwd: "/work/app" } }; };
const onA = () => focusOn("s1", "p1", "t1"), onB = () => focusOn("s2", "p2", "t2"), onShell = () => focusOn("s3", "p9", "t9");
// The copy's clock (its port's now), moved on by hand: a read of the same agent is due again only
// after FAST_MS.
// The base is taken once: only clock.shift moves it, so a pause of the machine running the test moves nothing.
const clocked = (bar) => { const clock = { shift: 0 }, base = Date.now(); bar.port.now = () => base + clock.shift; return clock; };
const readNow = async (bar, h) => { bar.tick(h.cx); await h.settle(); };

// The Agent Section: (a) an agent never read draws the faces of the frame before, (b) one read before draws
// its faces inert until this visit's read answers, (e) a space with no Active session has none.
{
  twoAgents();
  onA();
  const { bar, h } = open();
  clocked(bar);
  await ringGit(h, (t) => t.after === 0);
  const agentNow = () => sectionOf(bar.render(h.cx), AGENT_IDS);
  const liveA = agentNow();
  assert.equal(liveA[0].text, "Opus 5.5 · high");
  assert.deepEqual(liveA.map((one) => [one.id, one.press, one.tip, one.dim]), AGENT_IDS.map((id) => [id, true, true, false]));

  onB();
  assert.deepEqual(agentNow().map((one) => [one.id, one.text, one.press, one.tip, one.dim]), liveA.map((one) => [one.id, one.text, false, false, false]), "never read: A's faces of the frame before, inert");
  await readNow(bar, h);
  const liveB = agentNow();
  assert.equal(liveB[0].text, "Opus 5.5 · low");
  assert.ok(liveB.every((one) => one.press && !one.dim));

  onA();
  assert.deepEqual(agentNow().map((one) => [one.id, one.text, one.press, one.tip, one.dim]), liveA.map((one) => [one.id, one.text, false, false, false]), "A as drawn last, inert");
  await readNow(bar, h);
  assert.ok(agentNow().every((one) => one.press), "pressable once this visit's read answered");

  // A space with no Active session: no Agent Section. Back on A before any read: inert again, the
  // read the visit before had doesn't count.
  onShell();
  assert.deepEqual(agentNow(), []);
  onA();
  assert.deepEqual(agentNow().map((one) => [one.text, one.press]), liveA.map((one) => [one.text, false]));
  await readNow(bar, h);
  assert.ok(agentNow().every((one) => one.press));

  // A read that started on the visit before answers on this one: it doesn't count.
  onB();
  agentNow();
  holdReads = true;
  heldReads.splice(0);
  bar.tick(h.cx);
  await flushAll();
  assert.ok(heldReads.length > 0, "B's read waits on its session file");
  onA();
  agentNow();
  onB();
  agentNow();
  holdReads = false;
  for (const go of heldReads.splice(0)) go();
  await h.settle();
  assert.deepEqual(agentNow().map((one) => [one.text, one.press]), liveB.map((one) => [one.text, false]), "the read of the visit before confirms nothing");
  await readNow(bar, h);
  assert.ok(agentNow().every((one) => one.press));
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// (i) A's record holds no response in its last RECORD_MAX bytes (a tool result larger than they
// are): its items show on the first read, and again when the focus comes back from B, as A is read
// afresh then. The record reads run in sh on real files.
{
  const acc = join(realpathSync(tempDir("status-bar-record-")), ".claude");
  mkdirSync(join(acc, "projects", "-work-app"), { recursive: true });
  const toolResult = `${JSON.stringify({ type: "user", message: { content: "x".repeat(700 * 1024) } })}\n`;
  writeFileSync(join(acc, "projects", "-work-app", "1111-2222.jsonl"), RECORDS["1111-2222"] + toolResult);
  writeFileSync(join(acc, "projects", "-work-app", "3333-4444.jsonl"), RECORDS["3333-4444"]);
  files = { [`${acc}/sessions/4242.json`]: sessionFile(4242, "1111-2222"), [`${acc}/sessions/4343.json`]: sessionFile(4343, "3333-4444") };
  const sh = (args) => new Promise((go) => execFile("/bin/sh", args, { maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => go({ code: error ? error.code ?? 1 : 0, stdout, stderr })));
  answer = async (_command, args) => {
    const script = args[1];
    if (script.startsWith("home=")) return { code: 0, stdout: `found\t${acc}\t${acc}\t${acc}/sessions\t${acc}/projects\n`, stderr: "" };
    if (script.startsWith("set -f") || script.startsWith("f=$1; known=")) return sh(args);
    if (script.startsWith("f=$1")) return { code: 0, stdout: `@@usage\n${LIMITS}\n`, stderr: "" };
    return { code: 0, stdout: BUNDLE, stderr: "" };
  };
  onA();
  const { bar, h } = open();
  clocked(bar);
  await ringGit(h, (t) => t.after === 0);
  const agentNow = () => sectionOf(bar.render(h.cx), AGENT_IDS);
  assert.deepEqual(agentNow().map((one) => [one.id, one.press]), AGENT_IDS.map((id) => [id, true]), "every item, read");
  assert.equal(agentNow()[0].text, "Opus 5.5 · high");
  onB();
  await readNow(bar, h);
  assert.equal(agentNow()[0].text, "Opus 5.5 · low");
  onA();
  await readNow(bar, h);
  assert.deepEqual(agentNow().map((one) => [one.id, one.press]), AGENT_IDS.map((id) => [id, true]), "every item again, read afresh");
  assert.equal(agentNow()[0].text, "Opus 5.5 · high");
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// (d) A press checks the session drawn against the one the bar follows now: the terminal runs
// another session since the frame (/clear), or the focus moved on, and the press opens nothing.
{
  twoAgents();
  onB();
  const { bar, h } = open();
  const clock = clocked(bar);
  await ringGit(h, (t) => t.after === 0);
  bar.bus = { id: "bar", wait: () => new Promise(() => {}) };
  overlays = [];
  const modelPress = () => find(bar.render(h.cx), "status-item-model")[0].calls.on_mouse_down[1];
  const stale = modelPress();
  files["/home/someone/.claude/sessions/4343.json"] = sessionFile(4343, "5555-6666");
  clock.shift += FAST_MS;
  await readNow(bar, h);
  stale(PRESS_AT, h.cx);
  assert.equal(overlays.length, 0, "drawn on the session before: opens nothing");
  bar.presses = popupPress();
  modelPress()(PRESS_AT, h.cx);
  assert.equal(overlays.length, 1);
  assert.ok(overlays[0].props.target.path.endsWith("5555-6666.jsonl"), "the session read now");
  // The same session goes on in another process (resumed under a new pid), read before the press:
  // the item was drawn on the process before, so the press opens nothing.
  bar.presses = popupPress();
  const resumed = modelPress();
  files["/home/someone/.claude/sessions/5151.json"] = sessionFile(5151, "5555-6666");
  ws = { ...ws, terminals: ws.terminals.map((one) => (one.address === "t2" ? { ...one, foreground: { pid: 5151 } } : one)) };
  clock.shift += FAST_MS;
  await readNow(bar, h);
  resumed(PRESS_AT, h.cx);
  assert.equal(overlays.length, 1, "drawn on the process before: opens nothing");

  bar.presses = popupPress();
  const before = modelPress();
  onA();
  before(PRESS_AT, h.cx);
  assert.equal(overlays.length, 1, "the focus moved on: opens nothing");
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// (g) The copies share what they keep: one copy draws what another read, and neither drops the
// other's targets. (h) A copy that starts draws the last System read from its first frame.
{
  twoAgents();
  onA();
  const one = open();
  clocked(one.bar);
  await ringGit(one.h, (t) => t.after === 0);
  const liveA = sectionOf(one.bar.render(one.h.cx), AGENT_IDS);
  onB();
  const two = open("en", { keep: true });
  assert.deepEqual(sectionOf(two.bar.render(two.h.cx), ["cpu", "memory", "pressure", "disk"]).map((s) => [s.id, s.text]), [["cpu", "29%"], ["memory", "41.4G"], ["pressure", "14.8G"], ["disk", "76%"]], "the System read before, on the first frame");
  clocked(two.bar);
  await ringGit(two.h, (t) => t.after === 0);
  const liveB = sectionOf(two.bar.render(two.h.cx), AGENT_IDS);
  // The first copy redraws on A, then moves to B: B's faces, which the other copy read.
  onA();
  one.bar.render(one.h.cx);
  onB();
  assert.deepEqual(sectionOf(one.bar.render(one.h.cx), AGENT_IDS).map((s) => [s.text, s.press]), liveB.map((s) => [s.text, false]));
  onA();
  assert.deepEqual(sectionOf(two.bar.render(two.h.cx), AGENT_IDS).map((s) => [s.text, s.press]), liveA.map((s) => [s.text, false]));
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// (c) The Git Section by the focused folder and its machine: the faces of the frame before in a
// folder never read, what showed before in one read, inert until this visit's read answers, a quick round
// trip included; none in a folder found to hold no repository. (d) A press after the focus moved
// opens nothing.
{
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
  const other = join(tmp, "repo-b");
  raw(tmp, ["clone", "-q", origin, other]);
  raw(other, ["checkout", "-q", "-b", "next"]);
  const plain = realpathSync(tempDir("status-bar-plain-"));
  let at = repo;
  const { bar, h } = open();
  bar.where = () => ({ folder: at, on: "m2", space: "s1" });
  // A folder moved to is read at once (the widget's wait is later.js's, tested there).
  bar.widget.stay = { moved() {}, hold: () => false, late: () => false };
  const gitNow = () => sectionOf(bar.render(h.cx), GIT_IDS);
  const branch = () => gitNow().filter((one) => one.id === "branch").map((one) => [one.text, one.press, one.tip, one.dim]);
  // git, then the pull request read render asks for once the branch is known.
  const readGit = async () => { await ringGit(h, (one) => one.after === 0); bar.render(h.cx); await ringGit(h, (one) => one.after === 0); };
  await readGit();
  assert.deepEqual(branch(), [["main", true, true, false]]);
  const liveMain = gitNow();

  at = other;
  assert.deepEqual(gitNow().map((one) => [one.id, one.text, one.press, one.tip, one.dim]), liveMain.map((one) => [one.id, one.text, false, false, false]), "never read: the faces of the frame before, inert");
  await readGit();
  assert.deepEqual(branch(), [["next", true, true, false]]);

  at = repo;
  assert.deepEqual(branch(), [["main", false, false, false]], "what showed before, inert");
  await readGit();
  assert.deepEqual(branch(), [["main", true, true, false]]);

  // Away and back before any timer rings: the widget never left, yet nothing is pressable before
  // a read of this visit answers.
  at = other;
  gitNow();
  at = repo;
  assert.deepEqual(branch(), [["main", false, false, false]]);
  await readGit();
  assert.deepEqual(branch(), [["main", true, true, false]]);

  at = plain;
  gitNow();
  await readGit();
  assert.deepEqual(gitNow(), []);
  at = repo;
  gitNow();
  await readGit();
  at = plain;
  assert.deepEqual(gitNow(), [], "no place in a folder known to hold no repository");
  await readGit();

  at = repo;
  gitNow();
  await readGit();
  const press = find(bar.render(h.cx), "status-item-branch")[0].calls.on_mouse_down[1];
  at = other;
  bar.bus = { id: "bar", wait: () => new Promise(() => {}) };
  overlays = [];
  press(PRESS_AT, h.cx);
  await Promise.resolve();
  assert.equal(overlays.length, 0, "the focus moved since the frame: opens nothing");
}


// ---- Swapping at once. On a move, each Section holds what it drew until every read this visit
// makes (the agent, git, then the pull request) answered, and then all of them change in the same
// frame; never a dash. Past SWAP_MS each changes as its read answers. A read not made (no agent
// there) is not waited for.
{
  twoAgents();
  const agentAnswer = answer;
  answer = (cmd, args) => (Array.isArray(args) && args.includes("--include") ? ghAnswer(cmd, args) : agentAnswer(cmd, args));
  const plainRepo = join(tmp, "repo-c");
  raw(tmp, ["clone", "-q", origin, plainRepo]);
  // s1: A in repo (no pull request read on GitHub), s2: B in the GitHub clone, s3: no agent.
  const FOLDERS = { s1: repo, s2: ghRepo, s3: plainRepo };
  const LEFT = [...AGENT_IDS, ...GIT_IDS];
  const shape = (faces) => faces.map((one) => [one.id, one.text, one.press, one.tip, one.dim]);
  const inert = (faces) => faces.map((one) => [one.id, one.text, false, false, false]);
  const after0 = (one) => one.after === 0;
  const start = () => {
    const { bar, h } = open();
    const clock = clocked(bar);
    bar.where = () => ({ folder: FOLDERS[ws.focused?.space] ?? null, on: "m2", space: ws.focused?.space ?? null });
    bar.widget.stay = { moved() {}, hold: () => false, late: () => false };
    const left = () => sectionOf(bar.render(h.cx), LEFT);
    // Every read on the focus now: the choices, the agent and git, then the pull request render asks for.
    const settleAll = async () => { await ringGit(h, after0); bar.render(h.cx); await ringGit(h, after0); };
    return { bar, h, clock, left, settleAll };
  };

  // A copy that starts: nothing on the left, no dash, until every read answered; then all at once.
  onA();
  const { bar, h, left, settleAll } = start();
  assert.deepEqual(left(), [], "the first frame draws nothing on the left");
  ring(h, "after", 0);
  await h.settle();
  assert.ok(bar.agentLive() && !bar.gitLive(), "the agent answered, git not yet");
  assert.deepEqual(left(), [], "the agent alone shows nothing");
  await ringGit(h, after0);
  assert.ok(bar.gitLive());
  assert.deepEqual(left(), [], "the pull request still to answer");
  await ringGit(h, after0);
  const liveA = left();
  assert.ok(["model", "branch"].every((id) => liveA.some((one) => one.id === id)) && liveA.every((one) => one.press && !one.dim), "every read in the same frame");

  // B never read: A's faces, inert, until B's agent, git and pull request all answered.
  onB();
  assert.deepEqual(shape(left()), inert(liveA), "A's faces of the frame before, inert");
  await readNow(bar, h);
  assert.ok(bar.agentLive());
  assert.deepEqual(shape(left()), inert(liveA), "B's agent alone changes nothing");
  await ringGit(h, after0);
  assert.ok(bar.gitLive());
  assert.deepEqual(shape(left()), inert(liveA), "B's pull request still to answer");
  await ringGit(h, after0);
  const liveB = left();
  assert.equal(liveB.find((one) => one.id === "model")?.text, "Opus 5.5 · low");
  assert.equal(liveB.find((one) => one.id === "pr")?.text, "#12");
  assert.ok(liveB.every((one) => one.press && !one.dim), "B's three in the same frame");

  // Back on A, kept: its faces from the first frame, inert until every read answered.
  onA();
  assert.deepEqual(shape(left()), inert(liveA), "A as kept");
  await readNow(bar, h);
  assert.deepEqual(shape(left()), inert(liveA), "A's agent alone changes nothing");
  await settleAll();
  assert.deepEqual(shape(left()), shape(liveA));
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}
{
  // Git still unanswered at SWAP_MS: one timer redraws then, the agent shows its read and the Git
  // Section A's faces, inert, until git answers.
  const { SWAP_MS } = await import("./view-status-bar.js");
  onA();
  const { bar, h, clock, left, settleAll } = (() => {
    const one = open();
    const clock = clocked(one.bar);
    one.bar.where = () => ({ folder: { s1: repo, s2: ghRepo }[ws.focused?.space] ?? null, on: "m2", space: ws.focused?.space ?? null });
    one.bar.widget.stay = { moved() {}, hold: () => false, late: () => false };
    return { ...one, clock, left: () => sectionOf(one.bar.render(one.h.cx), [...AGENT_IDS, ...GIT_IDS]),
      settleAll: async () => { await ringGit(one.h, (t) => t.after === 0); one.bar.render(one.h.cx); await ringGit(one.h, (t) => t.after === 0); } };
  })();
  await settleAll();
  const liveA = left();
  const gitA = liveA.filter((one) => GIT_IDS.includes(one.id));
  const repeating = h.timers.filter((one) => one.every).length;
  onB();
  left();
  await readNow(bar, h);
  assert.ok(left().every((one) => !one.press), "before SWAP_MS, all held");
  const swaps = h.timers.filter((one) => one.after > 0 && one.after <= SWAP_MS);
  assert.ok(swaps.length >= 1, "a one-shot timer for SWAP_MS");
  clock.shift += SWAP_MS;
  for (const one of swaps) one.fn(h.cx);
  const capped = left();
  const agentB = capped.filter((one) => AGENT_IDS.includes(one.id));
  assert.equal(agentB[0]?.text, "Opus 5.5 · low");
  assert.ok(agentB.every((one) => one.press), "the agent's read shows");
  assert.deepEqual(capped.filter((one) => GIT_IDS.includes(one.id)).map((one) => [one.id, one.text, one.press]), gitA.map((one) => [one.id, one.text, false]), "git: A's faces, inert");
  assert.equal(h.timers.filter((one) => one.every).length, repeating, "no repeating timer added");
  await settleAll();
  const all = left();
  assert.equal(all.find((one) => one.id === "pr")?.text, "#12");
  assert.ok(all.every((one) => one.press));
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}
{
  // No agent where the focus goes: only git (and its pull request read) is waited for.
  onA();
  const one = open();
  clocked(one.bar);
  one.bar.where = () => ({ folder: { s1: repo, s3: join(tmp, "repo-c") }[ws.focused?.space] ?? null, on: "m2", space: ws.focused?.space ?? null });
  one.bar.widget.stay = { moved() {}, hold: () => false, late: () => false };
  const left = () => sectionOf(one.bar.render(one.h.cx), [...AGENT_IDS, ...GIT_IDS]);
  const settleAll = async () => { await ringGit(one.h, (t) => t.after === 0); one.bar.render(one.h.cx); await ringGit(one.h, (t) => t.after === 0); };
  await settleAll();
  const liveA = left();
  onShell();
  assert.deepEqual(left().map((f) => [f.id, f.text, f.press]), liveA.map((f) => [f.id, f.text, false]), "A's faces, inert");
  await settleAll();
  const shell = left();
  assert.deepEqual(shell.filter((f) => AGENT_IDS.includes(f.id)), [], "no Agent Section");
  assert.ok(shell.some((f) => f.id === "branch") && shell.every((f) => f.press), "git's read, without an agent read");
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

{
  // The Git Section's folder: one visit is one move, read at once. A visit that soon follows another
  // waits until the focus has stayed, so a folder passed through is never read.
  const { DWELL, dwell } = await import("../logic/later.js");
  onA();
  const one = open();
  clocked(one.bar);
  let now = 0;
  one.bar.widget.stay = dwell({ now: () => now });
  one.bar.where = () => ({ folder: { s1: repo, s2: ghRepo, s3: join(tmp, "repo-c") }[ws.focused?.space] ?? null, on: "m2", space: ws.focused?.space ?? null });
  const visit = async (go) => { go(); one.bar.render(one.h.cx); await readGitAndPr(one.bar, one.h); };
  const root = () => one.bar.widget.repo?.root ?? null;
  await readGitAndPr(one.bar, one.h);
  assert.equal(root(), repo);
  now += DWELL;
  await visit(onB);
  assert.equal(root(), ghRepo, "one visit: read with no wait");
  now += DWELL;
  await visit(onA);
  await visit(onShell);
  now += DWELL - 1;
  await visit(onB);
  assert.equal(one.bar.gitLive(), false, "visits in a row wait");
  now += DWELL;
  await ringGit(one.h, (t) => t.after === DWELL);
  assert.deepEqual([one.bar.gitLive(), root()], [true, ghRepo]);
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

{
  // Past SWAP_MS with git answered and the pull request not yet: the Git Section shows its read,
  // and the pull request place holds only what is kept for this folder. One borrowed from the
  // folder before (the frame before) would sit beside another branch.
  const { SWAP_MS } = await import("./view-status-bar.js");
  onB();
  const one = open();
  const clock = clocked(one.bar);
  one.bar.where = () => ({ folder: { s1: repo, s2: ghRepo }[ws.focused?.space] ?? null, on: "m2", space: ws.focused?.space ?? null });
  one.bar.widget.stay = { moved() {}, hold: () => false, late: () => false };
  const left = () => sectionOf(one.bar.render(one.h.cx), [...AGENT_IDS, ...GIT_IDS]);
  const settleAll = async () => { await ringGit(one.h, (t) => t.after === 0); one.bar.render(one.h.cx); await ringGit(one.h, (t) => t.after === 0); };
  const pastSwap = () => { clock.shift += SWAP_MS; for (const t of one.h.timers.filter((t) => t.after > 0 && t.after <= SWAP_MS)) t.fn(one.h.cx); };
  const prOf = (faces) => faces.filter((f) => f.id === "pr").map((f) => [f.text, f.press]);
  await settleAll();
  assert.deepEqual(prOf(left()), [["#12", true]]);
  const branchB = left().find((f) => f.id === "branch")?.text;

  // A never read: git answers, then SWAP_MS passes before its pull request read does.
  onA();
  left();
  await readNow(one.bar, one.h);
  await ringGit(one.h, (t) => t.after === 0);
  assert.ok(one.bar.gitLive() && one.bar.prSeen !== one.bar.gitVisit.id, "git answered, the pull request not yet");
  pastSwap();
  const capped = left();
  assert.ok(capped.some((f) => f.id === "branch" && f.press), "A's branch, read on this visit");
  assert.deepEqual(prOf(capped), [], "no pull request of the folder before beside A's branch");
  await ringGit(one.h, (t) => t.after === 0);
  assert.equal(one.bar.prSeen, one.bar.gitVisit.id);
  assert.deepEqual(prOf(left()), [], "A's own pull request read: none on a folder not on GitHub");

  // Back on B, kept: its own pull request, inert, until its read answers.
  onB();
  left();
  await readNow(one.bar, one.h);
  await ringGit(one.h, (t) => t.after === 0);
  assert.ok(one.bar.gitLive() && one.bar.prSeen !== one.bar.gitVisit.id);
  pastSwap();
  const kept = left();
  assert.equal(kept.find((f) => f.id === "branch")?.text, branchB);
  assert.deepEqual(prOf(kept), [["#12", false]], "B's kept pull request, inert");
  await ringGit(one.h, (t) => t.after === 0);
  assert.deepEqual(prOf(left()), [["#12", true]]);
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// The agent's read shows as soon as it answers: a System read after it that hasn't answered holds
// nothing back. No folder here, so no git read is waited for either.
{
  twoAgents();
  const agentAnswer = answer;
  let holdSystem = false;
  const systemHeld = [];
  answer = async (cmd, args) => {
    const r = await agentAnswer(cmd, args);
    if (holdSystem && r.stdout === BUNDLE) await new Promise((go) => systemHeld.push(go));
    return r;
  };
  onA();
  const { bar, h } = open();
  const clock = clocked(bar);
  await ringGit(h, (t) => t.after === 0);
  const agentNow = () => sectionOf(bar.render(h.cx), AGENT_IDS);
  assert.equal(agentNow()[0]?.text, "Opus 5.5 · high");
  onB();
  agentNow();
  clock.shift += FAST_MS;
  holdSystem = true;
  bar.tick(h.cx);
  await flushAll();
  assert.equal(systemHeld.length, 1, "the System read waits");
  const now = agentNow();
  assert.deepEqual([now[0]?.text, now.every((one) => one.press)], ["Opus 5.5 · low", true], "B's read shows, the System read still out");
  holdSystem = false;
  for (const go of systemHeld.splice(0)) go();
  await h.settle();
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// A press that finds the terminal running another process while a read is out (its agent part
// answered, the System read not yet): nothing opens, and once that read ends the agent is read
// again at once, not FAST_MS later.
{
  twoAgents();
  const agentAnswer = answer;
  let holdSystem = false;
  const systemHeld = [];
  answer = async (cmd, args) => {
    const r = await agentAnswer(cmd, args);
    if (holdSystem && r.stdout === BUNDLE) await new Promise((go) => systemHeld.push(go));
    return r;
  };
  onB();
  const { bar, h } = open();
  const clock = clocked(bar);
  await ringGit(h, (t) => t.after === 0);
  const agentNow = () => sectionOf(bar.render(h.cx), AGENT_IDS);
  assert.equal(agentNow()[0]?.text, "Opus 5.5 · low");
  clock.shift += FAST_MS;
  holdSystem = true;
  bar.tick(h.cx);
  await flushAll();
  assert.equal(systemHeld.length, 1, "the System read waits");
  ws = { ...ws, terminals: ws.terminals.map((one) => (one.address === "t2" ? { ...one, foreground: { pid: 5151 } } : one)) };
  const model = find(bar.render(h.cx), "status-item-").find((n) => idOf(n) === "status-item-model");
  const before = overlays.length, mark = h.timers.length;
  bar.presses = popupPress();
  model.calls.on_mouse_down[1](PRESS_AT, h.cx);
  assert.equal(overlays.length, before, "no popup on the session read before");
  for (const one of h.timers.slice(mark)) if (one.after === 0) one.fn(h.cx);
  await flushAll();
  holdSystem = false;
  for (const go of systemHeld.splice(0)) go();
  await h.settle();
  await ringGit(h, (t) => t.after === 0);
  assert.equal(agentNow()[0], undefined, "read again once the read out ends: no session for that pid");
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// (h) A copy that starts takes the newest System read of any copy: a copy whose own System read is
// older reads its agent alone and leaves the newer one as it is.
{
  twoAgents();
  onA();
  const one = open();
  clocked(one.bar);
  await ringGit(one.h, (t) => t.after === 0);
  const older = latestKept().asked;
  const two = open("en", { keep: true });
  clocked(two.bar).shift += FAST_MS;
  await ringGit(two.h, (t) => t.after === 0);
  const newest = latestKept().asked;
  assert.ok(newest >= older + FAST_MS, "the second copy read the System Section later");
  onB();
  one.bar.render(one.h.cx);
  await readNow(one.bar, one.h);
  assert.equal(sectionOf(one.bar.render(one.h.cx), AGENT_IDS)[0]?.text, "Opus 5.5 · low", "the first copy read B");
  assert.equal(latestKept().asked, newest, "its older System read isn't shared again");
  ws = { focused: null, agents: [], spaces: [], terminals: [] };
}

// No folder, or a folder found to hold no repository any more: once the swap is due the Git Section
// is empty. Neither the repository before nor the pull request kept for the folder shows.
{
  answer = (cmd, args) => (Array.isArray(args) && args.includes("--include") ? ghAnswer(cmd, args) : Promise.resolve({ code: 0, stdout: BUNDLE, stderr: "" }));
  const gone = join(tmp, "gh-gone");
  raw(tmp, ["clone", "-q", origin, gone]);
  raw(gone, ["remote", "set-url", "origin", "https://github.com/octo-home/demo.git"]);
  let at = gone;
  const { bar, h } = open();
  clocked(bar);
  bar.where = () => ({ folder: at, on: "m2", space: "s1" });
  bar.widget.stay = { moved() {}, hold: () => false, late: () => false };
  const gitNow = () => sectionOf(bar.render(h.cx), GIT_IDS);
  const readGit = async () => { await ringGit(h, (one) => one.after === 0); bar.render(h.cx); await ringGit(h, (one) => one.after === 0); };
  await readGit();
  assert.deepEqual(gitNow().filter((f) => f.id === "pr").map((f) => [f.text, f.press]), [["#12", true]]);
  at = null;
  assert.deepEqual(gitNow(), [], "no folder: nothing of the repository the widget still holds");
  await readGit();
  assert.deepEqual(gitNow(), []);
  renameSync(join(gone, ".git"), join(gone, "was-git"));
  at = gone;
  gitNow();
  await readGit();
  assert.deepEqual(gitNow(), [], "no repository there now: no pull request kept for the folder");
  at = null;
  gitNow();
  at = gone;
  assert.deepEqual(gitNow(), [], "and none kept for the next visit");
}

// Back on a folder before the widget took the move up: the visit's read finds the folder's
// repository again, so one made inside the repository before in the meantime is the one shown and
// written to.
{
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
  const outer = join(tmp, "outer");
  raw(tmp, ["clone", "-q", origin, outer]);
  const inner = join(outer, "inner");
  mkdirSync(inner);
  let at = inner;
  const { bar, h } = open();
  bar.where = () => ({ folder: at, on: "m2", space: "s1" });
  bar.widget.stay = { moved() {}, hold: () => false, late: () => false };
  const branch = () => sectionOf(bar.render(h.cx), GIT_IDS).filter((f) => f.id === "branch").map((f) => [f.text, f.press]);
  const readGit = async () => { await ringGit(h, (one) => one.after === 0); bar.render(h.cx); await ringGit(h, (one) => one.after === 0); };
  await readGit();
  assert.deepEqual([branch(), bar.widget.writeRepo()?.root], [[["main", true]], outer]);
  at = repo;
  branch();
  at = inner;
  raw(inner, ["init", "-q", "-b", "inside"]);
  writeFileSync(join(inner, "b.txt"), "b\n");
  raw(inner, ["add", "-A"]);
  raw(inner, ["commit", "-q", "-m", "b"]);
  branch();
  // The widget's poll rings before the visit's own timer: its read finds the repository again too.
  // Until the pull request's read answers the bar holds what it drew there, inert.
  ring(h, "every", 10000);
  await h.settle();
  assert.deepEqual([branch(), bar.widget.writeRepo()?.root], [[["main", false]], inner]);
  await readGit();
  assert.deepEqual([branch(), bar.widget.writeRepo()?.root], [[["inside", true]], inner]);
}

// Back on a folder while a read of the visit before is stuck past STUCK and a poll starts another:
// neither may show or write to the repository held before the move. A repository made inside it
// meanwhile is the one shown and written to, whichever read answers last.
{
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
  const { readTurns, STUCK } = await import("../logic/read-turns.js");
  const outer = join(tmp, "outer-late");
  raw(tmp, ["clone", "-q", origin, outer]);
  const inner = join(outer, "inner");
  mkdirSync(inner);
  let at = inner;
  const { bar, h } = open();
  bar.where = () => ({ folder: at, on: "m2", space: "s1" });
  bar.widget.stay = { moved() {}, hold: () => false, late: () => false };
  const shift = { ms: 0 };
  bar.widget.reads = readTurns({ now: () => Date.now() + shift.ms });
  const readGit = async () => { await ringGit(h, (one) => one.after === 0); bar.render(h.cx); await ringGit(h, (one) => one.after === 0); };
  await readGit();
  assert.equal(bar.widget.writeRepo()?.root, outer);
  at = repo;
  bar.render(h.cx);
  at = inner;
  bar.render(h.cx);
  raw(inner, ["init", "-q", "-b", "inside"]);
  raw(inner, ["commit", "-q", "--allow-empty", "-m", "b"]);
  // Every git call waits from here until let go, in the order the scene picks.
  const held = [];
  gitGate = (args) => new Promise((go) => held.push({ args, go, done: false }));
  const release = async (list) => {
    await Promise.all(list.filter((one) => !one.done).map((one) => { one.done = true; const ran = runGit(...one.args); one.go(ran); return ran; }));
    await flushAll();
  };
  ring(h, "after", 0);
  await flushAll();
  assert.ok(held.length > 0, "the visit's read asked git");
  shift.ms = STUCK + 1;
  ring(h, "every", 10000);
  await flushAll();
  const second = held.length;
  // The first read answers first, then the poll's.
  await release(held.slice(0, 1));
  while (held.slice(second).some((one) => !one.done)) await release(held.slice(second));
  gitGate = null;
  while (held.some((one) => !one.done)) await release(held);
  await h.settle();
  bar.render(h.cx);
  assert.equal(bar.widget.writeRepo()?.root, inner, "the repository held before the move is not written to");
  assert.equal(bar.widget.repo?.root, inner);
}

// Back on a folder whose machine doesn't answer git: the Git Section says why, dim and with no
// press, rather than showing the folder as one without a repository.
{
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
  let at = repo;
  const { bar, h } = open();
  bar.where = () => ({ folder: at, on: "m2", space: "s1" });
  bar.widget.stay = { moved() {}, hold: () => false, late: () => false };
  const branch = () => sectionOf(bar.render(h.cx), GIT_IDS).filter((f) => f.id === "branch").map((f) => [f.dim, f.press]);
  const readGit = async () => { await ringGit(h, (one) => one.after === 0); bar.render(h.cx); await ringGit(h, (one) => one.after === 0); };
  await readGit();
  assert.deepEqual(branch(), [[false, true]]);
  at = tmp;
  branch();
  at = repo;
  branch();
  gitGate = async () => ({ code: 255, stdout: "", stderr: "ssh: connect to host m2 port 22: Connection refused" });
  await readGit();
  gitGate = null;
  assert.deepEqual(branch(), [[true, false]], "the failed read shows dim, with no press");
  assert.equal(bar.widget.writeRepo(), null);
}

// A repository found inside the one read before, whose branches can't be read: the failed read
// borrows no branch of the repository before.
{
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
  const outer = join(tmp, "outer-refs");
  raw(tmp, ["clone", "-q", origin, outer]);
  const inner = join(outer, "inner");
  mkdirSync(inner);
  let at = inner;
  const { bar, h } = open();
  bar.where = () => ({ folder: at, on: "m2", space: "s1" });
  bar.widget.stay = { moved() {}, hold: () => false, late: () => false };
  const branch = () => sectionOf(bar.render(h.cx), GIT_IDS).filter((f) => f.id === "branch").map((f) => [f.text, f.dim]);
  const readGit = async () => { await ringGit(h, (one) => one.after === 0); bar.render(h.cx); await ringGit(h, (one) => one.after === 0); };
  await readGit();
  assert.deepEqual(branch(), [["main", false]]);
  at = repo;
  branch();
  at = inner;
  raw(inner, ["init", "-q", "-b", "inside"]);
  raw(inner, ["commit", "-q", "--allow-empty", "-m", "b"]);
  writeFileSync(join(inner, ".git", "packed-refs"), "not a ref line\n");
  branch();
  await readGit();
  assert.equal(bar.widget.writeRepo()?.root, inner);
  assert.ok(!branch().some(([text]) => text === "main"), "no branch of the repository around it");
}

// Back on a folder whose branch changed meanwhile: the pull request kept for it was another
// branch's, so none shows beside the new branch until its own read answers.
{
  const { SWAP_MS } = await import("./view-status-bar.js");
  answer = ghAnswer;
  const moved = join(tmp, "gh-moved");
  raw(tmp, ["clone", "-q", origin, moved]);
  raw(moved, ["remote", "set-url", "origin", "https://github.com/octo-home/demo.git"]);
  let at = moved;
  const { bar, h } = open();
  const clock = clocked(bar);
  bar.where = () => ({ folder: at, on: "m2", space: "s1" });
  bar.widget.stay = { moved() {}, hold: () => false, late: () => false };
  const gitNow = () => sectionOf(bar.render(h.cx), GIT_IDS);
  const prOf = (faces) => faces.filter((f) => f.id === "pr").map((f) => [f.text, f.press]);
  const readGit = async () => { await ringGit(h, (one) => one.after === 0); bar.render(h.cx); await ringGit(h, (one) => one.after === 0); };
  await readGit();
  assert.deepEqual(prOf(gitNow()), [["#12", true]]);
  at = repo;
  gitNow();
  await readGit();
  raw(moved, ["checkout", "-q", "-b", "elsewhere"]);
  at = moved;
  gitNow();
  // git answers; the pull request read waits until let go.
  let release = null;
  answer = (cmd, args) => (cmd === "sh" ? new Promise((done) => { release = () => done({ code: 1, stdout: "", stderr: "held" }); }) : ghAnswer(cmd, args));
  const reading = readGit();
  for (let i = 0; i < 400 && !bar.gitLive(); i++) await new Promise((go) => setTimeout(go, 5));
  assert.ok(bar.gitLive(), "git answered");
  clock.shift += SWAP_MS;
  for (const t of h.timers.filter((t) => t.after > 0 && t.after <= SWAP_MS)) t.fn(h.cx);
  const faces = gitNow();
  assert.deepEqual(faces.filter((f) => f.id === "branch").map((f) => [f.text, f.press]), [["elsewhere", true]]);
  assert.deepEqual(prOf(faces), [], "no pull request of the branch before");
  let over = false;
  reading.then(() => { over = true; });
  for (let i = 0; i < 400 && !over; i++) { release?.(); await new Promise((go) => setTimeout(go, 5)); }
  assert.ok(over, "the held pull request read let go");
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
}

console.log("ok");
