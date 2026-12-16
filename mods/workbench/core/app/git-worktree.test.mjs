// node git-worktree.test.mjs: New Worktree (an existing branch, a new branch, a branch
// another worktree has checked out, the location) and Checkout Tag or Revision, against
// throwaway repositories whose remote is a local bare repository (no app, no network).
// Every check reads the repositories back with git.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { makeGit } from "../../adapters/out/git.js";
import { createWorktree, worktreeSources, worktreePath, worktreePlace, worktreesRoot, pathSlug, checkoutRef, sourceTaken, DEFAULT_WORKTREES } from "./git-worktree.js";
import { folderPlace, pathTaken } from "../../adapters/out/worktree-folder.js";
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

// The remote branch's local name and whether it is there come from git: when either read
// fails, nothing is written (a guess could check out or make an unrelated branch).
{
  const { repo, remote } = setup("remote-unread");
  sh(repo, `git remote add team/up ${remote} && git fetch -q team/up && git branch -q -D feature && git branch -q up/feature main`);
  const failing = (fails) => {
    let writes = 0;
    const g = Object.assign(async (root, args, o) => { writes++; return git(root, args, o); }, {
      read: async (root, args) => (fails(args) ? { ok: false, code: 128, out: "", err: "fatal: read failed" } : git.read(root, args)),
    });
    return { g, writes: () => writes };
  };
  const path = `${base}/remote-unread-wt`;
  const source = { name: "team/up/feature", scope: "remote" };
  const noRemotes = failing((args) => args[0] === "remote");
  const a = await createWorktree(noRemotes.g, repo, { source, path });
  assert.equal(a.ok, false);
  assert.match(a.err, /read failed/);
  const noRef = failing((args) => args[0] === "rev-parse" && args.some((s) => s.startsWith("refs/heads/")));
  const b = await createWorktree(noRef.g, repo, { source, path });
  assert.equal(b.ok, false);
  assert.match(b.err, /read failed/);
  assert.equal(noRemotes.writes() + noRef.writes(), 0);
  assert.equal(existsSync(path), false);
  assert.equal(rev(repo, "refs/heads/feature"), "");
}

// The location: what is asked for must be a full path; an existing folder with files is
// refused by git.
{
  const { repo } = setup("location");
  worded(await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, path: "" }), "worktree.needPath");
  worded(await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, path: "relative/dir" }), "worktree.pathNotFull");
  worded(await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, path: "~/wt" }), "worktree.pathNotFull");
  // A drive path for a repository that isn't on Windows: git would make it inside the repository.
  worded(await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, path: "C:/Dev/wt" }), "worktree.pathNotFull");
  assert.equal(existsSync(`${repo}/C:`), false);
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

// The folder name a branch gets, as Herdr names it when it makes a worktree: Unicode
// letters, combining marks, digits, ".", "_" and "-" stay, case kept, after NFC; each run
// of anything else is one dash; no dash at either end. A name with nothing left is
// "branch-" and the 32-bit FNV-1a hash of its code points, 8 hex digits.
assert.equal(pathSlug("worktree/brave-river"), "worktree-brave-river");
assert.equal(pathSlug("Feature/Login"), "Feature-Login");
assert.equal(pathSlug("issue/137 Worktree Spaces"), "issue-137-Worktree-Spaces");
assert.equal(pathSlug("fix_a.b--c"), "fix_a.b--c");
assert.equal(pathSlug("한글/브랜치"), "한글-브랜치");
assert.equal(pathSlug("/-feature-/"), "feature");
assert.equal(pathSlug("a@{b}"), "a-b");
assert.equal(pathSlug("cafe\u0301"), "caf\u00e9");
// NFC maps the Kelvin sign to the letter K.
assert.equal(pathSlug("\u212Aelvin"), "Kelvin");
assert.equal(pathSlug("///"), "branch-1d37d324");
assert.equal(pathSlug("@@@"), "branch-d06525f7");

// Where worktrees go: Herdr's settings.json `worktrees.directory`, "~" the home folder of
// the space's machine; Herdr's default when the file, the key or its value isn't there. A
// file that can't be read or isn't JSON, a value that isn't a non-empty full path, and a
// Windows path for a machine that isn't Windows give no folder and say why.
{
  const file = "/app/settings.json", home = "/home/me";
  const text = (value) => ({ state: "ok", file, text: JSON.stringify(value) });
  assert.equal(DEFAULT_WORKTREES, "~/.herdr/worktrees");
  assert.deepEqual(worktreesRoot({ state: "missing", file }, home), { ok: true, root: "/home/me/.herdr/worktrees" });
  for (const value of [{}, { worktrees: {} }, { worktrees: { directory: null } }]) {
    assert.deepEqual(worktreesRoot(text(value), home), { ok: true, root: "/home/me/.herdr/worktrees" }, JSON.stringify(value));
  }
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "~/worktree" } }), home), { ok: true, root: "/home/me/worktree" });
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "~" } }), "/home/me/"), { ok: true, root: "/home/me" });
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "/srv/wt//" } }), home), { ok: true, root: "/srv/wt" });
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "~\\wt" } }), home), { ok: true, root: "/home/me/wt" });
  worded(worktreesRoot({ state: "error", file, err: "EACCES" }, home), "worktree.settingsUnread");
  assert.match(worktreesRoot({ state: "error", file, err: "EACCES" }, home).err, /EACCES/);
  for (const broken of ["", "  \n", "{", "{\"worktrees\": }"]) {
    worded(worktreesRoot({ state: "ok", file, text: broken }, home), "worktree.settingsBroken");
  }
  for (const directory of ["", "  ", 3, "rel/dir", "~me/x"]) {
    worded(worktreesRoot(text({ worktrees: { directory } }), home), "worktree.settingsBadDir");
  }
  // A drive path is a folder on Windows only: on another machine git would take it as a
  // folder inside the repository.
  worded(worktreesRoot(text({ worktrees: { directory: "C:/Dev/wt" } }), home), "worktree.settingsNotWindows");
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "C:\\Dev\\wt\\" } }), "C:/Users/me"), { ok: true, root: "C:/Dev/wt" });
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "~/wt" } }), "C:\\Users\\me"), { ok: true, root: "C:/Users/me/wt" });
  // The home folder isn't known (the machine didn't say): a "~" folder needs it, and a
  // drive path needs to know the machine is Windows.
  worded(worktreesRoot(text({ worktrees: { directory: "~/wt" } }), null), "worktree.noHome");
  worded(worktreesRoot(text({ worktrees: { directory: "C:/wt" } }), null), "worktree.noHome");
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "/srv/wt" } }), null), { ok: true, root: "/srv/wt" });
}

// The suggested location: <root>/<the main repository's folder name>/<slug>, then -2, -3, …
// past a name the machine's file system says is there (a file or a dangling link too; on a
// case-insensitive volume a name in another case) or a path git still has a worktree
// registered at, even one whose folder is gone, compared through the folder's real path.
{
  const { repo } = setup("place");
  const root = `${base}/place-root`;
  const run = (cmd, args) => exec(cmd, args);
  const probe = (folder) => folderPlace(run, folder);
  const taken = (path) => pathTaken(run, path);
  const pathOf = async (place, branch) => {
    const r = await worktreePath(place, branch, taken);
    assert.equal(r.ok, true, r.err);
    return r.path;
  };
  // No folder yet: nothing in it is taken.
  let place = await worktreePlace(git, repo, root, probe);
  assert.equal(place.ok, true, place.err);
  assert.equal(place.folder, `${root}/place`);
  assert.equal(await pathOf(place, "Feature/Login"), `${root}/place/Feature-Login`);
  assert.equal(await pathOf(place, ""), "");

  mkdirSync(`${root}/place/feature`, { recursive: true });
  sh(repo, `git worktree add -q ${root}/place/feature-2 feature`);
  rmSync(`${root}/place/feature-2`, { recursive: true, force: true });
  symlinkSync(`${base}/nowhere`, `${root}/place/feature-3`);
  place = await worktreePlace(git, repo, root, probe);
  assert.equal(await pathOf(place, "feature"), `${root}/place/feature-4`);
  assert.equal(await pathOf(place, "other"), `${root}/place/other`);

  // Another case of a name that is there: taken where the volume ignores case.
  mkdirSync(`${root}/place/Mixed`);
  const caseless = existsSync(`${root}/place/mixed`);
  assert.equal(await pathOf(place, "mixed"), `${root}/place/${caseless ? "mixed-2" : "mixed"}`);

  // Reached through a link: git keeps the real path of a worktree whose folder is gone.
  symlinkSync(root, `${base}/place-link`);
  sh(repo, `git worktree add -q ${base}/place-link/place/gone feature~1`);
  rmSync(`${root}/place/gone`, { recursive: true, force: true });
  place = await worktreePlace(git, repo, `${base}/place-link`, probe);
  assert.equal(place.folder, `${base}/place-link/place`);
  assert.equal(await pathOf(place, "gone"), `${base}/place-link/place/gone-2`);

  // From a linked worktree: still the main repository's name.
  sh(repo, `git worktree add -q ${base}/place-linked main~1`);
  place = await worktreePlace(git, `${base}/place-linked`, `${root}/`, probe);
  assert.equal(place.folder, `${root}/place`);

  // A repository kept bare beside its worktrees (<project>/.bare) is named after the project.
  const project = `${base}/bare-project`;
  sh(base, `git clone -q --bare ${repo} ${project}/.bare && git -C ${project}/.bare worktree add -q ${project}/main main`);
  place = await worktreePlace(git, `${project}/main`, root, probe);
  assert.equal(place.folder, `${root}/bare-project`);

  // The folder is a file, or a folder on the way can't be entered: why, and no place.
  writeFileSync(`${base}/place-file`, "x");
  const file = await worktreePlace(git, repo, `${base}/place-file`, probe);
  worded(file, "worktree.placeNotFolder");
  if (process.getuid?.() !== 0) {
    mkdirSync(`${base}/place-shut/inner`, { recursive: true });
    chmodSync(`${base}/place-shut`, 0o000);
    try { worded(await worktreePlace(git, repo, `${base}/place-shut/inner`, probe), "worktree.placeShut"); }
    finally { chmodSync(`${base}/place-shut`, 0o755); }
  }

  // The machine can't be asked: that failure, not a path that may be taken.
  const unread = await worktreePlace(git, repo, root, async () => { throw new Error("ssh: connect to host box port 22: Operation timed out"); });
  assert.equal(unread.ok, false);
  assert.match(unread.err, /timed out/);
  const lost = await worktreePath(await worktreePlace(git, repo, root, probe), "feature", async () => { throw new Error("exec lost"); });
  assert.equal(lost.ok, false);
  assert.match(lost.err, /exec lost/);
  const outside = await worktreePlace(git, base, root, probe);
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
