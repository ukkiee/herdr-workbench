// What the Log panel draws while it looks for the shown folder's repository (view-log.js
// render, and its parts through host.frame). The columns stand from the first frame, as
// skeleton.js asks of a screen split into columns, so nothing moves once the repository is
// found: only a folder outside any repository puts the panel's own toolbar and the notice
// in their place. No `herdr` import: node tests it (log-frame.test.mjs).

import { underRoot } from "../../../core/domain/under-root.js";

// logFrame({ repo, notRepo, read }) → { columns, waiting, empty }, from the panel's state:
//   repo: the repository found (or recalled for the folder moved to), or null
//   notRepo: the last search found the folder outside any repository (or not there)
//   read: the search for this folder ended; false until then, and while the read of the
//         folder moved to waits for it to stay (later.js dwell)
// and what each means:
//   columns  the three columns stand; false only for a folder outside any repository
//   waiting  no repository yet: the parts draw nothing of one (rows, picks, the branch
//            limit, the filter values) and take no keys or presses that would act on one;
//            what would act on one is off, the filters faded
//   empty    the search ended without a repository because git or the machine couldn't be
//            reached: the columns show nothing, not a skeleton, while the error strip says
//            why and the poll asks again
export function logFrame({ repo, notRepo, read }) {
  if (repo) return { columns: true, waiting: false, empty: false };
  if (notRepo) return { columns: false, waiting: true, empty: true };
  return { columns: true, waiting: true, empty: Boolean(read) };
}

// inRepo({ folder, on }, repo) → whether the folder lies in the repository shown (`repo`:
// { root, on }, or null): its root or a folder below it (under-root.js underRoot, Windows
// paths included), on the same machine. A move there isn't drawn on its own account
// (view-log.js refresh): with nothing picked the window keeps its last frame until the search
// answers, which may find a repository nested there (a submodule). A move anywhere else is
// drawn at once.
export function inRepo({ folder, on } = {}, repo) {
  if (typeof repo?.root !== "string" || !repo.root || typeof folder !== "string" || !folder) return false;
  if ((on ?? null) !== (repo.on ?? null)) return false;
  return underRoot(repo.root, folder) !== null;
}
