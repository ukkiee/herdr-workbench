// The name dialog's decisions (dialogs/view-file-name.js): what it opens with, what it asks
// file-ops.js to do, and where a failure is shown. No Herdr imports, so node tests it; the
// dialog passes the runner of the files' machine (file-access.js access.run).
//
//   NAME_USES                       the four uses: "newFile", "newFolder", "rename", "duplicate"
//   nameJob(props) → job | null     props checked: { use, path, on, folder }; null when not one
//                                   of NAME_USES, a path that is not absolute, or "/" to rename
//                                   or duplicate
//   titleKey(use) → the title's i18n key
//   fieldOf(job, name) → { value, range }: the name field's text and the part of it selected
//   startField(job) → fieldOf the name the dialog opens with; a duplicate's comes from
//                     proposeField, so it opens empty
//   proposeField(run, job) → Promise of { field, failure? }: a duplicate's proposed name
//                     (file-ops.js copyName); on a failure the entry's own name and the failure
//   confirmName(run, job, name, announce)
//     → Promise of { close: true, path } after announce(FILES_CHANGED event) once, or
//       { close: false, field?: failure, line?: failure }: field is shown under the name field,
//       line as the dialog's error line. A failure is { reason, detail?, name? }.
//   failureText(t, failure) → the failure in words (files.fail.*)
//
// job.path is the folder to make the new entry in (newFile, newFolder), or the entry to rename
// or duplicate. job.folder: whether that entry is a folder, which keeps a dot in its name from
// being read as an extension. job.on: the machine, null for this Mac.

import { REASONS, validName, nameParts, createFile, createFolder, rename, duplicate, copyName } from "../../../core/app/file-ops.js";

export const NAME_USES = Object.freeze(["newFile", "newFolder", "rename", "duplicate"]);

// The bus event a finished name dialog sends, for the Files panel to read `folder` again and
// select `path`: { type, on, folder, path }.
export const FILES_CHANGED = "files-changed";

const OPS = { newFile: createFile, newFolder: createFolder, rename, duplicate };
const MAKES = new Set(["newFile", "newFolder"]);

const parentOf = (path) => path.slice(0, path.lastIndexOf("/")) || "/";
const baseOf = (path) => path.slice(path.lastIndexOf("/") + 1);

export function nameJob({ use, path, on = null, folder = false } = {}) {
  if (!NAME_USES.includes(use)) return null;
  if (typeof path !== "string" || !path.startsWith("/") || path.includes("\0")) return null;
  if (on !== null && (typeof on !== "string" || !on)) return null;
  if (typeof folder !== "boolean") return null;
  let end = path.length;
  while (end > 1 && path[end - 1] === "/") end--;
  const at = path.slice(0, end);
  if (!MAKES.has(use) && at === "/") return null;
  return { use, path: at, on, folder: MAKES.has(use) ? false : folder };
}

export const titleKey = (use) => `files.name.${use}`;

// A rename or a duplicate selects the name up to its extension, so typing replaces the name and
// keeps the extension; a new entry's field is empty.
export function fieldOf(job, name) {
  if (MAKES.has(job.use)) return { value: name, range: { start: name.length, end: name.length } };
  const { stem } = nameParts(name, { folder: job.folder });
  return { value: name, range: { start: 0, end: stem.length } };
}

export const startField = (job) => fieldOf(job, job.use === "rename" ? baseOf(job.path) : "");

export async function proposeField(run, job) {
  const r = await copyName(run, job.path);
  if (r.ok) return { field: fieldOf(job, r.name) };
  return { field: fieldOf(job, baseOf(job.path)), failure: { reason: r.reason, detail: r.detail } };
}

// The name is checked before anything runs; "exists" and "invalid" are about the name, so they
// go under the field, every other reason on the error line.
export async function confirmName(run, job, name, announce) {
  if (!validName(name)) return { close: false, field: { reason: "invalid" } };
  const r = await OPS[job.use](run, job.path, name);
  if (r.ok) {
    announce({ type: FILES_CHANGED, on: job.on, folder: parentOf(r.path), path: r.path });
    return { close: true, path: r.path };
  }
  const failure = { reason: r.reason, detail: r.detail, name };
  return r.reason === "exists" || r.reason === "invalid" ? { close: false, field: failure } : { close: false, line: failure };
}

export function failureText(t, failure) {
  const reason = REASONS.includes(failure?.reason) ? failure.reason : "failed";
  const detail = failure?.detail ?? (reason === failure?.reason ? "" : String(failure?.reason ?? ""));
  return t(`files.fail.${reason}`, { name: failure?.name ?? "", detail });
}
