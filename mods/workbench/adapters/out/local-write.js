// Saving a file on this computer (file-access.js): Herdr's writeTextFile, which compares and
// writes in one step, after a look at the file's own permission. writeTextFile puts a new file
// in the old one's place, which only the folder's permission governs, so a file the user cannot
// write (mode 444) would be written over: it is refused first, as on another machine
// (machine.js NOT_WRITABLE). A look that gives no answer writes nothing either. A Windows
// window has no `sh` to ask, so there the file is written without the look. Takes Herdr's calls
// as an argument, so node tests it with real files.
//   host: { exec, readTextFile, writeTextFile }
import { NOT_WRITABLE, writableOf } from "../../core/app/machine.js";
import { refusalOf, refusalFailureOf } from "../../core/ports/write-refusal.js";

// writeLocal(host, path, text, expected, { platform }) → Promise, never rejecting, of
// { saved: true }; { saved: false, disk } when the file no longer holds `expected` (disk: its
// text now, null when gone), nothing written; or { saved: false, failure } (edit-state.js
// writeFailed), { reason: "permission" } for a file there the user cannot write and
// { reason: "unchecked" } when the look could not tell (exec rejected, or an exit other than
// 0 and 1).
//   platform: the window's platform (herdr window().platform), null when not known
export async function writeLocal(host, path, text, expected, { platform = null } = {}) {
  if (platform !== "windows") {
    let answer;
    try {
      answer = writableOf(await host.exec("sh", ["-c", NOT_WRITABLE, "sh", path]));
    } catch {
      answer = "unknown";
    }
    if (answer === "locked") return { saved: false, failure: { reason: "permission" } };
    if (answer === "unknown") return { saved: false, failure: { reason: "unchecked" } };
  }
  // writeTextFile refuses when the file no longer holds `expected`, and says the same when the
  // file is gone, so the file is read again to tell the two apart.
  try {
    await host.writeTextFile(path, text, expected);
    return { saved: true };
  } catch (error) {
    if (refusalOf(error) !== "changed") return { saved: false, failure: refusalFailureOf(error) };
  }
  try {
    return { saved: false, disk: await host.readTextFile(path) };
  } catch (error) {
    return { saved: false, failure: refusalFailureOf(error) };
  }
}
