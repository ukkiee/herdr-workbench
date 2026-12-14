// Temporary folders for tests and tools. tempDir(prefix) makes one under os.tmpdir() (TMPDIR
// when set) and removes it when the process ends, however it ends: done, process.exit(), a
// thrown assertion, an unhandled rejection, or SIGINT, SIGTERM or SIGHUP. A folder a test left
// without read or write permission (chmod 000 or 500) is opened up first, so it goes too.
// SIGKILL ends a process before any of this runs; tools/check.mjs gives each test file its own
// TMPDIR and fails one that leaves anything there.
//   import { tempDir } from "../tools/temp-dir.mjs";
//   const base = realpathSync(tempDir("git-tools-x-"));
// The folder is what mkdtempSync returns: wrap it in realpathSync where a test compares real
// paths (on macOS os.tmpdir() is under /var, a link to /private/var).
import { chmodSync, lstatSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const made = new Set();
const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];

export function tempDir(prefix) {
  if (typeof prefix !== "string" || prefix === "" || prefix.includes("/")) throw new TypeError(`tempDir: a folder name prefix, got ${JSON.stringify(prefix)}`);
  const dir = mkdtempSync(join(tmpdir(), prefix));
  if (!armed) arm();
  made.add(dir);
  return dir;
}

// Removes dir and everything under it; a missing dir is nothing to do. Throws what still stops it.
export function removeTree(dir) {
  try {
    rmSync(dir, { recursive: true, force: true });
    return;
  } catch (e) {
    if (e.code !== "EACCES" && e.code !== "EPERM" && e.code !== "ENOTEMPTY") throw e;
  }
  openUp(dir);
  rmSync(dir, { recursive: true, force: true });
}

// A folder needs read and execute to be listed and write to have its entries removed; a file
// needs nothing of its own. Links are not followed: their targets are not ours.
function openUp(path) {
  let stat;
  try { stat = lstatSync(path); } catch (e) { if (e.code === "ENOENT") return; throw e; }
  if (!stat.isDirectory()) return;
  chmodSync(path, 0o700);
  for (const name of readdirSync(path)) openUp(join(path, name));
}

let armed = false;
function arm() {
  armed = true;
  process.on("exit", removeAll);
  for (const signal of SIGNALS) process.on(signal, onSignal);
}

// Runs at exit, where only synchronous work is done. A folder it can't remove is named on stderr
// and fails the process: what is left would otherwise go unnoticed.
function removeAll() {
  for (const dir of made) {
    try {
      removeTree(dir);
    } catch (e) {
      process.stderr.write(`tempDir: could not remove ${dir}: ${e.code ?? e.message}\n`);
      process.exitCode = 1;
    }
  }
  made.clear();
}

// With a listener on a signal the process no longer ends on it: remove the folders, take the
// listeners off and send the signal again, so it ends as it would have.
function onSignal(signal) {
  removeAll();
  for (const s of SIGNALS) process.off(s, onSignal);
  process.kill(process.pid, signal);
}
