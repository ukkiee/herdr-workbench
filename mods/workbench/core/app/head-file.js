// A file as HEAD has it: the text a file's changed lines are measured against, and the commit
// HEAD is on, which tells a reader when to read it again. Takes the git runner, so bun tests it
// against real repositories (head-file.test.mjs).

import { ASK_IN_C, outsideRepo } from "../ports/git-port.js";
import { headCommit } from "./git-branch.js";

const LITERAL = "--literal-pathspecs";
// A partial clone's git fetches an object it lacks when asked for it: a read here must not go to
// the network or write into the repository. git before 2.45 doesn't know the variable and fetches.
const NO_FETCH = { env: { GIT_NO_LAZY_FETCH: "1" } };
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
//                                   working-tree-encoding attribute, from the working folder's
//                                   .gitattributes or from HEAD's, which the file may have been
//                                   checked out by, so the blob's lines aren't the working
//                                   file's to measure against or roll back to
//   { state: "unfetched", head }    a partial clone that hasn't fetched the blob, or a .gitattributes
//                                   of that commit that may have a rule for the path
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
  // The rules' files are asked for with it.
  const listed = await git.read(root, [LITERAL, "ls-tree", "-z", "-l", head, "--", ...rulesFor(path), path], NO_FETCH);
  if (!listed.ok) return { state: "failed", err: listed.err };
  const entries = entriesOf(listed.out);
  // The name is not compared whole: git on macOS writes one asked for in separate parts (NFD) put
  // together.
  const entry = entries.find((one) => isRules(one.name) === isRules(path) && depthOf(one.name) === depthOf(path));
  if (!entry || entry.type !== "blob" || entry.mode === "120000") return { state: "none", head };
  // Before the attributes: git fetches the rules it lacks for a commit, or with NO_FETCH reads them
  // as none.
  if (entries.some((one) => one.type === "blob" && one.size === null)) return { state: "unfetched", head };
  const both = await Promise.all([checkoutConverts(git, root, path), checkoutConverts(git, root, path, { commit: head })]);
  const broken = both.find((attrs) => !attrs.ok);
  if (broken) return { state: "failed", err: broken.err };
  if (both.some((attrs) => attrs.converts)) return { state: "converted", head };
  if (entry.size > limit * BYTES_PER_UNIT) return { state: "large", head };
  const r = await git.read(root, ["cat-file", "blob", entry.object], NO_FETCH);
  if (!r.ok) return { state: "failed", err: r.err };
  if (r.out.includes("\0")) return { state: "binary", head };
  if (r.out.includes("\uFFFD")) return { state: "notUtf8", head };
  if (r.out.length > limit) return { state: "large", head };
  return { state: "text", text: r.out, head };
}

const depthOf = (path) => path.split("/").length;
const isRules = (path) => path.split("/").at(-1) === ".gitattributes";

// The .gitattributes files whose rules may be for `path`: the root's and each of its folders',
// without `path` itself.
function rulesFor(path) {
  const parts = path.split("/");
  return parts.map((_name, i) => [...parts.slice(0, i), ".gitattributes"].join("/")).filter((one) => one !== path);
}

// The attributes that make checkout write other than the blob beyond line ends (text and eol,
// which the caller leaves out). Any value but unspecified or unset counts: a filter naming a
// driver this machine hasn't configured may still run where the file was checked out, and
// running a smudge filter here to see could fetch over the network or run another program.
const CONVERTING = ["ident", "filter", "working-tree-encoding"];

// The exit code of git's usage error, as for an option it doesn't know.
const USAGE = 129;

// checkoutConverts(git, root, path, { commit? }) → { ok: true, converts } | { ok: false, err }
//   converts: the attributes give `path` (from `root`, with "/") one of CONVERTING, so checkout
//   writes the file other than its blob ("converted" above): those of the working folder as they
//   are now, or with `commit` those that commit holds. git before 2.40 can't read a commit's, and
//   then they give nothing; a commit's filter driver named "unset" isn't told from no filter.
//   Not ok: git could not be asked.
export async function checkoutConverts(git, root, path, { commit = null } = {}) {
  const from = commit === null ? [] : ["--source", commit];
  const r = await git.read(root, ["check-attr", ...from, "-z", ...CONVERTING, "--", path]);
  if (!r.ok) return commit !== null && r.code === USAGE ? { ok: true, converts: false } : { ok: false, err: r.err };
  const values = valuesOf(r.out);
  if ([...values.values()].some((value) => value !== "unspecified" && value !== "unset")) return { ok: true, converts: true };
  if (commit !== null || values.get("filter") !== "unset") return { ok: true, converts: false };
  // check-attr writes a filter driver named "unset" as it writes the filter turned off; a
  // pathspec on the value lists the file only for the driver.
  const named = await git.read(root, ["ls-files", "-z", "--", `:(literal,attr:filter=unset)${path}`]);
  return named.ok ? { ok: true, converts: named.out !== "" } : { ok: false, err: named.err };
}

// `check-attr -z` output, "<path>\0<attribute>\0<value>\0" each, as attribute → value.
function valuesOf(out) {
  const fields = out.split("\0"), values = new Map();
  for (let i = 0; i + 2 < fields.length; i += 3) values.set(fields[i + 1], fields[i + 2]);
  return values;
}

// The entries of `ls-tree -z -l` output, "<mode> <type> <object> <size>\t<path>\0" each, the size
// padded with spaces, "-" for what is no blob and "BAD" for a blob the repository lacks (size null).
function entriesOf(out) {
  return out.split("\0").filter(Boolean).map((line) => {
    const tab = line.indexOf("\t");
    const [mode, type, object, size] = line.slice(0, tab).split(/ +/);
    return { mode, type, object, size: /^\d+$/.test(size) ? Number(size) : null, name: line.slice(tab + 1) };
  });
}
