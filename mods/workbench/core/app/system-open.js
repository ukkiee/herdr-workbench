// What this computer's own apps do with a file or an address the side viewer or the Files
// panel hands them, by the window's platform (herdr window().platform: "macos" | "linux" |
// "windows"; null with no window, as under `herdr-app check`). The commands run on this
// computer, so a file on another machine is never handed to them (machine.js headerActions,
// view-files.js).
//
//   systemOpen(kind, target, platform) → how to open `target`, or null when the platform has
//   no way for it:
//     { argv: [command, ...args] }  a command for exec
//     { url }                       for cx.open_url, the window's own opener
//   kind: "app"      a file in its default app        macOS `open`, Linux `xdg-open`
//         "reveal"   a file shown in the file manager  macOS `open -R` (Finder)
//         "address"  a web or mail address            macOS `open`, Linux `xdg-open`,
//                                                     Windows cx.open_url (http and https only)
//   A kind not listed throws.
//   canOpen(kind, platform) → whether the platform has a way for `kind` at all: the buttons
//   and menu items that would use it are left out without one.
//   linkOpening(step, platform) → what the viewer does with a "system" or "reveal" step of
//   links.js linkAction: systemOpen's way, or { unshown: target } when there is none, which
//   the viewer announces as a file it can't show (links.js unshownNotice).
//   runOpening(way, { exec, openUrl }) → Promise of how carrying out `way` went: { ok: true },
//   or a failure the caller tells the person of: the viewer in a notification
//   (openFailedNotice), the Files panel in its error strip, each with what the command or the
//   opener said first.
//
// Linux has no command that every desktop answers to show a file in its folder, so "reveal" is
// macOS's alone. Windows gets no file commands: the viewer reads this computer's files with
// `sh`, which Windows lacks, so a file there never shows; an address in a document from
// another machine still opens, through the window, which takes http and https only.

import { wordsOf } from "../i18n/i18n.js";

const WAYS = new Map([
  ["macos", { app: ["open"], reveal: ["open", "-R"], address: ["open"] }],
  ["linux", { app: ["xdg-open"], reveal: null, address: ["xdg-open"] }],
  ["windows", { app: null, reveal: null, address: "open_url" }],
]);
const KINDS = ["app", "reveal", "address"];
const WEB = /^https?:\/\/[^/\s]/i;

function wayOf(kind, platform) {
  if (!KINDS.includes(kind)) throw new Error(`system-open: no kind "${kind}"`);
  return WAYS.get(platform)?.[kind] ?? null;
}

export function systemOpen(kind, target, platform) {
  const way = wayOf(kind, platform);
  if (!way || typeof target !== "string" || !target) return null;
  if (way === "open_url") return WEB.test(target) ? { url: target } : null;
  return { argv: [...way, target] };
}

export const canOpen = (kind, platform) => Boolean(wayOf(kind, platform));

export function linkOpening(step, platform) {
  if (step?.action === "system") return systemOpen("address", step.url, platform) ?? { unshown: step.url };
  if (step?.action === "reveal") return systemOpen("reveal", step.file, platform) ?? { unshown: step.file };
  throw new Error(`system-open: linkOpening takes a "system" or "reveal" step, not "${step?.action}"`);
}

// The first line of what a failure said, trimmed: "" when it said nothing.
const firstLine = (text) => String(text ?? "").trim().split("\n")[0].trim();

// runOpening(way, { exec, openUrl }) carries out a way systemOpen gave and resolves how it went:
//   { ok: true }
//   { ok: false, reason: "unstarted", program, detail }  exec refused to start the command (no
//     such program on this computer, or not allowed to run it); detail: its words
//   { ok: false, reason: "exit", program, code, detail }  the command ended with a nonzero code;
//     detail: the first line of its stderr, else of its stdout, "" when it wrote neither
//   { ok: false, reason: "refused", detail }  the window's opener threw (cx.open_url takes only
//     an absolute http or https address with a host); detail: its words
// It never rejects. A url way calls openUrl before the first await, so a caller that must
// call cx.open_url inside a click still does.
//   exec(program, args): Herdr's exec; openUrl(url): the click's cx.open_url
export async function runOpening(way, { exec, openUrl }) {
  if (way?.url) {
    try {
      openUrl(way.url);
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: "refused", detail: firstLine(error?.message ?? error) };
    }
  }
  if (!Array.isArray(way?.argv) || !way.argv.length) throw new Error("system-open: runOpening takes a way systemOpen gave");
  const [program, ...args] = way.argv;
  let result;
  try {
    result = await exec(program, args);
  } catch (error) {
    return { ok: false, reason: "unstarted", program, detail: firstLine(error?.message ?? error) };
  }
  if (result?.code === 0) return { ok: true };
  return { ok: false, reason: "exit", program, code: result?.code ?? null, detail: firstLine(result?.stderr) || firstLine(result?.stdout) };
}

// openFailureText(failure, tr) → the words for a failed runOpening: what the command or the
// opener said, else what went wrong in this screen's language (tr, i18n.js).
export function openFailureText(failure, tr) {
  const words = wordsOf(tr);
  if (failure.detail) return failure.detail;
  if (failure.reason === "unstarted") return words("alerts.openUnstarted", { program: failure.program });
  if (failure.reason === "exit") return words("alerts.openExited", { program: failure.program, code: failure.code ?? "?" });
  return words("alerts.openRefused");
}

// The title of each kind of opening's failure.
const FAILED_TITLES = { app: "alerts.openFailedTitle", reveal: "alerts.revealFailedTitle", address: "alerts.addressFailedTitle" };

// openFailedNotice(kind, failure, tr) → the notify() that says a "app", "reveal" or "address"
// opening failed (runOpening's failure), worded by tr (i18n.js). A kind not listed throws.
export function openFailedNotice(kind, failure, tr) {
  const title = FAILED_TITLES[kind];
  if (!title) throw new Error(`system-open: no kind "${kind}"`);
  return { title: wordsOf(tr)(title), body: openFailureText(failure, tr), level: "warning" };
}
