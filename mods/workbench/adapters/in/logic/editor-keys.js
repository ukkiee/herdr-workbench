// The key bindings an editor pane's file view makes with cx.bind_keys (file-view.js). Pure:
// no herdr import (editor-keys.test.mjs).
//
// The code editor and the find bar's input bind keys under their own key context, "Input",
// and keep them from the view's on_key_down; a binding under the same context made later
// wins over theirs, so each key is bound under the view's context and under "<view> > Input".
// The actions climb to the view root's on_action, which acts on them as keyStep says and never
// passes them on: Herdr runs an action no element took as the app command of that name, and
// shows "unknown command".
//
// cmd-w is not bound: no mod binding or keys.json "mod:" section hears it, and Herdr closes its
// tab (seen in the app; that the menu bar takes it first is a guess, docs/herdr-mod-platform.md),
// so a file tab closes by its × or its menu.

import { saveKey } from "./file-edit.js";

// The key context the file view's root sets.
export const EDITOR_CONTEXT = "WorkbenchEditor";

// The actions the bindings send to the root.
export const EDITOR_ACTIONS = {
  find: "workbench_editor_find",
  closeFind: "workbench_editor_close_find",
  save: "workbench_editor_save",
};

// editorKeys(platform) → [{ keystroke, action, context }]: cmd-F opens the find bar, Esc closes
// it (Herdr closes a popup on Esc before on_key_down hears it), and the save key of the
// window's platform (window().platform, saveKey) saves.
export function editorKeys(platform) {
  const save = saveKey(platform).keystroke;
  return [EDITOR_CONTEXT, `${EDITOR_CONTEXT} > Input`].flatMap((context) => [
    { keystroke: "cmd-f", action: EDITOR_ACTIONS.find, context },
    { keystroke: "escape", action: EDITOR_ACTIONS.closeFind, context },
    { keystroke: save, action: EDITOR_ACTIONS.save, context },
  ]);
}

// keyStep(action, { findOpen, popup, edits }) → what the view's root does with an action of
// EDITOR_ACTIONS:
//   "open-find"   cmd-F: open the find bar, or give it the keyboard (nothing to find in: nothing)
//   "close-find"  Esc with the find bar open
//   "close-popup" Esc in a popup with no find bar: the binding took the key from Herdr's own
//                 popup close
//   "save"        the save key in a view that edits (nothing to save: nothing)
//   "none"        nothing happens
// findOpen: the find bar is open; popup: the view is a popup's; edits: the view edits. An
// action that is not one of EDITOR_ACTIONS, or a flag that is not a boolean, throws.
export function keyStep(action, { findOpen, popup, edits }) {
  for (const [name, flag] of Object.entries({ findOpen, popup, edits })) {
    if (typeof flag !== "boolean") throw new Error(`keyStep: ${name} ${JSON.stringify(flag)}`);
  }
  if (action === EDITOR_ACTIONS.find) return "open-find";
  if (action === EDITOR_ACTIONS.closeFind) return findOpen ? "close-find" : popup ? "close-popup" : "none";
  if (action === EDITOR_ACTIONS.save) return edits ? "save" : "none";
  throw new Error(`keyStep: action ${JSON.stringify(action)}`);
}
