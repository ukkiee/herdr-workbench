// The repositories a machine's folders are in, each with its remotes and its worktrees, read by one
// sh command a machine: what the PR popup finds a pull request's worktree with
// (core/domain/pr-worktree.js). Pure but for the exec it is handed: tested by worktree-places.test.mjs on real repositories.
//
// A machine without sh (Windows) can't be read this way and answers with a failure.

import { firstLine, githubRepo } from "./github.js";

// The longest one read may take: it runs while the popup is open, for marks the list does without.
export const PLACES_TIMEOUT = 10000;

// Run as `sh -c PLACES_SCRIPT sh <folder>...`. Everything is NUL-ended, so a path may hold a line
// break: a tag that starts with @, then its values. A folder's "@folder" is followed by "@gone", or
// "@common" (git's folder of the whole repository) and, outside a bare one, "@top" (its worktree); no
// tag, no repository. At a repository's first folder git's own lists follow, each ended by "@done" and
// git's exit code. "@end" closes a whole answer. A command substitution drops the line breaks at a
// path's end, so an x is printed after it and taken off again.
// 127: no git on that machine.
const PLACES_SCRIPT = [
  "command -v git >/dev/null 2>&1 || exit 127",
  "LC_ALL=C; GIT_OPTIONAL_LOCKS=0; export LC_ALL GIT_OPTIONAL_LOCKS",
  "nl='",
  "'; seen=",
  "for d do",
  "  printf '@folder\\0%s\\0' \"$d\"",
  "  [ -d \"$d\" ] || { printf '@gone\\0'; continue; }",
  "  common=$(git -C \"$d\" rev-parse --path-format=absolute --git-common-dir 2>/dev/null && printf x) || continue",
  "  common=${common%\"${nl}x\"}",
  "  printf '@common\\0%s\\0' \"$common\"",
  "  if top=$(git -C \"$d\" rev-parse --path-format=absolute --show-toplevel 2>/dev/null && printf x); then",
  "    top=${top%\"${nl}x\"}",
  "    printf '@top\\0%s\\0' \"$top\"",
  "  fi",
  // No absolute path git prints holds "//", so a whole one stands between two.
  "  case $seen in *\"//$common//\"*) continue;; esac",
  "  seen=\"$seen//$common//\"",
  "  printf '@remotes\\0'; git -C \"$d\" remote -v 2>/dev/null; printf '\\0@done\\0%s\\0' \"$?\"",
  "  printf '@branches\\0'; git -C \"$d\" config -z --get-regexp '^branch\\..*\\.(remote|merge)$' 2>/dev/null; printf '@done\\0%s\\0' \"$?\"",
  "  printf '@worktrees\\0'; git -C \"$d\" worktree list --porcelain -z 2>/dev/null; printf '@done\\0%s\\0' \"$?\"",
  "done",
  "printf '@end\\0'",
].join("\n");
const NO_GIT = 127;

const HEADS = "refs/heads/";
const branchName = (ref) => (ref.startsWith(HEADS) ? ref.slice(HEADS.length) : ref);
const repoOf = (address) => { const at = githubRepo(address); return at && `${at.owner}/${at.name}`; };

// `git remote -v`: "<name>\t<address> (fetch)", the address as the person's settings expand it, and
// after it a partial clone's filter.
function remotesOf(listed) {
  return listed.split("\n").flatMap((line) => {
    const tab = line.indexOf("\t"), end = line.lastIndexOf(" (fetch)");
    return tab > 0 && end > tab ? [{ name: line.slice(0, tab), repo: repoOf(line.slice(tab + 1, end)) }] : [];
  });
}

// "branch.<name>.remote\n<value>" and "….merge\n<ref>" → name → { remote, merge }. The last value
// stands.
function trackedOf(entries) {
  const tracked = new Map();
  for (const entry of entries) {
    const at = entry.indexOf("\n"), key = entry.slice("branch.".length, at), dot = key.lastIndexOf(".");
    if (at < 0) continue;
    tracked.set(key.slice(0, dot), { ...tracked.get(key.slice(0, dot)), [key.slice(dot + 1)]: entry.slice(at + 1) });
  }
  return tracked;
}

// `git worktree list --porcelain -z`: one's lines, then an empty one. A bare one is no checkout, and
// one git calls prunable has lost its folder.
function checkoutsOf(lines) {
  const list = [];
  let one = null;
  for (const line of lines) {
    if (one === null) {
      if (line.startsWith("worktree ")) list.push((one = { path: line.slice("worktree ".length), branch: null }));
    } else if (line === "") one = null;
    else if (line.startsWith("branch ")) one.branch = branchName(line.slice("branch ".length));
    else if (line === "bare" || line === "prunable" || line.startsWith("prunable ")) one.lost = true;
  }
  return list.filter((each) => !each.lost);
}

// The repository of git's three lists, or null when one couldn't be read. `git config` exits 1 when
// nothing matched.
function repositoryOf(common, { remotes, branches, worktrees }) {
  if (remotes.code !== "0" || !["0", "1"].includes(branches.code) || worktrees.code !== "0") return null;
  const known = remotesOf(remotes.list.join("\0")), tracked = trackedOf(branches.list), checkouts = checkoutsOf(worktrees.list);
  const upstreamOf = (branch) => {
    const { remote, merge } = tracked.get(branch) ?? {};
    if (!remote || !merge) return null;
    const named = known.find((one) => one.name === remote);
    return { branch: branchName(merge), repo: named ? named.repo : repoOf(remote) };
  };
  return {
    common, root: checkouts[0]?.path ?? null, remotes: known,
    worktrees: checkouts.filter((one) => one.branch !== null).map(({ path, branch }) => ({ path, branch, upstream: upstreamOf(branch) })),
  };
}

// What the script printed → { folders, repos }, or null when its end is missing.
function parse(out) {
  const words = out.split("\0"), folders = [], repos = [];
  if (words.at(-2) !== "@end") return null;
  let lists = {};
  for (let i = 0; i < words.length - 2; i++) {
    const tag = words[i], folder = folders.at(-1);
    if (tag === "@folder") folders.push({ folder: words[++i], gone: false, common: null, top: null });
    else if (tag === "@gone") folder.gone = true;
    else if (tag === "@common") folder.common = words[++i];
    else if (tag === "@top") folder.top = words[++i];
    else {
      const end = words.indexOf("@done", i);
      if (end < 0) return null;
      lists[tag.slice(1)] = { list: words.slice(i + 1, end), code: words[end + 1] };
      i = end + 1;
      if (tag !== "@worktrees") continue;
      const repo = repositoryOf(folder.common, lists);
      lists = {};
      if (repo) repos.push(repo);
    }
  }
  for (const repo of repos) repo.root = folders.find((one) => one.common === repo.common && one.top !== null)?.top ?? repo.root;
  return { folders, repos };
}

// readPlaces(exec, on, folders) → what git says of the folders on machine `on` (null: this computer).
// Never rejects:
//   { ok: true, folders, repos } | { ok: false, err }
//   folders: [{ folder, gone, common, top }], as asked. gone: no such folder; common: its repository
//     (git's common folder), null for none or one git refused; top: the worktree it is in, null in a
//     bare repository.
//   repos: [{ common, root, remotes, worktrees }], one a repository; one git couldn't list whole is
//     missing here while its folders name it.
//     root: a checkout of it, or null. remotes: [{ name, repo }], repo "owner/name" on github.com,
//     else null.
//     worktrees: [{ path, branch, upstream }], those on a branch with their folder there.
//     upstream: { branch, repo } as the branch's settings name it, or null.
export async function readPlaces(exec, on, folders) {
  let r;
  try {
    r = await exec("sh", ["-c", PLACES_SCRIPT, "sh", ...folders], { on, timeout: PLACES_TIMEOUT });
  } catch (error) {
    return { ok: false, err: String(error?.message ?? error) };
  }
  if (r.code !== 0) return { ok: false, err: r.code === NO_GIT ? "git isn't installed there" : firstLine(r.stderr) || `sh exited ${r.code}` };
  const got = parse(r.stdout);
  return got ? { ok: true, ...got } : { ok: false, err: "The answer was cut short" };
}
