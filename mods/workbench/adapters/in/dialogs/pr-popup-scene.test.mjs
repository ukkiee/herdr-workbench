// bun pr-popup-scene.test.mjs: a press on the PR button (view-pr-button.js) opens the PR popup
// (view-pr-popup.js) under it, which draws what the button read at once and what the full read
// brings after. A press on a row opens its address and closes the popup; hiding one takes it off the
// list and the button's number together and is saved; the two menus and their Esc; an account that
// can't be read is named with the reason beside the other's pull requests; hidden with no gh.
// Herdr's modules are stood in (as system-popup-scene.test.mjs does), gh by recorded shapes.
import "../../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from "node:fs";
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
      // The handlers of the two buttons are kept apart, and those of each action.
      if (k === "on_action") return (action, fn) => { (node.actions ??= {})[action] = fn; return self; };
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
// An account in teams ([organization, slug, name]), and those each of its requests asks: [address, teams].
const teamsIn = (own, ...asks) => ({
  viewer: { organizations: { nodes: own.map(([login, slug, name]) => ({ login, teams: { nodes: [{ slug, name }] } })) } },
  requested: { nodes: asks.map(([url, teams]) => ({ url, reviewRequests: { nodes: teams.map(([login, slug, name]) => ({ requestedReviewer: { __typename: "Team", slug, name, organization: { login } } })) } })) },
});

let gh;
const ran = [];
// The shell on the folders of the terminals, run for real on temporary repositories, whatever machine it is
// asked of. shell(on) says first what becomes of a run: a check holds it or makes it fail.
let shell = async () => {}, asked = [], shells = 0; // shells: the runs not answered yet
async function exec(command, args, options = {}) {
  if (command === "sh" && args[1].includes("worktree list")) {
    asked.push([options.on ?? null, args.slice(3)]);
    shells++;
    const answer = new Promise((done) => execFile("sh", args, (error, stdout, stderr) => done({ code: error?.code ?? 0, stdout, stderr })));
    // As a slow machine would: what it says is of the time it was asked.
    await answer;
    try { await shell(options.on ?? null); } finally { shells--; }
    return answer;
  }
  if (command === "git" || command === "env") return new Promise((done) => execFile(command, args, { cwd: options.cwd }, (error, stdout, stderr) => done({ code: error?.code ?? 0, stdout, stderr })));
  if (command !== "sh") { ran.push([command, ...args]); return { code: 0, stdout: "", stderr: "" }; }
  const [login, ...rest] = args.slice(4);
  if (gh.missing) return { code: 127, stdout: "", stderr: "" };
  const { hold } = gh;
  if (rest[0] === "auth") return { code: 0, stdout: JSON.stringify({ hosts: { "github.com": Object.keys(gh.accounts).map((one, i) => ({ login: one, active: i === 0 })) } }), stderr: "" };
  // The question about an account's teams, apart from its pull requests.
  if (rest.at(-1).includes("viewer {")) {
    const teams = gh.teams[login] ?? teamsIn([]);
    return typeof teams === "string" ? { code: 1, stdout: "", stderr: teams } : { code: 0, stdout: JSON.stringify({ data: teams }), stderr: "" };
  }
  // The question about what blocks one pull request: answered by its number, and decided when it is asked.
  if (rest.at(-1).startsWith("query=query($owner")) {
    const number = Number(rest.find((one) => one.startsWith("number=")).slice("number=".length)), answer = gh.blockers[number];
    gh.blockersAsked.push([login, rest.find((one) => one.startsWith("owner=")), rest.find((one) => one.startsWith("name=")), number]);
    await gh.holdBlockers?.(number);
    return answer.code ? answer : { code: 0, stdout: JSON.stringify({ data: { repository: { pullRequest: answer } } }), stderr: "" };
  }
  // One failed check's annotations or its log, by its number. A log comes after an empty line, as the end of a longer
  // answer would without one (github.js gh's tail).
  const path = rest.find((one) => one.startsWith("repos/"));
  if (path) {
    const isLog = path.endsWith("/logs"), id = Number(/\/(\d+)\//.exec(path)[1]), answer = gh.checks[id]?.[isLog ? "log" : "notes"] ?? (isLog ? "" : []);
    gh.checksAsked.push([login, path]);
    gh.checksGoing++;
    gh.checksMost = Math.max(gh.checksMost, gh.checksGoing);
    try { await gh.holdChecks?.(id, isLog); } finally { gh.checksGoing--; }
    return answer.code ? answer : { code: 0, stdout: isLog ? `\n${answer}` : JSON.stringify(answer), stderr: "" };
  }
  const query = rest.at(-1), lists = gh.accounts[login], names = ["mine", "direct", "assigned", "requested", "reviewed"].filter((name) => query.includes(`${name}: search`));
  gh.asked.push([login, names.length]);
  // Answers later, or never, when a check holds it; what it answers is decided now.
  await hold?.(names.length);
  if (lists.code) return lists;
  if (typeof lists === "string") return { code: 1, stdout: "", stderr: lists };
  return { code: 0, stdout: JSON.stringify({ data: Object.fromEntries(names.map((name) => [name, lists[name]])) }), stderr: "" };
}

// ---- Herdr

const APP_HOME = tempDir("workbench-pr-scene-");
let win = { platform: "macos", visible: true, active: true };
// Herdr's terminals, panes, spaces and focus, as a check sets them.
const EMPTY = { terminals: [], agents: [], panes: [], spaces: [], focused: null };
let herdrNow = EMPTY;
let listings = 0; // how often terminals() or agents() was read
let SETTINGS = {};
// What the settings file's next reads and writes do first: a check makes them fail or wait.
let reading = () => {}, writing = () => {};
const reset = () => { gh = { missing: false, accounts: { "octo-home": HOME, "octo-work": WORK }, teams: {}, asked: [], hold: null, blockers: {}, blockersAsked: [], holdBlockers: null, checks: {}, checksAsked: [], checksGoing: 0, checksMost: 0, holdChecks: null }; SETTINGS = {}; reading = writing = () => {}; herdrNow = EMPTY; shell = async () => {}; asked = []; shells = 0; };
reset();
let overlays = [], closed = [], resized = [], noted = [], refused = null;
let busyAt = null; // the root of the repository another copy's git write runs in
const files = new Map(), shared = new Map();
const COLORS = new Proxy({}, { get: (_t, k) => String(k) });
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: (path) => element("svg", path), image: (path) => element("image", path), View: class {} },
  "gpui-base": { h_flex: () => element("h_flex"), v_flex: () => element("v_flex") },
  herdr: {
    exec, window: () => win, theme: () => COLORS, settings: () => SETTINGS, appHome: () => APP_HOME,
    spaces: () => herdrNow.spaces, focused: () => herdrNow.focused, panes: () => herdrNow.panes, terminals: () => { listings++; return herdrNow.terminals; }, agents: () => { listings++; return herdrNow.agents; }, machines: () => [], layout: () => null,
    readTextFile: async (path) => { await reading(); return files.get(path) ?? null; },
    writeTextFile: async (path, text, expected) => {
      await writing();
      if ((files.get(path) ?? null) !== expected) throw new Error("the file changed");
      files.set(path, text);
    },
    shared: (key) => shared.get(key) ?? null, setShared: (key, value) => { shared.set(key, value); },
    localStorage: { getItem: () => null, setItem: () => {} }, notify: (n) => { noted.push(n); },
    openOverlay: (spec) => { overlays.push(spec); return `overlay-${overlays.length}`; }, closeOverlay: (id) => { closed.push(id); },
    run: (name, args) => { if (name === refused) throw new Error("the space is gone"); resized.push([name, args]); },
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
const { VCS_BLUE } = await import("../logic/ui-icons.js");
const { translator } = await import("../../../core/i18n/i18n.js");

function busStandIn() {
  const waits = new Map();
  return { id: "bus-1", open: () => waits.size, wait: (key) => new Promise((done) => waits.set(key, done)), answer: (key, value) => { waits.get(key)?.(value); waits.delete(key); } };
}
const bus = busStandIn();
const bound = []; // the app's key bindings
function host() {
  // refuses: Herdr's limit on outstanding tasks is reached. stopped: the press or key being handled
  // was kept from what lies outside the element that took it.
  const h = { going: 0, timers: [], notified: 0, copied: [], refuses: false, stopped: false };
  const task = (start) => { if (h.refuses) throw new Error("outstanding host task limit reached (1024)"); return start(); };
  h.cx = new Proxy({}, {
    get: (_t, k) => {
      if (k === "spawn") return (fn) => task(() => { h.going++; fn(h.cx).finally(() => { h.going--; }); return ANY; });
      if (k === "notify") return () => { h.notified++; };
      if (k === "timer") return { every: (ms, fn) => { h.timers.push({ every: ms, fn }); return ANY; }, after: (ms, fn) => task(() => { h.timers.push({ after: ms, fn }); return ANY; }) };
      if (k === "stop_propagation") return () => { h.stopped = true; };
      if (k === "bind_keys") return (keys) => bound.push(...keys);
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
// again: the copy a switch of layouts starts, in the app that ran the one before.
async function openButton(lang = "en", { again = false } = {}) {
  if (!again) forgetPrState();
  overlays = []; closed = []; resized = []; noted = []; ran.length = 0;
  const h = host(), block = new PrButtonBlock();
  Object.assign(block, { t: translator(lang), lang, bus, locks: { holder: (repo) => (repo.root === busyAt ? { label: "Committing…" } : null) } });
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

// A popup opened by a press on a new button, everything read. reread: Refresh, answered; what it
// brought is drawn by the next render. turnPrs: that many of octo-home's, all its turn, from number
// `from` on, the lowest the newest.
const turnPrs = (from, to, rest) => Array.from({ length: to - from + 1 }, (_, i) => pr("octo-org/shop", from + i, "octo-home", from + i, rest));
const only = (...nodes) => ({ "octo-home": { ...WORK, mine: found(...nodes) } });
async function opened(accounts, { zoom } = {}) {
  gh.accounts = accounts;
  if (zoom) SETTINGS = { zoom };
  for (const [path] of files) if (path.endsWith("settings.json")) files.delete(path);
  const { block, h, start } = await openButton();
  await start();
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  await h.settle();
  const { popup, h: ph, key } = openPopup(overlays[0]);
  popup.render(ph.cx);
  const reread = async (next) => { gh.accounts = next; popup.refresh(); await deliver(block, h); };
  return { block, h, popup, ph, key, reread, numbers: () => titlesOf(popup, ph).map((title) => Number(title.split(" ").at(-1))) };
}
const menuOf = (popup, h) => find(popup.render(h.cx), "pr-menu-").filter((node) => /-\d/.test(node.calls.id[0]));
// Lets what waits run without waiting for what is held.
const soon = async () => { for (let i = 0; i < 20; i++) await new Promise((done) => setImmediate(done)); };
// Esc as Herdr handles it: its action goes up from the keyboard's element, and closes the overlay
// unless an element on the way kept it.
function pressEscape(popup, h) {
  const { actions } = view(popup.render(h.cx));
  h.stopped = false;
  actions?.["overlay.close"]?.({}, h.cx);
  if (!h.stopped) closed.push("by Esc");
}
// Tab as Herdr hands it out: the action bound to it in the popup's key context, or, with none, the
// window's own Tab, of which the popup isn't told. Whether the popup took it.
function pressTab(popup, h) {
  const { calls, actions } = view(popup.render(h.cx)), context = calls.key_context?.[0];
  const key = context && bound.find((one) => one.keystroke === "tab" && one.context === context);
  if (key) actions[key.action]({}, h.cx);
  return Boolean(key);
}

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
  pressEscape(popup, ph);
  assert.equal(menu().length, 0);
  assert.deepEqual(closed, [], "Esc closed the menu alone");
  pressEscape(popup, ph);
  assert.deepEqual(closed, ["by Esc"], "and now closes the popup");
  closed.length = 0;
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
  assert.equal(linesOf(popup, ph).at(-1), "Hidden PRs1");
  find(popup.render(ph.cx), "pr-line-").at(-1).calls.on_click[0]({}, ph.cx);
  rowsOf(popup, ph).at(-1).calls.on_right(rightPress, ph.cx);
  assert.equal(textOf(menu()[3]), "Show Again");
  menu()[3].calls.on_left({}, ph.cx);
  await deliver(block, h);
  assert.deepEqual([numberOf(block, h), settingsFile().prList.hidden], ["2", {}]);

  // The account menu narrows the popup, not the button.
  find(popup.render(ph.cx), "pr-account")[0].calls.on_left({}, ph.cx);
  assert.deepEqual(menu().map(textOf), ["All accounts33 PRs", "octo-home32 PRs", "octo-work1 PR"]);
  assert.deepEqual(menu().map((node) => view(node.children.at(-1)).calls.text_color[0]), ["foreground", "muted", "muted"], "the item the keyboard is on has its background");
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

// Words in the list's place leave no line behind them for the keyboard to fold unseen.
{
  const { popup, key, h, block } = await opened({ "octo-home": { ...WORK, mine: found() } });
  key("down"); key("enter"); key("left");
  await deliver(block, h);
  const { prChoices } = await import("../shared/pr-state.js");
  assert.deepEqual(prChoices().folded, {});
  popup.close();
  await soon();
  reset();
}

// The account shown has no pull request and the other couldn't be read: both are said. The words in
// the list's place that name the failure say it alone.
{
  const { popup, ph, h, block } = await opened({ "octo-home": { ...WORK, mine: found() }, "octo-work": "HTTP 403" });
  const pick = async (i) => { find(popup.render(ph.cx), "pr-account")[0].calls.on_left({}, ph.cx); menuOf(popup, ph)[i].calls.on_left({}, ph.cx); await deliver(block, h); };
  const failed = () => find(popup.render(ph.cx), "pr-failed").map(textOf), words = () => textOf(view(popup.render(ph.cx)));
  const said = "Couldn't read octo-work: HTTP 403";
  await pick(1);
  assert.deepEqual(failed(), [said]);
  assert.ok(words().endsWith("No open pull requests"), words());
  await pick(2);
  assert.deepEqual([failed(), words().split(said).length - 1], [[], 1]);
  popup.close();
  await soon();
  reset();
}

// GitHub refuses the sign-in of an account never read, and the other has only one that waits: nobody
// says that nothing is the person's turn, nor that the account has 0. The button, the line under the
// header and the words in the list's place say the same.
{
  const refused = { code: 1, stdout: '{"message":"Bad credentials","status":"401"}', stderr: "gh: Bad credentials (HTTP 401)\n" };
  const said = "Check the sign-in of octo-work, then refresh: gh: Bad credentials (HTTP 401)";
  const { popup, ph, h, block, reread } = await opened({ "octo-home": { ...WORK, mine: found(HOME.mine.nodes[1]) }, "octo-work": refused });
  const failed = () => find(popup.render(ph.cx), "pr-failed").map(textOf);
  const account = () => find(popup.render(ph.cx), "pr-account")[0].calls.on_left({}, ph.cx);
  assert.deepEqual([buttonOf(block, h).calls.tooltip[0], failed()], [said, [said]]);
  assert.deepEqual(linesOf(popup, ph), ["Your turn—", "Some accounts couldn't be checked", "Waiting1"]);
  account();
  assert.deepEqual(menuOf(popup, ph).map(textOf), ["All accounts1 PR", "octo-home1 PR", "octo-work—"]);
  menuOf(popup, ph)[1].calls.on_left({}, ph.cx);
  assert.deepEqual(linesOf(popup, ph), ["Your turn0", "Nothing is waiting for you", "Waiting1"]);
  // Alone in the list's place, the reason is in the color of a failure; no pull request isn't one.
  const words = (text) => { const all = []; const walk = (el) => { const node = view(el); if (!node) return; if (textOf(node) === text && node.calls.text_color) all.push(node.calls.text_color[0]); node.children.forEach(walk); }; walk(popup.render(ph.cx)); return all; };
  account();
  menuOf(popup, ph)[2].calls.on_left({}, ph.cx);
  assert.deepEqual([failed(), words(said)], [[], ["ansi3"]]);
  account();
  menuOf(popup, ph)[0].calls.on_left({}, ph.cx);
  await reread({ "octo-home": { ...WORK, mine: found() }, "octo-work": { ...WORK, mine: found() } });
  assert.deepEqual(words("No open pull requests"), ["muted"]);
  // With nothing read of an account and none of the others, the sum isn't one of 0 either.
  await reread({ "octo-home": { ...WORK, mine: found() }, "octo-new": refused });
  account();
  assert.deepEqual(menuOf(popup, ph).map(textOf), ["All accounts—", "octo-home0 PRs", "octo-new—"]);
  popup.close();
  await soon();
  reset();
}

// Every account fails with nothing read before: each one's reason, never a zero.
{
  gh.accounts = { "octo-home": "HTTP 502", "octo-work": "HTTP 403" };
  const { block, h, start } = await openButton("ko");
  await start();
  const said = "octo-home 계정을 읽지 못했습니다: HTTP 502 · octo-work 계정을 읽지 못했습니다: HTTP 403";
  assert.equal(textOf(buttonOf(block, h)), "PR");
  assert.equal(buttonOf(block, h).calls.tooltip[0], said);
  const { popup, h: ph } = openPopup({ props: { key: "k", owner: "bus-1" } }, "ko");
  assert.ok(textOf(view(popup.render(ph.cx))).includes(said));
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

// ---- what was hidden and the settings file

const SETTINGS_FILE = [...files.keys()].find((path) => path.endsWith("settings.json"));
const URL_831 = "https://github.com/octo-corp/checkout/pull/831", AT_831 = new Date(NOW - 12 * 60000).toISOString();
const saveHidden = (hidden) => files.set(SETTINGS_FILE, JSON.stringify({ prList: { hidden, folded: {}, account: null } }));

// An account signed out for a while: what was hidden of it is still hidden when it is back.
{
  saveHidden({ [URL_831]: AT_831 });
  const { block, h, start } = await openButton();
  await start();
  const read = async () => { buttonOf(block, h).calls.on_left(PRESS, h.cx); await h.settle(); bus.answer(overlays.at(-1).props.key, null); await h.settle(); clock += 1000; };
  gh.accounts = { "octo-home": HOME };
  await read();
  gh.accounts = { "octo-home": HOME, "octo-work": WORK };
  await read();
  assert.equal(numberOf(block, h), "1");
  assert.deepEqual(settingsFile().prList.hidden, { [URL_831]: AT_831 });
  reset();
}

// A save whose write hangs past the time it is given: the one after it holds, whenever the first
// one's answer comes.
{
  saveHidden({});
  await openButton();
  const { changePrChoices, savePrChoices, prChoices, prUnsaved } = await import("../shared/pr-state.js");
  const { hidePr, showPr } = await import("../logic/pr-rows.js");
  let free;
  writing = () => new Promise((done) => { free = done; });
  changePrChoices(hidePr(URL_831, AT_831));
  const first = savePrChoices();
  while (!free) await soon();
  writing = () => {};
  clock += 121000;
  changePrChoices(showPr(URL_831));
  await savePrChoices();
  free();
  assert.equal(await first, null);
  assert.deepEqual([settingsFile().prList.hidden, prChoices().hidden, prUnsaved()], [{}, {}, false]);
  reset();
}

// A newer update ends a hiding for good: the copy from before, all that is left once the search that
// brought the update lacks the pull request, stays listed while the save waits and after it. One the
// person hides again meanwhile stays hidden.
{
  const { changePrChoices, savePrChoices, loadPrChoices, prModelNow, readPrList } = await import("../shared/pr-state.js");
  const { hidePr } = await import("../logic/pr-rows.js");
  const before = pr("octo-org/shop", 1, "mona", 120), after = pr("octo-org/shop", 1, "mona", 20);
  const read = (full, ...direct) => { gh.accounts = { "octo-home": { ...WORK, mine: found(), requested: found(before), direct: found(...direct) } }; return readPrList({ full }); };
  for (const again of [false, true]) {
    forgetPrState();
    saveHidden({ [before.url]: before.updatedAt });
    await loadPrChoices();
    await read(true);
    assert.equal(prModelNow(clock).hidden.length, 1);
    await read(false, after);
    let free;
    reading = () => new Promise((done) => { free = done; });
    const saving = savePrChoices();
    while (!free) await soon();
    reading = () => {};
    await read(false);
    assert.equal(prModelNow(clock).hidden.length, 0, "while the save waits");
    if (again) changePrChoices(hidePr(before.url, before.updatedAt));
    free();
    await saving;
    assert.deepEqual([prModelNow(clock).hidden.length, settingsFile().prList.hidden], again ? [1, { [before.url]: before.updatedAt }] : [0, {}]);
  }
  reset();
}

// The settings file can't be read at first: no number until it can, as what is hidden isn't known.
// After three tries the number shows all the same. A file that isn't JSON hides nothing.
{
  saveHidden({ [URL_831]: AT_831 });
  const fails = () => { throw new Error("EIO"); };
  reading = fails;
  const { block, h, start } = await openButton();
  await start();
  assert.equal(numberOf(block, h), "", "the pull requests are read, what is hidden isn't");
  reading = () => {};
  clock += 5000;
  await h.ring();
  assert.equal(numberOf(block, h), "1");

  reading = fails;
  const again = await openButton();
  await again.start();
  const shown = [];
  for (let i = 0; i < 3; i++) { shown.push(numberOf(again.block, again.h)); clock += 5000; await again.h.ring(); }
  assert.deepEqual([...shown, numberOf(again.block, again.h)], ["", "", "2", "2"]);
  reading = () => {};
  clock += 5000;
  await again.h.ring();
  assert.equal(numberOf(again.block, again.h), "1", "read at last");

  files.set(SETTINGS_FILE, "not JSON");
  const broken = await openButton();
  await broken.start();
  assert.equal(numberOf(broken.block, broken.h), "2");
  files.delete(SETTINGS_FILE);
  reset();
}

// A settings read given up fails once, also when its error comes after all, and that late error doesn't
// end the wait for the read going since.
{
  saveHidden({ [URL_831]: AT_831 });
  const { block, h, start } = await openButton();
  const failing = [];
  reading = () => new Promise((_done, fail) => failing.push(() => fail(new Error("EIO"))));
  const started = start();
  await soon();
  clock += 10000;
  const rung = h.ring();
  await soon();
  failing[0]();
  await soon();
  for (const one of h.timers) if (one.every) one.fn(h.cx);
  await soon();
  assert.equal(failing.length, 2, "the second read is still waited for");
  failing[1]();
  await Promise.all([started, rung]);
  await soon();
  assert.equal(numberOf(block, h), "", "two reads failed, not three");
  reading = () => {};
  clock += 5000;
  await h.ring();
  assert.equal(numberOf(block, h), "1");
  files.delete(SETTINGS_FILE);
  reset();
}

// Herdr refuses every task and timer the button's first look asks for: its later ticks take it up.
{
  const { block, h, start } = await openButton();
  h.refuses = true;
  await start();
  h.refuses = false;
  for (let i = 0; i < 2; i++) { clock += 5000; await h.ring(); }
  assert.equal(numberOf(block, h), "2");
  reset();
}

// ---- reads that overlap

// The popup is opened before the button's first read answered. While its read of everything goes, no
// other starts, so what it brings is taken.
{
  const { block, h } = await openButton();
  const held = [];
  gh.hold = () => new Promise((done) => held.push(done));
  for (const one of h.timers.slice()) if (one.after === 0) one.fn(h.cx);
  await soon();
  clock += 1000;
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  await soon();
  assert.deepEqual(gh.asked.map(([, searches]) => searches), [3, 3, 5, 5]);
  gh.hold = null;
  clock += 14000;
  for (const one of h.timers.slice()) if (one.after === 15000 || one.every) one.fn(h.cx);
  await soon();
  for (const done of held) done();
  await h.settle();
  const { popup, h: ph } = openPopup(overlays[0]);
  assert.deepEqual(linesOf(popup, ph), ["Your turn2", "Waiting1", "Team requests30"]);
  assert.equal(gh.asked.length, 4);
  popup.close();
  await h.settle();
  reset();
}

// A switch of layouts ends the button's copy in the middle of a read of everything: the copy that
// starts next waits for none of it.
{
  const { block, h, start } = await openButton();
  await start();
  gh.hold = () => new Promise(() => {});
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  await soon();
  gh.hold = null;
  gh.asked.length = 0;
  const next = await openButton("en", { again: true });
  await next.start();
  buttonOf(next.block, next.h).calls.on_left(PRESS, next.h.cx);
  await next.h.settle();
  assert.deepEqual(gh.asked, [["octo-home", 5], ["octo-work", 5]]);
  const { popup, h: ph } = openPopup(overlays[0]);
  assert.deepEqual(linesOf(popup, ph), ["Your turn2", "Waiting1", "Team requests30"]);
  popup.close();
  await next.h.settle();
  reset();
}

// Another copy of the button starts during a read of everything, and its shorter read is answered
// first: what the longer one brings is taken all the same, and the next shorter reads leave it.
{
  gh.accounts = { "octo-home": HOME };
  const { block, h, start } = await openButton();
  await start();
  let free;
  gh.hold = (searches) => (searches === 5 ? new Promise((done) => { free = done; }) : null);
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  await soon();
  const { popup, h: ph } = openPopup(overlays[0]);
  clock += 60000;
  const next = await openButton("en", { again: true });
  await next.start();
  assert.deepEqual(gh.asked.map(([, searches]) => searches), [3, 5, 3]);
  free();
  await h.settle();
  const all = ["Your turn1", "Waiting1", "Team requests30"];
  assert.deepEqual(linesOf(popup, ph), all);
  clock += 60000;
  await next.h.ring();
  assert.deepEqual([gh.asked.length, linesOf(popup, ph)], [4, all]);
  popup.close();
  await h.settle();
  reset();
}

// A shorter read answered after the read of everything that started later changes nothing.
{
  const { readPrList, prModelNow } = await import("../shared/pr-state.js");
  forgetPrState();
  let free;
  gh.accounts = only(...turnPrs(1, 1));
  gh.hold = () => new Promise((done) => { free = done; });
  const late = readPrList();
  while (!free) await soon();
  gh.hold = null;
  gh.accounts = only(...turnPrs(1, 3));
  await readPrList({ full: true });
  free();
  await late;
  assert.equal(prModelNow(clock).turn, 3);
  reset();
}

// ---- a group for each team

const SHOP_TEAM = ["octo-org", "shop", "Shop"], PAY_TEAM = ["octo-corp", "pay", "Payments"], OLD = 30 * 24 * 60;
const asksTeam = (number, minutes = number) => pr("octo-org/shop", number, "mona", minutes);
// octo-home: 1 asks Shop, 2 both teams, 3 (quiet) Shop, 4 two teams that aren't the person's. octo-work finds 2 too.
const TEAM_PRS = [asksTeam(1), asksTeam(2), asksTeam(3, OLD), asksTeam(4)];
const inTeams = () => {
  gh.teams = {
    "octo-home": teamsIn([SHOP_TEAM], [TEAM_PRS[0].url, [SHOP_TEAM]], [TEAM_PRS[1].url, [SHOP_TEAM, PAY_TEAM]], [TEAM_PRS[2].url, [SHOP_TEAM]], [TEAM_PRS[3].url, [["octo-corp", "a", "A"], ["octo-corp", "b", "B"]]]),
    "octo-work": teamsIn([PAY_TEAM], [TEAM_PRS[1].url, [PAY_TEAM]]),
  };
  return { "octo-home": { ...WORK, mine: found(...turnPrs(50, 51)), requested: found(...TEAM_PRS) }, "octo-work": { ...WORK, mine: found(), requested: found(TEAM_PRS[1]) } };
};

// The header of requests not read yet gives way to a header for each team, shut; the keyboard that was on it
// goes on from the line in its place.
{
  gh.accounts = inTeams();
  gh.accounts["octo-home"].requested = found(...TEAM_PRS.slice(0, 3));
  for (const [path] of files) if (path.endsWith("settings.json")) files.delete(path);
  const { block, h, start } = await openButton();
  await start();
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  const { popup, h: ph, key } = openPopup(overlays[0]);
  assert.deepEqual(linesOf(popup, ph), ["Your turn2", "Team requests", "Bots"]);
  key("down"); key("down"); key("down");
  const on = () => { const [node] = [...find(popup.render(ph.cx), "pr-row-"), ...find(popup.render(ph.cx), "pr-line-")].filter((one) => find(one, "pr-on").length); return node && textOf(find(node, "pr-title")[0] ?? node); };
  assert.equal(on(), "Team requests");
  await h.settle();
  const teams = ["Your turn2", "Payments team1", "Shop team2No updates for over 14 days · 1"];
  assert.deepEqual(linesOf(popup, ph), teams);
  assert.equal(on(), "octo-org/shop change 51", "the pull request right above");
  key("down");
  assert.equal(on(), "Payments team1");
  assert.equal(numberOf(block, h), "2", "team requests aren't counted");
  // One whose team isn't known brings the group of those back, after the teams.
  gh.accounts = inTeams();
  popup.refresh();
  await deliver(block, h);
  popup.touch(ph.cx);
  assert.deepEqual([linesOf(popup, ph), on()], [[...teams, "Team requests1"], "Payments team1"]);

  // Opened by the person, its quiet ones once more by themselves; both are saved and there for the next start.
  const line = (text) => find(popup.render(ph.cx), "pr-line-").find((node) => textOf(node).startsWith(text));
  line("Shop team").calls.on_click[0]({}, ph.cx);
  line("No updates").calls.on_click[0]({}, ph.cx);
  await deliver(block, h);
  const { prUnsaved } = await import("../shared/pr-state.js");
  await until(() => !prUnsaved(), "the choices are saved");
  const all = ["octo-org/shop change 50", "octo-org/shop change 51", "octo-org/shop change 1", "octo-org/shop change 3"];
  assert.deepEqual(titlesOf(popup, ph), all);
  assert.deepEqual(settingsFile().prList.folded, { "team:octo-org/shop": false, "team-quiet:octo-org/shop": false });
  // The shorter reads that follow don't ask of teams, and leave the groups.
  gh.teams = { "octo-home": "HTTP 502", "octo-work": "HTTP 502" };
  gh.asked.length = 0;
  clock += 60000;
  await h.ring();
  assert.deepEqual([gh.asked.map(([, searches]) => searches), titlesOf(popup, ph)], [[3, 3], all]);
  // A read of everything whose question about teams fails keeps them too: no account failed.
  popup.refresh();
  await deliver(block, h);
  popup.touch(ph.cx);
  assert.deepEqual([titlesOf(popup, ph), find(popup.render(ph.cx), "pr-failed").length, find(block.render(h.cx), "pr-count")[0].calls.opacity], [all, 0, undefined]);
  assert.equal(line("Team requests").calls.tooltip?.[0], "Couldn't read the teams of octo-home: HTTP 502");
  popup.close();
  await h.settle();

  gh.accounts = inTeams();
  const next = await openButton();
  await next.start();
  buttonOf(next.block, next.h).calls.on_left(PRESS, next.h.cx);
  await next.h.settle();
  const again = openPopup(overlays[0]);
  assert.deepEqual(titlesOf(again.popup, again.h), all);

  // Each row says which teams it asks; the account menu leaves only that account's.
  const root = () => again.popup.render(again.h.cx);
  find(root(), "pr-line-").find((node) => textOf(node).startsWith("Payments team")).calls.on_click[0]({}, again.h.cx);
  assert.ok(rowsOf(again.popup, again.h)[2].calls.tooltip[0].endsWith("for octo-home, octo-work · Your teams: Payments team, Shop team"));
  find(root(), "pr-account")[0].calls.on_left({}, again.h.cx);
  menuOf(again.popup, again.h)[2].calls.on_left({}, again.h.cx);
  await deliver(next.block, next.h);
  assert.deepEqual([linesOf(again.popup, again.h), titlesOf(again.popup, again.h)], [["Your turn0", "Nothing is waiting for you", "Payments team1"], ["octo-org/shop change 2"]]);
  again.popup.close();
  await next.h.settle();
  reset();
}

// The teams can't be read: the requests stay in one group with the reason, and nothing else says a failure. A long
// name is cut before the number and the words at the right are.
{
  const accounts = inTeams();
  gh.teams["octo-home"] = "no scope";
  const { popup, ph, block, h, reread } = await opened({ "octo-home": accounts["octo-home"] });
  const header = () => find(popup.render(ph.cx), "pr-line-")[1];
  assert.deepEqual([linesOf(popup, ph), header().calls.tooltip?.[0]], [["Your turn2", "Team requests4No updates for over 14 days · 1"], "Couldn't read the teams of octo-home: no scope"]);
  assert.deepEqual([find(popup.render(ph.cx), "pr-failed").length, find(block.render(h.cx), "pr-count")[0].calls.opacity], [0, undefined]);
  const name = "Payments and settlements of every region ".repeat(4).trim();
  gh.teams["octo-home"] = teamsIn([["octo-org", "shop", name]], ...TEAM_PRS.map(({ url }) => [url, [["octo-org", "shop", name]]]));
  await reread(gh.accounts);
  popup.touch(ph.cx);
  assert.deepEqual([linesOf(popup, ph)[1], header().calls.tooltip?.[0]], [`${name} team4No updates for over 14 days · 1`, `${name} team`]);
  const [label, count, side] = header().children.map(view).filter((node) => textOf(node));
  assert.deepEqual([label.calls.min_w, "truncate" in label.calls, "flex_none" in label.calls], [[0], true, false]);
  assert.deepEqual([count, side].map((node) => "flex_none" in node.calls), [true, true]);
  popup.close();
  await soon();
  reset();
}

// Another account signed in after everything was read of the one before: its team requests weren't
// asked for, so their header claims no number.
{
  const { popup, ph, h, block } = await opened({ "octo-home": HOME });
  assert.deepEqual(linesOf(popup, ph), ["Your turn1", "Waiting1", "Team requests30"]);
  gh.accounts = { "octo-work": WORK };
  clock += 60000;
  await h.ring();
  assert.deepEqual(linesOf(popup, ph), ["Your turn1", "Team requests", "Bots"]);
  assert.equal(numberOf(block, h), "1");
  reset();
}

// ---- the popup's list

// The checks of a pull request end under the resting pointer: the icon is another element then, so
// Herdr builds its tooltip again. Another person's checks are fainter than the person's own, and none
// is drawn in a color that shows on the popup.
{
  const checks = (state) => ({ commits: { nodes: [{ commit: { statusCheckRollup: state && { state } } }] } });
  const lists = (state) => ({ "octo-home": { ...WORK, mine: found(pr("octo-org/shop", 1, "octo-home", 1, checks(state))), direct: found(pr("octo-org/shop", 2, "mona", 2, checks(null))) } });
  const { popup, ph, reread } = await opened(lists("PENDING"));
  const icons = () => find(popup.render(ph.cx), "pr-ci-");
  const looks = () => icons().map((node) => { const { text_color, opacity } = view(node.children[0]).calls; return [text_color[0], opacity?.[0] ?? 1]; });
  const [before] = icons();
  assert.deepEqual([before.calls.tooltip[0], looks()], ["checks running", [["working", 1], ["muted", 0.85]]]);
  await reread(lists("FAILURE"));
  const [after] = icons();
  assert.deepEqual([after.calls.tooltip[0], looks()[0]], ["checks failed", ["ansi1", 1]]);
  assert.notEqual(after.calls.id[0], before.calls.id[0]);
  popup.close();
  await soon();
  reset();
}

// The person's turn is all there is, and folded: its header stays, to open it again.
{
  const { popup, ph, numbers } = await opened(only(...turnPrs(1, 2)));
  const press = () => find(popup.render(ph.cx), "pr-line-")[0].calls.on_click[0]({}, ph.cx);
  press();
  assert.deepEqual([linesOf(popup, ph), numbers()], [["Your turn2"], []]);
  press();
  assert.deepEqual(numbers(), [1, 2]);
  reset();
}

// A menu open while a read brings other pull requests: the list stays under it, so the menu acts on
// the row it stands on, and takes the read up once the menu shut. The pull request the menu was of
// is gone then: the keyboard is on the one in its place.
{
  const { popup, ph, key, reread, numbers } = await opened(only(...turnPrs(20, 22)));
  rowsOf(popup, ph)[0].calls.on_right(rightPress, ph.cx);
  await reread(only(...turnPrs(10, 12)));
  await ph.ring();
  assert.deepEqual(numbers(), [20, 21, 22]);
  menuOf(popup, ph)[1].calls.on_left({}, ph.cx);
  assert.deepEqual(ph.copied, ["https://github.com/octo-org/shop/pull/20"]);
  assert.deepEqual(numbers(), [10, 11, 12]);
  key("enter");
  assert.deepEqual(closed, ["overlay-1"]);
  popup.render(ph.cx);
  reset();
}

// The account menu opened between a read and the draw that shows it: every number is of the list on
// the screen.
{
  const { popup, ph, h, block, reread } = await opened({ "octo-home": HOME, "octo-work": WORK });
  const account = () => find(popup.render(ph.cx), "pr-account")[0].calls.on_left;
  account()({}, ph.cx);
  menuOf(popup, ph)[1].calls.on_left({}, ph.cx);
  await deliver(block, h);
  const press = account();
  await reread({ "octo-home": { ...WORK, mine: found() }, "octo-work": WORK });
  press({}, ph.cx);
  assert.deepEqual(menuOf(popup, ph).map(textOf), ["All accounts33 PRs", "octo-home32 PRs", "octo-work1 PR"]);
  popup.close();
  await soon();
  reset();
}

// A right press on a row drawn before a minute passed: its menu is where the row is.
{
  const { popup, ph } = await opened(only(...turnPrs(1, 30)));
  const row = rowsOf(popup, ph)[0];
  clock += 60000;
  row.calls.on_right(rightPress, ph.cx);
  const menu = find(popup.render(ph.cx), "pr-menu").find((node) => node.calls.id[0] === "pr-menu");
  assert.deepEqual([menu.calls.left[0], menu.calls.top[0]], [200, 36 + 28 + 20]);
  reset();
}

// The keyboard's row stays in view through a read that puts others before it.
{
  const { popup, key, reread, numbers } = await opened(only(...turnPrs(40, 42)));
  key("down");
  await reread(only(...turnPrs(1, 30), ...turnPrs(40, 42)));
  assert.ok(numbers().includes(40), String(numbers()));
  key("enter");
  assert.equal(closed.length, 1);
  popup.close();
  await soon();
  reset();
}

// Scrolled away from it, the list stays where it is through a read, and Enter shows the row before
// it opens it.
{
  const { popup, ph, key, reread, numbers } = await opened(only(...turnPrs(1, 30)));
  key("down");
  find(popup.render(ph.cx), "pr-list")[0].calls.on_scroll_wheel[0]({ delta: { y: -600 } }, ph.cx);
  const away = numbers();
  assert.ok(!away.includes(1));
  await reread(only(...turnPrs(1, 35)));
  assert.deepEqual(numbers(), away);
  key("enter");
  assert.deepEqual([closed, numbers()[0]], [[], 1]);
  key("enter");
  assert.equal(closed.length, 1);
  popup.close();
  await soon();
  reset();
}

// The wheel left the keyboard's row half out of view. A minute later the list stands where it did: only
// a read that moves the row, or a list left less room, brings the row back whole.
{
  const { popup, ph, key, reread } = await opened(only(...turnPrs(1, 30)));
  const thumb = () => find(popup.render(ph.cx), "pr-thumb")[0].calls.top[0];
  key("down");
  find(popup.render(ph.cx), "pr-list")[0].calls.on_scroll_wheel[0]({ delta: { y: -48 } }, ph.cx);
  const left = thumb();
  clock += 60000;
  await ph.ring();
  assert.equal(thumb(), left);
  await reread(only(...turnPrs(1, 30)));
  assert.equal(thumb(), left, "a read that moves nothing");
  key("up");
  for (let i = 0; i < 9; i++) key("down");
  assert.equal(thumb(), 0, "the ninth row is the last whole one");
  await reread({ "octo-home": "HTTP 502" });
  assert.ok(thumb() > 0, "the line that names the account took room");
  popup.close();
  await soon();
  reset();
}

// The keyboard's row is gone: the one in its place has the keyboard.
{
  const { popup, ph, key, h, reread } = await opened(only(...turnPrs(1, 3)));
  key("down"); key("down");
  const [first, , third] = turnPrs(1, 3);
  await reread(only(first, third));
  popup.render(ph.cx);
  key("enter");
  popup.close();
  await h.settle();
  assert.deepEqual(ran, [["open", "https://github.com/octo-org/shop/pull/3"]]);
  reset();
}

// Another account picked: its list starts at the top, with no line the keyboard or the pointer is on
// and no title shown whole, though the row they were on is in it. The one shown picked again leaves
// all as it was.
{
  const work = Array.from({ length: 20 }, (_, i) => pr("octo-corp/checkout", 101 + i, "octo-work", 101 + i));
  const { popup, ph, key, h, block, numbers } = await opened({ ...only(...turnPrs(1, 30)), "octo-work": { ...WORK, mine: found(...work) } });
  const root = () => popup.render(ph.cx);
  const pick = async (i) => { find(root(), "pr-account")[0].calls.on_left({}, ph.cx); menuOf(popup, ph)[i].calls.on_left({}, ph.cx); await deliver(block, h); };
  const stands = () => [
    find(root(), "pr-thumb")[0].calls.top[0], numbers()[0],
    rowsOf(popup, ph).filter((node) => node.calls.bg).length,
    find(root(), "pr-title").filter((node) => "whitespace_normal" in node.calls).length,
    find(root(), "pr-more").filter((node) => node.calls.tooltip).length,
  ];
  for (let i = 0; i < 20; i++) key("down");
  key("space");
  rowsOf(popup, ph)[2].calls.on_hover[0](true, ph.cx);
  const before = stands();
  assert.ok(before[0] > 0 && before[1] > 1, String(before));
  assert.deepEqual(before.slice(2), [1, 1, 2]);
  await pick(0);
  assert.deepEqual(stands(), before);
  await pick(1);
  assert.deepEqual(stands(), [0, 1, 0, 0, 0]);
  key("down"); key("down");
  find(root(), "pr-list")[0].calls.on_scroll_wheel[0]({ delta: { y: -600 } }, ph.cx);
  await pick(2);
  assert.deepEqual(stands(), [0, 101, 0, 0, 0]);
  popup.close();
  await soon();
  reset();
}

// → on a row opens its menu where the … button does, after the row is brought into view; the menu's
// own keys go on from there.
{
  const { popup, ph, key, numbers } = await opened(only(...turnPrs(1, 30)));
  const spot = () => { const { left, top } = find(popup.render(ph.cx), "pr-menu").find((node) => node.calls.id[0] === "pr-menu").calls; return [left[0], top[0]]; };
  key("down"); key("down");
  find(popup.render(ph.cx), "pr-more")[1].calls.on_left({}, ph.cx);
  const there = spot();
  key("left");
  assert.equal(menuOf(popup, ph).length, 0);
  key("right");
  assert.deepEqual(menuOf(popup, ph).map(textOf), ["Open on GitHub", "Copy Link", "Copy Branch Name", "Hide Until It Changes"]);
  assert.deepEqual(spot(), there);
  key("down"); key("enter");
  assert.deepEqual(ph.copied, ["https://github.com/octo-org/shop/pull/2"]);
  find(popup.render(ph.cx), "pr-list")[0].calls.on_scroll_wheel[0]({ delta: { y: -600 } }, ph.cx);
  assert.ok(!numbers().includes(2));
  key("right");
  assert.deepEqual([numbers()[0], menuOf(popup, ph).length], [2, 4]);
  popup.close();
  await soon();
  reset();
}

// Tab opens the account menu, on the account shown. With a menu open or one account it stays the
// window's own.
{
  const { popup, ph, key } = await opened({ "octo-home": HOME, "octo-work": WORK });
  assert.equal(pressTab(popup, ph), true);
  assert.deepEqual(menuOf(popup, ph).map(textOf), ["All accounts33 PRs", "octo-home32 PRs", "octo-work1 PR"]);
  assert.equal(pressTab(popup, ph), false);
  assert.equal(menuOf(popup, ph).length, 3);
  key("down"); key("enter");
  assert.equal(textOf(find(popup.render(ph.cx), "pr-account")[0]), "octo-home");
  popup.close();
  await soon();
  const one = await opened({ "octo-home": HOME });
  assert.deepEqual([pressTab(one.popup, one.ph), menuOf(one.popup, one.ph).length], [false, 0]);
  one.popup.close();
  await soon();
  reset();
}

// The line the keyboard is on has a bar over its left end, of whatever kind it is; the one under the
// pointer has none. The bar takes no room of the line's.
{
  const old = Array.from({ length: 2 }, (_, i) => pr("octo-org/shop", 50 + i, "mona", 30 * 24 * 60));
  const { popup, ph, key } = await opened({ "octo-home": { ...WORK, mine: { issueCount: 80, nodes: turnPrs(1, 2) }, requested: found(...old) } });
  const root = () => popup.render(ph.cx);
  const lines = () => [...find(root(), "pr-row-"), ...find(root(), "pr-line-")];
  const marked = () => lines().filter((node) => find(node, "pr-on").length);
  find(root(), "pr-line-")[1].calls.on_click[0]({}, ph.cx);
  rowsOf(popup, ph)[1].calls.on_hover[0](true, ph.cx);
  const seen = [];
  for (let i = 0; i < 6; i++) key("up");
  for (let i = 0; i < 6; i++) {
    const [line] = marked();
    assert.equal(marked().length, 1);
    seen.push(textOf(find(line, "pr-title")[0] ?? line));
    const { absolute, left, top, bottom, w, bg } = find(line, "pr-on")[0].calls;
    assert.deepEqual([absolute, left, top, bottom, w, bg], [[], [0], [0], [0], [2], ["accent"]]);
    key("down");
  }
  assert.deepEqual(seen, ["Your turn2", "octo-org/shop change 1", "octo-org/shop change 2", "Team requests2", "No updates for over 14 days · 2", "octo-home: 80 of your own · See all on GitHub"]);
  popup.close();
  await soon();
  reset();
}

// The thumb: a read that makes the list longer while it is held doesn't throw the list elsewhere, and
// a move with no button down lets go of it. Its way is measured in window px, so by Herdr's zoom.
{
  const { popup, ph, reread, numbers } = await opened(only(...turnPrs(1, 30)));
  const list = () => find(popup.render(ph.cx), "pr-list")[0], thumb = () => find(popup.render(ph.cx), "pr-thumb")[0];
  const move = (y, pressed_button = "left") => list().calls.on_mouse_move[0]({ position: { y }, pressed_button }, ph.cx);
  thumb().calls.on_left({ position: { y: 100 } }, ph.cx);
  move(200);
  const held = numbers();
  assert.ok(held[0] > 3);
  await reread(only(...turnPrs(1, 50)));
  popup.render(ph.cx);
  move(201);
  assert.ok(Math.abs(numbers()[0] - held[0]) <= 1, `${held[0]} → ${numbers()[0]}`);
  const there = numbers();
  move(300, null);
  move(320);
  assert.deepEqual(numbers(), there);
  reset();
}
// A read that moves the keyboard's row while the thumb is held leaves the list under the hand.
for (const size of [30, 35]) {
  const { popup, ph, key, reread, numbers } = await opened(only(...turnPrs(1, 30)));
  for (let i = 0; i < 30; i++) key("down");
  const move = (y) => find(popup.render(ph.cx), "pr-list")[0].calls.on_mouse_move[0]({ position: { y }, pressed_button: "left" }, ph.cx);
  find(popup.render(ph.cx), "pr-thumb")[0].calls.on_left({ position: { y: 400 } }, ph.cx);
  move(395);
  const [held] = numbers(), near = () => assert.ok(Math.abs(numbers()[0] - held) <= 1, `${size}: ${held} → ${numbers()[0]}`);
  const updated = turnPrs(1, size);
  updated[29].updatedAt = new Date(NOW).toISOString();
  await reread(only(...updated));
  near();
  move(394);
  near();
  popup.close();
  await soon();
  reset();
}
for (const zoom of [1, 2]) {
  const { popup, ph, numbers } = await opened(only(...turnPrs(1, 30)), { zoom });
  const thumb = find(popup.render(ph.cx), "pr-thumb")[0], way = 470 - 36 - thumb.calls.h[0];
  const move = (y) => find(popup.render(ph.cx), "pr-list")[0].calls.on_mouse_move[0]({ position: { y }, pressed_button: "left" }, ph.cx);
  thumb.calls.on_left({ position: { y: 100 } }, ph.cx);
  move(100 + way * zoom - 30 * zoom);
  assert.ok(!numbers().includes(30), `${zoom}: not at the end yet`);
  move(100 + way * zoom);
  assert.equal(numbers().at(-1), 30, `${zoom}: the thumb's whole way is the list's`);
  reset();
}

// ---- the button at a zoom, and its popups' answers

// The block takes layout px and the popup's place is in window px, whatever Herdr's zoom.
for (const zoom of [0.75, 1.5]) {
  SETTINGS = { zoom };
  const { block, h, start } = await openButton();
  await start();
  find(block.render(h.cx), "pr-button-fit")[0].calls.on_size_change[0]({ width: 48 * zoom });
  assert.deepEqual(resized, [["layout.resize", { id: "git-pr-button", px: 52 }]], String(zoom));
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  assert.equal(overlays[0].at.x + 620 * zoom, 1700 - 2 * zoom + 52 * zoom, "the popup's right edge on the block's");
  bus.answer(overlays[0].props.key, null);
  await h.settle();
  reset();
}

// The button opens a popup and is no switch: its icon is in the Git button icon's color and its word in the
// text color with the popup shut or open, which only lights its background, and the number is in the
// accent. Only a failed read dims.
{
  const { block, h, start } = await openButton();
  await start();
  const looks = () => {
    const button = buttonOf(block, h), count = find(block.render(h.cx), "pr-count")[0];
    return [view(button.children[0]).calls.text_color?.[0] ?? null, button.calls.text_color[0], button.calls.bg?.[0] ?? null, button.calls.opacity?.[0] ?? 1, count?.calls.text_color[0] ?? null, count?.calls.opacity?.[0] ?? 1];
  };
  assert.deepEqual(looks(), [VCS_BLUE, "foreground", null, 1, "accent", 1]);
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  assert.deepEqual(looks(), [VCS_BLUE, "foreground", "selected", 1, "accent", 1]);
  bus.answer(overlays[0].props.key, null);
  await h.settle();
  gh.accounts["octo-work"] = "HTTP 502: Bad Gateway";
  clock += 60000;
  await h.ring();
  assert.deepEqual(looks(), [VCS_BLUE, "foreground", null, 1, "accent", 0.5], "the number that may be old");
  reset();
  gh.accounts = { "octo-home": "HTTP 502: Bad Gateway" };
  const failed = await openButton();
  await failed.start();
  assert.deepEqual([buttonOf(failed.block, failed.h).calls.text_color[0], buttonOf(failed.block, failed.h).calls.opacity], ["foreground", [0.5]], "with no number the button");
  reset();
}

// Closed and opened again before the first popup's answer came: that answer leaves the button lit for
// the second one.
{
  const { block, h, start } = await openButton();
  await start();
  const press = () => buttonOf(block, h).calls.on_left(PRESS, h.cx), lit = () => "bg" in buttonOf(block, h).calls;
  press(); press(); press();
  assert.equal(overlays.length, 2);
  bus.answer(overlays[0].props.key, null);
  await h.settle();
  assert.equal(lit(), true);
  bus.answer(overlays[1].props.key, null);
  await h.settle();
  assert.equal(lit(), false);
  reset();
}

// ---- the worktrees of the pull requests' branches

const ROOT = realpathSync(tempDir("workbench-pr-work-"));
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_AUTHOR_NAME: "Ann Lee", GIT_AUTHOR_EMAIL: "ann@example.com", GIT_COMMITTER_NAME: "Ann Lee", GIT_COMMITTER_EMAIL: "ann@example.com" } });
// The repository of octo-org/shop on fix/1, a worktree of it for each of names: { folder: branch }.
function shop(name, trees) {
  const dir = join(ROOT, name);
  mkdirSync(dir);
  git(dir, "init", "-q", "-b", "fix/1");
  writeFileSync(join(dir, "a.txt"), "one\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "one");
  git(dir, "remote", "add", "origin", "git@github.com:octo-org/shop.git");
  for (const [folder, branch] of Object.entries(trees)) git(dir, "worktree", "add", "-q", "-b", branch, join(dir, "..", folder));
  return dir;
}
// Terminals, one a space: { address: folder }. front: the address the focus is on.
const herdrWith = (folders, front) => ({
  agents: [],
  terminals: Object.entries(folders).map(([address, cwd]) => ({ address, cwd, state: "live" })),
  panes: Object.entries(folders).map(([address, cwd]) => ({ pane: `pane-${address}`, terminal: address, tab: `tab-${address}`, cwd })),
  spaces: Object.entries(folders).map(([address, cwd]) => ({ id: `space-${address}`, folder: cwd, active: address === front, machine: address.includes("/") ? address.split("/")[0] : null, tabs: [{ id: `tab-${address}` }] })),
  focused: front ? { space: `space-${front}`, pane: `pane-${front}`, terminal: front, cwd: folders[front] } : null,
});
const SHOP = { headRepository: { nameWithOwner: "octo-org/shop" } };
const worksOf = (popup, h) => rowsOf(popup, h).map((node) => [...find(node, "pr-current"), ...find(node, "pr-tree")].map(textOf).join("|"));
const goes = () => resized.filter(([name]) => name === "pane.focus" || name === "space.new");
// Waits until `met` holds, two seconds at most.
async function until(met, what) {
  for (let i = 0; i < 400 && !met(); i++) await new Promise((done) => setTimeout(done, 5));
  assert.ok(met(), what);
}
// The … button's left neighbor on the row, with the pointer on it.
const goButton = (popup, h, i) => { rowsOf(popup, h)[i].calls.on_hover[0](true, h.cx); return find(rowsOf(popup, h)[i], "pr-go")[0]; };
// What the popup answered, handed to the button's copy as Herdr's shared value does.
async function answered(block, h) {
  await soon();
  await deliver(block, h);
  await until(() => goes().length || noted.length, "the button's copy went there or said why not");
}

// The rows say which worktree has their branch: the followed folder's says so, others their folder's name.
// A row that has somewhere to go has a button for it under the pointer, in a place every row keeps.
{
  const one = shop("one", { "paper tags": "fix/2", idle: "fix/3" });
  const at = (name) => join(ROOT, name);
  mkdirSync(join(one, "src"));
  herdrNow = herdrWith({ a: join(one, "src"), b: at("paper tags") }, "a");
  let release;
  shell = () => new Promise((done) => { release = done; });
  gh.accounts = only(...turnPrs(1, 4, SHOP), ...turnPrs(5, 5, { headRepository: { nameWithOwner: "mona/shop" }, isCrossRepository: true }));
  const { block, h, start } = await openButton();
  await start();
  assert.deepEqual(asked, [], "nothing is read of the folders until the popup opens");
  const open = () => { buttonOf(block, h).calls.on_left(PRESS, h.cx); return openPopup(overlays.at(-1)); };
  const { popup, h: ph, key } = open();
  await soon();
  await until(() => release, "the folders are read");
  assert.deepEqual(asked, [[null, [join(one, "src"), at("paper tags")]]]);
  assert.deepEqual(worksOf(popup, ph), ["", "", "", "", ""], "the list doesn't wait for the worktrees");
  release();
  await until(() => shells === 0, "the read ends");
  await soon();
  const before = ph.notified;
  await ph.ring();
  assert.ok(ph.notified > before);
  assert.deepEqual(worksOf(popup, ph), ["Current branch", "paper tags", "idle", "", ""]);
  assert.deepEqual(rowsOf(popup, ph).map((node) => node.calls.h[0]), [44, 44, 44, 44, 44]);
  // Drawn again with nothing read since, the worktrees aren't looked for again.
  const { trees } = popup.look();
  popup.touch(ph.cx);
  assert.equal(popup.look().trees, trees);
  assert.ok(rowsOf(popup, ph)[1].calls.tooltip[0].endsWith(`Worktree: ${at("paper tags")} (this computer)`));

  // Every row keeps the button's place; only one with somewhere to go draws it, under the pointer or the keyboard.
  assert.equal(find(popup.render(ph.cx), "pr-go").length, 5);
  assert.deepEqual([0, 1, 2, 3].map((i) => goButton(popup, ph, i).children.length), [0, 1, 1, 0]);
  assert.match(goButton(popup, ph, 1).calls.tooltip[0], /its terminal/);
  assert.match(goButton(popup, ph, 2).calls.tooltip[0], /new space/);
  rowsOf(popup, ph)[2].calls.on_hover[0](false, ph.cx);
  key("down"); key("down");
  assert.equal(find(rowsOf(popup, ph)[1], "pr-go")[0].children.length, 1);

  // The menu of each: going there, making a worktree, or neither for the followed one and a fork's.
  const labels = (i) => { rowsOf(popup, ph)[i].calls.on_right(rightPress, ph.cx); const got = menuOf(popup, ph).map(textOf); key("escape"); return got; };
  const [plain] = [["Open on GitHub", "Copy Link", "Copy Branch Name", "Hide Until It Changes"]];
  assert.deepEqual(labels(0), plain);
  assert.deepEqual(labels(1), ["Open on GitHub", "Go to Work", ...plain.slice(1)]);
  assert.deepEqual(labels(3), ["Open on GitHub", "Open as Worktree…", ...plain.slice(1)]);
  assert.deepEqual(labels(4), plain);

  // Going to a terminal: the popup closes, and the button's copy reads the folder again before it moves the focus.
  shell = async () => {};
  asked = [];
  goButton(popup, ph, 1).calls.on_left({}, ph.cx);
  assert.equal(closed.length, 1);
  await answered(block, h);
  assert.equal(asked.length, 1);  assert.deepEqual(goes(), [["pane.focus", { terminal: "b" }]]);

  // Opened again: what was read is drawn at once, for the folder the focus is on now.
  herdrNow = herdrWith({ a: join(one, "src"), b: at("paper tags") }, "b");
  shell = () => new Promise(() => {});
  clock += 1000;
  const again = open();
  assert.deepEqual(worksOf(again.popup, again.h), ["one", "Current branch", "idle", "", ""]);
  shell = async () => {};

  // No terminal there: a new space on the folder, on this computer. From the menu too.
  resized = [];
  rowsOf(again.popup, again.h)[2].calls.on_right(rightPress, again.h.cx);
  menuOf(again.popup, again.h)[1].calls.on_left({}, again.h.cx);
  await soon(); await deliver(block, h);
  await until(() => goes().length, "somewhere was gone to");
  assert.deepEqual(goes(), [["space.new", { folder: at("idle"), machine: "" }]]);
  assert.deepEqual(noted, []);
  popup.close();
  reset();
}

// Opens the popup on accounts' pull requests with the worktrees read.
async function openedWork(folders, front, ...nodes) {
  herdrNow = herdrWith(folders, front);
  const got = await opened(only(...nodes));
  await until(() => shells === 0, "the read ends");
  await soon();
  got.popup.touch(got.ph.cx);
  return got;
}

// Beside the name of a row's worktree, "Current branch" too, one dot for the agents in it: the most urgent one's
// state in the sidebar's color, a ring for idle. The tooltip names each. An agent no space shows counts, on
// whatever machine and in a folder under the worktree; Go to Work doesn't go to it but opens a space.
{
  const eight = shop("eight", { quiet: "fix/2", hidden: "fix/3", both: "fix/4" }), at = (name) => join(ROOT, name);
  shop("nine", { remote: "fix/5" });
  mkdirSync(join(at("hidden"), "src"));
  const program = { key: "claude", name: "Claude Code", agent: true };
  const agent = (address, cwd, status, rest = {}) => ({ address, cwd, state: "live", status, program, title: "one", ...rest });
  // The space shows a, b and c; the rest were started by another agent.
  const shown = herdrWith({ a: eight, b: at("quiet"), c: at("both") }, "a");
  const others = [
    agent("d", join(at("hidden"), "src"), "done"), agent("e", at("both"), "error", { program: { key: "codex", name: "Codex", agent: true } }),
    agent("far/f", at("remote"), "working"), agent("over", at("quiet"), "blocked", { state: "finished" }),
  ];
  // b is no agent. agents() has its own word for a and c.
  const herdr = (a, c, rest = others) => ({
    ...shown, agents: [{ address: "a", status: a }, { address: "c", status: c }],
    terminals: [...shown.terminals.map((one) => (one.address === "b" ? one : { ...one, status: "idle", program, title: "one" })), ...rest],
  });
  herdrNow = herdr("done", "working");
  const { popup, ph, block, h } = await opened(only(...turnPrs(1, 6, SHOP)));
  await until(() => shells === 0, "the read ends");
  await soon();
  await ph.ring();
  const dots = () => rowsOf(popup, ph).map((node) => {
    const [place] = [...find(node, "pr-current"), ...find(node, "pr-tree")], [dot] = find(node, "pr-agent");
    if (!dot) return null;
    assert.equal(view(place.children.at(-1)), dot, "right after the name");
    const { size, flex_none, bg, border, border_color } = dot.calls;
    assert.deepEqual([size, flex_none], [[7], []]);
    return bg ? bg[0] : ["ring", border[0], border_color[0]];
  });
  const RING = ["ring", 1.5, "idle"];
  const tips = () => rowsOf(popup, ph).map((node) => node.calls.tooltip[0].split(" · ").slice(5).join(" · "));
  assert.deepEqual(worksOf(popup, ph), ["Current branch", "quiet", "hidden", "both", "remote", ""]);
  assert.deepEqual(dots(), ["done", null, RING, "blocked", "working", null]);
  assert.deepEqual(tips(), ["Claude Code done", "", "Claude Code idle", "Codex needs you, Claude Code working", "Claude Code working", ""]);
  assert.deepEqual(rowsOf(popup, ph).map((node) => node.calls.h[0]), [44, 44, 44, 44, 44, 44]);
  // Short of room the name is cut, down to nothing: its box never gets narrower than its icon and the dot.
  const [bare, dotted] = find(popup.render(ph.cx), "pr-tree");
  assert.deepEqual([bare, dotted].map((node) => node.calls.min_w[0]), [0, 12 + 4 + 4 + 7]);
  assert.deepEqual([view(dotted.children[1]).calls.min_w, view(dotted.children[1]).calls.truncate], [[0], []]);

  // A state that changed is drawn at the next look, from the worktrees as they were read; a title alone draws nothing,
  // and no draw reads Herdr's lists, which would have it drawn at every change of a terminal.
  const { trees } = popup.look(), reads = asked.length, drawn = () => ph.notified;
  let before = drawn();
  await ph.ring();
  herdrNow = { ...herdrNow, terminals: herdrNow.terminals.map((one) => ({ ...one, title: "two" })) };
  await ph.ring();
  assert.equal(drawn(), before, "only the titles changed");
  herdrNow = herdr("blocked", "idle", [agent("d", at("quiet"), "working"), others[1], { ...others[2], state: "finished" }]);
  await ph.ring();
  assert.ok(drawn() > before);
  const looked = listings;
  assert.deepEqual(dots(), ["blocked", null, "working", "blocked", null, null], "where each is stays as read");
  assert.equal(listings, looked);
  assert.equal(popup.look().trees, trees);
  assert.equal(asked.length, reads);

  // An open menu leaves the rows as they are.
  rowsOf(popup, ph)[0].calls.on_right(rightPress, ph.cx);
  herdrNow = herdr("working", "idle");
  before = drawn();
  await ph.ring();
  assert.deepEqual([drawn(), dots()[0]], [before, "blocked"]);
  popup.shutMenu(ph.cx);
  await ph.ring();
  assert.equal(dots()[0], "working");

  // Refresh finds where each is now.
  herdrNow = herdr("done", "idle", [agent("d", at("quiet"), "working")]);
  popup.refresh();
  await deliver(block, h);
  await until(() => { popup.touch(ph.cx); return dots()[1] !== null; }, "Refresh reads the agents' folders");
  await ph.ring();
  assert.deepEqual(dots(), ["done", "working", null, RING, null, null]);

  // Only an agent out of sight there: a new space, not that agent.
  herdrNow = herdr("done", "idle");
  popup.refresh();
  await deliver(block, h);
  await until(() => { popup.touch(ph.cx); return worksOf(popup, ph)[2] === "hidden" && shells === 0; }, "the folders are read again");
  assert.match(goButton(popup, ph, 2).calls.tooltip[0], /new space/);
  resized = [];
  goButton(popup, ph, 2).calls.on_left({}, ph.cx);
  await answered(block, h);
  assert.deepEqual(goes(), [["space.new", { folder: at("hidden"), machine: "" }]]);
  popup.close();
  reset();
}

// The folder left the branch, or is gone, or couldn't be read, or Herdr refuses: nothing is opened in
// its place, and the person is told.
{
  const two = shop("two", { left: "fix/2" }), left = join(ROOT, "left");
  const press = async () => {
    const { popup, ph, block, h } = await openedWork({ a: two, b: left }, "a", ...turnPrs(1, 2, SHOP));
    return async () => { goButton(popup, ph, 1).calls.on_left({}, ph.cx); await answered(block, h); popup.close(); };
  };
  const told = () => { const got = [noted.map((n) => n.title), noted.map((n) => n.body), goes()]; noted = []; return got; };
  let go = await press();
  refused = "pane.focus";
  await go();
  refused = null;
  assert.deepEqual(told(), [["Couldn't go to the work"], ["the space is gone"], []]);
  go = await press();
  shell = async () => { throw new Error("no answer"); };
  await go();
  assert.deepEqual(told(), [["Couldn't go to the work"], [`The worktree at ${left} couldn't be read\nno answer`], []]);
  shell = async () => {};
  go = await press();
  git(left, "checkout", "-q", "-b", "other");
  await go();
  assert.deepEqual(told(), [["Couldn't go to the work"], [`${left} isn't on fix/2 any more`], []]);
  git(left, "checkout", "-q", "fix/2");
  go = await press();
  renameSync(left, join(ROOT, "elsewhere"));
  await go();
  assert.deepEqual(told(), [["Couldn't go to the work"], [`The folder ${left} isn't there`], []]);
  reset();
}

// A terminal that ended after the popup opened is no place to go: a new space.
{
  const three = shop("three", { quit: "fix/2" }), quit = join(ROOT, "quit");
  const { popup, ph, block, h } = await openedWork({ a: three, b: quit }, "a", ...turnPrs(1, 2, SHOP));
  herdrNow = herdrWith({ a: three }, "a");
  goButton(popup, ph, 1).calls.on_left({}, ph.cx);
  await answered(block, h);
  assert.deepEqual(goes(), [["space.new", { folder: quit, machine: "" }]]);
  popup.close();
  reset();
}

// Each machine is read by itself: one that fails or hangs has no marks and holds none back. What is on
// another machine is gone to there.
{
  const four = shop("four", { away: "fix/2" }), away = join(ROOT, "away");
  shell = async (on) => { if (on === "broken") throw new Error("unreachable"); };
  const { popup, ph, block, h } = await openedWork({ "broken/a": four, "far/b": away }, null, ...turnPrs(1, 2, SHOP));
  assert.deepEqual(asked.map(([on]) => on).sort(), ["broken", "far"]);
  assert.deepEqual(worksOf(popup, ph), ["four", "away"], "as far says, whose repository it is too");
  assert.ok(rowsOf(popup, ph)[1].calls.tooltip[0].endsWith("(far)"));
  goButton(popup, ph, 0).calls.on_left({}, ph.cx);
  await answered(block, h);
  assert.deepEqual(goes(), [["space.new", { folder: four, machine: "far" }]]);
  popup.close();
  reset();
}

// The answer of an earlier read that comes last changes nothing.
{
  const five = shop("five", { turned: "fix/2" }), turned = join(ROOT, "turned");
  const holds = [];
  shell = () => new Promise((done) => holds.push(done));
  herdrNow = herdrWith({ a: five, b: turned }, "a");
  gh.accounts = only(...turnPrs(1, 3, SHOP));
  const { block, h, start } = await openButton();
  await start();
  const press = () => buttonOf(block, h).calls.on_left(PRESS, h.cx);
  press();
  await until(() => holds.length === 1, "the first read answers");
  press();
  git(turned, "checkout", "-q", "-b", "fix/3");
  press();
  await until(() => holds.length === 2, "the second read answers");
  const { popup, h: ph } = openPopup(overlays.at(-1));
  holds[1]();
  await soon();
  assert.deepEqual(worksOf(popup, ph), ["Current branch", "", "turned"]);
  holds[0]();
  await soon();
  popup.touch(ph.cx);
  assert.deepEqual(worksOf(popup, ph), ["Current branch", "", "turned"]);

  // Refresh reads the folders again, for the focus the popup opened on, whatever has it since.
  shell = async () => {};
  git(turned, "checkout", "-q", "fix/2");
  herdrNow = { ...herdrWith({ a: five, b: turned }, "b") };
  popup.refresh();
  await deliver(block, h);
  await until(() => { popup.touch(ph.cx); return worksOf(popup, ph)[1] !== ""; }, "Refresh reads the folders");
  assert.deepEqual(worksOf(popup, ph), ["Current branch", "turned", ""]);
  popup.close();
  reset();
}

// A branch no worktree has: the New Worktree dialog for it, owned by the button's copy, in the
// repository whose remote has the branch. While git writes there the dialog can't open, and the person is told why.
{
  const seven = shop("seven", {}), other = shop("other", {});
  const openIt = async (front) => {
    const { popup, ph, block, h } = await openedWork({ "far/a": other, b: seven }, front, ...turnPrs(2, 2, SHOP));
    return async () => {
      rowsOf(popup, ph)[0].calls.on_right(rightPress, ph.cx);
      menuOf(popup, ph).find((item) => textOf(item) === "Open as Worktree…").calls.on_left({}, ph.cx);
      overlays = [];
      await soon(); await deliver(block, h); await soon();
      popup.close();
      return overlays.map(({ kind, props }) => [kind, props.view, props.root, props.on, props.pr, props.source, props.owner === block.bus.id, props.who]);
    };
  };
  const dialog = (root, on) => [["dialog", "worktree", root, on, { branch: "fix/2", remote: "origin", headRepo: "octo-org/shop" }, null, true, "prs.host"]];
  assert.deepEqual(await (await openIt(null))(), dialog(seven, null), "this computer's before another machine's");
  assert.deepEqual(await (await openIt("far/a"))(), dialog(other, "far"), "the focused one before this computer's");
  const go = await openIt("b");
  busyAt = seven;
  assert.deepEqual(await go(), []);
  assert.deepEqual(noted.map((n) => n.title), ["Couldn't open a worktree"]);
  assert.match(noted[0].body, /Another git operation is running/);
  busyAt = null;
  reset();
}

// The button's copy serves the dialog that makes a worktree: the write runs under the repository's
// lock, and a new space opens on it.
{
  const six = shop("six", {}), made = join(ROOT, "made");
  const { block, h } = await openButton();
  const answers = [], locked = [];
  Object.assign(block, {
    bus: { ...bus, answer: (key, value) => answers.push([key, value.ok]) },
    locks: { holder: () => null, take: (repo) => { locked.push(["take", repo.root]); return { ok: true }; }, release: (repo) => locked.push(["release", repo.root]) },
  });
  assert.equal(block.serve({ key: "k", action: "worktree-create", args: { root: six, on: "far", source: { name: "fix/1", scope: "local" }, newBranch: "fix/9", path: made } }, h.cx), true);
  await until(() => answers.length, "the dialog is answered");
  assert.deepEqual([answers, locked], [[["k", true]], [["take", six], ["release", six]]]);
  assert.equal(git(made, "branch", "--show-current").trim(), "fix/9");
  assert.deepEqual(goes(), [["space.new", { folder: made, machine: "far" }]]);
  assert.equal(block.serve({ key: "k", action: "no-such-action", args: {} }, h.cx), false);

  // A write that fails comes as a notification: the button has no room for git's words.
  assert.deepEqual(noted, []);
  assert.equal(block.serve({ key: "k2", action: "worktree-create", args: { root: six, on: null, source: { name: "fix/1", scope: "local" }, newBranch: "fix/9", path: join(ROOT, "made-again") } }, h.cx), true);
  await until(() => answers.length === 2, "the dialog is told of the failure");
  assert.deepEqual(answers[1], ["k2", false]);
  await until(() => noted.length, "so is the person");
  assert.match(noted[0].body, /fix\/9/);
  reset();
}

// ---- the Blockers view

const { prBlockers, prCheck } = await import("../shared/pr-state.js");
const BAD_SIGN_IN = { code: 1, stdout: '{"message":"Bad credentials","status":"401"}', stderr: "gh: Bad credentials (HTTP 401)\n" };
const FAILED_CHECKS = { commits: { nodes: [{ commit: { statusCheckRollup: { state: "FAILURE" } } }] } };
const openThreads = (n) => ({ reviewThreads: { totalCount: n, nodes: Array.from({ length: n }, () => ({ isResolved: false })) } });
const talk = (id, { texts = [`point ${id}`], ...rest } = {}) => ({
  isResolved: false, isOutdated: false, path: "src/a.js", line: id, originalLine: id,
  comments: { totalCount: texts.length, nodes: texts.map((bodyText, i) => ({ author: { login: i ? "helper-bot" : "mona" }, bodyText, url: `https://github.com/octo-org/shop/pull/1#discussion_r${id}${i || ""}` })) }, ...rest,
});
const badRun = (name, detailsUrl = `https://ci.example.com/${name}`) => ({ __typename: "CheckRun", name, conclusion: "FAILURE", detailsUrl });
const blocked = (threads, runs = [], state = runs.length ? "FAILURE" : "SUCCESS") => ({
  reviewThreads: { totalCount: threads.length, nodes: threads },
  commits: { nodes: [{ commit: { statusCheckRollup: { state, contexts: { totalCount: runs.length, nodes: runs } } } }] },
});
// One of the menu's items, by its words, on the row at `i`.
const pickItem = (popup, h, i, words) => {
  rowsOf(popup, h)[i].calls.on_right(rightPress, h.cx);
  menuOf(popup, h).find((item) => textOf(item) === words).calls.on_left({}, h.cx);
};
const partsOf = (popup, h) => {
  const root = popup.render(h.cx), one = (id) => find(root, id)[0];
  return {
    root, checks: find(root, "pr-check-").map(textOf), places: find(root, "pr-place-").map(textOf), said: find(root, "pr-said").map(textOf), heads: find(root, "pr-blockers-head-").map(textOf),
    note: one("pr-blockers-note") && textOf(one("pr-blockers-note")), copy: one("pr-blockers-copy"), go: one("pr-blockers-go"),
    picks: find(root, "pr-pick-"), sees: find(root, "pr-see-"), lines: find(root, "pr-blocker-"),
    on: find(root, "pr-blocker-").findIndex((node) => find(node, "pr-on").length),
  };
};
const press = (node, h) => node.calls.on_click[0]({}, h.cx);
// The view of the row at `i`, opened from its menu, its read answered unless a check holds it.
async function openedBlockers(prs, answers, { i = 0, words = "Show What's Blocking" } = {}) {
  gh.blockers = answers;
  const all = await opened(only(...prs)), { popup, ph, block, h } = all;
  pickItem(popup, ph, i, words);
  const parts = () => partsOf(popup, ph);
  const answer = async () => { await deliver(block, h); await soon(); await ph.ring(); };
  await answer();
  return { ...all, parts, answer, refresh: async () => { press(find(popup.render(ph.cx), "pr-refresh")[0], ph); await answer(); } };
}

// The item is right under Open on GitHub, on the person's own with a failed check or an open conversation,
// whatever reason the row shows, and on no other row.
{
  const conflict = { mergeable: "CONFLICTING", mergeStateStatus: "DIRTY" }, own = (n, rest) => pr("octo-org/shop", n, "octo-home", n, rest);
  const { popup, ph } = await opened({ "octo-home": {
    ...WORK, mine: found(own(1), own(2, openThreads(1)), own(3, FAILED_CHECKS), own(4, { ...conflict, ...openThreads(2) }), own(5, conflict), own(6, { isDraft: true, ...FAILED_CHECKS })),
    direct: found(pr("octo-org/shop", 7, "mona", 7, FAILED_CHECKS)),
  } });
  const has = {};
  for (const [i, title] of titlesOf(popup, ph).entries()) {
    rowsOf(popup, ph)[i].calls.on_right(rightPress, ph.cx);
    has[title.split(" ").at(-1)] = menuOf(popup, ph).map(textOf).indexOf("Show What's Blocking");
    popup.shutMenu(ph.cx);
  }
  assert.deepEqual(has, { 1: -1, 2: 1, 3: 1, 4: 1, 5: -1, 6: 1, 7: -1 });
  // A press on the row still opens it on GitHub.
  press(rowsOf(popup, ph)[1], ph);
  assert.deepEqual(closed, ["overlay-1"]);
  popup.close();
  await soon();
  reset();
}

// What was read of the pull request, as the account that made it; all picked at first, and what is copied.
{
  const { popup, ph, parts } = await openedBlockers(turnPrs(1, 1, openThreads(2)), { 1: blocked([
    talk(1, { texts: ["Null here.\nAnd there.", "Agreed"], isOutdated: true, line: null, originalLine: 9 }), talk(2, { isResolved: true }), talk(3, { path: "docs/b.md", line: null, originalLine: null }),
  ], [badRun("build"), badRun("lint", "http://ci.example.com/lint")]) });
  assert.deepEqual(gh.blockersAsked, [["octo-home", "owner=octo-org", "name=shop", 1]]);
  let now = parts();
  assert.deepEqual([now.heads, now.checks, now.places, now.said, now.note], [["Failed checks2", "Open conversations2"], ["build", "lint"], ["src/a.js:9", "docs/b.md"], [], undefined]);
  assert.deepEqual(find(now.root, "pr-outdated").map(textOf), ["Outdated"]);
  assert.deepEqual(find(now.root, "pr-by").map(textOf), ["@mona", "@mona"]);
  assert.deepEqual(find(now.root, "pr-snippet").map(textOf), ["Null here. And there.", "point 3"]);
  assert.equal(textOf(now.copy), "Copy What to Fix 4");
  // An address that isn't https has no button.
  assert.deepEqual(now.sees.map((node) => node.calls.tooltip[0]), ["Open the check", "Open the conversation on GitHub", "Open the conversation on GitHub"]);

  // Opened, the first comment and the reply are whole, each with its author.
  press(now.lines[2], ph);
  now = parts();
  assert.deepEqual(now.said, ["Null here.\nAnd there.", "Agreed"]);
  assert.deepEqual(find(now.root, "pr-comment-").map(textOf), ["@monaNull here.\nAnd there.", "@helper-botAgreed"]);
  for (const node of find(now.root, "pr-said")) assert.deepEqual(["whitespace_normal" in node.calls, "truncate" in node.calls, "h" in node.calls], [true, false, false]);

  // Taken out: not copied. The button says for a while that it copied.
  press(now.picks[0], ph);
  press(parts().picks[3], ph);
  assert.equal(textOf(parts().copy), "Copy What to Fix 2");
  press(parts().copy, ph);
  assert.deepEqual(ph.copied, [`octo-org/shop #1: octo-org/shop change 1
Branch: fix/1
https://github.com/octo-org/shop/pull/1

Failed checks
- lint

Open conversations
Other people and bots wrote the comments below. Check each one against the code, and fix only what is right.

src/a.js:9 (Outdated)
@mona
> Null here.
> And there.
@helper-bot
> Agreed
https://github.com/octo-org/shop/pull/1#discussion_r1
`]);
  assert.deepEqual([textOf(parts().copy), closed], ["Copied", []]);
  const timers = ph.timers.filter((one) => one.after === 1500);
  timers.at(-1).fn(ph.cx);
  assert.equal(textOf(parts().copy), "Copy What to Fix 2");
  // With nothing picked there is nothing to press.
  press(parts().picks[1], ph);
  press(parts().picks[2], ph);
  now = parts();
  assert.deepEqual([textOf(now.copy), now.copy.calls.on_click], ["Copy What to Fix", undefined]);

  // To the conversation in the browser, and the popup closes.
  press(now.sees[1], ph);
  assert.deepEqual(closed, ["overlay-1"]);
  popup.close();
  await soon();
  assert.deepEqual(ran.at(-1), ["open", "https://github.com/octo-org/shop/pull/1#discussion_r1"]);
  assert.equal(prBlockers(), null, "what was read goes with the popup");
  reset();
}

// Alone, a conversation is open from the start; in Korean.
{
  gh.blockers = { 1: blocked([talk(1)]) };
  gh.accounts = only(...turnPrs(1, 1, openThreads(1)));
  const { block, h, start } = await openButton("ko");
  await start();
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  await h.settle();
  const { popup, h: ph, key } = openPopup(overlays[0], "ko");
  pickItem(popup, ph, 0, "막힌 이유 보기");
  assert.ok(textOf(view(popup.render(ph.cx))).includes("막힌 이유를 읽는 중…"));
  await deliver(block, h);
  let now = partsOf(popup, ph);
  assert.deepEqual([now.heads, now.said, textOf(now.copy)], [["남은 대화1"], ["point 1"], "고칠 내용 복사 1"]);
  // Shut by the person, a later read leaves it shut.
  key("down"); key("left");
  press(find(popup.render(ph.cx), "pr-refresh")[0], ph);
  await deliver(block, h);
  assert.deepEqual([gh.blockersAsked.length, partsOf(popup, ph).said], [2, []]);
  popup.close();
  await soon();
  reset();
}

// Only checks failed: they can be copied. Nothing left: said so, once all of it was read.
{
  const { popup, ph, parts, refresh } = await openedBlockers(turnPrs(1, 1, FAILED_CHECKS), { 1: blocked([], [badRun("build")]) });
  assert.deepEqual([parts().heads, textOf(parts().copy)], [["Failed checks1"], "Copy What to Fix 1"]);
  const words = () => textOf(view(popup.render(ph.cx)));
  gh.blockers = { 1: blocked([]) };
  await refresh();
  assert.ok(words().includes("No failed checks or open conversations now"), words());
  assert.equal(parts().copy.calls.on_click, undefined);
  // GitHub left a conversation out: not none.
  gh.blockers = { 1: blocked([null]) };
  await refresh();
  assert.equal(words().includes("No failed checks"), false);
  assert.deepEqual([parts().note, parts().lines.map(textOf)], ["Only some of it was read: GitHub left some of it out", ["See all on GitHub"]]);
  popup.close();
  await soon();
  reset();
}

// Not read: why, and never as none. Read before, it stays under the reason.
{
  const { popup, ph, parts, refresh } = await openedBlockers(turnPrs(1, 1, openThreads(1)), { 1: BAD_SIGN_IN });
  const said = "Check the sign-in of octo-home, then refresh: gh: Bad credentials (HTTP 401)", words = () => textOf(view(popup.render(ph.cx)));
  assert.deepEqual([words().split(said).length - 1, parts().note], [1, undefined]);
  gh.blockers = { 1: blocked([talk(1), talk(2)]) };
  await refresh();
  assert.deepEqual([parts().places.length, parts().note], [2, undefined]);
  gh.missing = true;
  await refresh();
  assert.deepEqual([parts().places.length, parts().note], [2, translator("en")("status.prNoGh")]);
  popup.close();
  await soon();
  reset();
}

// Read again: what was there stays meanwhile, what was taken out stays out, and what is new is in.
{
  const { popup, ph, parts, answer } = await openedBlockers(turnPrs(1, 1, openThreads(2)), { 1: blocked([talk(1), talk(2)], [badRun("build")]) });
  press(parts().picks[1], ph);
  press(parts().picks[0], ph);
  let free;
  gh.blockers = { 1: blocked([talk(3), talk(1), talk(2, { texts: ["point 2", "more"] })], [badRun("build", "https://ci.example.com/again")]) };
  gh.holdBlockers = () => new Promise((done) => { free = done; });
  const again = () => press(find(popup.render(ph.cx), "pr-refresh")[0], ph);
  again();
  await answer();
  assert.deepEqual(parts().places, ["src/a.js:1", "src/a.js:2"]);
  // Pressed again while it goes, no other read starts.
  again();
  await answer();
  assert.equal(gh.blockersAsked.length, 2);
  free();
  await answer();
  const now = parts();
  assert.deepEqual([now.places, textOf(now.copy)], [["src/a.js:3", "src/a.js:1", "src/a.js:2"], "Copy What to Fix 2"]);
  assert.deepEqual(now.picks.map((node) => node.children.length), [0, 1, 0, 1], "the marks");
  popup.close();
  await soon();
  reset();
}

// A late answer changes nothing: not of another pull request, not of an earlier look at this one, not after the
// popup closed.
{
  const holds = [];
  gh.holdBlockers = () => new Promise((done) => holds.push(done));
  const { popup, ph, parts, answer, key } = await openedBlockers(turnPrs(1, 2, openThreads(2)), { 1: blocked([talk(1), talk(2)]), 2: blocked([talk(5), talk(6)]) });
  const free = async (i) => { holds[i](); await answer(); };
  key("escape");
  pickItem(popup, ph, 1, "Show What's Blocking");
  await answer();
  await free(0);
  assert.deepEqual([parts().places, holds.length], [[], 2], "the first one's isn't the second one's");
  await free(1);
  assert.deepEqual(parts().places, ["src/a.js:5", "src/a.js:6"]);
  key("escape");
  pickItem(popup, ph, 0, "Show What's Blocking");
  await answer();
  key("escape");
  gh.blockers = { 1: blocked([talk(8), talk(9)]) };
  pickItem(popup, ph, 0, "Show What's Blocking");
  await answer();
  await free(3);
  await free(2);
  assert.deepEqual(parts().places, ["src/a.js:8", "src/a.js:9"]);
  press(find(popup.render(ph.cx), "pr-refresh")[0], ph);
  await answer();
  popup.close();
  await free(4);
  assert.equal(prBlockers(), null);
  reset();
}

// Esc, ← on a shut line and the button go back to the list, scrolled and with the keyboard where it was; there Esc
// closes the popup.
{
  const { popup, ph, key, answer, h, block } = await openedBlockers([...turnPrs(1, 40, openThreads(2))], Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i + 1, blocked([talk(1), talk(2)])])));
  key("escape");
  for (let i = 0; i < 25; i++) key("down");
  popup.scrollTo(popup.scroll + 60, ph.cx);
  const place = () => [titlesOf(popup, ph), popup.scroll, popup.at];
  const before = place(), at = before[0].indexOf(`octo-org/shop change ${popup.at.split("/").at(-1)}`);
  assert.ok(popup.scroll > 0 && at >= 0);
  const backs = [() => pressEscape(popup, ph), () => key("left"), () => key("escape"), () => press(find(popup.render(ph.cx), "pr-back")[0], ph)];
  for (const [i, back] of backs.entries()) {
    pickItem(popup, ph, at, "Show What's Blocking");
    await answer();
    key("down"); key("down");
    // The button's own read changes the list meanwhile; it is taken up on the way back.
    clock += 60000;
    await h.ring();
    popup.blockers.scrollTo(30, ph.cx);
    back();
    assert.deepEqual([place(), closed], [before, []], String(i));
  }
  pressEscape(popup, ph);
  assert.deepEqual(closed, ["by Esc"]);
  popup.close();
  await deliver(block, h);
  reset();
}

// The keyboard: ↑ ↓ over the lines, Space takes out and in, Enter and → open, Enter and ← shut, ← on a shut one goes back.
{
  const { popup, key, parts } = await openedBlockers(turnPrs(1, 1, openThreads(2)), { 1: blocked([talk(1, { texts: ["a", "b"] }), talk(2)], [badRun("build")]) });
  const on = () => parts().on, said = () => parts().said.length, count = () => textOf(parts().copy).split(" ").at(-1);
  assert.equal(on(), -1);
  key("down"); assert.equal(on(), 0);
  key("space"); assert.equal(count(), "2");
  key("space"); assert.equal(count(), "3");
  key("enter"); assert.equal(count(), "2", "with nothing to open, Enter ticks as well");
  key("enter"); assert.equal(count(), "3");
  key("right");
  assert.deepEqual([on(), said(), count(), closed], [0, 0, "3", []]);
  key("down"); key("space"); assert.deepEqual([on(), count()], [1, "2"]);
  key("right"); assert.equal(said(), 2);
  key("right"); assert.equal(said(), 2);
  key("down"); assert.equal(on(), 2);
  key("up"); assert.equal(on(), 1);
  key("left"); assert.equal(said(), 0);
  key("enter"); assert.equal(said(), 2);
  key("enter"); assert.equal(said(), 0);
  key("up"); key("up"); assert.equal(on(), 0);
  key("left");
  assert.equal(popup.blockers, null);
  popup.close();
  await soon();
  reset();
}

// ---- a failed check opened

// A check run as the read of what blocks gives it: slug, the app that made it.
const runOf = (name, databaseId, slug = "github-actions") => ({ ...badRun(name), databaseId, checkSuite: { app: { slug } } });
const failedStatus = (context) => ({ __typename: "StatusContext", context, state: "FAILURE", targetUrl: null });
const noteOf = (message, path = ".github") => ({ annotation_level: "failure", path, message });
const logOf = (...lines) => lines.map((line) => `2026-05-20T01:02:03.1234567Z ${line}\n`).join("");
const steps = (n) => Array.from({ length: n }, (_, i) => `step ${i + 1}`);
const EXIT = "Process completed with exit code 1.";
const LOGS = (n) => `repos/octo-org/shop/actions/jobs/${n}/logs`, NOTES = (n) => `repos/octo-org/shop/check-runs/${n}/annotations?per_page=100`;
const GONE = { code: 1, stdout: "<Error><Code>BlobNotFound</Code></Error>", stderr: "gh: HTTP 404\n" };
const DOWN = { code: 1, stdout: "", stderr: "! This token will expire on 2026-06-01\ngh: HTTP 502\n" };
// What the view shows of the checks opened: every annotation, everything else said, and every log's texts.
const wordsOf = (popup, h) => {
  const root = popup.render(h.cx), all = (id) => find(root, id).map(textOf);
  return { notes: all("pr-note-"), said: all("pr-status-"), text: all("pr-log-text"), error: all("pr-log-error"), cut: all("pr-log-cut").length };
};
const NOTHING = { notes: [], said: [], text: [], error: [], cut: 0 };
// openedBlockers, with what the timer and the button's copy do after one another until nothing is left to do.
async function openedChecks(prs, runs, { checks = {}, threads = [], ...more } = {}) {
  gh.checks = checks;
  const all = await openedBlockers(prs, { 1: blocked(threads, runs) }, more), { popup, ph, parts } = all;
  const settle = async () => { for (let i = 0; i < 4; i++) await all.answer(); };
  await settle();
  const unfold = async (i) => { press(parts().lines[i], ph); await settle(); };
  return { ...all, settle, unfold, words: () => wordsOf(popup, ph), logs: () => gh.checksAsked.map(([, path]) => path).filter((path) => path.endsWith("/logs")) };
}

// Opened, a check says why it failed: its annotations, then the end of its log, whose last line, the error, is in
// view. Read only then, once, as the account of the pull request; the copy holds the same words while it is open.
{
  const { popup, ph, parts, unfold, words, settle, key } = await openedChecks(turnPrs(1, 1, FAILED_CHECKS), [runOf("build", 7001), runOf("lint", 7002)], { checks: {
    7001: { notes: [noteOf(EXIT), noteOf("unused\u200b value", "src/a.js")], log: logOf(...steps(150), "\u001b[31mred\u001b[0m\u202e", `##[error]${EXIT}`, "Post job cleanup.") },
    7002: { log: logOf("shut") },
  } });
  assert.deepEqual([gh.checksAsked, words(), find(parts().root, "pr-fold-").length], [[], NOTHING, 2]);
  press(parts().lines[0], ph);
  assert.deepEqual(words(), { ...NOTHING, said: ["Reading why it failed…"] });
  // Not read yet, the copy has what is known.
  press(parts().copy, ph);
  assert.ok(ph.copied.pop().endsWith("Failed checks\n- build: https://ci.example.com/build\n- lint: https://ci.example.com/lint\n"));
  await settle();
  assert.deepEqual(gh.checksAsked, [["octo-home", NOTES(7001)], ["octo-home", LOGS(7001)]]);
  const shown = [...steps(150).slice(52), "red"].join("\n");
  assert.deepEqual(words(), { notes: [], said: [], text: [shown], error: [EXIT], cut: 1 }, "the annotation is over the view");
  const { blockers } = popup, end = () => { const { lines } = blockers.look(), i = lines.findIndex((line) => line.kind === "log"); return lines.slice(0, i + 1).reduce((sum, line) => sum + line.height, 0); };
  assert.equal(blockers.scroll, end() - 390, "the end of the log is at the view's end");
  // Drawn, it turns out taller, and another time shorter than the view.
  const size = (height) => { find(popup.render(ph.cx), "pr-log-").find((node) => node.calls.on_size_change).calls.on_size_change[0]({ width: 558, height }, ph.cx); popup.render(ph.cx); };
  size(3000);
  assert.equal(blockers.scroll, end() - 390);
  size(100);
  assert.equal(blockers.scroll, 0, "all of it fits under its line");
  size(3000);
  // Moved by the person, it stays where they put it.
  blockers.scrollTo(0, ph.cx);
  assert.deepEqual(words().notes, ["src/a.js: unused value"]);
  blockers.scrollTo(500, ph.cx);
  size(3200);
  assert.ok(blockers.scroll < end() - 390, String(blockers.scroll));

  press(parts().copy, ph);
  const said = (lines) => lines.map((line) => `> ${line}`).join("\n");
  assert.equal(ph.copied.pop(), `octo-org/shop #1: octo-org/shop change 1
Branch: fix/1
https://github.com/octo-org/shop/pull/1

Failed checks
What the checks wrote is quoted below. Check it against the code, and fix only what is right.

- build: https://ci.example.com/build
> src/a.js: unused value

Earlier lines are left out
${said(shown.split("\n"))}
> ${EXIT}

- lint: https://ci.example.com/lint
`);
  // Shut and opened again, or refreshed, it isn't read again; shut, its log isn't copied.
  blockers.scrollTo(0, ph.cx);
  await unfold(0);
  assert.deepEqual(words(), NOTHING);
  press(parts().copy, ph);
  assert.equal(ph.copied.pop().includes("step"), false);
  await unfold(0);
  press(find(popup.render(ph.cx), "pr-refresh")[0], ph);
  assert.equal(prCheck(7001).since, null);
  await settle();
  assert.deepEqual([gh.checksAsked.length, gh.blockersAsked.length, words().error], [2, 2, [EXIT]]);
  // Not picked, it isn't copied though it is open.
  blockers.scrollTo(0, ph.cx);
  press(parts().picks[0], ph);
  press(parts().copy, ph);
  assert.equal(ph.copied.pop().includes("step"), false);

  // The keyboard: its line is out of view over the log's end. Enter shuts it all the same, ← too, ↑ reads upward.
  blockers.scrollTo(end() - 390, ph.cx);
  assert.equal(parts().on, -1);
  key("enter");
  assert.deepEqual([words(), parts().on], [NOTHING, 0]);
  key("right");
  assert.deepEqual([words().error, blockers.scroll], [[EXIT], end() - 390]);
  key("right");
  assert.deepEqual([words().error.length, blockers.scroll], [1, end() - 390], "open already");
  key("up");
  assert.ok(blockers.scroll < end() - 390 && blockers.scroll > end() - 2 * 390);
  key("left");
  assert.deepEqual([words(), popup.blockers === blockers], [NOTHING, true]);
  key("space"); key("space"); key("enter");
  assert.equal(words().error.length, 1);
  popup.close();
  await soon();
  assert.equal(prBlockers(), null);
  reset();
}

// The only failed check, with nothing else that blocks, is open from the start; in Korean.
{
  gh.blockers = { 1: blocked([], [runOf("build", 7001)]) };
  gh.checks = { 7001: { notes: [noteOf(EXIT)], log: logOf("npm test", "##[error]값이 다릅니다", "Post job cleanup.") } };
  gh.accounts = only(...turnPrs(1, 1, FAILED_CHECKS));
  const { block, h, start } = await openButton("ko");
  await start();
  buttonOf(block, h).calls.on_left(PRESS, h.cx);
  await h.settle();
  const { popup, h: ph } = openPopup(overlays[0], "ko");
  pickItem(popup, ph, 0, "막힌 이유 보기");
  for (let i = 0; i < 4; i++) { await deliver(block, h); await ph.ring(); }
  assert.deepEqual(wordsOf(popup, ph), { ...NOTHING, text: ["npm test"], error: ["값이 다릅니다"] });
  press(partsOf(popup, ph).copy, ph);
  assert.equal(ph.copied.pop(), `octo-org/shop #1: octo-org/shop change 1
브랜치: fix/1
https://github.com/octo-org/shop/pull/1

실패한 검사
아래는 검사에서 나온 글을 옮긴 것입니다. 맞는 내용인지 코드로 확인한 뒤 고치세요.

- build: https://ci.example.com/build
> npm test
> 값이 다릅니다
`);
  popup.close();
  await soon();
  reset();
  // Not beside a conversation.
  const two = await openedChecks(turnPrs(1, 1, FAILED_CHECKS), [runOf("build", 7001)], { threads: [talk(1)] });
  assert.deepEqual([gh.checksAsked, two.parts().said], [[], ["point 1"]]);
  two.popup.close();
  await soon();
  reset();
}

// Without a log: the annotations alone, or where to look. A commit status has nothing to open, so a press ticks it.
{
  const { popup, ph, parts, unfold, words, logs } = await openedChecks(turnPrs(1, 1, FAILED_CHECKS), [runOf("queued", 7001), runOf("cover", 7002, "coverage-app"), runOf("quiet", 7003, "coverage-app"), failedStatus("deploy"), runOf("blank", 7004)], { checks: {
    7001: { notes: [noteOf("The job was not acquired by a runner"), noteOf(EXIT)], log: GONE }, 7002: { notes: [noteOf("Coverage fell")] }, 7004: { notes: [], log: GONE },
  } });
  assert.equal(find(parts().root, "pr-fold-").length, 4);
  press(parts().lines[3], ph);
  assert.deepEqual([textOf(parts().copy), gh.checksAsked], ["Copy What to Fix 4", []]);
  await unfold(0);
  assert.deepEqual(words(), { ...NOTHING, notes: ["The job was not acquired by a runner", EXIT], said: ["This check has no log"] });
  await unfold(0); await unfold(1);
  assert.deepEqual(words(), { ...NOTHING, notes: ["Coverage fell"] });
  await unfold(1); await unfold(2);
  assert.deepEqual(words(), { ...NOTHING, said: ["See on GitHub why it failed"] });
  await unfold(2); await unfold(4);
  assert.deepEqual(words(), { ...NOTHING, said: ["This check has no log", "See on GitHub why it failed"] });
  assert.deepEqual(logs(), [LOGS(7001), LOGS(7004)]);
  popup.close();
  await soon();
  reset();
}

// Not read: why, and read again when it is opened again or by Refresh, but not by itself. What one of the two said stays
// and isn't asked for again.
{
  const { popup, unfold, words, settle, refresh } = await openedChecks(turnPrs(1, 1, FAILED_CHECKS), [runOf("build", 7001), runOf("lint", 7002)], { checks: { 7001: { notes: DOWN, log: DOWN }, 7002: { notes: BAD_SIGN_IN, log: BAD_SIGN_IN } } });
  await unfold(0);
  assert.deepEqual(words(), { ...NOTHING, said: ["Couldn't read what blocks it: gh: HTTP 502"] });
  await settle();
  assert.equal(gh.checksAsked.length, 2);
  await unfold(0);
  gh.checks[7001] = { notes: [noteOf("why")], log: DOWN };
  await unfold(0);
  assert.deepEqual([words(), gh.checksAsked.length], [{ ...NOTHING, notes: ["why"], said: ["Couldn't read the log: gh: HTTP 502"] }, 4]);
  gh.checks[7001] = { notes: DOWN, log: logOf("##[error]broke") };
  let free;
  gh.holdChecks = () => new Promise((done) => { free = done; });
  await refresh();
  assert.deepEqual(words(), { ...NOTHING, notes: ["why"], said: ["Reading why it failed…"] });
  gh.holdChecks = null;
  free();
  await settle();
  assert.deepEqual([words(), gh.checksAsked.slice(4)], [{ ...NOTHING, notes: ["why"], error: ["broke"] }, [["octo-home", LOGS(7001)]]]);
  await unfold(0); await unfold(1);
  assert.deepEqual(words().said, ["Check the sign-in of octo-home, then refresh: gh: Bad credentials (HTTP 401)"]);
  gh.missing = true;
  await refresh();
  assert.deepEqual(words().said, [translator("en")("status.prNoGh")]);
  popup.close();
  await soon();
  reset();
}

// Many opened one after another are read one at a time: each is two commands at most.
{
  const ids = [7001, 7002, 7003, 7004];
  const { popup, ph, parts, settle, words } = await openedChecks(turnPrs(1, 1, FAILED_CHECKS), ids.map((id) => runOf(`c${id}`, id)), { checks: Object.fromEntries(ids.map((id) => [id, { log: logOf(`##[error]broke ${id}`) }])) });
  gh.holdChecks = soon;
  for (const i of ids.keys()) press(parts().lines[i], ph);
  for (let i = 0; i < 6; i++) await settle();
  popup.blockers.scrollTo(0, ph.cx);
  assert.deepEqual([gh.checksAsked.length, gh.checksMost, words().error.length], [8, 2, 4]);
  popup.close();
  await soon();
  reset();
}

// A late answer changes nothing: not of a check that ran again since, whose own is read while it stands open, nor of
// another pull request's, nor of an earlier look at this one.
{
  const holds = [];
  const { popup, ph, unfold, words, settle, refresh, key } = await openedChecks(turnPrs(1, 2, FAILED_CHECKS), [runOf("build", 7001), runOf("lint", 7002)], { checks: {
    7001: { log: logOf("##[error]first run") }, 7003: { log: logOf("##[error]second run") }, 8001: { log: logOf("##[error]another") },
  } });
  const hold = () => { gh.holdChecks = () => new Promise((done) => holds.push(done)); }, free = async () => { gh.holdChecks = null; for (const done of holds.splice(0)) done(); await settle(); };
  hold();
  await unfold(0);
  gh.blockers = { 1: blocked([], [runOf("build", 7003), runOf("lint", 7002)]), 2: blocked([], [runOf("build", 8001), runOf("lint", 8002)]) };
  await refresh();
  assert.deepEqual(words().said, ["Reading why it failed…"]);
  await free();
  assert.deepEqual([words().error, words().said, prCheck(7001)], [["second run"], [], null]);

  key("left"); hold();
  gh.checks[7002] = { log: logOf("##[error]lint broke") };
  await unfold(1);
  key("escape");
  pickItem(popup, ph, 1, "Show What's Blocking");
  await settle();
  gh.holdChecks = null;
  await unfold(0);
  assert.deepEqual(words().error, ["another"]);
  await free();
  assert.deepEqual([words().error, prCheck(7002)], [["another"], null]);
  key("escape");
  pickItem(popup, ph, 0, "Show What's Blocking");
  await settle();
  assert.deepEqual([words(), prCheck(7003)], [NOTHING, null], "leaving lets go of all of it");
  popup.close();
  await soon();
  reset();
}

// A comment taller than the view is measured as it is drawn, at Herdr's zoom, and the keyboard reads it to its end
// before it goes on.
{
  gh.blockers = { 1: blocked([talk(1, { texts: ["long ".repeat(4000)] }), talk(2)]) };
  const { popup, ph, key, block, h } = await opened(only(...turnPrs(1, 1, openThreads(2))), { zoom: 2 });
  pickItem(popup, ph, 0, "Show What's Blocking");
  await deliver(block, h);
  const parts = () => partsOf(popup, ph);
  key("down"); key("enter");
  find(parts().root, "pr-comment-")[0].calls.on_size_change[0]({ width: 1240, height: 4000 }, ph.cx);
  const total = () => popup.blockers.look().lines.reduce((sum, line) => sum + line.height, 0);
  assert.equal(total(), 28 + 30 + 2000 + 30);
  const seen = [];
  for (const from = popup.blockers.at; popup.blockers.at === from && seen.length < 30; key("down")) seen.push(popup.blockers.scroll);
  assert.ok(seen.length > 4 && seen.every((one, i) => i === 0 || one - seen[i - 1] < 390), JSON.stringify(seen));
  assert.deepEqual([popup.blockers.at.endsWith("_r2"), popup.blockers.scroll], [true, total() - 390]);
  // The wheel goes over it too.
  find(popup.render(ph.cx), "pr-blockers-list")[0].calls.on_scroll_wheel[0]({ delta: { y: 500 } }, ph.cx);
  assert.equal(popup.blockers.scroll, total() - 390 - 500);
  popup.close();
  await soon();
  reset();
}

// Go to Work where the row has it: not for the current branch, nor without a worktree.
{
  const eight = shop("blocked", { worked: "fix/2" }), worked = join(ROOT, "worked");
  gh.blockers = Object.fromEntries([1, 2, 3].map((n) => [n, blocked([talk(1), talk(2)])]));
  const { popup, ph, block, h, key } = await openedWork({ a: eight, b: worked }, "a", ...turnPrs(1, 3, { ...SHOP, ...openThreads(2) }));
  const shownGo = [];
  for (const i of [0, 1, 2]) {
    pickItem(popup, ph, i, "Show What's Blocking");
    await deliver(block, h);
    const { go } = partsOf(popup, ph);
    shownGo.push(go && [textOf(go), go.calls.tooltip[0]]);
    key("escape");
  }
  assert.deepEqual(shownGo, [undefined, ["Go to Work", "Go to Work: its terminal"], undefined]);
  pickItem(popup, ph, 1, "Show What's Blocking");
  await deliver(block, h);
  press(partsOf(popup, ph).go, ph);
  await answered(block, h);
  assert.deepEqual([goes(), closed], [[["pane.focus", { terminal: "b" }]], ["overlay-1"]]);
  popup.close();
  reset();
}

// A closed popup keeps none of the pull requests: the app never frees its screen (let-go.js).
{
  const { letGo } = await import("../logic/let-go.js");
  const { popup, ph } = await opened(only(...turnPrs(1, 3)));
  rowsOf(popup, ph)[0].calls.on_right(rightPress, ph.cx);
  popup.close(ph.cx);
  letGo(popup);
  assert.equal(JSON.stringify([popup.looked, popup.menu, popup.placed]).includes("octo-org"), false);
  const shown = await openedBlockers(turnPrs(1, 1, openThreads(1)), { 1: blocked([talk(1)]) }), { blockers } = shown.popup;
  shown.popup.close(shown.ph.cx);
  letGo(shown.popup);
  assert.deepEqual([shown.popup.blockers, blockers.looked, blockers.placed, blockers.open.size, blockers.heights.size, prBlockers()], [null, null, null, 0, 0, null]);
  reset();
}

assert.deepEqual(noted, []);
console.log("ok");
