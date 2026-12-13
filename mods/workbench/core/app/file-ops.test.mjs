// bun file-ops.test.mjs: the file operations against throwaway folders (no app needed).
import "../../../../tools/test-env.mjs";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { REASONS, copyInto, copyName, createFile, createFolder, duplicate, freeName, nameParts, rename, validName } from "./file-ops.js";

const base = realpathSync(mkdtempSync(`${tmpdir()}/workbench-file-ops-`));
// Same shape as herdr's exec: resolves with { code, stdout, stderr }, rejects when it can't start.
const exec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
// A runner that must not be called: a name refused before anything runs.
let calls = 0;
const counted = (...args) => { calls++; return exec(...args); };
const refusing = () => Promise.reject(new Error("machine dev is unreachable"));

let n = 0;
const fresh = () => { const dir = `${base}/case-${++n}`; mkdirSync(dir); return dir; };
// What a folder holds, recursively: names, file contents and link targets, so "nothing changed"
// is one comparison.
function tree(dir) {
  const out = {};
  for (const name of readdirSync(dir).sort()) {
    const path = `${dir}/${name}`;
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) out[name] = { link: readlinkSync(path) };
    else if (stat.isDirectory()) out[name] = tree(path);
    else out[name] = readFileSync(path, "utf8");
  }
  return out;
}
// A folder with a file, a folder and a link to nothing, each already named "taken".
function crowded() {
  const dir = fresh();
  mkdirSync(`${dir}/file`); writeFileSync(`${dir}/file/taken`, "old");
  mkdirSync(`${dir}/folder`); mkdirSync(`${dir}/folder/taken`); writeFileSync(`${dir}/folder/taken/in`, "kept");
  mkdirSync(`${dir}/link`); symlinkSync(`${dir}/link/nowhere`, `${dir}/link/taken`);
  writeFileSync(`${dir}/source`, "new");
  mkdirSync(`${dir}/sourceDir`); writeFileSync(`${dir}/sourceDir/x`, "x");
  return dir;
}
const rootUser = process.getuid?.() === 0;
// Stand-ins: a runner whose PATH starts with a folder holding scripts named as the commands they
// stand in for (each a sh script body, which may call the real one as $REAL_<NAME>).
const realOf = (cmd) => execFileSync("sh", ["-c", `command -v ${cmd}`], { encoding: "utf8" }).trim();
const REAL = { REAL_CP: realOf("cp"), REAL_MV: realOf("mv"), REAL_LN: realOf("ln"), REAL_MKDIR: realOf("mkdir"), REAL_MKTEMP: realOf("mktemp") };
function standIns(scripts, env = {}) {
  const bin = `${base}/bin-${++n}`;
  mkdirSync(bin);
  for (const [name, body] of Object.entries(scripts)) {
    writeFileSync(`${bin}/${name}`, `#!/bin/sh\n${body}\n`);
    chmodSync(`${bin}/${name}`, 0o755);
  }
  return (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
    execFile(cmd, args, { cwd, env: { ...process.env, ...REAL, ...env, PATH: `${bin}:${process.env.PATH}` } }, (err, stdout, stderr) => {
      if (err && typeof err.code !== "number") return reject(err);
      resolve({ code: err ? err.code : 0, stdout, stderr });
    });
  });
}
// Another program putting a link at $PLANT_AT to $PLANT, once, right before the command runs:
// in the moment between the script's look at the new path and its write.
const PLANTING = `[ -e "$PLANT_AT" ] || [ -L "$PLANT_AT" ] || "$REAL_LN" -s "$PLANT" "$PLANT_AT"`;
const planting = (plant, at) => standIns({
  cp: `${PLANTING}\nexec "$REAL_CP" "$@"`,
  mv: `${PLANTING}\nexec "$REAL_MV" "$@"`,
  ln: `${PLANTING}\nexec "$REAL_LN" "$@"`,
  mkdir: `${PLANTING}\nexec "$REAL_MKDIR" "$@"`,
}, { PLANT: plant, PLANT_AT: at });
// A disk without hard links: ln -P fails as it does there; ln -s still works.
const NO_HARD_LINKS = `case "$1" in -*s*) ;; *) echo "ln: Operation not supported" >&2; exit 1 ;; esac`;
const UMASK = process.umask();
// `dir` under `mode` (chmod 500 by default: read, not write) while `body` runs, put back after so
// the folder can be removed.
async function locked(dir, body, mode = 0o500) {
  chmodSync(dir, mode);
  try { return await body(); } finally { chmodSync(dir, 0o755); }
}

// The reasons are the six the callers word.
assert.deepEqual([...REASONS].sort(), ["denied", "exists", "failed", "invalid", "missing", "unreachable"]);

// Names: the empty name, "." and "..", and a name holding "/" or NUL are refused, before any
// command runs; any other name, spaces, quotes, "$" and a leading "-" included, is taken as it is.
{
  for (const bad of ["", ".", "..", "a/b", "/", "a\0b"]) assert.equal(validName(bad), false, JSON.stringify(bad));
  for (const good of ["a", ".env", "...", " a ", "-n", "한글 파일.md"]) assert.equal(validName(good), true, good);
  assert.throws(() => validName(undefined), TypeError);
  const dir = fresh();
  writeFileSync(`${dir}/f`, "f");
  calls = 0;
  for (const bad of ["", ".", "..", "a/b", "a\0b"]) {
    assert.deepEqual(await createFile(counted, dir, bad), { ok: false, reason: "invalid" });
    assert.deepEqual(await createFolder(counted, dir, bad), { ok: false, reason: "invalid" });
    assert.deepEqual(await rename(counted, `${dir}/f`, bad), { ok: false, reason: "invalid" });
    assert.deepEqual(await duplicate(counted, `${dir}/f`, bad), { ok: false, reason: "invalid" });
  }
  assert.equal(calls, 0);
  assert.deepEqual(tree(dir), { f: "f" });
}

// A path that is not absolute is the caller's mistake, and throws.
{
  await assert.rejects(createFile(exec, "relative/dir", "a"), TypeError);
  await assert.rejects(rename(exec, "a.txt", "b.txt"), TypeError);
  await assert.rejects(copyInto(exec, ["a.txt"], base), TypeError);
  await assert.rejects(copyInto(exec, [], base), TypeError);
}

// freeName: the name itself when free, else "stem N.ext" from 2 up, by the last dot of a file's
// name; a leading or trailing dot is no extension, and a folder has none.
{
  assert.equal(freeName([], "a.txt"), "a.txt");
  assert.equal(freeName(["a.txt"], "a.txt"), "a 2.txt");
  assert.equal(freeName(["a.txt", "a 2.txt"], "a.txt"), "a 3.txt");
  assert.equal(freeName(["a.txt", "a 3.txt"], "a.txt"), "a 2.txt");
  assert.equal(freeName(["a.test.mjs"], "a.test.mjs"), "a.test 2.mjs");
  assert.equal(freeName([".env"], ".env"), ".env 2");
  assert.equal(freeName([".eslintrc.json"], ".eslintrc.json"), ".eslintrc 2.json");
  assert.equal(freeName(["Makefile"], "Makefile"), "Makefile 2");
  assert.equal(freeName(["a."], "a."), "a. 2");
  assert.equal(freeName(["Chapter 2.md"], "Chapter 2.md"), "Chapter 2 2.md");
  assert.equal(freeName(["v1.2"], "v1.2", { folder: true }), "v1.2 2");
  assert.equal(freeName(["src"], "src", { folder: true }), "src 2");
  // Taken regardless of case and Unicode normalization, as macOS's file systems compare names.
  assert.equal(freeName(["A.TXT"], "a.txt"), "a 2.txt");
  assert.equal(freeName(["한글.md".normalize("NFD")], "한글.md".normalize("NFC")), "한글 2.md");
  assert.equal(freeName(new Set(["a"]), "a"), "a 2");
  assert.deepEqual(nameParts("a.b.c"), { stem: "a.b", extension: ".c" });
  assert.deepEqual(nameParts("a.b.c", { folder: true }), { stem: "a.b.c", extension: "" });
}

// createFile and createFolder make what they say at dir/name and answer its path; names with
// spaces, quotes, "$", backquotes and a leading "-" land as typed.
{
  const dir = fresh();
  const odd = "it's $HOME `x` \"q\".txt";
  assert.deepEqual(await createFile(exec, dir, odd), { ok: true, path: `${dir}/${odd}` });
  assert.deepEqual(await createFile(exec, `${dir}/`, "-n"), { ok: true, path: `${dir}/-n` });
  assert.deepEqual(await createFolder(exec, dir, "새 폴더"), { ok: true, path: `${dir}/새 폴더` });
  assert.deepEqual(tree(dir), { "-n": "", [odd]: "", "새 폴더": {} });
}

// Nothing is written over: a file, a folder or a link to nothing already at the new path is
// "exists" for every operation, and the folder is as it was, nothing put into the folder.
{
  for (const kind of ["file", "folder", "link"]) {
    const dir = crowded();
    const before = tree(dir);
    const at = `${dir}/${kind}`;
    assert.deepEqual(await createFile(exec, at, "taken"), { ok: false, reason: "exists" }, kind);
    assert.deepEqual(await createFolder(exec, at, "taken"), { ok: false, reason: "exists" }, kind);
    renameSync(`${dir}/source`, `${at}/source`);
    renameSync(`${dir}/sourceDir`, `${at}/sourceDir`);
    const placed = tree(dir);
    assert.deepEqual(await rename(exec, `${at}/source`, "taken"), { ok: false, reason: "exists" }, kind);
    assert.deepEqual(await rename(exec, `${at}/sourceDir`, "taken"), { ok: false, reason: "exists" }, kind);
    assert.deepEqual(await duplicate(exec, `${at}/source`, "taken"), { ok: false, reason: "exists" }, kind);
    assert.deepEqual(await duplicate(exec, `${at}/sourceDir`, "taken"), { ok: false, reason: "exists" }, kind);
    assert.deepEqual(tree(dir), placed, kind);
    assert.equal(before[kind].taken !== undefined, true);
    assert.equal(existsSync(`${dir}/link/nowhere`), false);
  }
}

// rename moves the entry to its new name in the same folder; a name that only changes case
// works on a file system that ignores case too; the same name is a success that runs nothing.
{
  const dir = fresh();
  writeFileSync(`${dir}/a.txt`, "a");
  mkdirSync(`${dir}/d`); writeFileSync(`${dir}/d/in`, "in");
  assert.deepEqual(await rename(exec, `${dir}/a.txt`, "b.txt"), { ok: true, path: `${dir}/b.txt` });
  assert.deepEqual(await rename(exec, `${dir}/d/`, "e"), { ok: true, path: `${dir}/e` });
  assert.deepEqual(tree(dir), { "b.txt": "a", e: { in: "in" } });
  assert.deepEqual(await rename(exec, `${dir}/b.txt`, "B.txt"), { ok: true, path: `${dir}/B.txt` });
  assert.deepEqual(tree(dir), { "B.txt": "a", e: { in: "in" } });
  calls = 0;
  assert.deepEqual(await rename(counted, `${dir}/B.txt`, "B.txt"), { ok: true, path: `${dir}/B.txt` });
  assert.equal(calls, 0);
  // Another file that only differs in case is no reason to write over it.
  writeFileSync(`${dir}/c.txt`, "c");
  if (existsSync(`${dir}/C.TXT`)) {
    writeFileSync(`${dir}/D.txt`, "d");
    assert.deepEqual(await rename(exec, `${dir}/D.txt`, "c.TXT"), { ok: false, reason: "exists" });
    assert.equal(readFileSync(`${dir}/c.txt`, "utf8"), "c");
  }
}

// A link is never the same entry as the file it points to: a rename of one to the other's name
// is "exists" and leaves both as they were. caseBlind stands in for a file system that minds
// case, where "Notes.md" and "notes.md" are two entries: it runs the rename as one whose names
// differ only in case. A link whose own name only changes case is renamed and stays a link.
{
  const caseBlind = (cmd, args, opts) => exec(cmd, [...args.slice(0, -1), "same"], opts);
  const dir = fresh();
  writeFileSync(`${dir}/keep.txt`, "KEEP");
  mkdirSync(`${dir}/d`); writeFileSync(`${dir}/d/in`, "in");
  symlinkSync("keep.txt", `${dir}/alias`);
  symlinkSync("d", `${dir}/dl`);
  const before = tree(dir);
  for (const run of [exec, caseBlind]) {
    const how = run === exec ? "exec" : "caseBlind";
    assert.deepEqual(await rename(run, `${dir}/alias`, "keep.txt"), { ok: false, reason: "exists" }, how);
    assert.deepEqual(tree(dir), before, how);
    assert.deepEqual(await rename(run, `${dir}/keep.txt`, "alias"), { ok: false, reason: "exists" }, how);
    assert.deepEqual(tree(dir), before, how);
  }
  assert.deepEqual(await rename(exec, `${dir}/alias`, "ALIAS"), { ok: true, path: `${dir}/ALIAS` });
  assert.deepEqual(await rename(exec, `${dir}/dl`, "DL"), { ok: true, path: `${dir}/DL` });
  assert.deepEqual(tree(dir), { ALIAS: { link: "keep.txt" }, DL: { link: "d" }, d: { in: "in" }, "keep.txt": "KEEP" });
  // An empty folder, and a link to one, only change case too: listed through, they would show
  // no entry to compare.
  mkdirSync(`${dir}/empty`);
  symlinkSync("empty", `${dir}/el`);
  assert.deepEqual(await rename(exec, `${dir}/empty`, "Empty"), { ok: true, path: `${dir}/Empty` });
  assert.deepEqual(await rename(exec, `${dir}/el`, "EL"), { ok: true, path: `${dir}/EL` });
}

// duplicate copies a folder with all it holds, links staying links; the source stays.
{
  const dir = fresh();
  mkdirSync(`${dir}/src/deep`, { recursive: true });
  writeFileSync(`${dir}/src/a.js`, "a");
  writeFileSync(`${dir}/src/deep/.hidden`, "h");
  symlinkSync("a.js", `${dir}/src/to-a`);
  symlinkSync("nowhere", `${dir}/src/broken`);
  const before = tree(`${dir}/src`);
  assert.deepEqual(await duplicate(exec, `${dir}/src`, "src 2"), { ok: true, path: `${dir}/src 2` });
  assert.deepEqual(tree(`${dir}/src 2`), before);
  assert.deepEqual(tree(`${dir}/src`), before);
  writeFileSync(`${dir}/f.md`, "f");
  assert.deepEqual(await duplicate(exec, `${dir}/f.md`, "f 2.md"), { ok: true, path: `${dir}/f 2.md` });
  assert.equal(readFileSync(`${dir}/f 2.md`, "utf8"), "f");
}

// Copies keep what cp -R gives: the folder's permissions, hidden files at its top, the file's
// executable bit.
{
  const dir = fresh();
  mkdirSync(`${dir}/d`); writeFileSync(`${dir}/d/.top`, "t"); chmodSync(`${dir}/d`, 0o750);
  writeFileSync(`${dir}/run.sh`, "r"); chmodSync(`${dir}/run.sh`, 0o755);
  assert.deepEqual(await duplicate(exec, `${dir}/d`, "d 2"), { ok: true, path: `${dir}/d 2` });
  assert.deepEqual(tree(`${dir}/d 2`), { ".top": "t" });
  assert.equal(lstatSync(`${dir}/d 2`).mode & 0o777, 0o750 & ~UMASK);
  assert.deepEqual(await duplicate(exec, `${dir}/run.sh`, "run 2.sh"), { ok: true, path: `${dir}/run 2.sh` });
  assert.equal(lstatSync(`${dir}/run 2.sh`).mode & 0o777, 0o755 & ~UMASK);
  chmodSync(`${dir}/d`, 0o755);
  assert.deepEqual(Object.keys(tree(dir)).sort(), ["d", "d 2", "run 2.sh", "run.sh"], "no folder of the copy's own is left");
}

// A link another program puts at the new path after the script looked, to a file only the user
// can write, is never followed: a duplicate is "exists" and a paste takes the next name; the file
// it points to keeps its content. A link to a folder: nothing is copied or moved into it.
{
  const dir = fresh();
  mkdirSync(`${dir}/private`); writeFileSync(`${dir}/private/secret`, "secret"); chmodSync(`${dir}/private/secret`, 0o600);
  writeFileSync(`${dir}/private/a.txt`, "kept");
  mkdirSync(`${dir}/shared`); writeFileSync(`${dir}/shared/a.txt`, "new");
  symlinkSync("a.txt", `${dir}/shared/alias`);
  mkdirSync(`${dir}/shared/d`); writeFileSync(`${dir}/shared/d/in`, "in");
  const victim = tree(`${dir}/private`);
  const gap = async (name, op, want, plant = `${dir}/private/secret`) => {
    const at = `${dir}/shared/${name}`;
    const result = await op(planting(plant, at));
    assert.deepEqual(tree(`${dir}/private`), victim, name);
    assert.deepEqual(result, want, name);
    assert.equal(readlinkSync(at), plant, name);
    rmSync(at);
  };
  const exists = { ok: false, reason: "exists" };
  await gap("a 2.txt", (run) => duplicate(run, `${dir}/shared/a.txt`, "a 2.txt"), exists);
  await gap("alias 2", (run) => duplicate(run, `${dir}/shared/alias`, "alias 2"), exists);
  await gap("d 2", (run) => duplicate(run, `${dir}/shared/d`, "d 2"), exists, `${dir}/private`);
  await gap("b.txt", (run) => rename(run, `${dir}/shared/a.txt`, "b.txt"), exists, `${dir}/private`);
  await gap("e", (run) => rename(run, `${dir}/shared/d`, "e"), exists, `${dir}/private`);
  mkdirSync(`${dir}/into`);
  const pasted = await copyInto(planting(`${dir}/private/secret`, `${dir}/into/a.txt`), [`${dir}/shared/a.txt`], `${dir}/into`);
  assert.deepEqual(pasted, { ok: true, paths: [`${dir}/into/a 2.txt`] });
  assert.deepEqual(tree(`${dir}/private`), victim);
  assert.deepEqual(tree(`${dir}/into`), { "a 2.txt": "new", "a.txt": { link: `${dir}/private/secret` } });
  assert.deepEqual(tree(`${dir}/shared`), { "a.txt": "new", alias: { link: "a.txt" }, d: { in: "in" } }, "nothing moved, no folder of the copy's own left");
}

// On a disk without hard links a file, a link and a rename still work, and a link put at the new
// path in the gap is still not followed.
{
  const dir = fresh();
  chmodSync(dir, 0o755);
  const noLinks = standIns({ ln: NO_HARD_LINKS + `\nexec "$REAL_LN" "$@"` });
  writeFileSync(`${dir}/run.sh`, "r"); chmodSync(`${dir}/run.sh`, 0o755);
  symlinkSync("run.sh", `${dir}/alias`);
  assert.deepEqual(await duplicate(noLinks, `${dir}/run.sh`, "run 2.sh"), { ok: true, path: `${dir}/run 2.sh` });
  assert.equal(lstatSync(`${dir}/run 2.sh`).mode & 0o777, 0o755 & ~UMASK);
  assert.deepEqual(await duplicate(noLinks, `${dir}/alias`, "alias 2"), { ok: true, path: `${dir}/alias 2` });
  assert.deepEqual(await rename(noLinks, `${dir}/run 2.sh`, "moved.sh"), { ok: true, path: `${dir}/moved.sh` });
  assert.deepEqual(tree(dir), { alias: { link: "run.sh" }, "alias 2": { link: "run.sh" }, "moved.sh": "r", "run.sh": "r" });
  writeFileSync(`${dir}/secret`, "secret");
  const both = standIns({ cp: `${PLANTING}\nexec "$REAL_CP" "$@"`, ln: NO_HARD_LINKS + `\nexec "$REAL_LN" "$@"` }, { PLANT: `${dir}/secret`, PLANT_AT: `${dir}/copy.sh` });
  assert.deepEqual(await duplicate(both, `${dir}/run.sh`, "copy.sh"), { ok: false, reason: "exists" });
  assert.equal(readFileSync(`${dir}/secret`, "utf8"), "secret");
  assert.equal(readlinkSync(`${dir}/copy.sh`), `${dir}/secret`);
}

// Where mv has neither -T nor -h (busybox and the like), a rename by plain mv is refused in a
// folder other accounts can change: they can put a link at the new name even when the sticky bit
// is on. On a disk without hard links, a file's copy is refused where others can remove the empty
// file it writes into: write bits for group or others, without the sticky bit on a folder of the
// user's. Refused, nothing changes and the answer says why; in a folder only the user can write
// in, both still work.
{
  const PLAIN_MV = `[ "$1" = --version ] && exit 1\nexec "$REAL_MV" "$@"`;
  const LINUX = "echo Linux";
  const NO_LN = NO_HARD_LINKS + `\nexec "$REAL_LN" "$@"`;
  const busybox = standIns({ mv: PLAIN_MV, uname: LINUX });
  const busyboxNoLinks = standIns({ mv: PLAIN_MV, uname: LINUX, ln: NO_LN });
  const noLinks = standIns({ ln: NO_LN });
  const setUp = (mode) => {
    const dir = fresh();
    mkdirSync(`${dir}/d`); writeFileSync(`${dir}/d/in`, "in");
    writeFileSync(`${dir}/a.txt`, "a");
    chmodSync(dir, mode);
    return dir;
  };
  const refused = (result, what) => {
    assert.equal(result.ok, false, what);
    assert.equal(result.reason, "failed", what);
    assert.match(result.detail, /other users can write in this folder/, what);
  };
  const before = { "a.txt": "a", d: { in: "in" } };
  for (const mode of [0o777, 0o775, 0o757, 0o1777]) {
    const what = mode.toString(8);
    const dir = setUp(mode);
    refused(await rename(busybox, `${dir}/d`, "e"), `folder in ${what}`);
    refused(await rename(busyboxNoLinks, `${dir}/a.txt`, "b.txt"), `file in ${what}`);
    assert.deepEqual(tree(dir), before, what);
  }
  for (const mode of [0o777, 0o775, 0o757]) {
    const what = mode.toString(8);
    const dir = setUp(mode);
    refused(await duplicate(noLinks, `${dir}/a.txt`, "a 2.txt"), `copy in ${what}`);
    assert.deepEqual(tree(dir), before, `copy in ${what}: no file, no folder of the copy's own`);
  }
  // The rename the refusal keeps from happening: a link to a folder only the user can write in,
  // put at the new name after the look, which plain mv would move the folder into.
  {
    const dir = setUp(0o777);
    mkdirSync(`${dir}/private`); chmodSync(`${dir}/private`, 0o700);
    const plantingMv = standIns({ mv: `${PLANTING}\n${PLAIN_MV}`, uname: LINUX }, { PLANT: `${dir}/private`, PLANT_AT: `${dir}/e` });
    refused(await rename(plantingMv, `${dir}/d`, "e"), "planted");
    assert.deepEqual(tree(`${dir}/private`), {});
    assert.deepEqual(tree(dir), { ...before, e: { link: `${dir}/private` }, private: {} });
  }
  {
    const dir = setUp(0o755);
    assert.deepEqual(await rename(busybox, `${dir}/d`, "e"), { ok: true, path: `${dir}/e` });
    assert.deepEqual(await rename(busyboxNoLinks, `${dir}/a.txt`, "b.txt"), { ok: true, path: `${dir}/b.txt` });
    assert.deepEqual(tree(dir), { "b.txt": "a", e: { in: "in" } });
  }
  for (const mode of [0o755, 0o1777]) {
    const dir = setUp(mode);
    assert.deepEqual(await duplicate(noLinks, `${dir}/a.txt`, "a 2.txt"), { ok: true, path: `${dir}/a 2.txt` }, mode.toString(8));
    assert.deepEqual(tree(dir), { ...before, "a 2.txt": "a" }, mode.toString(8));
  }
}

// Another program that swaps the folder the copy just made (the new folder, or the script's own
// folder for a file) for a link to an empty folder only the user can write in is not followed
// into it: nothing is copied there, its permissions stay, and the copy fails.
{
  const dir = fresh();
  mkdirSync(`${dir}/src`); writeFileSync(`${dir}/src/authorized_keys`, "key"); chmodSync(`${dir}/src`, 0o755);
  writeFileSync(`${dir}/file`, "key");
  const SWAP = `rmdir "$made" && "$REAL_LN" -s "$VICTIM" "$made"`;
  const swapping = (victim) => standIns({
    mkdir: `"$REAL_MKDIR" "$@" || exit; for made; do :; done; ${SWAP}`,
    mktemp: `made=$("$REAL_MKTEMP" "$@") || exit; ${SWAP}; echo "$made"`,
  }, { VICTIM: victim });
  for (const [from, name] of [[`${dir}/src`, "src 2"], [`${dir}/file`, "file 2"]]) {
    const victim = `${dir}/victim of ${name}`;
    mkdirSync(victim); chmodSync(victim, 0o700);
    const result = await duplicate(swapping(victim), from, name);
    assert.deepEqual(tree(victim), {}, name);
    assert.equal(lstatSync(victim).mode & 0o777, 0o700, name);
    assert.equal(result.ok, false, name);
    assert.equal(result.reason, "failed", name);
  }
}

// A copy that fails leaves no folder of its own behind.
{
  const dir = fresh();
  writeFileSync(`${dir}/a`, "a");
  const broken = standIns({ cp: `echo "cp: boom" >&2; exit 1` });
  assert.deepEqual(await duplicate(broken, `${dir}/a`, "b"), { ok: false, reason: "failed", detail: "cp: boom" });
  assert.deepEqual(tree(dir), { a: "a" });
}

// copyName proposes the duplicate's name from the folder as it is now.
{
  const dir = fresh();
  writeFileSync(`${dir}/a.txt`, "");
  writeFileSync(`${dir}/a 2.txt`, "");
  mkdirSync(`${dir}/v1.2`);
  writeFileSync(`${dir}/.env`, "");
  assert.deepEqual(await copyName(exec, `${dir}/a.txt`), { ok: true, name: "a 3.txt" });
  assert.deepEqual(await copyName(exec, `${dir}/v1.2`), { ok: true, name: "v1.2 2" });
  assert.deepEqual(await copyName(exec, `${dir}/.env`), { ok: true, name: ".env 2" });
  assert.deepEqual(await copyName(exec, `${dir}/gone`), { ok: false, reason: "missing" });
}

// copyInto keeps each source's name when free, else takes freeName's next one, in the same
// folder too; folders come with all they hold.
{
  const dir = fresh();
  mkdirSync(`${dir}/from`); mkdirSync(`${dir}/to`);
  writeFileSync(`${dir}/from/a.txt`, "new");
  mkdirSync(`${dir}/from/pkg.v2`); writeFileSync(`${dir}/from/pkg.v2/in`, "in");
  writeFileSync(`${dir}/to/a.txt`, "old");
  const sources = [`${dir}/from/a.txt`, `${dir}/from/pkg.v2`];
  assert.deepEqual(await copyInto(exec, sources, `${dir}/to`), { ok: true, paths: [`${dir}/to/a 2.txt`, `${dir}/to/pkg.v2`] });
  assert.deepEqual(await copyInto(exec, sources, `${dir}/to`), { ok: true, paths: [`${dir}/to/a 3.txt`, `${dir}/to/pkg.v2 2`] });
  assert.deepEqual(tree(`${dir}/to`), { "a 2.txt": "new", "a 3.txt": "new", "a.txt": "old", "pkg.v2": { in: "in" }, "pkg.v2 2": { in: "in" } });
  assert.deepEqual(await copyInto(exec, [`${dir}/from/a.txt`], `${dir}/from`), { ok: true, paths: [`${dir}/from/a 2.txt`] });
}

// A name taken by a link to nothing, which a listing by -e alone would miss, is stepped over too.
{
  const dir = fresh();
  writeFileSync(`${dir}/a.txt`, "new");
  mkdirSync(`${dir}/to`);
  symlinkSync("nowhere", `${dir}/to/a.txt`);
  assert.deepEqual(await copyInto(exec, [`${dir}/a.txt`], `${dir}/to`), { ok: true, paths: [`${dir}/to/a 2.txt`] });
  assert.equal(readlinkSync(`${dir}/to/a.txt`), "nowhere");
}

// A folder pasted into itself, or into a folder inside it, is refused before anything runs.
{
  const dir = fresh();
  mkdirSync(`${dir}/d/inner`, { recursive: true });
  calls = 0;
  assert.deepEqual(await copyInto(counted, [`${dir}/d`], `${dir}/d`), { ok: false, reason: "invalid", at: `${dir}/d`, paths: [] });
  assert.deepEqual(await copyInto(counted, [`${dir}/d/`], `${dir}/d/inner`), { ok: false, reason: "invalid", at: `${dir}/d`, paths: [] });
  assert.equal(calls, 0);
  assert.deepEqual(tree(dir), { d: { inner: {} } });
}

// "Into itself" is judged on the paths with links resolved: a folder reached through a link to
// the source, or a source named through a link to its parent, is refused and nothing is made. A
// link to elsewhere is no reason to refuse.
{
  const dir = fresh();
  mkdirSync(`${dir}/d/inner`, { recursive: true });
  mkdirSync(`${dir}/other`);
  symlinkSync(`${dir}/d`, `${dir}/to-d`);
  symlinkSync(dir, `${dir}/up`);
  symlinkSync(`${dir}/other`, `${dir}/to-other`);
  const before = tree(dir);
  assert.deepEqual(await copyInto(exec, [`${dir}/d`], `${dir}/to-d/inner`), { ok: false, reason: "invalid", at: `${dir}/d`, paths: [] });
  assert.deepEqual(await copyInto(exec, [`${dir}/d`], `${dir}/to-d`), { ok: false, reason: "invalid", at: `${dir}/d`, paths: [] });
  assert.deepEqual(await copyInto(exec, [`${dir}/up/d`], `${dir}/d/inner`), { ok: false, reason: "invalid", at: `${dir}/up/d`, paths: [] });
  assert.deepEqual(tree(dir), before);
  assert.deepEqual(await copyInto(exec, [`${dir}/d`], `${dir}/to-other`), { ok: true, paths: [`${dir}/to-other/d`] });
  assert.deepEqual(tree(`${dir}/other`), { d: { inner: {} } });
  // A link to a folder is copied as a link, so pasting it into that folder is no loop.
  assert.deepEqual(await copyInto(exec, [`${dir}/to-d`], `${dir}/d/inner`), { ok: true, paths: [`${dir}/d/inner/to-d`] });
  assert.equal(readlinkSync(`${dir}/d/inner/to-d`), `${dir}/d`);
}

// The same folder named another way (its name in NFD where the disk holds NFC, as the clipboard
// gives it back; another case on a disk that ignores case; the Data volume's path on macOS) is
// still the source: a paste into a folder inside it is refused and nothing is made. Each case
// runs only where the disk finds the folder under that name.
{
  const dir = fresh();
  const name = "폴더".normalize("NFC");
  mkdirSync(`${dir}/${name}/하위`, { recursive: true });
  mkdirSync(`${dir}/Src/sub`, { recursive: true });
  const before = tree(dir);
  const others = [
    [`${dir}/${name.normalize("NFD")}`, `${dir}/${name}/하위`],
    [`${dir}/src`, `${dir}/Src/sub`],
    [`/System/Volumes/Data${dir}/Src`, `${dir}/Src/sub`],
  ];
  let ran = 0;
  for (const [source, into] of others) {
    if (!existsSync(source) || !lstatSync(source).isDirectory()) continue;
    ran++;
    assert.deepEqual(await copyInto(exec, [source], into), { ok: false, reason: "invalid", at: source, paths: [] }, source);
    assert.deepEqual(tree(dir), before, source);
  }
  if (!ran) console.log("skip: this disk tells every other name of a folder apart");
}

// A source that is gone is "missing": copyInto stops there, keeping the copies made before it.
{
  const dir = fresh();
  writeFileSync(`${dir}/a`, "a"); mkdirSync(`${dir}/to`);
  assert.deepEqual(await copyInto(exec, [`${dir}/a`, `${dir}/gone`, `${dir}/a`], `${dir}/to`),
    { ok: false, reason: "missing", at: `${dir}/gone`, paths: [`${dir}/to/a`] });
  assert.deepEqual(tree(`${dir}/to`), { a: "a" });
  assert.deepEqual(await rename(exec, `${dir}/gone`, "b"), { ok: false, reason: "missing" });
  assert.deepEqual(await duplicate(exec, `${dir}/gone`, "b"), { ok: false, reason: "missing" });
  assert.deepEqual(await createFile(exec, `${dir}/no-folder`, "b"), { ok: false, reason: "missing" });
  assert.deepEqual(await createFolder(exec, `${dir}/no-folder`, "b"), { ok: false, reason: "missing" });
  assert.deepEqual(await copyInto(exec, [`${dir}/a`], `${dir}/no-folder`), { ok: false, reason: "missing", at: `${dir}/no-folder`, paths: [] });
  assert.deepEqual(tree(dir), { a: "a", to: { a: "a" } });
}

// A folder the user cannot write in is "denied" for every operation, and stays as it was.
if (rootUser) {
  console.log("skip: running as root, where chmod 500 denies nothing");
} else {
  const dir = fresh();
  mkdirSync(`${dir}/ro`); writeFileSync(`${dir}/ro/a`, "a");
  writeFileSync(`${dir}/b`, "b");
  const before = tree(dir);
  await locked(`${dir}/ro`, async () => {
    assert.deepEqual(await createFile(exec, `${dir}/ro`, "n"), { ok: false, reason: "denied" });
    assert.deepEqual(await createFolder(exec, `${dir}/ro`, "n"), { ok: false, reason: "denied" });
    assert.deepEqual(await rename(exec, `${dir}/ro/a`, "n"), { ok: false, reason: "denied" });
    assert.deepEqual(await duplicate(exec, `${dir}/ro/a`, "n"), { ok: false, reason: "denied" });
    assert.deepEqual(await copyInto(exec, [`${dir}/b`], `${dir}/ro`), { ok: false, reason: "denied", at: `${dir}/ro`, paths: [] });
  });
  assert.deepEqual(tree(dir), before);
  // A source that cannot be read is "denied" too, and nothing is made.
  chmodSync(`${dir}/b`, 0o000);
  try {
    assert.deepEqual(await duplicate(exec, `${dir}/b`, "c"), { ok: false, reason: "denied" });
  } finally { chmodSync(`${dir}/b`, 0o644); }
  assert.equal(existsSync(`${dir}/c`), false);
}

// When cp itself fails, inside a folder it was copying, the answer is "failed" with its words.
if (!rootUser) {
  const dir = fresh();
  mkdirSync(`${dir}/src/closed`, { recursive: true });
  writeFileSync(`${dir}/src/closed/secret`, "s");
  const result = await locked(`${dir}/src/closed`, () => duplicate(exec, `${dir}/src`, "src 2"), 0o000);
  if (existsSync(`${dir}/src 2/closed`)) chmodSync(`${dir}/src 2/closed`, 0o755);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "failed");
  assert.match(result.detail, /closed/);
}

// A runner that rejects (the machine out of reach, no sh) is "unreachable", with its words.
{
  const unreachable = { ok: false, reason: "unreachable", detail: "machine dev is unreachable" };
  assert.deepEqual(await createFile(refusing, "/x", "a"), unreachable);
  assert.deepEqual(await createFolder(refusing, "/x", "a"), unreachable);
  assert.deepEqual(await rename(refusing, "/x/a", "b"), unreachable);
  assert.deepEqual(await duplicate(refusing, "/x/a", "b"), unreachable);
  assert.deepEqual(await copyName(refusing, "/x/a"), unreachable);
  assert.deepEqual(await copyInto(refusing, ["/x/a"], "/y"), { ...unreachable, at: "/y", paths: [] });
}

rmSync(base, { recursive: true, force: true });
console.log("file-ops: ok");
