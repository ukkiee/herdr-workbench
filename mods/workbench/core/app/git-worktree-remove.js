// Removing the worktree that has a branch checked out, then deleting the branch: what the
// Delete Branch dialog does when deleteBranch (git-branch.js) refuses a branch another
// worktree holds (its `worktree`). The main worktree, a locked one and one a Herdr terminal
// is in are refused before anything changes; changed or untracked files go only when asked
// with force, and a locked worktree never does (git's -f -f isn't used).

import { deleteBranch } from "./git-branch.js";
import { underRoot } from "../domain/under-root.js";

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

// worktreeRemovable(git, root, { name, path, using }) → { ok: true } or { ok: false, err, msg }
//   Whether removeWorktreeAndDelete would go on to remove the worktree at `path`, which has
//   branch `name` checked out, without changing anything. Refused: the main worktree
//   (branches.worktreeMain), a locked one (branches.worktreeLocked), and one a terminal is in
//   (using: spacesInside's names; branches.worktreeInUse). A path git no longer lists is no
//   refusal: there is nothing to remove. git's failure to list them comes as it came.
export async function worktreeRemovable(git, root, { name, path, using = [] } = {}) {
  const at = await worktreeAt(git, root, path);
  if (!at.ok) return at;
  return refusal(at.found, { name, path, using }) ?? { ok: true };
}

// removeWorktreeAndDelete(git, root, { name, path, force, confirmed, using })
//   → deleteBranch's answer, with changed: true once the worktree is gone
//   Asks worktreeRemovable's questions again (the worktree may have changed since), then
//   `git worktree remove` (with --force when force is true), then deleteBranch(name,
//   { confirmed }): commits only the branch has still wait for that question, the worktree
//   being gone by then. A worktree whose folder is gone loses its record the same way.
//   When git refuses because the worktree has changed or untracked files (what
//   `git status --porcelain` there lists), nothing is removed and nothing deleted:
//   branches.worktreeDirty, with git's exit code. Any other failure comes as git gave it.
export async function removeWorktreeAndDelete(git, root, { name, path, force = false, confirmed = false, using = [] } = {}) {
  const at = await worktreeAt(git, root, path);
  if (!at.ok) return { ...at, unmerged: 0 };
  const no = refusal(at.found, { name, path, using });
  if (no) return { ...no, unmerged: 0 };
  if (at.found) {
    const r = await git(root, ["worktree", "remove", ...(force ? ["--force"] : []), "--end-of-options", path]);
    if (!r.ok) {
      const dirty = await git.read(path, ["status", "--porcelain", "--ignore-submodules=none"]);
      if (!force && dirty.ok && dirty.out.trim()) {
        return { ...r, ok: false, unmerged: 0, err: "The worktree has changed or untracked files. Force removal deletes them for good.", msg: { key: "branches.worktreeDirty", args: { name, path } } };
      }
      return { ...r, unmerged: 0 };
    }
  }
  const d = await deleteBranch(git, root, name, { confirmed });
  return at.found ? { ...d, changed: true } : d;
}

// The refusal for worktree `found` (worktreeAt's), or null when it may be removed.
function refusal(found, { name, path, using }) {
  if (found?.main) return { ok: false, err: `Cannot delete branch '${name}': it is checked out in the main worktree at ${path}, which can't be removed.`, msg: { key: "branches.worktreeMain", args: { name, path } } };
  if (found?.locked) return { ok: false, err: `Cannot delete branch '${name}': the worktree at ${path} that has it checked out is locked.`, msg: { key: "branches.worktreeLocked", args: { name, path } } };
  const n = (using ?? []).length;
  if (n > 0) {
    const spaces = using.map((s) => `'${s}'`).join(", ");
    const err = n === 1
      ? `Cannot delete branch '${name}': space ${spaces} has a terminal in the worktree at ${path}. Close that space first.`
      : `Cannot delete branch '${name}': spaces ${spaces} have terminals in the worktree at ${path}. Close those spaces first.`;
    return { ok: false, err, msg: { key: "branches.worktreeInUse", args: { name, path, spaces, n } } };
  }
  return null;
}

// The worktree git has registered at `path`: { ok, found } (found { main, locked }, or null
// when git lists none there), or git's failure. The first one listed is the main worktree.
// -z: a path may hold a newline.
async function worktreeAt(git, root, path) {
  const r = await git.read(root, ["worktree", "list", "--porcelain", "-z"]);
  if (!r.ok) return { ...r, ok: false, err: r.err || "git worktree list failed." };
  const list = [];
  let one = null;
  for (const field of r.out.split("\0")) {
    if (field === "") { if (one) list.push(one); one = null; }
    else if (field.startsWith("worktree ")) one = { path: field.slice("worktree ".length), main: list.length === 0, locked: false };
    else if (one && (field === "locked" || field.startsWith("locked "))) one.locked = true;
  }
  if (one) list.push(one);
  const found = list.find((w) => underRoot(w.path, path) === "") ?? null;
  return { ok: true, found: found ? { main: found.main, locked: found.locked } : null };
}
