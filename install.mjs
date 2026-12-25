// Installs or updates Workbench in the Herdr app's home: the workbench mod, its launcher
// workbench-commit (which cmd-k opens to show the Commit panel), the workbench layout built from
// Herdr's current main layout, and the keys. Run it again after `git pull` and after every Herdr
// update (the layout is a copy: it doesn't follow Herdr's main by itself). Herdr's own main
// layout is never changed; cmd-shift-l moves to the next layout, main among them.
// A first install also carries over what the two mods Workbench replaces left (git-tools and
// Side Viewer, as their installers named them): their layout, link handlers, settings and key.
// Their mod folders stay where they are unless --remove-old is given, and then only those no
// key or personal layout names any more.
//
//   node install.mjs [--remove-old]    into $HERDR_APP_HOME, else ~/.config/herdr-app
//
// Needs Node only: bun and the repository's node_modules are for development.
// On macOS only: the tab bar's Git button (elsewhere the tab bar ends with the window's own
// buttons) and the note on an older Side Viewer's router app, a macOS app.

import { createHash } from "node:crypto";
import { basename, dirname, join } from "node:path";
import { readMain, writeLayout, droppedReport, renameHandlers, replaceFile, writeBeside, besideOf, LAYOUT, HERDR_SINCE } from "./layout.mjs";
import { MAIN, LAUNCHER, MAIN_MARK, LAUNCHER_MARK, hasMark, modsShown } from "./mods/workbench-commit/pick-main.js";
import { appFolder } from "./mods/workbench/core/ports/mod-name.js";

// What the installers of the two mods Workbench replaces made: their mod folders, the layout the
// git-tools installer built, the files the git-tools mod kept in its app-home folder that are
// worth keeping (the person's settings and the Git console's record; the rest there is
// scratch), and the key the Side Viewer installer added. Only that exact binding is replaced:
// one the person changed stays theirs.
export const OLD_GIT = "git-tools";
export const OLD_VIEWER = "side-viewer";
export const OLD_MODS = [OLD_GIT, OLD_VIEWER];
export const OLD_LAYOUT = "git-tools";
export const OLD_APP_FOLDER = OLD_GIT;
export const OLD_APP_FILES = ["settings.json", "console.jsonl"];
export const OLD_KEYS = { global: { "cmd-o": "mod.open:side-viewer" } };
// The layouts Herdr ships, which an install never writes.
export const SHIPPED_LAYOUTS = ["main", "terminals", "win98"];
// The file in the mod's app folder that holds layoutPrint of the workbench layout this install
// last wrote.
export const BUILT_LAYOUT = "built-layout.sha256";

// atLeast(version, needed) → whether `version` ("0.1.18", "0.2.0-beta") is `needed` or newer.
//   Compares the first three numbers; a part that is not a number counts from its leading
//   digits, a missing part as 0. Anything not starting with a number is too old.
export function atLeast(version, needed) {
  if (!/^[0-9]+(\.[0-9]+)*/.test(version)) return false;
  const have = version.split("."), want = needed.split(".");
  for (let i = 0; i < 3; i++) {
    const h = parseInt(have[i], 10) || 0, w = parseInt(want[i], 10) || 0;
    if (h !== w) return h > w;
  }
  return true;
}

// The lines to add by hand, one per key, each with the section it goes in.
function manual(wanted) {
  const lines = [];
  for (const [section, binds] of Object.entries(wanted)) {
    for (const [key, action] of Object.entries(binds)) {
      lines.push(`  in "${section}": ${JSON.stringify(key)}: ${JSON.stringify(action)}`);
    }
  }
  return lines;
}

// mergeKeys(current, wanted, { old }) → { text, lines }
//   current: the text of the person's keys.json, or null when there is none. wanted: the
//   bindings to add (keysFor). old: bindings an older install added ({ section: { key:
//   action } }): one still there exactly as it was gives its key up to the one wanted there.
//   text: what to write (null: leave the file as it is). lines: what to tell the person.
//   A key the person bound to another action stays theirs, wherever it shadows the one wanted:
//   in the same section, in any section for a global or terminal key, and in any but another
//   layout's section for a layout's key (only one layout is shown at a time).
export function mergeKeys(current, wanted, { old = {} } = {}) {
  if (current === null) {
    return { text: null, lines: ["No keys.json yet: once Herdr has written one, add by hand:", ...manual(wanted)] };
  }
  let keys;
  try {
    keys = JSON.parse(current);
  } catch (error) {
    return { text: null, lines: [`keys.json is not valid JSON (${error.message}): left as it is. Add by hand:`, ...manual(wanted)] };
  }
  if (!isObject(keys) || !Object.values(keys).every(isObject)) {
    return { text: null, lines: ["keys.json is not an object of sections: left as it is. Add by hand:", ...manual(wanted)] };
  }
  const lines = [];
  let changed = false;
  for (const [section, binds] of Object.entries(wanted)) {
    for (const [key, action] of Object.entries(binds)) {
      if (same(keys[section]?.[key], action)) {
        lines.push(`${key} → ${JSON.stringify(action)} (${section}): already there.`);
        continue;
      }
      // The older install's binding goes only when the new one can take its place.
      const replacing = same(keys[section]?.[key], old[section]?.[key]);
      const taken = Object.keys(keys).find((s) => shadows(section, s) && keys[s]?.[key] !== undefined && !same(keys[s][key], action) && !(replacing && s === section));
      if (taken) {
        lines.push(`${key} is already ${JSON.stringify(keys[taken][key])} (${taken}): left as it is. Bind ${JSON.stringify(action)} to another key in ${section} by hand.`);
        continue;
      }
      if (replacing) lines.push(`${key} was ${JSON.stringify(keys[section][key])} (${section}), an older install's: replaced.`);
      (keys[section] ??= {})[key] = action;
      changed = true;
      lines.push(`${key} → ${JSON.stringify(action)} (${section})`);
    }
  }
  return { text: changed ? JSON.stringify(keys, null, 2) + "\n" : null, lines };
}

// shadows(section, other) → whether a key bound in section `other` and one in `section` meet:
//   every pair does but two different layouts' sections.
const shadows = (section, other) => !(section.startsWith("layout:") && other.startsWith("layout:") && other !== section);

// keysFor(wanted, names) → the bindings of the repository's keys.json for the mods as
//   installed. names: { <shipped name>: <install name> }. "mod.open:<shipped>" and a mod
//   command "<shipped>.<command>" take the install name; other actions, keys and sections stay.
//   `wanted` is not modified.
export function keysFor(wanted, names) {
  const rename = (action) => {
    const mod = actionMod(action);
    if (typeof action !== "string" || mod === null || !Object.hasOwn(names, mod)) return action;
    return action.startsWith(OPEN) ? `${OPEN}${names[mod]}` : `${names[mod]}${action.slice(mod.length)}`;
  };
  return Object.fromEntries(Object.entries(wanted).map(([section, binds]) => [section, Object.fromEntries(Object.entries(binds).map(([key, action]) => [key, rename(action)]))]));
}

// actionMod(action) → the mod a key's action reaches, or null: "mod.open:<mod>", the object
//   {"command": "mod.open", "args": {"name": "<mod>"}}, or a mod command "<mod>.<command>" as a
//   string or an object's command (Herdr's AGENTS.md, "Keys"). An app command's group ("layout"
//   of "layout.toggle:git-log") reads as a mod too: no mod of that name is asked about.
const OPEN = "mod.open:";
export function actionMod(action) {
  const command = typeof action === "string" ? action : isObject(action) ? action.command : undefined;
  if (typeof command !== "string") return null;
  if (command.startsWith(OPEN)) return command.slice(OPEN.length) || null;
  if (command === "mod.open") return typeof action.args?.name === "string" ? action.args.name : null;
  const dot = command.indexOf(".");
  return dot > 0 ? command.slice(0, dot) : null;
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// An action is a string or a {command, args} object.
function same(a, b) {
  return a !== undefined && JSON.stringify(a) === JSON.stringify(b);
}

// Tests sit beside the modules they test but are not part of the installed mod.
const isTest = (name) => name.endsWith(".test.mjs");

// tree(fs, root) → { files, dirs }: the paths under `root`, relative to it, sorted, the
// folders before what they hold. Only files and folders: the mod holds no links.
function tree(fs, root) {
  const files = [], dirs = [];
  const walk = (rel) => {
    for (const entry of fs.readdirSync(rel ? `${root}/${rel}` : root, { withFileTypes: true })) {
      const next = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) { dirs.push(next); walk(next); }
      else files.push(next);
    }
  };
  walk("");
  return { files: files.sort(), dirs: dirs.sort() };
}

// shipped(fs, from) → { files, dirs }: what copyMod installs from the mod at `from`, tree with
//   the tests left out of files. installName reads the same list.
function shipped(fs, from) {
  const { files, dirs } = tree(fs, from);
  return { files: files.filter((rel) => !isTest(rel)), dirs };
}

// kind(fs, p) → "file", "dir", "link" or null when nothing is there. A link is never followed.
function kind(fs, p) {
  let stat;
  // ENOTDIR: a file stands where a folder on the way to `p` would be.
  try { stat = fs.lstatSync(p); } catch (error) { if (error.code === "ENOENT" || error.code === "ENOTDIR") return null; throw error; }
  return stat.isSymbolicLink() ? "link" : stat.isDirectory() ? "dir" : "file";
}

// copyMod(fs, from, to, pid) → { written, same, removed }
//   Makes `to` hold what `from` holds, its tests left out, as rsync -a --delete would.
//   Only a file whose bytes differ is written: Herdr reloads the mod each time a file in its
//   folder is saved. Each is first written beside its target under a hidden name, which Herdr
//   does not reload on, and the renames come after the last of them, so a write that fails
//   (a full disk) leaves no half file and every file already there whole. What `from` does not
//   hold (an older version's files, tests an older install copied) is removed after that.
//   gpui-kit.d.ts and jsconfig.json, which `herdr-app check` writes into `from`, go over like
//   any file: Herdr does not reload on them either.
//   `to` must be a real folder, links resolved (install checks it). A link inside it is never
//   followed: it is replaced by the file or folder that goes there, or removed. The folders
//   come first, each before what it holds, so a link where one goes is gone before anything
//   under it is looked at. Every path written or removed is then checked to be in `to` itself,
//   its folder's links resolved; one that leads out (a link put there meanwhile) stops the copy
//   before any file is removed or written. An entry of the other kind where a file goes (an
//   upgrade turned a folder into a file) is removed before the writes, so a write that fails
//   then leaves it gone; running again finishes.
//   first: the mod's mark (MAIN_MARK.file), written and renamed before the other files, so a
//   copy that fails partway leaves a folder installName knows as the mod's.
//   On a case-insensitive volume a name whose case changed is the same entry: it is renamed.
export function copyMod(fs, from, to, pid, { first = null } = {}) {
  if (kind(fs, to) !== "dir") throw new Error(`${to} is not a folder`);
  const inTo = new Map();
  const inside = (p) => {
    const dir = dirname(p);
    if (!inTo.has(dir)) inTo.set(dir, isWithin(fs, realPath(fs, dir), to));
    if (!inTo.get(dir)) throw new Error(`${p} leads out of ${to} (a link on the way): nothing there was removed or written`);
  };
  const source = shipped(fs, from);
  const all = source.files;
  const files = first !== null && all.includes(first) ? [first, ...all.filter((rel) => rel !== first)] : all;
  // Only the folders that hold a file to install are made; a folder of tests only is not.
  const dirs = [...new Set(files.flatMap((rel) => rel.split("/").slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join("/"))))].sort();
  const pending = [], written = [];
  let same = 0;
  try {
    for (const rel of dirs) {
      const there = kind(fs, `${to}/${rel}`);
      if (there === "dir") continue;
      inside(`${to}/${rel}`);
      if (there !== null) fs.unlinkSync(`${to}/${rel}`);
      fs.mkdirSync(`${to}/${rel}`);
    }
    for (const rel of files) inside(`${to}/${rel}`);
    for (const rel of files) {
      if (kind(fs, `${to}/${rel}`) === "dir") fs.rmSync(`${to}/${rel}`, { recursive: true });
    }
    for (const rel of files) {
      const data = fs.readFileSync(`${from}/${rel}`), target = `${to}/${rel}`;
      if (kind(fs, target) === "file" && fs.readFileSync(target).equals(data)) { same++; continue; }
      pending.push({ temp: writeBeside(fs, dirname(target), basename(target), pid, data), target, rel });
    }
    for (const { temp, target, rel } of pending) { fs.renameSync(temp, target); written.push(rel); }
  } catch (error) {
    for (const { temp } of pending) { try { fs.unlinkSync(temp); } catch {} }
    throw error;
  }
  const keepFiles = new Set(all), keepDirs = new Set(source.dirs), removed = [];
  // The entry a kept name opens, when it is `entry` under another spelling (case, or Unicode
  // composition on macOS): the same file system object, as its device and inode say.
  const spelledAs = (rel, entry) => {
    const dir = rel ? `${to}/${rel}` : to, it = fs.lstatSync(`${dir}/${entry}`);
    const key = (n) => n.normalize("NFC").toLowerCase();
    for (const name of [...keepFiles, ...keepDirs]) {
      const cut = name.lastIndexOf("/"), base = name.slice(cut + 1);
      if (name.slice(0, Math.max(cut, 0)) !== rel || base === entry || key(base) !== key(entry)) continue;
      let kept;
      try { kept = fs.lstatSync(`${dir}/${base}`); } catch { continue; }
      if (kept.dev === it.dev && kept.ino === it.ino) return base;
    }
    return null;
  };
  const prune = (rel) => {
    const dir = rel ? `${to}/${rel}` : to;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      let name = entry.name;
      const next = () => (rel ? `${rel}/${name}` : name);
      if (!keepFiles.has(next()) && !keepDirs.has(next())) {
        const spelled = spelledAs(rel, name);
        if (spelled) { fs.renameSync(`${dir}/${name}`, `${dir}/${spelled}`); name = spelled; }
      }
      if (entry.isDirectory() && keepDirs.has(next())) prune(next());
      else if (!keepFiles.has(next())) {
        inside(`${to}/${next()}`);
        fs.rmSync(`${to}/${next()}`, { recursive: true });
        removed.push(next());
      }
    }
  };
  prune("");
  return { written, same, removed };
}

// copyReport({ written, same, removed }) → the line the copy prints.
export function copyReport({ written, same, removed }) {
  const gone = removed.length ? `, ${removed.length} removed` : "";
  return `${written.length} ${written.length === 1 ? "file" : "files"} updated, ${same} already the same${gone}.`;
}

// realPath(fs, p) → `p` with every link in it resolved, the parts not made yet (or under a file)
//   kept as they are, so walking up from it passes the folders that really hold it.
function realPath(fs, p) {
  const real = fs.realpathSync.native ?? fs.realpathSync;
  const rest = [];
  for (let at = p; ; ) {
    try {
      return join(real(at), ...rest);
    } catch (error) {
      if ((error.code !== "ENOENT" && error.code !== "ENOTDIR") || dirname(at) === at) throw error;
      rest.unshift(basename(at));
      at = dirname(at);
    }
  }
}

// folderId(fs, p) → the device and inode of the folder at `p`, links followed, or null when
//   there is none (nothing there, a file, or a path through a file). Other errors throw: a
//   check that can't look must not read as "no folder". bigint, as a file id can pass 2^53.
function folderId(fs, p) {
  try {
    const s = fs.statSync(p, { bigint: true });
    return s.isDirectory() ? `${s.dev}:${s.ino}` : null;
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
    throw error;
  }
}

// isWithin(fs, a, b) → whether folder `a` is folder `b` or sits inside it: `a` or a folder
//   above it, walked up as written, has b's id.
function isWithin(fs, a, b) {
  const id = folderId(fs, b);
  if (id === null) return false;
  for (let at = a; ; at = dirname(at)) {
    if (folderId(fs, at) === id) return true;
    if (dirname(at) === at) return false;
  }
}

// installPlace(fs, mod, source) → { target } or { refused }: where the mod in `source` goes
//   for `mod` (<home>/mods/<name>), checked before anything is written. The copy removes
//   what the mod does not hold, so it must land in a folder of its own: `mod` itself may not
//   be a link (a developer often links it to the repository's mod), and the folder it ends up
//   at, links above it resolved, may not be the repository's mod, hold it or sit inside it.
//   Both are compared as folders (device and inode), so no other path to the same place
//   hides an overlap: a case-only difference (<home>/mods/Workbench on a volume that
//   ignores case) or the data volume's second name (/System/Volumes/Data/… on macOS).
//   Throws as fs does.
//   Links above `mod` (an app home or mods folder kept elsewhere) are followed.
export function installPlace(fs, mod, source) {
  const target = join(realPath(fs, dirname(mod)), basename(mod));
  if (kind(fs, target) === "link") {
    const id = folderId(fs, target);
    if (id !== null && id === folderId(fs, source)) {
      return { refused: `${mod} is a link to this repository's mod (${source}), so Herdr already runs the mod from there: nothing was copied. To install a copy instead, remove the link ${mod} and run this again.` };
    }
    return { refused: `${mod} is a link to ${fs.readlinkSync(target)}: nothing was copied, as installing removes what the mod does not hold. Remove the link ${mod} and run this again.` };
  }
  const at = realPath(fs, target), from = realPath(fs, source);
  if (isWithin(fs, at, from) || isWithin(fs, from, at)) {
    return { refused: `${mod} and this repository's mod (${source}) are the same folder or one holds the other: nothing was copied. Keep them apart: use an app home outside this checkout, and keep the checkout out of ${mod}.` };
  }
  return { target };
}

// installName(fs, home, shipped, mark, files) → the name to install a mod as. A folder under
//   home/mods named `shipped` or `shipped`-N that holds the mod's mark (an earlier install, or
//   the gallery's under another name) is reused, the lowest first. Else the first of those names
//   nothing has taken. A folder of such a name without the mark is another mod, which the copy
//   would empty, so it is never chosen. A folder that holds no file but the hidden ones this
//   copy writes beside their place is taken as nothing there: it is what a first copy that
//   stopped before its mark's rename leaves, and no mod runs from it. Such a file has the shape
//   writeBeside gives (besideOf) and sits beside a place the mod has: `files`, the paths the
//   copy installs, relative to the mod (shipped). A file of that shape anywhere else is the
//   person's. A link of such a name counts as the mod's place, for installPlace to refuse.
//   Throws as fs does, but for a mods folder not made yet.
export function installName(fs, home, shipped, mark, files) {
  const mods = `${home}/mods`;
  let names = [];
  try { names = fs.readdirSync(mods); }
  catch (error) { if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error; }
  // Read in lower case, as a volume that ignores case finds mods/Workbench at mods/workbench.
  const number = (entry) => {
    const name = entry.toLowerCase();
    return name === shipped ? 1 : name.startsWith(`${shipped}-`) && /^[1-9][0-9]*$/.test(name.slice(shipped.length + 1)) ? Number(name.slice(shipped.length + 1)) : null;
  };
  const nameOf = (n) => (n === 1 ? shipped : `${shipped}-${n}`);
  const holds = (name) => {
    const at = `${mods}/${name}`;
    if (kind(fs, at) === "link") return true;
    try { return hasMark(fs.readFileSync(`${at}/${mark.file}`, "utf8"), mark); }
    catch (error) { if (["ENOENT", "ENOTDIR", "EISDIR"].includes(error.code)) return false; throw error; }
  };
  const numbers = [...new Set(names.map(number).filter((n) => n !== null))].sort((a, b) => a - b);
  const places = new Set(files);
  const ours = numbers.find((n) => holds(nameOf(n)));
  if (ours !== undefined) return nameOf(ours);
  const free = (at) => {
    const there = kind(fs, at);
    return there === null || (there === "dir" && !holdsOther(fs, at, places));
  };
  for (let n = 1; ; n++) if (free(`${mods}/${nameOf(n)}`)) return nameOf(n);
}

// holdsOther(fs, dir, places) → whether anything but a folder or a file written beside one of
//   `places` (paths relative to `dir`, besideOf) is in `dir` or a folder under it. A link
//   counts as something: it is never followed. rel: the folder under `dir` looked in.
function holdsOther(fs, dir, places, rel = "") {
  return fs.readdirSync(rel ? `${dir}/${rel}` : dir, { withFileTypes: true }).some((entry) => {
    const at = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return holdsOther(fs, dir, places, at);
    const of = entry.isFile() ? besideOf(entry.name) : null;
    return of === null || !places.has(rel ? `${rel}/${of}` : of);
  });
}

// carryAppFiles(fs, home, to, pid) → { lines, problems }: copies OLD_APP_FILES from the
//   git-tools mod's folder in the app home into `to` (the new mod's, appFolder) when `to`
//   doesn't have that file yet: the new mod's own file always wins. The old files stay. An old
//   file that is a link (kept in a dotfiles folder) is copied from the file it links to; one
//   whose file can't be read is named in `problems`. The copy has the old file's permissions,
//   and only its owner may read it until then. Each is written beside its place under a hidden
//   name and then linked into place, which fails rather than replace a file that appeared
//   meanwhile (the new mod writing its own).
export function carryAppFiles(fs, home, to, pid) {
  const lines = [], problems = [];
  for (const name of OLD_APP_FILES) {
    const from = `${home}/${OLD_APP_FOLDER}/${name}`, target = `${home}/${to}/${name}`;
    const there = kind(fs, from);
    if (there === null || there === "dir" || kind(fs, target) !== null) continue;
    let temp = null;
    try {
      const data = fs.readFileSync(from);
      const mode = fs.statSync(from).mode & 0o777;
      fs.mkdirSync(`${home}/${to}`, { recursive: true });
      temp = writeBeside(fs, `${home}/${to}`, name, pid, data, { mode: 0o600 });
      fs.chmodSync(temp, mode);
      fs.linkSync(temp, target);
      lines.push(`${OLD_APP_FOLDER}/${name} copied to ${to}/${name}.`);
    } catch (error) {
      if (error.code === "EEXIST") continue;
      let link = "";
      if (there === "link") { try { link = ` (a link to ${fs.readlinkSync(from)})`; } catch {} }
      problems.push(`Cannot copy ${from}${link} to ${target}: ${error.message}. Copy it by hand if you want it.`);
    } finally {
      if (temp !== null) { try { fs.unlinkSync(temp); } catch {} }
    }
  }
  return { lines, problems };
}

// renameInLayouts(fs, home, skip, renamed, pid) → { changed, problems }: in each personal
//   layout (layouts/*.json, but the ones Herdr ships and those named in `skip`), the mods in
//   `renamed` ({ old: new }) take their new names in `link_handlers` (renameHandlers). Only
//   a file whose list names an old mod is written, whole (replaceFile); any other is left
//   byte for byte. A file that can't be read or
//   isn't JSON is named in `problems` and left as it is. changed: the files written.
export function renameInLayouts(fs, home, skip, renamed, pid) {
  const dir = `${home}/layouts`, changed = [], problems = [];
  let names = [];
  try { names = fs.readdirSync(dir); } catch (error) { if (error.code !== "ENOENT") problems.push(`Cannot read ${dir}: ${error.message}.`); }
  for (const entry of names.filter((n) => n.endsWith(".json") && !n.startsWith(".")).sort()) {
    const name = entry.slice(0, -".json".length), file = `${dir}/${entry}`;
    if (SHIPPED_LAYOUTS.includes(name) || skip.includes(name) || kind(fs, file) === "dir") continue;
    let layout;
    try { layout = JSON.parse(fs.readFileSync(file, "utf8")); }
    catch (error) { problems.push(`Cannot read ${file} (${error.message}): its link_handlers were left as they are.`); continue; }
    const list = layout?.link_handlers;
    if (!Array.isArray(list) || !list.every((id) => typeof id === "string")) continue;
    if (!list.some((id) => Object.hasOwn(renamed, id))) continue;
    const next = renameHandlers(list, renamed);
    if (JSON.stringify(next) === JSON.stringify(list)) continue;
    try { replaceFile(fs, file, JSON.stringify({ ...layout, link_handlers: next }, null, 2) + "\n", pid); changed.push(file); }
    catch (error) { problems.push(`Cannot write ${file}: ${error.message}. It is unchanged.`); }
  }
  return { changed, problems };
}

// layoutPrint(text) → the sha256 of a layout file's text read as JSON, its link_handlers left
//   out, or null when it isn't a JSON object. link_handlers is left out as writeLayout carries
//   the list over as it is: Herdr adding a mod to it, or the person taking one out, loses
//   nothing a rebuild would. Spacing and line ends don't count either.
export function layoutPrint(text) {
  let layout;
  try { layout = JSON.parse(text); } catch { return null; }
  if (!isObject(layout)) return null;
  const { link_handlers: _handlers, ...rest } = layout;
  return createHash("sha256").update(JSON.stringify(rest)).digest("hex");
}

// layoutOrigin(fs, file, record) → what the workbench layout at `file` is to this install:
//   "built": the one it last wrote, its layoutPrint the one in `record` (BUILT_LAYOUT). A file
//     that can't be read or isn't JSON counts so too: writeLayout refuses it without writing
//     anything.
//   "changed": another, and `record` is there: one this install wrote that the person changed
//     since. A record that can't be read counts as there.
//   "unrecorded": another, and no record: the person's own, or one written before the record.
//   JSON that is no object (a list of blocks) has no layoutPrint: "changed" or "unrecorded".
//   Either of these is copied aside before it is rebuilt.
function layoutOrigin(fs, file, record) {
  let text;
  try { text = fs.readFileSync(file, "utf8"); JSON.parse(text); } catch { return "built"; }
  const print = layoutPrint(text);
  let noted;
  try { noted = fs.readFileSync(record, "utf8"); }
  catch (error) { return error.code === "ENOENT" || error.code === "ENOTDIR" ? "unrecorded" : "changed"; }
  return print !== null && noted.trim() === print ? "built" : "changed";
}

// namedBy(fs, home, name) → what still names the mod `name`, one line each: a personal layout
//   (layouts/*.json but those Herdr ships) whose link_handlers or blocks name it, and a key in
//   keys.json whose action reaches it (actionMod). A layout: section counts only while that
//   layout is there. A file that can't be read is a line too: what it names can't be told.
export function namedBy(fs, home, name) {
  const found = [], dir = `${home}/layouts`;
  let entries = [];
  try { entries = fs.readdirSync(dir); } catch (error) { if (error.code !== "ENOENT") found.push(`layouts/: can't be read (${error.message})`); }
  const layouts = entries.filter((n) => n.endsWith(".json") && !n.startsWith(".")).sort();
  for (const entry of layouts) {
    if (SHIPPED_LAYOUTS.includes(entry.slice(0, -".json".length)) || kind(fs, `${dir}/${entry}`) === "dir") continue;
    let layout;
    try { layout = JSON.parse(fs.readFileSync(`${dir}/${entry}`, "utf8")); }
    catch (error) { found.push(`layouts/${entry}: can't be read (${error.message})`); continue; }
    if (Array.isArray(layout?.link_handlers) && layout.link_handlers.includes(name)) found.push(`layouts/${entry}: link_handlers`);
    if (modsShown(layout).has(name)) found.push(`layouts/${entry}: its blocks`);
  }
  let keys = null;
  try { keys = JSON.parse(fs.readFileSync(`${home}/keys.json`, "utf8")); }
  catch (error) { if (error.code !== "ENOENT") found.push(`keys.json: can't be read (${error.message})`); }
  for (const [section, binds] of Object.entries(isObject(keys) ? keys : {})) {
    if (section.startsWith("layout:") && !layouts.includes(`${section.slice("layout:".length)}.json`)) continue;
    for (const [key, action] of Object.entries(isObject(binds) ? binds : {})) {
      if (actionMod(action) === name) found.push(`keys.json: ${JSON.stringify(key)} in ${JSON.stringify(section)} → ${JSON.stringify(action)}`);
    }
  }
  return found;
}

// othersMod(fs, home, own) → isOther(mod): whether `mod` is a mod the person or another install
//   put in the app home: its folder is there with the main.js Herdr draws it from, Herdr's record of the mods it ships
//   (installed.json) doesn't name it, and it isn't in `own`. Herdr removes the folder of a mod it
//   ships no more, so one left there with no record is the person's. No for every mod when there
//   is no record or it isn't a JSON object: Herdr's own mods can't be told then. Any other error,
//   of the record or of a mod's folder, throws as fs does: a mod taken for gone would lose its place.
function othersMod(fs, home, own) {
  const missing = (error) => error.code === "ENOENT" || error.code === "ENOTDIR";
  let text = "null", shipped = null;
  try { text = fs.readFileSync(`${home}/installed.json`, "utf8"); } catch (error) { if (!missing(error)) throw error; }
  try { shipped = JSON.parse(text); } catch {}
  return (mod) => {
    if (!isObject(shipped) || Object.hasOwn(shipped, mod) || own.includes(mod)) return false;
    if (["", ".", ".."].includes(mod) || /[/\\]/.test(mod)) return false;
    // A link counts by what it leads to: a mod being worked on is often linked in.
    try { return fs.statSync(`${home}/mods/${mod}/main.js`).isFile(); } catch (error) { if (missing(error)) return false; throw error; }
  };
}

// stamp(date) → the time as a folder name: 2026-12-10T09-41-07Z.
export const stamp = (date) => date.toISOString().replace(/\.\d+Z$/, "Z").replace(/:/g, "-");

// herdrApp(spawnSync) → herdr(args, output) → { code, stdout, missing }: runs `herdr-app <args>`.
//   output "shown" passes its output through, "errors" only its stderr, "captured" returns its
//   stdout and drops its stderr, "quiet" shows nothing. missing: herdr-app could not be started
//   (not on PATH), code 127 as a shell has it.
const STDIO = { shown: "inherit", errors: ["ignore", "ignore", "inherit"], captured: ["ignore", "pipe", "ignore"], quiet: "ignore" };
export const herdrApp = (spawnSync) => (args, output) => {
  if (!Object.hasOwn(STDIO, output)) throw new Error(`herdrApp: no output "${output}"`);
  const r = spawnSync("herdr-app", args, { stdio: STDIO[output], encoding: "utf8" });
  if (r.error) return { code: 127, stdout: "", missing: true };
  return { code: r.status ?? 1, stdout: r.stdout ?? "", missing: false };
};

// layoutRefusal({ fs, herdr, home }) → why Herdr didn't apply layouts/workbench.json, or null.
//   Herdr loads the layout during layout.switch. When it can't, it says
//   "layouts/workbench.json was not applied: <why>" among `herdr-app status`'s errors, from
//   the app home's layout.error, which it removes once a layout applies. Both are read:
//   status is the documented place, the file answers when status can't be read. A line
//   about another layout is left alone: it was there before.
export function layoutRefusal({ fs, herdr, home }) {
  const said = `layouts/${LAYOUT}.json was not applied: `;
  let errors = [];
  const status = herdr(["status"], "captured");
  if (status.code === 0) {
    try { errors = JSON.parse(status.stdout).errors ?? []; } catch { errors = []; }
  }
  try { errors = [...errors, fs.readFileSync(`${home}/layout.error`, "utf8")]; } catch { /* none: nothing refused */ }
  const line = errors.map((e) => String(e).replace(/\n$/, "")).find((e) => e.startsWith(said));
  return line === undefined ? null : line.slice(said.length);
}

// lookProblem(reason) → whether a "was not applied" reason is Herdr's note on the look
//   settings rather than a refusal of the layout. A switch reads the layout, then checks the
//   look (the person's settings.json and the theme it names) and writes what is wrong there
//   in the same form, the problems joined by "; ", over the layout's own line: the layout is
//   applied. Only a reason whose every part has one of those forms is a look note. A form
//   this doesn't know stays a refusal, so the install stops rather than claim a layout that
//   didn't apply. serde's "at line N column M" tail can't tell them apart: a broken theme
//   file's part ends with it too.
const LOOK = /^(theme "|themes\/|colors\.|minimum_contrast |font_weight(_bold)? |font_size )/;
export const lookProblem = (reason) => lookParts(reason)?.every((part) => LOOK.test(part)) ?? false;

// lookParts(reason) → the parts Herdr joined with "; ", or null when a quote isn't closed.
//   Herdr quotes a value as Rust's {:?} writes it (\" for a quote in it), so a "; " inside
//   quotes is the value's: colors.accent: "#000; #fff" is one part.
export function lookParts(reason) {
  const parts = [];
  let at = 0, quoted = false;
  for (let i = 0; i < reason.length; i++) {
    const c = reason[i];
    if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; }
    else if (c === '"') quoted = true;
    else if (reason.startsWith("; ", i)) { parts.push(reason.slice(at, i)); at = i + 2; i++; }
  }
  if (quoted) return null;
  parts.push(reason.slice(at));
  return parts;
}

// install({ fs, herdr, platform, here, home, router, pid, now, removeOld, log, warn }) → exit code
//   here: this repository's folder. home: the Herdr app's home. herdr: `herdrApp` or a
//   stand-in. platform: process.platform; "darwin" adds what only macOS gets. router: where an
//   older Side Viewer built its router app. pid names the files written beside their targets. now: the time old mods are put away
//   under. removeOld: move the mods Workbench replaces out of mods/ at the end. log and warn
//   print a line to stdout and stderr.
//   Every check comes before the first write: if one fails, nothing has been written.
export function install({ fs, herdr, platform, here, home, router, pid, now = new Date(), removeOld = false, log = console.log, warn = console.error }) {
  const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

  const mac = platform === "darwin";
  const asked = herdr(["--version"], "captured");
  if (asked.missing) {
    warn("herdr-app not found on PATH: install the Herdr app (https://herdr.dev), then run this again. Nothing was changed.");
    return 1;
  }
  // The newer of what the two parts need: 0.1.17 runs a mod's link handler, 0.1.19 has the
  // main layout's sheet the layout is built around.
  const version = asked.stdout.trim().split(/\s+/).at(-1) ?? "";
  if (!atLeast(version, HERDR_SINCE)) {
    warn(`Workbench needs Herdr ${HERDR_SINCE} or newer; herdr-app says '${version || "nothing"}'. Update Herdr (Settings > Updates), then run this again. Nothing was changed.`);
    return 1;
  }
  const mainFile = `${home}/layouts/main.json`;
  if (!isFile(mainFile)) {
    log(`No ${mainFile}: open Herdr once so it writes its layouts, then run this again. Nothing was changed.`);
    return 1;
  }
  let sources;
  try { sources = { [MAIN]: shipped(fs, `${here}/mods/${MAIN}`).files, [LAUNCHER]: shipped(fs, `${here}/mods/${LAUNCHER}`).files }; }
  catch (error) {
    warn(`Cannot read the mods in ${here}/mods: ${error.message}.`);
    log("Nothing was changed.");
    return 1;
  }
  let names;
  try { names = { [MAIN]: installName(fs, home, MAIN, MAIN_MARK, sources[MAIN]), [LAUNCHER]: installName(fs, home, LAUNCHER, LAUNCHER_MARK, sources[LAUNCHER]) }; }
  catch (error) {
    warn(`Cannot check ${home}/mods: ${error.message}.`);
    log("Nothing was changed.");
    return 1;
  }
  const main = names[MAIN];
  // Check before writing anything: a main layout this wasn't built for stops here.
  const built = readMain(fs, mainFile, { button: mac, mod: main });
  if (!built.ok) {
    warn(built.error);
    log("Nothing was changed.");
    return 1;
  }
  // The layout is cloned and switched to through the running app.
  if (herdr(["status"], "quiet").code !== 0) {
    log("Herdr isn't running (herdr-app status failed): open it, then run this again. Nothing was changed.");
    return 1;
  }
  const marks = { [MAIN]: MAIN_MARK, [LAUNCHER]: LAUNCHER_MARK };
  const places = [];
  for (const [shipped, name] of Object.entries(names)) {
    const mod = `${home}/mods/${name}`, source = `${here}/mods/${shipped}`;
    let place;
    try { place = installPlace(fs, mod, source); }
    catch (error) { place = { refused: `Cannot check ${mod}: ${error.message}. Nothing was copied.` }; }
    if (place.refused) {
      warn(place.refused);
      log("Nothing was changed.");
      return 1;
    }
    places.push({ name, mod, source, target: place.target, mark: marks[shipped] });
  }
  // The repository's mods, before they are copied: one that doesn't load stops here.
  for (const { source } of places) {
    const checked = herdr(["check", source], "shown").code;
    if (checked !== 0) {
      log("Nothing was changed.");
      return checked;
    }
  }
  for (const [shipped, name] of Object.entries(names)) {
    if (name === shipped) continue;
    log(kind(fs, `${home}/mods/${shipped}`) === null ? `${shipped} is installed as ${name}: that copy is updated.` : `mods/${shipped} holds another mod, so ${shipped} installs as ${name}.`);
  }

  let problems = 0;
  // Before the copy: the new mod writes its own files there once it loads.
  const carried = carryAppFiles(fs, home, appFolder(main), pid);
  for (const line of carried.lines) log(line);
  for (const line of carried.problems) { warn(line); problems++; }

  for (const { name, mod, source, target, mark } of places) {
    try {
      fs.mkdirSync(target, { recursive: true });
      log(`mods/${name}: ${copyReport(copyMod(fs, source, target, pid, { first: mark.file }))}`);
    } catch (error) {
      warn(`Cannot copy to ${mod}: ${error.message}. Files already there are whole.`);
      return 1;
    }
  }

  // The first time, let Herdr clone a layout so its clicks (sizes, shown or hidden, theme pick)
  // come along: the git-tools layout an older install built, else main. layout.clone refuses a
  // name that exists, so after that the file is rebuilt in place: layouts apply live, and a
  // file edit wins over a click on the same field. The old layout stays.
  const out = `${home}/layouts/${LAYOUT}.json`;
  // A workbench layout this install didn't write (the person's own of that name, or the one it
  // wrote with the person's changes) is copied out of layouts/ first, where Herdr would load the
  // copy as a layout of its own.
  const record = `${home}/${appFolder(main)}/${BUILT_LAYOUT}`;
  const origin = isFile(out) ? layoutOrigin(fs, out, record) : null;
  const foreign = origin === "changed" || origin === "unrecorded";
  if (foreign) {
    const away = `${home}/${appFolder(main)}/old-layouts/${stamp(now)}`;
    try {
      fs.mkdirSync(away, { recursive: true });
      fs.copyFileSync(out, `${away}/${LAYOUT}.json`, fs.constants.COPYFILE_EXCL);
    } catch (error) {
      warn(`Cannot copy ${out} to ${away}: ${error.message}. It was not rebuilt.`);
      return 1;
    }
    log(`layouts/${LAYOUT}.json was not built by this install: copied to ${away}/${LAYOUT}.json before it is rebuilt.`);
  }
  // Before Herdr clones: a record that can't be read leaves no half-made layout behind.
  let isOther;
  try { isOther = othersMod(fs, home, [names[MAIN], names[LAUNCHER], ...OLD_MODS]); }
  catch (error) {
    warn(`Cannot read Herdr's record of its mods: ${error.message}. ${out} is unchanged.`);
    return 1;
  }
  // A layout cloned here, or one with no record of this install's, gets the mod in its
  // link_handlers: Herdr adds a mod to a layout's list only the first time it sees the mod, so
  // one seen in another layout before never takes cmd-clicks in this one. One this install
  // wrote keeps its list, changed since or not: the person may have taken the mod out.
  let cloned = false;
  if (!isFile(out)) {
    const from = isFile(`${home}/layouts/${OLD_LAYOUT}.json`) ? OLD_LAYOUT : "main";
    const code = herdr(["do", "layout.clone", JSON.stringify({ name: from, as: LAYOUT })], "errors").code;
    if (code !== 0) return code;
    cloned = true;
    if (from === OLD_LAYOUT) log(`Layout ${LAYOUT} was made from your ${OLD_LAYOUT} layout, with its sizes and what it showed; ${OLD_LAYOUT} stays as it was.`);
  }
  // Side Viewer's link handler is the new mod's now, in the same place in the list.
  const renamed = { [OLD_VIEWER]: main };
  let gone;
  try {
    gone = writeLayout(fs, built.layout, out, { renamed, add: cloned || origin === "unrecorded" ? [main] : [], isOther, pid });
  }
  catch (error) {
    warn(`Cannot write ${out}: ${error.message}. The old file is unchanged.`);
    return 1;
  }
  // Named as soon as the file is written: they are gone whether Herdr applies it or not.
  for (const line of droppedReport(gone, out, main)) warn(line);
  try {
    const print = `${layoutPrint(fs.readFileSync(out, "utf8"))}\n`;
    let noted = null;
    try { noted = fs.readFileSync(record, "utf8"); } catch (error) { if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error; }
    if (noted !== print) {
      fs.mkdirSync(dirname(record), { recursive: true });
      replaceFile(fs, record, print, pid);
    }
  }
  catch (error) {
    warn(`Cannot write ${record}: ${error.message}. The next run copies layouts/${LAYOUT}.json aside before it rebuilds it.`);
    problems++;
  }
  const switched = herdr(["do", "layout.switch", JSON.stringify({ name: LAYOUT })], "errors").code;
  if (switched !== 0) return switched;
  const refused = layoutRefusal({ fs, herdr, home });
  if (refused !== null && !lookProblem(refused)) {
    log("Herdr refused the new layout:");
    log(refused);
    return 1;
  }
  log(`Layout ${LAYOUT} is shown. cmd-shift-l switches layouts; Herdr's main is unchanged.`);
  if (refused !== null) {
    warn("Herdr says a look setting is wrong (this install adds none):");
    warn(refused);
    // A layout's own look wins over the person's, and this one is built from main's.
    warn("Look in Herdr's settings.json and the theme it names, and in the look settings of layouts/main.json (theme, colors, font_size…), which this layout copies.");
    warn("Fix it there. Until then that note would also hide a refusal of this layout: if the Git panel doesn't show, run this again once it's fixed.");
  }

  // Herdr put Side Viewer in the link_handlers of each personal layout it ran in.
  const handlers = renameInLayouts(fs, home, [LAYOUT], renamed, pid);
  for (const file of handlers.changed) log(`${file}: link_handlers ${OLD_VIEWER} → ${main}`);
  for (const line of handlers.problems) { warn(line); problems++; }

  // The keys in this repository's keys.json, under the names the mods are installed as, are
  // merged into the person's; a key they already use for something else stays theirs.
  const keys = `${home}/keys.json`;
  log(`Shortcut keys (${keys}):`);
  let wanted = null;
  try {
    wanted = keysFor(JSON.parse(fs.readFileSync(`${here}/keys.json`, "utf8")), names);
    const current = fs.existsSync(keys) ? fs.readFileSync(keys, "utf8") : null;
    const { text, lines } = mergeKeys(current, wanted, { old: OLD_KEYS });
    for (const line of lines) log(`  ${line}`);
    if (text !== null) replaceFile(fs, keys, text, pid);
  } catch (error) {
    warn(error.message);
    problems++;
    log("keys.json was not changed.");
    if (wanted !== null) { log("Add these keys to it by hand:"); log(JSON.stringify(wanted, null, 2)); }
  }

  // The mods Workbench replaces, as their installers named them. Herdr keeps loading what is
  // in mods/, so they still run beside it until they go.
  const left = OLD_MODS.filter((name) => kind(fs, `${home}/mods/${name}`) !== null);
  if (removeOld) {
    const away = `${home}/${appFolder(main)}/old-mods/${stamp(now)}`;
    if (left.length === 0) log("--remove-old: no older mod to move.");
    for (const name of left) {
      // Moved only once nothing points at it: a key or a layout that still names it would
      // reach nothing once it is gone.
      const refs = namedBy(fs, home, name);
      if (refs.length) {
        warn(`mods/${name} stays in mods/: these still name it:`);
        for (const ref of refs) warn(`  ${ref}`);
        warn(`  Take ${name} out of them (a layout you no longer use can go whole, its layout: keys with it), then run node install.mjs --remove-old again.`);
        problems++;
        continue;
      }
      try {
        fs.mkdirSync(away, { recursive: true });
        fs.renameSync(`${home}/mods/${name}`, `${away}/${name}`);
        log(`mods/${name} moved to ${away}/${name}.`);
      } catch (error) {
        warn(`Cannot move ${home}/mods/${name} to ${away}: ${error.message}. It stays in mods/.`);
        problems++;
      }
    }
  } else if (left.length) {
    log(`Note: the mods Workbench replaces are still in ${home}/mods and Herdr still runs them: ${left.join(", ")}.`);
    if (left.includes(OLD_VIEWER)) log(`  ${OLD_VIEWER}: in a layout whose link_handlers still name it, it takes cmd-clicks as well as ${main}, and both may open the same file.`);
    if (left.includes(OLD_GIT)) log(`  ${OLD_GIT}: the ${OLD_LAYOUT} layout still shows it, with its old keys (layout:${OLD_LAYOUT}).`);
    log(`  To move them out of mods/ (nothing is deleted): node install.mjs --remove-old`);
  }

  // An older Side Viewer opened cmd-clicked files through this app, the default app for some
  // extensions. Deleting it first would leave those extensions with no record to give back.
  let routerThere = false;
  if (mac) { try { routerThere = fs.statSync(router).isDirectory(); } catch {} }
  if (routerThere) {
    log("Note: the router app of an older Side Viewer is still installed. Give its extensions back, then delete it:");
    log(`  "${router}/Contents/MacOS/SideViewerRouter" --restore`);
    log('  (README.md, "Upgrading from the router")');
  }

  log("");
  if (problems) {
    log("Installed, with the problems above.");
    return 1;
  }
  log("Installed.");
  return 0;
}

// Run as a script, not imported by a test. Node loads the script at its real path, so a path
// to it through a link (a checkout linked into ~/code) is resolved before the two are compared.
const invoked = typeof process !== "undefined" && process.argv[1] && await (async () => {
  const { realpathSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (invoked) {
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== "--remove-old");
  if (unknown.length) {
    console.error(`usage: node install.mjs [--remove-old]   (not an option: ${unknown.join(" ")}). Nothing was changed.`);
    process.exitCode = 2;
  } else {
    const fs = await import("node:fs");
    const { spawnSync } = await import("node:child_process");
    const { homedir } = await import("node:os");
    const { fileURLToPath } = await import("node:url");
    const here = fileURLToPath(new URL(".", import.meta.url)).replace(/\/$/, "");
    process.exitCode = install({
      fs, herdr: herdrApp(spawnSync), platform: process.platform, here, pid: process.pid,
      home: process.env.HERDR_APP_HOME || `${homedir()}/.config/herdr-app`,
      // Where an older Side Viewer built its router app, as it chose it.
      router: process.env.SIDE_VIEWER_ROUTER_APP || `${homedir()}/Applications/Side Viewer Router.app`,
      removeOld: args.includes("--remove-old"),
    });
  }
}
