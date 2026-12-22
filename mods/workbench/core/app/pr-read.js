// The PR list's reads: one GraphQL request for each account gh is signed in with on github.com,
// the accounts at once, and what is kept from one read to the next. gh runs on this computer
// (github.js). Pure but for the exec and the clock it is handed: tested by pr-read.test.mjs with
// a stand-in gh that serves recorded answers.
//
// readPrs({ exec, now }, { full }) resolves one of, and never rejects (now: the clock in
// milliseconds; at: when the answers came; full: team requests and reviewed ones too):
//   { kind: "noGh", at } | { kind: "signedOut", at } | { kind: "failed", detail, at }
//   { kind: "read", full, at, accounts }
//     accounts: [{ login, ok: true, lists, partial? } | { login, ok: false, detail }]
//     lists: { mine, direct, assigned, requested?, reviewed? }, each { total, prs }
//     partial: there only when some of the answer is missing: why, in one line.
//     a pr: { url, number, repo, title, branch, head, base, fork, draft, updatedAt,
//       author: { login, bot }, review, mergeable, mergeState (GitHub's words or null),
//       ci: "pass" | "fail" | "pending" | "none" | null (not read),
//       threads: { open, whole } | null, reviews: [{ login, state }] (both the user's own only),
//       opinions: [{ login, state }] (other people's only) }

import { PR_LISTS, PR_PAGE } from "../domain/pr-list.js";
import { HOST, NO_GH, NO_TOKEN, firstLine, gh, accountsOf } from "./github.js";

// A read every PR_LIST_MS; one still going after PR_LIST_STUCK_MS is given up.
export const PR_LIST_MS = 60000;
export const PR_LIST_STUCK_MS = 2 * 60000;
// A tick a little early still reads.
const EARLY_MS = 1000;
// GitHub works a merge out only once asked, so a first answer may be UNKNOWN: one read comes sooner.
const SOON_MS = 10000;

const SEARCHES = {
  mine: "is:pr is:open author:@me archived:false",
  direct: "is:pr is:open user-review-requested:@me archived:false",
  assigned: "is:pr is:open assignee:@me -author:@me archived:false",
  requested: "is:pr is:open review-requested:@me archived:false",
  reviewed: "is:pr is:open reviewed-by:@me -author:@me archived:false",
};
// The searches every read makes; a full one makes them all.
const ALWAYS = ["mine", "direct", "assigned"];
const FIELDS = "number title url isDraft updatedAt headRefName headRefOid baseRefName isCrossRepository " +
  "repository { nameWithOwner } author { login __typename } reviewDecision mergeable mergeStateStatus " +
  "commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }";
const REVIEWS = "(first: 100) { nodes { state author { login } } }";
// For the user's own: latestReviews leaves out a reviewer asked again, so asking again ends their
// request for changes. Threads for these only: on other people's lists they make the answer
// several times slower.
const OWN_FIELDS = `reviewThreads(first: 100) { totalCount nodes { isResolved } } latestReviews${REVIEWS}`;
// For other people's: a comment after a request for changes doesn't replace it here.
const OTHER_FIELDS = `latestOpinionatedReviews${REVIEWS}`;

const searchFor = (name) => `${name}: search(query: ${JSON.stringify(`${SEARCHES[name]} sort:updated-desc`)}, type: ISSUE, first: ${PR_PAGE}) ` +
  `{ issueCount nodes { ... on PullRequest { ${FIELDS} ${name === "mine" ? OWN_FIELDS : OTHER_FIELDS} } } }`;
const queryFor = (names) => `query { ${names.map(searchFor).join(" ")} }`;

const CI = { SUCCESS: "pass", FAILURE: "fail", ERROR: "fail", PENDING: "pending", EXPECTED: "pending" };
function ciOf(node) {
  const commit = node.commits?.nodes?.[0]?.commit;
  if (!commit) return null;
  return commit.statusCheckRollup ? CI[commit.statusCheckRollup.state] ?? null : "none";
}

function threadsOf(connection) {
  if (!Array.isArray(connection?.nodes)) return null;
  const read = connection.nodes.filter((one) => typeof one?.isResolved === "boolean");
  return { open: read.filter((one) => !one.isResolved).length, whole: read.length >= connection.totalCount };
}

const reviewsOf = (connection) =>
  (connection?.nodes ?? []).filter((one) => one?.author?.login).map((one) => ({ login: one.author.login, state: one.state }));

// One node of a search, or null when it lacks what names a pull request. Its address is opened
// in the browser, so only one on github.com passes.
function prOf(node, own, noChecks) {
  if (!Number.isInteger(node?.number) || typeof node.url !== "string" || !node.url.startsWith(`https://${HOST}/`)) return null;
  if (typeof node.updatedAt !== "string" || typeof node.repository?.nameWithOwner !== "string") return null;
  return {
    url: node.url,
    number: node.number,
    repo: node.repository.nameWithOwner,
    title: String(node.title ?? ""),
    branch: node.headRefName ?? "",
    head: node.headRefOid ?? null,
    base: node.baseRefName ?? "",
    fork: node.isCrossRepository === true,
    draft: node.isDraft === true,
    updatedAt: node.updatedAt,
    // A deleted account has no author: GitHub shows it as ghost.
    author: { login: node.author?.login ?? "ghost", bot: node.author?.__typename === "Bot" },
    review: node.reviewDecision ?? null,
    mergeable: node.mergeable ?? null,
    mergeState: node.mergeStateStatus ?? null,
    ci: noChecks ? null : ciOf(node),
    threads: own ? threadsOf(node.reviewThreads) : null,
    reviews: own ? reviewsOf(node.latestReviews) : [],
    opinions: own ? [] : reviewsOf(node.latestOpinionatedReviews),
  };
}

// The lists of an answer's data, or null when a search asked for is missing. dropped: nodes
// that couldn't be read (null for a repository the token may not see).
function listsOf(data, names, errors) {
  // Checks GitHub answered an error for read as none otherwise: `search.index` of each.
  const noChecks = new Set(errors.filter((one) => one.path?.includes?.("statusCheckRollup")).map((one) => `${one.path[0]}.${one.path[2]}`));
  const lists = {};
  let dropped = 0;
  for (const name of names) {
    const found = data?.[name];
    if (!Array.isArray(found?.nodes) || !Number.isInteger(found.issueCount)) return null;
    const prs = found.nodes.map((node, i) => prOf(node, name === "mine", noChecks.has(`${name}.${i}`))).filter(Boolean);
    dropped += found.nodes.length - prs.length;
    lists[name] = { total: found.issueCount, prs };
  }
  return { lists, dropped };
}

async function readAccount(exec, login, names) {
  const fail = (detail) => ({ login, ok: false, detail: firstLine(detail) });
  const r = await gh(exec, login, ["api", "graphql", "--hostname", HOST, "-f", `query=${queryFor(names)}`]);
  if (r.unstarted !== undefined) return fail(r.unstarted);
  if (r.code === NO_GH) return { gone: "noGh" };
  if (r.code === NO_TOKEN) return fail(firstLine(r.stderr) || `gh has no token for ${login}`);
  // gh exits 1 for an answer that carries `errors`, and still prints all of it.
  let answer = null;
  try {
    answer = JSON.parse(r.stdout);
  } catch {
    // Told apart below: no data.
  }
  const errors = Array.isArray(answer?.errors) ? answer.errors.filter(Boolean) : [];
  const said = errors.length ? String(errors[0].message ?? "GraphQL error") : r.code !== 0 ? firstLine(r.stderr) || `gh exited ${r.code}` : null;
  const got = listsOf(answer?.data, names, errors);
  if (!got) return fail(said ?? "gh api graphql: no data");
  const partial = said ?? (got.dropped ? "Some pull requests couldn't be read" : null);
  return { login, ok: true, lists: got.lists, ...(partial !== null && { partial: firstLine(partial) }) };
}

export async function readPrs({ exec, now }, { full = false } = {}) {
  const came = (read) => ({ ...read, at: now() });
  const known = await accountsOf(exec);
  if (known.gone) return came({ kind: known.gone });
  if (known.failed !== undefined) return came({ kind: "failed", detail: known.failed });
  if (!known.logins.length) return came({ kind: "signedOut" });
  const names = full ? PR_LISTS : ALWAYS;
  const accounts = await Promise.all(known.logins.map((login) => readAccount(exec, login, names)));
  if (accounts.some((one) => one.gone)) return came({ kind: "noGh" });
  return came({ kind: "read", full, accounts });
}

// ---- what is kept of the reads

// GitHub answers UNKNOWN while it works out a merge: the same head's earlier answer stands.
function settle(pr, before) {
  if (!before || !pr.head || before.head !== pr.head) return pr;
  return {
    ...pr,
    mergeable: pr.mergeable === "UNKNOWN" ? before.mergeable : pr.mergeable,
    mergeState: pr.mergeState === "UNKNOWN" ? before.mergeState : pr.mergeState,
  };
}

function keepAccount(before, read, full) {
  if (!read.ok) return { login: read.login, failed: read.detail, lists: before?.lists ?? null };
  const known = new Map();
  for (const list of Object.values(before?.lists ?? {})) {
    for (const pr of list.prs) if (!known.has(pr.url) || known.get(pr.url).mergeState === "UNKNOWN") known.set(pr.url, pr);
  }
  const lists = {};
  // A list from a partial answer stays marked while it is kept (pruneHidden).
  for (const [name, list] of Object.entries(read.lists)) {
    lists[name] = { total: list.total, prs: list.prs.map((pr) => settle(pr, known.get(pr.url))), ...(read.partial && { partial: true }) };
  }
  // The searches this read didn't make keep their last answer.
  if (!full) for (const name of PR_LISTS) if (!lists[name] && before?.lists?.[name]) lists[name] = before.lists[name];
  return { login: read.login, failed: read.partial ?? null, lists };
}

// The user's own pull requests still without a merge answer, drafts aside: url and head → when
// first read so.
function unsettledOf(accounts, before, at) {
  const unsettled = {};
  for (const account of accounts) {
    for (const pr of account.lists?.mine?.prs ?? []) {
      if (pr.draft || (pr.mergeState !== "UNKNOWN" && pr.mergeable !== "UNKNOWN")) continue;
      const key = `${pr.url} ${pr.head}`;
      unsettled[key] = before?.[key] ?? at;
    }
  }
  return unsettled;
}

// keepPrs(kept, read) → what is kept after `read` (readPrs), for prModel, prsDue and pruneHidden:
// { kind: "read" | "noGh" | "signedOut", at, failed, accounts: [{ login, failed, lists }], unsettled }.
// failed: why the read, or that account's part of it, isn't whole, else null. A failed account
// keeps its earlier lists; an account gh no longer has is left out.
export function keepPrs(kept, read) {
  const before = kept?.kind === "read" ? kept.accounts : [];
  if (read.kind === "noGh" || read.kind === "signedOut") return { kind: read.kind, at: read.at, failed: null, accounts: [] };
  const next = (failed, accounts) => ({ kind: "read", at: read.at, failed, accounts, unsettled: unsettledOf(accounts, kept?.unsettled, read.at) });
  if (read.kind === "failed") return next(read.detail, before.map((one) => ({ ...one, failed: read.detail })));
  return next(null, read.accounts.map((one) => keepAccount(before.find((was) => was.login === one.login), one, read.full)));
}

// prsDue(kept, now, busySince) → whether to read now: never while a read younger than
// PR_LIST_STUCK_MS goes; at once when nothing was read; SOON_MS after a merge was first read as
// UNKNOWN, once; else every PR_LIST_MS.
export function prsDue(kept, now, busySince) {
  if (busySince !== null && busySince !== undefined && now - busySince < PR_LIST_STUCK_MS) return false;
  if (!kept) return true;
  // A read made before the sooner one was due leaves it still to come.
  const soon = Object.values(kept.unsettled ?? {}).some((first) => kept.at - first < SOON_MS - EARLY_MS);
  return now - kept.at >= (soon ? SOON_MS : PR_LIST_MS) - EARLY_MS;
}
