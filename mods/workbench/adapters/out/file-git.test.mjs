// bun file-git.test.mjs: an editor tab's file's repository and git mark (file-git.js
// readFileGit), and whether git knows the file on disk to be a regular file (workTreeFile),
// against throwaway repositories.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, realpathSync, symlinkSync, rmSync } from "node:fs";
import assert from "node:assert/strict";
import { readFileGit, workTreeFile } from "./file-git.js";
import { makeGit } from "./git.js";

const base = realpathSync(tempDir("git-tools-file-git-"));
// Same shape as herdr's exec: resolves with { code, stdout, stderr }, rejects when it can't start.
const exec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const sh = (cwd, cmd) => execFileSync("sh", ["-c", cmd], { cwd, encoding: "utf8" });

const repo = `${base}/repo`;
mkdirSync(`${repo}/src`, { recursive: true });
sh(repo, "git init -q -b main && git config user.email t@t && git config user.name t");
writeFileSync(`${repo}/src/clean.js`, "a\n");
writeFileSync(`${repo}/src/changed.js`, "a\n");
sh(repo, "git add -A && git commit -qm one");
writeFileSync(`${repo}/src/changed.js`, "b\n");
writeFileSync(`${repo}/src/new.js`, "n\n");

// A changed file and a new one have their marks; a clean one none, in the same repository.
assert.deepEqual(await readFileGit(exec, `${repo}/src/changed.js`), { ok: true, root: repo, path: "src/changed.js", mark: "modified" });
assert.deepEqual(await readFileGit(exec, `${repo}/src/new.js`), { ok: true, root: repo, path: "src/new.js", mark: "added" });
assert.deepEqual(await readFileGit(exec, `${repo}/src/clean.js`), { ok: true, root: repo, path: "src/clean.js", mark: null });

// Outside any repository, and in a folder that is gone: no repository, which is no failure.
const plain = `${base}/plain`;
mkdirSync(plain);
writeFileSync(`${plain}/a.txt`, "a");
assert.deepEqual(await readFileGit(exec, `${plain}/a.txt`), { ok: true, root: null, path: null, mark: null });
assert.deepEqual(await readFileGit(exec, `${base}/gone/a.txt`), { ok: true, root: null, path: null, mark: null });

// Through a link to the repository git names the root by its own path: no root for the file.
symlinkSync(repo, `${base}/link`);
assert.deepEqual(await readFileGit(exec, `${base}/link/src/changed.js`), { ok: true, root: null, path: null, mark: null });

// A \ in a file's name, as macOS and Linux allow: the name's, not a folder's end.
writeFileSync(`${repo}/back\\slash.txt`, "s\n");
assert.deepEqual(await readFileGit(exec, `${repo}/back\\slash.txt`), { ok: true, root: repo, path: "back\\slash.txt", mark: "added" });

// git that can't be started is a failure, told apart from "no repository".
const refused = await readFileGit(async () => { throw new Error("spawn git ENOENT"); }, `${repo}/src/changed.js`);
assert.equal(refused.ok, false);
assert.equal(typeof refused.err, "string");

// A file committed as a file: a changed file, a clean one and an executable one are plain; a link
// on disk, staged or not, one gone from disk, one out of the index (a link on disk after
// `git rm --cached`) and one git skips looking at on disk (skip-worktree, assume-unchanged,
// here a link) are not. HEAD's own link is HEAD's business (head-file.js).
{
  const git = makeGit(exec, null);
  writeFileSync(`${repo}/src/linked.js`, "l\n");
  writeFileSync(`${repo}/src/staged.js`, "s\n");
  writeFileSync(`${repo}/src/gone.js`, "g\n");
  for (const name of ["uncached", "skipped", "assumed", "run"]) writeFileSync(`${repo}/src/${name}.js`, `${name}\n`);
  sh(repo, "git add -A && git commit -qm two");
  const head = sh(repo, "git rev-parse HEAD").trim();
  rmSync(`${repo}/src/linked.js`);
  symlinkSync("clean.js", `${repo}/src/linked.js`);
  rmSync(`${repo}/src/staged.js`);
  symlinkSync("clean.js", `${repo}/src/staged.js`);
  sh(repo, "git add src/staged.js");
  rmSync(`${repo}/src/gone.js`);
  writeFileSync(`${repo}/src/changed.js`, "c\n");
  sh(repo, "git rm -q --cached src/uncached.js && git update-index --skip-worktree src/skipped.js && git update-index --assume-unchanged src/assumed.js");
  for (const name of ["uncached", "skipped", "assumed"]) {
    rmSync(`${repo}/src/${name}.js`);
    symlinkSync("clean.js", `${repo}/src/${name}.js`);
  }
  sh(repo, "chmod +x src/run.js");
  const kind = (path) => workTreeFile(git, repo, path, head);
  for (const name of ["changed", "clean", "run"]) assert.deepEqual(await kind(`src/${name}.js`), { ok: true, plain: true }, name);
  for (const name of ["linked", "staged", "gone", "uncached", "skipped", "assumed"]) assert.deepEqual(await kind(`src/${name}.js`), { ok: true, plain: false }, name);
  const failed = await workTreeFile(makeGit(async () => { throw new Error("spawn git ENOENT"); }, null), repo, "src/linked.js", head);
  assert.equal(failed.ok, false, "git that can't be started is a failure, not \"not plain\"");
  assert.equal(typeof failed.err, "string");
}

console.log("ok");
