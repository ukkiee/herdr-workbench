// Deleting a branch another worktree has checked out, by removing that worktree first: what
// the Delete Branch dialog offers when deleteBranch (git-branch.js) refuses with
// branches.checkedOutElsewhere. It asks once. readWorktreeDelete reads, writing nothing,
// what the question shows (the worktree, the files and commits that would be lost) and
// every reason to refuse; removeWorktreeAndDelete reads it all again when the answer comes
// and removes and deletes only when nothing the question showed has changed.

import { deleteBranch, unmergedCount } from "./git-branch.js";
import { underRoot } from "../domain/under-root.js";

const HEADS = "refs/heads/";
const refused = (err, msg) => ({ ok: false, code: -1, out: "", err, msg });

// spacesInside(workspace, path, on) → [name]
//   The spaces with a live terminal whose folder is `path` or below it: the foreground
//   process's (terminal.foreground.cwd) or the terminal's own, either one.
//   workspace: { terminals, panes, spaces } as Herdr's terminals(), panes() and spaces() give
//   them; any may be missing. on: the repository's machine (null: this computer); only that
//   machine's terminals count, a remote one's address starting with "<machine>/".
//   A terminal's space is the one holding the tab of the pane that shows it; a terminal no pane
//   shows is named by its `where` ("<space> / <tab>"), else by its address. Each name once,
//   in the terminals' order.
export function spacesInside(workspace, path, on = null) {
  const { terminals = [], panes = [], spaces = [] } = workspace ?? {};
  const names = [];
  for (const t of terminals ?? []) {
    if (!t || typeof t.address !== "string" || t.state === "finished") continue;
    const slash = t.address.indexOf("/");
    if ((slash < 0 ? null : t.address.slice(0, slash)) !== (on ?? null)) continue;
    const folders = [t.foreground?.cwd, t.cwd].filter((c) => typeof c === "string" && c);
    if (!folders.some((c) => underRoot(path, c) !== null)) continue;
    const pane = (panes ?? []).find((p) => p?.terminal === t.address);
    const space = pane ? (spaces ?? []).find((s) => (s?.tabs ?? []).some((tab) => tab?.id === pane.tab)) : null;
    const name = space?.name || (typeof t.where === "string" && t.where) || t.address;
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

// readWorktreeDelete(git, root, name, { spacesAt }) →
//   { ok: true, target: { name, path, files, unmerged } }: what the question shows. path: the
//     worktree that has refs/heads/<name> checked out, as git lists it (-z, so a newline in
//     it stays); files: how many changed or untracked files there would go with it (0 when its
//     folder is gone already); unmerged: deleteBranch's count of commits only the branch has.
//   { ok: true, target: null }: no worktree has the branch checked out.
//   { ok: false, err, msg }: refused, or git's failure. Refused: the main worktree
//     (branches.worktreeMain), a locked one (branches.worktreeLocked), one with another
//     worktree registered below it (branches.worktreeNested), one with a submodule set up in
//     it (branches.worktreeSubmodules) and one a terminal is in (branches.worktreeInUse).
//   spacesAt(path) → [space name]: the spaces with a terminal in `path` now (spacesInside).
//   It is asked after every git read, so a terminal that went in while git ran counts.
export async function readWorktreeDelete(git, root, name, { spacesAt = () => [] } = {}) {
  const list = await worktrees(git, root);
  if (!list.ok) return list;
  const held = list.worktrees.find((w) => w.branch === HEADS + name);
  if (!held) return { ok: true, target: null };
  const path = held.path, args = { name, path };
  if (held.main) return refused(`Cannot delete branch '${name}': it is checked out in the main worktree at ${path}, which can't be removed.`, { key: "branches.worktreeMain", args });
  if (held.locked) return refused(`Cannot delete branch '${name}': the worktree at ${path} that has it checked out is locked.`, { key: "branches.worktreeLocked", args });
  // git removes a folder with every worktree below it, locked ones too, and leaves their
  // records pointing at nothing.
  const inner = list.worktrees.find((w) => w !== held && underRoot(path, w.path));
  if (inner) return refused(`Cannot delete branch '${name}': the worktree at ${path} has another worktree inside it, at ${inner.path}.`, { key: "branches.worktreeNested", args: { ...args, inner: inner.path } });
  let files = 0;
  if (!held.prunable) {
    const sub = await submodules(git, path);
    if (!sub.ok) return sub;
    // A forced removal deletes a submodule's repository, commits only it has included.
    if (sub.found) return refused(`Cannot delete branch '${name}': the worktree at ${path} has a submodule set up in it.`, { key: "branches.worktreeSubmodules", args });
    // -c: with status.showUntrackedFiles=no, untracked files would go uncounted and unasked.
    const status = await git.read(path, ["-c", "status.showUntrackedFiles=all", "status", "--porcelain", "-z", "--ignore-submodules=none"]);
    if (!status.ok) return { ...status, ok: false, err: status.err || "git status failed." };
    files = countEntries(status.out);
  }
  const count = await unmergedCount(git, root, name);
  if (!count.ok) return count;
  const using = spacesAt(path) ?? [];
  if (using.length > 0) {
    const spaces = using.map((s) => `'${s}'`).join(", "), n = using.length;
    const err = n === 1
      ? `Cannot delete branch '${name}': space ${spaces} has a terminal in the worktree at ${path}. Close that space first.`
      : `Cannot delete branch '${name}': spaces ${spaces} have terminals in the worktree at ${path}. Close those spaces first.`;
    return refused(err, { key: "branches.worktreeInUse", args: { ...args, spaces, n } });
  }
  return { ok: true, target: { name, path, files, unmerged: count.n } };
}

// removeWorktreeAndDelete(git, root, target, { spacesAt }) → deleteBranch's answer, with
//   changed: true once the worktree is gone
//   target: readWorktreeDelete's, the one the question showed. Reads it all again first; when
//   the branch is checked out somewhere else now or nowhere (branches.worktreeMoved), files
//   came where there were none (branches.worktreeNewFiles), commits only the branch has came
//   where there were none (branches.worktreeNewCommits) or a refusal holds now, nothing is
//   removed or deleted. Then `git worktree remove`, with --force once only when the question
//   named files (a locked worktree, refused above, would need it twice), and the branch is
//   deleted, recorded as any Delete is; asked about its commits only when the question was.
//   The worktree removed but the branch not deleted: branches.removedNotDeleted, changed.
export async function removeWorktreeAndDelete(git, root, target, { spacesAt = () => [] } = {}) {
  const { name, path } = target;
  const now = await readWorktreeDelete(git, root, name, { spacesAt });
  if (!now.ok) return { ...now, unmerged: 0 };
  const moved = !now.target || underRoot(path, now.target.path) !== "";
  if (moved) return { ...refused(`Nothing was deleted: branch '${name}' is no longer checked out in the worktree at ${path}.`, { key: "branches.worktreeMoved", args: { name, path } }), unmerged: 0 };
  if (target.files === 0 && now.target.files > 0) {
    const n = now.target.files;
    return { ...refused(`Nothing was deleted: ${n === 1 ? "1 changed or untracked file is" : `${n} changed or untracked files are`} in the worktree at ${path} now.`, { key: "branches.worktreeNewFiles", args: { path, n } }), unmerged: 0 };
  }
  if (target.unmerged === 0 && now.target.unmerged > 0) {
    const n = now.target.unmerged;
    return { ...refused(`Nothing was deleted: branch '${name}' has ${n} unmerged ${n === 1 ? "commit" : "commits"} now.`, { key: "branches.worktreeNewCommits", args: { name, n } }), unmerged: 0 };
  }
  // The same -c as the count: git's own check before removing runs that status.
  const r = await git(root, ["-c", "status.showUntrackedFiles=all", "worktree", "remove", ...(target.files > 0 ? ["--force"] : []), "--end-of-options", path]);
  if (!r.ok) return { ...r, unmerged: 0 };
  const d = await deleteBranch(git, root, name, { confirmed: target.unmerged > 0 });
  if (d.ok) return { ...d, changed: true };
  const err = `The worktree at ${path} was removed, but branch '${name}' was not deleted: ${d.err}`;
  return { ...d, ok: false, changed: true, err, msg: { key: "branches.removedNotDeleted", args: { name, path, err: d.err } } };
}

// The worktrees git has registered: { ok, worktrees: [{ path, branch, main, locked, prunable }] }
// (branch: the full ref, or null), or git's failure. The first one listed is the main worktree.
async function worktrees(git, root) {
  const r = await git.read(root, ["worktree", "list", "--porcelain", "-z"]);
  if (!r.ok) return { ...r, ok: false, err: r.err || "git worktree list failed." };
  const list = [];
  let one = null;
  for (const field of r.out.split("\0")) {
    if (field === "") { if (one) list.push(one); one = null; }
    else if (field.startsWith("worktree ")) one = { path: field.slice("worktree ".length), branch: null, main: list.length === 0, locked: false, prunable: false };
    else if (!one) continue;
    else if (field.startsWith("branch ")) one.branch = field.slice("branch ".length);
    else if (field === "locked" || field.startsWith("locked ")) one.locked = true;
    else if (field === "prunable" || field.startsWith("prunable ")) one.prunable = true;
  }
  if (one) list.push(one);
  return { ok: true, worktrees: list };
}

// Whether git would call the worktree at `path` one that holds submodules, as it does before
// `worktree remove` without --force: its git folder has a modules folder, or a submodule in
// its index has a repository of its own checked out. { ok, found } or git's failure.
async function submodules(git, path) {
  const at = await git.read(path, ["rev-parse", "--git-path", "modules"]);
  if (!at.ok) return { ...at, ok: false, err: at.err || "git rev-parse failed." };
  const rel = at.out.replace(/\r?\n$/, "");
  const modules = rel.startsWith("/") || /^[A-Za-z]:[\\/]/.test(rel) ? rel : `${path}/${rel}`;
  // -C into a folder that isn't there fails; one that is lies inside the git folder.
  if ((await git.read(path, ["-C", modules, "rev-parse", "--git-dir"])).ok) return { ok: true, found: true };
  const index = await git.read(path, ["ls-files", "--stage", "-z"]);
  if (!index.ok) return { ...index, ok: false, err: index.err || "git ls-files failed." };
  for (const entry of index.out.split("\0")) {
    if (!entry.startsWith("160000 ")) continue;
    const tab = entry.indexOf("\t");
    if (tab < 0) continue;
    // Its own repository answers an empty prefix; a folder with none answers the parent's.
    const own = await git.read(path, ["-C", `${path}/${entry.slice(tab + 1)}`, "rev-parse", "--show-prefix"]);
    if (own.ok && own.out.trim() === "") return { ok: true, found: true };
  }
  return { ok: true, found: false };
}

// How many files `status --porcelain -z` lists: a rename or copy carries its old path in
// the next field.
function countEntries(out) {
  const fields = out.split("\0");
  let n = 0;
  for (let i = 0; i < fields.length; i++) {
    const entry = fields[i];
    if (!entry) continue;
    n++;
    if (/^[RC]|^.[RC]/.test(entry)) i++;
  }
  return n;
}
