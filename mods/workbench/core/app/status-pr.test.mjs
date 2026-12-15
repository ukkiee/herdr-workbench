// bun status-pr.test.mjs: the Status bar's pr item (status-pr.js). readPr runs against real
// throwaway repositories and a stand-in gh on PATH that serves recorded answers: gh's own
// shapes (an HTTP answer with --include, its exit codes 1 and 4, `gh auth status --json hosts`),
// with made-up accounts, tokens and repositories. The stand-in writes down every call's
// arguments and the token it was given, so a case can show no token ever is an argument.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, readFileSync, realpathSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { makeGit } from "../../adapters/out/git.js";
import { readPr, githubRepo, ciOf, keepPr, prDue, prState, prReason, prKey, PR_MS, PR_STUCK_MS, PR_REASONS } from "./status-pr.js";
import { translator } from "../i18n/i18n.js";

process.env.GIT_CONFIG_GLOBAL = "/dev/null";
process.env.GIT_CONFIG_NOSYSTEM = "1";

const tmp = realpathSync(tempDir("status-pr-"));

// ---- githubRepo: the forms git takes for a remote address
{
  const want = { owner: "octo-home", name: "demo" };
  for (const url of [
    "https://github.com/octo-home/demo.git", "https://github.com/octo-home/demo", "https://github.com/octo-home/demo/",
    "https://someone@github.com/octo-home/demo.git", "https://someone:secret@github.com/octo-home/demo.git",
    "ssh://git@github.com/octo-home/demo.git", "ssh://git@ssh.github.com:443/octo-home/demo.git",
    "git@github.com:octo-home/demo.git", "github.com:octo-home/demo", "GitHub.com:octo-home/demo.git\n",
  ]) assert.deepEqual(githubRepo(url), want, url);
  assert.deepEqual(githubRepo("git@github.com:octo-home/my.repo_1.git"), { owner: "octo-home", name: "my.repo_1" });
  for (const url of [
    "git@gitlab.com:octo-home/demo.git", "https://gitlab.com/octo-home/demo", "https://github.example.com/octo-home/demo",
    "/srv/git/demo.git", "../demo", "./a:b", "file:///github.com/octo-home/demo", "https://github.com/octo-home",
    "https://github.com/octo-home/demo/pulls", "https://github.com/octo home/demo", "https://github.com/octo-home/..",
    "https://github.com/octo-home/demo?x=1", "", null,
  ]) assert.equal(githubRepo(url), null, String(url));
}

// ---- ciOf: the checks of a commit, from its check runs and its commit statuses
{
  const runs = (...list) => ({ total: list.length, runs: list });
  const none = { state: "pending", total: 0 };
  assert.equal(ciOf(runs(), none), "none", "GitHub's pending with no statuses is no checks");
  assert.equal(ciOf(runs(["completed", "success"], ["completed", "skipped"], ["completed", "neutral"]), none), "pass");
  assert.equal(ciOf(runs(["completed", "success"], ["in_progress", null]), none), "pending");
  assert.equal(ciOf(runs(["completed", "failure"], ["in_progress", null]), none), "fail", "a failure wins over one still running");
  for (const end of ["timed_out", "cancelled", "action_required", "startup_failure"]) assert.equal(ciOf(runs(["completed", end]), none), "fail", end);
  assert.equal(ciOf(runs(), { state: "success", total: 1 }), "pass");
  assert.equal(ciOf(runs(), { state: "pending", total: 2 }), "pending");
  assert.equal(ciOf(runs(["completed", "success"]), { state: "error", total: 1 }), "fail");
}

// ---- the stand-in gh

const bin = join(tmp, "bin");
mkdirSync(bin);
const fake = join(tmp, "fake-gh.mjs");
writeFileSync(fake, `
import { readFileSync, appendFileSync } from "node:fs";
const scenario = JSON.parse(readFileSync(process.env.FAKE_GH, "utf8"));
const args = process.argv.slice(2);
const token = process.env.GH_TOKEN ?? null;
// The server gh asks: --hostname, else GH_HOST, else github.com (gh help environment).
const flag = args.indexOf("--hostname");
const host = flag >= 0 ? args[flag + 1] : process.env.GH_HOST || "github.com";
appendFileSync(process.env.FAKE_GH_LOG, JSON.stringify({ args, token, host }) + "\\n");
const answer = ({ code = 0, stdout = "", stderr = "" }) => { process.stdout.write(stdout); process.stderr.write(stderr); process.exitCode = code; };
const tokens = scenario.tokens ?? {};
if (args[0] === "auth" && args[1] === "token") {
  const user = args[args.indexOf("--user") + 1], given = tokens[user];
  answer(given ? { stdout: given + "\\n" } : { code: 1, stderr: "no oauth token found for github.com account " + user + "\\n" });
} else if (args[0] === "auth" && args[1] === "status") {
  // --hostname keeps that host's accounts only.
  const given = scenario.status;
  if (flag >= 0 && given?.code === 0) {
    const hosts = JSON.parse(given.stdout).hosts ?? {};
    answer({ ...given, stdout: JSON.stringify({ hosts: host in hosts ? { [host]: hosts[host] } : {} }) + "\\n" });
  } else answer(given);
} else if (args[0] === "api" && host !== "github.com") {
  answer({ code: 1, stderr: 'Get "https://' + host + '/api/v3/": dial tcp: lookup ' + host + ": no such host\\n" });
} else if (args[0] === "api") {
  const who = token ? Object.keys(tokens).find((login) => tokens[login] === token) ?? "?" : "active";
  const paths = scenario.api?.[who] ?? {};
  // The request path: the one argument that is neither a flag nor a flag's value.
  const valued = ["--hostname", "--jq", "--method", "-X"];
  const asked = args.slice(1).find((a, i, rest) => !a.startsWith("-") && !valued.includes(rest[i - 1]));
  // The longest recorded path the request starts with: a page's own answer before its first page's.
  const path = Object.keys(paths).filter((p) => asked.startsWith(p)).sort((a, b) => b.length - a.length)[0];
  answer(path ? paths[path] : { code: 1, stderr: "stand-in: no answer for " + who + " " + asked + "\\n" });
} else answer({ code: 1, stderr: "stand-in: unknown command\\n" });
`);
writeFileSync(join(bin, "gh"), `#!/bin/sh\nexec "${process.execPath}" "${fake}" "$@"\n`);
chmodSync(join(bin, "gh"), 0o755);

// gh's answers, in the shapes it gave (headers cut to the ones read).
const http = (status, words, body) => `HTTP/2.0 ${status} ${words}\nContent-Type: application/json; charset=utf-8\nX-Ratelimit-Remaining: 4999\n\n${body}\n`;
const ok = (data) => ({ code: 0, stdout: http(200, "OK", JSON.stringify(data)) });
const NOT_FOUND = { code: 1, stdout: http(404, "Not Found", '{"message":"Not Found","documentation_url":"https://docs.github.com/rest/pulls/pulls#list-pull-requests","status":"404"}'), stderr: "gh: Not Found (HTTP 404)\n" };
const LIMITED = { code: 1, stdout: http(403, "Forbidden", '{"message":"API rate limit exceeded"}').replace("Remaining: 4999", "Remaining: 0"), stderr: "gh: API rate limit exceeded (HTTP 403)\n" };
const SIGNED_OUT = { code: 4, stderr: "To get started with GitHub CLI, please run:  gh auth login\nAlternatively, populate the GH_TOKEN environment variable with a GitHub API authentication token.\n" };
const OFFLINE = { code: 1, stderr: 'Get "https://api.github.com/repos/octo-home/demo/pulls": dial tcp: lookup api.github.com: no such host\n' };
const account = (login, active) => ({ state: "success", active, host: "github.com", login, tokenSource: "keyring", scopes: "repo", gitProtocol: "https" });
const TWO = { code: 0, stdout: JSON.stringify({ hosts: { "github.com": [account("octo-work", true), account("octo-home", false)] } }) + "\n" };
const TOKENS = { "octo-work": "gho_FAKEWORKTOKEN0000", "octo-home": "gho_FAKEHOMETOKEN1111" };
const pull = (number, state, more = {}) => ({ number, state, draft: false, merged: false, url: `https://github.com/octo-home/demo/pull/${number}`, sha: "a".repeat(40), ...more });
const passing = { "repos/octo-home/demo/commits/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/check-runs": ok({ total: 2, runs: [["completed", "success"], ["completed", "skipped"]] }), "repos/octo-home/demo/commits/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/status": ok({ state: "pending", total: 0 }) };

let calls = [], ghLog = "";
// Herdr's exec on this computer, with `path` as PATH and `more` added to its environment;
// every call written down.
const execWith = (path, more = {}) => (cmd, args = [], options = {}) => new Promise((resolve, reject) => {
  calls.push([cmd, args, options]);
  execFile(cmd, args, { env: { ...process.env, PATH: path, FAKE_GH: join(tmp, "scenario.json"), FAKE_GH_LOG: ghLog, ...more } }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const withGh = execWith(`${bin}:/usr/bin:/bin`);
const noGh = execWith("/usr/bin:/bin");
let runs = 0;
function scenario(given) {
  writeFileSync(join(tmp, "scenario.json"), JSON.stringify({ tokens: TOKENS, ...given }));
  ghLog = join(tmp, `gh-${++runs}.log`);
  writeFileSync(ghLog, "");
  calls = [];
}
const ghCalls = () => readFileSync(ghLog, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
const apiCalls = () => ghCalls().filter((one) => one.args[0] === "api");
// The path a gh api call asked for: what follows --include.
const pathOf = (one) => one.args[one.args.indexOf("--include") + 1];

// ---- repositories

const gitExec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const git = makeGit(gitExec, null);
const raw = (cwd, args) => execFileSync("git", args, {
  cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" },
}).trim();
function repoWith(name, remote) {
  const root = join(tmp, name);
  raw(tmp, ["init", "-q", "-b", "main", root]);
  writeFileSync(join(root, "a.txt"), "a\n");
  raw(root, ["add", "-A"]);
  raw(root, ["commit", "-q", "-m", "a"]);
  if (remote) raw(root, ["remote", "add", "origin", remote]);
  return root;
}
// feat/bar tracks origin's feat/bar-remote: the pull request is asked for under that name.
const tracked = repoWith("tracked", "https://github.com/octo-home/demo.git");
raw(tracked, ["checkout", "-q", "-b", "feat/bar"]);
raw(tracked, ["config", "branch.feat/bar.remote", "origin"]);
raw(tracked, ["config", "branch.feat/bar.merge", "refs/heads/feat/bar-remote"]);
const scp = repoWith("scp", "git@github.com:octo-home/demo.git");
const gitlab = repoWith("gitlab", "git@gitlab.com:octo-home/demo.git");
const bare = repoWith("bare", null);
const detached = repoWith("detached", "https://github.com/octo-home/demo.git");
raw(detached, ["checkout", "-q", "--detach"]);

const PULLS = "repos/octo-home/demo/pulls?head=octo-home%3Afeat%2Fbar-remote&state=all&per_page=10";
const read = (root, exec = withGh, accounts = null) => readPr({ exec, git, root }, accounts);
const noToken = () => {
  for (const one of ghCalls()) for (const t of Object.values(TOKENS)) assert.ok(!one.args.some((a) => a.includes(t)), `gh's arguments hold a token: ${one.args.join(" ")}`);
  for (const [cmd, args] of calls) for (const t of Object.values(TOKENS)) assert.ok(![cmd, ...args].some((a) => String(a).includes(t)), "an exec argument holds a token");
};

// The five reasons the item hides, told apart by gh's exit code and GitHub's status code.
// No GitHub remote: decided from the address alone, without gh.
{
  scenario({});
  assert.deepEqual(await read(gitlab), { kind: "none", reason: "notGithub", args: {} });
  assert.deepEqual(await read(bare), { kind: "none", reason: "notGithub", args: {} }, "no remote at all");
  assert.equal(calls.length, 0, "gh isn't run for a remote not on GitHub");
}
// No gh on PATH: the shell's 127.
{
  scenario({});
  assert.deepEqual(await read(scp, noGh), { kind: "none", reason: "noGh", args: {} });
}
// Signed out: gh's exit code 4.
{
  scenario({ api: { active: { "repos/": SIGNED_OUT } } });
  assert.deepEqual(await read(scp), { kind: "none", reason: "signedOut", args: {} });
}
// Signed in with no account on github.com: refused, then gh lists none.
{
  scenario({ api: { active: { "repos/": NOT_FOUND } }, status: { code: 0, stdout: '{"hosts":{}}\n', stderr: "You are not logged into any GitHub hosts. To log in, run: gh auth login\n" } });
  assert.deepEqual(await read(scp), { kind: "none", reason: "signedOut", args: {} });
}
// No account can read the repository: GitHub's 404 for the active account and for the other one.
{
  scenario({ api: { active: { "repos/": NOT_FOUND }, "octo-home": { "repos/": NOT_FOUND } }, status: TWO });
  assert.deepEqual(await read(tracked), { kind: "none", reason: "noAccess", args: { repo: "octo-home/demo" } });
  assert.deepEqual(apiCalls().map((one) => one.token), [null, TOKENS["octo-home"]], "the active account, then the other one once");
  noToken();
}
// No pull request from the branch: GitHub's empty list.
{
  scenario({ api: { active: { "repos/": ok([]) } } });
  assert.deepEqual(await read(tracked), { kind: "none", reason: "noPr", args: { branch: "feat/bar-remote" } });
  assert.deepEqual(apiCalls().map(pathOf), [PULLS], "asked under the name on the remote, for the owner's branch");
}
// A detached HEAD has no branch to ask for.
{
  scenario({});
  assert.deepEqual(await read(detached), { kind: "none", reason: "noBranch", args: {} });
  assert.equal(calls.length, 0);
}

// The other account: the active one gets 404, gh lists both, the other one reads it. Its token
// goes to gh in the environment: no argument of the shell nor of gh holds it, and gh's active
// account is never switched.
{
  scenario({ api: { active: { "repos/": NOT_FOUND }, "octo-home": { "repos/octo-home/demo/pulls": ok([pull(12, "open")]), ...passing } }, status: TWO });
  const got = await read(tracked);
  assert.deepEqual(got, { kind: "shown", pr: { number: 12, state: "open", ci: "pass", url: "https://github.com/octo-home/demo/pull/12" }, owner: "octo-home", login: "octo-home" });
  assert.deepEqual(apiCalls().map((one) => one.token), [null, TOKENS["octo-home"], TOKENS["octo-home"], TOKENS["octo-home"]]);
  assert.ok(!ghCalls().some((one) => one.args[0] === "auth" && one.args[1] === "switch"));
  assert.ok(calls.every(([cmd]) => cmd === "sh"), "gh only through the shell that reads the token");
  noToken();
  // The next read asks the account that answered first: no gh auth status, no 404 first.
  scenario({ api: { active: { "repos/": NOT_FOUND }, "octo-home": { "repos/octo-home/demo/pulls": ok([pull(12, "open")]), ...passing } }, status: TWO });
  const again = await read(tracked, withGh, { "octo-home": "octo-home" });
  assert.equal(again.kind, "shown");
  assert.deepEqual(ghCalls().filter((one) => one.args[0] === "auth" && one.args[1] === "status"), []);
  assert.deepEqual(apiCalls().map((one) => one.token), [TOKENS["octo-home"], TOKENS["octo-home"], TOKENS["octo-home"]]);
  noToken();
}
// A remembered account gh no longer has: its token can't be read, so the others are asked.
{
  scenario({ api: { "octo-work": { "repos/octo-home/demo/pulls": ok([pull(12, "open")]), ...passing } }, status: TWO, tokens: { "octo-work": TOKENS["octo-work"] } });
  const got = await read(tracked, withGh, { "octo-home": "octo-home" });
  assert.deepEqual([got.kind, got.login], ["shown", "octo-work"]);
}

// The pull request shown, and its state: an open one before a newer closed one; draft, merged
// and closed by GitHub's fields.
{
  const states = [
    [[pull(30, "closed"), pull(12, "open")], 12, "open"],
    [[pull(12, "open", { draft: true })], 12, "draft"],
    [[pull(12, "closed", { merged: true })], 12, "merged"],
    [[pull(14, "closed"), pull(13, "closed", { merged: true })], 14, "closed"],
  ];
  for (const [list, number, state] of states) {
    scenario({ api: { active: { "repos/octo-home/demo/pulls": ok(list), ...passing } } });
    const got = await read(tracked);
    assert.deepEqual([got.pr.number, got.pr.state, got.login], [number, state, null], state);
  }
  // A pull request whose address is not the repository's is never shown (nor opened).
  scenario({ api: { active: { "repos/octo-home/demo/pulls": ok([pull(12, "open", { url: "https://example.com/pull/12" })]) } } });
  assert.deepEqual(await read(tracked), { kind: "none", reason: "noPr", args: { branch: "feat/bar-remote" } });
}
// The checks: failed, still running; unreadable checks leave the pull request shown, ci null.
{
  const sha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const runs = (...list) => ({ [`repos/octo-home/demo/commits/${sha}/check-runs`]: ok({ total: list.length, runs: list }), [`repos/octo-home/demo/commits/${sha}/status`]: ok({ state: "pending", total: 0 }) });
  scenario({ api: { active: { "repos/octo-home/demo/pulls": ok([pull(12, "open")]), ...runs(["completed", "failure"]) } } });
  assert.equal((await read(tracked)).pr.ci, "fail");
  scenario({ api: { active: { "repos/octo-home/demo/pulls": ok([pull(12, "open")]), ...runs(["queued", null]) } } });
  assert.equal((await read(tracked)).pr.ci, "pending");
  scenario({ api: { active: { "repos/octo-home/demo/pulls": ok([pull(12, "open")]), ...runs() } } });
  assert.equal((await read(tracked)).pr.ci, "none");
  scenario({ api: { active: { "repos/octo-home/demo/pulls": ok([pull(12, "open")]), [`repos/octo-home/demo/commits/${sha}/check-runs`]: OFFLINE } } });
  const got = await read(tracked);
  assert.deepEqual([got.kind, got.pr.ci], ["shown", null]);
}
// GitHub's names ignore case: a remote written in other case than the repository's own name
// still shows its pull request, at the address GitHub gave. Another repository's never.
{
  const own = "https://github.com/Octo-Home/Demo/pull/12";
  scenario({ api: { active: { "repos/octo-home/demo/pulls": ok([pull(12, "open", { url: own })]), ...passing } } });
  const got = await read(tracked);
  assert.deepEqual([got.kind, got.pr?.url], ["shown", own]);
  scenario({ api: { active: { "repos/octo-home/demo/pulls": ok([pull(12, "open", { url: "https://github.com/Octo-Home/Demo-fork/pull/12" })]) } } });
  assert.deepEqual(await read(tracked), { kind: "none", reason: "noPr", args: { branch: "feat/bar-remote" } });
}
// More check runs than one page holds: the later pages are read too, and a failure there fails
// the checks. Runs that couldn't all be read never pass: unknown, unless one read failed.
{
  const sha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", base = `repos/octo-home/demo/commits/${sha}/check-runs?per_page=100`;
  const done = (n, end = "success") => Array.from({ length: n }, () => ["completed", end]);
  const pages = (total, ...list) => Object.fromEntries([
    [base, ok({ total, runs: list[0] })],
    ...list.slice(1).map((runs, i) => [`${base}&page=${i + 2}`, ok({ total, runs })]),
    [`repos/octo-home/demo/commits/${sha}/status`, ok({ state: "pending", total: 0 })],
  ]);
  const ciWith = async (answers) => {
    scenario({ api: { active: { "repos/octo-home/demo/pulls": ok([pull(12, "open")]), ...answers } } });
    return (await read(tracked)).pr.ci;
  };
  assert.equal(await ciWith(pages(150, done(100), [...done(49), ["completed", "failure"]])), "fail", "a failure on the second page");
  assert.deepEqual(apiCalls().map(pathOf).filter((p) => p.includes("check-runs")).sort(), [base, `${base}&page=2`]);
  assert.equal(await ciWith(pages(150, done(100), done(50))), "pass", "every run read and passed");
  assert.equal(await ciWith(pages(150, done(100), [...done(49), ["in_progress", null]])), "pending");
  // The second page not read: unknown, not passed.
  assert.equal(await ciWith({ ...pages(150, done(100)), [`${base}&page=2`]: OFFLINE }), null);
  // More runs than the pages read: unknown, unless one read failed.
  const many = Array.from({ length: 4 }, () => done(100));
  assert.equal(await ciWith(pages(900, done(100), ...many)), null, "runs past the last page read");
  assert.equal(apiCalls().map(pathOf).filter((p) => p.includes("check-runs")).length, 5, "five pages at most");
  assert.equal(await ciWith(pages(900, done(100, "failure"), ...many)), "fail");
  // One page whose count is more than it holds, as a page cut short: never passed.
  assert.equal(ciOf({ total: 150, runs: done(100) }, { state: "pending", total: 0 }), null);
  assert.equal(ciOf({ total: 150, runs: [...done(99), ["queued", null]] }, { state: "pending", total: 0 }), null);
}
// GH_HOST in Herdr's environment (another GitHub server) changes nothing: every gh call names
// github.com, the host the repository was found on.
{
  const elsewhere = execWith(`${bin}:/usr/bin:/bin`, { GH_HOST: "ghe.example.com" });
  scenario({ api: { active: { "repos/octo-home/demo/pulls": ok([pull(12, "open")]), ...passing } } });
  const got = await read(tracked, elsewhere);
  assert.deepEqual([got.kind, got.pr?.ci], ["shown", "pass"]);
  scenario({ api: { active: { "repos/": NOT_FOUND }, "octo-home": { "repos/octo-home/demo/pulls": ok([pull(12, "open")]), ...passing } }, status: TWO });
  assert.equal((await read(tracked, elsewhere)).login, "octo-home");
  const asked = ghCalls().filter((one) => !(one.args[0] === "auth" && one.args[1] === "token"));
  assert.ok(asked.length >= 4);
  for (const one of asked) assert.equal(one.args[one.args.indexOf("--hostname") + 1], "github.com", one.args.join(" "));
  assert.deepEqual([...new Set(ghCalls().map((one) => one.host))], ["github.com"]);
}

// Failures that are no reason to hide: GitHub not reached, the rate limit (not another account's
// turn), a repository git can't read.
{
  scenario({ api: { active: { "repos/": OFFLINE } }, status: TWO });
  assert.deepEqual(await read(tracked), { kind: "failed", detail: 'Get "https://api.github.com/repos/octo-home/demo/pulls": dial tcp: lookup api.github.com: no such host' });
  assert.deepEqual(ghCalls().filter((one) => one.args[0] === "auth"), [], "no other account for a network failure");
  scenario({ api: { active: { "repos/": LIMITED } }, status: TWO });
  assert.deepEqual(await read(tracked), { kind: "failed", detail: "gh: API rate limit exceeded (HTTP 403)" });
  assert.equal(apiCalls().length, 1);
  scenario({});
  const gone = await read(join(tmp, "no-such-folder"));
  assert.equal(gone.kind, "failed");
}

// ---- what the bar keeps, and when it reads
{
  const key = JSON.stringify(["ctx", "/r", "main"]), other = JSON.stringify(["ctx", "/r", "next"]);
  assert.equal(prKey({ repo: null, heads: null, context: "ctx" }), null);
  assert.equal(prKey({ repo: { root: "/r" }, heads: { ok: false }, context: "ctx" }), null);
  assert.equal(prKey({ repo: { root: "/r" }, heads: { ok: true, head: { branch: "main" } }, context: "ctx" }), key);

  assert.equal(prDue(null, null, 0, null), false, "no repository: no read");
  assert.equal(prDue(null, key, 0, null), true, "nothing read for it: at once");
  const shown = { kind: "shown", pr: { number: 12, state: "open", ci: "pass", url: "https://github.com/octo-home/demo/pull/12" }, owner: "octo-home", login: "octo-home" };
  const kept = keepPr(null, key, shown, 1000);
  assert.deepEqual(kept.accounts, { "octo-home": "octo-home" });
  assert.equal(prDue(kept, key, 1000 + PR_MS - 5000, null), false);
  assert.equal(prDue(kept, key, 1000 + PR_MS, null), true, "every PR_MS");
  assert.equal(prDue(kept, other, 1001, null), true, "another branch: at once");
  assert.equal(prDue(kept, other, 2000, 1500), false, "not while a read goes");
  assert.equal(prDue(kept, other, 1500 + PR_STUCK_MS, 1500), true, "a read going too long is given up");

  assert.deepEqual(prState(kept, key), { state: "shown", value: shown.pr });
  assert.deepEqual(prState(kept, other), { state: "none" }, "another branch shows nothing until read");
  assert.equal(prReason(kept, key), null);
  // A failed read keeps the pull request read before, for the same key only.
  const down = keepPr(kept, key, { kind: "failed", detail: "offline" }, 2000);
  assert.deepEqual(prState(down, key), { state: "failed", msg: { key: "status.prFailed", args: { detail: "offline" } }, last: shown.pr });
  assert.deepEqual(down.accounts, { "octo-home": "octo-home" }, "the accounts outlive a failure");
  assert.equal(prState(keepPr(kept, other, { kind: "failed", detail: "offline" }, 2000), other).last, null);
  // Hidden with a reason: its words in both languages, for the Settings popup.
  const hidden = keepPr(kept, other, { kind: "none", reason: "noAccess", args: { repo: "octo-home/demo" } }, 3000);
  assert.deepEqual(prState(hidden, other), { state: "none", why: { key: "status.prNoAccess", args: { repo: "octo-home/demo" } } });
  assert.deepEqual(prReason(hidden, other), { key: "status.prNoAccess", args: { repo: "octo-home/demo" } });
  for (const lang of ["en", "ko"]) {
    const t = translator(lang);
    for (const words of Object.values(PR_REASONS)) assert.ok(!t(words, { repo: "o/r", branch: "b" }).startsWith("status."), `${lang} ${words}`);
  }
  assert.equal(translator("en")(prReason(hidden, other).key, prReason(hidden, other).args), "No signed-in gh account can read octo-home/demo");
}

console.log("ok");
