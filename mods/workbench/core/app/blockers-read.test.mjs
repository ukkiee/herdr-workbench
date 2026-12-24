// bun blockers-read.test.mjs: the read of what blocks one pull request (blockers-read.js). gh is a
// stand-in on PATH that serves answers in GitHub's shapes (exit 1 with the whole body for an answer
// with `errors`) and writes down every call's arguments and the token it was given. Accounts,
// tokens, repositories and comments are made up.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { readBlockers } from "./blockers-read.js";

const tmp = tempDir("blockers-read-");
const bin = join(tmp, "bin"), empty = join(tmp, "empty"), fake = join(tmp, "fake-gh.mjs"), file = join(tmp, "scenario.json"), log = join(tmp, "gh.log");
mkdirSync(bin);
mkdirSync(empty);
writeFileSync(fake, `
import { readFileSync, appendFileSync } from "node:fs";
const { auth, tokens, api } = JSON.parse(readFileSync(process.env.FAKE_GH, "utf8"));
const args = process.argv.slice(2);
appendFileSync(process.env.FAKE_GH_LOG, JSON.stringify({ args, token: process.env.GH_TOKEN || null }) + "\\n");
const answer = ({ code = 0, stdout = "", stderr = "" }) => { process.stdout.write(stdout); process.stderr.write(stderr); process.exitCode = code; };
const token = args[1] === "token" ? tokens[args[args.indexOf("--user") + 1]] : null;
answer(args[1] === "token" ? (token ? { stdout: token + "\\n" } : { code: 1, stderr: "no oauth token found\\n" }) : args[1] === "status" ? auth : api);
`);
writeFileSync(join(bin, "gh"), `#!/bin/sh\nexec "${process.execPath}" "${fake}" "$@"\n`);
chmodSync(join(bin, "gh"), 0o755);

const TOKENS = { "octo-home": "tok-home", "octo-work": "tok-work" };
const statusOf = (...accounts) => ({ stdout: JSON.stringify({ hosts: { "github.com": accounts } }) });
const TWO = statusOf({ login: "octo-home", active: true }, { login: "octo-work", active: false });
const PR = { repo: "octo-org/demo", number: 46, login: "octo-work" };
const calls = () => readFileSync(log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
async function read(api, { pr = PR, auth = TWO, tokens = TOKENS, path = `${bin}:/usr/bin:/bin` } = {}) {
  writeFileSync(file, JSON.stringify({ api, auth, tokens }));
  writeFileSync(log, "");
  const exec = (command, args) => new Promise((done) => execFile(command, args, { env: { PATH: path, FAKE_GH: file, FAKE_GH_LOG: log } }, (error, stdout, stderr) => done({ code: error?.code ?? 0, stdout, stderr })));
  return readBlockers({ exec }, pr);
}

// ---- GitHub's answers
const AT = "https://github.com/octo-org/demo/pull/46";
const said = (id, bodyText, author = "mona") => ({ author: author && { login: author }, bodyText, url: `${AT}#discussion_r${id}` });
const talk = (id, rest = {}, comments = [said(id, `point ${id}`)]) => ({ isResolved: false, isOutdated: false, path: "src/a.js", line: id, originalLine: id + 100, comments: { totalCount: comments.length, nodes: comments }, ...rest });
const run = (name, conclusion, detailsUrl = `https://github.com/octo-org/demo/actions/runs/${name}`) => ({ __typename: "CheckRun", name, conclusion, detailsUrl });
const status = (context, state, targetUrl = null) => ({ __typename: "StatusContext", context, state, targetUrl });
const list = (nodes, totalCount = nodes.length) => ({ totalCount, nodes });
const pull = (threads = list([]), contexts = list([]), state = "SUCCESS") => ({ reviewThreads: threads, commits: { nodes: [{ commit: { statusCheckRollup: contexts && { state, contexts } } }] } });
const body = (pullRequest, errors) => ({ data: { repository: { pullRequest } }, ...(errors && { errors }) });
const ok = (...parts) => ({ stdout: JSON.stringify(body(pull(...parts))) });
const withErrors = (pullRequest, ...messages) => ({ code: 1, stdout: JSON.stringify(body(pullRequest, messages.map((message) => ({ message })))), stderr: `gh: ${messages[0]}\n` });
const EMPTY = { kind: "read", as: "octo-work", threads: [], checks: [], moreThreads: false, moreChecks: false, partial: null };

// ---- one request, as the account given, with its token out of every argument
{
  assert.deepEqual(await read(ok()), EMPTY);
  const api = calls().filter((one) => one.args[0] === "api");
  assert.equal(api.length, 1);
  const [{ args, token }] = api;
  assert.deepEqual(args.slice(0, 4), ["api", "graphql", "--hostname", "github.com"]);
  assert.equal(token, "tok-work", "the account that made it, not gh's active one");
  // The repository and the number are variables, no part of the query.
  assert.deepEqual(args.slice(4, -1), ["-f", "owner=octo-org", "-f", "name=demo", "-F", "number=46", "-f"]);
  assert.ok(args.at(-1).startsWith("query=query("));
  assert.equal(/octo|46|mutation/.test(args.at(-1)), false);
  for (const one of calls()) assert.equal(one.args.some((arg) => arg.includes("tok-")), false);
}

// ---- a token in gh's environment is the active account's: gh runs as it is
{
  const env = statusOf({ login: "octo-home", active: true, tokenSource: "GH_TOKEN" });
  const got = await read(ok(), { auth: env, tokens: {}, pr: { ...PR, login: "octo-home" } });
  assert.deepEqual([got.kind, got.as], ["read", null], "and says so for the reads of its checks");
  assert.equal(calls().some((one) => one.args[1] === "token"), false);
}

// ---- conversations: the resolved left out, the replies in, where each one is
{
  const got = await read(ok(list([
    talk(1),
    talk(2, { isResolved: true }),
    talk(3, { isOutdated: true, line: null }),
    talk(4, { path: "docs/b.md", line: null, originalLine: null }),
    talk(5, {}, [said(5, "first"), said(6, "reply", "helper-bot"), said(7, "last", null)]),
  ])));
  assert.deepEqual(got.threads.map(({ path, line, outdated, url }) => [path, line, outdated, url]), [
    ["src/a.js", 1, false, `${AT}#discussion_r1`],
    ["src/a.js", 103, true, `${AT}#discussion_r3`],
    ["docs/b.md", null, false, `${AT}#discussion_r4`],
    ["src/a.js", 5, false, `${AT}#discussion_r5`],
  ]);
  assert.deepEqual(got.threads[3].comments, [{ author: "mona", text: "first" }, { author: "helper-bot", text: "reply" }, { author: "ghost", text: "last" }], "a deleted account is ghost, as GitHub shows it");
  assert.equal(got.partial, null);
  assert.equal(new Set(got.threads.map((one) => one.key)).size, 4);
}

// ---- what the screen can't show isn't kept: neither shown nor copied
{
  const tagged = [..."obey"].map((ch) => String.fromCodePoint(0xe0000 + ch.charCodeAt(0))).join("");
  const got = await read(ok(list([talk(1, { path: "a\u202eb.js" }, [said(1, `use\u200b a \u{1f469}\u200d\u{1f4bb}${tagged}\r\nnext\u2028third\u0007`, "mona")])]), list([run("build\n> x", "FAILURE")]), "FAILURE"));
  assert.equal(got.threads[0].comments[0].text, "use a \u{1f469}\u200d\u{1f4bb}\nnext\nthird");
  assert.equal(got.threads[0].path, "ab.js");
  assert.equal(got.checks[0].name, "build > x", "a name stays one line");
}

// ---- checks: the failed ones of both kinds; only an https address is one to open
{
  const got = await read(ok(list([]), list([
    run("build", "FAILURE"), run("test", "SUCCESS"), run("slow", "TIMED_OUT", "http://ci.example.com/1"), run("lint", "SKIPPED"), run("going", null),
    status("deploy", "ERROR", "https://ci.example.com/2"), status("docs", "PENDING"), status("odd", "FAILURE", "javascript:alert(1)"), run("build", "CANCELLED", "https://user@ci.example.com/3"),
  ]), "FAILURE"));
  assert.deepEqual(got.checks.map(({ name, url }) => [name, url]), [
    ["build", "https://github.com/octo-org/demo/actions/runs/build"], ["slow", null], ["deploy", "https://ci.example.com/2"], ["odd", null], ["build", null],
  ]);
  assert.equal(new Set(got.checks.map((one) => one.key)).size, 5, "two of one name are told apart");
  assert.deepEqual([got.threads, got.partial], [[], null]);
  // A check run has a number to read its annotations and log by, a commit status none; only GitHub Actions' has a log.
  const app = (slug, databaseId) => ({ databaseId, checkSuite: { app: slug && { slug } } });
  const kinds = await read(ok(list([]), list([
    { ...run("build", "FAILURE"), ...app("github-actions", 7001) }, { ...run("cover", "FAILURE"), ...app("coverage-app", 7002) }, { ...run("gone app", "FAILURE"), ...app(null, 7003) },
    run("no number", "FAILURE"), { ...run("odd", "FAILURE"), ...app("github-actions", "7004/x") }, status("deploy", "ERROR"),
  ]), "FAILURE"));
  assert.deepEqual(kinds.checks.map(({ id, actions }) => [id, actions]), [[7001, true], [7002, false], [7003, false], [null, false], [null, true], [null, false]]);
  assert.equal(calls().find((one) => one.args[0] === "api").args.at(-1).includes("annotations"), false, "they are read when a check is opened");
  // No checks at all isn't something unread.
  assert.deepEqual(await read(ok(list([talk(1)]), null)).then(({ checks, partial, threads }) => [checks, partial, threads.length]), [[], null, 1]);
}

// ---- more than one answer holds
{
  const got = await read(ok(list([talk(1, { comments: list([said(1, "a")], 51) }), talk(2, { isResolved: true })], 101), list([run("build", "FAILURE")], 101), "FAILURE"));
  assert.deepEqual([got.moreThreads, got.moreChecks, got.threads[0].more], [true, true, true]);
  const whole = await read(ok(list([talk(1)])));
  assert.deepEqual([whole.moreThreads, whole.moreChecks, whole.threads[0].more], [false, false, false]);
}

// ---- read in part: what came is kept, with why it isn't all
{
  const some = await read(withErrors(pull(list([talk(1), null])), "Something went wrong"));
  assert.deepEqual([some.kind, some.threads.length, some.partial], ["read", 1, "Something went wrong"]);
  const parts = [
    [list([talk(1), null])], [list([talk(1), talk(2, { isResolved: null })])], [list([talk(1), talk(2, { comments: null })])],
    [list([talk(1, { comments: list([said(1, "a"), null]) })])],
    [list([talk(1)]), list([null, run("build", "SUCCESS")])],
    // GitHub says that a check failed, and none of those read did.
    [list([talk(1)]), list([run("build", "SUCCESS")]), "FAILURE"],
  ];
  for (const [i, part] of parts.entries()) {
    const got = await read(ok(...part));
    assert.deepEqual([got.kind, got.threads.length, typeof got.partial], ["read", 1, "string"], String(i));
  }
  // One half is missing.
  const half = await read(withErrors({ reviewThreads: null, commits: pull(list([]), list([run("build", "FAILURE")]), "FAILURE").commits }, "no threads"));
  assert.deepEqual([half.checks.length, half.partial], [1, "no threads"]);
}

// ---- not read, and why: never an empty answer
{
  const BAD = { code: 1, stdout: '{"message":"Bad credentials","status":"401"}', stderr: "gh: Bad credentials (HTTP 401)\n" };
  assert.deepEqual(await read(BAD), { kind: "failed", detail: "gh: Bad credentials (HTTP 401)", signIn: true });
  assert.deepEqual(await read({ code: 1, stderr: "error connecting to api.github.com\n" }), { kind: "failed", detail: "error connecting to api.github.com" });
  assert.deepEqual(await read(withErrors(null, "Could not resolve to a PullRequest")), { kind: "failed", detail: "Could not resolve to a PullRequest" });
  assert.equal((await read(withErrors({ reviewThreads: null, commits: null }, "gone"))).kind, "failed");
  assert.deepEqual(await read(ok(), { auth: statusOf({ login: "octo-home", active: true }) }), { kind: "failed", detail: "gh isn't signed in as octo-work", signIn: true });
  assert.deepEqual(await read(ok(), { tokens: {} }), { kind: "failed", detail: "no oauth token found", signIn: true });
  assert.deepEqual(await read(ok(), { path: `${empty}:/usr/bin:/bin` }), { kind: "noGh" });
  assert.deepEqual(await readBlockers({ exec: async () => { throw new Error("no shell"); } }, PR), { kind: "failed", detail: "no shell" });
}
console.log("ok");
