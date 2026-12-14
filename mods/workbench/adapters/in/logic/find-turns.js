// Find split into timer turns, so neither a long text nor a slow pattern holds one Herdr
// handler past its limits. Pure: the host's timer comes in through cx and the clock as an
// argument, no herdr import (find-turns.test.mjs).
//
// A turn finds for TURN_MS, then leaves the rest to a 0 ms timer. Render shares the thread
// and Herdr stops a render past 50 ms, so a turn takes less than half of that.
//
// One exec can't be split: a pattern that backtracks without end holds its turn until Herdr
// cuts the step (about 0.5 s), and a cut step stops where it stands, running no catch and no
// finally. So each turn sets a WATCH_MS timer before it starts and cancels it when it ends.
// Herdr still rings a timer set before a cut step (late by up to about half a second,
// measured on 0.1.21), so a watch that rings means its turn was cut. That search stops as
// "slow", and its pattern is not run again until the find text or an option changes, a
// recount after an edit of the document included: each run would freeze every mod screen for
// another half second. A find or drop that comes while a turn is still open counts the same,
// for a watch the host may not ring.

import { queryOf, matchesFrom } from "../../../core/domain/find-query.js";

export const TURN_MS = 20;
export const WATCH_MS = 1000;

// findTurns({ now? }) → {
//   find(cx, { source, query, limit? }, report)
//       finds `query` (queryOf's input: { text, matchCase, words, regex }) in `source`, at
//       most `limit` matches (Infinity unless given: replace all), and drops the search
//       going before it, which reports nothing more. The first turn runs in this call;
//       report(event, cx) gets the cx of the call it runs in, this one or a timer's:
//         { kind: "progress", count }        a turn ended with more to find; count so far
//         { kind: "done", matches, capped }  every match (matchesFrom's), in order; capped:
//                                            stopped at `limit`, so more may follow
//         { kind: "empty" }                  the find text is empty: nothing to find
//         { kind: "invalid" } | { kind: "vague" }  queryOf's errors, reported at once
//         { kind: "slow" }                   a turn was cut, now or the last time this
//                                            pattern ran
//         { kind: "refused", count }         the host refused the next turn's timer (its
//                                            task limit); count found before it
//       A source that is not a string, a limit that is not a count, a report that is not a
//       function, or a query queryOf throws on throws here and leaves the search going.
//   drop()  the find bar closes: the search going stops and reports nothing more
// }
// Make one per find bar, never at module level (copies may share modules).
export function findTurns({ now = Date.now } = {}) {
  const state = { now, current: null, slow: null };
  return {
    find: (cx, request, report) => find(state, cx, request, report),
    drop: () => discard(state),
  };
}

function find(state, cx, { source, query, limit = Infinity }, report) {
  if (typeof source !== "string") throw new TypeError(`find needs a string, not ${typeof source}`);
  if (!(limit === Infinity || (Number.isInteger(limit) && limit >= 1))) throw new RangeError(`find limit ${String(limit)} is not a count`);
  if (typeof report !== "function") throw new TypeError("find needs a report function");
  const found = queryOf(query);
  discard(state);
  if (!found.ok || !found.pattern) {
    state.slow = null;
    report({ kind: found.ok ? "empty" : found.error }, cx);
    return;
  }
  const key = keyOf(found);
  if (state.slow === key) {
    report({ kind: "slow" }, cx);
    return;
  }
  state.slow = null;
  const search = { source, query: found, limit, report, key, next: 0, matches: [], open: false, watch: null, later: null };
  state.current = search;
  turn(state, search, cx);
}

// Two queries with the same pattern, flags and words option find the same.
function keyOf(found) {
  return `${found.pattern.flags} ${found.words} ${found.pattern.source}`;
}

function discard(state) {
  const search = state.current;
  if (!search) return;
  state.current = null;
  if (search.open) state.slow = search.key;
  search.watch?.cancel();
  search.later?.cancel();
}

function turn(state, search, cx) {
  if (state.current !== search) return;
  search.later = null;
  // A refused watch leaves the turn unwatched; a cut one is still caught by the next find.
  try { search.watch = cx.timer.after(WATCH_MS, (cx) => watchRang(state, search, cx)); }
  catch { search.watch = null; }
  // Nothing below may sit in a try/finally to close the turn: a cut step runs no finally,
  // and `open` left true is how a later find knows this turn was cut.
  search.open = true;
  const started = state.now();
  const stop = () => state.now() - started >= TURN_MS;
  const found = matchesFrom(search.source, search.query, { from: search.next, limit: search.limit - search.matches.length, stop });
  search.open = false;
  search.watch?.cancel();
  search.watch = null;
  for (const match of found.matches) search.matches.push(match);
  search.next = found.next;
  const capped = !found.done && search.matches.length >= search.limit;
  if (found.done || capped) {
    state.current = null;
    search.report({ kind: "done", matches: search.matches, capped }, cx);
    return;
  }
  try { search.later = cx.timer.after(0, (cx) => turn(state, search, cx)); }
  catch {
    state.current = null;
    search.report({ kind: "refused", count: search.matches.length }, cx);
    return;
  }
  search.report({ kind: "progress", count: search.matches.length }, cx);
}

function watchRang(state, search, cx) {
  if (state.current !== search || !search.open) return;
  state.current = null;
  state.slow = search.key;
  search.report({ kind: "slow" }, cx);
}
