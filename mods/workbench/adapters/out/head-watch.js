// The HEAD watch: tells a copy's file tabs when the commit HEAD is on changes, so each reads
// its file as HEAD has it again (head-file.js). One watch per repository (machine and root),
// shared by the copy's tabs in it. It adds no folder watch, as every mod together may hold only
// so many: HEAD is read when the copy pokes it (a "changed" on the bus, a file opened) and
// every POLL while a listener is shown and the copy is drawn: a copy behind another Herdr tab
// reads once when it is drawn again. Takes the git runners as an argument and each call's cx, so
// it is tested without the app (head-watch.test.mjs).
//
// The watches live in what makeHeadWatches returns, held by one copy: copies hand each other
// nothing through module variables (docs/design.md, "사본과 상태").

import { readHead, headMoved } from "../../core/app/head-file.js";

// ms between reads while a listener is shown; the VCS widget reads as often.
export const POLL = 10000;

// makeHeadWatches({ gitOf, every? }) → {
//   listen({ on, root }, { head?, tell, shown? }, cx) → { show(shown, cx), stop(), retry(), know(hash) }
//       tell(hash, cx) is called when a read names another commit than the listener's `head`
//       (readHeadFile's; null for none yet), which then becomes its head; cx is the read's task.
//       Without `head` the first read that works sets it, telling nothing. shown (default
//       true): the listener is on screen, so its repository is read every `every` ms while the
//       copy is drawn (drawn). retry(): the listener's read of what it was told for failed, so
//       the next read that works tells it again, whatever commit it names. know(hash): the
//       listener read its file at commit `hash` (null for none yet) on its own, so that becomes
//       its head: a read naming another commit tells.
//   poke(repo?, cx?) → Promise  read HEAD now, the repository's or (none named) every watched
//                           one; resolves once the listeners have heard. A read already going is
//                           waited for and made once more after it: it may have started before
//                           what the poke tells of. Without a cx the read waits for the copy's
//                           next drawing or timer.
//   pokeRoot(root, cx?) → Promise  poke every watch of `root`, on whatever machine: a "changed"
//                           on the bus names the root alone.
//   pace(fire) → { after(cx), cancel() }  another of the copy's reads made again on a timer
//                           (change-track.js, a repository lookup) under the same rule as the
//                           watch's: after(cx) calls fire(cx) in a timer `every` ms later, unless
//                           the copy was not drawn since the last such timer; then, as when the
//                           host refuses the timer, fire is called once at the next drawing, in a
//                           timer. A timer's fire ends in a redraw (cx.notify), so a copy on screen
//                           is drawn before the next. cancel(): no timer, nothing owed.
//   drawn(cx)               from the copy's render: the copy is on screen. A copy behind another
//                           Herdr tab keeps its timers but is not drawn, so a timer finding it
//                           not drawn since the last one reads nothing and stops; the copy drawn
//                           again reads once then, in a timer, and the timer goes on. A timer's
//                           read ends in a redraw, so a copy on screen is drawn before the next.
//   close()                 the copy closes: every timer and listener goes
// }
// gitOf(on) → the git runner (git.js makeGit) for machine `on` (null: this computer).
// Every timer and task is asked of the cx of the call that wants it (the Herdr authoring guide:
// a cx is used only in its own callback). A timer or task the host refuses is asked for again
// at the next read, or the next drawing.
export function makeHeadWatches({ gitOf, every = POLL }) {
  const state = { gitOf, every, watches: new Map(), paced: new Set() };
  return {
    listen: (repo, listener, cx) => listen(state, repo, listener, cx),
    poke: (repo, cx) => poke(state, repo ? [state.watches.get(keyOf(repo))] : [...state.watches.values()], cx),
    pokeRoot: (root, cx) => poke(state, [...state.watches.values()].filter((watch) => watch.root === root), cx),
    pace: (fire) => pace(state, fire),
    drawn: (cx) => drawn(state, cx),
    close: () => close(state),
  };
}

const keyOf = ({ on = null, root }) => JSON.stringify([on, root]);

// A listener's head after retry(): no read names it, so the next one that works tells.
const UNHEARD = Symbol("unheard");

function listen(state, repo, { head, tell, shown = true } = {}, cx) {
  if (typeof repo?.root !== "string" || repo.root === "") throw new TypeError(`headWatch: a repository root, got ${JSON.stringify(repo?.root)}`);
  if (typeof tell !== "function") throw new TypeError("headWatch: tell must be a function");
  const key = keyOf(repo);
  let watch = state.watches.get(key);
  if (!watch) {
    // drawn: the copy was drawn since the watch's last timer. behind: a read is owed, skipped
    // while the copy was not drawn or asked for with no cx; the next drawing makes it (catchUp).
    watch = { key, root: repo.root, git: state.gitOf(repo.on ?? null), listeners: new Set(), reading: null, again: false, timer: null, drawn: true, behind: false, catchUp: null };
    state.watches.set(key, watch);
  }
  const listener = { head, tell, shown: Boolean(shown) };
  watch.listeners.add(listener);
  aim(state, watch, cx);
  return {
    show: (on, cx) => { listener.shown = Boolean(on); aim(state, watch, cx); },
    stop: () => {
      if (!watch.listeners.delete(listener)) return;
      if (watch.listeners.size === 0 && state.watches.get(watch.key) === watch) state.watches.delete(watch.key);
      aim(state, watch, null);
    },
    retry: () => { listener.head = UNHEARD; },
    know: (hash) => { listener.head = hash; },
  };
}

// The watch's timer is set while it is still the repository's and a listener is shown; with no
// cx it is only taken down.
function aim(state, watch, cx) {
  let wanted = state.watches.get(watch.key) === watch;
  if (wanted) wanted = [...watch.listeners].some((l) => l.shown);
  if (!wanted) {
    watch.timer?.cancel();
    watch.timer = null;
    return;
  }
  if (watch.timer || !cx) return;
  try { watch.timer = cx.timer.after(state.every, (cx) => tick(state, watch, cx)); }
  catch {
    watch.timer = null;
    watch.behind = true;
  }
}

// A read already going sets the next timer when it ends.
function tick(state, watch, cx) {
  watch.timer = null;
  if (watch.reading || !due(watch)) return;
  start(state, watch, false, cx, true);
}

// The rule every timer of the copy's keeps, the watch's and pace's: one finding the copy not
// drawn since the last reads nothing and leaves the read owed (behind) to the next drawing (owe).
function due(paced) {
  if (!paced.drawn) {
    paced.behind = true;
    return false;
  }
  paced.drawn = false;
  return true;
}

// Nothing may start inside render, so a read owed waits for a timer.
function owe(paced, cx, run) {
  paced.drawn = true;
  if (!paced.behind || paced.catchUp) return;
  try {
    paced.catchUp = cx.timer.after(0, (cx) => {
      paced.catchUp = null;
      if (paced.behind) run(cx);
    });
  } catch { paced.catchUp = null; }
}

// A pace is in state.paced, where drawings reach it, from its first after() until cancel(): a
// read made again keeps it there, so a drawing between two timers counts.
function pace(state, fire) {
  const paced = { drawn: true, behind: false, catchUp: null, timer: null, fire };
  return {
    after: (cx) => {
      if (paced.timer || paced.behind) return;
      // Asked for anew by a copy in use: drawn as far as this timer goes.
      if (!state.paced.has(paced)) paced.drawn = true;
      state.paced.add(paced);
      try {
        paced.timer = cx.timer.after(state.every, (cx) => {
          paced.timer = null;
          if (!due(paced)) return;
          fire(cx);
          cx.notify();
        });
      } catch {
        paced.timer = null;
        paced.behind = true;
      }
    },
    cancel: () => cancelPace(state, paced),
  };
}

function cancelPace(state, paced) {
  state.paced.delete(paced);
  paced.timer?.cancel();
  paced.timer = null;
  paced.catchUp?.cancel();
  paced.catchUp = null;
  paced.behind = false;
}

// A read in a task of its own, so what follows it (the next timer, a listener's read) has a cx.
// redraw: the read ends in a redraw (tick). A task the host refuses leaves the read owed.
function start(state, watch, poked, cx, redraw = false) {
  if (watch.reading) {
    if (poked) watch.again = true;
    return watch.reading;
  }
  return new Promise((done) => {
    try {
      cx.spawn(async (cx) => {
        try {
          await read(state, watch, poked, cx);
          if (redraw) cx.notify();
        } finally { done(); }
      });
    } catch {
      watch.behind = true;
      done();
    }
  });
}

function read(state, watch, poked, cx) {
  if (watch.reading) {
    if (poked) watch.again = true;
    return watch.reading;
  }
  const run = async () => {
    try {
      do {
        watch.again = false;
        watch.behind = false;
        hear(watch, await readHead(watch.git, watch.root), cx);
      } while (watch.again && watch.listeners.size > 0);
    } catch { /* the runner never throws; a broken one tells nothing, and the next read tries again */ }
    finally {
      watch.reading = null;
      aim(state, watch, cx);
    }
  };
  watch.reading = run();
  return watch.reading;
}

function hear(watch, r, cx) {
  // A Set's loop skips a listener deleted on the way, as when one's tell stops another.
  for (const listener of watch.listeners) {
    if (listener.head === undefined) {
      if (r.ok) listener.head = r.hash;
      continue;
    }
    if (!headMoved(listener.head, r)) continue;
    listener.head = r.hash;
    try { listener.tell(r.hash, cx); } catch { /* one listener's trouble is its own */ }
  }
}

function poke(state, watches, cx) {
  return Promise.all(watches.filter(Boolean).map((watch) => {
    if (cx) return start(state, watch, true, cx);
    if (watch.reading) {
      watch.again = true;
      return watch.reading;
    }
    watch.behind = true;
    return undefined;
  })).then(() => {});
}

// A read going owes nothing: it sets the next timer when it ends.
function drawn(state, cx) {
  for (const watch of state.watches.values()) {
    if (watch.reading) {
      watch.drawn = true;
      continue;
    }
    owe(watch, cx, (cx) => { if (state.watches.get(watch.key) === watch) start(state, watch, true, cx); });
  }
  for (const paced of state.paced) {
    owe(paced, cx, (cx) => {
      if (!state.paced.has(paced)) return;
      paced.behind = false;
      paced.fire(cx);
    });
  }
}

function close(state) {
  const all = [...state.watches.values()];
  state.watches.clear();
  for (const watch of all) {
    watch.listeners.clear();
    watch.catchUp?.cancel();
    watch.catchUp = null;
    aim(state, watch, null);
  }
  // A Set's loop goes on past the one it deletes.
  for (const paced of state.paced) cancelPace(state, paced);
}
