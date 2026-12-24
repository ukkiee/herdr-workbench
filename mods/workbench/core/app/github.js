// What the reads from GitHub share: gh run on this computer as one account, the accounts it is
// signed in with, and the repository a remote address names. Pure but for the exec it is handed:
// tested by github.test.mjs with a stand-in gh.
//
// Only github.com counts as GitHub, and every gh call names it (--hostname): a GH_HOST in
// Herdr's environment would send gh to another server. Another account's token reaches gh
// through its environment, read by the shell from `gh auth token` (GH_SCRIPT): it is never an
// argument, so no process list shows it. gh's active account is never switched.

export const HOST = "github.com";
const GITHUB_HOSTS = ["github.com", "www.github.com", "ssh.github.com"];
// GitHub's own rules for the names: an owner is letters, digits and hyphens, a repository may
// add dots and underscores. Anything else is not put into a request path.
const OWNER = /^[A-Za-z0-9-]+$/;
const REPO = /^[A-Za-z0-9._-]+$/;

// Runs gh with $1 the host and $2 the account (empty: gh's active one), the rest gh's arguments.
// 127: no gh on PATH. 97: that account's token couldn't be read. 4 is gh's own: not signed in.
const AS_ACCOUNT = [
  "command -v gh >/dev/null 2>&1 || exit 127",
  'if [ -n "$2" ]; then token=$(gh auth token --hostname "$1" --user "$2") || exit 97; GH_TOKEN=$token; export GH_TOKEN; fi',
  "shift 2",
];
const GH_SCRIPT = [...AS_ACCOUNT, 'exec gh "$@"'].join("\n");
// The same for the last `bytes` of what gh prints, after an empty line that is still there when nothing was cut.
// A pipe ends with the exit code of its last command, so gh's own goes round it, through 3, to what `code`
// takes; 4 is the script's own output.
const tailScript = (bytes) => [
  ...AS_ACCOUNT,
  "exec 4>&1",
  `code=$({ { echo; gh "$@" 3>&- 4>&-; echo $? >&3; } | tail -c ${bytes} >&4 3>&-; } 3>&1)`,
  'exit "$code"',
].join("\n");
export const NO_GH = 127, NO_TOKEN = 97, SIGNED_OUT = 4;
const GH_TIMEOUT = 20000;

// A check run that ended in one of these fails the checks (GitHub's REST words; GraphQL's are the same in capitals).
export const FAILED_RUNS = ["failure", "timed_out", "cancelled", "action_required", "startup_failure"];

export const firstLine = (text) => String(text ?? "").trim().split("\n")[0].trim();

// ghWords(stderr) → why gh failed: its first line there, or "". A line that starts with "! " is a notice of gh's,
// such as when the token expires, which comes before the reason and on runs that end well too.
export const ghWords = (stderr) => String(stderr ?? "").split("\n").map((line) => line.trim()).find((line) => line && !line.startsWith("! ")) ?? "";

// githubRepo(url) → { owner, name } when the remote address is a repository on github.com, else
// null. Takes the forms git takes: scheme://[user@]host[:port]/owner/name[.git] and the scp-like
// [user@]host:owner/name[.git].
export function githubRepo(url) {
  const text = String(url ?? "").trim();
  let host, path;
  const scheme = text.indexOf("://");
  if (scheme > 0) {
    const rest = text.slice(scheme + 3), slash = rest.indexOf("/");
    if (slash < 0) return null;
    host = rest.slice(0, slash);
    path = rest.slice(slash + 1);
    const port = host.indexOf(":", host.lastIndexOf("@") + 1);
    if (port >= 0) host = host.slice(0, port);
  } else {
    // git reads a colon before any slash as the scp-like form; a slash first is a local path.
    const colon = text.indexOf(":"), slash = text.indexOf("/");
    if (colon <= 0 || (slash >= 0 && slash < colon)) return null;
    host = text.slice(0, colon);
    path = text.slice(colon + 1);
  }
  host = host.slice(host.lastIndexOf("@") + 1).toLowerCase();
  if (!GITHUB_HOSTS.includes(host)) return null;
  let trimmed = path;
  while (trimmed.startsWith("/")) trimmed = trimmed.slice(1);
  while (trimmed.endsWith("/")) trimmed = trimmed.slice(0, -1);
  if (trimmed.endsWith(".git")) trimmed = trimmed.slice(0, -4);
  const parts = trimmed.split("/");
  if (parts.length !== 2 || !OWNER.test(parts[0]) || !REPO.test(parts[1]) || parts[1] === "." || parts[1] === "..") return null;
  return { owner: parts[0], name: parts[1] };
}

// repoName(url) → githubRepo's as "owner/name", or null.
export const repoName = (url) => { const at = githubRepo(url); return at && `${at.owner}/${at.name}`; };

// gh(exec, login, args, { tail }) runs gh as `login` (null: the active account) → { code, stdout, stderr },
// or { unstarted: detail } when the shell couldn't start.
//   tail: only the last so many bytes of stdout, for an answer that may be longer than exec takes. It starts with an
//   empty line when it is whole, else with what is left of the line it was cut in, maybe from the middle of a letter.
export async function gh(exec, login, args, { tail = null } = {}) {
  try {
    return await exec("sh", ["-c", tail === null ? GH_SCRIPT : tailScript(tail), "sh", HOST, login ?? "", ...args], { timeout: GH_TIMEOUT });
  } catch (error) {
    return { unstarted: String(error?.message ?? error) };
  }
}

// The words of one of a GraphQL answer's `errors`, in one line.
export const errorWords = (error) => firstLine(error.message ?? "GraphQL error");

// jsonOf(text) → the value, or null for what isn't JSON.
export function jsonOf(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// refusal(r, login, answer) → why gh's run `r` (gh's) brought nothing to read, { failed, signIn?, gone? }, or null
// when that is for the caller to tell. answer: what it printed, as jsonOf gives it.
//   signIn: true when GitHub answered 401 or gh has no token of the account.
export function refusal(r, login, answer) {
  const fail = (detail, signIn = false) => ({ failed: firstLine(detail), ...(signIn && { signIn }) });
  if (r.unstarted !== undefined) return fail(r.unstarted);
  if (r.code === NO_GH) return { ...fail("gh isn't on PATH"), gone: "noGh" };
  if (r.code === NO_TOKEN) return fail(ghWords(r.stderr) || `gh has no token for ${login}`, true);
  // What GitHub answers in place of data, which gh prints as it came.
  if (typeof answer?.message === "string" && String(answer.status) === "401") return fail(ghWords(r.stderr) || answer.message, true);
  return null;
}

// graphql(exec, login, as, query, vars) → one query as an account: { data, errors, said, why } |
// { failed, signIn?, gone? }.
//   as: the account gh runs as, null for its active one. vars: the query's variables, texts and whole
//   numbers, so that no name is ever read as part of the query.
//   why: the words for an answer without what was asked. said: why gh failed without `errors`, or null.
//   failed, signIn, gone: refusal's.
export async function graphql(exec, login, as, query, vars = {}) {
  // -f hands a value over as text, -F a number as a number.
  const given = Object.entries(vars).flatMap(([name, value]) => [Number.isInteger(value) ? "-F" : "-f", `${name}=${value}`]);
  const r = await gh(exec, as, ["api", "graphql", "--hostname", HOST, ...given, "-f", `query=${query}`]);
  // gh exits 1 for an answer that carries `errors`, and still prints all of it.
  const answer = jsonOf(r.stdout), refused = refusal(r, login, answer);
  if (refused) return refused;
  const errors = Array.isArray(answer?.errors) ? answer.errors.filter(Boolean) : [];
  const said = !errors.length && r.code !== 0 ? ghWords(r.stderr) || `gh exited ${r.code}` : null;
  return { data: answer?.data, errors, said, why: errors.length ? errorWords(errors[0]) : said ?? "gh api graphql: no data" };
}

// Where gh says a token came from its environment, which it then uses for the active account.
const FROM_ENV = ["GH_TOKEN", "GITHUB_TOKEN"];

// accountsOf(exec) → the accounts gh is signed in with on github.com, its active one first,
// { logins, active, fromEnv? } | { gone: "noGh" } | { failed: detail }.
// fromEnv: there only when the active account's token is one in gh's environment (true). gh may keep
// none of its own for that account, so only gh run as the active account (login null) has it.
export async function accountsOf(exec) {
  const r = await gh(exec, null, ["auth", "status", "--hostname", HOST, "--json", "hosts"]);
  if (r.unstarted !== undefined) return { failed: r.unstarted };
  if (r.code === NO_GH) return { gone: "noGh" };
  if (r.code !== 0) return { failed: ghWords(r.stderr) || `gh exited ${r.code}` };
  let hosts;
  try {
    hosts = JSON.parse(r.stdout)?.hosts;
  } catch {
    return { failed: "gh auth status: not JSON" };
  }
  const told = Array.isArray(hosts?.[HOST]) ? hosts[HOST] : [];
  const entries = told.filter((one) => typeof one?.login === "string" && one.login);
  // A token in the environment names no account until GitHub is reached: that isn't being signed out.
  const refused = entries.length ? null : told.find((one) => one?.state && one.state !== "success");
  if (refused) return { failed: firstLine(refused.error) || "gh auth status: no account" };
  const first = entries.find((one) => one.active), active = first?.login ?? null;
  const logins = [...(active ? [active] : []), ...entries.map((one) => one.login).filter((login) => login !== active)];
  return { logins, active, ...(FROM_ENV.includes(first?.tokenSource) && { fromEnv: true }) };
}
