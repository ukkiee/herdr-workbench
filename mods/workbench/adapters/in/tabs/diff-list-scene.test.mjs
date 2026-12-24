// bun diff-list-scene.test.mjs: the files each screen that lists them hands its Diff popup to go
// through (view-diff.js), in the order it draws them and with none left out for a folded folder,
// and its selection following the popup from file to file. The screens read real repositories,
// with Herdr's modules stood in (as diff-nav-scene.test.mjs does).
import "../../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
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
const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
let running = 0;
async function exec(cmd, args = [], { cwd } = {}) {
  running++;
  try {
    return await new Promise((resolve, reject) => {
      execFile(cmd, args, { cwd, env, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err && typeof err.code !== "number") return reject(err);
        resolve({ code: err ? err.code : 0, stdout, stderr });
      });
    });
  } finally { running--; }
}
let overlays = [], ran = [];
const shared = new Map();
const never = () => Object.assign(new Promise(() => {}), { cancel: () => {} });
const FAKES = {
  "gpui-kit": { View: class {} },
  herdr: {
    exec, window: () => ({ platform: "macos", visible: true, active: true }), settings: () => ({}), theme: () => ({}),
    panes: () => [], focused: () => null, spaces: () => [], layout: () => null, machines: () => [], watchFolder: never, readTextFile: async () => null,
    shared: (key) => shared.get(key) ?? null, setShared: (key, value) => { shared.set(key, value); },
    localStorage: { getItem: () => null, setItem: () => {} }, notify: () => {}, appHome: () => "/nowhere",
    openOverlay: (spec) => { overlays.push(spec); return "o"; }, closeOverlay: () => {}, run: (name, args) => { ran.push([name, args]); },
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


const { default: CommitView } = await import("../panels/view-commit.js");
const { default: Log } = await import("../panels/view-log.js");
const { default: LogDetails } = await import("../panels/log-details.js");
const { default: CompareFiles } = await import("./view-compare-files.js");
const { default: HistoryTab } = await import("./view-history-tab.js");
const { default: UpdateInfoTab } = await import("./view-update-info.js");
const { default: CompareBranches } = await import("./view-compare-branches.js");
const { DIFF_MOVED } = await import("../shared/ui.js");
const { fileProps } = await import("../logic/diff-nav.js");
const { readCommit } = await import("../../../core/app/git-show.js");
const { makeGit } = await import("../../out/git.js");
const { translator } = await import("../../../core/i18n/i18n.js");

const timers = [];
const cx = new Proxy({}, {
  get: (_t, k) => {
    if (k === "spawn") return (fn) => { fn(cx); return ANY; };
    if (k === "timer") return { every: () => ANY, after: (ms, fn) => { timers.push([ms, fn]); return ANY; } };
    return k === "then" ? undefined : ANY;
  },
});
const settle = async () => { for (let calm = 0; calm < 3;) { await new Promise((done) => setImmediate(done)); calm = running ? 0 : calm + 1; } };
async function start(Screen, props, id = "opener") {
  const screen = new Screen();
  Object.assign(screen, { t: translator("en"), lang: "en", bus: { id, wait: never }, locks: { holder: () => null, take: () => true, release: () => {} } });
  screen.init(props, cx);
  for (const [ms, fn] of timers.splice(0)) if (ms === 0) fn(cx);
  await settle();
  return screen;
}

// The popup's props a press opened, and its files as the popup goes through them.
const opened = (press) => { overlays = []; press(); assert.equal(overlays.length, 1, "one popup"); return overlays[0].props; };
const paths = (props) => props.files.list.map((f) => f.path);
const base = ({ files: _files, view: _view, anchor: _anchor, lang: _lang, ...own }) => own;
const nth = (props, i) => fileProps(base(props), { ...props.files, at: i });
// What the popup says once it is on file i (view-diff.js toFile).
const moved = (props, i, rest = {}) => {
  const file = nth(props, i);
  return { type: DIFF_MOVED, to: props.files.by, root: file.root, on: file.on, path: file.path, commit: file.commit ?? null, mark: props.files.list[i].mark ?? null, ...rest };
};

// ---- the repository: a merge stopped on a conflict, with changes, new files and folders

const REPO = realpathSync(tempDir("workbench-diff-list-"));
const git = (...args) => execFileSync("git", args, { cwd: REPO, env, encoding: "utf8" }).trim();
const put = (name, text) => { mkdirSync(dirname(join(REPO, name)), { recursive: true }); writeFileSync(join(REPO, name), text); };
git("init", "-q", "-b", "main");
git("config", "user.name", "Test"); git("config", "user.email", "test@example.com");
for (const name of ["src/deep/clash.txt", "src/a.txt", "src/lib/b.txt", "both.txt", "README.md", "old name.txt"]) put(name, name + "\n" + "same\n".repeat(8));
git("add", "."); git("commit", "-qm", "one");
const ONE = git("rev-parse", "HEAD");
git("checkout", "-qb", "topic"); put("src/deep/clash.txt", "topic\n"); git("commit", "-qam", "topic");
git("checkout", "-q", "main");
put("src/deep/clash.txt", "main\n"); put("src/lib/b.txt", "b two\n"); put("top.txt", "top\n"); git("mv", "old name.txt", "src/new name.txt");
git("add", "."); git("commit", "-qm", "two");
const TWO = git("rev-parse", "HEAD");
// A stash of a change and a file git didn't track.
put("src/a.txt", "stashed\n"); put("untracked.txt", "u\n"); git("stash", "-q", "-u");
const reader = { git: makeGit(exec, null, {}), root: REPO, on: null };

// ---- the tabs that show a commit's files

{
  const tabs = [
    [await start(HistoryTab, { root: REPO, rev: TWO }), (tab) => tab.pick(TWO, cx), (tab) => tab.files, "history"],
    [await start(UpdateInfoTab, { root: REPO, from: ONE, to: TWO }), (tab) => tab.pick(TWO, cx), (tab) => tab.rows, "update info"],
    [await start(CompareBranches, { root: REPO, a: "refs/heads/main", b: "refs/heads/topic" }), (tab) => tab.pick("a", TWO, cx), (tab) => tab.files, "branch compare"],
  ];
  const order = ["src/deep/clash.txt", "src/lib/b.txt", "src/new name.txt", "top.txt"];
  for (const [tab, pick, rowsOf, what] of tabs) {
    pick(tab); await settle();
    const rows = rowsOf(tab), row = (path) => rows.find((m) => m.path === path && !m.folder);
    const props = opened(() => tab.openFile(row("src/lib/b.txt")));
    assert.deepEqual(paths(props), order, what);
    assert.deepEqual([props.files.at, props.files.total, props.files.by], [1, 4, "opener"], what);
    assert.deepEqual(nth(props, 2), { root: REPO, on: null, path: "src/new name.txt", commit: TWO, status: "renamed", oldPath: "old name.txt" }, what);
    assert.deepEqual(nth(props, 3), { root: REPO, on: null, path: "top.txt", commit: TWO, status: "added", oldPath: null }, what);
    // The selection goes along, brought into view.
    tab.fileList.fit = 2;
    tab.event(moved(props, 3), cx);
    assert.equal(tab.cursor, row("top.txt").key, what);
    assert.ok(tab.fileList.top > 0 && rows.indexOf(row("top.txt")) < tab.fileList.top + 2, what + ": in view");
    // Not for another copy, another repository, another machine or another commit.
    for (const rest of [{ to: "other" }, { root: "/elsewhere" }, { on: "far" }, { commit: ONE }]) {
      tab.event(moved(props, 0, rest), cx);
      assert.equal(tab.cursor, row("top.txt").key, what + ": " + JSON.stringify(rest));
    }
  }
}

// ---- the compare files tab

for (const [mode, props, order] of [
  ["versions", { from: ONE, to: TWO }, ["src/deep/clash.txt", "src/lib/b.txt", "src/new name.txt", "top.txt"]],
  ["working", { ref: "refs/heads/topic", refName: "topic", current: "main" }, ["src/deep/clash.txt", "src/lib/b.txt", "src/new name.txt", "old name.txt", "top.txt"]],
]) {
  const tab = await start(CompareFiles, { mode, root: REPO, ...props });
  const row = (path) => tab.rows.find((m) => m.path === path && !m.folder);
  const top = row("top.txt");
  // A folded folder's files are in the list; the row they are under stays folded.
  tab.setFold(tab.rows.find((m) => m.folder), true, cx);
  assert.equal(row("src/lib/b.txt"), undefined);
  const popup = opened(() => tab.showDiff(top));
  assert.equal(popup.view, "compare-diff");
  assert.deepEqual(paths(popup), order, mode);
  assert.equal(popup.files.at, order.length - 1);
  assert.equal(nth(popup, 2).oldPath, mode === "versions" ? "old name.txt" : null);
  tab.cursor = top.key;
  tab.event(moved(popup, 1), cx);
  assert.equal(tab.cursor, top.key, "folded: the selection stays");
  assert.equal(row("src/lib/b.txt"), undefined, "and so does the folder");
  tab.setFold(tab.rows.find((m) => m.folder), false, cx);
  tab.event(moved(popup, 1), cx);
  assert.equal(tab.cursor, "src/lib/b.txt");
  tab.event(moved(popup, 0, { root: "/elsewhere" }), cx);
  assert.equal(tab.cursor, "src/lib/b.txt");
}

// ---- Commit details

{
  const host = { repo: reader, t: translator("en"), lang: "en", bus: { id: "opener" }, selected: null };
  const details = new LogDetails();
  details.init(host, cx);
  details.info = await readCommit(reader.git, REPO, TWO);
  for (const grouped of [true, false]) {
    details.options = { ...details.options, groupByDirectory: grouped }; details.collapsed = new Set(); details.build();
    const row = (path) => details.rows.find((m) => m.path === path && !m.folder);
    const top = row("top.txt");
    if (grouped) details.setFold(details.rows.find((m) => m.folder), true, cx);
    const props = opened(() => details.showDiff(top));
    assert.deepEqual(paths(props), grouped ? ["src/deep/clash.txt", "src/lib/b.txt", "src/new name.txt", "top.txt"] : ["src/lib/b.txt", "src/deep/clash.txt", "src/new name.txt", "top.txt"]);
    assert.equal(nth(props, 2).oldPath, "old name.txt");
    // The Log panel hears it and hands it on.
    details.cursor = top.key;
    const log = { repo: reader, bus: host.bus, details, drawsWidget: () => false };
    Log.prototype.event.call(log, moved(props, 1), cx);
    assert.equal(details.cursor, grouped ? top.key : "src/deep/clash.txt", "folded, it stays");
    Log.prototype.event.call(log, moved(props, 2, { commit: ONE }), cx);
    Log.prototype.event.call({ ...log, repo: { root: "/elsewhere", on: null } }, moved(props, 2), cx);
    assert.equal(details.cursor, grouped ? top.key : "src/deep/clash.txt", "another commit, another repository");
  }
  // Several commits picked: each file is its own newest commit's.
  details.info = { ok: true, many: true, files: [
    { path: "a.txt", status: "modified", from: null, commit: ONE, own: { status: "added", from: null } },
    { path: "b.txt", status: "renamed", from: "far.txt", commit: TWO, own: { status: "renamed", from: "near.txt" } },
  ] };
  details.build();
  const props = opened(() => details.showDiff(details.rows[0]));
  assert.deepEqual([nth(props, 0), nth(props, 1)].map((f) => [f.path, f.commit, f.status, f.oldPath]), [["a.txt", ONE, "added", null], ["b.txt", TWO, "renamed", "near.txt"]]);
  details.followDiff(moved(props, 1));
  assert.equal(details.cursor, "b.txt");
}

// ---- the Commit panel

{
  spawnSync("git", ["merge", "topic"], { cwd: REPO, env });
  put("src/a.txt", "changed\n"); put("README.md", "changed\n"); git("rm", "-q", "--cached", "both.txt");
  put("new/one.txt", "1\n"); put("zed.txt", "z\n");
  const panel = await start(CommitView, { folder: REPO });
  const row = (id) => panel.rows.find((r) => r.id === id);
  assert.ok(row("conflicts:src/deep/clash.txt") && row("changes:both.txt"), JSON.stringify(panel.rows.map((r) => r.id)));
  assert.equal(panel.closed.unversioned, true, "Unversioned Files starts folded");
  const marks = (props) => props.files.list.map((f) => f.mark + ":" + f.path);
  const flat = ["conflicts:src/deep/clash.txt", "changes:src/a.txt", "changes:both.txt", "changes:README.md", "unversioned:both.txt", "unversioned:new/one.txt", "unversioned:zed.txt"];
  const tree = ["conflicts:src/deep/clash.txt", "changes:src/a.txt", "changes:both.txt", "changes:README.md", "unversioned:new/one.txt", "unversioned:both.txt", "unversioned:zed.txt"];

  // One list of the three groups, a folded one too, flat and by directory.
  let props = opened(() => panel.showDiff(row("changes:both.txt")));
  assert.deepEqual(marks(props), flat);
  assert.deepEqual([props.files.at, props.files.total], [2, 7]);
  assert.deepEqual(nth(props, 0), { root: REPO, on: null, path: "src/deep/clash.txt", commit: null, status: "conflict", oldPath: null });
  assert.equal(nth(props, 5).status, "unversioned");
  panel.setGrouped(true);
  panel.toggleOpen(row("changes:src/")); panel.rebuild();
  assert.equal(row("changes:src/a.txt"), undefined);
  props = opened(() => panel.showDiff(row("changes:README.md")));
  assert.deepEqual(marks(props), tree);

  // The selection goes along, and nothing else does: not the checks, not the folds.
  panel.select(panel.rows.indexOf(row("changes:README.md")));
  const picked = [...panel.picked], ids = panel.rows.map((r) => r.id);
  const goes = (i, rest) => { panel.event(moved(props, i, rest), cx); return panel.selected; };
  assert.equal(goes(0), "conflicts:src/deep/clash.txt");
  assert.equal(goes(1), "conflicts:src/deep/clash.txt", "in a folded folder");
  assert.equal(goes(5), "conflicts:src/deep/clash.txt", "in a folded group");
  assert.equal(goes(2), "changes:both.txt");
  panel.closed.unversioned = false; panel.rebuild();
  assert.equal(goes(5), "unversioned:both.txt", "the same path in the other group is another row");
  assert.equal(goes(3, { root: "/elsewhere" }), "unversioned:both.txt", "another repository");
  assert.equal(goes(3, { to: "other" }), "unversioned:both.txt", "another copy's popup");
  panel.closed.unversioned = true; panel.rebuild();
  assert.deepEqual([...panel.picked], picked);
  assert.deepEqual(panel.rows.map((r) => r.id), ids);

  // The Last commit group alone, and only what is in it.
  panel.form.amending = () => true;
  panel.last = { hash: TWO, subject: "two", files: (await readCommit(reader.git, REPO, TWO)).files };
  panel.rebuild();
  props = opened(() => panel.showDiff(row("last:top.txt")));
  assert.deepEqual(marks(props), ["last:src/deep/clash.txt", "last:src/lib/b.txt", "last:src/new name.txt", "last:top.txt"]);
  assert.deepEqual(nth(props, 2), { root: REPO, on: null, path: "src/new name.txt", commit: TWO, status: "renamed", oldPath: "old name.txt" });
  assert.equal(goes(0), "last:src/deep/clash.txt", "not the conflict of the same path");
  panel.last = { ...panel.last, hash: ONE };
  assert.equal(goes(3), "last:src/deep/clash.txt", "the last commit is another now");
  props = opened(() => panel.showDiff(row("changes:README.md")));
  assert.ok(!marks(props).some((mark) => mark.startsWith("last:")), "the changes' list has none of the last commit's");

  // The Stash tab: the chosen stash's files, each compared as its own commit has it.
  const stash = panel.stashTab;
  stash.repo = panel.repo; stash.refresh(cx, true); await settle();
  stash.selected = null; stash.choose(git("rev-parse", "stash@{0}"), cx); await settle();
  stash.grouped = true; stash.rebuild();
  stash.fold(stash.rows.find((m) => m.folder)); stash.rebuild();
  props = opened(() => stash.showDiff());
  assert.deepEqual(paths(props), ["src/a.txt", "untracked.txt"]);
  assert.equal(props.files.at, 0, "with no file selected, the stash's first");
  assert.notEqual(nth(props, 1).commit, nth(props, 0).commit);
  const was = panel.selected;
  panel.event(moved(props, 0), cx);
  assert.equal(stash.fileAt, -1, "in a folded folder");
  panel.event(moved(props, 1), cx);
  assert.equal(stash.rows[stash.fileAt].path, "untracked.txt");
  assert.equal(panel.selected, was, "the Commit tab's own selection stays");
  ran = [];
  stash.showDiff(undefined, { tab: true });
  assert.ok(!("files" in ran.find(([name]) => name === "tab.new")[1].props));
}

console.log("ok");
