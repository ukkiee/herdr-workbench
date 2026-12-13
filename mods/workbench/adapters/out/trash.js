// This Mac's Trash: a file or a folder moved there by /usr/bin/trash (macOS 15 or later), the
// Files panel's Move to Trash. No herdr import: the caller passes Herdr's exec, so node tests the
// argv and the reading of the answer (trash.test.mjs) without ever running trash, which would
// fill the person's Trash.
//
//   TRASH                      the program's path
//   trashArgs(path) → argv     -s, so trash ends with an error when the move fails, then the path.
//                              Only an absolute path, so a name starting with "-" is never read
//                              as an option; anything else (a relative path, "/", NUL) throws.
//   moveToTrash(exec, path) → Promise of { ok: true } or { ok: false, reason, detail? }; it
//   rejects only with trashArgs' TypeError, before exec runs:
//     "noTrash"    exec could not start the program: no /usr/bin/trash (before macOS 15)
//     "unstarted"  exec refused for another reason; detail: its words
//     "missing"    trash's error is NSCocoaErrorDomain Code=4: the entry is not there
//     "denied"     trash's error is NSCocoaErrorDomain Code=513: no permission to move it
//                  (both as file-ops.js REASONS names them, so the dialog shows the same words)
//     "failed"     trash ended with another code than 0; detail: the words its error quotes, else
//                  the first line it wrote, else "exit <code>"
//   Another machine's files never come here: the program and the Trash are this Mac's
//   (file-menus.js shows Move to Trash only for this computer's files in a macOS window).

export const TRASH = "/usr/bin/trash";

// Herdr's words for a program that is not there (docs/herdr-mod-platform.md): without a cwd,
// the os error 2 is about the program alone.
const NOT_THERE = "cannot run " + TRASH + ": No such file or directory (os error 2)";

// A folder on a slow disk may take a while; exec's own limit is 30 s.
const TIMEOUT_MS = 120_000;

const firstLine = (text) => String(text ?? "").trim().split("\n")[0].trim();

// trash -s writes one log line for a failed move, and its exit code is the same for an entry that
// is not there and one it may not move, so the line tells them apart:
//   <time> trash[<pid>] # Error attempting to move <path> to the trash folder, Error
//   Domain=NSCocoaErrorDomain Code=<n> "<description>" UserInfo={… an inner Error Domain=…}
// (docs/herdr-mod-platform.md). Only the first Error Domain= after the path is trash's own; the
// inner one is the OS status under it. Code 4 and 513 have words of their own in the dialog; for
// another code only the quoted description is worth showing, not the time, pid and path around it.
const COCOA_REASONS = new Map([[4, "missing"], [513, "denied"]]);
const COCOA_ERROR = /Error Domain=NSCocoaErrorDomain Code=(-?\d+)(?: "(.*?)" UserInfo=)?/;

function failureOf(line, path) {
  const at = line.indexOf(path);
  const said = COCOA_ERROR.exec(at < 0 ? line : line.slice(at + path.length));
  const reason = said && COCOA_REASONS.get(Number(said[1]));
  if (reason) return { ok: false, reason };
  return { ok: false, reason: "failed", detail: said?.[2] || line };
}

export function trashArgs(path) {
  if (typeof path !== "string" || !path.startsWith("/") || path.includes("\0") || /^\/+$/.test(path)) {
    throw new TypeError(`trash: not an absolute path to a file or folder: ${JSON.stringify(path)}`);
  }
  return ["-s", path];
}

export async function moveToTrash(exec, path) {
  const args = trashArgs(path);
  let answer;
  try {
    answer = await exec(TRASH, args, { timeout: TIMEOUT_MS });
  } catch (error) {
    const detail = String(error?.message ?? error);
    if (detail.includes(NOT_THERE)) return { ok: false, reason: "noTrash" };
    return { ok: false, reason: "unstarted", detail };
  }
  if (answer?.code === 0) return { ok: true };
  const line = firstLine(answer?.stderr) || firstLine(answer?.stdout);
  if (!line) return { ok: false, reason: "failed", detail: `exit ${answer?.code}` };
  return failureOf(line, args[1]);
}
