// bun head-file.test.mjs: a file as HEAD has it, the text a changed file's lines are measured
// against, read from throwaway repositories (no app needed). Each case tells its answer by
// state, as the caller does something different for each.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { makeGit } from "../../adapters/out/git.js";
import { readHeadFile, readHead, headMoved } from "./head-file.js";

// git's words in Korean where it has the translations: the outside case must not lean on them.
const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", LANG: "ko_KR.UTF-8", LANGUAGE: "ko", LC_ALL: "ko_KR.UTF-8" };
const exec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd, env, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const sh = (cwd, cmd) => execFileSync("sh", ["-c", cmd], { cwd, env, encoding: "utf8" });
const git = makeGit(exec, null, { record: () => {} });
const base = realpathSync(tempDir("workbench-head-file-"));
const version = /(\d+)\.(\d+)/.exec(sh(base, "git version")).slice(1).map(Number);
const gitAt = (major, minor) => version[0] > major || (version[0] === major && version[1] >= minor);

const init = (name) => {
  const repo = `${base}/${name}`;
  mkdirSync(repo, { recursive: true });
  sh(repo, "git init -q -b main && git config user.email t@t && git config user.name t");
  return repo;
};
const put = (repo, path, content) => { mkdirSync(`${repo}/${path}`.replace(/\/[^/]*$/, ""), { recursive: true }); writeFileSync(`${repo}/${path}`, content); };
const commit = (repo) => { sh(repo, "git add -A && git commit -q -m c"); return sh(repo, "git rev-parse HEAD").trim(); };

// text: what HEAD holds, not the working file or the index, with the commit it came from.
{
  const repo = init("text");
  put(repo, "f.txt", "a\nb\nc\n");
  const head = commit(repo);
  put(repo, "f.txt", "a\nB\nc\n");
  sh(repo, "git add f.txt");
  put(repo, "f.txt", "a\nB\nc\nd\n");
  assert.deepEqual(await readHeadFile(git, repo, "f.txt"), { state: "text", text: "a\nb\nc\n", head });
}

// A file in a folder, with a space and Korean letters in its names; a name that is pathspec
// magic ("[a].txt" would match "a.txt") reads its own content.
{
  const repo = init("names");
  put(repo, "sub dir/한글 파일.txt", "가나\n");
  put(repo, "a.txt", "plain\n");
  put(repo, "[a].txt", "bracket\n");
  put(repo, "*.md", "star\n");
  put(repo, "x.md", "x\n");
  const head = commit(repo);
  assert.deepEqual(await readHeadFile(git, repo, "sub dir/한글 파일.txt"), { state: "text", text: "가나\n", head });
  assert.deepEqual(await readHeadFile(git, repo, "[a].txt"), { state: "text", text: "bracket\n", head });
  assert.deepEqual(await readHeadFile(git, repo, "*.md"), { state: "text", text: "star\n", head });
  // A folder is no file HEAD has.
  assert.deepEqual(await readHeadFile(git, repo, "sub dir"), { state: "none", head });
}

// none: a file HEAD hasn't got, new on disk or the new name of a git mv. The old name still
// reads, as HEAD has it.
{
  const repo = init("none");
  put(repo, "old.txt", "o\n");
  const head = commit(repo);
  put(repo, "new.txt", "n\n");
  assert.deepEqual(await readHeadFile(git, repo, "new.txt"), { state: "none", head });
  sh(repo, "git mv old.txt moved.txt");
  assert.deepEqual(await readHeadFile(git, repo, "moved.txt"), { state: "none", head });
  assert.deepEqual(await readHeadFile(git, repo, "old.txt"), { state: "text", text: "o\n", head });
  sh(repo, "git add new.txt");
  assert.deepEqual(await readHeadFile(git, repo, "new.txt"), { state: "none", head });
}

// binary: a NUL byte in what HEAD holds.
{
  const repo = init("binary");
  put(repo, "b.bin", Buffer.from([98, 105, 110, 0, 120]));
  const head = commit(repo);
  assert.deepEqual(await readHeadFile(git, repo, "b.bin"), { state: "binary", head });
}

// notUtf8: bytes that aren't UTF-8 come back from git as U+FFFD, so the text is not what HEAD
// holds; a blob that holds the mark itself can't be told from that, so it reads the same.
{
  const repo = init("not-utf8");
  put(repo, "latin1.txt", Buffer.from([99, 97, 102, 0xe9, 10])); // "café\n" in Latin-1
  put(repo, "mark.txt", "a\uFFFDb\n");
  put(repo, "ok.txt", "café\n");
  const head = commit(repo);
  assert.deepEqual(await readHeadFile(git, repo, "latin1.txt"), { state: "notUtf8", head });
  assert.deepEqual(await readHeadFile(git, repo, "mark.txt"), { state: "notUtf8", head });
  assert.deepEqual(await readHeadFile(git, repo, "ok.txt"), { state: "text", text: "café\n", head });
}

// nocommit: a repository whose HEAD names no commit yet, the file there or not.
{
  const repo = init("nocommit");
  put(repo, "f.txt", "a\n");
  assert.deepEqual(await readHeadFile(git, repo, "f.txt"), { state: "nocommit" });
  sh(repo, "git add f.txt");
  assert.deepEqual(await readHeadFile(git, repo, "f.txt"), { state: "nocommit" });
}

// outside: the folder is in no repository (git says so in Korean here).
{
  const folder = `${base}/plain`;
  mkdirSync(folder);
  put(folder, "f.txt", "a\n");
  assert.match(sh(base, "git -C plain rev-parse HEAD 2>&1 || true"), /깃 저장소|git repository/);
  assert.deepEqual(await readHeadFile(git, folder, "f.txt"), { state: "outside" });
}

// failed: git could not be asked (the folder is gone); the reason comes with it.
{
  const r = await readHeadFile(git, `${base}/gone`, "f.txt");
  assert.equal(r.state, "failed", JSON.stringify(r));
  assert.equal(typeof r.err, "string");
  assert.ok(r.err.length > 0);
}

// large: past the caller's limit in characters (UTF-16 units, as the editor counts), both
// when the size alone tells and when the text must be read to tell. At the limit it reads.
{
  const repo = init("large");
  put(repo, "k.txt", "가나다라\n"); // 5 characters, 13 bytes
  put(repo, "big.txt", "x".repeat(1000));
  const head = commit(repo);
  assert.deepEqual(await readHeadFile(git, repo, "k.txt", { limit: 5 }), { state: "text", text: "가나다라\n", head });
  assert.deepEqual(await readHeadFile(git, repo, "k.txt", { limit: 4 }), { state: "large", head });
  assert.deepEqual(await readHeadFile(git, repo, "big.txt", { limit: 999 }), { state: "large", head });
  assert.deepEqual(await readHeadFile(git, repo, "big.txt", { limit: 10 }), { state: "large", head });
  assert.equal((await readHeadFile(git, repo, "big.txt", { limit: 1000 })).state, "text");
  for (const limit of [0, -1, NaN, "5", null]) {
    await assert.rejects(() => readHeadFile(git, repo, "k.txt", { limit }), TypeError, String(limit));
  }
}

// core.autocrlf=true: the working file has CRLF, HEAD's blob LF, and the blob comes back as it is.
{
  const repo = init("crlf");
  sh(repo, "git config core.autocrlf true");
  put(repo, "w.txt", "a\r\nb\r\n");
  const head = commit(repo);
  assert.deepEqual(await readHeadFile(git, repo, "w.txt"), { state: "text", text: "a\nb\n", head });
}

// converted: checkout writes something other than the blob, so the blob is no base for the
// working file's lines and rolling a line back to it would put the stored form in: the ident
// attribute (`$Id$` grows the blob's id), a filter (a smudge command; also one naming a driver
// this repository hasn't configured, as Git LFS's where git-lfs isn't set up here, since it may
// be set up where the file was checked out) and working-tree-encoding. text and eol change only
// line ends, which the caller leaves out, so those read as text; so does an attribute turned off.
{
  const repo = init("converted");
  sh(repo, "git config filter.upper.smudge 'tr a-z A-Z' && git config filter.upper.clean cat");
  put(repo, ".gitattributes", [
    "id.txt ident", "up.txt filter=upper", "lfs.bin filter=lfs diff=lfs merge=lfs -text",
    "u16.txt working-tree-encoding=UTF-16", "eol.txt text eol=crlf",
    "off.txt -ident -filter -working-tree-encoding", "",
  ].join("\n"));
  put(repo, "id.txt", "$Id$\n");
  put(repo, "up.txt", "abc\n");
  put(repo, "lfs.bin", "version https://git-lfs.github.com/spec/v1\noid sha256:0000000000000000000000000000000000000000000000000000000000000000\nsize 3\n");
  put(repo, "u16.txt", Buffer.from("\uFEFFhi\n", "utf16le"));
  put(repo, "eol.txt", "a\r\nb\r\n");
  put(repo, "off.txt", "$Id$\n");
  put(repo, "plain.txt", "$Id$\n");
  const head = commit(repo);
  // What git itself checks out differs from the blob for these, beyond line ends.
  for (const path of ["id.txt", "up.txt", "u16.txt"]) {
    sh(repo, `rm ${path} && git checkout -- ${path}`);
    const blob = execFileSync("git", ["cat-file", "blob", `HEAD:${path}`], { cwd: repo, env });
    assert.ok(!readFileSync(`${repo}/${path}`).equals(blob), path);
    assert.deepEqual(await readHeadFile(git, repo, path), { state: "converted", head }, path);
  }
  assert.deepEqual(await readHeadFile(git, repo, "lfs.bin"), { state: "converted", head });
  assert.deepEqual(await readHeadFile(git, repo, "eol.txt"), { state: "text", text: "a\nb\n", head });
  assert.deepEqual(await readHeadFile(git, repo, "off.txt"), { state: "text", text: "$Id$\n", head });
  assert.deepEqual(await readHeadFile(git, repo, "plain.txt"), { state: "text", text: "$Id$\n", head });
}

// An attribute only HEAD's .gitattributes gives still converts: the file on disk was checked out by
// it. One only the working folder's gives does too.
{
  const repo = init("committed-attributes");
  put(repo, ".gitattributes", "id.txt ident\nsub/*.bin filter=lfs\n");
  put(repo, "id.txt", "$Id$\n");
  put(repo, "sub/a.bin", "pointer\n");
  put(repo, "new.txt", "n\n");
  const head = commit(repo);
  put(repo, ".gitattributes", "new.txt ident\n");
  if (gitAt(2, 40)) for (const path of ["id.txt", "sub/a.bin", "new.txt"]) {
    assert.deepEqual(await readHeadFile(git, repo, path), { state: "converted", head }, path);
  }
  // git before 2.40 refuses --source as an option it doesn't know (exit 129): the working folder's
  // attributes alone decide then, and the file still reads.
  const old = { read: async (cwd, args, options) => (args.includes("--source") ? { ok: false, code: 129, out: "", err: "error: unknown option `source'" } : git.read(cwd, args, options)) };
  assert.deepEqual(await readHeadFile(old, repo, "sub/a.bin"), { state: "text", text: "pointer\n", head });
  assert.deepEqual(await readHeadFile(old, repo, "new.txt"), { state: "converted", head });
  // Any other failure of it is a failure.
  const broken = { read: async (cwd, args, options) => (args.includes("--source") ? { ok: false, code: 128, out: "", err: "fatal: x" } : git.read(cwd, args, options)) };
  assert.equal((await readHeadFile(broken, repo, "sub/a.bin")).state, "failed");
}

// A filter driver named "unset" converts, though check-attr writes it as it writes an attribute
// turned off.
{
  const repo = init("filter-unset");
  put(repo, ".gitattributes", "[ab].txt filter=unset\noff.txt -filter\n");
  for (const path of ["[ab].txt", "a.txt", "off.txt"]) put(repo, path, "x\n");
  const head = commit(repo);
  assert.deepEqual(await readHeadFile(git, repo, "a.txt"), { state: "converted", head });
  assert.deepEqual(await readHeadFile(git, repo, "[ab].txt"), { state: "text", text: "x\n", head });
  assert.deepEqual(await readHeadFile(git, repo, "off.txt"), { state: "text", text: "x\n", head });
}

// A name written in separate parts (NFD), as some programs write it: git on macOS answers with it
// put together, and the file reads all the same. A path under a file or a link is none of theirs.
{
  const repo = init("spelling");
  const apart = "cafe\u0301 \u1112\u1161\u11ab.txt";
  put(repo, apart, "n\n");
  sh(repo, "ln -s nowhere link");
  const head = commit(repo);
  assert.deepEqual(await readHeadFile(git, repo, apart), { state: "text", text: "n\n", head });
  assert.deepEqual(await readHeadFile(git, repo, `${apart}/x`), { state: "none", head });
  assert.deepEqual(await readHeadFile(git, repo, "link/x"), { state: "none", head });
}

// unfetched: a partial clone without the blob. Reading the file fetches nothing, the rules the clone
// lacks too among them. git before 2.45 can't be kept from fetching.
if (gitAt(2, 45)) {
  const repo = init("partial-source");
  put(repo, ".gitattributes", "*.bin ident\n");
  put(repo, "f.txt", "a\n");
  const head = commit(repo);
  sh(repo, "git config uploadpack.allowFilter true");
  sh(base, 'git clone -q --no-checkout --filter=blob:none "file://$PWD/partial-source" partial');
  const missing = () => sh(`${base}/partial`, "git rev-list --objects --missing=print --all | grep -c '^?' || true").trim();
  assert.equal(missing(), "2", "the clone lacks both blobs");
  assert.deepEqual(await readHeadFile(git, `${base}/partial`, "f.txt"), { state: "unfetched", head });
  assert.equal(missing(), "2", "nothing fetched");
  sh(`${base}/partial`, "git checkout -q");
  assert.deepEqual(await readHeadFile(git, `${base}/partial`, "f.txt"), { state: "text", text: "a\n", head });
  // The file's blob is here and the rules of the commit HEAD is on now aren't: the root's, then a
  // folder's.
  put(repo, "sub/deep/g.txt", "g\n");
  commit(repo);
  for (const [rules, path] of [[".gitattributes", "f.txt"], ["sub/.gitattributes", "sub/deep/g.txt"]]) {
    sh(`${base}/partial`, "git fetch -q && git reset -q --hard FETCH_HEAD");
    put(repo, rules, `# ${rules}\n*.txt ident\n`);
    const moved = commit(repo);
    sh(`${base}/partial`, "git fetch -q && git reset -q --soft FETCH_HEAD");
    assert.equal(missing(), "1", rules);
    assert.deepEqual(await readHeadFile(git, `${base}/partial`, path), { state: "unfetched", head: moved }, rules);
    assert.equal(missing(), "1", `${rules}: not fetched`);
  }
}

// A rules file is a file like any other, told from those above it.
{
  const repo = init("rules-files");
  put(repo, ".gitattributes", "*.bin -text\n");
  put(repo, "sub/.gitattributes", "*.png -text\n");
  const head = commit(repo);
  assert.deepEqual(await readHeadFile(git, repo, ".gitattributes"), { state: "text", text: "*.bin -text\n", head });
  assert.deepEqual(await readHeadFile(git, repo, "sub/.gitattributes"), { state: "text", text: "*.png -text\n", head });
  assert.deepEqual(await readHeadFile(git, repo, "sub/deep/.gitattributes"), { state: "none", head });
}

// A path that isn't one under the root is the caller's mistake, refused before git runs.
for (const path of ["", "/abs.txt", null]) {
  await assert.rejects(() => readHeadFile(git, base, path), TypeError, String(path));
}

// readHead: the commit HEAD is on, null before the first, and outside told apart from failed.
{
  const repo = init("head");
  assert.deepEqual(await readHead(git, repo), { ok: true, hash: null });
  put(repo, "f.txt", "a\n");
  const head = commit(repo);
  assert.deepEqual(await readHead(git, repo), { ok: true, hash: head });
  assert.deepEqual(await readHead(git, `${base}/plain`), { ok: false, outside: true, err: (await readHead(git, `${base}/plain`)).err });
  const gone = await readHead(git, `${base}/gone`);
  assert.equal(gone.ok, false);
  assert.equal(gone.outside, false);
}

// headMoved: only a read that worked and names another commit.
assert.equal(headMoved("a", { ok: true, hash: "b" }), true);
assert.equal(headMoved("a", { ok: true, hash: "a" }), false);
assert.equal(headMoved(null, { ok: true, hash: "a" }), true);
assert.equal(headMoved("a", { ok: true, hash: null }), true);
assert.equal(headMoved(null, { ok: true, hash: null }), false);
assert.equal(headMoved("a", { ok: false, outside: false, err: "x" }), false);

console.log("head-file: ok");
