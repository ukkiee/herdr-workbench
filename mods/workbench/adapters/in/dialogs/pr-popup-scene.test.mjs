// bun pr-popup-scene.test.mjs: a press on the PR button (view-pr-button.js) opens the PR popup
// (view-pr-popup.js) under it, which draws what the button read at once and what the full read
// brings after. A press on a row opens its address and closes the popup; hiding one takes it off the
// list and the button's number together and is saved; the two menus and their Esc; an account that
// can't be read is named with the reason beside the other's pull requests; hidden with no gh.
// Herdr's modules are stood in (as system-popup-scene.test.mjs does), gh by recorded shapes.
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
      // The handlers of the two buttons are kept apart.
      if (k === "on_mouse_down") return (button, fn) => { node.calls[`on_${button}`] = fn; return self; };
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

// ---- GitHub, as gh answers

const NOW = Date.parse("2026-05-20T12:00:00Z");
let clock = NOW;
Date.now = () => clock;

// A search result's pull request. minutes: since its last update.
function pr(repo, number, author, minutes, rest = {}) {
  return {
    number, title: `${repo} change ${number}`, url: `https://github.com/${repo}/pull/${number}`, isDraft: false,
    updatedAt: new Date(NOW - minutes * 60000).toISOString(), headRefName: `fix/${number}`, headRefOid: `head${number}`, baseRefName: "main",
    isCrossRepository: false, repository: { nameWithOwner: repo }, author: { login: author, __typename: "User" },
    reviewDecision: "APPROVED", mergeable: "MERGEABLE", mergeStateStatus: "CLEAN",
    commits: { nodes: [{ commit: { statusCheckRollup: { state: "SUCCESS" } } }] }, latestReviews: { nodes: [] },
    reviewThreads: { totalCount: 0, nodes: [] }, ...rest,
  };
}
const found = (...nodes) => ({ issueCount: nodes.length, nodes });
const HOME = {
  mine: found(
    pr("octo-org/pinboard", 46, "octo-home", 60, { reviewThreads: { totalCount: 2, nodes: [{ isResolved: false }, { isResolved: false }] } }),
    pr("octo-org/folio", 184, "octo-home", 38, { reviewDecision: "REVIEW_REQUIRED", mergeStateStatus: "BLOCKED" }),
  ),
  direct: found(), assigned: found(),
  requested: found(...Array.from({ length: 30 }, (_, i) => pr("octo-org/shop", 800 + i, "mona", 100 + i))), reviewed: found(),
};
const WORK = { mine: found(pr("octo-corp/checkout", 831, "octo-work", 12)), direct: found(), assigned: found(), requested: found(), reviewed: found() };

let gh;
const reset = () => { gh = { missing: false, accounts: { "octo-home": HOME, "octo-work": WORK }, asked: [] }; };
reset();
const ran = [];
async function exec(command, args) {
  if (command !== "sh") { ran.push([command, ...args]); return { code: 0, stdout: "", stderr: "" }; }
  const [login, ...rest] = args.slice(4);
  if (gh.missing) return { code: 127, stdout: "", stderr: "" };
  if (rest[0] === "auth") return { code: 0, stdout: JSON.stringify({ hosts: { "github.com": Object.keys(gh.accounts).map((one, i) => ({ login: one, active: i === 0 })) } }), stderr: "" };
  const query = rest.at(-1), lists = gh.accounts[login], names = ["mine", "direct", "assigned", "requested", "reviewed"].filter((name) => query.includes(`${name}: search`));
  gh.asked.push([login, names.length]);
  if (typeof lists === "string") return { code: 1, stdout: "", stderr: lists };
  return { code: 0, stdout: JSON.stringify({ data: Object.fromEntries(names.map((name) => [name, lists[name]])) }), stderr: "" };
}

// ---- Herdr

const APP_HOME = tempDir("workbench-pr-scene-");
let win = { platform: "macos", visible: true, active: true };
let overlays = [], closed = [], resized = [], noted = [];
const files = new Map(), shared = new Map();
const COLORS = new Proxy({}, { get: (_t, k) => String(k) });
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: (path) => element("svg", path), image: (path) => element("image", path), View: class {} },
  "gpui-base": { h_flex: () => element("h_flex"), v_flex: () => element("v_flex") },
  herdr: {
    exec, window: () => win, theme: () => COLORS, settings: () => ({}), appHome: () => APP_HOME,
    spaces: () => [], focused: () => null, panes: () => [], machines: () => [], layout: () => null,
    readTextFile: async (path) => files.get(path) ?? null, writeTextFile: async (path, text) => { files.set(path, text); },
    shared: (key) => shared.get(key) ?? null, setShared: (key, value) => { shared.set(key, value); },
    localStorage: { getItem: () => null, setItem: () => {} }, notify: (n) => { noted.push(n); },
    openOverlay: (spec) => { overlays.push(spec); return `overlay-${overlays.length}`; }, closeOverlay: (id) => { closed.push(id); },
    run: (name, args) => { resized.push([name, args]); },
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

const { default: PrButtonBlock } = await import("../panels/view-pr-button.js");
const { default: PrPopup } = await import("./view-pr-popup.js");
const { forgetPrState } = await import("../shared/pr-state.js");
const { translator } = await import("../../../core/i18n/i18n.js");

function busStandIn() {
  const waits = new Map();
  return { id: "bus-1", open: () => waits.size, wait: (key) => new Promise((done) => waits.set(key, done)), answer: (key, value) => { waits.get(key)?.(value); waits.delete(key); } };
}
const bus = busStandIn();
function host() {
  const h = { going: 0, timers: [], notified: 0, copied: [] };
  h.cx = new Proxy({}, {
    get: (_t, k) => {
      if (k === "spawn") return (fn) => { h.going++; fn(h.cx).finally(() => { h.going--; }); return ANY; };
      if (k === "notify") return () => { h.notified++; };
      if (k === "timer") return { every: (ms, fn) => { h.timers.push({ every: ms, fn }); return ANY; }, after: (ms, fn) => { h.timers.push({ after: ms, fn }); return ANY; } };
      if (k === "stop_propagation") return () => {};
      if (k === "write_to_clipboard") return (text) => h.copied.push(text);
      return k === "then" ? undefined : ANY;
    },
  });
  // Until every task has ended but the one that waits for an open popup's answer.
  h.settle = async () => { do await new Promise((done) => setImmediate(done)); while (h.going > bus.open()); };
  h.ring = async () => { for (const one of h.timers) if (one.every) one.fn(h.cx); await h.settle(); };
  return h;
}
// A button's copy, its timers at 0 rung as Herdr rings them right after init, its reads answered.
async function openButton(lang = "en") {
  forgetPrState();
  overlays = []; closed = []; resized = []; noted = []; ran.length = 0;
  const h = host(), block = new PrButtonBlock();
  Object.assign(block, { t: translator(lang), lang, bus });
  block.init({ view: "pr-button" }, h.cx);
  return { block, h, start: async () => { for (const one of h.timers) if (one.after === 0) one.fn(h.cx); await h.settle(); } };
}
// What a broadcast posted since the last call, handed to the button's copy as Herdr's pump does.
let handed = 0;
async function deliver(block, h) {
  for (const value of shared.values()) for (const e of Array.isArray(value?.events) ? value.events : []) if (e.seq > handed) { handed = e.seq; block.event(e, h.cx); }
  await h.settle();
}
// The button's top left at (1700, 10), 70 px wide; the press 30 px into it.
const PRESS = { position: { x: 1730, y: 20 }, local_position: { x: 30, y: 10 }, bounds: { width: 70, height: 28 } };
const buttonOf = (block, h) => find(block.render(h.cx), "git-pr-button")[0];
const numberOf = (block, h) => find(block.render(h.cx), "pr-count").map(textOf).join("");
function openPopup(spec, lang = "en") {
  const h = host(), popup = new PrPopup();
  Object.assign(popup, { t: translator(lang), lang, bus });
  popup.init({ ...spec.props, overlay: "overlay-1" }, h.cx);
  return { popup, h, key: (key) => view(popup.render(h.cx)).calls.on_key_down[0]({ key }, h.cx) };
}
const rowsOf = (popup, h) => find(popup.render(h.cx), "pr-row-");
const titlesOf = (popup, h) => rowsOf(popup, h).map((node) => textOf(find(node, "pr-title")[0]));
const linesOf = (popup, h) => find(popup.render(h.cx), "pr-line-").map(textOf);
const settingsFile = () => JSON.parse([...files.entries()].find(([path]) => path.endsWith("settings.json"))[1]);
const rightPress = { local_position: { x: 200, y: 20 }, position: { x: 1300, y: 300 }, bounds: { width: 620, height: 44 } };

// The button: its word alone until read, nothing started from init, then the number of the
// person's turn over both accounts. A read only while the window shows and once a minute, and no
// redraw while its number stays.
{
  const { block, h, start } = await openButton();
  assert.equal(gh.asked.length, 0, "init starts no read");
  assert.equal(textOf(buttonOf(block, h)), "PR");
  await start();
  assert.deepEqual(gh.asked, [["octo-home", 3], ["octo-work", 3]]);
  assert.equal(numberOf(block, h), "2");
  const before = h.notified;
  await h.ring();
  assert.equal(gh.asked.length, 2, "read a moment ago");
  clock += 60000;
  win = { ...win, visible: false };
  await h.ring();
  assert.equal(gh.asked.length, 2, "not while the window is hidden");
  win = { ...win, visible: true };
  await h.ring();
  assert.equal(gh.asked.length, 4);
  assert.equal(h.notified, before, "the same number draws nothing");
  // The block takes the button's width, asked for once.
  const fit = find(block.render(h.cx), "pr-button-fit")[0].calls.on_size_change[0];
  fit({ width: 70 });
  fit({ width: 70 });
  assert.deepEqual(resized, [["layout.resize", { id: "git-pr-button", px: 74 }]]);

  // A press: the popup under the button, 620×470, its right edge on the block's. It draws the
  // button's read at once; the team requests it hasn't asked for yet claim no number.
  gh.asked.length = 0;
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  assert.equal(overlays.length, 1);
  const spec = overlays[0];
  assert.deepEqual([spec.kind, spec.width, spec.height, spec.props.view, spec.at], ["popup", 620, 470, "pr-popup", { x: 1700 - 2 + 74 - 620, y: 10 + 28 + 2 }]);
  const { popup, h: ph, key } = openPopup(spec);
  assert.deepEqual(titlesOf(popup, ph), ["octo-corp/checkout change 831", "octo-org/pinboard change 46", "octo-org/folio change 184"]);
  assert.deepEqual(linesOf(popup, ph), ["Your turn2", "Waiting1", "Team requests", "Bots"]);
  assert.deepEqual(find(popup.render(ph.cx), "pr-reason").map(textOf), ["Ready to merge", "2 open conversations", "Approval needed"]);
  assert.deepEqual(find(popup.render(ph.cx), "pr-who").map(textOf), ["octo-work", "octo-home", "octo-home"], "which account each of theirs is");
  // The full read's answer, drawn by the popup's next look: the bots have none, so no line.
  await h.settle();
  assert.deepEqual(gh.asked, [["octo-home", 5], ["octo-work", 5]]);
  const drawn = ph.notified;
  await ph.ring();
  assert.ok(ph.notified > drawn);
  assert.deepEqual(linesOf(popup, ph), ["Your turn2", "Waiting1", "Team requests30"]);

  // Only the rows in view are drawn, and the keyboard brings the last one in.
  find(popup.render(ph.cx), "pr-line-")[2].calls.on_click[0]({}, ph.cx);
  await deliver(block, h);
  assert.deepEqual(settingsFile().prList.folded, { team: false });
  assert.ok(rowsOf(popup, ph).length < 12, String(rowsOf(popup, ph).length));
  for (let i = 0; i < 40; i++) key("down");
  assert.equal(titlesOf(popup, ph).at(-1), "octo-org/shop change 829");
  key("left");
  await deliver(block, h);
  assert.deepEqual(linesOf(popup, ph), ["Your turn2", "Waiting1", "Team requests30"], "← shuts the group the row is in");
  key("right");
  assert.ok(titlesOf(popup, ph).length > 3, "→ opens it again");
  key("left");
  await deliver(block, h);

  // Space shows the row's whole title, and one line of it again.
  key("up"); key("up"); key("up"); key("up");
  const wraps = () => find(popup.render(ph.cx), "pr-title").map((node) => "whitespace_normal" in node.calls);
  assert.equal(wraps().includes(true), false);
  key("space");
  assert.equal(wraps().filter(Boolean).length, 1);
  key("space");
  assert.equal(wraps().includes(true), false);

  // The press that closes the popup opens nothing.
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  assert.equal(overlays.length, 1);

  // A row's menu: copies, and Esc closes it alone.
  rowsOf(popup, ph)[0].calls.on_right(rightPress, ph.cx);
  const menu = () => find(popup.render(ph.cx), "pr-menu-").filter((node) => /-\d/.test(node.calls.id[0]));
  assert.deepEqual(menu().map(textOf), ["Open on GitHub", "Copy Link", "Copy Branch Name", "Hide Until It Changes"]);
  const [action, escape] = view(popup.render(ph.cx)).calls.on_action;
  assert.equal(action, "overlay.close");
  escape({}, ph.cx);
  assert.equal(menu().length, 0);
  assert.equal("on_action" in view(popup.render(ph.cx)).calls, false, "Esc closes the popup again");
  assert.deepEqual(closed, []);
  rowsOf(popup, ph)[0].calls.on_right(rightPress, ph.cx);
  menu()[1].calls.on_left({}, ph.cx);
  rowsOf(popup, ph)[0].calls.on_right(rightPress, ph.cx);
  key("down"); key("down"); key("enter");
  assert.deepEqual(ph.copied, ["https://github.com/octo-corp/checkout/pull/831", "fix/831"]);

  // Hidden: off the list and out of the button's number at once, saved, and at the list's end to
  // bring back.
  rowsOf(popup, ph)[0].calls.on_right(rightPress, ph.cx);
  menu()[3].calls.on_left({}, ph.cx);
  assert.deepEqual(titlesOf(popup, ph), ["octo-org/pinboard change 46", "octo-org/folio change 184"]);
  const marked = h.notified;
  await deliver(block, h);
  assert.ok(h.notified > marked, "the button draws its new number");
  assert.equal(numberOf(block, h), "1");
  assert.deepEqual(settingsFile().prList.hidden, { "https://github.com/octo-corp/checkout/pull/831": new Date(NOW - 12 * 60000).toISOString() });
  assert.equal(linesOf(popup, ph).at(-1), "Hidden PRs 1");
  find(popup.render(ph.cx), "pr-line-").at(-1).calls.on_click[0]({}, ph.cx);
  rowsOf(popup, ph).at(-1).calls.on_right(rightPress, ph.cx);
  assert.equal(textOf(menu()[3]), "Show Again");
  menu()[3].calls.on_left({}, ph.cx);
  await deliver(block, h);
  assert.deepEqual([numberOf(block, h), settingsFile().prList.hidden], ["2", {}]);

  // The account menu narrows the popup, not the button.
  find(popup.render(ph.cx), "pr-account")[0].calls.on_left({}, ph.cx);
  assert.deepEqual(menu().map(textOf), ["All accounts33", "octo-home32", "octo-work1"]);
  menu()[2].calls.on_left({}, ph.cx);
  await deliver(block, h);
  assert.deepEqual(titlesOf(popup, ph), ["octo-corp/checkout change 831"]);
  assert.deepEqual([numberOf(block, h), settingsFile().prList.account], ["2", "octo-work"]);

  // A press on a row: its address in the browser, run by the button's copy, and the popup closes.
  rowsOf(popup, ph)[0].calls.on_click[0]({}, ph.cx);
  assert.deepEqual(closed, ["overlay-1"]);
  popup.close();
  await h.settle();
  assert.deepEqual(ran, [["open", "https://github.com/octo-corp/checkout/pull/831"]]);
}

// The choices saved are there for the next start. A pull request updated since it was hidden is
// back, and its entry leaves the file.
{
  const path = [...files.keys()].find((one) => one.endsWith("settings.json"));
  const url = "https://github.com/octo-corp/checkout/pull/831";
  files.set(path, JSON.stringify({ other: 1, prList: { hidden: { [url]: "2026-01-01T00:00:00Z" }, folded: {}, account: null } }));
  const { block, h, start } = await openButton();
  await start();
  assert.equal(numberOf(block, h), "2");
  assert.deepEqual(settingsFile(), { other: 1, prList: { hidden: {}, folded: {}, account: null } });
}

// One account can't be read: the other's pull requests stay, what was read of it before too, and
// the line under the header names it with gh's reason, as the button's dimmed number does.
{
  const { block, h, start } = await openButton();
  await start();
  gh.accounts["octo-work"] = "HTTP 502: Bad Gateway";
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  await h.settle();
  const { popup, h: ph } = openPopup(overlays[0]);
  assert.equal(textOf(find(popup.render(ph.cx), "pr-failed")[0]), "Couldn't read octo-work: HTTP 502: Bad Gateway");
  assert.deepEqual(titlesOf(popup, ph).slice(0, 2), ["octo-corp/checkout change 831", "octo-org/pinboard change 46"]);
  const count = find(block.render(h.cx), "pr-count")[0];
  assert.deepEqual([textOf(count), count.calls.opacity], ["2", [0.5]]);
  assert.equal(buttonOf(block, h).calls.tooltip[0], "Couldn't read octo-work: HTTP 502: Bad Gateway");
  popup.close();
  await h.settle();
  reset();
}

// Every account fails with nothing read before: the reason, never a zero.
{
  gh.accounts = { "octo-home": "no network" };
  const { block, h, start } = await openButton("ko");
  await start();
  assert.equal(textOf(buttonOf(block, h)), "PR");
  assert.equal(buttonOf(block, h).calls.tooltip[0], "PR을 읽지 못했습니다: no network");
  const { popup, h: ph } = openPopup({ props: { key: "k", owner: "bus-1" } }, "ko");
  assert.ok(textOf(view(popup.render(ph.cx))).includes("PR을 읽지 못했습니다: no network"));
  reset();
}

// One account: no login on the rows and no account menu.
{
  gh.accounts = { "octo-home": HOME };
  const { h, start } = await openButton();
  await start();
  const { popup, h: ph } = openPopup({ props: { key: "k", owner: "bus-1" } });
  assert.equal(titlesOf(popup, ph).length, 2);
  assert.deepEqual([find(popup.render(ph.cx), "pr-who").length, find(popup.render(ph.cx), "pr-account").length], [0, 0]);
  await h.settle();
  reset();
}

// No gh: the button leaves its place, down to the block's padding.
{
  gh.missing = true;
  const { block, h, start } = await openButton();
  await start();
  assert.equal(buttonOf(block, h), undefined);
  assert.equal(find(block.render(h.cx), "pr-button-none").length, 1);
  reset();
}

assert.deepEqual(noted, []);
console.log("ok");
