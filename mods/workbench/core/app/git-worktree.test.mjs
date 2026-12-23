// node git-worktree.test.mjs: New Worktree (an existing branch, a new branch, a branch
// another worktree has checked out, the location) and Checkout Tag or Revision, against
// throwaway repositories whose remote is a local bare repository (no app, no network).
// Every check reads the repositories back with git.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { makeGit } from "../../adapters/out/git.js";
import { createWorktree, sourceOnRemote, setupFacts, worktreeSources, worktreePath, worktreeFolder, repositoryName, worktreesRoot, pathSlug, checkoutRef, sourceTaken, DEFAULT_WORKTREES } from "./git-worktree.js";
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

// A new branch asked to track the remote branch it starts at: git records that upstream, also in
// a repository told never to set one by itself, and in a clone that follows main alone, whose
// remote doesn't name the branch among those it fetches.
{
  const tracked = (repo, branch) => [`branch.${branch}.remote`, `branch.${branch}.merge`].map((key) => sh(repo, `git config --get ${key} || true`).trim());
  const { repo, remote } = setup("upstream");
  sh(repo, "git branch -q -D feature && git config branch.autoSetupMerge false");
  const single = `${base}/upstream-single`;
  sh(base, `git clone -q --single-branch --branch main file://${remote} ${single}`);
  sh(single, "git config user.email t@t && git config user.name t && git fetch -q origin +refs/heads/feature:refs/remotes/origin/feature");
  for (const at of [repo, single]) {
    const path = `${at}-wt`;
    const r = await createWorktree(git, at, { source: { name: "origin/feature", scope: "remote" }, newBranch: "feature", upstream: { remote: "origin", branch: "feature" }, path });
    assert.equal(r.ok, true, r.err);
    assert.equal(branchAt(path), "feature");
    assert.equal(rev(path, "HEAD"), rev(at, "refs/remotes/origin/feature"));
    assert.deepEqual(tracked(at, "feature"), ["origin", "refs/heads/feature"], at);
  }
  assert.equal(upstreamOf(repo, "feature"), "origin/feature");
  assert.equal(sh(single, "git config --get-all remote.origin.fetch").trim(), "+refs/heads/main:refs/remotes/origin/main", "the clone goes on following main alone");
  // A plain push from there goes to that branch.
  sh(`${single}-wt`, "echo pushed > a && git commit -q -am pushed && git push -q");
  assert.equal(rev(remote, "refs/heads/feature"), rev(`${single}-wt`, "HEAD"));

  // An upstream that isn't where the new branch starts, or with no new branch, makes nothing.
  const before = worktrees(repo), heads = sh(repo, "git for-each-ref refs/heads/");
  const path = `${base}/upstream-no`;
  for (const args of [
    { source: { name: "origin/feature", scope: "remote" }, newBranch: "other", upstream: { remote: "origin", branch: "main" } },
    { source: { name: "main", scope: "local" }, newBranch: "other", upstream: { remote: "origin", branch: "main" } },
    { source: { name: "origin/feature", scope: "remote" }, upstream: { remote: "origin", branch: "feature" } },
  ]) worded(await createWorktree(git, repo, { ...args, path }), "worktree.badUpstream");
  assert.deepEqual(worktrees(repo), before);
  assert.equal(sh(repo, "git for-each-ref refs/heads/"), heads);
}

// Where a worktree for a remote's branch starts (sourceOnRemote): at the remote branch when no
// local branch has its name; else at that local branch, left where it is, with how far the two
// are apart. A remote branch that isn't there gives no source.
{
  const { repo } = setup("on-remote");
  const at = { remote: "origin", branch: "feature" };
  const same = await sourceOnRemote(git, repo, at);
  assert.deepEqual([same.ok, same.source.name, same.source.scope, same.source.checkedOut, same.apart], [true, "feature", "local", null, { ahead: 0, behind: 0 }]);

  // Two commits here the remote lacks, one there this lacks; checked out in another worktree.
  const own = `${base}/on-remote-own`;
  sh(repo, `git worktree add -q ${own} feature`);
  sh(own, "git reset -q --hard HEAD~1 && echo x > b && git add b && git commit -q -m x && echo y > b && git commit -q -am y");
  const tip = rev(repo, "refs/heads/feature");
  const apart = await sourceOnRemote(git, repo, at);
  assert.deepEqual([apart.source.checkedOut, apart.apart], [own, { ahead: 2, behind: 1 }]);
  assert.equal(rev(repo, "refs/heads/feature"), tip, "the local branch stays where it is");

  // The count can't be read: the source is still known, and the failure isn't taken for "same".
  const cut = makeGit((cmd, args, opts) => (args.includes("rev-list") ? Promise.reject(new Error("no answer")) : exec(cmd, args, opts)), null);
  const unread = await sourceOnRemote(cut, repo, at);
  assert.deepEqual([unread.ok, unread.source.name, unread.apart.ahead], [true, "feature", undefined]);
  assert.match(unread.apart.err, /no answer/);

  sh(repo, `git worktree remove --force ${own} && git branch -q -D feature`);
  const fresh = await sourceOnRemote(git, repo, at);
  assert.deepEqual([fresh.ok, fresh.source.name, fresh.source.scope, fresh.apart], [true, "origin/feature", "remote", null]);

  // No such remote branch: no source, even with a local branch of that name.
  sh(repo, "git branch -q nowhere");
  worded(await sourceOnRemote(git, repo, { remote: "origin", branch: "nowhere" }), "worktree.notFetched");
}

// What a local branch of the pull request's name tracks, when that is another branch than the pull
// request's: another repository's, another name's or a local one, also with nothing fetched of it.
// None for a branch that tracks nothing or the pull request's, by whichever remote or address.
{
  const { repo } = setup("tracks-other");
  const at = { remote: "origin", branch: "feature", headRepo: "octo-org/demo" };
  sh(repo, `git remote add fork https://github.com/mona/demo.git && git remote add again git@github.com:Octo-Org/demo.git && git config branch.feature.merge refs/heads/feature`);
  const tracks = async (remote, merge = "refs/heads/feature") => {
    sh(repo, `git config branch.feature.remote '${remote}' && git config branch.feature.merge ${merge}`);
    const r = await sourceOnRemote(git, repo, at);
    assert.deepEqual([r.ok, r.source.scope], [true, "local"]);
    return r.tracks;
  };
  for (const remote of ["origin", "again", "https://github.com/octo-org/demo"]) assert.equal(await tracks(remote), null, remote);
  assert.deepEqual(await tracks("fork"), { remote: "fork", branch: "feature" });
  assert.deepEqual(await tracks("https://github.com/hubot/demo"), { remote: "https://github.com/hubot/demo", branch: "feature" });
  assert.deepEqual(await tracks("origin", "refs/heads/develop"), { remote: "origin", branch: "develop" });
  assert.deepEqual(await tracks(".", "refs/heads/main"), { remote: null, branch: "main" });

  // git can't say: not taken for a branch that tracks nothing.
  const cut = makeGit((cmd, args, opts) => (args.includes("branch.feature.remote") ? Promise.reject(new Error("no answer")) : exec(cmd, args, opts)), null);
  assert.match((await sourceOnRemote(cut, repo, at)).tracks.err, /no answer/);

  sh(repo, "git config --unset branch.feature.remote && git config --unset branch.feature.merge");
  assert.equal((await sourceOnRemote(git, repo, at)).tracks, null);
  sh(repo, "git branch -q -D feature");
  assert.equal((await sourceOnRemote(git, repo, at)).tracks, null, "the remote branch itself");
}

// A local branch gone since it was picked: git would take a remote branch or a tag of that name
// for it, so nothing is made. Not being able to tell isn't the same as gone.
{
  const { repo, remote } = setup("source-gone");
  const path = `${base}/source-gone-wt`, make = (run = git) => createWorktree(run, repo, { source: { name: "feature", scope: "local" }, path });
  const cut = makeGit((cmd, args, opts) => (args.some((arg) => arg.startsWith("refs/heads/feature")) ? Promise.reject(new Error("no answer")) : exec(cmd, args, opts)), null);
  const unread = await make(cut);
  assert.deepEqual([unread.ok, unread.msg], [false, undefined]);
  assert.match(unread.err, /no answer/);

  sh(repo, `git remote add fork ${remote} && git fetch -q fork && git config checkout.defaultRemote fork && git branch -q -D feature`);
  const before = worktrees(repo), heads = sh(repo, "git for-each-ref refs/heads/");
  worded(await make(), "worktree.sourceGone");
  sh(repo, "git tag feature v1 && git remote remove fork && git remote remove origin");
  worded(await make(), "worktree.sourceGone");
  assert.deepEqual([worktrees(repo), sh(repo, "git for-each-ref refs/heads/"), existsSync(path)], [before, heads, false]);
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

// A remote branch with no new branch: a detached HEAD at its commit, as git checks out any
// ref that isn't a local branch. No local branch is made, and a local branch of the same
// name, here one commit ahead and checked out in another worktree, is not checked out.
{
  const { repo } = setup("remote-detached");
  const heads = () => sh(repo, "git for-each-ref --format='%(refname) %(objectname)' refs/heads/");
  const path = `${base}/remote-detached-wt`;
  sh(repo, "git branch -q -D feature");
  const before = heads();
  const r = await createWorktree(git, repo, { source: { name: "origin/feature", scope: "remote" }, path });
  assert.equal(r.ok, true, r.err);
  assert.equal(r.branch, null);
  assert.equal(branchAt(path), "", "a detached HEAD");
  assert.equal(rev(path, "HEAD"), rev(repo, "refs/remotes/origin/feature"));
  assert.equal(heads(), before, "no local branch is made");

  const { repo: ahead } = setup("remote-detached-local");
  sh(ahead, `git checkout -q feature && echo 4 > a && git commit -q -am four && git checkout -q main && git worktree add -q ${base}/remote-detached-local-own feature`);
  const aheadHeads = () => sh(ahead, "git for-each-ref --format='%(refname) %(objectname)' refs/heads/");
  const aheadBefore = aheadHeads();
  const other = `${base}/remote-detached-local-wt`;
  const kept = await createWorktree(git, ahead, { source: { name: "origin/feature", scope: "remote" }, path: other });
  assert.equal(kept.ok, true, kept.err);
  assert.equal(kept.branch, null);
  assert.equal(branchAt(other), "", "the local branch of the same name is not checked out");
  assert.equal(rev(other, "HEAD"), rev(ahead, "refs/remotes/origin/feature"));
  assert.notEqual(rev(other, "HEAD"), rev(ahead, "refs/heads/feature"));
  assert.equal(aheadHeads(), aheadBefore);
}

// A local branch may be named as a remote branch's full ref is ("refs/remotes/origin/feature"):
// the remote branch chosen is still the one checked out, as a detached HEAD.
{
  const { repo } = setup("remote-namesake");
  sh(repo, "git update-ref refs/heads/refs/remotes/origin/feature main");
  const path = `${base}/remote-namesake-wt`;
  const r = await createWorktree(git, repo, { source: { name: "origin/feature", scope: "remote" }, path });
  assert.equal(r.ok, true, r.err);
  assert.equal(branchAt(path), "", "a detached HEAD");
  assert.equal(rev(path, "HEAD"), sh(repo, "git for-each-ref --format='%(objectname)' refs/remotes/origin/feature").trim());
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

// A path typed from a drive or a share is handed to git as is, with no question to the
// machine: a Windows machine with no sh can't tell its home folder, and a worktree is made
// there all the same. A Windows repository on a share is "//server/share/repo" in git's form.
{
  const calls = [];
  const fake = Object.assign(async (_root, args) => { calls.push(args); return { ok: true, code: 0, out: "", err: "" }; }, {
    read: async () => ({ ok: true, code: 0, out: "", err: "" }),
  });
  const source = { name: "feature", scope: "local" };
  for (const path of ["C:/Dev/topic", "C:\\Dev\\topic", "\\\\server\\share\\topic"]) {
    const r = await createWorktree(fake, "//server/share/repo", { source, path });
    assert.equal(r.ok, true, r.err);
    assert.deepEqual(calls.at(-1).slice(-2), [path, "feature"]);
  }
}

// git makes the new branch before it finds the location taken, and leaves it: the result
// says so, with the branch (and what it tracks), and that the repository changed, so the
// screens read it again. A new branch from a local one tracks it when
// branch.autoSetupMerge is "always".
{
  const { repo } = setup("left");
  const full = `${base}/left-full`;
  mkdirSync(full);
  writeFileSync(`${full}/keep`, "x");
  const made = await createWorktree(git, repo, { source: { name: "main", scope: "local" }, newBranch: "topic", path: full });
  worded(made, "worktree.leftBranch");
  assert.equal(made.changed, true);
  assert.equal(made.msg.args.branch, "topic");
  assert.equal(rev(repo, "refs/heads/topic"), rev(repo, "main"));

  sh(repo, "git config branch.autoSetupMerge always");
  const tracked = await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, newBranch: "tracked", path: full });
  worded(tracked, "worktree.leftTracking");
  assert.equal(tracked.changed, true);
  assert.deepEqual([tracked.msg.args.branch, tracked.msg.args.upstream], ["tracked", "feature"]);
  assert.equal(upstreamOf(repo, "tracked"), "feature");

  // The upstream said is the one git saved: with the config locked, git makes the branch
  // and can't record what it tracks.
  const { repo: locked } = setup("left-lock");
  sh(locked, "git config branch.autoSetupMerge always");
  writeFileSync(`${locked}/.git/config.lock`, "");
  const untracked = await createWorktree(git, locked, { source: { name: "feature", scope: "local" }, newBranch: "topic", path: `${base}/left-lock-wt` });
  worded(untracked, "worktree.leftBranch");
  assert.equal(untracked.changed, true);
  assert.equal(untracked.msg.args.branch, "topic");
  assert.equal(upstreamOf(locked, "topic"), "");
  assert.equal(worktrees(locked).length, 1);
}

// git may fail after it has made the worktree (a post-checkout hook that exits 1): the
// worktree is there, on its branch, so it is reported made, with git's words, and the
// space opens on it. The same location asked for again is git's failure as it is.
{
  const { repo } = setup("hook");
  const hook = `${repo}/.git/hooks/post-checkout`;
  writeFileSync(hook, "#!/bin/sh\necho hook-said-no >&2\nexit 1\n");
  chmodSync(hook, 0o755);
  for (const [path, request, branch] of [
    [`${base}/hook-feature`, { source: { name: "feature", scope: "local" } }, "feature"],
    [`${base}/hook-topic`, { source: { name: "main", scope: "local" }, newBranch: "topic" }, "topic"],
  ]) {
    const r = await createWorktree(git, repo, { ...request, path });
    assert.equal(r.ok, true, r.err);
    assert.equal(r.msg?.key, "worktree.madeWithError");
    assert.equal(en(r.msg.key, r.msg.args), r.err);
    assert.notEqual(ko(r.msg.key, r.msg.args), r.msg.key);
    assert.match(r.err, /hook-said-no/);
    assert.deepEqual([r.path, r.branch, branchAt(path)], [path, branch, branch]);
    assert.ok(worktrees(repo).includes(path));
  }
  const again = await createWorktree(git, repo, { source: { name: "main", scope: "local" }, newBranch: "other", path: `${base}/hook-feature` });
  assert.equal(again.ok, false);
  assert.notEqual(again.msg?.key, "worktree.madeWithError");
}

// The worktree a failed add left is known by the location asked for, whatever is checked out
// there: a remote branch's detached HEAD, a location through a link, and one whose folder is
// written in another case where the disk takes both for one.
{
  const { repo } = setup("hook-place");
  const hook = `${repo}/.git/hooks/post-checkout`;
  writeFileSync(hook, "#!/bin/sh\necho hook-said-no >&2\nexit 1\n");
  chmodSync(hook, 0o755);
  mkdirSync(`${base}/hook-real`);
  symlinkSync(`${base}/hook-real`, `${base}/hook-link`);
  mkdirSync(`${base}/Hook-Case`);
  for (const [path, request, branch] of [
    [`${base}/hook-remote`, { source: { name: "origin/feature", scope: "remote" } }, null],
    [`${base}/hook-link/feature`, { source: { name: "feature", scope: "local" } }, "feature"],
    [`${base}/hook-case`, { source: { name: "main", scope: "local" }, newBranch: "cased" }, "cased"],
  ]) {
    const r = await createWorktree(git, repo, { ...request, path });
    assert.equal(r.ok, true, r.err);
    assert.equal(r.msg?.key, "worktree.madeWithError");
    assert.deepEqual([r.path, r.branch, branchAt(path)], [path, branch, branch ?? ""]);
  }
}

// Another git client checking the branch out at another location just before the add: git
// refuses the add, and the other client's worktree isn't taken for the one asked for.
{
  const { repo } = setup("raced-add");
  const path = `${base}/raced-add-mine`, theirs = `${base}/raced-add-theirs`;
  const racing = Object.assign(async (cwd, args, o) => {
    if (args[0] === "worktree") sh(repo, `git worktree add -q ${theirs} feature`);
    return git(cwd, args, o);
  }, { read: git.read });
  const r = await createWorktree(racing, repo, { source: { name: "feature", scope: "local" }, path });
  assert.equal(r.ok, false);
  assert.match(r.err, /raced-add-theirs/);
  assert.equal(existsSync(path), false);
}

// A fetch that moves the remote branch while its worktree is checked out: the one made is still known.
{
  const { repo } = setup("moved-remote");
  const hook = `${repo}/.git/hooks/post-checkout`;
  writeFileSync(hook, "#!/bin/sh\ngit update-ref refs/remotes/origin/feature v1^{commit}\nexit 1\n");
  chmodSync(hook, 0o755);
  const r = await createWorktree(git, repo, { source: { name: "origin/feature", scope: "remote" }, path: `${base}/moved-remote-wt` });
  assert.equal(r.msg?.key, "worktree.madeWithError", r.err);
}

// Another git client making its own detached worktree, at another commit, at the location asked for
// just before the add: git refuses the add, and theirs isn't taken for the one asked for.
{
  const { repo } = setup("raced-detached");
  const path = `${base}/raced-detached-wt`;
  const racing = Object.assign(async (cwd, args, o) => {
    if (args[0] === "worktree") sh(repo, `git worktree add -q --detach ${path} v1`);
    return git(cwd, args, o);
  }, { read: git.read });
  assert.notEqual(rev(repo, "refs/remotes/origin/feature"), rev(repo, "v1^{commit}"));
  const r = await createWorktree(racing, repo, { source: { name: "origin/feature", scope: "remote" }, path });
  assert.equal(r.ok, false);
}

// Another git client making a branch of the new branch's name just before the add: git refuses
// the add. The branch is said to be there, not to be this request's.
{
  const { repo } = setup("raced-branch");
  const racing = Object.assign(async (cwd, args, o) => {
    if (args[0] === "worktree") sh(repo, "git branch topic v1");
    return git(cwd, args, o);
  }, { read: git.read });
  const r = await createWorktree(racing, repo, { source: { name: "main", scope: "local" }, newBranch: "topic", path: `${base}/raced-branch-wt` });
  worded(r, "worktree.leftBranch");
  assert.equal(r.changed, true);
  assert.equal(rev(repo, "refs/heads/topic"), rev(repo, "v1^{commit}"), "the other client's branch");
  assert.doesNotMatch(r.err, /git made/);
  assert.doesNotMatch(ko(r.msg.key, r.msg.args), /만든/);
}

// Outside Windows git takes a drive path as a folder inside the repository: the worktree is
// reported where it is, so the space opens there and the setup is told that folder.
if (process.platform !== "win32") {
  const { repo } = setup("drive");
  const r = await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, path: "C:/Dev/topic" });
  assert.equal(r.ok, true, r.err);
  assert.equal(r.path, `${repo}/C:/Dev/topic`);
  assert.equal(branchAt(r.path), "feature");
  assert.deepEqual((await setupFacts(git, { root: repo, path: r.path, branch: r.branch })).worktree, { path: r.path, branch: "feature" });
}

// The setup's event tells what the new checkout has, read once the worktree is made: a
// post-checkout hook that detaches HEAD leaves no branch. The label is the repository's name.
{
  const { repo } = setup("facts");
  const plain = `${base}/facts-plain`;
  assert.equal((await createWorktree(git, repo, { source: { name: "feature", scope: "local" }, path: plain })).ok, true);
  assert.deepEqual(await setupFacts(git, { root: repo, path: plain, branch: "feature" }), { worktree: { path: plain, branch: "feature" }, label: "facts" });
  const hook = `${repo}/.git/hooks/post-checkout`;
  writeFileSync(hook, '#!/bin/sh\ngit update-ref --no-deref HEAD "$(git rev-parse HEAD)"\n');
  chmodSync(hook, 0o755);
  const detached = `${base}/facts-detached`;
  const made = await createWorktree(git, repo, { source: { name: "main", scope: "local" }, newBranch: "topic", path: detached });
  assert.equal(made.ok, true, made.err);
  assert.equal(made.branch, "topic", "git was asked for topic");
  assert.equal(branchAt(detached), "", "the hook detached HEAD");
  assert.deepEqual(await setupFacts(git, { root: repo, path: detached, branch: made.branch }), { worktree: { path: detached, branch: null }, label: "facts" });
  // A checkout whose HEAD git can't read keeps the branch asked for; a root git can't read is
  // named by its folder.
  const none = `${base}/facts-none`;
  mkdirSync(none);
  assert.deepEqual(await setupFacts(git, { root: `${none}/`, path: none, branch: "topic" }), { worktree: { path: none, branch: "topic" }, label: "facts-none" });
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
// A slug of "." or ".." would name the repository's folder or the one above it: git takes
// "<folder>/." as the folder itself. Those get the hash too (of the branch's name, counted
// here apart from pathSlug).
const fnv = (name) => {
  let h = 2166136261n;
  for (const char of name) h = ((h ^ BigInt(char.codePointAt(0))) * 16777619n) % 4294967296n;
  return `branch-${h.toString(16).padStart(8, "0")}`;
};
assert.equal(pathSlug("///"), fnv("///"), "the counting here agrees with pathSlug's");
assert.equal(pathSlug("!.!"), fnv("!.!"));
assert.equal(pathSlug("!..!"), fnv("!..!"));
assert.equal(pathSlug("a.b"), "a.b");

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
  // A home on a share (\\server\home\me, "//server/…" in git's form) is a Windows machine's.
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "C:/wt" } }), "\\\\server\\home\\me"), { ok: true, root: "C:/wt" });
  // A share path ("\\server\share") is a Windows one too: with its "\" as "/" another machine
  // would take it for a folder at its root.
  const share = text({ worktrees: { directory: "\\\\server\\share\\wt" } });
  worded(worktreesRoot(share, home), "worktree.settingsNotWindows");
  worded(worktreesRoot(share, null), "worktree.noHome");
  for (const windows of ["C:/Users/me", "\\\\server\\home\\me"]) assert.deepEqual(worktreesRoot(share, windows), { ok: true, root: "//server/share/wt" });
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "//srv/wt" } }), home), { ok: true, root: "//srv/wt" });
  // The home folder isn't known (the machine didn't say): a "~" folder needs it, and a
  // drive path needs to know the machine is Windows.
  worded(worktreesRoot(text({ worktrees: { directory: "~/wt" } }), null), "worktree.noHome");
  worded(worktreesRoot(text({ worktrees: { directory: "C:/wt" } }), null), "worktree.noHome");
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "/srv/wt" } }), null), { ok: true, root: "/srv/wt" });
  // A home at the top of the disk: "/" is a Unix machine's, "H:/" a Windows one's.
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "~/wt" } }), "/"), { ok: true, root: "/wt" });
  assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "~" } }), "/"), { ok: true, root: "/" });
  worded(worktreesRoot(text({ worktrees: { directory: "C:/wt" } }), "/"), "worktree.settingsNotWindows");
  for (const drive of ["H:/", "H:\\"]) {
    assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "~/wt" } }), drive), { ok: true, root: "H:/wt" }, drive);
    assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "~" } }), drive), { ok: true, root: "H:/" }, drive);
    assert.deepEqual(worktreesRoot(text({ worktrees: { directory: "C:/wt" } }), drive), { ok: true, root: "C:/wt" }, drive);
  }
}

// The suggested location: <root>/<the main repository's folder name>/<slug>, worked out at
// once from the branch (no question to the machine, so the field never holds the last
// branch's path while the next one is asked about). A name that is taken is suggested all
// the same: git refuses it when Create is pressed, and its words show.
{
  const { repo } = setup("place");
  const root = `${base}/place-root`;
  const place = await worktreeFolder(git, repo, root);
  assert.equal(place.ok, true, place.err);
  assert.equal(place.folder, `${root}/place`);
  assert.equal(worktreePath(place.folder, "Feature/Login"), `${root}/place/Feature-Login`);
  assert.equal(worktreePath(place.folder, ""), "");
  assert.equal(worktreePath(null, "feature"), "", "no folder yet: no suggestion, so Create waits for a typed path");

  mkdirSync(`${root}/place/feature`, { recursive: true });
  writeFileSync(`${root}/place/feature/keep`, "x");
  const taken = worktreePath(place.folder, "feature");
  assert.equal(taken, `${root}/place/feature`);
  const r = await createWorktree(git, repo, { source: { name: "main", scope: "local" }, newBranch: "topic", path: taken });
  assert.equal(r.ok, false);
  assert.match(r.err, /feature/);

  // From a linked worktree: still the main repository's name.
  sh(repo, `git worktree add -q ${base}/place-linked main~1`);
  assert.equal((await worktreeFolder(git, `${base}/place-linked`, `${root}/`)).folder, `${root}/place`);
  // The name the setup's event carries as Herdr's label: the main repository's too, not the
  // linked worktree's folder.
  assert.deepEqual(await repositoryName(git, `${base}/place-linked`), { ok: true, code: 0, out: "", err: "", name: "place" });
  assert.equal((await repositoryName(git, repo)).name, "place");

  // A repository kept bare beside its worktrees (<project>/.bare) is named after the project.
  const project = `${base}/bare-project`;
  sh(base, `git clone -q --bare ${repo} ${project}/.bare && git -C ${project}/.bare worktree add -q ${project}/main main`);
  assert.equal((await worktreeFolder(git, `${project}/main`, root)).folder, `${root}/bare-project`);
  assert.equal((await repositoryName(git, `${project}/main`)).name, "bare-project");

  // Outside a repository: git's failure, no folder.
  assert.equal((await worktreeFolder(git, base, root)).ok, false);
  assert.equal((await repositoryName(git, base)).ok, false);
}

// The source list: local branches, then remote ones (no remote HEAD), each with the
// worktree that has it checked out.
{
  const { repo } = setup("sources");
  sh(repo, `git worktree add -q ${base}/sources-feature feature`);
  const r = await worktreeSources(git, repo);
  assert.equal(r.ok, true, r.err);
  // A remote branch is checked out as a detached HEAD: no worktree has it.
  assert.deepEqual(r.branches, [
    { name: "feature", scope: "local", checkedOut: `${base}/sources-feature` },
    { name: "main", scope: "local", checkedOut: repo },
    { name: "origin/feature", scope: "remote", local: "feature", checkedOut: null },
    { name: "origin/main", scope: "remote", local: "main", checkedOut: null },
  ]);
  assert.equal(r.current, "main");
  // The dialog warns that a source is checked out elsewhere only when it would be
  // checked out itself: with New branch on it is only where the new branch starts (the
  // new-branch case above makes one from the checked-out main).
  const [feature, main, remote] = r.branches;
  assert.equal(sourceTaken(feature, { newBranch: false }), true);
  assert.equal(sourceTaken(main, { newBranch: false }), true);
  assert.equal(sourceTaken(main, { newBranch: true }), false);
  assert.equal(sourceTaken(remote, { newBranch: false }), false);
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
