// What a pick in a file menu (logic/file-menus.js) does, for every screen that shows one: the
// Files panel's row and empty-space menus and an editor tab's menu. runFileAction carries out one pick on the target
// fixed when the menu opened, so a pick made after the screen moved on still acts on that file.
// No herdr import: what reaches Herdr comes in `host`, so node tests it (file-actions.test.mjs).
//
//   FILE_ACTIONS          the file-menus.js ids runFileAction carries out: a screen hands these to
//                         menuItems, so the menu shows only what a pick can do
//   runFileAction(value, target, host, cx) → Promise of { ok: true } | { ok: false, reason, … }
//     value   a FILE_ACTIONS id; any other value throws before anything runs
//     target  { path, relative, on, folder, platform, diff, repo }:
//               path      the file's or folder's absolute path
//               relative  what Copy Relative Path copies
//               on        its machine, null for this computer
//               folder    whether it is a folder (New File and New Directory go in it, else
//                         beside the file)
//               platform  the window's platform (system-open.js)
//               diff      view-diff.js openDiff's target, or null
//               repo      the root of the repository it is in, or null
//     host    { open(how), openDiff(diff), openName(props), openTrash(props), logPath(request), reveal(request), announce(event), exec }:
//               open      opens the file "beside" or in a new "tab", the screen's own way
//               openName  view-file-name.js openFileName with the screen's language
//               openTrash view-trash.js openTrash with the screen's language
//               logPath   panel-requests.js requestLogPath
//               reveal    panel-requests.js requestFilesReveal
//               announce  ui.js broadcast, for the "files-changed" event of a paste
//               exec      Herdr's exec (this computer's), for Finder, the default app, the file
//                         clipboard (file-clipboard.js) and a paste's copies (file-ops.js copyInto)
//             A screen leaves out what none of its menus offers.
//     cx      the screen's context: Copy Path writes its clipboard
//   A failure's reason: runOpening's ("unstarted" | "exit" | "refused"), requestLogPath's
//   ("invalid" | "outside"), requestFilesReveal's ("invalid"), file-clipboard.js's (Copy, Paste),
//   file-ops.js copyInto's (Paste; with `at`, the path it is about), "unavailable" (the target has nothing for this pick: no way on this
//   platform, another machine's file for Finder, the default app or the Trash, no Diff) or "failed" (a host
//   call threw; detail: its words). It never rejects.
//   failureText(value, failure, tr) → the failure in words, for the screen's error line or notice

import { ACTIONS } from "../logic/file-menus.js";
import { systemOpen, runOpening, openFailureText } from "../../../core/app/system-open.js";
import { copyInto } from "../../../core/app/file-ops.js";
import { FILES_CHANGED } from "../logic/file-name.js";
import { writeFiles, readFiles } from "../../out/file-clipboard.js";

const parentOf = (path) => path.slice(0, path.lastIndexOf("/")) || "/";
const baseOf = (path) => path.slice(path.lastIndexOf("/") + 1);

// The folder a new entry goes in: the folder picked, or the picked file's own.
const homeOf = (target) => (target.folder ? target.path : parentOf(target.path));

const named = (use, path) => (target, host) => {
  host.openName({ use, path: path(target), on: target.on ?? null, folder: use === "rename" || use === "duplicate" ? Boolean(target.folder) : false });
  return { ok: true };
};

// Finder and the default app run on this computer: another machine's path would name a file here.
const opening = (kind) => (target, host) => {
  const way = target.on ? null : systemOpen(kind, target.path, target.platform ?? null);
  if (!way?.argv) return { ok: false, reason: "unavailable" };
  return runOpening(way, { exec: host.exec, openUrl: null });
};

// The Trash is this Mac's: file-menus.js decides where Move to Trash is, and a pick made anyway
// (a menu opened before the target moved) gets the same answer.
const trashing = (target, host) => {
  if (!ACTIONS.trash.shown({ remote: Boolean(target.on), platform: target.platform ?? null })) return { ok: false, reason: "unavailable" };
  host.openTrash({ path: target.path, folder: Boolean(target.folder) });
  return { ok: true };
};

const copying = (field) => (target, _host, cx) => {
  cx.write_to_clipboard(target[field]);
  return { ok: true };
};

// The file clipboard is this Mac's: file-menus.js decides where Copy and Paste are, and a pick
// made anyway (a menu opened before the target moved) gets the same answer.
const clipsHere = (id, target) => ACTIONS[id].shown({ remote: Boolean(target.on), platform: target.platform ?? null });

const copyingFile = (target, host) => (clipsHere("copy", target) ? writeFiles(host.exec, [target.path]) : { ok: false, reason: "unavailable" });

// The clipboard is read again at the pick: what the menu read when it opened may be gone. The
// copies made before a failure stay, so the panel is told of the first one either way.
const pasting = async (target, host) => {
  if (!clipsHere("paste", target)) return { ok: false, reason: "unavailable" };
  const held = await readFiles(host.exec);
  if (!held.ok) return held;
  const into = homeOf(target);
  const r = await copyInto(host.exec, held.paths, into);
  if (r.paths.length) host.announce({ type: FILES_CHANGED, on: null, folder: into, path: r.paths[0] });
  if (r.ok) return { ok: true };
  return { ok: false, reason: r.reason, at: r.at, ...(r.detail === undefined ? {} : { detail: r.detail }) };
};

const DOES = {
  newFile: named("newFile", homeOf),
  newFolder: named("newFolder", homeOf),
  copy: copyingFile,
  path: copying("path"),
  relative: copying("relative"),
  paste: pasting,
  tab: (_target, host) => { host.open("tab"); return { ok: true }; },
  rename: named("rename", (target) => target.path),
  duplicate: named("duplicate", (target) => target.path),
  trash: trashing,
  beside: (_target, host) => { host.open("beside"); return { ok: true }; },
  reveal: opening("reveal"),
  defaultApp: opening("app"),
  diff: (target, host) => {
    if (!target.diff) return { ok: false, reason: "unavailable" };
    host.openDiff(target.diff);
    return { ok: true };
  },
  history: (target, host) => host.logPath({ root: target.repo, on: target.on ?? null, path: target.path }),
  revealInFiles: (target, host) => host.reveal({ on: target.on ?? null, path: target.path }),
};

export const FILE_ACTIONS = Object.freeze(Object.keys(DOES));

export function runFileAction(value, target, host, cx) {
  if (!Object.hasOwn(DOES, value)) throw new TypeError(`file-actions: no action ${JSON.stringify(value)}`);
  if (typeof target?.path !== "string" || !target.path) throw new TypeError(`file-actions: no path to act on: ${JSON.stringify(target)}`);
  return (async () => {
    try {
      return await DOES[value](target, host, cx);
    } catch (error) {
      return { ok: false, reason: "failed", detail: String(error?.message ?? error) };
    }
  })();
}

const OPENINGS = new Set(["unstarted", "exit", "refused"]);

// Show History's refusals (log-path.js logPathRequest, git-log-filter.js repoPath), in words.
const HISTORY_REASONS = { outside: "files.fail.historyOutside", invalid: "files.fail.historyInvalid" };

// Copy's and Paste's failures with words of their own; the rest are told as failed.
const CLIPBOARD_REASONS = {
  empty: "files.fail.clipboardEmpty", noOsascript: "files.fail.noClipboard", invalid: "files.fail.pasteInside",
  missing: "files.fail.missing", denied: "files.fail.denied", unreachable: "files.fail.unreachable",
};

export function failureText(value, failure, tr) {
  if (value === "copy" || value === "paste") {
    const reason = failure?.reason;
    if (reason === "partial") return tr("files.fail.clipboardPartial", { held: failure.held, written: failure.written });
    if (reason === "exists" && failure.at) return tr("files.fail.exists", { name: baseOf(failure.at) });
    if (Object.hasOwn(CLIPBOARD_REASONS, reason)) return tr(CLIPBOARD_REASONS[reason]);
  } else if (OPENINGS.has(failure?.reason)) return openFailureText(failure, tr);
  if (value === "history" && Object.hasOwn(HISTORY_REASONS, failure?.reason)) return tr(HISTORY_REASONS[failure.reason]);
  return tr("files.fail.failed", { detail: failure?.detail || `${tr(ACTIONS[value]?.key ?? value)}: ${failure?.reason ?? "?"}` });
}
