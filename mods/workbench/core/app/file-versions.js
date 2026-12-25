// Which version of a file a diff shows, and which one is there now, for the Read marks
// (read-marks.js, where a version is described). Both come out of the same git command, a diff
// against HEAD, so an unchanged file gives the same hashes both ways. `git hash-object` doesn't
// for a tracked file: it never reads the index, and git leaves the line endings of a file whose
// index copy has CRLF alone where it would convert any other's.

import { chunks } from "../ports/git-port.js";
import { headCommit } from "./git-branch.js";
import { AS_HEAD, fileKey } from "../domain/read-marks.js";

// A diff's flags that say which versions it is of: the raw list (each file's two modes and HEAD's
// hash) before the patch, whose "index" lines have the working files' hashes, which the raw list
// leaves out. The prefixes and PLAIN_NAMES are what splitRaw knows each file's patch by.
export const WITH_VERSIONS = ["--raw", "--no-abbrev", "-z", "-p", "--full-index", "--src-prefix=a/", "--dst-prefix=b/"];
export const PLAIN_NAMES = ["-c", "core.quotePath=false"];

// Every file is binary to git from this size on: the diff says so in place of the lines, and
// the hashes stay the same.
const NO_LINES = ["-c", "core.bigFileThreshold=1"];
const PLAIN = ["--no-color", "--no-ext-diff", "--no-textconv", "--no-renames", "--submodule=short"];
const LITERAL = "--literal-pathspecs";

const SUBMODULE = "160000";
const HASH = /^[0-9a-f]{40,64}$/;
// git writes a missing side as zeros, for its hash and its mode.
const side = (text) => (/^0+$/.test(text) ? "" : text);

// splitRaw(out) → { files: [{ path, version }], patch }: what a diff made WITH_VERSIONS says of
// each file, and its patch. version: null for a submodule, whose hash says nothing of the files
// changed in it, and for every file when the patch has one the list doesn't.
export function splitRaw(out) {
  const raw = [];
  let at = 0;
  while (out[at] === ":") {
    const meta = out.indexOf("\0", at), end = out.indexOf("\0", meta + 1);
    if (meta < 0 || end < 0) break;
    const [headMode, mode, head, , status] = out.slice(at + 1, meta).split(" ");
    raw.push({ path: out.slice(meta + 1, end), headMode: side(headMode), mode: side(mode), head: side(head), parts: status === "T" ? 2 : 1 });
    at = end + 1;
  }
  if (!raw.length) return { files: [], patch: out };
  const patch = out.slice(out[at] === "\0" ? at + 1 : at);
  const heads = headsOf(patch, raw.reduce((n, one) => n + one.parts, 0));
  let next = 0;
  // The patches come in the list's order. A file has one, or two when it turned into a link or
  // back (the old one deleted, the new one added), or none when nothing but its time or the
  // index's copy of it differs from HEAD.
  const files = raw.map((one) => {
    const line = headerOf(one.path);
    let last = null;
    for (let n = 0; n < one.parts && heads[next]?.line === line; n++) last = heads[next++];
    return { path: one.path, version: one.headMode === SUBMODULE || one.mode === SUBMODULE ? null
      : { head: one.head, headMode: one.headMode, work: last?.now ? side(last.now) : one.head, mode: one.mode } };
  });
  return { files: next === heads.length ? files : files.map(({ path }) => ({ path, version: null })), patch };
}

// The line a file's patch starts with. git puts a name with such a character in quotes.
const ESCAPES = { "\x07": "\\a", "\b": "\\b", "\t": "\\t", "\n": "\\n", "\v": "\\v", "\f": "\\f", "\r": "\\r", '"': '\\"', "\\": "\\\\" };
function headerOf(path) {
  let plain = "";
  for (const c of path) plain += ESCAPES[c] ?? (c < " " || c === "\x7f" ? "\\" + c.charCodeAt(0).toString(8).padStart(3, "0") : c);
  return plain === path ? "diff --git a/" + path + " b/" + path : 'diff --git "a/' + plain + '" "b/' + plain + '"';
}

// The first "most" patches' own lines: { line, now }, the line each starts with and the working
// file's hash of its "index" line (null: it has none, a new mode alone). No further, as a patch can
// be megabytes long. Nothing after a file's first hunk is looked at: a line of the file can say
// anything after its sign.
function headsOf(patch, most) {
  const heads = [];
  let open = false;
  for (let start = 0; start < patch.length && (open || heads.length < most);) {
    let end = patch.indexOf("\n", start);
    if (end < 0) end = patch.length;
    if (patch.startsWith("diff --git ", start)) {
      if (heads.length === most) break;
      heads.push({ line: patch.slice(start, end), now: null }); open = true;
    }
    else if (open && patch.startsWith("@@ ", start)) open = false;
    else if (open && patch.startsWith("index ", start)) {
      heads.at(-1).now = patch.slice(start + 6, end).split(" ")[0].split("..")[1];
      open = false;
    }
    start = end + 1;
  }
  return heads;
}

// One git command for all the files git doesn't track: a first line with a letter for each path
// (l a link, f a file, x one that can be run, - none that can be read), then the hash of each f
// and x. hash-object follows a link, and says nothing of modes. An alias, so that it runs in the
// shell git brings along, on the machine git runs on.
const UNTRACKED = [
  "!f() {",
  'for p; do if [ -L "$p" ]; then printf l; elif [ ! -f "$p" ] || [ ! -r "$p" ]; then printf -- -; elif [ -x "$p" ]; then printf x; else printf f; fi; done; echo;',
  'for p; do if [ ! -L "$p" ] && [ -f "$p" ] && [ -r "$p" ]; then printf "%s\\n" "$p"; fi; done | git hash-object --stdin-paths;',
  "}; f",
].join(" ");
const NAME = "workbench-versions";

// A name that one line of hash-object's stdin can't hold as it is.
const odd = (path) => path.startsWith('"') || path.includes("\n");

// The version of one file git doesn't track, as the Diff reads it (git-diff.js).
async function readAlone(git, root, path) {
  const r = await git.read(root, [...PLAIN_NAMES, "diff", "--no-index", ...PLAIN, ...WITH_VERSIONS, "--", "/dev/null", path]);
  return r.code === 0 || r.code === 1 ? splitRaw(r.out).files[0]?.version ?? null : null;
}

async function readUntracked(git, root, files, out) {
  const alone = files.filter((f) => odd(f.path));
  for (const part of chunks(files.filter((f) => !odd(f.path)).map((f) => f.path))) {
    const r = await git.read(root, ["-c", `alias.${NAME}=${UNTRACKED}`, NAME, ...part]);
    const [kinds = "", ...hashes] = r.out.split("\n");
    if (kinds.length !== part.length) continue;
    let next = 0;
    for (let i = 0; i < part.length; i++) {
      const file = { path: part[i], status: "unversioned" };
      if (kinds[i] === "l") alone.push(file);
      if (kinds[i] !== "f" && kinds[i] !== "x") continue;
      const work = hashes[next++] ?? "";
      if (HASH.test(work)) out.set(file.path, { head: "", headMode: "", work, mode: kinds[i] === "x" ? "100755" : "100644" });
    }
  }
  for (const { path } of alone) {
    const version = await readAlone(git, root, path);
    if (version) out.set(path, version);
  }
  return out;
}

// readVersions(git, root, files) → Map fileKey → version: the files as they are now. A file
// whose version can't be told isn't in it: a submodule, a folder that is a repository of its
// own, a file that can't be read, and every file when git fails.
//   files: [{ status, path }] of the working tree (git-status.js). No files, no git.
//   Nothing is written, under .git either.
export async function readVersions(git, root, files) {
  const versions = new Map();
  const untracked = files.filter((f) => f.status === "unversioned" && !f.path.endsWith("/"));
  const tracked = files.filter((f) => f.status !== "unversioned");
  for (const part of chunks(tracked.map((f) => f.path))) {
    const r = await git.read(root, [...NO_LINES, ...PLAIN_NAMES, LITERAL, "diff", ...PLAIN, ...WITH_VERSIONS, "HEAD", "--", ...part]);
    if (!r.ok) {
      // Without a commit the Diff shows a staged file as one git doesn't track, too.
      const head = await headCommit(git, root);
      if (!head.ok || head.hash !== null) continue;
      const alone = await readUntracked(git, root, tracked, new Map());
      for (const file of tracked) if (alone.has(file.path)) versions.set(fileKey(file), alone.get(file.path));
      break;
    }
    const found = new Map(splitRaw(r.out).files.map((one) => [one.path, one.version]));
    for (const path of part) {
      const version = found.has(path) ? found.get(path) : AS_HEAD;
      if (version) versions.set(fileKey({ status: "tracked", path }), version);
    }
  }
  if (untracked.length) for (const [path, version] of await readUntracked(git, root, untracked, new Map())) versions.set(fileKey({ status: "unversioned", path }), version);
  return versions;
}
