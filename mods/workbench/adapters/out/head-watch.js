// The HEAD watch: tells a copy's file tabs when the commit HEAD is on changes, so each reads
// its file as HEAD has it again (head-file.js). One watch per repository (machine and root),
// shared by the copy's tabs in it. It adds no folder watch, as every mod together may hold only
// so many: HEAD is read when the copy pokes it (a "changed" on the bus, a file opened) and
// every POLL while a listener is shown. Takes the host's timer and the git runners as
// arguments, so it is tested without the app (head-watch.test.mjs).
//
// The watches live in what makeHeadWatches returns, held by one copy: copies hand each other
// nothing through module variables (docs/design.md, "사본과 상태").

import { readHead, headMoved } from "../../core/app/head-file.js";

// ms between reads while a listener is shown; the VCS widget reads as often.
export const POLL = 10000;

// makeHeadWatches({ gitOf, arm, every? }) → {
//   listen({ on, root }, { head?, tell, shown? }) → { show(shown), stop(), retry(), know(hash) }
//       tell(hash) is called when a read names another commit than the listener's `head`
//       (readHeadFile's; null for none yet), which then becomes its head. Without `head` the
//       first read that works sets it, telling nothing. shown (default true): the listener is
//       on screen, so its repository is read every `every` ms. retry(): the listener's read of
//       what it was told for failed, so the next read that works tells it again, whatever
//       commit it names. know(hash): the listener read its file at commit `hash` (null for none
//       yet) on its own, so that becomes its head: a read naming another commit tells.
//   poke(repo?) → Promise   read HEAD now, the repository's or (none named) every watched one;
//                           resolves once the listeners have heard. A read already going is
//                           waited for and made once more after it: it may have started
//                           before what the poke tells of.
//   pokeRoot(root) → Promise  poke every watch of `root`, on whatever machine: a "changed" on
//                           the bus names the root alone.
//   close()                 the copy closes: every timer and listener goes
// }
// gitOf(on) → the git runner (git.js makeGit) for machine `on` (null: this computer).
// arm(ms, fire) → { cancel() }: the host's one-shot timer (cx.timer.after); it may throw, and a
// refused timer is asked for again after the next read.
export function makeHeadWatches({ gitOf, arm, every = POLL }) {
  const state = { gitOf, arm, every, watches: new Map() };
  return {
    listen: (repo, listener) => listen(state, repo, listener),
    poke: (repo) => poke(state, repo),
    pokeRoot: (root) => pokeRoot(state, root),
    close: () => close(state),
  };
}

const keyOf = ({ on = null, root }) => JSON.stringify([on, root]);

// A listener's head after retry(): no read names it, so the next one that works tells.
const UNHEARD = Symbol("unheard");

function listen(state, repo, { head, tell, shown = true } = {}) {
  if (typeof repo?.root !== "string" || repo.root === "") throw new TypeError(`headWatch: a repository root, got ${JSON.stringify(repo?.root)}`);
  if (typeof tell !== "function") throw new TypeError("headWatch: tell must be a function");
  const key = keyOf(repo);
  let watch = state.watches.get(key);
  if (!watch) {
    watch = { key, root: repo.root, git: state.gitOf(repo.on ?? null), listeners: new Set(), reading: null, again: false, timer: null };
    state.watches.set(key, watch);
  }
  const listener = { head, tell, shown: Boolean(shown) };
  watch.listeners.add(listener);
  aim(state, watch);
  return {
    show: (on) => { listener.shown = Boolean(on); aim(state, watch); },
    stop: () => {
      if (!watch.listeners.delete(listener)) return;
      if (watch.listeners.size === 0 && state.watches.get(watch.key) === watch) state.watches.delete(watch.key);
      aim(state, watch);
    },
    retry: () => { listener.head = UNHEARD; },
    know: (hash) => { listener.head = hash; },
  };
}

// The watch's timer is set while it is still the repository's and a listener is shown.
function aim(state, watch) {
  let wanted = state.watches.get(watch.key) === watch;
  if (wanted) wanted = [...watch.listeners].some((l) => l.shown);
  if (!wanted) {
    watch.timer?.cancel();
    watch.timer = null;
    return;
  }
  if (watch.timer) return;
  try { watch.timer = state.arm(state.every, () => { watch.timer = null; read(state, watch, false); }); }
  catch { watch.timer = null; }
}

function read(state, watch, poked) {
  if (watch.reading) {
    if (poked) watch.again = true;
    return watch.reading;
  }
  const run = async () => {
    try {
      do {
        watch.again = false;
        hear(watch, await readHead(watch.git, watch.root));
      } while (watch.again && watch.listeners.size > 0);
    } catch { /* the runner never throws; a broken one tells nothing, and the next read tries again */ }
    finally {
      watch.reading = null;
      aim(state, watch);
    }
  };
  watch.reading = run();
  return watch.reading;
}

function hear(watch, r) {
  // A Set's loop skips a listener deleted on the way, as when one's tell stops another.
  for (const listener of watch.listeners) {
    if (listener.head === undefined) {
      if (r.ok) listener.head = r.hash;
      continue;
    }
    if (!headMoved(listener.head, r)) continue;
    listener.head = r.hash;
    try { listener.tell(r.hash); } catch { /* one listener's trouble is its own */ }
  }
}

function poke(state, repo) {
  if (repo) {
    const watch = state.watches.get(keyOf(repo));
    return watch ? read(state, watch, true) : Promise.resolve();
  }
  return Promise.all([...state.watches.values()].map((watch) => read(state, watch, true))).then(() => {});
}

function pokeRoot(state, root) {
  const watches = [...state.watches.values()].filter((watch) => watch.root === root);
  return Promise.all(watches.map((watch) => read(state, watch, true))).then(() => {});
}

function close(state) {
  const all = [...state.watches.values()];
  state.watches.clear();
  for (const watch of all) {
    watch.listeners.clear();
    aim(state, watch);
  }
}
