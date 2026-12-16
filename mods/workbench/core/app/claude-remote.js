// An Active session in a space of another machine: its Claude Code session found and its last
// answer read there, with one exec on that machine (Herdr's exec with `on`). The rule is
// claude-session.js's, run in sh on the machine: the foreground pid of the agent's terminal
// names <account folder>/sessions/<pid>.json in one of that machine's ~/.claude* folders, the
// session id there names projects/*/<id>.jsonl, and of that record's last RECORD_MAX bytes only
// the main thread's last answer and its request come back (about 2 KB, not the 512 KiB); with no
// answer there, the last LOOK_BACK bytes are looked in. Pure but for the port (status-port.js):
// tested by claude-remote.test.mjs.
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

import { pidOf, takeRecord, RECORD_MAX, LOOK_BACK, ANSWER_FILTER } from "./claude-session.js";

// The longest a remote read is waited for, by Herdr's timeout and by the copy's clock.
export const REMOTE_MS = 5000;

// Run as `sh -c REMOTE_SCRIPT sh <pid> <max> <back>` on the machine. For each account folder whose
// sessions/<pid>.json exists (one per real path, the first in name order): a line
// "@@session<TAB><folder><TAB><record or ->", the session file on one line (its first 16 KiB),
// then the request line the last answer names, and that answer: an assistant line with usage,
// of the main thread (not a sidechain), not a synthetic one (ANSWER_FILTER), in the record's last
// <max> bytes, else in its last <back> (a tool result can be larger than <max>).
export const REMOTE_SCRIPT = [
  "pid=$1; max=$2; back=$3; nl='",
  "'; seen=$nl",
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
  "  w=$max",
  `  line=$(tail -c "$w" "$j" | ${ANSWER_FILTER} | tail -n 1)`,
  `  if [ -z "$line" ]; then w=$back; line=$(tail -c "$w" "$j" | ${ANSWER_FILTER} | tail -n 1); fi`,
  "  [ -n \"$line\" ] || continue",
  "  ref=$(printf '%s\\n' \"$line\" | sed -n 's/.*\"requestRef\":\"\\([^\"]*\\)\".*/\\1/p')",
  "  if [ -n \"$ref\" ]; then tail -c \"$w\" \"$j\" | grep '\"type\":\"api-request\"' | grep -F \"\\\"id\\\":\\\"$ref\\\"\" | tail -n 1; fi",
  "  printf '%s\\n' \"$line\"",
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
  let answer;
  try {
    answer = await deadline(port, port.exec("/bin/sh", ["-c", REMOTE_SCRIPT, "sh", String(next.pid), String(RECORD_MAX), String(LOOK_BACK)], { on: machine, timeout: REMOTE_MS }));
  } catch (error) {
    return { ...next, fail: failure(machine, error?.message ?? error) };
  }
  if (answer === UNANSWERED) return { ...next, fail: { key: "status.remoteSlow", args: { machine, seconds: REMOTE_MS / 1000 } } };
  if (answer.code !== 0) return { ...next, fail: failure(machine, answer.stderr || answer.stdout || `exit ${answer.code}`) };
  const found = sessionOf(answer.stdout, next.pid);
  if (!found) return { ...next, session: null, record: null };
  return { ...next, session: found.session, record: { last: found.last } };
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

// sessionOf(stdout, pid) → { session, last } from REMOTE_SCRIPT's output for the session file
// that names pid and was updated last (claude-session.js findSession's rule), or null when none.
//   session: { account, sessionId, cwd, version, path }; path "-" when the record wasn't found
//   last: takeRecord's last of the lines read with it, or null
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
  const text = best.lines.slice(2).filter(Boolean).join("\n");
  const record = text ? takeRecord(null, { inode: "-", size: 0, from: 0, text: `${text}\n` }) : null;
  return { session: best.session, last: record?.last ?? null };
}

function parsed(text) {
  if (typeof text !== "string") return null;
  try { return JSON.parse(text); } catch { return null; }
}
