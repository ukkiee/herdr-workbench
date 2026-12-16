// What the Status bar draws of an agent or a repository it is not sure of yet: the faces it drew
// there last. The bar draws these from the first frame on a target the focus moved to, or else the
// faces it drew the frame before the move, and draws its reads once this visit's reads answer
// (view-status-bar.js). Pure but for its module state, which every copy of the bar shares: tested
// by status-held.test.mjs.
//
// Only what shows is kept: text, icon paths, the cell count, theme color names. Never a session
// path, a repository root, a copy, a cx or a function: a held face can't be pressed, so nothing
// kept may be acted on.

// How many targets of each kind are kept; the one used longest ago goes first.
export const HELD_MAX = 8;
// The kinds of target: the Agent Section's agents and the Git Section's folders.
export const HELD_KINDS = ["agent", "git"];

const kept = Object.fromEntries(HELD_KINDS.map((kind) => [kind, new Map()]));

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

// heldOf(faces) → the faces as drawn while held: copies at full strength and inert, no press and
// no tooltip.
export const heldOf = (faces) => faces.map((face) => ({ ...plainFace(face), dim: false, tip: null, inert: true }));

// keepFaces(kind, key, faces): the faces a read of this visit drew for the target named key, kept
// as the newest of its kind. faces may be empty: a folder the read found no repository in keeps
// that, so coming back draws nothing there.
export function keepFaces(kind, key, faces) {
  const map = mapOf(kind);
  map.delete(key);
  map.set(key, faces.map(plainFace));
  while (map.size > HELD_MAX) map.delete(map.keys().next().value);
}

// heldFaces(kind, key) → the faces kept for the target named key, as heldOf draws them, or null
// when none are kept. A target asked for is the newest of its kind again.
export function heldFaces(kind, key) {
  const map = mapOf(kind);
  const faces = map.get(key);
  if (!faces) return null;
  map.delete(key);
  map.set(key, faces);
  return heldOf(faces);
}

// forgetHeld(): nothing is kept (a test's fresh start).
export function forgetHeld() {
  for (const map of Object.values(kept)) map.clear();
}
