// bun system-popup-scene.test.mjs: pressing a System item of the Status bar (view-status-bar.js)
// opens the System popup (view-system-popup.js) right over it, and no other Section's item
// opens it; a press while it is open is the one that closes it. The popup draws a row per
// System item from the bar's read, follows the bar's next reads while open, and draws a failed
// read dim with its reason at full strength. Herdr's modules are stood in (as status-bar-scene.test.mjs does);
// every element records what was set on it.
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

// What SYSTEM_SCRIPT printed on a Mac (macOS 27.0, arm64, 48 GB), whole: CPU 29%.
const BUNDLE = "@@iostat\n      cpu    load average\n us sy id   1m   5m   15m\n 10  8 82  8.90 12.16 9.98\n 18 11 71  8.90 12.16 9.98\n\n@@exit 0\n@@vm_stat\nMach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free:                                    10809.\nPages active:                                 687882.\nPages inactive:                               686030.\nPages speculative:                              2615.\nPages throttled:                                   0.\nPages wired down:                             653117.\nPages purgeable:                               23294.\n\"Translation faults\":                   125945137440.\nPages copy-on-write:                     13772325110.\nPages zero filled:                       39545933213.\nPages reactivated:                        6928950908.\nPages purged:                              551205494.\nFile-backed pages:                            340811.\nAnonymous pages:                             1035716.\nPages stored in compressor:                  2038762.\nPages occupied by compressor:                1046548.\nDecompressions:                           5971216268.\nCompressions:                             6782057135.\nPageins:                                  3374752925.\nPageouts:                                    1782639.\nSwapins:                                    78888278.\nSwapouts:                                  100774592.\nPages tagged:                                 294971.\nPages tagged resident:                        256446.\nPages tagged compressed:                       38525.\nPages tag-storage:                             98304.\nPages tag-storage holding tags:                13922.\nPages tag-storage free:                           39.\nPages tag-storage non-tag pageable:            84229.\nPages tag-storage non-tag wired:                  20.\nBytes of compressed tags:                    6114880.\nTagged compressions:                        68417279.\nTagged decompressions:                      66155873.\n\n@@exit 0\n@@sysctl\n51539607552\n1\ntotal = 16384.00M  used = 15130.00M  free = 1254.00M  (encrypted)\n\n@@exit 0\n@@df\nFilesystem   1024-blocks      Used Available Capacity  iused      ifree %iused  Mounted on\n/dev/disk3s5   971298980 692499020 232749856    75% 21788799 2327498560    1%   /System/Volumes/Data\n\n@@exit 0";
// The same Mac a read later, its CPU at 64%.
const LATER = BUNDLE.replace(" 18 11 71 ", " 40 24 36 ");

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
      if (k === "child") return (c) => { node.children.push(c); return self; };
      if (k === "children") return (cs) => { node.children.push(...cs); return self; };
      return (...args) => { node.calls[k] = args; return self; };
    },
  });
  nodes.set(self, node);
  return self;
}
const view = (el) => nodes.get(el);
// Every element under el (an element or its record, el included) whose id starts with prefix.
function find(el, prefix, out = []) {
  const node = view(el) ?? (Array.isArray(el?.children) ? el : undefined);
  if (!node) return out;
  if (String(node.calls.id?.[0] ?? "").startsWith(prefix)) out.push(node);
  for (const c of node.children) find(c, prefix, out);
  return out;
}
const textOf = (node) => node.children.map((c) => (typeof c === "string" ? c : view(c) ? textOf(view(c)) : "")).join("");

// The clock every part reads (Date.now), moved by hand.
let clock = 1_000_000;
Date.now = () => clock;

let win = { platform: "macos", visible: true, active: true };
let answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
let overlays = [], closed = [];
// What Herdr's settings() answers: its zoom, when set.
let appSettings = {};
const COLORS = { chrome: "#111", muted: "#888", foreground: "#eee", accent: "#0af", border: "#333", popover: "#222", hover: "#444", ansi1: "#f00", ansi3: "#ff0", ansi4: "#00f", ansi5: "#f0f", ansi2: "#0f0" };
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: (path) => element("svg", path), image: (path) => element("image", path), View: class {} },
  "gpui-base": { h_flex: () => element("h_flex"), v_flex: () => element("v_flex") },
  herdr: {
    exec: (...args) => answer(...args), window: () => win, theme: () => COLORS, settings: () => appSettings,
    // No space or focus: the bar's Git Section follows no folder and reads no git.
    spaces: () => [], focused: () => null, panes: () => [], machines: () => [], layout: () => null,
    shared: () => null, setShared: () => {}, localStorage: { getItem: () => null, setItem: () => {} },
    openOverlay: (spec) => { overlays.push(spec); return `overlay-${overlays.length}`; }, closeOverlay: (id) => { closed.push(id); },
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

const { default: StatusBar, statusBarElement, forgetStatusMemory } = await import("../panels/view-status-bar.js");
const { default: SystemPopup, systemPopupElement } = await import("./view-system-popup.js");
const { systemRows, systemPopupSize } = await import("../logic/system-rows.js");
const { SERIES } = await import("../../../core/app/status-read.js");
const { translator } = await import("../../../core/i18n/i18n.js");

// The bus between copies, as bus.js gives each: wait(key) settles once answer(key) comes.
function busStandIn() {
  const waits = new Map();
  return { id: "bus", wait: (key) => new Promise((done) => waits.set(key, done)), answer: (key, value) => { waits.get(key)?.(value); waits.delete(key); } };
}
const bus = busStandIn();
function host() {
  const h = { tasks: [], timers: [], notified: 0 };
  h.cx = new Proxy({}, {
    get: (_t, k) => {
      if (k === "spawn") return (fn) => { h.tasks.push(fn(h.cx)); return ANY; };
      if (k === "notify") return () => { h.notified++; };
      if (k === "timer") return { every: (ms, fn) => { h.timers.push({ every: ms, fn }); return ANY; }, after: (ms, fn) => { h.timers.push({ after: ms, fn }); return ANY; } };
      if (k === "stop_propagation") return () => {};
      return k === "then" ? undefined : ANY;
    },
  });
  h.settle = async () => { while (h.tasks.length) { const now = h.tasks; h.tasks = []; await Promise.all(now); } };
  h.ring = async () => { for (const one of h.timers) if (one.every) one.fn(h.cx); await h.settle(); };
  return h;
}
function openBar(lang = "en") {
  forgetStatusMemory();
  const h = host();
  const bar = new StatusBar();
  Object.assign(bar, { t: translator(lang), lang, bus });
  bar.init({ view: "status-bar" }, h.cx);
  // The bar's first read starts from a timer, as Herdr rings it right after init.
  for (const one of h.timers) if (one.after === 0) one.fn(h.cx);
  return { bar, h };
}
// The popup copy Herdr makes for an overlay openOverlay asked for.
function openPopup(spec, lang = "en") {
  const h = host();
  const popup = new SystemPopup();
  Object.assign(popup, { t: translator(lang), lang, bus });
  popup.init({ ...spec.props, overlay: "overlay-1" }, h.cx);
  return { popup, h };
}
// A press 20 px into an item 60 px wide whose top left is at (1400, 874).
const PRESS = { position: { x: 1420, y: 880 }, local_position: { x: 20, y: 6 }, bounds: { width: 60, height: 26 } };
const press = (node, h) => node.calls.on_mouse_down[1](PRESS, h.cx);
const rows = (popup, h) => find(popup.render(h.cx), "system-row-");

// A System item, pressed: one popup, 620×330, its right edge on the item's and its bottom 2 px
// above it, with the bar's read handed over. Pressed again while it is open: that press closes
// it (Herdr's), and opens nothing. Once it has closed, a press opens it again.
{
  const { bar, h } = openBar();
  await h.settle();
  const items = find(bar.render(h.cx), "status-item-");
  assert.equal(items.length, 4);
  overlays = [];
  press(items[2], h);
  assert.equal(overlays.length, 1);
  const spec = overlays[0];
  assert.deepEqual([spec.kind, spec.width, spec.height, spec.at, spec.props.view], ["popup", 620, 330, { x: 1460 - 620, y: 874 - 330 - 2 }, "system-popup"]);
  press(items[0], h);
  assert.equal(overlays.length, 1, "the press that closes the popup opens nothing");
  const { popup } = openPopup(spec);
  popup.close();
  await h.settle();
  clock += 1000;
  press(items[3], h);
  assert.equal(overlays.length, 2);
}

// At Herdr's zoom 0.9 the popup is drawn 558×297 window px from a spot in window px: it still
// ends at the item's right edge, 2 px above it. The card is as tall as the popup it opened, so
// its bottom is that 2 px above the bar (a popup overlay is as tall as what its mod draws).
{
  const { bar, h } = openBar();
  await h.settle();
  clock += 1000;
  appSettings = { zoom: 0.9 };
  overlays = [];
  press(find(bar.render(h.cx), "status-item-")[0], h);
  appSettings = {};
  const spec = overlays[0];
  assert.deepEqual([spec.width, spec.height, spec.at], [620, 330, { x: 1460 - 558, y: 874 - 297 - 2 }]);
  const { popup, h: ph } = openPopup(spec);
  assert.deepEqual(view(popup.render(ph.cx)).calls.h, [spec.height]);
  popup.close();
  await h.settle();
}

// A press on a System item opens the System popup, one on an Agent item the Agent popup; a Git
// item has no press.
{
  const face = { id: "model", icon: "robot.svg", text: "Opus", cells: null, tone: null, dim: false, tip: "Model" };
  const opened = [];
  const sections = [{ section: "agent", face }, { section: "git", face: { ...face, id: "branch" } }, { section: "system", face: { ...face, id: "cpu" } }];
  const drawn = statusBarElement(COLORS, sections, "Mono", { system: () => opened.push("system"), agent: () => opened.push("agent") });
  const [agent, git, system] = find(drawn, "status-item-");
  assert.equal(git.calls.on_mouse_down, undefined);
  const h = host();
  system.calls.on_mouse_down[1](PRESS, h.cx);
  agent.calls.on_mouse_down[1](PRESS, h.cx);
  assert.deepEqual(opened, ["system", "agent"]);
}

// The popup: a header naming the Mac and its memory, a row per System item with its value large
// and one bar: under the value it measures, the swap's and the disk's under the line beside it.
// The CPU and memory rows chart their history, the newest reading alone at full strength. While
// open it follows the bar's reads: the bar reads again after its period, and the popup's next
// tick draws the new value.
{
  overlays = [];
  const { bar, h } = openBar();
  await h.settle();
  press(find(bar.render(h.cx), "status-item-")[0], h);
  const { popup, h: ph } = openPopup(overlays[0]);
  const drawn = popup.render(ph.cx);
  assert.equal(textOf(find(drawn, "system-popup-head")[0]), "This Mac48 GB");
  const shown = rows(popup, ph);
  assert.deepEqual(shown.map((n) => n.calls.id[0]), ["system-row-cpu", "system-row-memory", "system-row-pressure", "system-row-disk"]);
  assert.deepEqual(shown.map((n) => textOf(find(n, "system-big")[0])), ["29%", "41.4 GB", "normal", "76%"]);
  assert.deepEqual(shown.map((n) => find(n, "system-rest").map(textOf)), [[], ["/ 48 GB"], [], []]);
  assert.equal(textOf(find(shown[3], "system-line")[0]), "704 GB used222 GB free");
  assert.deepEqual(shown.map((n) => find(find(n, "system-reading")[0], "system-bar").length), [1, 1, 0, 0]);
  assert.deepEqual(shown.map((n) => find(n, "system-line").flatMap((line) => find(line, "system-bar")).length), [0, 0, 1, 1]);
  assert.deepEqual(shown.map((n) => find(n, "system-bar").length), [1, 1, 1, 1]);
  assert.deepEqual(shown.map((n) => find(n, "system-chart").length), [1, 1, 0, 0]);
  for (const n of shown) {
    assert.equal(find(n, "system-note").length, 0);
    for (const part of [...find(n, "system-reading"), ...find(n, "system-line"), ...find(n, "system-chart")]) assert.equal("opacity" in part.calls, false);
  }
  answer = async () => ({ code: 0, stdout: LATER, stderr: "" });
  clock += 5000;
  await h.ring();
  await ph.ring();
  assert.equal(textOf(find(rows(popup, ph)[0], "system-big")[0]), "64%");
  assert.deepEqual(find(rows(popup, ph)[0], "system-col-").map((col) => "opacity" in view(col.children[0]).calls), [true, false]);
  popup.close();
  answer = async () => ({ code: 0, stdout: BUNDLE, stderr: "" });
}

// Items turned on elsewhere while the popup is open: it keeps its height, and the rows that no
// longer fit are reached by scrolling.
{
  const item = (id, value) => ({ id, section: "system", state: "shown", value });
  const model = systemRows([item("cpu", { used: 0.3 }), item("disk", { used: 0.5, free: 1, total: 2 })], {}, translator("en"));
  const drawn = view(systemPopupElement(COLORS, model, "Mono", translator("en"), systemPopupSize(["disk"]).height));
  assert.deepEqual(drawn.calls.h, [systemPopupSize(["disk"]).height]);
  assert.equal(find(drawn, "system-row-").length, 2);
  for (const row of find(drawn, "system-row-")) assert.deepEqual(row.calls.flex_none, []);
  assert.deepEqual(find(drawn, "system-popup-rows")[0].calls.overflow_y_scroll, []);
}

// The pointer on a bar: that bar at full strength on the hover color, and read out in the header
// with no wait. Its age goes on by the ticks. The pointer moving within the bar draws nothing more,
// a leave told after another chart's bar was entered leaves that one lit, and a leave of the bars
// clears the header.
{
  overlays = [];
  const { bar, h } = openBar();
  await h.settle();
  clock += 5000;
  await h.ring();
  press(find(bar.render(h.cx), "status-item-")[0], h);
  const { popup, h: ph } = openPopup(overlays[0]);
  const read = () => find(popup.render(ph.cx), "system-popup-read").map(textOf);
  const hover = (id, over) => find(popup.render(ph.cx), id)[0].calls.on_hover[0](over, ph.cx);
  const lit = () => find(popup.render(ph.cx), "system-col-").filter((col) => col.calls.bg).map((col) => [col.calls.id[0], col.calls.bg[0], "opacity" in view(col.children[0]).calls]);
  assert.deepEqual([read(), lit()], [[], []]);
  hover("system-col-cpu-1", true);
  assert.equal(ph.notified, 1);
  assert.deepEqual([read(), lit()], [["CPU 29% · 5 seconds ago"], [["system-col-cpu-1", COLORS.hover, false]]]);
  hover("system-col-cpu-1", false);
  hover("system-col-cpu-1", true);
  assert.equal(ph.notified, 1, "the same bar");
  clock += 1000;
  await ph.ring();
  assert.equal(ph.notified, 2, "its age");
  assert.deepEqual(read(), ["CPU 29% · 6 seconds ago"]);
  hover("system-col-memory-0", true);
  hover("system-cols-cpu", false);
  assert.deepEqual(read(), ["Memory 86% · 1 second ago"]);
  hover("system-cols-memory", false);
  assert.deepEqual([read(), lit()], [[], []]);
  popup.close();
}

// While open the popup draws again only when what it shows changes: a new read, a value turning
// stale, the age it shows. Not while the window is hidden.
{
  overlays = [];
  const { bar, h } = openBar();
  await h.settle();
  clock += 1000;
  press(find(bar.render(h.cx), "status-item-")[0], h);
  const { popup, h: ph } = openPopup(overlays[0]);
  // As Herdr draws a copy after init and again after each notify.
  popup.render(ph.cx);
  const look = async () => { const before = ph.notified; await ph.ring(); if (ph.notified > before) popup.render(ph.cx); };
  await look();
  await look();
  assert.equal(ph.notified, 0, "nothing new");
  clock += 5000;
  await h.ring();
  await look();
  assert.equal(ph.notified, 1, "a new read");
  await look();
  assert.equal(ph.notified, 1);
  win = { ...win, visible: false };
  clock += 70000;
  await h.ring();
  await look();
  assert.equal(ph.notified, 1, "nothing drawn while hidden");
  win = { ...win, visible: true };
  await look();
  assert.equal(ph.notified, 2, "turned stale");
  // The age shows in whole minutes from a minute: a second more says the same.
  clock += 1000;
  await look();
  assert.equal(ph.notified, 2, "the same age");
  clock += 60000;
  await look();
  assert.equal(ph.notified, 3, "its age");
  popup.close();
}

// The chart of a full history is as wide as the row's right side, from its first bar to the row's
// end, and a note under it takes its room from the chart, so the row's other parts don't move. The
// note says a failure in the warning color and an age muted, at full strength while the rest is dim.
{
  const history = Array.from({ length: SERIES }, (_, i) => ({ share: i / SERIES, at: i }));
  const item = (state, rest) => ({ id: "cpu", section: "system", state, ...rest });
  const drawn = (one) => {
    const model = systemRows([one], { cpu: history }, translator("en"));
    return view(systemPopupElement(COLORS, model, "Mono", translator("en"), systemPopupSize(["cpu"]).height));
  };
  const value = { used: 0.3 };
  const fresh = drawn(item("shown", { value }));
  assert.deepEqual([fresh.calls.w_full, fresh.calls.h], [[], [36 + 82]]);
  const [box] = find(fresh, "system-popup-rows"), [row] = find(fresh, "system-row-"), [reading] = find(row, "system-reading"), [chart] = find(row, "system-chart");
  const right = systemPopupSize([]).width - 2 * box.calls.px[0] - reading.calls.w[0] - row.calls.gap[0];
  const [cols] = find(chart, "system-cols-");
  assert.equal(SERIES * view(cols.children[0]).calls.w[0] + (SERIES - 1) * cols.calls.gap[0], right);
  const reason = "Couldn't read what iostat printed";
  for (const [one, words, color] of [
    [item("failed", { msg: { key: "status.unreadable", args: { command: "iostat" } }, last: value }), reason, COLORS.ansi3],
    [item("stale", { value, age: 70000 }), "Read 1 minute ago", COLORS.muted],
  ]) {
    const [dimmed] = find(drawn(one), "system-row-");
    const [note] = find(dimmed, "system-note"), [short] = find(dimmed, "system-chart");
    assert.deepEqual([textOf(note), note.calls.text_color, note.calls.tooltip], [words, [color], [words]]);
    assert.deepEqual([dimmed, note].map((part) => "opacity" in part.calls), [false, false]);
    assert.deepEqual([find(dimmed, "system-reading")[0], short].map((part) => part.calls.opacity), [[0.5], [0.5]]);
    assert.equal(short.calls.h[0] + view(dimmed.children[1]).calls.gap[0] + note.calls.h[0], chart.calls.h[0]);
  }
}

// A read that failed with nothing read before: each row a dash with no bar, line or chart, the
// reason in their place, in the copy's language.
{
  answer = async () => { throw new Error("cannot run /bin/sh"); };
  overlays = [];
  const { bar, h } = openBar("ko");
  await h.settle();
  clock += 1000;
  press(find(bar.render(h.cx), "status-item-")[0], h);
  const { popup, h: ph } = openPopup(overlays[0], "ko");
  const shown = rows(popup, ph);
  assert.equal(shown.length, 4);
  for (const n of shown) {
    assert.deepEqual(find(n, "system-reading")[0].calls.opacity, [0.5]);
    assert.equal(textOf(find(n, "system-big")[0]), "—");
    for (const part of ["system-bar", "system-line", "system-chart"]) assert.equal(find(n, part).length, 0);
    assert.equal(textOf(find(n, "system-note")[0]), "시스템 명령을 실행할 수 없습니다: cannot run /bin/sh");
  }
  popup.close();
}

console.log("ok");
