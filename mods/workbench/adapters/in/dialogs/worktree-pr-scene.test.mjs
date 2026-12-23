// bun worktree-pr-scene.test.mjs: the New Worktree dialog opened for a pull request
// (view-worktree.js openPrWorktree). The dialog asks its opener for the fetch and the worktree
// over a stand-in bus, and the opener serves both with serve-actions.js on a real repository whose
// remote has a github.com address that git's ssh finds in a local bare one (git runs; Herdr's modules
// are stood in). What the dialog draws,
// what it may send and what git holds afterwards are checked.
import "../../../../../tools/test-env.mjs";
import { tempDir } from "../../../../../tools/temp-dir.mjs";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (typeof Bun === "undefined") {
  console.log("skip: the stand-ins for Herdr's modules need bun");
  process.exit(0);
}

const here = dirname(fileURLToPath(import.meta.url));
const MOD = join(here, "../../..");
const base = realpathSync(tempDir("git-tools-worktree-pr-"));

// github.com over ssh, as git runs it: `<this> git@github.com "git-upload-pack 'octo-org/name.git'"` runs
// on the bare repository of that path here, so nothing leaves this computer.
const HOSTED = join(base, "hosted"), SSH = join(base, "ssh.sh");
mkdirSync(HOSTED);
writeFileSync(SSH, `#!/bin/sh\ncd '${HOSTED}' && eval "git \${2#git-}"\n`);
chmodSync(SSH, 0o755);
const env = { ...process.env, LC_ALL: "C", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_ASKPASS: "", SSH_ASKPASS: "", GIT_SSH_COMMAND: SSH, GIT_SSH_VARIANT: "simple" };
const exec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd, env }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const git = (cwd, ...args) => execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
const ask = (cwd, ...args) => { try { return execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } };

const ANY = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? (hint) => (hint === "number" ? 0 : "") : k === "then" ? undefined : k === Symbol.iterator ? function* () {} : ANY),
  apply: () => ANY,
  construct: () => ANY,
});
// Each element keeps its id, its press handlers, the strings and the elements put in it.
const nodes = new WeakMap();
function element() {
  const node = { id: null, texts: [], kids: [], press: null, click: null, key: null };
  const put = (c) => { if (typeof c === "string") node.texts.push(c); else if (nodes.has(c)) node.kids.push(nodes.get(c)); };
  const self = new Proxy({}, {
    get(_t, k) {
      if (k === "then" || typeof k === "symbol") return undefined;
      if (k === "when") return (on, fn) => (on ? fn(self) : self);
      if (k === "map") return (fn) => fn(self);
      if (k === "id") return (id) => { node.id = id; return self; };
      if (k === "on_mouse_down") return (_b, fn) => { node.press = fn; return self; };
      if (k === "on_click") return (fn) => { node.click = fn; return self; };
      if (k === "on_key_down") return (fn) => { node.key = fn; return self; };
      if (k === "child") return (c) => { put(c); return self; };
      if (k === "children") return (list) => { for (const c of list ?? []) put(c); return self; };
      return () => self;
    },
  });
  nodes.set(self, node);
  return self;
}
// An input box keeps its value; type() is a person's edit, which the box tells its handlers of.
const boxes = [];
const InputState = {
  new: ({ value = "" } = {}) => {
    let now = value;
    const on = {};
    const box = { value: () => now, set_value: (v) => { now = v; }, on: (name, fn) => { on[name] = fn; }, focus() {}, type: (v) => { now = v; on.change?.({}, cx); } };
    boxes.push(box);
    return box;
  },
};
const opened = [], closed = [], ran = [];
const FAKES = {
  "gpui-kit": { div: element, svg: element, image: element, list: element, View: class {} },
  "gpui-base": { h_flex: element, v_flex: element, InputState },
  herdr: {
    exec, theme: () => new Proxy({}, { get: () => "#808080" }), settings: () => ({}), shared: () => null, setShared: () => {},
    spaces: () => [], panes: () => [], focused: () => null, layout: () => null, notify: () => {}, window: () => ({ platform: "windows" }),
    openOverlay: (o) => { opened.push(o); return ANY; }, closeOverlay: (o) => { closed.push(o); }, run: (name, args) => { ran.push([name, args]); },
    appHome: () => join(base, "app"), home: () => join(base, "home"), readTextFile: async () => null,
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

const { default: NewWorktree, openPrWorktree } = await import("./view-worktree.js");
const { serveAction } = await import("../shared/serve-actions.js");
const { letGo } = await import("../logic/let-go.js");
const { translator } = await import("../../../core/i18n/i18n.js");

// full: Herdr refuses any further task. drawn: how many redraws were asked for.
let tasks = [], full = false, drawn = 0;
const spawn = (fn) => { if (full) throw new Error("outstanding host task limit reached"); tasks.push(fn(cx)); return ANY; };
const cx = new Proxy({}, { get: (_t, k) => (k === "spawn" ? spawn : k === "notify" ? () => { drawn++; } : k === "then" ? undefined : ANY) });
async function settle() { while (tasks.length) { const now = tasks; tasks = []; await Promise.all(now); } }

// The opener: a panel on the repository with its lock, and the bus between it and the dialog.
// hold: requests wait in pending until serve() instead of running as they are asked. answers:
// what to answer an action with instead of running it.
function opener(root, { hold = false, answers = {} } = {}) {
  const asked = [], pending = [], waiting = new Map();
  let held = null;
  const locks = { holder: () => held, take: (_repo, label, work) => { if (held) return { ok: false }; held = { label, work }; return { ok: true }; }, release: () => { held = null; } };
  const t = translator("en");
  const bus = {
    id: "panel-1",
    request(_owner, action, args) {
      const key = "k" + asked.length;
      asked.push({ action, args });
      const reply = new Promise((resolve) => { waiting.set(key, resolve); });
      const e = { type: "request", key, action, args };
      if (answers[action]) bus.answer(key, answers[action]);
      else if (hold) pending.push(e);
      else assert.equal(serveAction(panel, e, cx), true, action + " is served");
      return { key, reply };
    },
    answer: (key, value) => { waiting.get(key)?.(value); waiting.delete(key); },
    acked: () => true, drop() {}, post() {},
  };
  const panel = {
    repo: { root, on: null }, busy: null, strip: null, t, lang: "en", locks, bus,
    setBusy(work) { if (!work) { this.busy = null; held = null; return true; } if (held) return false; this.busy = work; held = { label: "", work }; return true; },
    writeFailed(said) { this.strip = said; },
  };
  return { panel, asked, bus, locks, serve: () => { for (const e of pending.splice(0)) assert.equal(serveAction(panel, e, cx), true); } };
}
// Opens the dialog as the pull request's menu does and starts its screen with the overlay's props.
function open(on, pr, root) {
  opened.length = 0;
  openPrWorktree(on.panel, { root, on: null }, pr);
  assert.equal(opened.length, 1, "the dialog opens at once");
  const view = new NewWorktree();
  view.t = translator("en"); view.lang = "en"; view.locks = on.locks;
  view.stopped = false;
  view.bus = { ...on.bus, stopped: () => view.stopped };
  view.init({ ...JSON.parse(JSON.stringify(opened[0].props)), overlay: "dialog" }, cx);
  return view;
}
const shut = (view) => { view.stopped = true; view.close?.(cx); letGo(view); };
const walk = (node, visit) => { visit(node); node.kids.forEach((k) => walk(k, visit)); };
const treeOf = (view) => nodes.get(view.render());
const textOf = (view) => { const out = []; walk(treeOf(view), (n) => out.push(...n.texts)); return out.join("\n"); };
const find = (view, id) => { let at = null; walk(treeOf(view), (n) => { if (n.id === id) at = n; }); return at; };
const click = (view, id) => find(view, id)?.click?.({ position: { x: 0, y: 0 } }, cx);
const EVENT = { position: { x: 0, y: 0 } }, CX = new Proxy({}, { get: (_t, k) => (k === "stop_propagation" ? () => {} : cx[k]) });

// A repository on main, and a bare origin, octo-org/<name> on github.com, that also has topic, two
// commits ahead of main, which the repository hasn't fetched. pr: that topic's pull request.
const setup = (name) => {
  const remote = join(HOSTED, "octo-org", name + ".git"), seed = join(base, name + "-seed"), root = join(base, name);
  mkdirSync(seed);
  git(seed, "init", "-q", "-b", "main");
  const commit = (dir, text) => { writeFileSync(join(dir, "a"), text); git(dir, "add", "a"); git(dir, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", text); };
  commit(seed, "one");
  git(base, "clone", "-q", "--bare", seed, remote);
  git(base, "clone", "-q", `git@github.com:octo-org/${name}.git`, root);
  git(seed, "checkout", "-q", "-b", "topic");
  commit(seed, "two"); commit(seed, "three");
  git(seed, "push", "-q", remote, "topic");
  return { root, remote, seed, commit, pr: { branch: "topic", remote: "origin", headRepo: `octo-org/${name}` } };
};
const suggested = (name) => join(base, "home/.herdr/worktrees", name, "topic");
const TRACKS = "The new branch tracks 'origin/topic', the pull request's branch.";

// No local branch of that name: the dialog says it fetches, with Create off, then has New branch
// on with the PR's branch, says what it will track, and makes the worktree on a branch that
// tracks the PR's. GitHub's names ignore case.
{
  const { root, pr } = setup("fresh");
  const on = opener(root, { hold: true });
  const view = open(on, { ...pr, headRepo: "Octo-Org/Fresh" }, root);
  assert.match(textOf(view), /Fetching 'origin\/topic'…/);
  view.pathInput.type(join(base, "too-early"));
  click(view, "worktree-ok"); view.ok(cx);
  assert.deepEqual(on.asked.map((a) => a.action), ["worktree-fetch"], "Create waits for the branch");
  view.pathInput.type("");
  on.serve();
  await settle();
  assert.doesNotMatch(textOf(view), /Fetching/);
  assert.match(textOf(view), /origin\/topic/);
  assert.deepEqual([view.makeBranch, view.branchInput.value(), view.pathInput.value()], [true, "topic", suggested("fresh")]);
  assert.ok(textOf(view).includes(TRACKS));

  // Another name, or New branch off, follows the usual rules: the line goes with the upstream.
  view.branchInput.type("mine");
  assert.ok(!textOf(view).includes(TRACKS));
  assert.equal(view.upstream(), null);
  view.branchInput.type("topic");
  assert.ok(textOf(view).includes(TRACKS));
  click(view, "worktree-new-branch");
  assert.equal(view.makeBranch, false);
  assert.ok(!textOf(view).includes(TRACKS));
  assert.equal(view.upstream(), null);
  click(view, "worktree-new-branch");

  click(view, "worktree-ok");
  on.serve();
  await settle();
  assert.deepEqual(closed.splice(0), ["dialog"]);
  assert.deepEqual(ran.splice(0), [["space.new", { folder: suggested("fresh"), machine: "" }]]);
  assert.equal(git(suggested("fresh"), "symbolic-ref", "--short", "HEAD"), "topic");
  assert.equal(git(root, "rev-parse", "--abbrev-ref", "topic@{upstream}"), "origin/topic");
}

// The same with the name changed: a branch of that name, tracking nothing.
{
  const { root, pr } = setup("renamed");
  const on = opener(root);
  const view = open(on, pr, root);
  await settle();
  view.branchInput.type("mine");
  view.pathInput.type(join(base, "renamed-wt"));
  click(view, "worktree-ok");
  await settle();
  assert.equal(git(join(base, "renamed-wt"), "symbolic-ref", "--short", "HEAD"), "mine");
  assert.equal(ask(root, "rev-parse", "--abbrev-ref", "mine@{upstream}"), null);
  closed.length = 0; ran.length = 0;
}

// The branch can't be had: gone from the remote, a remote out of reach, or fetched and still not
// among the branches. The reason stays while the person edits, no other branch takes its place
// and nothing can be sent.
{
  const { root, pr: topic } = setup("missing");
  git(root, "remote", "add", "dead", "ssh://git@github.com/octo-org/missing.git");
  for (const [pr, answers, said] of [
    [{ ...topic, branch: "deleted" }, {}, /The remote 'origin' has no branch 'deleted'\./],
    [{ ...topic, remote: "dead" }, {}, /'\/octo-org\/missing\.git' does not appear to be a git repository/],
    [topic, { "worktree-fetch": { ok: true, err: "" } }, /'origin\/topic' isn't among the repository's branches/],
  ]) {
    const on = opener(root, { answers });
    const view = open(on, pr, root);
    await settle();
    view.pathInput.type(join(base, "never"));
    view.branchInput.type("main");
    assert.match(textOf(view), said);
    assert.equal(view.source, null);
    click(view, "worktree-ok"); view.ok(cx);
    await settle();
    assert.deepEqual(on.asked.map((a) => a.action), ["worktree-fetch"]);
  }
  assert.equal(existsSync(join(base, "never")), false);
  assert.equal(git(root, "worktree", "list", "--porcelain").match(/^worktree /gm).length, 1);
}

// A local branch of that name: that one is the source, left where it is, with how far it is from
// the PR's, and the warning when another worktree has it.
{
  const { root, commit, pr } = setup("own");
  git(root, "fetch", "-q", "origin", "topic");
  const elsewhere = join(base, "own-elsewhere");
  git(root, "worktree", "add", "-q", "-b", "topic", elsewhere, "FETCH_HEAD~1");
  commit(elsewhere, "mine");
  const tip = git(root, "rev-parse", "topic");
  const on = opener(root);
  const view = open(on, pr, root);
  await settle();
  assert.deepEqual([view.source.name, view.source.scope, view.makeBranch, view.pathInput.value()], ["topic", "local", false, suggested("own")]);
  assert.match(textOf(view), /Your 'topic' is 1 ahead of and 1 behind 'origin\/topic'\. It stays where it is\./);
  assert.match(textOf(view), /already checked out in another worktree/);
  assert.ok(!textOf(view).includes(TRACKS));
  find(view, "worktree-source").press(EVENT, CX);
  await settle();
  assert.deepEqual([Boolean(view.listOpen), view.source.name, opened.length], [false, "topic", 1], "Source branch can't be changed");
  assert.equal(git(root, "rev-parse", "topic"), tip);

  // Free again and at the PR's commit: no line, and the worktree is on that branch.
  git(root, "worktree", "remove", "--force", elsewhere);
  git(root, "branch", "-q", "-f", "topic", "refs/remotes/origin/topic");
  const same = open(on, pr, root);
  await settle();
  assert.doesNotMatch(textOf(same), /ahead|behind|another worktree/);
  click(same, "worktree-ok");
  await settle();
  assert.equal(git(suggested("own"), "symbolic-ref", "--short", "HEAD"), "topic");
  closed.length = 0; ran.length = 0;
}

// The remote's address became another repository's since the popup read it, one with a branch of the
// same name: nothing is fetched, nothing can be sent, and the person is told.
{
  const { root, pr } = setup("readdressed");
  setup("another");
  const on = opener(root, { hold: true });
  const view = open(on, pr, root);
  git(root, "remote", "set-url", "origin", "git@github.com:octo-org/another.git");
  on.serve();
  await settle();
  assert.match(textOf(view), /The remote 'origin' is no longer octo-org\/readdressed, so nothing was fetched\./);
  assert.equal(ask(root, "rev-parse", "--verify", "refs/remotes/origin/topic"), null);
  view.pathInput.type(join(base, "never"));
  click(view, "worktree-ok"); view.ok(cx);
  assert.deepEqual([view.source, on.asked.length, on.locks.holder()], [null, 1, null]);
}

// A local branch of that name that tracks another repository's branch: the dialog says what it tracks
// and that it isn't the pull request's, while it is the one to be opened. It is still made.
{
  const { root, pr } = setup("astray");
  git(root, "branch", "-q", "topic");
  git(root, "remote", "add", "fork", "https://github.com/mona/astray.git");
  git(root, "config", "branch.topic.merge", "refs/heads/topic");
  const on = opener(root), astray = (view) => textOf(view).split("\n").filter((line) => line.startsWith("⚠"));
  git(root, "config", "branch.topic.remote", "origin");
  const own = open(on, pr, root);
  await settle();
  assert.deepEqual(astray(own), []);

  git(root, "config", "branch.topic.remote", "https://mona:s3cret@github.com/mona/astray.git");
  const hidden = open(on, pr, root);
  await settle();
  assert.equal(astray(hidden).length, 1);
  assert.doesNotMatch(textOf(hidden), /s3cret/);

  git(root, "config", "branch.topic.remote", "fork");
  const view = open(on, pr, root);
  await settle();
  assert.deepEqual(astray(view), ["⚠ Your 'topic' tracks 'fork/topic', which isn't the pull request's branch."]);
  click(view, "worktree-new-branch");
  assert.deepEqual(astray(view), [], "a new branch only starts there");
  click(view, "worktree-new-branch");
  click(view, "worktree-ok");
  await settle();
  assert.equal(git(suggested("astray"), "symbolic-ref", "--short", "HEAD"), "topic");
  assert.equal(git(root, "config", "branch.topic.remote"), "fork");
  closed.length = 0; ran.length = 0;
}

// Herdr refuses the task that reads the fetched branch: the dialog stops saying it fetches, says why
// instead, and is drawn again. The refusal is still reported.
{
  const { root, pr } = setup("refused");
  const on = opener(root, { hold: true });
  const view = open(on, pr, root);
  on.serve();
  full = true;
  const before = drawn, ends = await Promise.allSettled(tasks.splice(0));
  full = false;
  assert.deepEqual(ends.filter((one) => one.status === "rejected").map((one) => one.reason.message), ["outstanding host task limit reached"]);
  assert.ok(drawn > before);
  assert.doesNotMatch(textOf(view), /Fetching/);
  assert.match(textOf(view), /Herdr is running too many commands at once/);
  assert.deepEqual([view.fetching, view.source, on.locks.holder()], [false, null, null]);
}

// Esc while it fetches closes the dialog; the fetch ends, nothing opens, and the answer that
// comes to the closed dialog does no harm. Nor does one it was reading the branches for.
{
  const { root, remote, pr } = setup("escaped");
  const on = opener(root, { hold: true });
  const view = open(on, pr, root);
  treeOf(view).key({ key: "escape" }, CX);
  assert.deepEqual(closed.splice(0), ["dialog"]);
  shut(view);
  on.serve();
  await settle();
  assert.equal(git(root, "rev-parse", "refs/remotes/origin/topic"), git(remote, "rev-parse", "topic"));
  assert.deepEqual([opened.length, ran.length, view.source], [1, 0, null]);
  textOf(view);

  const late = open(opener(root, { answers: { "worktree-fetch": { ok: true, err: "" } } }), pr, root);
  await Promise.resolve(); await Promise.resolve();
  shut(late);
  await settle();
  assert.equal(late.source, null);
  textOf(late);
}

// Another write on the repository, or a name missing: no dialog.
{
  const { root, pr } = setup("busy");
  const on = opener(root);
  opened.length = 0;
  for (const part of ["branch", "remote", "headRepo"]) openPrWorktree(on.panel, { root, on: null }, { ...pr, [part]: null });
  openPrWorktree(on.panel, null, pr);
  on.locks.take({ root }, "Committing…", { key: "commit.committing" });
  openPrWorktree(on.panel, { root, on: null }, pr);
  assert.equal(opened.length, 0);
}

console.log("ok");
