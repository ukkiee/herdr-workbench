// The files git-tools keeps for the whole app, in its folder of the app's home (APP_FOLDER,
// mod-name.js: `git-tools` unless the mod is installed under another name; never the mod
// folder: a file saved there reloads every copy):
//   console.jsonl   the Git console's records (git-console.js), at most 512 KiB
//   settings.json   app-wide settings, one JSON object: other screens read and save
//                   their keys with appSetting / saveAppSetting
//   read-marks.json which of the uncommitted files a person has read (read-marks.js), for every
//                   repository of every machine, at most MARKS_BYTES
//   usage-index.json the agents' token sums by session and day, written only by the usage
//                   index's node helper (usage-index.js), never by the mod
// Several copies may write at once, so every write goes through git-console.js
// updateText: writeTextFile only replaces what the copy read, and a refused write reads
// again, merges and writes again (three tries). A value kept per repository belongs in
// that repository's local git config (`gittools.*`), not here. The Read marks are the exception:
// there is one for each file, a write under .git wakes every folder watch of the repository, and
// on another machine each write would be an ssh call.

import { appHome, readTextFile, writeTextFile } from "herdr";
import * as fs from "fs/promises";
import { consoleEntry, readEntries, appendEntries, updateText } from "./git-console.js";
import { APP_FOLDER } from "../../core/ports/mod-name.js";
import { INDEX_FILE } from "../../core/app/usage-index.js";
import { marksIn, changeMarks } from "../../core/domain/read-marks.js";

const DIR = APP_FOLDER;
const CONSOLE = "console.jsonl";
const SETTINGS = "settings.json";
const READ_MARKS = "read-marks.json";

const folder = () => `${appHome()}/${DIR}`;
const pathOf = (name) => `${folder()}/${name}`;

// usageIndexFile() → the usage index's path, which the index helper writes.
export const usageIndexFile = () => pathOf(INDEX_FILE);

// Whether writeTextFile makes a missing folder is not documented, so the folder is made
// first. Fine when it is there already.
async function ensureFolder() {
  try { await fs.mkdir(folder(), { recursive: true }); } catch { /* the write below says what went wrong */ }
}

const fileIo = (name) => ({
  read: () => readTextFile(pathOf(name)),
  write: async (text, expected) => { await ensureFolder(); await writeTextFile(pathOf(name), text, expected); },
});

// ---- the Git console

// The bus event that tells console tabs to read the log again. Small on purpose: the
// records stay in the file, never in the shared value (every write there redraws the window).
export const CONSOLE_EVENT = "console";

// recordGit(call, broadcast): git.js's recorder (main.js installs it with recordWith, handing
// in ui.js's broadcast): adds the call's record to the log and tells the console tabs through
// `broadcast`. A failure is left to git.js, which ignores it.
export async function recordGit(call, broadcast) {
  const entry = consoleEntry(call);
  const r = await updateText(fileIo(CONSOLE), (text) => appendEntries(text, [entry]));
  if (!r.ok) throw new Error(r.err);
  broadcast({ type: CONSOLE_EVENT });
}

// readConsole() → { ok: true, entries } | { ok: false, err }: the records, oldest first.
export async function readConsole() {
  try { return { ok: true, entries: readEntries(await readTextFile(pathOf(CONSOLE))) }; }
  catch (error) { return { ok: false, err: String(error?.message ?? error) }; }
}

// ---- app-wide settings

// The settings a file's text holds: {} for no file (null) or an empty one, null for a text
// that isn't one JSON object (a hand edit gone wrong). Saving over such a text would drop
// every key in it, so saveAppSetting leaves it alone.
const parseSettings = (text) => {
  if (text == null || text.trim() === "") return {};
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch { return null; }
};

// readAppSettings() → { state, file, value?, err? }: the settings file read, telling apart what a
// caller does differently (status-settings.js takeSettings): "missing" (no file yet), "ok" with
// value (the settings object; an empty file is {}), "broken" (not one JSON object) and "error"
// with err (the read failed). file: the file's path.
export async function readAppSettings() {
  const file = pathOf(SETTINGS);
  let text;
  try { text = await readTextFile(file); } catch (error) { return { state: "error", file, err: String(error?.message ?? error) }; }
  if (text == null) return { state: "missing", file };
  const value = parseSettings(text);
  return value === null ? { state: "broken", file } : { state: "ok", file, value };
}

// appSettings() → the settings object ({} when there is none yet or it can't be read).
export async function appSettings() {
  try { return parseSettings(await readTextFile(pathOf(SETTINGS))) ?? {}; } catch { return {}; }
}

// appSetting(key, fallback?) → the value saved under `key`, else `fallback`.
export async function appSetting(key, fallback = undefined) {
  const all = await appSettings();
  return Object.prototype.hasOwnProperty.call(all, key) ? all[key] : fallback;
}

// saveAppSetting(key, value) → { ok, err?, msg? }: saves one key (plain JSON; undefined
// removes it). Another copy's keys saved in the meantime are kept: the change is made again
// on what the file holds when a write is refused. A file that isn't one JSON object is left
// as it is and nothing is saved (msg ui.settingsUnreadable).
export function saveAppSetting(key, value) {
  return changeAppSetting(key, () => value);
}

// What a change given to changeAppSetting returns to leave the file as it is.
export const LEAVE = Symbol("leave the settings file");

// changeAppSetting(key, change) → saveAppSetting's answer, saving change(value) where value is
// what the file holds under `key` as the write is made (undefined when nothing is), so a part
// of the key another copy saved in the meantime is kept too. A change that returns LEAVE
// writes nothing, and the answer is { ok: false, left: true }.
export async function changeAppSetting(key, change) {
  let unreadable = false, left = false;
  const r = await updateText(fileIo(SETTINGS), (text) => {
    const now = parseSettings(text);
    unreadable = now === null;
    left = false;
    if (unreadable) return text;
    const next = { ...now };
    const value = change(now[key]);
    left = value === LEAVE;
    if (left) return text;
    if (value === undefined) delete next[key];
    else next[key] = value;
    const out = `${JSON.stringify(next, null, 2)}\n`;
    return out === text ? text : out;
  });
  if (unreadable) {
    const file = pathOf(SETTINGS);
    return { ok: false, err: `${file} isn't one JSON object, so it was left as it is: fix or remove it to save settings again.`, msg: { key: "ui.settingsUnreadable", args: { file } } };
  }
  if (left) return { ok: false, left: true };
  return r.ok ? { ok: true } : { ok: false, err: r.err };
}

// ---- the Read marks

// readMarks({ root, on }) → { ok: true, marks } | { ok: false }: the repository's marks as a Map
// path → mark (read-marks.js). Not ok for a file that can't be read or isn't a marks file: a
// caller keeps what it shows.
export async function readMarks(repo) {
  try {
    const marks = marksIn(await readTextFile(pathOf(READ_MARKS)), repo, Date.now());
    return marks ? { ok: true, marks } : { ok: false };
  } catch { return { ok: false }; }
}

// saveMarks({ root, on }, changes) → { ok, err?, msg? }: makes the changes (read-marks.js
// changeMarks) on what the file holds as it is written, so what another copy marked meanwhile
// stays. A file that isn't a marks file is left as it is and nothing is saved.
export async function saveMarks(repo, changes) {
  let broken = false;
  const r = await updateText(fileIo(READ_MARKS), (text) => {
    const next = changeMarks(text, repo, changes, Date.now());
    broken = next === null;
    return broken ? text : next;
  });
  if (broken) {
    const file = pathOf(READ_MARKS);
    return { ok: false, err: `${file} isn't a file of read marks, so it was left as it is and nothing was marked: fix or remove it.`, msg: { key: "ui.marksUnreadable", args: { file } } };
  }
  return r.ok ? { ok: true } : { ok: false, err: r.err, msg: { key: "ui.marksNotSaved", args: { reason: r.err } } };
}
