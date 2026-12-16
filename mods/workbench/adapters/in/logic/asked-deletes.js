// The worktree deletes a screen has asked about and not run yet (git-worktree-remove.js).
// The Delete Branch dialog sends back only the number keepAsked gave; the screen runs the
// target it read when it asked. A path never travels back in the request: a dialog's request
// and answer are shared text, which may be cut.
// A screen's own list, kept on the screen: modules may be shared by every copy.

// How many unanswered questions a screen keeps; an older one is answered askAgain.
export const KEPT = 8;

// keepAsked(screen, repo, target) → the number the dialog sends back.
//   repo: { root, on } the question was read in; target: readWorktreeDelete's.
export function keepAsked(screen, repo, target) {
  const id = (screen.askedSeq = (Number(screen.askedSeq) || 0) + 1);
  const list = Array.isArray(screen.asked) ? screen.asked : [];
  screen.asked = [...list, { id, root: repo.root, on: repo.on ?? null, target }].slice(-KEPT);
  return id;
}

// takeAsked(screen, repo, args) → { ok: true, target } or { ok: false, err, msg }
//   The question args.ask names, read in `repo` about branch args.name; it is taken, so an
//   answer runs once. Anything else (no number, a number this screen never gave or gave for
//   another repository or branch, one answered already) is refused with branches.askAgain:
//   nothing is deleted on a request that doesn't name what was asked.
export function takeAsked(screen, repo, args = {}) {
  const list = Array.isArray(screen.asked) ? screen.asked : [];
  const at = Number.isInteger(args.ask)
    ? list.findIndex((q) => q.id === args.ask && q.root === repo.root && q.on === (repo.on ?? null) && q.target?.name === args.name)
    : -1;
  if (at < 0) return { ok: false, code: -1, out: "", err: "Nothing was deleted: the panel that asked no longer has this question. Delete the branch again.", msg: { key: "branches.askAgain" } };
  const [q] = list.splice(at, 1);
  screen.asked = list;
  return { ok: true, target: q.target };
}
