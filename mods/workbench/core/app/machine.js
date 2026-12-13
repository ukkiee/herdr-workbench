// The viewer's machine: the computer its space lives on, whose files it shows. No Herdr
// imports, so it runs under `node --test`; file-access.js runs what this module works out.
//
// Whoever opens a viewer (open-beside.js, "Open in a new tab") puts the space
// value in its props: the space id without its `<machine>/` prefix. The machine's name is
// never put there (ADR 0006), so the viewer finds its space in spaces() and takes its
// `machine`. A viewer without the value is on this Mac; one whose space is not listed yet
// waits for it.
// It also holds the commands file-access.js asks a machine (which paths are files, its
// home, how to run `hc`) and reads their answers.
import { canOpen } from "./system-open.js";

// The props value for the space `id` (spaces()[i].id or focused().space), or null.
export function spaceValue(id) {
  if (typeof id !== "string") return null;
  const value = id.slice(id.lastIndexOf("/") + 1);
  return value || null;
}

// The machine of the viewer whose props are `props`, as { machine, remote, unlisted? }:
// machine is the space's `machine` (null: this Mac). `spaces` is Herdr's spaces(). A remote
// space's id has the machine prefix the value lacks, so its id ends with `/<value>`.
// `unlisted`: the props have a space value that no listed space has, as while Herdr has not
// listed a remote space yet after a restart. The space may be another machine's, so such a
// viewer reads and saves nothing until it is listed (machine stays null, remote false).
export function machineOf(props, spaces) {
  const value = props?.space;
  if (typeof value !== "string" || !value) return { machine: null, remote: false };
  const space = (spaces ?? []).find((s) => s.id === value || s.id.endsWith(`/${value}`));
  if (!space) return { machine: null, remote: false, unlisted: true };
  const machine = space.machine ?? null;
  return { machine, remote: machine !== null };
}

// The address on this screen of `value`, a pane id the viewer whose props are `props` keeps
// without its machine prefix (spaceValue does the same to pane ids): this Mac's as it is, a
// remote one under the prefix this screen gives that machine, which the viewer's space id
// shows. Null when `value` is none or the space is not listed yet.
//   spaces: Herdr's spaces()
export function addressOf(value, props, spaces) {
  if (typeof value !== "string" || !value) return null;
  const space = props?.space;
  if (typeof space !== "string" || !space) return value;
  const listed = (spaces ?? []).find((s) => s.id === space || s.id.endsWith(`/${space}`));
  if (!listed) return null;
  return `${listed.id.slice(0, listed.id.length - space.length)}${value}`;
}

// Run as `sh -c EXISTS sh <path>...` on the machine. It answers with the 1-based places of
// the paths that are files (symbolic links followed), one per line, so no path has to be
// printed back, whatever characters it holds.
export const EXISTS = 'i=0; for p; do i=$((i+1)); [ -f "$p" ] && echo "$i"; done; exit 0';

// EXISTS's answer for `paths` as the paths that are files, in the order asked.
export function existingOf(paths, stdout) {
  const places = new Set(String(stdout ?? "").split("\n").map(Number));
  return paths.filter((_path, i) => places.has(i + 1));
}

// Run as `sh -c HOME_FOLDER sh` on the machine: its home folder.
export const HOME_FOLDER = 'printf "%s\\n" "$HOME"';

// HOME_FOLDER's answer as the home folder, or null when it is no absolute path.
export function homeOf(stdout) {
  const home = String(stdout ?? "").replace(/\n$/, "");
  return home.startsWith("/") && !home.includes("\n") ? home : null;
}

// Run as `sh -c NOT_WRITABLE sh <path>` on the machine before a save: exits 0 when the file is
// there and the user cannot write it. `hc file write` replaces a file with a new one, which
// only the folder's permission governs, so a read-only file would be written over.
export const NOT_WRITABLE = 'test -e "$1" && ! test -w "$1"';

// NOT_WRITABLE's answer ({ code }, as exec gives it) as "locked" (exit 0), "writable" (exit 1:
// writable, or not there yet) or "unknown" (any other exit, as when `sh` is missing: 127).
// An unknown answer writes nothing, as the write would replace a file that may be locked.
export function writableOf(answer) {
  if (answer?.code === 0) return "locked";
  if (answer?.code === 1) return "writable";
  return "unknown";
}

// A shell fragment that puts the path of this Mac's `hc` in $hc: the one on PATH, else
// ~/.local/bin/hc, where herdr-core installs it. An app opened from Finder may run commands
// with a PATH that lacks ~/.local/bin. A command that needs a redirection starts with it.
export const FIND_HC = 'hc=$(command -v hc) || hc="$HOME/.local/bin/hc"';

// Whether "Open in the default app" (kind "app") or "Show in Finder" (kind "reveal") can be
// done for a file: they act on this computer, where a remote file is not, and only where the
// window's `platform` has a way to do it (system-open.js canOpen). The header (headerActions)
// and the file menus (file-menus.js) both ask this, so they never disagree.
export function systemOpens(kind, { remote, platform }) {
  return !remote && canOpen(kind, platform);
}

// The header's actions, left to right (header.js). "Open in the default app" and "Show in
// Finder" are there where systemOpens says they can be done.
// `newTab`: whether the content can open in a tab (views.js opensInTab).
// `beside`, `close`: those features of the viewer's kind (viewer-popup.js featuresOf); close
// ends the header with ×.
// `diff`: whether the file has a diff to show (a Files panel popup's file with a git mark);
// it starts the header with "Diff", as the Diff popup it opens sits over the same window.
// `conversation`: the viewer's conversation, or null; only with one does the beside feature
// start the header with "keep beside", which splits that conversation's pane.
export function headerActions({ remote, newTab, beside = false, close = false, conversation = null, platform = null, diff = false }) {
  return [
    ...(diff ? ["diff"] : []),
    ...(beside && conversation ? ["beside"] : []), ...(newTab ? ["newTab"] : []),
    ...(systemOpens("app", { remote, platform }) ? ["defaultApp"] : []),
    ...(systemOpens("reveal", { remote, platform }) ? ["finder"] : []),
    ...(close ? ["close"] : []),
  ];
}
