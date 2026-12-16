// bun git-worktree-remove.test.mjs: removing the worktree that holds a branch, then deleting
// the branch, against throwaway repositories (no app needed). Each check reads the repository
// again with git itself and the disk.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, realpathSync } from "node:fs";
import assert from "node:assert/strict";
import { makeGit } from "../../adapters/out/git.js";
import { translator } from "../i18n/i18n.js";
import { deleteBranch } from "./git-branch.js";
import { worktreeRemovable, removeWorktreeAndDelete, spacesInside } from "./git-worktree-remove.js";

process.env.LC_ALL = "C";
const tmp = realpathSync(tempDir("git-tools-wt-remove-"));
const exec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const git = makeGit(exec, null);
const raw = (cwd, args) => execFileSync("git", args, {
  cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, GIT_AUTHOR_NAME: "Ann Lee", GIT_AUTHOR_EMAIL: "ann@example.com", GIT_COMMITTER_NAME: "Ann Lee", GIT_COMMITTER_EMAIL: "ann@example.com", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
}).trim();
const ask = (cwd, args) => { try { return raw(cwd, args); } catch { return null; } };
const commit = (cwd, file, text) => {
  writeFileSync(`${cwd}/${file}`, `${text}\n`);
  raw(cwd, ["add", "-A"]);
  raw(cwd, ["commit", "-q", "-m", text]);
};
const exists = (cwd, ref) => ask(cwd, ["rev-parse", "--verify", "--quiet", ref]) !== null;
// The worktree paths git has registered, from the porcelain list.
const registered = (cwd) => raw(cwd, ["worktree", "list", "--porcelain"]).split("\n").filter((l) => l.startsWith("worktree ")).map((l) => l.slice(9));
const en = translator("en"), ko = translator("ko");
// Every msg is worded in both languages, the English one being err.
const worded = (r, key) => {
  assert.equal(r.msg?.key, key);
  assert.equal(en(r.msg.key, r.msg.args), r.err);
  assert.notEqual(ko(r.msg.key, r.msg.args), r.msg.key);
};

// A repository on main with one commit, and branch `w` checked out in a worktree beside it.
let count = 0;
const placed = (name) => {
  const dir = `${tmp}/${name}-${++count}`;
  mkdirSync(dir);
  raw(dir, ["init", "-q", "-b", "main"]);
  commit(dir, "a.txt", "one");
  const wt = `${dir}-wt`;
  raw(dir, ["worktree", "add", "-q", "-b", "w", wt, "main"]);
  return { dir, wt };
};

// The refusal deleteBranch gives says where the branch is checked out, for the question.
{
  const { dir, wt } = placed("refusal");
  const r = await deleteBranch(git, dir, "w");
  assert.equal(r.ok, false);
  assert.equal(r.worktree, wt);
}

// A clean worktree goes, then the branch, recorded as any Delete is.
{
  const { dir, wt } = placed("clean");
  assert.deepEqual(await worktreeRemovable(git, dir, { name: "w", path: wt, using: [] }), { ok: true });
  const r = await removeWorktreeAndDelete(git, dir, { name: "w", path: wt, using: [] });
  assert.equal(r.ok, true, r.err);
  assert.equal(existsSync(wt), false);
  assert.deepEqual(registered(dir), [dir]);
  assert.equal(exists(dir, "refs/heads/w"), false);
  assert.equal(r.deleted.name, "w");
  assert.match(raw(dir, ["reflog", "show", "--format=%gs", "refs/git-tools/deleted-branches"]), /deleted w/);
}

// Changed or untracked files: nothing is removed and nothing deleted until asked with force,
// and then the worktree and its files go.
for (const kind of ["changed", "untracked"]) {
  const { dir, wt } = placed(kind);
  if (kind === "changed") writeFileSync(`${wt}/a.txt`, "two\n");
  else writeFileSync(`${wt}/new.txt`, "new\n");
  const r = await removeWorktreeAndDelete(git, dir, { name: "w", path: wt, using: [] });
  assert.equal(r.ok, false);
  assert.equal(r.code, 128);
  worded(r, "branches.worktreeDirty");
  assert.equal(r.changed, undefined);
  assert.equal(existsSync(`${wt}/${kind === "changed" ? "a.txt" : "new.txt"}`), true);
  assert.deepEqual(registered(dir), [dir, wt]);
  assert.equal(exists(dir, "refs/heads/w"), true);
  const forced = await removeWorktreeAndDelete(git, dir, { name: "w", path: wt, force: true, using: [] });
  assert.equal(forced.ok, true, forced.err);
  assert.equal(existsSync(wt), false);
  assert.equal(exists(dir, "refs/heads/w"), false);
}

// A worktree whose folder is gone already: its record goes and the branch is deleted.
{
  const { dir, wt } = placed("gone");
  rmSync(wt, { recursive: true, force: true });
  const r = await removeWorktreeAndDelete(git, dir, { name: "w", path: wt, using: [] });
  assert.equal(r.ok, true, r.err);
  assert.deepEqual(registered(dir), [dir]);
  assert.equal(exists(dir, "refs/heads/w"), false);
}

// A locked worktree is refused, with force too: git's own override (-f -f) is never used.
{
  const { dir, wt } = placed("locked");
  raw(dir, ["worktree", "lock", "--reason", "on a stick", wt]);
  for (const force of [false, true]) {
    const r = await removeWorktreeAndDelete(git, dir, { name: "w", path: wt, force, using: [] });
    assert.equal(r.ok, false);
    worded(r, "branches.worktreeLocked");
    assert.deepEqual(r.msg.args, { name: "w", path: wt });
  }
  worded(await worktreeRemovable(git, dir, { name: "w", path: wt, using: [] }), "branches.worktreeLocked");
  assert.deepEqual(registered(dir), [dir, wt]);
  assert.equal(existsSync(wt), true);
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// The main worktree is never removed: from a linked worktree, a branch checked out there is refused.
{
  const { dir, wt } = placed("main");
  const r = await removeWorktreeAndDelete(git, wt, { name: "main", path: dir, force: true, using: [] });
  assert.equal(r.ok, false);
  worded(r, "branches.worktreeMain");
  worded(await worktreeRemovable(git, wt, { name: "main", path: dir, using: [] }), "branches.worktreeMain");
  assert.equal(existsSync(`${dir}/a.txt`), true);
  assert.equal(exists(dir, "refs/heads/main"), true);
}

// A worktree a Herdr terminal is in is refused with the spaces that have one; nothing changes.
{
  const { dir, wt } = placed("in-use");
  const r = await removeWorktreeAndDelete(git, dir, { name: "w", path: wt, using: ["api", "web"] });
  assert.equal(r.ok, false);
  worded(r, "branches.worktreeInUse");
  assert.equal(r.msg.args.n, 2);
  assert.match(r.err, /'api', 'web'/);
  const one = await worktreeRemovable(git, dir, { name: "w", path: wt, using: ["api"] });
  worded(one, "branches.worktreeInUse");
  assert.equal(one.msg.args.n, 1);
  assert.deepEqual(registered(dir), [dir, wt]);
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// Commits only the branch has: the worktree goes, then the branch waits for the question
// deleteBranch asks, and the repository is said to have changed.
{
  const { dir, wt } = placed("unmerged");
  commit(wt, "w.txt", "w one");
  const r = await removeWorktreeAndDelete(git, dir, { name: "w", path: wt, using: [] });
  assert.equal(r.ok, false);
  assert.equal(r.changed, true);
  assert.equal(r.unmerged, 1);
  assert.equal(r.msg.key, "log.unmerged");
  assert.equal(existsSync(wt), false);
  assert.equal(exists(dir, "refs/heads/w"), true);
  const yes = await removeWorktreeAndDelete(git, dir, { name: "w", path: wt, confirmed: true, using: [] });
  assert.equal(yes.ok, true, yes.err);
  assert.equal(exists(dir, "refs/heads/w"), false);
}

// A path git no longer has registered (removed meanwhile) removes nothing and deletes the branch.
{
  const { dir, wt } = placed("unregistered");
  raw(dir, ["worktree", "remove", wt]);
  assert.deepEqual(await worktreeRemovable(git, dir, { name: "w", path: wt, using: [] }), { ok: true });
  const r = await removeWorktreeAndDelete(git, dir, { name: "w", path: wt, using: [] });
  assert.equal(r.ok, true, r.err);
  assert.equal(exists(dir, "refs/heads/w"), false);
}

// A path that starts with a dash is a path, not an option.
{
  const { dir } = placed("dash");
  mkdirSync(`${dir}/sub`);
  const wt = `${dir}/sub/-f`;
  raw(dir, ["worktree", "add", "-q", "-b", "d", wt, "main"]);
  writeFileSync(`${wt}/x.txt`, "x\n");
  const r = await removeWorktreeAndDelete(git, dir, { name: "d", path: wt, using: [] });
  worded(r, "branches.worktreeDirty");
  assert.equal(readFileSync(`${wt}/x.txt`, "utf8"), "x\n");
}

// spacesInside: the spaces whose live terminals on the repository's machine are in the
// worktree or below it, by the foreground process's folder or the terminal's own.
{
  const workspace = {
    terminals: [
      { address: "t1", cwd: "/r/wt/src", state: "live" },
      { address: "t2", cwd: "/home", foreground: { pid: 9, cwd: "/r/wt" }, state: "live" },
      { address: "t3", cwd: "/r/wt-2", state: "live" },
      { address: "t4", cwd: "/r/wt", state: "finished" },
      { address: "box/t5", cwd: "/r/wt", state: "live" },
      { address: "t6", cwd: "/r/wt", state: "live", where: "loose / 1" },
      { address: "t7", cwd: "/r/wt", state: "live" },
    ],
    panes: [
      { pane: "p1", terminal: "t1", tab: "a1" },
      { pane: "p2", terminal: "t2", tab: "b1" },
      { pane: "p3", terminal: "t3", tab: "a1" },
      { pane: "p5", terminal: "box/t5", tab: "box/c1" },
      { pane: "p7", terminal: "t7", tab: "a2" },
    ],
    spaces: [
      { id: "s1", name: "api", machine: null, tabs: [{ id: "a1" }, { id: "a2" }] },
      { id: "s2", name: "web", machine: null, tabs: [{ id: "b1" }] },
      { id: "box/s3", name: "far", machine: "box", tabs: [{ id: "box/c1" }] },
    ],
  };
  assert.deepEqual(spacesInside(workspace, "/r/wt", null), ["api", "web", "loose / 1"]);
  assert.deepEqual(spacesInside(workspace, "/r/wt/", null), ["api", "web", "loose / 1"]);
  assert.deepEqual(spacesInside(workspace, "/r/wt", "box"), ["far"]);
  assert.deepEqual(spacesInside(workspace, "/elsewhere", null), []);
  assert.deepEqual(spacesInside({}, "/r/wt", null), []);
  // A terminal no pane or `where` places is still counted, under its address.
  assert.deepEqual(spacesInside({ terminals: [{ address: "t9", cwd: "/r/wt" }] }, "/r/wt", null), ["t9"]);
}

console.log("git-worktree-remove ok");
