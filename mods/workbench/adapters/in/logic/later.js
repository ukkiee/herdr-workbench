// Work a screen puts off to a timer or a task. Pure: no herdr import (later.test.mjs).
//
// Herdr refuses a host task past 1024 outstanding for every mod together: cx.timer.after,
// cx.spawn, cx.sleep, exec and folder watches throw then (docs/herdr-mod-platform.md). What
// a screen marked for the timer or the task ("a timer will take the move up", "loading", the
// write lock) must not stay marked when the host refuses it: the mark would skip every later
// try, for as long as the copy lives.

// oneTimer() → {
//   after(cx, ms, fn) → bool  sets a timer that calls fn(cx), unless one set here still waits;
//                             true when this call set one. A refused timer sets nothing, so
//                             the next call tries again.
//   busy()                    a timer set here still waits
// }
// For what render notices and leaves to a timer (render may start nothing itself).
export function oneTimer() {
  const state = { set: false };
  return { after: (cx, ms, fn) => setOnce(state, cx, ms, fn), busy: () => state.set };
}

function setOnce(state, cx, ms, fn) {
  if (state.set) return false;
  state.set = true;
  try { cx.timer.after(ms, (cx) => { state.set = false; fn(cx); }); }
  catch { state.set = false; }
  return state.set;
}

// Switching spaces or tabs quickly passes through folders the person never stops on. A
// panel that follows the focused folder reads one moved to within this long of the move
// before only once it has stayed the same this long. A move by itself, which most are, is
// read at once. What a move shows at once (the folder's remembered view, or its skeleton)
// shows at once either way.
export const DWELL = 500;

// dwell({ now?, eachWaits? }) → {
//   moved()            the followed folder changed now. With no other move in the DWELL ms
//                      before, its reads start at once; else they wait DWELL ms from now.
//                      A read held for the folder left is dropped: only a hold made after
//                      the move counts for late()
//   hold(cx, fn) → bool  true while the folder hasn't stayed DWELL ms: the read waits, and
//                      one timer calls fn(cx) when the time is up (fn reads again; a call
//                      while that timer waits sets no other). False once it has: read now.
//   late()             a read was held, its timer couldn't be set, and the time is up: the
//                      screen's render or poll takes it up. A timer that rang took its hold
//                      with it, whatever fn did then
// }
// eachWaits: a move by itself waits too. For a read ahead nobody asked for (log-details.js
// warm): read at once, the first commit of every walk through the list would cost its git calls.
// Before the first move nothing is held: a panel's first look reads at once. A place with no
// folder never calls hold, so it is never late: a late() that held there would have the
// screen's render ask for a read that returns before hold, on every redraw.
export function dwell({ now = Date.now, eachWaits = false } = {}) {
  // turn: moves on when the timer set is no longer wanted, so that one calls nothing.
  const state = { now, last: -Infinity, until: 0, held: false, set: false, turn: 0 };
  return {
    moved: () => {
      const at = state.now(), waits = eachWaits || at - state.last < DWELL;
      state.last = at; state.until = waits ? at + DWELL : at; state.held = false;
      // A timer still set here is one the app is late to ring: this move is read without it.
      if (!waits && state.set) { state.set = false; state.turn++; }
    },
    hold: (cx, fn) => hold(state, cx, fn),
    late: () => state.held && !state.set && state.now() >= state.until,
  };
}

function hold(state, cx, fn) {
  const left = state.until - state.now();
  if (left <= 0) { state.held = false; return false; }
  state.held = true;
  if (state.set) return true;
  state.set = true;
  const turn = state.turn;
  try { cx.timer.after(left, (cx) => { if (turn !== state.turn) return; state.set = false; state.held = false; fn(cx); }); }
  catch { state.set = false; }
  return true;
}

// A peek (focus-repo.js peekOpen) covers most of the window: the screens under it read
// nothing while it is open, and the first look after it closes reads once.
export const PEEK_LOOK = 1000;

// peekHold(peeking, resume) → {
//   hold(cx, ask?) → bool  asked where a read would start. True while peeking(): the read is
//                          put off, `ask` (if given) kept with it, and one timer looks every
//                          PEEK_LOOK ms; once the peek is over it calls resume(cx, asks) once,
//                          `asks` the Set of what was kept. Once the peek is over and before
//                          that, a hold is true too, its ask kept with the rest, and resume
//                          runs from a 0 ms timer: the reads one event asks for (a widget's and
//                          its panel's) go with the reads put off, once, not beside them. False
//                          with no peek open and nothing put off: read now
//   pending() → bool       reads are put off: a screen whose own check reads nothing asks
//                          hold anyway, so reads left by refused timers are made
// }
// resume's own reads find nothing put off, so their holds are false. A timer the host
// refuses keeps the reads put off: the next hold under the peek sets one again. After the
// peek, a 0 ms timer refused leaves them to the look, or with none calls resume at once.
export function peekHold(peeking, resume) {
  let asks = null, look = null, soon = false;
  const take = (cx) => {
    if (!asks) return;
    const put = asks;
    asks = null; soon = false; look?.cancel(); look = null;
    each(() => resume(cx, put));
  };
  return {
    hold: (cx, ask) => {
      const open = peeking();
      if (!open && !asks) return false;
      if (!asks) asks = new Set();
      if (ask) asks.add(ask);
      if (!open) {
        if (soon) return true;
        try { cx.timer.after(0, (cx) => take(cx)); soon = true; }
        catch { if (!look) take(cx); }
        return true;
      }
      if (look) return true;
      try { look = cx.timer.every(PEEK_LOOK, (cx) => { if (!peeking()) take(cx); }); }
      catch { look = null; }
      return true;
    },
    pending: () => asks !== null,
  };
}

// awayHold(away, resume) → {
//   hold(cx, ask?) → bool  peekHold's, for the reads a screen makes on its own (its timer's, its
//                          folder watch's) while nobody can see it: put off while away(), and
//                          resume(cx, asks) makes what is still owed within PEEK_LOOK ms of its end
//   read(ask?)             a read that answers `ask` starts now, whoever asked for it: what was
//                          put off before it is not owed any more
// }
// ask defaults to "read". Reads asked for by name don't come here, and a read may also be put
// off under a peek (peekHold) at the same time: whichever ends last, the screen reads once,
// because the read made first takes the other's off. A read put off after it started is owed
// again. Call read() after every hold, where the read is sure to start.
export function awayHold(away, resume) {
  const owed = new Set();
  const inner = peekHold(away, (cx) => {
    if (!owed.size) return;
    const asks = new Set(owed);
    owed.clear();
    resume(cx, asks);
  });
  return {
    // Owed before it is held: a hold whose timers the host refuses may resume at once.
    hold: (cx, ask = "read") => {
      owed.add(ask);
      if (inner.hold(cx)) return true;
      owed.delete(ask);
      return false;
    },
    read: (ask = "read") => { owed.delete(ask); },
  };
}

// A read that most often answers at once (a commit's files) would flash its skeleton for a
// frame or two each time. For this long a screen keeps what it showed, and the answer
// replaces it in one step; past it, the screen shows that it waits.
export const GRACE = 300;

// grace({ now? }) → {
//   start(cx, fn) → bool  a wait begins now, unless one is already counted: moving on while
//                         one waits (another pick before the last one's answer) is the same
//                         wait, so GRACE runs from its first start and a fast walk through a
//                         list doesn't keep what was shown before it on screen for good. When
//                         this call begins a wait, one timer calls fn(cx) once GRACE is up
//                         (the screen redraws) and this returns true. A timer the host
//                         refuses sets nothing, but the wait still counts: the screen's next
//                         redraw finds over()
//   skip()                the wait counts as past GRACE from now on: for a screen that already
//                         shows that it waits, so it goes on showing it
//   waiting() → bool      a wait is counted
//   over() → bool         it is counted and has lasted GRACE ms, or was skipped
//   end()                 the answer came: the next start counts afresh, and a timer set for
//                         the wait that ended calls nothing
// }
export function grace({ now = Date.now } = {}) {
  // since: when the wait began (-Infinity once skipped), null while none is counted.
  // turn: one per wait, so the timer of one that ended stays quiet.
  const state = { since: null, turn: 0 };
  return {
    start: (cx, fn) => {
      if (state.since !== null) return false;
      state.since = now();
      const turn = state.turn;
      try { cx.timer.after(GRACE, (cx) => { if (turn === state.turn) fn(cx); }); return true; }
      catch { return false; }
    },
    skip: () => { state.since = -Infinity; },
    waiting: () => state.since !== null,
    over: () => state.since !== null && now() - state.since >= GRACE,
    end: () => { state.since = null; state.turn++; },
  };
}

// What Herdr says when it refuses a task or a timer (docs/herdr-mod-platform.md).
const REFUSED = /outstanding host task limit/;

// each(...fns): calls every fn in turn, also past one whose task or timer the host refuses.
// For reads made one after another (a panel's parts, a preview beside its folder, the read
// that waited and the redraw after it): a refused one costs only itself, and the screen's
// next read or poll asks again, so its refusal is not thrown on. Any other error is, once
// every fn has run.
export function each(...fns) {
  let error = null;
  for (const fn of fns) {
    try { fn(); }
    catch (e) { if (!error && !REFUSED.test(String(e?.message ?? e))) error = e; }
  }
  if (error) throw error;
}

// spawnOrUndo(cx, undo, body): cx.spawn(body). When the host refuses the task, undo() puts
// back what was set for it (a "loading" mark, the write lock) and the refusal is thrown on,
// as cx.spawn would have, so it is still reported.
export function spawnOrUndo(cx, undo, body) {
  try { return cx.spawn(body); }
  catch (error) { undo(); throw error; }
}
