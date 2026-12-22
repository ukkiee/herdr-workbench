// Deleting a branch another worktree has checked out, by detaching that worktree first: what
// the Delete Branch dialog offers when deleteBranch (git-branch.js) refuses with
// branches.checkedOutElsewhere. The worktree goes to a detached HEAD at the commit it was on
// and keeps every file, staged change, stash and operation in progress; only the branch is
// deleted. readDetachDelete reads, writing nothing, what the question shows (the worktree and
// the commits only the branch has) and every reason to refuse; detachAndDelete reads it all
// again when the answer comes and detaches and deletes only when it is the same.

import { ASK_IN_C, missingFolder } from "../ports/git-port.js";
import { deleteBranch, unmergedCount, headBranch, headCommit, hasRef } from "./git-branch.js";
import { KEPT } from "../ports/mod-name.js";
import { readOperation } from "./git-operation.js";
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
export async function readDetachDelete(git, root, name, ports = {}) {
  const r = await inspect(git, root, name, ports);
  return r.ok && r.target ? { ok: true, target: r.target } : r;
}

// inspect(git, root, name, { spacesAt }) → readDetachDelete's answer, with `oid` and `gitDir`
//   beside a target: the commit the branch was read at, the one `unmerged` counts from, and the
//   worktree's own git folder, whose path tells whether readOperation can be read.
async function inspect(git, root, name, { spacesAt = () => ({ spaces: [], terminals: [] }) } = {}) {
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
  // Read once, before the count: the commit counted is the one detachAndDelete detaches at and
  // deletes, so a commit after this read is caught there, not counted as if asked about.
  const tip = await git.read(root, ["rev-parse", "--verify", "--quiet", `${HEADS}${name}^{commit}`]);
  const oid = tip.ok ? tip.out.trim() : "";
  if (!oid) return refused(tip.err || `git rev-parse found no commit on branch '${name}'.`);
  const count = await unmergedCount(git, root, name, oid);
  if (!count.ok) return count;
  return occupied(name, path, spacesAt) ?? { ok: true, target: { name, path, unmerged: count.n }, oid, gitDir: there.gitDir };
}

// occupied(name, path, spacesAt) → the refusal when a terminal is in the worktree now, or null.
//   A shell or an agent there would go on committing to a detached HEAD, on no branch.
function occupied(name, path, spacesAt) {
  const args = { name, path };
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
  return null;
}

// detachAndDelete(git, root, target, { spacesAt }) → deleteBranch's answer, with changed: true
//   once the worktree is detached
//   target: readDetachDelete's, the one the question showed. Reads it all again first; when a
//   refusal holds now, the branch is checked out somewhere else or nowhere
//   (branches.worktreeMoved), it has another count of commits only it has than the question
//   showed (branches.worktreeNewCommits), or a merge, cherry-pick or revert is in progress
//   there (branches.worktreeOperation) or can't be ruled out (branches.worktreeOperationUnread),
//   nothing changes. A terminal there is asked about once more after the last read. One commit
//   carries through: the one the branch was read at, before its commits were counted again.
//   The worktree's HEAD is detached at it only while HEAD still points at refs/heads/<name>
//   and that branch is still at it (detachHead; a commit since is
//   branches.worktreeNewCommits): no file, index entry or prepared commit message there
//   changes. Not detached (git refusing, or a git
//   older than 2.46: branches.detachFailed, branches.detachNeedsGit) changes nothing; HEAD left
//   between the two (branches.detachStuck) or not readable afterwards (branches.detachUnread)
//   is changed, the branch kept. Then the branch is deleted, recorded as any
//   Delete is, only while it is still at that commit (deleteBranch's `at`); asked about its
//   commits only when the question was. A failed delete is read again: the branch gone is a
//   success, the worktree detached with the branch there (a commit since included) is
//   branches.detachedNotDeleted, and either one unreadable is branches.detachUnknown, all
//   changed.
export async function detachAndDelete(git, root, target, ports = {}) {
  const { name, path } = target;
  const now = await inspect(git, root, name, ports);
  if (!now.ok) return { ...now, unmerged: 0 };
  if (!now.target || now.target.path !== path) return { ...moved(name, path), unmerged: 0 };
  if (now.target.unmerged !== target.unmerged) return { ...newCommits(name, now.target.unmerged), unmerged: 0 };
  // Detaching under one would change what its Continue commits to: the branch it started on
  // would be gone. readOperation splits git's paths at newlines, so a git folder with one in
  // its path could hide a merge: refused, as an operation that can't be ruled out.
  if (now.gitDir.includes("\n")) return { ...refused(`Nothing was deleted: whether a merge, cherry-pick or revert is in progress in the worktree at ${path} couldn't be read, as its git folder's path has a line break.`, { key: "branches.worktreeOperationUnread", args: { name, path } }), unmerged: 0 };
  const op = await readOperation(git, path);
  if (!op.ok) return { ...op, ok: false, unmerged: 0 };
  if (op.kind) return { ...refused(`Nothing was deleted: a ${op.kind} is in progress in the worktree at ${path}. Finish or abort it first.`, { key: "branches.worktreeOperation", args: { name, path, kind: op.kind } }), unmerged: 0 };
  // Last before the write: a terminal may have gone in while the reads above ran.
  const using = occupied(name, path, ports.spacesAt ?? (() => null));
  if (using) return { ...using, unmerged: 0 };
  const there = inFolder(git, path);
  const detached = await detachHead(there, path, name, now.oid);
  if (detached.advanced) {
    const count = await unmergedCount(git, root, name);
    if (!count.ok) return { ...count, ok: false, unmerged: 0 };
    return { ...newCommits(name, count.n), unmerged: 0 };
  }
  if (!detached.ok) return { ...detached, unmerged: 0 };
  const d = await deleteBranch(git, root, name, { confirmed: target.unmerged > 0, at: now.oid });
  if (d.ok) return { ...d, changed: true };
  // The answer is not the outcome: git may have deleted it and the answer been lost.
  const [head, branch] = await Promise.all([headBranch(there, null), hasRef(git, root, HEADS + name)]);
  if (branch.ok && !branch.found) return { ok: true, code: 0, out: "", err: "", unmerged: d.unmerged ?? 0, changed: true, ...(d.deleted ? { deleted: d.deleted } : {}) };
  const why = d.err || "git branch failed.";
  if (head.ok && branch.ok && head.out.trim() === "") {
    return { ...d, ok: false, changed: true, unmerged: d.unmerged ?? 0,
      err: `The worktree at ${path} is on a detached HEAD now, but branch '${name}' was not deleted: ${why} Check out branch '${name}' there again to put it back.`,
      msg: { key: "branches.detachedNotDeleted", args: { name, path, err: why } } };
  }
  if (head.ok && branch.ok) return { ...d, ok: false, changed: true, unmerged: d.unmerged ?? 0 };
  return { ...d, ok: false, changed: true, unmerged: d.unmerged ?? 0,
    err: `The worktree at ${path} was detached, but whether branch '${name}' was deleted couldn't be read: ${why}`,
    msg: { key: "branches.detachUnknown", args: { name, path, err: why } } };
}

const newCommits = (name, n) => refused(`Nothing was deleted: branch '${name}' has ${n} unmerged ${n === 1 ? "commit" : "commits"} now.`, { key: "branches.worktreeNewCommits", args: { name, n } });
const moved = (name, path) => refused(`Nothing was deleted: branch '${name}' is no longer checked out in the worktree at ${path}.`, { key: "branches.worktreeMoved", args: { name, path } });

// inFolder(git, path) → a runner like `git` for the worktree at `path`, started in it. Told the
//   worktree's git folder instead (--git-dir), git would take the folder it was started in for the
//   worktree, and pass over the hooks of a relative core.hooksPath.
const inFolder = (git, path) => Object.assign(
  (_cwd, args, options) => git(null, ["-C", path, ...args], options),
  { read: (_cwd, args, options) => git.read(null, ["-C", path, ...args], options) },
);

// detachHead(there, path, name, oid) → { ok: true } once the worktree's HEAD is detached at
//   `oid`, { ok: false, advanced: true } when the branch had moved on from `oid` (another client
//   committed after the last read), or a refusal; nothing changed in the last two but where the
//   refusal has changed: true. there: the worktree's runner (inFolder); path: its folder, to name.
//   git can't check a symbolic ref and replace it in one transaction, so it takes three, in
//   one update-ref run: HEAD moves from refs/heads/<name> (checked as it is written) to a ref
//   of its own at `oid`, then is detached at `oid` while the branch is still at `oid` (so never
//   at an older commit than the branch's; checked here, as git refuses a check of the branch in
//   the transaction that moves HEAD off it), then that ref goes. Another git client
//   switching the worktree before the first finds HEAD elsewhere and nothing changes; between
//   the first two, it would find HEAD on a ref no one else checks out.
//   symref-update needs git 2.46.
async function detachHead(there, path, name, oid) {
  const own = `refs/${KEPT}/detaching/${name}`;
  const lines = [
    "start", `create ${own} ${oid}`, `symref-update HEAD ${own} ref ${HEADS}${name}`, "prepare", "commit",
    "start", `verify ${HEADS}${name} ${oid}`, `update HEAD ${oid} ${oid}`, "prepare", "commit",
    "start", `delete ${own} ${oid}`, "prepare", "commit",
  ];
  const dropOwn = () => there(null, ["update-ref", "-d", own, oid]);
  const r = await updateRefs(there, lines, name);
  // git says "commit: ok" after each transaction and exits 128 at the one it refuses. Any other
  // failure is no word on what git did: the runner gave up, or the connection was cut.
  const done = r.code === 128 ? r.out.split("\n").filter((line) => line === "commit: ok").length : null;
  const err = r.ok ? "HEAD is still on a branch." : r.err || "git update-ref failed.";
  const failed = () => refused(`Nothing was deleted: git couldn't detach the worktree at ${path}: ${err}`, { key: "branches.detachFailed", args: { path, err } });
  const unread = (why) => ({ ...refused(`Branch '${name}' was not deleted: whether the worktree at ${path} is on a detached HEAD now couldn't be read: ${why}`, { key: "branches.detachUnread", args: { name, path, err: why } }), changed: true });
  // Read again whatever git answered: an answer may be lost after git ran.
  const head = await headBranch(there, null);
  if (!head.ok) return done === 0 ? failed() : unread(head.err || "git symbolic-ref failed.");
  let ref = head.out.trim();
  if (ref === "") {
    // Refused before the transaction that detaches HEAD: another client detached it.
    if (done === 0) return moved(name, path);
    await dropOwn();
    if (done === 1) return { ...moved(name, path), changed: true };
    const at = await headCommit(there, null);
    if (!at.ok) return unread(at.err || "git rev-parse HEAD failed.");
    return at.hash === oid ? { ok: true } : { ...moved(name, path), changed: true };
  }
  if (ref === own) {
    // Stopped between the first and second transactions: put the branch back.
    const back = await updateRefs(there, ["start", `symref-update HEAD ${HEADS}${name} ref ${own}`, "prepare", "commit", "start", `delete ${own} ${oid}`, "prepare", "commit"], name);
    const now = await headBranch(there, null);
    if (!now.ok) return unread(now.err || "git symbolic-ref failed.");
    ref = now.out.trim();
    if (ref === own) {
      const why = back.err || "git update-ref failed.";
      return { ...refused(`Branch '${name}' was not deleted, and the worktree at ${path} couldn't be put back on it: ${why} Check out branch '${name}' there again to put it back.`, { key: "branches.detachStuck", args: { name, path, err: why } }), changed: true };
    }
    if (ref !== HEADS + name) return { ...moved(name, path), changed: true };
    // The ref left behind would refuse the next detach.
    if (!back.ok) await dropOwn();
  } else if (ref !== HEADS + name) return moved(name, path);
  if (/unknown command: symref-update/.test(err)) return refused(`Nothing was deleted: detaching the worktree at ${path} needs git 2.46 or later.`, { key: "branches.detachNeedsGit", args: { path } });
  const at = await headCommit(there, null);
  if (at.ok && at.hash && at.hash !== oid) return { ok: false, advanced: true };
  return failed();
}

// updateRefs(there, lines, name) → git's answer to `update-ref --no-deref --stdin` in that
//   worktree given `lines`. exec has no stdin: a shell alias hands them over from a variable.
function updateRefs(there, lines, name) {
  const run = '!printf "%s\\n" "$GITTOOLS_REFS" | git update-ref --no-deref -m "$GITTOOLS_REASON" --stdin';
  return there(null, ["-c", `alias.gittools-detach=${run}`, "gittools-detach"],
    { env: { ...ASK_IN_C, GITTOOLS_REFS: lines.join("\n"), GITTOOLS_REASON: `detach to delete branch ${name}` } });
}

// sameWorktree(git, root, path, name) → { ok: true, gitDir }, { ok: false } when git in `path` is
// another repository or another branch, { missing: true } when the folder isn't there, or
// { err } when it couldn't be entered or read. Folders compare by git's absolute common git
// folder, which resolves links on both sides. gitDir: that worktree's own git folder, read in
// the same run, so it is of the folder that was compared. A newline in either stays: the common
// folder is matched whole at the start and the ref at the end.
async function sameWorktree(git, root, path, name) {
  const ask = ["rev-parse", "--path-format=absolute", "--git-common-dir"];
  const [mine, theirs] = await Promise.all([
    git.read(root, ask),
    git.read(null, ["-C", path, ...ask, "--absolute-git-dir", "--symbolic-full-name", "HEAD"], { env: ASK_IN_C }),
  ]);
  if (!mine.ok) return { err: mine.err || "git rev-parse failed." };
  if (missingFolder(theirs)) return { missing: true };
  if (!theirs.ok) return { err: theirs.err || "git rev-parse failed." };
  const out = theirs.out.replace(/\n$/, ""), common = mine.out.replace(/\n$/, "") + "\n", ref = `\n${HEADS}${name}`;
  if (!out.startsWith(common) || !out.endsWith(ref) || out.length <= common.length + ref.length) return { ok: false };
  return { ok: true, gitDir: out.slice(common.length, out.length - ref.length) };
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
