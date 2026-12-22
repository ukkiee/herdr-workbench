// What the guessed finds share: the agents whose record names no terminal (the agent reader table's
// finds "db", OpenCode, and "cwd", Pi) are found by the folder their process runs in and the time it
// started, and two of them in one folder can't be told apart. PROCS_SCRIPT lists the agent's
// processes with their folders; planGuess decides from them, and from what the terminal's read
// before kept (its pick), whether a session may be picked and since when. Pure: tested through
// opencode-session.test.mjs and pi-guess.test.mjs, which run PROCS_SCRIPT with stand-ins for ps
// and lsof.
//
// Gotchas:
// - A process is the agent's when ps's comm for it, less its folder, is the program's name. Pi
//   names its process "pi" (process.title in Pi's cli/setup.js), which ps shows as its comm.
// - lsof prints a folder name's bytes outside ASCII as \xNN unless its locale is UTF-8, also with
//   no locale set, as an app may run: it runs under C.UTF-8, so the name matches the agent's.
// - The folder is the process's own (lsof), not the terminal's: the agent may have moved.

// Run as `sh -c PROCS_SCRIPT sh <pid> <program name>`: "@@none" when the process is gone, else "@@procs"
// and a line per process of this user named so (pid among them): "pid<TAB>elapsed seconds<TAB>
// folder<TAB>args", the folder lsof's, "" when lsof names none. ps failing otherwise is a failure
// (exit 4), lsof missing too (exit 3).
export const PROCS_SCRIPT = [
  "pid=$1; name=$2",
  "LC_ALL=C; export LC_ALL",
  "out=$(ps -o etime= -p \"$pid\" 2>&1); r=$?",
  "if [ $r -ne 0 ]; then",
  "  if [ $r -eq 1 ] && [ -z \"$out\" ]; then echo '@@none'; exit 0; fi",
  "  echo \"ps: $out (exit $r)\" >&2; exit 4",
  "fi",
  "command -v lsof >/dev/null 2>&1 || { echo 'lsof is not found' >&2; exit 3; }",
  "all=$(ps -U \"$(id -u)\" -o pid=,comm= 2>&1) || { echo \"ps: $all\" >&2; exit 4; }",
  "pids=$(printf '%s\\n' \"$all\" | awk -v me=\"$pid\" -v name=\"$name\" '{ p = $1; $1 = \"\"; sub(/^ +/, \"\"); n = $0; sub(/.*\\//, \"\", n); if (n == name || p == me) print p }' | sort -u | paste -sd, -)",
  "[ -n \"$pids\" ] || pids=$pid",
  // lsof exits 1 when one of the processes ended meanwhile: what it prints is still read, and a
  // process it names no folder for gets an empty one.
  "cwds=$(LC_ALL=C.UTF-8 lsof -a -d cwd -p \"$pids\" -Fpn 2>/dev/null)",
  "list=$(ps -o pid=,etime=,args= -p \"$pids\" 2>&1); r=$?",
  "if [ $r -ne 0 ] && [ -n \"$list\" ]; then echo \"ps: $list (exit $r)\" >&2; exit 4; fi",
  "echo '@@procs'",
  "printf '%s\\n' \"$list\" | while read -r p t a; do",
  "  [ -n \"$p\" ] || continue",
  "  d=$(printf '%s\\n' \"$cwds\" | awk -v p=\"p$p\" '$0 == p { on = 1; next } /^p/ { on = 0 } on && /^n/ { print substr($0, 2); exit }')",
  "  s=$(printf '%s' \"$t\" | awk -F'[-:]' '{ n = NF; s = $n + 60 * $(n - 1); if (n > 2) s += 3600 * $(n - 2); if (n > 3) s += 86400 * $(n - 3); print s }')",
  "  printf '%s\\t%s\\t%s\\t%s\\n' \"$p\" \"$s\" \"$d\" \"$a\"",
  "done",
  "exit 0",
].join("\n");

// procsOf(stdout) → [{ pid, seconds, cwd, args }] of PROCS_SCRIPT's lines, null for "@@none",
// undefined for anything else. args: the text ps prints.
export function procsOf(stdout) {
  const lines = String(stdout ?? "").split("\n");
  if (lines[0] === "@@none") return null;
  if (lines[0] !== "@@procs") return undefined;
  return lines.slice(1).filter(Boolean).map((line) => {
    const [pid, seconds, cwd, args = ""] = line.split("\t");
    return { pid: Number(pid), seconds: Number(seconds), cwd: cwd || null, args };
  });
}

const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

// planGuess(procs, pid, before, { named, isNamed, continued, now, writes, also }) → what a guessed
// find goes on with, from procsOf's list and the pick before of the process (else null):
//   { gone: true }        the process is gone
//   { fail }              lsof names no folder for it
//   { crowded }           another process of the agent may write in its folder: crowded is the
//                         find's answer, with the reason, the pids seen (seen), the agent's pids
//                         (alive) and the pick, whose since is null (only sessions written after
//                         the overlap are new) and neighbour true
//   { me, seen, alive, neighbour, since }   a session may be picked: me the process, seen the other
//                         processes beside it (none while not crowded), since the oldest time (ms) a
//                         guessed session may have been written, neighbour whether another process
//                         was seen in the folder since this one's start, before its first session
//                         too, which stops following newer sessions
// named: whether the argv names a session that is found (a name that names none is no exception
// to the crowd); isNamed(session) whether a kept session is the named one, which is told by its
// name, not guessed, so a neighbour doesn't stop it. continued: the
// folder's newest session is taken, older than the process too, until a neighbour comes. writes:
// whether a neighbour (procsOf's entry) may write sessions. also: another folder the sessions
// followed name (a record opened from another folder's), whose processes may write them too. alive:
// the pids of the agent's processes, so the caller can drop the picks of those that ended. ps gives
// whole seconds: a second more, so a session written in the second the process started counts.
export function planGuess(procs, pid, before, { named = false, isNamed = () => false, continued = false, now, writes = () => true, also = null }) {
  const me = procs.find((one) => one.pid === pid);
  if (!me) return { gone: true };
  if (!me.cwd) return { fail: "lsof names no folder for " + pid };
  // A folder lsof doesn't name may be this one.
  const near = (one) => one.cwd === me.cwd || one.cwd === null || (also !== null && one.cwd === also);
  const crowd = procs.filter((one) => one.pid !== pid && near(one) && writes(one));
  const seen = crowd.map((one) => one.pid);
  const alive = procs.map((one) => one.pid);
  const neighbour = Boolean(before?.neighbour) || crowd.length > 0;
  const exact = named && (before?.session ? isNamed(before.session) : true);
  if (crowd.length && !exact) {
    return { crowded: { ok: true, session: null, seen, alive, pick: { pid, since: null, session: before?.session ?? null, neighbour: true },
      unrecorded: { why: "crowded", count: crowd.length + 1 } } };
  }
  const since = before ? before.since ?? now : continued ? 0 : now - (num(me.seconds) + 1) * 1000;
  return { me, seen, alive, neighbour, since };
}

// failedGuess(failed, procs, pid, before, options) → the answer of a find that failed after its
// processes were listed: failed with the pids seen (seen, alive) and, when another process of the
// agent runs in the folder, the pick that remembers it, as a crowded read's does. options:
// planGuess's now, writes and also.
export function failedGuess(failed, procs, pid, before, options) {
  const plan = planGuess(procs, pid, before, options);
  if (!plan.crowded) return plan.me ? { ...failed, seen: plan.seen, alive: plan.alive } : failed;
  const { seen, alive, pick } = plan.crowded;
  return { ...failed, seen, alive, pick: { ...before, ...pick } };
}
