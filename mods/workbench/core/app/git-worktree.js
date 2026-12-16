// New Worktree and Checkout Tag or Revision: the git side. No herdr import; every
// function returns { ok, code, out, err, msg?, … } and never throws.
//
//   worktreeSources(git, root)                      the New Worktree dialog's source list
//   worktreesRoot(settings, home)                   where worktrees go (Herdr's setting)
//   worktreeFolder(git, root, base)                 the repository's folder there
//   worktreePath(folder, branch)                    the location the dialog suggests
//   createWorktree(git, root, { source, newBranch?, path, home? })
//   checkoutRef(git, root, text)                    a detached HEAD at a tag, branch or hash
//
// The location is where Herdr puts a worktree it makes: <worktrees.directory>/<repository>/
// <slug of the branch>, with the same setting, default, repository name and slug, so a
// worktree made here sits with Herdr's own and its sidebar finds it the same way. As with
// Herdr, a name that is taken is not stepped past: git refuses it, and says why.
//
// The new worktree's git folder is under this repository's, outside the folder the
// panels watch: its own writes show here on the next read, not at once.

import { checkBranchName, checkoutRevision, hasRef, headBranch, localNameOf } from "./git-branch.js";
import { remoteOf } from "../domain/branch-order.js";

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

// A path the dialog may hand to git as is: from the root, or on Windows from a drive or a
// share. Only when the machine is known to be Windows: elsewhere git takes a drive path as
// a folder inside the repository. "~" isn't one: nothing expands it on the way to git.
const fullPath = (path, home) => path.startsWith("/") || (machineOf(home) === "windows" && /^([A-Za-z]:[\\/]|\\\\)/.test(path));

// worktreeSources(git, root) → { ok, branches: [{ name, scope: "local" | "remote", local?,
// checkedOut: path | null }], current: branch | null } or { ok: false, err }. Local
// branches first, then remote ones, each by name; a remote's HEAD is left out.
// checkedOut: the worktree that has that local branch checked out, this one included
// (%(worktreepath), git 2.23). A remote branch is checked out as the local branch of its
// name (local: what follows its remote's name, null when no remote fits; createWorktree),
// so it carries that one's. git can't say which branch HEAD is on or what the remotes
// are: its failure, as when the branches can't be read.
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
    else if (ref.startsWith(REMOTES)) remote.push({ name: ref.slice(REMOTES.length), scope: "remote" });
  }
  const at = new Map(local.map((b) => [b.name, b.checkedOut]));
  for (const b of remote) {
    const fit = remoteOf(b.name, remoteList);
    b.local = fit ? b.name.slice(fit.length + 1) : null;
    b.checkedOut = b.local === null ? null : at.get(b.local) ?? null;
  }
  const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  return { ok: true, code: 0, out: "", err: "", branches: [...local.sort(byName), ...remote.sort(byName)], current: head.branch };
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
// `home`, the home folder of the space's machine; the end's "/" go. Anything else gives no
// folder and the dialog says why rather than suggest one Herdr wouldn't use: a file that
// can't be read or isn't JSON (an empty one too), a value that isn't a non-empty string
// starting at "/", "~/" or a drive, and a drive path when the machine isn't known to be
// Windows (machineOf).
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
  const own = machineOf(home) ? home.replace(/\\/g, "/").replace(/\/$/, "") : null;
  const noHome = () => refused("The home folder of the space's machine isn't known, so no location is suggested.", { key: "worktree.noHome", args: {} });
  let path = dir.replace(/\\/g, "/");
  if (path === "~" || path.startsWith("~/")) {
    if (!own) return noHome();
    path = own + path.slice(1);
  }
  if (!path.startsWith("/")) {
    if (!/^[A-Za-z]:\//.test(path)) return bad();
    if (!own) return noHome();
    if (machineOf(own) !== "windows") return refused(`worktrees.directory in Herdr's settings (${file}) is a Windows path, and the space's machine isn't Windows, so no location is suggested.`, { key: "worktree.settingsNotWindows", args: { file } });
  }
  return { ok: true, root: path.replace(/\/+$/, "") };
}

// worktreeFolder(git, root, base) → { ok: true, folder } or git's failure: the folder this
// repository's worktrees go in under `base` (worktreesRoot), named after the main
// repository's folder (git's common dir, the same from a linked worktree; for a repository
// kept bare as <project>/.bare, the project's).
export async function worktreeFolder(git, root, base) {
  const common = await git.read(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const dir = common.ok ? common.out.trim().replace(/\/+$/, "") : "";
  if (!dir) return { ok: false, code: common.code, out: "", err: common.err || "git rev-parse failed." };
  const main = dir.endsWith("/.git") ? dir.slice(0, -5) : dir;
  const parts = main.split("/");
  const name = parts.at(-1) === ".bare" && parts.length > 2 ? parts.at(-2) : parts.at(-1);
  return { ok: true, code: 0, out: "", err: "", folder: `${String(base).replace(/\/+$/, "")}/${name}` };
}

// worktreePath(folder, branch) → <folder>/<slug>, or "" without a folder or a branch. Worked
// out at once, so the dialog's field never shows the path of a branch no longer chosen.
export function worktreePath(folder, branch) {
  return folder && String(branch ?? "") ? `${folder}/${pathSlug(branch)}` : "";
}

// createWorktree(git, root, { source: { name, scope }, newBranch?, path, home? }) → git's
// result with path and branch (the branch checked out there). With newBranch, that branch is made
// at the source and checked out there; from a remote branch it tracks nothing
// (--no-track: git would make the remote branch its upstream, and a push would go there).
// Without one, a local source is checked out there: git refuses one another worktree has,
// and its words come back. A remote source without one is checked out as the local branch
// of its name (what follows its remote's name): that one when there is one by that exact
// name (refused the same way), else one made at it that tracks it. A local branch whose
// name differs from it only in case is refused (worktree.caseClash): on a disk that ignores
// case git takes it for that branch, and two worktrees would move one branch. When git
// can't say what the remotes or the local branches are, its failure comes back and nothing
// is written. path must be a full path on the repository's machine: a drive path only when
// `home`, that machine's home folder, says it is Windows (machineOf).
//
// git makes a new branch before it finds the location taken, and keeps it when it then
// fails: that failure comes back as worktree.leftTracking or worktree.leftBranch (the
// branch, and the remote branch it tracks) with changed: true, so the screens read the
// repository again.
export async function createWorktree(git, root, { source, newBranch, path, home } = {}) {
  if (!source || typeof source.name !== "string" || !source.name) return refused("Choose a branch to start from.", { key: "worktree.needSource", args: {} });
  const where = String(path ?? "").trim();
  if (!where) return refused("Enter a location.", { key: "worktree.needPath", args: {} });
  if (!fullPath(where, home)) return refused(`'${where}' is not a full path.`, { key: "worktree.pathNotFull", args: { path: where } });
  const remote = source.scope === "remote";
  const from = remote ? REMOTES + source.name : source.name;
  const args = ["worktree", "add"];
  const wanted = typeof newBranch === "string" ? newBranch.trim() : "";
  let branch = source.name, upstream = null, made = false;
  if (wanted) {
    const check = await checkBranchName(git, root, wanted);
    if (!check.ok) return refused(check.reason, check.msg);
    // checkBranchName refuses a name a branch has: any branch there after a failure is new.
    branch = wanted; made = true;
    // The full ref: a local branch and a tag may share a name.
    args.push(...(remote ? ["--no-track"] : []), "-b", wanted, "--end-of-options", where, remote ? from : HEADS + source.name);
  } else if (remote) {
    const found = await localNameOf(git, root, source.name);
    if (!found.ok) return { ...found, ok: false, err: found.err || "git remote failed.", path: where, branch: null };
    if (!found.local) return refused(`'${source.name}' is not a remote branch.`, { key: "log.notRemoteBranch", args: { name: source.name } });
    branch = found.local;
    const listed = await localHeads(git, root);
    if (!listed.ok) return { ...listed, ok: false, err: listed.err || "git for-each-ref failed.", path: where, branch };
    const ref = HEADS + branch;
    const other = listed.heads.has(ref) ? null : [...listed.heads.keys()].find((name) => name.toLowerCase() === ref.toLowerCase());
    if (other) {
      const name = other.slice(HEADS.length);
      return refused(`A local branch '${name}' differs from '${branch}' only in case. On a disk that ignores case git takes one for the other, so no worktree is made.`, { key: "worktree.caseClash", args: { branch, other: name } });
    }
    if (listed.heads.has(ref)) args.push("--end-of-options", where, branch);
    else {
      const check = await checkBranchName(git, root, branch);
      if (!check.ok) return refused(check.reason, check.msg);
      args.push("--track", "-b", branch, "--end-of-options", where, from);
      upstream = source.name; made = true;
    }
  } else {
    // A local branch by its short name: the full ref would detach HEAD instead.
    args.push("--end-of-options", where, from);
  }
  const r = { ...(await git(root, args, { timeout: ADD_TIMEOUT })), path: where, branch };
  return r.ok || !made ? r : leftBehind(git, root, r, upstream);
}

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

// The failure of a worktree add that was to make r.branch: with worktree.leftTracking or
// worktree.leftBranch when the branch is there now. When git can't say, the failure as it
// came, still marked changed (a read too many is harmless; a branch nobody sees isn't).
async function leftBehind(git, root, r, upstream) {
  const there = await hasRef(git, root, HEADS + r.branch);
  if (!there.ok || !there.found) return { ...r, changed: !there.ok };
  const why = (r.err || "").trim();
  return upstream
    ? { ...r, changed: true, err: `The worktree wasn't made: ${why} The branch '${r.branch}' git made for it stays, tracking '${upstream}'.`, msg: { key: "worktree.leftTracking", args: { err: why, branch: r.branch, upstream } } }
    : { ...r, changed: true, err: `The worktree wasn't made: ${why} The branch '${r.branch}' git made for it stays.`, msg: { key: "worktree.leftBranch", args: { err: why, branch: r.branch } } };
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