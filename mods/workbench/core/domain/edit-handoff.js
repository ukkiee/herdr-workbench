// What a view keeps of its unsaved edit once a copy of it went to a new tab (editor-pane.js
// openTab): the copy is taken when the button is pressed and written as the new tab's draft
// before the tab opens, and typing may go on in between. No Herdr imports, so it runs under
// `node --test`.
import { takeEdit } from "./edit-state.js";

// afterHandoff(edits, file, handed) → the edits once `handed` (the entry of `file` that went,
// { disk, text }) is in the new tab: without that entry while it is still the view's, as they
// were when the view's entry changed since, so text typed after the press stays where it was
// typed.
export function afterHandoff(edits, file, handed) {
  const now = edits[file];
  if (!now || !handed || now.text !== handed.text || now.disk !== handed.disk) return edits;
  return takeEdit(edits, file).edits;
}
