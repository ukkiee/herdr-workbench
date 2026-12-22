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
//   its path (pathOf) or by the id in the headers of the session folder's records, the exact id
//   before the one it starts (an id of another folder's record, or one several records start with,
//   falls back to the guess); --continue
//   (-c) takes what Pi's continueRecent takes, the session folder's newest record with a header,
//   older than the process too, whichever folder the header names, kept for the next reads but no
//   record the argv names, so another Pi in the folder crowds it; --session-id names a record by
//   its whole id. A record opened by its path keeps its folder: Pi writes the next ones beside it
//   (SessionManager.open), naming the folder the opened header names, so that folder is read from
//   then on and a Pi running in the folder the header names is a neighbour too. A print run (-p,
//   --mode json) doesn't switch records, so its pick isn't followed, and a record it names by path is read
//   alone, whatever lies beside it. Pi names its process "pi" when it
//   starts (process.title), which on some systems overwrites the arguments ps and Herdr read: then
//   the argv tells none of this, and the record is guessed.
// - PI_CODING_AGENT_DIR moves the agent folder (getAgentDir in config.js), and
//   PI_CODING_AGENT_SESSION_DIR or the sessionDir setting the session folder (main.js): the mod
//   doesn't see Pi's environment or settings, so those aren't followed.

import { PROCS_SCRIPT, procsOf, planGuess, failedGuess } from "./session-guess.js";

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

// The awk of heads: after a mark ("==> <path> <=="), the next line is that file's first. It prints
// "@@named <path>" and the line for a line that, JSON's spaces taken out, holds '"id":"<id>' (the id
// or one it starts) or a backslash (an escape only a JSON parser reads), and exits 10 when one held
// '"id":"<id>"', 4 for a line longer than HEADER_MAX. The id comes from the environment: -v would
// read a backslash in it as an escape.
const HEADS_AWK = [
  "BEGIN { id = ENVIRON[\"PI_ID\"] }",
  "take { take = 0; if (cur == \"/dev/null\") next",
  "  if (length($0) > max) { print \"header longer than \" max \" bytes: \" cur | \"cat 1>&2\"; bad = 1; exit }",
  "  c = $0; gsub(/[ \\t\\r]/, \"\", c)",
  "  if (index(c, \"\\\"id\\\":\\\"\" id) || index($0, \"\\\\\")) printf \"@@named %s\\n%s\\n\", cur, $0",
  "  if (index(c, \"\\\"id\\\":\\\"\" id \"\\\"\")) exact = 1",
  "  next }",
  "/^==> .* <==$/ { cur = substr($0, 5, length($0) - 8); take = 1 }",
  "END { if (bad) exit 4; if (exact) exit 10 }",
].join("\n");

// Run as `sh -c FILES_SCRIPT sh <session folder or ""> <kept record or ""> <id or ""> <batch>
// <stop: 1 or "">`:
// "@@kept <mtime> <path>" and its header, or "@@gone", for a kept record asked for; then, with no
// session folder, "@@files" alone (a run that reads the kept record only); "@@nofolder" when the
// session folder isn't there, else "@@files" and, newest first, "@@file <mtime> <path>" and its
// header for the PI_CANDIDATES newest records, and, with an id, "@@named <path>" and its header for
// the records whose header may name it (the caller parses them), then "@@exact" when a header held
// '"id":"<id>"' (spaces aside), after which no older header is read, unless stop
// is "". The mtime is in seconds, to the nanosecond where stat tells it (GNU %.9Y, BSD %.9Fm), else whole: a whole second is the start
// of the second the record was written in. GNU stat (-c) or BSD stat (-f) is picked by trying -c on
// /, as -f means another thing to GNU stat. A folder that can't be read or searched, or above it,
// or above a kept record that isn't there, one that can't be searched, fails (exit 5); stat or a
// header read failing too, or a header longer than HEADER_MAX (exit 4), so a record that can't be
// read isn't skipped for an older one.
export const FILES_SCRIPT = [
  "dir=$1; keep=$2; id=$3; batch=$4; stop=$5",
  "LC_ALL=C; export LC_ALL",
  "if stat -c %Y / >/dev/null 2>&1; then way=-c; fine=%.9Y; whole=%Y; name=%n; else way=-f; fine=%.9Fm; whole=%m; name=%N; fi",
  "case $(stat \"$way\" \"$fine\" / 2>/dev/null) in *.*) form=\"$fine $name\";; *) form=\"$whole $name\";; esac",
  "head1() {",
  "  [ -r \"$1\" ] || { echo \"cannot read $1\" >&2; return 1; }",
  "  h=$(head -c " + (HEADER_MAX + 1) + " \"$1\") || return 1",
  "  h=$(printf '%s\\n' \"$h\" | sed -n 1p)",
  "  [ ${#h} -le " + HEADER_MAX + " ] || { echo \"header longer than " + HEADER_MAX + " bytes: $1\" >&2; return 1; }",
  "  printf '%s\\n' \"$h\"",
  "}",
  // One head for a batch of records: /dev/null first, so head marks which file each first line
  // is of however many it is given; the line after a mark is always that file's.
  "heads() {",
  "  [ $# -gt 0 ] || return 0",
  "  head -n 1 /dev/null \"$@\" | PI_ID=$id awk -v max=" + HEADER_MAX + " '" + HEADS_AWK + "'",
  "}",
  // The newest PI_CANDIDATES with their header; with an id, every record's first line in batches,
  // newest first, until a batch holds the exact id.
  "list() {",
  "  i=0; exact=",
  "  set --",
  "  while IFS= read -r line; do",
  "    i=$((i + 1))",
  "    if [ $i -le " + PI_CANDIDATES + " ]; then h=$(head1 \"${line#* }\") || return 1; printf '@@file %s\\n%s\\n' \"$line\" \"$h\"; fi",
  "    [ -n \"$id\" ] && [ -z \"$exact\" ] || continue",
  "    set -- \"$@\" \"${line#* }\"",
  "    [ $# -lt \"$batch\" ] && continue",
  "    heads \"$@\"; r=$?; set --",
  "    if [ $r -eq 10 ]; then exact=$stop; elif [ $r -ne 0 ]; then return 1; fi",
  "  done",
  "  if [ -n \"$id\" ] && [ -z \"$exact\" ]; then heads \"$@\"; r=$?; if [ $r -eq 10 ]; then exact=$stop; elif [ $r -ne 0 ]; then return 1; fi; fi",
  "  if [ -n \"$exact\" ]; then echo '@@exact'; fi",
  "}",
  // A path that isn't there may be behind a folder that can't be searched: that is a failure.
  "reach() {",
  "  up=$1",
  "  while [ ! -e \"$up\" ]; do next=$(dirname \"$up\"); [ \"$next\" = \"$up\" ] && break; up=$next; done",
  "  if [ -d \"$up\" ] && [ ! -x \"$up\" ]; then echo \"cannot search $up\" >&2; exit 5; fi",
  "}",
  "if [ -n \"$keep\" ]; then",
  "  if [ -e \"$keep\" ]; then",
  "    m=$(stat -L \"$way\" \"$form\" \"$keep\" 2>&1) || { echo \"stat: $m\" >&2; exit 4; }",
  "    printf '@@kept %s\\n' \"$m\"",
  "    head1 \"$keep\" || exit 4",
  "  else reach \"$keep\"; echo '@@gone'; fi",
  "fi",
  "[ -n \"$dir\" ] || { echo '@@files'; exit 0; }",
  "if [ ! -e \"$dir\" ]; then reach \"$dir\"; echo '@@nofolder'; exit 0; fi",
  "[ -d \"$dir\" ] && [ -r \"$dir\" ] && [ -x \"$dir\" ] || { echo \"cannot read $dir\" >&2; exit 5; }",
  "echo '@@files'",
  "exec 3>&1",
  // Every failure of the pipeline writes to stderr, which is read whole: the statuses of its
  // first commands are lost in it. -H: a session folder that is a symlink is read through it. A
  // record that is a link to a file counts, by the file's time (-L).
  "err=$( { find -H \"$dir\" -maxdepth 1 -name '*.jsonl' \\( -type f -o -type l -exec test -f {} \\; \\) -print0 | xargs -0 -r -n \"$batch\" stat -L \"$way\" \"$form\" | sort -rn"
    + " | list >&3; } 2>&1 ); r=$?",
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

// The values --mode takes.
const MODES = new Set(["text", "json", "rpc"]);

// piArgv(words) → { off, dir, session, sessionId, fork, continued, resume, print } of a Pi argv
// without its program word: --no-session, the --session-dir, --session, --session-id and --fork
// values (else null), --continue (-c), --resume (-r), and print whether it is a print run as
// resolveAppMode in Pi's main.js tells it: --mode json is one, --mode rpc none, else --print (-p).
// Pi prints too when its input or output is no terminal, which the argv doesn't tell.
export function piArgv(words) {
  const args = Array.isArray(words) ? words.map(String) : [];
  const got = { off: false, dir: null, session: null, sessionId: null, fork: null, continued: false, resume: false, print: false };
  let mode = null;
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
      if (next !== undefined && !next.startsWith("-")) {
        i++;
        if (arg === "--mode" && MODES.has(next)) mode = next;
      }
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
  got.print = mode === "json" || (got.print && mode !== "rpc");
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

// pathOf(home, cwd, path) → the record a --session path names, as Pi's resolvePath reads it
// (utils/paths.js): "~" and "~/…" from the home, a file:// URL its decoded path (fileURLToPath),
// anything else from cwd. null for a URL that names no file of this computer (another host, an
// encoded "/", a bad escape), which Pi refuses.
function pathOf(home, cwd, path) {
  if (path === "~") return resolved(home, ".");
  if (path.startsWith("~/")) return resolved(home, path.slice(2));
  if (!path.startsWith("file://")) return resolved(cwd, path);
  const rest = path.slice("file://".length);
  const slash = rest.indexOf("/");
  const host = slash < 0 ? rest : rest.slice(0, slash);
  if (slash < 0 || (host !== "" && host.toLowerCase() !== "localhost")) return null;
  const end = rest.slice(slash).search(/[?#]/);
  const coded = end < 0 ? rest.slice(slash) : rest.slice(slash, slash + end);
  if (/%2f/i.test(coded)) return null;
  try { return resolved("/", decodeURIComponent(coded)); } catch { return null; }
}

const folderOf = (path) => path.slice(0, path.lastIndexOf("/")) || "/";

// targetOf(asked) → { unrecorded } when no record of this folder is guessed, else { path, id,
// exact, continued, follows }: the record the argv names by path (as given) or by id (exact: the
// whole id), whether the folder's newest is continued, and whether a newer record is followed.
// createSessionManager in Pi's main.js: --no-session first, then --fork, --session, --resume,
// --continue, --session-id; --session-dir moves them all.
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

// filesOf(stdout) → { kept, files, named, exact, folder } of FILES_SCRIPT's lines: kept { at, path,
// head } or "gone" or null; files the newest records, newest first; named { at: null, path, head }
// the records whose header may name the id, newest first; exact whether a header held the whole id
// (the look stopped there); folder false for "@@nofolder". at: ms, a fraction kept. undefined for
// output of another shape.
export function filesOf(stdout) {
  const lines = String(stdout ?? "").split("\n");
  const out = { kept: null, files: [], named: [], exact: false, folder: true };
  let shaped = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === "@@gone") out.kept = "gone";
    else if (line === "@@nofolder") { out.folder = false; shaped = true; }
    else if (line === "@@files") shaped = true;
    else if (line === "@@exact") out.exact = true;
    else if (line.startsWith("@@named /")) {
      out.named.push({ at: null, path: line.slice("@@named ".length), head: parsed(lines[i + 1]) });
      i++;
    } else {
      const one = /^@@(kept|file) (\d+(?:\.\d+)?) (\/.*)$/.exec(line);
      if (!one) continue;
      const entry = { at: Number(one[2]) * 1000, path: one[3], head: parsed(lines[i + 1]) };
      i++;
      if (one[1] === "kept") out.kept = entry;
      else out.files.push(entry);
    }
  }
  return shaped ? out : undefined;
}

function parsed(text) {
  if (typeof text !== "string" || !text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

// A record Pi would open: its header is a session's with an id (loadEntriesFromFile).
const valid = (one) => one?.head?.type === "session" && typeof one.head.id === "string";

// byId(found, id, exact) → the record an id names, as Pi's resolveSessionPath finds it in the
// session folder: the exact id (findById), else, unless exact, the one that starts with it. Pi takes,
// of several, the one with the last message (SessionManager.list), which a record's time doesn't
// tell: then it is null.
function byId(found, id, exact) {
  const ids = found.named.filter(valid);
  const whole = ids.find((one) => one.head.id === id) ?? null;
  if (whole || exact) return whole;
  const starts = ids.filter((one) => one.head.id.startsWith(id));
  return new Set(starts.map((one) => one.head.id)).size === 1 ? starts[0] : null;
}

// findPiGuess(port, reader, home, pid, argv, kept, now, { batch }) → { ok: true, session, pick,
// seen, alive, unrecorded? } or { ok: false, msg } (status.recordFailed). Three execs at most: ps and lsof
// (session-guess.js PROCS_SCRIPT), then the session folder's records (FILES_SCRIPT), run before
// the crowd is judged while a record the argv names isn't found yet, and once more without stopping
// at the id's text when that wasn't a record's own id; none when the argv tells no
// record of the folder is kept. reader: the agent reader table's entry (dir, app); argv: the
// foreground process's, as Herdr gives it; kept: { pick } of the read before for this terminal;
// now: ms; batch: how many records one stat is given.
//   session     { path } of the record picked, or null when none is
//   pick        what the next read goes on from: { pid, since, session, neighbour, from, named,
//               continued, cwd } (since and neighbour planGuess's, session the record's path, from
//               when the process's first record was picked: a record followed must be written
//               after it; named the record the argv named, once found, which stands beside
//               another Pi; continued the record --continue took, which doesn't; cwd the folder
//               the records Pi writes next name), null when the process is gone or keeps no record
//               of the folder
//   seen        the pids of the other Pi processes that crowd the folder (none: [])
//   alive       the pids of this user's Pi processes, so the caller drops the picks of ended ones
//   unrecorded  why none is picked though one may be written: { why: "off" } for --no-session,
//               { why: "elsewhere", flag: "--session-dir" }, { why: "crowded", count }
// A read that failed once the processes were listed tells seen and alive too, and a pick when another
// Pi was seen (failedGuess); any other failed read gives none: the caller keeps the one before.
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
  const path = target.path !== null && cwd ? pathOf(home, cwd, target.path) : null;
  const opened = before?.named ?? null;
  // Pi keeps a record opened by its path in that record's folder (SessionManager.open).
  const at = opened ?? path;
  // A print run doesn't switch records: one named by its path is read alone, whatever is beside it.
  const dir = path && !target.follows ? "" : at ? folderOf(at) : cwd ? home + "/" + reader.dir + "/sessions/" + piFolder(cwd) : null;
  const keep = before?.session ?? path ?? "";
  const id = target.id !== null && !before?.session ? target.id : "";
  const list = async (stop = true) => {
    try {
      const got = await port.exec("/bin/sh", ["-c", FILES_SCRIPT, "sh", dir, keep, id, String(batch), stop ? "1" : ""], { timeout: TIMEOUT });
      if (got.code !== 0) return failure(got.stderr || got.stdout || "exit " + got.code);
      return filesOf(got.stdout) ?? failure(got.stdout);
    } catch (error) {
      return failure(error?.message ?? error);
    }
  };
  // A named record is told by its name only once it is found, so one that names none crowds.
  const seenIn = (failed) => failedGuess(failed, procs, pid, before, { now, also: before?.cwd ?? null });
  let found = null;
  if (cwd && !opened && (path || id)) {
    found = await list();
    if (found.ok === false) return seenIn(found);
  }
  // The text that ended the look was an id inside another part of the header: look at every header.
  if (found && id && found.exact && !found.named.some((one) => valid(one) && one.head.id === id)) {
    found = await list(false);
    if (found.ok === false) return seenIn(found);
  }
  const record = found ? namedIn(found, { path, target }) : null;
  const named = opened ?? record?.path ?? null;
  // The folder the records followed name: a record opened from another folder's is followed there,
  // where another Pi may write them.
  const head = record?.head ?? (found?.kept && found.kept !== "gone" ? found.kept.head : null);
  const also = before?.cwd ?? (typeof head?.cwd === "string" && (path || target.id !== null) ? head.cwd : null);
  const plan = planGuess(procs, pid, before, { named: Boolean(named), isNamed: (one) => one === named, continued: target.continued, now, also });
  if (plan.gone) return { ok: true, session: null, pick: null };
  if (plan.fail) return failure(plan.fail);
  if (plan.crowded) {
    return { ...plan.crowded, pick: { ...plan.crowded.pick, from: before?.from ?? null, named: opened, continued: before?.continued ?? null, cwd: before?.cwd ?? null } };
  }
  const { me, seen, alive, neighbour, since } = plan;
  if (!found) {
    found = await list();
    if (found.ok === false) return seenIn(found);
  }
  const chosen = choose(found, { me, path, target, record, opened, before, neighbour, since, now });
  const pick = { pid, since, session: chosen?.one.path ?? null, neighbour, from: before?.from ?? (chosen ? now : null),
    named: opened ?? (chosen?.named ? chosen.one.path : null), continued: before?.continued ?? (chosen?.continued ? chosen.one.path : null),
    cwd: before?.cwd ?? (chosen ? chosen.cwd : null) };
  return { ok: true, session: chosen ? { path: chosen.one.path } : null, pick, seen, alive };
}

// namedIn(found, …) → the record the argv names, found: by its path, or by its id.
function namedIn(found, { path, target }) {
  if (path) return found.kept && found.kept !== "gone" && found.kept.path === path ? found.kept : null;
  return target.id !== null ? byId(found, target.id, target.exact) : null;
}

// choose(found, …) → { one, named, continued, cwd } of the record picked of filesOf's (named: the
// argv named it; continued: --continue took it; cwd: the folder the records Pi writes next name),
// or null. The kept
// record stands while it is the one named or one of the run's folder; a newer record of that
// folder written after the first pick takes its place while no neighbour was seen and the run
// follows. Without one standing: a record named by path or by a whole id stands alone, none until
// it is written; a record named by id (an id of no record of the folder falls back to the guess,
// one that starts several records' to the guess among them);
// for --continue's first pick, what Pi's continueRecent takes, the newest record with a header,
// whatever folder it names; else the newest record of the folder changed at or after since. Times
// compare as stat told them: a whole second is the earliest the record may have been written in it,
// so a record of the cutoff's second isn't taken.
function choose(found, { me, path, target, record, opened, before, neighbour, since, now }) {
  // SessionManager.open runs on the opened header's folder; --continue and a new record on the process's.
  const opens = path !== null || target.id !== null;
  const kept = found.kept && found.kept !== "gone" ? found.kept : null;
  const cwd = before?.cwd ?? (opens && typeof (record ?? kept)?.head?.cwd === "string" ? (record ?? kept).head.cwd : me.cwd);
  const ours = (one) => one?.head?.type === "session" && one.head.cwd === cwd;
  if (kept && (kept.path === opened || kept.path === record?.path || kept.path === before?.continued || ours(kept))) {
    const stays = { one: kept, named: kept.path === opened || kept.path === record?.path, cwd };
    if (!target.follows || neighbour || !before?.session) return stays;
    const from = before.from ?? now;
    const next = found.files.find((one) => ours(one) && one.path !== kept.path && one.at > kept.at && one.at >= from);
    return next ? { one: next, named: false, cwd } : stays;
  }
  if (path) return null;
  if (record) return { one: record, named: true, cwd };
  if (target.id !== null && target.exact) return null;
  if (target.continued && !before?.session && !before?.neighbour) {
    const newest = found.files.find(valid);
    if (newest) return { one: newest, named: false, continued: true, cwd };
  }
  // Of several records the id starts, Pi's is told by what it writes, and only they are looked at.
  const started = target.id !== null && !before?.session ? found.named.filter((one) => valid(one) && one.head.id.startsWith(target.id)) : [];
  const guessed = found.files.find((one) => ours(one) && one.at >= since && (!started.length || started.some((other) => other.path === one.path)));
  return guessed ? { one: guessed, named: false, cwd } : null;
}
