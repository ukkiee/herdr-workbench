// Deleting a branch another worktree has checked out, by removing that worktree first: what
// the Delete Branch dialog offers when deleteBranch (git-branch.js) refuses with
// branches.checkedOutElsewhere. Only a worktree with nothing to lose goes, and never with
// --force: anything git or this module can't show to be clean is refused with its reason.
// readWorktreeDelete reads, writing nothing, what the question shows (the worktree and the
// commits only the branch has) and every reason to refuse; removeWorktreeAndDelete reads it
// all again when the answer comes and removes and deletes only when it is the same.

import { READ } from "../ports/git-port.js";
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

// readWorktreeDelete(git, root, name, { sh, spacesAt }) →
//   { ok: true, target: { name, path, unmerged } }: what the question shows. path: the
//     worktree that has refs/heads/<name> checked out, as git lists it (-z, so a newline in
//     it stays); unmerged: deleteBranch's count of commits only the branch has.
//   { ok: true, target: null }: no worktree has the branch checked out.
//   { ok: false, err, msg }: refused, or git's failure. Refused: the branch in more than one
//     worktree (branches.worktreeShared), the main worktree (branches.worktreeMain), a locked
//     one (branches.worktreeLocked), one with another worktree inside it
//     (branches.worktreeNested), one with a submodule (branches.worktreeSubmodules), one with
//     a file the index keeps out of status (branches.worktreeFlagged), one with changed or
//     untracked files (branches.worktreeDirty), one that couldn't be looked at
//     (branches.worktreeUnchecked) and one a terminal is in (branches.worktreeInUse, or
//     branches.worktreeTerminal for a terminal in no space).
//   sh(script, args) → { ok, code, out, err }: runs `sh -c script sh args…` on the
//     repository's machine. The worktree is looked at there (INSPECT, NESTED), so only counts
//     come back: an index or a status can be more than Herdr's command output carries.
//   spacesAt(path) → { spaces, terminals }: the terminals in `path` now (spacesInside). It is
//     asked after every git read, so a terminal that went in while git ran counts.
export async function readWorktreeDelete(git, root, name, { sh, spacesAt = () => ({ spaces: [], terminals: [] }) } = {}) {
  const list = await worktrees(git, root);
  if (!list.ok) return list;
  const holding = list.worktrees.filter((w) => w.branch === HEADS + name);
  if (holding.length === 0) return { ok: true, target: null };
  // Removing one would leave the branch checked out in the other, so it couldn't be deleted.
  if (holding.length > 1) {
    const paths = holding.map((w) => w.path).join(", ");
    return refused(`Cannot delete branch '${name}': it is checked out in more than one worktree: ${paths}.`, { key: "branches.worktreeShared", args: { name, paths } });
  }
  const held = holding[0], path = held.path, args = { name, path };
  if (held.main) return refused(`Cannot delete branch '${name}': it is checked out in the main worktree at ${path}, which can't be removed.`, { key: "branches.worktreeMain", args });
  if (held.locked) return refused(`Cannot delete branch '${name}': the worktree at ${path} that has it checked out is locked.`, { key: "branches.worktreeLocked", args });
  // git removes a folder with every worktree below it, locked ones too, and leaves their
  // records pointing at nothing. By spelling here; on disk (NESTED) once the folder is known.
  const others = list.worktrees.filter((w) => w !== held);
  const nested = (inner) => refused(`Cannot delete branch '${name}': the worktree at ${path} has another worktree inside it, at ${inner}.`, { key: "branches.worktreeNested", args: { ...args, inner } });
  const inner = others.find((w) => underRoot(path, w.path));
  if (inner) return nested(inner.path);
  const looked = await inspect(git, root, path, sh);
  const unchecked = (why) => refused(`Cannot delete branch '${name}': the worktree at ${path} couldn't be checked for anything that would be lost: ${why}`, { key: "branches.worktreeUnchecked", args: { ...args, err: why } });
  if (!looked.ok) return unchecked(looked.err);
  const seen = looked.seen;
  // A submodule's repository lives in the worktree's git folder (modules) and goes with it;
  // a gitlink's folder may hold files of its own that git's status never shows.
  if (seen.modules || seen.gitlinks > 0) return refused(`Cannot delete branch '${name}': the worktree at ${path} has a submodule.`, { key: "branches.worktreeSubmodules", args });
  if (seen.flags > 0) return refused(`Cannot delete branch '${name}': the worktree at ${path} has files marked assume-unchanged or skip-worktree, whose changes git doesn't show.`, { key: "branches.worktreeFlagged", args });
  if (seen.dirty) return refused(`Cannot delete branch '${name}': the worktree at ${path} has changed or untracked files. Commit, stash or remove them, then delete the branch again.`, { key: "branches.worktreeDirty", args });
  if (seen.present && others.length > 0) {
    const r = await sh(NESTED, [path, ...others.map((w) => w.path)]);
    if (!r?.ok) return unchecked(r?.err || `sh exited with ${r?.code}`);
    const at = Number(String(r.out).split("\n")[0]);
    if (at > 0) return nested(others[at - 1].path);
  }
  const count = await unmergedCount(git, root, name);
  if (!count.ok) return count;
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

// removeWorktreeAndDelete(git, root, target, { sh, spacesAt }) → deleteBranch's answer, with
//   changed: true once the worktree's record is gone
//   target: readWorktreeDelete's, the one the question showed. Reads it all again first; when
//   a refusal holds now, the branch is checked out somewhere else or nowhere
//   (branches.worktreeMoved) or it has another count of commits only it has than the question
//   showed (branches.worktreeNewCommits), nothing is removed or deleted. Those reads take a
//   while, so which worktree has the branch is read once more just before `git worktree
//   remove` (never --force), and then the branch is deleted, recorded as any Delete is; asked
//   about its commits only when the question was.
//   The record gone but git's removal failed (files it couldn't delete):
//   branches.worktreePartlyRemoved, changed, the branch kept. The worktree removed but the
//   branch not deleted: branches.removedNotDeleted, changed.
export async function removeWorktreeAndDelete(git, root, target, ports = {}) {
  const { name, path } = target;
  const moved = () => ({ ...refused(`Nothing was deleted: branch '${name}' is no longer checked out in the worktree at ${path}.`, { key: "branches.worktreeMoved", args: { name, path } }), unmerged: 0 });
  const now = await readWorktreeDelete(git, root, name, ports);
  if (!now.ok) return { ...now, unmerged: 0 };
  if (!now.target || now.target.path !== path) return moved();
  if (now.target.unmerged !== target.unmerged) {
    const n = now.target.unmerged;
    return { ...refused(`Nothing was deleted: branch '${name}' has ${n} unmerged ${n === 1 ? "commit" : "commits"} now.`, { key: "branches.worktreeNewCommits", args: { name, n } }), unmerged: 0 };
  }
  const last = await worktrees(git, root);
  if (!last.ok) return { ...last, unmerged: 0 };
  const holding = last.worktrees.filter((w) => w.branch === HEADS + name);
  if (holding.length !== 1 || holding[0].path !== path) return moved();
  // The -c: git's own check before removing runs status, which the setting would cut short.
  const r = await git(root, ["-c", "status.showUntrackedFiles=all", "worktree", "remove", "--end-of-options", path]);
  if (!r.ok) {
    const after = await worktrees(git, root);
    if (!after.ok || after.worktrees.some((w) => w.path === path)) return { ...r, unmerged: 0 };
    const err = `git removed the worktree at ${path} from its list but couldn't delete all of its files, which are still there; branch '${name}' was not deleted: ${r.err}`;
    return { ...r, ok: false, changed: true, unmerged: 0, err, msg: { key: "branches.worktreePartlyRemoved", args: { name, path, err: r.err } } };
  }
  const d = await deleteBranch(git, root, name, { confirmed: target.unmerged > 0 });
  if (d.ok) return { ...d, changed: true };
  const err = `The worktree at ${path} was removed, but branch '${name}' was not deleted: ${d.err}`;
  return { ...d, ok: false, changed: true, err, msg: { key: "branches.removedNotDeleted", args: { name, path, err: d.err } } };
}

// The worktrees git has registered: { ok, worktrees: [{ path, branch, main, locked }] }
// (branch: the full ref, or null), or git's failure. The first one listed is the main worktree.
async function worktrees(git, root) {
  const r = await git.read(root, ["worktree", "list", "--porcelain", "-z"]);
  if (!r.ok) return { ...r, ok: false, err: r.err || "git worktree list failed." };
  const list = [];
  let one = null;
  for (const field of r.out.split("\0")) {
    if (field === "") { if (one) list.push(one); one = null; }
    else if (field.startsWith("worktree ")) one = { path: field.slice("worktree ".length), branch: null, main: list.length === 0, locked: false };
    else if (!one) continue;
    else if (field.startsWith("branch ")) one.branch = field.slice("branch ".length);
    else if (field === "locked" || field.startsWith("locked ")) one.locked = true;
  }
  if (one) list.push(one);
  return { ok: true, worktrees: list };
}

// Run as `sh -c INSPECT sh <path> <common git folder> <git flags…>` on the repository's machine.
// Prints "@@<fact> <value>" lines; a fact missing means it couldn't be read.
// A folder at <path>: "@@present 1", "@@modules 0|1" (its git folder's modules), and for
// status, `ls-files -v` and `ls-files -s` how many bytes, flagged entries (lowercase:
// assume-unchanged, S: skip-worktree) and gitlinks (mode 160000) there are, with each git's
// exit on "@@exit-<fact>". Each git's whole output stays on the machine: only counts come back.
// Paths are C-quoted without -z, so a newline in one keeps its entry on one line.
// No folder: "@@present 0", then, for the git folders of worktrees whose checkout is missing
// that may be this one's (the same recorded path, or one recorded relative), "@@matched N" and
// "@@modules 0|1". git's removal of a missing worktree deletes its git folder, modules and all.
const INSPECT = `exec 3>&1
p=$1 common=$2; shift 2
if [ ! -d "$p" ]; then
  echo "@@present 0"
  [ -e "$p" ] && exit 4
  found=0 modules=0
  for d in "$common"/worktrees/*; do
    [ -f "$d/gitdir" ] || continue
    g=$(cat "$d/gitdir") || exit 5
    case $g in
      /*) [ "$g" = "$p/.git" ] || continue ;;
      *) (cd "$d" && [ -e "$g" ]) && continue ;;
    esac
    found=$((found+1))
    [ -d "$d/modules" ] && modules=1
  done
  echo "@@matched $found"
  echo "@@modules $modules"
  exit 0
fi
cd "$p" || exit 3
echo "@@present 1"
m=$(git "$@" rev-parse --git-path modules) || exit 6
if [ -d "$m" ]; then echo "@@modules 1"; else echo "@@modules 0"; fi
n=$( { git "$@" -c status.showUntrackedFiles=all status --porcelain -z --ignore-submodules=none; echo "@@exit-status $?" >&3; } | wc -c )
echo "@@status $n"
n=$( { git "$@" ls-files -v; echo "@@exit-flags $?" >&3; } | grep -c '^[abcdefghijklmnopqrstuvwxyzS] ' )
echo "@@flags $n"
n=$( { git "$@" ls-files -s; echo "@@exit-gitlinks $?" >&3; } | grep -c '^160000 ' )
echo "@@gitlinks $n"`;

// Run as `sh -c NESTED sh <path> <worktree>…` on the repository's machine: the 1-based place of
// the first worktree whose folder, or a folder above it, is <path>'s folder on disk (test -ef:
// another letter case or a link leads to the same folder), or nothing.
const NESTED = `p=$1; shift; i=0
for q; do
  i=$((i+1)); d=$q
  while :; do
    if [ "$d" -ef "$p" ]; then echo "$i"; exit 0; fi
    up=$(dirname -- "$d"); [ "$up" = "$d" ] && break; d=$up
  done
done
exit 0`;

// What INSPECT found for the worktree at `path`: { ok: true, seen: { present, modules, gitlinks,
// flags, dirty } }, or { ok: false, err } when any part of it couldn't be read.
async function inspect(git, root, path, sh) {
  if (typeof sh !== "function") return { ok: false, err: "no way to run sh on that machine." };
  const common = await git.read(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  if (!common.ok) return { ok: false, err: common.err || "git rev-parse failed." };
  const r = await sh(INSPECT, [path, common.out.replace(/\r?\n$/, ""), ...READ]);
  if (!r?.ok) return { ok: false, err: r?.err || `sh exited with ${r?.code}` };
  const facts = new Map();
  for (const line of String(r.out).split("\n")) {
    const m = /^@@([a-z-]+) +(\d+)$/.exec(line.trim());
    if (m) facts.set(m[1], Number(m[2]));
  }
  const has = (...keys) => keys.every((k) => facts.has(k));
  if (facts.get("present") === 0) {
    if (!has("matched", "modules")) return { ok: false, err: "its git folder couldn't be read." };
    if (facts.get("matched") === 0) return { ok: false, err: "its git folder wasn't found." };
    return { ok: true, seen: { present: false, modules: facts.get("modules") === 1, gitlinks: 0, flags: 0, dirty: false } };
  }
  const exits = ["exit-status", "exit-flags", "exit-gitlinks"];
  if (!has("present", "modules", "status", "flags", "gitlinks", ...exits) || exits.some((k) => facts.get(k) !== 0)) {
    return { ok: false, err: "git couldn't read its status or index." };
  }
  return { ok: true, seen: { present: true, modules: facts.get("modules") === 1, gitlinks: facts.get("gitlinks"), flags: facts.get("flags"), dirty: facts.get("status") > 0 } };
}
