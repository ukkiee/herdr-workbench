// The editor pane's drafts: the unsaved text of a tab, kept on disk while it is typed, so a
// pane closed or an app quit with unsaved edits loses at most the last seconds of typing.
// This names the drafts, checks what a draft file holds, says when the next write is due,
// which drafts are past keeping, which other panes' drafts may be brought back and whether an
// offer still may be at the press (orphanCheck), what a tab's draft becomes once its file is
// read again (revivedEdit, draftStep), what the header says about it (draftStatus), and which
// pane cleans up (SweepTurn).
// When in doubt, a draft stays: a pane deletes only the draft files it knows (knows), and every
// other one waits for the 30-day cleanup. The cost is a draft not deleted coming back once more.
// A draft another pane threw away is hidden, not deleted (draftName hidden): its own pane may
// only have been slow to start, and takes it back on reading; the 30-day cleanup deletes it.
// draft-store.js does the reading and writing. No Herdr imports, so it runs under `node --test`.
import { MOD } from "../ports/mod-name.js";

// Under the app home. One folder per editor pane (editorFolder), in it one file per write of a
// tab's draft, named once and never written over (draftName).
export const DRAFT_FOLDER = `data/${MOD}/drafts`;
// A draft not written for this many days is deleted, whether its pane is open or not.
export const KEEP_DAYS = 30;
// The next write comes once typing has stopped this long, and while typing goes on, no later
// than this long after the first input not yet written.
export const QUIET_MS = 1000;
export const MOST_MS = 5000;
// The longest text a draft holds: what the editor edits at most (file-edit.js EDIT_CHARS,
// drafts.test.mjs compares them). core may not import the screens' modules.
export const DRAFT_CHARS = 400000;
// The most bytes a draft file holds, the record around the text included: what Herdr's
// readTextFile reads at most (1 MiB). A text of 400,000 characters past ASCII is larger as JSON.
export const DRAFT_BYTES = 1024 * 1024;

const VERSION = 1;

// textHash(text) → 16 hex digits: two 32-bit mixes of the UTF-16 code units. Names and
// the disk mark come from it; a draft's own fields are compared on reading, so two inputs
// that hash alike are never read as each other.
export function textHash(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(16).padStart(8, "0") + (a >>> 0).toString(16).padStart(8, "0");
}

const isSpace = (space) => space === null || typeof space === "string";
const isName = (s) => typeof s === "string" && s.length > 0;

// editorFolder(editor) → the folder name of editor pane `editor`'s drafts, or null when the
// pane has no key (a layout block without props keeps no drafts on disk). The key is hashed
// so no character of it reaches the path.
export function editorFolder(editor) {
  return isName(editor) ? textHash(editor) : null;
}

// fileKey(space, file) → the name every turn of a draft of `file` in `space` (the props'
// space value, null on this Mac) starts with, or null for no file. Hashed, so a path's `/`
// and `..` never reach the name.
export function fileKey(space, file) {
  const where = space ?? null;
  if (!isSpace(where) || !isName(file)) return null;
  return textHash(JSON.stringify([where, file]));
}

// draftPlace({ editor, space, file }) → { folder, key }: the folder of the pane's drafts (from
// the app home) and the file key, or null when either can't be named.
export function draftPlace({ editor, space, file }) {
  const folder = editorFolder(editor), key = fileKey(space, file);
  return folder && key ? { folder: `${DRAFT_FOLDER}/${folder}`, key } : null;
}

// A draft file's name is `<file key>.<at>-<line>-<seq>.json`, or with `.hidden.json` once
// hidden: the time of the write (ms), the id of the tab's line of writes (draft-store.js
// DraftLine, LineIds) and the write's number on that line. No two writes get the same name, so a
// name read once always means that one write. A line id of 8 characters is an older build's.
const LINE = "[0-9a-z]{8,24}";
const NAME = new RegExp(`^([0-9a-f]{16})\\.(\\d{1,16})-(${LINE})-([1-9]\\d{0,9})(\\.hidden)?\\.json$`);

// draftName(key, { at, line, seq }, hidden) → the file name of that write of the draft `key`.
export const draftName = (key, id, hidden = false) => `${key}.${id.at}-${id.line}-${id.seq}${hidden ? ".hidden" : ""}.json`;

// idOf(name) → { key, at, line, seq, hidden } of a draft file's name, or null for any other
// name (a file Herdr left mid-write, a plain numbered `<file key>.<n>.json`).
export function idOf(name) {
  const found = NAME.exec(name);
  if (!found) return null;
  return { key: found[1], at: Number(found[2]), line: found[3], seq: Number(found[4]), hidden: found[5] !== undefined };
}

// draftsOf(names, key, hidden) → the writes of draft `key` among file names, as idOf gives
// them with their `name`, newest first: the later write time, then on a tie the higher number.
// Shown ones, or with `hidden` the hidden ones only.
export function draftsOf(names, key, hidden = false) {
  const found = [];
  for (const name of names) {
    const id = idOf(name);
    if (id && id.key === key && id.hidden === hidden) found.push({ ...id, name });
  }
  return found.sort(newestFirst);
}

const newestFirst = (x, y) => y.at - x.at || y.seq - x.seq;

// ownDraftsOf(names, key) → the writes of draft `key` among file names, shown and hidden
// together, newest first as draftsOf orders them: what a pane reads as its own draft. A hidden
// one was only thrown away as another pane's orphan, so it is no less this pane's.
export function ownDraftsOf(names, key) {
  return [...draftsOf(names, key), ...draftsOf(names, key, true)].sort(newestFirst);
}

// draftKeys(names) → the file keys that have a draft among file names, shown or hidden.
export function draftKeys(names) {
  const keys = new Set();
  for (const name of names) {
    const id = idOf(name);
    if (id) keys.add(id.key);
  }
  return [...keys];
}

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

// newLine(born, random) → a line id of [0-9a-z]: the time `born` (ms) in 9 base-36 digits, then 8
// random characters. random: Math.random's shape.
export function newLine(born, random = Math.random) {
  if (!Number.isFinite(born)) throw new TypeError(`newLine: born must be a time in ms, got ${born}`);
  let id = Math.max(0, Math.floor(born)).toString(36).padStart(9, "0");
  for (let i = 0; i < 8; i++) id += DIGITS[Math.floor(random() * 36) % 36];
  return id;
}

// The line ids one load of the mod makes (newLine). Each is made at a time past the one before,
// a clock that stands still or goes back included, so two lines of this load never share an id;
// a line of another load differs by its time or, if the clock gave the same, by its random part.
//   now: the clock (ms), Date.now's shape; random: Math.random's shape
export class LineIds {
  constructor(now = Date.now, random = Math.random) {
    this.now = now;
    this.random = random;
    this.born = -1;
  }

  next() {
    this.born = Math.max(Math.floor(this.now()), this.born + 1);
    return newLine(this.born, this.random);
  }
}

// knows(known, id) → whether a pane may delete the draft file `id` (idOf's shape): `known`
// ({ <line>: <seq> }) holds its line with that number or a higher one. A line's later write
// stands for its earlier ones, so knowing one write of a line is knowing those before it.
export function knows(known, id) {
  const top = known?.[id.line];
  return Number.isInteger(top) && id.seq <= top;
}

// knowing(known, id) → `known` with the write `id` known too.
export function knowing(known, id) {
  const top = known?.[id.line];
  return { ...known, [id.line]: Number.isInteger(top) && top > id.seq ? top : id.seq };
}

// knownNames(names, key, known, keep) → the file names of draft `key` among `names`, shown or
// hidden, that `known` knows (knows), leaving out the name `keep`.
export function knownNames(names, key, known, keep = null) {
  return [...draftsOf(names, key), ...draftsOf(names, key, true)]
    .filter((x) => x.name !== keep && knows(known, x)).map((x) => x.name);
}

// diskMarkOf(text) → { diskHash, diskSize }: what a draft remembers of the disk text its edits
// started from (`size` in UTF-16 code units). Reading the disk's text again and getting the same
// mark means the edits still apply to it; another mark means the disk changed meanwhile.
export function diskMarkOf(text) {
  return { diskHash: textHash(text), diskSize: text.length };
}

// utf8Bytes(text) → the bytes of `text` in UTF-8, as writeTextFile writes it. Written out because
// the mod's runtime is not known to have TextEncoder. A lone surrogate counts as the three bytes
// of the U+FFFD it becomes.
export function utf8Bytes(text) {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c < 0xdc00 && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

// draftText({ editor, space, file, mark, text, at }) → what a draft file holds, or null when
// `text` is longer than DRAFT_CHARS, the file would be larger than DRAFT_BYTES, or a field
// can't be kept. `mark`: diskMarkOf of the disk
// text the edits started from. `at`: the time of the last input, in ms.
export function draftText({ editor, space, file, mark, text, at }) {
  const where = space ?? null;
  if (!isName(editor) || !isSpace(where) || !isName(file)) return null;
  if (typeof text !== "string" || text.length > DRAFT_CHARS || !Number.isFinite(at)) return null;
  if (typeof mark?.diskHash !== "string" || !Number.isInteger(mark?.diskSize) || mark.diskSize < 0) return null;
  const record = { v: VERSION, editor, space: where, file, diskHash: mark.diskHash, diskSize: mark.diskSize, text, at };
  const body = `${JSON.stringify(record)}\n`;
  return utf8Bytes(body) > DRAFT_BYTES ? null : body;
}

// draftOf(json, want) → the draft in a file's text: { v, editor, space, file, diskHash,
// diskSize, text, at }, or null when the text is not a draft of this shape and version. With
// `want` ({ editor?, space?, file? }) it is also null for a draft of another pane, space or
// file than the ones given.
export function draftOf(json, want = {}) {
  let d;
  try { d = JSON.parse(json); } catch { return null; }
  if (!d || typeof d !== "object" || d.v !== VERSION) return null;
  if (!isName(d.editor) || !isSpace(d.space) || !isName(d.file)) return null;
  if (typeof d.text !== "string" || d.text.length > DRAFT_CHARS || !Number.isFinite(d.at)) return null;
  if (typeof d.diskHash !== "string" || !Number.isInteger(d.diskSize) || d.diskSize < 0) return null;
  if ("editor" in want && d.editor !== want.editor) return null;
  if ("space" in want && d.space !== (want.space ?? null)) return null;
  if ("file" in want && d.file !== want.file) return null;
  return { v: d.v, editor: d.editor, space: d.space, file: d.file, diskHash: d.diskHash, diskSize: d.diskSize, text: d.text, at: d.at };
}

// nextWriteAt(first, last) → when (ms) the next draft write is due: QUIET_MS after the last
// input, but no later than MOST_MS after the first input not yet written. Null when nothing
// is waiting to be written (`first` null).
export function nextWriteAt(first, last) {
  if (first === null || first === undefined) return null;
  if (!Number.isFinite(first) || !Number.isFinite(last)) return null;
  return Math.min(last + QUIET_MS, first + MOST_MS);
}

// A shell function for the scripts that read or change a folder: `gone <path>` succeeds only
// when the path is surely not there, its nearest folder that is being one the shell can enter.
// A path under a folder that can't be entered is not gone: it may hold drafts.
export const GONE = `
gone() {
  [ -e "$1" ] && return 1
  p=$(dirname -- "$1")
  while [ ! -e "$p" ]; do p=$(dirname -- "$p"); done
  (cd -- "$p") 2>/dev/null
}
`;

// The line the listings of the whole drafts folder (LIST_ALL, draft-store.js NESTED) print for an
// editor folder they could not list, or a file they could not look at: what it holds is not
// known, so the listing is not the whole folder (listedWhole).
export const PARTIAL = "partial";

// Run as `sh -c LIST_ALL sh <drafts folder>`. Prints "<seconds last written> <folder>/<name>"
// for each file in the editor folders, and PARTIAL for each folder or file it could not look at;
// nothing when there is no drafts folder, and fails when it can't be entered or listed.
export const LIST_ALL = `${GONE}
gone "$1" && exit 0
cd -- "$1" || exit 1
ls -A . >/dev/null || exit 1
case "$(uname)" in Darwin|*BSD) format="-f %m@%N" ;; *) format="-c %Y@%n" ;; esac
for d in */; do
  [ -d "$d" ] || continue
  [ -r "$d" ] && [ -x "$d" ] && ls -A -- "$d" >/dev/null 2>&1 || { echo ${PARTIAL}; continue; }
  for f in "$d"*; do
    [ -f "$f" ] || continue
    s=$(stat $format "$f") || { echo ${PARTIAL}; continue; }
    printf '%s\\n' "$s" | tr '@' ' '
  done
done
exit 0
`;

// listedWhole(lines) → whether a listing of the whole drafts folder (LIST_ALL, NESTED) looked at
// every editor folder and file in it: none printed PARTIAL.
export function listedWhole(lines) {
  return !lines.includes(PARTIAL);
}

// staleDrafts(listing, now) → the paths (`<folder>/<name>`, from the drafts folder) in
// LIST_ALL's output last written more than KEEP_DAYS before `now` (seconds), hidden ones
// included, and plain numbered ones (`<file key>.<n>.json`), which nothing reads. Only paths shaped like a draft's are returned, so the cleanup can never be
// pointed at anything else.
const STALE = new RegExp(`^(\\d+) ([0-9a-f]{16}/[0-9a-f]{16}\\.(?:[1-9]\\d{0,15}|\\d{1,16}-${LINE}-[1-9]\\d{0,9})(?:\\.hidden)?\\.json)$`);

export function staleDrafts(listing, now) {
  const limit = now - KEEP_DAYS * 24 * 60 * 60;
  const stale = [];
  for (const line of String(listing ?? "").split("\n")) {
    const found = STALE.exec(line);
    if (found && Number(found[1]) < limit) stale.push(found[2]);
  }
  return stale;
}

// revivedEdit(draft, text) → what a tab does with its draft (draftOf's shape) once its file is
// read: `text` is the disk text, null when the file is gone, undefined when it could not be read.
//   { step: "same" }            the disk holds the draft's text already: nothing comes back, and
//                               the draft can go
//   { step: "edit", edit }      the disk still holds the text the draft started from (same mark,
//                               the size compared first so a changed size costs no hash): the
//                               draft's text is the tab's unsaved edits against it
//   { step: "conflict", edit }  the disk changed since, or the file is gone: the edits come back
//                               under the header's conflict (deleted) status, as when the disk
//                               changes under unsaved edits
//   { step: "wait" }            unread: the next read decides
// `edit` is an entry of edit-state.js ({ disk, text, bar? }). A draft keeps only the mark of the
// text it started from, so a conflict's entry stands against the draft's own text: a disk that
// comes to hold that text ends the conflict, as edit-state.js diskRead does for any entry.
export function revivedEdit(draft, text) {
  if (text === undefined) return { step: "wait" };
  if (text === draft.text) return { step: "same" };
  if (typeof text === "string" && text.length === draft.diskSize && textHash(text) === draft.diskHash) {
    return { step: "edit", edit: { disk: text, text: draft.text } };
  }
  const bar = text === null ? { kind: "failed", reason: "deleted" } : { kind: "conflict", disk: text };
  return { step: "conflict", edit: { disk: draft.text, text: draft.text, bar } };
}

// draftTime(at) → when a draft was last typed in (`at`, ms), as the orphan band says it:
// "YYYY-MM-DD HH:MM" in this computer's time zone.
export function draftTime(at) {
  const d = new Date(at);
  const two = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

// pickOrphans(drafts, { editor, live }) → the drafts (draftOf's shape) a pane that opens a file
// may offer to bring back: those of other panes, leaving out the panes in `live` (editor keys
// of panes known to be open, whose drafts are still theirs). One per pane, its newest, and the
// newest pane's first.
export function pickOrphans(drafts, { editor, live = [] }) {
  const newest = new Map();
  for (const d of drafts) {
    if (!d || d.editor === editor || live.includes(d.editor)) continue;
    const held = newest.get(d.editor);
    if (!held || d.at > held.at) newest.set(d.editor, d);
  }
  return [...newest.values()].sort((x, y) => y.at - x.at);
}

// draftStep(got, text) → what a tab does with readDraft's answer `got` once its file is read
// (`text` as revivedEdit takes it):
//   { step: "retry" }  the draft could not be read, or the file itself could not (`text`
//                      undefined, a machine out of reach among the causes; `got` is then
//                      whatever stood for the look): not the same as no draft. The tab looks
//                      again at every read until it has, and deletes none of the drafts it has
//                      not read (knows)
//   { step: "none" }   the pane has no draft of the file
//   else revivedEdit's step
export function draftStep(got, text) {
  if (text === undefined || !got || got.failure) return { step: "retry" };
  if (!got.draft) return { step: "none" };
  return revivedEdit(got.draft, text);
}

// mayHoldDraft(start, key) → whether the pane's draft of the file key `key` may be on disk, by
// what the pane's folder held when it started (draft-store.js listDraftKeys): `start` null
// while that listing has not answered, { failure } when it failed, else { keys }. Not known
// means it may.
export function mayHoldDraft(start, key) {
  if (!start || !Array.isArray(start.keys)) return true;
  return start.keys.includes(key);
}

// orphanCheck(orphan, { live, now }) → whether an offered draft (orphanDrafts' shape, with its
// `id`) may be brought back at the press of Restore:
//   "restore"  its pane is not open, and the offered file still holds the draft offered
//   "live"     its pane is among the open ones (live: their keys) by now: the draft is that
//              pane's again
//   "gone"     the offered file no longer holds that draft: its pane dropped it or another
//              pane took it since the offer
//   "failed"   the file could not be read again
// now: draft-store.js readOffered's answer for the offered file.
export function orphanCheck(orphan, { live = [], now }) {
  if (live.includes(orphan.editor)) return "live";
  if (!now || now.failure) return "failed";
  const d = now.draft;
  if (!d || d.editor !== orphan.editor || d.text !== orphan.text || d.at !== orphan.at) return "gone";
  return "restore";
}

// The words of the header's status about a tab's draft (messages-editor.js), by notice:
//   unkept     the unsaved text could not be kept as a draft (too large, the disk refused)
//   live       Restore found the draft's pane open
//   gone       Restore found the offered draft changed or taken since the offer
//   failed     Restore could not read the offered draft again
const NOTICES = {
  unkept: "editor.draft.unkept",
  live: "editor.orphan.live",
  gone: "editor.orphan.gone",
  failed: "editor.orphan.failed",
};

// draftStatus(status, notice, tr) → the header's status (edit-state.js statusOf's shape, or
// null) with the tab's draft notice in it. Over the edits' own "edited" the notice is the message;
// a conflict or failed save keeps its message, and the notice joins its tip. Without edits the
// notice stands alone, with no button. An unknown notice changes nothing.
export function draftStatus(status, notice, tr) {
  const key = notice ? NOTICES[notice] : null;
  if (!key) return status;
  const message = tr(key);
  if (!status) return { kind: "notice", message, tip: message, buttons: [] };
  if (status.kind === "edited") return { ...status, kind: "notice", message, tip: message };
  return { ...status, tip: `${status.tip}\n${message}` };
}

// One editor pane at a time cleans the drafts past keeping (draft-store.js sweepDrafts), once
// per load of the mod. A pane takes the turn (claim) when no other holds it and the cleanup has
// not ended; it gives it back when it closes before its cleanup ends or when the cleanup fails
// (release), so the next pane to start takes it over; a cleanup that ends (done) ends the turns.
//   claim(owner) → true when `owner` is to schedule the cleanup now
//   take(owner, arm) → claim, then arm() to schedule it; an arm() that throws (a timer the host
//     refused) gives the turn back, and take says false instead of throwing
//   settle(owner, outcome): sweepDrafts' outcome; one that failed, or saw only part of the
//     drafts folder (partial), gives the turn back, any other ends the turns
//   release(owner), done(owner): from the owner only; others' calls change nothing
export class SweepTurn {
  constructor() {
    this.owner = null;
    this.ended = false;
  }

  claim(owner) {
    if (this.ended || this.owner !== null) return false;
    this.owner = owner;
    return true;
  }

  take(owner, arm) {
    if (!this.claim(owner)) return false;
    try {
      arm();
      return true;
    } catch {
      this.release(owner);
      return false;
    }
  }

  settle(owner, outcome) {
    if (!outcome || outcome.failure || outcome.partial) this.release(owner);
    else this.done(owner);
  }

  release(owner) {
    if (this.owner === owner) this.owner = null;
  }

  done(owner) {
    if (this.owner !== owner) return;
    this.owner = null;
    this.ended = true;
  }
}
