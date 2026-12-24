// The key bindings an editor pane's file view makes with cx.bind_keys (file-view.js), and the
// names the find bar's tooltips give those keys. Pure: no herdr import (editor-keys.test.mjs).
//
// The code editor and the find bar's inputs bind keys under their own key context, "Input",
// and keep them from the view's on_key_down; a binding under the same context made later
// wins over theirs, so each key is bound under the view's context and under "<view> > Input".
// The actions climb to the view root's on_action, but for the rollback key's from the find bar's
// inputs, which the bar keeps (file-view.js render); it acts on them as keyStep says and never
// passes them on: Herdr runs an action no element took as the app command of that name, and
// shows "unknown command".
//
// cmd-w is not bound: no mod binding or keys.json "mod:" section hears it, and Herdr closes its
// tab (seen in the app; that the menu bar takes it first is a guess, docs/herdr-mod-platform.md),
// so a file tab closes by its × or its menu.
// cmd-shift-g is not bound either: it is the Git panel's key of the workbench layout, and an
// editor binding would take it from the layout while the editor holds the keyboard.

import { saveKey } from "./file-edit.js";

// The key context the file view's root sets.
export const EDITOR_CONTEXT = "WorkbenchEditor";

// The actions the bindings send to the root.
export const EDITOR_ACTIONS = {
  find: "workbench_editor_find",
  replace: "workbench_editor_replace",
  findNext: "workbench_editor_find_next",
  findPrevious: "workbench_editor_find_previous",
  closeFind: "workbench_editor_close_find",
  save: "workbench_editor_save",
  nextChange: "workbench_editor_next_change",
  prevChange: "workbench_editor_previous_change",
  rollbackLines: "workbench_editor_rollback_lines",
};

// The find and change keys by the platform's command modifier, which is its save key's
// (saveKey): cmd on macOS (and a platform not known), ctrl on Windows and Linux, where cmd is
// the Windows key. Each find action's first key is the one its tooltip names.
const FIND_KEYS = {
  cmd: {
    find: ["cmd-f"],
    replace: ["cmd-r"],
    findNext: ["cmd-g", "f3"],
    findPrevious: ["shift-f3"],
    closeFind: ["escape"],
    nextChange: ["ctrl-alt-shift-down"],
    prevChange: ["ctrl-alt-shift-up"],
    rollbackLines: ["cmd-alt-z"],
  },
  ctrl: {
    find: ["ctrl-f"],
    replace: ["ctrl-r"],
    findNext: ["f3"],
    findPrevious: ["shift-f3"],
    closeFind: ["escape"],
    nextChange: ["ctrl-alt-shift-down"],
    prevChange: ["ctrl-alt-shift-up"],
    rollbackLines: ["ctrl-alt-z"],
  },
};

// The keys of each action of EDITOR_ACTIONS in the window's platform (window().platform).
function keysOf(platform) {
  const save = saveKey(platform).keystroke;
  const modifier = save.slice(0, save.indexOf("-"));
  const find = FIND_KEYS[modifier];
  if (!find) throw new Error(`editor keys: no find keys for the save key ${save}`);
  return { ...find, save: [save] };
}

// editorKeys(platform) → [{ keystroke, action, context }]: every key of keysOf, under both
// contexts. Esc is a binding too: Herdr closes a popup on Esc before on_key_down hears it.
export function editorKeys(platform) {
  const keys = keysOf(platform);
  return [EDITOR_CONTEXT, `${EDITOR_CONTEXT} > Input`].flatMap((context) =>
    Object.entries(keys).flatMap(([name, strokes]) => strokes.map((keystroke) => ({ keystroke, action: EDITOR_ACTIONS[name], context }))));
}

// How a key is written for people: "⇧⌘G" on macOS (and a platform not known), "Shift+F3" on
// Windows and Linux, as saveKey's label writes the save key.
const MAC_MODIFIERS = { ctrl: "⌃", alt: "⌥", shift: "⇧", cmd: "⌘" };
const PC_MODIFIERS = { ctrl: "Ctrl", alt: "Alt", shift: "Shift", cmd: "Win" };
const KEY_NAMES = { escape: "Esc", up: "↑", down: "↓", left: "←", right: "→" };

export function keyLabel(keystroke, platform) {
  const parts = String(keystroke).split("-");
  const key = parts.pop();
  const name = KEY_NAMES[key] ?? key.toUpperCase();
  const mac = saveKey(platform).keystroke.startsWith("cmd-");
  const table = mac ? MAC_MODIFIERS : PC_MODIFIERS;
  const modifiers = parts.map((part) => {
    if (!table[part]) throw new Error(`keyLabel: modifier ${JSON.stringify(part)} in ${keystroke}`);
    return table[part];
  });
  // macOS writes the modifiers in the order ⌃⌥⇧⌘, whatever order the keystroke has.
  if (mac) modifiers.sort((a, b) => Object.values(MAC_MODIFIERS).indexOf(a) - Object.values(MAC_MODIFIERS).indexOf(b));
  return mac ? `${modifiers.join("")}${name}` : [...modifiers, name].join("+");
}

// findKeyLabels(platform) → { previous, next, close }: the keys the find bar's ↑, ↓ and ×
// tooltips name, the first key of each action in keysOf.
export function findKeyLabels(platform) {
  const keys = keysOf(platform);
  return {
    previous: keyLabel(keys.findPrevious[0], platform),
    next: keyLabel(keys.findNext[0], platform),
    close: keyLabel(keys.closeFind[0], platform),
  };
}

// keyStep(action, { findOpen, popup, edits }) → what the view's root does with an action of
// EDITOR_ACTIONS:
//   "open-find"     the find key, and the replace key in a view that does not edit: open the
//                   find bar, or give it the keyboard (nothing to find in: nothing)
//   "open-replace"  the replace key in a view that edits: the find bar with its replace row
//   "find-next"     the next key: the next match (the find bar closed: its last query)
//   "find-previous" the previous key
//   "close-find"    Esc with the find bar open
//   "close-popup"   Esc in a popup with no find bar: the binding took the key from Herdr's own
//                   popup close
//   "save"          the save key in a view that edits (nothing to save: nothing)
//   "next-change"   the next change key outside a popup: the caret to the next changed lines
//   "prev-change"   the previous change key outside a popup
//   "rollback-lines" the rollback key in a view that edits, outside a popup: the changed lines
//                   at the caret or the selection back to the last commit's
//   "none"          nothing happens
// findOpen: the find bar is open; popup: the view is a popup's; edits: the view edits. An
// action that is not one of EDITOR_ACTIONS, or a flag that is not a boolean, throws.
export function keyStep(action, { findOpen, popup, edits }) {
  for (const [name, flag] of Object.entries({ findOpen, popup, edits })) {
    if (typeof flag !== "boolean") throw new Error(`keyStep: ${name} ${JSON.stringify(flag)}`);
  }
  if (action === EDITOR_ACTIONS.find) return "open-find";
  if (action === EDITOR_ACTIONS.replace) return edits ? "open-replace" : "open-find";
  if (action === EDITOR_ACTIONS.findNext) return "find-next";
  if (action === EDITOR_ACTIONS.findPrevious) return "find-previous";
  if (action === EDITOR_ACTIONS.closeFind) return findOpen ? "close-find" : popup ? "close-popup" : "none";
  if (action === EDITOR_ACTIONS.save) return edits ? "save" : "none";
  if (action === EDITOR_ACTIONS.nextChange) return popup ? "none" : "next-change";
  if (action === EDITOR_ACTIONS.prevChange) return popup ? "none" : "prev-change";
  if (action === EDITOR_ACTIONS.rollbackLines) return edits && !popup ? "rollback-lines" : "none";
  throw new Error(`keyStep: action ${JSON.stringify(action)}`);
}
