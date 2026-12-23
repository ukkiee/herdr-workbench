// The repositories a machine's folders are in, each with its remotes and its worktrees, read by one
// sh command a machine: what the PR popup finds a pull request's worktree with
// (core/domain/pr-worktree.js). Pure but for the exec it is handed: tested by worktree-places.test.mjs on real repositories.
//
// A machine without sh (Windows) can't be read this way and answers with a failure.

import { firstLine, repoName } from "./github.js";
import { checkoutOf } from "../domain/pr-worktree.js";

// The longest one read may take: it runs while the popup is open, for marks the list does without.
export const PLACES_TIMEOUT = 10000;

// Run as `sh -c PLACES_SCRIPT sh <folder>...`. Everything is NUL-ended, so a path may hold a line
// break: a tag that starts with @, then its values. A folder's "@folder" is followed by "@gone", or
// "@common" (git's folder of the whole repository), outside a bare one "@top" (its worktree), and
// "@head" (the ref its HEAD is on) or "@detached", neither when git couldn't read its HEAD; no tag, no
// repository. At a repository's first folder git's own lists follow, each ended by "@done" and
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
  "  head=$(git -C \"$d\" symbolic-ref -q HEAD 2>/dev/null)",
  "  case $? in 0) printf '@head\\0%s\\0' \"$head\";; 1) printf '@detached\\0';; esac",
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

// `git remote -v`: "<name>\t<address> (fetch)", the address as the person's settings expand it, and
// after it a partial clone's filter.
function remotesOf(listed) {
  return listed.split("\n").flatMap((line) => {
    const tab = line.indexOf("\t"), end = line.lastIndexOf(" (fetch)");
    return tab > 0 && end > tab ? [{ name: line.slice(0, tab), repo: repoName(line.slice(tab + 1, end)) }] : [];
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

// What git's three lists say, or null when one couldn't be read: { common, remotes, checkouts,
// upstreamOf(branch) }. `git config` exits 1 when nothing matched.
function listedOf(common, { remotes, branches, worktrees }) {
  if (remotes.code !== "0" || !["0", "1"].includes(branches.code) || worktrees.code !== "0") return null;
  const known = remotesOf(remotes.list.join("\0")), tracked = trackedOf(branches.list), checkouts = checkoutsOf(worktrees.list);
  const upstreamOf = (branch) => {
    const { remote, merge } = tracked.get(branch) ?? {};
    if (!remote || !merge) return null;
    const named = known.find((one) => one.name === remote);
    return { branch: branchName(merge), repo: named ? named.repo : repoName(remote) };
  };
  return { common, remotes: known, checkouts, upstreamOf };
}

// The repository of what git listed, with folders, the answers of the folders in it. git lists a
// checkout whose git folder is kept apart (a submodule) by that git folder: its path is then the
// worktree of a folder in it, and with none it is left out, as nothing says where it is.
function repositoryOf({ common, remotes, checkouts, upstreamOf }, folders) {
  const listed = checkouts.filter((one) => one.branch !== null), apart = (one) => one.path === common;
  const topOf = (one) => (apart(one) ? folders.find((folder) => checkoutOf(listed, folder) === one)?.top ?? null : one.path);
  return {
    common, remotes,
    root: folders.find((one) => one.top !== null)?.top ?? checkouts.find((one) => !apart(one))?.path ?? null,
    worktrees: listed.map((one) => ({ path: topOf(one), branch: one.branch, upstream: upstreamOf(one.branch) })).filter((one) => one.path !== null),
  };
}

// What the script printed → { folders, repos }, or null when its end is missing.
function parse(out) {
  const words = out.split("\0"), folders = [], repos = [], known = [];
  if (words.at(-2) !== "@end") return null;
  let lists = {};
  for (let i = 0; i < words.length - 2; i++) {
    const tag = words[i], folder = folders.at(-1);
    if (tag === "@folder") folders.push({ folder: words[++i], gone: false, common: null, top: null, branch: null, upstream: null, unread: false });
    else if (tag === "@gone") folder.gone = true;
    else if (tag === "@common") Object.assign(folder, { common: words[++i], unread: true });
    else if (tag === "@top") folder.top = words[++i];
    else if (tag === "@head") Object.assign(folder, { branch: branchName(words[++i]), unread: false });
    else if (tag === "@detached") folder.unread = false;
    else {
      const end = words.indexOf("@done", i);
      if (end < 0) return null;
      lists[tag.slice(1)] = { list: words.slice(i + 1, end), code: words[end + 1] };
      i = end + 1;
      if (tag !== "@worktrees") continue;
      const listed = listedOf(folder.common, lists);
      lists = {};
      if (listed) known.push(listed);
    }
  }
  for (const listed of known) {
    const own = folders.filter((one) => one.common === listed.common);
    for (const one of own) if (one.branch !== null) one.upstream = listed.upstreamOf(one.branch);
    repos.push(repositoryOf(listed, own));
  }
  return { folders, repos };
}

// readPlaces(exec, on, folders) → what git says of the folders on machine `on` (null: this computer).
// Never rejects:
//   { ok: true, folders, repos } | { ok: false, err }
//   folders: [{ folder, gone, common, top, branch, upstream, unread }], as asked. gone: no such folder;
//     common: its repository (git's common folder), null for none or one git refused; top: the worktree
//     it is in, null in a bare repository; branch: what its own HEAD is on, null when detached or
//     (unread: true) when git couldn't say; upstream: that branch's, as in worktrees.
//   repos: [{ common, root, remotes, worktrees }], one a repository; one git couldn't list whole is
//     missing here while its folders name it.
//     root: a checkout of it, or null. remotes: [{ name, repo }], repo "owner/name" on github.com,
//     else null.
//     worktrees: [{ path, branch, upstream }], those on a branch with their folder there, by the path
//     git lists, which may be another case or a link by now (pr-worktree.js checkoutOf).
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
