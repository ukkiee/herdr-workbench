// The Move to Trash dialog's decisions (dialogs/view-trash.js): what it asks, what each press or
// key does, and what a move's answer does to the dialog. No Herdr imports, so node tests it; the
// dialog passes the move (trash.js moveToTrash with Herdr's exec).
//
//   trashJob(props) → { path, folder, name } | null: props { path, folder } checked; null for a
//     path that is not absolute, "/" or one with NUL, or a folder that is not a boolean.
//     A path's trailing "/" is dropped; name is its last part.
//   TRASH_INPUTS             what reaches the dialog: "confirm" (its button), "enter", "cancel"
//                            (its button), "escape". A press beside the dialog reaches nothing:
//                            it opens as a modal dialog (ui.js openDialog), which stays.
//   trashPress(input, { waiting, held }) → "run" | "close" | "none". An input not in TRASH_INPUTS
//     throws. Nothing closes while a move runs: its answer decides. held: the key is a repeat
//     of one held down (KeyEvent is_held). A held Enter does nothing: the Enter that picked the
//     menu item, kept down, repeats into the dialog as soon as it has the focus, and would move
//     the entry without the person having seen the question.
//   confirmTrash(move, job, announce)
//     → Promise of { close: true } after announce(FILES_CHANGED event) once, or
//       { close: false, line: failure }: the dialog stays open with the failure as its error line.
//       failure: move's { reason, detail? }, or { reason: "failed", detail } when move rejects.
//   failureText(t, failure) → the failure in words: noTrash, missing and denied by their own
//     files.fail key, without detail; the rest files.fail.failed with the detail
//
// The event names the entry trashed: the Files panel reads its folder again (files-tree.js
// changedAt) and, finding no row for it, selects nothing new.

import { FILES_CHANGED } from "./file-name.js";

export const TRASH_INPUTS = Object.freeze(["confirm", "enter", "cancel", "escape"]);
const RUNS = new Set(["confirm", "enter"]);

const parentOf = (path) => path.slice(0, path.lastIndexOf("/")) || "/";

export function trashJob({ path, folder = false } = {}) {
  if (typeof path !== "string" || !path.startsWith("/") || path.includes("\0")) return null;
  if (typeof folder !== "boolean") return null;
  let end = path.length;
  while (end > 1 && path[end - 1] === "/") end--;
  const at = path.slice(0, end);
  if (at === "/") return null;
  return { path: at, folder, name: at.slice(at.lastIndexOf("/") + 1) };
}

export function trashPress(input, { waiting = false, held = false } = {}) {
  if (!TRASH_INPUTS.includes(input)) throw new TypeError(`file-trash: no input ${JSON.stringify(input)}`);
  if (waiting || (input === "enter" && held === true)) return "none";
  return RUNS.has(input) ? "run" : "close";
}

export async function confirmTrash(move, job, announce) {
  let r;
  try { r = await move(job.path); }
  catch (error) { r = { ok: false, reason: "failed", detail: String(error?.message ?? error) }; }
  if (r?.ok) {
    announce({ type: FILES_CHANGED, on: null, folder: parentOf(job.path), path: job.path });
    return { close: true };
  }
  return { close: false, line: { reason: r?.reason ?? "failed", ...(r?.detail ? { detail: r.detail } : {}) } };
}

const OWN_WORDS = new Set(["noTrash", "missing", "denied"]);

export function failureText(t, failure) {
  if (OWN_WORDS.has(failure?.reason)) return t(`files.fail.${failure.reason}`);
  return t("files.fail.failed", { detail: failure?.detail || String(failure?.reason ?? "") });
}
