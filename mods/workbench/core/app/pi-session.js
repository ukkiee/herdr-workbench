// A Pi or omp session's record and what the Agent Section shows from it. Both write a session in
// Pi's session format: one JSONL record under <agent folder>/sessions/--<cwd>--/ (the agent folder:
// the agent reader table's dir under the home), its entries a tree joined by id and parentId. A Pi
// record is guessed from the terminal's folder (pi-guess.js); an omp record is found from the
// agent's terminal (the table's finds, "tty"): omp writes, per terminal,
// <agent folder>/terminal-sessions/<terminal id>: its cwd, the session file, then "fresh" while that
// file isn't written yet. The terminal id is the tty's device path without /dev/, every / a dash
// (pts/3 is pts-3; getTerminalId in omp's ttyid.ts). The foreground process's tty names the file,
// which is trusted only when its cwd is the terminal's.
// Pure but for the exec the port hands in: tested by pi-session.test.mjs against real files.
//
// Gotchas:
// - Neither writes a record before the first message: until then there is none to read.
// - The context is the agent's own (contextOf, by the table's key): see there. The rest is read
//   alike.
// - The foreground process's argv (Herdr's, one word an argument) tells two runs whose breadcrumb
//   isn't theirs: --no-session writes none, and a profile other than the default writes it under
//   the profile. The breadcrumb there is an earlier session's, so neither is read, and the reason
//   is kept (unrecorded). A profile chosen by OMP_PROFILE isn't in the argv: that run is read as
//   the default's. A run whose input is a file or a pipe takes its terminal id from elsewhere, so
//   the breadcrumb of its tty isn't its own either.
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

// Run as `sh -c FIND_SCRIPT sh <pid> <agent folder> <terminal folder> <look: 1 or "">`: "@@none"
// when the process is gone, has no tty or has no breadcrumb, else "@@crumb", the folder the breadcrumb's first line
// resolves to, the one the terminal's resolves to (each an empty line when it doesn't resolve),
// and the breadcrumb's lines. ps prints nothing and exits 1 for a process that is gone; anything
// else it does but print and exit 0 is a failure (exit 4), not "no process". A breadcrumb there
// that can't be read, or may be behind a folder that can't be searched, is a failure too (exit 3).
// With look, "@@stdin" when lsof tells that the
// process's standard input is another file than that tty: omp names its breadcrumb by its input's
// terminal. An lsof that isn't there or tells nothing doesn't.
export const FIND_SCRIPT = [
  "pid=$1; dir=$2; here=$3; look=$4",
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
  // A breadcrumb that isn't there may be behind a folder that can't be searched: that is a failure.
  "if [ ! -f \"$c\" ]; then",
  "  up=$c",
  "  while [ ! -e \"$up\" ]; do next=$(dirname \"$up\"); [ \"$next\" = \"$up\" ] && break; up=$next; done",
  "  if [ -d \"$up\" ] && [ ! -x \"$up\" ]; then echo \"cannot search $up\" >&2; exit 3; fi",
  "  echo '@@none'; exit 0",
  "fi",
  "[ -r \"$c\" ] || { echo \"cannot read $c\" >&2; exit 3; }",
  "if [ -n \"$look\" ]; then",
  // f asked for by name: an lsof on Linux prints that field only then.
  "  in=$(lsof -a -d 0 -p \"$pid\" -Ffn 2>/dev/null)",
  "  if printf '%s\\n' \"$in\" | grep -qx f0; then printf '%s\\n' \"$in\" | grep -qxF \"n/dev/${1:-}\" || { echo '@@stdin'; exit 0; }; fi",
  "fi",
  "crumb=$(head -c 65536 \"$c\") || { echo \"cannot read $c\" >&2; exit 3; }",
  "real() { case $1 in /*) (cd -P \"$1\" 2>/dev/null && pwd -P) || :;; esac; }",
  "at=$(printf '%s\\n' \"$crumb\" | sed -n 1p)",
  "printf '@@crumb\\n%s\\n%s\\n%s\\n' \"$(real \"$at\")\" \"$(real \"$here\")\" \"$crumb\"",
  "exit 0",
].join("\n");

// The flags of omp's launch parser that take the next word whatever it is, "--" and flags
// included: STRING_SETTERS in src/cli/flag-tables.ts of @oh-my-pi/pi-coding-agent 18.11.0, less
// --plan, which does too unless an extension registers it as a flag without a value
// (EXTENSION_SHADOWABLE_STRING_FLAGS there), which the argv doesn't tell: unrecordedBy reads
// both ways. Its other flags that take a value (--resume, --session, --restore, -r,
// an extension's) take only a word that isn't a flag either, which can't be one unrecordedBy reads.
const TAKES_ANY_WORD = new Set(["--cwd", "--config", "--add-dir", "--mode", "--fork", "--provider", "--model", "--smol", "--slow",
  "--goal", "--prewalk-into", "--plan-yolo-into", "--max-time", "--service-tier", "--api-key", "--system-prompt",
  "--system-prompt-template", "--append-system-prompt", "--provider-session-id", "--prompt-cache-key", "--session-dir", "--models",
  "--tools", "--thinking", "--export", "--hook", "--extension", "-e", "--trusted-extension", "--plugin-dir", "--skills", "--approval-mode"]);

// unrecordedBy(argv) → why a run with these arguments has no breadcrumb of its own, or null:
// { why: "off" } for --no-session, { why: "profile", profile } for a profile other than the
// default. The words are read as omp's parser reads them (src/cli/args.ts parseArgs and
// src/cli/profile-bootstrap.ts there): "--name=value" is the flag --name with its value, so
// --no-session=<anything> is --no-session; --profile takes the next word or its =value; a flag of
// TAKES_ANY_WORD takes the next word, so it is neither an option nor "--"; and after "--" every
// word is a prompt. A run that keeps none of its own with --plan read either way is told as such:
// the breadcrumb may be an earlier session's.
export function unrecordedBy(argv) {
  return Array.isArray(argv) ? unrecordedAs(argv, false) ?? unrecordedAs(argv, true) : null;
}

// unrecordedAs(argv, plan) → unrecordedBy's, with --plan taking the next word whatever it is (plan)
// or only one that isn't a flag, which changes nothing here.
function unrecordedAs(argv, plan) {
  let off = false;
  let profile = null;
  for (let i = 0; i < argv.length; i++) {
    const word = String(argv[i]);
    if (word === "--") break;
    const eq = word.startsWith("--") ? word.indexOf("=") : -1;
    const flag = eq > 0 ? word.slice(0, eq) : word;
    if (flag === "--no-session") off = true;
    else if (flag === "--profile") {
      if (eq > 0) profile = word.slice(eq + 1);
      else if (i + 1 < argv.length) profile = String(argv[++i]);
    } else if (eq < 0 && (TAKES_ANY_WORD.has(word) || (plan && word === "--plan"))) i++;
  }
  if (off) return { why: "off" };
  const named = profile?.trim();
  return named && named !== "default" ? { why: "profile", profile: named } : null;
}

// findPiSession(port, reader, home, pid, cwd, argv, { known }) → { ok: true, session, unrecorded? }
// or { ok: false, msg } (status.recordFailed), at most one exec. reader: the agent reader table's
// entry (dir); cwd: the terminal's folder; argv: the foreground process's, as Herdr gives it.
// session: { path } of the record the terminal's agent writes, or null when none is written yet or
// none can be told (a breadcrumb of another folder, the process gone, no cwd: nothing runs then). unrecorded: unrecordedBy's,
// when the argv tells that the breadcrumb isn't this run's; nothing runs then; or { why: "stdin" }
// when its standard input isn't the terminal. known: a session of this process was found before, so
// its input, which stays, isn't looked at again.
export async function findPiSession(port, reader, home, pid, cwd, argv, { known = false } = {}) {
  if (reader?.finds !== "tty") return failure(`unknown way ${reader?.finds}`);
  const unrecorded = unrecordedBy(argv);
  if (unrecorded) return { ok: true, session: null, unrecorded };
  if (!cwd) return { ok: true, session: null };
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", FIND_SCRIPT, "sh", String(pid), `${home}/${reader.dir}`, cwd, known ? "" : "1"], { timeout: TIMEOUT });
  } catch (error) {
    return failure(error?.message ?? error);
  }
  if (answer.code !== 0) return failure(answer.stderr || answer.stdout || `exit ${answer.code}`);
  const lines = String(answer.stdout ?? "").split("\n");
  if (lines[0] === "@@none") return { ok: true, session: null };
  if (lines[0] === "@@stdin") return { ok: true, session: null, unrecorded: { why: "stdin" } };
  if (lines[0] !== "@@crumb") return failure(answer.stdout);
  return { ok: true, session: fromCrumb(lines.slice(3), cwd, { at: lines[1], cwd: lines[2] }) };
}

// fromCrumb(lines, cwd, real) → { path } of the session an omp breadcrumb names, or null when it is
// of another folder, its session isn't written yet ("fresh"), or it names none. real: the folders
// the breadcrumb's and the terminal's folder resolve to, "" for one that doesn't: one folder can
// have two paths (omp writes /tmp where the process may be in /private/tmp on macOS).
export function fromCrumb(lines, cwd, real = {}) {
  const [at, file] = lines;
  const same = at === cwd || (Boolean(real.at) && real.at === real.cwd);
  if (!at || !file || !same || lines.slice(2).includes("fresh")) return null;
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
//   toldEffort      the bytes read set the level: a level change, or a response that names one
//   toldContext     the bytes read set the context: a response that tells one, a compaction or a
//                   reset
//   looked          lookBackPi looked before the bytes read (set by it alone)
//   tree, leaf      Pi's alone: every entry read, id → { parent, reset, context, model }, and the
//                   last one's id, which is the active branch's end (takeBranch)
export function takePiRecord(record, chunk, kind = "omp") {
  if (!chunk) return record;
  const goesOn = continues(record, chunk);
  if (goesOn && !chunk.text) return record;
  const next = goesOn ? { ...record }
    : { inode: chunk.inode, offset: chunk.from, start: chunk.from, whole: chunk.from === 0, since: null, tokens: 0, model: null, effort: null, context: null, contextModel: null, at: null, toldEffort: false, toldContext: false };
  if (kind === "pi") {
    next.tree = new Map(goesOn ? record.tree ?? [] : []);
    next.leaf = goesOn ? record.leaf ?? null : null;
  }
  const lines = chunk.text.split("\n");
  const cut = lines.pop();
  // A read that jumped into the middle of the file starts inside a line unless the byte before it
  // ends one (readPiRecord).
  if (!goesOn && chunk.from > 0 && chunk.lineStart !== true) lines.shift();
  for (const line of lines) takeLine(next, line, kind);
  if (kind === "pi") takeBranch(next);
  next.offset = chunk.size - utf8Length(cut);
  return next;
}

// takeBranch(record) → Pi's context from the active branch: Pi takes it from the last response on
// the path from the leaf, the last entry written, up its parents (buildSessionPath in Pi's
// core/session-manager.js), so a response of a branch left by /tree isn't it. A compaction or a
// context edit on that path leaves it unknown; a path with no response, none. A path that leaves
// the bytes read (a read that started past the record's start) keeps what the lines in file order
// told, which lookBackPi may fill; so does a read past the record's start that holds no whole
// entry (one longer than the read): its leaf is unknown, not a path without a response. Pi's /tree
// without a summary moves the leaf without writing an entry: the branch shows from the next entry
// written.
function takeBranch(record) {
  if (record.leaf === null && !record.whole) return;
  const seen = new Set();
  for (let id = record.leaf; id !== null && !seen.has(id);) {
    seen.add(id);
    const entry = record.tree.get(id);
    if (!entry) return;
    if (entry.reset || entry.context !== null) {
      record.context = entry.reset ? null : entry.context;
      record.contextModel = entry.reset ? null : entry.model;
      record.toldContext = true;
      return;
    }
    id = entry.parent;
  }
  record.context = null;
  record.contextModel = null;
  record.toldContext = true;
}

// grow(record, one) → Pi's tree with an entry read: its parent, whether it leaves the context
// unknown, and the context and model of a response that tells one.
function grow(record, one) {
  if (typeof one.id !== "string" || one.type === "session") return;
  const message = one.type === "message" && one.message && typeof one.message === "object" && one.message.role === "assistant" ? one.message : null;
  record.tree.set(one.id, { parent: typeof one.parentId === "string" ? one.parentId : null, reset: one.type === "compaction" || one.type === "context_edit",
    context: message ? contextOf(message, "pi") : null, model: message && typeof message.model === "string" ? message.model : null });
  record.leaf = one.id;
}

const MARKS = ['"role":"assistant"', '"thinking_level_change"', '"compaction"', '"usage"', '"branch_summary"', '"model_usage"', '"reset_boundary"', '"context_edit"'];

// resets(kind, type) → whether an entry of this type leaves the context unknown until the next
// response, besides a compaction: omp's /clear (reset_boundary), and Pi's context edits, after
// which Pi estimates the context instead of taking the last response's (estimateProjectedContextTokens
// in Pi's core/compaction/compaction.js).
const resets = (kind, type) => type === "reset_boundary" || (kind === "pi" && type === "context_edit");

function takeLine(record, line, kind) {
  // Pi's branch needs every entry's parent, so each of its lines is parsed.
  if (kind !== "pi" && !MARKS.some((mark) => line.includes(mark))) return;
  const one = parsed(line);
  if (!one || typeof one !== "object") return;
  if (kind === "pi") grow(record, one);
  const at = Date.parse(one.timestamp);
  if (one.type === "thinking_level_change") {
    // omp writes null when the model or the choice has no level of its own.
    if (typeof one.thinkingLevel === "string" || one.thinkingLevel === null) {
      record.effort = one.thinkingLevel;
      record.toldEffort = true;
    }
    return;
  }
  if (resets(kind, one.type)) return forget(record);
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
  takeModel(record, message, at);
  takeEffort(record, message);
  takeContext(record, message, kind);
}

const forget = (record) => { record.context = null; record.contextModel = null; record.toldContext = true; };

// What a response tells, each on its own: the model and the time; the level when it names one;
// the context when it tells one (a failed or aborted response tells none). Each returns whether
// it took something.
function takeModel(record, message, at) {
  if (typeof message.model !== "string") return false;
  record.model = { model: message.model, provider: typeof message.provider === "string" ? message.provider : null };
  if (Number.isFinite(at)) record.at = at;
  return true;
}

function takeEffort(record, message) {
  if (typeof message.thinkingLevel !== "string") return false;
  record.effort = message.thinkingLevel;
  record.toldEffort = true;
  return true;
}

function takeContext(record, message, kind) {
  const used = contextOf(message, kind);
  if (used === null) return false;
  record.context = used;
  record.contextModel = typeof message.model === "string" ? message.model : null;
  record.toldContext = true;
  return true;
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

// How many of the last candidate lines before the bytes read lookBackPi takes beside the last one of
// each kind (LOOK_SCRIPT), and the longest one (bytes): a longer one is left out, which leaves what
// it could tell unknown. With the three others under Herdr's 8 MiB for an exec's output (docs/herdr-mod-platform.md).
export const LOOK_LINES = 4;
export const LOOK_LINE = 1024 * 1024;

// The lines lookBackPi reads: a response, a level change, a compaction or a reset.
const LOOK_MARKS = '"role":"assistant"|"type":"thinking_level_change"|"type":"compaction"|"type":"reset_boundary"|"type":"context_edit"';

// Run as `sh -c LOOK_SCRIPT sh <path> <inode> <start> <back>`: "@@moved" when the file is another than
// inode, else "@@look" and the last LOOK_LINES lines of LOOK_MARKS that start in the `back` bytes
// before `start` ("@@long" in place of one longer than LOOK_LINE), oldest first; before them the last
// response, the last line that sets the level and the last that tells or forgets the context, each
// when it is older than those. A failed or aborted response tells no context; one that names more
// than one stopReason (a tool call's own words) is taken as telling one, which leaves it unknown
// rather than an older one. The line that
// `start` falls inside is read to its end, so a response the bytes read begin inside is taken whole.
// The first line can be cut by where the bytes start. A read that fails (tail or awk) is a failure
// (exit 4), told apart from a read that finds no line.
const LOOK_SCRIPT = [
  "f=$1; known=$2; start=$3; back=$4",
  "LC_ALL=C; export LC_ALL",
  "[ -r \"$f\" ] || { echo \"cannot read $f\" >&2; exit 3; }",
  "set -f; set -- $(ls -iL \"$f\"); set +f",
  "[ \"$1\" = \"$known\" ] || { echo '@@moved'; exit 0; }",
  "from=$((start > back ? start - back : 0))",
  "echo '@@look'",
  "exec 3>&1",
  // awk stops at the first line that starts at or past start, which ends tail by SIGPIPE: that
  // isn't a failure, so tail's status isn't read, only what it writes to stderr.
  `err=$( { tail -c +$((from + 1)) "$f" | awk -v upto=$((start - from)) -v max=${LOOK_LINE} -v keep=${LOOK_LINES} '`
    + `used >= upto { exit } { used += length($0) + 1 } /${LOOK_MARKS}/ { text = length($0) > max ? "@@long" : $0; line[n % keep] = text; at[n % keep] = NR; n++; `
    + `said = /"role":"assistant"/; if (said) { own[0] = text; row[0] = NR } `
    + `if (/"type":"thinking_level_change"/ || (said && /"thinkingLevel":"/)) { own[1] = text; row[1] = NR } `
    + `if (!said || !/"stopReason":"(error|aborted)"/ || split($0, parts, /"stopReason":/) != 2) { if (said || !/"type":"thinking_level_change"/) { own[2] = text; row[2] = NR } } } `
    + `END { first = n > keep ? at[n % keep] : 0; for (last = 0; ; last = row[j]) { j = -1; for (k = 0; k < 3; k++) if (row[k] > last && row[k] < first && (j < 0 || row[k] < row[j])) j = k; if (j < 0) break; print own[j] } `
    + `for (i = n > keep ? n - keep : 0; i < n; i++) print line[i % keep] }' >&3; } 2>&1 ); r=$?`,
  "[ $r -eq 0 ] && [ -z \"$err\" ] || { echo \"$err (exit $r)\" >&2; exit 4; }",
  "exit 0",
].join("\n");

// lookBackPi(port, path, record, { back }) → { ok: true, record } or { ok: false, msg, record }
// (status.recordFailed). record: takePiRecord's after a first read that didn't start at the
// record's start and left the model, the level or the context untold (one tool result can be
// longer than the read). Each untold one is looked for on its own in the `back` bytes before that
// read, newest line first: the model and time of the last response; the level of the last level
// change or response that names one; the context of the last response that tells one, or unknown
// when a compaction or reset is newer. What the bytes read told stays: they are newer. A line that
// can't be read (cut, or longer than LOOK_LINE) leaves what is still looked for unknown, so an
// older response isn't taken for the newest. No more tokens are counted, and looked is set so
// later reads don't look again; a failed look doesn't set it. Any other record comes back as it
// is. One exec.
export async function lookBackPi(port, path, record, { back = LOOK_BACK, kind = "omp" } = {}) {
  if (!record || record.whole || record.looked || (record.model && record.toldEffort && record.toldContext)) return { ok: true, record };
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
  const wants = { model: !record.model, effort: !record.toldEffort, context: !record.toldContext };
  for (const line of out.split("\n").slice(1).filter(Boolean).reverse()) {
    if (!wants.model && !wants.effort && !wants.context) break;
    const one = line === "@@long" ? null : parsed(line);
    if (!one) break;
    if (one.type === "thinking_level_change") {
      if (wants.effort && (typeof one.thinkingLevel === "string" || one.thinkingLevel === null)) {
        next.effort = one.thinkingLevel;
        wants.effort = false;
      }
      continue;
    }
    if (one.type === "compaction" || resets(kind, one.type)) {
      if (wants.context) {
        next.context = null;
        next.contextModel = null;
        wants.context = false;
      }
      continue;
    }
    const message = one.type === "message" ? one.message : null;
    if (!message || typeof message !== "object" || message.role !== "assistant") continue;
    if (wants.model && takeModel(next, message, Date.parse(one.timestamp))) wants.model = false;
    if (wants.effort && takeEffort(next, message)) wants.effort = false;
    if (wants.context && takeContext(next, message, kind)) wants.context = false;
  }
  return { ok: true, record: next };
}

// contextOf(message, kind) → the context an assistant message tells, as the agent of kind (the
// table's key) counts it for its context meter, or null for one that tells none (aborted, failed,
// no usage). Pi's is piContext's; omp's what the request sent, its
// snapshot's promptTokens, else usage.contextTokens, else input and cache read and write, else the
// whole usage without orchestration tokens; less the tokens its history rewrites removed
// (correctedPromptTokens in omp's session stats). pi-summary.js holds a copy for the node helper;
// pi-summary.test.mjs compares the two.
export function contextOf(message, kind = "omp") {
  const usage = message?.usage;
  if (!usage || typeof usage !== "object" || message.stopReason === "aborted" || message.stopReason === "error") return null;
  if (kind === "pi") return piContext(usage);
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

// piContext(usage) → Pi's context for a response that tells one: its totalTokens, else input,
// output, cache read and cache write (calculateContextTokens in Pi's core/compaction/compaction.js),
// or null for 0 (getAssistantUsage there skips it).
function piContext(usage) {
  const used = num(usage.totalTokens) || num(usage.input) + num(usage.output) + num(usage.cacheRead) + num(usage.cacheWrite);
  return used > 0 ? used : null;
}

function parsed(text) {
  if (typeof text !== "string" || !text) return null;
  try { return JSON.parse(text); } catch { return null; }
}
