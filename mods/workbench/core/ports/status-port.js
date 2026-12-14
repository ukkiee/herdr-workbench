// The Status bar's port: what its readers may ask of the outside world, handed in as one
// object so they run in node tests with stand-ins (status-read.js, status-system.js).
//   snapshot() → window() as Herdr gives it ({ platform, visible, active, … }), or null
//   exec(command, args, options) → { code, stdout, stderr }, Herdr's exec
//   readFile(path, options) → text or null, Herdr's readTextFile; null while no reader reads files
//   now() → milliseconds, the clock
//   settings() → the person's choices of which items show, by id, or null (status-items.js itemShown)

const MEMBERS = ["snapshot", "exec", "readFile", "now", "settings"];
const OPTIONAL = new Set(["readFile"]);

// statusPort(given) → given, once every member is a function (readFile may be null). Throws a
// TypeError naming the member that isn't, before any reader runs with it.
export function statusPort(given) {
  if (!given || typeof given !== "object") throw new TypeError("the Status bar's port is not an object");
  for (const name of MEMBERS) {
    const member = given[name];
    if (typeof member === "function" || (member === null && OPTIONAL.has(name))) continue;
    throw new TypeError(`the Status bar's port has no function ${name}`);
  }
  return given;
}
