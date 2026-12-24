// What blocks one of the person's own pull requests: its open review conversations and the checks that
// failed on its last commit, in one GraphQL request as the account that made it. gh runs on this
// computer (github.js). Read only. Pure but for the exec it is handed: tested by
// blockers-read.test.mjs with a stand-in gh that serves recorded answers.
//
// readBlockers({ exec }, { repo, number, login }) resolves one of, and never rejects:
//   { kind: "noGh" } | { kind: "failed", detail, signIn? }     signIn: as readPrs' (pr-read.js)
//   { kind: "read", as, threads, checks, moreThreads, moreChecks, partial }
//     as: the account gh ran as, null for its active one: a read of a check goes the same way (check-read.js).
//     threads: the open conversations, [{ key, path, line, outdated, url, more, comments }]
//       line: the original line of an outdated one; null for one on the whole file, or not known.
//       comments: [{ author, text }], the first one and its replies. more: it has more than these.
//     checks: the failed ones, [{ key, name, url, id, actions }]
//       id: the check run's number, another one once it ran again; null for a commit status, which has nothing
//       more to read. actions: it is GitHub Actions', so it has a log.
//     url: where it is on the web, or null when that isn't an https address (a thread's: GitHub's).
//     key: the same for the same one in the next read.
//     moreThreads, moreChecks: there are more than one answer holds, so none here isn't none.
//     partial: why some of what was asked for is missing, in one line, or null.

import { shownLine, shownText } from "../domain/blockers.js";
import { HOST, FAILED_RUNS, accountsOf, errorWords, graphql } from "./github.js";

const QUERY = "query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { " +
  "reviewThreads(first: 100) { totalCount nodes { isResolved isOutdated path line originalLine comments(first: 50) { totalCount nodes { author { login } bodyText url } } } } " +
  "commits(last: 1) { nodes { commit { statusCheckRollup { state contexts(first: 100) { totalCount nodes { __typename ... on CheckRun { databaseId name conclusion detailsUrl checkSuite { app { slug } } } ... on StatusContext { context state targetUrl } } } } } } } " +
  "} } }";

// GitHub Actions' name among the apps that make checks.
const ACTIONS = "github-actions";
const FAILED_STATES = ["FAILURE", "ERROR"];
// An address opened in the browser: https, and a host with no sign-in before it. A check's may be any service's.
const WEB = /^https:\/\/[A-Za-z0-9.-]+(?::[0-9]+)?(?:[/?#][^\s\p{Cc}]*)?$/u;
const webUrl = (url) => (typeof url === "string" && WEB.test(url) ? url : null);
const githubUrl = (url) => (webUrl(url)?.startsWith(`https://${HOST}/`) ? url : null);

const isMore = (connection) => connection.totalCount > connection.nodes.length;

// → { list, more, holes } or null when the conversations aren't there. holes: one of them, or a comment in
// one, couldn't be read.
function threadsOf(connection) {
  if (!Array.isArray(connection?.nodes)) return null;
  let holes = false;
  const list = [];
  for (const node of connection.nodes) {
    if (node?.isResolved === true) continue;
    const comments = (node?.comments?.nodes ?? []).filter((one) => typeof one?.bodyText === "string");
    if (comments.length < (node?.comments?.nodes?.length ?? 0)) holes = true;
    if (node?.isResolved !== false || typeof node.path !== "string" || !comments.length) { holes = true; continue; }
    const outdated = node.isOutdated === true, line = outdated ? node.originalLine : node.line, url = githubUrl(comments[0].url);
    list.push({
      key: `thread:${url ?? `${node.path}:${line}:${list.length}`}`,
      path: shownLine(node.path),
      line: Number.isInteger(line) ? line : null,
      outdated,
      url,
      more: isMore(node.comments),
      // A deleted account has no author: GitHub shows it as ghost.
      comments: comments.map((one) => ({ author: one.author?.login ?? "ghost", text: shownText(one.bodyText) })),
    });
  }
  return { list, more: isMore(connection), holes };
}

// → as threadsOf, for the failed checks of the last commit.
function checksOf(connection) {
  const commit = connection?.nodes?.[0]?.commit;
  if (!commit || commit.statusCheckRollup === undefined) return null;
  const rollup = commit.statusCheckRollup;
  // A commit without checks has no rollup.
  if (rollup === null) return { list: [], more: false, holes: false };
  if (!Array.isArray(rollup.contexts?.nodes)) return null;
  const read = rollup.contexts.nodes.filter((one) => typeof (one?.name ?? one?.context) === "string");
  const failed = read.filter((one) => FAILED_RUNS.includes(String(one.conclusion).toLowerCase()) || FAILED_STATES.includes(one.state));
  const names = new Map(), more = isMore(rollup.contexts);
  const list = failed.map((one) => {
    const name = shownLine(one.name ?? one.context), nth = names.get(name) ?? 0;
    names.set(name, nth + 1);
    // A check run again has another address, so its name stands for it.
    return { key: `check:${nth}:${name}`, name, url: webUrl(one.detailsUrl ?? one.targetUrl), id: Number.isSafeInteger(one.databaseId) ? one.databaseId : null, actions: one.checkSuite?.app?.slug === ACTIONS };
  });
  // GitHub's own sum says that one failed: none here is one that didn't come.
  const missed = !list.length && !more && FAILED_STATES.includes(rollup.state);
  return { list, more, holes: read.length < rollup.contexts.nodes.length || missed };
}

export async function readBlockers({ exec }, { repo, number, login }) {
  const known = await accountsOf(exec);
  if (known.gone) return { kind: known.gone };
  if (known.failed !== undefined) return { kind: "failed", detail: known.failed };
  if (!known.logins.includes(login)) return { kind: "failed", detail: `gh isn't signed in as ${login}`, signIn: true };
  const [owner, name] = repo.split("/"), as = known.fromEnv && login === known.active ? null : login;
  const r = await graphql(exec, login, as, QUERY, { owner, name, number });
  if (r.gone) return { kind: r.gone };
  if (r.failed !== undefined) return { kind: "failed", detail: r.failed, ...(r.signIn && { signIn: true }) };
  const pull = r.data?.repository?.pullRequest, threads = threadsOf(pull?.reviewThreads), checks = checksOf(pull?.commits);
  if (!threads && !checks) return { kind: "failed", detail: r.why };
  const holes = !threads || !checks || threads.holes || checks.holes;
  return {
    kind: "read",
    as,
    threads: threads?.list ?? [],
    checks: checks?.list ?? [],
    moreThreads: threads?.more ?? false,
    moreChecks: checks?.more ?? false,
    partial: r.errors.length ? errorWords(r.errors[0]) : r.said ?? (holes ? "GitHub left some of it out" : null),
  };
}
