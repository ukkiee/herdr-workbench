// The PR list: which group each pull request sits in, the one reason its row shows and the
// count on the PR button, from what keepPrs keeps of the reads (pr-read.js). Pure: tested by
// pr-list.test.mjs.
//
// A pull request is one row, by its address, however many accounts and searches found it. It is
// the user's own when an account lists it as theirs or its author is one of the accounts, so a
// review one of their accounts asked of another stays their own pull request.

export const PR_GROUPS = ["turn", "waiting", "draft", "team", "bot"];
// What each search asks GitHub for, of the account `who` names.
const SEARCHES = {
  mine: (who) => `is:pr is:open author:${who} archived:false`,
  direct: (who) => `is:pr is:open user-review-requested:${who} archived:false`,
  assigned: (who) => `is:pr is:open assignee:${who} -author:${who} archived:false`,
  requested: (who) => `is:pr is:open review-requested:${who} archived:false`,
  reviewed: (who) => `is:pr is:open reviewed-by:${who} -author:${who} archived:false`,
};
// The searches of a full read, and (PR_PAGE) how many pull requests each one hands over.
export const PR_LISTS = Object.keys(SEARCHES);
// Those every read makes; the others only a full one.
export const PR_ALWAYS = ["mine", "direct", "assigned"];
export const PR_PAGE = 50;
// prSearch(name, who) → the words of one, newest update first. who: "@me" in a read, which asks as
// that account, and the login on GitHub's own page, where the browser may be signed in as another.
export const prSearch = (name, who) => `${SEARCHES[name](who)} sort:updated-desc`;
// How many hidden pull requests are remembered.
export const HIDDEN_MAX = 200;
const QUIET_MS = 14 * 24 * 60 * 60 * 1000;
const QUIET_GROUPS = ["team", "bot"];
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

// Every pull request read, one entry an address: its newest copy and the searches and accounts that
// found it. Of two as new, the one from its author's own search: only that search asks for the
// threads and the latest reviews.
function collect(accounts) {
  const found = new Map();
  for (const account of accounts) {
    for (const [name, list] of Object.entries(account.lists ?? {})) {
      for (const pr of list.prs) {
        let one = found.get(pr.url);
        if (!one) found.set(pr.url, (one = { pr, from: name, seen: [] }));
        else if (pr.updatedAt > one.pr.updatedAt || (pr.updatedAt === one.pr.updatedAt && name === "mine" && one.from !== "mine")) Object.assign(one, { pr, from: name });
        one.seen.push({ login: account.login, name });
      }
    }
  }
  return found;
}

// Whether an account's own pull request has closed since a full read found it: only searches that the
// next full read asks again still list it, and its author's search, read whole and within its page,
// doesn't.
function closedSince({ pr, seen }, accounts) {
  const author = accounts.find((one) => one.login === pr.author.login), mine = author?.lists?.mine;
  return Boolean(mine) && author.failed === null && mine.total <= PR_PAGE && !seen.some((one) => PR_ALWAYS.includes(one.name));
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

// The searches of one account that found more than their page.
const overOf = ({ login, lists }) => PR_LISTS.filter((list) => lists?.[list]?.total > PR_PAGE)
  .map((list) => ({ login, list, total: lists[list].total }));
// Whether an account's pull requests were read, but not by every search yet.
const partly = ({ lists }) => Boolean(lists) && PR_LISTS.some((name) => !lists[name]);
// A pull request stays hidden until a newer update of it is read: an older copy, kept from a search
// that failed since, tells of none.
const stillHidden = (hidden, { url, updatedAt }) => Object.hasOwn(hidden, url) && !(updatedAt > hidden[url]);
const recent = (a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0);

const emptyGroups = () => PR_GROUPS.map((id) => ({ id, count: 0, rows: [], quiet: [] }));
const without = (state, detail = null, accounts = []) => ({ state, detail, turn: 0, all: 0, stale: accounts.length > 0 || state === "failed", accounts, groups: emptyGroups(), over: [], partial: false, hidden: [] });

const shownAccount = ({ login, failed, signIn }, count) => ({ login, count, failed, ...(signIn && { signIn }) });

// prModel(kept, { hidden, account, now }) → what the button and the popup draw.
//   hidden: { [url]: updatedAt } put away until the pull request changes; account: the login the
//   popup is narrowed to, or null (a login gh no longer has counts as null); now: milliseconds.
//   { state: "unread" | "shown" | "noGh" | "signedOut" | "failed", detail, turn, all, stale,
//     accounts: [{ login, count, failed, signIn? }], groups: [{ id, count, rows, quiet }], over, partial, hidden }
//   The counts are of the pull requests read, turn and all (every one listed) of every account's.
//   An account never read has a count of null; signIn is true when its sign-in is what failed.
//   over: the searches that found more than they hand over, [{ login, list, total }]. partial: the
//   team requests and bots may be more than these, as an account wasn't asked for them yet. groups,
//   over, partial and hidden follow `account`.
export function prModel(kept, { hidden = {}, account = null, now }) {
  if (!kept) return without("unread");
  if (kept.kind !== "read") return without(kept.kind);
  if (!kept.accounts.some((one) => one.lists)) {
    const failed = kept.accounts.map((one) => shownAccount(one, null));
    return without("failed", kept.failed ?? kept.accounts.find((one) => one.failed !== null)?.failed ?? null, failed);
  }
  const logins = kept.accounts.map((one) => one.login);
  const only = logins.includes(account) ? account : null;
  const listed = [], put = [];
  for (const entry of collect(kept.accounts).values()) {
    if (closedSince(entry, kept.accounts)) continue;
    const got = place(entry, logins);
    if (!got) continue;
    (stillHidden(hidden, got.row) ? put : listed).push(got);
  }
  listed.sort((a, b) => recent(a.row, b.row));
  const shown = (row) => only === null || row.logins.includes(only);
  const viewed = kept.accounts.filter((one) => only === null || one.login === only);
  const groups = emptyGroups().map((group) => {
    for (const { row } of listed.filter((one) => one.group === group.id && shown(one.row))) {
      const quiet = QUIET_GROUPS.includes(group.id) && now - Date.parse(row.updatedAt) > QUIET_MS;
      (quiet ? group.quiet : group.rows).push(row);
    }
    group.count = group.rows.length + group.quiet.length;
    return group;
  });
  return {
    state: "shown",
    detail: null,
    turn: listed.filter((one) => one.group === "turn").length,
    all: listed.length,
    stale: kept.failed !== null || kept.accounts.some((one) => one.failed !== null),
    accounts: kept.accounts.map((one) => shownAccount(one, one.lists && listed.filter(({ row }) => row.logins.includes(one.login)).length)),
    groups,
    over: viewed.flatMap(overOf),
    partial: viewed.some(partly),
    hidden: put.map((one) => one.row).filter(shown).sort(recent),
  };
}

// changedHidden(hidden, kept) → the entries of hidden whose pull request was read with a newer update
// since. One absent from the lists isn't among them: it may have closed, or its account signed out,
// failed or found more than a page.
export function changedHidden(hidden, kept) {
  const found = collect(kept?.accounts ?? []);
  return Object.fromEntries(Object.entries(hidden).filter(([url]) => found.has(url) && !stillHidden(hidden, found.get(url).pr)));
}

// capHidden(hidden, kept) → hidden, HIDDEN_MAX entries at most: those absent from the lists go first,
// the oldest update first.
export function capHidden(hidden, kept) {
  const left = Object.entries(hidden);
  if (left.length <= HIDDEN_MAX) return hidden;
  const found = collect(kept?.accounts ?? []);
  const listed = ([url]) => Number(found.has(url));
  left.sort((a, b) => listed(b) - listed(a) || (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0));
  return Object.fromEntries(left.slice(0, HIDDEN_MAX));
}
