// The Status bar's port: what its readers may ask of the outside world, handed in as one
// object so they run in node tests with stand-ins (status-read.js, status-system.js).
//   snapshot() → window() as Herdr gives it ({ platform, visible, active, … }), or null
//   exec(command, args, options) → { code, stdout, stderr }, Herdr's exec
//   readFile(path, options) → text or null, Herdr's readTextFile; null while no reader reads files
//   now() → milliseconds, the clock
//   settings() → the person's choices, or null: which items show, by item id (status-items.js
//                itemShown), and under "accounts" the account folders added and removed,
//                { add, remove } (agent-accounts.js)
//   workspace() → { focused, agents, spaces, terminals }, Herdr's focused(), agents(), spaces()
//                and terminals(); null while nothing reads agents
//   home() → the home folder, Herdr's home(); null while nothing reads agents
//   wait(ms, ring) → stop: the copy's clock (clock.js), which calls ring() about ms from now
//                unless stop() came first; null or left out where nothing waits on it

const MEMBERS = ["snapshot", "exec", "readFile", "now", "settings", "workspace", "home", "wait"];
const OPTIONAL = new Set(["readFile", "workspace", "home", "wait"]);

// statusPort(given) → given, once every member is a function (readFile, workspace, home and
// wait may be null or left out). Throws a
// TypeError naming the member that isn't, before any reader runs with it.
export function statusPort(given) {
  if (!given || typeof given !== "object") throw new TypeError("the Status bar's port is not an object");
  for (const name of MEMBERS) {
    const member = given[name];
    if (typeof member === "function" || ((member === null || member === undefined) && OPTIONAL.has(name))) continue;
    throw new TypeError(`the Status bar's port has no function ${name}`);
  }
  return given;
}
