// bun status-bar-scene.test.mjs: the Status bar copy (view-status-bar.js) draws the System Section from one read of
// recorded command output, reads only while the window shows and on macOS, keeps one timer,
// draws a failed read dim with its reason, and opens a popup from any item or button 2 px above
// the bar. Herdr's modules are stood in (as
// vcs-popup-keys.test.mjs does); every element records what was set on it.
import "../../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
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
let appSettings = {};
const overlays = [];
const COLORS = { chrome: "#111", muted: "#888", foreground: "#eee", accent: "#0af", border: "#333", ansi1: "#f00", ansi3: "#ff0", ansi4: "#00f", ansi5: "#f0f", ansi2: "#0f0", ansi6: "#0ff" };
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: (path) => element("svg", path), image: (path) => element("image", path), View: class {} },
  "gpui-base": { h_flex: () => element("h_flex"), v_flex: () => element("v_flex") },
  herdr: {
    exec: (...args) => { execs.push(args); return answer(...args); }, window: () => win, theme: () => COLORS, settings: () => appSettings,
    openOverlay: (spec) => { overlays.push(spec); },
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

const { default: StatusBar } = await import("./view-status-bar.js");
const { translator } = await import("../../../core/i18n/i18n.js");

// The host's context: tasks run when settle() waits for them; timers are kept, to ring by hand.
function host() {
  const h = { tasks: [], timers: [], notified: 0 };
  h.cx = new Proxy({}, {
    get: (_t, k) => {
      if (k === "spawn") return (fn) => {
        // refuse: the host refuses the next task, as past its limit of outstanding tasks.
        if (h.refuse) { h.refuse = false; throw new Error("too many host tasks"); }
        h.tasks.push(fn(h.cx));
        return ANY;
      };
      if (k === "notify") return () => { h.notified++; };
      if (k === "timer") return { every: (ms, fn) => { h.timers.push({ every: ms, fn }); return ANY; }, after: (ms, fn) => { h.timers.push({ after: ms, fn }); return ANY; } };
      return k === "then" ? undefined : ANY;
    },
  });
  h.settle = async () => { while (h.tasks.length) { const now = h.tasks; h.tasks = []; await Promise.all(now); } };
  return h;
}
function open(lang = "en") {
  const h = host();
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
  assert.equal(h.timers.filter((one) => "every" in one).length, 1, "one repeating timer");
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

// Where a popup opened from the bar ends: 2 px above the bar's top, at zoom 1 and 0.9, whichever
// item or button was pressed. Herdr hands the handler the pressed element's own box, so the
// stand-in lays the bar out as GPUI does it for these calls: h(n), size(n) and h_full() set a
// height, any other element is as tall as its tallest child (a text line is LINE times its
// size), and a row's items_center() puts each child in the middle of the row's height. The bar
// is a block BAR_HEIGHT px tall at the window's bottom.
{
  const LINE = 1.5;
  const sizeOf = (node, room, text) => {
    if (node.calls.h) return node.calls.h[0];
    if (node.calls.size) return node.calls.size[0];
    if (node.calls.h_full) return room;
    const size = node.calls.text_size?.[0] ?? text;
    let tall = 0;
    for (const c of node.children) tall = Math.max(tall, typeof c === "string" ? size * LINE : view(c) ? sizeOf(view(c), room, size) : 0);
    return tall;
  };
  // Every element under node with a left press, with its top and height in layout px.
  const pressable = (node, top, height, text, out = []) => {
    if (node.calls.on_mouse_down?.[0] === "left") out.push({ node, top, height });
    const size = node.calls.text_size?.[0] ?? text;
    for (const c of node.children) {
      const child = view(c);
      if (!child) continue;
      const tall = sizeOf(child, height, size);
      pressable(child, node.calls.items_center ? top + (height - tall) / 2 : top, tall, size, out);
    }
    return out;
  };
  const WINDOW_H = 1025;
  const { SYSTEM_POPUP } = await import("../logic/system-cells.js");
  const { SETTINGS_POPUP } = await import("../logic/status-settings-rows.js");
  const wrong = [];
  for (const zoom of [1, 0.9]) {
    appSettings = { zoom };
    const { bar, h } = open();
    ring(h, "after", 0);
    await h.settle();
    const drawn = view(bar.render(h.cx));
    const barTop = WINDOW_H - drawn.calls.h[0] * zoom;
    const presses = pressable(drawn, 0, drawn.calls.h[0], 12);
    assert.deepEqual(presses.map((p) => p.node.calls.id[0].split("~")[0]),
      ["status-item-cpu", "status-item-memory", "status-item-pressure", "status-item-disk", "status-settings"]);
    // The right press on the bar: the element pressed is the whole bar.
    presses.push({ node: drawn, top: 0, height: drawn.calls.h[0], right: true });
    for (const p of presses) {
      const before = overlays.length;
      const local = { x: 4, y: (p.height * zoom) / 2 };
      const e = { position: { x: 900, y: barTop + p.top * zoom + local.y }, local_position: local, bounds: { x: 896, y: barTop + p.top * zoom, width: 40 * zoom, height: p.height * zoom } };
      // A fresh copy for each press: a press while a popup is open only closes it.
      bar.presses = (await import("../logic/popup-press.js")).popupPress();
      bar.bus = { wait: () => new Promise(() => {}) };
      const handler = p.node.calls.on_mouse_down;
      if (p.right) assert.equal(handler[0], "right");
      handler[1](e, h.cx);
      assert.equal(overlays.length, before + 1, `${p.node.calls.id[0]} opens a popup`);
      const spec = overlays.at(-1);
      const size = p.node.calls.id[0].startsWith("status-item-") ? SYSTEM_POPUP : SETTINGS_POPUP;
      assert.equal(spec.height, size.height);
      const bottom = spec.at.y + spec.height * zoom;
      if (Math.abs(bottom - (barTop - 2)) > 0.5) wrong.push(`zoom ${zoom}, ${p.node.calls.id[0].split("~")[0]}: popup ends at ${bottom}, the bar's top is ${barTop}`);
    }
  }
  appSettings = {};
  assert.deepEqual(wrong, []);
}

console.log("ok");
