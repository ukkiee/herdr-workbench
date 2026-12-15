// node status-git.test.mjs: what the Status bar's Git Section shows (status-git.js
// gitStates), read the way the VCS widget reads (repoRoot, readHeads without the tags,
// readOperation) from throwaway repositories with a local bare remote. Each case moves the
// repository with plain git, the way a terminal would, then reads it.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, realpathSync } from "node:fs";
import assert from "node:assert/strict";
import { makeGit } from "../../adapters/out/git.js";
import { repoRoot } from "./git-root.js";
import { readHeads } from "./git-heads.js";
import { readOperation } from "./git-operation.js";
import { gitStates } from "./status-git.js";

// The person's own git settings stay out of every repository here.
process.env.GIT_CONFIG_GLOBAL = "/dev/null";
process.env.GIT_CONFIG_NOSYSTEM = "1";

const tmp = realpathSync(tempDir("status-git-"));
// Same shape as herdr's exec: resolves with { code, stdout, stderr }, rejects when it can't start.
const exec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const git = makeGit(exec, null);
const raw = (cwd, args) => execFileSync("git", args, {
  cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" },
}).trim();
const commit = (cwd, file, text) => {
  writeFileSync(`${cwd}/${file}`, `${text}\n`);
  raw(cwd, ["add", "-A"]);
  raw(cwd, ["commit", "-q", "-m", text]);
};

// The folder read as the VCS widget reads it: none when it is no repository.
async function read(folder) {
  const top = await repoRoot(git, folder);
  if (!top.ok) return { heads: null, op: null };
  const [heads, op] = await Promise.all([readHeads(git, top.root, { tags: false }), readOperation(git, top.root)]);
  return { heads, op: op.ok ? op : null };
}
const states = async (folder, last = null) => {
  const { heads, op } = await read(folder);
  return gitStates(heads, op, last).states;
};
const NONE = { state: "none" };

// origin (bare), `other` pushes to it, `repo` is under test: main has 1 commit to push and
// 2 to pull.
const origin = `${tmp}/origin.git`, repo = `${tmp}/repo`, other = `${tmp}/other`;
raw(tmp, ["init", "-q", "--bare", "-b", "main", origin]);
raw(tmp, ["clone", "-q", origin, other]);
commit(other, "a.txt", "m1");
raw(other, ["push", "-q", "origin", "HEAD:main"]);
raw(tmp, ["clone", "-q", origin, repo]);
commit(other, "b.txt", "o1");
commit(other, "b.txt", "o2");
raw(other, ["push", "-q", "origin", "HEAD:main"]);
raw(repo, ["fetch", "-q"]);
commit(repo, "c.txt", "l1");

// The branch, and the commits to push and to pull; no operation.
assert.deepEqual(await states(repo), {
  branch: { state: "shown", value: { name: "main", detached: false } },
  sync: { state: "shown", value: { ahead: 1, behind: 2 } },
  operation: NONE,
});

// A folder inside the repository reads the repository.
mkdirSync(`${repo}/sub`);
assert.deepEqual((await states(`${repo}/sub`)).branch, { state: "shown", value: { name: "main", detached: false } });

// Up to date with what it tracks: no sync item. A branch that tracks nothing: none either.
raw(repo, ["checkout", "-q", "-b", "topic", "origin/main"]);
raw(repo, ["branch", "-q", "--unset-upstream"]);
assert.deepEqual(await states(repo), { branch: { state: "shown", value: { name: "topic", detached: false } }, sync: NONE, operation: NONE });
raw(repo, ["branch", "-q", "--set-upstream-to=origin/main"]);
assert.deepEqual((await states(repo)).sync, NONE);

// A detached HEAD: the commit, short, in the branch item.
raw(repo, ["checkout", "-q", "--detach", "HEAD"]);
assert.deepEqual(await states(repo), {
  branch: { state: "shown", value: { name: raw(repo, ["rev-parse", "HEAD"]).slice(0, 7), detached: true } },
  sync: NONE,
  operation: NONE,
});

// A merge stopped on a conflict: the operation, named as the VCS widget names it, in place
// of the branch and its counts.
raw(repo, ["checkout", "-q", "main"]);
commit(other, "c.txt", "theirs");
raw(other, ["push", "-q", "origin", "HEAD:main"]);
raw(repo, ["fetch", "-q"]);
assert.throws(() => raw(repo, ["merge", "-q", "origin/main"]));
assert.deepEqual(await states(repo), {
  branch: NONE,
  sync: NONE,
  operation: { state: "shown", value: { name: { key: "ops.merging", args: { name: "main" } } } },
});
raw(repo, ["merge", "--abort"]);
assert.deepEqual((await states(repo)).operation, NONE);

// A folder that is no repository: the whole Git Section is hidden.
mkdirSync(`${tmp}/plain`);
assert.deepEqual(await states(`${tmp}/plain`), { branch: NONE, sync: NONE, operation: NONE });

// A read that failed: dim with git's first line as the reason, the value read before kept
// (only for this repository: the caller hands in what it kept of it). With nothing kept,
// the branch item stands dim with no value and the others stay hidden.
{
  const good = await read(repo);
  const kept = gitStates(good.heads, good.op, null).last;
  const failed = { ok: false, code: 128, out: "", err: "fatal: unable to read tree\nmore", head: null, current: null };
  const msg = { key: "status.gitFailed", args: { detail: "fatal: unable to read tree" } };
  const r = gitStates(failed, null, kept);
  assert.deepEqual(r.states, {
    branch: { state: "failed", msg, last: { name: "main", detached: false } },
    sync: { state: "failed", msg, last: { ahead: 1, behind: 3 } },
    operation: NONE,
  });
  assert.equal(r.last, kept, "a failed read keeps what was read before");
  assert.deepEqual(gitStates(failed, null, null).states, { branch: { state: "failed", msg, last: null }, sync: NONE, operation: NONE });
}

console.log("status-git: ok");
