// The editor pane's drafts on disk (drafts.js names and checks them): write a draft, read the
// newest, drop the ones a tab knows, list which files a pane has drafts of, clean up old ones,
// find other panes' drafts of a file and read, drop or hide one offered, and keep one tab's
// writes and drops in order (DraftLine). Drafts are on this computer, in the app home, whatever
// machine the drafted file is on.
//   host: Herdr's exec, readTextFile, writeTextFile and appHome, given so the test runs on node.
// Every function resolves, never rejects: a failure comes back as { failure: <words> }, apart
// from "none" and "done", so a folder that can't be read is never taken for one with no draft.
// A pane deletes only the drafts it knows (drafts.js knows); any other waits for the cleanup.
import { DRAFT_FOLDER, GONE, LIST_ALL, PARTIAL, listedWhole, draftPlace, draftName, draftsOf, ownDraftsOf, draftKeys, knownNames, knowing, LineIds, draftText, draftOf, staleDrafts, editorFolder, fileKey, pickOrphans } from "../../core/app/drafts.js";

// Run as `sh -c NAMES sh <folder>`: the names in the folder, one a line; none when it is
// surely not there (drafts.js GONE), a failure when it can't be listed (a folder that can be
// entered but not read lists nothing with a glob, so ls is asked, which fails then).
const NAMES = `${GONE}
gone "$1" && exit 0
ls -1A -- "$1"
`;
// Run as `sh -c MAKE sh <folder>`: makes the folder, for this user only. writeTextFile makes its
// temporary file beside the target, so it fails in a folder that doesn't exist.
const MAKE = `umask 077; mkdir -p -- "$1"`;
// Run as `sh -c NESTED sh <drafts folder>`: "<editor folder>/<name>" of every draft file, and
// drafts.js PARTIAL for each editor folder it could not list; fails when the drafts folder can't
// be entered or listed.
const NESTED = `${GONE}
gone "$1" && exit 0
cd -- "$1" || exit 1
ls -A . >/dev/null || exit 1
for d in */; do
  [ -d "$d" ] || continue
  [ -r "$d" ] && [ -x "$d" ] && ls -A -- "$d" >/dev/null 2>&1 || { echo ${PARTIAL}; continue; }
  for f in "$d"*; do [ -f "$f" ] && printf '%s\\n' "$f"; done
done
exit 0
`;
// Run as `sh -c REMOVE sh <folder> <name>…`: deletes the names in the folder. Done when the
// folder is surely gone; a folder that can't be entered or changed fails.
const REMOVE = `${GONE}
[ $# -gt 1 ] || exit 0
gone "$1" && exit 0
cd -- "$1" || exit 1
shift
rm -f -- "$@"
`;
// Run as `sh -c RENAME sh <folder> <from> <to>…`: renames each pair in the folder, stopping at
// the first that fails. A rename keeps the file's time, which the 30-day cleanup goes by.
const RENAME = `${GONE}
[ $# -gt 1 ] || exit 0
gone "$1" && exit 0
cd -- "$1" || exit 1
shift
while [ $# -ge 2 ]; do mv -f -- "$1" "$2" || exit 1; shift 2; done
`;
// Run as `sh -c EMPTY sh <drafts folder>`: removes the editor folders left with no file.
const EMPTY = `
cd "$1" 2>/dev/null || exit 0
for d in */; do rmdir "$d" 2>/dev/null; done
exit 0
`;

const wordsOf = (error) => String(error?.message ?? error);

// sh(host, script, args) → the lines the script printed, or { failure } when it couldn't run
// or exited nonzero.
async function sh(host, script, args) {
  let r;
  try { r = await host.exec("sh", ["-c", script, "sh", ...args]); } catch (error) { return { failure: wordsOf(error) }; }
  if (r.code !== 0) return { failure: (r.stderr || r.stdout || `sh exited ${r.code}`).trim() };
  return { lines: r.stdout.split("\n").filter(Boolean) };
}

const folderOf = (host, place) => `${host.appHome()}/${place.folder}`;

// newestIn(host, folder, writes, want) → the newest of `writes` (drafts.js draftsOf's shape,
// newest first) that holds a draft of `want`: { draft, id, hidden }, { draft: null } when none
// does, or { failure } when a file couldn't be read. A file that is no draft (broken, another
// version, another pane's or file's) is passed over for the one before it.
async function newestIn(host, folder, writes, want) {
  for (const found of writes) {
    let text;
    try { text = await host.readTextFile(`${folder}/${found.name}`); } catch (error) { return { failure: wordsOf(error) }; }
    const draft = text === null ? null : draftOf(text, want);
    if (draft) return { draft, id: { at: found.at, line: found.line, seq: found.seq }, hidden: found.hidden };
  }
  return { draft: null };
}

// writeDraft(host, { editor, space, file, mark, text, at }, { id, known }) → { written: true, id }
// once the draft is on disk under the name of `id` ({ at, line, seq }: drafts.js draftName),
// { written: false, unfit: true } when there is nothing it could be kept as (no editor key, a
// text over DRAFT_CHARS, a file over DRAFT_BYTES: draftText), or { written: false, failure }.
// The write needs no listing: its name is new, so it goes in whether or not the folder can be
// listed. Then the folder is listed and the drafts of the file that `known` knows (drafts.js
// knows) are deleted: an app that quits in between leaves both, and readDraft takes the newest.
// A listing or delete that fails leaves those names to the next write or drop that knows them.
// `known` null deletes nothing.
export async function writeDraft(host, fields, { id, known = null }) {
  const place = draftPlace(fields), body = place ? draftText(fields) : null;
  if (!body) return { written: false, unfit: true };
  const folder = folderOf(host, place);
  // A folder that can't be made fails the write below, which says why.
  await sh(host, MAKE, [folder]);
  const name = draftName(place.key, id);
  try { await host.writeTextFile(`${folder}/${name}`, body, null); } catch (error) { return { written: false, failure: wordsOf(error) }; }
  if (known) {
    const listed = await sh(host, NAMES, [folder]);
    if (!listed.failure) await sh(host, REMOVE, [folder, ...knownNames(listed.lines, place.key, known, name)]);
  }
  return { written: true, id };
}

// readDraft(host, { editor, space, file }) → the pane's draft of `file`: { draft, id }
// (draftOf's shape, and the id of the file it is in), { draft: null } when it has none, or
// { failure } when the folder or the newest draft could not be read. The newest is taken from
// the shown and hidden drafts together (drafts.js ownDraftsOf): one another pane hid is still
// this pane's, and a slower write of it that landed later must not be read over it. A hidden one
// taken is shown again, so other panes may offer it once more after this pane closes. A failed
// rename still gives the draft.
export async function readDraft(host, { editor, space, file }) {
  const place = draftPlace({ editor, space, file });
  if (!place) return { draft: null };
  const folder = folderOf(host, place);
  const listed = await sh(host, NAMES, [folder]);
  if (listed.failure) return { failure: listed.failure };
  const got = await newestIn(host, folder, ownDraftsOf(listed.lines, place.key), { editor, space, file });
  if (!got.draft) return got;
  if (got.hidden) await sh(host, RENAME, [folder, draftName(place.key, got.id, true), draftName(place.key, got.id)]);
  return { draft: got.draft, id: got.id };
}

// dropDraft(host, { editor, space, file }, { known }) → { dropped: true } once no draft of
// `file` that `known` knows is left in the pane's folder, hidden ones included, or { failure }.
// The others stay. For a save, Don't Save and a read from disk that drops the edits; never for
// a pane's close, which also comes when the app quits.
export async function dropDraft(host, { editor, space, file }, { known }) {
  const place = draftPlace({ editor, space, file });
  if (!place) return { dropped: true };
  const folder = folderOf(host, place);
  const listed = await sh(host, NAMES, [folder]);
  if (listed.failure) return { failure: listed.failure };
  const removed = await sh(host, REMOVE, [folder, ...knownNames(listed.lines, place.key, known)]);
  return removed.failure ? { failure: removed.failure } : { dropped: true };
}

// listDraftKeys(host, editor) → { keys }: the file keys (drafts.js fileKey) the pane `editor`
// has drafts of, shown or hidden, or { failure } when its folder can't be listed. Taken once as
// the pane starts, for its tabs not shown yet (drafts.js mayHoldDraft).
export async function listDraftKeys(host, editor) {
  const folder = editorFolder(editor);
  if (!folder) return { keys: [] };
  const listed = await sh(host, NAMES, [`${host.appHome()}/${DRAFT_FOLDER}/${folder}`]);
  return listed.failure ? { failure: listed.failure } : { keys: draftKeys(listed.lines) };
}

// readOffered(host, { editor, space, file, id }) → { draft } when the file of `id` (shown or
// hidden) still holds the pane's draft of `file`, { draft: null } when it is gone or holds none,
// or { failure }: an offer looked at again before it is taken.
export async function readOffered(host, { editor, space, file, id }) {
  const place = draftPlace({ editor, space, file });
  if (!place) return { draft: null };
  const folder = folderOf(host, place);
  for (const hidden of [false, true]) {
    let text;
    try { text = await host.readTextFile(`${folder}/${draftName(place.key, id, hidden)}`); } catch (error) { return { failure: wordsOf(error) }; }
    if (text !== null) return { draft: draftOf(text, { editor, space, file }) };
  }
  return { draft: null };
}

// dropOffered(host, { editor, space, file, id }) → { dropped: true } once the offered draft `id`
// and the earlier writes of its line are gone, shown or hidden, or { failure }. A write of
// another line, or a later one of the same line, stays: its pane wrote it since the offer.
export async function dropOffered(host, { editor, space, file, id }) {
  return dropDraft(host, { editor, space, file }, { known: knowing({}, id) });
}

// hideOffered(host, { editor, space, file, id }) → { hidden: true } once the offered draft `id`
// and the earlier writes of its line are hidden, or { failure }. For an orphan another pane
// throws away: the pane it names may be open after all, only not started yet (the panes of tabs
// not looked at since the app started), so the draft is kept for that pane's readDraft, out of
// every orphanDrafts, until sweepDrafts deletes it 30 days after its last write.
export async function hideOffered(host, { editor, space, file, id }) {
  const place = draftPlace({ editor, space, file });
  if (!place) return { hidden: true };
  const folder = folderOf(host, place);
  const listed = await sh(host, NAMES, [folder]);
  if (listed.failure) return { failure: listed.failure };
  const pairs = draftsOf(listed.lines, place.key)
    .filter((x) => x.line === id.line && x.seq <= id.seq)
    .flatMap((x) => [x.name, draftName(place.key, x, true)]);
  const renamed = await sh(host, RENAME, [folder, ...pairs]);
  return renamed.failure ? { failure: renamed.failure } : { hidden: true };
}

// sweepDrafts(host, now) → { removed: [<editor folder>/<name>] }: the drafts last written more
// than KEEP_DAYS before `now` (seconds) are deleted, then the editor folders left empty; or
// { failure }. With `partial: true` too when an editor folder or a file could not be looked at
// (drafts.js listedWhole): the stale drafts seen are deleted, and the cleanup is not over.
export async function sweepDrafts(host, now) {
  const root = `${host.appHome()}/${DRAFT_FOLDER}`;
  const listed = await sh(host, LIST_ALL, [root]);
  if (listed.failure) return { failure: listed.failure };
  const stale = staleDrafts(listed.lines.join("\n"), now);
  const removed = await sh(host, REMOVE, [root, ...stale]);
  if (removed.failure) return { failure: removed.failure };
  await sh(host, EMPTY, [root]);
  return listedWhole(listed.lines) ? { removed: stale } : { removed: stale, partial: true };
}

// One tab's draft, written and dropped in the order asked, one disk step at a time: a drop asked
// while a write is under way lands after it, so a draft saved away never comes back from a write
// that was slower than the save. Only the last thing asked while one is under way is done next:
// a write or a drop each settles the draft whatever came before.
// Each line has its own id (drafts.js LineIds: its make time and a random part), and numbers its
// writes, so its names are never another's. Its write times never go back, a clock that does
// included, so of its own writes the newest by time (drafts.js draftsOf) is the one with the
// highest number. It knows (drafts.js knows) what it wrote and what the tab showed or found on
// disk already (know); its writes and drops delete only those.
//   host: as writeDraft's; place: { editor, space, file }; now: the clock (ms), Date.now's shape
// write(fields) and drop() resolve what writeDraft or dropDraft gave for that step, or
// { skipped: true } for one that a later ask replaced before it ran, or that comes after last.
const lineIds = new LineIds();

// newLineId() → a line id from the same generator as every DraftLine's: for a draft written
// outside a line (a tab handed to a new pane), never one a line of this load has.
export function newLineId() {
  return lineIds.next();
}

export class DraftLine {
  constructor(host, place, { line = lineIds.next(), now = Date.now } = {}) {
    this.host = host;
    this.place = { editor: place.editor, space: place.space ?? null, file: place.file };
    this.line = line;
    this.now = now;
    // The number and time of the line's last write, and what it may delete ({ <line>: <seq> }).
    this.seq = 0;
    this.at = 0;
    this.known = {};
    // Whether last has run: nothing asked after it, or waiting for its turn then, runs.
    this.ended = false;
    // What runs next: { kind, fields, settle } or null, and the step under way (a promise).
    this.next = null;
    this.running = null;
  }

  // The draft `id` read from disk was shown, or found to hold the disk's text: it, and the
  // earlier writes of its line, are this line's to delete.
  know(id) {
    if (!id) return;
    this.known = knowing(this.known, id);
    // Its writes come after the draft it took over, whatever the clock says now.
    this.at = Math.max(this.at, id.at + 1);
  }

  write({ mark, text, at }) {
    return this.ask({ kind: "write", fields: { ...this.place, mark, text, at } });
  }

  drop() {
    return this.ask({ kind: "drop", fields: this.place });
  }

  // The pane is going: the text is written at once under the line's next number, without
  // waiting for the step under way and without deleting anything. A slower write of the line
  // that lands after it has a lower number and a time no later, so it is never read over it. The
  // step waiting for its turn is skipped, as is anything asked after: it would take a higher
  // number than this write, and its write or drop would go over the pane's last text.
  last({ mark, text, at }) {
    this.ended = true;
    const waiting = this.next;
    this.next = null;
    waiting?.settle({ skipped: true });
    return writeDraft(this.host, { ...this.place, mark, text, at }, { id: this.nextId() });
  }

  // The id of the line's next write: the next number, at a time no earlier than the last one's.
  nextId() {
    this.at = Math.max(this.now(), this.at);
    return { at: this.at, line: this.line, seq: ++this.seq };
  }

  ask(step) {
    if (this.ended) return Promise.resolve({ skipped: true });
    const replaced = this.next;
    const done = new Promise((resolve) => {
      step.settle = resolve;
    });
    this.next = step;
    if (replaced) replaced.settle({ skipped: true });
    if (!this.running) this.running = this.run();
    return done;
  }

  async run() {
    while (this.next) {
      const step = this.next;
      this.next = null;
      const known = this.known;
      let outcome;
      if (step.kind === "write") {
        const id = this.nextId();
        outcome = await writeDraft(this.host, step.fields, { id, known });
        if (outcome.written) this.known = knowing(this.known, id);
      } else {
        outcome = await dropDraft(this.host, step.fields, { known });
      }
      step.settle(outcome);
    }
    this.running = null;
  }
}

// orphanDrafts(host, { editor, space, file, live }) → { orphans }: the drafts of `file` that
// other panes left (pickOrphans: not this pane's, none of `live`'s, each pane's newest,
// newest first), or { failure }; with `partial: true` too when an editor folder could not be
// listed (drafts.js listedWhole), its drafts not among them. Hidden drafts are none of them. Each is draftOf's shape and its
// `id`; its `editor` and `id` are what readOffered, dropOffered and hideOffered take.
export async function orphanDrafts(host, { editor, space, file, live = [] }) {
  const key = fileKey(space, file);
  if (!key) return { orphans: [] };
  const root = `${host.appHome()}/${DRAFT_FOLDER}`;
  const listed = await sh(host, NESTED, [root]);
  if (listed.failure) return { failure: listed.failure };
  const whole = listedWhole(listed.lines);
  const own = editorFolder(editor);
  const byFolder = new Map();
  for (const line of listed.lines) {
    const [folder, name] = line.split("/");
    if (folder === own || !name) continue;
    byFolder.set(folder, [...(byFolder.get(folder) ?? []), name]);
  }
  const found = [];
  for (const [folder, names] of byFolder) {
    const got = await newestIn(host, `${root}/${folder}`, draftsOf(names, key), { space, file });
    if (got.failure) return { failure: got.failure };
    // A draft is its pane's only when it sits in that pane's folder.
    if (got.draft && editorFolder(got.draft.editor) === folder) found.push({ ...got.draft, id: got.id });
  }
  const orphans = pickOrphans(found, { editor, live });
  return whole ? { orphans } : { orphans, partial: true };
}
