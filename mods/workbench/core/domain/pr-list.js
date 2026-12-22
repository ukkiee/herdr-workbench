// The PR list: which group each pull request sits in, the one reason its row shows and the
// count on the PR button, from what keepPrs keeps of the reads (pr-read.js). Pure: tested by
// pr-list.test.mjs.
//
// A pull request is one row, by its address, however many accounts and searches found it. It is
// the user's own when an account lists it as theirs or its author is one of the accounts, so a
// review one of their accounts asked of another stays their own pull request.

export const PR_GROUPS = ["turn", "waiting", "draft", "team", "bot"];
// The searches a read makes, and how many pull requests each one hands over.
export const PR_LISTS = ["mine", "direct", "assigned", "requested", "reviewed"];
export const PR_PAGE = 50;
const QUIET_MS = 14 * 24 * 60 * 60 * 1000;
const QUIET_GROUPS = ["team", "bot"];
// Where the pull requests past a search's page are told of (a group's more). Which group each
// would be in is not known, so the user's own are not put in their turn, and the reviewed ones,
// most of which are never listed, are left out.
const MORE_GROUP = { mine: "waiting", direct: "turn", assigned: "turn", requested: "team" };
// The account a row of someone else's pull request names: the one asked most directly.
const ROLES = ["direct", "assigned", "reviewed", "requested"];
// The reasons that leave the user's own pull request with them to act on.
const TURN = ["conflict", "checks", "changes", "threads", "behind", "ready"];
const TONES = { changes: "warn", threads: "warn", behind: "warn", ready: "good", asked: "ask", assigned: "ask" };

const toneOf = (id, mine) => (id === "conflict" || id === "checks" ? (mine ? "bad" : "muted") : TONES[id] ?? "muted");
const conflicting = (pr) => pr.mergeable === "CONFLICTING" || pr.mergeState === "DIRTY";
// GitHub gives no decision where no review is required: then the reviews say it.
const changesAsked = (pr) => pr.review === "CHANGES_REQUESTED" || (!pr.review && pr.reviews.some((one) => one.state === "CHANGES_REQUESTED"));

// The first that holds is the row's one reason.
function ownReason(pr) {
  if (pr.draft) return { id: "draft" };
  if (conflicting(pr)) return { id: "conflict" };
  if (pr.ci === "fail") return { id: "checks" };
  if (changesAsked(pr)) return { id: "changes" };
  if (pr.threads?.open > 0) return { id: "threads", n: pr.threads.open };
  if (pr.mergeState === "BEHIND") return { id: "behind" };
  // Threads not all read may hold an unresolved one: never "ready" then.
  if (pr.mergeState === "CLEAN" && pr.threads?.whole) return { id: "ready" };
  if (pr.ci === "pending") return { id: "running" };
  if (pr.review === "REVIEW_REQUIRED") return { id: "review" };
  if (pr.mergeState === "BLOCKED") return { id: "blocked" };
  return { id: "unknown" };
}

// → { group, reason } for someone else's pull request, or null when it isn't listed.
function otherPlace(pr, names, logins) {
  const asked = names.has("direct"), assigned = names.has("assigned");
  const fixing = !asked && pr.opinions.some((one) => one.state === "CHANGES_REQUESTED" && logins.includes(one.login));
  let group, reason = null;
  if (asked || assigned) [group, reason] = ["turn", { id: asked ? "asked" : "assigned" }];
  else if (fixing) [group, reason] = ["waiting", { id: "author" }];
  else if (names.has("requested")) [group, reason] = ["team", conflicting(pr) ? { id: "conflict" } : null];
  else return null;
  return { group: pr.author.bot ? "bot" : group, reason };
}

const newer = (a, b) => a.updatedAt > b.updatedAt || (a.updatedAt === b.updatedAt && !!a.threads && !b.threads);

// Every pull request read, one entry an address: its newest copy (of two as new, the one with
// threads) and the searches and accounts that found it.
function collect(accounts) {
  const found = new Map();
  for (const account of accounts) {
    for (const [name, list] of Object.entries(account.lists ?? {})) {
      for (const pr of list.prs) {
        let one = found.get(pr.url);
        if (!one) found.set(pr.url, (one = { pr, seen: [] }));
        else if (newer(pr, one.pr)) one.pr = pr;
        one.seen.push({ login: account.login, name });
      }
    }
  }
  return found;
}

// → { group, row }, or null when the pull request isn't listed. logins: every account's.
function place({ pr, seen }, logins) {
  const names = new Set(seen.map((one) => one.name));
  const authored = logins.includes(pr.author.login);
  const mine = authored || names.has("mine");
  const linked = logins.filter((login) => (authored && login === pr.author.login) || seen.some((one) => one.login === login));
  let login, got;
  if (mine) {
    login = authored ? pr.author.login : seen.find((one) => one.name === "mine").login;
    const reason = ownReason(pr);
    got = { group: reason.id === "draft" ? "draft" : TURN.includes(reason.id) ? "turn" : "waiting", reason };
  } else {
    got = otherPlace(pr, names, logins);
    if (!got) return null;
    login = ROLES.map((role) => seen.find((one) => one.name === role)).find(Boolean).login;
  }
  const row = {
    url: pr.url, number: pr.number, repo: pr.repo, title: pr.title, branch: pr.branch, base: pr.base,
    fork: pr.fork, draft: pr.draft, mine, login, logins: linked, author: pr.author, reason: got.reason,
    tone: toneOf(got.reason?.id, mine), ci: pr.ci, updatedAt: pr.updatedAt,
  };
  return { group: got.group, row };
}

// The pull requests past each search's page, of one account: [group, how many].
const overflow = (account) => Object.entries(MORE_GROUP).map(([name, group]) => [group, Math.max(0, (account.lists?.[name]?.total ?? 0) - PR_PAGE)]);
const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
// What a group's more adds to its count. Nothing to the turn's, the button's number: the unread
// direct requests may be mostly bots'.
const counted = (group, more) => (group === "turn" ? 0 : more);
const recent = (a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0);

const emptyGroups = () => PR_GROUPS.map((id) => ({ id, count: 0, more: 0, rows: [], quiet: [] }));
const without = (state, detail = null, accounts = []) => ({ state, detail, turn: 0, stale: accounts.length > 0 || state === "failed", accounts, groups: emptyGroups(), hidden: [] });

// prModel(kept, { hidden, account, now }) → what the button and the popup draw.
//   hidden: { [url]: updatedAt } put away until the pull request changes; account: the login the
//   popup is narrowed to, or null (a login gh no longer has counts as null); now: milliseconds.
//   { state: "unread" | "shown" | "noGh" | "signedOut" | "failed", detail, turn, stale,
//     accounts: [{ login, count, failed }], groups: [{ id, count, more, rows, quiet }], hidden }
export function prModel(kept, { hidden = {}, account = null, now }) {
  if (!kept) return without("unread");
  if (kept.kind !== "read") return without(kept.kind);
  if (!kept.accounts.some((one) => one.lists)) {
    const failed = kept.accounts.map((one) => ({ login: one.login, count: 0, failed: one.failed }));
    return without("failed", kept.failed ?? kept.accounts.find((one) => one.failed !== null)?.failed ?? null, failed);
  }
  const logins = kept.accounts.map((one) => one.login);
  const only = logins.includes(account) ? account : null;
  const listed = [], put = [];
  for (const entry of collect(kept.accounts).values()) {
    const got = place(entry, logins);
    if (!got) continue;
    (hidden?.[got.row.url] === got.row.updatedAt ? put : listed).push(got);
  }
  listed.sort((a, b) => recent(a.row, b.row));
  const shown = (row) => only === null || row.logins.includes(only);
  const more = kept.accounts.flatMap((one) => overflow(one).map(([group, n]) => ({ login: one.login, group, n })));
  const groups = emptyGroups().map((group) => {
    for (const { row } of listed.filter((one) => one.group === group.id && shown(one.row))) {
      const quiet = QUIET_GROUPS.includes(group.id) && now - Date.parse(row.updatedAt) > QUIET_MS;
      (quiet ? group.quiet : group.rows).push(row);
    }
    group.more = sum(more.filter((one) => one.group === group.id && (only === null || one.login === only)).map((one) => one.n));
    group.count = group.rows.length + group.quiet.length + counted(group.id, group.more);
    return group;
  });
  return {
    state: "shown",
    detail: null,
    turn: listed.filter((one) => one.group === "turn").length,
    stale: kept.failed !== null || kept.accounts.some((one) => one.failed !== null),
    accounts: kept.accounts.map((one) => ({
      login: one.login,
      count: listed.filter(({ row }) => row.logins.includes(one.login)).length + sum(overflow(one).map(([group, n]) => counted(group, n))),
      failed: one.failed,
    })),
    groups,
    hidden: put.map((one) => one.row).filter(shown).sort(recent),
  };
}

// pruneHidden(hidden, kept) → hidden without the pull requests that changed since, or are open no
// more. One absent from the lists counts as closed only when every account's every search was
// read whole: a failed account, a search not made yet, one answered in part or one past its page
// may still hold it.
export function pruneHidden(hidden, kept) {
  const accounts = kept?.kind === "read" ? kept.accounts : [];
  const whole = accounts.length > 0 && kept.failed === null &&
    accounts.every((one) => one.failed === null && PR_LISTS.every((name) => {
      const list = one.lists?.[name];
      return list && !list.partial && list.total <= PR_PAGE;
    }));
  const found = collect(accounts);
  return Object.fromEntries(Object.entries(hidden ?? {}).filter(([url, updatedAt]) => {
    const one = found.get(url);
    return one ? one.pr.updatedAt === updatedAt : !whole;
  }));
}
