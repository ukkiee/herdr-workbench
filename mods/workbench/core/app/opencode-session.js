// An OpenCode session's record and what the Agent Section shows from it. OpenCode keeps every
// session in one SQLite database (the agent reader table's db under the home): a row of session_v2
// per session, its messages in session_message and, for newer messages, their content in
// session_part. The TUI doesn't open the database: a shared background server does, and no row
// names the TUI's process or terminal. So the session is a guess, by folder and time (the table's
// finds, "db"): the newest top-level, unarchived session of the folder the TUI runs in that was
// updated since the TUI started. Pure but for the exec the port hands in: tested by
// opencode-session.test.mjs against real databases made with sqlite3.
//
// Gotchas:
// - Two OpenCode processes in one folder can't be told apart: while another one of this user's runs
//   there, none is picked and the reason is kept (unrecorded "crowded"). One that ended before this
//   terminal was first read, after writing to a session of the folder, can't be seen.
// - A session picked for a process is kept while that process runs, even when no newer one comes:
//   after a time with another OpenCode in the folder, only sessions updated since it left are new
//   candidates, so the neighbour's last session isn't taken.
// - Until another OpenCode is seen in the folder after the pick, a session of the folder written
//   later than the one picked (and since the process started) takes its place: that is how the
//   TUI's new session, or one it switched to, shows. Once one is seen, the pick stays for the
//   process, as a session the neighbour wrote can't be told from one this process wrote. So a
//   neighbour that starts, writes and ends between two reads is taken for this process, and a
//   session switched to shows only once it is written to.
// - --session (-s) names the first pick, unless --fork asks for a new one made from it. --continue
//   (-c) opens the folder's newest top-level unarchived session, older than the process too. The
//   TUI's --continue wins over its --session (run in packages/cli-rs/crates/tui/src/features/
//   startup.rs), run's and mini's --session over their --continue (select_session in
//   packages/cli-rs/crates/store/src/target.rs); the TUI has no --fork.
// - --server (another server's database, maybe on another machine) and run's --worktree (a session
//   in a new worktree, not the process's folder) are told as the reason, not guessed.
// - ps prints a neighbour's args as one text, so its words can't be told apart for sure: only a
//   subcommand that writes no session right after the program word clears it.
// - The folder is the process's own (lsof), not the terminal's: the TUI moves into the directory
//   its first word names.
// - The database is found under HOME/.local/share/opencode, OpenCode's default. OPENCODE_DB,
//   XDG_DATA_HOME and a release channel other than OpenCode's default ones move it (databasePath in
//   packages/cli/src/database-path.ts and Paths.from_vars in packages/cli-rs/crates/local/src/paths.rs
//   of OpenCode 2.5.1); the mod doesn't see the server's environment, so those aren't followed.
// - sqlite3 runs with -readonly and a short busy timeout, and without the person's .sqliterc, whose
//   output settings would change what it prints. Only the columns needed are read: no message text,
//   no tool output (their length alone, in opencode-summary.js), nothing of the account tables.

const TIMEOUT = 10000;
// How long sqlite3 waits for a lock, ms.
export const BUSY_MS = 300;
const firstLine = (text) => String(text ?? "").split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) ?? "";
const failure = (detail) => ({ ok: false, msg: { key: "status.recordFailed", args: { detail: firstLine(detail) } } });

// The subcommands of OpenCode's command line (ROOT in packages/cli-rs/crates/cli/src/args.rs of
// OpenCode 2.5.1), "update" upgrade's alias. A first word that isn't one of them is the root
// command's directory.
const COMMANDS = new Set(["upgrade", "update", "uninstall", "acp", "api", "debug", "auth", "login", "mcp", "plugin", "models", "stats", "mini", "run",
  "session", "service", "reload", "machine", "pair", "serve"]);
// The commands that write sessions of their folder: the TUI (no command), mini, run and acp.
const WRITES = new Set([null, "mini", "run", "acp"]);

// The flags of the commands read here, as args.rs declares them: name, how it takes a value
// ("bool": none, or a true/false word after it; "word": the next word; "optional": only after "=",
// "" without), its alias. Global flags are taken on any level of the line; a command's own ones
// on its level. Other commands' flags aren't read: their command is all that matters here.
const flag = (name, kind, alias = null) => ({ name, kind, alias });
const BUILTINS = [flag("help", "bool", "h"), flag("version", "bool", "v"), flag("wizard", "bool"), flag("completions", "word"), flag("log-level", "word"),
  flag("print-logs", "bool")];
const SERVER_FLAGS = [flag("standalone", "bool"), flag("server", "word")];
const PERMISSIONS = [flag("auto", "bool"), flag("yolo", "bool"), flag("dangerously-skip-permissions", "bool")];
const CONTINUE = flag("continue", "bool", "c"), SESSION = flag("session", "word", "s"), PROMPT = flag("prompt", "word", "p"), AGENT = flag("agent", "word");
const SPECS = {
  root: { own: [...SERVER_FLAGS, ...PERMISSIONS, CONTINUE, SESSION, PROMPT, flag("no-plugins", "bool")], globals: BUILTINS },
  mini: { own: [CONTINUE, SESSION, flag("fork", "bool"), flag("replay", "bool"), flag("replay-limit", "word"), flag("model", "word", "m"), AGENT, PROMPT,
    flag("demo", "bool")], globals: [...BUILTINS, ...SERVER_FLAGS] },
  run: { own: [CONTINUE, SESSION, flag("fork", "bool"), flag("worktree", "optional", "w"), flag("model", "word", "m"), AGENT, flag("format", "word"),
    flag("file", "word", "f"), flag("title", "word"), flag("archived", "bool"), flag("thinking", "bool"), ...PERMISSIONS], globals: [...BUILTINS, ...SERVER_FLAGS] },
  acp: { own: [flag("login", "bool")], globals: BUILTINS },
};
// parse_bool's words (parse.rs).
const TRUE_WORDS = new Set(["true", "yes", "on", "1", "y"]);
const BOOL_WORDS = new Set([...TRUE_WORDS, "false", "no", "off", "0", "n"]);
const NEGATIVE_NUMBER = /^-(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

// lex in parse.rs: "--name=value", "-abc=value" (a short flag a letter, the value the last one's),
// a lone "-" and negative numbers values; the words after "--" are dropped, as no flag is read there.
function lex(words) {
  const end = words.indexOf("--");
  const tokens = [];
  for (const word of end < 0 ? words : words.slice(0, end)) {
    if (!word.startsWith("-") || word === "-" || NEGATIVE_NUMBER.test(word)) tokens.push({ value: word });
    else if (word.startsWith("--")) {
      const eq = word.indexOf("=");
      if (eq === 2) tokens.push({ value: word });
      else tokens.push(eq < 0 ? { long: word.slice(2) } : { long: word.slice(2, eq), inline: word.slice(eq + 1) });
    } else {
      const eq = word.indexOf("=");
      const letters = Array.from(eq < 0 ? word.slice(1) : word.slice(1, eq));
      const inline = eq < 0 ? undefined : word.slice(eq + 1);
      if (!letters.length) tokens.push({ short: "", inline });
      letters.forEach((letter, i) => tokens.push(i === letters.length - 1 && inline !== undefined ? { short: letter, inline } : { short: letter }));
    }
  }
  return tokens;
}

// resolve in parse.rs: the flag by name, then a boolean's "--no-<name>", then by alias.
function resolve(token, flags) {
  const name = token.long ?? token.short;
  const named = flags.find((one) => one.name === name);
  if (named) return { flag: named, negated: false };
  const negated = token.long !== undefined && flags.find((one) => one.kind === "bool" && !one.name.startsWith("no-") && "no-" + one.name === name);
  if (negated) return { flag: negated, negated: true };
  const aliased = flags.find((one) => one.alias === name);
  return aliased ? { flag: aliased, negated: false } : null;
}

// consume_value in parse.rs → [value, words it took after the flag].
function consume(token, next, { flag: one, negated }) {
  const literal = next?.value !== undefined && BOOL_WORDS.has(next.value);
  if (negated) return ["false", token.inline === undefined && literal && one.kind !== "optional" ? 1 : 0];
  if (token.inline !== undefined) return [token.inline, 0];
  if (one.kind === "optional") return ["", 0];
  if (one.kind === "bool") return literal ? [next.value, 1] : ["true", 0];
  return next?.value !== undefined ? [next.value, 1] : [undefined, 0];
}

// argvOf(words) → { command, session, fork, continued, server, worktree } of an OpenCode argv
// without its program word, read as OpenCode 2.5.1's parser reads it (parse_levels in
// packages/cli-rs/crates/cli/src/parse.rs): command the subcommand or null (the TUI); session the
// --session (-s) value or null; fork and continued whether --fork and --continue (-c) are true;
// server the --server value or null; worktree run's --worktree (-w) name, "" without one, or null.
// A flag OpenCode wouldn't take is skipped: it refuses such a line, so no process runs with it.
export function argvOf(words) {
  const tokens = lex(Array.isArray(words) ? words.map(String) : []);
  let command = null, spec = SPECS.root, awaiting = true;
  const got = {};
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.value !== undefined) {
      if (awaiting && spec === SPECS.root && COMMANDS.has(token.value)) {
        command = token.value;
        spec = SPECS[command];
        if (!spec) break;
        continue;
      }
      awaiting = false;
      continue;
    }
    const found = resolve(token, spec.own) ?? resolve(token, spec.globals);
    if (!found) continue;
    const [value, used] = consume(token, tokens[i + 1], found);
    i += used;
    if (value !== undefined) got[found.flag.name] = value;
  }
  return {
    command, session: got.session?.trim() || null, fork: TRUE_WORDS.has(got.fork), continued: TRUE_WORDS.has(got.continue),
    server: got.server ?? null, worktree: command === "run" ? got.worktree ?? null : null,
  };
}

// writesSessions(args) → whether a neighbour whose args ps printed as this text may write sessions
// of its folder: ps joins the words with spaces, so a word holding one can't be told from two, and
// only a subcommand that writes none, right after the program word, says it doesn't.
export function writesSessions(args) {
  const words = String(args ?? "").split(" ").filter(Boolean);
  return !(words.length > 1 && COMMANDS.has(words[1]) && !WRITES.has(words[1]));
}

// targetOf(asked) → { named, continued }: the session argvOf's flags name ("" for none) and whether
// the folder's newest one is continued. A fork is a new session: neither.
function targetOf(asked) {
  if (asked.command === null) return asked.continued ? { named: "", continued: true } : { named: asked.session ?? "", continued: false };
  if (asked.command !== "mini" && asked.command !== "run") return { named: "", continued: false };
  if (asked.fork) return { named: "", continued: false };
  return asked.session ? { named: asked.session, continued: false } : { named: "", continued: asked.continued };
}

// elsewhereOf(asked) → the flag that keeps the session out of this database or folder, else null.
function elsewhereOf(asked) {
  if (asked.server !== null) return "--server";
  return asked.worktree !== null ? "--worktree" : null;
}

// Run as `sh -c FIND_SCRIPT sh <pid>`: "@@none" when the process is gone, else "@@procs" and a line per
// OpenCode process of this user (pid among them): "pid<TAB>elapsed seconds<TAB>folder<TAB>args", the
// folder lsof's, "" when lsof names none. A process is OpenCode's when its program's name is
// opencode. ps failing otherwise is a failure (exit 4), lsof missing too (exit 3).
export const FIND_SCRIPT = [
  "pid=$1",
  "LC_ALL=C; export LC_ALL",
  "out=$(ps -o etime= -p \"$pid\" 2>&1); r=$?",
  "if [ $r -ne 0 ]; then",
  "  if [ $r -eq 1 ] && [ -z \"$out\" ]; then echo '@@none'; exit 0; fi",
  "  echo \"ps: $out (exit $r)\" >&2; exit 4",
  "fi",
  "command -v lsof >/dev/null 2>&1 || { echo 'lsof is not found' >&2; exit 3; }",
  "all=$(ps -U \"$(id -u)\" -o pid=,comm= 2>&1) || { echo \"ps: $all\" >&2; exit 4; }",
  "pids=$(printf '%s\\n' \"$all\" | awk -v me=\"$pid\" '{ p = $1; $1 = \"\"; sub(/^ +/, \"\"); n = $0; sub(/.*\\//, \"\", n); if (n == \"opencode\" || p == me) print p }' | sort -u | paste -sd, -)",
  "[ -n \"$pids\" ] || pids=$pid",
  // lsof exits 1 when one of the processes ended meanwhile: what it prints is still read, and a
  // process it names no folder for gets an empty one.
  "cwds=$(lsof -a -d cwd -p \"$pids\" -Fpn 2>/dev/null)",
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

// procsOf(stdout) → [{ pid, seconds, cwd, args }] of FIND_SCRIPT's lines, null for "@@none",
// undefined for anything else. args: the text ps prints (writesSessions).
export function procsOf(stdout) {
  const lines = String(stdout ?? "").split("\n");
  if (lines[0] === "@@none") return null;
  if (lines[0] !== "@@procs") return undefined;
  return lines.slice(1).filter(Boolean).map((line) => {
    const [pid, seconds, cwd, args = ""] = line.split("\t");
    return { pid: Number(pid), seconds: Number(seconds), cwd: cwd || null, args };
  });
}

// Run as `sh -c QUERY_SCRIPT sh <db> <sql>`: "@@nosqlite" when sqlite3 isn't found, "@@nodb" when the
// database isn't there, else "@@rows" and what the query prints (one JSON line, or nothing). A
// database in a folder that can't be searched fails (exit 5): test -e says no for it too, so the
// nearest folder above it that is there tells "not there" (searchable) from "can't be reached".
export const QUERY_SCRIPT = [
  "db=$1; sql=$2",
  "command -v sqlite3 >/dev/null 2>&1 || { echo '@@nosqlite'; exit 0; }",
  "if [ ! -e \"$db\" ]; then",
  "  up=$db",
  "  while [ ! -e \"$up\" ]; do next=$(dirname \"$up\"); [ \"$next\" = \"$up\" ] && break; up=$next; done",
  "  if [ -d \"$up\" ] && [ ! -x \"$up\" ]; then echo \"cannot search $up\" >&2; exit 5; fi",
  "  echo '@@nodb'; exit 0",
  "fi",
  "echo '@@rows'",
  "exec sqlite3 -init /dev/null -readonly -bail -batch -noheader -list -cmd '.timeout " + BUSY_MS + "' \"$db\" \"$sql\"",
].join("\n");

// An SQL text literal.
const lit = (text) => "'" + String(text).replaceAll("'", "''") + "'";
const int = (v) => (Number.isFinite(v) ? String(Math.floor(v)) : "0");

// familyStamp(id) → an SQL expression of the stamp of the session id (an SQL expression) and its
// family, the sessions a CTE fam(id) holds (it and its sub-agents' sessions, at any depth). Both
// readers take it (opencode-summary.js too), so what one sees changed the other does: the
// session's id and time_updated; the family's count, newest time_updated and token columns' sum
// (OpenCode records usage without touching time_updated, projector.ts applyUsage); and their
// messages' and parts' count, newest time_updated and last seq (a compaction ends, a tool part
// completes, by updating its row alone).
export const familyStamp = (id) => `(SELECT ${id} || ':' || (SELECT time_updated FROM session_v2 WHERE id = ${id}) || ':' || count(*) || ':' || max(v.time_updated)
    || ':' || sum(v.tokens_input + v.tokens_output + v.tokens_reasoning + v.tokens_cache_read + v.tokens_cache_write) FROM session_v2 v WHERE v.id IN (SELECT id FROM fam))
  || ':' || (SELECT count(*) || ':' || coalesce(max(time_updated), 0) || ':' || coalesce(max(seq), -1) FROM session_message WHERE session_id IN (SELECT id FROM fam))
  || ':' || (SELECT count(*) || ':' || coalesce(max(time_updated), 0) FROM session_part WHERE session_id IN (SELECT id FROM fam))`;

// sessionSql({ id, dirs, since, pinned, follow, known }) → the query that picks the session and,
// when its stamp isn't known, reads its values. id: the session the argv names, else ""; dirs: the
// folders a candidate's directory may be; pinned: the session kept for the process (else id),
// standing while it is the named one or a top-level unarchived session of those folders; since:
// the oldest time_updated (ms) a candidate may have; follow: whether a candidate written later
// than the pinned one goes before it. Without a pinned one standing, the named one, else the
// newest candidate. The stamp is familyStamp's. Prints nothing when no session is picked, else one
// JSON object (takeRow's input; same: 1 when the stamp is known).
export function sessionSql({ id = "", dirs = [], since = 0, pinned = "", follow = false, known = "" }) {
  const folders = dirs.length ? dirs.map(lit).join(", ") : "NULL";
  const candidates = `FROM session_v2 WHERE parent_id IS NULL AND time_archived IS NULL AND directory IN (${folders}) AND time_updated >= ${int(since)}`;
  return `WITH kept(id, time_updated) AS (SELECT id, time_updated FROM session_v2 WHERE id = ${lit(pinned || id)}
    AND (id = ${lit(id)} OR (parent_id IS NULL AND time_archived IS NULL AND directory IN (${folders})))),
  pick(id) AS (SELECT coalesce(
    CASE WHEN ${follow ? 1 : 0} THEN (SELECT id ${candidates} AND time_updated > (SELECT time_updated FROM kept) ORDER BY time_updated DESC, id DESC LIMIT 1) END,
    (SELECT id FROM kept),
    CASE WHEN ${lit(id)} <> '' THEN ${lit(id)} ELSE (SELECT id ${candidates} ORDER BY time_updated DESC, id DESC LIMIT 1) END)),
  s AS (SELECT v.id, v.model, v.revert, v.time_updated FROM session_v2 v JOIN pick ON v.id = pick.id),
  fam(id) AS (SELECT id FROM s UNION SELECT v.id FROM session_v2 v JOIN fam ON v.parent_id = fam.id),
  famv AS (SELECT v.* FROM session_v2 v WHERE v.id IN (SELECT id FROM fam)),
  stamp(text) AS (SELECT ${familyStamp("(SELECT id FROM s)")}),
  bound(seq) AS (SELECT CASE WHEN json_extract(s.revert, '$.messageID') IS NULL THEN 9e18
    ELSE coalesce((SELECT seq FROM session_message WHERE id = json_extract(s.revert, '$.messageID') AND session_id = s.id), -1) END FROM s),
  cut(seq) AS (SELECT coalesce(max(seq), -1) FROM session_message WHERE session_id = (SELECT id FROM s) AND type = 'compaction'
    AND json_extract(data, '$.status') = 'completed' AND seq < (SELECT seq FROM bound)),
  ctx AS (SELECT data FROM session_message WHERE session_id = (SELECT id FROM s) AND type = 'assistant' AND json_type(data, '$.tokens') = 'object'
    AND seq > (SELECT seq FROM cut) AND seq < (SELECT seq FROM bound) ORDER BY seq DESC LIMIT 1),
  last AS (SELECT data FROM session_message WHERE session_id = (SELECT id FROM s) AND type = 'assistant' ORDER BY seq DESC LIMIT 1)
SELECT CASE WHEN (SELECT text FROM stamp) = ${lit(known)} THEN json_object('id', s.id, 'stamp', (SELECT text FROM stamp), 'same', 1)
  ELSE json_object('id', s.id, 'stamp', (SELECT text FROM stamp), 'same', 0,
    'model', json((SELECT json_extract(data, '$.model') FROM last)), 'chosen', json(s.model),
    'at', (SELECT coalesce(json_extract(data, '$.time.completed'), json_extract(data, '$.time.created')) FROM last),
    'context', (SELECT coalesce(json_extract(data, '$.tokens.input'), 0) + coalesce(json_extract(data, '$.tokens.output'), 0)
      + coalesce(json_extract(data, '$.tokens.reasoning'), 0) + coalesce(json_extract(data, '$.tokens.cache.read'), 0)
      + coalesce(json_extract(data, '$.tokens.cache.write'), 0) FROM ctx),
    'contextModel', (SELECT json_extract(data, '$.model.id') FROM ctx),
    'tokens', (SELECT sum(tokens_input + tokens_output + tokens_reasoning + tokens_cache_read + tokens_cache_write) FROM famv)) END
FROM s;`;
}

const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };
const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const str = (v) => (typeof v === "string" && v ? v : null);

// takeRow(row) → what the Agent Section keeps of the session the query read, or null for a row
// of another shape:
//   stamp         the session's and its family's stamp (sessionSql)
//   model         { model, provider } of the last response, else of the session's chosen model,
//                 or null
//   effort        that model's variant (OpenCode's thinking level), null for none or "default"
//   context       OpenCode's context: the tokens of the last response with tokens after the last
//                 completed compaction and before a revert's message (usage in OpenCode's
//                 packages/cli-rs/crates/tui/src/plugins/sidebar_context.rs): input, output,
//                 reasoning, cache read and write; null for none or a sum of 0
//   contextModel  the model of that response, or null with no context
//   at            when the last response completed (else started), ms, or null
//   tokens        the tokens OpenCode counted for the session and its sub-agents' sessions
//                 (session_v2's token columns)
export function takeRow(row) {
  if (!row || typeof row !== "object" || typeof row.stamp !== "string" || typeof row.id !== "string") return null;
  const ref = row.model && typeof row.model === "object" ? row.model : row.chosen && typeof row.chosen === "object" ? row.chosen : null;
  const model = str(ref?.id) ? { model: ref.id, provider: str(ref.providerID) } : null;
  const variant = str(ref?.variant);
  const context = num(row.context) > 0 ? row.context : null;
  return {
    stamp: row.stamp, model, effort: variant === "default" ? null : variant,
    context, contextModel: context === null ? null : str(row.contextModel),
    at: Number.isFinite(row.at) ? row.at : null, tokens: num(row.tokens),
  };
}

// findOpenCodeSession(port, reader, home, pid, argv, kept, now) → { ok: true, session, record?,
// pick, unrecorded? } or { ok: false, msg } (status.recordFailed). Two execs at most: ps and lsof,
// then sqlite3 once; none when the argv tells the session is elsewhere. reader: the agent reader
// table's entry (db); argv: the foreground process's, as Herdr gives it; kept: { pick, id, stamp }
// of the read before for this terminal; now: ms.
//   session     { path, id }: path the database, id the session's; null when none is picked
//   record      takeRow's when the session's stamp changed, else absent (the one kept stands)
//   pick        what the next read goes on from: { pid, since, session, neighbour } (since null
//               while another OpenCode runs in the folder, 0 for --continue: any time; neighbour
//               whether another was seen there since a session was picked, which stops following
//               newer sessions), null when the process is gone or its session is elsewhere
//   unrecorded  why none is picked though one may be written: { why: "crowded", count } with
//               another OpenCode in the folder, { why: "noSqlite" } without sqlite3,
//               { why: "elsewhere", flag } with --server or run's --worktree
// A failed read gives no pick: the caller keeps the one before.
export async function findOpenCodeSession(port, reader, home, pid, argv, kept, now) {
  if (reader?.finds !== "db") return failure(`unknown way ${reader?.finds}`);
  const asked = argvOf(Array.isArray(argv) ? argv.slice(1) : []);
  const elsewhere = elsewhereOf(asked);
  if (elsewhere) return { ok: true, session: null, pick: null, unrecorded: { why: "elsewhere", flag: elsewhere } };
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", FIND_SCRIPT, "sh", String(pid)], { timeout: TIMEOUT });
  } catch (error) {
    return failure(error?.message ?? error);
  }
  if (answer.code !== 0) return failure(answer.stderr || answer.stdout || `exit ${answer.code}`);
  const procs = procsOf(answer.stdout);
  if (procs === undefined) return failure(answer.stdout);
  const me = procs?.find((one) => one.pid === pid);
  if (!me) return { ok: true, session: null, pick: null };
  if (!me.cwd) return failure(`lsof names no folder for ${pid}`);
  const before = kept?.pick?.pid === pid ? kept.pick : null;
  const { named, continued } = targetOf(asked);
  const crowd = procs.filter((one) => one.pid !== pid && one.cwd === me.cwd && writesSessions(one.args));
  // The named session is the first pick, so a neighbour beside it counts from the first read.
  const neighbour = Boolean(before?.neighbour) || (crowd.length > 0 && Boolean(before?.session || named));
  if (crowd.length && !named) return { ok: true, session: null, pick: { pid, since: null, session: before?.session ?? null, neighbour }, unrecorded: { why: "crowded", count: crowd.length + 1 } };
  // ps gives whole seconds: a second more, so a session written in the second the process started
  // counts. A continued session may be older than the process: any time, until a neighbour came.
  const since = before ? before.since ?? now : continued ? 0 : now - (num(me.seconds) + 1) * 1000;
  const db = `${home}/${reader.db}`;
  const sql = sessionSql({ id: named, dirs: [me.cwd], since, pinned: before?.session ?? "", follow: !neighbour, known: kept?.id ? kept.stamp ?? "" : "" });
  try {
    answer = await port.exec("/bin/sh", ["-c", QUERY_SCRIPT, "sh", db, sql], { timeout: TIMEOUT });
  } catch (error) {
    return failure(error?.message ?? error);
  }
  if (answer.code !== 0) return failure(answer.stderr || answer.stdout || `exit ${answer.code}`);
  const out = String(answer.stdout ?? "");
  const pick = { pid, since, session: before?.session ?? null, neighbour };
  if (out.startsWith("@@nosqlite")) return { ok: true, session: null, pick, unrecorded: { why: "noSqlite" } };
  if (out.startsWith("@@nodb")) return { ok: true, session: null, pick };
  if (!out.startsWith("@@rows")) return failure(out);
  const line = out.split("\n").slice(1).find((one) => one.trim());
  if (!line) return { ok: true, session: null, pick };
  const row = parsed(line);
  if (!row || typeof row.id !== "string" || typeof row.stamp !== "string") return failure(line);
  const session = { path: db, id: row.id };
  const next = { pid, since, session: row.id, neighbour };
  // The stamp holds the session's id, so a known one is of the session read before.
  if (row.same === 1) return kept?.id === row.id ? { ok: true, session, pick: next } : failure(line);
  const record = takeRow(row);
  return record ? { ok: true, session, record, pick: next } : failure(line);
}
