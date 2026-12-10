// Which of the mod's two kinds of screen a pane in Herdr's panes() shows: a git screen
// ("git") or the side viewer ("viewer"). Herdr lists a mod pane with only pane, mod, tab,
// title, name, focused and zoomed, so both kinds carry this mod's installed name and neither
// shows its props. One record tells them apart, the git screens' in Herdr's shared state:
//   GIT_TABS, { pane: { root, on, claim?, mod? } } (focus-repo.js), the git screens a tab or
//   Keep Beside opened; every installed copy writes it, and so does the Git mod this one
//   replaced. An entry counts for a pane of the mod it names (ownerOf).
// A pane of this mod with an entry of this installed copy is a git screen; any other pane of
// this mod is a viewer, as the viewer mod this one replaced took every pane of its own name.
// A git screen records itself only once it has found its pane (ui.js claimTab), so until then
// it reads as a viewer: closing and replacing a tab go by "git" alone, and never take it.
// A layout's blocks and the overlays are not panes.
// No `herdr` import: node tests it (pane-family.test.mjs).

import { MOD, SHIPPED, KEPT, commonKey } from "../ports/mod-name.js";

// Where the git screens' panes are recorded: the record every installed copy shares.
export const GIT_TABS = commonKey("tabs");

// The installed names whose copies leave `mod` out of their GIT_TABS entries: the Git mod
// this one replaced under the name it shipped under, and copies of this mod under its own
// shipped name that some apps still run. This mod's writer names the mod always
// (focus-repo.js rememberTab), so only those copies leave entries with none.
export const UNNAMED_OWNERS = [KEPT, SHIPPED];

// ownerOf(entry, pane) → the installed name of the mod a GIT_TABS entry is for: its `mod`;
// an entry with none was written by the copy of its own pane, so it is that pane's mod when
// that is one of UNNAMED_OWNERS, else the first of them.
//   pane: the entry's pane in panes() ({ mod }), when known

const str = (v) => (typeof v === "string" && v ? v : null);
const objectOf = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

export function ownerOf(entry, pane) {
  const named = str(entry?.mod);
  if (named) return named;
  return UNNAMED_OWNERS.includes(pane?.mod) ? pane.mod : UNNAMED_OWNERS[0];
}

// familyOf(pane, { git }) → "git", "viewer" or null for one pane of panes(): null for another
// mod's pane or a terminal; "git" for a pane of this mod that GIT_TABS holds for this
// installed copy; "viewer" for any other pane of this mod.
//   git: shared(GIT_TABS)
export function familyOf(pane, { git } = {}) {
  if (!pane || pane.mod !== MOD) return null;
  const entry = objectOf(git)[pane.pane];
  const isGit = Boolean(entry && typeof entry === "object" && ownerOf(entry, pane) === MOD);
  return isGit ? "git" : "viewer";
}

// panesOf(panes, records, family) → the panes of `panes` that are of `family`.
export const panesOf = (panes, records, family) => (panes ?? []).filter((p) => familyOf(p, records) === family);
