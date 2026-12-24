// bun pr-list.test.mjs: the PR list's groups, reasons and counts (pr-list.js), on what keepPrs
// keeps of the reads. Accounts, repositories and titles are made up.
import assert from "node:assert/strict";
import { prModel, prSearch, changedHidden, capHidden, HIDDEN_MAX, PR_GROUPS, PR_LISTS } from "./pr-list.js";

const NOW = Date.parse("2026-03-20T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const at = (ms) => new Date(ms).toISOString();
const pr = (number, more = {}) => ({
  url: `https://github.com/octo-org/demo/pull/${number}`, number, repo: "octo-org/demo", title: `change ${number}`,
  branch: "topic", head: "a".repeat(40), base: "main", fork: false, draft: false, updatedAt: at(NOW - number * 1000),
  author: { login: "octo-home", bot: false }, review: null, mergeable: "MERGEABLE", mergeState: "CLEAN", ci: "pass",
  threads: { open: 0, whole: true }, reviews: [], opinions: [], ...more,
});
// Someone else's: the lists of other people's pull requests read no threads.
const other = (number, more = {}) => pr(number, { author: { login: "someone", bot: false }, threads: null, ...more });
const list = (prs = [], total = prs.length) => ({ total, prs });
const account = (login, lists = {}, failed = null) => ({
  login, failed,
  lists: { mine: list(), direct: list(), assigned: list(), requested: list(), reviewed: list(), ...lists },
});
const keptOf = (...accounts) => ({ kind: "read", at: NOW, failed: null, accounts });
const model = (kept, options = {}) => prModel(kept, { hidden: {}, account: null, now: NOW, ...options });
const group = (m, id) => m.groups.find((one) => one.id === id);
const numbers = (rows) => rows.map((row) => row.number);
// Where the one pull request of a model sits.
const placed = (m) => m.groups.flatMap((g) => [...g.rows, ...g.quiet].map((row) => [g.id, row.reason?.id ?? null, row.tone]));

assert.deepEqual(PR_GROUPS, ["turn", "waiting", "draft", "team", "bot"]);

// ---- the user's own: one reason, the first of the order that holds
{
  const worst = {
    mergeable: "CONFLICTING", mergeState: "DIRTY", ci: "fail", review: "CHANGES_REQUESTED", threads: { open: 3, whole: true },
  };
  const cases = [
    [worst, "turn", "conflict", "bad"],
    [{ ...worst, mergeable: "MERGEABLE", mergeState: "BEHIND" }, "turn", "checks", "bad"],
    [{ ...worst, mergeable: "MERGEABLE", mergeState: "BEHIND", ci: "pass" }, "turn", "changes", "warn"],
    [{ mergeState: "BEHIND", threads: { open: 3, whole: true }, review: "APPROVED" }, "turn", "threads", "warn"],
    [{ mergeState: "BEHIND", review: "APPROVED" }, "turn", "behind", "warn"],
    [{ mergeState: "CLEAN", review: "APPROVED" }, "turn", "ready", "good"],
    [{ mergeState: "BLOCKED", ci: "pending", review: "REVIEW_REQUIRED" }, "waiting", "running", "muted"],
    [{ mergeState: "BLOCKED", review: "REVIEW_REQUIRED" }, "waiting", "review", "muted"],
    [{ mergeState: "BLOCKED", review: "APPROVED" }, "waiting", "blocked", "muted"],
    [{ mergeable: "UNKNOWN", mergeState: "UNKNOWN" }, "waiting", "unknown", "muted"],
    // A conflict GitHub tells by either field.
    [{ mergeable: "CONFLICTING", mergeState: "UNKNOWN" }, "turn", "conflict", "bad"],
    [{ mergeable: "UNKNOWN", mergeState: "DIRTY" }, "turn", "conflict", "bad"],
    // Without a required review GitHub gives no decision: the reviews say it.
    [{ reviews: [{ login: "someone", state: "CHANGES_REQUESTED" }] }, "turn", "changes", "warn"],
    [{ review: "APPROVED", reviews: [{ login: "someone", state: "CHANGES_REQUESTED" }] }, "turn", "ready", "good"],
    // A draft stays a draft whatever fails.
    [{ ...worst, draft: true }, "draft", "draft", "muted"],
  ];
  for (const [more, where, reason, tone] of cases) {
    assert.deepEqual(placed(model(keptOf(account("octo-home", { mine: list([pr(1, more)]) })))), [[where, reason, tone]], JSON.stringify(more));
  }
}
// How many conversations are open is on the row whatever its reason, and none on another person's, which reads none.
{
  const rows = model(keptOf(account("octo-home", { mine: list([pr(1, { mergeState: "DIRTY", threads: { open: 3, whole: true } }), pr(2, { threads: null })]), direct: list([other(3)]) }))).groups.flatMap((one) => one.rows);
  assert.deepEqual(rows.map((row) => [row.number, row.threads]).sort(), [[1, 3], [2, 0], [3, 0]]);
}
// Unresolved conversations come before "ready", with their number.
{
  const m = model(keptOf(account("octo-home", { mine: list([pr(1, { threads: { open: 2, whole: true } })]) })));
  assert.deepEqual(group(m, "turn").rows[0].reason, { id: "threads", n: 2 });
}
// Threads not all read, or not read at all: never "ready".
for (const threads of [{ open: 0, whole: false }, null]) {
  const m = model(keptOf(account("octo-home", { mine: list([pr(1, { threads })]) })));
  assert.deepEqual(placed(m), [["waiting", "unknown", "muted"]], JSON.stringify(threads));
  assert.equal(m.turn, 0);
}

// ---- other people's
{
  const bot = { author: { login: "helper", bot: true } };
  const changes = { opinions: [{ login: "octo-home", state: "CHANGES_REQUESTED" }] };
  const conflict = { mergeable: "CONFLICTING", mergeState: "DIRTY", ci: "fail" };
  const cases = [
    [["direct"], {}, "turn", "asked", "ask"],
    [["assigned"], {}, "turn", "assigned", "ask"],
    [["direct", "assigned"], {}, "turn", "asked", "ask"],
    [["direct"], conflict, "turn", "asked", "ask"],
    [["direct"], bot, "bot", "asked", "ask"],
    [["assigned"], bot, "bot", "assigned", "ask"],
    [["requested"], bot, "bot", null, "muted"],
    [["requested"], {}, "team", null, "muted"],
    [["requested"], conflict, "team", "conflict", "muted"],
    [["reviewed"], changes, "waiting", "author", "muted"],
    [["reviewed", "requested"], changes, "waiting", "author", "muted"],
    [["reviewed", "direct"], changes, "turn", "asked", "ask"],
    [["reviewed", "assigned"], changes, "turn", "assigned", "ask"],
    // Another person's request for changes is not the user's to wait on.
    [["reviewed"], { opinions: [{ login: "third", state: "CHANGES_REQUESTED" }] }],
    [["reviewed"], { opinions: [{ login: "octo-home", state: "APPROVED" }] }],
    [["reviewed"], bot],
  ];
  for (const [names, more, where, reason, tone] of cases) {
    const lists = Object.fromEntries(names.map((name) => [name, list([other(1, more)])]));
    assert.deepEqual(placed(model(keptOf(account("octo-home", lists)))), where ? [[where, reason, tone]] : [], `${names} ${JSON.stringify(more)}`);
  }
}

// ---- one row for a pull request two accounts found: the user's own side wins
{
  // octo-work asked octo-home to review it: listed by both, the user's own.
  const own = pr(7, { author: { login: "octo-work", bot: false } });
  const kept = keptOf(
    account("octo-home", { direct: list([{ ...own, threads: null }]) }),
    account("octo-work", { mine: list([own]) }),
  );
  const m = model(kept);
  assert.deepEqual(placed(m), [["turn", "ready", "good"]]);
  const [row] = group(m, "turn").rows;
  assert.deepEqual([row.mine, row.login, row.logins], [true, "octo-work", ["octo-home", "octo-work"]]);
  assert.equal(m.turn, 1);
  // Its author's own search didn't list it (past its page, or not answered): still the user's.
  // Opinions are read for other people's: a reviewer asked again doesn't hold the user's own back.
  const seen = { ...own, threads: null, review: null, opinions: [{ login: "someone", state: "CHANGES_REQUESTED" }] };
  const only = model(keptOf(account("octo-home", { direct: list([seen]) }), account("octo-work")));
  assert.deepEqual(placed(only), [["waiting", "unknown", "muted"]]);
  assert.deepEqual([group(only, "waiting").rows[0].mine, group(only, "waiting").rows[0].login], [true, "octo-work"]);
}
// Two copies as new: the author's own search says it whatever account comes first, also when neither
// copy has threads.
{
  const own = pr(8, { author: { login: "octo-work", bot: false }, mergeState: "BLOCKED", threads: null, reviews: [{ login: "someone", state: "CHANGES_REQUESTED" }] });
  const home = account("octo-home", { direct: list([{ ...own, reviews: [] }]) }), work = account("octo-work", { mine: list([own]) });
  for (const kept of [keptOf(home, work), keptOf(work, home)]) assert.deepEqual(placed(model(kept)), [["turn", "changes", "warn"]], kept.accounts[0].login);
}
// The account a row of someone else's names: the one asked most directly.
{
  const m = model(keptOf(account("octo-home", { requested: list([other(1)]) }), account("octo-work", { direct: list([other(1)]) })));
  const [row] = group(m, "turn").rows;
  assert.deepEqual([row.login, row.logins, row.mine], ["octo-work", ["octo-home", "octo-work"], false]);
}

// ---- team requests, a group for each of the user's teams
const team = (key, name) => ({ key, name });
const SHOP = team("octo-org/shop", "shop"), PAY = team("octo-org/pay", "Payments"), DOCS = team("octo-corp/docs", "docs"), CORE = team("octo-corp/core", "Core");
// teams: what keepPrs keeps of an account's: its own, and those each pull request (by its number) asks.
const inTeams = (one, mine, asked, failed = null) => ({ ...one, teams: { mine, asked: Object.fromEntries(Object.entries(asked).map(([n, teams]) => [other(Number(n)).url, teams])), failed } });
const requests = (...ns) => ({ requested: list(ns.map((n) => other(n))) });
// The groups of team requests with something in them: [id, numbers].
const teamGroups = (m) => m.groups.slice(3, -1).filter((g) => g.count).map((g) => [g.id, numbers([...g.rows, ...g.quiet])]);
const teamsOf = (m, id) => group(m, id).rows.map((row) => row.teams.map((one) => one.key));
{
  // By name whatever its case, between the drafts and the requests of no known team; a team nothing asks has none.
  const kept = keptOf(inTeams(account("octo-home", requests(1, 2, 3, 4)), [SHOP, PAY, DOCS, CORE], { 1: [SHOP], 2: [DOCS], 3: [PAY], 4: [SHOP] }));
  const m = model(kept);
  assert.deepEqual(m.groups.map((g) => g.id), ["turn", "waiting", "draft", "team:octo-corp/docs", "team:octo-org/pay", "team:octo-org/shop", "team", "bot"]);
  assert.deepEqual(teamGroups(m), [["team:octo-corp/docs", [2]], ["team:octo-org/pay", [3]], ["team:octo-org/shop", [1, 4]]]);
  assert.deepEqual([group(m, "team:octo-org/pay").team, group(m, "team").count, m.turn, m.all], [PAY, 0, 0, 4]);
}
// One that asks two of the user's teams is in the first by name, once, and says both; a team that isn't theirs
// is neither.
{
  const m = model(keptOf(inTeams(account("octo-home", requests(1, 2)), [SHOP, PAY], { 1: [SHOP, CORE, PAY], 2: [CORE, SHOP] })));
  assert.deepEqual(teamGroups(m), [["team:octo-org/pay", [1]], ["team:octo-org/shop", [2]]]);
  assert.deepEqual([teamsOf(m, "team:octo-org/pay"), teamsOf(m, "team:octo-org/shop")], [[["octo-org/pay", "octo-org/shop"]], [["octo-org/shop"]]]);
}
// Two organizations' teams of one name are two groups, by their organization.
{
  const theirs = team("octo-corp/shop", "Shop");
  assert.deepEqual(teamGroups(model(keptOf(inTeams(account("octo-home", requests(1, 2)), [SHOP, theirs], { 1: [SHOP], 2: [theirs] })))),
    [["team:octo-corp/shop", [2]], ["team:octo-org/shop", [1]]]);
}
// None of the user's teams among those asked, as for a parent team or teams that couldn't be read: the only one
// asked, or of several no known one. The reason stands on the group of those, for the accounts that have any there.
{
  const at = (failed, asked, mine = []) => model(keptOf(inTeams(account("octo-home", requests(1)), mine, asked, failed), inTeams(account("octo-work"), [], {}, "HTTP 502")));
  const one = at("no scope", { 1: [CORE] });
  assert.deepEqual([teamGroups(one), teamsOf(one, "team:octo-corp/core"), group(one, "team").failed], [[["team:octo-corp/core", [1]]], [[]], []]);
  assert.deepEqual(teamGroups(at(null, { 1: [CORE] }, [SHOP])), [["team:octo-corp/core", [1]]]);
  const two = at("no scope", { 1: [CORE, DOCS] });
  assert.deepEqual([teamGroups(two), group(two, "team").failed], [[["team", [1]]], [{ login: "octo-home", detail: "no scope" }]]);
  assert.deepEqual([teamGroups(at("offline", {})), teamGroups(at(null, { 1: [] }))], [[["team", [1]]], [["team", [1]]]]);
  assert.deepEqual(group(at(null, { 1: [CORE, DOCS] }), "team").failed, [], "read whole: no reason");
  assert.equal(two.stale, false, "not a failure of the account");
}
// Teams never asked about, as before the first full read.
assert.deepEqual(teamGroups(model(keptOf(account("octo-home", requests(1))))), [["team", [1]]]);
// Two accounts found it: what each knows counts, whatever account the popup is narrowed to.
{
  const kept = keptOf(
    inTeams(account("octo-home", requests(1, 2)), [SHOP], { 1: [SHOP], 2: [CORE, DOCS] }),
    inTeams(account("octo-work", requests(1, 2, 3)), [PAY, DOCS], { 1: [SHOP, PAY], 3: [PAY] }),
  );
  const m = model(kept);
  assert.deepEqual(teamGroups(m), [["team:octo-corp/docs", [2]], ["team:octo-org/pay", [1, 3]]]);
  assert.deepEqual(teamsOf(m, "team:octo-org/pay"), [["octo-org/pay", "octo-org/shop"], ["octo-org/pay"]]);
  assert.deepEqual(teamGroups(model(kept, { account: "octo-home" })), [["team:octo-corp/docs", [2]], ["team:octo-org/pay", [1]]]);
  // A group with nothing of the account shown isn't there.
  assert.deepEqual(model(keptOf(kept.accounts[0], inTeams(account("octo-work", requests(3)), [PAY], { 3: [PAY] })), { account: "octo-home" }).groups.map((g) => g.id).includes("team:octo-org/pay"), false);
}
// An account that lists the request no more says nothing of whom it asks, whatever it was kept saying; its own
// teams still count.
{
  const kept = keptOf(inTeams(account("octo-home"), [SHOP, PAY], { 1: [PAY] }, "HTTP 502"), inTeams(account("octo-work", requests(1)), [], { 1: [SHOP] }));
  assert.deepEqual([teamGroups(model(kept)), teamsOf(model(kept), "team:octo-org/shop")], [[["team:octo-org/shop", [1]]], [["octo-org/shop"]]]);
}
// A reviewer the token may not see (null) may be a team: the only one seen isn't the only one asked.
{
  const m = model(keptOf(inTeams(account("octo-home", requests(1, 2)), [SHOP], { 1: [CORE, null], 2: [null, SHOP] })));
  assert.deepEqual(teamGroups(m), [["team:octo-org/shop", [2]], ["team", [1]]]);
}
// The reason is of the accounts the request came to, not of one that only reviewed it.
{
  const m = model(keptOf(inTeams(account("octo-home", requests(1)), [], { 1: [CORE, DOCS] }), inTeams(account("octo-work", { reviewed: list([other(1)]) }), [], {}, "HTTP 502")));
  assert.deepEqual([teamGroups(m), group(m, "team").failed], [[["team", [1]]], []]);
}
// Only the team requests are divided: a bot's, the user's turn and what they wait on stay where they are, though
// they ask a team too.
{
  const bot = other(1, { author: { login: "helper", bot: true } }), fixing = other(3, { opinions: [{ login: "octo-home", state: "CHANGES_REQUESTED" }] });
  const m = model(keptOf(inTeams(account("octo-home", { requested: list([bot, other(2), fixing, pr(4)]), direct: list([other(2)]), reviewed: list([fixing]) }), [SHOP], { 1: [SHOP], 2: [SHOP], 3: [SHOP], 4: [SHOP] })));
  assert.deepEqual([teamGroups(m), numbers(group(m, "bot").rows), numbers(group(m, "turn").rows), numbers(group(m, "waiting").rows), m.turn], [[], [1], [2, 4], [3], 2]);
  // Each still says the user's teams it asks; their own pull request asks others.
  assert.deepEqual([teamsOf(m, "bot"), teamsOf(m, "turn"), teamsOf(m, "waiting")], [[["octo-org/shop"]], [["octo-org/shop"], []], [["octo-org/shop"]]]);
}

// ---- 14 days without an update: team requests and bots fold, nothing else
{
  const edge = at(NOW - 14 * DAY), past = at(NOW - 14 * DAY - 1000);
  const m = model(keptOf(account("octo-home", {
    requested: list([other(1, { updatedAt: edge }), other(2, { updatedAt: past }), other(3, { updatedAt: past, author: { login: "helper", bot: true } })]),
    direct: list([other(4, { updatedAt: past })]),
    mine: list([pr(5, { updatedAt: past })]),
  })));
  assert.deepEqual([numbers(group(m, "team").rows), numbers(group(m, "team").quiet), group(m, "team").count], [[1], [2], 2]);
  assert.deepEqual(numbers(group(m, "bot").quiet), [3]);
  const divided = model(keptOf(inTeams(account("octo-home", { requested: list([other(1, { updatedAt: edge }), other(2, { updatedAt: past })]) }), [SHOP], { 1: [SHOP], 2: [SHOP] })));
  const { rows, quiet, count } = group(divided, "team:octo-org/shop");
  assert.deepEqual([numbers(rows), numbers(quiet), count], [[1], [2], 2]);
  assert.deepEqual(numbers(group(m, "turn").rows).sort(), [4, 5], "an old turn stays unfolded");
  assert.deepEqual(group(m, "turn").quiet, []);
}
// Rows are the most recently updated first.
{
  const m = model(keptOf(account("octo-home", { mine: list([pr(3), pr(1)]), direct: list([other(2)]) })));
  assert.deepEqual(numbers(group(m, "turn").rows), [1, 2, 3]);
}

// ---- hidden until it changes, and the counts
const two = () => keptOf(
  account("octo-home", { mine: list([pr(1)]), requested: list([other(3)]) }),
  account("octo-work", { direct: list([other(2)]) }),
);
{
  const hidden = { [pr(1).url]: pr(1).updatedAt, [other(2).url]: "2026-01-01T00:00:00Z", [other(3).url]: at(NOW) };
  const m = model(two(), { hidden });
  assert.deepEqual(numbers(group(m, "turn").rows), [2], "1 is put away; 2 changed since");
  assert.equal(m.turn, 1);
  assert.deepEqual(numbers(m.hidden), [1, 3], "3 was hidden at a newer update than this copy's");
  assert.deepEqual(m.accounts, [{ login: "octo-home", count: 0, failed: null }, { login: "octo-work", count: 1, failed: null }]);
}
// The account filter narrows the groups, never the button's count.
{
  const m = model(two(), { account: "octo-home" });
  assert.deepEqual([numbers(group(m, "turn").rows), numbers(group(m, "team").rows), m.turn, m.all], [[1], [3], 2, 3]);
  assert.deepEqual(m.accounts.map((one) => one.count), [2, 1]);
  assert.equal(group(model(two(), { account: "octo-gone" }), "turn").rows.length, 2, "an account gh no longer has: all");
}
// Past a search's 50: every number is of the rows read, and each such search is told of with GitHub's
// own count, the reviewed one too. The account filter narrows them.
{
  const kept = keptOf(
    account("octo-home", { mine: list([pr(1)], 73), direct: list([other(2)], 50), requested: list([other(3)], 51), reviewed: list([], 80) }),
    account("octo-work", { assigned: list([other(4)], 52) }),
  );
  const m = model(kept);
  assert.deepEqual(m.groups.map((g) => [g.id, g.count]), [["turn", 3], ["waiting", 0], ["draft", 0], ["team", 1], ["bot", 0]]);
  assert.equal(m.turn, 3);
  assert.deepEqual(m.accounts.map((one) => one.count), [3, 1]);
  const work = { login: "octo-work", list: "assigned", total: 52 };
  assert.deepEqual(m.over, [
    { login: "octo-home", list: "mine", total: 73 }, { login: "octo-home", list: "requested", total: 51 },
    { login: "octo-home", list: "reviewed", total: 80 }, work,
  ]);
  assert.deepEqual(model(kept, { account: "octo-work" }).over, [work]);
}
// The words of a search name the account they are for.
assert.equal(prSearch("assigned", "octo-work"), "is:pr is:open assignee:octo-work -author:octo-work archived:false sort:updated-desc");
for (const name of PR_LISTS) assert.ok(!prSearch(name, "octo-work").includes("@me") && prSearch(name, "@me").includes("@me"), name);

// ---- whether every account shown was asked for everything, by the lists there are now
{
  const short = account("octo-work");
  delete short.lists.requested;
  delete short.lists.reviewed;
  const kept = keptOf(account("octo-home"), short);
  assert.deepEqual([model(kept).partial, model(kept, { account: "octo-home" }).partial, model(kept, { account: "octo-work" }).partial], [true, false, true]);
  assert.equal(model(keptOf(account("octo-home"), { login: "octo-work", failed: "offline", lists: null })).partial, false, "one that was never read is told of as failed");
}

// ---- states: nothing read, no gh, no account, and failures are never 0 of a good read
{
  const bare = (m) => [m.state, m.detail, m.turn, m.stale];
  assert.deepEqual(bare(model(null)), ["unread", null, 0, false]);
  assert.deepEqual(bare(model({ kind: "noGh", at: NOW, failed: null, accounts: [] })), ["noGh", null, 0, false]);
  assert.deepEqual(bare(model({ kind: "signedOut", at: NOW, failed: null, accounts: [] })), ["signedOut", null, 0, false]);
  assert.deepEqual(bare(model({ kind: "read", at: NOW, failed: "offline", accounts: [] })), ["failed", "offline", 0, true]);
  const down = model(keptOf({ login: "octo-home", failed: "Bad credentials", lists: null }));
  assert.deepEqual(bare(down), ["failed", "Bad credentials", 0, true]);
  assert.deepEqual(down.accounts, [{ login: "octo-home", count: null, failed: "Bad credentials" }], "never read: no count, not one of 0");
  assert.deepEqual(down.groups.map((g) => g.id), PR_GROUPS);
  const one = model(keptOf(account("octo-home", { mine: list([pr(1)]) }), { login: "octo-work", failed: "Bad credentials", lists: null }));
  assert.deepEqual(bare(one), ["shown", null, 1, true]);
  assert.deepEqual(one.accounts.map((a) => [a.count, a.failed]), [[1, null], [null, "Bad credentials"]]);
  const before = model(keptOf(account("octo-home"), account("octo-work", { direct: list([other(2)]) }, "offline")));
  assert.deepEqual(before.accounts.map((a) => a.count), [0, 1], "what was read before it failed is counted");
}

// ---- what a read ends of the hidden list: only the pull requests read with a newer update
{
  const gone = "https://github.com/octo-org/demo/pull/99";
  const hidden = { [pr(1).url]: pr(1).updatedAt, [other(2).url]: "2026-01-01T00:00:00Z", [other(3).url]: at(NOW), [gone]: "2026-01-01T00:00:00Z" };
  assert.deepEqual(changedHidden(hidden, two()), { [other(2).url]: "2026-01-01T00:00:00Z" }, "2 was updated since; 3's copy is older than its entry; 99 isn't listed");
  assert.deepEqual(changedHidden(hidden, null), {});
  assert.deepEqual(changedHidden(hidden, { kind: "signedOut", at: NOW, failed: null, accounts: [] }), {});
  assert.deepEqual(capHidden(hidden, two()), hidden, "few enough: all stay");
}
// No more than HIDDEN_MAX are kept: those listed stay before those not, the newest first.
{
  const day = (n) => at(NOW - n * DAY), url = (n) => `https://github.com/octo-org/old/pull/${n}`;
  const old = Object.fromEntries(Array.from({ length: HIDDEN_MAX + 1 }, (_, i) => [url(i), day(i + 1)]));
  const listed = other(3, { updatedAt: day(900) });
  const kept = keptOf(account("octo-home", { requested: list([listed]) }));
  const left = capHidden({ ...old, [listed.url]: listed.updatedAt }, kept);
  assert.equal(Object.keys(left).length, HIDDEN_MAX);
  assert.ok(listed.url in left, "listed, though the oldest");
  assert.deepEqual([url(HIDDEN_MAX - 2) in left, url(HIDDEN_MAX - 1) in left, url(HIDDEN_MAX) in left], [true, false, false]);
}

console.log("ok");
