// The Read marks a screen shows (read-marks.js): read beside its own reads, saved one after
// another, and told to the other copies. The Diff screen and the Commit panel each keep one
// markKeeper, and what it read in a plain field of their own (let-go.js empties it).

import { oneTimer, spawnOrUndo } from "../logic/later.js";
import { readTurns } from "../logic/read-turns.js";
import { readVersions } from "../../../core/app/file-versions.js";
import { judge } from "../../../core/domain/read-marks.js";
import { readMarks, saveMarks } from "../../out/app-files.js";
import { sameRepo } from "../../out/lock.js";
import { broadcast } from "./ui.js";

// The bus event of a change of a repository's marks: { root, on, by }, by the copy that made it.
export const READ_MARKS = "read-marks";

// marksHere(screen, e, repo) → whether event e says another copy changed this repository's marks.
export const marksHere = (screen, e, repo) => e.type === READ_MARKS && e.by !== screen.bus.id && sameRepo({ root: e.root, on: e.on ?? null }, repo);

// Reading the versions again hashes every marked file that isn't in git's index as it is, a
// large one for seconds. A read that took longer than SLOW ms is followed by a wait REST times
// as long, whatever the folder's changes and polls ask: git then works a tenth of the time at
// most. A mark just made is read at once all the same.
const SLOW = 300;
const REST = 9;

// Which of the files are read. No git without a mark on one of them. A mark that is committed
// goes from the file. → { marks, states } (read-marks.js), null when the marks can't be read.
async function look({ git, repo, files, before }) {
  const r = await readMarks(repo);
  if (!r.ok) return null;
  const { marks } = r, listed = files.filter(({ path }) => marks.has(path));
  if (!listed.length) return { marks, states: new Map() };
  const { states, done } = judge(listed, marks, await readVersions(git, repo.root, listed), before);
  if (done.length) {
    for (const { path } of done) marks.delete(path);
    // Not saved, it is found again by the next read.
    await saveMarks(repo, done.map(({ path, mark }) => ({ path, version: null, mark })));
  }
  return { marks, states };
}

// markKeeper() → {
//   read(cx, ask, use, { soon }?)  one read at a time; asked meanwhile, one more follows.
//       ask() → { git, repo, files, before } as the read starts, or null for nothing to read.
//       use({ marks, states }, cx, asked): asked is what ask gave. Not called when the marks
//       can't be read, nor for a read dropped since. soon: past the wait after a slow read.
//   save(cx, repo, make, done)     make() → the changes (read-marks.js changeMarks), awaited;
//       then they are saved and the other copies told. done(r, cx): saveMarks's answer. In the
//       order asked, and no read made before is used: it would show the marks as they were.
//   drop()                         another repository: no read going is used
//   close()                        the copy closed: nothing is read, used or called any more
// }
export function markKeeper(by, { now = Date.now } = {}) {
  const turns = readTurns({ now }), timer = oneTimer();
  const state = { again: false, rest: 0, saving: 0, last: Promise.resolve(), closed: false };
  function read(cx, ask, use, { soon = false } = {}) {
    // What is being saved is read once it is.
    if (state.closed || state.saving) return;
    if (turns.busy()) { state.again = true; return; }
    const wait = soon ? 0 : state.rest - now();
    if (wait > 0) { timer.after(cx, wait, (cx) => read(cx, ask, use)); return; }
    const asked = ask();
    if (!asked) return;
    const turn = turns.start(), began = now();
    state.again = false;
    spawnOrUndo(cx, () => turns.end(turn), async (cx) => {
      let r = null;
      try { r = await look(asked); }
      catch { /* as marks that can't be read: what is shown stays */ }
      finally { turns.end(turn); }
      if (state.closed || !turns.use(turn)) return;
      const took = now() - began;
      state.rest = took > SLOW ? now() + took * REST : 0;
      if (r) use(r, cx, asked);
      if (state.again) read(cx, ask, use);
    });
  }
  function drop() { turns.drop(); state.again = false; state.rest = 0; }
  function save(cx, repo, make, done) {
    turns.drop();
    state.saving++;
    spawnOrUndo(cx, () => { state.saving--; }, async (cx) => {
      const mine = state.last.then(async () => {
        const changes = await make();
        return changes.length ? saveMarks(repo, changes) : { ok: true };
      }).catch((error) => ({ ok: false, err: String(error?.message ?? error) }));
      state.last = mine;
      const r = await mine;
      state.saving--;
      if (r.ok) broadcast({ type: READ_MARKS, root: repo.root, on: repo.on ?? null, by });
      if (!state.closed) done(r, cx);
    });
  }
  return { read, save, drop, close: () => { state.closed = true; drop(); } };
}
