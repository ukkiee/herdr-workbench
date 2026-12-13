// The tabs of one editor pane: which files it holds, in screen order, which one is the
// preview tab and which one is active, and the text that brings them back after a restart.
// No Herdr imports, so it runs under `node --test`. Every function returns new values and
// leaves the tabs it was given as they were.
//
// A pane's tabs: { tabs: [{ id, file, pinned }], active, next }
//   tabs: screen order. A file is in one tab at most. pinned: false marks the preview tab
//     (its title drawn dimmer and in italics, reused by the next preview open); there is at
//     most one.
//   active: the id of the tab shown, or null with no tabs.
//   next: the id the next new tab gets. Ids are never reused within a pane, so a pane that
//     keys a tab's view by id can tell a preview tab reused for another file (new id) from the
//     same tab.

export function noTabs() {
  return { tabs: [], active: null, next: 1 };
}

// The tab that holds `file`, or null.
export function tabOf(pane, file) {
  for (const tab of pane.tabs) if (tab.file === file) return tab;
  return null;
}

// The preview tab, or null.
export function previewTab(pane) {
  for (const tab of pane.tabs) if (!tab.pinned) return tab;
  return null;
}

function added(pane, file, pinned) {
  const tab = { id: pane.next, file, pinned };
  return { tabs: [...pane.tabs, tab], active: tab.id, next: pane.next + 1 };
}

function withActive(pane, id) {
  return pane.active === id ? pane : { tabs: pane.tabs, active: id, next: pane.next };
}

// A single click in Files, a cmd-click or cmd-o. A file already open (in any tab) becomes the
// active tab and nothing else changes, the preview tab included. Otherwise the file goes in
// the preview tab's place under a new id, or, with no preview tab, in a new preview tab at
// the end. `held(id)` says whether a tab holds unsaved edits: a preview tab that does is pinned
// where it stands instead of replaced, and the file gets a new preview tab at the end.
export function openPreview(pane, file, held = () => false) {
  const open = tabOf(pane, file);
  if (open) return withActive(pane, open.id);
  const preview = previewTab(pane);
  if (preview && held(preview.id)) return added(pin(pane, preview.id), file, false);
  if (!preview) return added(pane, file, false);
  const tab = { id: pane.next, file, pinned: false };
  return { tabs: pane.tabs.map((t) => (t === preview ? tab : t)), active: tab.id, next: pane.next + 1 };
}

// Opening beside, in a new tab, Open Beside, or a double click in Files. A file already open
// becomes the active tab and is pinned where it stands; otherwise it gets a new pinned tab at
// the end.
export function openPinned(pane, file) {
  const open = tabOf(pane, file);
  if (!open) return added(pane, file, true);
  return withActive(pin(pane, open.id), open.id);
}

// Pinning a tab (a double click on its title, the first typing in a preview): it stays where
// it is and keeps its id. A pinned tab or an id the pane does not hold leaves the pane as it was.
export function pin(pane, id) {
  const tab = pane.tabs.find((t) => t.id === id);
  if (!tab || tab.pinned) return pane;
  return { tabs: pane.tabs.map((t) => (t === tab ? { id: tab.id, file: tab.file, pinned: true } : t)), active: pane.active, next: pane.next };
}

// Showing a tab the pane holds. Another id leaves the pane as it was.
export function activate(pane, id) {
  return pane.tabs.some((t) => t.id === id) ? withActive(pane, id) : pane;
}

// What each close asks for, relative to the tab `id`: the tab itself, every other tab, the
// tabs to its left, the tabs to its right, or every tab.
export const CLOSE_KINDS = ["this", "others", "left", "right", "all"];

// Which tabs a close takes, in screen order, split into those that go at once (`close`) and
// those with unsaved edits the pane asks about one by one (`ask`). `unsaved(id)` says whether
// a tab has unsaved edits. A kind outside CLOSE_KINDS throws before anything is chosen; an id
// the pane does not hold takes nothing.
export function closePlan(pane, kind, id, unsaved) {
  if (!CLOSE_KINDS.includes(kind)) throw new Error(`closePlan: unknown kind ${JSON.stringify(kind)}`);
  const at = pane.tabs.findIndex((t) => t.id === id);
  if (at < 0) return { close: [], ask: [] };
  const taken = kind === "this" ? [pane.tabs[at]]
    : kind === "others" ? pane.tabs.filter((t) => t.id !== id)
    : kind === "left" ? pane.tabs.slice(0, at)
    : kind === "right" ? pane.tabs.slice(at + 1)
    : pane.tabs;
  const close = [], ask = [];
  for (const tab of taken) (unsaved(tab.id) ? ask : close).push(tab.id);
  return { close, ask };
}

// The pane without the tabs `ids`. When the active tab goes, the next active one is the
// nearest tab left standing to its right, else the nearest to its left, else none. Ids the
// pane does not hold are ignored.
export function closeTabs(pane, ids) {
  const tabs = pane.tabs.filter((t) => !ids.includes(t.id));
  if (tabs.length === pane.tabs.length) return pane;
  let active = pane.active;
  if (ids.includes(active)) {
    const at = pane.tabs.findIndex((t) => t.id === active);
    const right = pane.tabs.slice(at + 1).find((t) => !ids.includes(t.id));
    const left = pane.tabs.slice(0, at).filter((t) => !ids.includes(t.id)).pop();
    active = (right ?? left)?.id ?? null;
  }
  return { tabs, active, next: pane.next };
}

// The text the pane keeps in its localStorage to bring its tabs back after a restart:
// { v: 1, tabs: [{ file, pinned }], active: file or null, lines: { file: line } }. `lines`
// maps a file to its cursor line (1-based); only open files with a whole line of 1 or more
// are kept.
export function restoreText(pane, lines) {
  const active = pane.tabs.find((t) => t.id === pane.active);
  const kept = {};
  for (const tab of pane.tabs) {
    const line = lines?.[tab.file];
    if (Number.isInteger(line) && line >= 1) kept[tab.file] = line;
  }
  return JSON.stringify({
    v: 1,
    tabs: pane.tabs.map((t) => ({ file: t.file, pinned: t.pinned })),
    active: active ? active.file : null,
    lines: kept,
  });
}

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const nothing = () => ({ pane: noTabs(), lines: {} });

// restoreText's text back as { pane, lines }, with new ids from 1 in screen order. Anything
// it would not have written gives no tabs and no lines: no text, text that is not JSON,
// another version, another shape (a missing or extra field), a value of another kind, an
// empty file name, the same file twice, two preview tabs, an active file no tab holds (or
// none while tabs are open), or a line for a file no tab holds or that is not a whole number of 1 or more.
export function readRestore(text) {
  if (typeof text !== "string") return nothing();
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    return nothing();
  }
  if (!isRecord(saved) || saved.v !== 1) return nothing();
  if (Object.keys(saved).sort().join() !== "active,lines,tabs,v") return nothing();
  if (!Array.isArray(saved.tabs) || !isRecord(saved.lines)) return nothing();
  const files = [];
  let previews = 0;
  for (const tab of saved.tabs) {
    if (!isRecord(tab) || Object.keys(tab).sort().join() !== "file,pinned") return nothing();
    if (typeof tab.file !== "string" || !tab.file || typeof tab.pinned !== "boolean") return nothing();
    if (files.includes(tab.file)) return nothing();
    files.push(tab.file);
    if (!tab.pinned) previews++;
  }
  if (previews > 1) return nothing();
  if (saved.active === null ? files.length > 0 : !files.includes(saved.active)) return nothing();
  for (const [file, line] of Object.entries(saved.lines)) {
    if (!files.includes(file) || !Number.isInteger(line) || line < 1) return nothing();
  }
  const tabs = saved.tabs.map((t, i) => ({ id: i + 1, file: t.file, pinned: t.pinned }));
  const active = saved.active === null ? null : tabs[files.indexOf(saved.active)].id;
  return { pane: { tabs, active, next: tabs.length + 1 }, lines: { ...saved.lines } };
}
