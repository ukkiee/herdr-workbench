// New Worktree and Checkout Tag or Revision: the git side. No herdr import; every
// function returns { ok, code, out, err, msg?, … } and never throws.
//
//   worktreeSources(git, root)                      the New Worktree dialog's source list
//   worktreesRoot(settings, home)                   where worktrees go (Herdr's setting)
//   worktreePlace(git, root, base, names)           the repository's folder there, and what is taken
//   worktreePath(place, branch)                     the location the dialog suggests
//   createWorktree(git, root, { source, newBranch?, path })
//   checkoutRef(git, root, text)                    a detached HEAD at a tag, branch or hash
//
// The location follows Herdr's own New worktree (its src/worktree.rs default_checkout_path
// and branch_to_path_slug): <worktrees.directory>/<repository>/<slug of the branch>, so a
// worktree made here sits with the ones Herdr makes and its sidebar finds it the same way.
//
// The new worktree's git folder is under this repository's, outside the folder the
// panels watch: its own writes show here on the next read, not at once.

import { checkBranchName, checkoutRevision, headBranch } from "./git-branch.js";
import { remoteOf } from "../domain/branch-order.js";

const HEADS = "refs/heads/", REMOTES = "refs/remotes/";
const refused = (err, msg) => ({ ok: false, code: -1, out: "", err, msg });
// Checking out a big tree can take a while: as long as a commit may.
const ADD_TIMEOUT = 600000;

// A path the dialog may hand to git as is: from the root on Unix, a drive or a share on
// Windows. "~" isn't one: nothing expands it on the way to git.
const fullPath = (path) => /^(\/|[A-Za-z]:[\\/]|\\\\)/.test(path);

// The remotes' names, or null when git can't say.
async function remoteNames(git, root) {
  const r = await git.read(root, ["remote"]);
  return r.ok ? r.out.split("\n").map((s) => s.trim()).filter(Boolean) : null;
}

// localName(name, remotes) → the local branch a remote branch ("origin/feature") is
// checked out as: what follows its remote's name (branch-order.js remoteOf, as a remote's
// own name may hold slashes). Without a remote that fits: what follows the first slash.
function localName(name, remotes) {
  const remote = remoteOf(name, remotes ?? []);
  if (remote) return name.slice(remote.length + 1);
  const cut = name.indexOf("/");
  return cut < 0 ? name : name.slice(cut + 1);
}

// worktreeSources(git, root) → { ok, branches: [{ name, scope: "local" | "remote", local?,
// checkedOut: path | null }], current: branch | null } or { ok: false, err }. Local
// branches first, then remote ones, each by name; a remote's HEAD is left out.
// checkedOut: the worktree that has that local branch checked out, this one included
// (%(worktreepath), git 2.23). A remote branch is checked out as the local branch of its
// name (local, createWorktree), so it carries that one's. git can't say which branch HEAD
// is on: its failure, as when the branches can't be read.
export async function worktreeSources(git, root) {
  const [refs, head, remotes] = await Promise.all([
    git.read(root, ["for-each-ref", "--format=%(refname)%00%(symref)%00%(worktreepath)", HEADS, REMOTES]),
    headBranch(git, root),
    remoteNames(git, root),
  ]);
  if (!refs.ok) return { ok: false, code: refs.code, out: "", err: refs.err || "git for-each-ref failed." };
  if (!head.ok) return { ok: false, code: head.code, out: "", err: head.err };
  const local = [], remote = [];
  for (const line of refs.out.split("\n")) {
    const [ref, symref, path] = line.split("\0");
    if (!ref || symref) continue;
    if (ref.startsWith(HEADS)) local.push({ name: ref.slice(HEADS.length), scope: "local", checkedOut: path || null });
    else if (ref.startsWith(REMOTES)) remote.push({ name: ref.slice(REMOTES.length), scope: "remote" });
  }
  const at = new Map(local.map((b) => [b.name, b.checkedOut]));
  for (const b of remote) {
    b.local = localName(b.name, remotes);
    b.checkedOut = at.get(b.local) ?? null;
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

// pathSlug(branch) → the folder name Herdr gives a branch's worktree: ASCII letters and
// digits, lowercased; each run of anything else one dash; no dash at either end;
// "worktree" when nothing is left. Letters are tested before lowercasing: a letter whose
// lower case is ASCII (the Kelvin sign) is not an ASCII one.
export function pathSlug(branch) {
  const slug = String(branch ?? "").replace(/[^A-Za-z0-9]+/g, "-").toLowerCase().replace(/^-+|-+$/g, "");
  return slug || "worktree";
}

// Herdr's default for worktrees.directory.
export const DEFAULT_WORKTREES = "~/.herdr/worktrees";

const dropSlashes = (path) => path.replace(/[\\/]+$/, "") || path.slice(0, 1);

// worktreesRoot(settings, home) → { ok: true, root } or { ok: false, err, msg }: the folder
// worktrees go in, from Herdr's settings.json read as app-files.js readObjectFile reads it
// ({ state: "missing" | "ok" | "broken" | "error", file, value?, err? }). Its
// `worktrees.directory` must be a full path, "~" or "~/…" ("~" the home folder of the
// space's machine, `home`); no file, no `worktrees` or no `directory` is Herdr's
// default. A file that can't be read, isn't one JSON object or holds another value gives
// no folder: the dialog says why rather than suggest one Herdr wouldn't use.
export function worktreesRoot(settings, home) {
  const file = settings?.file ?? "settings.json";
  if (settings?.state === "error") return refused(`Herdr's settings (${file}) can't be read, so no location is suggested: ${settings.err ?? ""}`, { key: "worktree.settingsUnread", args: { file, err: settings.err ?? "" } });
  if (settings?.state === "broken") return refused(`Herdr's settings (${file}) aren't one JSON object, so no location is suggested.`, { key: "worktree.settingsBroken", args: { file } });
  const value = settings?.state === "ok" ? settings.value : {};
  const worktrees = value?.worktrees;
  const bad = () => refused(`worktrees.directory in Herdr's settings (${file}) must be a full path or start with ~/, so no location is suggested.`, { key: "worktree.settingsBadDir", args: { file } });
  if (worktrees !== undefined && (worktrees === null || typeof worktrees !== "object" || Array.isArray(worktrees))) return bad();
  const dir = worktrees?.directory === undefined ? DEFAULT_WORKTREES : worktrees.directory;
  if (typeof dir !== "string" || !dir.trim()) return bad();
  if (dir === "~" || dir.startsWith("~/")) {
    if (typeof home !== "string" || !fullPath(home)) return refused("The home folder of the space's machine isn't known, so no location is suggested.", { key: "worktree.noHome", args: {} });
    return { ok: true, root: dropSlashes(`${dropSlashes(home)}${dir.slice(1)}`) };
  }
  if (!fullPath(dir)) return bad();
  return { ok: true, root: dropSlashes(dir) };
}

// worktreePlace(git, root, base, names) → { ok: true, folder, taken } or { ok: false, err }:
// the folder this repository's worktrees go in under `base` (worktreesRoot), named after
// the main repository's folder (git's common dir: the same from a linked worktree), and
// the paths a new one can't take: every name in that folder (names(folder) → its names,
// [] when there is no such folder; a file or a dangling link counts) and every path git
// has a worktree registered at, even one whose folder is gone. A failure of either is
// returned, not a place whose free names aren't known.
export async function worktreePlace(git, root, base, names) {
  const common = await git.read(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const dir = common.ok ? dropSlashes(common.out.trim()) : "";
  if (!dir) return { ok: false, code: common.code, out: "", err: common.err || "git rev-parse failed." };
  const main = dir.endsWith("/.git") ? dir.slice(0, -5) : dir;
  const folder = `${dropSlashes(base)}/${main.slice(main.lastIndexOf("/") + 1)}`.replace(/^\/\//, "/");
  const listed = await git.read(root, ["worktree", "list", "--porcelain"]);
  if (!listed.ok) return { ok: false, code: listed.code, out: "", err: listed.err || "git worktree list failed." };
  let here;
  try { here = await names(folder); } catch (error) { return { ok: false, code: -1, out: "", err: String(error?.message ?? error) }; }
  const taken = new Set(listed.out.split("\n").filter((l) => l.startsWith("worktree ")).map((l) => l.slice(9)));
  for (const name of here ?? []) taken.add(`${folder}/${name}`);
  return { ok: true, code: 0, out: "", err: "", folder, taken };
}

// worktreePath(place, branch) → <folder>/<slug>, else the first of -2, -3, … that nothing
// takes; "" without a branch. place: worktreePlace's.
export function worktreePath(place, branch) {
  if (!place?.folder || !String(branch ?? "")) return "";
  const stem = `${place.folder}/${pathSlug(branch)}`;
  if (!place.taken?.has(stem)) return stem;
  let n = 2;
  while (place.taken.has(`${stem}-${n}`)) n++;
  return `${stem}-${n}`;
}

// createWorktree(git, root, { source: { name, scope }, newBranch?, path }) → git's result
// with path and branch (the branch checked out there). With newBranch, that branch is made
// at the source and checked out there; from a remote branch it tracks nothing
// (--no-track: git would make the remote branch its upstream, and a push would go there).
// Without one, a local source is checked out there: git refuses one another worktree has,
// and its words come back. A remote source without one is checked out as the local branch
// of its name: that one when there is one (refused the same way), else one made at it
// that tracks it.
export async function createWorktree(git, root, { source, newBranch, path } = {}) {
  if (!source || typeof source.name !== "string" || !source.name) return refused("Choose a branch to start from.", { key: "worktree.needSource", args: {} });
  const where = String(path ?? "").trim();
  if (!where) return refused("Enter a location.", { key: "worktree.needPath", args: {} });
  if (!fullPath(where)) return refused(`'${where}' is not a full path.`, { key: "worktree.pathNotFull", args: { path: where } });
  const remote = source.scope === "remote";
  const from = remote ? REMOTES + source.name : source.name;
  const args = ["worktree", "add"];
  const wanted = typeof newBranch === "string" ? newBranch.trim() : "";
  let branch = source.name;
  if (wanted) {
    const check = await checkBranchName(git, root, wanted);
    if (!check.ok) return refused(check.reason, check.msg);
    branch = wanted;
    // The full ref: a local branch and a tag may share a name.
    args.push(...(remote ? ["--no-track"] : []), "-b", wanted, "--end-of-options", where, remote ? from : HEADS + source.name);
  } else if (remote) {
    branch = localName(source.name, await remoteNames(git, root));
    const there = await git.read(root, ["rev-parse", "--verify", "--quiet", `${HEADS}${branch}`]);
    if (there.ok && there.out.trim()) args.push("--end-of-options", where, branch);
    else {
      const check = await checkBranchName(git, root, branch);
      if (!check.ok) return refused(check.reason, check.msg);
      args.push("--track", "-b", branch, "--end-of-options", where, from);
    }
  } else {
    // A local branch by its short name: the full ref would detach HEAD instead.
    args.push("--end-of-options", where, from);
  }
  return { ...(await git(root, args, { timeout: ADD_TIMEOUT })), path: where, branch };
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
