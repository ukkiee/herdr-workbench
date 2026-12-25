// bun file-versions.test.mjs: the version a Diff says it shows is the one read of the file while
// nothing changed it, for every kind of change, over throwaway repositories.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
import { makeGit } from "../../adapters/out/git.js";
import { readDiff } from "./git-diff.js";
import { readStatus } from "./git-status.js";
import { readVersions, splitRaw } from "./file-versions.js";
import { AS_HEAD, fileKey, readState } from "../domain/read-marks.js";

process.env.GIT_CONFIG_GLOBAL = "/dev/null";
process.env.GIT_CONFIG_NOSYSTEM = "1";
process.env.LC_ALL = "C";

const base = realpathSync(tempDir("workbench-versions-"));
let calls = 0;
const exec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  calls++;
  execFile(cmd, args, { cwd, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const git = makeGit(exec, null);
let repo;
const sh = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
const put = (name, text) => { mkdirSync(dirname(join(repo, name)), { recursive: true }); writeFileSync(join(repo, name), text); };
const link = (to, name) => { rmSync(join(repo, name), { force: true }); symlinkSync(to, join(repo, name)); };
const init = (name) => {
  repo = join(base, name); mkdirSync(repo);
  sh("init", "-q", "-b", "main"); sh("config", "user.email", "t@t"); sh("config", "user.name", "t");
  return repo;
};
const listed = async () => { const s = await readStatus(git, repo); assert.ok(s.ok, s.err); return [...s.changes, ...s.unversioned]; };

// Every file listed: the Diff's version and the one read of the file. → Map path → version.
async function agree(what) {
  const files = await listed(), now = await readVersions(git, repo, files), out = new Map();
  for (const file of files) {
    const diff = await readDiff(git, repo, { path: file.path, status: file.status });
    assert.deepEqual(now.get(fileKey(file)) ?? null, diff.version, what + ": " + JSON.stringify(file));
    if (diff.version) assert.equal(readState({ ...diff.version, at: 0 }, now.get(fileKey(file))), "read", what + ": " + file.path);
    out.set(file.path, diff.version);
  }
  return out;
}

// Files of every kind, HEAD's side first, then the working tree's.
const COMMITTED = () => {
  put("mod.txt", "a\nb\n"); put("del.txt", "gone\n"); put("bin", "\0one"); put("run.sh", "echo\n"); put("both.sh", "echo\n"); put("tolink", "text\n");
  put("crlf.txt", "x\r\ny\r\n"); put("lf.txt", "x\ny\n"); put("새 폴더/한글 이름.txt", "가\n"); put('we"ird\nname', "w\n"); put("plain.txt", "p\n"); put("diff --git a.txt", "d\n");
  link("mod.txt", "link"); link("mod.txt", "tofile");
};
const CHANGED = () => {
  put("mod.txt", "a\nc\nindex 0000000..1111111\ndiff --git a/x b/x\n"); unlinkSync(join(repo, "del.txt")); put("bin", "\0two"); chmodSync(join(repo, "run.sh"), 0o755);
  put("both.sh", "echo 2\n"); chmodSync(join(repo, "both.sh"), 0o755); link("mod.txt", "tolink"); put("crlf.txt", "x\r\nz\r\n"); put("lf.txt", "x\r\nq\r\n");
  put("새 폴더/한글 이름.txt", "나\n"); put('we"ird\nname', "v\n"); put("diff --git a.txt", "e\n"); link("bin", "link"); rmSync(join(repo, "tofile")); put("tofile", "file\n");
  put("new.txt", "n\r\nm\r\n"); put("empty", ""); put("새 폴더/새 파일 1.txt", "새\n"); put("new.sh", "#!\n"); chmodSync(join(repo, "new.sh"), 0o755);
  put('"quoted"', "q\n"); put("line\nbreak", "l\n"); put("-dash", "d\n"); link("mod.txt", "newlink"); link("nowhere", "dangling");
  put("staged.txt", "s\n"); sh("add", "staged.txt"); put("staged.txt", "s\nt\n"); put("intent.txt", "i\n"); sh("add", "-N", "intent.txt"); put("stagedempty", ""); sh("add", "stagedempty");
};

const SETUPS = {
  plain: () => {},
  "autocrlf true": () => sh("config", "core.autocrlf", "true"),
  "autocrlf input": () => sh("config", "core.autocrlf", "input"),
  "text=auto": () => put(".gitattributes", "* text=auto\n*.sh diff\n"),
  "a clean filter": () => { sh("config", "filter.up.clean", "tr a-z A-Z"); put(".gitattributes", "*.txt filter=up\n"); },
  // What a person's own settings turn on changes no version.
  "diff settings": () => { sh("config", "diff.submodule", "log"); sh("config", "diff.noprefix", "true"); sh("config", "color.ui", "always"); sh("config", "diff.renames", "copies"); },
};
for (const [what, setUp] of Object.entries(SETUPS)) {
  init(what.replace(/\W/g, "-"));
  COMMITTED(); sh("add", "."); sh("commit", "-qm", "one");
  setUp(); CHANGED();
  const versions = await agree(what);
  assert.deepEqual([...versions].filter(([, v]) => v === null).map(([path]) => path), [], what + ": all of them can be marked");
  const hash = (name) => sh("hash-object", "--", name);
  if (what === "plain") {
    assert.deepEqual(versions.get("mod.txt"), { head: sh("rev-parse", "HEAD:mod.txt"), headMode: "100644", work: hash("mod.txt"), mode: "100644" });
    assert.deepEqual(versions.get("del.txt"), { head: sh("rev-parse", "HEAD:del.txt"), headMode: "100644", work: "", mode: "" });
    assert.deepEqual(versions.get("run.sh"), { head: hash("run.sh"), headMode: "100644", work: hash("run.sh"), mode: "100755" }, "a mode alone");
    assert.deepEqual(versions.get("empty"), { head: "", headMode: "", work: hash("empty"), mode: "100644" });
    assert.equal(versions.get("new.sh").mode, "100755");
    assert.equal(versions.get("newlink").mode, "120000");
    assert.deepEqual([versions.get("tolink").headMode, versions.get("tolink").mode], ["100644", "120000"]);
    assert.notEqual(versions.get("newlink").work, hash("mod.txt"), "a link's own, not its target's");
  }
  // The index has CRLF here, so git converts nothing in the file: hash-object alone would.
  if (what === "autocrlf input") assert.notEqual(versions.get("crlf.txt").work, hash("crlf.txt"));
}

// Nothing is written under .git, and a list without files asks nothing.
{
  init("quiet"); put("a.txt", "1\n"); sh("add", "."); sh("commit", "-qm", "one"); put("a.txt", "2\n"); put("b.txt", "b\n");
  const files = await listed();
  const tree = () => readdirSync(join(repo, ".git"), { recursive: true }).sort().map((p) => p + " " + statSync(join(repo, ".git", p)).mtimeMs);
  const before = tree();
  await readVersions(git, repo, files);
  assert.deepEqual(tree(), before);
  calls = 0; await readVersions(git, repo, []); assert.equal(calls, 0);
  await readVersions(git, repo, files); assert.equal(calls, 2, "one command for the tracked ones, one for the others");
}

// A repository without a commit, and one in a conflict.
{
  init("unborn"); put("staged.txt", "s\n"); put("crlf.txt", "x\r\n"); sh("add", "."); put("loose.txt", "l\n"); sh("config", "core.autocrlf", "input");
  const versions = await agree("unborn");
  assert.deepEqual([...versions.keys()], ["crlf.txt", "staged.txt", "loose.txt"]);
  assert.ok([...versions.values()].every((v) => v.head === "" && v.work));
  init("conflict"); put("c.txt", "one\n"); put("d.txt", "one\n"); sh("add", "."); sh("commit", "-qm", "one");
  sh("checkout", "-qb", "side"); put("c.txt", "side\n"); put("d.txt", "side\n"); sh("commit", "-qam", "side");
  sh("checkout", "-q", "main"); put("c.txt", "main\n"); sh("rm", "-q", "d.txt"); sh("commit", "-qam", "main");
  try { sh("merge", "side"); } catch { /* the conflict */ }
  assert.deepEqual([...(await agree("conflict"))].map(([path, v]) => [path, Boolean(v)]), [["c.txt", true], ["d.txt", true]]);
}

// What can't be marked: a repository of its own, a submodule, a file nobody can read, and a new
// link to a folder, which `diff --no-index` takes for the folder. The files beside them are read
// all the same.
{
  init("odd"); put("a.txt", "1\n"); put("shut-old.txt", "1\n"); mkdirSync(join(repo, "sub"));
  const inside = (...args) => execFileSync("git", args, { cwd: join(repo, "sub"), stdio: "pipe" });
  const commit = () => inside("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "x");
  inside("init", "-q"); commit(); execFileSync("git", ["add", "."], { cwd: repo, stdio: "pipe" }); sh("commit", "-qm", "one"); commit();
  mkdirSync(join(repo, "nested")); execFileSync("git", ["init", "-q"], { cwd: join(repo, "nested") }); put("nested/x", "x\n");
  put("a.txt", "2\n"); put("b.txt", "b\n"); put("z.txt", "z\n"); put("shut.txt", "s\n"); chmodSync(join(repo, "shut.txt"), 0o000); link("nested", "tofolder");
  const files = await listed(), versions = await readVersions(git, repo, files);
  assert.deepEqual(files.map((f) => f.path), ["a.txt", "sub", "b.txt", "nested/", "shut.txt", "tofolder", "z.txt"]);
  assert.deepEqual([...versions.keys()], ["=a.txt", "?b.txt", "?z.txt"]);
  for (const path of ["sub", "nested/", "shut.txt", "tofolder"]) assert.equal((await readDiff(git, repo, files.find((f) => f.path === path))).version, null, path);
}

// A file staged and put back differs from HEAD in the index alone: the Diff has nothing to mark,
// and one marked before has changed. A file that doesn't differ at all, the same.
{
  init("back"); put("a.txt", "1\n"); sh("add", "."); sh("commit", "-qm", "one");
  put("a.txt", "2\n"); const marked = (await readDiff(git, repo, { path: "a.txt", status: "modified" })).version;
  sh("add", "a.txt"); put("a.txt", "1\n");
  assert.equal((await readDiff(git, repo, { path: "a.txt", status: "modified" })).version, null);
  put("b.txt", "2\n"); sh("add", "b.txt");
  const now = await readVersions(git, repo, await listed());
  assert.equal(readState(marked, now.get("=a.txt")), "changed");
  assert.equal(now.get("=b.txt").work, sh("hash-object", "b.txt"), "the files after it are told all the same");
  // Added and taken away again: git's diff doesn't list it at all.
  rmSync(join(repo, "b.txt"));
  assert.deepEqual((await readVersions(git, repo, await listed())).get("=b.txt"), AS_HEAD);
  const commit = await readDiff(git, repo, { path: "a.txt", commit: sh("rev-parse", "HEAD") });
  assert.equal(commit.version, null, "a commit's file");
}

// A file in place of a folder: the Diff is asked by a name the folder's files start with.
{
  init("folder"); put("d/f", "1\n"); sh("add", "."); sh("commit", "-qm", "one"); rmSync(join(repo, "d"), { recursive: true }); put("d", "file\n");
  assert.equal((await readDiff(git, repo, { path: "d", status: "unversioned" })).version, null);
  assert.ok((await readDiff(git, repo, { path: "d/f", status: "deleted" })).version);
}

// Git that fails tells no version, and neither does a patch that isn't the list's.
{
  const none = { read: async () => ({ ok: false, code: -1, out: "", err: "far is unreachable" }) };
  assert.equal((await readVersions(none, repo, [{ path: "a", status: "modified" }, { path: "b", status: "unversioned" }])).size, 0);
  const h = (c) => c.repeat(40), raw = ":100644 100644 " + h("a") + " " + h("0") + " M\0x\0\0";
  assert.deepEqual(splitRaw(raw + "diff --git a/x b/x\nindex " + h("a") + ".." + h("b") + " 100644\n").files[0].version.work, h("b"));
  assert.equal(splitRaw(raw).files[0].version.work, h("a"), "no patch: HEAD's content");
  assert.equal(splitRaw(raw + "diff --git a/y b/y\nindex " + h("a") + ".." + h("b") + " 100644\n").files[0].version, null, "a patch of a file not listed");
  assert.deepEqual(splitRaw("diff --git a/x b/x\n"), { files: [], patch: "diff --git a/x b/x\n" });
}

console.log("file-versions: ok");
