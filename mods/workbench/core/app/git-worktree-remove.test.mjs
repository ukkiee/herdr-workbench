// bun git-worktree-remove.test.mjs: removing the worktree that holds a branch, then deleting
// the branch, against throwaway repositories (no app needed). Each check reads the repository
// again with git itself and the disk. A target is what the question showed; a change made
// between reading it and running it is what happens while the dialog is open.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, realpathSync } from "node:fs";
import assert from "node:assert/strict";
import { makeGit } from "../../adapters/out/git.js";
import { translator } from "../i18n/i18n.js";
import { deleteBranch } from "./git-branch.js";
import { readWorktreeDelete, removeWorktreeAndDelete, spacesInside } from "./git-worktree-remove.js";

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

// The refusal deleteBranch gives is the one askDelete turns into the question.
{
  const { dir } = placed("refusal");
  const r = await deleteBranch(git, dir, "w");
  assert.equal(r.ok, false);
  assert.equal(r.msg.key, "branches.checkedOutElsewhere");
}

// The question reads the worktree, its files and the branch's own commits; a clean worktree
// goes, then the branch, recorded as any Delete is.
{
  const { dir, wt } = placed("clean");
  const read = await readWorktreeDelete(git, dir, "w");
  assert.deepEqual(read, { ok: true, target: { name: "w", path: wt, files: 0, unmerged: 0 } });
  const r = await removeWorktreeAndDelete(git, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(r.changed, true);
  assert.equal(existsSync(wt), false);
  assert.deepEqual(registered(dir), [dir]);
  assert.equal(exists(dir, "refs/heads/w"), false);
  assert.equal(r.deleted.name, "w");
  assert.match(raw(dir, ["reflog", "show", "--format=%gs", "refs/git-tools/deleted-branches"]), /deleted w/);
  raw(dir, ["branch", "free", "main"]);
  assert.deepEqual(await readWorktreeDelete(git, dir, "free"), { ok: true, target: null });
}

// Changed and untracked files are counted, those git's status.showUntrackedFiles=no would hide
// too, and the one answer removes them with the worktree.
{
  const { dir, wt } = placed("files");
  raw(dir, ["config", "status.showUntrackedFiles", "no"]);
  writeFileSync(`${wt}/a.txt`, "two\n");
  mkdirSync(`${wt}/new`);
  writeFileSync(`${wt}/new/b.txt`, "new\n");
  writeFileSync(`${wt}/new/c.txt`, "new\n");
  const read = await readWorktreeDelete(git, dir, "w");
  assert.equal(read.target.files, 3);
  const r = await removeWorktreeAndDelete(git, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(existsSync(wt), false);
  assert.equal(exists(dir, "refs/heads/w"), false);
}

// Files that came after a question that showed none: nothing is removed or deleted, though
// git's own status setting hides untracked files.
{
  const { dir, wt } = placed("new-files");
  raw(dir, ["config", "status.showUntrackedFiles", "no"]);
  const read = await readWorktreeDelete(git, dir, "w");
  writeFileSync(`${wt}/keep.txt`, "mine\n");
  const r = await removeWorktreeAndDelete(git, dir, read.target);
  assert.equal(r.ok, false);
  worded(r, "branches.worktreeNewFiles");
  assert.equal(r.msg.args.n, 1);
  assert.equal(readFileSync(`${wt}/keep.txt`, "utf8"), "mine\n");
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// The worktree switched to another branch after the question: nothing is removed or deleted.
{
  const { dir, wt } = placed("switched");
  raw(dir, ["branch", "other", "main"]);
  const read = await readWorktreeDelete(git, dir, "w");
  raw(wt, ["switch", "-q", "other"]);
  const r = await removeWorktreeAndDelete(git, dir, read.target);
  assert.equal(r.ok, false);
  worded(r, "branches.worktreeMoved");
  assert.deepEqual(registered(dir), [dir, wt]);
  assert.equal(exists(dir, "refs/heads/w"), true);
  assert.equal(exists(dir, "refs/heads/other"), true);
}

// Commits only the branch has are part of the one question: answered, the worktree goes and
// the branch is deleted, recorded. Commits that came after a question without them stop it.
{
  const { dir, wt } = placed("unmerged");
  commit(wt, "w.txt", "w one");
  const read = await readWorktreeDelete(git, dir, "w");
  assert.equal(read.target.unmerged, 1);
  const r = await removeWorktreeAndDelete(git, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(existsSync(wt), false);
  assert.equal(exists(dir, "refs/heads/w"), false);
  assert.match(raw(dir, ["reflog", "show", "--format=%gs", "refs/git-tools/deleted-branches"]), /deleted w/);
}
{
  const { dir, wt } = placed("new-commits");
  const read = await readWorktreeDelete(git, dir, "w");
  commit(wt, "w.txt", "w one");
  const r = await removeWorktreeAndDelete(git, dir, read.target);
  worded(r, "branches.worktreeNewCommits");
  assert.equal(r.msg.args.n, 1);
  assert.equal(existsSync(`${wt}/w.txt`), true);
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// A worktree whose folder is gone already: no files to ask about, its record goes and the
// branch is deleted.
{
  const { dir, wt } = placed("gone");
  rmSync(wt, { recursive: true, force: true });
  const read = await readWorktreeDelete(git, dir, "w");
  assert.equal(read.target.files, 0);
  const r = await removeWorktreeAndDelete(git, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.deepEqual(registered(dir), [dir]);
  assert.equal(exists(dir, "refs/heads/w"), false);
}

// A locked worktree is refused when asked, and when it was locked after the question.
{
  const { dir, wt } = placed("locked");
  const read = await readWorktreeDelete(git, dir, "w");
  raw(dir, ["worktree", "lock", "--reason", "on a stick", wt]);
  const asked = await readWorktreeDelete(git, dir, "w");
  worded(asked, "branches.worktreeLocked");
  assert.deepEqual(asked.msg.args, { name: "w", path: wt });
  worded(await removeWorktreeAndDelete(git, dir, read.target), "branches.worktreeLocked");
  assert.deepEqual(registered(dir), [dir, wt]);
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// The main worktree is never removed: from a linked worktree, a branch checked out there is refused.
{
  const { dir, wt } = placed("main");
  worded(await readWorktreeDelete(git, wt, "main"), "branches.worktreeMain");
  assert.equal(existsSync(`${dir}/a.txt`), true);
}

// A worktree with another one registered inside it (in a folder git ignores, so the outer one
// looks clean) is refused: removing the folder would take the inner one, locked or not.
{
  const { dir, wt } = placed("nested");
  writeFileSync(`${wt}/.gitignore`, ".worktrees/\n");
  raw(wt, ["add", "-A"]);
  raw(wt, ["commit", "-q", "-m", "ignore"]);
  const inner = `${wt}/.worktrees/inner`;
  raw(dir, ["worktree", "add", "-q", "-b", "inner", inner, "main"]);
  raw(dir, ["worktree", "lock", inner]);
  writeFileSync(`${inner}/work.txt`, "inner work\n");
  const r = await readWorktreeDelete(git, dir, "w");
  worded(r, "branches.worktreeNested");
  assert.equal(r.msg.args.inner, inner);
  assert.equal(existsSync(`${inner}/work.txt`), true);
}

// A worktree with a submodule set up is refused, with other untracked files beside it too:
// a forced removal would delete the submodule's repository and commits only it has.
{
  const { dir, wt } = placed("submodule");
  const sub = `${dir}-sub`;
  mkdirSync(sub);
  raw(sub, ["init", "-q", "-b", "main"]);
  commit(sub, "s.txt", "s");
  raw(wt, ["-c", "protocol.file.allow=always", "submodule", "add", "-q", sub, "m"]);
  raw(wt, ["commit", "-q", "-m", "m"]);
  commit(`${wt}/m`, "local.txt", "local only");
  writeFileSync(`${wt}/u.txt`, "u\n");
  worded(await readWorktreeDelete(git, dir, "w"), "branches.worktreeSubmodules");
  // Its folder emptied (deinit) still leaves the repository in the worktree's git folder.
  raw(wt, ["submodule", "deinit", "-q", "-f", "m"]);
  worded(await readWorktreeDelete(git, dir, "w"), "branches.worktreeSubmodules");
  assert.equal(existsSync(wt), true);
}

// A worktree a terminal is in is refused with the spaces that have one, read after git has
// answered every read (a terminal may go in while git runs), when asked and when run.
{
  const { dir, wt } = placed("in-use");
  const calls = [];
  const traced = Object.assign((cwd, args, o) => { calls.push("git"); return git(cwd, args, o); }, { read: (cwd, args, o) => { calls.push("git"); return git.read(cwd, args, o); } });
  const read = await readWorktreeDelete(traced, dir, "w", { spacesAt: () => { calls.push("spaces"); return []; } });
  assert.equal(read.ok, true);
  assert.equal(calls.lastIndexOf("git") < calls.indexOf("spaces"), true, calls.join(" "));
  const r = await removeWorktreeAndDelete(git, dir, read.target, { spacesAt: (path) => (path === wt ? ["api", "web"] : []) });
  worded(r, "branches.worktreeInUse");
  assert.equal(r.msg.args.n, 2);
  assert.match(r.err, /'api', 'web'/);
  const one = await readWorktreeDelete(git, dir, "w", { spacesAt: () => ["api"] });
  worded(one, "branches.worktreeInUse");
  assert.equal(one.msg.args.n, 1);
  assert.deepEqual(registered(dir), [dir, wt]);
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// A newline in the worktree's path stays in it: the worktree removed is that one, not another
// registered at the path's first line.
{
  const { dir } = placed("newline");
  const first = `${dir}-line`;
  raw(dir, ["worktree", "add", "-q", "-b", "p", first, "main"]);
  const wt = `${first}\nrest`;
  raw(dir, ["worktree", "add", "-q", "-b", "nl", wt, "main"]);
  const read = await readWorktreeDelete(git, dir, "nl");
  assert.equal(read.target.path, wt);
  const r = await removeWorktreeAndDelete(git, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(existsSync(wt), false);
  assert.equal(existsSync(first), true);
  assert.equal(exists(dir, "refs/heads/p"), true);
}

// A path that starts with a dash is a path, not an option.
{
  const { dir } = placed("dash");
  mkdirSync(`${dir}/sub`);
  const wt = `${dir}/sub/-f`;
  raw(dir, ["worktree", "add", "-q", "-b", "d", wt, "main"]);
  const read = await readWorktreeDelete(git, dir, "d");
  assert.equal(read.target.path, wt);
  const r = await removeWorktreeAndDelete(git, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(existsSync(wt), false);
  assert.equal(existsSync(`${dir}/a.txt`), true);
}

// The worktree removed and the branch not deleted: said so, and the repository changed.
{
  const { dir, wt } = placed("half");
  const read = await readWorktreeDelete(git, dir, "w");
  const failing = Object.assign((cwd, args, o) => (args.includes("branch") && args.includes("-D") ? Promise.resolve({ ok: false, code: 1, out: "", err: "error: cannot lock ref" }) : git(cwd, args, o)), { read: git.read });
  const r = await removeWorktreeAndDelete(failing, dir, read.target);
  assert.equal(r.ok, false);
  assert.equal(r.changed, true);
  worded(r, "branches.removedNotDeleted");
  assert.match(r.err, /cannot lock ref/);
  assert.equal(existsSync(wt), false);
  assert.equal(exists(dir, "refs/heads/w"), true);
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
