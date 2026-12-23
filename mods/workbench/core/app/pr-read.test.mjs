// bun pr-read.test.mjs: the PR list's reads (pr-read.js). gh is a stand-in on PATH that serves
// answers in GitHub's shapes (exit 1 with the whole body for an answer with `errors`), of each only
// the fields the query asks for, and writes down every call's arguments and the token it was
// given, so a case can show no token ever is an argument. Accounts, tokens, repositories and titles are made up.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { readPrs, keepPrs, prsDue, PR_LIST_MS, PR_LIST_STUCK_MS } from "./pr-read.js";
import { prModel } from "../domain/pr-list.js";

const tmp = tempDir("pr-read-");
const bin = join(tmp, "bin"), fake = join(tmp, "fake-gh.mjs"), file = join(tmp, "scenario.json");
mkdirSync(bin);
writeFileSync(fake, `
import { readFileSync, appendFileSync } from "node:fs";
const scenario = JSON.parse(readFileSync(process.env.FAKE_GH, "utf8"));
const args = process.argv.slice(2);
const token = process.env.GH_TOKEN || null;
appendFileSync(process.env.FAKE_GH_LOG, JSON.stringify({ args, token }) + "\\n");
// The fields a selection asks for ({ name: its own selection or null }), read from the query's words.
function selection(words) {
  const fields = {};
  for (let word = words.shift(); word && word !== "}"; word = words.shift()) {
    if (word === "...") { words.splice(0, 2); Object.assign(fields, inner(words)); continue; }
    if (words[0] === ":") words.splice(0, 2);
    if (words[0] === "(") while (words.shift() !== ")");
    fields[word] = words[0] === "{" ? inner(words) : null;
  }
  return fields;
}
const inner = (words) => { words.shift(); return selection(words); };
const wordsOf = (query) => query.match(/"[^"]*"|[.]{3}|[A-Za-z_]+|[0-9]+|[^ ]/g);
const asked = (value, fields) => {
  if (Array.isArray(value)) return value.map((one) => asked(one, fields));
  if (value === null || typeof value !== "object" || !fields) return value;
  return Object.fromEntries(Object.keys(fields).filter((name) => name in value).map((name) => [name, asked(value[name], fields[name])]));
};
const answer = ({ code = 0, stdout = "", stderr = "" }) => { process.stdout.write(stdout); process.stderr.write(stderr); process.exitCode = code; };
const tokens = scenario.tokens;
if (args[0] === "auth" && args[1] === "token") {
  const given = (scenario.stored ?? tokens)[args[args.indexOf("--user") + 1]];
  answer(given ? { stdout: given + "\\n" } : { code: 1, stderr: "no oauth token found\\n" });
} else if (args[0] === "auth" && args[1] === "status") {
  answer(scenario.status);
} else if (args[0] === "api" && args[1] === "graphql") {
  const who = Object.keys(tokens).find((login) => tokens[login] === token);
  const query = args.find((one) => one.startsWith("query=")).slice(6);
  const got = (query.includes("viewer") ? scenario.teams : scenario.api)[who] ?? { code: 1, stderr: "stand-in: no answer\\n" };
  if (got.body) got.stdout = JSON.stringify({ ...got.body, ...(got.body.data && { data: asked(got.body.data, inner(wordsOf(query).slice(1))) }) });
  answer(got);
} else answer({ code: 1, stderr: "stand-in: unknown command\\n" });
`);
writeFileSync(join(bin, "gh"), `#!/bin/sh\nexec "${process.execPath}" "${fake}" "$@"\n`);
chmodSync(join(bin, "gh"), 0o755);

const TOKENS = { "octo-home": "gho_FAKEHOMETOKEN1111", "octo-work": "gho_FAKEWORKTOKEN0000" };
const account = (login, active) => ({ state: "success", active, host: "github.com", login });
const hosts = (...accounts) => ({ code: 0, stdout: JSON.stringify({ hosts: accounts.length ? { "github.com": accounts } : {} }) });
const TWO = hosts(account("octo-work", false), account("octo-home", true));

let calls = [], log = "", runs = 0, going = 0, most = 0;
const execWith = (path, token = "") => (cmd, args = [], options = {}) => new Promise((resolve, reject) => {
  calls.push([cmd, ...args]);
  most = Math.max(most, ++going);
  execFile(cmd, args, { env: { ...process.env, PATH: path, GH_TOKEN: token, FAKE_GH: file, FAKE_GH_LOG: log }, timeout: options.timeout }, (err, stdout, stderr) => {
    going--;
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const exec = execWith(`${bin}:/usr/bin:/bin`);
// stored: the tokens gh itself keeps, all of them unless given. teams: what each account's question about
// its teams is answered, none of them unless given.
function scenario(api, status = TWO, tokens = TOKENS, stored = tokens, teams = {}) {
  writeFileSync(file, JSON.stringify({ api, status, tokens, stored, teams }));
  log = join(tmp, `gh-${++runs}.log`);
  writeFileSync(log, "");
  calls = [];
  most = going = 0;
}
const ghCalls = () => readFileSync(log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
const asks = () => ghCalls().filter((one) => one.args[0] === "api").map((one) => one.args.find((a) => a.startsWith("query=")));
const queries = () => asks().filter((one) => !one.includes("viewer"));
const teamQueries = () => asks().filter((one) => one.includes("viewer"));
let now = 1000000;
const read = (options, run = exec) => readPrs({ exec: run, now: () => now }, options);

// ---- GitHub's answers
const node = (number, more = {}) => ({
  number, title: `change ${number}`, url: `https://github.com/octo-org/demo/pull/${number}`, isDraft: false,
  updatedAt: "2026-03-20T10:00:00Z", headRefName: "topic", headRefOid: "a".repeat(40), baseRefName: "main", isCrossRepository: false,
  headRepository: { nameWithOwner: "octo-org/demo" }, repository: { nameWithOwner: "octo-org/demo" }, author: { login: "octo-home", __typename: "User" }, reviewDecision: "APPROVED",
  mergeable: "MERGEABLE", mergeStateStatus: "CLEAN", commits: { nodes: [{ commit: { statusCheckRollup: { state: "SUCCESS" } } }] },
  latestReviews: { nodes: [{ state: "APPROVED", author: { login: "someone" } }] },
  latestOpinionatedReviews: { nodes: [{ state: "CHANGES_REQUESTED", author: { login: "third" } }] },
  reviewThreads: { totalCount: 0, nodes: [] }, ...more,
});
const found = (nodes = [], issueCount = nodes.length) => ({ issueCount, nodes });
const data = (lists = {}) => ({ mine: found(), direct: found(), assigned: found(), requested: found(), reviewed: found(), ...lists });
const ok = (lists) => ({ code: 0, body: { data: data(lists) } });
const withErrors = (body) => ({ code: 1, body, stderr: `gh: ${body.errors[0].message}\n` });
const BAD = { code: 1, stdout: '{"message":"Bad credentials","status":"401"}', stderr: "gh: Bad credentials (HTTP 401)\n" };

// ---- two accounts: one request each, at once, with its own token and never as an argument
{
  scenario({ "octo-home": ok({ mine: found([node(1)]) }), "octo-work": ok({ direct: found([node(2, { author: { login: "someone", __typename: "User" } })]) }) });
  const got = await read({ full: false });
  assert.deepEqual([got.kind, got.full, got.at], ["read", false, now]);
  assert.deepEqual(got.accounts.map((a) => [a.login, a.ok]), [["octo-home", true], ["octo-work", true]], "the active account first");
  assert.deepEqual(Object.keys(got.accounts[0].lists), ["mine", "direct", "assigned"]);
  assert.deepEqual(got.accounts[0].lists.mine, { total: 1, prs: [{
    url: "https://github.com/octo-org/demo/pull/1", number: 1, repo: "octo-org/demo", title: "change 1", branch: "topic", head: "a".repeat(40),
    headRepo: "octo-org/demo", base: "main", fork: false, draft: false, updatedAt: "2026-03-20T10:00:00Z", author: { login: "octo-home", bot: false },
    review: "APPROVED", mergeable: "MERGEABLE", mergeState: "CLEAN", ci: "pass", threads: { open: 0, whole: true },
    reviews: [{ login: "someone", state: "APPROVED" }], opinions: [],
  }] });
  const theirs = got.accounts[1].lists.direct.prs[0];
  assert.equal(theirs.threads, null, "no threads on other people's lists");
  assert.deepEqual([theirs.reviews, theirs.opinions], [[], [{ login: "third", state: "CHANGES_REQUESTED" }]]);

  const api = ghCalls().filter((one) => one.args[0] === "api");
  assert.equal(api.length, 2);
  assert.deepEqual(api.map((one) => one.token).sort(), Object.values(TOKENS).sort());
  for (const one of api) assert.deepEqual(one.args.slice(0, 4), ["api", "graphql", "--hostname", "github.com"]);
  for (const one of ghCalls()) for (const token of Object.values(TOKENS)) assert.ok(!one.args.some((a) => a.includes(token)), "gh's arguments hold no token");
  for (const call of calls) for (const token of Object.values(TOKENS)) assert.ok(!call.some((a) => a.includes(token)), "no exec argument holds a token");
  assert.ok(!ghCalls().some((one) => one.args[1] === "switch"), "the active account is never switched");
  assert.equal(most, 2, "the accounts are read at once");

  const [query] = queries();
  for (const search of [
    "is:pr is:open author:@me archived:false sort:updated-desc",
    "is:pr is:open user-review-requested:@me archived:false sort:updated-desc",
    "is:pr is:open assignee:@me -author:@me archived:false sort:updated-desc",
  ]) assert.ok(query.includes(`search(query: "${search}", type: ISSUE, first: 50)`), search);
  assert.equal(query.split("search(").length - 1, 3);
  assert.equal(query.split("reviewThreads(first: 100)").length - 1, 1, "threads are asked of one search");
  assert.ok(query.indexOf("reviewThreads") < query.indexOf("direct:"), "the user's own");
  // Their own by the latest reviews; other people's by the latest approvals and requests for changes.
  const [own, ...others] = query.split(/(?= (?:direct|assigned): search)/);
  assert.ok(own.includes("latestReviews(first: 100)") && !own.includes("latestOpinionatedReviews"), own);
  assert.equal(others.length, 2);
  for (const part of others) assert.ok(part.includes("latestOpinionatedReviews(first: 100)") && !part.includes("latestReviews"), part);

  // A full read adds the team requests and the reviewed ones.
  scenario({ "octo-home": ok(), "octo-work": ok() });
  const full = await read({ full: true });
  assert.deepEqual(Object.keys(full.accounts[0].lists), ["mine", "direct", "assigned", "requested", "reviewed"]);
  for (const search of [
    "is:pr is:open review-requested:@me archived:false sort:updated-desc",
    "is:pr is:open reviewed-by:@me -author:@me archived:false sort:updated-desc",
  ]) assert.ok(queries()[0].includes(search), search);
  assert.equal(queries()[0].split("reviewThreads").length - 1, 1);
}

// ---- the repository a branch is in: a fork's own, and none once the fork was deleted
{
  const fork = { isCrossRepository: true, headRepository: { nameWithOwner: "mona/demo" } };
  scenario({ "octo-home": ok({ mine: found([node(1, fork), node(2, { ...fork, headRepository: null })]) }), "octo-work": ok() });
  const kept = keepPrs(null, await read());
  assert.deepEqual(kept.accounts[0].lists.mine.prs.map((pr) => [pr.repo, pr.fork, pr.headRepo]), [["octo-org/demo", true, "mona/demo"], ["octo-org/demo", true, null]]);
  const [turn] = prModel(kept, { hidden: {}, account: null, now }).groups;
  assert.deepEqual(turn.rows.map((row) => row.headRepo), ["mona/demo", null], "the rows have it too");
}

// ---- no gh, no account, and failures: each its own value
{
  scenario({}, hosts());
  assert.deepEqual(await read(), { kind: "signedOut", at: now });
  assert.deepEqual(await read({}, execWith("/usr/bin:/bin")), { kind: "noGh", at: now });
  scenario({}, { code: 1, stderr: "unknown flag: --json\n" });
  assert.deepEqual(await read(), { kind: "failed", detail: "unknown flag: --json", at: now });
  assert.deepEqual(await read({}, async () => { throw new Error("cannot run sh"); }), { kind: "failed", detail: "cannot run sh", at: now });
}
// One account fails: the other's pull requests are shown, the failed one with its words.
{
  scenario({ "octo-home": ok({ mine: found([node(1)]) }), "octo-work": BAD });
  const got = await read();
  assert.deepEqual(got.accounts[1], { login: "octo-work", ok: false, detail: "gh: Bad credentials (HTTP 401)", signIn: true });
  const m = prModel(keepPrs(null, got), { hidden: {}, account: null, now });
  assert.deepEqual([m.state, m.turn, m.stale], ["shown", 1, true]);
  assert.deepEqual(m.accounts.map((a) => [a.login, a.failed]), [["octo-home", null], ["octo-work", "gh: Bad credentials (HTTP 401)"]]);
}
// Every account fails: a failure, not a list of none. So is an account without a token.
{
  scenario({ "octo-home": BAD }, TWO, { "octo-home": TOKENS["octo-home"] });
  const got = await read();
  assert.deepEqual(got.accounts.map((a) => [a.ok, a.detail]), [[false, "gh: Bad credentials (HTTP 401)"], [false, "no oauth token found"]]);
  const m = prModel(keepPrs(null, got), { hidden: {}, account: null, now });
  assert.deepEqual([m.state, m.detail, m.stale], ["failed", "gh: Bad credentials (HTTP 401)", true]);
  assert.deepEqual([got.accounts, m.accounts].map((list) => list.map((a) => a.signIn)), [[true, true], [true, true]]);
}
// An account signed in by a token in gh's environment alone, which gh keeps no token of: read with that one.
{
  const ENV = { ...account("octo-home", true), tokenSource: "GH_TOKEN" };
  scenario({ "octo-home": ok({ mine: found([node(1)]) }), "octo-work": ok() }, hosts(ENV, account("octo-work", false)), TOKENS, { "octo-work": TOKENS["octo-work"] });
  const got = await read({}, execWith(`${bin}:/usr/bin:/bin`, TOKENS["octo-home"]));
  assert.deepEqual(got.accounts.map((a) => [a.login, a.ok]), [["octo-home", true], ["octo-work", true]]);
  assert.ok(ghCalls().every((one) => !one.args.join(" ").includes("gho_")), "no token is an argument");
}
// A token in the environment that gh couldn't tell the account of, as with no network: a failure, which
// keeps what was read, not an account signed out.
{
  scenario({}, hosts({ state: "error", error: "error connecting to api.github.com", active: true, host: "github.com", login: "", tokenSource: "GH_TOKEN" }));
  assert.deepEqual(await read(), { kind: "failed", detail: "error connecting to api.github.com", at: now });
}
// The sign-in is refused only by GitHub's own answer of 401 or a token gh doesn't have: any other
// failure, whatever its words, isn't one. What was refused is told until a read says otherwise.
{
  const other = [
    { code: 1, stdout: '{"message":"Server Error","status":"502"}', stderr: "gh: Server Error (HTTP 502)\n" },
    { code: 1, stdout: "<html>401 Bad credentials</html>", stderr: "gh: HTTP 401: Bad credentials\n" },
    { code: 1, stdout: '{"status":"401"}', stderr: "gh: HTTP 401\n" },
    withErrors({ data: null, errors: [{ message: "Bad credentials 401" }] }),
  ];
  for (const answer of other) {
    scenario({ "octo-home": ok(), "octo-work": answer });
    const [, work] = (await read()).accounts;
    assert.deepEqual([work.ok, "signIn" in work], [false, false], answer.stdout ?? answer.stderr);
  }
  const told = (kept) => prModel(kept, { hidden: {}, account: null, now }).accounts.map((a) => a.signIn ?? false);
  scenario({ "octo-home": ok(), "octo-work": BAD });
  const refused = keepPrs(null, await read());
  assert.deepEqual(told(refused), [false, true]);
  scenario({}, { code: 1, stderr: "no network\n" });
  assert.deepEqual(told(keepPrs(refused, await read())), [false, false]);
  scenario({ "octo-home": ok(), "octo-work": ok() });
  assert.deepEqual(told(keepPrs(refused, await read())), [false, false]);
}
// An answer without data is the account's failure, in GitHub's words.
for (const body of [{ errors: [{ type: "RATE_LIMITED", message: "API rate limit exceeded" }] }, { data: null, errors: [{ message: "API rate limit exceeded" }] }]) {
  scenario({ "octo-home": withErrors(body), "octo-work": { code: 0, stdout: "<html>" } });
  const got = await read();
  assert.deepEqual(got.accounts.map((a) => [a.ok, a.detail]), [[false, "API rate limit exceeded"], [false, "gh api graphql: no data"]]);
}

// ---- some of the answer missing: what was read, marked as not whole
{
  const SSO = "Resource protected by organization SAML enforcement.";
  const checks = (rollup) => ({ commits: { nodes: [{ commit: { statusCheckRollup: rollup } }] } });
  scenario({
    "octo-home": withErrors({
      data: data({ mine: found([null, node(1, checks(null)), node(2, checks(null))], 3) }),
      errors: [{ message: SSO, path: ["mine", "nodes", 0] }, { message: "no access", path: ["mine", "nodes", 2, "commits", "nodes", 0, "commit", "statusCheckRollup"] }],
    }),
    // A node GitHub leaves out without a word is missing all the same.
    "octo-work": ok({ direct: found([null, node(3)]) }),
  });
  const got = await read();
  const [home, work] = got.accounts;
  assert.deepEqual([home.ok, home.lists.mine.partial, home.lists.mine.total], [true, SSO, 3]);
  assert.deepEqual([home.lists.direct, home.lists.assigned], [{ total: 0, prs: [] }, { total: 0, prs: [] }], "the searches read whole say nothing");
  assert.deepEqual(home.lists.mine.prs.map((p) => [p.number, p.ci]), [[1, "none"], [2, null]], "no checks, and checks not read");
  assert.deepEqual([work.ok, work.lists.direct.partial, work.lists.direct.prs.length], [true, "Some pull requests couldn't be read", 1]);
  const kept = keepPrs(null, got);
  assert.deepEqual(kept.accounts.map((a) => a.failed), [SSO, "Some pull requests couldn't be read"]);
  assert.equal(prModel(kept, { hidden: {}, account: null, now }).stale, true);
}
// Nodes without a github.com address are never listed: the address is opened.
{
  scenario({ "octo-home": ok({ mine: found([node(1, { url: "https://example.com/pull/1" }), {}]) }), "octo-work": ok() });
  assert.deepEqual((await read()).accounts[0].lists.mine.prs, []);
}
// What the fields say: threads left and not all read, a bot, a deleted author.
{
  const threads = (totalCount, ...resolved) => ({ reviewThreads: { totalCount, nodes: resolved.map((isResolved) => ({ isResolved })) } });
  scenario({
    "octo-home": ok({
      mine: found([node(1, threads(3, true, false, false)), node(2, threads(101, true)), node(3, { reviewThreads: null })]),
      direct: found([node(4, { author: { login: "helper", __typename: "Bot" } }), node(5, { author: null })]),
    }),
    "octo-work": ok(),
  });
  const { mine, direct } = (await read()).accounts[0].lists;
  assert.deepEqual(mine.prs.map((p) => p.threads), [{ open: 2, whole: true }, { open: 0, whole: false }, null]);
  assert.deepEqual(direct.prs.map((p) => p.author), [{ login: "helper", bot: true }, { login: "ghost", bot: false }]);
}
// Past 50: the count GitHub gives is kept with the 50 read.
{
  scenario({ "octo-home": ok({ mine: found(Array.from({ length: 50 }, (_, i) => node(i + 1)), 73) }), "octo-work": ok() });
  const kept = keepPrs(null, await read());
  assert.deepEqual([kept.accounts[0].lists.mine.total, kept.accounts[0].lists.mine.prs.length], [73, 50]);
  const m = prModel(kept, { hidden: {}, account: null, now });
  assert.deepEqual([m.turn, m.over], [50, [{ login: "octo-home", list: "mine", total: 73 }]]);
}

// ---- what is kept from read to read
{
  const unknown = { mergeable: "UNKNOWN", mergeStateStatus: "UNKNOWN" };
  scenario({
    "octo-home": ok({ mine: found([node(1), node(2)]), requested: found([node(3)]), reviewed: found([node(4)]) }),
    "octo-work": ok({ mine: found([node(5)]) }),
  });
  const first = keepPrs(null, await read({ full: true }));
  // GitHub still working out the merge: the same head's answer stands, a new head's doesn't.
  scenario({ "octo-home": ok({ mine: found([node(1, unknown), node(2, { ...unknown, headRefOid: "b".repeat(40) })]) }), "octo-work": BAD });
  now += PR_LIST_MS;
  const next = keepPrs(first, await read({ full: false }));
  const [home, work] = next.accounts;
  assert.deepEqual(home.lists.mine.prs.map((p) => [p.mergeable, p.mergeState]), [["MERGEABLE", "CLEAN"], ["UNKNOWN", "UNKNOWN"]]);
  assert.deepEqual([home.lists.requested.prs.length, home.lists.reviewed.prs.length, home.failed], [1, 1, null], "a short read leaves the others");
  assert.deepEqual([work.failed, work.lists.mine.prs[0].number], ["gh: Bad credentials (HTTP 401)", 5], "a failed account keeps what was read");
  assert.equal(next.at, now);
  // The kept answer stands through more than one UNKNOWN.
  scenario({ "octo-home": ok({ mine: found([node(1, unknown)]) }), "octo-work": ok() });
  assert.equal(keepPrs(next, await read()).accounts[0].lists.mine.prs[0].mergeState, "CLEAN");
  // A full read replaces the others too.
  scenario({ "octo-home": ok(), "octo-work": ok() });
  assert.deepEqual(keepPrs(next, await read({ full: true })).accounts[0].lists.requested, { total: 0, prs: [] });
  // A search answered in part keeps what it had and says why, until it is read whole: a read that
  // doesn't make it, or fails, changes neither.
  const some = "Some pull requests couldn't be read";
  const requested = (kept) => [kept.accounts[0].failed, kept.accounts[0].lists.requested.prs.map((p) => p.number)];
  scenario({ "octo-home": ok({ mine: found([node(1)]), requested: found([null, node(6)]) }), "octo-work": ok() });
  const part = keepPrs(first, await read({ full: true }));
  assert.deepEqual(requested(part), [some, [6, 3]]);
  assert.deepEqual(part.accounts[0].lists.mine.prs.map((p) => p.number), [1], "a search read whole drops what it lacks");
  scenario({ "octo-home": ok(), "octo-work": ok() });
  const after = keepPrs(part, await read({ full: false }));
  assert.deepEqual(requested(after), [some, [6, 3]]);
  scenario({ "octo-home": BAD, "octo-work": ok() });
  const failed = keepPrs(after, await read({ full: false }));
  scenario({ "octo-home": ok(), "octo-work": ok() });
  assert.deepEqual(requested(keepPrs(failed, await read({ full: false }))), [some, [6, 3]]);
  assert.deepEqual(requested(keepPrs(after, await read({ full: true }))), [null, []]);

  // The whole read failing keeps every account's lists, each marked: never a count of 0.
  scenario({}, { code: 1, stderr: "no network\n" });
  const down = keepPrs(first, await read());
  assert.deepEqual(down.accounts.map((a) => [a.login, a.failed, a.lists.mine.prs.length]), [["octo-home", "no network", 2], ["octo-work", "no network", 1]]);
  const m = prModel(down, { hidden: {}, account: null, now });
  assert.deepEqual([m.state, m.turn, m.stale], ["shown", 3, true]);
  // A signed-out account is left out, and with none signed in nothing is kept.
  scenario({ "octo-home": ok() }, hosts(account("octo-home", true)));
  assert.deepEqual(keepPrs(first, await read()).accounts.map((a) => a.login), ["octo-home"]);
  scenario({}, hosts());
  assert.deepEqual(keepPrs(first, await read()), { kind: "signedOut", at: now, failed: null, accounts: [] });
}

// ---- an own pull request that closed leaves the lists a short read doesn't ask for again
{
  const own = node(1, { mergeable: "CONFLICTING" }), turn = (kept) => prModel(kept, { hidden: {}, account: null, now }).turn;
  const after = async (before, home, work, full = false) => {
    scenario({ "octo-home": home, "octo-work": work });
    return keepPrs(before, await read({ full }));
  };
  const both = await after(null, ok({ mine: found([own]) }), ok({ reviewed: found([own]) }), true);
  assert.equal(turn(both), 1);
  const closed = await after(both, ok(), ok());
  assert.equal(turn(closed), 0, "its author's search lists it no more");
  assert.equal(turn(await after(closed, BAD, ok())), 0, "nor does it come back when that search fails");
  assert.equal(turn(await after(both, ok(), BAD)), 0, "also in the lists of an account that failed");
  // Not known to have closed: the search failed, may have it past its page, or never listed it.
  assert.equal(turn(await after(both, BAD, ok())), 1);
  assert.equal(turn(await after(both, ok({ mine: found([], 51) }), ok())), 1);
  const unseen = await after(null, ok(), ok({ reviewed: found([own]) }), true);
  assert.equal(turn(await after(unseen, ok(), ok())), 1, "its author's token may not see that repository");
}

// ---- the teams of an account and those each request asks: one more question of a full read
const org = (login, ...teams) => ({ login, teams: { nodes: teams.map(([slug, name]) => ({ slug, name })) } });
const askedTeam = (login, slug, name) => ({ requestedReviewer: { __typename: "Team", slug, name, organization: { login } } });
const PERSON = { requestedReviewer: { __typename: "User" } };
const asking = (number, ...reviewers) => ({ url: node(number).url, reviewRequests: { nodes: reviewers } });
const teamData = (orgs, prs) => ({ viewer: { organizations: orgs && { nodes: orgs } }, requested: prs && { nodes: prs } });
const teamsOk = (orgs, prs) => ({ code: 0, body: { data: teamData(orgs, prs) } });
const SHOP = { key: "octo-org/shop", name: "Shop" }, PAY = { key: "octo-org/pay", name: "Payments" }, CORP = { key: "octo-corp/shop", name: "Shop" };
const url = (number) => node(number).url;
const withTeams = (teams, api = { "octo-home": ok(), "octo-work": ok() }) => scenario(api, TWO, TOKENS, TOKENS, teams);
const HOME_TEAMS = teamsOk([org("octo-org", ["shop", "Shop"], ["pay", "Payments"]), org("octo-corp", ["shop", "Shop"])], [asking(1, askedTeam("octo-org", "shop", "Shop"), PERSON), asking(2, PERSON)]);
{
  // Every team by its organization and slug. People are passed over; a reviewer the token may not see stays, as null.
  withTeams({
    "octo-home": teamsOk([org("octo-org", ["shop", "Shop"], ["pay", "Payments"]), org("octo-corp", ["shop", "Shop"])],
      [asking(1, askedTeam("octo-org", "shop", "Shop"), PERSON, { requestedReviewer: null }, null, askedTeam("octo-corp", "shop", "Shop")), asking(2, PERSON)]),
    "octo-work": teamsOk([], []),
  });
  const got = await read({ full: true });
  assert.deepEqual(got.accounts.map((a) => a.teams), [
    { ok: true, mine: { list: [SHOP, PAY, CORP] }, asked: { list: { [url(1)]: [SHOP, null, null, CORP], [url(2)]: [] } } },
    { ok: true, mine: { list: [] }, asked: { list: {} } },
  ]);
  // One question an account, for its own teams and the requests its full read lists.
  const both = teamQueries();
  assert.equal(both.length, 2);
  for (const login of ["octo-home", "octo-work"]) assert.equal(both.filter((one) => one.includes(`teams(first: 100, userLogins: ["${login}"])`)).length, 1, login);
  for (const one of both) assert.ok(one.includes('search(query: "is:pr is:open review-requested:@me archived:false sort:updated-desc", type: ISSUE, first: 50)'), one);
  assert.ok(ghCalls().every((one) => !one.args.join(" ").includes("gho_")), "no token is an argument");

  // A shorter read doesn't ask, and leaves what was read.
  const kept = keepPrs(null, got);
  assert.deepEqual(kept.accounts[0].teams, { mine: [SHOP, PAY, CORP], asked: { [url(1)]: [SHOP, null, null, CORP], [url(2)]: [] }, failed: null });
  scenario({ "octo-home": ok(), "octo-work": ok() });
  const short = await read({ full: false });
  assert.deepEqual([teamQueries().length, "teams" in short.accounts[0]], [0, false]);
  assert.deepEqual(keepPrs(kept, short).accounts[0].teams, kept.accounts[0].teams);
  // Nor does one that failed as a whole, or whose account did.
  scenario({}, { code: 1, stderr: "no network\n" });
  assert.deepEqual(keepPrs(kept, await read({ full: true })).accounts[0].teams, kept.accounts[0].teams);
  scenario({ "octo-home": BAD, "octo-work": ok() });
  assert.deepEqual(keepPrs(kept, await read()).accounts[0].teams, kept.accounts[0].teams);
  // An account gh no longer has takes its teams with it.
  scenario({ "octo-work": ok() }, hosts(account("octo-work", true)));
  assert.deepEqual(keepPrs(kept, await read()).accounts.map((a) => a.login), ["octo-work"]);
}
// The question failing changes nothing of the account: it isn't a failure of its pull requests. What was read of
// the teams stands, with the reason, until they are read whole.
{
  const SCOPE = "Your token has not been granted the required scopes to execute this query.";
  const REFUSED = withErrors({ errors: [{ type: "INSUFFICIENT_SCOPES", message: SCOPE }] });
  const api = { "octo-home": ok({ requested: found([node(1)]) }), "octo-work": ok() };
  const teamsAfter = async (before, answer) => { withTeams({ "octo-home": answer, "octo-work": teamsOk([], []) }, api); return keepPrs(before, await read({ full: true })); };
  withTeams({ "octo-home": REFUSED, "octo-work": { code: 1, stdout: "<html>", stderr: "gh: HTTP 502\n" } }, api);
  const got = await read({ full: true });
  assert.deepEqual(got.accounts.map((a) => a.teams), [{ ok: false, detail: SCOPE }, { ok: false, detail: "gh: HTTP 502" }]);
  assert.deepEqual(got.accounts.map((a) => [a.ok, a.lists.requested]), [[true, { total: 1, prs: got.accounts[0].lists.requested.prs }], [true, { total: 0, prs: [] }]]);
  const first = keepPrs(null, got);
  assert.deepEqual(first.accounts.map((a) => [a.failed, a.teams]), [[null, { mine: [], asked: {}, failed: SCOPE }], [null, { mine: [], asked: {}, failed: "gh: HTTP 502" }]]);
  assert.equal(prModel(first, { hidden: {}, account: null, now }).stale, false, "the button's number isn't dimmed");

  const whole = await teamsAfter(first, HOME_TEAMS);
  const { mine, asked } = whole.accounts[0].teams;
  assert.deepEqual([mine, asked, whole.accounts[0].teams.failed], [[SHOP, PAY, CORP], { [url(1)]: [SHOP], [url(2)]: [] }, null]);
  assert.deepEqual((await teamsAfter(whole, REFUSED)).accounts[0].teams, { mine, asked, failed: SCOPE });

  // Of an answer with errors, all that came is taken: the half read whole replaces the one before, and what the
  // other half lacks stays.
  const SSO = "Resource protected by organization SAML enforcement.";
  const half = await teamsAfter(whole, withErrors({ data: teamData([org("octo-org", ["pay", "Payments"]), null], [asking(3, askedTeam("octo-org", "pay", "Payments"))]), errors: [{ message: SSO, path: ["viewer", "organizations", "nodes", 1] }] }));
  assert.deepEqual(half.accounts[0].teams, { mine: [PAY, SHOP, CORP], asked: { [url(3)]: [PAY] }, failed: SSO });
  const other = await teamsAfter(whole, withErrors({ data: teamData([org("octo-org", ["pay", "Payments"])], [null, asking(1, askedTeam("octo-org", "pay", "Payments"))]), errors: [{ message: SSO, path: ["requested", "nodes", 0] }] }));
  assert.deepEqual(other.accounts[0].teams, { mine: [PAY], asked: { [url(1)]: [PAY], [url(2)]: [] }, failed: SSO });
  // The account's teams alone couldn't be read: told apart from an account in none.
  withTeams({ "octo-home": withErrors({ data: teamData(null, [asking(1, askedTeam("octo-org", "shop", "Shop"))]), errors: [{ message: SCOPE, path: ["viewer", "organizations"] }] }), "octo-work": teamsOk([null], []) }, api);
  const none = await read({ full: true });
  assert.deepEqual(none.accounts.map((a) => a.teams), [
    { ok: true, mine: { list: [], partial: SCOPE }, asked: { list: { [url(1)]: [SHOP] } } },
    { ok: true, mine: { list: [], partial: "Some teams couldn't be read" }, asked: { list: {} } },
  ]);
}

// ---- a request for changes of the user's still stands after their comment
{
  const commented = { author: { login: "someone", __typename: "User" }, latestReviews: { nodes: [{ state: "COMMENTED", author: { login: "octo-home" } }] },
    latestOpinionatedReviews: { nodes: [{ state: "CHANGES_REQUESTED", author: { login: "octo-home" } }] } };
  scenario({ "octo-home": ok({ reviewed: found([node(1, commented)]) }), "octo-work": ok() });
  const waiting = prModel(keepPrs(null, await read({ full: true })), { hidden: {}, account: null, now }).groups.find((g) => g.id === "waiting");
  assert.deepEqual(waiting.rows.map((row) => [row.number, row.reason.id]), [[1, "author"]]);
}

// ---- a merge GitHub hasn't worked out yet: one read comes after 10 seconds
{
  const unknown = { mergeable: "UNKNOWN", mergeStateStatus: "UNKNOWN" };
  const answers = async (before, lists, options) => {
    scenario({ "octo-home": ok(lists), "octo-work": ok() });
    return keepPrs(before, await read(options));
  };
  // Whether the next read is due `ms` after this one, and not a moment before.
  const dueIn = (kept, ms) => assert.deepEqual([prsDue(kept, kept.at + ms - 1001, null), prsDue(kept, kept.at + ms - 1000, null)], [false, true], `due in ${ms}`);
  now += PR_LIST_MS;
  const first = await answers(null, { mine: found([node(1, unknown)]) });
  dueIn(first, 10000);
  now += 10000;
  const again = await answers(first, { mine: found([node(1, unknown)]) });
  dueIn(again, PR_LIST_MS);
  now += PR_LIST_MS;
  dueIn(await answers(again, { mine: found([node(1, unknown)]) }), PR_LIST_MS);
  // A new head is a new question, and so is a merge that settled and is asked anew.
  now += PR_LIST_MS;
  dueIn(await answers(again, { mine: found([node(1, { ...unknown, headRefOid: "b".repeat(40) })]) }), 10000);
  // A read before the sooner one was due (the popup's) leaves it still to come.
  now += PR_LIST_MS;
  const opened = await answers(null, { mine: found([node(1, unknown)]) });
  now += 2000;
  dueIn(await answers(opened, { mine: found([node(1, unknown)]) }, { full: true }), 10000);
  // Not for a draft or other people's.
  dueIn(await answers(null, { mine: found([node(1, { ...unknown, isDraft: true })]), direct: found([node(2, unknown)]) }), PR_LIST_MS);
  // One taken out of draft is asked about as soon as a new one, whatever its draft was answered.
  const draft = await answers(null, { mine: found([node(1, { ...unknown, isDraft: true })]) });
  now += PR_LIST_MS;
  dueIn(await answers(draft, { mine: found([node(1, unknown)]) }), 10000);
  // A merge worked out before is shown as it was, and asked again just as soon, once.
  const settled = await answers(null, { mine: found([node(1)]) });
  const asks = await answers(settled, { mine: found([node(1, unknown)]) });
  dueIn(asks, 10000);
  assert.equal(asks.accounts[0].lists.mine.prs[0].mergeState, "CLEAN");
  now += 10000;
  dueIn(await answers(asks, { mine: found([node(1, unknown)]) }), PR_LIST_MS);
  // The sooner read failing doesn't bring another.
  const asked = await answers(null, { mine: found([node(1, unknown)]) });
  now += 10000;
  scenario({}, { code: 1, stderr: "no network\n" });
  dueIn(keepPrs(asked, await read()), PR_LIST_MS);
}

// ---- when to read
{
  const kept = { kind: "noGh", at: 1000, failed: null, accounts: [] };
  assert.equal(prsDue(null, 0, null), true, "nothing read: at once");
  assert.equal(prsDue(kept, 1000 + PR_LIST_MS - 5000, null), false);
  assert.equal(prsDue(kept, 1000 + PR_LIST_MS, null), true);
  assert.equal(prsDue(null, 2000, 1500), false, "not while a read goes");
  assert.equal(prsDue(null, 1500 + PR_LIST_STUCK_MS, 1500), true, "a read going too long is given up");
}

console.log("ok");
