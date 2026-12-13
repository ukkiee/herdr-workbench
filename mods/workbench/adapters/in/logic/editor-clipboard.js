// The editor body's menu (file-menus.js MENUS.body) worked out without an editor: which of cut,
// copy and paste are on, and what a pick copies and puts in. No `herdr` import: node tests it
// (editor-clipboard.test.mjs). The editor pane reads the editor and the clipboard and carries the
// step out (editor-pane.js openBodyMenu, bodyAction).
//
// Offsets are the editor's UTF-16 ones (EditorState selected_range), the same as JS string
// indexes, so slice cuts what the editor selected, a surrogate pair whole.
//
// EditorState.replace works in a read-only editor too, so whether an edit may happen is decided
// here, by the menu table's `off` for these facts, and never by the editor.

import { ACTIONS } from "./file-menus.js";

// The body menu's picks, all of which the editor pane carries out.
export const BODY_ACTIONS = ["cut", "copyText", "pasteText"];

const rangeOk = (range) => Boolean(range) && Number.isInteger(range.start) && Number.isInteger(range.end);

// The selection with start before end, whichever way it was made; null for no range.
function ordered(range) {
  if (!rangeOk(range)) return null;
  return { start: Math.min(range.start, range.end), end: Math.max(range.start, range.end) };
}

// pressRange(before, after) → the selection a body menu works on, or null when `after` is not a range.
//   before: the editor's selection just before it took the right press, null when that look
//   missed the press; after: its selection once it took the press, which may have moved the
//   cursor to where the press was. A press inside a selection that holds text, its ends
//   included, keeps that selection, so Cut and Copy act on it; any other press acts where the
//   press put the cursor.
export function pressRange(before, after) {
  if (!rangeOk(after)) return null;
  const b = ordered(before), a = ordered(after);
  if (b && b.end > b.start && a.start >= b.start && a.end <= b.end) return before;
  return after;
}

// bodyFacts({ range, editable, clip }) → file-menus.js facts for the body menu.
//   range: the editor's selection; editable: the editor takes edits (not read only);
//   clip: cx.read_from_clipboard()'s answer, undefined when the clipboard holds no text.
// An empty clipboard text pastes nothing, so it counts as none.
export function bodyFacts({ range, editable, clip }) {
  const r = ordered(range);
  return {
    editable: editable === true,
    selection: Boolean(r) && r.end > r.start,
    text: typeof clip === "string" && clip.length > 0,
  };
}

// bodyStep(action, { text, pressed, range, editable, clip }) → what a pick does to `text`:
//   text: the editor's text at the pick; pressed: its text at the press, which `range` is of.
//   { ok: true, copy, range, insert, after: { text, selection } }
//     copy: the text for the clipboard, or null; range, insert: replace `range` with `insert`
//     (null: no edit); after: the text and selection once that is done.
//   { ok: false, reason: "off" }      the item is off for this state (file-menus.js ACTIONS)
//   { ok: false, reason: "changed" }  `text` is not `pressed`: the text changed while the menu
//                                     was open (a clean file read again from disk), so `range`
//                                     may cover other characters now, even inside the text
//   { ok: false, reason: "outside" }  the range is not inside `text`
// An action that is not a body pick throws before anything is worked out.
export function bodyStep(action, { text, pressed, range, editable, clip }) {
  if (!BODY_ACTIONS.includes(action)) throw new Error(`editor-clipboard: unknown action ${JSON.stringify(action)}`);
  if (ACTIONS[action].off(bodyFacts({ range, editable, clip }))) return { ok: false, reason: "off" };
  if (typeof text !== "string" || text !== pressed) return { ok: false, reason: "changed" };
  const r = ordered(range);
  if (r.start < 0 || r.end > text.length) return { ok: false, reason: "outside" };
  const selected = text.slice(r.start, r.end);
  if (action === "copyText") return { ok: true, copy: selected, range: r, insert: null, after: { text, selection: r } };
  const insert = action === "cut" ? "" : clip;
  const at = r.start + insert.length;
  return {
    ok: true,
    copy: action === "cut" ? selected : null,
    range: r,
    insert,
    after: { text: text.slice(0, r.start) + insert + text.slice(r.end), selection: { start: at, end: at } },
  };
}
