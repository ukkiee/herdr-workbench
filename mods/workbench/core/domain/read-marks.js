// Which of the files not committed yet a person has read (Read mark), and whether one changed
// since. Pure: no git, no herdr (read-marks.test.mjs). file-versions.js reads the versions
// compared here, app-files.js keeps the marks.
//
// version: { head, headMode, work, mode }: a file at HEAD and in the working tree, each side a
//   blob's hash and its mode, "" for a side without the file. null, null, null, null (AS_HEAD):
//   a listed file git finds no difference in (staged, then put back).
// mark: { head, work, mode, at }: the version that was on screen when the file was marked, and
//   when that was (ms).
//
// The file's text: {"repos":{"[<machine>,<root>]":{"<path>":[head,work,mode,at]}}}.

// A mark is kept this long, also while its file isn't listed: a stash brought back, or a branch
// come back to, finds its files read.
export const MARK_MS = 30 * 24 * 60 * 60 * 1000;

// The most the file may hold. Herdr reads a file of at most 1 MiB, and one past that could
// never be read, or changed, again. The oldest marks go first.
export const MARKS_BYTES = 512 * 1024;

export const AS_HEAD = Object.freeze({ head: null, headMode: null, work: null, mode: null });

// fileKey({ status, path }) → what tells a listed file from the others. A path taken out of the
// index and still there is listed twice, as deleted and as unversioned.
export const fileKey = ({ status, path }) => (status === "unversioned" ? "?" : "=") + path;

export const sameVersion = (a, b) => a === b || Boolean(a && b && a.head === b.head && a.headMode === b.headMode && a.work === b.work && a.mode === b.mode);

// markable(version) → whether there is something to have read: a difference from HEAD, of a file
// whose version could be told.
export const markable = (version) => Boolean(version) && version.head !== null && (version.head !== version.work || version.headMode !== version.mode);

// committed(mark, now) → whether what was read is what HEAD holds now: the mark has done its
// work, and what differs from HEAD since is unread. A mark of a new mode alone has one content
// on both sides, so there HEAD's mode says it.
export const committed = (mark, now) => now.head === mark.work && (now.head !== mark.head || now.headMode === mark.mode);

// readState(mark, now) → "read", "changed" (since it was read) or null (unread).
export function readState(mark, now) {
  if (!mark || !now) return null;
  if (now.head === mark.head && now.work === mark.work && now.mode === mark.mode) return "read";
  return committed(mark, now) ? null : "changed";
}

// judge(files, marks, versions, before) → { states, done }: the listed files' states by
// fileKey, unread ones left out, and the marks that are committed: [{ path, mark }].
//   files: [{ status, path }]. marks: Map path → mark. versions: Map fileKey → version.
//   before: the states shown until now: a file whose version couldn't be read keeps its own.
export function judge(files, marks, versions, before = new Map()) {
  const states = new Map(), done = [], seen = new Set(), twice = new Set();
  for (const { path } of files) { if (seen.has(path)) twice.add(path); seen.add(path); }
  for (const file of files) {
    const mark = marks.get(file.path);
    // Of a path listed twice, the mark is of the one it was read as.
    if (!mark || (twice.has(file.path) && (mark.head === "") !== (file.status === "unversioned"))) continue;
    const key = fileKey(file), now = versions.get(key);
    const state = now ? readState(mark, now) : before.get(key);
    if (state) states.set(key, state);
    else if (now) done.push({ path: file.path, mark });
  }
  return { states, done };
}

// countRead(files, states) → how many of the files are read. Not in a render: it goes through
// them all.
export function countRead(files, states) {
  if (!states.size) return 0;
  let n = 0;
  for (const file of files) if (states.get(fileKey(file)) === "read") n++;
  return n;
}

// ---- the file

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const repoKey = ({ root, on }) => JSON.stringify([on ?? null, root]);
const isMark = (m) => Array.isArray(m) && m.length === 4 && m.slice(0, 3).every((v) => typeof v === "string") && Number.isFinite(m[3]);

// The text's repositories as a Map of Maps (a path can be "__proto__"), marks past their time
// left out; null for a text that isn't such a file.
function parse(text, now) {
  if (text === null || text.trim() === "") return new Map();
  let value;
  try { value = JSON.parse(text); } catch { return null; }
  if (!isObject(value) || !isObject(value.repos)) return null;
  const repos = new Map();
  for (const [key, files] of Object.entries(value.repos)) {
    if (!isObject(files)) return null;
    const marks = Object.entries(files).filter(([, m]) => isMark(m) && now - m[3] <= MARK_MS);
    if (marks.length) repos.set(key, new Map(marks));
  }
  return repos;
}

// marksIn(text, repo, now) → Map path → mark for the repository { root, on }, or null for a
// text that isn't a marks file. text: null for no file yet.
export function marksIn(text, repo, now) {
  const repos = parse(text, now);
  return repos && new Map([...repos.get(repoKey(repo)) ?? []].map(([path, [head, work, mode, at]]) => [path, { head, work, mode, at }]));
}

// changeMarks(text, repo, changes, now) → the file's next text, null for a text that isn't a
// marks file: that one is left alone, or every mark in it would go. The same text when nothing
// changes.
//   changes: [{ path, version }] marks a file as read at that version, [{ path, version: null }]
//   takes its mark away, and with `mark` only while it is still that one (another copy may have
//   marked the file again meanwhile).
export function changeMarks(text, repo, changes, now) {
  const repos = parse(text, now);
  if (!repos) return null;
  const key = repoKey(repo), marks = repos.get(key) ?? new Map();
  let changed = false;
  for (const { path, version, mark } of changes) {
    const was = marks.get(path);
    if (version) marks.set(path, [version.head, version.work, version.mode, now]);
    else if (!was || (mark && (was[0] !== mark.head || was[1] !== mark.work || was[2] !== mark.mode || was[3] !== mark.at))) continue;
    else marks.delete(path);
    changed = true;
  }
  if (!changed) return text;
  if (marks.size) repos.set(key, marks); else repos.delete(key);
  fit(repos);
  return JSON.stringify({ repos: Object.fromEntries([...repos].map(([k, files]) => [k, Object.fromEntries(files)])) }) + "\n";
}

// The bytes of a text in UTF-8, half a surrogate pair as the three of a lone one at most.
function bytesOf(text) {
  let n = text.length;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); if (c > 0x7ff) n += 2; else if (c > 0x7f) n++; }
  return n;
}

function fit(repos) {
  let bytes = 0;
  const all = [];
  for (const [key, files] of repos) {
    bytes += bytesOf(JSON.stringify(key)) + 4;
    for (const [path, mark] of files) {
      const size = bytesOf(JSON.stringify(path)) + JSON.stringify(mark).length + 2;
      bytes += size;
      all.push({ files, path, size, at: mark[3] });
    }
  }
  if (bytes <= MARKS_BYTES) return;
  all.sort((a, b) => a.at - b.at);
  for (const one of all) {
    if (bytes <= MARKS_BYTES) break;
    one.files.delete(one.path);
    bytes -= one.size;
  }
  for (const [key, files] of repos) if (!files.size) repos.delete(key);
}
