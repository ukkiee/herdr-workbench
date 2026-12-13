// One viewer's unsaved edits, by file. No Herdr imports, so it runs under `node --test`.
// Every function returns new edits and leaves the ones it was given alone.
//
// Only a file with unsaved edits has an entry: { disk, text }, where `disk` is the file's
// text as last read before the edit (the `expected` of its save) and `text` the edited text.
// While a save of the file is under way the entry also carries `writing`, the text that save
// writes (startSave), until the save ends (saved, unwritten, overtaken).
// A file without an entry shows what is on disk. An entry may also carry `bar`, what is wrong
// with the edits, which the header's status shows in place of 편집됨 (statusOf):
// { kind: "conflict", disk } when the disk now holds `disk` instead, or
// { kind: "failed", reason, detail?, machine? } when a save failed or the file was deleted
// (`machine`: the machine a remote save could not reach). The name
// `bar` stays because entries travel to new viewer tabs in the handoff file (takeEdit).
import { wordsOf } from "../i18n/i18n.js";

export function noEdits() {
  return {};
}

export function unsaved(edits, file) {
  return Boolean(file && edits[file]);
}

// The text to show and edit for `file`, whose last read gave `disk`.
export function shownText(edits, file, disk) {
  return edits[file]?.text ?? disk;
}

// The editor of `file` now holds `text`; `disk` is the file's text as last read.
export function typed(edits, file, disk, text) {
  if (!file) return edits;
  const entry = edits[file];
  const base = entry?.disk ?? disk;
  // During a save the disk is about to hold `writing`, so typing back to the text read before
  // is still an edit: saved() keeps it against the saved text.
  if (text === base && !holds(entry) && entry?.writing === undefined) return without(edits, file);
  return { ...edits, [file]: { ...entry, disk: base, text } };
}

// What saving `file` writes, as the arguments of writeTextFile: { path, text, expected }.
// Null when there is nothing to save, so cmd+S on an unedited file does nothing.
export function saveOf(edits, file) {
  const entry = file ? edits[file] : null;
  if (!entry) return null;
  return { path: file, text: entry.text, expected: entry.disk };
}

// A save of `file` wrote `text`, which is now the file's disk text. Typing that landed while
// the save was under way stays unsaved, against the saved text.
export function saved(edits, file, text) {
  const entry = edits[file];
  if (!entry) return edits;
  if (entry.text === text) return without(edits, file);
  return { ...edits, [file]: { disk: text, text: entry.text } };
}

// A save of `file` ended without writing (refused or failed): the disk still holds what it held,
// so an edit typed back to the text read before is no edit any more. writeFailed calls it. A save
// stopped because the disk had changed goes to overtaken instead.
export function unwritten(edits, file) {
  const entry = file ? edits[file] : null;
  if (entry?.writing === undefined) return edits;
  if (entry.text === entry.disk && !holds(entry)) return without(edits, file);
  const { disk, text, bar } = entry;
  return { ...edits, [file]: bar ? { disk, text, bar } : { disk, text } };
}

// A save of `file` was not written because the disk no longer held the text it expected, and the
// disk holds `disk` (diskRead's `text`). The save under way ends, and the edits stand against that
// disk as diskRead says. An edit typed back to the text read before stays an edit: that text is
// not on disk any more, or not known to be.
export function overtaken(edits, file, disk) {
  const entry = file ? edits[file] : null;
  if (entry?.writing === undefined) return diskRead(edits, file, disk).edits;
  const rest = entry.bar ? { disk: entry.disk, text: entry.text, bar: entry.bar } : { disk: entry.disk, text: entry.text };
  return diskRead({ ...edits, [file]: rest }, file, disk).edits;
}

// A read of `file` found `text` on disk: a string, null when the file is gone, or undefined
// when it could not be read. Returns { edits, step }. "show": put the read on screen.
// "keep": the file has edits, which stay on screen as they are; a disk that no longer
// holds the text the edit started from sets the header's status instead of replacing them.
export function diskRead(edits, file, text) {
  const entry = file ? edits[file] : null;
  if (!entry) return { edits, step: "show" };
  if (text === undefined) return { edits, step: "keep" };
  // The disk caught up with the edit, as when the viewer's own save is read back. During a save
  // of another text (typed back meanwhile) the disk is about to change again: the edit stays
  // until that save ends.
  if (text === entry.text) {
    if (entry.writing !== undefined && entry.writing !== text) return { edits, step: "keep" };
    return { edits: without(edits, file), step: "show" };
  }
  // The disk is back to the text the edit started from: a `bar` about the disk (changed or
  // deleted) goes, and so does a save that could not reach the machine, which this read just
  // reached. Any other failed save's `bar` stays, since nothing has been saved since.
  if (text === entry.disk) {
    const goes = holds(entry) || entry.bar?.reason === "unreachable";
    return { edits: goes ? withBar(edits, file, null) : edits, step: "keep" };
  }
  const bar = text === null ? { kind: "failed", reason: "deleted" } : { kind: "conflict", disk: text };
  return { edits: withBar(edits, file, bar), step: "keep" };
}

// The conflict's "read again", which discards the edits: the file shows what is on disk.
export function discarded(edits, file) {
  return without(edits, file);
}

// The conflict's "overwrite": the edit now stands against the disk text the conflict found,
// so the save that follows (saveOf) expects that text and replaces it. Without a conflict
// the edits are left as they are.
export function overwritten(edits, file) {
  const entry = file ? edits[file] : null;
  if (entry?.bar?.kind !== "conflict") return edits;
  if (entry.text === entry.bar.disk) return without(edits, file);
  return { ...edits, [file]: { disk: entry.bar.disk, text: entry.text } };
}

// writeTextFile's own limit (Herdr's mod_files.rs), counted in UTF-8 bytes.
export const SAVE_LIMIT = 1024 * 1024;

// Saving `file`, as { edits, write }: `write` is what to pass to writeTextFile (saveOf), or
// null when nothing is written. Text over SAVE_LIMIT is stopped here and the header's status
// says so.
export function startSave(edits, file) {
  const write = saveOf(edits, file);
  if (!write) return { edits, write: null };
  if (utf8Bytes(write.text) > SAVE_LIMIT) return { edits: withBar(edits, file, { kind: "failed", reason: "large" }), write: null };
  return { edits: { ...edits, [file]: { ...edits[file], writing: write.text } }, write };
}

// A save of `file` to the machine `machine` (null: this Mac) failed: `failure` is
// { reason, detail? }, from remote-results.js saveFailureOf on another machine or
// write-refusal.js refusalFailureOf on this Mac. The edits stay, and the header's status says
// why, the machine being out of reach among the reasons, and "unchecked" when the look before
// the write could not tell whether the file may be written. A file that changed or went away
// is not a failure: its read goes to diskRead.
export function writeFailed(edits, file, failure, machine) {
  if (!file || !edits[file]) return edits;
  // The save under way, if it was this one, ended without writing.
  edits = unwritten(edits, file);
  if (!edits[file]) return edits;
  const reason = failure?.reason;
  if (reason === "unreachable") return withBar(edits, file, { kind: "failed", reason, machine });
  if (reason === "permission" || reason === "large" || reason === "unchecked") return withBar(edits, file, { kind: "failed", reason });
  return withBar(edits, file, { kind: "failed", reason: "other", detail: failure?.detail });
}

// Handing `file`'s edits to a new viewer tab, as { edits, edit }: `edit` is the file's entry,
// bar included, or null when it has none; `edits` no longer holds it, so this viewer shows
// the disk text.
export function takeEdit(edits, file) {
  const entry = file ? edits[file] : null;
  if (!entry) return { edits, edit: null };
  return { edits: without(edits, file), edit: { ...entry } };
}

// The viewer tab receiving an entry that takeEdit gave, through the handoff file. Anything
// that is not an entry puts nothing in.
export function putEdit(edits, file, edit) {
  if (!file || typeof edit?.disk !== "string" || typeof edit?.text !== "string") return edits;
  const { disk, text, bar } = edit;
  return { ...edits, [file]: bar && typeof bar === "object" ? { disk, text, bar } : { disk, text } };
}

// Message keys (messages-header.js) by what went wrong.
const MESSAGES = {
  conflict: "header.conflict",
  deleted: "header.deleted",
  permission: "header.permission",
  unchecked: "header.unchecked",
  large: "header.large",
  other: "header.failed",
};

// What is wrong with `file`'s edits, as { kind, message, detail? }, or null when nothing is.
// "conflict": the disk changed; "failed": a save failed or the file is gone, with Herdr's
// own wording as `detail` when the reason is none of the known ones. The message is in tr's
// language (i18n.js); `detail` stays as Herdr wrote it.
export function barOf(edits, file, tr) {
  const bar = file ? edits[file]?.bar : null;
  if (!bar) return null;
  const words = wordsOf(tr);
  if (bar.kind === "conflict") return { kind: bar.kind, message: words(MESSAGES.conflict) };
  if (bar.reason === "unreachable") return { kind: bar.kind, message: words("header.unreachable", { machine: bar.machine }) };
  if (typeof MESSAGES[bar.reason] === "string" && bar.reason !== "other") return { kind: bar.kind, message: words(MESSAGES[bar.reason]) };
  return { kind: bar.kind, message: words(MESSAGES.other), detail: bar.detail };
}

// What the header shows for `file` beside its name, as { kind, message, tip, buttons }, or
// null when the file has no edits. `tip` is what hovering the message shows: the whole
// message, which a narrow header may cut, or Herdr's wording for an unknown failure.
// `buttons`: ["save"], or ["discard", "overwrite"] for a conflict, where saving would only
// be refused again. Words in tr's language (i18n.js).
// `away`: the name of the file's machine while it cannot be reached, else null. The edits
// stay, and the status says so over anything else, with the save button, until the machine
// is back.
export function statusOf(edits, file, tr, away = null) {
  if (!unsaved(edits, file)) return null;
  if (away) {
    const message = wordsOf(tr)("header.unreachable", { machine: away });
    return { kind: "failed", message, tip: message, buttons: ["save"] };
  }
  const problem = barOf(edits, file, tr);
  if (!problem) {
    const edited = wordsOf(tr)("header.edited");
    return { kind: "edited", message: edited, tip: edited, buttons: ["save"] };
  }
  const buttons = problem.kind === "conflict" ? ["discard", "overwrite"] : ["save"];
  return { kind: problem.kind, message: problem.message, tip: problem.detail || problem.message, buttons };
}

// A checkbox in the rendering of `file` was clicked: `text` is the shown text with that box
// turned over (checkbox.js), `disk` the file's text as last read. Returns { edits, write } as
// startSave does. A file with edits takes the click as one more edit and stays unsaved
// (write is null). A file without edits is saved at once against `disk`; it gets an entry
// first, so a refused save shows in the header's status over the click like over any edit.
export function checkboxToggled(edits, file, disk, text) {
  if (!file) return { edits, write: null };
  const next = typed(edits, file, disk, text);
  if (unsaved(edits, file)) return { edits: next, write: null };
  return startSave(next, file);
}

// Written out because the mod's runtime is not known to have TextEncoder. A lone surrogate
// counts as the three bytes of the U+FFFD it becomes.
function utf8Bytes(text) {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0);
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

// A `bar` that stays while typing, even typing back to the text read before: the disk no longer
// holds that text, so the edit is still not on disk.
function holds(entry) {
  return entry?.bar?.kind === "conflict" || entry?.bar?.reason === "deleted";
}

function withBar(edits, file, bar) {
  const { disk, text, writing } = edits[file];
  const entry = writing === undefined ? { disk, text } : { disk, text, writing };
  return { ...edits, [file]: bar ? { ...entry, bar } : entry };
}

function without(edits, file) {
  if (!edits[file]) return edits;
  const rest = { ...edits };
  delete rest[file];
  return rest;
}
