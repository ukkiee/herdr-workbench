// File operations the Files panel and its name dialog carry out on a machine: a new file, a new
// folder, a rename, a duplicate, and a paste of copied files into a folder. No Herdr imports, so
// it runs under `node --test`; the caller passes the runner of the machine the files are on
// (file-access.js access.run: this Mac without `on`, another machine with it).
//
// Every operation is one POSIX `sh -c` script, the same on this Mac, Linux and a macOS machine,
// run with absolute paths only, so a name starting with "-" is never read as an option.
//
//   createFile(run, dir, name)      an empty file  dir/name
//   createFolder(run, dir, name)    a folder       dir/name
//   rename(run, path, name)         path renamed to name in the same folder
//   duplicate(run, path, name)      a copy of path, a folder with all it holds, as name beside it
//     → Promise of { ok: true, path } (the new path) or { ok: false, reason, detail? }
//   copyInto(run, sources, dir)     copies of sources in dir, each under its own name, or the
//                                   first free name freeName gives when that is taken
//     → Promise of { ok: true, paths } or { ok: false, reason, detail?, at, paths }:
//       it stops at the first failure; `at` is the path the failure is about (a source, or
//       dir), `paths` the copies made before it
//   copyName(run, path)             the name freeName proposes for a duplicate of path, from
//                                   the names its folder holds now
//     → Promise of { ok: true, name } or { ok: false, reason, detail? }
//
// `reason` is one of REASONS:
//   "invalid"      the name is empty, ".", "..", or holds "/" or NUL; or a folder would be pasted
//                  into itself or a folder inside it, however either path is written (links,
//                  Unicode form, case). Nothing is changed.
//   "exists"       something is already at the new path: a file, a folder, or a link, even one
//                  to nothing. Nothing is changed.
//   "missing"      the source, or the folder to make it in, is not there
//   "denied"       the folder cannot be written in, or the source cannot be read
//   "unreachable"  run rejected: the command did not start (the machine is out of reach, has no
//                  `sh`, or did not answer in time). `detail` is the rejection's words, which
//                  remote-results.js failureOf can tell apart.
//   "failed"       the command itself failed; `detail` is the first line it wrote
// A path that is not an absolute path, a name that is not a string, or an empty list of sources
// throws: those come from the caller, not from what the person typed.
//
// Nothing is ever written over. Each script ends before touching anything when the new path is
// taken, and mkdir and the new file's noclobber look again as they make it. A rename or a copy
// still has a moment between the look and the mv or cp in which another program could take the
// name; then mv or cp would write over a file, or go into a folder.

// The scripts' own exit codes, read back by outcome().
const CODE = { missing: 3, denied: 4, exists: 17 };
const BY_CODE = new Map(Object.entries(CODE).map(([reason, code]) => [code, reason]));

export const REASONS = Object.freeze(["invalid", "exists", "missing", "denied", "unreachable", "failed"]);

// exec's longest timeout (herdr.d.ts): a folder copy may take long, and one cut short by the
// timeout would read as "unreachable" while cp still runs.
const COPY_TIMEOUT_MS = 600_000;

// The scripts below take `dir` (the folder the new path is in) and `to` (the new path).
const PLACE = `[ -d "$dir" ] || exit ${CODE.missing}`;
const FREE = `{ [ -e "$to" ] || [ -L "$to" ]; } && exit ${CODE.exists}`;
const WRITABLE = `{ [ -w "$dir" ] && [ -x "$dir" ]; } || exit ${CODE.denied}`;
const SOURCE = `{ [ -e "$from" ] || [ -L "$from" ]; } || exit ${CODE.missing}`;

// sh -c NEW_FILE sh <dir> <to>. The noclobber open fails when the name was taken after FREE;
// the subshell keeps that failure from ending sh with a code of its own.
const NEW_FILE = `dir=$1 to=$2
${PLACE}
${FREE}
${WRITABLE}
(set -C; : > "$to") || exit 1
`;

// sh -c NEW_FOLDER sh <dir> <to>
const NEW_FOLDER = `dir=$1 to=$2
${PLACE}
${FREE}
${WRITABLE}
mkdir "$to" || exit 1
`;

// sh -c RENAME sh <dir> <to> <from> <same>. On a file system that ignores case (macOS by
// default), a rename that changes only the case finds its own entry at the new path: with
// <same> "same" it goes on when both names are that one entry. entry prints an entry's number
// without following a link (ls -d keeps a link to a folder from being listed through), so a link
// and the file it points to stay two entries; `[ -ef ]` follows links, takes them for one, and
// mv would put the link in the file's place.
const RENAME = `dir=$1 to=$2 from=$3
entry() { ls -di "$1" 2>/dev/null | awk 'NR == 1 { print $1 }'; }
${SOURCE}
${PLACE}
if [ -e "$to" ] || [ -L "$to" ]; then
  { [ "$4" = same ] && at=$(entry "$from") && [ -n "$at" ] && [ "$at" = "$(entry "$to")" ]; } || exit ${CODE.exists}
fi
${WRITABLE}
mv "$from" "$to" || exit 1
`;

// sh -c COPY sh <dir> <to> <from>. -P copies links as links, inside a folder and at the top.
const COPY = `dir=$1 to=$2 from=$3
${SOURCE}
${PLACE}
${FREE}
${WRITABLE}
{ [ -r "$from" ] || [ -L "$from" ]; } || exit ${CODE.denied}
cp -RP "$from" "$to" || exit 1
`;

// sh -c SURVEY sh <dir> <source>... : whether dir is there and can be written in, as COPY tells,
// then one line per source ("d" a folder, "i" a folder dir is in or is, "f" anything else
// there, "-" nothing there), then the names dir holds, one per line. A name holding a newline
// reads as two names, which only keeps more names from being proposed; COPY still looks itself.
// "i" climbs from dir, its links resolved (cd -P, pwd -P), to "/" and asks of each folder
// whether it is the source's entry ([ -ef ]: device and inode). Paths compared as text miss a
// folder named another way: pwd -P resolves links but keeps the letters as given, and one
// folder may be written in NFC or NFD, in another case on a disk that ignores case, or under
// /System/Volumes/Data on macOS. A source that is a link is no folder here: cp -P copies it as a
// link.
const SURVEY = `dir=$1; shift
${PLACE}
${WRITABLE}
real=$(cd -P "$dir" && pwd -P) || exit 1
for s in "$@"; do
  if [ -d "$s" ] && [ ! -L "$s" ]; then
    kind=d up=$real
    while :; do
      if [ "$up" -ef "$s" ]; then kind=i; break; fi
      [ "$up" = / ] && break
      up=\${up%/*}; [ -n "$up" ] || up=/
    done
    echo "$kind"
  elif [ -e "$s" ] || [ -L "$s" ]; then echo f
  else echo -; fi
done
for f in "$dir"/* "$dir"/.[!.]* "$dir"/..?*; do
  if [ -e "$f" ] || [ -L "$f" ]; then printf '%s\\n' "\${f##*/}"; fi
done
exit 0
`;

// How many taken names a paste steps over after its survey before it gives up as "exists".
const COPY_TRIES = 20;

// Whether `name` can be the name of a new entry in a folder.
export function validName(name) {
  if (typeof name !== "string") throw new TypeError(`file-ops: a name is a string, not ${typeof name}`);
  return name !== "" && name !== "." && name !== ".." && !name.includes("/") && !name.includes("\0");
}

// nameParts(name, { folder }) → { stem, extension }: the extension is from the last dot on
// ("a.test.mjs" → "a.test" + ".mjs"), and none when that dot starts the name (".env") or ends it
// ("a."). A folder has none: "v1.2" is a version, not a "2" folder.
export function nameParts(name, { folder = false } = {}) {
  const dot = folder ? -1 : name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return { stem: name, extension: "" };
  return { stem: name.slice(0, dot), extension: name.slice(dot) };
}

// Names compared as macOS's file systems compare them by default: case and Unicode
// normalization aside. On a file system that minds them this only skips a free name.
const sameKey = (name) => name.normalize("NFC").toLowerCase();

// freeName(existing, name, { folder }) → `name` when no name in `existing` is it, else the
// first of "stem 2.ext", "stem 3.ext", … that none is (nameParts). A name that already ends in a
// number keeps it: "Chapter 2.md" gives "Chapter 2 2.md", never a "Chapter 3.md" that reads as
// another chapter.
export function freeName(existing, name, { folder = false } = {}) {
  const taken = new Set(Array.from(existing, sameKey));
  if (!taken.has(sameKey(name))) return name;
  const { stem, extension } = nameParts(name, { folder });
  for (let n = 2; ; n++) {
    const candidate = `${stem} ${n}${extension}`;
    if (!taken.has(sameKey(candidate))) return candidate;
  }
}

function absolute(path) {
  if (typeof path !== "string" || !path.startsWith("/") || path.includes("\0")) {
    throw new TypeError(`file-ops: not an absolute path: ${JSON.stringify(path)}`);
  }
  let end = path.length;
  while (end > 1 && path[end - 1] === "/") end--;
  return path.slice(0, end);
}

const parentOf = (path) => path.slice(0, path.lastIndexOf("/")) || "/";
const baseOf = (path) => path.slice(path.lastIndexOf("/") + 1);
const joined = (dir, name) => (dir === "/" ? `/${name}` : `${dir}/${name}`);
const firstLine = (text) => String(text ?? "").trim().split("\n")[0].trim();
const invalid = { ok: false, reason: "invalid" };

// The script's answer, or { rejected: error } when run rejected.
async function runScript(run, script, args, timeout) {
  try {
    return await run("sh", ["-c", script, "sh", ...args], timeout ? { timeout } : {});
  } catch (error) {
    return { rejected: error };
  }
}

// An answer that is not a success, as { ok: false, reason, detail? }.
function failureOf(answer) {
  if (answer.rejected !== undefined) {
    const error = answer.rejected;
    return { ok: false, reason: "unreachable", detail: String(error?.message ?? error) };
  }
  const reason = BY_CODE.get(answer.code);
  if (reason) return { ok: false, reason };
  return { ok: false, reason: "failed", detail: firstLine(answer.stderr) || firstLine(answer.stdout) || `exit ${answer.code}` };
}

const outcome = (answer, path) => (answer.code === 0 ? { ok: true, path } : failureOf(answer));

async function make(run, script, dir, name) {
  const folder = absolute(dir);
  if (!validName(name)) return invalid;
  const to = joined(folder, name);
  return outcome(await runScript(run, script, [folder, to]), to);
}

export const createFile = (run, dir, name) => make(run, NEW_FILE, dir, name);
export const createFolder = (run, dir, name) => make(run, NEW_FOLDER, dir, name);

export async function rename(run, path, name) {
  const from = absolute(path);
  if (!validName(name) || from === "/") return invalid;
  const old = baseOf(from);
  if (name === old) return { ok: true, path: from };
  const dir = parentOf(from);
  const to = joined(dir, name);
  const same = sameKey(name) === sameKey(old) ? "same" : "";
  return outcome(await runScript(run, RENAME, [dir, to, from, same]), to);
}

export async function duplicate(run, path, name) {
  const from = absolute(path);
  if (!validName(name) || from === "/") return invalid;
  const dir = parentOf(from);
  const to = joined(dir, name);
  return outcome(await runScript(run, COPY, [dir, to, from], COPY_TIMEOUT_MS), to);
}

// The survey's answer as { kinds, names }, or a failure.
async function survey(run, dir, sources) {
  const answer = await runScript(run, SURVEY, [dir, ...sources]);
  if (answer.code !== 0) return failureOf(answer);
  const lines = String(answer.stdout ?? "").split("\n");
  return { ok: true, kinds: lines.slice(0, sources.length), names: lines.slice(sources.length).filter(Boolean) };
}

export async function copyName(run, path) {
  const from = absolute(path);
  if (from === "/") return invalid;
  const found = await survey(run, parentOf(from), [from]);
  if (!found.ok) return found;
  if (found.kinds[0] === "-") return { ok: false, reason: "missing" };
  return { ok: true, name: freeName(found.names, baseOf(from), { folder: found.kinds[0] !== "f" }) };
}

export async function copyInto(run, sources, dir) {
  if (!Array.isArray(sources) || !sources.length) throw new TypeError("file-ops: copyInto takes a list of sources");
  const into = absolute(dir);
  const froms = sources.map(absolute);
  const paths = [];
  const inside = froms.find((from) => from === "/" || into === from || into.startsWith(`${from}/`));
  if (inside !== undefined) return { ...invalid, at: inside, paths };
  const found = await survey(run, into, froms);
  if (!found.ok) return { ...found, at: into, paths };
  const taken = [...found.names];
  for (const [i, from] of froms.entries()) {
    if (found.kinds[i] === "-") return { ok: false, reason: "missing", at: from, paths };
    if (found.kinds[i] === "i") return { ...invalid, at: from, paths };
    const folder = found.kinds[i] !== "f";
    let done = null;
    for (let tries = 0; tries < COPY_TRIES && !done; tries++) {
      const name = freeName(taken, baseOf(from), { folder });
      taken.push(name);
      const to = joined(into, name);
      const result = outcome(await runScript(run, COPY, [into, to, from], COPY_TIMEOUT_MS), to);
      if (result.ok) paths.push(to);
      if (result.ok || result.reason !== "exists") done = result;
    }
    if (!done) return { ok: false, reason: "exists", at: from, paths };
    if (!done.ok) return { ...done, at: from, paths };
  }
  return { ok: true, paths };
}
