// What the Status bar's Git Section shows: the branch, the commits to push and to pull, and
// an operation in progress, decided by the VCS widget's own widgetFace (git-heads.js) from
// what the widget reads, so the bar and the widget never say different things. Pure: no
// `herdr`, tested by status-git.test.mjs against real repositories.
//
// Each item's state is one status-read.js knows: none, shown { value }, or failed { msg,
// last }. Values:
//   branch     { name, detached }   the branch HEAD is on, or the short commit of a detached HEAD
//   sync       { ahead, behind }    commits to push and to pull; none when both are 0
//   operation  { name }             operationName's { key, args }, in place of the branch and its
//                                   counts, as the widget shows it

import { widgetFace } from "./git-heads.js";

const NONE = { state: "none" };

// The items a face gives a value: none when it gives none.
function valuesOf(face) {
  if (!face) return {};
  if (face.kind === "progress") return { operation: { name: face.name } };
  if (face.kind === "detached") return { branch: { name: face.name, detached: true } };
  return {
    branch: { name: face.name, detached: false },
    ...(face.ahead > 0 || face.behind > 0 ? { sync: { ahead: face.ahead, behind: face.behind } } : {}),
  };
}

// The first line of git's words, the reason a failed read shows on hover.
const firstLine = (text) => String(text ?? "").trim().split("\n")[0].trim();

// gitStates(heads, op, last) → { states: { branch, sync, operation }, last }
//   heads: readHeads' result (or the face part the widget keeps, git-heads.js faceOf), null
//     when nothing was read or the folder is no repository. op: readOperation's, or null.
//   last: what an earlier call returned as `last` for the same repository, or null. The
//     caller drops it when the repository changes.
// A failed read shows each item dim with git's reason and the value read before; with none
// read before the branch item still shows dim, so the failure isn't hidden.
export function gitStates(heads, op, last) {
  if (heads && !heads.ok) {
    const msg = { key: "status.gitFailed", args: { detail: firstLine(heads.err) } };
    const before = valuesOf(last);
    const failed = (id) => (before[id] || (id === "branch" && !last) ? { state: "failed", msg, last: before[id] ?? null } : NONE);
    return { states: { branch: failed("branch"), sync: failed("sync"), operation: failed("operation") }, last };
  }
  const face = widgetFace(heads, op);
  const now = valuesOf(face);
  const shown = (id) => (now[id] ? { state: "shown", value: now[id] } : NONE);
  return { states: { branch: shown("branch"), sync: shown("sync"), operation: shown("operation") }, last: face ?? last };
}
