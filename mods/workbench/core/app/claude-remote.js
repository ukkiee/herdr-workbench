// An Active session in a space of another machine: its Claude Code session found and its last
// answer read there, with one exec on that machine (Herdr's exec with `on`). The rule is
// claude-session.js's, run in sh on the machine: the foreground pid of the agent's terminal
// names <account folder>/sessions/<pid>.json in one of that machine's account folders (named as the
// agent reader table's Claude Code entry says, ~/.claude*), the
// session id there names projects/*/<id>.jsonl, and of that record's last RECORD_MAX bytes (its
// last LOOK_BACK when those hold no more than ANSWER_LINES candidates) the newest ANSWER_LINES
// candidate responses come back newest first, with their requests, for JSON.parse to pick the
// last response from (claude-session.js answerOf). When it can't tell, none shows. Only the
// session sh picks by the same rule as findSession hands its candidates over, so many account
// folders cost no more output than one. Pure but for the port (status-port.js): tested by
// claude-remote.test.mjs.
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

import { pidOf, takeRecord, answerOf, RECORD_MAX, LOOK_BACK, ANSWER_SH } from "./claude-session.js";
import { readerByKey } from "../domain/agent-readers.js";

// The longest a remote read is waited for, by Herdr's timeout and by the copy's clock.
export const REMOTE_MS = 5000;

// Run as `sh -c REMOTE_SCRIPT sh <pid> <max> <back>` on the machine. First "@@clock <seconds>", the
// machine's time (date +%s): its record's times are by its own clock. For each account folder whose
// sessions/<pid>.json exists (one per real path, the first in name order): a line
// "@@session<TAB><folder><TAB><record or ->" and the session file on one line (its first 16 KiB).
// Then, for the one of those that names the pid and was updated last (updatedAt, else startedAt;
// the first of equals), "@@answer<TAB><folder>" and, with its record found, what ANSWER_SH's batch
// prints of the record's last <max> bytes, or of its last <back> when <max> holds no more than
// ANSWER_LINES candidates (a tool result can be larger than <max>). The session lines count
// against the batch's bytes.
export const REMOTE_SCRIPT = [
  "pid=$1; max=$2; back=$3; nl='",
  "'; seen=$nl; spent=32; when=-1; pick_d=; pick_j=; LC_ALL=C; export LC_ALL",
  "printf '@@clock %s\\n' \"$(date +%s)\"",
  ...ANSWER_SH,
  `for d in "$HOME"/${readerByKey("claude").folder}*; do`,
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
  "  spent=$((spent + 16400 + ${#d} + ${#j}))",
  "  [ -n \"$sid\" ] || continue",
  "  grep -Eq \"\\\"pid\\\": ?$pid[,} ]\" \"$f\" || continue",
  "  t=$(sed -n 's/.*\"updatedAt\": *\\([0-9][0-9]*\\).*/\\1/p' \"$f\" | head -n 1)",
  "  [ -n \"$t\" ] || t=$(sed -n 's/.*\"startedAt\": *\\([0-9][0-9]*\\).*/\\1/p' \"$f\" | head -n 1)",
  "  [ -n \"$t\" ] || t=0",
  "  if [ \"$t\" -gt \"$when\" ]; then when=$t; pick_d=$d; pick_j=$j; fi",
  "done",
  "[ -n \"$pick_d\" ] || exit 0",
  "printf '@@answer\\t%s\\n' \"$pick_d\"",
  "[ \"$pick_j\" = - ] && exit 0",
  "f=$pick_j",
  "end=$(wc -c < \"$f\") || { echo \"cannot read $f\" >&2; exit 3; }",
  "set -- $end; end=$1",
  "case $end in ''|*[!0-9]*) echo \"cannot read the size of $f\" >&2; exit 3;; esac",
  "start=$((end - max)); [ \"$start\" -gt 0 ] || start=0; pick",
  "case $cands in *\"$nl\"more\"$nl\"*) ;; *) if [ \"$start\" -gt 0 ]; then start=$((end - back)); [ \"$start\" -gt 0 ] || start=0; pick; fi;; esac",
  "batch",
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
// answer). A failure keeps the session and record read before: one there too (the record picked
// unreadable, or a candidate's line that came out short, answerOf's failed).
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
  if (found.said.failed) return { ...next, fail: failure(machine, `cannot read ${found.session.path} whole`) };
  return { ...next, session: found.session, record: { last: onThisClock(lastOf(found.said), clockOf(read.stdout), port.now()) } };
}

// clockOf(stdout) → the machine's time REMOTE_SCRIPT printed first, ms, or null when it printed none.
function clockOf(stdout) {
  const told = /^@@clock (\d+)\n/.exec(String(stdout ?? ""));
  return told ? Number(told[1]) * 1000 : null;
}

// onThisClock(last, there, here) → last with its times moved by how far the machine's clock (there,
// as it ran) is from this computer's (here, when its answer came), so its cache is timed by this
// computer's clock: off by up to a second (date's) and how long the exec took. As it was when the
// machine told no time.
function onThisClock(last, there, here) {
  if (!last || there === null) return last;
  const shift = here - there;
  return { ...last, at: last.at + shift, cacheFrom: last.cacheFrom + shift };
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

// sessionOf(stdout, pid) → { session, said } from REMOTE_SCRIPT's output for the session file that
// names pid and was updated last (claude-session.js findSession's rule), or null when none.
//   session: { account, sessionId, cwd, version, path }; path "-" when the record wasn't found
//   said: answerOf's of the candidates sh handed over for that session; { unknown: true } when sh
//     picked another (a session file its byte match reads otherwise than JSON.parse), so no
//     other session's response shows as this one's; { done: true } with no record
function sessionOf(stdout, pid) {
  const text = String(stdout ?? "");
  const cut = text.indexOf("\n@@answer\t");
  const sessions = cut < 0 ? text : text.slice(0, cut + 1), picked = cut < 0 ? null : text.slice(cut + 1).split("\n");
  let best = null;
  for (const part of sessions.split("@@session\t").slice(1)) {
    const lines = part.split("\n");
    const [account, path] = lines[0].split("\t");
    const told = parsed(lines[1]);
    if (told?.pid !== pid || typeof told.sessionId !== "string" || typeof told.cwd !== "string") continue;
    const when = told.updatedAt ?? told.startedAt ?? 0;
    if (best && when <= best.when) continue;
    best = { when, session: { account, sessionId: told.sessionId, cwd: told.cwd, version: typeof told.version === "string" ? told.version : null, path } };
  }
  if (!best) return null;
  if (best.session.path === "-") return { session: best.session, said: { done: true } };
  if (picked?.[0] !== `@@answer\t${best.session.account}`) return { session: best.session, said: { unknown: true } };
  return { session: best.session, said: answerOf(picked.slice(1)) };
}

function parsed(text) {
  if (typeof text !== "string") return null;
  try { return JSON.parse(text); } catch { return null; }
}
