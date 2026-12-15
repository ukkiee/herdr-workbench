// bun new-tab-draft.test.mjs: the editor pane's own methods, run with Herdr's file calls on a
// temporary app home and its modules stood in.
// "Open in a new tab" from an editor pane hands the shown file's unsaved text to the new pane as
// its draft, under the editor key the new tab's props carry, so the new pane reads it back
// (draft-store.js readDraft).
// The tab menu's answer is drawn by the timer the pane set in init, not only by the cx.notify()
// of the task that awaited the menu: after a pick the tab row has been seen unchanged for over a
// second (docs/herdr-mod-platform.md). While a menu is open the same timer pumps the bus, so an
// answer posted is handled and drawn within a look or two of that timer, not at the next render;
// with no menu and nothing answered it does nothing, so it never redraws the window on its own.
// A timer Herdr refuses leaves the answer to the next render's pump and the task's own notify.
// However the body menu closes, an Esc included, the keyboard goes back to the body editor it was
// opened from, whether Herdr's "focus" for the closed popup comes before the answer or after it;
// a tab menu closed without a pick gives it to the shown view.
import "../../../../../tools/test-env.mjs";
import { tempDir } from "../../../../../tools/temp-dir.mjs";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (typeof Bun === "undefined") {
  console.log("skip: the stand-ins for Herdr's modules need bun");
  process.exit(0);
}

const MOD = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const ANY = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : k === Symbol.iterator ? function* () {} : ANY),
  apply: () => ANY,
  construct: () => ANY,
});
// Each element keeps its kind, the calls made on it, its children, and its id, tooltip and
// action handlers.
function element(kind) {
  const node = { kind, calls: [], kids: [], id: null, tooltip: null, actions: {} };
  const self = new Proxy({}, {
    get(_t, k) {
      if (k === "node") return node;
      if (k === "then" || typeof k === "symbol") return undefined;
      if (k === "when") return (on, fn) => (on ? fn(self) : self);
      if (k === "child") return (kid) => { node.kids.push(kid); return self; };
      if (k === "children") return (kids) => { node.kids.push(...kids); return self; };
      if (k === "id" || k === "tooltip") return (value) => { node[k] = value; return self; };
      if (k === "on_action") return (name, fn) => { node.actions[name] = fn; return self; };
      return () => { node.calls.push(k); return self; };
    },
  });
  return self;
}
const home = realpathSync(tempDir("workbench-editor-pane-"));
// Herdr's exec, readTextFile and writeTextFile, as draft-store.test.mjs stands them in: a real
// sh, null for a file that is not there, and a write only over `expected` (null: no file yet).
const exec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const readTextFile = async (path) => {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
};
const writeTextFile = async (path, text, expected) => {
  if (await readTextFile(path) !== expected) throw new Error("`herdr.writeTextFile`: The file changed since it was read");
  writeFileSync(`${path}.tmp`, text);
  renameSync(`${path}.tmp`, path);
  return null;
};
const commands = [];
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: () => element("svg") },
  "gpui-base": { v_flex: () => element("v_flex"), h_flex: () => element("h_flex") },
  herdr: {
    exec, readTextFile, writeTextFile, appHome: () => home,
    theme: () => new Proxy({}, { get: () => "#808080" }), settings: () => ({}), shared: () => null, setShared: () => {},
    props: () => ({}), spaces: () => [], panes: () => [], focused: () => null, notify: () => {},
    run: (name, args) => { commands.push({ name, args }); },
  },
};
// Every name the mod imports from Herdr's modules: the fake when there is one, else ANY.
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

const { default: EditorPane } = await import("./editor-pane.js");
const { draftHost } = await import("./file-view.js");
const { readDraft, listDraftKeys } = await import("../../out/draft-store.js");
const { diskMarkOf, fileKey } = await import("../../../core/app/drafts.js");
const { noTabs, openPreview } = await import("../../../core/domain/editor-tabs.js");

// How soon an answer posted to the tab menu is to be pumped, and once handled drawn: one look of
// the pane's timer (docs/design.md, the tab menu's answer).
const LOOK = 100;

// A cx whose notify counts into counts[who]; its tasks are kept to be run by hand (the pane's
// command loop and language read, started in init, are never run). Its repeating timers ring on
// a fake clock that advance(ms) moves on, each at the period it was set with.
// refuseFrom: the cx.timer.every calls from that one on (counted from 0) throw, as Herdr does
// once past its limit of outstanding tasks.
function host({ refuseFrom = Infinity } = {}) {
  const counts = { task: 0, timer: 0, refused: 0 };
  const every = [];
  const tasks = [];
  let now = 0;
  let asked = 0;
  const make = (who) => {
    const cx = new Proxy({}, {
      get: (_t, k) => {
        if (k === "notify") return () => { counts[who] += 1; };
        if (k === "spawn") return (fn) => { tasks.push(fn); return ANY; };
        if (k === "timer") return {
          every: (ms, fn) => {
            if (asked++ >= refuseFrom) {
              counts.refused += 1;
              throw new Error("cx.timer.every(ms, fn) exceeded the per-runtime outstanding host task limit of 1024");
            }
            const entry = { ms, fn, due: now + ms, cancelled: false };
            every.push(entry);
            return { cancel: () => { entry.cancelled = true; } };
          },
          after: () => ({ cancel() {} }),
        };
        if (k === "then") return undefined;
        return ANY;
      },
    });
    return cx;
  };
  const task = make("task");
  const timer = make("timer");
  // The clock moves on by `span` ms, ringing each live timer whenever its period comes round.
  const advance = (span) => {
    const end = now + span;
    for (;;) {
      const due = every.filter((e) => !e.cancelled && e.due <= end).sort((a, b) => a.due - b.due)[0];
      if (!due) break;
      now = due.due;
      due.due += Math.max(1, due.ms);
      due.fn(timer);
    }
    now = end;
  };
  return { counts, tasks, task, advance, asked: () => asked };
}

// A pane after init, with a tab and a stand-in bus and menu. post(answer) puts the menu's answer
// on the bus; like ui.js openMenu's, it reaches the task that awaits the menu only in a pump.
function paneOn(h) {
  const pane = new EditorPane();
  let reply = null;
  const bus = {
    pumps: 0,
    delivered: 0,
    posted: undefined,
    pump() {
      this.pumps += 1;
      if (this.posted === undefined || !reply) return;
      const answer = this.posted;
      this.posted = undefined;
      this.delivered += 1;
      reply(answer);
      reply = null;
    },
    stop() {},
  };
  pane.bus = bus;
  pane.menu = () => new Promise((resolve) => { reply = resolve; });
  pane.init({}, h.task);
  pane.tabs = openPreview(noTabs(), "/demo/a.md", () => false);
  return { pane, bus, post: (answer) => { bus.posted = answer; }, id: pane.tabs.active };
}

try {
  const file = "/demo/a.js";
  const edit = { disk: "source", text: "typed" };
  const handed = [];
  const view = { file, gone: false, editOf: () => edit, markOf: diskMarkOf, handedOff: (f, e) => handed.push([f, e]) };
  let task = null;
  const cx = new Proxy({}, {
    get: (_t, k) => (k === "spawn" ? (fn) => { task = fn(cx); return ANY; } : k === "sleep" ? async () => {} : k === "then" ? undefined : ANY),
  });
  EditorPane.prototype.openTab.call({ space: null, words: () => (key) => key }, view, cx);
  await task;
  const opened = commands.filter(({ name }) => name === "tab.new");
  assert.equal(opened.length, 1);
  const { editor } = opened[0].args.props;
  assert.equal(typeof editor, "string");
  const read = await readDraft(draftHost, { editor, space: null, file });
  assert.equal(read.draft?.text, "typed", "the new pane reads the unsaved text");
  assert.equal(read.draft.diskHash, diskMarkOf("source").diskHash, "the draft starts from the disk text");
  assert.deepEqual(await listDraftKeys(draftHost, editor), { keys: [fileKey(null, file)] });
  assert.deepEqual(handed, [[file, edit]], "the view gives its unsaved text up once the tab is open");

  // Nothing open, nothing answered: the timer neither pumps nor draws.
  {
    const h = host();
    const { bus } = paneOn(h);
    const before = { ...h.counts };
    h.advance(LOOK * 3);
    assert.deepEqual(h.counts, before, "with no menu the timer draws nothing");
    assert.equal(bus.pumps, 0, "with no menu the timer does not pump");
  }

  // Keep Tab Open from the menu: the answer posted is pumped to the task within one look, and
  // once handled drawn within the next, once; a closed menu is not pumped.
  {
    const h = host();
    const { pane, bus, post, id } = paneOn(h);
    pane.openTabMenu(id, { position: { x: 10, y: 10 } }, h.task);
    const task = h.tasks.at(-1)(h.task);
    h.advance(LOOK);
    assert.ok(bus.pumps > 0, "an open menu is pumped by the timer");
    assert.equal(h.counts.timer, 0, "nothing answered yet, nothing drawn");
    post("keep");
    h.advance(LOOK);
    assert.equal(bus.delivered, 1, "the answer is pumped to the menu's task within one look");
    await task;
    assert.equal(pane.tabs.tabs.find((t) => t.id === id).pinned, true, "the tab is kept");
    h.advance(LOOK);
    assert.equal(h.counts.timer, 1, "the answer is drawn by the init timer within one look");
    const pumps = bus.pumps;
    h.advance(LOOK * 3);
    assert.equal(h.counts.timer, 1, "drawn once");
    assert.equal(bus.pumps, pumps, "a closed menu is not pumped");
  }

  // A dismissed menu (null) closes too: drawn within one look, once, and no pumping after it.
  {
    const h = host();
    const { pane, bus, post, id } = paneOn(h);
    pane.openTabMenu(id, {}, h.task);
    const task = h.tasks.at(-1)(h.task);
    post(null);
    h.advance(LOOK);
    assert.equal(bus.delivered, 1, "the dismissal is pumped to the menu's task within one look");
    await task;
    h.advance(LOOK);
    assert.equal(h.counts.timer, 1, "the dismissal is drawn within one look");
    const pumps = bus.pumps;
    h.advance(LOOK * 3);
    assert.equal(h.counts.timer, 1);
    assert.equal(bus.pumps, pumps, "a dismissed menu is not pumped");
  }

  // Herdr refuses the timer: init does not throw, the next render pumps the answer to the
  // menu's task and the task draws it. The pane's timer is the last one init sets (the blank
  // view's come first), so the refusal starts there: were it set earlier, it would ring and the
  // first check below would fail.
  {
    const probe = host();
    paneOn(probe);
    const h = host({ refuseFrom: probe.asked() - 1 });
    const { pane, bus, post, id } = paneOn(h);
    assert.ok(h.counts.refused > 0, "the pane's timer was asked for and refused");
    pane.openTabMenu(id, {}, h.task);
    const task = h.tasks.at(-1)(h.task);
    post("keep");
    h.advance(LOOK * 3);
    assert.equal(bus.delivered, 0, "with no timer the answer waits for a render");
    pane.render(h.task);
    assert.equal(bus.delivered, 1, "the render pumps the answer to the menu's task");
    const drawn = h.counts.task;
    await task;
    assert.equal(pane.tabs.tabs.find((t) => t.id === id).pinned, true);
    assert.ok(h.counts.task > drawn, "the task draws the answer");
  }

  // The body menu, closed with Esc (null) in each order of the answer and Herdr's "focus", and
  // with another tab shown by the time "focus" comes.
  {
    const keysOn = () => {
      const h = host();
      const { pane, bus, post, id } = paneOn(h);
      const log = [];
      const editor = { focus: () => log.push("editor") };
      const view = { focus: { focus: () => log.push("view") }, bodyTarget: () => ({ editor, editable: true }) };
      const other = { focus: { focus: () => log.push("other") }, bodyTarget: () => null };
      pane.views.set(id, view);
      const open = () => {
        pane.openBodyMenu(view, { editor, editable: true, range: { start: 0, end: 0 }, text: "" }, {}, h.task);
        return h.tasks.at(-1)(h.task);
      };
      return { h, pane, bus, post, id, log, view, other, open };
    };
    {
      const { h, post, log, open } = keysOn();
      const task = open();
      post(null);
      h.advance(LOOK);
      await task;
      assert.deepEqual(log, ["editor"], "Esc on the body menu gives the keyboard back to its editor");
    }
    {
      const { h, pane, post, log, open } = keysOn();
      const task = open();
      post(null);
      h.advance(LOOK);
      await task;
      pane.takeKeys();
      assert.deepEqual(log, ["editor", "editor"], "Herdr's focus after the answer goes to the editor too");
      pane.takeKeys();
      assert.deepEqual(log, ["editor", "editor", "view"], "a later handover goes to the view");
    }
    {
      const { h, pane, post, log, open } = keysOn();
      const task = open();
      pane.takeKeys();
      post(null);
      h.advance(LOOK);
      await task;
      assert.deepEqual(log, ["editor", "editor"], "Herdr's focus before the answer goes to the editor");
      pane.takeKeys();
      assert.equal(log.at(-1), "view", "and is not kept for a later handover");
    }
    {
      const { h, pane, post, id, log, other, open } = keysOn();
      const task = open();
      pane.views.set(id, other);
      post(null);
      h.advance(LOOK);
      await task;
      pane.takeKeys();
      assert.deepEqual(log, ["other"], "with another view shown the keyboard goes to that view, not the old editor");
    }
    // A tab menu dismissed: the shown view takes the keyboard on the answer.
    {
      const { h, pane, post, id, log, view } = keysOn();
      pane.views.set(id, view);
      pane.openTabMenu(id, {}, h.task);
      const task = h.tasks.at(-1)(h.task);
      post(null);
      h.advance(LOOK);
      await task;
      assert.deepEqual(log, ["view"], "a dismissed tab menu gives the keyboard to the shown view");
    }
  }
  // The change marks' git: one runner per machine for all the pane's tabs, so their reads of
  // HEAD's files wait in one queue (git.js PARALLEL). A "changed" naming a repository reads that
  // repository's HEAD watches; one without a root stands for missed events and reads them all.
  // The bus hands the event no cx, so the pane's own task pokes, with its cx (pokeHeads), and
  // ends when the pane closes. With that task refused, the poke goes with no cx.
  {
    const { pane } = paneOn(host());
    assert.equal(pane.gitOf(null), pane.gitOf(null), "this computer's runner is shared");
    assert.equal(pane.gitOf("m"), pane.gitOf("m"), "another machine's too");
    assert.notEqual(pane.gitOf("m"), pane.gitOf(null), "one per machine");
    const pokes = [];
    pane.heads = { poke: (repo, cx) => pokes.push(["all", repo, cx]), pokeRoot: (root, cx) => pokes.push(["root", root, cx]), drawn() {}, close() {} };
    let loop = null;
    pane.pokeHeads({ spawn: (fn) => { loop = fn; } });
    const own = { name: "the poke task's cx" };
    const running = loop(own);
    pane.event({ type: "changed", root: "/r" });
    pane.event({ type: "changed", root: "/r" });
    await new Promise((go) => setImmediate(go));
    pane.event({ type: "changed" });
    pane.event({ type: "menu" });
    await new Promise((go) => setImmediate(go));
    assert.deepEqual(pokes, [["root", "/r", own], ["all", null, own]]);
    await pane.close(host().task);
    assert.equal(await Promise.race([running.then(() => "ended"), new Promise((go) => setImmediate(() => go("running")))]), "ended", "the task ends with the pane");

    const refused = paneOn(host()).pane;
    refused.pokeHeads({ spawn: () => { throw new Error("cx.spawn(fn) exceeded the per-runtime outstanding host task limit of 1024"); } });
    const late = [];
    refused.heads = { poke: (repo, cx) => late.push(["all", repo, cx]), pokeRoot: (root, cx) => late.push(["root", root, cx]), close() {} };
    refused.event({ type: "changed", root: "/r" });
    assert.deepEqual(late, [["root", "/r", undefined]]);
  }
} finally {
  rmSync(home, { recursive: true, force: true });
}

console.log("ok");
