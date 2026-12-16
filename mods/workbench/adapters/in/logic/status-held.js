// What the Status bar draws of an agent or a repository it is not sure of yet: the faces it drew
// there last, or a place for each item. The bar draws these from the first frame on a target the
// focus moved to, and draws its read once this visit's read answers (view-status-bar.js). Pure but
// for its module state, which every copy of the bar shares: tested by status-held.test.mjs.
//
// Only what shows is kept: text, icon paths, the cell count, theme color names. Never a session
// path, a repository root, a copy, a cx or a function: a held face can't be pressed, so nothing
// kept may be acted on.

import { STATUS_ICONS } from "./status-face.js";

// How many targets of each kind are kept; the one used longest ago goes first.
export const HELD_MAX = 8;
// The kinds of target, each with the items that get a place when nothing is kept for it. The Git
// Section's place is the branch alone: every repository shows a branch or an operation in its
// spot, while the counts and the pull request show only in some, and a place for them would leave
// the Section narrower after most reads.
export const HELD_KINDS = { agent: ["model", "context", "cache", "tokens", "limits", "version"], git: ["branch"] };

const kept = Object.fromEntries(Object.keys(HELD_KINDS).map((kind) => [kind, new Map()]));

const mapOf = (kind) => {
  const map = kept[kind];
  if (!map) throw new Error(`no held kind "${kind}"`);
  return map;
};

// The parts of a face (status-face.js faceOf) that draw it, copied: no tooltip, as its words may
// name an age or a reason that is no longer true.
function plainFace(face) {
  const out = { id: face.id, icon: face.icon, text: face.text, cells: face.cells, tone: face.tone };
  if (face.image) out.image = true;
  if (face.iconColor) out.iconColor = face.iconColor;
  if (face.parts) out.parts = face.parts.map((part) => ({ icon: part.icon, text: part.text }));
  if (face.badge) out.badge = { icon: face.badge.icon, color: face.badge.color };
  return out;
}

// keepFaces(kind, key, faces): the faces a read of this visit drew for the target named key, kept
// as the newest of its kind. faces may be empty: a folder the read found no repository in keeps
// that, so coming back draws no place there.
export function keepFaces(kind, key, faces) {
  const map = mapOf(kind);
  map.delete(key);
  map.set(key, faces.map(plainFace));
  while (map.size > HELD_MAX) map.delete(map.keys().next().value);
}

// heldFaces(kind, key, on) → what to draw for the target named key until this visit's read
// answers: the faces kept for it, else a place for each item of HELD_KINDS[kind]; only items whose
// id is in `on` (the items turned on). Each is drawn at full strength and inert: no press, no tooltip.
export function heldFaces(kind, key, on) {
  const map = mapOf(kind);
  const faces = map.get(key);
  if (faces) {
    map.delete(key);
    map.set(key, faces);
  }
  const shown = faces ?? HELD_KINDS[kind].map((id) => ({ id, icon: STATUS_ICONS[id], text: "—", cells: null, tone: null }));
  return shown.filter((face) => on.includes(face.id)).map((face) => ({ ...face, dim: false, tip: null, inert: true }));
}

// forgetHeld(): nothing is kept (a test's fresh start).
export function forgetHeld() {
  for (const map of Object.values(kept)) map.clear();
}
