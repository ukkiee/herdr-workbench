// The VCS Operations popup's model (cmd-shift-v, view-vcs-ops.js): every item it will
// have, in the menu bar Git menu's order, with the separators between groups, and which
// copy opens it. No `herdr` import: node tests it (vcs-ops.test.mjs).
//
// An item is an id; its name is `vcs-ops.<id>` (messages-vcs-ops.js). The screen keeps
// what each id does (view-vcs-ops.js VCS_ACTIONS); an id with nothing there never shows,
// so a new operation is one line in that table. A group ({ group, items }) is a ▸ item
// that opens its own list, and shows while any of its items does.

import { sameRepo } from "../../out/lock.js";

const RULE = "|";

export const VCS_OPS = [
  "commit", "push", "updateProject", "pull", "fetch", RULE,
  "merge", "rebase", RULE,
  "branches", "newBranch", "newTag", "resetHead", RULE,
  "newWorktree", RULE,
  "showLog",
  { group: "patch", items: ["createPatch", "applyPatch", "applyPatchFromClipboard"] },
  { group: "uncommitted", items: ["stash", "unstash", "rollback"] }, RULE,
  "manageRemotes", "console",
];

// The mod commands (keys.json, `workbench.<command>`) the Log and Commit panels take as
// the popup's key: the item each runs at once, or null for the popup itself. The copy that
// takes one is the one takesVcsOps picks (view-vcs-ops.js vcsOpsCommand).
export const VCS_COMMANDS = { "vcs-ops": null, "new-worktree": "newWorktree" };

// actingRepo(panel, shown) → the repository an item acts on ({ root, on }), or null: the one
// the popup or key was taken on (shown), while the panel still follows it and no write runs
// there. A Log panel's only once it has found it for the folder it follows (view-log.js
// writeRepo): a folder it remembers may hold a repository of its own by now. A Commit
// panel's only once it shows where the focused pane is and git has named that folder's root
// for this visit (view-commit.js rootConfirmed), for the same reason: until it takes up a
// move, its repository is the one left, and then a recalled one.
export function actingRepo(panel, shown) {
  const own = typeof panel?.writeRepo === "function" ? panel.writeRepo()
    : typeof panel?.rootConfirmed === "function" && !panel.rootConfirmed() ? null : panel?.repo;
  return own?.root && sameRepo(own, shown) && !panel.writeBlock() ? own : null;
}

// The reference product numbers the first ten rows 1 … 9, 0.
const NUMBERS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

// vcsOpsItems(handled, group?, off?) → [{ id, key, rule, sub, number, disabled }] in order.
//   handled(id): whether the opening copy can do that item at all.
//   group: a group's id for that group's own list; omitted for the top list.
//   off(id): true for an item that shows but is off now (Unstash with no stash); it
//   keeps its number, which then picks nothing.
//   rule: a separator goes above it (never first, never last, never two in a row).
//   sub: a ▸ item; picking it opens its group's list.
//   number: "1" … "0" for the first ten shown, else null.
export function vcsOpsItems(handled, group, off) {
  const list = group === undefined ? VCS_OPS : VCS_OPS.find((it) => typeof it === "object" && it.group === group)?.items ?? [];
  const out = [];
  let ruled = false;
  for (const it of list) {
    if (it === RULE) { ruled = out.length > 0; continue; }
    const sub = typeof it === "object";
    const id = sub ? it.group : it;
    if (sub ? !it.items.some((child) => handled(child)) : !handled(id)) continue;
    out.push({ id, key: `vcs-ops.${id}`, rule: ruled, sub, number: NUMBERS[out.length] ?? null, disabled: Boolean(off?.(id)) });
    ruled = false;
  }
  return out;
}

// The index of the item a typed digit picks, or -1.
export const numberedPick = (items, char) => items.findIndex((it) => it.number !== null && it.number === char && !it.disabled);

// takesVcsOps(kind, { commitShown, logShown, folder }) → whether this copy opens the
// popup. The key is a mod command, which reaches every shown copy at once, so exactly
// one takes it: the Commit panel while it shows, else the Log panel block. A copy on a
// chosen folder (a tab) never does: the popup is about the focused space's work.
export function takesVcsOps(kind, { commitShown = false, logShown = false, folder = null } = {}) {
  if (folder) return false;
  if (kind === "commit") return commitShown;
  if (kind === "log") return logShown && !commitShown;
  return false;
}

const findNode = (node, id) => {
  if (!node || typeof node !== "object") return null;
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const hit = findNode(child, id);
    if (hit) return hit;
  }
  return null;
};

// Whether the shown layout (Herdr's layout()) has the Commit panel up: the side panel
// shows and its stack's active child is `changes` (ui.js openCommitPanel).
export function commitPanelShown(tree) {
  const panel = findNode(tree, "panel"), stack = findNode(panel, "panel-body");
  return Boolean(panel && !panel.hidden && stack?.active === "changes");
}

// branchesWidget(own, repo) → the VCS widget Branches… opens its popup with: the panel's
// own (`own`) when it follows `repo`, path and machine, else null (the screen makes one
// for the pick). The widget takes up a folder moved to in a timer after its next draw
// (catchUp), so right after a move it may still follow the one left, at the same path on
// another machine too: its popup's checkout and delete would run there.
export const branchesWidget = (own, repo) => (own && sameRepo(own.repo, repo) ? own : null);
