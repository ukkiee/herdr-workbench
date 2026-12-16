// Deleting a branch another worktree has checked out, by detaching that worktree first: what
// the Delete Branch dialog offers when deleteBranch (git-branch.js) refuses with
// branches.checkedOutElsewhere. The worktree goes to a detached HEAD at the commit it was on
// and keeps every file, staged change, stash and operation in progress; only the branch is
// deleted. readDetachDelete reads, writing nothing, what the question shows (the worktree and
// the commits only the branch has) and every reason to refuse; detachAndDelete reads it all
// again when the answer comes and detaches and deletes only when it is the same.

import { ASK_IN_C, missingFolder } from "../ports/git-port.js";
import { deleteBranch, unmergedCount } from "./git-branch.js";
import { underRoot } from "../domain/under-root.js";

const HEADS = "refs/heads/";
const refused = (err, msg) => ({ ok: false, code: -1, out: "", err, msg });

// spacesInside(workspace, path, on) → { spaces: [name], terminals: [address] }
//   The live terminals whose folder is `path` or below it: the foreground process's
//   (terminal.foreground.cwd) or the terminal's own, either one. spaces: the names of the
//   spaces they are in; terminals: the addresses of those no space holds.
//   workspace: { terminals, panes, spaces } as Herdr's terminals(), panes() and spaces() give
//   them; any may be missing. on: the repository's machine (null: this computer); only that
//   machine's terminals count, a remote one's address starting with "<machine>/".
//   A terminal's space is the one holding the tab of the pane that shows it; a terminal no pane
//   shows is named by its `where` ("<space> / <tab>"). Each once, in the terminals' order.
export function spacesInside(workspace, path, on = null) {
  const { terminals = [], panes = [], spaces = [] } = workspace ?? {};
  const names = [], loose = [];
  for (const t of terminals ?? []) {
    if (!t || typeof t.address !== "string" || t.state === "finished") continue;
    const slash = t.address.indexOf("/");
    if ((slash < 0 ? null : t.address.slice(0, slash)) !== (on ?? null)) continue;
    const folders = [t.foreground?.cwd, t.cwd].filter((c) => typeof c === "string" && c);
    if (!folders.some((c) => underRoot(path, c) !== null)) continue;
    const pane = (panes ?? []).find((p) => p?.terminal === t.address);
    const space = pane ? (spaces ?? []).find((s) => (s?.tabs ?? []).some((tab) => tab?.id === pane.tab)) : null;
    const name = space?.name || (typeof t.where === "string" && t.where) || null;
    if (name === null) { if (!loose.includes(t.address)) loose.push(t.address); }
    else if (!names.includes(name)) names.push(name);
  }
  return { spaces: names, terminals: loose };
}

// readDetachDelete(git, root, name, { spacesAt }) →
//   { ok: true, target: { name, path, unmerged } }: what the question shows. path: the
//     worktree that has refs/heads/<name> checked out, as git lists it (-z, so a newline in
//     it stays); unmerged: deleteBranch's count of commits only the branch has.
//   { ok: true, target: null }: no worktree has the branch checked out.
//   { ok: false, err, msg }: refused, or git's failure. Refused: the branch in more than one
//     worktree (branches.worktreeShared), a worktree whose folder isn't there
//     (branches.worktreeMissing) or can't be entered (branches.worktreeUnreachable), a folder
//     whose git isn't that worktree on the branch (branches.worktreeNotThere), and one a
//     terminal is in (branches.worktreeInUse, or branches.worktreeTerminal for a terminal in no
//     space).
//   spacesAt(path) → { spaces, terminals }: the terminals in `path` now (spacesInside). It is
//     asked after every git read, so a terminal that went in while git ran counts.
export async function readDetachDelete(git, root, name, { spacesAt = () => ({ spaces: [], terminals: [] }) } = {}) {
  const list = await worktrees(git, root);
  if (!list.ok) return list;
  const holding = list.worktrees.filter((w) => w.branch === HEADS + name);
  if (holding.length === 0) return { ok: true, target: null };
  // Detaching one would leave the branch checked out in the other, so it couldn't be deleted.
  if (holding.length > 1) {
    const paths = holding.map((w) => w.path).join(", ");
    return refused(`Cannot delete branch '${name}': it is checked out in more than one worktree: ${paths}.`, { key: "branches.worktreeShared", args: { name, paths } });
  }
  const path = holding[0].path, args = { name, path };
  const there = await sameWorktree(git, root, path, name);
  if (there.missing) return refused(`Cannot delete branch '${name}': the folder of the worktree at ${path} isn't there.`, { key: "branches.worktreeMissing", args });
  if (there.err !== undefined) return refused(`Cannot delete branch '${name}': the worktree at ${path} couldn't be read: ${there.err}`, { key: "branches.worktreeUnreachable", args: { ...args, err: there.err } });
  if (!there.ok) return refused(`Cannot delete branch '${name}': git in the folder at ${path} doesn't see the branch checked out there.`, { key: "branches.worktreeNotThere", args });
  const count = await unmergedCount(git, root, name);
  if (!count.ok) return count;
  // A shell or an agent there would go on committing to a detached HEAD, on no branch.
  const using = spacesAt(path) ?? {};
  const spaces = Array.isArray(using.spaces) ? using.spaces : [], loose = Array.isArray(using.terminals) ? using.terminals : [];
  if (spaces.length > 0) {
    const listed = spaces.map((s) => `'${s}'`).join(", "), n = spaces.length;
    const err = n === 1
      ? `Cannot delete branch '${name}': space ${listed} has a terminal in the worktree at ${path}. Close that space first.`
      : `Cannot delete branch '${name}': spaces ${listed} have terminals in the worktree at ${path}. Close those spaces first.`;
    return refused(err, { key: "branches.worktreeInUse", args: { ...args, spaces: listed, n } });
  }
  if (loose.length > 0) return refused(`Cannot delete branch '${name}': a terminal is in the worktree at ${path}. End it or leave that folder first.`, { key: "branches.worktreeTerminal", args });
  return { ok: true, target: { name, path, unmerged: count.n } };
}

// detachAndDelete(git, root, target, { spacesAt }) → deleteBranch's answer, with changed: true
//   once the worktree is detached
//   target: readDetachDelete's, the one the question showed. Reads it all again first; when a
//   refusal holds now, the branch is checked out somewhere else or nowhere
//   (branches.worktreeMoved) or it has another count of commits only it has than the question
//   showed (branches.worktreeNewCommits), nothing changes. Then `git switch --detach` in the
//   worktree, at the commit it is on, so no file there changes; git refusing it (a merge in
//   progress, say) is branches.detachFailed with git's words, nothing changed. Then the branch
//   is deleted, recorded as any Delete is; asked about its commits only when the question was.
//   Detached but the branch not deleted: branches.detachedNotDeleted, changed.
export async function detachAndDelete(git, root, target, ports = {}) {
  const { name, path } = target;
  const now = await readDetachDelete(git, root, name, ports);
  if (!now.ok) return { ...now, unmerged: 0 };
  if (!now.target || now.target.path !== path) {
    return { ...refused(`Nothing was deleted: branch '${name}' is no longer checked out in the worktree at ${path}.`, { key: "branches.worktreeMoved", args: { name, path } }), unmerged: 0 };
  }
  if (now.target.unmerged !== target.unmerged) {
    const n = now.target.unmerged;
    return { ...refused(`Nothing was deleted: branch '${name}' has ${n} unmerged ${n === 1 ? "commit" : "commits"} now.`, { key: "branches.worktreeNewCommits", args: { name, n } }), unmerged: 0 };
  }
  const notDeleted = (r, why) => ({ ...r, ok: false, changed: true, unmerged: r.unmerged ?? 0,
    err: `The worktree at ${path} is on a detached HEAD now, but branch '${name}' was not deleted: ${why} Run 'git switch ${name}' there to put it back.`,
    msg: { key: "branches.detachedNotDeleted", args: { name, path, err: why } } });
  const r = await git(null, ["-C", path, "switch", "--detach"]);
  if (!r.ok) {
    // A failure may still have switched (an answer lost after git ran): the list says.
    const after = await worktrees(git, root);
    const held = after.ok && after.worktrees.some((w) => w.path === path && w.branch === HEADS + name);
    if (after.ok && !held && after.worktrees.some((w) => w.path === path)) return notDeleted(r, r.err);
    return { ...r, ok: false, unmerged: 0, err: `Nothing was deleted: git couldn't detach the worktree at ${path}: ${r.err}`, msg: { key: "branches.detachFailed", args: { path, err: r.err } } };
  }
  const d = await deleteBranch(git, root, name, { confirmed: target.unmerged > 0 });
  if (d.ok) return { ...d, changed: true };
  return notDeleted(d, d.err);
}

// sameWorktree(git, root, path, name) → { ok: true }, { ok: false } when git in `path` is
// another repository or another branch, { missing: true } when the folder isn't there, or
// { err } when it couldn't be entered or read. Folders compare by git's absolute common git
// folder, which resolves links on both sides.
async function sameWorktree(git, root, path, name) {
  const ask = ["rev-parse", "--path-format=absolute", "--git-common-dir"];
  const [mine, theirs] = await Promise.all([
    git.read(root, ask),
    git.read(null, ["-C", path, ...ask, "--symbolic-full-name", "HEAD"], { env: ASK_IN_C }),
  ]);
  if (!mine.ok) return { err: mine.err || "git rev-parse failed." };
  if (missingFolder(theirs)) return { missing: true };
  if (!theirs.ok) return { err: theirs.err || "git rev-parse failed." };
  const [common, head] = theirs.out.split("\n");
  return { ok: common === mine.out.split("\n")[0] && head === HEADS + name };
}

// The worktrees git has registered: { ok, worktrees: [{ path, branch }] }
// (branch: the full ref, or null), or git's failure.
async function worktrees(git, root) {
  const r = await git.read(root, ["worktree", "list", "--porcelain", "-z"]);
  if (!r.ok) return { ...r, ok: false, err: r.err || "git worktree list failed." };
  const list = [];
  let one = null;
  for (const field of r.out.split("\0")) {
    if (field === "") { if (one) list.push(one); one = null; }
    else if (field.startsWith("worktree ")) one = { path: field.slice("worktree ".length), branch: null };
    else if (!one) continue;
    else if (field.startsWith("branch ")) one.branch = field.slice("branch ".length);
  }
  if (one) list.push(one);
  return { ok: true, worktrees: list };
}
