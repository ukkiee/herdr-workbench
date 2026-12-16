// An Active session in a space of another machine: its Claude Code session found and its last
// answer read there, with one exec on that machine (Herdr's exec with `on`). The rule is
// claude-session.js's, run in sh on the machine: the foreground pid of the agent's terminal
// names <account folder>/sessions/<pid>.json in one of that machine's ~/.claude* folders, the
// session id there names projects/*/<id>.jsonl, and of that record's last RECORD_MAX bytes the
// candidate responses come back newest first, a batch at a time with their requests, until
// JSON.parse takes one for a response (claude-session.js answerOf). With none there, the last
// LOOK_BACK bytes are looked in: in the same exec when no line is a candidate, else with an exec
// of its own. Past ANSWER_EXECS execs, or a candidate too long to take, none shows. Pure but for the port
// (status-port.js): tested by claude-remote.test.mjs.
//
// Gotchas:
// - One line can't say what a whole session cost or which account's limits apply, so a remote
//   state has neither (status-agent.js agentValues). The person's account choices are folders
//   of this computer: the remote read looks only in the machine's own ~/.claude*.
// - The record is found by its session id under any projects/ folder, not by the folder name
//   made from the cwd: sh can't make that name as Claude Code does for a cwd that isn't ASCII.
// - An exec on another machine has been seen to give no answer for minutes, and Herdr refuses
//   execs past 16 running at once. So a read gives up after REMOTE_MS by the copy's clock
//   (port.wait), and while its exec is still out no other remote read starts: the next read
//   fails at once (status.remoteBusy) until it answers, and that late answer is dropped.

import { pidOf, takeRecord, answerOf, nextBatch, RECORD_MAX, LOOK_BACK, ANSWER_SH, ANSWER_EXECS, BATCH_SCRIPT } from "./claude-session.js";

// The longest a remote read is waited for, by Herdr's timeout and by the copy's clock.
export const REMOTE_MS = 5000;

// Run as `sh -c REMOTE_SCRIPT sh <pid> <max> <back>` on the machine. For each account folder whose
// sessions/<pid>.json exists (one per real path, the first in name order): a line
// "@@session<TAB><folder><TAB><record or ->", the session file on one line (its first 16 KiB),
// then, for a record found, "@@window <inode> <start> <end> <bytes>" and what ANSWER_SH's batch
// prints of the record's last <max> bytes, else of its last <back> when no candidate is in <max>
// (a tool result can be larger than <max>).
export const REMOTE_SCRIPT = [
  "pid=$1; max=$2; back=$3; nl='",
  "'; seen=$nl; LC_ALL=C; export LC_ALL",
  ...ANSWER_SH,
  "for d in \"$HOME\"/.claude*; do",
  "  f=$d/sessions/$pid.json",
  "  [ -f \"$f\" ] || continue",
  "  real=$(cd \"$d\" 2>/dev/null && pwd -P) || continue",
  "  case $seen in *\"$nl$real$nl\"*) continue;; esac",
  "  seen=$seen$real$nl",
  "  sid=$(sed -n 's/.*\"sessionId\":\"\\([A-Za-z0-9-]*\\)\".*/\\1/p' \"$f\" | head -n 1)",
  "  j=-",
  "  if [ -n \"$sid\" ]; then for p in \"$d\"/projects/*/\"$sid\".jsonl; do [ -f \"$p\" ] && { j=$p; break; }; done; fi",
  "  printf '@@session\\t%s\\t%s\\n' \"$d\" \"$j\"",
  "  head -c 16384 \"$f\" | tr -d '\\n'; echo",
  "  [ \"$j\" = - ] && continue",
  "  f=$j",
  "  set -- $(ls -i \"$f\"); ino=$1",
  "  set -- $(wc -c < \"$f\"); end=$1",
  "  w=$max; start=$((end - w)); [ \"$start\" -gt 0 ] || start=0; upto=$end; pick",
  "  if [ -z \"$cands\" ] && [ \"$start\" -gt 0 ] && [ \"$w\" != \"$back\" ]; then w=$back; start=$((end - w)); [ \"$start\" -gt 0 ] || start=0; pick; fi",
  "  echo \"@@window $ino $start $end $w\"",
  "  batch",
  "done",
  "exit 0",
].join("\n");

// Whether a remote exec is still out. Module state: every Status bar copy shares Herdr's limit
// of running execs.
let out = false;

const API = "`herdr.exec`: ";
const firstLine = (text) => String(text ?? "").split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) ?? "";
const failure = (machine, detail) => {
  const line = firstLine(detail);
  return { key: "status.remoteFailed", args: { machine, detail: line.startsWith(API) ? line.slice(API.length) : line } };
};
// What a deadline resolves the read with: not an answer exec can give.
const UNANSWERED = Symbol("unanswered");

// readRemoteAgent(port, state, agent, machine) → the agent's state after one read on machine,
// in readAgent's shape (status-agent.js), kind "claude", with machine set, accounts kept for a later read of
// this computer, limits null and record { last } (takeRecord's last, or null before an
// answer). A failure keeps the session and record read before.
//   machine: the name of the machine of the agent's space (spaces()[i].machine)
export async function readRemoteAgent(port, state, agent, machine) {
  const now = port.now();
  const next = state?.address === agent.address && state?.machine === machine
    ? { ...state, at: now, fail: null }
    : { address: agent.address, kind: "claude", machine, accounts: state?.accounts ?? null, pid: null, session: null, record: null, limits: null, at: now, fail: null };
  next.pid = pidOf(port.workspace?.()?.terminals, agent.address);
  if (next.pid === null) return { ...next, session: null, record: null };
  if (out) return { ...next, fail: { key: "status.remoteBusy", args: { machine } } };
  const read = await readThere(port, machine, ["-c", REMOTE_SCRIPT, "sh", String(next.pid), String(RECORD_MAX), String(LOOK_BACK)]);
  if (!read.ok) return { ...next, fail: read.fail };
  const found = sessionOf(read.stdout, next.pid);
  if (!found) return { ...next, session: null, record: null };
  let { said, window } = found;
  // Candidates past the first batch, then the last LOOK_BACK bytes when the last RECORD_MAX held
  // none that is a response, each with an exec of its own, ANSWER_EXECS in all. Past those, or
  // past a candidate longer than a line is taken, the last response is unknown: none shows.
  for (let execs = 1; window && !said.lines; execs++) {
    let upto = nextBatch(said, execs);
    if (said.done && execs < ANSWER_EXECS && window.start > 0 && window.bytes < LOOK_BACK) {
      upto = window.start;
      window = { ...window, start: Math.max(0, window.end - LOOK_BACK), bytes: LOOK_BACK };
    }
    if (upto === null) break;
    const more = await readThere(port, machine, ["-c", BATCH_SCRIPT, "sh", found.session.path, window.inode, String(window.start), String(window.end), String(upto)]);
    if (!more.ok) return { ...next, fail: more.fail };
    if (!String(more.stdout ?? "").startsWith("@@batch")) break;
    said = answerOf(String(more.stdout).split("\n").slice(1));
  }
  return { ...next, session: found.session, record: { last: lastOf(said) } };
}

// lastOf(said) → takeRecord's last of the response answerOf found, or null.
function lastOf(said) {
  if (!said?.lines) return null;
  return takeRecord(null, { inode: "-", size: 0, from: 0, text: `${said.lines.join("\n")}\n` }).last;
}

// One exec of sh with args on machine → { ok: true, stdout } or { ok: false, fail }
// (status.remoteFailed or status.remoteSlow).
async function readThere(port, machine, args) {
  let answer;
  try {
    answer = await deadline(port, port.exec("/bin/sh", args, { on: machine, timeout: REMOTE_MS }));
  } catch (error) {
    return { ok: false, fail: failure(machine, error?.message ?? error) };
  }
  if (answer === UNANSWERED) return { ok: false, fail: { key: "status.remoteSlow", args: { machine, seconds: REMOTE_MS / 1000 } } };
  if (answer.code !== 0) return { ok: false, fail: failure(machine, answer.stderr || answer.stdout || `exit ${answer.code}`) };
  return { ok: true, stdout: answer.stdout };
}

// The exec's answer, or UNANSWERED once the copy's clock rings first; the exec counts as out
// until it settles, whenever that is. The clock holds the ring only until the exec answers
// (stop), and a late answer reaches only a promise already resolved. Not Promise.race: the
// app's engine kept the winner's value until the loser settled (docs/herdr-mod-platform.md).
function deadline(port, running) {
  out = true;
  const settled = () => { out = false; };
  Promise.resolve(running).then(settled, settled);
  if (!port.wait) return running;
  return new Promise((resolve, reject) => {
    let stop = null;
    try { stop = port.wait(REMOTE_MS, () => resolve(UNANSWERED)); } catch { stop = null; }
    Promise.resolve(running).then(
      (r) => { stop?.(); resolve(r); },
      (error) => { stop?.(); reject(error); },
    );
  });
}

// sessionOf(stdout, pid) → { session, said, window } from REMOTE_SCRIPT's output for the session
// file that names pid and was updated last (claude-session.js findSession's rule), or null when none.
//   session: { account, sessionId, cwd, version, path }; path "-" when the record wasn't found
//   said: answerOf's of its batch, or { done: true } with no record
//   window: { inode, start, end, bytes } of the bytes looked in, or null with no record
function sessionOf(stdout, pid) {
  let best = null;
  for (const part of String(stdout ?? "").split("@@session\t").slice(1)) {
    const lines = part.split("\n");
    const [account, path] = lines[0].split("\t");
    const told = parsed(lines[1]);
    if (told?.pid !== pid || typeof told.sessionId !== "string" || typeof told.cwd !== "string") continue;
    const when = told.updatedAt ?? told.startedAt ?? 0;
    if (best && when <= best.when) continue;
    best = { when, lines, session: { account, sessionId: told.sessionId, cwd: told.cwd, version: typeof told.version === "string" ? told.version : null, path } };
  }
  if (!best) return null;
  const mark = /^@@window (\S+) (\d+) (\d+) (\d+)$/.exec(best.lines[2] ?? "");
  if (!mark) return { session: best.session, said: { done: true }, window: null };
  const window = { inode: mark[1], start: Number(mark[2]), end: Number(mark[3]), bytes: Number(mark[4]) };
  return { session: best.session, said: answerOf(best.lines.slice(3)), window };
}

function parsed(text) {
  if (typeof text !== "string") return null;
  try { return JSON.parse(text); } catch { return null; }
}
