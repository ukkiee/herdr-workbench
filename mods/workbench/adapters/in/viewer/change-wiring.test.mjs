// bun change-wiring.test.mjs: the change marks of an editor pane's file view. Opening a file
// asks its repository and its text in HEAD once, and the marks are counted from the editor's
// text against it: again 300 ms after typing stops (not before), at once when the editor gives
// up the keyboard, and after HEAD names another commit, when the file is read from HEAD again.
// A file HEAD lacks, one outside a repository and one too large get none. A closed tab stops
// listening, two tabs in one repository share one HEAD watch, and drawing counts nothing.
// Herdr's modules are stood in by ones that keep the tree, git by a runner that answers from a
// made-up repository, and the host's timers by a queue the test runs.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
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
// Each element keeps its kind, the calls made on it and its children.
function element(kind) {
  const node = { kind, calls: [], kids: [], actions: {} };
  const self = new Proxy({}, {
    get(_t, k) {
      if (k === "node") return node;
      if (k === "then" || typeof k === "symbol") return undefined;
      if (k === "when") return (on, fn) => (on ? fn(self) : self);
      if (k === "child") return (kid) => { node.kids.push(kid); return self; };
      if (k === "children") return (kids) => { node.kids.push(...kids); return self; };
      if (k === "on_action") return (name, fn) => { node.actions[name] = fn; return self; };
      return () => { node.calls.push(k); return self; };
    },
  });
  return self;
}
const FAKES = {
  "gpui-kit": { div: () => element("div"), svg: () => element("svg") },
  "gpui-base": {
    v_flex: () => element("v_flex"), h_flex: () => element("h_flex"),
    Editor: { new: (state) => { const editor = element("editor"); editor.node.state = state; return editor; } },
    InputState: { new: () => ({ on() {}, value: () => "", focus() {}, release() {} }) },
  },
  herdr: {
    theme: () => new Proxy({}, { get: () => "#808080" }), settings: () => ({}), shared: () => null, setShared: () => {},
    props: () => ({}), spaces: () => [], panes: () => [], focused: () => null, notify: () => {}, window: () => ({ platform: "macos" }),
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

const { FileView } = await import("./file-view.js");
const { featuresOf } = await import("../../../core/app/viewer-popup.js");
const { translator } = await import("../../../core/i18n/i18n.js");
const { makeHeadWatches, POLL } = await import("../../out/head-watch.js");

const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((go) => setImmediate(go)); };

// The host's timers: after(ms, fn) queues fn; ring(ms) runs the ones queued for ms, and those
// they queue for it, then lets the reads they start answer.
let timers = [];
const cx = new Proxy({}, {
  get: (_t, k) => {
    if (k === "then") return undefined;
    if (k === "spawn") return (fn) => { fn(cx); };
    if (k === "timer") {
      return {
        after(ms, fn) {
          const timer = { ms, fn, cancelled: false };
          timers.push(timer);
          return { cancel() { timer.cancelled = true; } };
        },
        every: () => ({ cancel() {} }),
      };
    }
    return ANY;
  },
});
const queued = (ms) => timers.filter((t) => t.ms === ms && !t.cancelled).length;
// A timer set again by what one ran (the HEAD watch's next read) waits for the next ring;
// 0 ms ones run until none is left.
async function ring(ms) {
  do {
    for (const timer of timers.filter((t) => t.ms === ms && !t.cancelled)) {
      if (timer.cancelled) continue;
      timer.cancelled = true;
      timer.fn(cx);
      await settle();
    }
  } while (ms === 0 && queued(0) > 0);
}

// A repository at /repo as git answers about it: HEAD's commit, and each commit's files.
// Every read is kept in `calls` as git's words.
function fakeRepo() {
  const repo = { head: "c1", commits: { c1: {} }, calls: [] };
  const answer = (cwd, args) => {
    const ok = (out) => ({ ok: true, code: 0, out, err: "" });
    if (args.includes("--show-toplevel")) {
      const folder = args[args.indexOf("-C") + 1];
      return folder === "/repo" || folder.startsWith("/repo/") ? ok("/repo\n") : { ok: false, code: 128, out: "", err: "fatal: not a git repository (or any of the parent directories): .git" };
    }
    if (args.includes("HEAD^{commit}")) return repo.head ? ok(`${repo.head}\n`) : { ok: false, code: 1, out: "", err: "" };
    const lsTree = args.indexOf("ls-tree");
    if (lsTree >= 0) {
      const commit = args[lsTree + 3], path = args[args.length - 1];
      const text = repo.commits[commit]?.[path];
      if (text === undefined) return ok("");
      const size = typeof text === "number" ? text : Buffer.byteLength(text);
      return ok(`100644 blob ${commit}-${path} ${size}\t${path}\0`);
    }
    const cat = args.indexOf("cat-file");
    if (cat >= 0) {
      const [commit, ...rest] = args[cat + 2].split("-");
      return ok(repo.commits[commit][rest.join("-")]);
    }
    return { ok: false, code: 2, out: "", err: `unexpected git ${args.join(" ")}` };
  };
  repo.gitOf = (on) => ({
    read: async (cwd, args) => {
      repo.calls.push(args.includes("--show-toplevel") ? "toplevel" : args.includes("HEAD^{commit}") ? "head" : args.find((a) => a === "ls-tree" || a === "cat-file") ?? args.join(" "));
      assert.equal(on, null, "this computer's runner");
      return answer(cwd, args);
    },
  });
  return repo;
}
const reads = (repo, word) => repo.calls.filter((c) => c === word).length;

// An editor: its text, and how often its text was read.
function newEditor(text) {
  return {
    text, reads: 0, released: false,
    value() { this.reads++; return this.text; },
    selected_range: () => ({ start: 0, end: 0 }), set_selected_range() {}, replace() {}, set_value(v) { this.text = v; },
    focus() {}, release() { this.released = true; },
  };
}

// An editor pane's host: one HEAD watch for its views, as the pane holds.
function paneHost(repo) {
  const host = {
    words: () => translator("en"), features: featuresOf({}), escape: () => false,
    typed() {}, previewing: () => false, freeEditor() {}, active: () => null,
    makeEditor: (_view, options) => newEditor(options.value),
    gitOf: repo.gitOf,
    later: (fn) => cx.timer.after(0, fn),
  };
  host.heads = makeHeadWatches({ gitOf: repo.gitOf, arm: (ms, fire) => cx.timer.after(ms, () => fire()) });
  return host;
}

// A tab of `host` that opens `file` showing `text` in a code editor, as a finished read does.
async function open(host, file, text) {
  const view = new FileView(host, { id: null, file: null }, cx);
  view.header = () => ({ file: null, tr: translator("en") });
  view.orphanShown = () => false;
  view.file = file;
  view.showFilled({ state: "code", file, text, language: "js" }, "editor", cx);
  await settle();
  return view;
}
const marksOf = (view) => view.changes?.marks ?? null;
const reset = () => { timers = []; };

// Opening: the repository, HEAD and the file in it are read once, and the marks are counted
// from the editor's text: line 2 (of the 4 lines the editor draws) changed, a quarter of the
// height from the top.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\nc\n";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\nB\nc\n");
  assert.deepEqual(repo.calls, ["toplevel", "head", "ls-tree", "cat-file"], "one read of each");
  assert.deepEqual(marksOf(view), [{ top: 0.25, height: 0.25, kind: "modified" }]);

  // The editor's body draws them beside the editor, and drawing reads no text.
  const editor = view.content.editor;
  const before = editor.reads;
  const body = view.renderBody(new Proxy({}, { get: () => "#808080" }), translator("en"), cx).node;
  view.render(cx);
  assert.equal(editor.reads, before, "drawing reads no text and counts nothing");
  const editorAt = body.kids.findIndex((k) => k.node?.kind === "editor");
  assert.equal(body.kids.length - editorAt - 1, 1, "one change mark beside the editor");

  // Typing: the marks stay as they were until it has stopped for 300 ms.
  editor.text = "a\nB\nC\n";
  view.edited(editor, cx);
  assert.deepEqual(marksOf(view), [{ top: 0.25, height: 0.25, kind: "modified" }], "the old marks until typing settles");
  assert.equal(queued(300), 1);
  editor.text = "a\nB\nc\nd\n";
  view.edited(editor, cx);
  assert.equal(queued(300), 1, "more typing puts the count off");
  await ring(300);
  assert.deepEqual(marksOf(view), [{ top: 0.2, height: 0.2, kind: "modified" }, { top: 0.6, height: 0.2, kind: "added" }]);

  // A composed letter reaches the text with no change: the editor giving up the keyboard counts.
  editor.text = "a\nb\nc\n";
  view.blurred(editor, cx);
  assert.deepEqual(marksOf(view), [], "back to HEAD's text: no marks");

  // The tab shown again, or its editor made anew (colors on), reads nothing again.
  const calls = repo.calls.length;
  view.showFilled({ state: "code", file: "/repo/a.js", text: "a\nb\nc\n", language: "js" }, "editor", cx);
  await settle();
  assert.equal(repo.calls.length, calls, "the file is followed once");

  // HEAD names another commit: the file is read from it again and counted, against the text
  // of the new editor, which holds the unsaved edits ("a\nB\nc\nd\n").
  assert.equal(view.content.editor.text, "a\nB\nc\nd\n");
  repo.commits.c2 = { "a.js": "x\nb\nc\n" };
  repo.head = "c2";
  await host.heads.poke();
  assert.equal(reads(repo, "cat-file"), 1, "read in the pane's next step");
  await ring(0);
  assert.equal(reads(repo, "cat-file"), 2, "read again from the new commit");
  assert.deepEqual(marksOf(view), [{ top: 0, height: 0.4, kind: "modified" }, { top: 0.6, height: 0.2, kind: "added" }]);

  // The tab closes: its listener goes, so HEAD is read for nobody.
  view.dispose(cx, false);
  assert.equal(marksOf(view), null);
  const heads = reads(repo, "head");
  await host.heads.poke();
  assert.equal(reads(repo, "head"), heads, "no watch is left to read HEAD");
}

// No marks: a file HEAD lacks, one outside any repository (never watched), one too large.
for (const [file, put, watched] of [["/repo/new.js", null, true], ["/elsewhere/a.js", null, false], ["/repo/big.js", 10_000_000, true]]) {
  reset();
  const repo = fakeRepo();
  if (put !== null) repo.commits.c1["big.js"] = put;
  const host = paneHost(repo);
  const view = await open(host, file, "a\n");
  assert.equal(marksOf(view), null, `${file}: no marks`);
  const heads = reads(repo, "head");
  await host.heads.poke();
  assert.equal(reads(repo, "head") - heads, watched ? 1 : 0, `${file}: watched ${watched}`);
  view.dispose(cx, false);
}

// A file HEAD lacks gets marks once a commit brings it in.
{
  reset();
  const repo = fakeRepo();
  const host = paneHost(repo);
  const view = await open(host, "/repo/new.js", "a\n");
  assert.equal(marksOf(view), null);
  assert.equal(queued(POLL), 0, "HEAD is not read on its own while the tab is hidden");
  view.showChanges(true);
  assert.equal(queued(POLL), 1, "but every few seconds while it shows");
  repo.commits.c2 = { "new.js": "a\n" };
  repo.head = "c2";
  await ring(POLL);
  await ring(0);
  assert.deepEqual(marksOf(view), [], "committed: counted, and the same");
  view.dispose(cx, false);
}

// Two tabs in one repository: one HEAD read for both.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\n";
  repo.commits.c1["b.js"] = "b\n";
  const host = paneHost(repo);
  const one = await open(host, "/repo/a.js", "a\n");
  const two = await open(host, "/repo/b.js", "b\n");
  const heads = reads(repo, "head");
  await host.heads.poke();
  assert.equal(reads(repo, "head") - heads, 1, "one watch for the repository");
  one.dispose(cx, false);
  two.dispose(cx, false);
}

console.log("change-wiring: ok");
