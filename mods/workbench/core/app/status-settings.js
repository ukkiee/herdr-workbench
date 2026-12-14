// The person's choices of which Status items show, kept app-wide: one key of the mod's settings
// file (app-files.js settings.json, STATUS_KEY), so every layout's Status bar and its popups read
// the same ones, never a layout's options. Pure: the file is read and written by app-files.js;
// tested by status-settings.test.mjs.
//
// A read of the file comes as one of four outcomes, and each leaves the choices differently:
//   missing   no file yet: every item at its default
//   ok        the file's settings object: the choices under STATUS_KEY
//   broken    the file isn't one JSON object: every item at its default, and the reason in a
//             line of the Settings popup (saving is refused until the file is fixed or removed)
//   error     the file couldn't be read: the choices kept from before stay

import { STATUS_ITEMS } from "../domain/status-items.js";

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
  const broken = { choices: null, reason: { key: "status.settings.broken", args: { file: read.file } } };
  if (read.state === "broken") return broken;
  const saved = read.value?.[STATUS_KEY];
  if (saved === undefined) return NO_CHOICES;
  const choices = choicesOf(saved);
  return choices ? { choices, reason: null } : broken;
}

// choose(choices, id, on) → the choices with the item `id` shown (on) or not; the others as
// they were. An id the table doesn't have throws.
export function choose(choices, id, on) {
  if (!IDS.has(id)) throw new TypeError(`no Status item ${id}`);
  if (typeof on !== "boolean") throw new TypeError(`a Status item is shown or not, got ${on}`);
  return { ...choicesOf(choices), [id]: on };
}
