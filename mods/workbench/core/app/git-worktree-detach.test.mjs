// bun git-worktree-detach.test.mjs: detaching the worktree that holds a branch, then deleting
// the branch, against throwaway repositories (no app needed). Each check reads the repository
// again with git itself and the disk. A target is what the question showed; a change made
// between reading it and running it is what happens while the dialog is open.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync, realpathSync } from "node:fs";
import assert from "node:assert/strict";
import { makeGit } from "../../adapters/out/git.js";
import { translator } from "../i18n/i18n.js";
import { deleteBranch } from "./git-branch.js";
import { readDetachDelete, detachAndDelete, spacesInside } from "./git-worktree-detach.js";

process.env.LC_ALL = "C";
const tmp = realpathSync(tempDir("git-tools-wt-detach-"));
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

// Whether a git run deletes a branch: `branch -D`, or update-ref -d of refs/heads/….
const deletesBranch = (args) => args.includes("-D") || (args.includes("-d") && args.some((a) => a.startsWith("refs/heads/")));

// The branch a worktree has checked out ("HEAD" when detached), and its commit.
const headOf = (wt) => raw(wt, ["rev-parse", "--symbolic-full-name", "HEAD"]);
const tipOf = (wt) => raw(wt, ["rev-parse", "HEAD"]);

// Whether this git can detach on a condition (update-ref's symref-update, git 2.46): the
// contributor minimum is older. Where it can't, every case that needs a detach checks the
// refusal instead (the block after the probe), and the cases that stop before it still run.
const canDetach = (() => {
  const dir = `${tmp}/probe`;
  mkdirSync(dir);
  raw(dir, ["init", "-q", "-b", "main"]);
  commit(dir, "a.txt", "one");
  try {
    execFileSync("git", ["update-ref", "--no-deref", "--stdin"], { cwd: dir, input: "start\nsymref-update HEAD refs/heads/main\nabort\n", stdio: ["pipe", "pipe", "pipe"] });
    return true;
  } catch (e) {
    if (/unknown command: symref-update/.test(String(e.stderr))) return false;
    throw e;
  }
})();
if (!canDetach) {
  const { dir, wt } = placed("no-symref");
  const read = await readDetachDelete(git, dir, "w");
  const r = await detachAndDelete(git, dir, read.target);
  worded(r, "branches.detachNeedsGit");
  assert.equal(r.changed, undefined);
  assert.equal(headOf(wt), "refs/heads/w");
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// The refusal deleteBranch gives is the one askDelete turns into the question.
{
  const { dir } = placed("refusal");
  const r = await deleteBranch(git, dir, "w");
  assert.equal(r.ok, false);
  assert.equal(r.msg.key, "branches.checkedOutElsewhere");
}

// The question reads the worktree and the branch's own commits. Answered, the worktree is
// detached at the commit it was on and the branch deleted, recorded as any Delete is. Its
// changed, staged and untracked files stay as they were.
if (canDetach) {
  const { dir, wt } = placed("detach");
  writeFileSync(`${wt}/a.txt`, "staged\n");
  raw(wt, ["add", "a.txt"]);
  writeFileSync(`${wt}/a.txt`, "changed\n");
  writeFileSync(`${wt}/new.txt`, "untracked\n");
  const status = raw(wt, ["status", "--porcelain"]);
  const tip = tipOf(wt);
  // Its config goes with it, as `git branch -D` takes it; another branch's stays.
  raw(dir, ["config", "branch.w.remote", "."]);
  raw(dir, ["config", "branch.w.merge", "refs/heads/main"]);
  raw(dir, ["config", "branch.w.description", "kept nowhere"]);
  raw(dir, ["config", "branch.w.x.remote", "."]);
  const read = await readDetachDelete(git, dir, "w");
  assert.deepEqual(read, { ok: true, target: { name: "w", path: wt, unmerged: 0 } });
  const r = await detachAndDelete(git, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(r.changed, true);
  assert.equal(headOf(wt), "HEAD");
  assert.equal(tipOf(wt), tip);
  assert.equal(raw(wt, ["status", "--porcelain"]), status);
  assert.equal(readFileSync(`${wt}/a.txt`, "utf8"), "changed\n");
  assert.equal(raw(wt, ["show", ":a.txt"]), "staged");
  assert.equal(readFileSync(`${wt}/new.txt`, "utf8"), "untracked\n");
  assert.deepEqual(registered(dir), [dir, wt]);
  assert.equal(exists(dir, "refs/heads/w"), false);
  assert.equal(r.deleted.name, "w");
  assert.deepEqual(r.deleted.upstream, { remote: ".", merge: "refs/heads/main" });
  assert.equal(ask(dir, ["config", "--get-regexp", "^branch\\.w\\.[^.]*$"]), null);
  assert.equal(raw(dir, ["config", "branch.w.x.remote"]), ".");
  assert.equal(ask(dir, ["reflog", "exists", "refs/heads/w"]), null);
  assert.match(raw(dir, ["reflog", "show", "--format=%gs", "refs/git-tools/deleted-branches"]), /deleted w .* refs\/heads\/main/);
  raw(dir, ["branch", "free", "main"]);
  assert.deepEqual(await readDetachDelete(git, dir, "free"), { ok: true, target: null });
}

// The main worktree, a locked one and one with a stash are detached the same way: nothing in
// them is removed.
if (canDetach) {
  const { dir, wt } = placed("main");
  raw(wt, ["switch", "-q", "--detach"]);
  raw(dir, ["switch", "-q", "-c", "m"]);
  writeFileSync(`${dir}/a.txt`, "mine\n");
  raw(dir, ["stash", "-q"]);
  raw(wt, ["switch", "-q", "w"]);
  raw(dir, ["worktree", "lock", wt]);
  const read = await readDetachDelete(git, wt, "m");
  assert.deepEqual(read, { ok: true, target: { name: "m", path: dir, unmerged: 0 } });
  const r = await detachAndDelete(git, wt, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(headOf(dir), "HEAD");
  assert.equal(raw(dir, ["stash", "list", "--format=%gs"]).split("\n").length, 1);
  const lockedRead = await readDetachDelete(git, dir, "w");
  assert.equal(lockedRead.ok, true, lockedRead.err);
  assert.equal((await detachAndDelete(git, dir, lockedRead.target)).ok, true);
  assert.equal(headOf(wt), "HEAD");
  assert.deepEqual(registered(dir), [dir, wt]);
}

// A merge in progress is refused: its Continue would commit to a detached HEAD, the branch it
// started on gone. Nothing changes: the merge, the branch and the worktree's HEAD stay.
{
  const { dir, wt } = placed("merging");
  raw(dir, ["switch", "-q", "-c", "other"]);
  commit(dir, "o.txt", "other");
  raw(dir, ["switch", "-q", "main"]);
  raw(wt, ["merge", "-q", "--no-commit", "--no-ff", "other"]);
  const read = await readDetachDelete(git, dir, "w");
  assert.equal(read.ok, true, read.err);
  const r = await detachAndDelete(git, dir, read.target);
  worded(r, "branches.worktreeOperation");
  assert.equal(r.msg.args.kind, "merge");
  assert.equal(r.changed, undefined);
  assert.equal(headOf(wt), "refs/heads/w");
  assert.equal(exists(wt, "MERGE_HEAD"), true);
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// The worktree's folder gone, or there but not one that can be entered, is refused, each with
// its own reason: nothing is detached or deleted.
{
  const { dir, wt } = placed("missing");
  renameSync(wt, `${wt}-moved`);
  const r = await readDetachDelete(git, dir, "w");
  worded(r, "branches.worktreeMissing");
  assert.equal(r.msg.args.path, wt);
  assert.equal(exists(dir, "refs/heads/w"), true);
}
{
  const { dir } = placed("closed");
  mkdirSync(`${dir}-shut`);
  const wt = `${dir}-shut/in`;
  raw(dir, ["worktree", "add", "-q", "-b", "s", wt, "main"]);
  chmodSync(`${dir}-shut`, 0o000);
  try {
    const r = await readDetachDelete(git, dir, "s");
    // Run as root, the folder can still be entered.
    if (process.getuid?.() !== 0) worded(r, "branches.worktreeUnreachable");
  } finally {
    chmodSync(`${dir}-shut`, 0o755);
  }
  assert.equal(headOf(wt), "refs/heads/s");
}

// A folder at the worktree's path whose git isn't that worktree is refused: switching there
// would detach something else. Its .git link gone (no repository there to read), or another
// repository there on a branch of the same name.
{
  const { dir, wt } = placed("relinked");
  renameSync(`${wt}/.git`, `${wt}/.git-away`);
  worded(await readDetachDelete(git, dir, "w"), "branches.worktreeUnreachable");
  raw(wt, ["init", "-q", "-b", "w"]);
  commit(wt, "other.txt", "other");
  worded(await readDetachDelete(git, dir, "w"), "branches.worktreeNotThere");
  assert.equal(headOf(wt), "refs/heads/w");
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// The worktree switched to another branch after the question: nothing is detached or deleted.
{
  const { dir, wt } = placed("moved");
  const read = await readDetachDelete(git, dir, "w");
  raw(wt, ["switch", "-q", "-c", "elsewhere"]);
  const r = await detachAndDelete(git, dir, read.target);
  worded(r, "branches.worktreeMoved");
  assert.equal(headOf(wt), "refs/heads/elsewhere");
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// Commits only the branch has are part of the one question: answered, the worktree is
// detached and the branch deleted, recorded; its commits stay at the worktree's HEAD. Any other
// count than the one shown stops it: none before, or one more than shown.
if (canDetach) {
  const { dir, wt } = placed("unmerged");
  commit(wt, "w.txt", "w one");
  const tip = tipOf(wt);
  const read = await readDetachDelete(git, dir, "w");
  assert.equal(read.target.unmerged, 1);
  const r = await detachAndDelete(git, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(tipOf(wt), tip);
  assert.equal(exists(dir, "refs/heads/w"), false);
  assert.match(raw(dir, ["reflog", "show", "--format=%gs", "refs/git-tools/deleted-branches"]), /deleted w/);
}
{
  const { dir, wt } = placed("new-commits");
  const read = await readDetachDelete(git, dir, "w");
  commit(wt, "w.txt", "w one");
  const r = await detachAndDelete(git, dir, read.target);
  worded(r, "branches.worktreeNewCommits");
  assert.equal(r.msg.args.n, 1);
  assert.equal(headOf(wt), "refs/heads/w");
  assert.equal(exists(dir, "refs/heads/w"), true);
}
{
  const { dir, wt } = placed("more-commits");
  commit(wt, "w.txt", "w one");
  const read = await readDetachDelete(git, dir, "w");
  commit(wt, "w2.txt", "w two");
  const r = await detachAndDelete(git, dir, read.target);
  worded(r, "branches.worktreeNewCommits");
  assert.equal(r.msg.args.n, 2);
  assert.equal(headOf(wt), "refs/heads/w");
}

// The branch checked out in two worktrees (worktree add --force) is refused before either is
// touched.
{
  const { dir, wt } = placed("shared");
  const second = `${dir}-second`;
  raw(dir, ["worktree", "add", "-q", "--force", second, "w"]);
  const r = await readDetachDelete(git, dir, "w");
  worded(r, "branches.worktreeShared");
  assert.equal(headOf(wt), "refs/heads/w");
  assert.equal(headOf(second), "refs/heads/w");
}

// A worktree a terminal is in is refused with the spaces that have one, read after git has
// answered every read (a terminal may go in while git runs), when asked and when run. A
// terminal in no space is told to end or leave, not named as a space.
{
  const { dir, wt } = placed("in-use");
  const calls = [];
  const traced = Object.assign((cwd, args, o) => { calls.push("git"); return git(cwd, args, o); }, { read: (cwd, args, o) => { calls.push("git"); return git.read(cwd, args, o); } });
  const read = await readDetachDelete(traced, dir, "w", { spacesAt: () => { calls.push("spaces"); return { spaces: [], terminals: [] }; } });
  assert.equal(read.ok, true);
  assert.equal(calls.lastIndexOf("git") < calls.indexOf("spaces"), true, calls.join(" "));
  const r = await detachAndDelete(git, dir, read.target, { spacesAt: (path) => ({ spaces: path === wt ? ["api", "web"] : [], terminals: [] }) });
  worded(r, "branches.worktreeInUse");
  assert.equal(r.msg.args.n, 2);
  assert.match(r.err, /'api', 'web'/);
  const one = await readDetachDelete(git, dir, "w", { spacesAt: () => ({ spaces: ["api"], terminals: ["t9"] }) });
  worded(one, "branches.worktreeInUse");
  assert.equal(one.msg.args.n, 1);
  const loose = await readDetachDelete(git, dir, "w", { spacesAt: () => ({ spaces: [], terminals: ["t9"] }) });
  worded(loose, "branches.worktreeTerminal");
  assert.doesNotMatch(loose.err, /space/);
  assert.equal(headOf(wt), "refs/heads/w");
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// A newline in the worktree's path stays in it: the worktree detached is that one, not another
// registered at the path's first line. A path that starts with a dash is a path, not an option.
if (canDetach) {
  const { dir } = placed("newline");
  const first = `${dir}-line`;
  raw(dir, ["worktree", "add", "-q", "-b", "p", first, "main"]);
  const wt = `${first}\nrest`;
  raw(dir, ["worktree", "add", "-q", "-b", "nl", wt, "main"]);
  const read = await readDetachDelete(git, dir, "nl");
  assert.equal(read.target?.path, wt, read.err);
  const r = await detachAndDelete(git, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(headOf(wt), "HEAD");
  assert.equal(headOf(first), "refs/heads/p");
}
if (canDetach) {
  const { dir } = placed("dash");
  mkdirSync(`${dir}/sub`);
  const wt = `${dir}/sub/-f`;
  raw(dir, ["worktree", "add", "-q", "-b", "d", wt, "main"]);
  const read = await readDetachDelete(git, dir, "d");
  assert.equal(read.target?.path, wt, read.err);
  const r = await detachAndDelete(git, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(headOf(wt), "HEAD");
  assert.equal(exists(dir, "refs/heads/d"), false);
}

// The worktree detached and the branch not deleted: said so, with the way back, and the
// repository changed.
if (canDetach) {
  const { dir, wt } = placed("half");
  const read = await readDetachDelete(git, dir, "w");
  const failing = Object.assign((cwd, args, o) => (deletesBranch(args) ? Promise.resolve({ ok: false, code: 1, out: "", err: "error: cannot lock ref" }) : git(cwd, args, o)), { read: git.read });
  const r = await detachAndDelete(failing, dir, read.target);
  assert.equal(r.ok, false);
  assert.equal(r.changed, true);
  worded(r, "branches.detachedNotDeleted");
  assert.match(r.err, /cannot lock ref/);
  // The way back names the branch, not a command to paste: a name like topic/$v would be
  // read by the shell.
  assert.doesNotMatch(r.err, /git switch/);
  assert.doesNotMatch(ko(r.msg.key, r.msg.args), /git switch/);
  assert.equal(headOf(wt), "HEAD");
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// The delete's answer lost though git deleted the branch: read again, it is a success. Both
// reads failing: the answer says the outcome isn't known, not that the branch is still there.
if (canDetach) {
  const { dir, wt } = placed("deleted-lost");
  const tip = tipOf(wt);
  const read = await readDetachDelete(git, dir, "w");
  const losing = Object.assign(async (cwd, args, o) => {
    const r = await git(cwd, args, o);
    return deletesBranch(args) ? { ok: false, code: -1, out: "", err: "no answer" } : r;
  }, { read: git.read });
  const r = await detachAndDelete(losing, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(r.changed, true);
  // What the Restore notice brings back is this branch, not the one deleted before it.
  assert.deepEqual(r.deleted, { name: "w", hash: tip, upstream: null });
  assert.equal(headOf(wt), "HEAD");
  assert.equal(exists(dir, "refs/heads/w"), false);
}
if (canDetach) {
  const { dir, wt } = placed("unknown");
  const read = await readDetachDelete(git, dir, "w");
  let deleting = false;
  const blind = Object.assign(async (cwd, args, o) => {
    if (deletesBranch(args)) { deleting = true; return { ok: false, code: -1, out: "", err: "no answer" }; }
    return git(cwd, args, o);
  }, { read: (cwd, args, o) => (deleting ? Promise.resolve({ ok: false, code: -1, out: "", err: "no answer" }) : git.read(cwd, args, o)) });
  const r = await detachAndDelete(blind, dir, read.target);
  assert.equal(r.ok, false);
  assert.equal(r.changed, true);
  worded(r, "branches.detachUnknown");
  assert.equal(headOf(wt), "HEAD");
}

// Another git client switching the worktree to another branch after every read, just before
// the detach: that branch is not detached and the branch asked about is not deleted.
{
  const { dir, wt } = placed("raced");
  raw(dir, ["branch", "other", "main"]);
  const read = await readDetachDelete(git, dir, "w");
  let first = true;
  const racing = Object.assign(async (cwd, args, o) => {
    if (first) { first = false; raw(wt, ["switch", "-q", "other"]); }
    return git(cwd, args, o);
  }, { read: git.read });
  const r = await detachAndDelete(racing, dir, read.target);
  worded(r, "branches.worktreeMoved");
  assert.equal(headOf(wt), "refs/heads/other");
  assert.equal(exists(dir, "refs/heads/w"), true);
}
// The detach failing with the worktree switched to another branch meanwhile: that is not a
// detached worktree, so no way back is offered.
{
  const { dir, wt } = placed("failed-moved");
  raw(dir, ["branch", "other", "main"]);
  const read = await readDetachDelete(git, dir, "w");
  let first = true;
  const failing = Object.assign(async (cwd, args, o) => {
    if (!first) return git(cwd, args, o);
    first = false;
    raw(wt, ["switch", "-q", "other"]);
    return { ok: false, code: 128, out: "", err: "fatal: no" };
  }, { read: git.read });
  const r = await detachAndDelete(failing, dir, read.target);
  worded(r, "branches.worktreeMoved");
  assert.equal(r.changed, undefined);
  assert.equal(headOf(wt), "refs/heads/other");
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// Another git client detaching the worktree at the same commit after every read, just before
// the detach: git refuses the mod's, having changed nothing, so the branch is not deleted and
// nothing is said to have changed. HEAD being detached isn't taken for the mod's own work.
if (canDetach) {
  const { dir, wt } = placed("detached-by-other");
  const read = await readDetachDelete(git, dir, "w");
  let first = true;
  const racing = Object.assign(async (cwd, args, o) => {
    if (first) { first = false; raw(wt, ["switch", "-q", "--detach"]); }
    return git(cwd, args, o);
  }, { read: git.read });
  const r = await detachAndDelete(racing, dir, read.target);
  worded(r, "branches.worktreeMoved");
  assert.equal(r.changed, undefined);
  assert.equal(headOf(wt), "HEAD");
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// git runs its hooks from the worktree's folder, so one that a relative core.hooksPath names there is
// asked too: a reference-transaction hook that refuses keeps HEAD and the branch.
if (canDetach) {
  const { dir, wt } = placed("relative-hooks");
  mkdirSync(`${wt}/hooks`);
  writeFileSync(`${wt}/hooks/reference-transaction`, '#!/bin/sh\n[ "$1" != prepared ] || exit 1\n', { mode: 0o755 });
  raw(dir, ["config", "core.hooksPath", "hooks"]);
  const read = await readDetachDelete(git, dir, "w");
  worded(await detachAndDelete(git, dir, read.target), "branches.detachFailed");
  assert.equal(headOf(wt), "refs/heads/w");
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// The detach stopped after its first transaction (a commit came in on the branch) and the
// put-back failing too: HEAD is still off its branch, so the answer says so, with the way back,
// and that the repository changed. The way back it names works.
if (canDetach) {
  const { dir, wt } = placed("stuck");
  const read = await readDetachDelete(git, dir, "w");
  let writes = 0;
  const failing = Object.assign(async (cwd, args, o) => {
    writes++;
    if (writes === 1) raw(dir, ["update-ref", "refs/heads/w", raw(dir, ["commit-tree", "-p", "w", "-m", "late", "w^{tree}"])]);
    return writes === 2 ? { ok: false, code: 128, out: "", err: "fatal: cannot lock ref 'HEAD'" } : git(cwd, args, o);
  }, { read: git.read });
  const r = await detachAndDelete(failing, dir, read.target);
  assert.equal(raw(wt, ["symbolic-ref", "HEAD"]), "refs/git-tools/detaching/w");
  worded(r, "branches.detachStuck");
  assert.equal(r.changed, true);
  assert.match(r.err, /cannot lock ref 'HEAD'/);
  assert.equal(exists(dir, "refs/heads/w"), true);
  raw(wt, ["checkout", "-q", "w"]);
  assert.equal(headOf(wt), "refs/heads/w");
}

// HEAD unreadable after the detach: whether the worktree is detached isn't known, so that is
// what is said, not that nothing changed, and the branch stays. git having refused the detach
// before it changed anything is still a plain failure.
if (canDetach) {
  for (const refuses of [false, true]) {
    const { dir, wt } = placed(`unread-${refuses}`);
    const read = await readDetachDelete(git, dir, "w");
    let wrote = false;
    const blind = Object.assign(async (cwd, args, o) => {
      const r = refuses ? { ok: false, code: 128, out: "start: ok\n", err: "fatal: prepare: cannot lock ref 'HEAD'" } : await git(cwd, args, o);
      wrote = true;
      return r;
    }, { read: (cwd, args, o) => (wrote ? Promise.resolve({ ok: false, code: -1, out: "", err: "no answer" }) : git.read(cwd, args, o)) });
    const r = await detachAndDelete(blind, dir, read.target);
    assert.equal(r.ok, false);
    worded(r, refuses ? "branches.detachFailed" : "branches.detachUnread");
    assert.equal(r.changed, refuses ? undefined : true);
    assert.equal(headOf(wt), refuses ? "refs/heads/w" : "HEAD");
    assert.equal(exists(dir, "refs/heads/w"), true);
  }
}

// A git that can't detach on a condition (older than 2.46) changes nothing and says why.
{
  const { dir, wt } = placed("old-git");
  const read = await readDetachDelete(git, dir, "w");
  let first = true;
  const old = Object.assign(async (cwd, args, o) => {
    if (!first) return git(cwd, args, o);
    first = false;
    return { ok: false, code: 128, out: "", err: "fatal: unknown command: symref-update" };
  }, { read: git.read });
  const r = await detachAndDelete(old, dir, read.target);
  worded(r, "branches.detachNeedsGit");
  assert.equal(headOf(wt), "refs/heads/w");
  assert.equal(exists(dir, "refs/heads/w"), true);
}

// A squash merged in and not committed yet: its prepared message and staged changes stay.
if (canDetach) {
  const { dir, wt } = placed("squash");
  raw(dir, ["switch", "-q", "-c", "s"]);
  commit(dir, "s.txt", "squashed");
  raw(dir, ["switch", "-q", "main"]);
  raw(wt, ["merge", "-q", "--squash", "s"]);
  const msgFile = raw(wt, ["rev-parse", "--path-format=absolute", "--git-path", "SQUASH_MSG"]);
  const message = readFileSync(msgFile, "utf8");
  const read = await readDetachDelete(git, dir, "w");
  const r = await detachAndDelete(git, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(headOf(wt), "HEAD");
  assert.equal(readFileSync(msgFile, "utf8"), message);
  assert.equal(raw(wt, ["status", "--porcelain"]), "A  s.txt");
}

// A newline in the main repository's path: its worktree is still the one on the branch.
{
  const { dir, wt } = placed("main\nline");
  const read = await readDetachDelete(git, dir, "w");
  assert.equal(read.target?.path, wt, read.err);
}

// git's answer to the detach lost though it detached (the runner gave up waiting): the
// worktree is read again, found detached, and the branch is deleted.
if (canDetach) {
  const { dir, wt } = placed("lost");
  const read = await readDetachDelete(git, dir, "w");
  let first = true;
  const losing = Object.assign(async (cwd, args, o) => {
    if (!first) return git(cwd, args, o);
    first = false;
    await git(cwd, args, o);
    return { ok: false, code: -1, out: "", err: "no answer" };
  }, { read: git.read });
  const r = await detachAndDelete(losing, dir, read.target);
  assert.equal(r.ok, true, r.err);
  assert.equal(r.changed, true);
  assert.equal(headOf(wt), "HEAD");
  assert.equal(exists(dir, "refs/heads/w"), false);
  assert.equal(exists(dir, "refs/git-tools/detaching/w"), false);
}

// A commit on the branch from another git client after every read, just before the write: the
// worktree is not detached at the older commit and the branch, with its newer tip, stays.
if (canDetach) {
  const { dir, wt } = placed("tip-moved");
  commit(wt, "w.txt", "w one");
  const read = await readDetachDelete(git, dir, "w");
  let first = true;
  const racing = Object.assign(async (cwd, args, o) => {
    if (first) { first = false; commit(wt, "w2.txt", "w two"); }
    return git(cwd, args, o);
  }, { read: git.read });
  const r = await detachAndDelete(racing, dir, read.target);
  worded(r, "branches.worktreeNewCommits");
  assert.equal(r.msg.args.n, 2);
  assert.equal(r.changed, undefined);
  assert.equal(headOf(wt), "refs/heads/w");
  assert.equal(raw(dir, ["rev-parse", "refs/heads/w"]), tipOf(wt));
  assert.equal(raw(wt, ["log", "-1", "--format=%s"]), "w two");
  assert.equal(exists(dir, "refs/git-tools/detaching/w"), false);
}

// A commit on the branch from another git client after the unmerged commits were counted, while
// the reads that follow run: the count the question showed no longer holds, so nothing changes.
if (canDetach) {
  const { dir, wt } = placed("tip-after-count");
  commit(wt, "w.txt", "w one");
  const read = await readDetachDelete(git, dir, "w");
  assert.equal(read.target.unmerged, 1);
  let counted = false;
  const racing = Object.assign((cwd, args, o) => git(cwd, args, o), {
    read: async (cwd, args, o) => {
      const r = await git.read(cwd, args, o);
      if (!counted && args.includes("rev-list") && args.includes("--count")) { counted = true; commit(wt, "w2.txt", "w two"); }
      return r;
    },
  });
  const r = await detachAndDelete(racing, dir, read.target);
  worded(r, "branches.worktreeNewCommits");
  assert.equal(r.msg.args.n, 2);
  assert.equal(r.changed, undefined);
  assert.equal(headOf(wt), "refs/heads/w");
  assert.equal(raw(wt, ["log", "-1", "--format=%s"]), "w two");
}

// A commit on the branch from another git client once the worktree is detached, before the
// branch is deleted: the newer tip stays, and nothing is recorded to restore at the older one.
// Run once with the commit just after the detach and once just before the delete.
if (canDetach) {
  for (const when of ["detached", "deleting"]) {
    const { dir, wt } = placed(`late-${when}`);
    commit(wt, "w.txt", "w one");
    const was = tipOf(wt);
    const read = await readDetachDelete(git, dir, "w");
    let late = null;
    const advance = () => {
      if (late) return;
      late = raw(dir, ["commit-tree", "-p", was, "-m", "w late", `${was}^{tree}`]);
      raw(dir, ["update-ref", "refs/heads/w", late]);
    };
    const racing = Object.assign(async (cwd, args, o) => {
      if (when === "deleting" && deletesBranch(args)) advance();
      const r = await git(cwd, args, o);
      if (when === "detached" && args.includes("gittools-detach")) advance();
      return r;
    }, { read: git.read });
    const r = await detachAndDelete(racing, dir, read.target);
    assert.ok(late, when);
    assert.equal(r.ok, false, when);
    assert.equal(r.changed, true, when);
    worded(r, "branches.detachedNotDeleted");
    assert.equal(headOf(wt), "HEAD", when);
    assert.equal(tipOf(wt), was, when);
    assert.equal(raw(dir, ["rev-parse", "refs/heads/w"]), late, when);
    if (when === "detached") assert.doesNotMatch(ask(dir, ["reflog", "show", "--format=%gs", "refs/git-tools/deleted-branches"]) ?? "", /deleted w/);
  }
}

// A terminal going into the worktree while any git read before the write runs is seen before
// the write: nothing is detached or deleted.
{
  // reads(k): a run in which the terminal goes in during the k-th read before the first write
  // (k 0: never), with the count of those reads.
  const run = async (k) => {
    const { dir, wt } = placed("enters");
    const read = await readDetachDelete(git, dir, "w");
    let n = 0, inside = false, wrote = false;
    const watched = Object.assign((cwd, args, o) => { wrote = true; return git(cwd, args, o); }, {
      read: async (cwd, args, o) => {
        const r = await git.read(cwd, args, o);
        if (!wrote && ++n === k) inside = true;
        return r;
      },
    });
    const r = await detachAndDelete(watched, dir, read.target, { spacesAt: () => ({ spaces: inside ? ["api"] : [], terminals: [] }) });
    return { r, n, dir, wt };
  };
  const { n } = await run(0);
  assert.equal(n > 0, true);
  for (let k = 1; k <= n; k++) {
    const { r, dir, wt } = await run(k);
    assert.equal(r.msg?.key, "branches.worktreeInUse", `terminal during read ${k} of ${n}: ${r.err}`);
    assert.equal(headOf(wt), "refs/heads/w");
    assert.equal(exists(dir, "refs/heads/w"), true);
  }
}

// A newline in the main repository's path, with a merge in progress in its worktree: whether an
// operation is in progress can't be read for sure there, so nothing changes.
{
  const { dir, wt } = placed("main\nmerging");
  raw(dir, ["switch", "-q", "-c", "other"]);
  commit(dir, "o.txt", "other");
  raw(dir, ["switch", "-q", "main"]);
  raw(wt, ["merge", "-q", "--no-commit", "--no-ff", "other"]);
  const read = await readDetachDelete(git, dir, "w");
  assert.equal(read.target?.path, wt, read.err);
  const r = await detachAndDelete(git, dir, read.target);
  worded(r, "branches.worktreeOperationUnread");
  assert.equal(r.changed, undefined);
  assert.equal(headOf(wt), "refs/heads/w");
  assert.equal(exists(wt, "MERGE_HEAD"), true);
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
  assert.deepEqual(spacesInside(workspace, "/r/wt", null), { spaces: ["api", "web", "loose / 1"], terminals: [] });
  assert.deepEqual(spacesInside(workspace, "/r/wt/", null), { spaces: ["api", "web", "loose / 1"], terminals: [] });
  assert.deepEqual(spacesInside(workspace, "/r/wt", "box"), { spaces: ["far"], terminals: [] });
  assert.deepEqual(spacesInside(workspace, "/elsewhere", null), { spaces: [], terminals: [] });
  assert.deepEqual(spacesInside({}, "/r/wt", null), { spaces: [], terminals: [] });
  // A terminal no pane or `where` places is still counted, by its address, apart from spaces.
  assert.deepEqual(spacesInside({ terminals: [{ address: "t9", cwd: "/r/wt" }] }, "/r/wt", null), { spaces: [], terminals: ["t9"] });
}

console.log("git-worktree-detach ok");
