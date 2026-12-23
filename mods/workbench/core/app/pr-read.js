// The PR list's reads: one GraphQL request for each account gh is signed in with on github.com,
// the accounts at once, and what is kept from one read to the next. gh runs on this computer
// (github.js). Pure but for the exec and the clock it is handed: tested by pr-read.test.mjs with
// a stand-in gh that serves recorded answers.
//
// readPrs({ exec, now }, { full }) resolves one of, and never rejects (now: the clock in
// milliseconds; at: when the answers came; full: team requests and reviewed ones too):
//   { kind: "noGh", at } | { kind: "signedOut", at } | { kind: "failed", detail, at }
//   { kind: "read", full, at, accounts }
//     accounts: [{ login, ok: true, lists } | { login, ok: false, detail, signIn? }]
//     signIn: there only when the account's sign-in is what failed (true): GitHub answered 401, or
//     gh has no token of it.
//     lists: { mine, direct, assigned, requested?, reviewed? }, each { total, prs, partial? }
//     partial: there only when some of that search's answer is missing: why, in one line.
//     a pr: { url, number, repo, title, branch, head, headRepo, base, fork, draft, updatedAt,
//       headRepo: "owner/name" of the repository the branch is in, null once a fork was deleted;
//       author: { login, bot }, review, mergeable, mergeState (GitHub's words or null),
//       ci: "pass" | "fail" | "pending" | "none" | null (not read),
//       threads: { open, whole } | null, reviews: [{ login, state }] (both the user's own only),
//       opinions: [{ login, state }] (other people's only) }

import { PR_LISTS, PR_PAGE, prSearch } from "../domain/pr-list.js";
import { HOST, NO_GH, NO_TOKEN, firstLine, gh, accountsOf } from "./github.js";

// A read every PR_LIST_MS; one still going after PR_LIST_STUCK_MS is given up.
export const PR_LIST_MS = 60000;
export const PR_LIST_STUCK_MS = 2 * 60000;
// A tick a little early still reads.
const EARLY_MS = 1000;
// GitHub works a merge out only once asked, so a first answer may be UNKNOWN: one read comes sooner.
const SOON_MS = 10000;

// The searches every read makes; a full one makes them all.
const ALWAYS = ["mine", "direct", "assigned"];
const FIELDS = "number title url isDraft updatedAt headRefName headRefOid baseRefName isCrossRepository " +
  "repository { nameWithOwner } headRepository { nameWithOwner } author { login __typename } reviewDecision mergeable mergeStateStatus " +
  "commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }";
const REVIEWS = "(first: 100) { nodes { state author { login } } }";
// For the user's own: latestReviews leaves out a reviewer asked again, so asking again ends their
// request for changes. Threads for these only: on other people's lists they make the answer
// several times slower.
const OWN_FIELDS = `reviewThreads(first: 100) { totalCount nodes { isResolved } } latestReviews${REVIEWS}`;
// For other people's: a comment after a request for changes doesn't replace it here.
const OTHER_FIELDS = `latestOpinionatedReviews${REVIEWS}`;

const searchFor = (name) => `${name}: search(query: ${JSON.stringify(prSearch(name, "@me"))}, type: ISSUE, first: ${PR_PAGE}) ` +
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
    headRepo: node.headRepository?.nameWithOwner ?? null,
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

const wordsOf = (error) => firstLine(error.message ?? "GraphQL error");

// The lists of an answer's data, or null when a search asked for is missing. A search is partial by
// an error that names it or names none, else by `said` (what gh said without errors in the
// answer), else by nodes that couldn't be read (null for a repository the token may not see).
function listsOf(data, names, errors, said) {
  // Checks GitHub answered an error for read as none otherwise: `search.index` of each.
  const noChecks = new Set(errors.filter((one) => one.path?.includes?.("statusCheckRollup")).map((one) => `${one.path[0]}.${one.path[2]}`));
  const lists = {};
  for (const name of names) {
    const found = data?.[name];
    if (!Array.isArray(found?.nodes) || !Number.isInteger(found.issueCount)) return null;
    const prs = found.nodes.map((node, i) => prOf(node, name === "mine", noChecks.has(`${name}.${i}`))).filter(Boolean);
    const error = errors.find((one) => one.path?.[0] === name || !names.includes(one.path?.[0]));
    const partial = error ? wordsOf(error) : said ?? (prs.length < found.nodes.length ? "Some pull requests couldn't be read" : null);
    lists[name] = { total: found.issueCount, prs, ...(partial !== null && { partial }) };
  }
  return lists;
}

// as: the account gh runs as, null for its active one.
async function readAccount(exec, login, as, names) {
  const fail = (detail, signIn = false) => ({ login, ok: false, detail: firstLine(detail), ...(signIn && { signIn }) });
  const r = await gh(exec, as, ["api", "graphql", "--hostname", HOST, "-f", `query=${queryFor(names)}`]);
  if (r.unstarted !== undefined) return fail(r.unstarted);
  if (r.code === NO_GH) return { gone: "noGh" };
  if (r.code === NO_TOKEN) return fail(firstLine(r.stderr) || `gh has no token for ${login}`, true);
  // gh exits 1 for an answer that carries `errors`, and still prints all of it.
  let answer = null;
  try {
    answer = JSON.parse(r.stdout);
  } catch {
    // Told apart below: no data.
  }
  // What GitHub answers in place of data, which gh prints as it came.
  if (typeof answer?.message === "string" && String(answer.status) === "401") return fail(firstLine(r.stderr) || answer.message, true);
  const errors = Array.isArray(answer?.errors) ? answer.errors.filter(Boolean) : [];
  const said = !errors.length && r.code !== 0 ? firstLine(r.stderr) || `gh exited ${r.code}` : null;
  const lists = listsOf(answer?.data, names, errors, said);
  return lists ? { login, ok: true, lists } : fail(errors.length ? wordsOf(errors[0]) : said ?? "gh api graphql: no data");
}

export async function readPrs({ exec, now }, { full = false } = {}) {
  const came = (read) => ({ ...read, at: now() });
  const known = await accountsOf(exec);
  if (known.gone) return came({ kind: known.gone });
  if (known.failed !== undefined) return came({ kind: "failed", detail: known.failed });
  if (!known.logins.length) return came({ kind: "signedOut" });
  const names = full ? PR_LISTS : ALWAYS;
  const accounts = await Promise.all(known.logins.map((login) => readAccount(exec, login, known.fromEnv && login === known.active ? null : login, names)));
  if (accounts.some((one) => one.gone)) return came({ kind: "noGh" });
  return came({ kind: "read", full, accounts });
}

// ---- what is kept of the reads

// GitHub answers UNKNOWN while it works a merge out: the same head's earlier answer stands
// (before), and unsettled says since when this search has been answered so for that head (was, its
// last copy), which a read soon after is to settle (prsDue). A draft waits for no merge: it has none.
function settle(pr, before, was, at) {
  const known = (field) => (pr[field] === "UNKNOWN" && pr.head && before?.head === pr.head ? before[field] : pr[field]);
  if (pr.mergeable !== "UNKNOWN" && pr.mergeState !== "UNKNOWN") return pr;
  return { ...pr, mergeable: known("mergeable"), mergeState: known("mergeState"), unsettled: pr.draft ? undefined : (was?.head === pr.head ? was.unsettled : null) ?? at };
}

function keepAccount(before, read, at) {
  if (!read.ok) return { login: read.login, failed: read.detail, lists: before?.lists ?? null, ...(read.signIn && { signIn: true }) };
  const known = new Map();
  for (const list of Object.values(before?.lists ?? {})) {
    for (const pr of list.prs) if (!known.has(pr.url) || known.get(pr.url).mergeState === "UNKNOWN") known.set(pr.url, pr);
  }
  // A search this read didn't make keeps its last answer, and one answered in part the pull
  // requests it had that this answer lacks.
  const lists = { ...before?.lists };
  for (const [name, list] of Object.entries(read.lists)) {
    const had = new Map((before?.lists?.[name]?.prs ?? []).map((pr) => [pr.url, pr]));
    const prs = list.prs.map((pr) => settle(pr, known.get(pr.url), had.get(pr.url), at));
    if (list.partial) {
      for (const { url } of prs) had.delete(url);
      prs.push(...had.values());
    }
    lists[name] = { ...list, prs };
  }
  return { login: read.login, failed: Object.values(lists).find((list) => list.partial)?.partial ?? null, lists };
}

// The addresses of an account's own pull requests that have closed: its own search listed them before, and
// read whole and within its page lists them no more. One it never listed tells nothing: its token may
// not see that repository.
function closedOf(before, read) {
  const mine = read.ok ? read.lists.mine : null;
  if (!mine || mine.partial || mine.total > PR_PAGE) return [];
  const open = new Set(mine.prs.map((pr) => pr.url));
  return (before?.lists?.mine?.prs ?? []).map((pr) => pr.url).filter((url) => !open.has(url));
}

// kept without the closed ones in the lists this read didn't bring: those of a full read, which another
// account's reviews and requests stay in, and those of an account that failed.
function withoutClosed(kept, read, closed) {
  if (!kept.lists || !closed.size) return kept;
  const lists = Object.entries(kept.lists).map(([name, list]) => [name, read.ok && read.lists[name] ? list : { ...list, prs: list.prs.filter((pr) => !closed.has(pr.url)) }]);
  return { ...kept, lists: Object.fromEntries(lists) };
}

// keepPrs(kept, read) → what is kept after `read` (readPrs), for prModel, prsDue, changedHidden and
// capHidden: { kind: "read" | "noGh" | "signedOut", at, failed, accounts: [{ login, failed, lists, signIn? }] }.
// failed: why the read, or that account's part of it, isn't whole, else null; a search answered in
// part says so until it is read whole. A failed account keeps its earlier lists; an account gh no
// longer has is left out.
export function keepPrs(kept, read) {
  const before = kept?.kind === "read" ? kept.accounts : [];
  if (read.kind === "noGh" || read.kind === "signedOut") return { kind: read.kind, at: read.at, failed: null, accounts: [] };
  const next = (failed, accounts) => ({ kind: "read", at: read.at, failed, accounts });
  if (read.kind === "failed") return next(read.detail, before.map(({ login, lists }) => ({ login, failed: read.detail, lists })));
  const pairs = read.accounts.map((one) => [before.find((was) => was.login === one.login), one]);
  const closed = new Set(pairs.flatMap(([was, one]) => closedOf(was, one)));
  return next(null, pairs.map(([was, one]) => withoutClosed(keepAccount(was, one, read.at), one, closed)));
}

// prsDue(kept, now, busySince) → whether to read now: never while a read younger than
// PR_LIST_STUCK_MS goes; at once when nothing was read; SOON_MS after a merge of the user's own
// (drafts aside) was first answered UNKNOWN, once; else every PR_LIST_MS.
export function prsDue(kept, now, busySince) {
  if (busySince !== null && busySince !== undefined && now - busySince < PR_LIST_STUCK_MS) return false;
  if (!kept) return true;
  // A read made before the sooner one was due leaves it still to come.
  const soon = kept.accounts.some((one) => one.lists?.mine?.prs.some((pr) => pr.unsettled !== undefined && kept.at - pr.unsettled < SOON_MS - EARLY_MS));
  return now - kept.at >= (soon ? SOON_MS : PR_LIST_MS) - EARLY_MS;
}
