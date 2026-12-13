// What a cmd-click on a terminal link opens in the side viewer. No Herdr imports, so it runs
// under `node --test`; link.js asks Herdr what this module works out.
//
// link.js uses them in this order:
//   linkOpening(source, panes) -> { conversation, space } | null
//     the clicked conversation's pane address (null for a layout's terminal block, which has
//     no pane) and its space value (machine.js); null: no space, so it passes on
//   wantsHome(link) -> boolean
//     whether resolving the link needs the machine's home: a ~ path Herdr left unresolved
//   uriHost(link) -> string | null
//     the host a raw file URI names when it is not this machine's by its form (empty or
//     localhost); link.js then asks the terminal's machine for its host name
//   linkFile({ link, cwd, home, host, groups }) -> { file } | { reason, path, host? }
//     the absolute path of a file the viewer can show, or why the click passes on
//   clickOutcome(target, { there, probe }) -> { file } | { reason, path }
//     linkFile's answer once its path was looked for on the terminal's machine: a file
//     with a view by an existence check, one with none by the probe of its first bytes
//   placeOf(link) -> { line, column }
//     where the editor pane puts the cursor: the line and column Herdr read after the path
//   opensElsewhere({ link, machine, handlers }) -> boolean
//     whether a click passed on can still open somewhere; when not, link.js shows
//   passNotice(pass, tr) -> the notify() that says why nothing opened
//   LINK_PATTERN
//     the Rust regex of mod.json's link rule: every file path
import { resolved, pathOf } from "./path-picker.js";
import { viewOf, textViewOf } from "../domain/views.js";
import { unshownNotice } from "../domain/links.js";
import { spaceValue } from "./machine.js";
import { popupFailedNotice } from "./viewer-popup.js";
import { wordsOf } from "../i18n/i18n.js";
import { MOD } from "../ports/mod-name.js";

// The clicked conversation as { conversation, space }. `source` is the click's source
// ({ pane, machine, space, ... }); `panes` is Herdr's panes(). The "viewer in this tab"
// check and a popup's keep beside start from a listed pane: the source's id as it is, else, for a remote
// terminal, under its machine's prefix. A click from no listed pane keeps the space only.
export function linkOpening(source, panes) {
  const space = spaceValue(source?.space);
  if (!space) return null;
  const id = typeof source.pane === "string" && source.pane ? source.pane : null;
  const listed = panes ?? [];
  const pane = id && (listed.find((p) => p.pane === id) ?? (source.machine ? listed.find((p) => p.pane === `${source.machine}/${id}`) : null));
  return { conversation: pane ? pane.pane : null, space };
}

// Herdr gives `link.path` only for a local path it resolved. Anything else comes as `raw`,
// the text clicked, and a `~` in it needs the home of the machine the terminal runs on.
export function wantsHome(link) {
  return !link?.path && String(link?.raw ?? "").includes("~/");
}

// A raw file URI (an OSC 8 link): file:/path, file:///path or file://host/path, any case.
const FILE_URI = /^file:(?:\/\/([^/]*))?(\/[^?#]*)/i;

export function uriHost(link) {
  if (link?.path) return null;
  const host = String(link?.raw ?? "").match(FILE_URI)?.[1];
  return host && host.toLowerCase() !== "localhost" ? host : null;
}

// The file a click on `link` ({ kind, raw, path }) opens, as { file }, or why it opens none,
// as { reason, path }:
//   "noPath"     the clicked word reads as no path ("plan.md-v2"); path: that word
//   "noFolder"   a relative path with no `cwd` or a ~ path with no `home`; path: that path
//   "otherHost"  a file URI naming another machine, `host`; path: the URI
//   "unshown"    a file the viewer has no view for ("a.md.bak"); path: it
// A raw file URI gives its path when its host is the terminal's machine: none, localhost
// or `host`, that machine's host name (null when unknown). Plain text is the path up to the
// first space: a path Herdr could not resolve may come with the words after it
// ("plan.md 파일."). That word is read as the path picker reads one (path-picker.js pathOf):
// backticks around it, a line number and what follows when it holds no ASCII letter, digit,
// _ or / fall away, so punctuation and a particle stuck to the end go ("plan.md를",
// "plan.md에서."), while "plan.md-v2" is no path. A relative path is taken from `cwd`, the
// clicked terminal's folder.
//   home: the machine's home or null; groups: extensions.json
export function linkFile({ link, cwd, home, host = null, groups }) {
  if (link?.kind !== "file") return { reason: "noPath", path: String(link?.raw ?? "") };
  const found = link.path ? { file: link.path } : fromRaw(String(link.raw ?? ""), cwd ?? null, home ?? null, host);
  if (!found.file) return found;
  return viewOf(found.file, groups) ? found : { reason: "unshown", path: found.file };
}

// What a click opens once linkFile's `target` was looked for on the terminal's machine. A
// file with a view opens when `there` is true (the existence check found a file at its path).
// A file with no listed view ("unshown") is known by its `probe` (file-probe.js readProbe):
// it opens in the code view when its first bytes read as text (views.js textViewOf), else it
// passes as "unshown". A path that is not there passes as "missing", which says more than its
// kind would; any other target passes for linkFile's reason.
export function clickOutcome(target, { there = false, probe = null } = {}) {
  if (target.file) return there ? target : { reason: "missing", path: target.file };
  if (target.reason !== "unshown") return target;
  if (!probe?.found) return { reason: "missing", path: target.path };
  return textViewOf(probe) ? { file: target.path } : target;
}

// Where a click on `link` puts the cursor, as request.js openingOf takes it: { line, column },
// 1-based, from Herdr's `link.line` and `link.column` ("src/app.ts:42:7" gives 42 and 7). A
// value that is no whole number of 1 or more is none (null), and a column without a line is
// none: the file still opens, at the place it was.
export function placeOf(link) {
  const whole = (value) => (Number.isInteger(value) && value >= 1 ? value : null);
  const line = whole(link?.line);
  return { line, column: line === null ? null : whole(link?.column) };
}

// Whether a click the handler passes on can still open: a mod after this one in the layout's
// `handlers` (its root link_handlers) may take it, and on this Mac (`machine` null) Herdr
// opens a path it resolved (`link.path`) in the file's default app. Any other click passed
// on ends in nothing, so the handler says why (passNotice).
export function opensElsewhere({ link, machine, handlers }) {
  const list = Array.isArray(handlers) ? handlers : [];
  const at = list.indexOf(MOD);
  if (at >= 0 && at < list.length - 1) return true;
  return machine === null && typeof link?.path === "string" && link.path !== "";
}

// The notify() that says why a click opened nothing, worded by tr (i18n.js). `pass` is
// clickOutcome's { reason, path, host } with the terminal's `machine` (null: this Mac), or one
// of link.js's own:
//   "unreachable"  `machine` cannot be reached
//   "windows"      `machine` runs Windows
//   "popup"        Herdr refused the viewer popup; `error` says how
//   "failed"       anything else on the way; `error` says what
// Any other reason throws: it is a mistake in the handler, not a click to explain.
export function passNotice({ reason, path = null, host = null, machine = null, error = null }, tr) {
  const words = wordsOf(tr);
  const notice = (title, body) => (body ? { title, body, level: "warning" } : { title, level: "warning" });
  switch (reason) {
    case "noPath":
      return notice(words("alerts.noPathTitle"), words("alerts.noPathBody", { word: path }));
    case "noFolder":
      return notice(words("alerts.openFailedTitle"), words("alerts.noFolder", { path }));
    case "otherHost":
      return notice(words("alerts.openFailedTitle"), words("alerts.otherHost", { host, path }));
    case "unshown":
      return unshownNotice(path, tr);
    case "missing":
      return notice(machine ? words("alerts.missingOn", { machine }) : words("alerts.missing"), path);
    case "unreachable":
      return notice(words("alerts.unreachable", { machine }));
    case "windows":
      return notice(words("body.windows"));
    case "popup":
      return popupFailedNotice(error, tr);
    case "failed":
      return notice(words("alerts.openFailedTitle"), firstLine(error));
    default:
      throw new Error(`no notice for a click passed on as ${String(reason)}`);
  }
}

const firstLine = (error) => String(error?.error?.message ?? error?.message ?? error ?? "").split("\n")[0] || null;

function fromRaw(raw, cwd, home, host) {
  const uri = raw.match(FILE_URI);
  if (uri) {
    const named = uri[1] ?? "";
    const here = !named || named.toLowerCase() === "localhost" || (host !== null && named.toLowerCase() === host.toLowerCase());
    if (!here) return { reason: "otherHost", path: raw, host: named };
    try {
      return { file: decodeURIComponent(uri[2]) };
    } catch {
      return { reason: "noPath", path: raw };
    }
  }
  const word = raw.trim().split(/\s/, 1)[0];
  const path = pathOf(word.replace(/^`/, ""));
  if (!path) return { reason: "noPath", path: word };
  const file = resolved(path, cwd, home);
  return file ? { file } : { reason: "noFolder", path };
}

// The link rule's pattern: any file path at all. Herdr runs it as a Rust regex search on the
// path; which clicks open is decided here (linkFile, clickOutcome), by the listed extensions
// and then by the file's first bytes, so a text file of any extension can open.
export const LINK_PATTERN = ".";
