// The git facts of one file an editor tab shows, for its menu's Show Diff and Show History: the
// repository it is in and its git mark; for its change marks, whether git knows the file on disk
// to be a regular file. It takes `exec` or a git runner, so bun tests it against real repositories
// (file-git.test.mjs).

import { makeGit } from "./git.js";
import { readMark } from "./files-data.js";
import { repoRoot } from "../../core/app/git-root.js";
import { underRoot, isWindowsPath } from "../../core/domain/under-root.js";

// The folder a file is in. A \ ends a folder's name only in a Windows path: on macOS and Linux
// it is a letter a file's name may hold.
const parentOf = (path) => {
  const at = isWindowsPath(path) ? Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) : path.lastIndexOf("/");
  return path.slice(0, at) || "/";
};

// readFileGit(exec, file, { on, wait }) → { ok: true, root, path, mark } | { ok: false, err }
//   file: the file's absolute path on machine `on` (null: this computer). wait: the copy's
//   clock (clock.js), which gives up on the repository's question should git never answer; the
//   mark's read goes without it, as files-data.js reads do.
//   root: the root of the repository it is in, null when it is in none (its folder gone too), or
//   when git names the root by another path than the file's (a link on the way), as Show History
//   would refuse the file there. path: the file's from root, with "/" (null with no root). mark: files-data.js readMark's, null when the file is clean or
//   ignored, has no root, or its mark could not be read.
//   Not ok: git could not be asked where the repository is.
export async function readFileGit(exec, file, { on = null, wait: clock } = {}) {
  const where = await fileRepo(makeGit(exec, on, { wait: clock }), file);
  if (!where.ok || !where.root) return where.ok ? { ...where, mark: null } : where;
  const m = await readMark(exec, where.root, where.path, { on });
  return { ...where, mark: m.ok ? m.mark : null };
}

// fileRepo(git, file) → { ok: true, root, path } | { ok: false, err }
//   readFileGit's root and path, asked through the git runner `git` (git.js makeGit) of the
//   file's machine: root and path null when the file is in no repository.
export async function fileRepo(git, file) {
  const where = await repoRoot(git, parentOf(file));
  const none = { ok: true, root: null, path: null };
  if (!where.ok) return where.notRepo ? none : { ok: false, err: where.err };
  const path = underRoot(where.root, file);
  return path ? { ok: true, root: where.root, path } : none;
}

// Modes of a regular file, as git writes them: plain and executable.
const REGULAR = new Set(["100644", "100755"]);

// workTreeFile(git, root, path, head) → { ok: true, plain } | { ok: false, err }
//   plain: git knows the file at `path` (from `root`, with "/") to be a regular file on disk, so
//   what the editor shows is that file, not a link's target: the index has the path, git looks at
//   it on disk (no skip-worktree or assume-unchanged), and `git diff-index` against commit
//   `head` lists it with a regular file's mode on disk, or not at all (the same as in `head`).
//   Anything else is not plain: a symbolic link, a path out of the index (`git rm --cached`,
//   whose mode git gives as 000000 whatever is on disk) or gone from disk, a folder.
//   Not ok: git could not be asked.
export async function workTreeFile(git, root, path, head) {
  // "<tag> <path>\0": "H" for a path git looks at on disk; "S" skip-worktree, a lowercase letter
  // assume-unchanged; nothing for a path out of the index.
  const listed = await git.read(root, ["--literal-pathspecs", "ls-files", "-v", "-z", "--", path]);
  if (!listed.ok) return { ok: false, err: listed.err };
  if (!listed.out.startsWith("H ")) return { ok: true, plain: false };
  const r = await git.read(root, ["--literal-pathspecs", "diff-index", "-z", head, "--", path]);
  if (!r.ok) return { ok: false, err: r.err };
  // ":<mode in head> <mode on disk> <object> <object> <status>\0<path>\0", or nothing.
  if (r.out === "") return { ok: true, plain: true };
  const fields = r.out.split("\0")[0].split(" ");
  return { ok: true, plain: REGULAR.has(fields[1]) };
}
