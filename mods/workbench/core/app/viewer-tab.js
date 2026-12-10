// The viewer tab: a tab whose only pane is a side viewer. No Herdr imports, so it runs under
// `node --test`; main.js runs the tab commands with what this module works out.
//
// "Open in a new tab" makes the tab with `tab.new {name, space, mod: MOD, props}` (mod-name.js MOD,
// the name the mod is installed under).
// Props are saved with the tab, so they carry only the file, the opener's space value
// (machine.js) and, when the file had unsaved edits, the id of a handoff file in the data
// folder that holds them (as request.js does for open-beside.js): { file, viewerTab: true, handoff?,
// space? }. The handoff file is {"id": "...", "file": "/abs/path", "at": <unix seconds>, "edit": {disk, text, bar?}},
// the entry of edit-state.js's takeEdit.

import { labelOf } from "../domain/document.js";
import { wordsOf } from "../i18n/i18n.js";
import { familyOf } from "./pane-family.js";

// The id becomes part of a file name, so it may not carry a path.
const ID = /^[A-Za-z0-9_-]+$/;

// The new tab reads its handoff as it starts, well within this. A tab that comes back later
// (the app restarted with it open) finds an older one and starts from the disk text instead.
const MAX_AGE_SECONDS = 60;

export function handoffFile(id) {
  return `handoff-${id}.json`;
}

// `now` in milliseconds, `random` in [0, 1), as Math.random() gives.
export function handoffId(now, random) {
  return `${Math.floor(now)}-${Math.floor(random * 1e9)}`;
}

export function handoffText({ id, file, edit, now }) {
  return JSON.stringify({ id, file, at: now / 1000, edit });
}

// `text` is what reading the handoff file gave (null when it is not there), `id` the one in
// this tab's props and `now` the time in milliseconds. Returns { file, edit }, or null.
export function handoffFrom(text, { id, now }) {
  if (typeof text !== "string") return null;
  let handoff;
  try {
    handoff = JSON.parse(text);
  } catch {
    return null;
  }
  if (!handoff || typeof handoff !== "object") return null;
  const { file, at, edit } = handoff;
  if (typeof handoff.id !== "string" || !ID.test(handoff.id) || handoff.id !== id) return null;
  if (typeof file !== "string" || !file.startsWith("/")) return null;
  if (typeof at !== "number" || Math.abs(now / 1000 - at) > MAX_AGE_SECONDS) return null;
  return { file, edit: edit ?? null };
}

// The props of a new viewer tab. `handoff` is null when there were no edits to hand over.
// `space` is the opener's space value (machine.js), so the tab reads from the same machine;
// an opener without one gives the tab none.
export function tabProps({ file, handoff, space }) {
  return {
    file, viewerTab: true,
    ...(handoff ? { handoff } : {}),
    ...(typeof space === "string" && space ? { space } : {}),
  };
}

// What a copy's props say: { file, handoff } for a viewer tab (handoff null when there is
// none to read), or null for a viewer beside a conversation.
export function viewerTabOf(props) {
  if (props?.viewerTab !== true) return null;
  const handoff = typeof props.handoff === "string" && ID.test(props.handoff) ? props.handoff : null;
  return { file: typeof props.file === "string" ? props.file : null, handoff };
}

// Where the new tab goes: right after the tab the viewer is in, as { space, tab } with the
// space for tab.new {space} and that tab's id. Its index is looked up again just before the
// move (placeNow), since tabs before it may close meanwhile. `spaces` is Herdr's spaces(),
// `focus` its focused(), taken while the click on this viewer is handled. Null when either is
// unknown.
export function placeAfter(spaces, focus) {
  const space = (spaces ?? []).find((s) => s.id === focus?.space);
  const tab = space?.tabs.find((t) => t.id === focus.tab);
  if (!tab) return null;
  return { space: space.id, tab: tab.id };
}

// tab.new returns nothing, so the new tab is the one `space` has in `after` and did not
// have in `before` (both spaces()). Null until it shows up.
export function newTabOf(before, after, space) {
  const known = new Set((before ?? []).find((s) => s.id === space)?.tabs.map((t) => t.id) ?? []);
  return (after ?? []).find((s) => s.id === space)?.tabs.find((t) => !known.has(t.id))?.id ?? null;
}

// The tab a viewer tab renames when its file changes: the shown tab (focused()), as long as a
// viewer pane is in it (panes(), records: pane-family.js's { git }). A
// viewer tab only changes its file while it is shown: a click in it, or an open request, which
// only a showing copy takes.
export function ownTab(focus, panes, records) {
  const tab = focus?.tab;
  if (!tab) return null;
  return (panes ?? []).some((p) => p.tab === tab && familyOf(p, records) === "viewer") ? tab : null;
}

// How long a new viewer tab is looked for in spaces(), and how often.
const PLACE_WAIT_MS = 3000;
const PLACE_STEP_MS = 50;

// One try at moving the new tab right after the tab of `place` and showing it, on `now`, the
// spaces() of this moment. tab.new returns nothing and puts the tab where Herdr puts new tabs,
// so the tab is found by comparing the space's tabs (newTabOf). Says "placed" once tab.move and
// tab.select both ran, "refused" when Herdr refused either, "missing" when the tab it goes
// after is no longer listed, "left" when `focused` is given and, just before tab.move or
// tab.select, no longer names the space and tab of `place` (that command and the rest are
// not run), and null while `now` does not list the new tab yet.
//   run: Herdr's run; before: spaces() before tab.new; place: placeAfter's; focused: Herdr's
//   focused, given only where the user may have picked another tab since the click (a viewer
//   popup that has gone); without it the shown tab is not looked at
export function placeNow(now, run, { before, place, focused = null }) {
  const id = newTabOf(before, now, place.space);
  if (!id) return null;
  const tabs = (now ?? []).find((s) => s.id === place.space)?.tabs ?? [];
  const after = tabs.find((t) => t.id === place.tab);
  if (!after) return "missing";
  // tab.move takes the index the tab ends at: a tab before the one it goes after leaves a
  // gap there as it moves, so it takes that tab's index.
  const own = tabs.find((t) => t.id === id);
  const index = own.index < after.index ? after.index : after.index + 1;
  const stays = () => {
    if (!focused) return true;
    const shown = focused();
    return shown?.space === place.space && shown?.tab === place.tab;
  };
  try {
    if (!stays()) return "left";
    run("tab.move", { id, index });
    if (!stays()) return "left";
    run("tab.select", { id });
  } catch {
    return "refused";
  }
  return "placed";
}

// placeNow until it is settled: spaces() may lag tab.new, so it is asked again for `wait` ms.
// Resolves what placeNow said, or "missing" when spaces() never listed the new tab, or null
// when `stop()` turned true while it slept: another task took the placing over, and this one
// runs no tab.move or tab.select after that.
//   host: Herdr's spaces and run, a sleep(ms), and focused only when placeNow is to look at
//   the shown tab; before, place: as placeNow's
export async function placeTab({ spaces, run, sleep, focused }, { before, place, wait = PLACE_WAIT_MS, stop = () => false }) {
  for (let waited = 0; waited <= wait; waited += PLACE_STEP_MS) {
    if (stop()) return null;
    const placed = placeNow(spaces(), run, { before, place, focused });
    if (placed) return placed;
    if (waited + PLACE_STEP_MS <= wait) await sleep(PLACE_STEP_MS);
  }
  return "missing";
}

// The notify() that says the new tab of `file` was made but could not be moved after this
// viewer's tab and shown: spaces() never listed it or no longer listed this viewer's tab,
// Herdr refused to move or show it, or the user was on another tab by then ("left"). It names no place for the tab: a refused tab.select
// leaves it moved already, a refused tab.move where Herdr put it.
// Worded by tr (i18n.js).
export function unplacedNotice(file, tr) {
  const words = wordsOf(tr);
  return {
    title: words("alerts.unplacedTitle"),
    body: words("alerts.unplacedBody", { name: tabName(file) }),
    level: "warning",
  };
}

// The tab's name: the file name, as the header shows it.
export function tabName(file) {
  return labelOf(file, "").name;
}
