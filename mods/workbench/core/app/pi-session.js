// An omp session's record and what the Agent Section shows from it. omp writes a session in Pi's
// session format: one JSONL record under <agent folder>/sessions/--<cwd>--/ (the agent folder: the
// agent reader table's dir under the home), its entries a tree joined by id and parentId. The record
// is found from the agent's terminal (the table's finds, "tty"): omp writes, per terminal,
// <agent folder>/terminal-sessions/<terminal id>: its cwd, the session file, then "fresh" while that
// file isn't written yet. The terminal id is the tty's device path without /dev/, every / a dash
// (pts/3 is pts-3; getTerminalId in omp's ttyid.ts). The foreground process's tty names the file,
// which is trusted only when its cwd is the terminal's.
// Pure but for the exec the port hands in: tested by pi-session.test.mjs against real files.
//
// Gotchas:
// - omp writes no record before the first message: until then there is none to read.
// - The foreground process's argv (Herdr's, one word an argument) tells two runs whose breadcrumb
//   isn't theirs: --no-session writes none, and a profile other than the default writes it under
//   the profile. The breadcrumb there is an earlier session's, so neither is read, and the reason
//   is kept (unrecorded). A profile chosen by OMP_PROFILE isn't in the argv: that run is read as
//   the default's.
// - The context is omp's own: only what the request sent (with the corrections the response's
//   contextSnapshot carries). After a compaction or /clear (reset_boundary) it is unknown until the
//   next response, as omp shows it. The estimate of the messages after the last response that omp
//   adds on its own screen isn't added here.
// - The tokens count every response and every other model call (usage and model_usage entries,
//   compaction and branch summaries, tool results with usage, task results' usage) in the bytes
//   read, abandoned branches of the tree included: they were spent. A read past the record's start
//   counts from there (since).

import { readRecord, utf8Length, LOOK_BACK, RECORD_MAX } from "./claude-session.js";

const TIMEOUT = 10000;
const firstLine = (text) => String(text ?? "").split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) ?? "";
const failure = (detail) => ({ ok: false, msg: { key: "status.recordFailed", args: { detail: firstLine(detail) } } });
const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

// Run as `sh -c FIND_SCRIPT sh <pid> <agent folder>`: "@@none" when the process is gone, has no
// tty or has no breadcrumb, else "@@crumb" and the breadcrumb's lines. ps prints nothing and exits 1
// for a process that is gone; anything else it does but print and exit 0 is a failure (exit 4),
// not "no process".
export const FIND_SCRIPT = [
  "pid=$1; dir=$2",
  "LC_ALL=C; export LC_ALL",
  "out=$(ps -o tty= -p \"$pid\" 2>&1); r=$?",
  "if [ $r -ne 0 ]; then",
  "  if [ $r -eq 1 ] && [ -z \"$out\" ]; then echo '@@none'; exit 0; fi",
  "  echo \"ps: $out (exit $r)\" >&2; exit 4",
  "fi",
  "set -f; set -- $out; set +f",
  "t=${1:-}",
  "case $t in ''|'?'*) echo '@@none'; exit 0;; esac",
  "t=$(printf '%s' \"$t\" | tr / -)",
  "c=\"$dir/terminal-sessions/$t\"",
  "[ -f \"$c\" ] || { echo '@@none'; exit 0; }",
  "[ -r \"$c\" ] || { echo \"cannot read $c\" >&2; exit 3; }",
  "echo '@@crumb'; head -c 65536 \"$c\"",
  "exit 0",
].join("\n");

// unrecordedBy(argv) → why a run with these arguments has no breadcrumb of its own, or null:
// { why: "off" } for --no-session, { why: "profile", profile } for a profile other than the
// default. The words are omp's parser's: --profile takes the next word or its =value, and after
// "--" every word is a prompt. A flag that takes a value can swallow one of these as its value
// (--system-prompt --no-session); that run is read as having the option.
export function unrecordedBy(argv) {
  if (!Array.isArray(argv)) return null;
  let off = false;
  let profile = null;
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i];
    if (word === "--") break;
    if (word === "--no-session") off = true;
    else if (word === "--profile" && i + 1 < argv.length) profile = String(argv[++i]);
    else if (typeof word === "string" && word.startsWith("--profile=")) profile = word.slice("--profile=".length);
  }
  if (off) return { why: "off" };
  const named = profile?.trim();
  return named && named !== "default" ? { why: "profile", profile: named } : null;
}

// findPiSession(port, reader, home, pid, cwd, argv) → { ok: true, session, unrecorded? } or
// { ok: false, msg } (status.recordFailed), at most one exec. reader: the agent reader table's
// entry (dir); cwd: the terminal's folder; argv: the foreground process's, as Herdr gives it.
// session: { path } of the record the terminal's agent writes, or null when none is written yet or
// none can be told (a breadcrumb of another folder, the process gone). unrecorded: unrecordedBy's,
// when the argv tells that the breadcrumb isn't this run's; nothing runs then.
export async function findPiSession(port, reader, home, pid, cwd, argv) {
  if (reader?.finds !== "tty") return failure(`unknown way ${reader?.finds}`);
  const unrecorded = unrecordedBy(argv);
  if (unrecorded) return { ok: true, session: null, unrecorded };
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", FIND_SCRIPT, "sh", String(pid), `${home}/${reader.dir}`], { timeout: TIMEOUT });
  } catch (error) {
    return failure(error?.message ?? error);
  }
  if (answer.code !== 0) return failure(answer.stderr || answer.stdout || `exit ${answer.code}`);
  const lines = String(answer.stdout ?? "").split("\n");
  if (lines[0] === "@@none") return { ok: true, session: null };
  if (lines[0] !== "@@crumb") return failure(answer.stdout);
  return { ok: true, session: fromCrumb(lines.slice(1), cwd) };
}

// fromCrumb(lines, cwd) → { path } of the session an omp breadcrumb names, or null when it is of
// another folder, its session isn't written yet ("fresh"), or it names none.
export function fromCrumb(lines, cwd) {
  const [at, file] = lines;
  if (!at || !file || at !== cwd || lines.slice(2).includes("fresh")) return null;
  return { path: file.startsWith("/") ? file : `${at.replace(/\/+$/, "")}/${file}` };
}

// readPiRecord(port, path, record, { max }) → claude-session.js readRecord's: the record's new
// bytes, at most max (RECORD_MAX). A read that starts past what record read also gets the byte
// before it, which tells whether it starts at a line's start: chunk.lineStart.
export async function readPiRecord(port, path, record, { max = RECORD_MAX } = {}) {
  const read = await readRecord(port, path, record, { max: max + 1 });
  const chunk = read.ok ? read.chunk : null;
  if (!chunk || chunk.from === 0 || continues(record, chunk)) return read;
  return { ok: true, chunk: { ...chunk, from: chunk.from + 1, text: chunk.text.slice(1), lineStart: chunk.text.startsWith("\n") } };
}

const continues = (record, chunk) => Boolean(record) && record.inode === chunk.inode && record.offset === chunk.from;

// takePiRecord(record, chunk) → what the Agent Section keeps of an omp record, with chunk read into
// it (the same record when the chunk adds nothing):
//   inode, offset   the file and how far its whole lines are read
//   start           where the first read of this file started: lookBackPi looks before it
//   whole           whether the count starts at the record's start
//   since           when the first model call counted was written, or null
//   tokens          the tokens of every model call counted (usageTokens)
//   model           { model, provider } of the last response, or null
//   effort          the thinking level of the last response, else of the last change, or null
//   context         contextOf's of the last response that has one, null after a compaction or
//                   a /clear (reset_boundary), which leave the context unknown until the next
//   contextModel    the model of the response context is from, or null with it: the window's
//   at              when the last response was written, or null
//   leveled         a level change was read after the last response read (or with none read)
//   cleared         a compaction or reset was read after the last response read (or with none)
//   looked          lookBackPi looked before the bytes read (set by it alone)
export function takePiRecord(record, chunk) {
  if (!chunk) return record;
  const goesOn = continues(record, chunk);
  if (goesOn && !chunk.text) return record;
  const next = goesOn ? { ...record }
    : { inode: chunk.inode, offset: chunk.from, start: chunk.from, whole: chunk.from === 0, since: null, tokens: 0, model: null, effort: null, context: null, contextModel: null, at: null, leveled: false, cleared: false };
  const lines = chunk.text.split("\n");
  const cut = lines.pop();
  // A read that jumped into the middle of the file starts inside a line unless the byte before it
  // ends one (readPiRecord).
  if (!goesOn && chunk.from > 0 && chunk.lineStart !== true) lines.shift();
  for (const line of lines) takeLine(next, line);
  next.offset = chunk.size - utf8Length(cut);
  return next;
}

const MARKS = ['"role":"assistant"', '"thinking_level_change"', '"compaction"', '"usage"', '"branch_summary"', '"model_usage"', '"reset_boundary"'];

function takeLine(record, line) {
  if (!MARKS.some((mark) => line.includes(mark))) return;
  const one = parsed(line);
  if (!one || typeof one !== "object") return;
  const at = Date.parse(one.timestamp);
  if (one.type === "thinking_level_change") {
    // omp writes null when the model or the choice has no level of its own.
    if (typeof one.thinkingLevel === "string" || one.thinkingLevel === null) {
      record.effort = one.thinkingLevel;
      record.leveled = true;
    }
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
  takeAnswer(record, message, at, true);
  record.leveled = false;
  record.cleared = false;
}

const forget = (record) => { record.context = null; record.contextModel = null; record.cleared = true; };

// The model, level, context and time a response tells; its context only when withContext (no
// compaction or reset came after it).
function takeAnswer(record, message, at, withContext) {
  if (typeof message.model === "string") record.model = { model: message.model, provider: typeof message.provider === "string" ? message.provider : null };
  if (typeof message.thinkingLevel === "string") record.effort = message.thinkingLevel;
  const used = withContext ? contextOf(message) : null;
  if (used !== null) {
    record.context = used;
    record.contextModel = typeof message.model === "string" ? message.model : null;
  }
  if (Number.isFinite(at)) record.at = at;
}

// toolUsage(message) → a tool result's own model work: the usage it carries, else the task tool's,
// which keeps its sub-agents' usage under details (taskUsageFrom in omp's session manager).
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

// lookBackPi(port, path, record, { back }) → { ok: true, record } or { ok: false, msg, record }
// (status.recordFailed). record: takePiRecord's after a first read that didn't start at the
// record's start and found no response (one tool result can be longer than the read); it comes
// back with the last response of the `back` bytes before that read (its model, level, time, and
// its context unless a compaction or a reset came after it), no more tokens counted, and looked
// set so later reads don't look again. The bytes read are newer than that response: a level they
// change stays theirs, and a compaction or reset in them leaves the context unknown. When a newer
// line before them can't be read (cut, or longer than LOOK_LINE) the response stays unknown. Any
// other record comes back as it is. One exec.
export async function lookBackPi(port, path, record, { back = LOOK_BACK } = {}) {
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
    const { effort } = next;
    takeAnswer(next, one.message, Date.parse(one.timestamp), !boundary && !record.cleared);
    if (record.leveled) next.effort = effort;
    break;
  }
  return { ok: true, record: next };
}

// contextOf(message) → the context an assistant message tells, as omp counts it for its context
// meter, or null for one that tells none (aborted, failed, no usage): what the request sent, its
// snapshot's promptTokens, else usage.contextTokens, else input and cache read and write, else the
// whole usage without orchestration tokens; less the tokens its history rewrites removed
// (correctedPromptTokens in omp's session stats). pi-summary.js holds a copy for the node helper;
// pi-summary.test.mjs compares the two.
export function contextOf(message) {
  const usage = message?.usage;
  if (!usage || typeof usage !== "object" || message.stopReason === "aborted" || message.stopReason === "error") return null;
  const total = num(usage.totalTokens) || num(usage.input) + num(usage.output) + num(usage.cacheRead) + num(usage.cacheWrite);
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
