// What an editor pane starts with: the key its drafts (drafts.js) and its restore text
// (editor-tabs.js restoreText) are kept under, and its tabs after a restart; and what the props
// Herdr kept from panes and tabs of before open as (paneStart, opensInEditor). No Herdr imports,
// so it runs under `node --test`.
//
// Herdr keeps a pane's props with its tab and starts the pane again from them, and keeps
// localStorage per mod and props (AGENTS.md of the app). So a pane's key comes from its props:
//   { editor, … }                       a pane opened since panes carry one (editorId): editor
//   { file, space?, conversation, id }  a pane beside a conversation from before (path-picker.js
//                                       pickedSplit): its opening id, unique to that split
//   { file, viewerTab: true, … }        an editor pane alone in its tab from before
//                                       (viewer-tab.js tabProps, without `editor`): the props
//                                       themselves, as tabs with the same props share their
//                                       localStorage anyway
//   {} or no props, { file } alone      a layout's block: none. Every tab with that block has the
//                                       same props, so their storage would mix: such a pane
//                                       neither restores its tabs nor keeps drafts on disk.
import { noTabs, openPinned, readRestore, restoreText } from "../domain/editor-tabs.js";
import { viewerTabOf } from "./viewer-tab.js";

// The localStorage key of the pane's restore text. Not "editor.…": that is the editor's message
// keys (messages-editor.js), which i18n.test.mjs finds by their form.
export const RESTORE_KEY = "editor-tabs";

// An editor id becomes part of a localStorage scope and a draft folder's hashed name; it holds
// only these characters, like the other ids props carry.
const ID = /^[A-Za-z0-9_-]+$/;

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

// editorId(now, random) → the `editor` prop of a new editor pane: the time and a random part.
//   now: milliseconds; random: in [0, 1), as Math.random() gives
export function editorId(now, random) {
  return `e${Math.floor(now).toString(36)}-${Math.floor(random * 1e9).toString(36)}`;
}

// editorKeyOf(props) → the pane's key, or null for a pane that keeps nothing (see above). An
// `editor` prop that is no id gives none either, rather than another pane's derived key.
export function editorKeyOf(props) {
  if (!isRecord(props)) return null;
  if ("editor" in props) return typeof props.editor === "string" && ID.test(props.editor) ? props.editor : null;
  if (props.viewerTab === true) {
    if (typeof props.file !== "string" || !props.file) return null;
    return `tab:${JSON.stringify(Object.keys(props).sort().map((key) => [key, props[key]]))}`;
  }
  if (props.conversation && typeof props.id === "string" && props.id) return `beside:${props.id}`;
  return null;
}

// paneStart(props) → { key, file, handoff, ownTab }: what an editor pane starts from, for the
// props panes are given now and for those Herdr keeps from before, which come back unchanged
// after an update:
//   key: editorKeyOf's, null for a pane that keeps nothing
//   file: the file its props name, its first tab, pinned (startTabs), or null: no tab
//   handoff: the id of the handoff file an older build left for a tab it opened with unsaved
//     edits (viewer-tab.js handoffFrom: taken within its minute), or null
//   ownTab: the pane was opened alone in a new tab (viewer-tab.js tabProps), which is named
//     after the file it shows
export function paneStart(props) {
  const record = isRecord(props) ? props : {};
  const tab = viewerTabOf(record);
  return {
    key: editorKeyOf(record),
    file: typeof record.file === "string" && record.file ? record.file : null,
    handoff: tab?.handoff ?? null,
    ownTab: Boolean(tab),
  };
}

// opensInEditor(props) → whether a File tab (view "compare-file", a git screen) with these props
// offers Open in Editor. Every File tab is read only; one of a file on disk (no `rev`), with the
// folder and path it names, opens that file in an editor pane to edit, as tabs saved before
// edited it in place. A commit's file (Open Repository Version) has no file on disk to edit.
export function opensInEditor(props) {
  if (!isRecord(props) || (props.rev !== null && props.rev !== undefined)) return false;
  return typeof props.root === "string" && props.root !== "" && typeof props.path === "string" && props.path !== "";
}

// The restore text of a pane whose tabs were all closed.
const EMPTY = restoreText(noTabs(), {});

// readStored(storage, key) → { text }: the pane's restore text in `storage` (localStorage:
// getItem), null for none; or { failure } when the storage could not be read, which is not
// the same as none: the text may still be there.
export function readStored(storage, key = RESTORE_KEY) {
  try {
    const text = storage.getItem(key);
    return { text: typeof text === "string" ? text : null };
  } catch (error) {
    return { failure: String(error?.message ?? error) };
  }
}

// startTabs({ stored, file }) → { pane, lines, keeps }: the tabs a pane starts with
// (editor-tabs.js), the cursor line (1-based) of each restored file, and whether the pane may
// write its restore text.
//   stored: readStored's answer, or null for a pane without a key
//   file: the props' file, or null
// A restore text brings its tabs back, an empty one included (every tab was closed): the props'
// file was the pane's first tab, which the user may have closed since. Without one, or with
// one readRestore refuses, the props' file opens pinned. A storage that could not be read also
// opens the props' file, and keeps false: the restore text it may hold is not written over.
export function startTabs({ stored, file }) {
  const text = stored?.text;
  if (typeof text === "string") {
    const back = readRestore(text);
    if (back.pane.tabs.length > 0 || text === EMPTY) return { ...back, keeps: true };
  }
  const pane = typeof file === "string" && file ? openPinned(noTabs(), file) : noTabs();
  return { pane, lines: {}, keeps: !stored?.failure };
}

// keepRestore(storage, kept, text, key) → the restore text on disk once `text` is written to
// `storage` (localStorage: setItem): `text`, or `kept` (the last one written) when the write
// failed, so the next change tries again. Nothing is written when `text` is `kept`.
export function keepRestore(storage, kept, text, key = RESTORE_KEY) {
  if (text === kept) return kept;
  try {
    storage.setItem(key, text);
    return text;
  } catch {
    return kept;
  }
}

// lineOf(text, at) → the 1-based line of the UTF-16 offset `at` in `text` (an offset past the
// end counts as the end), for the restore text's cursor lines.
export function lineOf(text, at) {
  const end = Math.min(Math.max(0, Math.floor(at) || 0), text.length);
  let line = 1;
  for (let i = text.indexOf("\n"); i >= 0 && i < end; i = text.indexOf("\n", i + 1)) line++;
  return line;
}

// The editor panes that are open, in Herdr's shared state (editor-pane.js): another pane's draft
// of a file is offered back only when its pane is not among them (drafts.js pickOrphans). The
// value maps a pane's key to the run it started in: `run`, an id the module makes when it loads.
// Shared state outlives a reload and a restart, which start every copy again with a new run, and
// a pane that went then without its close leaves its key behind; only the keys of this run count.
//   liveKeys(value, run) → the keys of the panes of this run
//   withLive(value, key, run) → the value with `key` in this run and no key of another run
//   withoutLive(value, key) → the value without `key`
// Anything else than a map of keys to runs reads as none.
const runsOf = (value) => (isRecord(value) ? Object.entries(value).filter(([key, run]) => key && typeof run === "string") : []);

export function liveKeys(value, run) {
  return runsOf(value).filter(([, r]) => r === run).map(([key]) => key);
}

export function withLive(value, key, run) {
  const kept = runsOf(value).filter(([k, r]) => r === run && k !== key);
  return Object.fromEntries(key ? [...kept, [key, run]] : kept);
}

export function withoutLive(value, key) {
  return Object.fromEntries(runsOf(value).filter(([k]) => k !== key));
}
