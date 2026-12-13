// node --test: a save on this computer with a real sh and real files, writeTextFile standing in
// for Herdr's: it compares, then puts a new file with the old one's mode in its place, which a
// file's own mode does not stop (docs/herdr-mod-platform.md).
import "../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, renameSync, chmodSync, statSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { writeLocal } from "./local-write.js";

const exec = (cmd, args = []) => new Promise((resolve, reject) => {
  execFile(cmd, args, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const readTextFile = async (path) => {
  try { return readFileSync(path, "utf8"); }
  catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error(`\`herdr.readTextFile\`: ${error.message}`);
  }
};
const writeTextFile = async (path, text, expected) => {
  const disk = await readTextFile(path);
  if (disk !== expected) throw new Error("`herdr.writeTextFile`: The file changed since it was read");
  const temp = `${path}.herdr-app-write-1`;
  writeFileSync(temp, text);
  if (disk !== null) chmodSync(temp, statSync(path).mode & 0o777);
  renameSync(temp, path);
};
const host = { exec, readTextFile, writeTextFile };
const folder = () => mkdtempSync(`${tmpdir()}/workbench-local-write-`);

test("a file the user cannot write is refused for permission and keeps its text", async () => {
  const path = `${folder()}/locked.md`;
  writeFileSync(path, "before\n");
  chmodSync(path, 0o444);
  assert.deepEqual(await writeLocal(host, path, "after\n", "before\n"), { saved: false, failure: { reason: "permission" } });
  assert.equal(readFileSync(path, "utf8"), "before\n");
  assert.equal(statSync(path).mode & 0o777, 0o444);
});

// The look itself gives no answer: exec rejects (no `sh` to start), or `sh` exits otherwise than
// 0 or 1. The file may be one the user cannot write, which writeTextFile would replace.
test("a look at the permission that gives no answer writes nothing and says so", async () => {
  for (const look of [
    async () => { throw new Error("`herdr.exec`: No such file or directory (os error 2)"); },
    async () => ({ code: 127, stdout: "", stderr: "sh: not found" }),
    async () => ({ code: 2, stdout: "", stderr: "" }),
  ]) {
    const path = `${folder()}/locked.md`;
    writeFileSync(path, "before\n");
    chmodSync(path, 0o444);
    let writes = 0;
    const counted = { ...host, exec: look, writeTextFile: async (...args) => { writes++; return writeTextFile(...args); } };
    assert.deepEqual(await writeLocal(counted, path, "after\n", "before\n"), { saved: false, failure: { reason: "unchecked" } });
    assert.equal(writes, 0);
    assert.equal(readFileSync(path, "utf8"), "before\n");
  }
});

// A Windows window may have no `sh`: the file is written without the look.
test("a Windows window writes without the look", async () => {
  const path = `${folder()}/open.md`;
  writeFileSync(path, "before\n");
  let looks = 0;
  const windows = { ...host, exec: async () => { looks++; throw new Error("no sh"); } };
  assert.deepEqual(await writeLocal(windows, path, "after\n", "before\n", { platform: "windows" }), { saved: true });
  assert.equal(looks, 0);
  assert.equal(readFileSync(path, "utf8"), "after\n");
});

test("a file the user can write is saved", async () => {
  const path = `${folder()}/open.md`;
  writeFileSync(path, "before\n");
  assert.deepEqual(await writeLocal(host, path, "after\n", "before\n"), { saved: true });
  assert.equal(readFileSync(path, "utf8"), "after\n");
});

test("a file changed or gone since it was read is not written, and its text now comes back", async () => {
  const path = `${folder()}/moved.md`;
  writeFileSync(path, "theirs\n");
  assert.deepEqual(await writeLocal(host, path, "mine\n", "before\n"), { saved: false, disk: "theirs\n" });
  const gone = `${folder()}/gone.md`;
  assert.deepEqual(await writeLocal(host, gone, "mine\n", "before\n"), { saved: false, disk: null });
  assert.equal(existsSync(gone), false);
});
