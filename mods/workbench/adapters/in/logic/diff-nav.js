// Moving through a diff without closing it (view-diff.js): its changes one after another, and in
// a Diff popup the files of the list it was opened from. Pure: no herdr import
// (diff-nav.test.mjs).
//
// A change is one run of added and deleted lines: a hunk (`@@`) can hold several, parted by
// lines of context. git's "No newline at end of file" stands between the lines it is about and
// parts nothing.
//
// Worked out once per read (changesOf) or per press, never by going through the rows or the
// files in a render: a diff has up to MAX_ROWS rows (git-diff.js) and a list FILES_MOST files.

import { keyLabel } from "./editor-keys.js";
import { saveKey } from "./file-edit.js";

// The rows kept above a change the list scrolls to, as many as git gives it for context.
const ABOVE = 3;

// changesOf(rows) → [{ from, to, line }]: the changes of a diff's rows (git-diff.js), first to
// last. from, to: the rows of its first and last added or deleted line. line: where it is in
// the new file, to find it again once the file has changed (nearestChange): the first added
// line's number, for deleted lines alone the number of the line now in their place, and the old
// file's number when the new one has no line.
export function changesOf(rows) {
  const out = [];
  let open = null; // the change still going
  let unplaced = null; // the last change, until a row gives it its line
  let before = null; // the new file's last line number seen
  const place = (line) => { if (unplaced) { unplaced.line = line ?? unplaced.line; unplaced = null; } };
  for (let i = 0; i < rows.length; i++) {
    const { kind } = rows[i], now = rows[i].new ?? null;
    if (kind === "add" || kind === "del") {
      if (!open) {
        open = { from: i, to: i, line: before === null ? rows[i].old ?? 1 : before + 1 };
        out.push(open);
        unplaced = open;
      }
      open.to = i;
    } else if (kind !== "note") open = null;
    if (kind === "hunk") { place(null); before = null; }
    if (now !== null) { place(now); before = now; }
  }
  return out;
}

// The first change that starts at row `top` or below; changes.length when none does.
function firstFrom(changes, top) {
  let low = 0, high = changes.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (changes[mid].from < top) low = mid + 1;
    else high = mid;
  }
  return low;
}

// nextChange(changes, now, { top, fit, still }, dir) → the index of the next change (dir 1) or
// the one before (-1), null when there is none that way. From the change it is at (`now`) while
// any of its lines is in view; once someone scrolled it out of view, from the first line in view:
// the next is the first that starts there or below, the one before the last that starts above.
//   top, fit: the first row in view and how many whole rows fit. still: nobody scrolled since it
//   went to that change; one that left the view then (the file was read again with more lines
//   above it) is still the one to go on from.
export function nextChange(changes, now, { top, fit, still = false }, dir) {
  const at = changes[now], first = firstFrom(changes, top);
  const seen = Boolean(at) && (still || (at.to >= top && at.from < top + fit));
  const next = seen ? now + dir : dir > 0 ? first : first - 1;
  return changes[next] ? next : null;
}

// landing(change, { top, fit }) → the first row to show for a change moved to: the same when all
// of it is in view, else its first line stands ABOVE rows down. Fewer in a view too low for
// that: a change left below the view would be the next one again.
export function landing(change, { top, fit }) {
  if (change.from >= top && change.to < top + fit) return top;
  return Math.max(0, change.from - Math.min(ABOVE, Math.max(0, fit - 1)));
}

// nearestChange(changes, line) → the change nearest a line of the new file (the first of two as
// near), the first one for no line, -1 when there is no change.
export function nearestChange(changes, line) {
  let best = changes.length ? 0 : -1;
  if (line === null) return best;
  for (let i = 1; i < changes.length; i++) if (Math.abs(changes[i].line - line) < Math.abs(changes[best].line - line)) best = i;
  return best;
}

// ---- pressing on past the last change

// pressEnd(armed, dir, { held, file }) → { armed, go }: a press for the next change where there
// is none that way. The first says that one more goes to the next file, and the next one goes.
//   armed: the way the last press said so (1, -1), or null once something else moved the diff.
//   held: a key held down repeats itself: it never goes, or holding it to the last change would
//   run on through the files. file: there is a file that way, or this one to mark as read.
export function pressEnd(armed, dir, { held, file }) {
  return armed === dir && file && !held ? { armed: null, go: true } : { armed: dir, go: false };
}

// endWords(dir, path, marks) → [message key, args]: what the line under the diff says after such
// a press. path: the file the next press goes to, or null. marks: it marks this one as read first.
export function endWords(dir, path, marks = false) {
  if (marks) return path ? ["dialogs.diff.againRead", { name: path.split("/").pop() }] : ["dialogs.diff.againReadHere", {}];
  if (path) return [dir > 0 ? "dialogs.diff.againNext" : "dialogs.diff.againPrevious", { name: path.split("/").pop() }];
  return [dir > 0 ? "dialogs.diff.lastChange" : "dialogs.diff.firstChange", {}];
}

// ---- the files of the list a popup was opened from

// The most files a popup carries: they are in its props. Of a longer list, those around the
// file opened.
export const FILES_MOST = 2000;

// What a file may have of its own beside its path. The first two are the file's alone: one that
// doesn't name them has none. The others are the comparison's, most often the same for the
// whole list, and named only where they differ from the file opened.
const FILE_ONLY = ["status", "oldPath"];
const SHARED = ["commit", "from", "reverse"];

// filesProp(base, list) → the `files` of a Diff popup's props, plain JSON, or null when there is
// no other file to go to (or the file opened is not in the list any more).
//   base: the props the file opened has (openDiff, openFileDiff).
//   list: { total, at, target(i), by }: how many files, which one is opened (-1: none), each
//   file's own { path, status, oldPath, commit, from, reverse, mark } and the opener's copy id.
//   mark: what the opener tells the file's row by when its path and commit don't.
// → { by, total, first, at, list }: list holds the files from the list's `first` on, at is the
//   one shown among them.
export function filesProp(base, list) {
  if (!list || !(list.total > 1) || !(list.at >= 0 && list.at < list.total)) return null;
  const count = Math.min(list.total, FILES_MOST);
  const first = Math.max(0, Math.min(list.at - Math.floor(count / 2), list.total - count));
  const files = [];
  for (let i = first; i < first + count; i++) files.push(ownOf(base, list.target(i)));
  return { by: list.by, total: list.total, first, at: list.at - first, list: files };
}

// openedFrom(rows, isOpened, target, by) → that list for a screen's file rows (tree.js buildRows,
// built with nothing folded: a folded folder's files are gone through too).
//   isOpened(row): the row opened. target(row): its file. by: the screen's copy id.
export function openedFrom(rows, isOpened, target, by) {
  const files = rows.filter((m) => !m.folder);
  return { total: files.length, at: files.findIndex(isOpened), target: (i) => target(files[i]), by };
}

// movedRow(rows, e, belongs?) → where the row of the file a popup went to is (ui.js DIFF_MOVED),
// -1 when it isn't drawn. belongs(row): tells rows of one path apart.
export const movedRow = (rows, e, belongs = () => true) => rows.findIndex((m) => !m.folder && m.path === e.path && belongs(m));

function ownOf(base, target) {
  const own = { path: target.path };
  for (const key of FILE_ONLY) if (target[key]) own[key] = target[key];
  for (const key of SHARED) if (key in target && (target[key] ?? null) !== (base[key] ?? null)) own[key] = target[key] ?? null;
  if (target.mark) own.mark = target.mark;
  return own;
}

// withFiles(base, list) → base with those files, for a Diff popup; base alone when it goes nowhere.
export function withFiles(base, list) {
  const files = filesProp(base, list);
  return files ? { ...base, files } : base;
}

// fileProps(base, files) → the props of the file shown: base with that file's own. They are what
// Keep Beside and Open in New Tab move, so the list isn't in them.
export function fileProps(base, files) {
  if (!files) return base;
  const { mark: _mark, ...own } = files.list[files.at];
  const props = { ...base };
  for (const key of FILE_ONLY) if (key in props) props[key] = null;
  return { ...props, ...own };
}

// workingFiles(base, files) → the list's files that are the working tree's, as { path, status }.
export const workingFiles = (base, files) => (files?.list ?? [])
  .filter((file) => ("commit" in file ? file.commit : base?.commit ?? null) === null).map(({ path, status = null }) => ({ path, status }));

// stepFile(files, dir) → where the next (1) or the previous (-1) file is in files.list, null at
// the end of the list: it doesn't turn round.
export function stepFile(files, dir) {
  const at = files ? files.at + dir : -1;
  return files?.list[at] ? at : null;
}

// nextUnread(files, isRead) → where the press that marks the file shown as read goes on to: the
// first file after it that isn't read (isRead(file): an entry of files.list), the next one when
// all of them are, null at the end of the list.
export function nextUnread(files, isRead) {
  for (let i = (files?.at ?? 0) + 1; i < (files?.list.length ?? 0); i++) if (!isRead(files.list[i])) return i;
  return stepFile(files, 1);
}

// filePlace(files) → { at, total }: which file of the whole list is shown, counted from 1.
export const filePlace = (files) => ({ at: files.first + files.at + 1, total: files.total });

// ---- the keys

// Each move's keys, the one its button names first. The change keys are the same everywhere,
// the second of each being the editor pane's own (editor-keys.js); the file keys go by the
// platform, told as editor-keys.js tells it.
const CHANGE_KEYS = { "next-change": ["f7", "ctrl-alt-shift-down"], "prev-change": ["shift-f7", "ctrl-alt-shift-up"] };
const FILE_KEYS = {
  mac: { "next-file": ["ctrl-shift-right"], "prev-file": ["ctrl-shift-left"] },
  other: { "next-file": ["alt-shift-right"], "prev-file": ["alt-shift-left"] },
};
const keysOf = (platform) => ({ ...CHANGE_KEYS, ...FILE_KEYS[saveKey(platform).keystroke.startsWith("cmd-") ? "mac" : "other"] });

// Marks the file shown as read, or takes that back. ㅍ is the letter on the same key of the Korean
// layout: which of the two Herdr hands on while Korean is typed isn't written down anywhere.
const READ_KEYS = ["v", "ㅍ"];

// navAction(keystroke, platform) → "next-change", "prev-change", "next-file", "prev-file",
// "toggle-read" or null.
//   platform: the window's (window().platform).
export function navAction(keystroke, platform) {
  if (READ_KEYS.includes(keystroke)) return "toggle-read";
  for (const [name, keys] of Object.entries(keysOf(platform))) if (keys.includes(keystroke)) return name;
  return null;
}

// navLabels(platform) → each one's key as its button's tooltip writes it.
export function navLabels(platform) {
  return Object.fromEntries(Object.entries({ ...keysOf(platform), "toggle-read": READ_KEYS }).map(([name, keys]) => [name, keyLabel(keys[0], platform)]));
}
