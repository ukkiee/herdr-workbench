// node git-worktree.test.mjs: New Worktree (an existing branch, a new branch, a branch
// another worktree has checked out, the location) and Checkout Tag or Revision, against
// throwaway repositories whose remote is a local bare repository (no app, no network).
// Every check reads the repositories back with git.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import assert from "node:assert/strict";
import { makeGit } from "../../adapters/out/git.js";
import { createWorktree, worktreeSources, worktreePath, worktreePlace, worktreesRoot, pathSlug, checkoutRef, sourceTaken, DEFAULT_WORKTREES } from "./git-worktree.js";
import { translator } from "../i18n/i18n.js";

// The user's own git settings stay out of every git these tests start.
process.env.GIT_CONFIG_GLOBAL = "/dev/null";
process.env.GIT_CONFIG_NOSYSTEM = "1";

const base = realpathSync(tempDir("git-tools-worktree-"));
const exec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const sh = (cwd, cmd) => execFileSync("sh", ["-c", cmd], { cwd, encoding: "utf8" });
const git = makeGit(exec, null);
const rev = (repo, name) => sh(repo, `git rev-parse --verify --quiet ${name} || true`).trim();
const branchAt = (dir) => sh(dir, "git symbolic-ref --quiet --short HEAD || true").trim();
const upstreamOf = (repo, branch) => sh(repo, `git rev-parse --abbrev-ref --symbolic-full-name ${branch}@{upstream} 2>/dev/null || true`).trim();
const worktrees = (repo) => sh(repo, "git worktree list --porcelain").split("\n").filter((l) => l.startsWith("worktree ")).map((l) => l.slice(9));
const en = translator("en"), ko = translator("ko");
const worded = (r, key) => {
  assert.equal(r.ok, false);
  assert.equal(r.msg?.key, key, r.err);
  assert.equal(en(r.msg.key, r.msg.args), r.err);
  assert.notEqual(ko(r.msg.key, r.msg.args), r.msg.key, `${key} has Korean`);
};

// A repository on main with two commits, its bare copy as `origin`, a local branch
// `feature` one commit ahead, a tag v1 on the first commit, and origin/feature.
const setup = (name) => {
  const repo = `${base}/${name}`, remote = `${base}/${name}-remote.git`;
  mkdirSync(repo, { recursive: true });
  sh(repo, `git init -q -b main && git config user.email t@t && git config user.name t
echo 1 > a && git add a && git commit -q -m one && git tag v1 && echo 2 > a && git commit -q -am two
git clone -q --bare . ${remote} && git remote add origin ${remote}
git branch -q feature && git checkout -q feature && echo 3 > a && git commit -q -am three && git checkout -q main
git push -q origin feature && git fetch -q origin && git remote set-head origin main`);
  return { repo, remote };
};

// An existing branch: the new folder is a worktree on that branch.
{
  const { repo } = setup("existing");
  const path = `${base}/existing-feature`;
  const r = await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, path });
  assert.equal(r.ok, true, r.err);
  assert.equal(r.path, path);
  assert.equal(branchAt(path), "feature");
  assert.ok(worktrees(repo).includes(path));
  assert.equal(branchAt(repo), "main", "the repository's own worktree stays where it was");
}

// A new branch: made at the source's commit and checked out in the new folder, even from
// the branch this worktree has checked out. A taken name is refused with git's words.
{
  const { repo } = setup("new-branch");
  const path = `${base}/new-branch-topic`;
  const r = await createWorktree(git, repo, { source: { name: "main", scope: "local" }, newBranch: "topic", path });
  assert.equal(r.ok, true, r.err);
  assert.equal(branchAt(path), "topic");
  assert.equal(rev(repo, "refs/heads/topic"), rev(repo, "main"));

  const fromRemote = `${base}/new-branch-remote`;
  const rr = await createWorktree(git, repo, { source: { name: "origin/feature", scope: "remote" }, newBranch: "from-remote", path: fromRemote });
  assert.equal(rr.ok, true, rr.err);
  assert.equal(branchAt(fromRemote), "from-remote");
  assert.equal(rev(repo, "refs/heads/from-remote"), rev(repo, "refs/remotes/origin/feature"));
  assert.equal(r.branch, "topic");
  assert.equal(rr.branch, "from-remote");
  // git would make the remote branch its upstream (branch.autoSetupMerge's default): a push
  // from the new branch would go to origin/feature. It starts there and tracks nothing.
  assert.equal(upstreamOf(repo, "from-remote"), "");

  const taken = await createWorktree(git, repo, { source: { name: "main", scope: "local" }, newBranch: "feature", path: `${base}/new-branch-taken` });
  assert.equal(taken.ok, false);
  assert.match(taken.err, /feature/);
  assert.equal(existsSync(`${base}/new-branch-taken`), false);
  assert.equal(rev(repo, "refs/heads/feature"), rev(repo, "feature"));
}

// A branch another worktree has checked out, with no new branch: git refuses, its words
// come back, and no worktree or folder is made.
{
  const { repo } = setup("taken");
  const before = worktrees(repo);
  const path = `${base}/taken-main`;
  const r = await createWorktree(git, repo, { source: { name: "main", scope: "local" }, path });
  assert.equal(r.ok, false);
  assert.equal(r.code, 128);
  assert.match(r.err, /main/);
  assert.match(r.err, new RegExp(repo));
  assert.deepEqual(worktrees(repo), before);
  assert.equal(existsSync(path), false);
}

// A remote branch with no new branch: the local branch of its name, made to track it when
// there is none; the one there is when there is (git refuses it when another worktree has
// it checked out). Never a detached HEAD.
{
  const { repo } = setup("remote-local");
  sh(repo, "git branch -q -D feature");
  const path = `${base}/remote-local-wt`;
  const r = await createWorktree(git, repo, { source: { name: "origin/feature", scope: "remote" }, path });
  assert.equal(r.ok, true, r.err);
  assert.equal(r.branch, "feature");
  assert.equal(branchAt(path), "feature");
  assert.equal(rev(repo, "refs/heads/feature"), rev(repo, "refs/remotes/origin/feature"));
  assert.equal(upstreamOf(repo, "feature"), "origin/feature");
  assert.equal(rev(repo, "refs/heads/origin/feature"), "", "no branch named after the remote");

  // A remote whose name holds a slash: the local name is what follows the remote's name.
  const { repo: other, remote } = setup("remote-slash");
  sh(other, `git remote add team/up ${remote} && git fetch -q team/up && git branch -q -D feature`);
  const slashed = await createWorktree(git, other, { source: { name: "team/up/feature", scope: "remote" }, path: `${base}/remote-slash-wt` });
  assert.equal(slashed.ok, true, slashed.err);
  assert.equal(slashed.branch, "feature");
  assert.equal(upstreamOf(other, "feature"), "team/up/feature");

  // The local branch is there already (one commit ahead of origin/feature here): that one is
  // checked out as it is, and its upstream is left alone.
  const { repo: ahead } = setup("remote-existing");
  sh(ahead, "git checkout -q feature && echo 4 > a && git commit -q -am four && git checkout -q main");
  const at = rev(ahead, "refs/heads/feature");
  const kept = await createWorktree(git, ahead, { source: { name: "origin/feature", scope: "remote" }, path: `${base}/remote-existing-wt` });
  assert.equal(kept.ok, true, kept.err);
  assert.equal(branchAt(`${base}/remote-existing-wt`), "feature");
  assert.equal(rev(ahead, "refs/heads/feature"), at);
  assert.equal(upstreamOf(ahead, "feature"), "");

  // ... and another worktree has it checked out: git refuses, as for a local source.
  const again = await createWorktree(git, ahead, { source: { name: "origin/feature", scope: "remote" }, path: `${base}/remote-existing-again` });
  assert.equal(again.ok, false);
  assert.equal(again.code, 128);
  assert.equal(existsSync(`${base}/remote-existing-again`), false);
}

// The location: what is asked for must be a full path; an existing folder with files is
// refused by git.
{
  const { repo } = setup("location");
  worded(await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, path: "" }), "worktree.needPath");
  worded(await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, path: "relative/dir" }), "worktree.pathNotFull");
  worded(await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, path: "~/wt" }), "worktree.pathNotFull");
  worded(await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, newBranch: "bad name", path: `${base}/location-bad` }), "log.invalidBranchName");
  assert.equal(existsSync(`${base}/location-bad`), false);
  worded(await createWorktree(git, repo, { source: null, path: `${base}/location-none` }), "worktree.needSource");
  const full = `${base}/location-full`;
  mkdirSync(full);
  sh(full, "echo x > keep");
  const r = await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, path: full });
  assert.equal(r.ok, false);
  assert.ok(r.err);
  assert.equal(sh(full, "ls").trim(), "keep");
}

// The folder name a branch gets, as Herdr's own New worktree names it (branch_to_path_slug
// in Herdr's src/worktree.rs, with the cases of its test): ASCII letters and digits,
// lowercased; any run of anything else one dash; no dash at either end; "worktree" when
// nothing is left.
assert.equal(pathSlug("worktree/brave-river"), "worktree-brave-river");
assert.equal(pathSlug("issue/137 Worktree Spaces"), "issue-137-worktree-spaces");
assert.equal(pathSlug("///"), "worktree");
assert.equal(pathSlug("Feature/Login"), "feature-login");
assert.equal(pathSlug("fix_a.b--c"), "fix-a-b-c");
assert.equal(pathSlug("한글/브랜치"), "worktree");
// Only ASCII letters count: letters whose lower case is ASCII (the Kelvin sign, a dotted
// capital I) are not ones.
assert.equal(pathSlug("\u212Aelvin"), "elvin");
assert.equal(pathSlug("\u0130x"), "x");

// Where worktrees go: Herdr's settings.json `worktrees.directory`, "~" the home folder of
// the space's machine; Herdr's default when the file or the key isn't there. A file that
// can't be read, isn't JSON or holds a value outside the rule gives no folder and says why.
{
  const file = "/app/settings.json", home = "/home/me";
  assert.equal(DEFAULT_WORKTREES, "~/.herdr/worktrees");
  assert.deepEqual(worktreesRoot({ state: "missing", file }, home), { ok: true, root: "/home/me/.herdr/worktrees" });
  assert.deepEqual(worktreesRoot({ state: "ok", file, value: {} }, home), { ok: true, root: "/home/me/.herdr/worktrees" });
  assert.deepEqual(worktreesRoot({ state: "ok", file, value: { worktrees: {} } }, home), { ok: true, root: "/home/me/.herdr/worktrees" });
  assert.deepEqual(worktreesRoot({ state: "ok", file, value: { worktrees: { directory: "~/worktree" } } }, home), { ok: true, root: "/home/me/worktree" });
  assert.deepEqual(worktreesRoot({ state: "ok", file, value: { worktrees: { directory: "~" } } }, "/home/me/"), { ok: true, root: "/home/me" });
  assert.deepEqual(worktreesRoot({ state: "ok", file, value: { worktrees: { directory: "/srv/wt//" } } }, home), { ok: true, root: "/srv/wt" });
  assert.deepEqual(worktreesRoot({ state: "ok", file, value: { worktrees: { directory: "/" } } }, home), { ok: true, root: "/" });
  worded(worktreesRoot({ state: "error", file, err: "EACCES" }, home), "worktree.settingsUnread");
  assert.match(worktreesRoot({ state: "error", file, err: "EACCES" }, home).err, /EACCES/);
  worded(worktreesRoot({ state: "broken", file }, home), "worktree.settingsBroken");
  for (const worktrees of ["~/x", { directory: "" }, { directory: "  " }, { directory: 3 }, { directory: "rel/dir" }, { directory: "~me/x" }]) {
    worded(worktreesRoot({ state: "ok", file, value: { worktrees } }, home), "worktree.settingsBadDir");
  }
  // The home folder isn't known (the machine didn't say): only a "~" folder needs it.
  worded(worktreesRoot({ state: "ok", file, value: { worktrees: { directory: "~/wt" } } }, null), "worktree.noHome");
  assert.deepEqual(worktreesRoot({ state: "ok", file, value: { worktrees: { directory: "/srv/wt" } } }, null), { ok: true, root: "/srv/wt" });
}

// The suggested location: <root>/<the main repository's folder name>/<slug>, then -2, -3, …
// past a folder that is there (a file or a dangling link too) or a path git still has a
// worktree registered at, even one whose folder is gone. From a linked worktree too.
{
  const { repo } = setup("place");
  const root = `${base}/place-root`;
  const names = async (dir) => (existsSync(dir) ? readdirSync(dir) : []);
  let place = await worktreePlace(git, repo, root, names);
  assert.equal(place.ok, true, place.err);
  assert.equal(place.folder, `${root}/place`);
  assert.equal(worktreePath(place, "Feature/Login"), `${root}/place/feature-login`);
  assert.equal(worktreePath(place, ""), "");

  mkdirSync(`${root}/place/feature`, { recursive: true });
  sh(repo, `git worktree add -q ${root}/place/feature-2 feature`);
  rmSync(`${root}/place/feature-2`, { recursive: true, force: true });
  symlinkSync(`${base}/nowhere`, `${root}/place/feature-3`);
  place = await worktreePlace(git, repo, root, names);
  assert.equal(worktreePath(place, "feature"), `${root}/place/feature-4`);
  assert.equal(worktreePath(place, "other"), `${root}/place/other`);

  // From a linked worktree: still the main repository's name.
  sh(repo, `git worktree add -q ${base}/place-linked main~1`);
  place = await worktreePlace(git, `${base}/place-linked`, `${root}/`, names);
  assert.equal(place.folder, `${root}/place`);

  // The folder's names can't be read: that failure, not a path that may be taken.
  const unread = await worktreePlace(git, repo, root, async () => { throw new Error("ssh: connect to host box port 22: Operation timed out"); });
  assert.equal(unread.ok, false);
  assert.match(unread.err, /timed out/);
  const outside = await worktreePlace(git, base, root, names);
  assert.equal(outside.ok, false);
}

// The source list: local branches, then remote ones (no remote HEAD), each with the
// worktree that has it checked out.
{
  const { repo } = setup("sources");
  sh(repo, `git worktree add -q ${base}/sources-feature feature`);
  const r = await worktreeSources(git, repo);
  assert.equal(r.ok, true, r.err);
  // A remote branch is checked out as the local branch of its name: it carries that one's
  // worktree.
  assert.deepEqual(r.branches, [
    { name: "feature", scope: "local", checkedOut: `${base}/sources-feature` },
    { name: "main", scope: "local", checkedOut: repo },
    { name: "origin/feature", scope: "remote", local: "feature", checkedOut: `${base}/sources-feature` },
    { name: "origin/main", scope: "remote", local: "main", checkedOut: repo },
  ]);
  assert.equal(r.current, "main");
  // The dialog warns that a source is checked out elsewhere only when it would be
  // checked out itself: with New branch on it is only where the new branch starts (the
  // new-branch case above makes one from the checked-out main).
  const [feature, main, remote] = r.branches;
  assert.equal(sourceTaken(feature, { newBranch: false }), true);
  assert.equal(sourceTaken(main, { newBranch: false }), true);
  assert.equal(sourceTaken(main, { newBranch: true }), false);
  assert.equal(sourceTaken(remote, { newBranch: false }), true);
  assert.equal(sourceTaken(remote, { newBranch: true }), false);
  assert.equal(sourceTaken({ name: "origin/x", scope: "remote", local: "x", checkedOut: null }, { newBranch: false }), false);
  assert.equal(sourceTaken(null, { newBranch: false }), false);
  sh(repo, "git checkout -q --detach");
  assert.equal((await worktreeSources(git, repo)).current, null);
  // git can't say which branch HEAD is on (the machine went out of reach): that failure
  // comes back, not a list that starts on another branch.
  sh(repo, "git checkout -q main");
  const cut = makeGit((cmd, args, opts) => (args.includes("symbolic-ref") ? Promise.reject(new Error("`herdr.exec`: box is unreachable: cannot reach box: ssh: connect to host box port 22: Operation timed out")) : exec(cmd, args, opts)), null);
  const unread = await worktreeSources(cut, repo);
  assert.deepEqual([unread.ok, unread.code, unread.branches, unread.current], [false, -1, undefined, undefined]);
  assert.match(unread.err, /unreachable/);
  // A tag of the branch's name doesn't change the name, so the dialog still starts on it.
  sh(repo, "git checkout -q main && git tag main");
  assert.equal((await worktreeSources(git, repo)).current, "main");
}

// Checkout Tag or Revision: a tag, a branch or a hash leaves HEAD detached at that
// commit; a name nothing has is refused and HEAD stays.
{
  const { repo } = setup("checkout-ref");
  let r = await checkoutRef(git, repo, "v1");
  assert.equal(r.ok, true, r.err);
  assert.equal(branchAt(repo), "");
  assert.equal(rev(repo, "HEAD"), rev(repo, "v1^{commit}"));

  r = await checkoutRef(git, repo, " feature ");
  assert.equal(r.ok, true, r.err);
  assert.equal(branchAt(repo), "", "a branch name detaches too");
  assert.equal(rev(repo, "HEAD"), rev(repo, "feature"));

  r = await checkoutRef(git, repo, rev(repo, "main").slice(0, 8));
  assert.equal(r.ok, true, r.err);
  assert.equal(rev(repo, "HEAD"), rev(repo, "main"));

  const at = rev(repo, "HEAD");
  worded(await checkoutRef(git, repo, "nope"), "worktree.unknownRef");
  worded(await checkoutRef(git, repo, "--force"), "worktree.unknownRef");
  worded(await checkoutRef(git, repo, ""), "worktree.enterRef");
  assert.equal(rev(repo, "HEAD"), at);
}

console.log("ok");
