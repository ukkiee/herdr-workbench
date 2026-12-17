// bun agent-accounts.test.mjs: the account folders the Agent Section and later the usage index
// read, found under a real temporary home by ACCOUNTS_SCRIPT run in sh: .claude* and .codex*
// folders that hold session records, one per real path, with the person's own additions and
// removals.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { readAccounts, accountsFrom, listFolders, folderRows, checkFolder, isFolderPath } from "./agent-accounts.js";
import { ACCOUNT_READERS } from "../domain/agent-readers.js";

const home = realpathSync(tempDir("agent-accounts-"));
const dir = (...parts) => { const path = join(home, ...parts); mkdirSync(path, { recursive: true }); return path; };
dir(".claude", "sessions"); dir(".claude", "projects");
dir(".claude-2", "sessions");
symlinkSync(join(home, ".claude", "projects"), join(home, ".claude-2", "projects"));
symlinkSync(join(home, ".claude"), join(home, ".claude-link"));
dir(".claude-empty", "cache");
writeFileSync(join(home, ".claude.json"), "{}");
dir(".codex", "sessions");
dir(".codex-2");
symlinkSync(join(home, ".codex", "sessions"), join(home, ".codex-2", "sessions"));
dir(".codexbar", "data");
const other = dir("elsewhere", "work-claude", "projects");
dir("elsewhere", "plain");

const exec = async (command, args, options) => {
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
  if (r.error) throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
const port = { exec };

// Found: the folders with records, each once by its real path (.claude-link is .claude), of the
// kind its name says; a Codex folder whose sessions link to another's names the same sessions.
{
  const read = await readAccounts(port, home, null);
  assert.equal(read.ok, true);
  assert.deepEqual(read.accounts.map((a) => [a.kind, a.path.slice(home.length)]), [
    ["claude", "/.claude"], ["claude", "/.claude-2"], ["codex", "/.codex"], ["codex", "/.codex-2"],
  ]);
  const [claude, sub, codex, work] = read.accounts;
  assert.equal(sub.projects, claude.projects, "the linked projects folder is the same real folder");
  assert.notEqual(sub.sessions, claude.sessions);
  assert.equal(work.sessions, codex.sessions);
  assert.equal(claude.real, join(home, ".claude"));
}

// The person's choices: a folder added elsewhere (its kind by what it holds), one removed by its
// path; an added folder without records, or not absolute, is left out.
{
  const read = await readAccounts(port, home, { add: [join(other, ".."), join(home, "elsewhere", "plain"), "relative/x"], remove: [join(home, ".claude-2")] });
  assert.deepEqual(read.accounts.map((a) => [a.kind, a.path.slice(home.length)]), [
    ["claude", "/.claude"], ["codex", "/.codex"], ["codex", "/.codex-2"], ["claude", "/elsewhere/work-claude"],
  ]);
}

// Removing by the real path removes every folder that is it.
{
  const read = await readAccounts(port, home, { remove: [join(home, ".claude-link")] });
  assert.deepEqual(read.accounts.map((a) => a.path.slice(home.length)), ["/.claude-2", "/.codex", "/.codex-2"]);
}

// A home with none: an empty list. An exec that fails or can't start: a failure with its reason.
{
  const empty = realpathSync(tempDir("agent-accounts-empty-"));
  assert.deepEqual(await readAccounts(port, empty, null), { ok: true, accounts: [] });
  const broken = await readAccounts({ exec: async () => ({ code: 2, stdout: "", stderr: "sh: bad\n" }) }, home, null);
  assert.deepEqual(broken, { ok: false, msg: { key: "status.accountsFailed", args: { detail: "sh: bad" } } });
  const cant = await readAccounts({ exec: async () => { throw new Error("no sh"); } }, home, null);
  assert.deepEqual(cant, { ok: false, msg: { key: "status.accountsFailed", args: { detail: "no sh" } } });
}

// The Settings popup's list: every folder found or added once by its real path, on unless removed,
// with what the person saved that names no folder listed (an added folder without records, a
// removed one that is gone).
{
  const rel = (rows) => rows.map((r) => [r.path.startsWith(home) ? r.path.slice(home.length) : r.path, r.kind, r.how, r.on]);
  const plain = join(home, "elsewhere", "plain");
  const read = await listFolders(port, home, { add: [join(other, ".."), plain], remove: [join(home, ".claude-link"), "/nowhere/.claude-gone"] });
  assert.equal(read.ok, true);
  assert.deepEqual(rel(read.rows), [
    ["/.claude", "claude", "found", false], ["/.claude-2", "claude", "found", true], ["/.codex", "codex", "found", true], ["/.codex-2", "codex", "found", true],
    ["/elsewhere/work-claude", "claude", "added", true], ["/elsewhere/plain", null, "added", true], ["/nowhere/.claude-gone", null, "removed", false],
  ]);
  assert.deepEqual(read.rows[0].removedBy, [join(home, ".claude-link")], "removed by a path linked to it");
  assert.deepEqual(read.rows.slice(1, 6).map((r) => r.removedBy), [[], [], [], [], []]);
  assert.deepEqual(read.rows[6].removedBy, ["/nowhere/.claude-gone"]);
  // The list's on folders are the ones the Active session looks in.
  const accounts = (await readAccounts(port, home, { add: [join(other, ".."), plain], remove: [join(home, ".claude-link"), "/nowhere/.claude-gone"] })).accounts;
  assert.deepEqual(accounts.map((a) => a.path), read.rows.filter((r) => r.on && r.kind).map((r) => r.path));
  // An added folder that is a found one through a link stays one row, the found one.
  const linked = await listFolders(port, home, { add: [join(home, ".claude-link")] });
  assert.deepEqual(rel(linked.rows).slice(0, 2), [["/.claude", "claude", "found", true], ["/.claude-2", "claude", "found", true]]);
  assert.equal(linked.rows.length, 4);
  const cant = await listFolders({ exec: async () => ({ code: 2, stdout: "", stderr: "sh: bad\n" }) }, home, null);
  assert.deepEqual(cant, { ok: false, msg: { key: "status.accountsFailed", args: { detail: "sh: bad" } } });
}

// A folder picked to add: one with records is added; one with none, or the same real folder as
// one in the list, is refused with its reason.
{
  assert.deepEqual(await checkFolder(port, home, null, join(other, "..")), { ok: true, outcome: { key: "added" } });
  assert.deepEqual(await checkFolder(port, home, null, join(home, "elsewhere", "plain")), { ok: true, outcome: { key: "noRecords" } });
  assert.deepEqual(await checkFolder(port, home, null, join(home, ".claude-link")), { ok: true, outcome: { key: "same", other: join(home, ".claude") } });
  assert.deepEqual(await checkFolder(port, home, { add: [join(other, "..")] }, join(other, "..")), { ok: true, outcome: { key: "same", other: join(other, "..") } });
  assert.deepEqual(await checkFolder(port, home, null, "relative/x"), { ok: true, outcome: { key: "noRecords" } });
  assert.equal(isFolderPath("/Users/me/a\tb"), false);
  assert.equal(isFolderPath("/Users/me/a b"), true);
}

// ACCOUNTS_SCRIPT reports a folder's sessions/ and projects/ alone: every folder an entry of the
// agent reader table with account folders holds its records in is one of them. A home with one
// folder per entry, named as the entry's folder starts and holding only its first records folder:
// each is found, of that entry's kind. omp's agent folder, read without account folders, is none,
// and so is Pi's, which no entry reads.
{
  for (const one of ACCOUNT_READERS) {
    assert.ok(one.holds.length > 0 && one.holds.every((folder) => ["sessions", "projects"].includes(folder)), one.key);
  }
  const each = realpathSync(tempDir("agent-accounts-each-"));
  for (const one of ACCOUNT_READERS) mkdirSync(join(each, `${one.folder}-one`, one.holds[0]), { recursive: true });
  for (const dir of [".pi/agent/sessions", ".omp/agent/sessions", ".pi/sessions"]) mkdirSync(join(each, dir), { recursive: true });
  const read = await readAccounts(port, each, null);
  assert.equal(read.ok, true);
  assert.deepEqual(read.accounts.map((a) => [a.kind, a.path]).sort(), ACCOUNT_READERS.map((one) => [one.key, join(each, `${one.folder}-one`)]).sort());
}

// The parse alone: a line it doesn't know is skipped.
assert.deepEqual(accountsFrom("junk\n", null), []);
assert.deepEqual(folderRows("junk\n", { add: ["relative/x"] }), []);
console.log("ok");
