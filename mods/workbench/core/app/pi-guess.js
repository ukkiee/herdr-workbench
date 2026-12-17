// A Pi session's record, found from the terminal: a guess by folder and time (the agent reader
// table's finds, "cwd"). Pi writes a session as one JSONL record under <agent folder>/sessions/
// <folder name>/ (the agent folder: the table's dir under the home), named <time>_<id>.jsonl, its
// first line a header naming the folder (type "session", cwd). It leaves no trace of which
// terminal writes which record and doesn't hold the record open, so the record is the newest of
// the session folder changed since the process started whose header names the process's folder.
// What the records read then is pi-session.js's. Pure but for the exec the port hands in: tested
// by pi-guess.test.mjs against real folders and records.
//
// Gotchas:
// - Pi writes no record before the first message (_persist in core/session-manager.js waits for
//   a user or assistant message): until then there is none to read.
// - /a-b and /a/b share a session folder's name (getDefaultSessionDirPath there): the header's cwd
//   tells them apart. A folder of the same name written more often can push this one's records
//   past the PI_CANDIDATES newest: then none is found.
// - Two Pi processes in one folder can't be told apart: while another runs there, none is picked
//   and the reason is kept (session-guess.js planGuess). A record picked is kept while its process
//   runs; until another Pi is seen in the folder, a record of the folder written later than it
//   and after it was picked takes its place: that is how /new, /fork and /resume show, the last
//   once Pi writes to the record it opened. Once one is seen, the pick stays.
// - The argv (Herdr's, one word an argument) is read as Pi's parseArgs reads it (cli/args.js of
//   Pi 1.2.0), in createSessionManager's order (main.js): --no-session keeps no record and
//   --session-dir keeps it in another folder, so neither is guessed (unrecorded); --fork makes a
//   new record, found as any new one, or the one --session-id names; --session names a record by
//   its path (from the process's folder) or the start of its id, in the session folder (an id
//   of another folder's record falls back to the guess); --continue (-c) takes the folder's newest
//   record, older than the process too; --session-id names a record by its whole id. A print run
//   (-p) doesn't switch records, so its pick isn't followed. Pi names its process "pi" when it
//   starts (process.title), which on some systems overwrites the arguments ps and Herdr read: then
//   the argv tells none of this, and the record is guessed.
// - PI_CODING_AGENT_DIR moves the agent folder (getAgentDir in config.js), and
//   PI_CODING_AGENT_SESSION_DIR or the sessionDir setting the session folder (main.js): the mod
//   doesn't see Pi's environment or settings, so those aren't followed.

import { PROCS_SCRIPT, procsOf, planGuess } from "./session-guess.js";

const TIMEOUT = 10000;
const firstLine = (text) => String(text ?? "").split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) ?? "";
const failure = (detail) => ({ ok: false, msg: { key: "status.recordFailed", args: { detail: firstLine(detail) } } });

// piFolder(cwd) → the name of the session folder Pi keeps a folder's records in: the path without
// its leading separator, every /, \ and : a dash, between two dashes on each side
// (getDefaultSessionDirPath in Pi's core/session-manager.js).
export const piFolder = (cwd) => "--" + String(cwd).replace(/^[/\\]/, "").replace(/[/\\:]/g, "-") + "--";

// How many of the session folder's newest records the find hands over with their header, how much
// of each header (bytes), and how many records one stat is given: a whole folder at once can pass
// the system's limit on a command's arguments.
export const PI_CANDIDATES = 8;
export const HEADER_MAX = 16384;
export const STAT_BATCH = 256;

// Run as `sh -c FILES_SCRIPT sh <session folder> <kept record or ""> <id or ""> <1: whole id> <batch>`:
// "@@kept <mtime seconds> <path>" and its header, or "@@gone", for a kept record asked for; then
// "@@nofolder" when the session folder isn't there, else "@@files" and, newest first, "@@file
// <mtime> <path>" and its header for the PI_CANDIDATES newest records, and "@@named <mtime>
// <path>" and its header for the newest whose name's id (after the first "_") starts with the id
// asked for, or is it with the whole id. GNU stat (-c) or BSD stat (-f) is picked by trying -c on
// /, as -f means another thing to GNU stat. A folder that can't be read or searched, or above it
// one that can't be searched, fails (exit 5); stat or a header read failing too (exit 4), so a
// record that can't be read isn't skipped for an older one.
export const FILES_SCRIPT = [
  "dir=$1; keep=$2; id=$3; exact=$4; batch=$5",
  "LC_ALL=C; export LC_ALL",
  "if stat -c %Y / >/dev/null 2>&1; then way=-c; form='%Y %n'; else way=-f; form='%m %N'; fi",
  "head1() {",
  "  [ -r \"$1\" ] || { echo \"cannot read $1\" >&2; return 1; }",
  "  h=$(head -c " + HEADER_MAX + " \"$1\") || return 1",
  "  printf '%s\\n' \"$h\" | sed -n 1p",
  "}",
  "if [ -n \"$keep\" ]; then",
  "  if [ -e \"$keep\" ]; then",
  "    m=$(stat \"$way\" \"$form\" \"$keep\" 2>&1) || { echo \"stat: $m\" >&2; exit 4; }",
  "    printf '@@kept %s\\n' \"$m\"",
  "    head1 \"$keep\" || exit 4",
  "  else echo '@@gone'; fi",
  "fi",
  "if [ ! -e \"$dir\" ]; then",
  "  up=$dir",
  "  while [ ! -e \"$up\" ]; do next=$(dirname \"$up\"); [ \"$next\" = \"$up\" ] && break; up=$next; done",
  "  if [ -d \"$up\" ] && [ ! -x \"$up\" ]; then echo \"cannot search $up\" >&2; exit 5; fi",
  "  echo '@@nofolder'; exit 0",
  "fi",
  "[ -d \"$dir\" ] && [ -r \"$dir\" ] && [ -x \"$dir\" ] || { echo \"cannot read $dir\" >&2; exit 5; }",
  "echo '@@files'",
  "exec 3>&1",
  // Every failure of the pipeline writes to stderr, which is read whole: the statuses of its
  // first commands are lost in it.
  "err=$( { find \"$dir\" -maxdepth 1 -type f -name '*.jsonl' -print0 | xargs -0 -r -n \"$batch\" stat \"$way\" \"$form\" | sort -rn"
    + " | awk -v n=" + PI_CANDIDATES + " -v id=\"$id\" -v exact=\"$exact\" '{ b = $0; sub(/.*\\//, \"\", b); if (NR <= n) print \"@@file \" $0;"
    + " if (id != \"\" && !named) { k = index(b, \"_\"); rest = k ? substr(b, k + 1) : \"\";"
    + " if ((exact == 1 && rest == id \".jsonl\") || (exact != 1 && index(rest, id) == 1)) { print \"@@named \" $0; named = 1 } } }'"
    + " | while IFS= read -r line; do printf '%s\\n' \"$line\"; p=${line#@@* }; p=${p#* }; head1 \"$p\" || exit 1; done >&3; } 2>&1 ); r=$?",
  "[ $r -eq 0 ] && [ -z \"$err\" ] || { echo \"$err (exit $r)\" >&2; exit 4; }",
  "exit 0",
].join("\n");

// Pi's flags that take the next word, whatever it is (parseArgs in cli/args.js of Pi 1.2.0, each
// "args[++i]" with "i + 1 < args.length"). --mode, --use-theme and --tui-mode take it unless it
// starts with "-", --list-models unless it starts with "-" or "@", --print (-p) unless it starts
// with "@" or "-" (but "---"); an unknown "--name" takes it unless it starts with "-" or "@".
const TAKES_WORD = new Set(["--provider", "--model", "--api-key", "--system-prompt", "--append-system-prompt", "--name", "-n", "--session",
  "--session-id", "--fork", "--session-dir", "--models", "--tools", "-t", "--exclude-tools", "-xt", "--thinking", "--export", "--extension", "-e",
  "--skill", "--prompt-template", "--theme"]);
const TAKES_NO_DASH = new Set(["--mode", "--use-theme", "--tui-mode"]);
const KNOWN = new Set([...TAKES_WORD, ...TAKES_NO_DASH, "--help", "-h", "--version", "-v", "--continue", "-c", "--resume", "-r", "--no-session",
  "--no-tools", "-nt", "--no-builtin-tools", "-nbt", "--print", "-p", "--no-extensions", "-ne", "--no-mcp", "--no-skills", "-ns",
  "--no-prompt-templates", "-np", "--no-themes", "--no-context-files", "-nc", "--list-models", "--verbose", "--approve", "-a", "--no-approve",
  "-na", "--offline"]);

// piArgv(words) → { off, dir, session, sessionId, fork, continued, resume, print } of a Pi argv
// without its program word: --no-session, the --session-dir, --session, --session-id and --fork
// values (else null), --continue (-c), --resume (-r) and --print (-p).
export function piArgv(words) {
  const args = Array.isArray(words) ? words.map(String) : [];
  const got = { off: false, dir: null, session: null, sessionId: null, fork: null, continued: false, resume: false, print: false };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const next = args[i + 1];
    if (arg === "--") break;
    if (TAKES_WORD.has(arg)) {
      if (next === undefined) continue;
      i++;
      if (arg === "--session") got.session = next;
      else if (arg === "--session-id") got.sessionId = next;
      else if (arg === "--fork") got.fork = next;
      else if (arg === "--session-dir") got.dir = next;
    } else if (TAKES_NO_DASH.has(arg)) {
      if (next !== undefined && !next.startsWith("-")) i++;
    } else if (arg === "--list-models") {
      if (next !== undefined && !next.startsWith("-") && !next.startsWith("@")) i++;
    } else if (arg === "--print" || arg === "-p") {
      got.print = true;
      if (next !== undefined && !next.startsWith("@") && (!next.startsWith("-") || next.startsWith("---"))) i++;
    } else if (arg === "--no-session") got.off = true;
    else if (arg === "--continue" || arg === "-c") got.continued = true;
    else if (arg === "--resume" || arg === "-r") got.resume = true;
    else if (!KNOWN.has(arg) && arg.startsWith("--") && !arg.includes("=") && next !== undefined && !next.startsWith("-") && !next.startsWith("@")) i++;
  }
  return got;
}

// resolved(cwd, path) → path made absolute from cwd, its "." and ".." taken out.
function resolved(cwd, path) {
  const parts = [];
  for (const part of (path.startsWith("/") ? path : cwd + "/" + path).split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return "/" + parts.join("/");
}

// targetOf(asked) → { unrecorded } when no record of this folder is guessed, else { path, id,
// exact, continued, follows }: the record the argv names by path (from the folder, at the find) or
// by id (exact: the whole id), whether the folder's newest is continued, and whether a newer
// record is followed. createSessionManager in Pi's main.js: --no-session first, then --fork,
// --session, --resume, --continue, --session-id; --session-dir moves them all.
function targetOf(asked) {
  if (asked.off) return { unrecorded: { why: "off" } };
  if (asked.dir !== null) return { unrecorded: { why: "elsewhere", flag: "--session-dir" } };
  const none = { path: null, id: null, exact: false, continued: false, follows: !asked.print };
  if (asked.fork !== null) return asked.sessionId ? { ...none, id: asked.sessionId, exact: true } : none;
  if (asked.session !== null) {
    // resolveSessionPath in main.js: a path when it holds a separator or ends with .jsonl.
    const s = asked.session;
    return s.includes("/") || s.includes("\\") || s.endsWith(".jsonl") ? { ...none, path: s } : { ...none, id: s };
  }
  if (asked.resume) return none;
  if (asked.continued) return { ...none, continued: true };
  return asked.sessionId ? { ...none, id: asked.sessionId, exact: true } : none;
}

// idMatches(path, id, exact) → whether a record's name names the id: what follows the name's
// first "_" starts with it, or is it and ".jsonl".
function idMatches(path, id, exact) {
  const name = String(path).slice(String(path).lastIndexOf("/") + 1);
  const k = name.indexOf("_");
  const rest = k < 0 ? "" : name.slice(k + 1);
  return exact ? rest === id + ".jsonl" : rest.startsWith(id);
}

// filesOf(stdout) → { kept, files, named, folder } of FILES_SCRIPT's lines: kept { at, path, head }
// or "gone" or null; files the newest records, newest first; named the one the id names, or null;
// folder false for "@@nofolder". undefined for output of another shape.
export function filesOf(stdout) {
  const lines = String(stdout ?? "").split("\n");
  const out = { kept: null, files: [], named: null, folder: true };
  let shaped = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === "@@gone") out.kept = "gone";
    else if (line === "@@nofolder") { out.folder = false; shaped = true; }
    else if (line === "@@files") shaped = true;
    else {
      const one = /^@@(kept|file|named) (\d+) (\/.*)$/.exec(line);
      if (!one) continue;
      const entry = { at: Number(one[2]) * 1000, path: one[3], head: parsed(lines[i + 1]) };
      i++;
      if (one[1] === "kept") out.kept = entry;
      else if (one[1] === "named") out.named = entry;
      else out.files.push(entry);
    }
  }
  return shaped ? out : undefined;
}

function parsed(text) {
  if (typeof text !== "string" || !text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

// findPiGuess(port, reader, home, pid, argv, kept, now, { batch }) → { ok: true, session, pick,
// seen, unrecorded? } or { ok: false, msg } (status.recordFailed). Two execs at most: ps and lsof
// (session-guess.js PROCS_SCRIPT), then the session folder's records (FILES_SCRIPT); none when the
// argv tells no record of the folder is kept. reader: the agent reader table's entry (dir, app);
// argv: the foreground process's, as Herdr gives it; kept: { pick } of the read before for this
// terminal; now: ms; batch: how many records one stat is given.
//   session     { path } of the record picked, or null when none is
//   pick        what the next read goes on from: { pid, since, session, neighbour, from } (since
//               and neighbour planGuess's, session the record's path, from when the process's
//               first record was picked: a record followed must be written after it), null when
//               the process is gone or keeps no record of the folder
//   seen        the pids of the other Pi processes that crowd the folder (none: [])
//   unrecorded  why none is picked though one may be written: { why: "off" } for --no-session,
//               { why: "elsewhere", flag: "--session-dir" }, { why: "crowded", count }
// A failed read gives no pick: the caller keeps the one before.
export async function findPiGuess(port, reader, home, pid, argv, kept, now, { batch = STAT_BATCH } = {}) {
  if (reader?.finds !== "cwd") return failure("unknown way " + reader?.finds);
  const target = targetOf(piArgv(Array.isArray(argv) ? argv.slice(1) : []));
  if (target.unrecorded) return { ok: true, session: null, pick: null, unrecorded: target.unrecorded };
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", PROCS_SCRIPT, "sh", String(pid), reader.app], { timeout: TIMEOUT });
  } catch (error) {
    return failure(error?.message ?? error);
  }
  if (answer.code !== 0) return failure(answer.stderr || answer.stdout || "exit " + answer.code);
  const procs = procsOf(answer.stdout);
  if (procs === undefined) return failure(answer.stdout);
  if (procs === null) return { ok: true, session: null, pick: null };
  const before = kept?.pick?.pid === pid ? kept.pick : null;
  const cwd = procs.find((one) => one.pid === pid)?.cwd ?? null;
  const named = target.path && cwd ? resolved(cwd, target.path) : null;
  const isNamed = (path) => path === named || (target.id !== null && idMatches(path, target.id, target.exact));
  const plan = planGuess(procs, pid, before, { named: Boolean(named || target.id), isNamed, continued: target.continued, now });
  if (plan.gone) return { ok: true, session: null, pick: null };
  if (plan.fail) return failure(plan.fail);
  if (plan.crowded) return { ...plan.crowded, pick: { ...plan.crowded.pick, from: before?.from ?? null } };
  const { me, seen, neighbour, since } = plan;
  const keep = before?.session ?? named ?? "";
  const dir = home + "/" + reader.dir + "/sessions/" + piFolder(me.cwd);
  try {
    answer = await port.exec("/bin/sh", ["-c", FILES_SCRIPT, "sh", dir, keep, target.id ?? "", target.exact ? "1" : "0", String(batch)], { timeout: TIMEOUT });
  } catch (error) {
    return failure(error?.message ?? error);
  }
  if (answer.code !== 0) return failure(answer.stderr || answer.stdout || "exit " + answer.code);
  const found = filesOf(answer.stdout);
  if (!found) return failure(answer.stdout);
  const chosen = choose(found, { cwd: me.cwd, named, isNamed, target, before, neighbour, since, now });
  const pick = { pid, since, session: chosen?.path ?? null, neighbour, from: before?.from ?? (chosen ? now : null) };
  return { ok: true, session: chosen ? { path: chosen.path } : null, pick, seen };
}

const second = (ms) => Math.floor(ms / 1000) * 1000;

// choose(found, …) → the record picked of filesOf's, or null. The kept record stands while it is
// the named one or one of the folder; a newer record of the folder written after the first pick
// takes its place while no neighbour was seen and the run follows. Without one standing, the named
// record (an id of no record of the folder falls back to the guess, a whole id doesn't), else the
// newest record of the folder changed in or after since's second.
function choose(found, { cwd, named, isNamed, target, before, neighbour, since, now }) {
  const ours = (one) => one?.head?.type === "session" && one.head.cwd === cwd;
  const kept = found.kept && found.kept !== "gone" ? found.kept : null;
  if (kept && (isNamed(kept.path) || ours(kept))) {
    if (!target.follows || neighbour || !before?.session) return kept;
    const from = second(before.from ?? now);
    return found.files.find((one) => ours(one) && one.path !== kept.path && one.at > kept.at && one.at >= from) ?? kept;
  }
  if (named) return null;
  if (found.named) return found.named;
  if (target.id !== null && target.exact) return null;
  return found.files.find((one) => ours(one) && one.at >= second(since)) ?? null;
}
