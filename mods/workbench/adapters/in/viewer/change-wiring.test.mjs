// bun change-wiring.test.mjs: the change marks of an editor pane's file view. Opening a file
// asks its repository and its text in HEAD once, and the marks are counted from the editor's
// text against it: again 300 ms after typing stops (not before), at once when the editor gives
// up the keyboard, and after HEAD names another commit, when the file is read from HEAD again.
// A file HEAD lacks, one outside a repository, one too large (in HEAD or in the editor) and a
// symbolic link on disk get none. A closed tab stops listening, two tabs in one repository
// share one HEAD watch, and drawing counts nothing. A lookup git failed at is made again while
// the tab shows, and a read of HEAD's file that failed is made again at the next read of HEAD.
// Rollback first looks at the file on disk and its attributes, then reads HEAD last: a commit
// since the count or during those reads, a link on disk, an attribute that makes checkout
// convert the file, or the text or selection changing meanwhile puts nothing in, and neither
// does a follow-up timer Herdr refuses nor a space that shows another machine than the marks
// were read on. A file git can't tell is a
// regular file on disk, and a text with a NUL, get no marks; a read from disk checks the file's
// kind again; a lookup the host refused is made again; a rendering reads HEAD for nobody.
// Herdr's modules are stood in by ones that keep the tree, git by a runner that answers from a
// made-up repository, and the host's timers by a queue the test runs.
import "../../../../../tools/test-env.mjs";
import { tempDir } from "../../../../../tools/temp-dir.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, readdirSync, readFileSync, renameSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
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
    Input: { new: (state) => { const input = element("input"); input.node.state = state; return input; } },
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
const { EDITOR_ACTIONS } = await import("../logic/editor-keys.js");
const { unsaved } = await import("../../../core/domain/edit-state.js");
const { EDIT_CHARS } = await import("../logic/file-edit.js");

const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((go) => setImmediate(go)); };

// The host's timers: after(ms, fn) queues fn; ring(ms) runs the ones queued for ms, and those
// they queue for it, then lets the reads they start answer.
let timers = [];
// Whether the host refuses timers, or tasks (spawn), as Herdr does past its limit of
// outstanding tasks.
let refusing = false;
let refusingTasks = false;
const LIMIT = "exceeded the per-runtime outstanding host task limit of 1024";
const cx = new Proxy({}, {
  get: (_t, k) => {
    if (k === "then") return undefined;
    if (k === "spawn") {
      return (fn) => {
        if (refusingTasks) throw new Error(`cx.spawn(fn) ${LIMIT}`);
        fn(cx);
      };
    }
    if (k === "timer") {
      return {
        after(ms, fn) {
          if (refusing) throw new Error(`cx.timer.after(ms, fn) ${LIMIT}`);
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
  await settle();
  do {
    for (const timer of timers.filter((t) => t.ms === ms && !t.cancelled)) {
      if (timer.cancelled) continue;
      timer.cancelled = true;
      timer.fn(cx);
      await settle();
    }
  } while (ms === 0 && queued(0) > 0);
}

// A repository at /repo as git answers about it on machine `on` (null: this computer): HEAD's
// commit, each commit's files (null: a blob a partial clone lacks), the paths that are symbolic
// links on disk (links), the mode
// `diff-index` gives other paths on disk when it lists them (modes; "000000" for a path out of
// the index or gone), each path's `ls-files -v` tag (flags, "H" by default; "S" skip-worktree,
// "h" assume-unchanged), the paths with the ident attribute (idents), and how many of the next
// reads of a kind fail as a machine out of
// reach does (fail). While `gate` is a promise, reads wait for it. A folder made a repository of
// its own (nested) is the root of the files under it. Every read is kept in `calls` as git's words.
function fakeRepo(on = null) {
  const repo = { on, head: "c1", commits: { c1: {} }, calls: [], links: new Set(), idents: new Set(), modes: {}, flags: {}, fail: {}, gate: null, nested: null };
  const answer = (cwd, args, word) => {
    const ok = (out) => ({ ok: true, code: 0, out, err: "" });
    if (repo.fail[word] > 0) {
      repo.fail[word]--;
      return { ok: false, code: 255, out: "", err: "ssh: connect to host m: Connection refused" };
    }
    if (args.includes("diff-index")) {
      const path = args[args.length - 1];
      const mode = repo.links.has(path) ? "120000" : repo.modes[path];
      return ok(mode ? `:100644 ${mode} ${"a".repeat(40)} ${"0".repeat(40)} ${mode === "000000" ? "D" : "T"}\0${path}\0` : "");
    }
    if (args.includes("ls-files")) {
      const path = args[args.length - 1];
      return ok(`${repo.flags[path] ?? "H"} ${path}\0`);
    }
    if (args.includes("--show-toplevel")) {
      const folder = args[args.indexOf("-C") + 1];
      if (repo.nested && (folder === repo.nested || folder.startsWith(`${repo.nested}/`))) return ok(`${repo.nested}\n`);
      return folder === "/repo" || folder.startsWith("/repo/") ? ok("/repo\n") : { ok: false, code: 128, out: "", err: "fatal: not a git repository (or any of the parent directories): .git" };
    }
    if (args.includes("HEAD^{commit}")) return repo.head ? ok(`${repo.head}\n`) : { ok: false, code: 1, out: "", err: "" };
    const lsTree = args.indexOf("ls-tree");
    if (lsTree >= 0) {
      const commit = args[lsTree + 3], path = args[args.length - 1];
      const text = repo.commits[commit]?.[path];
      if (text === undefined) return ok("");
      const size = text === null ? "BAD" : typeof text === "number" ? text : Buffer.byteLength(text);
      return ok(`100644 blob ${commit}-${path} ${size}\t${path}\0`);
    }
    if (args.includes("check-attr")) {
      const path = args[args.length - 1];
      return ok(["ident", "filter", "working-tree-encoding"].map((a) => `${path}\0${a}\0${a === "ident" && repo.idents.has(path) ? "set" : "unspecified"}\0`).join(""));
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
      const word = args.includes("--show-toplevel") ? "toplevel" : args.includes("HEAD^{commit}") ? "head" : args.find((a) => a === "ls-tree" || a === "check-attr" || a === "cat-file" || a === "diff-index" || a === "ls-files") ?? args.join(" ");
      repo.calls.push(word);
      assert.equal(on, repo.on, "the runner of the repository's machine");
      if (repo.gate) await repo.gate;
      return answer(cwd, args, word);
    },
  });
  return repo;
}
const reads = (repo, word) => repo.calls.filter((c) => c === word).length;

// An editor: its text, how often its text was read, its selection and its replace() calls. A
// selection outside the text throws, as the editor's does.
function newEditor(text) {
  return {
    text, reads: 0, released: false, selection: { start: 0, end: 0 }, replaced: 0,
    value() { this.reads++; return this.text; },
    selected_range() { return { ...this.selection }; },
    set_selected_range(range) {
      if (!(range.start >= 0 && range.start <= range.end && range.end <= this.text.length)) throw new Error(`outside the text: ${JSON.stringify(range)}`);
      this.selection = { ...range };
    },
    replace(put) {
      const { start, end } = this.selection;
      this.text = this.text.slice(0, start) + put + this.text.slice(end);
      this.selection = { start: start + put.length, end: start + put.length };
      this.replaced++;
    },
    set_value(v) { this.text = v; },
    focus() {}, release() { this.released = true; },
  };
}

// An editor pane's host: one HEAD watch for its views, as the pane holds. gitOf: the runner of
// each machine, the repository's by default.
function paneHost(repo, gitOf = repo.gitOf) {
  const host = {
    words: () => translator("en"), features: featuresOf({}), escape: () => false,
    typed() {}, previewing: () => false, freeEditor() {}, active: () => null,
    makeEditor: (_view, options) => newEditor(options.value),
    gitOf,
  };
  host.heads = makeHeadWatches({ gitOf });
  return host;
}

// A tab of `host` that opens `file` showing `text` in a code editor (or as `state` has it), as a
// finished read does.
async function open(host, file, text, state = "code") {
  const view = new FileView(host, { id: null, file: null }, cx);
  view.header = () => ({ file: null, tr: translator("en") });
  view.orphanShown = () => false;
  view.file = file;
  view.showFilled({ state, file, text, language: "js" }, "editor", cx);
  await settle();
  await ring(0);
  return view;
}
const marksOf = (view) => view.changes?.marks ?? null;
const reset = () => { timers = []; refusing = false; refusingTasks = false; };
// The file read from disk again, with `text` on disk now, as the folder watch's read does.
async function readDisk(view, text) {
  view.draftState = "read";
  view.loadedFile = view.file;
  view.read = async () => ({ content: { state: "code", text, language: "js", bytes: text.length }, probe: null, text });
  view.load(cx);
  await settle();
  await ring(0);
}

// Opening: the repository, HEAD and the file in it are read once, and the marks are counted
// from the editor's text: line 2 (of the 4 lines the editor draws) changed, a quarter of the
// height from the top.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\nc\n";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\nB\nc\n");
  for (const word of ["toplevel", "head", "ls-tree", "cat-file", "ls-files", "diff-index"]) assert.equal(reads(repo, word), 1, `one read of ${word}`);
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
  await host.heads.poke(null, cx);
  assert.equal(reads(repo, "cat-file"), 1, "read in the pane's next step");
  await ring(0);
  assert.equal(reads(repo, "cat-file"), 2, "read again from the new commit");
  assert.deepEqual(marksOf(view), [{ top: 0, height: 0.4, kind: "modified" }, { top: 0.6, height: 0.2, kind: "added" }]);

  // The tab closes: its listener goes, so HEAD is read for nobody.
  view.dispose(cx, false);
  assert.equal(marksOf(view), null);
  const heads = reads(repo, "head");
  await host.heads.poke(null, cx);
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
  await host.heads.poke(null, cx);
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
  view.showChanges(true, cx);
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
  await host.heads.poke(null, cx);
  assert.equal(reads(repo, "head") - heads, 1, "one watch for the repository");
  one.dispose(cx, false);
  two.dispose(cx, false);
}

// A key of the view's bindings, as the root's on_action hears it.
const press = (view, name) => view.render(cx).node.actions[EDITOR_ACTIONS[name]](null, cx);
const caret = (view) => view.content.editor.selection;
const putCaret = (view, start, end = start) => { view.content.editor.selection = { start, end }; };
// The rollback key, once the reads it makes first have answered.
const rollback = async (view) => { press(view, "rollbackLines"); await settle(); };

// Next and previous change: the caret goes before the first line of the next or previous range,
// and stays where it is past the last one and before the first.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\nc\nd\ne\nf\n";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\nB\nc\nd\nE\nf\n");
  press(view, "nextChange");
  assert.deepEqual(caret(view), { start: 2, end: 2 }, "line 2's start");
  press(view, "nextChange");
  assert.deepEqual(caret(view), { start: 8, end: 8 }, "line 5's start");
  press(view, "nextChange");
  assert.deepEqual(caret(view), { start: 8, end: 8 }, "past the last change: the caret stays");
  press(view, "prevChange");
  assert.deepEqual(caret(view), { start: 2, end: 2 });
  press(view, "prevChange");
  assert.deepEqual(caret(view), { start: 2, end: 2 }, "before the first change: the caret stays");

  // Typing, then the key before the 300 ms are up: the move counts the text now.
  const editor = view.content.editor;
  editor.text = "a\nB\nc\nD\nE\nf\n";
  view.edited(editor, cx);
  assert.equal(queued(300), 1, "the count is still put off");
  press(view, "nextChange");
  assert.deepEqual(caret(view), { start: 6, end: 6 }, "line 4, changed by the typing");
  // Lines 2 and 4 to 5 of the 7 the editor draws, on the 500 slices: 71 to 143 and 214 to 358.
  assert.deepEqual(marksOf(view), [{ top: 71 / 500, height: 72 / 500, kind: "modified" }, { top: 214 / 500, height: 144 / 500, kind: "modified" }], "drawn from the same count");
  view.dispose(cx, false);
}

// A deletion after a last line without a newline: the caret goes to the end of the text.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\nc";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\nb");
  press(view, "nextChange");
  assert.deepEqual(caret(view), { start: 3, end: 3 });
  view.dispose(cx, false);
}

// Rollback: one replace() puts the base lines back, in the text's own line ends, and the marks
// are counted at once. A selection ending at a line's start leaves that line out.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\nc\nd\n";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\r\nB\r\nc\r\nD\r\n");
  const editor = view.content.editor;
  putCaret(view, 4);
  await rollback(view);
  assert.equal(editor.text, "a\r\nb\r\nc\r\nD\r\n", "line 2 back, CRLF kept");
  assert.equal(editor.replaced, 1, "one replace: one undo");
  assert.deepEqual(marksOf(view), [{ top: 0.6, height: 0.2, kind: "modified" }], "counted again at once");
  await ring(0);
  assert.equal(unsaved(view.edits, "/repo/a.js"), true, "the rollback is an unsaved edit of the file");

  // Lines 1 to 3 selected up to line 4's start: line 4 is not in it, and nothing changes.
  putCaret(view, 0, 9);
  await rollback(view);
  assert.equal(editor.replaced, 1, "no change on the lines selected: nothing");
  putCaret(view, 0, 10);
  await rollback(view);
  assert.equal(editor.text, "a\r\nb\r\nc\r\nd\r\n");
  assert.equal(editor.replaced, 2);
  assert.deepEqual(marksOf(view), []);
  view.dispose(cx, false);
}

// A view that does not edit moves between changes but never rolls back.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const host = paneHost(repo);
  host.features = { ...host.features, edit: false };
  const view = await open(host, "/repo/a.js", "a\nB\n");
  putCaret(view, 2);
  await rollback(view);
  assert.equal(view.content.editor.text, "a\nB\n");
  assert.equal(view.content.editor.replaced, 0);
  putCaret(view, 0);
  press(view, "nextChange");
  assert.deepEqual(caret(view), { start: 2, end: 2 });
  view.dispose(cx, false);
}

// No marks (a file outside any repository): the three keys do nothing.
{
  reset();
  const repo = fakeRepo();
  const host = paneHost(repo);
  const view = await open(host, "/elsewhere/a.js", "a\nb\n");
  putCaret(view, 2);
  for (const name of ["nextChange", "prevChange", "rollbackLines"]) press(view, name);
  assert.deepEqual(caret(view), { start: 2, end: 2 });
  assert.equal(view.content.editor.replaced, 0);
  view.dispose(cx, false);
}

// The editor giving up the keyboard after its tab closed, or with no content, does nothing.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\n";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "b\n");
  const editor = view.content.editor;
  view.dispose(cx, false);
  assert.doesNotThrow(() => view.blurred(editor, cx));
  view.content = null;
  assert.doesNotThrow(() => view.blurred(editor, cx));
}

// A large preview tab's rows: marks of the disk text against HEAD, on the lines the rows draw
// (20,000 of 20,005: a change past them draws nothing, and nothing throws). Its keys do nothing.
// Pinned, the rows give way to an editor, whose text is counted with no read of git.
{
  reset();
  const repo = fakeRepo();
  const lines = Array.from({ length: 20005 }, (_, i) => `line ${i}`);
  repo.commits.c1["big.js"] = lines.join("\n") + "\n";
  const disk = lines.map((line, i) => (i === 5 || i === 20003 ? `${line}!` : line)).join("\n") + "\n";
  const host = paneHost(repo);
  let previewing = true;
  host.previewing = () => previewing;
  const view = new FileView(host, { id: null, file: null }, cx);
  view.header = () => ({ file: null, tr: translator("en") });
  view.orphanShown = () => false;
  view.file = "/repo/big.js";
  view.showFilled({ state: "code", file: "/repo/big.js", text: disk, language: "js" }, "rows", cx);
  await settle();
  assert.ok(view.rowsShown(), "drawn as rows");
  assert.equal(view.rows.lines.length, 20000, "the rows stop at their line limit");
  assert.deepEqual(marksOf(view), [{ top: 0, height: 1 / 500, kind: "modified" }], "line 6 only");
  let drawn = null;
  view.rows.render = (_t, _cx, _find, changes) => { drawn = changes; return FAKES["gpui-kit"].div(); };
  view.renderBody(new Proxy({}, { get: () => "#808080" }), translator("en"), cx);
  assert.deepEqual(drawn, marksOf(view), "the rows draw them");
  for (const name of ["nextChange", "prevChange", "rollbackLines"]) assert.doesNotThrow(() => press(view, name), name);

  // HEAD names another commit holding the disk text: counted again, no change.
  repo.commits.c2 = { "big.js": disk };
  repo.head = "c2";
  await host.heads.poke(null, cx);
  await ring(0);
  assert.deepEqual(marksOf(view), [], "counted against the new commit");

  const calls = repo.calls.length;
  repo.commits.c3 = { "big.js": repo.commits.c1["big.js"] };
  repo.head = "c3";
  await host.heads.poke(null, cx);
  await ring(0);
  previewing = false;
  view.repaint(cx);
  await ring(0);
  assert.ok(view.content.editor, "pinned: an editor");
  assert.equal(repo.calls.filter((c) => c === "toplevel").length, 1, "the file is followed once");
  assert.ok(repo.calls.length > calls, "HEAD read again");
  assert.equal(marksOf(view).length, 2, "the editor's whole text: both changes");
  view.dispose(cx, false);
}

// Rollback reads HEAD first. A commit made since the marks were counted (here in a terminal,
// before the next read of HEAD): the key puts nothing in, and the file is read from the new
// commit, against which the line is no change. The next press rolls back against that commit.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\nB\n");
  const editor = view.content.editor;
  repo.commits.c2 = { "a.js": "a\nB\n" };
  repo.head = "c2";
  putCaret(view, 2);
  await rollback(view);
  await ring(0);
  assert.equal(editor.text, "a\nB\n", "a line the new commit holds stays");
  assert.equal(editor.replaced, 0);
  assert.deepEqual(marksOf(view), [], "counted against the new commit");
  editor.text = "a\nX\n";
  view.blurred(editor, cx);
  putCaret(view, 2);
  await rollback(view);
  await ring(0);
  assert.equal(editor.text, "a\nB\n", "rolled back to the new commit's line");
  assert.equal(editor.replaced, 1);
  view.dispose(cx, false);
}

// The text or the selection changing while HEAD is read: the key puts nothing in.
for (const meanwhile of ["typed", "moved"]) {
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\nB\n");
  const editor = view.content.editor;
  putCaret(view, 2);
  let go;
  repo.gate = new Promise((resolve) => { go = resolve; });
  press(view, "rollbackLines");
  await settle();
  if (meanwhile === "typed") editor.text = "a\nBB\n";
  else putCaret(view, 0);
  repo.gate = null;
  go();
  await settle();
  await ring(0);
  assert.equal(editor.replaced, 0, `${meanwhile}: nothing put in`);
  assert.equal(editor.text, meanwhile === "typed" ? "a\nBB\n" : "a\nB\n");
  view.dispose(cx, false);
}

// A file that is a symbolic link on disk (HEAD's is a file): no marks, and the keys do nothing.
// One that turns into a link after it was counted is not rolled back either, and its marks go.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  repo.links.add("a.js");
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\nB\n");
  assert.equal(marksOf(view), null, "a link on disk: no marks");
  putCaret(view, 2);
  await rollback(view);
  assert.equal(view.content.editor.replaced, 0);
  view.dispose(cx, false);

  reset();
  const later = fakeRepo();
  later.commits.c1["a.js"] = "a\nb\n";
  const other = await open(paneHost(later), "/repo/a.js", "a\nB\n");
  assert.equal(marksOf(other).length, 1);
  later.links.add("a.js");
  putCaret(other, 2);
  await rollback(other);
  await ring(0);
  assert.equal(other.content.editor.replaced, 0, "turned into a link: nothing put in");
  assert.equal(marksOf(other), null, "and no marks");
  other.dispose(cx, false);
}

// The follow-up timer refused: the rollback changes neither the selection nor the text, as the
// edit would not reach the tab's unsaved edits.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\nB\n");
  const editor = view.content.editor;
  putCaret(view, 2);
  refusing = true;
  await rollback(view);
  refusing = false;
  assert.equal(editor.replaced, 0);
  assert.equal(editor.text, "a\nB\n");
  assert.deepEqual(editor.selection, { start: 2, end: 2 }, "the selection stays");
  view.dispose(cx, false);
}

// The repository lookup failing (git out of reach), unlike a file outside any repository, is
// made again every 10 s while the tab shows and the pane is drawn, not at each key typed, and
// not while the tab is hidden. A pane not drawn since the last lookup (behind another Herdr
// tab) asks nothing until it is drawn again, then once.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  repo.fail.toplevel = 3;
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\nB\n");
  assert.equal(marksOf(view), null);
  const editor = view.content.editor;
  editor.text = "a\nBB\n";
  view.edited(editor, cx);
  view.blurred(editor, cx);
  assert.equal(reads(repo, "toplevel"), 1, "typing asks git nothing");
  assert.equal(queued(POLL), 0, "hidden: not asked again");
  view.showChanges(true, cx);
  assert.equal(queued(POLL), 1, "shown: asked again in 10 s");
  await ring(POLL);
  assert.equal(reads(repo, "toplevel"), 2);
  assert.equal(marksOf(view), null, "failed again");
  host.heads.drawn(cx);
  await ring(POLL);
  assert.equal(reads(repo, "toplevel"), 3, "drawn since: asked again");
  await ring(POLL);
  assert.equal(reads(repo, "toplevel"), 3, "not drawn since: not asked");
  assert.equal(queued(POLL), 0, "not drawn since: no timer left");
  host.heads.drawn(cx);
  host.heads.drawn(cx);
  await ring(0);
  assert.equal(reads(repo, "toplevel"), 4, "drawn again: asked once");
  // Line 2 of the 3 the editor draws, on the 500 slices: 166 to 334.
  assert.deepEqual(marksOf(view), [{ top: 166 / 500, height: 168 / 500, kind: "modified" }], "found: counted");
  view.dispose(cx, false);

  // A file outside any repository is not asked about again.
  reset();
  const plain = fakeRepo();
  const outside = await open(paneHost(plain), "/elsewhere/a.js", "a\n");
  outside.showChanges(true, cx);
  assert.equal(queued(POLL), 0, "outside a repository: no second lookup");
  outside.dispose(cx, false);

  // A tab closed while its lookup is paced holds nothing of it: its tracker keeps no handle (a
  // tracker → handle → callback → tracker cycle Herdr's runtime never collects), and a drawing
  // after it asks git nothing.
  reset();
  const lost = fakeRepo();
  lost.fail.toplevel = 3;
  const lostHost = paneHost(lost);
  const closed = await open(lostHost, "/repo/a.js", "a\n");
  closed.showChanges(true, cx);
  await ring(POLL);
  assert.equal(reads(lost, "toplevel"), 2, "paced lookup made");
  const track = closed.changes;
  closed.dispose(cx, false);
  assert.equal(track.lookup, null, "closed: the tracker holds no paced lookup");
  lostHost.heads.drawn(cx);
  await ring(0);
  await ring(POLL);
  assert.equal(reads(lost, "toplevel"), 2, "closed: a drawing asks nothing");
}

// HEAD moved and its file failed to read: the next read of HEAD that works, though it names the
// same commit, reads the file again.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\nB\n");
  repo.commits.c2 = { "a.js": "a\nB\n" };
  repo.head = "c2";
  repo.fail["cat-file"] = 1;
  await host.heads.poke(null, cx);
  await ring(0);
  assert.equal(marksOf(view), null, "the read failed: no marks");
  await host.heads.poke(null, cx);
  await ring(0);
  assert.equal(reads(repo, "cat-file"), 3, "read again");
  assert.deepEqual(marksOf(view), [], "counted against the new commit");
  view.dispose(cx, false);
}

// The editor's text past the editor's limit (EDIT_CHARS), its HEAD file small: no marks, and
// the keys do nothing.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\n";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\n" + "x".repeat(EDIT_CHARS));
  assert.equal(marksOf(view), null, "past the limit: no marks");
  putCaret(view, 2);
  await rollback(view);
  press(view, "nextChange");
  assert.equal(view.content.editor.replaced, 0);
  assert.deepEqual(caret(view), { start: 2, end: 2 });
  view.dispose(cx, false);
}

// A file out of the index (git rm --cached, whatever is on disk now) or one git skips
// looking at on disk (skip-worktree, assume-unchanged): git can't tell what the path is on disk,
// so no marks, and the keys do nothing.
for (const [what, put] of [["out of the index", (r) => { r.modes["a.js"] = "000000"; }], ["skip-worktree", (r) => { r.flags["a.js"] = "S"; }], ["assume-unchanged", (r) => { r.flags["a.js"] = "h"; }]]) {
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  put(repo);
  const view = await open(paneHost(repo), "/repo/a.js", "a\nB\n");
  assert.equal(marksOf(view), null, `${what}: no marks`);
  putCaret(view, 2);
  await rollback(view);
  await ring(0);
  assert.equal(view.content.editor.replaced, 0, `${what}: nothing put in`);
  view.dispose(cx, false);
}

// The space now shows another machine (or one not listed yet) than the marks were read on: the
// keys do nothing, and the marks follow the machine shown, whose own commit the next press rolls
// back to. The machine changing while HEAD is read puts nothing in either.
{
  reset();
  const here = fakeRepo(), there = fakeRepo("m");
  here.commits.c1["a.js"] = "a\nb\n";
  there.commits.c1["a.js"] = "a\nY\n";
  const host = paneHost(here, (on) => (on === "m" ? there : here).gitOf(on));
  const view = await open(host, "/repo/a.js", "a\nX\n");
  let editor = view.content.editor;
  let place = { machine: "m", remote: true };
  view.place = () => place;
  putCaret(view, 2);
  await rollback(view);
  await ring(0);
  assert.equal(editor.replaced, 0, "another machine: nothing put in");
  assert.equal(editor.text, "a\nX\n");
  await readDisk(view, "a\nX\n");
  editor = view.content.editor;
  putCaret(view, 2);
  await rollback(view);
  await ring(0);
  assert.equal(editor.text, "a\nY\n", "rolled back to the shown machine's commit");

  editor.text = "a\nZ\n";
  view.blurred(editor, cx);
  place = { machine: null, remote: false, unlisted: true };
  putCaret(view, 2);
  await rollback(view);
  await ring(0);
  assert.equal(editor.text, "a\nZ\n", "a space not listed: nothing put in");

  place = { machine: "m", remote: true };
  view.blurred(editor, cx);
  putCaret(view, 2);
  let go;
  there.gate = new Promise((resolve) => { go = resolve; });
  press(view, "rollbackLines");
  await settle();
  place = { machine: null, remote: false };
  there.gate = null;
  go();
  await settle();
  await ring(0);
  assert.equal(editor.text, "a\nZ\n", "the machine changed while HEAD was read: nothing put in");
  view.dispose(cx, false);
}

// A text with a NUL in it, its HEAD file text: no marks, and the keys do nothing.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const view = await open(paneHost(repo), "/repo/a.js", "a\nB\0\n");
  assert.equal(marksOf(view), null, "a NUL in the text: no marks");
  putCaret(view, 2);
  await rollback(view);
  press(view, "nextChange");
  assert.equal(view.content.editor.replaced, 0);
  assert.deepEqual(caret(view), { start: 2, end: 2 });
  view.dispose(cx, false);
}

// The file read from disk again after it turned into a link (its marks go), or from a link back
// into a file (its marks come), with HEAD on the same commit.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const view = await open(paneHost(repo), "/repo/a.js", "a\nB\n");
  assert.equal(marksOf(view).length, 1);
  repo.links.add("a.js");
  await readDisk(view, "t\nu\n");
  assert.equal(view.content.editor.text, "t\nu\n", "the link's target shows");
  assert.equal(marksOf(view), null, "turned into a link: no marks");
  repo.links.delete("a.js");
  await readDisk(view, "a\nB\n");
  assert.equal(marksOf(view)?.length, 1, "a file again: marks");
  view.dispose(cx, false);
}

// HEAD moved, and the rollback key read the file from the new commit before the HEAD watch
// did; HEAD then moved back: the next read of HEAD tells, and the marks follow.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const host = paneHost(repo);
  const view = await open(host, "/repo/a.js", "a\nB\n");
  repo.commits.c2 = { "a.js": "a\nB\n" };
  repo.head = "c2";
  putCaret(view, 2);
  await rollback(view);
  await ring(0);
  assert.deepEqual(marksOf(view), [], "counted against c2");
  repo.head = "c1";
  await host.heads.poke(null, cx);
  await ring(0);
  assert.equal(marksOf(view)?.length, 1, "back on c1: counted against it");
  view.dispose(cx, false);
}

// The file gets the ident attribute after it was opened, HEAD and the file on disk as they were:
// the rollback key puts nothing in, and the marks go, as checkout converts the file.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const view = await open(paneHost(repo), "/repo/a.js", "a\nB\n");
  assert.equal(marksOf(view)?.length, 1);
  repo.idents.add("a.js");
  putCaret(view, 2);
  await rollback(view);
  await ring(0);
  assert.equal(view.content.editor.text, "a\nB\n", "converted: the text stays");
  assert.equal(marksOf(view), null, "converted: no marks");
  view.dispose(cx, false);
}

// A commit lands while the rollback key looks at the file on disk or its attributes: HEAD is
// read after them, so the line just committed stays as it is and the marks follow the commit.
for (const word of ["ls-files", "diff-index", "check-attr"]) {
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  let commitAt = null;
  const gitOf = (on) => {
    const git = repo.gitOf(on);
    return {
      read: async (cwd, args) => {
        if (commitAt && args.includes(commitAt)) {
          commitAt = null;
          repo.commits.c2 = { "a.js": "a\nB\n" };
          repo.head = "c2";
        }
        return git.read(cwd, args);
      },
    };
  };
  const view = await open(paneHost(repo, gitOf), "/repo/a.js", "a\nB\n");
  assert.equal(marksOf(view)?.length, 1);
  commitAt = word;
  putCaret(view, 2);
  await rollback(view);
  await ring(0);
  assert.equal(view.content.editor.text, "a\nB\n", `committed during ${word}: the text stays`);
  assert.equal(view.content.editor.replaced, 0, word);
  assert.deepEqual(marksOf(view), [], `committed during ${word}: counted against the new commit`);
  view.dispose(cx, false);
}

// A deletion before the last line and one after it, the last line without a newline: Next Change
// goes to the last line's start, then to the text's end; Previous Change goes back the same way.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\nc\nd";
  const view = await open(paneHost(repo), "/repo/a.js", "a\nc");
  putCaret(view, 0);
  press(view, "nextChange");
  assert.deepEqual(caret(view), { start: 2, end: 2 }, "line 2's start");
  press(view, "nextChange");
  assert.deepEqual(caret(view), { start: 3, end: 3 }, "the text's end");
  press(view, "prevChange");
  assert.deepEqual(caret(view), { start: 2, end: 2 }, "back to line 2's start");
  press(view, "prevChange");
  assert.deepEqual(caret(view), { start: 2, end: 2 }, "before the first change: the caret stays");
  view.dispose(cx, false);
}

// The repository lookup refused by the host (its task limit): asked again 10 s later while the
// tab shows, as a lookup git failed at is.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  refusingTasks = true;
  const view = await open(paneHost(repo), "/repo/a.js", "a\nB\n");
  refusingTasks = false;
  assert.equal(marksOf(view), null);
  assert.equal(reads(repo, "toplevel"), 0, "never asked");
  view.showChanges(true, cx);
  assert.equal(queued(POLL), 1, "shown: asked again in 10 s");
  await ring(POLL);
  assert.equal(marksOf(view)?.length, 1, "found: counted");
  view.dispose(cx, false);
}

// A markdown tab showing its rendering draws no marks, so git is asked nothing for it; switched to
// its source, the file is read from HEAD, and HEAD every 10 s; back to the rendering, not.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.md"] = "a\nb\n";
  const view = await open(paneHost(repo), "/repo/a.md", "a\nB\n", "markdown");
  assert.ok(view.content.editor, "the source's editor is kept");
  view.showChanges(true, cx);
  assert.equal(queued(POLL), 0, "the rendering: no HEAD reads");
  assert.deepEqual(repo.calls, [], "the rendering: git is asked nothing");
  view.toggleRaw(cx);
  await settle();
  assert.equal(marksOf(view)?.length, 1, "the source: counted");
  assert.equal(queued(POLL), 1, "the source: HEAD read every 10 s");
  view.toggleRaw(cx);
  assert.equal(queued(POLL), 0, "the rendering again: none");
  view.dispose(cx, false);
}

// The space moves to another machine: until the file has been read there, the editor holds the
// text of the machine before, so no marks are drawn and the rollback key puts nothing in, however
// often it is pressed. The read there brings them back, also when it finds the same text.
for (const [what, disk] of [["another text", "a\nZ\n"], ["the same text", "a\nX\n"]]) {
  reset();
  const here = fakeRepo(), there = fakeRepo("m");
  here.commits.c1["a.js"] = "a\nb\n";
  there.commits.c1["a.js"] = "a\nY\n";
  const view = await open(paneHost(here, (on) => (on === "m" ? there : here).gitOf(on)), "/repo/a.js", "a\nX\n");
  await readDisk(view, "a\nX\n");
  assert.equal(marksOf(view)?.length, 1);
  view.place = () => ({ machine: "m", remote: true });
  let go;
  const gate = new Promise((resolve) => { go = resolve; });
  view.read = async () => {
    await gate;
    return { content: { state: "code", text: disk, language: "js", bytes: disk.length }, probe: null, text: disk };
  };
  view.checkPlace(cx);
  await settle();
  await ring(0);
  for (let i = 0; i < 2; i++) {
    putCaret(view, 2);
    await rollback(view);
    await ring(0);
  }
  assert.equal(view.content.editor.text, "a\nX\n", `${what}: nothing put in before the read there`);
  assert.equal(marksOf(view), null, `${what}: no marks of one machine's text against another's commit`);
  go();
  await settle();
  await ring(0);
  assert.equal(view.content.editor.text, disk);
  assert.equal(marksOf(view)?.length, 1, `${what}: read there, counted`);
  putCaret(view, 2);
  await rollback(view);
  assert.equal(view.content.editor.text, "a\nY\n", `${what}: rolled back to that machine's commit`);
  view.dispose(cx, false);
}

// A read still under way on the machine before when the space moves: its text is that machine's,
// so the key still puts nothing in, and the read that follows on the new one starts from no
// remembered size and time, as the other machine's file may have the same.
{
  reset();
  const here = fakeRepo(), there = fakeRepo("m");
  here.commits.c1["a.js"] = "a\nb\n";
  there.commits.c1["a.js"] = "a\nY\n";
  const view = await open(paneHost(here, (on) => (on === "m" ? there : here).gitOf(on)), "/repo/a.js", "a\nX\n");
  await readDisk(view, "a\nX\n");
  const gates = [], knowns = [];
  view.read = async (_file, known) => {
    knowns.push(known);
    await new Promise((resolve) => { gates.push(resolve); });
    return { content: { state: "code", text: "a\nX\n", language: "js", bytes: 4 }, probe: { file: "/repo/a.js", bytes: 4, modified: 1 }, text: "a\nX\n" };
  };
  view.load(cx);
  await settle();
  view.place = () => ({ machine: "m", remote: true });
  view.checkPlace(cx);
  await settle();
  gates.shift()();
  await settle();
  await ring(0);
  assert.equal(knowns.length, 2, "read again on the new machine");
  assert.equal(knowns[1], null, "nothing remembered of the other machine's file");
  for (let i = 0; i < 2; i++) {
    putCaret(view, 2);
    await rollback(view);
  }
  assert.equal(view.content.editor.text, "a\nX\n", "the text is still the machine's before");
  gates.shift()();
  await settle();
  await ring(0);
  putCaret(view, 2);
  await rollback(view);
  assert.equal(view.content.editor.text, "a\nY\n", "read there: rolled back to its commit");
  view.dispose(cx, false);
}

// The space moves to another machine while the file has unsaved edits, which stay in the editor. Of a
// text that machine's disk differs from, they are not measured against its commit, and the rollback
// key puts nothing in, until the disk's text is taken; of the same text, they are.
for (const [what, disk, follows] of [["another text", "a\nZ\n", false], ["the same text", "a\nb\n", true]]) {
  reset();
  const here = fakeRepo(), there = fakeRepo("m");
  here.commits.c1["a.js"] = "a\nb\n";
  there.commits.c1["a.js"] = "a\nY\n";
  const view = await open(paneHost(here, (on) => (on === "m" ? there : here).gitOf(on)), "/repo/a.js", "a\nb\n");
  await readDisk(view, "a\nb\n");
  view.content.editor.text = "a\nX\n";
  view.edited(view.content.editor, cx);
  await ring(300);
  assert.equal(marksOf(view)?.length, 1);
  view.place = () => ({ machine: "m", remote: true });
  view.read = async () => ({ content: { state: "code", text: disk, language: "js", bytes: disk.length }, probe: null, text: disk });
  view.checkPlace(cx);
  await settle();
  await ring(0);
  assert.equal(view.content.editor.text, "a\nX\n", `${what}: the edits stay`);
  assert.equal(marksOf(view)?.length ?? 0, follows ? 1 : 0, `${what}: marks`);
  putCaret(view, 2);
  await rollback(view);
  assert.equal(view.content.editor.text, follows ? "a\nY\n" : "a\nX\n", `${what}: the rollback key`);
  if (!follows) {
    view.discard(cx);
    await settle();
    await ring(0);
    assert.equal(view.content.editor.text, disk);
    putCaret(view, 2);
    await rollback(view);
    assert.equal(view.content.editor.text, "a\nY\n", "the disk's text taken: rolled back to that machine's commit");
  }
  view.dispose(cx, false);
}

// The space moves to another machine and back while the file is read there, and the text there is the
// one typed here: that answer is not this disk's, and the unsaved edits stay.
{
  reset();
  const here = fakeRepo(), there = fakeRepo("m");
  here.commits.c1["a.js"] = there.commits.c1["a.js"] = "a\nb\n";
  const view = await open(paneHost(here, (on) => (on === "m" ? there : here).gitOf(on)), "/repo/a.js", "a\nb\n");
  await readDisk(view, "a\nb\n");
  view.content.editor.text = "a\nX\n";
  view.edited(view.content.editor, cx);
  const place = view.place, answers = ["a\nX\n", "a\nb\n"];
  let go;
  const gate = new Promise((resolve) => { go = resolve; });
  view.read = async () => {
    const text = answers.shift();
    await gate;
    return { content: { state: "code", text, language: "js", bytes: text.length }, probe: null, text };
  };
  view.place = () => ({ machine: "m", remote: true });
  view.load(cx);
  view.place = place;
  go();
  await settle();
  await ring(0);
  assert.equal(answers.length, 0, "read again here");
  assert.equal(view.content.editor.text, "a\nX\n");
  assert.equal(view.edits["/repo/a.js"]?.text, "a\nX\n");
  view.dispose(cx, false);
}

// While the rollback key waits for its last answer, the file changes on disk and the host refuses
// the read that follows, or the file's folder is gone: nothing is put in.
for (const [what, path, word, change] of [
  ["changed", "a.js", "HEAD^{commit}", (view) => { refusingTasks = true; view.changes.reread("/repo/a.js", cx); refusingTasks = false; view.changes.current(cx); }],
  ["gone", "sub/a.js", "--show-toplevel", (_view, repo) => { repo.gone = true; }],
]) {
  reset();
  const repo = fakeRepo();
  repo.commits.c1[path] = "a\nb\n";
  let held = null, go;
  const gitOf = (on) => {
    const git = repo.gitOf(on);
    return {
      read: async (cwd, args) => {
        if (held && args.includes(word)) await held;
        if (repo.gone && args.includes("--show-toplevel")) return { ok: false, code: 128, out: "", err: "fatal: not a git repository (or any of the parent directories): .git" };
        return git.read(cwd, args);
      },
    };
  };
  const view = await open(paneHost(repo, gitOf), `/repo/${path}`, "a\nB\n");
  held = new Promise((resolve) => { go = resolve; });
  putCaret(view, 2);
  await rollback(view);
  change(view, repo);
  go();
  await settle();
  await ring(0);
  assert.equal(view.content.editor.text, "a\nB\n", what);
  view.dispose(cx, false);
}

// Another file opened in the tab on the machine moved to, with unsaved edits of its own that the disk
// there differs from: they are of that machine's text, and are measured against its commit.
{
  reset();
  const here = fakeRepo(), there = fakeRepo("m");
  here.commits.c1["a.js"] = there.commits.c1["b.js"] = "a\nb\n";
  const view = await open(paneHost(here, (on) => (on === "m" ? there : here).gitOf(on)), "/repo/a.js", "a\nb\n");
  await readDisk(view, "a\nb\n");
  view.place = () => ({ machine: "m", remote: true });
  view.read = async () => ({ content: { state: "code", text: "a\nZ\n", language: "js", bytes: 4 }, probe: null, text: "a\nZ\n" });
  view.file = "/repo/b.js";
  view.receiveEdit("/repo/b.js", { disk: "a\nb\n", text: "a\nX\n" }, cx);
  await settle();
  await ring(0);
  assert.equal(view.content.editor.text, "a\nX\n");
  assert.equal(marksOf(view)?.length, 1);
  view.dispose(cx, false);
}

// The folder watch's read comes before the move to another machine is noticed (checkPlace): it too
// starts from nothing remembered of the machine before.
{
  reset();
  const here = fakeRepo(), there = fakeRepo("m");
  here.commits.c1["a.js"] = there.commits.c1["a.js"] = "a\nb\n";
  const view = await open(paneHost(here, (on) => (on === "m" ? there : here).gitOf(on)), "/repo/a.js", "a\nb\n");
  await readDisk(view, "a\nb\n");
  const knowns = [], probe = { file: "/repo/a.js", bytes: 4, modified: 1 };
  view.read = async (_file, known) => {
    knowns.push(known);
    return { content: { state: "code", text: "a\nb\n", language: "js", bytes: 4 }, probe, text: "a\nb\n" };
  };
  for (const machine of [null, null, "m"]) {
    if (machine) view.place = () => ({ machine, remote: true });
    view.load(cx);
    await settle();
  }
  assert.deepEqual(knowns, [null, probe, null]);
  view.dispose(cx, false);
}

// A commit made while the rollback key asks which repository the file is in: HEAD is read after
// that, so the line the commit holds stays.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  let held = null, go;
  const gitOf = (on) => {
    const git = repo.gitOf(on);
    return {
      read: async (cwd, args) => {
        const answer = await git.read(cwd, args);
        if (held && args.includes("--show-toplevel")) await held;
        return answer;
      },
    };
  };
  const view = await open(paneHost(repo, gitOf), "/repo/a.js", "a\nB\n");
  held = new Promise((resolve) => { go = resolve; });
  putCaret(view, 2);
  await rollback(view);
  repo.commits.c2 = { "a.js": "a\nB\n" };
  repo.head = "c2";
  go();
  await settle();
  await ring(0);
  assert.equal(view.content.editor.text, "a\nB\n");
  view.dispose(cx, false);
}

// A partial clone that lacks the file's blob: no marks, and they come at the next read of HEAD once
// some other git has fetched it.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = null;
  const view = await open(paneHost(repo), "/repo/a.js", "a\nB\n");
  view.showChanges(true, cx);
  assert.equal(marksOf(view), null);
  repo.commits.c1["a.js"] = "a\nb\n";
  await ring(POLL);
  await ring(0);
  assert.equal(marksOf(view)?.length, 1);
  view.dispose(cx, false);
}

// The file's folder becomes a repository of its own, the file still in the index of the repository
// around it or taken out of it: the rollback key puts nothing in from the commit of that
// repository, and the file is followed in the new one.
for (const indexed of [true, false]) {
  reset();
  const repo = fakeRepo();
  repo.commits.c1["sub/a.js"] = "a\nouter\n";
  repo.commits.c1["a.js"] = "a\ninner\n";
  const view = await open(paneHost(repo), "/repo/sub/a.js", "a\nB\n");
  assert.equal(marksOf(view)?.length, 1);
  repo.nested = "/repo/sub";
  if (!indexed) repo.flags["sub/a.js"] = "?";
  putCaret(view, 2);
  await rollback(view);
  await ring(0);
  assert.equal(view.content.editor.text, "a\nB\n", "nothing put in from the outer repository");
  assert.equal(marksOf(view)?.length, 1, "counted against the new repository's commit");
  putCaret(view, 2);
  await rollback(view);
  assert.equal(view.content.editor.text, "a\ninner\n", "the next press: the new repository's line");
  view.dispose(cx, false);
}

// HEAD moved, and the host refused the task that reads the file from it: the next read of HEAD
// tells again, though it names the same commit.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  let refuse = false;
  const gitOf = (on) => {
    const git = repo.gitOf(on);
    return { read: async (cwd, args) => { if (refuse && args.includes("HEAD^{commit}")) refusingTasks = true; return git.read(cwd, args); } };
  };
  const host = paneHost(repo, gitOf);
  const view = await open(host, "/repo/a.js", "a\nB\n");
  repo.commits.c2 = { "a.js": "a\nB\n" };
  repo.head = "c2";
  refuse = true;
  await host.heads.poke(null, cx);
  refuse = refusingTasks = false;
  assert.equal(marksOf(view)?.length, 1, "refused: still the marks of the commit before");
  await host.heads.poke(null, cx);
  await ring(0);
  assert.deepEqual(marksOf(view), [], "the next read of HEAD: counted against the new commit");
  view.dispose(cx, false);
}

// The file is read from disk changed while its first read from HEAD is under way, and the host
// refuses the task that would read HEAD's again: the read under way still brings the marks, and
// the next read of HEAD makes the refused one.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  let go;
  const gate = new Promise((resolve) => { go = resolve; });
  const gitOf = (on) => {
    const git = repo.gitOf(on);
    return { read: async (cwd, args) => { if (args.includes("ls-tree")) await gate; return git.read(cwd, args); } };
  };
  const host = paneHost(repo, gitOf);
  const view = await open(host, "/repo/a.js", "a\nB\n");
  view.draftState = "read";
  view.loadedFile = view.file;
  view.read = async () => {
    refusingTasks = true;
    return { content: { state: "code", text: "a\nC\n", language: "js", bytes: 4 }, probe: null, text: "a\nC\n" };
  };
  view.load(cx);
  await settle();
  refusingTasks = false;
  go();
  await settle();
  await ring(0);
  assert.equal(marksOf(view)?.length, 1, "the read under way: counted");
  const before = reads(repo, "cat-file");
  await host.heads.poke(null, cx);
  await ring(0);
  assert.equal(reads(repo, "cat-file"), before + 1, "the refused read made at the next read of HEAD");
  view.dispose(cx, false);
}

// `view` reads its file from `real`, a file on this disk, with the probe and the read it makes of
// any; look() is one read, as the folder watch's.
function onDisk(view, real) {
  const access = {
    machine: null, remote: false,
    run: async (command, args) => {
      const r = spawnSync(command, [...args.slice(0, -1), real], { encoding: "utf8" });
      return { code: r.status, stdout: r.stdout, stderr: r.stderr };
    },
    read: async () => (existsSync(real) ? readFileSync(real, "utf8") : null),
  };
  view.access = () => access;
  view.listed = async () => null;
  view.draftState = "read";
  view.loadedFile = view.file;
}
const look = async (view) => {
  view.load(cx);
  await settle();
  await ring(0);
};
// A file last written long enough ago for its size and time to be remembered.
const putOld = (path, text) => { writeFileSync(path, text); utimesSync(path, 1000, 1000); };

// The file on disk turns into a link to the same text, as a move and a link do, its size and time
// the same too: its marks go. The link turned back into a file with that text: they come back.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const dir = tempDir("workbench-change-wiring-"), real = join(dir, "a.js"), target = join(dir, "target.js");
  putOld(real, "a\nB\n");
  const view = await open(paneHost(repo), "/repo/a.js", "a\nB\n");
  onDisk(view, real);
  await look(view);
  assert.equal(marksOf(view)?.length, 1);
  const calls = repo.calls.length;
  await look(view);
  assert.equal(repo.calls.length, calls, "a file as it was: git is asked nothing");
  renameSync(real, target);
  symlinkSync(target, real);
  repo.links.add("a.js");
  await look(view);
  assert.equal(marksOf(view), null, "turned into a link: no marks");
  unlinkSync(real);
  renameSync(target, real);
  repo.links.delete("a.js");
  await look(view);
  assert.equal(marksOf(view)?.length, 1, "a file again: marks");
  view.dispose(cx, false);
}

// A file with unsaved edits deleted from disk: its marks go, git asked once however often the disk
// is read, and they come back with the file.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const real = join(tempDir("workbench-change-wiring-"), "a.js");
  putOld(real, "a\nb\n");
  const view = await open(paneHost(repo), "/repo/a.js", "a\nb\n");
  onDisk(view, real);
  await look(view);
  view.content.editor.text = "a\nB\n";
  view.edited(view.content.editor, cx);
  await ring(300);
  assert.equal(marksOf(view)?.length, 1);
  unlinkSync(real);
  repo.modes["a.js"] = "000000";
  await look(view);
  assert.equal(view.content.editor.text, "a\nB\n", "the edits stay");
  assert.equal(marksOf(view), null, "deleted: no marks");
  const calls = repo.calls.length;
  await look(view);
  assert.equal(repo.calls.length, calls, "still deleted: git is asked nothing");
  putOld(real, "a\nb\n");
  delete repo.modes["a.js"];
  await look(view);
  assert.equal(marksOf(view)?.length, 1, "back: marks");
  view.dispose(cx, false);
}

// The shown file gives way to a notice (deleted, or no longer readable): nothing draws marks, so
// HEAD is not read every 10 s for it.
for (const [what, spoil] of [["deleted", (path) => unlinkSync(path)], ["unreadable", (path) => chmodSync(path, 0o000)]]) {
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const real = join(tempDir("workbench-change-wiring-"), "a.js");
  putOld(real, "a\nB\n");
  const view = await open(paneHost(repo), "/repo/a.js", "a\nB\n");
  onDisk(view, real);
  await look(view);
  view.showChanges(true, cx);
  assert.equal(queued(POLL), 1, "shown: HEAD read every 10 s");
  spoil(real);
  await look(view);
  assert.ok(!view.content.editor, `${what}: a notice`);
  assert.equal(queued(POLL), 0, `${what}: HEAD is read for nobody`);
  view.dispose(cx, false);
}

// A checkbox pressed in the rendering changes the source's text with no change event: the source
// shown again is counted with it.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.md"] = "- [ ] a\n- [ ] b\n";
  const view = await open(paneHost(repo), "/repo/a.md", "- [ ] a\n- [ ] b\n", "markdown");
  view.showChanges(true, cx);
  view.toggleRaw(cx);
  await settle();
  assert.deepEqual(marksOf(view), []);
  view.toggleRaw(cx);
  view.toggleCheckbox(0, cx);
  await settle();
  assert.equal(view.content.editor.text, "- [x] a\n- [ ] b\n");
  view.toggleRaw(cx);
  await settle();
  assert.equal(marksOf(view)?.length, 1, "the pressed line is marked");
  view.dispose(cx, false);
}

// The rollback key with the keyboard in the find bar's field: an action goes from there out to the
// first element that names it. It puts nothing into the file, while the find keys still work there.
{
  reset();
  const repo = fakeRepo();
  repo.commits.c1["a.js"] = "a\nb\n";
  const view = await open(paneHost(repo), "/repo/a.js", "a\nB\n");
  press(view, "find");
  putCaret(view, 2);
  const pathTo = (node, holds) => {
    if (!node) return null;
    if (holds(node)) return [node];
    for (const kid of node.kids ?? []) {
      const path = pathTo(kid?.node, holds);
      if (path) return [...path, node];
    }
    return null;
  };
  const dispatch = async (name) => {
    const path = pathTo(view.render(cx).node, (node) => node.kind === "input" && node.state === view.find.input);
    assert.ok(path, "the find field is drawn");
    path.find((node) => node.actions[EDITOR_ACTIONS[name]]).actions[EDITOR_ACTIONS[name]](null, cx);
    await settle();
    await ring(0);
  };
  await dispatch("rollbackLines");
  assert.equal(view.content.editor.text, "a\nB\n", "from the find field: nothing put in");
  await dispatch("closeFind");
  assert.equal(view.find, null, "Esc from the find field closes the bar");
  putCaret(view, 2);
  await rollback(view);
  assert.equal(view.content.editor.text, "a\nb\n", "from the editor: rolled back");
  view.dispose(cx, false);
}

console.log("change-wiring: ok");
