// The person's choices of which Status items show, kept app-wide: one key of the mod's settings
// file (app-files.js settings.json, STATUS_KEY), so every layout's Status bar and its popups read
// the same ones, never a layout's options. Pure: the file is read and written by app-files.js;
// tested by status-settings.test.mjs.
//
// A read of the file comes as one of four outcomes, and each leaves the choices differently:
//   missing   no file yet: every item at its default
//   ok        the file's settings object: the choices under STATUS_KEY
//   broken    the file isn't one JSON object, or its STATUS_KEY isn't an object of choices:
//             every item at its default, and the reason in a line of the Settings popup naming
//             the file (and the key); saving is refused until it is fixed or removed
//   error     the file couldn't be read: the choices kept from before stay
// The account folders the person added and removed (agent-accounts.js) live under their own key
// of the same file and go by the same four outcomes (takeFolders): a broken file leaves only the
// folders found, and the items' note says so.

import { STATUS_ITEMS, itemShown } from "../domain/status-items.js";
import { isFolderPath } from "./agent-accounts.js";

// The key of the settings file the choices are saved under.
export const STATUS_KEY = "statusItems";

const IDS = new Set(STATUS_ITEMS.map((item) => item.id));
const READS = new Set(["missing", "ok", "broken", "error"]);

// No file, or nothing chosen yet: every item at its default.
export const NO_CHOICES = Object.freeze({ choices: null, reason: null });

// choicesOf(value) → { [id]: boolean } for the table's ids given a true or false, or null when
// value isn't a plain object (nothing chosen, or a hand edit gone wrong).
export function choicesOf(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out = {};
  for (const [id, on] of Object.entries(value)) if (IDS.has(id) && typeof on === "boolean") out[id] = on;
  return out;
}

// takeSettings(read, before) → { choices, reason }: what the Status bar goes by after a read
// of the settings file. read: { state, file, value?, err? } (app-files.js readAppSettings).
// before: the { choices, reason } it went by, or null. reason: a message ({ key, args }) for
// the Settings popup, or null. A state outside the four throws, before anything is taken.
export function takeSettings(read, before) {
  if (!READS.has(read?.state)) throw new TypeError(`unknown settings read: ${read?.state}`);
  if (read.state === "error") return before ?? NO_CHOICES;
  if (read.state === "missing") return NO_CHOICES;
  if (read.state === "broken") return { choices: null, reason: { key: "status.settings.broken", args: { file: read.file } } };
  const saved = read.value?.[STATUS_KEY];
  if (saved === undefined) return NO_CHOICES;
  const choices = choicesOf(saved);
  return choices ? { choices, reason: null } : { choices: null, reason: { key: "status.settings.keyBroken", args: { file: read.file, key: STATUS_KEY } } };
}

// savedWith(saved, presses) → the choices to write: those the file holds under STATUS_KEY
// (saved, undefined when it holds none) with the presses ({ [id]: boolean }) over them. Null
// when saved is there but isn't an object of choices: the file is left as it is.
export function savedWith(saved, presses) {
  const before = saved === undefined ? {} : choicesOf(saved);
  return before ? { ...before, ...choicesOf(presses) } : null;
}

// withPending(choices, presses) → what the Status bar shows: the choices with the presses not
// saved yet over them; choices itself when there are none.
export function withPending(choices, presses) {
  return Object.keys(presses ?? {}).length ? { ...choicesOf(choices), ...choicesOf(presses) } : choices;
}

// unsent(presses, sent) → the presses a save of sent leaves to save: each item pressed again
// since to another choice than the one sent.
export function unsent(presses, sent) {
  return Object.fromEntries(Object.entries(presses).filter(([id, on]) => sent[id] !== on));
}

// The key of the settings file the account folders added and removed are saved under:
// { add: [path], remove: [path] }, what agent-accounts.js readAccounts takes.
export const FOLDERS_KEY = "accountFolders";

// No file, or nothing chosen yet: only the folders found under the home.
export const NO_FOLDERS = Object.freeze({ folders: null, reason: null });

// foldersOf(value) → { folders: { add, remove }, dropped }: the folder paths under add and remove
// (isFolderPath), each once, and how many values weren't one (a list that isn't one counts as
// one); null when value isn't a plain object.
export function foldersOf(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  let dropped = 0;
  const paths = (list) => {
    if (list === undefined) return [];
    if (!Array.isArray(list)) { dropped++; return []; }
    const out = [];
    for (const path of list) {
      if (!isFolderPath(path)) dropped++;
      else if (!out.includes(path)) out.push(path);
    }
    return out;
  };
  return { folders: { add: paths(value.add), remove: paths(value.remove) }, dropped };
}

// takeFolders(read, before) → { folders, reason }: the account folders the Active session goes
// by after a read of the settings file (read and before as takeSettings'). folders: { add, remove }
// or null; reason: a message for the Settings popup when values were left out, or null.
export function takeFolders(read, before) {
  if (!READS.has(read?.state)) throw new TypeError(`unknown settings read: ${read?.state}`);
  if (read.state === "error") return before ?? NO_FOLDERS;
  if (read.state !== "ok") return NO_FOLDERS;
  const saved = read.value?.[FOLDERS_KEY];
  if (saved === undefined) return NO_FOLDERS;
  const taken = foldersOf(saved);
  if (!taken) return { folders: null, reason: { key: "status.folders.notObject", args: { file: read.file } } };
  return { folders: taken.folders, reason: taken.dropped ? { key: "status.folders.dropped", args: { file: read.file, count: taken.dropped } } : null };
}

// The folders after one change, from folders as saved ({ add, remove } or null); undefined once
// nothing is added or removed, so the key leaves the file.
//   withoutFolder(folders, row)  the listed folder row ({ path, real }) removed
//   withFolder(folders, row)     row back: no longer removed by its path, its real path or a
//                                path of row.removedBy (agent-accounts.js folderRows)
//   addedFolder(folders, path)   path added (not removed); a path that isn't one throws
//   forgotFolder(folders, path)  path neither added nor removed
export function withoutFolder(folders, row) {
  const { add, remove } = listsOf(folders);
  return tidy(add, remove.includes(row.path) ? remove : [...remove, row.path]);
}
export function withFolder(folders, row) {
  const { add, remove } = listsOf(folders);
  const by = new Set([row.path, row.real, ...(row.removedBy ?? [])]);
  return tidy(add, remove.filter((path) => !by.has(path)));
}
export function addedFolder(folders, path) {
  if (!isFolderPath(path)) throw new TypeError(`not a folder path: ${path}`);
  const { add, remove } = listsOf(folders);
  return tidy(add.includes(path) ? add : [...add, path], remove.filter((one) => one !== path));
}
export function forgotFolder(folders, path) {
  const { add, remove } = listsOf(folders);
  return tidy(add.filter((one) => one !== path), remove.filter((one) => one !== path));
}

const listsOf = (folders) => foldersOf(folders)?.folders ?? { add: [], remove: [] };
const tidy = (add, remove) => (add.length || remove.length ? { add, remove } : undefined);

// shownOf(choices, ids) → { [id]: boolean } for those of ids the table has: whether each shows
// by the choices, an item with none at its default (status-items.js itemShown).
export function shownOf(choices, ids) {
  return Object.fromEntries(STATUS_ITEMS.filter((item) => ids.includes(item.id)).map((item) => [item.id, itemShown(item, choices)]));
}

// choose(choices, id, on) → the choices with the item `id` shown (on) or not; the others as
// they were. An id the table doesn't have throws.
export function choose(choices, id, on) {
  if (!IDS.has(id)) throw new TypeError(`no Status item ${id}`);
  if (typeof on !== "boolean") throw new TypeError(`a Status item is shown or not, got ${on}`);
  return { ...choicesOf(choices), [id]: on };
}
