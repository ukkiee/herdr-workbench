// A Pi or omp session's record and what the Agent Section shows from it. Both agents write a
// session as one JSONL record under <agent folder>/sessions/--<cwd>--/ (the agent folder: the agent
// reader table's dir under the home), its entries a tree joined by id and parentId. The record is
// found from the agent's terminal, the way the table's finds says:
// - "tty" (omp): omp writes, per terminal, <agent folder>/terminal-sessions/<tty>: its cwd, the
//   session file, then "fresh" while that file isn't written yet. The foreground process's tty
//   names the file, which is trusted only when its cwd is the terminal's.
// - "cwd" (Pi): Pi leaves no such trace and doesn't hold its record open, so the record is a guess:
//   the newest file in the terminal folder's session folder changed since the process started.
//   Two Pi terminals in one folder can't be told apart; status-agent.js picks none then.
// Pure but for the exec the port hands in: tested by pi-session.test.mjs against real files.
//
// Gotchas:
// - Neither agent writes a record before the first message: until then there is none to read.
// - A session resumed in Pi (its file older than the process) isn't found by the guess.
// - The context is each agent's own: Pi counts the last response's whole usage, omp only what it
//   sent (with the corrections the response's contextSnapshot carries). After a compaction it is
//   unknown until the next response, as both agents show it. Neither adds here the estimate of
//   the messages after the last response that they add on their own screen.
// - The tokens count every response and every other model call (usage entries, compaction and
//   branch summaries, tool results with usage) in the bytes read, abandoned branches of the tree
//   included: they were spent. A read past the record's start counts from there (since).

import { readRecord, utf8Length } from "./claude-session.js";

const TIMEOUT = 10000;
const firstLine = (text) => String(text ?? "").split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) ?? "";
const failure = (detail) => ({ ok: false, msg: { key: "status.recordFailed", args: { detail: firstLine(detail) } } });
const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

// piFolder(cwd) → the name of the session folder Pi and omp keep a folder's sessions in: the path
// without its leading separator, every /, \ and : a dash, between two dashes on each side.
export const piFolder = (cwd) => `--${String(cwd).replace(/^[/\\]/, "").replace(/[/\\:]/g, "-")}--`;

// Run as `sh -c FIND_SCRIPT sh tty <pid> <agent folder>` or `sh -c FIND_SCRIPT sh cwd <pid> <agent
// folder> <session folder>`. tty: "@@none" without a tty or a breadcrumb, else "@@crumb" and the
// breadcrumb's lines. cwd: "@@start <ps lstart>" (empty when the process is gone), then a line
// "@@file <mtime seconds> <path>" per record in the session folder.
export const FIND_SCRIPT = [
  "how=$1; pid=$2; dir=$3",
  "LC_ALL=C; export LC_ALL",
  "case $how in",
  "tty)",
  "  t=$(ps -o tty= -p \"$pid\" 2>/dev/null | tr -d ' ')",
  "  case $t in ''|'?'*) echo '@@none'; exit 0;; esac",
  "  c=\"$dir/terminal-sessions/$t\"",
  "  [ -f \"$c\" ] || { echo '@@none'; exit 0; }",
  "  [ -r \"$c\" ] || { echo \"cannot read $c\" >&2; exit 3; }",
  "  echo '@@crumb'; head -c 65536 \"$c\";;",
  "cwd)",
  "  s=$(ps -o lstart= -p \"$pid\" 2>/dev/null)",
  "  echo \"@@start $s\"",
  "  [ -n \"$s\" ] || exit 0",
  "  for f in \"$4\"/*.jsonl; do",
  "    [ -f \"$f\" ] || continue",
  "    m=$(stat -f %m \"$f\" 2>/dev/null || stat -c %Y \"$f\" 2>/dev/null) || continue",
  "    printf '@@file %s %s\\n' \"$m\" \"$f\"",
  "  done;;",
  "*) echo \"unknown way $how\" >&2; exit 2;;",
  "esac",
  "exit 0",
].join("\n");

// findPiSession(port, reader, home, pid, cwd) → { ok: true, session } or { ok: false, msg }
// (status.recordFailed), one exec. reader: the agent reader table's entry (dir, finds); cwd: the
// terminal's folder. session: { path } of the record the terminal's agent writes, or null when
// none is written yet or none can be told (a breadcrumb of another folder, no file since the start).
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
  return { ok: true, session: newestSince(lines.slice(1), start) };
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

// newestSince(lines, start) → { path } of the record changed last of those changed in or after the
// second the process started, or null. lines: FIND_SCRIPT's "@@file" lines.
export function newestSince(lines, start) {
  let best = null;
  for (const line of lines) {
    const one = /^@@file (\d+) (\/.+\.jsonl)$/.exec(line);
    if (!one) continue;
    const at = Number(one[1]) * 1000;
    if (at < Math.floor(start / 1000) * 1000) continue;
    if (!best || at > best.at || (at === best.at && one[2] > best.path)) best = { at, path: one[2] };
  }
  return best ? { path: best.path } : null;
}

// readPiRecord(port, path, record, options) → claude-session.js readRecord's: the record's new bytes.
export const readPiRecord = (port, path, record, options) => readRecord(port, path, record, options);

// takePiRecord(record, chunk, kind) → what the Agent Section keeps of a Pi or omp record (kind the
// table's key), with chunk read into it (the same record when the chunk adds nothing):
//   inode, offset   the file and how far its whole lines are read
//   whole           whether the count starts at the record's start
//   since           when the first model call counted was written, or null
//   tokens          the tokens of every model call counted (input, output, cache read and write)
//   model           { model, provider } of the last response, or null
//   effort          the thinking level of the last response, else of the last change, or null
//   context         contextOf's of the last response that has one, null after a compaction
//   at              when the last response was written, or null
export function takePiRecord(record, chunk, kind) {
  if (!chunk) return record;
  const goesOn = Boolean(record) && record.inode === chunk.inode && record.offset === chunk.from;
  if (goesOn && !chunk.text) return record;
  const next = goesOn ? { ...record }
    : { inode: chunk.inode, offset: chunk.from, whole: chunk.from === 0, since: null, tokens: 0, model: null, effort: null, context: null, at: null };
  const lines = chunk.text.split("\n");
  const cut = lines.pop();
  // A read that jumped into the middle of the file starts inside a line.
  if (!goesOn && chunk.from > 0) lines.shift();
  for (const line of lines) takeLine(next, line, kind);
  next.offset = chunk.size - utf8Length(cut);
  return next;
}

const MARKS = ['"role":"assistant"', '"thinking_level_change"', '"compaction"', '"usage"', '"branch_summary"'];

function takeLine(record, line, kind) {
  if (!MARKS.some((mark) => line.includes(mark))) return;
  const one = parsed(line);
  if (!one || typeof one !== "object") return;
  const at = Date.parse(one.timestamp);
  if (one.type === "thinking_level_change") {
    if (typeof one.thinkingLevel === "string") record.effort = one.thinkingLevel;
    return;
  }
  if (one.type === "compaction") {
    count(record, one.usage, at);
    record.context = null;
    return;
  }
  if (one.type === "usage" || one.type === "branch_summary") return count(record, one.usage, at);
  const message = one.type === "message" ? one.message : null;
  if (!message || typeof message !== "object") return;
  if (message.role === "toolResult") return count(record, message.usage, at);
  if (message.role !== "assistant") return;
  count(record, message.usage, at);
  if (typeof message.model === "string") record.model = { model: message.model, provider: typeof message.provider === "string" ? message.provider : null };
  if (typeof message.thinkingLevel === "string") record.effort = message.thinkingLevel;
  const used = contextOf(kind, message);
  if (used !== null) record.context = used;
  if (Number.isFinite(at)) record.at = at;
}

// usageTokens(usage) → the tokens of one model call: input, output, cache read and cache write
// (reasoning is inside output).
export const usageTokens = (usage) => (usage && typeof usage === "object" ? num(usage.input) + num(usage.output) + num(usage.cacheRead) + num(usage.cacheWrite) : 0);

function count(record, usage, at) {
  const tokens = usageTokens(usage);
  if (!tokens) return;
  record.tokens += tokens;
  if (record.since === null && Number.isFinite(at)) record.since = at;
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
