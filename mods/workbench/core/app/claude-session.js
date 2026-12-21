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

import { costOf, tokenCount, tokensOf } from "../domain/claude-models.js";

// The tail read at first, and the most read at once: what is added past it between two reads
// is skipped, and the counts then start again from what was read.
export const RECORD_MAX = 512 * 1024;
// How far before a read's bytes the last response is looked for when they hold none: one tool
// result can be megabytes, and Claude Code has been seen to write about 8 MB between two responses.
export const LOOK_BACK = 16 * 1024 * 1024;
const TIMEOUT = 10000;
// Responses whose ids are kept to tell a repeated line, and requests kept for their start.
const SEEN_MAX = 64;
export const REQUESTS_MAX = 16;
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

// What the sh keeps of a record's lines as a candidate main-thread response: a line with both
// "type":"assistant" and "usage" in it, and neither "isSidechain":true nor "model":"<synthetic>".
// Records hold long runs of synthetic lines (over a hundred in a row), which would push the response
// out of the newest few. The cost: a main-thread response whose tool input holds either text is no
// candidate, and the response before it is taken. Bytes still can't tell a response from a line
// that holds one inside it (a sub-agent's progress) or the end of one cut by where the bytes start,
// so JSON.parse and isAnswer decide (answerOf).
// How many of the newest candidates one look hands over: the newest main-thread response among
// them is the last response. With none among them, or a newer candidate that can't be read, the
// last response is unknown, and never the one before shown as it.
export const ANSWER_LINES = 4;
// The longest candidate handed over (bytes). Claude Code writes one line per content block, and a
// block can be hundreds of KB (a file written whole). A longer one leaves the last response unknown.
export const ANSWER_LINE = 1024 * 1024;
// The longest request line handed over beside its response. A longer one is left out: the
// response's cache then counts from its own time, as with no request line read (takeLine).
export const REQUEST_LINE = 64 * 1024;
// The most one exec prints of candidates and request lines together, half of Herdr's 8 MiB for an
// exec's output (docs/herdr-mod-platform.md). A candidate past it leaves the last response unknown.
export const ANSWER_BYTES = 4 * 1024 * 1024;
// awk over the window (base: its first byte's offset in the file): the newest n candidates, newest
// first, as lines "<offset> <length> <request offset> <request length>" (the request line the
// candidate's requestRef names, "- -" when the window has none before it), then "more" when there
// are older ones, then "@@read <bytes>" with how many bytes it went through. A request line is one
// whose "type":"api-request" is a key of the line's own object (top: depth counted outside
// strings), so one held inside another line (a sub-agent's progress, a tool input) neither names
// a request nor counts; its "id", and a candidate's "requestRef" when the line holds more than one,
// are read the same way. A request past the last m before the candidate is not its request line,
// as takeLine keeps only the last REQUESTS_MAX. answerOf still checks the parsed type and id. With
// cut 1 the window
// starts inside a line: that line is no request line, and as a candidate its length is "cut", as
// its bytes before the window are not in it (and may end in part of a character).
const CANDIDATES_AWK = String.raw`function top(s, key, i, e, c, d, q, k) { k = length(key); e = length(s); d = 0; q = 0; for (i = 1; i <= e; i++) { c = substr(s, i, 1); if (q) { if (c == "\\") i++; else if (c == "\"") q = 0 } else if (c == "\"") { if (d == 1 && substr(s, i, k) == key) return i; q = 1 } else if (c == "{" || c == "[") d++; else if (c == "}" || c == "]") d-- } return 0 }
function str(s, p, k, v) { v = substr(s, p + k); return substr(v, 1, index(v, "\"") - 1) }
{ if (index($0, "\"type\":\"assistant\"") && index($0, "\"usage\"")) { if (!index($0, "\"isSidechain\":true") && !index($0, "\"model\":\"<synthetic>\"")) { c++; o[c] = base + off; l[c] = cut == 1 && NR == 1 ? "cut" : length($0); r[c] = "- -"; p = index($0, "\"requestRef\":\""); if (p && index(substr($0, p + 14), "\"requestRef\":\"")) p = top($0, "\"requestRef\":\""); if (p) { id = str($0, p, 14); if (id in qo && rq - qn[id] < m) r[c] = qo[id] " " ql[id] } } } if (!(cut == 1 && NR == 1) && index($0, "\"type\":\"api-request\"") && top($0, "\"type\":\"api-request\"")) { p = top($0, "\"id\":\""); if (p) { id = str($0, p, 6); rq++; qo[id] = base + off; ql[id] = length($0); qn[id] = rq } } off += length($0) + 1 } END { for (i = c; i > 0 && i > c - n; i--) print o[i], l[i], r[i]; if (c > n) print "more"; print "@@read", off + 0 }`;
// sh over $f and the window $start to $end. pick sets $cands, and exits 3 when the scan failed (no
// awk, or fewer bytes went through it than the window holds): a look that failed is not one that
// found nothing; cut is 1 when $start is inside a line (the byte before it is no line break). batch
// prints, newest first, "@@cand <offset> <length>", the request line (empty when left out) and the
// candidate, for each candidate within ANSWER_LINE and the exec's ANSWER_BYTES ($spent: bytes the
// script printed before); then "@@more", "@@long" or "@@over" when it stopped short of the older
// candidates, and "@@cut" in place of a candidate the window's start cut, the oldest. A line taken
// out with other bytes than awk counted (wc -c, as the bytes may end inside a character) stops it
// with "@@short": the tail failed, or the file was cut short since the candidates were picked. Here
// and on another machine (claude-remote.js).
export const ANSWER_SH = [
  "win() { tail -c +$((start + 1)) \"$f\" | head -c $((end - start)); }",
  `pick() {`,
  "  cut=0; if [ \"$start\" -gt 0 ] && [ -n \"$(tail -c +$start \"$f\" | head -c 1)\" ]; then cut=1; fi",
  `  cands=$(win | awk -v base="$start" -v cut="$cut" -v n=${ANSWER_LINES} -v m=${REQUESTS_MAX} '${CANDIDATES_AWK}') || { echo "cannot look through $f" >&2; exit 3; }`,
  "  case $cands in *\"@@read $((end - start))\"|*\"@@read $((end - start + 1))\") ;; *) echo \"cannot read $f whole\" >&2; exit 3;; esac",
  "}",
  "batch() {",
  "  total=${spent:-0}",
  "  printf '%s\\n' \"$cands\" | while read -r o l qo ql; do",
  "    case $o in @@read) break;; more) echo \"@@more\"; break;; esac",
  "    case $l in cut) echo \"@@cut\"; break;; esac",
  `    if [ "$l" -gt ${ANSWER_LINE} ]; then echo "@@long"; break; fi`,
  `    q=0; if [ "$qo" != - ] && [ "$ql" -le ${REQUEST_LINE} ]; then q=$ql; fi`,
  `    if [ $((total + l + q)) -gt ${ANSWER_BYTES} ]; then echo "@@over"; break; fi`,
  "    total=$((total + l + q))",
  "    r=; if [ \"$q\" -gt 0 ]; then r=$(tail -c +$((qo + 1)) \"$f\" | head -c \"$q\"; echo .); r=${r%.}; fi",
  "    a=$(tail -c +$((o + 1)) \"$f\" | head -c \"$l\"; echo .); a=${a%.}",
  "    if [ $(($(printf %s \"$r\" | wc -c) + 0)) -ne \"$q\" ] || [ $(($(printf %s \"$a\" | wc -c) + 0)) -ne \"$l\" ]; then echo \"@@short\"; break; fi",
  "    echo \"@@cand $o $l\"",
  "    printf '%s\\n%s\\n' \"$r\" \"$a\"",
  "  done",
  "}",
];

// Run as `sh -c LOOK_SCRIPT sh <path> <inode> <start> <end>`: "@@moved" when the file is another
// than inode, else "@@batch" and what ANSWER_SH's batch prints of the bytes from <start> to <end>.
const LOOK_SCRIPT = [
  "f=$1; known=$2; start=$3; end=$4",
  "set -f; LC_ALL=C; export LC_ALL",
  "[ -r \"$f\" ] || { echo \"cannot read $f\" >&2; exit 3; }",
  "set -- $(ls -i \"$f\")",
  "[ \"$1\" = \"$known\" ] || { echo \"@@moved\"; exit 0; }",
  ...ANSWER_SH,
  "pick",
  "echo \"@@batch\"",
  "batch",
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
//   seen, requests  the last responses counted and the last requests' starts, with the model and
//                   effort each asked for, to read on with (askedModel)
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

// The bytes only pick the lines worth parsing; the parsed top-level type tells a request from a
// response, as a response's tool input can hold either marker.
function takeLine(record, line) {
  if (!line.includes('"type":"api-request"') && !line.includes('"type":"assistant"')) return;
  const one = parsed(line);
  if (one?.type === "api-request") {
    if (typeof one.id !== "string") return;
    const ttl = one.cacheControl?.[0]?.value?.ttl;
    const model = one.params?.model, effort = one.params?.output_config?.effort;
    record.requests.push({ id: one.id, at: Date.parse(one.timestamp), ttl: TTL_NAMES.has(ttl) ? ttl : null,
      model: typeof model === "string" ? model : null, effort: typeof effort === "string" ? effort : null });
    if (record.requests.length > REQUESTS_MAX) record.requests.shift();
    return;
  }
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
    cacheFrom: asked && Number.isFinite(asked.at) ? asked.at : at, ttl: asked?.ttl ?? answerLife(one) ?? "5m",
  };
}

// askedModel(record) → { model, effort } the newest request read named (its params), or null. A
// request line is written as the message is sent, its response only once it comes: this tells the
// model before the session's first response. effort: null when the request named none.
export function askedModel(record) {
  const requests = record?.requests ?? [];
  for (let i = requests.length - 1; i >= 0; i--) {
    if (requests[i].model) return { model: requests[i].model, effort: requests[i].effort ?? null };
  }
  return null;
}

// A main thread's response: an assistant record with usage, not a sub-agent's (sidechain), not a
// "<synthetic>" one.
const isAnswer = (one) => one?.type === "assistant" && !one.isSidechain && Boolean(one.message?.usage) && one.message.model !== "<synthetic>";

// answerOf(lines) → what ANSWER_SH's batch printed (the lines after its header) says, newest first:
//   { lines }          the newest candidate JSON.parse takes for a main-thread response, after its
//                      request line when one came: for takeLine
//   { unknown: true }  a newer candidate can't be read (not JSON: cut, or not handed over), or the
//                      candidates handed over hold none and older ones are left, or the next one
//                      is cut by the window's start (@@cut)
//   { done: true }     no candidate of the window is one
//   { failed: true }   a line of the batch, any of them, came out short (@@short): what came is not
//                      the line, and the file may have changed, so nothing can be told.
export function answerOf(lines) {
  if (lines.includes("@@short")) return { failed: true };
  for (let i = 0; i < lines.length; i++) {
    if (/^@@cand \d+ \d+$/.test(lines[i])) {
      const request = lines[i + 1] ?? "", one = parsed(lines[i + 2]);
      i += 2;
      if (!one) return { unknown: true };
      // awk picked the request line by its bytes: only a line whose own type and id say so is one.
      const asked = parsed(request);
      if (isAnswer(one)) return { lines: asked?.type === "api-request" && asked.id === one.requestRef ? [request, lines[i]] : [lines[i]] };
      continue;
    }
    if (lines[i] === "@@more" || lines[i] === "@@long" || lines[i] === "@@over" || lines[i] === "@@cut") return { unknown: true };
  }
  return { done: true };
}

// answerLife(one) → the cache's lifetime a main-thread response tells when its request line isn't
// read: what it asked for, else which kind of write its usage split names; null when it tells
// neither (takeLine then assumes Claude Code's default of five minutes). session-helper.js
// SESSION_SCRIPT holds a copy for node (its lifeOf), with the request lines it reads the same way;
// session-helper.test.mjs runs both on the same records.
export function answerLife(one) {
  if (TTL_NAMES.has(one.promptCacheRequested)) return one.promptCacheRequested;
  const split = one.message?.usage?.cache_creation;
  if (!split || typeof split !== "object") return null;
  if (tokenCount(split.ephemeral_1h_input_tokens) > 0) return "1h";
  return tokenCount(split.ephemeral_5m_input_tokens) > 0 ? "5m" : null;
}

// lookBack(port, path, record, before, { back }) → { ok: true, record } or { ok: false, msg, record }
// (status.recordFailed). record: takeRecord's after a read that didn't start at the record's
// start and found no response; it comes back with the last response of the `back` bytes before
// where its first read started (a response cut by that start included), its counts starting at
// that response (none was written between it and the bytes read), and looked set so the next
// reads don't look again. Any other record comes back as it is.
// When no candidate there is a response, the last response of before (the record of the read
// before) stays if the file still holds it: the same file, not cut short below where before ended.
// It stays with no counts. When the look can't tell (answerOf's unknown), none stays: the response
// before may not be the last one. A look that fails (answerOf's failed among them) comes back with
// it as fallback, and looked unset. One exec.
export async function lookBack(port, path, record, before, { back = LOOK_BACK } = {}) {
  if (!record || record.last || record.whole || record.looked) return { ok: true, record };
  const kept = before?.inode === record.inode && record.offset >= before.offset ? before.last ?? before.fallback ?? null : null;
  const failed = (detail) => ({ ...failure("status.recordFailed", detail), record: { ...record, fallback: kept } });
  const start = Math.max(0, record.start - back);
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", LOOK_SCRIPT, "sh", path, record.inode, String(start), String(record.offset)], { timeout: TIMEOUT });
  } catch (error) {
    return failed(error?.message ?? error);
  }
  if (answer.code !== 0) return failed(answer.stderr || answer.stdout || `exit ${answer.code}`);
  const out = String(answer.stdout ?? "");
  if (out.startsWith("@@moved")) return { ok: true, record: { ...record, looked: true, fallback: null } };
  if (!out.startsWith("@@batch")) return failed(out);
  const said = answerOf(out.split("\n").slice(1));
  if (said.failed) return failed(`cannot read ${path} whole`);
  if (said.lines) {
    const next = { ...record, seen: [], requests: [], looked: true, fallback: null };
    for (const line of said.lines) takeLine(next, line);
    next.requests = [...next.requests, ...record.requests].slice(-REQUESTS_MAX);
    return { ok: true, record: next };
  }
  return { ok: true, record: { ...record, looked: true, fallback: null, last: said.done ? kept : null } };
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
