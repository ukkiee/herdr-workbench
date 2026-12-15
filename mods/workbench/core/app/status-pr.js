// What the Status bar's pr item shows: the pull request of the branch the Git Section shows,
// its state and its checks, read with gh. Pure but for the exec and git it is handed: tested by
// status-pr.test.mjs with a stand-in gh that serves recorded answers.
//
// gh runs on this computer and names the repository in the request (`gh api repos/<owner>/<name>/…`),
// also for a repository on another machine: the address of its remote, read by git there, names
// it, so the other machine needs no gh and no sign-in. Only github.com counts as GitHub, and
// every gh call names it (--hostname): a GH_HOST in Herdr's environment would send gh to
// another server.
//
// The account: the one that answered last for the repository's owner, else gh's active one. An
// account GitHub turns away (401, 404: a private repository answers 404 to whoever can't see it,
// 403 unless it is the rate limit) gives way to each other account gh is signed in with on
// github.com, once each. Another account's token reaches gh through its environment, read by the
// shell from `gh auth token` (GH_SCRIPT): it is never an argument, so no process list shows it.
// gh's active account is never switched.
//
// readPr(port, accounts) resolves one of, and never rejects:
//   { kind: "shown", pr: { number, state, ci, url }, owner, login }
//      state: "open" | "draft" | "merged" | "closed"; ci: "pass" | "fail" | "pending" | "none",
//      or null when the checks couldn't be read. owner, login: the account that answered for the
//      owner (null: gh's active one), for the next read's `accounts`.
//   { kind: "none", reason, args }   nothing to show, and why: a key of PR_REASONS
//   { kind: "failed", detail }       the read failed: git's or gh's first line
//   port: { exec, git, root }: exec, Herdr's exec on this computer; git, makeGit's runner on the
//     repository's machine (git.js); root, the repository's root there.
//   accounts: { [owner]: login } from earlier reads, or null.

import { readTracking } from "./git-remote.js";

// Each reason the item is hidden, and its words (messages-status.js). The Settings popup shows
// them on the item's row (prReason).
export const PR_REASONS = {
  noGh: "status.prNoGh",
  signedOut: "status.prSignedOut",
  noAccess: "status.prNoAccess",
  notGithub: "status.prNotGithub",
  noPr: "status.prNone",
  noBranch: "status.prNoBranch",
};

// A read every PR_MS while the window shows; at once when the repository or the branch changes.
export const PR_MS = 60000;
// A read still going after this long is given up: the next one may start.
export const PR_STUCK_MS = 2 * 60000;
// A tick a little early still reads: the bar's timer rings every few seconds.
const EARLY_MS = 1000;
const GH_TIMEOUT = 20000;
// How many of the branch's pull requests are looked at, newest first: an open one wins.
const PER_PAGE = 10;

const HOST = "github.com";
const GITHUB_HOSTS = ["github.com", "www.github.com", "ssh.github.com"];
// GitHub's own rules for the names: an owner is letters, digits and hyphens, a repository may
// add dots and underscores. Anything else is not put into a request path.
const OWNER = /^[A-Za-z0-9-]+$/;
const REPO = /^[A-Za-z0-9._-]+$/;

// Runs gh with $1 the host and $2 the account (empty: gh's active one), the rest gh's arguments.
// 127: no gh on PATH. 97: that account's token couldn't be read.
const GH_SCRIPT = [
  "command -v gh >/dev/null 2>&1 || exit 127",
  'if [ -n "$2" ]; then token=$(gh auth token --hostname "$1" --user "$2") || exit 97; GH_TOKEN=$token; export GH_TOKEN; fi',
  "shift 2",
  'exec gh "$@"',
].join("\n");
const NO_GH = 127, NO_TOKEN = 97, SIGNED_OUT = 4;

// What gh keeps of each answer (gh api --jq): the fields read, nothing more.
const PULLS_JQ = "[.[] | {number, state, draft, merged: (.merged_at != null), url: .html_url, sha: .head.sha}]";
const RUNS_JQ = "{total: .total_count, runs: [.check_runs[] | [.status, .conclusion]]}";
const STATUS_JQ = "{state, total: .total_count}";
// A check run that ended in one of these fails the checks.
const FAILED_RUNS = ["failure", "timed_out", "cancelled", "action_required", "startup_failure"];
// GitHub hands at most 100 check runs a page. A commit with more has its later pages read too,
// RUN_PAGES pages in all at most: one more call per page each PR_MS, for the rare commit with
// that many. Runs past them leave the checks unknown (ciOf).
const RUNS_PER_PAGE = 100, RUN_PAGES = 5;

const firstLine = (text) => String(text ?? "").trim().split("\n")[0].trim();
const none = (reason, args = {}) => ({ kind: "none", reason, args });
const failed = (detail) => ({ kind: "failed", detail: firstLine(detail) });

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

// gh's answer with --include: the status line's code, the headers by lower-case name, and the
// body. null when stdout holds no HTTP answer (gh never reached GitHub).
function httpAnswer(stdout) {
  const text = String(stdout ?? "").replace(/\r\n/g, "\n");
  const end = text.indexOf("\n\n");
  if (!text.startsWith("HTTP/") || end < 0) return null;
  const lines = text.slice(0, end).split("\n");
  const status = Number(lines[0].split(" ")[1]);
  if (!Number.isInteger(status)) return null;
  const headers = {};
  for (const line of lines.slice(1)) {
    const colon = line.indexOf(":");
    if (colon > 0) headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
  }
  return { status, headers, body: text.slice(end + 2) };
}

// gh as `login` (null: the active account) → { code, stdout, stderr }, or { unstarted: detail }
// when the shell couldn't start.
async function gh(exec, login, args) {
  try {
    return await exec("sh", ["-c", GH_SCRIPT, "sh", HOST, login ?? "", ...args], { timeout: GH_TIMEOUT });
  } catch (error) {
    return { unstarted: String(error?.message ?? error) };
  }
}

// One GET of the REST API as `login` → { ok, data } | { denied } (this account may not read it)
// | { gone: "noGh" | "signedOut" } | { failed: detail }.
async function api(exec, login, path, jq) {
  const r = await gh(exec, login, ["api", "--hostname", HOST, "--include", path, "--jq", jq]);
  if (r.unstarted !== undefined) return { failed: r.unstarted };
  if (r.code === NO_GH) return { gone: "noGh" };
  if (r.code === SIGNED_OUT) return { gone: "signedOut" };
  if (r.code === NO_TOKEN) return { denied: true };
  const answer = httpAnswer(r.stdout);
  if (r.code === 0 && answer && answer.status >= 200 && answer.status < 300) {
    try {
      return { ok: true, data: JSON.parse(answer.body) };
    } catch {
      return { failed: `gh api ${path}: not JSON` };
    }
  }
  const limited = answer?.status === 403 && answer.headers["x-ratelimit-remaining"] === "0";
  if (answer && !limited && (answer.status === 401 || answer.status === 403 || answer.status === 404)) return { denied: true };
  return { failed: firstLine(r.stderr) || (answer ? `HTTP ${answer.status}` : `gh exited ${r.code}`) };
}

// The accounts gh is signed in with on github.com, its active one first → { logins, active }
// | { gone } | { failed }.
async function accountsOf(exec) {
  const r = await gh(exec, null, ["auth", "status", "--hostname", HOST, "--json", "hosts"]);
  if (r.unstarted !== undefined) return { failed: r.unstarted };
  if (r.code === NO_GH) return { gone: "noGh" };
  if (r.code !== 0) return { failed: firstLine(r.stderr) || `gh exited ${r.code}` };
  let hosts;
  try {
    hosts = JSON.parse(r.stdout)?.hosts;
  } catch {
    return { failed: "gh auth status: not JSON" };
  }
  const entries = Array.isArray(hosts?.[HOST]) ? hosts[HOST].filter((one) => typeof one?.login === "string" && one.login) : [];
  const active = entries.find((one) => one.active)?.login ?? null;
  const logins = [...(active ? [active] : []), ...entries.map((one) => one.login).filter((login) => login !== active)];
  return { logins, active };
}

// The pull request to show of the branch's ones, newest first: an open one, else the newest.
// Only one at the repository's own address: GitHub's names ignore case, so a remote may write
// them in other case than the address GitHub answers with.
function pick(list, name) {
  if (!Array.isArray(list)) return null;
  const prefix = `https://github.com/${name}/pull/`.toLowerCase();
  const good = list.filter((one) => Number.isInteger(one?.number) && typeof one.url === "string" && one.url.toLowerCase().startsWith(prefix));
  const one = good.find((pr) => pr.state === "open") ?? good[0];
  if (!one) return null;
  const state = one.merged ? "merged" : one.state === "closed" ? "closed" : one.draft ? "draft" : "open";
  return { number: one.number, state, url: one.url, sha: typeof one.sha === "string" ? one.sha : null };
}

// ciOf(runs, status) → "fail" | "pending" | "pass" | "none" from the commit's check runs
// ({ total, runs: [[status, conclusion]] }) and its commit statuses ({ state, total }), or null
// (unknown) when fewer runs were read than GitHub counts and none of them failed: a run not
// read may have failed. GitHub answers "pending" for a commit with no statuses at all, so the
// state counts only with some.
export function ciOf(runs, status) {
  const list = Array.isArray(runs?.runs) ? runs.runs : [];
  const statuses = Number(status?.total) > 0;
  if (list.some((one) => FAILED_RUNS.includes(one?.[1])) || (statuses && (status.state === "failure" || status.state === "error"))) return "fail";
  if (Number(runs?.total) > list.length) return null;
  if (list.some((one) => one?.[0] !== "completed") || (statuses && status.state === "pending")) return "pending";
  return list.length || statuses ? "pass" : "none";
}

// The commit's check runs, page after page → { ok, data: { total, runs } } with what was read, or
// the first page's failure. A later page that fails ends the reading: ciOf sees the runs short.
// Past a page with a failed run nothing changes the answer, so nothing more is read.
async function runsOf(exec, login, path) {
  const page = (n) => api(exec, login, `${path}?per_page=${RUNS_PER_PAGE}${n > 1 ? `&page=${n}` : ""}`, RUNS_JQ);
  const first = await page(1);
  if (!first.ok) return first;
  const total = Number(first.data?.total);
  const runs = Array.isArray(first.data?.runs) ? [...first.data.runs] : [];
  const pages = runs.some((one) => FAILED_RUNS.includes(one?.[1])) ? 1 : Math.min(RUN_PAGES, Math.ceil((Number.isFinite(total) ? total : 0) / RUNS_PER_PAGE));
  const later = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => page(i + 2)));
  for (const more of later) {
    if (!more.ok || !Array.isArray(more.data?.runs)) break;
    runs.push(...more.data.runs);
  }
  return { ok: true, data: { total, runs } };
}

export async function readPr({ exec, git, root }, accounts = null) {
  let tracking;
  try {
    tracking = await readTracking(git, root);
  } catch (error) {
    return failed(error?.message ?? error);
  }
  if (!tracking.ok) return failed(tracking.err);
  if (!tracking.branch) return none("noBranch");
  // The branch's pull request is asked for under the name it has on its remote.
  const up = tracking.upstream && tracking.upstream.remote !== "." ? tracking.upstream : null;
  const remote = up ? up.remote : "origin", head = up ? up.branch : tracking.branch;
  const address = await git.read(root, ["remote", "get-url", remote]);
  // git answers 2 for a remote that doesn't exist.
  if (!address.ok) return address.code === 2 ? none("notGithub") : failed(address.err);
  const repo = githubRepo(address.out);
  if (!repo) return none("notGithub");
  const name = `${repo.owner}/${repo.name}`;
  const pulls = `repos/${name}/pulls?head=${encodeURIComponent(`${repo.owner}:${head}`)}&state=all&per_page=${PER_PAGE}`;

  const first = accounts?.[repo.owner] ?? null;
  let login = first, got = await api(exec, first, pulls, PULLS_JQ);
  if (got.gone) return none(got.gone);
  if (got.failed !== undefined) return failed(got.failed);
  if (got.denied) {
    const known = await accountsOf(exec);
    if (known.gone) return none(known.gone);
    if (known.failed !== undefined) return failed(known.failed);
    if (!known.logins.length) return none("signedOut");
    got = null;
    for (const one of known.logins) {
      // The account already asked: the remembered one, or the active one when none was.
      if (one === (first ?? known.active)) continue;
      const tried = await api(exec, one, pulls, PULLS_JQ);
      if (tried.gone === "noGh") return none("noGh");
      if (tried.failed !== undefined) return failed(tried.failed);
      if (tried.ok) { got = tried; login = one; break; }
    }
    if (!got) return none("noAccess", { repo: name });
  }

  const pr = pick(got.data, name);
  if (!pr) return none("noPr", { branch: head });
  let ci = null;
  if (pr.sha) {
    const [runs, status] = await Promise.all([
      runsOf(exec, login, `repos/${name}/commits/${pr.sha}/check-runs`),
      api(exec, login, `repos/${name}/commits/${pr.sha}/status`, STATUS_JQ),
    ]);
    if (runs.ok && status.ok) ci = ciOf(runs.data, status.data);
  }
  return { kind: "shown", pr: { number: pr.number, state: pr.state, ci, url: pr.url }, owner: repo.owner, login };
}

// ---- what the Status bar keeps of the reads

// prKey(widget) → what the pr item belongs to: the folder the widget follows, its repository's
// root and the branch HEAD is on (null when detached); null when no repository was read there.
export function prKey(widget) {
  if (!widget?.repo || !widget.heads?.ok) return null;
  return JSON.stringify([widget.context, widget.repo.root, widget.heads.head?.branch ?? null]);
}

// keepPr(kept, key, result, now) → what the bar keeps after a read for `key`: the result, when
// it came, the pull request shown last for the same key (a failed read shows it dim), and the
// account that answered for each owner.
export function keepPr(kept, key, result, now) {
  const accounts = { ...kept?.accounts };
  if (result.kind === "shown") accounts[result.owner] = result.login;
  const last = result.kind === "shown" ? result.pr : kept?.key === key ? kept.last ?? null : null;
  return { key, at: now, result, last, accounts };
}

// prDue(kept, key, now, busySince) → whether to read for `key` now: never without one or while
// a read younger than PR_STUCK_MS goes; at once when nothing was read for it; else every PR_MS.
export function prDue(kept, key, now, busySince) {
  if (!key) return false;
  if (busySince !== null && busySince !== undefined && now - busySince < PR_STUCK_MS) return false;
  if (kept?.key !== key) return true;
  return now - kept.at >= PR_MS - EARLY_MS;
}

// prState(kept, key) → the pr item's state (status-read.js): shown { value: { number, state,
// ci, url } }; none, with `why` { key, args } when the read said why; failed { msg, last }.
// none until a read for `key` answered.
export function prState(kept, key) {
  const result = key && kept?.key === key ? kept.result : null;
  if (!result) return { state: "none" };
  if (result.kind === "shown") return { state: "shown", value: result.pr };
  if (result.kind === "none") return { state: "none", why: prReason(kept, key) };
  return { state: "failed", msg: { key: "status.prFailed", args: { detail: result.detail } }, last: kept.last ?? null };
}

// prReason(kept, key) → why the pr item is hidden, { key, args } for the Settings popup's line
// (i18n.js), or null when it isn't hidden for a reason of PR_REASONS.
export function prReason(kept, key) {
  const result = key && kept?.key === key ? kept.result : null;
  if (result?.kind !== "none") return null;
  return { key: PR_REASONS[result.reason], args: result.args ?? {} };
}
