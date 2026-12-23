// New Worktree and Checkout Tag or Revision: the git side. No herdr import; every
// function returns { ok, code, out, err, msg?, … } and never throws.
//
//   worktreeSources(git, root)                      the New Worktree dialog's source list
//   sourceOnRemote(git, root, { remote, branch, headRepo })   where a worktree for a remote's branch starts
//   worktreesRoot(settings, home)                   where worktrees go (Herdr's setting)
//   worktreeFolder(git, root, base)                 the repository's folder there
//   repositoryName(git, root)                       the main repository's folder name
//   setupFacts(git, { root, path, branch })         the setup event's checkout and label
//   worktreePath(folder, branch)                    the location the dialog suggests
//   createWorktree(git, root, { source, newBranch?, upstream?, path })
//   checkoutRef(git, root, text)                    a detached HEAD at a tag, branch or hash
//
// The location is where Herdr puts a worktree it makes: <worktrees.directory>/<repository>/
// <slug of the branch>, with the same setting, default, repository name and slug, so a
// worktree made here sits with Herdr's own and its sidebar finds it the same way. As with
// Herdr, a name that is taken is not stepped past: git refuses it, and says why.
//
// The new worktree's git folder is under this repository's, outside the folder the
// panels watch: its own writes show here on the next read, not at once.

import { checkBranchName, checkoutRevision, hasRef, headBranch, remoteRepo } from "./git-branch.js";
import { repoName } from "./github.js";
import { remoteOf } from "../domain/branch-order.js";
import { sameRepository } from "../domain/pr-worktree.js";

const HEADS = "refs/heads/", REMOTES = "refs/remotes/";
const refused = (err, msg) => ({ ok: false, code: -1, out: "", err, msg });
// Checking out a big tree can take a while: as long as a commit may.
const ADD_TIMEOUT = 600000;

// The kind of machine a home folder is on: "windows" for a drive or a share (C:/Users/me,
// //server/home/me, either slash), "unix" for one from a single "/", null when not known.
// The repository's path can't tell: git names a Windows share "//server/share/repo".
const machineOf = (home) => {
  const own = typeof home === "string" ? home.replace(/\\/g, "/") : "";
  if (/^([A-Za-z]:\/|\/\/)/.test(own)) return "windows";
  return own.startsWith("/") ? "unix" : null;
};

// A path the dialog may hand to git as is: from the root on Unix, a drive or a share on
// Windows. It asks the machine nothing, so a Windows machine whose home folder can't be read
// still takes a typed drive path. "~" isn't one: nothing expands it on the way to git.
const fullPath = (path) => /^(\/|[A-Za-z]:[\\/]|\\\\)/.test(path);

// The end's "/" go, but not the one that is the top of a disk ("/", "H:/").
const trimEnd = (path) => {
  const trimmed = path.replace(/\/+$/, "");
  return trimmed === "" || /^[A-Za-z]:$/.test(trimmed) ? `${trimmed}/` : trimmed;
};

// worktreeSources(git, root) → { ok, branches: [{ name, scope: "local" | "remote", local?,
// checkedOut: path | null }], current: branch | null } or { ok: false, err }. Local
// branches first, then remote ones, each by name; a remote's HEAD is left out.
// checkedOut: the worktree that has that local branch checked out, this one included
// (%(worktreepath), git 2.23); null for a remote branch, which createWorktree checks out as
// a detached HEAD. local: what follows a remote branch's remote name, null when no remote
// fits, for the location the dialog suggests. git can't say which branch HEAD is on or what
// the remotes are: its failure, as when the branches can't be read.
export async function worktreeSources(git, root) {
  const [refs, head, remotes] = await Promise.all([
    git.read(root, ["for-each-ref", "--format=%(refname)%00%(symref)%00%(worktreepath)", HEADS, REMOTES]),
    headBranch(git, root),
    git.read(root, ["remote"]),
  ]);
  if (!refs.ok) return { ok: false, code: refs.code, out: "", err: refs.err || "git for-each-ref failed." };
  if (!head.ok) return { ok: false, code: head.code, out: "", err: head.err };
  if (!remotes.ok) return { ok: false, code: remotes.code, out: "", err: remotes.err || "git remote failed." };
  const remoteList = remotes.out.split("\n").map((s) => s.trim()).filter(Boolean);
  const local = [], remote = [];
  for (const line of refs.out.split("\n")) {
    const [ref, symref, path] = line.split("\0");
    if (!ref || symref) continue;
    if (ref.startsWith(HEADS)) local.push({ name: ref.slice(HEADS.length), scope: "local", checkedOut: path || null });
    else if (ref.startsWith(REMOTES)) {
      const name = ref.slice(REMOTES.length), fit = remoteOf(name, remoteList);
      remote.push({ name, scope: "remote", local: fit ? name.slice(fit.length + 1) : null, checkedOut: null });
    }
  }
  const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  return { ok: true, code: 0, out: "", err: "", branches: [...local.sort(byName), ...remote.sort(byName)], current: head.branch };
}

// sourceOnRemote(git, root, { remote, branch, headRepo }) → { ok: true, source, apart, tracks } or
// { ok: false, err, msg? }: where a worktree for that remote's branch starts, an entry of worktreeSources. The
// local branch of the same name when there is one, left where it is, with apart: { ahead,
// behind }, the commits only it has and only the remote branch has, or { err } when git can't
// count them. Else the remote branch, apart null. A remote branch that isn't there is a failure
// (worktree.notFetched), even with a local branch of that name: nothing else is picked for it.
// tracks: for a local source, otherUpstream's answer: what it tracks when that isn't the remote's
// branch. headRepo: the "owner/name" on github.com that remote is, so another remote of the same
// repository counts as it.
export async function sourceOnRemote(git, root, { remote, branch, headRepo = null }) {
  const r = await worktreeSources(git, root);
  if (!r.ok) return r;
  const name = `${remote}/${branch}`;
  const there = r.branches.find((b) => b.scope === "remote" && b.name === name);
  if (!there) return refused(`'${name}' isn't among the repository's branches, so there is nothing to open.`, { key: "worktree.notFetched", args: { name } });
  const own = r.branches.find((b) => b.scope === "local" && b.name === branch);
  if (!own) return { ok: true, source: there, apart: null, tracks: null };
  const [count, tracks] = await Promise.all([
    git.read(root, ["rev-list", "--left-right", "--count", `${HEADS}${branch}...${REMOTES}${name}`, "--"]),
    otherUpstream(git, root, { remote, branch, headRepo }),
  ]);
  const found = count.ok ? /^(\d+)\t(\d+)$/.exec(count.out.trim()) : null;
  return { ok: true, source: own, apart: found ? { ahead: Number(found[1]), behind: Number(found[2]) } : { err: count.err || "git rev-list failed." }, tracks };
}

// otherUpstream(git, root, { remote, branch, headRepo }) → what the local branch tracks when that isn't the
// branch of the same name on that remote or on another remote of headRepo: { remote, branch }, remote a
// name or an address, null for a local branch; { err } when git can't say; null for no upstream or
// that one. Read from the settings: git names no upstream that the remote isn't set to fetch.
async function otherUpstream(git, root, { remote, branch, headRepo }) {
  const [to, merge] = await Promise.all(["remote", "merge"].map((key) => git.read(root, ["config", "--get", `branch.${branch}.${key}`])));
  // git config answers 1 for a key that isn't set.
  const failed = [to, merge].find((r) => !r.ok && r.code !== 1);
  if (failed) return { err: failed.err || "git config failed." };
  if (!to.ok || !merge.ok) return null;
  const at = to.out.replace(/\n$/, ""), ref = merge.out.replace(/\n$/, "");
  const found = { remote: at === "." ? null : at, branch: ref.startsWith(HEADS) ? ref.slice(HEADS.length) : ref };
  if (ref !== HEADS + branch || found.remote === null) return found;
  if (at === remote) return null;
  const is = await remoteRepo(git, root, at);
  // 2: no remote of that name, so it is an address.
  if (!is.ok && is.code !== 2) return { err: is.err || "git remote failed." };
  return sameRepository(is.ok ? is.repo : repoName(at), headRepo) ? null : found;
}

// sourceTaken(source, { newBranch }) → whether the New Worktree dialog warns that the
// source branch is checked out in a worktree: only when the source itself would be
// checked out. With a new branch the source is only where that branch starts.
export function sourceTaken(source, { newBranch = false } = {}) {
  return Boolean(source?.checkedOut) && !newBranch;
}

// pathSlug(branch) → the folder name Herdr gives a branch's worktree: after NFC, Unicode
// letters, combining marks, digits, ".", "_" and "-" stay as they are (case too); each run
// of anything else is one "-"; no "-" at either end. A name with nothing left (only
// symbols) is "branch-" and the FNV-1a hash of its code points, so two such branches don't
// share a folder; so is "." or ".." (from "!.!"), which would name the repository's folder
// itself or the one above it.
export function pathSlug(branch) {
  const normalized = String(branch ?? "").normalize("NFC");
  const slug = normalized.replace(/[^\p{L}\p{M}\p{N}._-]+/gu, "-").replace(/^-+|-+$/g, "");
  if (slug && slug !== "." && slug !== "..") return slug;
  let hash = 2166136261;
  for (const char of normalized) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  return `branch-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

// Herdr's default for worktrees.directory.
export const DEFAULT_WORKTREES = "~/.herdr/worktrees";

// worktreesRoot(settings, home) → { ok: true, root } or { ok: false, err, msg }: the folder
// worktrees go in, from Herdr's settings.json ({ state: "missing" | "ok" | "error", file,
// text?, err? }; worktree-host.js readHerdrSettings) as Herdr reads it: no file, or
// `worktrees.directory` missing or null, is the default; "\" is "/"; "~" and "~/…" start at
// `home`, the home folder of the space's machine; the end's "/" go, but for the top of a
// disk. Anything else gives no folder and the dialog says why rather than suggest one Herdr
// wouldn't use: a file that can't be read or isn't JSON (an empty one too), a value that
// isn't a non-empty string
// starting at "/", "~/", a drive or a share, and a drive or share ("\\server\share") path when
// the machine isn't known to be Windows (machineOf).
export function worktreesRoot(settings, home) {
  const file = settings?.file ?? "settings.json";
  if (settings?.state === "error") return refused(`Herdr's settings (${file}) can't be read, so no location is suggested: ${settings.err ?? ""}`, { key: "worktree.settingsUnread", args: { file, err: settings.err ?? "" } });
  let value = {};
  if (settings?.state === "ok") {
    try { value = JSON.parse(settings.text); } catch { return refused(`Herdr's settings (${file}) aren't JSON, so no location is suggested.`, { key: "worktree.settingsBroken", args: { file } }); }
  }
  const dir = value?.worktrees?.directory ?? DEFAULT_WORKTREES;
  const bad = () => refused(`worktrees.directory in Herdr's settings (${file}) must be a full path or start with ~/, so no location is suggested.`, { key: "worktree.settingsBadDir", args: { file } });
  if (typeof dir !== "string" || !dir.trim()) return bad();
  // Told from the home as it is: "/" and "H:/" cut of their "/" would name no machine.
  const kind = machineOf(home);
  const own = kind ? home.replace(/\\/g, "/") : null;
  const noHome = () => refused("The home folder of the space's machine isn't known, so no location is suggested.", { key: "worktree.noHome", args: {} });
  let path = dir.replace(/\\/g, "/");
  if (path === "~" || path.startsWith("~/")) {
    if (!own) return noHome();
    path = path === "~" ? own : own.replace(/\/+$/, "") + path.slice(1);
  }
  // Told from the setting as written: with its "\" as "/", a share looks like a folder from the
  // root of a machine that isn't Windows.
  const share = dir.startsWith("\\\\");
  if (share || !path.startsWith("/")) {
    if (!share && !/^[A-Za-z]:\//.test(path)) return bad();
    if (!own) return noHome();
    if (kind !== "windows") return refused(`worktrees.directory in Herdr's settings (${file}) is a Windows path, and the space's machine isn't Windows, so no location is suggested.`, { key: "worktree.settingsNotWindows", args: { file } });
  }
  return { ok: true, root: trimEnd(path) };
}

// setupFacts(git, { root, path, branch }) → { worktree: { path, branch }, label }: what the setup
// step's event tells of a worktree just made, read in that step, outside the write lock. branch
// is what the checkout at `path` has now (a post-checkout hook may have detached or moved it),
// null when detached; when git can't read its HEAD, the `branch` asked for. label: the
// repository's name (repositoryName), the root folder's name when git can't say.
export async function setupFacts(git, { root, path, branch = null }) {
  const [name, head] = await Promise.all([repositoryName(git, root), headBranch(git, path)]);
  const now = head.ok ? head.branch : branch;
  const label = name.ok ? name.name : String(root ?? "").replace(/\/+$/, "").split("/").pop() ?? "";
  return { worktree: { path, branch: now }, label };
}

// repositoryName(git, root) → { ok: true, name } or git's failure: the main repository's
// folder name (git's common dir, the same from a linked worktree; for a repository kept bare as
// <project>/.bare, the project's).
export async function repositoryName(git, root) {
  const common = await git.read(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const dir = common.ok ? common.out.trim().replace(/\/+$/, "") : "";
  if (!dir) return { ok: false, code: common.code, out: "", err: common.err || "git rev-parse failed." };
  const main = dir.endsWith("/.git") ? dir.slice(0, -5) : dir;
  const parts = main.split("/");
  const name = parts.at(-1) === ".bare" && parts.length > 2 ? parts.at(-2) : parts.at(-1);
  return { ok: true, code: 0, out: "", err: "", name };
}

// worktreeFolder(git, root, base) → { ok: true, folder } or git's failure: the folder this
// repository's worktrees go in under `base` (worktreesRoot), named after the repository
// (repositoryName).
export async function worktreeFolder(git, root, base) {
  const r = await repositoryName(git, root);
  if (!r.ok) return r;
  return { ok: true, code: 0, out: "", err: "", folder: `${String(base).replace(/\/+$/, "")}/${r.name}` };
}

// worktreePath(folder, branch) → <folder>/<slug>, or "" without a folder or a branch. Worked
// out at once, so the dialog's field never shows the path of a branch no longer chosen.
export function worktreePath(folder, branch) {
  return folder && String(branch ?? "") ? `${folder}/${pathSlug(branch)}` : "";
}

// createWorktree(git, root, { source: { name, scope }, newBranch?, upstream?, path }) → git's result
// with path (where the worktree is: the path asked for, but for a drive or share path on a
// machine that isn't Windows, which git takes as a folder inside the repository) and branch
// (the branch checked out there, null for a detached HEAD). With
// newBranch, that branch is made at the source and checked out there; from a remote branch
// it tracks nothing (--no-track: git would make the remote branch its upstream, and a push
// would go there), unless upstream: { remote, branch } names that same remote branch: then it
// tracks it, whatever branch.autoSetupMerge says. An upstream that isn't the source, or with no
// newBranch, is refused (worktree.badUpstream).
// Without one, a local source is checked out there: git refuses one another worktree has,
// and its words come back. One that is no longer a branch is refused (worktree.sourceGone): git would
// take a tag, or make a branch from a remote's, of that name. A remote source without one gives a detached HEAD at its
// commit. path must be a full path on the repository's machine (fullPath).
//
// git can fail after it has made the worktree (a post-checkout hook that exits non-zero):
// a worktree at the location asked for, with the HEAD asked for, that wasn't there before
// comes back ok, with git's words as worktree.madeWithError. git makes a new branch before it
// finds the location taken, and keeps it when it then fails: that failure comes back as
// worktree.leftTracking or worktree.leftBranch (the branch, and the upstream git saved for it)
// with changed: true, so the screens read the repository again. They say the branch is there,
// not who made it: another git client may have, just before the add.
export async function createWorktree(git, root, { source, newBranch, upstream = null, path } = {}) {
  if (!source || typeof source.name !== "string" || !source.name) return refused("Choose a branch to start from.", { key: "worktree.needSource", args: {} });
  const where = String(path ?? "").trim();
  if (!where) return refused("Enter a location.", { key: "worktree.needPath", args: {} });
  if (!fullPath(where)) return refused(`'${where}' is not a full path.`, { key: "worktree.pathNotFull", args: { path: where } });
  const remote = source.scope === "remote";
  const from = remote ? REMOTES + source.name : source.name;
  const wanted = typeof newBranch === "string" ? newBranch.trim() : "";
  const tracks = upstream ? `${upstream.remote}/${upstream.branch}` : null;
  if (tracks && !(wanted && remote && source.name === tracks)) return refused(`'${tracks}' can't be the upstream: the worktree doesn't start a new branch there.`, { key: "worktree.badUpstream", args: { name: tracks } });
  // git takes a remote branch as an upstream only when its remote is set to fetch it, and a
  // clone of one branch isn't: this command alone is told so.
  const args = [...(tracks ? ["-c", `remote.${upstream.remote}.fetch=+${HEADS}${upstream.branch}:${from}`] : []), "worktree", "add"];
  let branch = remote ? null : source.name;
  if (wanted) {
    const check = await checkBranchName(git, root, wanted);
    if (!check.ok) return refused(check.reason, check.msg);
    branch = wanted;
    // The full ref: a local branch and a tag may share a name.
    args.push(...(tracks ? ["--track"] : remote ? ["--no-track"] : []), "-b", wanted, "--end-of-options", where, remote ? from : HEADS + source.name);
  } else {
    // A local branch by its short name: the full ref would detach HEAD instead. --detach: git
    // would check out a local branch whose name is the remote branch's full ref.
    args.push(...(remote ? ["--detach"] : []), "--end-of-options", where, from);
  }
  // A detached HEAD is the one asked for only at the remote branch's commit: another git client may
  // have made its own there. Read before the add, as a fetch may move the branch while it checks out.
  const tip = branch ? null : await git.read(root, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${from}^{commit}`]);
  const before = await worktreeList(git, root);
  if (!before.ok) return { ...before, ok: false, err: before.err || "git worktree list failed.", path: where, branch };
  if (!remote && !wanted) {
    const there = await hasRef(git, root, HEADS + source.name);
    if (!there.ok) return { ...there, err: there.err || "git rev-parse failed.", path: where, branch };
    if (!there.found) return refused(`There is no local branch '${source.name}' any more, so no worktree was made.`, { key: "worktree.sourceGone", args: { branch: source.name } });
  }
  const r = { ...(await git(root, args, { timeout: ADD_TIMEOUT })), path: where, branch };
  // A drive or share path in a repository on a machine that isn't Windows: `where` names no folder
  // of its own there, so git is asked which one it made.
  const inside = !where.startsWith("/") && /^\/(?!\/)/.test(root);
  if (r.ok) return inside ? { ...r, path: (await topOf(git, root, where)) ?? where } : r;
  const after = await worktreeList(git, root);
  const asked = (w) => (branch ? w.branch === HEADS + branch : w.branch === null && tip.ok && w.head === tip.out.trim());
  const fresh = after.ok ? after.list.filter((w) => asked(w) && !before.list.some((b) => b.at === w.at)) : [];
  const top = fresh.length ? await topOf(git, root, where) : null;
  if (top !== null && fresh.some((w) => folded(w.at) === folded(`worktree ${top}`))) {
    const why = (r.err || "").trim(), path = inside ? top : where;
    return { ...r, ok: true, path, err: `The worktree at '${path}' was made, but git reported an error: ${why}`, msg: { key: "worktree.madeWithError", args: { path, err: why } } };
  }
  return wanted ? leftBehind(git, root, r) : r;
}

// The top folder of the worktree at `where`, as git run in `root` finds it, its links resolved;
// null when git can't say.
async function topOf(git, root, where) {
  const r = await git.read(root, ["-C", where, "rev-parse", "--show-toplevel"]);
  return r.ok ? r.out.replace(/\n$/, "") : null;
}

// git lists a worktree in the case it was asked for and names its top folder in the disk's: on
// a disk that takes both for one folder the two may differ in case or in Unicode form.
const folded = (path) => path.normalize("NFC").toLowerCase();

// The local branches by their full names as git keeps them (case and all), each with the
// upstream git has saved for it ("" for none). → { ok, heads: Map } or git's failure.
async function localHeads(git, root) {
  const r = await git.read(root, ["for-each-ref", "--format=%(refname)%00%(upstream:short)", HEADS]);
  if (!r.ok) return r;
  const heads = new Map();
  for (const line of r.out.split("\n")) {
    if (!line) continue;
    const [ref, upstream = ""] = line.split("\0");
    heads.set(ref, upstream);
  }
  return { ...r, heads };
}

// The worktrees git has registered: { at, head, branch } each, `at` the "worktree" line as git
// writes it (the same path is the same line in two lists), head the commit HEAD is at or null,
// branch its full ref or null.
async function worktreeList(git, root) {
  const r = await git.read(root, ["worktree", "list", "--porcelain", "-z"]);
  if (!r.ok) return r;
  const list = [];
  for (const line of r.out.split("\0")) {
    if (line.startsWith("worktree ")) list.push({ at: line, head: null, branch: null });
    else if (line.startsWith("HEAD ") && list.length) list.at(-1).head = line.slice(5);
    else if (line.startsWith("branch ") && list.length) list.at(-1).branch = line.slice(7);
  }
  return { ...r, list };
}

// The failure of a worktree add that was to make r.branch: with worktree.leftTracking or
// worktree.leftBranch when the branch is there now, the upstream the one git saved (it can
// make the branch and fail to record what it tracks). When git can't say, the failure as
// it came, still marked changed (a read too many is harmless; a branch nobody sees isn't).
async function leftBehind(git, root, r) {
  const listed = await localHeads(git, root);
  if (!listed.ok || !listed.heads.has(HEADS + r.branch)) return { ...r, changed: !listed.ok };
  const upstream = listed.heads.get(HEADS + r.branch);
  const why = (r.err || "").trim();
  return upstream
    ? { ...r, changed: true, err: `The worktree wasn't made: ${why} Branch '${r.branch}' is in the repository now, tracking '${upstream}'.`, msg: { key: "worktree.leftTracking", args: { err: why, branch: r.branch, upstream } } }
    : { ...r, changed: true, err: `The worktree wasn't made: ${why} Branch '${r.branch}' is in the repository now.`, msg: { key: "worktree.leftBranch", args: { err: why, branch: r.branch } } };
}

// checkoutRef(git, root, text, { run }) → git's result: HEAD detached at the commit a tag,
// branch or hash names; a name nothing has is refused and HEAD stays. run(hash): what
// checks the commit out (default checkoutRevision), for a screen that offers Smart.
export async function checkoutRef(git, root, text, { run = (hash) => checkoutRevision(git, root, hash) } = {}) {
  const ref = String(text ?? "").trim();
  if (!ref) return refused("Enter a reference name or a commit hash.", { key: "worktree.enterRef", args: {} });
  const found = ref.startsWith("-") ? { ok: false } : await git.read(root, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`]);
  if (!found.ok || !found.out.trim()) return refused(`Nothing is called '${ref}'.`, { key: "worktree.unknownRef", args: { ref } });
  return run(found.out.trim());
}
