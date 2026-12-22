// bun pr-list.test.mjs: the PR list's groups, reasons and counts (pr-list.js), on what keepPrs
// keeps of the reads. Accounts, repositories and titles are made up.
import assert from "node:assert/strict";
import { prModel, pruneHidden, PR_GROUPS } from "./pr-list.js";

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
// The account a row of someone else's names: the one asked most directly.
{
  const m = model(keptOf(account("octo-home", { requested: list([other(1)]) }), account("octo-work", { direct: list([other(1)]) })));
  const [row] = group(m, "turn").rows;
  assert.deepEqual([row.login, row.logins, row.mine], ["octo-work", ["octo-home", "octo-work"], false]);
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
  const hidden = { [pr(1).url]: pr(1).updatedAt, [other(2).url]: "2026-01-01T00:00:00Z" };
  const m = model(two(), { hidden });
  assert.deepEqual(numbers(group(m, "turn").rows), [2], "1 is put away; 2 changed since");
  assert.equal(m.turn, 1);
  assert.deepEqual(numbers(m.hidden), [1]);
  assert.deepEqual(m.accounts, [{ login: "octo-home", count: 1, failed: null }, { login: "octo-work", count: 1, failed: null }]);
}
// The account filter narrows the groups, never the button's count.
{
  const m = model(two(), { account: "octo-home" });
  assert.deepEqual([numbers(group(m, "turn").rows), numbers(group(m, "team").rows), m.turn], [[1], [3], 2]);
  assert.deepEqual(m.accounts.map((one) => one.count), [2, 1]);
  assert.equal(group(model(two(), { account: "octo-gone" }), "turn").rows.length, 2, "an account gh no longer has: all");
}
// Past a search's 50: told as more, counted in every group's number but the turn's.
{
  const kept = keptOf(
    account("octo-home", { mine: list([pr(1)], 73), direct: list([other(2)], 60), requested: list([other(3)], 51), reviewed: list([], 80) }),
    account("octo-work", { assigned: list([other(4)], 52) }),
  );
  const m = model(kept);
  assert.deepEqual(m.groups.map((g) => [g.id, g.more, g.count]), [["turn", 12, 3], ["waiting", 23, 23], ["draft", 0, 0], ["team", 1, 2], ["bot", 0, 0]]);
  assert.deepEqual([m.turn, group(m, "turn").count], [3, 3], "the button's number is the rows read, the popup's too");
  assert.deepEqual(m.accounts.map((one) => one.count), [3 + 23 + 1, 1]);
  const work = group(model(kept, { account: "octo-work" }), "turn");
  assert.deepEqual([work.count, work.more], [1, 2]);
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
  assert.deepEqual(down.accounts, [{ login: "octo-home", count: 0, failed: "Bad credentials" }]);
  assert.deepEqual(down.groups.map((g) => g.id), PR_GROUPS);
  const one = model(keptOf(account("octo-home", { mine: list([pr(1)]) }), { login: "octo-work", failed: "Bad credentials", lists: null }));
  assert.deepEqual(bare(one), ["shown", null, 1, true]);
  assert.deepEqual(one.accounts.map((a) => a.failed), [null, "Bad credentials"]);
}

// ---- what stays of the hidden list
{
  const gone = "https://github.com/octo-org/demo/pull/99";
  const hidden = { [pr(1).url]: pr(1).updatedAt, [other(2).url]: "2026-01-01T00:00:00Z", [gone]: "2026-01-01T00:00:00Z" };
  const same = { [pr(1).url]: pr(1).updatedAt };
  assert.deepEqual(pruneHidden(hidden, two()), same, "updated and closed ones are dropped");
  const unsure = { ...same, [gone]: hidden[gone] };
  const failed = two();
  failed.accounts[1].failed = "offline";
  assert.deepEqual(pruneHidden(hidden, failed), unsure, "an account not read whole may still hold it");
  const early = two();
  delete early.accounts[0].lists.requested;
  assert.deepEqual(pruneHidden(hidden, early), unsure, "a search not made yet");
  const long = two();
  long.accounts[0].lists.reviewed.total = 51;
  assert.deepEqual(pruneHidden(hidden, long), unsure, "a search past its page");
  const partial = two();
  partial.accounts[0].lists.requested.partial = true;
  assert.deepEqual(pruneHidden(hidden, partial), unsure, "a search answered in part");
  assert.deepEqual(pruneHidden(hidden, null), hidden);
  assert.deepEqual(pruneHidden(hidden, { kind: "signedOut", at: NOW, failed: null, accounts: [] }), hidden);
}

console.log("ok");
