// node git-blocked.test.mjs: where a checkout goes (checkoutTarget) against throwaway
// repositories, and that git-smart.js hands out this module's functions themselves.
// blockedBy and the checkouts are tested through git-smart.js (git-smart.test.mjs).
import "../../../../tools/test-env.mjs";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { makeGit } from "../../adapters/out/git.js";
import { checkoutTarget, blockedBy, checkoutBranch, checkoutRevisionOf } from "./git-blocked.js";
import * as smart from "./git-smart.js";

// The user's own git settings stay out of every git these tests start.
process.env.GIT_CONFIG_GLOBAL = "/dev/null";
process.env.GIT_CONFIG_NOSYSTEM = "1";

const base = realpathSync(mkdtempSync(`${tmpdir()}/git-tools-blocked-`));
const exec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const sh = (cwd, cmd) => execFileSync("sh", ["-c", cmd], { cwd, encoding: "utf8" });
const git = makeGit(exec, null);

// main: a.txt. side (from main): changes a.txt.
const init = (name) => {
  const repo = `${base}/${name}`;
  mkdirSync(repo, { recursive: true });
  sh(repo, "git init -q -b main && git config user.email t@t && git config user.name t");
  writeFileSync(`${repo}/a.txt`, "a\n");
  sh(repo, "git add -A && git commit -q -m first && git checkout -q -b side");
  writeFileSync(`${repo}/a.txt`, "side\n");
  sh(repo, "git commit -q -am side && git checkout -q main");
  return repo;
};

assert.equal(smart.blockedBy, blockedBy);
assert.equal(smart.checkoutBranch, checkoutBranch);
assert.equal(smart.checkoutRevisionOf, checkoutRevisionOf);

// git can't say where a checkout goes: its failure comes back as it came, with no target,
// whether the runner failed (the machine went out of reach) or git couldn't read the
// folder. Neither is an answer about the branch.
{
  const repo = init("target-unread");
  sh(repo, "git remote add up /nowhere && git update-ref refs/remotes/up/feature side");
  const unreachable = () => Promise.reject(new Error("`herdr.exec`: box is unreachable: cannot reach box: ssh: connect to host box port 22: Operation timed out"));
  const cutAt = (last) => makeGit((cmd, args, opts) => (args.at(-1) === last ? unreachable() : exec(cmd, args, opts)), null);
  const cases = [
    [cutAt("refs/heads/side^{commit}"), { name: "side" }],
    [cutAt("remote"), { name: "up/feature", remote: true }],
    [cutAt("refs/remotes/up/feature^{commit}"), { name: "up/feature", remote: true }],
  ];
  for (const [cut, to] of cases) {
    const r = await checkoutTarget(cut, repo, to);
    assert.deepEqual([r?.ok, r?.code, r?.target], [false, -1, undefined], JSON.stringify(to));
    assert.match(r.err, /unreachable/);
  }
  const notRepo = `${base}/not-a-repo`;
  mkdirSync(notRepo);
  const outside = await checkoutTarget(git, notRepo, { name: "side" });
  assert.deepEqual([outside?.ok, outside?.code, outside?.target], [false, 128, undefined]);
}

// git can't read the files a request would write: the runner failed (the machine went out
// of reach), or git ended on an object the repository has lost. Neither says nothing is in
// the way, so blockedBy gives git's failure, not the staged files alone.
{
  const repo = init("touched-unread");
  writeFileSync(`${repo}/a.txt`, "mine\n");
  sh(repo, "git add a.txt");
  const side = sh(repo, "git rev-parse side").trim();
  const requests = [
    { type: "merge", target: "side" },
    { type: "pull", target: "side" },
    { type: "checkout", name: "side" },
    { type: "checkout", revision: side },
    { type: "cherry-pick", commits: [side] },
    { type: "revert", commits: [side] },
  ];
  const unreachable = () => Promise.reject(new Error("`herdr.exec`: box is unreachable: cannot reach box: ssh: connect to host box port 22: Operation timed out"));
  const cut = makeGit((cmd, args, opts) => (args.includes("diff") || args.includes("log") ? unreachable() : exec(cmd, args, opts)), null);
  for (const request of requests) {
    const r = await blockedBy(cut, repo, request);
    assert.deepEqual([r.ok, r.paths], [false, []], JSON.stringify(request));
    assert.match(r.err, /unreachable/);
  }
  // side's tree is gone: its commit is there, so only the read of its files fails.
  const tree = sh(repo, "git rev-parse side^{tree}").trim();
  unlinkSync(`${repo}/.git/objects/${tree.slice(0, 2)}/${tree.slice(2)}`);
  for (const request of requests) {
    const r = await blockedBy(git, repo, request);
    assert.deepEqual([r.ok, r.paths], [false, []], JSON.stringify(request));
    assert.ok(r.err, JSON.stringify(request));
  }
}

// git says there is nothing to compare: a revision that isn't there, no common commit, no
// upstream. Only the staged changes stop a merge, pull, cherry-pick or revert then, and a
// checkout has none in its way.
{
  const repo = init("touched-none");
  sh(repo, "git checkout -q --orphan lone && git rm -rqf . && echo l > l.txt && git add l.txt && git commit -qm lone && git checkout -q main");
  writeFileSync(`${repo}/a.txt`, "mine\n");
  sh(repo, "git add a.txt");
  const gone = "0123456789abcdef0123456789abcdef01234567";
  const requests = [
    [{ type: "merge", target: "gone" }, ["a.txt"]],
    [{ type: "merge", target: "lone" }, ["a.txt"]],
    [{ type: "pull" }, ["a.txt"]],
    [{ type: "cherry-pick", commits: [gone] }, ["a.txt"]],
    [{ type: "revert", commits: [gone] }, ["a.txt"]],
    [{ type: "checkout", revision: gone }, []],
  ];
  for (const [request, paths] of requests) {
    const r = await blockedBy(git, repo, request);
    assert.deepEqual([r.ok, r.paths], [true, paths], `${JSON.stringify(request)} ${r.err}`);
  }
}

// A local branch; a remote branch with no local one yet (a remote's name may hold
// slashes); a remote branch whose local one exists; nothing.
{
  const repo = init("target");
  sh(repo, "git remote add up/stream /nowhere && git update-ref refs/remotes/up/stream/feature side");
  sh(repo, "git update-ref refs/remotes/up/stream/side side");
  const target = async (to) => {
    const r = await checkoutTarget(git, repo, to);
    assert.equal(r.ok, true, r.err);
    return r.target;
  };
  assert.deepEqual(await target({ name: "side" }), { local: "side", ref: "refs/heads/side", exists: true });
  assert.deepEqual(await target({ name: "up/stream/feature", remote: true }), { local: "feature", ref: "refs/remotes/up/stream/feature", exists: false });
  assert.deepEqual(await target({ name: "up/stream/side", remote: true }), { local: "side", ref: "refs/heads/side", exists: true });
  assert.equal(await target({ name: "gone" }), null);
  assert.equal(await target({ name: "up/stream/gone", remote: true }), null);
  assert.equal(await target({ name: "nowhere/side", remote: true }), null);
  assert.equal(await target({ name: "" }), null);
}

console.log("git-blocked: ok");
