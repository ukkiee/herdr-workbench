// bun status-settings-scene.test.mjs: the Status bar's settings button and a right press on the
// bar open the Settings popup (view-status-settings.js) right over the bar, and the press that
// closes it opens nothing. A row turned off leaves the bar at once and is saved app-wide, where a
// copy of the bar in another layout reads it too, as does the System popup. A settings file that
// is missing, broken or unreadable is told apart. Herdr's modules are stood in (as
// system-popup-scene.test.mjs does); the settings file lives in a map.
import "../../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tempDir } from "../../../../../tools/temp-dir.mjs";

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
const idOf = (node) => String(node.calls.id[0]).split("~")[0];

// The clock every part reads (Date.now), moved by hand.
let clock = 1_000_000;
Date.now = () => clock;

// The app home and the files in it, by path. readFails: the next reads throw.
const HOME = tempDir("status-settings-");
const SETTINGS = join(HOME, "workbench/settings.json");
const files = new Map();
let readFails = false;
const shared = new Map();
let overlays = [];
// What Herdr's settings() answers: its zoom, when set.
let appSettings = {};
const COLORS = { chrome: "#111", muted: "#888", foreground: "#eee", accent: "#0af", border: "#333", popover: "#222", ansi3: "#ff0", ansi6: "#0ff" };
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: (path) => element("svg", path), image: (path) => element("image", path), View: class {} },
  "gpui-base": { h_flex: () => element("h_flex"), v_flex: () => element("v_flex") },
  herdr: {
    exec: async () => ({ code: 0, stdout: BUNDLE, stderr: "" }),
    window: () => ({ platform: "macos", visible: true, active: true }), theme: () => COLORS, settings: () => appSettings,
    appHome: () => HOME,
    readTextFile: async (path) => { if (readFails) throw new Error("EACCES: permission denied"); return files.get(path) ?? null; },
    writeTextFile: async (path, text, expected) => {
      if ((files.get(path) ?? null) !== expected) throw new Error("the file changed");
      files.set(path, text);
      return null;
    },
    shared: (key) => shared.get(key) ?? null, setShared: (key, value) => { shared.set(key, value); },
    localStorage: { getItem: () => null, setItem: () => {} },
    openOverlay: (spec) => { overlays.push(spec); return `overlay-${overlays.length}`; }, closeOverlay: () => {},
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

const { default: StatusBar } = await import("../panels/view-status-bar.js");
const { default: StatusSettings } = await import("./view-status-settings.js");
const { default: SystemPopup } = await import("./view-system-popup.js");
const { translator } = await import("../../../core/i18n/i18n.js");

// The bus between copies, as bus.js gives each: wait(key) settles once answer(key) comes.
function busStandIn() {
  const waits = new Map();
  return { id: "bus", wait: (key) => new Promise((done) => waits.set(key, done)), answer: (key, value) => { waits.get(key)?.(value); waits.delete(key); } };
}
const bus = busStandIn();
function host() {
  const h = { tasks: [], timers: [] };
  h.cx = new Proxy({}, {
    get: (_t, k) => {
      if (k === "spawn") return (fn) => { h.tasks.push(fn(h.cx)); return ANY; };
      if (k === "notify") return () => {};
      if (k === "timer") return { every: (ms, fn) => { h.timers.push({ every: ms, fn }); return ANY; }, after: (ms, fn) => { h.timers.push({ after: ms, fn }); return ANY; } };
      if (k === "stop_propagation") return () => {};
      return k === "then" ? undefined : ANY;
    },
  });
  h.settle = async () => { while (h.tasks.length) { const now = h.tasks; h.tasks = []; await Promise.all(now); } };
  // Rings the timers set to fire right away, as Herdr does after init.
  h.start = async () => { for (const one of h.timers) if (one.after === 0) one.fn(h.cx); await h.settle(); };
  return h;
}
// A copy of the bar as a layout's block starts it: init, then its first timer.
async function openBar(lang = "en") {
  const h = host();
  const bar = new StatusBar();
  Object.assign(bar, { t: translator(lang), lang, bus });
  bar.init({ view: "status-bar" }, h.cx);
  await h.start();
  return { bar, h };
}
// The popup copy Herdr makes for an overlay openOverlay asked for.
async function openPopup(View, spec, lang = "en") {
  const h = host();
  const popup = new View();
  Object.assign(popup, { t: translator(lang), lang, bus });
  popup.init({ ...spec.props, overlay: "overlay-1" }, h.cx);
  await h.start();
  return { popup, h };
}
// A press 4 px into the settings button, 12 px wide, whose top left is at (1888, 874).
const PRESS = { position: { x: 1892, y: 880 }, local_position: { x: 4, y: 6 }, bounds: { width: 12, height: 26 } };
const press = (node, button, h) => {
  const [which, handler] = node.calls.on_mouse_down;
  assert.equal(which, button);
  handler(PRESS, h.cx);
};
const shownItems = (bar, h) => find(bar.render(h.cx), "status-item-").map(idOf);
const settingsButton = (bar, h) => find(bar.render(h.cx), "status-settings").filter((n) => idOf(n) === "status-settings")[0];
const rows = (popup, h) => find(popup.render(h.cx), "status-settings-row-");
const notes = (popup, h) => find(popup.render(h.cx), "status-settings-note-").map(textOf);
const ALL = ["status-item-cpu", "status-item-memory", "status-item-pressure", "status-item-disk"];
// What a broadcast put on the bus: the types of the events the shared value holds.
const posted = () => [...shared.values()].flatMap((v) => (Array.isArray(v?.events) ? v.events.map((e) => e.type) : []));

// No settings file: every item shows. The settings button, pressed: one popup, 620×430, its right
// edge on the button's and its bottom 2 px above it. Pressed again while it is open: that press
// closes it (Herdr's) and opens nothing. Once it has closed, a right press on the bar opens it.
{
  const { bar, h } = await openBar();
  assert.deepEqual(shownItems(bar, h), ALL);
  overlays = [];
  press(settingsButton(bar, h), "left", h);
  assert.equal(overlays.length, 1);
  const spec = overlays[0];
  assert.deepEqual([spec.kind, spec.width, spec.height, spec.at, spec.props.view], ["popup", 620, 430, { x: 1900 - 620, y: 874 - 430 - 2 }, "status-settings"]);
  press(settingsButton(bar, h), "left", h);
  assert.equal(overlays.length, 1, "the press that closes the popup opens nothing");
  const { popup } = await openPopup(StatusSettings, spec);
  popup.close();
  await h.settle();
  clock += 1000;
  press(view(bar.render(h.cx)), "right", h);
  assert.equal(overlays.length, 2);
  assert.equal(overlays[1].props.view, "status-settings");
  // The popup: every item the bar can draw, all on, under its Section; no note.
  const { popup: p2, h: ph } = await openPopup(StatusSettings, overlays[1]);
  assert.deepEqual(rows(p2, ph).map(idOf), ["status-settings-row-cpu", "status-settings-row-memory", "status-settings-row-pressure", "status-settings-row-disk"]);
  assert.equal(textOf(find(p2.render(ph.cx), "status-settings-count")[0]), "4 of 4 shown");
  assert.deepEqual(find(p2.render(ph.cx), "status-settings-section-").map(idOf), ["status-settings-section-system"]);
  assert.deepEqual(notes(p2, ph), []);
  p2.close();
  await h.settle();
}

// A right press on the bar's empty middle: the bar is the element pressed, so the popup's right
// edge goes at the press, 2 px above the bar; at Herdr's zoom 0.9 too, the popup drawn 558×387
// window px.
{
  const { bar, h } = await openBar();
  const middle = { position: { x: 900, y: 880 }, local_position: { x: 900, y: 6 }, bounds: { width: 1900, height: 26 } };
  for (const [zoom, w, hgt] of [[1, 620, 430], [0.9, 558, 387]]) {
    clock += 1000;
    appSettings = { zoom };
    overlays = [];
    view(bar.render(h.cx)).calls.on_mouse_down[1](middle, h.cx);
    appSettings = {};
    assert.equal(overlays.length, 1);
    assert.deepEqual([overlays[0].width, overlays[0].height, overlays[0].at], [620, 430, { x: 900 - w, y: 874 - hgt - 2 }]);
    const { popup } = await openPopup(StatusSettings, overlays[0]);
    popup.close();
    await h.settle();
  }
}

// A row turned off: gone from the bar at once, saved in the app's settings file, the other copies
// told. A copy of the bar in another layout and the System popup go by the same choice; a choice
// written to the file by hand reaches every copy the next time they read it.
{
  const { bar, h } = await openBar();
  clock += 1000;
  overlays = [];
  press(settingsButton(bar, h), "left", h);
  const { popup, h: ph } = await openPopup(StatusSettings, overlays[0]);
  const cpu = rows(popup, ph).find((n) => idOf(n) === "status-settings-row-cpu");
  cpu.calls.on_mouse_down[1](PRESS, ph.cx);
  assert.deepEqual(shownItems(bar, h), ALL.slice(1), "gone at once");
  await ph.settle();
  assert.deepEqual(JSON.parse(files.get(SETTINGS)), { statusItems: { cpu: false } });
  assert.ok(posted().includes("status-choices"));
  assert.equal(textOf(find(popup.render(ph.cx), "status-settings-count")[0]), "3 of 4 shown");
  popup.close();
  await h.settle();
  bar.event({ type: "status-choices" }, h.cx);
  await h.settle();
  assert.deepEqual(shownItems(bar, h), ALL.slice(1));
  const other = await openBar();
  assert.deepEqual(shownItems(other.bar, other.h), ALL.slice(1));
  clock += 1000;
  overlays = [];
  press(find(other.bar.render(other.h.cx), "status-item-")[0], "left", other.h);
  const { popup: sys, h: sh } = await openPopup(SystemPopup, overlays[0]);
  assert.deepEqual(find(sys.render(sh.cx), "system-cell-").map(idOf), ["system-cell-memory", "system-cell-pressure", "system-cell-disk"]);
  sys.close();
  await other.h.settle();
  files.set(SETTINGS, JSON.stringify({ statusItems: { disk: false } }));
  bar.event({ type: "status-choices" }, h.cx);
  await h.settle();
  assert.deepEqual(shownItems(bar, h), ALL.slice(0, 3), "told, a copy reads the file again");
  const third = await openBar();
  assert.deepEqual(shownItems(third.bar, third.h), ALL.slice(0, 3));
}

// A settings file that isn't one JSON object: every item at its default, the reason in the popup.
// A choice can't be saved over it: the bar goes back to what the file holds, and the popup says why.
{
  files.set(SETTINGS, "{ oops");
  const { bar, h } = await openBar("ko");
  assert.deepEqual(shownItems(bar, h), ALL);
  clock += 1000;
  overlays = [];
  press(settingsButton(bar, h), "left", h);
  const { popup, h: ph } = await openPopup(StatusSettings, overlays[0], "ko");
  assert.deepEqual(notes(popup, ph), [`${SETTINGS} 파일이 JSON 객체 하나가 아니어서 모든 항목을 기본값대로 보입니다. 고치거나 지워야 고른 것을 다시 저장합니다.`]);
  rows(popup, ph).find((n) => idOf(n) === "status-settings-row-memory").calls.on_mouse_down[1](PRESS, ph.cx);
  await ph.settle();
  assert.equal(files.get(SETTINGS), "{ oops", "left as it is");
  assert.deepEqual(shownItems(bar, h), ALL);
  const said = notes(popup, ph);
  assert.equal(said.length, 2);
  assert.ok(said[1].startsWith("고른 것을 저장하지 못했습니다: "), said[1]);
  popup.close();
  await h.settle();
}

// Choices saved for items the bar doesn't draw stay in the file: the popup leaves them out and
// a choice made in it keeps them.
{
  files.set(SETTINGS, JSON.stringify({ theme: "x", statusItems: { model: false, pr: true, disk: false } }));
  const { bar, h } = await openBar();
  clock += 1000;
  overlays = [];
  press(settingsButton(bar, h), "left", h);
  const { popup, h: ph } = await openPopup(StatusSettings, overlays[0]);
  assert.equal(textOf(find(popup.render(ph.cx), "status-settings-count")[0]), "3 of 4 shown");
  rows(popup, ph).find((n) => idOf(n) === "status-settings-row-cpu").calls.on_mouse_down[1](PRESS, ph.cx);
  await ph.settle();
  assert.deepEqual(JSON.parse(files.get(SETTINGS)), { theme: "x", statusItems: { model: false, pr: true, disk: false, cpu: false } });
  popup.close();
  await h.settle();
}

// A read that fails keeps the choices read before; it isn't taken for a broken file.
{
  files.set(SETTINGS, JSON.stringify({ statusItems: { memory: false } }));
  const { bar, h } = await openBar();
  assert.deepEqual(shownItems(bar, h), ["status-item-cpu", "status-item-pressure", "status-item-disk"]);
  readFails = true;
  bar.event({ type: "status-choices" }, h.cx);
  await h.settle();
  assert.deepEqual(shownItems(bar, h), ["status-item-cpu", "status-item-pressure", "status-item-disk"]);
  clock += 1000;
  overlays = [];
  press(settingsButton(bar, h), "left", h);
  const { popup, h: ph } = await openPopup(StatusSettings, overlays[0]);
  assert.deepEqual(notes(popup, ph), []);
  popup.close();
  await h.settle();
  readFails = false;
}

console.log("ok");
