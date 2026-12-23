// bun worktree-places.test.mjs: the repositories and worktrees the terminals' folders are in, read by
// one sh command (worktree-places.js) from real temporary repositories, and which worktree a pull
// request's branch is checked out in (core/domain/pr-worktree.js) on what was read. No app needed.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { readPlaces, PLACES_TIMEOUT } from "./worktree-places.js";
import { placesOf, worktreeOf, homeOf, judgeWork } from "../domain/pr-worktree.js";

const tmp = realpathSync(tempDir("worktree-places-"));
const ran = [];
const exec = (cmd, args = [], options = {}) => new Promise((resolve, reject) => {
  ran.push({ cmd, args, options });
  execFile(cmd, args, { maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_AUTHOR_NAME: "Ann Lee", GIT_AUTHOR_EMAIL: "ann@example.com", GIT_COMMITTER_NAME: "Ann Lee", GIT_COMMITTER_EMAIL: "ann@example.com" } }).trim();
function repository(name, remotes = {}) {
  const dir = `${tmp}/${name}`;
  mkdirSync(dir);
  git(dir, "init", "-q", "-b", "main");
  writeFileSync(`${dir}/a.txt`, "one\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "one");
  for (const [remote, url] of Object.entries(remotes)) git(dir, "remote", "add", remote, url);
  return dir;
}
const worktree = (dir, path, branch) => { git(dir, "worktree", "add", "-q", ...(branch ? ["-b", branch] : ["--detach"]), path); return path; };
const track = (dir, branch, remote, merge = `refs/heads/${branch}`) => { git(dir, "config", `branch.${branch}.remote`, remote); git(dir, "config", `branch.${branch}.merge`, merge); };
const read = (...folders) => readPlaces(exec, null, folders);
// By path: git lists a repository's own checkout first and orders the rest as it likes.
const byPath = (list) => list.sort(([a], [b]) => (a < b ? -1 : 1));
const shown = (answer) => answer.repos.map((repo) => byPath(repo.worktrees.map((one) => [one.path, one.branch])));
const pr = (branch, headRepo = "octo-org/demo", more = {}) => ({ branch, headRepo, fork: false, ...more });
// What one read of this computer comes to, with the focus in `focus` and a terminal in each of `held`.
const places = (answer, focus = null, held = []) => placesOf({ focus: focus && { folder: focus, on: null }, terminals: held.map((folder, i) => ({ address: `t${i}`, on: null, folder })), answers: [{ on: null, answer }] });

const demo = repository("demo", { origin: "https://github.com/Octo-Org/demo.git", fork: "git@github.com:mona/demo.git" });
const spaced = worktree(demo, `${tmp}/작업 폴더 one`, "feat/spaced");
const broken = worktree(demo, `${tmp}/line\nbreak\n`, "feat/line");
const nested = worktree(demo, `${demo}/trees/inner`, "feat/inner");
const loose = worktree(demo, `${tmp}/loose`);
const gone = worktree(demo, `${tmp}/gone`, "feat/gone");
rmSync(gone, { recursive: true, force: true });

// Every worktree with a branch and its folder still there, whatever its path holds; a folder below a
// worktree is in it, and in the innermost of nested ones. One command, however many folders.
{
  mkdirSync(`${nested}/src`);
  const answer = await read(spaced, `${nested}/src`, demo, broken, loose);
  assert.equal(answer.ok, true);
  assert.deepEqual(shown(answer), [byPath([[demo, "main"], [spaced, "feat/spaced"], [broken, "feat/line"], [nested, "feat/inner"]])], "no detached one, none whose folder is gone");
  assert.deepEqual(answer.folders.map((one) => one.top), [spaced, nested, demo, broken, loose]);
  assert.equal(ran.length, 1);
  assert.deepEqual([ran[0].cmd, ran[0].options], ["sh", { on: null, timeout: PLACES_TIMEOUT }]);
}

// A folder that isn't there, one in no repository and a repository git can't read keep nothing from
// the rest, and are told apart.
{
  const bad = repository("bad", { origin: "https://github.com/octo-org/bad.git" });
  const plain = `${tmp}/plain`;
  mkdirSync(plain);
  const other = repository("other", { origin: "ssh://git@github.com/octo-org/other" });
  appendFileSync(`${bad}/.git/config`, "[remote\n");
  const answer = await read(`${tmp}/nowhere`, plain, bad, other);
  assert.deepEqual(answer.folders.map((one) => [one.gone, one.common !== null]), [[true, false], [false, false], [false, false], [false, true]]);
  assert.deepEqual(shown(answer), [[[other, "main"]]]);
}

// A repository whose worktrees couldn't be listed isn't one with none.
{
  const half = repository("half", { origin: "https://github.com/octo-org/half.git" });
  const real = async (cmd, args, options) => {
    const script = args[1].replace("worktree list", "worktree lost");
    assert.notEqual(script, args[1]);
    return exec(cmd, ["-c", script, ...args.slice(2)], options);
  };
  const answer = await readPlaces(real, null, [half]);
  assert.deepEqual([answer.repos, answer.folders[0].common !== null], [[], true]);
  assert.equal(judgeWork(answer, { on: null, path: half, branch: "main", headRepo: "octo-org/half" }, []).kind, "unread");
}

// The read as a whole: no shell or no answer, no git, and an answer cut short each say why.
{
  assert.deepEqual(await readPlaces(async () => { throw new Error("cannot run sh"); }, "far", [demo]), { ok: false, err: "cannot run sh" });
  assert.equal((await readPlaces(async () => ({ code: 127, stdout: "", stderr: "" }), "far", [demo])).ok, false);
  const cut = await readPlaces(async (...args) => { const r = await exec(...args); return { ...r, stdout: r.stdout.slice(0, -40) }; }, null, [demo]);
  assert.equal(cut.ok, false);
}

// The branch's name and the repository's remotes both have to fit, in any case of the repository's name.
{
  const answer = await read(demo), all = places(answer);
  assert.deepEqual(worktreeOf(pr("feat/spaced"), all).path, spaced);
  assert.deepEqual(worktreeOf(pr("feat/spaced", "OCTO-ORG/Demo"), all).path, spaced);
  assert.equal(worktreeOf(pr("feat/spaced", "mona/demo", { fork: true }), all).path, spaced, "a fork that is one of the remotes");
  assert.equal(worktreeOf(pr("feat/spaced", "octo-org/other"), all), null, "the same branch name in another repository");
  assert.equal(worktreeOf(pr("feat/spaced", null), all), null, "a fork deleted since");
  assert.equal(worktreeOf(pr("feat/gone"), all), null);
  assert.equal(worktreeOf(pr("Feat/Spaced"), all), null, "branch names have a case");
}

// A branch that tracks another name is only its own: `topic` made from origin/develop is not the work of
// develop's pull request. One that tracks its own name is of that remote alone, also of a remote
// given by its address.
{
  const dir = repository("tracks", { origin: "https://github.com/octo-org/demo.git", fork: "https://github.com/mona/demo.git" });
  for (const branch of ["topic", "shared", "mine", "by-url", "pulled"]) worktree(dir, `${tmp}/t-${branch}`, branch);
  track(dir, "topic", "origin", "refs/heads/develop");
  track(dir, "shared", "fork");
  track(dir, "mine", "origin");
  track(dir, "by-url", "https://github.com/hubot/demo.git");
  track(dir, "pulled", "origin", "refs/pull/7/head");
  const all = places(await read(dir)), at = (...of) => worktreeOf(pr(...of), all)?.path ?? null;
  assert.equal(at("develop"), null);
  assert.equal(at("topic"), `${tmp}/t-topic`);
  assert.deepEqual([at("shared"), at("shared", "mona/demo")], [null, `${tmp}/t-shared`]);
  assert.deepEqual([at("mine"), at("mine", "mona/demo")], [`${tmp}/t-mine`, null]);
  assert.deepEqual([at("by-url"), at("by-url", "hubot/demo")], [null, null], "the branch is another repository's, which is no remote here");
  assert.equal(at("pulled"), `${tmp}/t-pulled`);
}

// A remote's address as git makes it out: a short form the person's settings expand.
{
  const dir = repository("short", { origin: "gh:octo-org/short" });
  git(dir, "config", "url.https://github.com/.insteadOf", "gh:");
  assert.equal(worktreeOf(pr("main", "octo-org/short"), places(await read(dir))).path, dir);
}

// Worktrees of a bare repository, found from the folder that holds it; the bare one is no worktree.
{
  const holder = `${tmp}/holder`, source = repository("source");
  mkdirSync(holder);
  git(tmp, "clone", "-q", "--bare", source, `${holder}/.bare`);
  writeFileSync(`${holder}/.git`, "gitdir: ./.bare\n");
  git(holder, "remote", "set-url", "origin", "https://github.com/octo-org/bared.git");
  const tree = worktree(holder, `${holder}/tree`, "feat/tree");
  const answer = await read(holder);
  assert.deepEqual(shown(answer), [[[tree, "feat/tree"]]]);
  assert.deepEqual(homeOf(pr("feat/new", "octo-org/bared"), places(answer)), { root: tree, on: null, remote: "origin" });
}

// Going to the work: everything is told from what is read then. The folder gone, on another branch
// since, still right with a terminal in it, or with none.
{
  const work = { on: null, path: spaced, branch: "feat/spaced", headRepo: "octo-org/demo" };
  const judge = async (folders, terminals = [], target = work) => judgeWork(await read(...folders), target, terminals);
  const term = (address, folder) => ({ address, on: null, folder });
  assert.deepEqual(await judge([spaced]), { kind: "new" });
  assert.deepEqual(await judge([spaced, demo, nested], [term("a", demo), term("b", nested)]), { kind: "new" }, "terminals of the repository's other worktrees");
  assert.deepEqual(await judge([spaced, demo], [term("a", demo), term("b", spaced), term("c", spaced)]), { kind: "terminal", address: "b" });
  assert.deepEqual(await judge([demo, nested], [term("n", nested)], { ...work, path: demo, branch: "main" }), { kind: "new" }, "a terminal in a worktree inside this one isn't in it");
  assert.deepEqual(await judge([spaced], [], { ...work, headRepo: "octo-org/other" }), { kind: "moved" });
  assert.deepEqual(await judge([loose], [], { ...work, path: loose }), { kind: "moved" }, "a detached HEAD is on no branch");
  git(spaced, "checkout", "-q", "-b", "elsewhere");
  assert.deepEqual(await judge([spaced], [term("b", spaced)]), { kind: "moved" });
  rmSync(spaced, { recursive: true, force: true });
  assert.deepEqual(await judge([spaced]), { kind: "gone" });
}

// git still lists a worktree whose folder was moved away while a link to another worktree stands in
// its place. Going there is told from the folder's own HEAD, so it isn't gone to.
{
  const dir = repository("linked", { origin: "https://github.com/octo-org/linked.git" });
  const topic = worktree(dir, `${tmp}/linked-topic`, "topic");
  renameSync(topic, `${tmp}/linked-moved`);
  symlinkSync(dir, topic);
  const answer = await read(topic, dir), work = { on: null, path: topic, branch: "topic", headRepo: "octo-org/linked" };
  assert.deepEqual(shown(answer), [byPath([[dir, "main"], [topic, "topic"]])], "as git lists them");
  assert.deepEqual(judgeWork(answer, work, []), { kind: "moved" });
  assert.deepEqual(judgeWork(answer, work, [{ address: "a", on: null, folder: dir }]), { kind: "moved" });
}

// A submodule's repository is listed by its git folder: its worktree is the folder it is checked out
// in, known from a folder in it. With none asked for, that worktree is left out.
{
  const source = repository("child-source"), dir = repository("super", { origin: "https://github.com/octo-org/super.git" });
  git(dir, "-c", "protocol.file.allow=always", "submodule", "add", "-q", source, "child");
  const child = `${dir}/child`;
  git(child, "remote", "set-url", "origin", "https://github.com/octo-org/child.git");
  git(child, "checkout", "-q", "-b", "topic");
  mkdirSync(`${child}/src`);
  const linked = worktree(child, `${tmp}/child-linked`, "other"), topic = pr("topic", "octo-org/child");
  for (const folders of [[`${child}/src`, dir], [linked, dir, `${child}/src`]]) {
    const answer = await read(...folders), got = worktreeOf(topic, places(answer, `${child}/src`, [`${child}/src`]));
    assert.deepEqual([got?.path, got?.current, got?.held], [child, true, true]);
  }
  const terminal = { address: "a", on: null, folder: `${child}/src` }, work = { on: null, path: child, branch: "topic", headRepo: "octo-org/child" };
  assert.deepEqual(judgeWork(await read(child, terminal.folder), work, [terminal]), { kind: "terminal", address: "a" });
  assert.deepEqual(judgeWork(await read(child), work, []), { kind: "new" });

  const apart = places(await read(linked));
  assert.equal(worktreeOf(topic, apart), null);
  assert.equal(worktreeOf(pr("other", "octo-org/child"), apart).path, linked);
  assert.equal(homeOf(pr("new", "octo-org/child"), apart).root, linked);
}

// On a disk that takes both cases for one folder git may list a worktree in another case than the
// folder has: the branch it is on tells that they are one.
{
  const dir = repository("cases", { origin: "https://github.com/octo-org/cases.git" });
  mkdirSync(`${tmp}/CASED`);
  if (existsSync(`${tmp}/cased`)) {
    const listed = worktree(dir, `${tmp}/cased`, "topic"), folder = `${tmp}/CASED`;
    const answer = await read(dir, folder), got = worktreeOf(pr("topic", "octo-org/cases"), places(answer, folder, [folder]));
    assert.deepEqual([answer.folders[1].top, got.path, got.current, got.held], [folder, listed, true, true]);
    assert.deepEqual(judgeWork(await read(listed, dir, folder), { on: null, path: listed, branch: "topic", headRepo: "octo-org/cases" }, [{ address: "m", on: null, folder: dir }, { address: "a", on: null, folder }]), { kind: "terminal", address: "a" });
  }
}

// A folder whose HEAD git couldn't read isn't one that left the branch.
{
  const dir = repository("headless", { origin: "https://github.com/octo-org/headless.git" });
  const lost = (cmd, args, options) => {
    const script = args[1].replace("symbolic-ref -q", "symbolic-ref --lost");
    assert.notEqual(script, args[1]);
    return exec(cmd, ["-c", script, ...args.slice(2)], options);
  };
  assert.deepEqual(judgeWork(await readPlaces(lost, null, [dir]), { on: null, path: dir, branch: "main", headRepo: "octo-org/headless" }, []), { kind: "unread" });
}

console.log("ok");
