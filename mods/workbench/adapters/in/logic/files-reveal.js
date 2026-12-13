// Select File in Files Panel, from an editor tab's menu: the Files panel of the window that asked
// opens the folders down to the file and selects it. The sender (shared/panel-requests.js
// requestFilesReveal) and the panel (view-files.js event) both decide here, without Herdr, so
// node tests it (files-reveal.test.mjs).
//
// The request is an event on the bus: { type: "files-reveal", key, on, path, space, until }. key:
// tells this request from every other; on: the file's machine, null for this computer; path: its
// absolute path; space: the active space of the window that asked, so only that window's panel
// takes it; until: the time in ms after which no panel takes it.
//
// A Files panel the sender brings up for the first time starts after the event was posted: it
// finds the request as left-request.js says, and "files-reveal-taken" tells it was acted on.

import { underRoot } from "../../../core/domain/under-root.js";
import { openTo } from "./files-tree.js";
import { takenAlready } from "./left-request.js";

export const FILES_REVEAL = "files-reveal";

// How long a request waits to be taken. A hidden copy takes events only once it shows again, and
// the sender shows the Files panel first, so it takes the request at once; one left unseen (no
// Files panel in the layout) would otherwise select a file long after, when the panel shows.
export const FILES_REVEAL_MS = 10000;

// revealRequest({ on, path }, { space, now, key }) → { ok: true, event } | { ok: false, reason: "invalid" }
//   reason "invalid": no path to select; nothing is to be sent. key: a string no other request has.
export function revealRequest({ on = null, path } = {}, { space = null, now, key }) {
  if (typeof path !== "string" || !path || path.includes("\0")) return { ok: false, reason: "invalid" };
  return { ok: true, event: { type: FILES_REVEAL, key, on: on ?? null, path, space: space ?? null, until: now + FILES_REVEAL_MS } };
}

// revealAction(e, here) → what one Files panel does with an event:
//   { act: "ignore" }   not this panel's: another event, another window's request, one past
//                       its time, or the one it acted on last
//   { act: "wait" }     the panel has no folder yet and is still finding it: ask again once it has
//   { act: "outside" }  the file is not under the panel's folder (another folder, another
//                       machine, or no folder at all): tell the person, select nothing
//   { act: "apply", path, open }  path from the root, to select; open: the folders from the root
//                       down to it to open, the outermost first (files-tree.js changedAt's order)
// here: { space: its window's active space, now: the time in ms, root: the folder it shows or
//   null, on: that folder's machine, loading: no folder yet because the place is still being
//   read (ui.js location), taken: the key of the request it acted on last, or null }
export function revealAction(e, { space = null, now, root = null, on = null, loading = false, taken = null }) {
  if (e?.type !== FILES_REVEAL || (e.space ?? null) !== (space ?? null) || !(now <= e.until)) return { act: "ignore" };
  if (takenAlready(e, taken)) return { act: "ignore" };
  if (typeof root !== "string" || !root) return loading ? { act: "wait" } : { act: "outside" };
  if ((e.on ?? null) !== (on ?? null) || typeof e.path !== "string") return { act: "outside" };
  const path = underRoot(root, e.path);
  if (!path) return { act: "outside" };
  return { act: "apply", path, open: openTo(path) };
}
