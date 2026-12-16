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
//   short    its name before an account folder in Today and Accounts ("Claude · ~/.claude")
//   folder   how its account folders' names start under the home: ".claude" finds .claude-work
//   holds    the folders under an account folder that hold its records, at least one of which
//            makes a folder its account folder; a folder the person adds is the first entry's
//            whose holds[0] it has. Each is one ACCOUNTS_SCRIPT reports (agent-accounts.js).
//   remote   whether an agent in a space of another machine is read there
//   limits   where its plan limits are: "account" (claude-limits.js, beside the account folder)
//            or "record" (the session record carries them)
//   summary  whether This session sums its record up (session-helper.js)
//   tagged   whether Today's session rows name it after the time

export const AGENT_READERS = Object.freeze([
  Object.freeze({ key: "claude", app: "claude-code", name: "Claude Code", short: "Claude", folder: ".claude", holds: Object.freeze(["projects", "sessions"]),
    remote: true, limits: "account", summary: true, tagged: false }),
  Object.freeze({ key: "codex", app: "codex", name: "Codex", short: "Codex", folder: ".codex", holds: Object.freeze(["sessions"]),
    remote: false, limits: "record", summary: false, tagged: true }),
]);

// readerByKey(key) → the entry of that key, or null.
export const readerByKey = (key) => AGENT_READERS.find((one) => one.key === key) ?? null;

// readerOf(agent) → the entry a Herdr agent (AgentInfo) is read by: its program's key, else what
// it reported; null for an agent the table doesn't read, or none.
export function readerOf(agent) {
  if (!agent) return null;
  return readerByKey(agent.program?.key) ?? AGENT_READERS.find((one) => one.app === agent.app) ?? null;
}
