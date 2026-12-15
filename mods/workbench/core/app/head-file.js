// A file as HEAD has it: the text a file's changed lines are measured against, and the commit
// HEAD is on, which tells a reader when to read it again. Takes the git runner, so bun tests it
// against real repositories (head-file.test.mjs).

import { ASK_IN_C, outsideRepo } from "../ports/git-port.js";
import { headCommit } from "./git-branch.js";

const LITERAL = "--literal-pathspecs";
// The most UTF-8 bytes one UTF-16 unit of the text can take: a blob more bytes than this many
// times the limit is past it without being read.
const BYTES_PER_UNIT = 3;

// readHead(git, root) → { ok: true, hash } | { ok: false, outside, err }
//   hash: the commit HEAD is on, null in a repository without commits yet. outside: `root` is
//   in no repository, told by git's words in C (ASK_IN_C), never by the person's language.
export async function readHead(git, root) {
  const r = await headCommit(git, root, { env: ASK_IN_C });
  if (r.ok) return { ok: true, hash: r.hash };
  return { ok: false, outside: outsideRepo(r), err: r.err };
}

// headMoved(known, read) → whether `read` (readHead's) names another commit than `known`
//   (a hash, or null for none yet). A read that failed says nothing about HEAD.
export function headMoved(known, read) {
  return Boolean(read?.ok) && read.hash !== known;
}

// readHeadFile(git, root, path, { limit? }) → one of
//   { state: "text", text, head }   the file's content in HEAD, as git stores it: with
//                                   core.autocrlf the blob's line ends are LF while the
//                                   working file's are CRLF
//   { state: "none", head }         HEAD has no file at `path`: a new file, the new name of a
//                                   git mv, a folder; also a symbolic link or a submodule,
//                                   whose blob is no text the file's lines can be measured against
//   { state: "converted", head }    checkout writes the file other than the blob holds: the
//                                   path has the ident, filter (Git LFS's among them) or
//                                   working-tree-encoding attribute, so the blob's lines aren't
//                                   the working file's to measure against or roll back to
//   { state: "binary", head }       a NUL byte in it
//   { state: "notUtf8", head }      U+FFFD in it: bytes that aren't UTF-8 come back as that mark,
//                                   which a blob holding the mark itself can't be told from, so
//                                   the text may not be what HEAD holds
//   { state: "large", head }        more than `limit` UTF-16 units (the editor's count). A blob
//                                   far past it is told by its size, unread, before binary is looked for
//   { state: "nocommit" }           HEAD names no commit yet
//   { state: "outside" }            `root` is in no repository
//   { state: "failed", err }        git could not be asked, or failed otherwise
//   head: the commit HEAD was on when read, for headMoved.
//   root: the repository's root. path: the file's from the root, folders split by "/".
//   limit: positive, Infinity by default; the caller's, as the editor's cap lives with the screens.
export async function readHeadFile(git, root, path, { limit = Infinity } = {}) {
  if (typeof path !== "string" || path === "" || path.startsWith("/")) throw new TypeError(`readHeadFile: a path under the root, got ${JSON.stringify(path)}`);
  if (typeof limit !== "number" || !(limit > 0)) throw new TypeError(`readHeadFile: a positive limit, got ${JSON.stringify(limit)}`);
  const at = await readHead(git, root);
  if (!at.ok) return at.outside ? { state: "outside" } : { state: "failed", err: at.err };
  const head = at.hash;
  if (head === null) return { state: "nocommit" };
  // The entry first, from the commit just read: a blob's id and size, and whether it is one.
  // Asking `head:path` alone would tell a missing path only by git's words.
  const listed = await git.read(root, [LITERAL, "ls-tree", "-z", "-l", head, "--", path]);
  if (!listed.ok) return { state: "failed", err: listed.err };
  const entry = entryOf(listed.out, path);
  if (!entry || entry.type !== "blob" || entry.mode === "120000") return { state: "none", head };
  const attrs = await checkoutConverts(git, root, path);
  if (!attrs.ok) return { state: "failed", err: attrs.err };
  if (attrs.converts) return { state: "converted", head };
  if (entry.size > limit * BYTES_PER_UNIT) return { state: "large", head };
  const r = await git.read(root, ["cat-file", "blob", entry.object]);
  if (!r.ok) return { state: "failed", err: r.err };
  if (r.out.includes("\0")) return { state: "binary", head };
  if (r.out.includes("\uFFFD")) return { state: "notUtf8", head };
  if (r.out.length > limit) return { state: "large", head };
  return { state: "text", text: r.out, head };
}

// The attributes that make checkout write other than the blob beyond line ends (text and eol,
// which the caller leaves out). Any value but unspecified or unset counts: a filter naming a
// driver this machine hasn't configured may still run where the file was checked out, and
// running a smudge filter here to see could fetch over the network or run another program.
const CONVERTING = ["ident", "filter", "working-tree-encoding"];

// checkoutConverts(git, root, path) → { ok: true, converts } | { ok: false, err }
//   converts: the attributes as they are now give `path` (from `root`, with "/") one of
//   CONVERTING, so checkout writes the file other than its blob ("converted" above).
//   Not ok: git could not be asked.
export async function checkoutConverts(git, root, path) {
  const r = await git.read(root, ["check-attr", "-z", ...CONVERTING, "--", path]);
  return r.ok ? { ok: true, converts: converts(r.out) } : { ok: false, err: r.err };
}

// Whether `check-attr -z` output, "<path>\0<attribute>\0<value>\0" each, sets any of them.
function converts(out) {
  const fields = out.split("\0");
  for (let i = 0; i + 2 < fields.length; i += 3) {
    if (fields[i + 2] !== "unspecified" && fields[i + 2] !== "unset") return true;
  }
  return false;
}

// The entry of `ls-tree -z -l` output named `path` exactly: "<mode> <type> <object> <size>\t<path>\0"
// each, the size padded with spaces and "-" for what is no blob.
function entryOf(out, path) {
  for (const record of out.split("\0")) {
    const tab = record.indexOf("\t");
    if (tab < 0 || record.slice(tab + 1) !== path) continue;
    const [mode, type, object, size] = record.slice(0, tab).split(/ +/);
    return { mode, type, object, size: Number(size) };
  }
  return null;
}
