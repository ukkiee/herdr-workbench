// The PR list: which group each pull request sits in, the one reason its row shows and the
// count on the PR button, from what keepPrs keeps of the reads (pr-read.js). Pure: tested by
// pr-list.test.mjs.
//
// A pull request is one row, by its address, however many accounts and searches found it. It is
// the user's own when an account lists it as theirs or its author is one of the accounts, so a
// review one of their accounts asked of another stays their own pull request.

// Team requests are divided further: a group for each team, before "team", which keeps those whose team isn't known.
export const PR_GROUPS = ["turn", "waiting", "draft", "team", "bot"];
// teamGroup(key) → the id of a team's group. key: a team's (pr-read.js).
export const teamGroup = (key) => `team:${key}`;
// What each search asks GitHub for, of the account `who` names.
const SEARCHES = {
  mine: (who) => `is:pr is:open author:${who} archived:false`,
  direct: (who) => `is:pr is:open user-review-requested:${who} archived:false`,
  assigned: (who) => `is:pr is:open assignee:${who} -author:${who} archived:false`,
  requested: (who) => `is:pr is:open review-requested:${who} archived:false`,
  reviewed: (who) => `is:pr is:open reviewed-by:${who} -author:${who} archived:false`,
};
// The searches a read makes, and how many pull requests each one hands over.
export const PR_LISTS = Object.keys(SEARCHES);
export const PR_PAGE = 50;
// prSearch(name, who) → the words of one, newest update first. who: "@me" in a read, which asks as
// that account, and the login on GitHub's own page, where the browser may be signed in as another.
export const prSearch = (name, who) => `${SEARCHES[name](who)} sort:updated-desc`;
// How many hidden pull requests are remembered.
export const HIDDEN_MAX = 200;
const QUIET_MS = 14 * 24 * 60 * 60 * 1000;
const quietened = (group) => group.id === "team" || group.id === "bot" || Boolean(group.team);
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

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byTeamName = (a, b) => order(a.name.toLowerCase(), b.name.toLowerCase()) || order(a.key, b.key);

// What the accounts read of teams, together → (url, logins) → { own, home }: own, the user's teams that pull
// request asks, in the order of the groups; home, the team it is listed under, or null when that isn't known.
// logins: the accounts it was asked of, whose answers say whom it asks: one it left may keep an old answer. One
// that asks none of the user's teams but only one team is that team's: it may be the parent of theirs, or theirs
// couldn't be read. Not with a reviewer that couldn't be seen (null) beside it, which may be another team.
function teamBook(accounts) {
  const mine = accounts.flatMap((one) => one.teams?.mine ?? []), names = new Map();
  // One name a team, also where two accounts read it before and after it was renamed.
  for (const team of mine) if (!names.has(team.key)) names.set(team.key, team);
  const owned = new Set(names.keys());
  return (url, logins) => {
    const said = accounts.filter((one) => logins.includes(one.login)).flatMap((one) => one.teams?.asked[url] ?? []);
    const asked = new Map(said.filter(Boolean).map((team) => {
      if (!names.has(team.key)) names.set(team.key, team);
      return [team.key, names.get(team.key)];
    }));
    const all = [...asked.values()], own = all.filter((team) => owned.has(team.key)).sort(byTeamName);
    return { own, home: own[0] ?? (all.length === 1 && !said.includes(null) ? all[0] : null) };
  };
}

// → { group, team, asked, row }, or null when the pull request isn't listed. team: the one whose group it is, or
// null. asked: the accounts whose review, or a team's of theirs, it asks. logins: every account's. teamsOf: teamBook's.
function place({ pr, seen }, logins, teamsOf) {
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
  const asked = seen.filter((one) => one.name === "requested").map((one) => one.login);
  const { own, home } = mine ? { own: [], home: null } : teamsOf(pr.url, asked), team = got.group === "team" ? home : null;
  const row = {
    url: pr.url, number: pr.number, repo: pr.repo, title: pr.title, branch: pr.branch, headRepo: pr.headRepo, base: pr.base,
    fork: pr.fork, draft: pr.draft, mine, login, logins: linked, author: pr.author, reason: got.reason,
    tone: toneOf(got.reason?.id, mine), ci: pr.ci, threads: pr.threads?.open ?? 0, updatedAt: pr.updatedAt, teams: own,
  };
  return { group: team ? teamGroup(team.key) : got.group, team, asked, row };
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

const emptyGroup = (id) => ({ id, count: 0, rows: [], quiet: [], ...(id === "team" && { failed: [] }) });
const emptyGroups = () => PR_GROUPS.map(emptyGroup);
// The groups for those shown: one more for each team that has any, by its name.
function groupsFor(shown) {
  const teams = [...new Map(shown.filter((one) => one.team).map(({ team }) => [team.key, team])).values()].sort(byTeamName);
  return PR_GROUPS.flatMap((id) => [...(id === "team" ? teams.map((team) => ({ ...emptyGroup(teamGroup(team.key)), team })) : []), emptyGroup(id)]);
}
const without = (state, detail = null, accounts = []) => ({ state, detail, turn: 0, all: 0, stale: accounts.length > 0 || state === "failed", accounts, groups: emptyGroups(), over: [], partial: false, hidden: [] });

const shownAccount = ({ login, failed, signIn }, count) => ({ login, count, failed, ...(signIn && { signIn }) });

// prModel(kept, { hidden, account, now }) → what the button and the popup draw.
//   hidden: { [url]: updatedAt } put away until the pull request changes; account: the login the
//   popup is narrowed to, or null (a login gh no longer has counts as null); now: milliseconds.
//   { state: "unread" | "shown" | "noGh" | "signedOut" | "failed", detail, turn, all, stale,
//     accounts: [{ login, count, failed, signIn? }], groups: [{ id, count, rows, quiet, team?, failed? }], over, partial, hidden }
//   The counts are of the pull requests read, turn and all (every one listed) of every account's.
//   groups: PR_GROUPS' in their order and, before "team", one for each team ({ key, name }) with a request
//   here. A row's teams are the user's that it asks. failed, on "team" alone: why the teams of an account
//   with requests there couldn't be read, [{ login, detail }].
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
  const listed = [], put = [], teamsOf = teamBook(kept.accounts);
  for (const entry of collect(kept.accounts).values()) {
    const got = place(entry, logins, teamsOf);
    if (!got) continue;
    (stillHidden(hidden, got.row) ? put : listed).push(got);
  }
  listed.sort((a, b) => recent(a.row, b.row));
  const shown = (row) => only === null || row.logins.includes(only);
  const viewed = kept.accounts.filter((one) => only === null || one.login === only);
  const inView = listed.filter((one) => shown(one.row));
  const groups = groupsFor(inView).map((group) => {
    const here = inView.filter((one) => one.group === group.id);
    for (const { row } of here) {
      const quiet = quietened(group) && now - Date.parse(row.updatedAt) > QUIET_MS;
      (quiet ? group.quiet : group.rows).push(row);
    }
    group.count = group.rows.length + group.quiet.length;
    if (group.failed) group.failed = viewed.filter(({ login, teams }) => (teams?.failed ?? null) !== null && here.some((one) => one.asked.includes(login))).map(({ login, teams }) => ({ login, detail: teams.failed }));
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
