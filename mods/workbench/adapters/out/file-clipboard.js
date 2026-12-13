// This Mac's file clipboard, the one Finder's Copy and Paste use: absolute paths put there as
// file URLs, and the file URLs read back as paths, by osascript's JavaScript (AppKit's
// NSPasteboard). No herdr import: the caller passes Herdr's exec, so node tests the argv, the
// reading of the answers and the retry (file-clipboard.test.mjs) without touching the
// clipboard, which would replace what the person copied. docs/herdr-mod-platform.md has what was
// measured (no prompt, about 0.1 s per run, Finder pastes these and its own copies read back).
//
//   OSASCRIPT                        the program's path
//   WRITE, READ                      the two scripts; each takes its input as osascript's
//                                    arguments, never inside its text
//   writeFiles(exec, paths) → Promise of { ok: true } or { ok: false, reason, detail? }
//     paths: absolute paths, at least one; anything else throws before exec runs.
//     The clipboard is read back after the write. When it does not hold the written paths, in
//     order and nothing else, the write is made once more; a second miss is "partial".
//   readFiles(exec) → Promise of { ok: true, paths } (at least one) or { ok: false, reason, detail? }
//     paths: the file URLs on the clipboard as paths, in order. Any other content (text, a web
//     URL) is left out; a clipboard with none is "empty".
//   reason:
//     "noOsascript"  exec could not start the program: no /usr/bin/osascript (not macOS)
//     "unstarted"    exec refused for another reason; detail: its words
//     "failed"       osascript ended with another code than 0, or answered something the script
//                    does not print; detail: its first line, else "exit <code>"
//     "empty"        (readFiles) the clipboard holds no file
//     "partial"      (writeFiles) after two writes the clipboard still held other files than
//                    written; held: how many of the written paths it holds, written: how many
//                    were written
//   Another machine's files never come here: the clipboard is this Mac's (file-menus.js shows
//   Copy and Paste only for this computer's files in a macOS window).

export const OSASCRIPT = "/usr/bin/osascript";

// Herdr's words for a program that is not there (docs/herdr-mod-platform.md).
const NOT_THERE = "cannot run " + OSASCRIPT + ": No such file or directory (os error 2)";

// One run took about 0.1 s; exec's own limit is 30 s.
const TIMEOUT_MS = 10_000;

// clearContents first: writeObjects adds to what the clipboard holds, and Finder pastes every
// item. A write that answers true has still been seen to leave only the first file, hence the
// read back in writeFiles.
export const WRITE = `ObjC.import("AppKit");
function run(argv) {
  const pb = $.NSPasteboard.generalPasteboard;
  pb.clearContents;
  return pb.writeObjects($(argv.map((p) => $.NSURL.fileURLWithPath(p)))) ? "written" : "refused";
}`;

// File URLs only: NSPasteboardURLReadingFileURLsOnlyKey leaves out web URLs.
export const READ = `ObjC.import("AppKit");
function run() {
  const pb = $.NSPasteboard.generalPasteboard;
  const only = $.NSDictionary.dictionaryWithObjectForKey($.NSNumber.numberWithBool(true), $.NSPasteboardURLReadingFileURLsOnlyKey);
  const urls = pb.readObjectsForClassesOptions($([$.NSURL]), only);
  const paths = [];
  if (!urls.isNil()) for (let i = 0; i < urls.count; i++) paths.push(urls.objectAtIndex(i).path.js);
  return JSON.stringify(paths);
}`;

const firstLine = (text) => String(text ?? "").trim().split("\n")[0].trim();

// osascript's answer as { out } (what the script returned, osascript's newline dropped), or a
// failure.
async function osascript(exec, script, args) {
  let answer;
  try {
    answer = await exec(OSASCRIPT, ["-l", "JavaScript", "-e", script, ...args], { timeout: TIMEOUT_MS });
  } catch (error) {
    const detail = String(error?.message ?? error);
    if (detail.includes(NOT_THERE)) return { ok: false, reason: "noOsascript" };
    return { ok: false, reason: "unstarted", detail };
  }
  if (answer?.code !== 0) {
    return { ok: false, reason: "failed", detail: firstLine(answer?.stderr) || firstLine(answer?.stdout) || `exit ${answer?.code}` };
  }
  return { ok: true, out: String(answer.stdout ?? "").replace(/\n$/, "") };
}

function absolutePaths(paths) {
  const fine = Array.isArray(paths) && paths.length > 0
    && paths.every((p) => typeof p === "string" && p.startsWith("/") && !p.includes("\0"));
  if (!fine) throw new TypeError(`file-clipboard: not a list of absolute paths: ${JSON.stringify(paths)}`);
  return paths;
}

export async function readFiles(exec) {
  const r = await osascript(exec, READ, []);
  if (!r.ok) return r;
  let paths;
  try { paths = JSON.parse(r.out); } catch { paths = null; }
  if (!Array.isArray(paths) || !paths.every((p) => typeof p === "string" && p.startsWith("/"))) {
    return { ok: false, reason: "failed", detail: firstLine(r.out) || "no answer" };
  }
  return paths.length ? { ok: true, paths } : { ok: false, reason: "empty" };
}

// NSURL gives a path back in NFD (decomposed Hangul and accents), whatever form was written.
const sameForm = (path) => path.normalize("NFC");

// The clipboard's files now, held against the written ones: { ok: true, same, count } (same:
// the written paths in order and nothing else; count: how many of them it holds), or a
// failure. A clipboard with none holds 0.
async function heldOf(exec, written) {
  const r = await readFiles(exec);
  if (!r.ok) return r.reason === "empty" ? { ok: true, same: false, count: 0 } : r;
  const read = r.paths.map(sameForm);
  const wanted = written.map(sameForm);
  const there = new Set(read);
  return {
    ok: true,
    same: read.length === wanted.length && read.every((p, i) => p === wanted[i]),
    count: wanted.filter((p) => there.has(p)).length,
  };
}

export async function writeFiles(exec, paths) {
  const args = absolutePaths(paths);
  let held = null;
  for (let tries = 0; tries < 2; tries++) {
    const wrote = await osascript(exec, WRITE, args);
    if (!wrote.ok) return wrote;
    if (wrote.out !== "written" && wrote.out !== "refused") return { ok: false, reason: "failed", detail: firstLine(wrote.out) || "no answer" };
    held = await heldOf(exec, args);
    if (!held.ok) return held;
    if (held.same) return { ok: true };
  }
  return { ok: false, reason: "partial", held: held.count, written: args.length };
}
