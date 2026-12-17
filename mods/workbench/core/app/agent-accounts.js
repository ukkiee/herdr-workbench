// The account folders: the folders an agent keeps one account's session records in, found under
// the home folder (the agent reader table's folder names, agent-readers.js, that hold records) and
// changed by the person's own choices. The Active session looks for a Claude session's file in
// these, and the usage index reads the same list. Pure but for the exec the port hands in: tested by
// agent-accounts.test.mjs against real folders.
//
// Gotchas:
// - Two folders can be the same one through a link (one account folder linked to another), so
//   folders are told apart by their real path, the first in name order kept.
// - Account folders share parts through links: a second Claude account's projects/ can be the
//   first one's, a second Codex account's sessions/ the first one's. Each account carries the
//   real paths of those folders, so a reader of records counts a shared folder once.

import { ACCOUNT_READERS } from "../domain/agent-readers.js";

// Run as `sh -c ACCOUNTS_SCRIPT sh <home> [+<added>|-<removed>]...`. One line a folder, its fields
// split by tabs: "found" or "added", the path, its real path, and the real paths of its
// sessions/ and projects/ ("-" without one); "removed", the path, its real path ("-" when gone).
// The folders found are those whose names start as an agent reader table entry's folder.
export const ACCOUNTS_SCRIPT = [
  "home=$1; shift",
  "show() { real=$(cd \"$2\" 2>/dev/null && pwd -P) || return 0; s=-; p=-;"
    + " [ -d \"$2/sessions\" ] && s=$(cd \"$2/sessions\" && pwd -P); [ -d \"$2/projects\" ] && p=$(cd \"$2/projects\" && pwd -P);"
    + " printf '%s\\t%s\\t%s\\t%s\\t%s\\n' \"$1\" \"$2\" \"$real\" \"$s\" \"$p\"; }",
  `for d in ${ACCOUNT_READERS.map((one) => `"$home"/${one.folder}*`).join(" ")}; do [ -d "$d" ] && show found "$d"; done`,
  "for a; do case $a in",
  "  +/*) [ -d \"${a#+}\" ] && show added \"${a#+}\";;",
  "  -/*) r=$(cd \"${a#-}\" 2>/dev/null && pwd -P) || r=-; printf 'removed\\t%s\\t%s\\n' \"${a#-}\" \"$r\";;",
  "esac; done",
  "exit 0",
].join("\n");

// Past this the read gives up: a few stats of local folders.
const TIMEOUT = 10000;

// readAccounts(port, home, saved) → { ok: true, accounts } or { ok: false, msg } (messages-status.js).
//   home: the home folder (Herdr's home())
//   saved: the person's choices, { add?: [path], remove?: [path] } of absolute paths, or null
//   accounts: accountsFrom's
export async function readAccounts(port, home, saved) {
  const run = await runScript(port, home, saved);
  return run.ok ? { ok: true, accounts: accountsFrom(run.stdout, saved) } : run;
}

// listFolders(port, home, saved) → { ok: true, rows } (folderRows') or readAccounts' failure: the
// Settings popup's list, from the same one exec.
export async function listFolders(port, home, saved) {
  const run = await runScript(port, home, saved);
  return run.ok ? { ok: true, rows: folderRows(run.stdout, saved) } : run;
}

// checkFolder(port, home, saved, picked) → { ok: true, outcome } or readAccounts' failure: whether
// the folder picked to add would be one more account folder. outcome: { key: "added" }; { key:
// "noRecords" } for a folder that holds neither sessions/ nor projects/ (or isn't a folder path);
// { key: "same", other } when a folder in the list (other, its path) has the same real path.
export async function checkFolder(port, home, saved, picked) {
  if (!isFolderPath(picked)) return { ok: true, outcome: { key: "noRecords" } };
  const add = absolute(saved?.add);
  const withPicked = { add: add.includes(picked) ? add : [...add, picked], remove: absolute(saved?.remove) };
  const run = await runScript(port, home, withPicked);
  if (!run.ok) return run;
  const mine = linesOf(run.stdout).find((fields) => fields[0] === "added" && fields[1] === picked && fields.length === 5);
  if (!mine || !kindOf(...mine)) return { ok: true, outcome: { key: "noRecords" } };
  const kept = folderRows(run.stdout, withPicked).find((row) => row.real === mine[2]);
  return { ok: true, outcome: !kept || (kept.path === picked && !add.includes(picked)) ? { key: "added" } : { key: "same", other: kept.path } };
}

// isFolderPath(path) → whether path can name an account folder: absolute, and without the tab or
// line break ACCOUNTS_SCRIPT's lines are split on.
export const isFolderPath = (path) => typeof path === "string" && path.startsWith("/") && !/[\t\n\r\0]/.test(path);

async function runScript(port, home, saved) {
  const args = [...absolute(saved?.add).map((path) => `+${path}`), ...absolute(saved?.remove).map((path) => `-${path}`)];
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", ACCOUNTS_SCRIPT, "sh", home, ...args], { timeout: TIMEOUT });
  } catch (error) {
    return failed(String(error?.message ?? error));
  }
  if (answer.code !== 0) return failed(answer.stderr || answer.stdout || `exit ${answer.code}`);
  return { ok: true, stdout: answer.stdout };
}

const absolute = (paths) => (Array.isArray(paths) ? paths.filter(isFolderPath) : []);
const linesOf = (stdout) => String(stdout ?? "").split("\n").map((line) => line.split("\t"));

// The paths a read leaves out: those removed, by path and by the real path the script gave.
function goneOf(rows, saved) {
  const gone = new Set();
  for (const [tag, path, real] of rows) {
    if (tag !== "removed") continue;
    gone.add(path);
    if (real && real !== "-") gone.add(real);
  }
  for (const path of absolute(saved?.remove)) gone.add(path);
  return gone;
}
const failed = (detail) => ({ ok: false, msg: { key: "status.accountsFailed", args: { detail: String(detail).split("\n")[0].trim().slice(0, 200) } } });

// accountsFrom(stdout, saved) → [{ kind, path, real, sessions, projects }] from ACCOUNTS_SCRIPT's
// lines: kind an agent reader table key; sessions, projects: the real paths of those folders, or
// null. A found folder's kind is the entry its name starts as, an added one's the first entry
// whose holds[0] it has; either is an account folder when it has one of that entry's holds.
// Removed folders go by path or real path; of folders with one real path the first stays.
export function accountsFrom(stdout, saved) {
  const rows = linesOf(stdout);
  const gone = goneOf(rows, saved);
  const seen = new Set();
  const accounts = [];
  for (const fields of rows) {
    const [tag, path, real, sessionsAt, projectsAt] = fields;
    if ((tag !== "found" && tag !== "added") || fields.length !== 5) continue;
    const sessions = sessionsAt === "-" ? null : sessionsAt, projects = projectsAt === "-" ? null : projectsAt;
    const kind = kindOf(tag, path, real, sessionsAt, projectsAt);
    if (!kind || gone.has(path) || gone.has(real) || seen.has(real)) continue;
    seen.add(real);
    accounts.push({ kind, path, real, sessions, projects });
  }
  return accounts;
}

// folderRows(stdout, saved) → [{ path, real, kind, how, on, removedBy }]: every folder
// ACCOUNTS_SCRIPT gave with records, once per real path (the first in name order, found before
// added), how "found" or "added" and on unless removed; then what saved names that no row is: an
// added folder gone or without records (how "added", kind and real null) and a removed one gone
// (how "removed", off). removedBy: the paths of saved.remove that remove the row, by its path or a
// path with its real path. The on rows with a kind are accountsFrom's.
export function folderRows(stdout, saved) {
  const lines = linesOf(stdout);
  const gone = goneOf(lines, saved);
  const realOf = new Map(lines.filter((fields) => fields.length >= 3 && fields[2] !== "-").map((fields) => [fields[1], fields[2]]));
  const seen = new Set();
  const rows = [];
  for (const fields of lines) {
    const [tag, path, real] = fields;
    if ((tag !== "found" && tag !== "added") || fields.length !== 5) continue;
    const kind = kindOf(...fields);
    if (!kind || seen.has(real)) continue;
    seen.add(real);
    rows.push({ path, real, kind, how: tag, on: !gone.has(path) && !gone.has(real) });
  }
  const removed = absolute(saved?.remove);
  const names = (row, path) => path === row.path || (row.real !== null && (path === row.real || realOf.get(path) === row.real));
  const listed = (path) => rows.some((row) => names(row, path));
  for (const path of absolute(saved?.add)) if (!listed(path)) rows.push({ path, real: null, kind: null, how: "added", on: !removed.includes(path) });
  for (const path of removed) if (!listed(path)) rows.push({ path, real: null, kind: null, how: "removed", on: false });
  return rows.map((row) => ({ ...row, removedBy: removed.filter((path) => names(row, path)) }));
}

function kindOf(tag, path, _real, sessionsAt, projectsAt) {
  const has = { sessions: Boolean(sessionsAt) && sessionsAt !== "-", projects: Boolean(projectsAt) && projectsAt !== "-" };
  const name = path.slice(path.lastIndexOf("/") + 1);
  const reader = tag === "found" ? ACCOUNT_READERS.find((one) => name.startsWith(one.folder)) : ACCOUNT_READERS.find((one) => has[one.holds[0]]);
  return reader && reader.holds.some((folder) => has[folder]) ? reader.key : null;
}
