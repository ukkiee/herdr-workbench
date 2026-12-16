// A Claude Code session's record and what the Agent Section shows from it. The session is found
// from its terminal: the foreground process's pid, from Herdr's terminals(), names a
// file <account folder>/sessions/<pid>.json with the session id and folder, and those name the
// record, <account folder>/projects/<folder with every character but letters and digits a
// dash>/<session id>.jsonl. Pure but for the exec and file reads the port hands in: tested by
// claude-session.test.mjs against real files.
//
// Gotchas:
// - A record grows to hundreds of MB and Herdr's readTextFile refuses over 1 MiB, so the record
//   is read with tail in sh: its last RECORD_MAX bytes at first, then only what was added since.
//   Counts of a record first read past its start say from when they count (since). When those
//   bytes hold no response (a tool result can be larger than RECORD_MAX), the response before
//   them is looked for once (lookBack), so the model and context don't go blank while a turn runs.
// - One response is written as one line per content block, each with the same message id,
//   request id and usage: they count once. "<synthetic>" lines carry no request, and sidechain
//   lines are a sub-agent's: neither counts.
// - The cache lives from its request's start (the api-request line the response's requestRef
//   names), not from when the answer was written.

import { costOf, tokensOf } from "../domain/claude-models.js";

// The tail read at first, and the most read at once: what is added past it between two reads
// is skipped, and the counts then start again from what was read.
export const RECORD_MAX = 512 * 1024;
// How far before a read's bytes the last response is looked for when they hold none: one tool
// result can be megabytes, and Claude Code has been seen to write about 8 MB between two responses.
export const LOOK_BACK = 16 * 1024 * 1024;
const TIMEOUT = 10000;
// Responses whose ids are kept to tell a repeated line, and requests kept for their start.
const SEEN_MAX = 64;
const REQUESTS_MAX = 16;
const TTL_NAMES = new Set(["5m", "1h"]);

const firstLine = (text) => String(text ?? "").split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) ?? "";
const failure = (key, detail) => ({ ok: false, msg: { key, args: { detail: firstLine(detail) } } });

// pidOf(terminals, address) → the foreground process's pid as Herdr's terminals() gives it for
// the terminal at address (an agent's AgentInfo.address), or null when it gives none.
export function pidOf(terminals, address) {
  const pid = (terminals ?? []).find((one) => one?.address === address)?.foreground?.pid;
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

// projectFolder(cwd) → the name of the folder under projects/ that holds a session's records.
export const projectFolder = (cwd) => String(cwd).replace(/[^A-Za-z0-9]/g, "-");

// findSession(port, accounts, pid) → { ok: true, session } or { ok: false, msg } (status.recordFailed).
//   accounts: agent-accounts.js's; only Claude ones with sessions/ are looked in
//   session: { account, sessionId, cwd, version, path } for the account folder whose
//            sessions/<pid>.json names this pid, or null when none does
export async function findSession(port, accounts, pid) {
  let best = null;
  for (const account of accounts ?? []) {
    if (account.kind !== "claude" || !account.sessions) continue;
    const at = `${account.path}/sessions/${pid}.json`;
    let text;
    try {
      text = await port.readFile(at);
    } catch (error) {
      return failure("status.recordFailed", error?.message ?? error);
    }
    const told = parsed(text);
    if (told?.pid !== pid || typeof told.sessionId !== "string" || typeof told.cwd !== "string") continue;
    if (best && (told.updatedAt ?? told.startedAt ?? 0) <= best.when) continue;
    best = { when: told.updatedAt ?? told.startedAt ?? 0, session: {
      account: account.path, sessionId: told.sessionId, cwd: told.cwd, version: typeof told.version === "string" ? told.version : null,
      path: `${account.path}/projects/${projectFolder(told.cwd)}/${told.sessionId}.jsonl`,
    } };
  }
  return { ok: true, session: best?.session ?? null };
}

function parsed(text) {
  if (typeof text !== "string") return null;
  try { return JSON.parse(text); } catch { return null; }
}

// Run as `sh -c RECORD_SCRIPT sh <path> <inode known or -> <offset> <max>`: "@@missing", or a
// line "@@record <inode> <size> <from>" and then the record's bytes from <from> to <size>.
// <from> is the offset, or 0 for another file or one cut short, moved up to the last <max>.
const RECORD_SCRIPT = [
  "set -f",
  "f=$1; known=$2; off=$3; max=$4",
  "[ -e \"$f\" ] || { echo \"@@missing\"; exit 0; }",
  "[ -r \"$f\" ] || { echo \"cannot read $f\" >&2; exit 3; }",
  "set -- $(ls -i \"$f\"); id=$1",
  "set -- $(wc -c < \"$f\"); size=$1",
  "from=$off",
  "if [ \"$id\" != \"$known\" ] || [ \"$size\" -lt \"$off\" ]; then from=0; fi",
  "if [ $((size - from)) -gt \"$max\" ]; then from=$((size - max)); fi",
  "printf '@@record %s %s %s\\n' \"$id\" \"$size\" \"$from\"",
  "if [ \"$size\" -gt \"$from\" ]; then tail -c +$((from + 1)) \"$f\" | head -c $((size - from)); fi",
  "exit 0",
].join("\n");

// What the sh keeps of a record's lines as a candidate main-thread response: takeLine's rule, as
// near as a byte match can say it. It can't tell a response from a line that holds one inside it
// (a sub-agent's progress) or from the end of one cut by where the bytes start, so the sh only
// says where candidates are, newest first, and hands their lines over a batch at a time for
// answerOf to try with JSON.parse.
// How many candidates one exec hands over, and how many bytes: the first one goes whatever its
// size up to ANSWER_LINE, the others while the batch stays within ANSWER_BYTES.
export const ANSWER_BATCH = 16;
export const ANSWER_BYTES = 1024 * 1024;
// The longest candidate handed over (bytes). Claude Code writes one line per content block, and a
// block can be hundreds of KB (a file written whole). A longer one is never read, so whatever is
// older than it can't be told to be the last response.
export const ANSWER_LINE = 1024 * 1024;
// The most execs one look makes for its batches. Candidates still unread past them, like one
// longer than ANSWER_LINE, leave the last response unknown: never the one before shown as it.
export const ANSWER_EXECS = 3;
// awk over the window (base: its first byte's offset in the file): for the candidates beginning
// before upto, newest first, at most n + 1 lines "<offset> <length> <request offset> <request
// length>" (the request line the candidate's requestRef names, "- -" when the window has none).
const CANDIDATES_AWK = "{ if (index($0, \"\\\"type\\\":\\\"assistant\\\"\") && index($0, \"\\\"usage\\\"\") && !index($0, \"\\\"isSidechain\\\":true\") && !index($0, \"\\\"model\\\":\\\"<synthetic>\\\"\")) { if (base + off < upto) { c++; o[c] = base + off; l[c] = length($0); r[c] = \"- -\"; if (match($0, /\"requestRef\":\"[^\"]*\"/)) { id = substr($0, RSTART + 14, RLENGTH - 15); if (id in qo) r[c] = qo[id] \" \" ql[id] } } } else if (index($0, \"\\\"type\\\":\\\"api-request\\\"\") && match($0, /\"id\":\"[^\"]*\"/)) { id = substr($0, RSTART + 6, RLENGTH - 7); qo[id] = base + off; ql[id] = length($0) } off += length($0) + 1 } END { for (i = c; i > 0 && i >= c - n; i--) print o[i], l[i], r[i] }";
// sh over $f, the window $start to $end and $upto: win prints the window, pick sets $cands, batch
// prints "@@cand <offset> <length>", the request line (empty without one) and the candidate for
// each one it hands over, then "@@next <offset> <length>" for the newest one it didn't.
export const ANSWER_SH = [
  "win() { tail -c +$((start + 1)) \"$f\" | head -c $((end - start)); }",
  `pick() { cands=$(win | awk -v base="$start" -v upto="$upto" -v n=${ANSWER_BATCH} '${CANDIDATES_AWK}'); }`,
  "batch() {",
  "  [ -n \"$cands\" ] || return 0",
  "  count=0; total=0",
  "  printf '%s\\n' \"$cands\" | while read -r o l qo ql; do",
  `    if [ "$count" -ge ${ANSWER_BATCH} ] || [ "$l" -gt ${ANSWER_LINE} ] || { [ "$count" -gt 0 ] && [ $((total + l)) -gt ${ANSWER_BYTES} ]; }; then echo "@@next $o $l"; break; fi`,
  "    count=$((count + 1)); total=$((total + l))",
  "    echo \"@@cand $o $l\"",
  `    if [ "$qo" != - ] && [ "$ql" -le ${ANSWER_LINE} ]; then tail -c +$((qo + 1)) "$f" | head -c "$ql"; fi`,
  "    echo",
  "    tail -c +$((o + 1)) \"$f\" | head -c \"$l\"",
  "    echo",
  "  done",
  "}",
];

// Run as `sh -c BATCH_SCRIPT sh <path> <inode> <start> <end> <upto>`: "@@moved" when the file is
// another than inode, else "@@batch" and what ANSWER_SH's batch prints of the bytes from <start> to
// <end> for the candidates beginning before <upto>. Here and on another machine (claude-remote.js).
export const BATCH_SCRIPT = [
  "f=$1; known=$2; start=$3; end=$4; upto=$5",
  "set -f; LC_ALL=C; export LC_ALL",
  "[ -r \"$f\" ] || { echo \"cannot read $f\" >&2; exit 3; }",
  "set -- $(ls -i \"$f\")",
  "[ \"$1\" = \"$known\" ] || { echo \"@@moved\"; exit 0; }",
  "echo \"@@batch\"",
  ...ANSWER_SH,
  "pick; batch",
  "exit 0",
].join("\n");

// readRecord(port, path, record, { max }) → { ok: true, chunk } or { ok: false, msg }
// (status.recordFailed). chunk: { inode, size, from, text }, the bytes after what record read,
// or null when there is no record file yet. record: takeRecord's, or null. One exec.
export async function readRecord(port, path, record, { max = RECORD_MAX } = {}) {
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", RECORD_SCRIPT, "sh", path, record?.inode ?? "-", String(record?.offset ?? 0), String(max)], { timeout: TIMEOUT });
  } catch (error) {
    return failure("status.recordFailed", error?.message ?? error);
  }
  if (answer.code !== 0) return failure("status.recordFailed", answer.stderr || answer.stdout || `exit ${answer.code}`);
  const out = String(answer.stdout ?? "");
  if (out.startsWith("@@missing")) return { ok: true, chunk: null };
  const end = out.indexOf("\n");
  const head = /^@@record (\S+) (\d+) (\d+)$/.exec(end < 0 ? out : out.slice(0, end));
  if (!head) return failure("status.recordFailed", out);
  return { ok: true, chunk: { inode: head[1], size: Number(head[2]), from: Number(head[3]), text: end < 0 ? "" : out.slice(end + 1) } };
}

// takeRecord(record, chunk) → what the Agent Section keeps of a record, with chunk read into it
// (the same record when the chunk adds nothing):
//   inode, offset   the file and how far its whole lines are read
//   tokens          the tokens of the responses counted
//   cost            their dollars at list prices, or null when one has no price
//   since           when the first response counted was written, when the count doesn't start
//                   at the record's start; else null (with whole false: nothing counted yet)
//   last            the last response: { model, requested, effort, version, at, context,
//                   cacheFrom, ttl }, or null before one. context: the tokens it sent;
//                   cacheFrom: its request's start; ttl: "5m" | "1h"
//   whole           whether the count starts at the record's start
//   start           where the first read of this file started: lookBack looks before it
//   seen, requests  the last responses counted and the last requests' starts, to read on with
//   looked          lookBack looked before the bytes read (set by it alone)
//   fallback        the response of the read before, kept by a lookBack that failed for the next
//                   one to fall back on (set by it alone), else null or missing
export function takeRecord(record, chunk) {
  if (!chunk) return record;
  const goesOn = Boolean(record) && record.inode === chunk.inode && record.offset === chunk.from;
  if (goesOn && !chunk.text) return record;
  const next = goesOn
    ? { ...record, seen: [...record.seen], requests: [...record.requests] }
    : { inode: chunk.inode, offset: chunk.from, start: chunk.from, tokens: 0, cost: 0, since: null, whole: chunk.from === 0, last: null, seen: [], requests: [] };
  const lines = chunk.text.split("\n");
  const cut = lines.pop();
  // A read that jumped into the middle of the file starts inside a line.
  if (!goesOn && chunk.from > 0) lines.shift();
  for (const line of lines) takeLine(next, line);
  next.offset = chunk.size - utf8Length(cut);
  return next;
}

function takeLine(record, line) {
  if (line.includes('"type":"api-request"')) {
    const one = parsed(line);
    if (one?.type !== "api-request" || typeof one.id !== "string") return;
    const ttl = one.cacheControl?.[0]?.value?.ttl;
    record.requests.push({ id: one.id, at: Date.parse(one.timestamp), ttl: TTL_NAMES.has(ttl) ? ttl : null });
    if (record.requests.length > REQUESTS_MAX) record.requests.shift();
    return;
  }
  if (!line.includes('"type":"assistant"')) return;
  const one = parsed(line);
  if (!isAnswer(one)) return;
  const message = one.message;
  const key = `${message.id}|${one.requestId}`;
  if (record.seen.includes(key)) return;
  record.seen.push(key);
  if (record.seen.length > SEEN_MAX) record.seen.shift();
  const at = Date.parse(one.timestamp);
  const tokens = tokensOf(message.usage);
  record.tokens += tokens.input + tokens.write5m + tokens.write1h + tokens.read + tokens.output;
  const cost = costOf(message.model, message.usage);
  record.cost = record.cost === null || cost === null ? null : record.cost + cost;
  if (!record.whole && record.since === null) record.since = at;
  const asked = record.requests.find((request) => request.id === one.requestRef);
  record.last = {
    model: message.model, requested: typeof one.requestedModel === "string" ? one.requestedModel : null,
    effort: typeof one.effort === "string" ? one.effort : null, version: typeof one.version === "string" ? one.version : null,
    at, context: tokens.input + tokens.write5m + tokens.write1h + tokens.read,
    cacheFrom: asked && Number.isFinite(asked.at) ? asked.at : at, ttl: asked?.ttl ?? ttlOf(one, tokens),
  };
}

// A main thread's response: an assistant record with usage, not a sub-agent's (sidechain), not a
// "<synthetic>" one.
const isAnswer = (one) => one?.type === "assistant" && !one.isSidechain && Boolean(one.message?.usage) && one.message.model !== "<synthetic>";

// answerOf(lines) → what one batch (ANSWER_SH's, the lines after its header) says, newest first:
//   { lines }        the newest candidate JSON.parse takes for a response, after its request line
//                    when one came: for takeLine
//   { next }         none of those handed over is one, and the newest left is { offset, length }
//   { done: true }   none of them is one, and no candidate is left
export function answerOf(lines) {
  let next = null;
  for (let i = 0; i < lines.length; i++) {
    if (/^@@cand \d+ \d+$/.test(lines[i])) {
      const request = lines[i + 1] ?? "", line = lines[i + 2] ?? "";
      i += 2;
      if (line.includes('"type":"assistant"') && isAnswer(parsed(line))) return { lines: request ? [request, line] : [line] };
      continue;
    }
    const more = /^@@next (\d+) (\d+)$/.exec(lines[i]);
    if (more) next = { offset: Number(more[1]), length: Number(more[2]) };
  }
  return next ? { next } : { done: true };
}

// nextBatch(said, execs) → where the next batch starts (its upto), or null when the look ends:
// said is answerOf's, execs how many the look made.
export const nextBatch = (said, execs) => (said.next && said.next.length <= ANSWER_LINE && execs < ANSWER_EXECS ? said.next.offset + 1 : null);

// The cache's lifetime when the request line isn't read: what the response asked for, else
// which kind of write it made, else Claude Code's default of five minutes.
function ttlOf(one, tokens) {
  if (TTL_NAMES.has(one.promptCacheRequested)) return one.promptCacheRequested;
  return tokens.write1h > 0 ? "1h" : "5m";
}

// lookBack(port, path, record, before, { back }) → { ok: true, record } or { ok: false, msg, record }
// (status.recordFailed). record: takeRecord's after a read that didn't start at the record's
// start and found no response; it comes back with the last response of the `back` bytes before
// where its first read started (a response cut by that start included), its counts starting at
// that response (none was written between it and the bytes read), and looked set so the next
// reads don't look again. Any other record comes back as it is.
// When no response is there, the last response of before (the record of the read before) stays if
// the file still holds it: the same file, not cut short below where before ended. It stays with no
// counts. When the look can't tell (a candidate longer than ANSWER_LINE, or more than ANSWER_EXECS
// batches), none stays: the response before may not be the last one. A look that fails comes back
// with it as fallback, and looked unset. Up to ANSWER_EXECS execs.
export async function lookBack(port, path, record, before, { back = LOOK_BACK } = {}) {
  if (!record || record.last || record.whole || record.looked) return { ok: true, record };
  const kept = before?.inode === record.inode && record.offset >= before.offset ? before.last ?? before.fallback ?? null : null;
  const failed = (detail) => ({ ...failure("status.recordFailed", detail), record: { ...record, fallback: kept } });
  const start = Math.max(0, record.start - back);
  let upto = record.offset;
  for (let execs = 1; ; execs++) {
    let answer;
    try {
      answer = await port.exec("/bin/sh", ["-c", BATCH_SCRIPT, "sh", path, record.inode, String(start), String(record.offset), String(upto)], { timeout: TIMEOUT });
    } catch (error) {
      return failed(error?.message ?? error);
    }
    if (answer.code !== 0) return failed(answer.stderr || answer.stdout || `exit ${answer.code}`);
    const out = String(answer.stdout ?? "");
    if (out.startsWith("@@moved")) return { ok: true, record: { ...record, looked: true, fallback: null } };
    if (!out.startsWith("@@batch")) return failed(out);
    const said = answerOf(out.split("\n").slice(1));
    if (said.lines) {
      const next = { ...record, seen: [], requests: [], looked: true, fallback: null };
      for (const line of said.lines) takeLine(next, line);
      next.requests = [...next.requests, ...record.requests].slice(-REQUESTS_MAX);
      return { ok: true, record: next };
    }
    if (said.done) return { ok: true, record: { ...record, looked: true, fallback: null, last: kept } };
    const more = nextBatch(said, execs);
    if (more === null) return { ok: true, record: { ...record, looked: true, fallback: null, last: null } };
    upto = more;
  }
}

// utf8Length(text) → the bytes a text takes in UTF-8: what a record's offset counts in.
export function utf8Length(text) {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) { bytes += 4; i++; }
    else bytes += 3;
  }
  return bytes;
}
