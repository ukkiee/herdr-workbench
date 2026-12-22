// bun agent-popup-scene.test.mjs: pressing an Agent item of the Status bar (view-status-bar.js)
// opens the Agent popup (view-agent-popup.js) right over it, with the Active session's record
// and what the bar shows of it. The popup runs the session helper from a timer, only while its
// This session tab shows, again after REREAD_MS, and draws the summary; the Today and Accounts
// tabs run the usage index helper on the account folders and draw its sums; without node every tab is
// off with the reason; an answer that comes after it closed is dropped. Herdr's modules are stood
// in (as system-popup-scene.test.mjs does); every element records what was set on it.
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

// What SYSTEM_SCRIPT printed on a Mac, as system-popup-scene.test.mjs has it.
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
function find(el, prefix, out = []) {
  const node = view(el) ?? (Array.isArray(el?.children) ? el : undefined);
  if (!node) return out;
  if (String(node.calls.id?.[0] ?? "").startsWith(prefix)) out.push(node);
  for (const c of node.children) find(c, prefix, out);
  return out;
}
const textOf = (node) => node.children.map((c) => (typeof c === "string" ? c : view(c) ? textOf(view(c)) : "")).join("");
const one = (el, id) => find(el, id)[0];

// Local noon: the requests of the scenes fall on the same local day in every time zone; the
// rollover scenes move the clock across midnight themselves.
let clock = new Date(2026, 11, 1, 12).getTime();
// When the local day of ms ends: the index helper's ends, as node runs here in this time zone.
const dayEnd = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); };
Date.now = () => clock;
const iso = (ms) => new Date(ms).toISOString();

const win = { platform: "macos", visible: true, active: true };
let ws = { focused: null, agents: [], spaces: [], terminals: [] };
let files = {};
// What listing the account folders prints: the folders found, one a line.
const FOUND = "found\t/home/someone/.claude\t/home/someone/.claude\t/home/someone/.claude/sessions\t/home/someone/.claude/projects\n";
let found = FOUND;
// What reading an account's limits prints (claude-limits.js LIMITS_SCRIPT): none by default.
let limitsOut = "@@usage\n";
// When set, the limits reads wait here, each to be answered by hand.
let limitsHeld = null;
let overlays = [], execs = [];
// What Herdr's knownAgents() answers, and how many times it was asked: the program table's
// entries the Accounts tab draws the agents' icons from.
const PROGRAMS = [{ key: "claude", name: "Claude Code", icon: "icons/claude.svg", tint: true, run: ["claude"], installed: true },
  { key: "codex", name: "Codex", icon: "icons/codex.png", tint: false, run: ["codex"], installed: false }];
let marksAsked = 0;
// When set, what knownAgents() answers in place of PROGRAMS: a promise answered by hand.
let knownAnswer = null;
// What Herdr's settings() answers: its zoom, when set.
let appSettings = {};
// The session helper's runs, answered by hand: each is { args, done }.
let runs = [];
const T0 = clock - 30000;
const usage = { input_tokens: 2, cache_creation_input_tokens: 1000, cache_read_input_tokens: 120000, output_tokens: 300,
  cache_creation: { ephemeral_1h_input_tokens: 1000, ephemeral_5m_input_tokens: 0 }, speed: "standard", inference_geo: "global" };
const record = [
  JSON.stringify({ type: "api-request", id: "r1", timestamp: iso(T0), cacheControl: [{ value: { type: "ephemeral", ttl: "1h" } }] }),
  JSON.stringify({ type: "assistant", isSidechain: false, message: { model: "claude-opus-5-5", id: "m1", usage }, requestId: "q1", requestRef: "r1",
    requestedModel: "claude-opus-5-5", timestamp: iso(T0 + 5000), effort: "high", version: "2.1.300" }),
  "",
].join("\n");
const RECORD_PATH = "/home/someone/.claude/projects/-work-app/1111-2222.jsonl";
async function answer(command, args, options) {
  const script = args[1];
  if (script.startsWith("command -v node")) return new Promise((done) => runs.push({ args, on: options?.on, done }));
  if (script.startsWith("home=")) return { code: 0, stdout: found, stderr: "" };
  if (script.startsWith("set -f")) return { code: 0, stdout: "@@record 77 " + record.length + " 0\n" + record, stderr: "" };
  if (script.startsWith("f=$1")) return limitsHeld ? new Promise((done) => limitsHeld.push(done)) : { code: 0, stdout: limitsOut, stderr: "" };
  return { code: 0, stdout: BUNDLE, stderr: "" };
}
const COLORS = { chrome: "#111", muted: "#888", foreground: "#eee", accent: "#0af", border: "#333", popover: "#222", selected: "#2a2a2a", hover: "#262626", ansi1: "#f00", ansi2: "#0f0", ansi3: "#ff0", ansi4: "#00f", ansi5: "#f0f", ansi6: "#0ff" };
let closedOverlays = [];
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: (path) => element("svg", path), image: (path) => element("image", path), View: class {} },
  "gpui-base": { h_flex: () => element("h_flex"), v_flex: () => element("v_flex"), Scrollbar: { vertical: (id) => element("scrollbar", id) } },
  herdr: {
    exec: (...args) => { execs.push(args); return answer(...args); }, window: () => win, theme: () => COLORS, settings: () => appSettings,
    focused: () => ws.focused, agents: () => ws.agents, spaces: () => ws.spaces, terminals: () => ws.terminals, home: () => "/home/someone",
    readTextFile: async (path) => files[path] ?? null, appHome: () => "/app", knownAgents: async () => { marksAsked++; return knownAnswer ? knownAnswer() : PROGRAMS; },
    shared: () => null, setShared: () => {}, localStorage: { getItem: () => null, setItem: () => {} },
    openOverlay: (spec) => { overlays.push(spec); return "overlay-" + overlays.length; }, closeOverlay: (id) => { closedOverlays.push(id); },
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

const { default: StatusBar, forgetStatusMemory, loadChoices } = await import("../panels/view-status-bar.js");
const { usageIndexFile } = await import("../../out/app-files.js");
const { default: AgentPopup, agentPopupElement } = await import("./view-agent-popup.js");
const { accountsModel, todayModel, agentTabs, popupHead, forgetPopupMemory, recallUsage, rememberUsage, resetTime, agentMarks, AGENT_POPUP } = await import("../logic/agent-popup-model.js");
const { textWidth } = await import("../logic/ui-size.js");
const { translator } = await import("../../../core/i18n/i18n.js");
const { SESSION_SCRIPT, REREAD_MS } = await import("../../../core/app/session-helper.js");
const { CODEX_SCRIPT } = await import("../../../core/app/codex-summary.js");
const { INDEX_SCRIPT, USAGE_MS, BEHIND_MS, LEND_LATER } = await import("../../../core/app/usage-index.js");
const { LIMITS_STALE_MS } = await import("../../../core/app/claude-limits.js");
const { STATUS_ICONS } = await import("../logic/status-face.js");

function busStandIn() {
  const waits = new Map(), answered = [];
  return { answered, wait: (key) => new Promise((done) => waits.set(key, done)), answer: (key, value) => { answered.push(key); waits.get(key)?.(value); waits.delete(key); } };
}
const bus = busStandIn();
function host() {
  const h = { tasks: [], timers: [], notified: 0, stopped: 0 };
  h.cx = new Proxy({}, {
    get: (_t, k) => {
      if (k === "spawn") return (fn) => { h.tasks.push(fn(h.cx)); return ANY; };
      if (k === "notify") return () => { h.notified++; };
      if (k === "timer") return { every: (ms, fn) => { h.timers.push({ every: ms, fn }); return ANY; }, after: (ms, fn) => { if (h.refuse) throw new Error("cx.timer.after(ms, fn) exceeded the per-runtime outstanding host task limit of 1024"); h.timers.push({ after: ms, fn }); return ANY; } };
      if (k === "stop_propagation") return () => { h.stopped++; };
      return k === "then" ? undefined : ANY;
    },
  });
  h.settle = async () => { for (let i = 0; i < 5; i++) { await Promise.resolve(); } while (h.tasks.length) { const now = h.tasks; h.tasks = []; await Promise.all(now); } };
  h.after0 = async () => { for (const one of h.timers) if (one.after === 0) one.fn(h.cx); await new Promise((d) => setTimeout(d, 0)); };
  h.tick = async () => { for (const one of h.timers) if (one.every) one.fn(h.cx); await new Promise((d) => setTimeout(d, 0)); };
  return h;
}
function openBar(lang = "en") {
  forgetStatusMemory();
  const h = host();
  const bar = new StatusBar();
  Object.assign(bar, { t: translator(lang), lang, bus });
  // No folder to follow: the Agent items show without waiting on a Git read (status-bar-scene.test.mjs).
  bar.where = () => ({ folder: null, on: null });
  bar.init({ view: "status-bar" }, h.cx);
  for (const one of h.timers) if (one.after === 0) one.fn(h.cx);
  return { bar, h };
}
function openPopup(spec, lang = "en", wait = null) {
  const h = host();
  const popup = new AgentPopup();
  Object.assign(popup, { t: translator(lang), lang, bus, wait });
  popup.init({ ...spec.props, overlay: "overlay-1" }, h.cx);
  return { popup, h };
}
const PRESS = { position: { x: 120, y: 880 }, local_position: { x: 20, y: 6 }, bounds: { width: 90, height: 26 } };
const press = (node, h) => node.calls.on_mouse_down[1](PRESS, h.cx);
const helperRuns = () => runs.filter((one) => one.args[2] === SESSION_SCRIPT);
const indexRuns = () => runs.filter((one) => one.args[2] === INDEX_SCRIPT);
const sayJson = (value) => ({ code: 0, stdout: JSON.stringify(value) + "\n", stderr: "" });

// What the session helper printed for a session of 90 requests, two a bar, one compaction: bar 10's
// largest cache write (200K) came right after it, bar 20 holds the largest output (9K).
const SUMMARY = {
  ok: true, stamp: "77:9000:1:0:0:0", requests: 90, unit: "cost", per: 2,
  bars: Array.from({ length: 45 }, (_, i) => ({ write: [i === 10 ? 200000 : 2000, T0 + i * 400, i === 10], output: [i === 20 ? 9000 : 500, T0 + i * 400 + 200, false] })),
  spans: Array.from({ length: 45 }, (_, i) => [T0 + i * 400, T0 + i * 400 + 200, 2]),
  writes: [{ n: 21, at: T0, after: true, cold: false, input: 0, write: 200000, read: 0, output: 1000, tokens: 300000, cost: 1.2 }],
  outputs: [{ n: 41, at: T0, after: false, cold: false, input: 0, write: 0, read: 120000, output: 9000, tokens: 129000, cost: 0.2 }],
  first: T0, last: T0 + 20000,
  totals: { input: 1000, write5m: 0, write1h: 200000, read: 700000, output: 99000, tokens: 1000000, cost: 6.5 },
  costs: { input: 0.01, write: 1.6, read: 3.9, output: 0.99 },
  main: { tokens: 900000, cost: 6 }, sub: { files: 2, requests: 8, tokens: 100000, cost: 0.5 },
  compactions: [{ at: T0, n: 20, trigger: "auto", pre: 380000, post: 30000 }], compacted: 2,
  hints: { cold: { count: 2, tokens: 250000, cost: 2 } }, known: { input: true, write: true, read: true, output: true },
  model: "claude-opus-5-5", context: 300000, window: null, recent: { at: clock, minutes: [0.5, ...Array(59).fill(0)] },
  ttl: "1h", cacheFrom: T0, requested: null, rewrite: { "5m": 1.5, "1h": 2.4 },
};
// A summary at its fullest: three rows in each list.
const rows = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const FULL_SUMMARY = { ...SUMMARY, writes: rows(3, (i) => ({ ...SUMMARY.writes[0], n: 21 + i })), outputs: rows(3, (i) => ({ ...SUMMARY.outputs[0], n: 41 + i, output: 9000 - i * 1000 })) };

// What the index helper printed: one Claude session today, and a Codex model used in the last 30 days.
const USAGE = {
  ok: true, done: true, started: T0 - 86400000, began: new Date(T0 - 86400000).toLocaleDateString("sv-SE"), since: "2026-11-01", today: new Date(clock).toLocaleDateString("sv-SE"), ends: dayEnd(clock), total: [1200000, 4.5, 0], days: [[600000, 1.5, 0], [1200000, 4.5, 0]],
  progress: { files: 9, bytes: 1e10, left: 0, read: 0 }, skipped: 0, unreadable: 0, size: 5e6, requests: 900, ms: 120,
  sessions: [{ kind: "claude", project: "/work/app", start: T0, account: "/home/someone/.claude", tokens: 1200000, cost: 4.5, unpriced: 0 }], moreSessions: 0,
  projects: [{ project: "/work/app", sessions: 1, tokens: 1200000, cost: 4.5, unpriced: 0 }], moreProjects: 0,
  accounts: [{ kind: "claude", path: "/home/someone/.claude", other: false, limits: null }],
  models: [
    { kind: "claude", model: "claude-opus-5-5", ids: ["claude-opus-5-5"], rest: 0, today: 1200000, week: 1200000, month: 1200000, all: 1200000 },
    { kind: "codex", model: "gpt-6.3-astra", ids: ["gpt-6.3-astra"], rest: 0, today: 0, week: 0, month: 9e6, all: 9e6 },
  ],
};
// A model's row of the index's answer: tokens [today, 7 days, 30 days, all].
const modelRow = (kind, model, [today, week, month, all]) => ({ kind, model, ids: model === null ? [] : [model], rest: 0, today, week, month, all });

// The bar follows a Claude Code agent in front.
files = { "/home/someone/.claude/sessions/4242.json": JSON.stringify({ pid: 4242, sessionId: "1111-2222", cwd: "/work/app", version: "2.1.300" }) };
const program = { key: "claude", name: "Claude Code", icon: "icons/claude.svg", tint: false, agent: true };
ws = {
  focused: { space: "s1", tab: "s1-t", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/work/app" },
  agents: [{ address: "t1", pane: "p1", space: "s1", app: "claude-code", program, status: "idle" }],
  spaces: [{ id: "s1", machine: null }], terminals: [{ address: "t1", foreground: { pid: 4242 } }],
};

// An Agent item, pressed: one popup, 560×470, over the item, with the session's record and the
// bar's model, effort, version and tokens. Pressed again while it is open: that press closes it
// and opens nothing.
let spec;
{
  const { bar, h } = openBar();
  await h.settle();
  const items = find(bar.render(h.cx), "status-item-");
  const itemOf = (id) => items.find((n) => n.calls.id[0].split("~")[0] === "status-item-" + id);
  const model = itemOf("model");
  press(model, h);
  assert.equal(overlays.length, 1);
  spec = overlays[0];
  assert.deepEqual([spec.kind, spec.width, spec.height, spec.props.view], ["popup", 560, 470, "agent-popup"]);
  assert.deepEqual(spec.props.target, { path: RECORD_PATH, on: null, address: "t1", kind: "claude" });
  assert.deepEqual(spec.props.head, { name: "Opus 5.5", effort: "high", agent: "Claude Code", icon: "icons/claude.svg", tint: false, version: "2.1.300", tokens: 121302, cost: spec.props.head.cost });
  assert.ok(spec.props.head.cost > 0);
  // The bar hands over the session's target and its head only: the summary times the cache itself.
  assert.equal("facts" in spec.props, false);
  press(itemOf("version"), h);
  assert.equal(overlays.length, 1, "the press that closes the popup opens nothing");
}

// At Herdr's zoom 0.9 the popup is drawn 504×423 window px from a spot in window px: its bottom
// is still 2 px above the item and its left edge on the item's. The card is as tall as the popup
// it opened.
{
  const { bar, h } = openBar();
  await h.settle();
  clock += 1000;
  appSettings = { zoom: 0.9 };
  overlays = [];
  press(find(bar.render(h.cx), "status-item-").find((n) => n.calls.id[0].startsWith("status-item-model")), h);
  appSettings = {};
  assert.equal(overlays.length, 1);
  assert.deepEqual([overlays[0].width, overlays[0].height, overlays[0].at], [560, 470, { x: 120 - 20, y: 874 - 423 - 2 }]);
  const { popup, h: ph } = openPopup(overlays[0]);
  assert.deepEqual(view(popup.render(ph.cx)).calls.h, [overlays[0].height]);
}

// The popup: nothing runs from init; its first timer runs the helper on the record through sh
// with node; the answer draws the header, the three tabs, the context and the cache, the new
// tokens and the reads, the chart (one bar marked after the compaction, the sub-agents apart),
// and the two lists of the largest requests.
{
  execs = []; runs = [];
  const { popup, h } = openPopup(spec);
  assert.equal(execs.length, 0, "nothing runs from init");
  assert.equal(h.tasks.length, 0);
  await h.after0();
  assert.equal(helperRuns().length, 1);
  const args = helperRuns()[0].args;
  assert.deepEqual([args[3], args[5]], [RECORD_PATH, ""]);
  const waiting = popup.render(h.cx);
  assert.ok(one(waiting, "agent-popup-skeleton"), "the summary's places, faint, before the first summary");
  assert.equal(textOf(one(waiting, "agent-popup-skeleton")), "", "the skeleton has no words");
  assert.ok(one(waiting, "agent-skeleton-chart"), "the chart's place, faint, before the first summary");
  assert.equal(find(waiting, "agent-popup-line").length, 0);
  helperRuns()[0].done(sayJson(SUMMARY));
  await h.settle();
  const drawn = popup.render(h.cx);
  assert.equal(textOf(one(drawn, "agent-popup-head")), "Opus 5.5 · highClaude Code 2.1.3001M tokens · $6.50");
  const tabs = find(drawn, "agent-tab-");
  assert.deepEqual(tabs.map((n) => [n.calls.id[0], textOf(n)]), [["agent-tab-session", "This session"], ["agent-tab-today", "Today"], ["agent-tab-accounts", "Accounts"]]);
  assert.equal(tabs[0].calls.on_mouse_down, undefined, "the tab shown has no press");
  // Every tab is the same box whichever is shown, so no label moves: the same height, padding and
  // corners, no line under any. The shown one alone has the selected background; the others light
  // up under the pointer.
  const box = (n) => [n.calls.h, n.calls.px, n.calls.py, n.calls.rounded, n.calls.border_b, n.calls.border_1, n.calls.pb];
  assert.deepEqual(tabs.map(box), tabs.map(() => box(tabs[0])));
  assert.ok(tabs.every((n) => n.calls.border_b === undefined && n.calls.pb === undefined), "no line under a tab");
  assert.deepEqual(tabs.map((n) => n.calls.bg?.[0]), [COLORS.selected, undefined, undefined]);
  assert.deepEqual(tabs.map((n) => n.calls.text_color?.[0]), [COLORS.foreground, COLORS.muted, COLORS.muted]);
  assert.deepEqual(tabs.map((n) => n.calls.aria_selected?.[0]), [true, false, false]);
  const hovered = (n) => { const s = element("div"); n.calls.hover?.[0](s); return view(s).calls; };
  assert.deepEqual([hovered(tabs[1]).bg, hovered(tabs[1]).text_color], [[COLORS.hover], [COLORS.foreground]]);
  assert.equal(tabs[0].calls.hover, undefined, "the tab shown doesn't light up");
  const at = new Date(T0).toTimeString().slice(0, 5), end = new Date(T0 + 20000).toTimeString().slice(0, 5);
  // The context out of the window, 65K to the compaction point, or an idle spell; the cache kept, from the summary's
  // last request's start for its hour, as an estimate, with its minutes left; the input's hits.
  assert.equal(textOf(one(drawn, "agent-context")), "Contexticompacts in 65K or 55m idle300K/ 1M");
  assert.equal(one(drawn, "agent-context-bar-mark").calls.w[0], 2, "the compaction point's mark across the bar");
  const left = Math.floor((T0 + 3600000 - clock) / 60000);
  assert.equal(textOf(one(drawn, "agent-cache")), "Prompt cacheiinput hits 78%Kept (est.)·about " + left + " min left");
  assert.equal(one(drawn, "agent-cache-state").calls.text_color[0], COLORS.ansi2);
  // The new tokens without the cache's reads, a dot of each kind's color; the reads apart.
  assert.equal(textOf(one(drawn, "agent-fresh~title")), "New tokens300Ki");
  assert.deepEqual(find(drawn, "agent-fresh-part-").map(textOf), ["Write200K", "Output99K", "Input1K"]);
  assert.deepEqual(find(drawn, "agent-fresh-part-").map((n) => view(n.children[0]).calls.bg[0]), [COLORS.accent, COLORS.ansi2, COLORS.ansi3]);
  assert.deepEqual(find(drawn, "agent-fresh-band-").map((n) => n.calls.bg[0]), [COLORS.accent, COLORS.ansi2, COLORS.ansi3]);
  assert.equal(textOf(one(drawn, "agent-read")), "Cache read700K70.0% of all");
  // No dollars in the body: they are in the tooltips, at API list prices.
  assert.ok(!textOf(one(drawn, "agent-popup-body")).includes("$"), textOf(one(drawn, "agent-popup-body")));
  assert.deepEqual(one(drawn, "agent-popup-total").calls.tooltip, ["$6.50 at API list prices"]);
  assert.match(one(drawn, "agent-fresh~title").calls.tooltip[0], /\$2\.60 at API list prices/);
  assert.match(one(drawn, "agent-read~title").calls.tooltip[0], /\$3\.90 at API list prices/);
  assert.match(one(drawn, "agent-chart~title").calls.tooltip[0], /\$0\.07 a request on average · \$0\.50 in the last hour\n↓: read the bars by keyboard · ←\/→: move · ↑\/↓: other row · ↑ on the first row: back to the tabs$/);
  assert.match(one(drawn, "agent-list-write-0").calls.tooltip[0], /whole request 300,000 tokens · \$1\.20$/);
  assert.ok(one(drawn, "agent-cache~title").calls.tooltip[0].startsWith("Assumed kept for 1 hour from the last request"));
  assert.equal(one(drawn, "agent-context~title").calls.tooltip[0], "30.0% of the window used · the line marks where it's expected to compact on its own, 365K · from 200K, about 55 minutes without a request may compact it sooner (est.)");
  // The chart: the head, a row of bars a kind on its own scale, each bar in a column as tall as the
  // row that the pointer reads; the bar whose largest request came right after the compaction in
  // the mark's color, named in the legend.
  const head = one(drawn, "agent-chart-head");
  assert.equal(textOf(head), "Main thread: 90 requestslargest of every 2isub-agents 100K apart2 compactions");
  assert.deepEqual(one(drawn, "agent-chart-sub").calls.tooltip, ["2 sub-agents · 8 requests · 100K tokens · $0.50"]);
  assert.match(one(drawn, "agent-chart-legend").calls.tooltip[0], /last compaction 380K → 30K$/);
  assert.equal(one(head, "agent-legend-mark").calls.bg[0], COLORS.ansi5, "the legend's square is the marked bar's color");
  const writeBars = find(drawn, "agent-bar-write-"), outputBars = find(drawn, "agent-bar-output-");
  assert.deepEqual([writeBars.length, outputBars.length], [45, 45]);
  const writeArea = one(drawn, "agent-bars-write");
  assert.equal(writeBars[10].calls.h[0], writeArea.calls.h[0], "the tallest write fills its row");
  assert.equal(outputBars[20].calls.h[0], writeArea.calls.h[0], "the tallest output fills its own row");
  assert.ok(find(drawn, "agent-col-write-").every((n, i) => n.calls.h[0] === writeArea.calls.h[0] && view(n.children[0]) === writeBars[i]), "each bar in a column as tall as its row");
  assert.deepEqual(writeBars.map((b, i) => [i, b.calls.bg[0]]).filter(([, c]) => c !== COLORS.accent), [[10, COLORS.ansi5]]);
  assert.ok(outputBars.every((b) => b.calls.bg[0] === COLORS.ansi2));
  assert.deepEqual(["agent-scale-write", "agent-scale-output"].map((id) => textOf(one(drawn, id))), ["Cache writemax 200K", "Outputmax 9K"]);
  assert.equal(textOf(one(drawn, "agent-chart-axis")), at + "request order" + end);
  // The lists: the largest writes with why, the largest outputs with a bar of the first's share.
  assert.equal(textOf(one(drawn, "agent-list-write")), "Cache writetop 3" + at + "compacted200K");
  assert.match(one(drawn, "agent-list-write-0").calls.tooltip[0], /^Right after a compaction\n/, "the reason in full in the row's tooltip");
  assert.equal(one(drawn, "agent-list-write-why-0").calls.text_color[0], COLORS.ansi5);
  assert.equal(textOf(one(drawn, "agent-list-output")), "Outputtop 3" + at + "9K");
  assert.equal(one(drawn, "agent-list-output-meter-0").children.map(view)[0].calls.w[0], "100%");

  // The pointer on a bar of a row: the axis reads that bar's request out, the bar stands out by
  // more than its color, and the popup draws once a bar; staying on it draws nothing more; leaving
  // the bars, the ends.
  const notified = h.notified;
  const col = (el, i) => find(el, "agent-col-write-")[i];
  col(drawn, 10).calls.on_hover[0](true, h.cx);
  assert.equal(h.notified, notified + 1);
  col(drawn, 10).calls.on_hover[0](true, h.cx);
  assert.equal(h.notified, notified + 1, "the same bar draws nothing again");
  const pointed = popup.render(h.cx);
  assert.equal(textOf(one(pointed, "agent-chart-axis")), new Date(T0 + 4000).toTimeString().slice(0, 5) + " · Cache write 200,000 tokens · after a compaction");
  assert.deepEqual(col(pointed, 10).calls.bg, [COLORS.hover], "a band behind the bar under the pointer");
  assert.equal(col(pointed, 9).calls.bg, undefined);
  assert.equal(find(pointed, "agent-col-output-")[10].calls.bg, undefined, "the other row's column stays");
  find(drawn, "agent-col-output-")[10].calls.on_hover[0](true, h.cx);
  assert.equal(h.notified, notified + 2, "the other row's bar of the same column is another bar");
  one(drawn, "agent-bars-output").calls.on_hover[0](false, h.cx);
  assert.equal(h.notified, notified + 3);
  assert.equal(textOf(one(popup.render(h.cx), "agent-chart-axis")), at + "request order" + end);

  // Within REREAD_MS nothing runs again; after it, a run with the last stamp.
  clock += REREAD_MS - 1000;
  await h.tick();
  assert.equal(helperRuns().length, 1);
  clock += 1000;
  await h.tick();
  assert.equal(helperRuns().length, 2);
  assert.equal(helperRuns()[1].args[5], SUMMARY.stamp);
  helperRuns()[1].done(sayJson({ ok: true, same: true, stamp: SUMMARY.stamp }));
  await h.settle();
  assert.equal(find(popup.render(h.cx), "agent-bars-write").length, 1, "unchanged records keep the summary");

  // Today: the account folders are listed, then the index helper runs on them, on this computer,
  // writing the index in the app's Workbench folder. Behind, it shows how much is left and runs
  // again at once; whole, the day's sum, sessions and projects. The session summary doesn't run.
  execs = [];
  press(find(popup.render(h.cx), "agent-tab-today")[0], h);
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(execs.filter((one) => one[1][1].startsWith("home=")).length, 1);
  assert.equal(indexRuns().length, 1);
  const [file, , folders] = indexRuns()[0].args.slice(3);
  assert.match(file, /^\/app\/[^/]+\/usage-index\.json$/);
  assert.deepEqual(JSON.parse(folders), [{ kind: "claude", path: "/home/someone/.claude", sessions: "/home/someone/.claude/sessions", projects: "/home/someone/.claude/projects" }]);
  assert.equal(indexRuns()[0].on, undefined, "on this computer");
  assert.deepEqual(indexRuns()[0].args.slice(7), ["", LEND_LATER], "with no sums to draw, the lent reading is left to the runs after");
  const todayWait = one(popup.render(h.cx), "agent-popup-skeleton");
  assert.ok(todayWait, "the day's places, faint, before the first sums");
  assert.equal(textOf(todayWait), "", "the skeleton has no words");
  indexRuns()[0].done(sayJson({ ...USAGE, done: false, progress: { files: 9, bytes: 1e10, left: 5e9, read: 5e9 } }));
  await h.settle();
  assert.equal(textOf(one(popup.render(h.cx), "agent-usage-note")), "Indexing the agents' records: 50% · 5.0 GB left");
  clock += BEHIND_MS;
  await h.tick();
  assert.equal(indexRuns().length, 2);
  assert.deepEqual(indexRuns()[1].args.slice(7), [], "with sums drawn, the run lends");
  indexRuns()[1].done(sayJson(USAGE));
  await h.settle();
  let drawn2 = popup.render(h.cx);
  assert.equal(find(drawn2, "agent-usage-note").length, 0);
  assert.deepEqual([textOf(one(drawn2, "agent-today-total")), textOf(one(drawn2, "agent-today-mean"))], ["1.2M tok", "600K tok"]);
  const days = find(drawn2, "agent-day-");
  assert.equal(days.length, 2, "a bar a day the index holds");
  assert.deepEqual(days.map((n) => n.calls.opacity), [[0.45], undefined], "today's bar lit, and named under it");
  assert.equal(textOf(one(drawn2, "agent-today-axis")), "yesterdayitoday", "the first day's word with its circled i, and today's");
  find(drawn2, "agent-daycol-")[0].calls.on_hover[0](true, h.cx);
  assert.equal(textOf(one(popup.render(h.cx), "agent-today-axis")), "yesterday · 600K tok · $1.50");
  one(drawn2, "agent-days").calls.on_hover[0](false, h.cx);
  assert.deepEqual([textOf(one(drawn2, "agent-projects-0")), textOf(one(drawn2, "agent-sessions-0")), find(drawn2, "agent-sessions-1").length], ["work/app1.2M", "app1.2M", 0]);
  assert.deepEqual(one(drawn2, "agent-sessions-0").calls.tooltip, ["/work/app\nClaude Code · started " + new Date(T0).toTimeString().slice(0, 5) + " · 1.2M tok · $4.50 at API list prices"]);
  assert.deepEqual(one(drawn2, "agent-projects~title").calls.tooltip, ["Projects used today: 1"]);
  assert.equal(helperRuns().length, 2);
  // Accounts, opened after Today's run: the Claude account's limits are read, not the index.
  execs = [];
  press(find(drawn2, "agent-tab-accounts")[0], h);
  await h.settle();
  assert.equal(indexRuns().length, 2);
  assert.deepEqual(execs.map((one) => one[1][3]), ["/home/someone/.claude.json"]);
  drawn2 = popup.render(h.cx);
  // One table of tokens by model, the most used in 30 days first; no money.
  assert.equal(textOf(one(drawn2, "agent-sums~title")), "Usage on this computer");
  assert.deepEqual(textOf(one(drawn2, "agent-sums-head")), "ModelToday7 days30 daysAll");
  assert.equal(find(drawn2, "agent-sums-head").length, 1, "one table");
  assert.deepEqual(find(drawn2, "agent-model-sums-").map(textOf), ["gpt-6.3-astra––9M9M", "Opus 5.51.2M1.2M1.2M1.2M"]);
  assert.deepEqual(find(drawn2, "agent-name-agent-model-sums-").map((n) => n.calls.tooltip[0]), ["Codex · gpt-6.3-astra", "Claude Code · claude-opus-5-5"]);
  // The agent's icon before the name, as Herdr's program table gives it: Claude Code's glyph in
  // the header's color, Codex's picture as it is.
  assert.equal(marksAsked, 1, "asked once, when Accounts showed");
  const mark = (row) => find(row, "").filter((n) => n.kind === "svg" || n.kind === "image").map((n) => [n.kind, n.arg, n.calls.text_color?.[0] ?? null]);
  assert.deepEqual(mark(one(drawn2, "agent-model-sums-1")), [["svg", "icons/claude.svg", COLORS.ansi5]]);
  assert.deepEqual(mark(one(drawn2, "agent-model-sums-0")), [["image", "icons/codex.png", null]]);
  assert.deepEqual(mark(one(drawn2, "agent-sums-head")), [], "no icon in the heading row");
  assert.equal(textOf(one(drawn2, "agent-limit-fail-0")), "Claude Code left no usage in /home/someone/.claude.json");
  assert.equal(one(drawn2, "agent-limit-fail-0").calls.tooltip[0], "Claude Code left no usage in /home/someone/.claude.json", "the reason whole, which the line may cut");
  assert.deepEqual(mark(one(drawn2, "agent-limit-head-0")), [["svg", "icons/claude.svg", COLORS.ansi5]], "the card's first line starts with the agent's icon");
  assert.equal(find(drawn2, "agent-limit-account-1").length, 0, "no limits for sessions of no known account");
  assert.equal(textOf(one(drawn2, "agent-accounts-foot-start")).startsWith("Counted since "), true);
  assert.equal(textOf(one(drawn2, "agent-accounts-foot-none")), "– no use recorded", "a dash shows, so its meaning does");
  // Within USAGE_MS no run; after it, the index again.
  clock += USAGE_MS - 1000;
  await h.tick();
  assert.equal(indexRuns().length, 2);
  clock += 1000;
  await h.tick();
  assert.equal(indexRuns().length, 3);
  indexRuns()[2].done(sayJson(USAGE));
  await h.settle();
  assert.equal(helperRuns().length, 2);
  // Back to This session: due, so it runs.
  press(find(popup.render(h.cx), "agent-tab-session")[0], h);
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(helperRuns().length, 3);
  helperRuns()[2].done(sayJson({ ok: true, same: true, stamp: SUMMARY.stamp }));
  await h.settle();

  // Esc closes the overlay; closing answers the bar.
  popup.render(h.cx);
  popup.close();
  assert.ok(bus.answered.includes(spec.props.key));
}

// Opened again on the same session: its first draw shows the summary the last popup read, before
// any run; its first run passes no stamp, so the records are read whole again, and the next run
// passes the stamp that run answered. Today draws the sums the popup before read, at once and
// not faint, and the new ones when its own run answers.
{
  execs = []; runs = [];
  const { popup, h } = openPopup(spec);
  const first = popup.render(h.cx);
  assert.equal(execs.length, 0, "drawn before anything runs");
  assert.equal(one(first, "agent-bars").children.length, 45);
  assert.equal(find(first, "agent-popup-skeleton").length, 0);
  await h.after0();
  assert.equal(helperRuns().length, 1, "checked once at opening, though REREAD_MS hasn't passed");
  assert.equal(helperRuns()[0].args[5], "", "the first run of a popup reads the records whole");
  helperRuns()[0].done(sayJson(SUMMARY));
  await h.settle();
  assert.equal(one(popup.render(h.cx), "agent-bars").children.length, 45);
  clock += REREAD_MS;
  await h.tick();
  assert.equal(helperRuns().length, 2);
  assert.equal(helperRuns()[1].args[5], SUMMARY.stamp, "the next run passes the stamp this popup got");
  helperRuns()[1].done(sayJson({ ok: true, same: true, stamp: SUMMARY.stamp }));
  await h.settle();
  press(find(popup.render(h.cx), "agent-tab-today")[0], h);
  const todayFirst = popup.render(h.cx);
  assert.equal(textOf(one(todayFirst, "agent-today-total")), "1.2M tok", "the sums of the popup before");
  assert.equal(find(todayFirst, "agent-popup-skeleton").length, 0);
  assert.equal(one(todayFirst, "agent-today").calls.opacity, undefined, "not faint");
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(indexRuns().length, 1, "read again all the same");
  indexRuns()[0].done(sayJson({ ...USAGE, total: [2400000, 9, 0], days: [[2400000, 9, 0]] }));
  await h.settle();
  assert.equal(textOf(one(popup.render(h.cx), "agent-today-total")), "2.4M tok");
  popup.close();
}

// The keys, through the handler render puts on the popup. ←/→ move between the tabs and stop at
// the ends; with a modifier they are another keystroke and do nothing. ↓ walks the chart: the
// newest cache write lit and read out in the axis's place, a frame over the row walked; ←/→,
// Home/End move along the row and ↓ to the other; ↑ from the first row ends the walk, and ←/→
// move the tabs again. The input that came last wins: the pointer on a bar lights it, a key moves
// from the bar lit, and the pointer leaving the chart shows the walk's bar again. A tab change ends
// the walk; Today walks its days; Accounts has nothing to walk. Esc closes.
{
  execs = []; runs = []; closedOverlays = [];
  const { popup, h } = openPopup(spec);
  await h.after0();
  helperRuns()[0].done(sayJson(SUMMARY));
  await h.settle();
  const key = (keystroke) => view(popup.render(h.cx)).calls.on_key_down[0]({ key: keystroke.split("-").pop(), keystroke, modifiers: {} }, h.cx);
  const shown = () => find(popup.render(h.cx), "agent-tab-").filter((n) => n.calls.aria_selected?.[0]).map((n) => n.calls.id[0]);
  const axis = () => textOf(one(popup.render(h.cx), "agent-chart-axis"));
  const read = (i, words) => new Date(T0 + i * 400 + (words.startsWith("Output") ? 200 : 0)).toTimeString().slice(0, 5) + " · " + words;
  const framed = (id) => find(one(popup.render(h.cx), id), "agent-chart-walk").length;
  const lit = () => find(popup.render(h.cx), "agent-col-").filter((n) => n.calls.bg?.[0] === COLORS.hover).map((n) => n.calls.id[0]);

  assert.deepEqual(shown(), ["agent-tab-session"]);
  key("left");
  assert.deepEqual(shown(), ["agent-tab-session"], "the first tab stops ←");
  let stops = h.stopped;
  key("right");
  assert.deepEqual(shown(), ["agent-tab-today"]);
  assert.equal(h.stopped, stops + 1, "a key taken goes no further");
  stops = h.stopped;
  key("cmd-right");
  key("shift-right");
  assert.deepEqual(shown(), ["agent-tab-today"], "a modified → is not →");
  assert.equal(h.stopped, stops, "a key not taken goes on to Herdr");
  key("right");
  key("right");
  assert.deepEqual(shown(), ["agent-tab-accounts"], "the last tab stops →");
  key("left");
  key("left");
  assert.deepEqual(shown(), ["agent-tab-session"]);
  const keyOnce = view(popup.render(h.cx)).calls.on_key_down[0];
  keyOnce({ key: "right", keystroke: "right", modifiers: {} }, h.cx);
  keyOnce({ key: "right", keystroke: "right", modifiers: {} }, h.cx);
  assert.deepEqual(shown(), ["agent-tab-accounts"], "two → before the next draw move two tabs");
  key("left");
  key("left");

  assert.equal(find(popup.render(h.cx), "agent-chart-walk").length, 0, "no frame before Tab");
  key("down");
  assert.equal(axis(), read(44, "Cache write 2,000 tokens"), "↓ lights the newest bar of the first row");
  assert.deepEqual(find(popup.render(h.cx), "agent-col-write-")[44].calls.bg, [COLORS.hover], "lit as the pointer lights it");
  assert.deepEqual([framed("agent-bars-write"), framed("agent-bars-output")], [1, 0], "a frame over the row walked");
  assert.deepEqual(lit(), ["agent-col-write-44"]);
  const frame = one(popup.render(h.cx), "agent-chart-walk");
  assert.deepEqual([frame.calls.border, frame.calls.border_color], [[1], [COLORS.accent]], "the frame is a line of the accent");
  assert.ok(frame.calls.absolute && frame.calls.inset_0, "the frame lies over the bars, out of their flow");
  stops = h.stopped;
  key("left");
  assert.equal(h.stopped, stops + 1);
  assert.deepEqual(lit(), ["agent-col-write-43"], "← one bar back");
  assert.equal(axis(), read(43, "Cache write 2,000 tokens"));
  assert.deepEqual(shown(), ["agent-tab-session"], "← moves the bar, not the tab");
  key("home");
  const notified = h.notified;
  key("left");
  assert.equal(h.notified, notified, "the first bar stops ←");
  assert.equal(axis(), read(0, "Cache write 2,000 tokens"));
  key("end");
  assert.deepEqual(lit(), ["agent-col-write-44"], "End the last bar");
  key("down");
  assert.deepEqual(lit(), ["agent-col-output-44"]);
  assert.equal(axis(), read(44, "Output 500 tokens"));
  assert.deepEqual([framed("agent-bars-write"), framed("agent-bars-output")], [0, 1], "the frame follows the row");
  key("up");
  assert.deepEqual(lit(), ["agent-col-write-44"], "↑ the row above");
  key("down");
  stops = h.stopped;
  key("cmd-left");
  assert.deepEqual(lit(), ["agent-col-output-44"], "a modified ← moves nothing");
  assert.equal(h.stopped, stops, "a modified ← goes on to Herdr");
  key("up");
  key("up");
  assert.ok(one(popup.render(h.cx), "agent-chart-axis-from"), "↑ from the first row ends the walk: the axis's ends again");
  assert.equal(find(popup.render(h.cx), "agent-chart-walk").length, 0);
  key("right");
  assert.deepEqual(shown(), ["agent-tab-today"], "→ moves the tabs again");
  key("left");

  key("down");
  find(popup.render(h.cx), "agent-col-write-")[10].calls.on_hover[0](true, h.cx);
  assert.equal(axis(), read(10, "Cache write 200,000 tokens · after a compaction"), "the pointer wins");
  key("right");
  assert.equal(axis(), read(11, "Cache write 2,000 tokens"), "the keys go on from the pointer's bar");
  one(popup.render(h.cx), "agent-bars-write").calls.on_hover[0](false, h.cx);
  assert.deepEqual(lit(), ["agent-col-write-11"], "leaving the chart shows the walk's bar again");
  assert.equal(axis(), read(11, "Cache write 2,000 tokens"));
  key("up");
  assert.equal(find(popup.render(h.cx), "agent-chart-walk").length, 0, "↑ from the first row ends the walk");
  assert.deepEqual(lit(), [], "nothing lit with no pointer there");

  // The pointer on a bar, then ↓ and ↑: the walk starts on that bar, and ending it leaves
  // the pointer's bar lit.
  find(popup.render(h.cx), "agent-col-write-")[30].calls.on_hover[0](true, h.cx);
  let draws = h.notified;
  key("down");
  assert.equal(h.notified, draws + 1, "the frame alone changes, and is drawn");
  assert.deepEqual([lit(), framed("agent-bars-write")], [["agent-col-write-30"], 1], "↓ starts on the bar lit");
  draws = h.notified;
  key("up");
  assert.equal(h.notified, draws + 1, "the frame alone goes, and is drawn");
  assert.deepEqual(lit(), ["agent-col-write-30"], "the bar under the pointer stays lit");
  assert.equal(axis(), read(30, "Cache write 2,000 tokens"));
  one(popup.render(h.cx), "agent-bars-write").calls.on_hover[0](false, h.cx);

  // ↓, then the pointer onto the very bar the keys lit, then ↑: it stays lit.
  key("down");
  find(popup.render(h.cx), "agent-col-write-")[44].calls.on_hover[0](true, h.cx);
  key("up");
  assert.deepEqual(lit(), ["agent-col-write-44"], "the bar under the pointer stays lit");
  assert.equal(axis(), read(44, "Cache write 2,000 tokens"));
  one(popup.render(h.cx), "agent-bars-write").calls.on_hover[0](false, h.cx);

  // The pointer off a bar into the gap beside it: the bar stays lit and read out, and nothing is
  // drawn again; ↓ starts on it, the bar shown.
  find(popup.render(h.cx), "agent-col-write-")[10].calls.on_hover[0](true, h.cx);
  draws = h.notified;
  find(popup.render(h.cx), "agent-col-write-")[10].calls.on_hover[0](false, h.cx);
  assert.equal(h.notified, draws, "the gap draws nothing");
  assert.deepEqual(lit(), ["agent-col-write-10"], "the gap between bars keeps the last one lit");
  assert.equal(axis(), read(10, "Cache write 200,000 tokens · after a compaction"));
  key("down");
  assert.deepEqual(lit(), ["agent-col-write-10"], "↓ starts on the bar shown");
  key("up");
  // Another row's bar entered before the last row's leave: the bar entered last stays lit, and the
  // keys start from it.
  find(popup.render(h.cx), "agent-col-write-")[12].calls.on_hover[0](true, h.cx);
  find(popup.render(h.cx), "agent-col-output-")[11].calls.on_hover[0](true, h.cx);
  one(popup.render(h.cx), "agent-bars-write").calls.on_hover[0](false, h.cx);
  assert.deepEqual(lit(), ["agent-col-output-11"], "a late leave of the last row leaves the new bar lit");
  key("down");
  key("left");
  assert.deepEqual(lit(), ["agent-col-output-10"], "← from the bar the pointer came onto last");
  key("up");
  key("up");
  // Out of the chart from a bar: its row's leave clears it, and while the keys walk their bar shows
  // again.
  one(popup.render(h.cx), "agent-bars-output").calls.on_hover[0](false, h.cx);
  assert.deepEqual(lit(), [], "out of the chart nothing lit");
  assert.ok(one(popup.render(h.cx), "agent-chart-axis-from"), "the axis's ends again");
  key("down");
  find(popup.render(h.cx), "agent-col-output-")[20].calls.on_hover[0](true, h.cx);
  find(popup.render(h.cx), "agent-col-output-")[20].calls.on_hover[0](false, h.cx);
  one(popup.render(h.cx), "agent-bars-output").calls.on_hover[0](false, h.cx);
  assert.deepEqual(lit(), ["agent-col-write-44"], "out of the chart the walk's bar again");
  key("up");

  // The pointer on the other row and gone again without a key: the walk's bar and row show again;
  // a key on the pointer's bar moves from it, and the walk stays there when the pointer leaves.
  key("down");
  find(popup.render(h.cx), "agent-col-output-")[20].calls.on_hover[0](true, h.cx);
  assert.deepEqual([lit(), framed("agent-bars-output")], [["agent-col-output-20"], 1], "the frame on the row of the bar lit");
  one(popup.render(h.cx), "agent-bars-output").calls.on_hover[0](false, h.cx);
  assert.deepEqual([lit(), framed("agent-bars-write")], [["agent-col-write-44"], 1], "the walk's bar again");
  find(popup.render(h.cx), "agent-col-output-")[20].calls.on_hover[0](true, h.cx);
  key("left");
  assert.deepEqual(lit(), ["agent-col-output-19"]);
  one(popup.render(h.cx), "agent-bars-output").calls.on_hover[0](false, h.cx);
  assert.deepEqual(lit(), ["agent-col-output-19"]);
  key("home");
  assert.deepEqual(lit(), ["agent-col-output-0"], "Home the first bar of the row shown");
  key("up");
  key("up");

  key("down");
  press(find(popup.render(h.cx), "agent-tab-today")[0], h);
  assert.equal(find(popup.render(h.cx), "agent-chart-walk").length, 0, "a tab change ends the walk");
  key("right");
  assert.deepEqual(shown(), ["agent-tab-accounts"]);
  key("down");
  assert.equal(find(popup.render(h.cx), "agent-chart-walk").length, 0, "nothing to walk on Accounts");
  key("left");
  assert.deepEqual(shown(), ["agent-tab-today"]);
  key("down");
  assert.equal(framed("agent-days"), 1, "Today walks its days");
  assert.match(textOf(one(popup.render(h.cx), "agent-today-axis")), /^today · /);

  key("escape");
  assert.deepEqual(closedOverlays, ["overlay-1"]);
  popup.close();
}

// The walk across new summaries: fewer bars keep the row walked and bring the bar into it, and
// Home/End and ← keep their meaning; a row left without bars hands the walk to the one left; a
// summary without bars ends the walk, and the bar the keys lit doesn't come back with the next.
{
  execs = []; runs = []; closedOverlays = [];
  const { popup, h } = openPopup(spec);
  await h.after0();
  helperRuns()[0].done(sayJson(SUMMARY));
  await h.settle();
  const key = (keystroke) => view(popup.render(h.cx)).calls.on_key_down[0]({ key: keystroke, keystroke, modifiers: {} }, h.cx);
  const lit = () => find(popup.render(h.cx), "agent-col-").filter((n) => n.calls.bg?.[0] === COLORS.hover).map((n) => n.calls.id[0]);
  const framed = (id) => find(one(popup.render(h.cx), id), "agent-chart-walk").length;
  const reread = async (summary) => {
    clock += REREAD_MS;
    await h.tick();
    helperRuns().at(-1).done(sayJson({ ...summary, stamp: "stamp-" + helperRuns().length }));
    await h.settle();
  };
  const fewer = (n) => ({ ...SUMMARY, bars: SUMMARY.bars.slice(0, n), spans: SUMMARY.spans.slice(0, n) });

  key("down");
  key("down");
  assert.deepEqual(lit(), ["agent-col-output-44"]);
  await reread(fewer(20));
  assert.deepEqual([lit(), framed("agent-bars-output")], [["agent-col-output-19"], 1], "the row kept, the bar brought into it");
  key("left");
  assert.deepEqual(lit(), ["agent-col-output-18"]);
  key("home");
  assert.deepEqual(lit(), ["agent-col-output-0"]);
  key("end");
  assert.deepEqual(lit(), ["agent-col-output-19"]);

  await reread({ ...fewer(20), known: { ...SUMMARY.known, output: false } });
  assert.deepEqual([lit(), framed("agent-bars-write")], [["agent-col-write-19"], 1], "the output row gone: the walk on the write row");

  await reread(fewer(0));
  assert.equal(find(popup.render(h.cx), "agent-chart-walk").length, 0, "no bars, no walk");
  assert.doesNotMatch(one(popup.render(h.cx), "agent-chart~title").calls.tooltip[0], /↓/, "no bars: no keys named");
  const stops = h.stopped;
  key("down");
  assert.deepEqual([h.stopped, find(popup.render(h.cx), "agent-chart-walk").length], [stops, 0], "no bars: ↓ goes on to Herdr");
  await reread(SUMMARY);
  assert.deepEqual(lit(), [], "the bars back, none lit with no pointer there");
  assert.ok(one(popup.render(h.cx), "agent-chart-axis-from"));
  key("right");
  assert.ok(one(popup.render(h.cx), "agent-tab-today").calls.aria_selected[0], "→ moves the tabs: the walk is over");
  popup.close();
}

// A summary of fewer bars, then more, under a pointer that doesn't move: the pointer's bar gone,
// the walk's bar shows, brought into its row, and stays lit when the bars grow again; ← moves one
// bar from the bar shown.
{
  execs = []; runs = []; closedOverlays = [];
  const { popup, h } = openPopup(spec);
  await h.after0();
  helperRuns()[0].done(sayJson(SUMMARY));
  await h.settle();
  const key = (keystroke) => view(popup.render(h.cx)).calls.on_key_down[0]({ key: keystroke, keystroke, modifiers: {} }, h.cx);
  const lit = () => find(popup.render(h.cx), "agent-col-").filter((n) => n.calls.bg?.[0] === COLORS.hover).map((n) => n.calls.id[0]);
  const reread = async (summary) => {
    clock += REREAD_MS;
    await h.tick();
    helperRuns().at(-1).done(sayJson({ ...summary, stamp: "stamp-" + helperRuns().length }));
    await h.settle();
  };
  const fewer = (n) => ({ ...SUMMARY, bars: SUMMARY.bars.slice(0, n), spans: SUMMARY.spans.slice(0, n) });

  key("down");
  key("down");
  find(popup.render(h.cx), "agent-col-output-")[31].calls.on_hover[0](true, h.cx);
  assert.deepEqual(lit(), ["agent-col-output-31"]);
  await reread(fewer(31));
  assert.deepEqual(lit(), ["agent-col-output-30"], "the pointer's bar gone: the walk's, in its row");
  await reread(fewer(32));
  assert.deepEqual(lit(), ["agent-col-output-30"], "the bars back: still the bar shown");
  key("left");
  assert.deepEqual(lit(), ["agent-col-output-29"], "← one bar from the bar shown");
  popup.close();
}

// Another session: nothing of the last one shows; its places are drawn faint until it is read.
{
  runs = [];
  const { popup, h } = openPopup({ props: { ...spec.props, target: { ...spec.props.target, path: RECORD_PATH.replace("1111", "3333") } } });
  const first = popup.render(h.cx);
  assert.ok(one(first, "agent-popup-skeleton"));
  assert.equal(find(first, "agent-bars").length, 0);
  await h.after0();
  assert.equal(helperRuns()[0].args[5], "", "no stamp of another record");
  helperRuns()[0].done({ code: 0, stdout: "@@missing\n", stderr: "" });
  await h.settle();
  popup.close();
}

// No node on this computer: every tab off, with the reason, in the copy's language.
{
  forgetPopupMemory();
  runs = [];
  const { popup, h } = openPopup(spec, "ko");
  await h.after0();
  helperRuns()[0].done({ code: 0, stdout: "@@no-node\n", stderr: "" });
  await h.settle();
  const drawn = popup.render(h.cx);
  assert.equal(textOf(one(drawn, "agent-popup-line")), "Node.js를 찾지 못했습니다: Agent popup은 PATH의 node를 실행합니다");
  for (const tab of find(drawn, "agent-tab-")) {
    assert.deepEqual(tab.calls.opacity, [0.5]);
    assert.equal(tab.calls.on_mouse_down, undefined);
    assert.deepEqual(tab.calls.disabled, [true], "a screen reader hears the tab is off");
  }
  clock += 2 * REREAD_MS;
  await h.tick();
  assert.equal(helperRuns().length, 1, "no run after node was found missing");
  popup.close();
}

// A Codex session: its rollout is summed up by the Codex helper, and the tab draws it in tokens,
// the context out of the window the rollout names.
{
  runs = [];
  const target = { path: "/home/someone/.codex/sessions/2026/12/01/rollout-2026-12-01T10-00-00-x.jsonl", on: null, address: "t1", kind: "codex" };
  const { popup, h } = openPopup({ props: { ...spec.props, target } });
  await h.after0();
  assert.equal(runs.length, 1);
  assert.equal(runs[0].args[2], CODEX_SCRIPT);
  assert.equal(runs[0].args[3], target.path);
  runs[0].done(sayJson({ ...SUMMARY, unit: "tokens", totals: { ...SUMMARY.totals, write5m: 0, write1h: 0, cost: null }, costs: null,
    main: { tokens: 900000, cost: null }, sub: { files: 0, requests: 0, tokens: 0, cost: null }, writes: [], outputs: SUMMARY.outputs.map((row) => ({ ...row, cost: null })),
    hints: { cold: null }, known: { ...SUMMARY.known, write: false }, model: "gpt-test-1", context: 129200, window: 258400, ttl: null, cacheFrom: null, rewrite: null }));
  await h.settle();
  // The window is the rollout's, and where Codex compacts and whether its cache is kept aren't
  // known. Its rollout names no cache writes: not a zero.
  const drawn = popup.render(h.cx);
  assert.equal(textOf(one(drawn, "agent-context")), "Contexticompaction point unknown129K/ 258K");
  assert.equal(textOf(one(drawn, "agent-cache-state")), "Whether it's kept: unknown");
  assert.deepEqual(find(drawn, "agent-fresh-part-").map(textOf), ["Write–", "Output99K", "Input1K"]);
  assert.equal(find(drawn, "agent-fresh-band-write").length, 0, "no share of the band");
  assert.deepEqual([find(drawn, "agent-bar-write-").length, textOf(one(drawn, "agent-scale-write"))], [0, "Cache writeunrecorded"]);
  assert.equal(textOf(one(drawn, "agent-list-write-empty")), "Not in this agent's record");
  assert.equal(one(drawn, "agent-chart~title").calls.tooltip[0].split("\n").at(-1), "↓: read the bars by keyboard · ←/→: move · ↑: back to the tabs", "one row to walk: no ↑/↓");
  assert.ok(!textOf(one(drawn, "agent-popup-body")).includes("$"));
  popup.close();
  popup.close();
}

// An agent whose records aren't read: no record to sum up; one run only learns whether node runs
// here, and the tab says it doesn't read that agent's records.
{
  runs = [];
  const { popup, h } = openPopup({ props: { ...spec.props, target: { none: { key: "status.agent.unread", args: { name: "Pi" } } } } });
  await h.after0();
  assert.equal(runs.length, 1);
  assert.notEqual(runs[0].args[2], SESSION_SCRIPT);
  runs[0].done(sayJson({}));
  await h.settle();
  assert.equal(textOf(one(popup.render(h.cx), "agent-popup-line")), "This tab doesn't read Pi records");
  clock += 2 * REREAD_MS;
  await h.tick();
  assert.equal(runs.length, 1);
  popup.close();
}

// Past its time by the copy's clock: the reason in place of the summary. An answer that comes
// after the popup closed is dropped.
{
  runs = [];
  let ring = null;
  const wait = (_ms, fn) => { ring = fn; return () => {}; };
  const { popup, h } = openPopup(spec, "en", wait);
  await h.after0();
  ring();
  await h.settle();
  assert.equal(textOf(one(popup.render(h.cx), "agent-popup-line")), "The session summary took over 20 s");
  helperRuns()[0].done(sayJson(SUMMARY));
  await h.settle();
  clock += REREAD_MS;
  await h.tick();
  assert.equal(helperRuns().length, 2);
  const notified = h.notified;
  popup.close();
  helperRuns()[1].done(sayJson(SUMMARY));
  await h.settle();
  assert.equal(h.notified, notified, "the late answer draws nothing");
  assert.equal(popup.kept, null);
}

// Opened again on a session whose remembered summary fills the tab (three rows in each list), and
// the first run goes past its time: the reason shows first in the tab, in the warning color, above
// the summary, so the body's fixed height can't cut it off; why, in its tooltip.
{
  forgetPopupMemory();
  runs = [];
  const before = openPopup(spec);
  await before.h.after0();
  helperRuns()[0].done(sayJson(FULL_SUMMARY));
  await before.h.settle();
  before.popup.close();

  runs = [];
  let ring = null;
  const wait = (_ms, fn) => { ring = fn; return () => {}; };
  const { popup, h } = openPopup(spec, "en", wait);
  await h.after0();
  ring();
  await h.settle();
  const drawn = popup.render(h.cx);
  const body = one(drawn, "agent-popup-body");
  assert.equal(find(body, "agent-list-output-tokens-").length, 3, "the summary is the full one remembered");
  const note = one(body, "agent-note");
  assert.equal(textOf(note), "Reading again failed · showing the last summary");
  assert.deepEqual([note.calls.tooltip, note.calls.text_color], [["The session summary took over 20 s"], [COLORS.ansi3]]);
  assert.equal(body.children.map(view)[0], note, "the reason comes first in the tab");
  popup.close();
}

// More accounts than the tab is tall: nine Claude folders, each with a limit. The limits come
// first, then the header row and the sums; all of them and the notes under them scroll, with a
// scrollbar laid over the area.
{
  const folder = (i) => "/home/someone/.claude-" + i;
  const many = { ...USAGE, accounts: Array.from({ length: 9 }, (_, i) => ({ ...USAGE.accounts[0], path: folder(i) })) };
  const limits = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [folder(i), { at: clock, limits: { windows: [{ id: "5h", used: 0.2, resetsAt: null }], plan: "Max", fetchedAt: clock }, fail: null }]));
  const body = accountsModel({ noNode: null, usage: { at: clock, usage: many, fail: null, why: null }, limits, home: "/home/someone" }, translator("en"), clock);
  const drawn = agentPopupElement(COLORS, { head: popupHead(spec.props.head, null, translator("en")), icon: spec.props.head, tabs: agentTabs("accounts", null, translator("en")), body }, null, () => {});
  const tab = one(drawn, "agent-accounts");
  const area = one(drawn, "agent-accounts-rows");
  assert.ok(area, "the rows sit in their own area");
  assert.deepEqual(area.calls.overflow_y_scroll, []);
  assert.deepEqual(find(area, "agent-model-sums-").length, USAGE.models.length);
  assert.equal(textOf(one(area, "agent-limit-head-8")), "~/.claude-8Max", "fresh values: no age");
  assert.equal(one(area, "agent-limit-head-8").calls.tooltip[0], "Claude Code · ~/.claude-8 · Max plan · as of 0 seconds ago", "the whole line in words, which a long name cuts");
  assert.deepEqual(one(area, "agent-limit-account-8").calls.border, [1], "an account a card");
  assert.ok(one(area, "agent-accounts-foot-start"), "the notes scroll with the rows");
  const order = area.children.map(view).map((node) => node?.calls.id?.[0]);
  assert.deepEqual(order.slice(0, 2), ["agent-limits", "agent-accounts-table"], "the limits above the sums");
  const bars = find(tab, "").filter((node) => node.kind === "scrollbar");
  assert.deepEqual(bars.map((node) => node.arg), ["agent-accounts-rows"]);
}

// A limit's row: the window's name, the bar, the share left, the words of running out when the
// forecast says so, and the reset by its day, the whole reading in its tooltip; from 25% and 10% left
// the Status bar's colors on the bar and the share, the accent above; running out in the warning
// color. Past its reset: a dash and "reset", muted, and no groove, apart from a window with nothing
// left. A stale account says how old its values are. In en and ko the longest row fits its card.
{
  const MIN = 60000;
  for (const lang of ["en", "ko"]) {
    const tr = translator(lang);
    const windows = [{ id: "5h", used: 0.92, resetsAt: clock + 150 * MIN }, { id: "7d", used: 0.3, resetsAt: clock + (23 * 60 + 59) * MIN }, { id: "5h", used: 0.5, resetsAt: clock - MIN },
      { id: "1d", used: 1, resetsAt: clock + 150 * MIN }];
    // The model's own 7-day limit read with 23 hours 59 minutes left at 87%: a forecast of running
    // out in hours and minutes, the longest words a row holds.
    const scoped = [{ id: "7d", model: "Sonnet", used: 0.87, resetsAt: clock + (23 * 60 + 59) * MIN }];
    const limits = { "/home/someone/.claude": { at: clock, limits: { windows, scoped, plan: "Ultra", fetchedAt: clock }, fail: null },
      "/home/someone/.claude-old": { at: clock, limits: { windows: [{ id: "5h", used: 0.95, resetsAt: clock + 90 * MIN }], plan: null, fetchedAt: clock - 60 * MIN }, fail: null } };
    const usage = { ...USAGE, accounts: [USAGE.accounts[0], { ...USAGE.accounts[0], path: "/home/someone/.claude-old" }] };
    const body = accountsModel({ noNode: null, usage: { at: clock, usage, fail: null, why: null }, limits, home: "/home/someone" }, tr, clock);
    const drawn = agentPopupElement(COLORS, { head: popupHead(spec.props.head, null, tr), icon: spec.props.head, tabs: agentTabs("accounts", null, tr), body }, null, () => {});
    // The room in a card's row: the popup less the area's and the card's padding and border, as drawn.
    const area = one(drawn, "agent-accounts-rows"), box = one(drawn, "agent-limit-account-0");
    const width = AGENT_POPUP.width - 2 * area.calls.px[0] - 2 * box.calls.px[0] - 2 * box.calls.border[0];
    const title = one(drawn, "agent-limits~title");
    assert.deepEqual([textOf(title), title.calls.tooltip[0]], [tr("status.usage.limitsTitle") + "i", tr("status.usage.limitsHint")], "how the forecasts are made, behind the i");
    assert.deepEqual([textOf(one(drawn, "agent-limit-plan-0")), find(drawn, "agent-limit-age-0").length], ["Ultra", 0], "the plan in its pill; fresh values say no age");
    assert.equal(textOf(one(drawn, "agent-limit-age-1")), tr("status.usage.ago", { age: tr("status.ageHours", { n: 1 }) }), "an hour old: stale, so it says so");
    const out = one(drawn, "agent-limit-0-0");
    assert.equal(textOf(one(out, "agent-limit-name-0-0")), lang === "en" ? "5-hour" : "5시간");
    assert.equal(textOf(one(out, "agent-limit-percent-0-0")), "8%");
    assert.deepEqual(one(out, "agent-limit-percent-0-0").calls.text_right, []);
    assert.deepEqual(one(out, "agent-limit-fill-0-0").calls.bg, [COLORS.ansi1]);
    assert.deepEqual(one(out, "agent-limit-fill-0-0").calls.w, ["8%"]);
    assert.deepEqual(one(out, "agent-limit-percent-0-0").calls.text_color, [COLORS.ansi1]);
    // 150 of 300 minutes gone at 92%: all of it 163.04 minutes after the start, minutes rounded up.
    assert.equal(textOf(one(out, "agent-limit-out-0-0")), tr("status.usage.runsOut", { time: tr("status.usage.spanMinutes", { m: 14 }) }));
    assert.deepEqual(one(out, "agent-limit-out-0-0").calls.text_color, [COLORS.ansi3]);
    assert.equal(textOf(one(out, "agent-limit-reset-0-0")), resetTime(clock + 150 * MIN, clock, tr));
    assert.ok(out.calls.tooltip[0].startsWith(lang === "en" ? "5-hour 8% left · " : "5시간 8% 남음 · "), out.calls.tooltip[0]);
    const calm = one(drawn, "agent-limit-0-1");
    assert.deepEqual([one(calm, "agent-limit-fill-0-1").calls.bg, one(calm, "agent-limit-percent-0-1").calls.text_color], [[COLORS.accent], [COLORS.accent]]);
    // 6 days and 1 minute of 7 gone at 30%: 35% used by the reset, 65% left, in the tooltip only.
    assert.equal(find(calm, "agent-limit-out-").length, 0, "no running out, no words in the row");
    assert.ok(calm.calls.tooltip[0].endsWith(tr("status.usage.atReset", { percent: 65 })), calm.calls.tooltip[0]);
    assert.equal(textOf(one(drawn, "agent-limit-name-0-2")), "Sonnet");
    const past = one(drawn, "agent-limit-0-3");
    assert.deepEqual([find(past, "agent-limit-fill-").length, textOf(one(past, "agent-limit-percent-0-3")), textOf(one(past, "agent-limit-reset-0-3"))],
      [0, "—", tr("status.usage.wasReset")], "past the reset: no fill, a dash and the words for a reset");
    const track = one(past, "agent-limit-bar-0-3");
    assert.deepEqual([Boolean(track), track?.calls.flex_1, track?.calls.bg], [true, [], undefined], "the bar's room stays, with no groove");
    // A window with nothing left: an empty groove, 0% in the bad color, apart from the one past its reset.
    const spent = one(drawn, "agent-limit-0-4");
    assert.deepEqual([find(spent, "agent-limit-fill-").length, one(spent, "agent-limit-bar-0-4").calls.bg, textOf(one(spent, "agent-limit-percent-0-4")), one(spent, "agent-limit-percent-0-4").calls.text_color],
      [0, [COLORS.border], "0%", [COLORS.ansi1]], "nothing left: the groove, empty, and 0%");
    const robot = find(one(drawn, "agent-limit-head-0"), "").filter((n) => n.kind === "svg" || n.kind === "image").map((n) => n.arg);
    assert.deepEqual(robot, [STATUS_ICONS.model], "no icon kept: the card's line starts with the robot");
    assert.deepEqual([one(past, "agent-limit-name-0-3").calls.text_color, one(past, "agent-limit-percent-0-3").calls.text_color], [[COLORS.muted], [COLORS.muted]]);
    assert.equal(past.calls.tooltip[0], [lang === "en" ? "5-hour" : "5시간", tr("status.usage.before", { percent: 50 }), tr("status.usage.sinceReset")].join(" · "));
    assert.equal(past.calls.tooltip[0], lang === "en" ? "5-hour · 50% left before the reset · use since the reset unknown" : "5시간 · 초기화 전 50% 남음 · 초기화 이후 사용량 미확인");
    assert.equal(find(drawn, "agent-limit-out-1-0").length, 0, "may have run out: in the tooltip only");
    // The widest rows: the fixed columns, the words of running out, the bar at its least, and the gaps.
    for (const key of ["0-0", "0-2"]) {
      const row = one(drawn, "agent-limit-" + key);
      const parts = row.children.map(view);
      const used = parts.reduce((sum, part) => sum + (part.calls.w && typeof part.calls.w[0] === "number" ? part.calls.w[0] : part.calls.flex_1 ? 40 : textWidth(textOf(part), 12.8)), 0) + row.calls.gap[0] * (parts.length - 1);
      assert.ok(used <= width, lang + " " + key + ": " + used + " px of " + width);
    }
    // The longest reset words fit their column.
    const longest = [resetTime(new Date(2026, 11, 22, 6, 56).getTime(), new Date(2026, 11, 21, 9).getTime(), tr), resetTime(new Date(2026, 11, 28, 6, 56).getTime(), new Date(2026, 11, 21, 9).getTime(), tr)];
    const resetW = one(drawn, "agent-limit-reset-0-0").calls.w[0];
    for (const words of longest) assert.ok(textWidth(words, 11.5) <= resetW, lang + ": " + words + " is " + textWidth(words, 11.5) + " px in " + resetW);
    assert.ok(textWidth(tr("status.usage.window.week"), 12.8) <= one(drawn, "agent-limit-name-0-0").calls.w[0], lang + ": the week's name fits");
  }
}

// Opened from the Status bar's limits item (props.tab "accounts"): the popup starts on Accounts,
// and its first tick lists the account folders, runs the index and reads the Claude account's
// limits, as a press on the tab does; the session summary doesn't run.
{
  forgetPopupMemory();
  // A run an earlier scene left out holds this computer's helper (node-helper.js busy): answered.
  for (const run of runs) run.done({ code: 1, stdout: "", stderr: "done" });
  await new Promise((done) => setTimeout(done, 0));
  runs = [];
  execs = [];
  const { popup, h } = openPopup({ props: { ...spec.props, tab: "accounts" } });
  const first = popup.render(h.cx);
  assert.deepEqual(find(first, "agent-tab-").filter((n) => n.calls.aria_selected?.[0]).map((n) => n.calls.id[0]), ["agent-tab-accounts"]);
  assert.ok(one(first, "agent-popup-skeleton"), "Accounts' places, faint, before its first answer");
  await h.after0();
  assert.equal(indexRuns().length, 1);
  // The sums are drawn as soon as the index answers, while the limits are still being read.
  limitsHeld = [];
  const notified = h.notified;
  indexRuns()[0].done(sayJson(USAGE));
  for (let i = 0; i < 5 && !limitsHeld.length; i++) await new Promise((done) => setTimeout(done, 0));
  assert.equal(limitsHeld.length, 1, "the limits being read");
  assert.ok(h.notified > notified, "drawn before the limits answer");
  assert.ok(one(popup.render(h.cx), "agent-model-sums-0"));
  limitsHeld.pop()({ code: 0, stdout: limitsOut, stderr: "" });
  limitsHeld = null;
  await h.settle();
  assert.deepEqual(execs.filter((one) => one[1][1].startsWith("f=$1")).map((one) => one[1][3]), ["/home/someone/.claude.json"]);
  assert.equal(helperRuns().length, 0, "no session summary");
  assert.ok(one(popup.render(h.cx), "agent-model-sums-0"));
  popup.close();
  forgetPopupMemory();
}

// An earlier popup kept this session's summary, and the session went on since. Opened on Accounts,
// which doesn't read the summary again, the header sums up the bar's head, not the summary kept.
// This session draws the summary kept, and the header with it, until its own read replaces both.
{
  forgetPopupMemory();
  for (const run of runs) run.done({ code: 1, stdout: "", stderr: "done" });
  await new Promise((done) => setTimeout(done, 0));
  runs = [];
  const before = openPopup(spec);
  await before.h.after0();
  helperRuns()[0].done(sayJson(SUMMARY));
  await before.h.settle();
  const keptTotal = textOf(one(before.popup.render(before.h.cx), "agent-popup-total"));
  assert.equal(keptTotal, "1M tokens · $6.50");
  before.popup.close();

  runs = [];
  const head = { ...spec.props.head, tokens: 2100000, cost: 0.45 };
  const { popup, h } = openPopup({ props: { ...spec.props, tab: "accounts", head } });
  const total = () => textOf(one(popup.render(h.cx), "agent-popup-total"));
  assert.equal(total(), "2.1M tokens · $0.45", "the bar's, not the summary kept");
  press(find(popup.render(h.cx), "agent-tab-session")[0], h);
  assert.equal(helperRuns().length, 1, "This session reads the summary again");
  assert.equal(total(), keptTotal, "the summary the tab draws");
  helperRuns()[0].done(sayJson({ ...SUMMARY, stamp: "77:9900:1:0:0:0", totals: { ...SUMMARY.totals, tokens: 2200000, cost: 7 } }));
  await h.settle();
  assert.equal(total(), "2.2M tokens · $7.00");
  press(find(popup.render(h.cx), "agent-tab-accounts")[0], h);
  assert.equal(total(), "2.2M tokens · $7.00", "this popup's own read, on any tab");
  popup.close();
  for (const run of runs) run.done({ code: 1, stdout: "", stderr: "done" });
  await new Promise((done) => setTimeout(done, 0));
  forgetPopupMemory();
}

// Open on Accounts while a limit's forecast says it runs out and then its window resets: the tick
// draws the tab again once at each, as nothing is read then; a clock set back before a draw sets
// the time again.
{
  forgetPopupMemory();
  runs = [];
  execs = [];
  const MIN = 60000, was = clock;
  limitsOut = "@@usage\n" + JSON.stringify({ cachedUsageUtilization: { fetchedAtMs: clock - MIN, utilization: { five_hour: { utilization: 90, resets_at: iso(clock + 60 * MIN) } } } }, null, 2).split("\n").slice(1, -1).join("\n") + "\n";
  const { popup, h } = openPopup({ props: { ...spec.props, tab: "accounts" } });
  await h.after0();
  indexRuns()[0].done(sayJson(USAGE));
  await h.settle();
  const forecast = () => one(popup.render(h.cx), "agent-limit-0-0").calls.tooltip[0].split(" · ").pop();
  assert.equal(textOf(one(popup.render(h.cx), "agent-limit-out-0-0")), "runs out in about 26m");
  assert.match(forecast(), /^runs out in about 26m$/);
  // 239 of 300 minutes gone at 90% when read: all of it 265.56 minutes after the start.
  const out = was - 240 * MIN + 239 * MIN / 0.9, reset = was + 60 * MIN;
  const at = (ms) => { clock = ms; const notified = h.notified; popup.tick(h.cx); return h.notified - notified; };
  assert.equal(at(out - 1000), 0, "before the forecast's time");
  assert.equal(at(out + 1000), 1, "past it");
  assert.equal(at(out + 2000), 0, "once");
  assert.equal(forecast(), "may have run out by now");
  assert.equal(find(popup.render(h.cx), "agent-limit-out-").length, 0, "no longer said in the row");
  // Read a minute before the popup opened: the card turns stale LIMITS_STALE_MS after that, while
  // an index run the ticks started since goes on.
  const stale = was - MIN + LIMITS_STALE_MS + 1;
  assert.equal(at(stale - 1), 0, "not yet stale");
  assert.equal(popup.running, true, "a read goes on");
  assert.equal(at(stale), 1, "stale: drawn again");
  assert.equal(textOf(one(popup.render(h.cx), "agent-limit-age-0")), "30 minutes ago");
  assert.equal(at(stale + 1000), 0, "once");
  assert.equal(at(reset - 1000), 0, "before the reset");
  assert.equal(at(reset), 1, "at the reset");
  assert.equal(textOf(one(popup.render(h.cx), "agent-limit-reset-0-0")), "reset");
  assert.equal(forecast(), "use since the reset unknown");
  assert.equal(at(reset + 60 * MIN), 0, "nothing left to change");
  clock = out - 5000;
  assert.match(forecast(), /^runs out in /, "the clock set back");
  assert.equal(at(out + 1000), 1, "drawn again past the forecast's time");
  popup.close();
  for (const run of runs) run.done({ code: 1, stdout: "", stderr: "done" });
  await new Promise((done) => setTimeout(done, 0));
  clock = was;
  limitsOut = "@@usage\n";
  forgetPopupMemory();
}

// The resets' day words go by the mod's calendar: at its local midnight the tab is drawn again
// once, though the helper's day (usage.ends, in another time zone here) ends hours later and an
// index run goes on.
{
  forgetPopupMemory();
  runs = [];
  execs = [];
  const MIN = 60000, was = clock;
  const midnight = dayEnd(clock), reset = midnight + 60 * MIN;
  limitsOut = "@@usage\n" + JSON.stringify({ cachedUsageUtilization: { fetchedAtMs: clock - LIMITS_STALE_MS - MIN, utilization: { seven_day: { utilization: 10, resets_at: iso(reset) } } } }, null, 2).split("\n").slice(1, -1).join("\n") + "\n";
  const { popup, h } = openPopup({ props: { ...spec.props, tab: "accounts" } });
  await h.after0();
  indexRuns()[0].done(sayJson({ ...USAGE, ends: midnight + 9 * 60 * MIN }));
  await h.settle();
  const time = () => textOf(one(popup.render(h.cx), "agent-limit-reset-0-0"));
  const tr = translator("en");
  assert.equal(time(), resetTime(reset, clock, tr));
  assert.ok(time().startsWith("tomorrow "), time());
  const at = (ms) => { clock = ms; const notified = h.notified; popup.tick(h.cx); return h.notified - notified; };
  assert.equal(at(midnight - 1000), 0, "before midnight");
  assert.equal(popup.running, true, "a read goes on");
  assert.equal(at(midnight), 1, "at the mod's midnight");
  assert.equal(time(), resetTime(reset, midnight, tr));
  assert.ok(time().startsWith("today "), time());
  assert.equal(at(midnight + 1000), 0, "once");
  popup.close();
  for (const run of runs) run.done({ code: 1, stdout: "", stderr: "done" });
  await new Promise((done) => setTimeout(done, 0));
  clock = was;
  limitsOut = "@@usage\n";
  forgetPopupMemory();
}

// Two agents' Unknown model rows before Herdr's icons come, or when they never do: the same robot,
// so each name starts with its agent's short name; each row's tooltip names the agent in full and
// says what the tokens are. With the icons the names are the words alone.
{
  const tr = translator("en");
  const usage = { ...USAGE, models: [modelRow("claude", null, [0, 0, 0, 3000]), modelRow("codex", null, [0, 0, 0, 8000])] };
  const draw = (marks) => agentPopupElement(COLORS, { head: popupHead(spec.props.head, null, tr), icon: spec.props.head, tabs: agentTabs("accounts", null, tr),
    body: accountsModel({ noNode: null, usage: { at: clock, usage, fail: null, why: null }, limits: null, home: "/home/someone" }, tr, clock), marks }, null, () => {});
  const bare = draw({});
  assert.deepEqual(find(bare, "agent-model-sums-").map(textOf), ["Claude · Unknown model–––3K", "Codex · Unknown model–––8K"]);
  assert.deepEqual(find(bare, "agent-name-").map((n) => n.calls.tooltip[0]), [
    "Claude Code · " + tr("status.usage.unknownModelWhy"), "Codex · " + tr("status.usage.unknownModelWhy")]);
  const marked = draw({ claude: { icon: "icons/claude.svg", tint: true }, codex: { icon: "icons/codex.png", tint: false } });
  assert.deepEqual(find(marked, "agent-model-sums-").map(textOf), ["Unknown model–––3K", "Unknown model–––8K"]);
  assert.equal(find(marked, "agent-name-").length, 2, "the tooltips stay");
}

// A popup closed before Herdr answers its ask for the icons keeps nothing of the answer; of two
// popups' asks answered out of order, the newer ask's answer stays.
{
  forgetPopupMemory();
  runs = [];
  const asks = [];
  knownAnswer = () => new Promise((done) => asks.push(done));
  const program = (icon) => [{ key: "claude", name: "Claude Code", icon, tint: true, run: ["claude"], installed: true }];
  const a = openPopup({ props: { ...spec.props, tab: "accounts" } });
  await a.h.after0();
  a.popup.close();
  const b = openPopup({ props: { ...spec.props, tab: "accounts" } });
  await b.h.after0();
  assert.equal(asks.length, 2);
  asks[0](program("icons/old.svg"));
  await new Promise((done) => setTimeout(done, 0));
  assert.deepEqual(agentMarks(), {}, "the closed popup's answer isn't kept");
  // Popup c asks after b; b's answer comes last and is older.
  const c = openPopup({ props: { ...spec.props, tab: "accounts" } });
  await c.h.after0();
  asks[2](program("icons/new.svg"));
  await new Promise((done) => setTimeout(done, 0));
  asks[1](program("icons/older.svg"));
  await new Promise((done) => setTimeout(done, 0));
  assert.deepEqual(agentMarks(), { claude: { icon: "icons/new.svg", tint: true } }, "the newer ask's answer stays");
  b.popup.close();
  c.popup.close();
  knownAnswer = null;
  for (const run of runs) run.done({ code: 1, stdout: "", stderr: "done" });
  await new Promise((done) => setTimeout(done, 0));
  forgetPopupMemory();
}

// Before the first answer, the faint blocks take the tab's shape: limits, then the header and the
// model rows, at the tab's height; each part as tall as the part it stands for in a tab with one
// account of two windows and three model rows, so nothing moves when that answer comes.
{
  const tr = translator("en");
  const frame = (body) => agentPopupElement(COLORS, { head: popupHead(spec.props.head, null, tr), icon: spec.props.head, tabs: agentTabs("accounts", null, tr), body }, null, () => {});
  const skeleton = one(frame({ kind: "skeleton", shape: "accounts" }), "agent-popup-skeleton");
  const drawn = one(frame(accountsModel({ noNode: null, usage: { at: clock, usage: USAGE, fail: null, why: null }, limits: null, home: "/home/someone" }, tr, clock)), "agent-accounts");
  assert.deepEqual(skeleton.calls.h, drawn.calls.h);
  assert.deepEqual(skeleton.children.map(view).map((node) => node.calls.id?.[0]), ["agent-skeleton-limits", "agent-skeleton-table"]);
  assert.equal(find(skeleton, "agent-skeleton-limit-").length, 2, "an account's two windows");
  assert.equal(textOf(skeleton), "");
  const three = { ...USAGE, accounts: [0, 1, 2].map((i) => ({ ...USAGE.accounts[0], path: "/home/someone/.claude-" + i })),
    models: [...USAGE.models, modelRow("claude", "claude-sonnet-5-5", [0, 0, 1, 1])] };
  const two = { "/home/someone/.claude-0": { at: clock, limits: { windows: [{ id: "5h", used: 0.2, resetsAt: clock + 3600000 }, { id: "7d", used: 0.5, resetsAt: clock + 86400000 }], plan: "Max", fetchedAt: clock }, fail: null } };
  const answered = one(frame(accountsModel({ noNode: null, usage: { at: clock, usage: three, fail: null, why: null }, limits: two, home: "/home/someone" }, tr, clock)), "agent-accounts-rows");
  const heights = (el) => el.children.map(view).filter(Boolean).slice(0, 2).map((part) => heightOf(part));
  assert.deepEqual(heights(skeleton), heights(answered));
}

// What a popup leaves the next one of Today and Accounts: the last good index answer, for the
// account folders chosen when it was read, drawn by the next popup at once while the folders
// chosen, the account folders found and the local day are still the same.
{
  // The run the last popup left past its time ends, so the helper takes the next.
  for (const one of runs) one.done(sayJson(SUMMARY));
  await new Promise((done) => setTimeout(done, 0));
  forgetPopupMemory();
  const dayOf = (ms) => new Date(ms).toLocaleDateString("sv-SE");
  const sums = (tokens) => ({ ...USAGE, today: dayOf(clock), ends: dayEnd(clock), total: [tokens, 4.5, 0], days: [[tokens, tokens / 1e6, 0]] });
  const settingsFile = dirname(usageIndexFile()) + "/settings.json";
  const choose = async (folders) => {
    if (folders) files[settingsFile] = JSON.stringify({ accountFolders: folders });
    else delete files[settingsFile];
    await loadChoices();
  };
  const { compact } = await import("../logic/status-face.js");
  const total = (el) => (one(el, "agent-today-total") ? textOf(one(el, "agent-today-total")) : null);
  const later = () => new Promise((done) => setTimeout(done, 0));
  // A popup on Today, its session summary answered; first: its first draw after the press.
  // refuse: the host refuses the timers that draw sets.
  const openToday = async ({ refuse = false } = {}) => {
    runs = [];
    const { popup, h } = openPopup(spec);
    await h.after0();
    helperRuns()[0].done(sayJson(SUMMARY));
    await h.settle();
    h.refuse = refuse;
    press(find(popup.render(h.cx), "agent-tab-today")[0], h);
    return { popup, h, first: popup.render(h.cx) };
  };
  const seed = async (tokens) => {
    const { popup, h } = await openToday();
    await later();
    indexRuns()[0].done(sayJson(sums(tokens)));
    await h.settle();
    assert.equal(total(popup.render(h.cx)), compact(tokens) + " tok");
    popup.close();
  };

  // Nothing kept: the faint blocks.
  {
    const { popup, first } = await openToday();
    assert.equal(total(first), null);
    assert.ok(one(first, "agent-popup-skeleton"));
    popup.close();
    await later();
  }

  // A failed run keeps the sums the popup before read, with the reason; the failure isn't kept.
  await seed(1200000);
  {
    const { popup, h, first } = await openToday();
    assert.equal(total(first), "1.2M tok");
    await later();
    indexRuns()[0].done({ code: 1, stdout: "", stderr: "boom" });
    await h.settle();
    const drawn = popup.render(h.cx);
    assert.equal(total(drawn), "1.2M tok");
    assert.match(textOf(one(drawn, "agent-usage-note")), /^Showing the last index\. /);
    popup.close();
    const next = await openToday();
    assert.equal(total(next.first), "1.2M tok");
    assert.equal(find(next.first, "agent-usage-note").length, 0, "the failure stays with the popup that met it");
    next.popup.close();
    await later();
  }

  // Other folders chosen: nothing of the others drawn, at opening or while a run goes; a run
  // asked before the change is dropped and the next tick reads again for the new folders.
  {
    await choose({ add: ["/home/someone/.claude-work"] });
    const other = await openToday();
    assert.equal(total(other.first), null, "kept for other folders");
    assert.ok(one(other.first, "agent-popup-skeleton"));
    other.popup.close();
    await later();
    await choose(null);
    const { popup, h, first } = await openToday();
    assert.equal(total(first), "1.2M tok", "the same folders again");
    await later();
    assert.equal(indexRuns().length, 1);
    await choose({ add: ["/home/someone/.claude-work"] });
    assert.equal(total(popup.render(h.cx)), null, "dropped as soon as the folders change");
    indexRuns()[0].done(sayJson(sums(3400000)));
    await h.settle();
    assert.equal(total(popup.render(h.cx)), null, "an answer for the folders before is dropped");
    await h.tick();
    assert.equal(indexRuns().length, 2, "read again at once for the folders now");
    indexRuns()[1].done(sayJson(sums(5600000)));
    await h.settle();
    assert.equal(total(popup.render(h.cx)), "5.6M tok");
    popup.close();
    await later();
    await choose(null);
    const back = await openToday();
    assert.equal(total(back.first), null, "what was kept last is for the other folders");
    back.popup.close();
    await later();
  }

  // The account folders found differ from those the kept sums are for: dropped once the list is
  // read, faint blocks until the new answer.
  await seed(1200000);
  {
    found = FOUND + "found\t/home/someone/.claude-2\t/home/someone/.claude-2\t/home/someone/.claude-2/sessions\t/home/someone/.claude-2/projects\n";
    const { popup, h, first } = await openToday();
    assert.equal(total(first), "1.2M tok");
    const notified = h.notified;
    await later();
    assert.ok(h.notified > notified, "drawn again once the list is read, before the index answers");
    assert.equal(recallUsage(), null, "dropped from the memory too, so no later popup draws it");
    const listed = popup.render(h.cx);
    assert.equal(total(listed), null, "another list of account folders");
    assert.ok(one(listed, "agent-popup-skeleton"));
    indexRuns()[0].done(sayJson(sums(2400000)));
    await h.settle();
    assert.equal(total(popup.render(h.cx)), "2.4M tok");
    popup.close();
    found = FOUND;
    await later();
  }

  // A first read of the limits that fails stands on the limits an earlier popup kept: they are
  // drawn with the reason in this popup, and kept as they were for the next.
  await seed(1200000);
  {
    const good = { at: clock, limits: { windows: [{ id: "5h", used: 0.4, resetsAt: clock + 3600000 }], plan: "Max", fetchedAt: clock - 60000 }, fail: null };
    rememberUsage({ ...recallUsage(), limits: { "/home/someone/.claude": good } });
    const { popup, h } = await openToday();
    press(find(popup.render(h.cx), "agent-tab-accounts")[0], h);
    await later();
    indexRuns()[0].done(sayJson(sums(1200000)));
    await h.settle();
    const drawn = popup.render(h.cx);
    assert.equal(find(drawn, "agent-limit-percent-0-0").map(textOf)[0], "60%", "the limits kept, though this popup's read of them failed");
    const account = one(drawn, "agent-limit-account-0");
    const [rows, reason] = account.children.slice(-2).map(view);
    assert.deepEqual([rows.calls.id[0], reason.calls.id[0].startsWith("agent-limit-fail-0")], ["agent-limit-rows-0", true], "the reason under the values");
    assert.equal(reason.calls.tooltip[0], textOf(reason), "the reason whole in its tooltip, with values too");
    assert.equal(textOf(one(drawn, "agent-limit-fail-0")), "Claude Code left no usage in /home/someone/.claude.json");
    assert.deepEqual(recallUsage().limits, { "/home/someone/.claude": good });
    popup.close();
    await later();
  }

  // The first popup's index run failed and its limits read didn't: the next popup's first read of
  // the limits stands on them, though no index answer was kept beside them.
  forgetPopupMemory();
  {
    limitsOut = "@@usage\n" + JSON.stringify({ cachedUsageUtilization: { fetchedAtMs: clock - 60000, utilization: { five_hour: { utilization: 40, resets_at: iso(clock + 3600000) } } } }, null, 2).split("\n").slice(1, -1).join("\n") + "\n";
    const { popup, h } = await openToday();
    press(find(popup.render(h.cx), "agent-tab-accounts")[0], h);
    await later();
    indexRuns()[0].done({ code: 1, stdout: "", stderr: "boom" });
    await h.settle();
    assert.equal(recallUsage(), null, "no index answer kept");
    popup.close();
    await later();
  }
  {
    limitsOut = "@@usage\n";
    const { popup, h } = await openToday();
    press(find(popup.render(h.cx), "agent-tab-accounts")[0], h);
    await later();
    indexRuns()[0].done(sayJson(sums(1200000)));
    await h.settle();
    const drawn = popup.render(h.cx);
    assert.equal(find(drawn, "agent-limit-percent-0-0").map(textOf)[0], "60%", "the limits the popup before read, though this popup's read of them failed");
    assert.equal(textOf(one(drawn, "agent-limit-fail-0")), "Claude Code left no usage in /home/someone/.claude.json");
    popup.close();
    await later();
  }
  forgetPopupMemory();

  // The account folder is gone when Today lists the folders, then a folder of another account is at
  // the same path: the limits read before it went aren't that account's, so a failed read of them
  // shows its reason alone.
  {
    const accounts = async () => {
      const { popup, h } = await openToday();
      press(find(popup.render(h.cx), "agent-tab-accounts")[0], h);
      await later();
      indexRuns()[0].done(sayJson(sums(1200000)));
      await h.settle();
      const drawn = popup.render(h.cx);
      popup.close();
      await later();
      return find(drawn, "agent-limit-percent-0-0").map(textOf);
    };
    limitsOut = "@@usage\n" + JSON.stringify({ cachedUsageUtilization: { fetchedAtMs: clock - 60000, utilization: { five_hour: { utilization: 40, resets_at: iso(clock + 3600000) } } } }, null, 2).split("\n").slice(1, -1).join("\n") + "\n";
    assert.deepEqual(await accounts(), ["60%"]);
    limitsOut = "@@usage\n";
    assert.deepEqual(await accounts(), ["60%"], "the same account's, kept over a failed read");
    found = FOUND.replaceAll("/.claude", "/.claude-2");
    const { popup, h } = await openToday();
    await later();
    indexRuns()[0].done(sayJson(sums(1200000)));
    await h.settle();
    popup.close();
    await later();
    found = FOUND;
    assert.deepEqual(await accounts(), [], "not the limits of the account that was there before");
  }
  forgetPopupMemory();

  // The clock set back after the day's timer was set: the timer rings before the day ends, and the
  // draw it asks for sets it again for what is left of the day.
  await seed(1200000);
  {
    const was = clock;
    const { popup, h } = await openToday();
    await later();
    const ends = dayEnd(clock);
    const atEnd = h.timers.filter((one) => one.after === ends - clock);
    assert.equal(atEnd.length, 1);
    clock = ends - 60000;
    atEnd[0].fn(h.cx);
    assert.equal(total(popup.render(h.cx)), "1.2M tok", "the day hasn't ended");
    assert.equal(h.timers.filter((one) => one.after === 60000).length, 1, "set again for the minute left");
    indexRuns()[0].done(sayJson(sums(1200000)));
    await h.settle();
    popup.close();
    clock = was;
  }

  // Another local day: not drawn, and read at once.
  await seed(1200000);
  {
    clock += 86400000;
    const { popup, h, first } = await openToday();
    assert.equal(total(first), null, "yesterday's sums");
    assert.ok(one(first, "agent-popup-skeleton"));
    await later();
    indexRuns()[0].done(sayJson(sums(800000)));
    await h.settle();
    assert.equal(total(popup.render(h.cx)), "800K tok");
    popup.close();
  }

  // Open across midnight while a run goes: the sums drawn are drawn again once, when the day they
  // are of ends (the answer's ends), so yesterday's money doesn't stay on as today's.
  await seed(1200000);
  {
    const { popup, h, first } = await openToday();
    assert.equal(total(first), "1.2M tok");
    await later();
    assert.equal(indexRuns().length, 1, "a run goes");
    const ends = dayEnd(clock);
    const atEnd = h.timers.filter((one) => one.after === ends - clock);
    assert.equal(atEnd.length, 1, "one timer, at the end of the day the sums are of");
    // The keys walk the days as the day ends: the walk ends with the day's sums, and the next
    // sums light no day with no pointer there.
    view(popup.render(h.cx)).calls.on_key_down[0]({ key: "down", keystroke: "down", modifiers: {} }, h.cx);
    assert.deepEqual([find(popup.render(h.cx), "agent-chart-walk").length, Boolean(one(popup.render(h.cx), "agent-today-axis-read"))], [1, true], "↓ walks the days");
    clock = ends;
    const notified = h.notified;
    atEnd[0].fn(h.cx);
    assert.equal(h.notified, notified + 1);
    assert.equal(total(popup.render(h.cx)), null, "yesterday's sums are no longer drawn as today's");
    indexRuns()[0].done(sayJson(sums(300000)));
    await h.settle();
    assert.equal(total(popup.render(h.cx)), "300K tok");
    assert.deepEqual([find(popup.render(h.cx), "agent-chart-walk").length, Boolean(one(popup.render(h.cx), "agent-today-axis-read"))], [0, false], "the walk ended with the day");
    popup.close();
  }
  // The clock jumps past the end of that day while a run goes: the timer, set as a delay, would
  // ring late, so the popup's tick draws the tab again, once.
  await seed(1200000);
  {
    const { popup, h, first } = await openToday();
    assert.equal(total(first), "1.2M tok");
    await later();
    assert.equal(indexRuns().length, 1, "a run goes");
    clock = dayEnd(clock) + 1000;
    const notified = h.notified;
    popup.tick(h.cx);
    assert.equal(h.notified, notified + 1, "drawn again at the tick");
    assert.equal(total(popup.render(h.cx)), null, "yesterday's sums are no longer drawn as today's");
    popup.tick(h.cx);
    assert.equal(h.notified, notified + 1, "once");
    indexRuns()[0].done(sayJson(sums(300000)));
    await h.settle();
    popup.close();
  }
  // The host refuses the day's timer (past its limit of outstanding tasks): the tick still finds the
  // day over and draws the tab again.
  await seed(1200000);
  {
    const { popup, h } = await openToday({ refuse: true });
    assert.equal(h.timers.some((one) => one.after > 0), false, "no timer for the end of the day");
    await later();
    assert.equal(indexRuns().length, 1, "a run goes");
    clock = dayEnd(clock);
    const notified = h.notified;
    popup.tick(h.cx);
    assert.equal(h.notified, notified + 1, "drawn again at the tick");
    assert.equal(total(popup.render(h.cx)), null, "yesterday's sums are no longer drawn as today's");
    indexRuns()[0].done(sayJson(sums(300000)));
    await h.settle();
    popup.close();
  }
  // The pointer moving between bars past the first, 1 → 2 → 2 → 1: each move to another bar draws
  // once, reads that day out and lights its bar; staying on one draws nothing.
  {
    const { popup, h } = await openToday();
    await later();
    indexRuns()[0].done(sayJson({ ...sums(1200000), days: [[300000, 0.75, 0], [600000, 1.5, 0], [1200000, 4.5, 0]] }));
    await h.settle();
    const cols = find(popup.render(h.cx), "agent-daycol-");
    assert.equal(cols.length, 3);
    let notified = h.notified;
    for (const [i, words] of [[1, "yesterday · 600K tok · $1.50"], [2, "today · 1.2M tok · $4.50"], [2, null], [1, "yesterday · 600K tok · $1.50"]]) {
      cols[i].calls.on_hover[0](true, h.cx);
      if (words === null) { assert.equal(h.notified, notified, "the same bar draws nothing again"); continue; }
      assert.equal(h.notified, ++notified, "bar " + i + " draws once");
      const drawn = popup.render(h.cx);
      assert.equal(textOf(one(drawn, "agent-today-axis")), words);
      const lit = find(drawn, "agent-daycol-").map((n) => n.calls.bg?.[0] ?? null);
      assert.deepEqual(lit.map((bg, j) => j === i ? bg !== null : bg === null), [true, true, true], "bar " + i + " alone lit");
    }
    // Off day 1 into the gap: still lit and read out, nothing drawn; out of the chart: none lit, and
    // while the keys walk their day again.
    const litDays = () => find(popup.render(h.cx), "agent-daycol-").map((n, j) => n.calls.bg?.[0] === COLORS.hover ? j : null).filter((j) => j !== null);
    const dayAxis = () => textOf(one(popup.render(h.cx), "agent-today-axis"));
    const key = (keystroke) => view(popup.render(h.cx)).calls.on_key_down[0]({ key: keystroke, keystroke, modifiers: {} }, h.cx);
    cols[1].calls.on_hover[0](false, h.cx);
    assert.equal(h.notified, notified, "the gap draws nothing");
    assert.deepEqual([litDays(), dayAxis()], [[1], "yesterday · 600K tok · $1.50"], "the gap between days keeps the last one lit");
    one(popup.render(h.cx), "agent-days").calls.on_hover[0](false, h.cx);
    assert.deepEqual(litDays(), [], "out of the chart nothing lit");
    assert.notEqual(dayAxis(), "yesterday · 600K tok · $1.50");
    key("down");
    assert.deepEqual(litDays(), [2], "↓ starts on the newest day");
    find(popup.render(h.cx), "agent-daycol-")[0].calls.on_hover[0](true, h.cx);
    find(popup.render(h.cx), "agent-daycol-")[0].calls.on_hover[0](false, h.cx);
    assert.deepEqual(litDays(), [0], "the pointer's day, kept in the gap");
    one(popup.render(h.cx), "agent-days").calls.on_hover[0](false, h.cx);
    assert.deepEqual(litDays(), [2], "out of the chart the walk's day again");
    popup.close();
  }
}

// Heights, as the stand-in elements record them: a column is its rows and gaps and padding, a
// row its tallest child, an element with a height that height. Every part of a tab has its
// height set, so these are the drawn heights.
function heightOf(node, own = true) {
  if (own && node.calls.h) return node.calls.h[0];
  const kids = node.children.map((c) => (view(c) ? heightOf(view(c)) : 0));
  const pad = 2 * (node.calls.py?.[0] ?? 0) + (node.calls.pt?.[0] ?? 0) + (node.calls.pb?.[0] ?? 0);
  if (node.kind === "v_flex") return kids.reduce((a, b) => a + b, 0) + (node.calls.gap?.[0] ?? 0) * Math.max(0, kids.length - 1) + pad;
  return Math.max(0, ...kids) + pad;
}
{
  const { sessionModel, todayModel } = await import("../logic/agent-popup-model.js");
  const BODY = 470 - 36 - 30;
  // A summary at its fullest: three rows in each list, sub-agents, and a failure after it, whose
  // note comes first; and one with no rows.
  const fail = { key: "status.agent.slow", args: { seconds: 20 } };
  const draw = (body, tab, tr) => agentPopupElement(COLORS, { head: popupHead(spec.props.head, null, tr), icon: spec.props.head, tabs: agentTabs(tab, null, tr), body }, null, () => {});
  for (const lang of ["en", "ko"]) {
    const tr = translator(lang);
    for (const [kept, what] of [[{ summary: FULL_SUMMARY, fail }, "the fullest summary with a note"], [{ summary: { ...SUMMARY, writes: [], outputs: [] }, fail: null }, "an empty one"]]) {
      const body = one(draw(sessionModel({ kept }, tr, clock), "session", tr), "agent-popup-body");
      assert.ok(heightOf(body, false) <= BODY, lang + ", " + what + ": " + heightOf(body, false) + " px in " + BODY);
    }
    // The widest words of the fixed columns fit them: a list's time for every word of a past day
    // (two-digit days ago included), a chart row's scale and a mix part's value for a kind not
    // recorded, which shares its part with the kind's name.
    const { dayWord } = await import("../logic/agent-popup-model.js");
    const drawn = one(draw(sessionModel({ kept: { summary: FULL_SUMMARY, fail: null } }, tr, clock), "session", tr), "agent-popup-body");
    const time = one(drawn, "agent-list-write-time-0");
    for (const n of [0, 1, 2, 3, 12]) {
      const words = n === 0 ? "20:58" : tr("status.agent.dayTime", { day: dayWord(n, tr), time: "20:58" });
      assert.ok(textWidth(words, time.calls.text_size[0]) <= time.calls.w[0], lang + ": " + words + " is " + textWidth(words, time.calls.text_size[0]) + " px in " + time.calls.w[0]);
    }
    const bare = { ...FULL_SUMMARY, known: { ...FULL_SUMMARY.known, write: false }, totals: { ...FULL_SUMMARY.totals, write5m: 0, write1h: 0 } };
    const unnamed = one(draw(sessionModel({ kept: { summary: bare, fail: null } }, tr, clock), "session", tr), "agent-popup-body");
    const column = one(unnamed, "agent-scale-write"), scale = one(unnamed, "agent-scale-value-write");
    assert.ok(textWidth(textOf(scale), scale.calls.text_size[0]) <= column.calls.w[0] - column.calls.pr[0], lang + ": the scale " + textOf(scale) + " fits");
    const value = textOf(one(unnamed, "agent-fresh-part-write")).slice(tr("status.agent.legend.write").length);
    assert.equal(value, "–", lang);
    // A cache write row's reason fits what the time, the gaps and the widest tokens leave of the
    // card; a list's line without rows fits the card.
    const lists = one(drawn, "agent-session-lists"), card = one(drawn, "agent-list-write-card"), row = one(drawn, "agent-list-write-0");
    const inner = (spec.width - 2 * drawn.calls.px[0] - lists.calls.gap[0]) / 2 - 2 * card.calls.px[0] - 2;
    const whySize = one(drawn, "agent-list-write-why-0").calls.text_size[0];
    const whyRoom = inner - time.calls.w[0] - 2 * row.calls.gap[0] - textWidth("888K", 12.8);
    for (const key of ["after", "rewrite", "first", "new"]) {
      const words = tr("status.agent.why." + key);
      assert.ok(textWidth(words, whySize) <= whyRoom, lang + ": " + words + " is " + textWidth(words, whySize) + " px in " + whyRoom);
    }
    for (const key of ["status.agent.listUnrecorded", "status.agent.noWrites", "status.agent.noOutputs"]) {
      assert.ok(textWidth(tr(key), 12.8) <= inner, lang + ": " + tr(key) + " is " + textWidth(tr(key), 12.8) + " px in " + inner);
    }
    // The new tokens' legend on one line: each kind's dot, name and tokens, tens of millions of one
    // kind among them, with the row's gap between them.
    const legend = one(drawn, "agent-fresh-legend"), part = one(drawn, "agent-fresh-part-write");
    const room = one(drawn, "agent-fresh").calls.w[0] - 2 * legend.calls.gap[0], size = part.calls.text_size[0];
    const wide = [["write", "88.8M"], ["output", "8.8M"], ["input", "888K"]]
      .reduce((sum, [kind, tokens]) => sum + 8 + 2 * part.calls.gap[0] + textWidth(tr("status.agent.legend." + kind), size) + textWidth(tokens, size), 0);
    assert.ok(wide <= room, lang + ": the legend is " + wide + " px in " + room);
    const today = one(draw(todayModel({ usage: { at: clock, usage: { ...USAGE, days: rows(30, () => [1, 1, 0]), sessions: rows(6, () => USAGE.sessions[0]), moreSessions: 3, projects: rows(6, () => USAGE.projects[0]), moreProjects: 2 },
      fail: { key: "status.usage.slow", args: { seconds: 20 } }, why: "slow" } }, tr), "today", tr), "agent-today");
    assert.ok(heightOf(today, false) <= BODY, lang + ", Today at its fullest with a note: " + heightOf(today, false));
  }
  // The skeleton holds each part's place at the part's height in a summary with three rows in each
  // list: nothing moves when that answer comes.
  const tr = translator("en");
  const parts = (el, id) => one(el, id).children.map((c) => heightOf(view(c)));
  const skeleton = parts(draw(sessionModel({ kept: null }, tr, clock), "session", tr), "agent-popup-skeleton");
  const drawn = draw(sessionModel({ kept: { summary: FULL_SUMMARY, fail: null } }, tr, clock), "session", tr);
  assert.deepEqual(parts(drawn, "agent-popup-body"), skeleton);
  assert.equal(one(draw(sessionModel({ kept: null }, tr, clock), "session", tr), "agent-popup-skeleton").calls.gap[0], one(drawn, "agent-popup-body").calls.gap[0], "the skeleton's gap is the parts'");
  const usage = { at: clock, usage: USAGE, fail: null, why: null };
  assert.deepEqual(parts(draw(todayModel({ usage }, tr), "today", tr), "agent-today").slice(0, 1), parts(draw(todayModel({ usage: null }, tr), "today", tr), "agent-popup-skeleton").slice(0, 1),
    "the line and the days' chart");
}

// Spacing: one gap between the blocks of every tab, and a smaller one under a block's title, and
// rows closer still.
// boxOf(node, id) → [top, bottom] of the first element whose id starts with id, laid out as
// heightOf measures (a row's children at its top).
function boxOf(node, id, y = 0) {
  const own = node.calls.id?.[0];
  if (typeof own === "string" && own.startsWith(id)) return [y, y + heightOf(node)];
  let at = y + (node.calls.py?.[0] ?? 0) + (node.calls.pt?.[0] ?? 0);
  for (const child of node.children.map(view)) {
    if (!child) continue;
    const found = boxOf(child, id, at);
    if (found) return found;
    if (node.kind === "v_flex") at += heightOf(child) + (node.calls.gap?.[0] ?? 0);
  }
  return null;
}
{
  const { sessionModel, todayModel } = await import("../logic/agent-popup-model.js");
  const tr = translator("en");
  const draw = (body, tab) => agentPopupElement(COLORS, { head: popupHead(spec.props.head, null, tr), icon: spec.props.head, tabs: agentTabs(tab, null, tr), body }, null, () => {});
  const after = (el, above, below) => boxOf(el, below)[0] - boxOf(el, above)[1];
  const session = one(draw(sessionModel({ kept: { summary: FULL_SUMMARY, fail: null } }, tr, clock), "session"), "agent-popup-body");
  const gap = session.calls.gap[0];
  assert.ok(gap >= 10 && gap <= 14, "a gap of about 12 px: " + gap);
  assert.deepEqual([after(session, "agent-session-top", "agent-mix"), after(session, "agent-mix", "agent-chart"), after(session, "agent-chart-axis", "agent-session-lists"),
    after(session, "agent-list-write-0", "agent-list-write-1") < gap], [gap, gap, gap, true], "the gap between the blocks; rows closer");
  const title = after(session, "agent-chart-head", "agent-row-write");
  assert.ok(title > 0 && title < gap, "the title's gap is smaller: " + title);
  assert.equal(after(session, "agent-context~title", "agent-context-used"), title, "the context's number at the title's gap");
  // The prompt cache over the cache's reads: one column, the one the second list stands in (two
  // halves of the tab with the lists' gap), the words as far in, the numbers at the title's gap.
  const calls = (id) => one(session, id).calls;
  const halves = (session.calls.w?.[0] ?? spec.width) - 2 * session.calls.px[0] - calls("agent-session-lists").gap[0];
  for (const [row, left, right] of [["agent-session-top", "agent-context", "agent-cache"], ["agent-mix", "agent-fresh", "agent-read"]]) {
    assert.deepEqual([calls(row).gap[0], calls(left).w[0], calls(right).w[0]], [calls("agent-session-lists").gap[0], halves / 2, halves / 2], row + ": the lists' columns");
  }
  assert.deepEqual([calls("agent-read").pl, calls("agent-read").border_l], [calls("agent-cache").pl, calls("agent-cache").border_l]);
  assert.deepEqual([after(session, "agent-cache~title", "agent-cache-state"), after(session, "agent-read~title", "agent-read-value")], [title, title]);
  assert.equal(boxOf(session, "agent-list-write~title")[0], boxOf(session, "agent-list-write")[0], "the title is the list's top");
  const today = one(draw(todayModel({ usage: { at: clock, usage: USAGE, fail: null, why: null } }, tr), "today"), "agent-today");
  assert.equal(today.calls.gap[0], gap, "Today's blocks at the same gap");
  assert.equal(after(today, "agent-today-line", "agent-days"), title, "the day's line titles the chart");
  const folder = "/home/someone/.claude";
  const accounts = draw(accountsModel({ noNode: null, usage: { at: clock, usage: USAGE, fail: null, why: null }, limits: { [folder]: { at: clock, limits: { windows: [{ id: "5h", used: 0.2, resetsAt: null }], plan: "Max", fetchedAt: clock }, fail: null } }, home: "/home/someone" }, tr, clock), "accounts");
  // Accounts' parts, cards, sit further apart, at one gap of their own, and their titles at one.
  const area = one(accounts, "agent-accounts-rows");
  const part = area.calls.gap[0];
  assert.ok(part > gap, "Accounts' parts further apart than the other tabs' blocks: " + part);
  assert.equal(one(accounts, "agent-accounts").calls.gap[0], gap, "the note over the area at the tab's gap");
  assert.equal(after(area, "agent-limits", "agent-accounts-table"), part);
  assert.equal(after(area, "agent-accounts-table", "agent-accounts-foot"), part, "the notes follow the tables; the rest of the height is under them");
  const cardTitle = after(area, "agent-limits~title", "agent-limit-account-0");
  assert.ok(cardTitle > 0 && cardTitle < part);
  assert.equal(after(area, "agent-sums~title", "agent-sums-card"), cardTitle, "both titles at one gap over their cards");
  assert.equal(after(today, "agent-sessions~title", "agent-sessions-card"), cardTitle, "Today's lists' titles at the cards' gap too");
  assert.equal(after(today, "agent-projects~title", "agent-projects-card"), cardTitle);
}

// Accounts: a cell never breaks its line, and a long sum of tokens fits its column in en and ko;
// the limits' columns stand at the same places in every account's rows.
{
  const { compact } = await import("../logic/status-face.js");
  const folder = (i) => "/home/someone/.claude-" + i;
  for (const lang of ["en", "ko"]) {
    const tr = translator(lang);
    const big = modelRow("codex", "gpt-6.3-astra", [0, 0, 9242.6e6, 999.94e12]);
    const many = { ...USAGE, accounts: Array.from({ length: 2 }, (_, i) => ({ ...USAGE.accounts[0], path: folder(i) })), models: [big, USAGE.models[0]] };
    const limits = { [folder(0)]: { at: clock, limits: { windows: [{ id: "5h", used: 0.04, resetsAt: clock + 60000 }, { id: "7d", used: 1, resetsAt: clock + 3600000 }], plan: "Max", fetchedAt: clock }, fail: null },
      [folder(1)]: { at: clock, limits: { windows: [{ id: "7d", used: 0.49, resetsAt: clock + 86400000 * 3 }], plan: null, fetchedAt: clock }, fail: null } };
    const drawn = agentPopupElement(COLORS, { head: popupHead(spec.props.head, null, tr), icon: spec.props.head, tabs: agentTabs("accounts", null, tr), body: accountsModel({ noNode: null, usage: { at: clock, usage: many, fail: null, why: null }, limits, home: "/home/someone" }, tr, clock) }, null, () => {});
    const sumRows = [one(drawn, "agent-sums-head"), ...find(drawn, "agent-model-sums-")];
    const cells = sumRows.flatMap((row) => row.children.map(view).slice(1));
    assert.ok(cells.every((cell) => cell.calls.truncate), lang + ": no cell breaks its line");
    const longest = compact(999.94e12);
    const span = sumRows[1].children.map(view)[1].calls.w[0];
    assert.ok(textWidth(longest, 12.8) <= span, lang + ": " + longest + " is " + textWidth(longest, 12.8) + " px in " + span);
    assert.equal(textOf(one(drawn, "agent-model-sums-0")).includes("9.2B"), true, lang + ": " + textOf(one(drawn, "agent-model-sums-0")));
    const columns = (row) => row.children.map(view).map((part) => [part.calls.w?.[0] ?? (part.calls.flex_1 ? "rest" : null), Boolean(part.calls.text_right)]);
    const limitRows = find(drawn, "agent-limit-").filter((n) => /^agent-limit-\d+-\d+~/.test(n.calls.id[0]));
    assert.equal(limitRows.length, 3);
    assert.ok(limitRows.every((row) => JSON.stringify(columns(row)) === JSON.stringify(columns(limitRows[0])) && row.calls.gap[0] === limitRows[0].calls.gap[0]), lang + ": the same columns in every row");
    assert.deepEqual(columns(limitRows[0]).map(([w]) => typeof w), ["number", "string", "number", "number"], "name, the bar in the rest, share, reset");
    const [, , pct] = limitRows[0].children.map(view);
    assert.ok(pct.calls.text_right, "the share right-aligned, so the shares line up");
    assert.ok(textWidth("100%", 12.8) <= pct.calls.w[0], "the widest share fits its column");
  }
}

// Today's head line at its widest, the largest sums of tokens, fits the popup's width in en and
// ko; its tooltip says what is counted and the dollars at list prices. A day with nothing draws a
// blank, no sliver.
{
  for (const lang of ["en", "ko"]) {
    const tr = translator(lang);
    const days = [...Array.from({ length: 7 }, (_, i) => [i === 3 ? 0 : 999.94e12, 9999.99, 1e6]), [999.94e12, 9999.99, 1e6]];
    const body = todayModel({ noNode: null, usage: { at: clock, usage: { ...USAGE, days }, fail: null, why: null } }, tr, clock);
    const drawn = agentPopupElement(COLORS, { head: popupHead(spec.props.head, null, tr), icon: spec.props.head, tabs: agentTabs("today", null, tr), body }, null, () => {});
    const words = [body.today.label, body.today.value, body.average.label, body.average.value];
    const width = textWidth(words[0], 12.8) + textWidth(words[1], 17) + textWidth(words[2], 12.8) + textWidth(words[3], 12.8) + 13 + 4 * 8;
    const room = AGENT_POPUP.width - 2 * 14;
    assert.ok(width <= room, lang + ": " + words.join(" ") + " is " + width + " px in " + room);
    assert.deepEqual(one(drawn, "agent-today-tip").calls.tooltip, [body.today.tip]);
    assert.equal(body.today.tip.split("\n")[1], tr("status.listPriced", { cost: "$9,999.99" }) + " · " + tr("status.usage.unpricedLeft", { tokens: "1M" }));
    assert.equal(find(drawn, "agent-daycol-").length, 8);
    assert.deepEqual(find(drawn, "agent-day-").map((n) => n.calls.id[0]), [0, 1, 2, 4, 5, 6, 7].map((i) => "agent-day-" + i), "the empty day draws no bar");
  }
}

console.log("ok");
