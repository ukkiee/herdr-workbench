// A Pi or omp session's record and what the Agent Section shows from it. Both agents write a
// session as one JSONL record under <agent folder>/sessions/--<cwd>--/ (the agent folder: the agent
// reader table's dir under the home), its entries a tree joined by id and parentId. The record is
// found from the agent's terminal, the way the table's finds says:
// - "tty" (omp): omp writes, per terminal, <agent folder>/terminal-sessions/<terminal id>: its cwd,
//   the session file, then "fresh" while that file isn't written yet. The terminal id is the tty's
//   device path without /dev/, every / a dash (pts/3 is pts-3; getTerminalId in omp's ttyid.ts).
//   The foreground process's tty names the file, which is trusted only when its cwd is the
//   terminal's, and not at all for a process run with --no-session: that one writes no
//   breadcrumb, so the one there is an earlier session's.
// - "cwd" (Pi): Pi leaves no such trace and doesn't hold its record open, so the record is a guess:
//   the newest file in the terminal folder's session folder changed since the process started
//   whose header names the terminal's folder (two folders can share a session folder's name, as
//   /a-b and /a/b do). Two Pi terminals in one folder can't be told apart; status-agent.js picks
//   none then.
// Pure but for the exec the port hands in: tested by pi-session.test.mjs against real files.
//
// Gotchas:
// - Neither agent writes a record before the first message: until then there is none to read.
// - A session resumed in Pi (its file older than the process) isn't found by the guess.
// - The context is each agent's own: Pi counts the last response's whole usage, omp only what it
//   sent (with the corrections the response's contextSnapshot carries). After a compaction, or
//   omp's /clear (reset_boundary), it is unknown until the next response, as both agents show it. Neither adds here the estimate of
//   the messages after the last response that they add on their own screen.
// - The tokens count every response and every other model call (usage and omp's model_usage
//   entries, compaction and branch summaries, tool results with usage, omp's task results' usage)
//   in the bytes read, abandoned branches of the tree included: they were spent. A read past the
//   record's start counts from there (since).

import { readRecord, utf8Length, LOOK_BACK } from "./claude-session.js";

const TIMEOUT = 10000;
const firstLine = (text) => String(text ?? "").split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) ?? "";
const failure = (detail) => ({ ok: false, msg: { key: "status.recordFailed", args: { detail: firstLine(detail) } } });
const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

// piFolder(cwd) → the name of the session folder Pi and omp keep a folder's sessions in: the path
// without its leading separator, every /, \ and : a dash, between two dashes on each side.
export const piFolder = (cwd) => `--${String(cwd).replace(/^[/\\]/, "").replace(/[/\\:]/g, "-")}--`;

// How many of the session folder's newest records the find hands over with their header line, and
// how much of each header: the newest of them since the start whose header names the folder is
// the guess. A folder whose name another folder shares and writes more often can push the
// terminal's own record past them: then none is found.
export const PI_CANDIDATES = 8;
export const HEADER_MAX = 16384;

// Run as `sh -c FIND_SCRIPT sh tty <pid> <agent folder>` or `sh -c FIND_SCRIPT sh cwd <pid> <agent
// folder> <session folder>`. ps prints nothing and exits 1 for a process that is gone; anything
// else it does but print and exit 0 is a failure (exit 4), not "no process".
// tty: "@@none" when the process is gone, has no tty, runs with --no-session or has no
// breadcrumb, else "@@crumb" and the breadcrumb's lines. cwd: "@@start <ps lstart>" (empty when
// the process is gone), then for each of the PI_CANDIDATES newest records "@@file <mtime seconds>
// <path>" and its first line. One stat lists every record: GNU stat (-c) or BSD stat (-f), picked
// by trying -c on the folder first, as -f means another thing to GNU stat and prints there too.
export const FIND_SCRIPT = [
  "how=$1; pid=$2; dir=$3",
  "LC_ALL=C; export LC_ALL",
  "look() {",
  "  out=$(ps \"$@\" -p \"$pid\" 2>&1); r=$?",
  "  [ $r -eq 0 ] && return 0",
  "  if [ $r -eq 1 ] && [ -z \"$out\" ]; then return 0; fi",
  "  echo \"ps: $out (exit $r)\" >&2; exit 4",
  "}",
  "case $how in",
  "tty)",
  "  look -ww -o tty= -o args=",
  "  set -f; set -- $out; set +f",
  "  t=${1:-}; [ $# -gt 0 ] && shift",
  "  case $t in ''|'?'*) echo '@@none'; exit 0;; esac",
  "  case \" $* \" in *' --no-session '*) echo '@@none'; exit 0;; esac",
  "  t=$(printf '%s' \"$t\" | tr / -)",
  "  c=\"$dir/terminal-sessions/$t\"",
  "  [ -f \"$c\" ] || { echo '@@none'; exit 0; }",
  "  [ -r \"$c\" ] || { echo \"cannot read $c\" >&2; exit 3; }",
  "  echo '@@crumb'; head -c 65536 \"$c\";;",
  "cwd)",
  "  look -o lstart=",
  "  echo \"@@start $out\"",
  "  [ -n \"$out\" ] && [ -d \"$4\" ] || exit 0",
  "  set -- \"$4\"/*.jsonl",
  "  [ -f \"$1\" ] || exit 0",
  "  if stat -c %Y \"$4\" >/dev/null 2>&1; then way=-c; form='%Y %n'; else way=-f; form='%m %N'; fi",
  `  stat "$way" "$form" "$@" 2>/dev/null | sort -rn | head -n ${PI_CANDIDATES} | while IFS= read -r line; do`,
  "    m=${line%% *}; p=${line#* }",
  "    printf '@@file %s %s\\n' \"$m\" \"$p\"",
  `    head -n 1 "$p" 2>/dev/null | head -c ${HEADER_MAX}; echo`,
  "  done;;",
  "*) echo \"unknown way $how\" >&2; exit 2;;",
  "esac",
  "exit 0",
].join("\n");

// findPiSession(port, reader, home, pid, cwd) → { ok: true, session } or { ok: false, msg }
// (status.recordFailed), one exec. reader: the agent reader table's entry (dir, finds); cwd: the
// terminal's folder. session: { path } of the record the terminal's agent writes, or null when
// none is written yet or none can be told (a breadcrumb of another folder, no file since the start
// of this folder, the process gone).
export async function findPiSession(port, reader, home, pid, cwd) {
  const dir = `${home}/${reader.dir}`;
  const args = reader.finds === "tty" ? ["tty", String(pid), dir] : ["cwd", String(pid), dir, `${dir}/sessions/${piFolder(cwd)}`];
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", FIND_SCRIPT, "sh", ...args], { timeout: TIMEOUT });
  } catch (error) {
    return failure(error?.message ?? error);
  }
  if (answer.code !== 0) return failure(answer.stderr || answer.stdout || `exit ${answer.code}`);
  const lines = String(answer.stdout ?? "").split("\n");
  if (reader.finds === "tty") {
    if (lines[0] === "@@none") return { ok: true, session: null };
    if (lines[0] !== "@@crumb") return failure(answer.stdout);
    return { ok: true, session: fromCrumb(lines.slice(1), cwd) };
  }
  if (!lines[0].startsWith("@@start")) return failure(answer.stdout);
  const start = startOf(lines[0].slice("@@start".length).trim());
  if (start === null) return { ok: true, session: null };
  return { ok: true, session: newestSince(lines.slice(1), start, cwd) };
}

// fromCrumb(lines, cwd) → { path } of the session an omp breadcrumb names, or null when it is of
// another folder, its session isn't written yet ("fresh"), or it names none.
export function fromCrumb(lines, cwd) {
  const [at, file] = lines;
  if (!at || !file || at !== cwd || lines.slice(2).includes("fresh")) return null;
  return { path: file.startsWith("/") ? file : `${at.replace(/\/+$/, "")}/${file}` };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// startOf(lstart) → ms of ps's lstart ("Thu Dec 17 11:29:48 2026" in the C locale, local time),
// or null when it isn't one.
export function startOf(lstart) {
  const parts = /^\w{3}\s+(\w{3})\s+(\d{1,2})\s+(\d{1,2}):(\d{2}):(\d{2})\s+(\d{4})$/.exec(String(lstart ?? "").trim());
  const month = parts ? MONTHS.indexOf(parts[1]) : -1;
  if (month < 0) return null;
  const at = new Date(Number(parts[6]), month, Number(parts[2]), Number(parts[3]), Number(parts[4]), Number(parts[5])).getTime();
  return Number.isFinite(at) ? at : null;
}

// newestSince(lines, start, cwd) → { path } of the record changed last of those changed in or
// after the second the process started whose header (Pi's session line) names cwd, or null.
// lines: FIND_SCRIPT's "@@file" lines, each followed by the record's first line.
export function newestSince(lines, start, cwd) {
  let best = null;
  for (let i = 0; i < lines.length; i++) {
    const one = /^@@file (\d+) (\/.+\.jsonl)$/.exec(lines[i]);
    if (!one) continue;
    const head = parsed(lines[i + 1]);
    const at = Number(one[1]) * 1000;
    if (at < Math.floor(start / 1000) * 1000 || head?.type !== "session" || !sameFolder(head.cwd, cwd)) continue;
    if (!best || at > best.at || (at === best.at && one[2] > best.path)) best = { at, path: one[2] };
  }
  return best ? { path: best.path } : null;
}

const sameFolder = (a, b) => typeof a === "string" && typeof b === "string" && a.replace(/(.)\/+$/, "$1") === b.replace(/(.)\/+$/, "$1");

// readPiRecord(port, path, record, options) → claude-session.js readRecord's: the record's new bytes.
export const readPiRecord = (port, path, record, options) => readRecord(port, path, record, options);

// takePiRecord(record, chunk, kind) → what the Agent Section keeps of a Pi or omp record (kind the
// table's key), with chunk read into it (the same record when the chunk adds nothing):
//   inode, offset   the file and how far its whole lines are read
//   start           where the first read of this file started: lookBackPi looks before it
//   whole           whether the count starts at the record's start
//   since           when the first model call counted was written, or null
//   tokens          the tokens of every model call counted (usageTokens)
//   model           { model, provider } of the last response, or null
//   effort          the thinking level of the last response, else of the last change, or null
//   context         contextOf's of the last response that has one, null after a compaction or
//                   omp's /clear (reset_boundary), which leave the context unknown until the next
//   contextModel    the model of the response context is from, or null with it: the window's
//   at              when the last response was written, or null
//   looked          lookBackPi looked before the bytes read (set by it alone)
export function takePiRecord(record, chunk, kind) {
  if (!chunk) return record;
  const goesOn = Boolean(record) && record.inode === chunk.inode && record.offset === chunk.from;
  if (goesOn && !chunk.text) return record;
  const next = goesOn ? { ...record }
    : { inode: chunk.inode, offset: chunk.from, start: chunk.from, whole: chunk.from === 0, since: null, tokens: 0, model: null, effort: null, context: null, contextModel: null, at: null };
  const lines = chunk.text.split("\n");
  const cut = lines.pop();
  // A read that jumped into the middle of the file starts inside a line.
  if (!goesOn && chunk.from > 0) lines.shift();
  for (const line of lines) takeLine(next, line, kind);
  next.offset = chunk.size - utf8Length(cut);
  return next;
}

const MARKS = ['"role":"assistant"', '"thinking_level_change"', '"compaction"', '"usage"', '"branch_summary"', '"model_usage"', '"reset_boundary"'];

function takeLine(record, line, kind) {
  if (!MARKS.some((mark) => line.includes(mark))) return;
  const one = parsed(line);
  if (!one || typeof one !== "object") return;
  const at = Date.parse(one.timestamp);
  if (one.type === "thinking_level_change") {
    // omp writes null when the model or the choice has no level of its own.
    if (typeof one.thinkingLevel === "string" || one.thinkingLevel === null) record.effort = one.thinkingLevel;
    return;
  }
  if (one.type === "reset_boundary") return forget(record);
  if (one.type === "compaction") {
    count(record, one.usage, at);
    forget(record);
    return;
  }
  if (one.type === "usage" || one.type === "branch_summary" || one.type === "model_usage") return count(record, one.usage, at);
  const message = one.type === "message" ? one.message : null;
  if (!message || typeof message !== "object") return;
  if (message.role === "toolResult") return count(record, toolUsage(message), at);
  if (message.role !== "assistant") return;
  count(record, message.usage, at);
  takeAnswer(record, message, at, kind, true);
}

const forget = (record) => { record.context = null; record.contextModel = null; };

// The model, level, context and time a response tells; its context only when withContext (no
// compaction or reset came after it).
function takeAnswer(record, message, at, kind, withContext) {
  if (typeof message.model === "string") record.model = { model: message.model, provider: typeof message.provider === "string" ? message.provider : null };
  if (typeof message.thinkingLevel === "string") record.effort = message.thinkingLevel;
  const used = withContext ? contextOf(kind, message) : null;
  if (used !== null) {
    record.context = used;
    record.contextModel = typeof message.model === "string" ? message.model : null;
  }
  if (Number.isFinite(at)) record.at = at;
}

// toolUsage(message) → a tool result's own model work: Pi's usage, else omp's task tool's, which
// keeps the sub-agents' usage under details (taskUsageFrom in omp's session manager).
export function toolUsage(message) {
  if (message?.usage && typeof message.usage === "object") return message.usage;
  const inner = message?.toolName === "task" ? message.details?.usage : null;
  return inner && typeof inner === "object" ? inner : null;
}

// usageTokens(usage) → the tokens of one model call: the totalTokens the agent wrote, which omp
// makes include the orchestration tokens some providers report beside the others; else input,
// output (reasoning inside), cache read and cache write, and orchestration's.
export function usageTokens(usage) {
  if (!usage || typeof usage !== "object") return 0;
  const o = usage.orchestration && typeof usage.orchestration === "object" ? usage.orchestration : {};
  return num(usage.totalTokens) || num(usage.input) + num(usage.output) + num(usage.cacheRead) + num(usage.cacheWrite) + num(o.input) + num(o.output) + num(o.cacheRead);
}

function count(record, usage, at) {
  const tokens = usageTokens(usage);
  if (!tokens) return;
  record.tokens += tokens;
  if (record.since === null && Number.isFinite(at)) record.since = at;
}

// How many of the last candidate lines before the bytes read lookBackPi takes, and the longest one
// (bytes): a longer one is left out, which leaves the last response unknown. Together under half
// of Herdr's 8 MiB for an exec's output (docs/herdr-mod-platform.md).
export const LOOK_LINES = 4;
export const LOOK_LINE = 1024 * 1024;

// Run as `sh -c LOOK_SCRIPT sh <path> <inode> <start> <back>`: "@@moved" when the file is another than
// inode, else "@@look" and the last LOOK_LINES lines of the `back` bytes before `start` that may be
// a response, a compaction or a reset ("@@long" in place of one longer than LOOK_LINE), oldest
// first. The first can be cut by where the bytes start, the last by `start`.
const LOOK_SCRIPT = [
  "f=$1; known=$2; start=$3; back=$4",
  "LC_ALL=C; export LC_ALL",
  "[ -r \"$f\" ] || { echo \"cannot read $f\" >&2; exit 3; }",
  "set -f; set -- $(ls -i \"$f\"); set +f",
  "[ \"$1\" = \"$known\" ] || { echo '@@moved'; exit 0; }",
  "from=$((start > back ? start - back : 0))",
  "echo '@@look'",
  `tail -c +$((from + 1)) "$f" | head -c $((start - from)) | grep -F -e '"role":"assistant"' -e '"type":"compaction"' -e '"type":"reset_boundary"' | tail -n ${LOOK_LINES} | awk -v max=${LOOK_LINE} '{ if (length($0) > max) print "@@long"; else print }'`,
  "exit 0",
].join("\n");

// lookBackPi(port, path, record, kind, { back }) → { ok: true, record } or { ok: false, msg, record }
// (status.recordFailed). record: takePiRecord's after a first read that didn't start at the
// record's start and found no response (one tool result can be longer than the read); it comes
// back with the last response of the `back` bytes before that read (its model, level, time, and
// its context unless a compaction or a reset came after it), no more tokens counted, and looked
// set so later reads don't look again. When a newer line there can't be read (cut, or longer than
// LOOK_LINE) the response stays unknown. Any other record comes back as it is. One exec.
export async function lookBackPi(port, path, record, kind, { back = LOOK_BACK } = {}) {
  if (!record || record.model || record.whole || record.looked) return { ok: true, record };
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", LOOK_SCRIPT, "sh", path, String(record.inode), String(record.start ?? 0), String(back)], { timeout: TIMEOUT });
  } catch (error) {
    return { ...failure(error?.message ?? error), record };
  }
  if (answer.code !== 0) return { ...failure(answer.stderr || answer.stdout || `exit ${answer.code}`), record };
  const out = String(answer.stdout ?? "");
  const next = { ...record, looked: true };
  if (out.startsWith("@@moved")) return { ok: true, record: next };
  if (!out.startsWith("@@look")) return { ...failure(out), record };
  let boundary = false;
  for (const line of out.split("\n").slice(1).filter(Boolean).reverse()) {
    const one = line === "@@long" ? null : parsed(line);
    if (!one) break;
    if (one.type === "compaction" || one.type === "reset_boundary") { boundary = true; continue; }
    if (one.type !== "message" || one.message?.role !== "assistant") continue;
    takeAnswer(next, one.message, Date.parse(one.timestamp), kind, !boundary);
    break;
  }
  return { ok: true, record: next };
}

// contextOf(kind, message) → the context an assistant message tells, as the agent itself counts it
// for its context meter, or null for one that tells none (aborted, failed, no usage):
//   pi   the response's totalTokens, else input, output, cache read and write added
//        (calculateContextTokens in Pi's compaction code)
//   omp  what the request sent: its snapshot's promptTokens, else usage.contextTokens, else input
//        and cache read and write, else the whole usage without orchestration tokens; less the
//        tokens its history rewrites removed (correctedPromptTokens in omp's session stats)
// pi-summary.js holds a copy for the node helper; pi-summary.test.mjs compares the two.
export function contextOf(kind, message) {
  const usage = message?.usage;
  if (!usage || typeof usage !== "object" || message.stopReason === "aborted" || message.stopReason === "error") return null;
  const total = num(usage.totalTokens) || num(usage.input) + num(usage.output) + num(usage.cacheRead) + num(usage.cacheWrite);
  if (kind !== "omp") return total > 0 ? total : null;
  const own = Number.isFinite(usage.contextTokens) ? Math.max(0, usage.contextTokens) : null;
  const orchestration = usage.orchestration ? num(usage.orchestration.input) + num(usage.orchestration.output) + num(usage.orchestration.cacheRead) : 0;
  const whole = own ?? Math.max(0, total - orchestration);
  const prompt = num(usage.input) + num(usage.cacheRead) + num(usage.cacheWrite);
  if (!((own ?? 0) > 0 || prompt > 0 || whole > num(usage.output))) return null;
  const snapshot = message.contextSnapshot;
  const sent = Number.isFinite(snapshot?.promptTokens) ? snapshot.promptTokens : own ?? (prompt > 0 ? prompt : whole);
  return Math.max(0, sent - num(snapshot?.historyRewriteTokensRemoved));
}

function parsed(text) {
  if (typeof text !== "string" || !text) return null;
  try { return JSON.parse(text); } catch { return null; }
}
