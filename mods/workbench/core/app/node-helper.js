// Running a node helper: a script that reads what is too large for the mod (Herdr's readTextFile
// stops at 1 MiB, and every mod shares one 256 MB heap) and prints a small answer, one JSON line.
// The Agent popup's session summary (session-helper.js) runs this way, and so does any other
// helper: one exec of sh that finds node and runs the script with `node -e`. Pure but for the
// port (status-port.js): tested by session-helper.test.mjs.
//
// Gotchas:
// - The script goes as an argument, not as a file of the mod: the same call runs on another
//   machine (Herdr's exec with `on`), where the mod isn't installed, and nothing is left there.
// - node may be missing, or on a PATH Herdr's exec doesn't get. sh looks for it first and says
//   so with NO_NODE, so a missing node is told apart from a script that failed: a rejected exec
//   can't say which.
// - An exec has been seen never to answer. So a run gives up after its time by the copy's clock
//   (port.wait) as well as by Herdr's timeout, and while one is still out on a machine no other
//   starts there: the next fails at once (busy) until it answers, and that late answer is
//   dropped. Not Promise.race: the app's engine kept the winner's value until the loser settled
//   (docs/herdr-mod-platform.md).
// - The answer is checked for size before it is parsed, so a script that prints too much leaves
//   no large string behind.

// The longest a run is waited for unless the caller gives another, ms.
export const HELPER_MS = 20000;
// Herdr's timeout runs this much past the copy's clock, so the clock tells a slow run first and
// Herdr then ends the process.
const KILL_AFTER_MS = 2000;
// The most a helper may print, in characters: past it the run failed.
export const OUTPUT_MAX = 64 * 1024;
// What sh prints when it finds no node.
export const NO_NODE = "@@no-node";

// Run as `sh -c LAUNCH <script> <args…>`: $0 is the script, the rest its arguments.
export const LAUNCH = [
  "command -v node >/dev/null 2>&1 || { echo " + NO_NODE + "; exit 0; }",
  "exec node -e \"$0\" \"$@\"",
].join("\n");

// The machines a run is out on ("" for this computer). Module state: every copy shares Herdr's
// limit of running execs.
const out = new Set();

const API = "`herdr.exec`: ";
const firstLine = (text) => String(text ?? "").split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) ?? "";
const detailOf = (text) => {
  const line = firstLine(text);
  return line.startsWith(API) ? line.slice(API.length) : line;
};
// What the clock resolves a run with: not an answer exec can give.
const UNANSWERED = Symbol("unanswered");

// runHelper(port, script, args, { on, ms }) → { ok: true, value } or { ok: false, why, msg }:
//   value  the JSON object of the last line the script printed
//   why    "noNode" | "busy" | "slow" | "failed": node isn't found, a run is still out on that
//          machine, no answer within ms, or the script failed or printed no JSON object
//   msg    { key, args } of messages-status.js, for the line that says why
//   on     the machine to run on (spaces()[i].machine), null for this computer
export async function runHelper(port, script, args = [], { on = null, ms = HELPER_MS } = {}) {
  const where = on ?? "";
  if (out.has(where)) return failed("busy", "status.agent.busy", on);
  let answer;
  try {
    const options = on ? { on, timeout: ms + KILL_AFTER_MS } : { timeout: ms + KILL_AFTER_MS };
    answer = await deadline(port, where, ms, port.exec("/bin/sh", ["-c", LAUNCH, script, ...args.map(String)], options));
  } catch (error) {
    return failed("failed", "status.agent.failed", on, detailOf(error?.message ?? error));
  }
  if (answer === UNANSWERED) return failed("slow", "status.agent.slow", on, null, Math.round(ms / 1000));
  const stdout = String(answer.stdout ?? "");
  if (stdout.startsWith(NO_NODE)) return failed("noNode", on ? "status.agent.noNodeOn" : "status.agent.noNode", on);
  if (answer.code !== 0) return failed("failed", "status.agent.failed", on, detailOf(answer.stderr || stdout || "exit " + answer.code));
  if (stdout.length > OUTPUT_MAX) return failed("failed", "status.agent.tooLong", on, null, null, OUTPUT_MAX);
  const value = parsed(lastLine(stdout));
  if (value === null) return failed("failed", "status.agent.failed", on, detailOf(answer.stderr || stdout || "no answer"));
  return { ok: true, value };
}

// What checkNode runs: an empty answer.
const NODE_CHECK = "process.stdout.write('{}\\n')";
const CHECK_MS = 5000;

// checkNode(port, on) → runHelper's answer for a script that only answers: { ok: true } when
// node runs on that machine (null: this computer), else why not.
export async function checkNode(port, on = null) {
  const ran = await runHelper(port, NODE_CHECK, [], { on, ms: CHECK_MS });
  return ran.ok ? { ok: true } : ran;
}

// helperBusy(on) → whether a run is out on that machine (null: this computer).
export const helperBusy = (on = null) => out.has(on ?? "");

function failed(why, key, machine, detail = null, seconds = null, max = null) {
  const args = { machine: machine ?? "" };
  if (detail !== null) args.detail = detail;
  if (seconds !== null) args.seconds = seconds;
  if (max !== null) args.max = max;
  return { ok: false, why, msg: { key, args } };
}

function lastLine(text) {
  const lines = text.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].trim()) return lines[i];
  return "";
}

function parsed(text) {
  if (!text) return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

// The exec's answer, or UNANSWERED once the copy's clock rings first; the machine counts as busy
// until the exec settles, whenever that is. The clock holds the ring only until the exec
// answers (stop), and a late answer reaches only a promise already resolved.
function deadline(port, where, ms, running) {
  out.add(where);
  const settled = () => { out.delete(where); };
  Promise.resolve(running).then(settled, settled);
  if (!port.wait) return running;
  return new Promise((resolve, reject) => {
    let stop = null;
    try { stop = port.wait(ms, () => resolve(UNANSWERED)); } catch { stop = null; }
    Promise.resolve(running).then(
      (r) => { stop?.(); resolve(r); },
      (error) => { stop?.(); reject(error); },
    );
  });
}
