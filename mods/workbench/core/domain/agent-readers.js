// The agent reader table: the agents whose records Workbench reads, one entry each, keyed by
// Herdr's program key. Every per-agent rule derives from it: which agent a terminal runs
// (active-session.js agentKind), where its account folders are (agent-accounts.js), how the Agent
// Section reads it (status-agent.js, whose reads are checked against these entries), what This
// session sums up (session-helper.js summaryTarget), and the names the Settings popup, Today and
// Accounts show. An agent Herdr knows with no entry here is followed but never read: the model
// item shows Herdr's name and icon for its program. Pure: tested by agent-readers.test.mjs.
//
//   key      Herdr's Program.key, and the kind every reader's state and the usage index carry
//   app      what the agent reports itself as (AgentInfo.app): found by it too when the person
//            added the program to Herdr's table under another key
//   name     the agent's name ("Claude Code"), for the Settings popup and This session
//   short    its name in Today's session rows, and before an account row's name in Accounts while
//            the agent's icon is missing ("Claude · ~/.claude")
//   folder   how its account folders' names start under the home: ".claude" finds .claude-work;
//            null for an agent read without account folders (ACCOUNT_READERS leaves it out)
//   holds    the folders under an account folder that hold its records, at least one of which
//            makes a folder its account folder; a folder the person adds is the first entry's
//            whose holds[0] it has. Each is one ACCOUNTS_SCRIPT reports (agent-accounts.js).
//   dir      for an agent that writes Pi's session format (pi-session.js), its agent folder under
//            the home, which holds sessions/; else absent
//   db       for an agent that keeps its sessions in one SQLite database (opencode-session.js),
//            that database's path under the home; else absent
//   finds    for an agent read without account folders, how its terminal leads to its record:
//            "tty", by the breadcrumb the agent writes per terminal (dir); "cwd", by the folder and
//            the start of the terminal's process, a guess among the session folder's records
//            (dir, pi-guess.js); "db", the same guess among the database's sessions (db); else
//            absent
//   remote   whether an agent in a space of another machine is read there
//   limits   where its plan limits are: "account" (claude-limits.js, beside the account folder),
//            "record" (the session record carries them), or null when none are read
//   summary  whether This session sums its record up (session-helper.js)
//   tagged   whether Today's session rows name it after the folder's name

export const AGENT_READERS = Object.freeze([
  Object.freeze({ key: "claude", app: "claude-code", name: "Claude Code", short: "Claude", folder: ".claude", holds: Object.freeze(["projects", "sessions"]),
    remote: true, limits: "account", summary: true, tagged: false }),
  Object.freeze({ key: "codex", app: "codex", name: "Codex", short: "Codex", folder: ".codex", holds: Object.freeze(["sessions"]),
    remote: false, limits: "record", summary: true, tagged: true }),
  Object.freeze({ key: "pi", app: "pi", name: "Pi", short: "Pi", folder: null, holds: Object.freeze([]), dir: ".pi/agent", finds: "cwd",
    remote: false, limits: null, summary: true, tagged: false }),
  Object.freeze({ key: "omp", app: "omp", name: "omp", short: "omp", folder: null, holds: Object.freeze([]), dir: ".omp/agent", finds: "tty",
    remote: false, limits: null, summary: true, tagged: false }),
  Object.freeze({ key: "opencode", app: "opencode", name: "OpenCode", short: "OpenCode", folder: null, holds: Object.freeze([]), db: ".local/share/opencode/opencode.db", finds: "db",
    remote: false, limits: null, summary: true, tagged: false }),
]);

// The entries read with account folders: those the account folders (agent-accounts.js), Today and
// Accounts (usage-index.js) go by.
export const ACCOUNT_READERS = Object.freeze(AGENT_READERS.filter((one) => one.folder));

// readerByKey(key) → the entry of that key, or null.
export const readerByKey = (key) => AGENT_READERS.find((one) => one.key === key) ?? null;

// readerOf(agent) → the entry a Herdr agent (AgentInfo) is read by: its program's key, else what
// it reported; null for an agent the table doesn't read, or none.
export function readerOf(agent) {
  if (!agent) return null;
  return readerByKey(agent.program?.key) ?? AGENT_READERS.find((one) => one.app === agent.app) ?? null;
}
