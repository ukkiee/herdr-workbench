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

import { STATUS_ITEMS, itemShown } from "../domain/status-items.js";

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
