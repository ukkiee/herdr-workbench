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
// "slow", and the memory keeps its pattern with its options (keyOf): it is not run again
// while the memory lives, by any find bar that shares it, whatever other patterns run
// meanwhile, a recount after an edit of the document and a find bar opened again included:
// each run would freeze every mod screen for another half second. Another find text or option
// is another key and runs. A find or drop that comes while a turn is still open counts the
// same, for a watch the host may not ring.
// Replace All makes its text in the same watched turns once every match is found: a
// replacement that makes a long text can hold a step too. A turn cut there stops it as "slow"
// for that replacement only, kept as typed (replacementText), and the pattern still counts.

import { queryOf, matchesFrom, spanPieces, spanOf } from "../../../core/domain/find-query.js";

export const TURN_MS = 20;
export const WATCH_MS = 1000;
// The cut keys a memory keeps, the oldest forgotten first: enough for every pattern one
// session tries, and few enough that a long replacement kept with one stays small.
export const SLOW_KEPT = 32;

// findTurns({ now?, memory? }) → {
//   find(cx, { source, query, limit?, replacement?, replacementText? }, report)
//       finds `query` (queryOf's input: { text, matchCase, words, regex }) in `source`, at
//       most `limit` matches (Infinity unless given: replace all), and drops the search going
//       before it, which reports nothing more.
//       `source` is a string, or an array of strings each searched on its own, as one text
//       of them joined with a line break: no match runs from one into the next, and offsets
//       are in that joined text.
//       With `replacement` (replacementOf's, for a string source), the matches' replacement
//       is made too (find-query.js spanPieces), in the same turns; `replacementText` is the
//       text it was read from, which a cut there is kept as.
//       The first turn runs in this call; report(event, cx) gets the cx of the call it runs
//       in, this one or a timer's:
//         { kind: "progress", count }        a turn ended with more to do; count so far
//         { kind: "done", matches, capped, span? }  every match (matchesFrom's), in order;
//                                            capped: stopped at `limit`, so more may follow;
//                                            span, with a replacement: replaceAllSpan's
//         { kind: "empty" }                  the find text is empty: nothing to find
//         { kind: "invalid" } | { kind: "vague" }  queryOf's errors, reported at once
//         { kind: "slow" }                   a turn was cut, now or the last time this
//                                            pattern (or this replacement) ran
//         { kind: "refused", count }         the host refused the next turn's timer (its
//                                            task limit); count found before it
//       A source, limit or replacement outside these, a report that is not a function,
//       or a query queryOf throws on throws here and leaves the search going.
//   drop()  the find bar closes: the search going stops and reports nothing more
// }
// `memory` holds the cut keys ({ slow: [{ key, build }] }, at most SLOW_KEPT), so a bar opened
// again remembers them: the host's find memory, which outlives its bars and is shared by them.
// Make the turns one per find bar, never at module level (copies may share modules).
export function findTurns({ now = Date.now, memory = { slow: [] } } = {}) {
  if (!memory || typeof memory !== "object" || !Array.isArray(memory.slow)) throw new TypeError("findTurns needs a memory object with a slow list");
  const state = { now, current: null, memory };
  return {
    find: (cx, request, report) => find(state, cx, request, report),
    drop: () => discard(state),
  };
}

function find(state, cx, { source, query, limit = Infinity, replacement = null, replacementText = null }, report) {
  const parts = typeof source === "string" ? [source] : partsOf(source);
  if (!(limit === Infinity || (Number.isInteger(limit) && limit >= 1))) throw new RangeError(`find limit ${String(limit)} is not a count`);
  if (replacement !== null && (!Array.isArray(replacement) || typeof source !== "string")) throw new TypeError("a replacement is replacementOf's, for a string source");
  if ((replacement === null) !== (replacementText === null) || (replacementText !== null && typeof replacementText !== "string")) {
    throw new TypeError("a replacement comes with the text it was read from");
  }
  if (typeof report !== "function") throw new TypeError("find needs a report function");
  const found = queryOf(query);
  discard(state);
  if (!found.ok || !found.pattern) {
    report({ kind: found.ok ? "empty" : found.error }, cx);
    return;
  }
  const key = keyOf(found);
  const build = replacementText;
  if (state.memory.slow.some((cut) => cut.key === key && (cut.build === null || cut.build === build))) {
    report({ kind: "slow" }, cx);
    return;
  }
  const search = {
    parts, query: found, limit, replacement, report, key, build, phase: "find", part: 0, base: 0, next: 0,
    matches: [], capped: false, pieces: null, built: 0, span: undefined, open: false, watch: null, later: null,
  };
  state.current = search;
  turn(state, search, cx);
}

function partsOf(source) {
  if (!Array.isArray(source) || !source.every((part) => typeof part === "string")) throw new TypeError(`find needs a string or an array of strings, not ${typeof source}`);
  return source.length ? source : [""];
}

// Two queries with the same pattern, flags and words option find the same.
function keyOf(found) {
  return `${found.pattern.flags} ${found.words} ${found.pattern.source}`;
}

// What a cut turn of `search` leaves in the memory: the pattern, and the replacement when the
// cut came while making it. The latest cut goes last, and the oldest past SLOW_KEPT goes.
function keepCut(memory, search) {
  const cut = { key: search.key, build: search.phase === "build" ? search.build : null };
  const kept = memory.slow.filter((old) => old.key !== cut.key || old.build !== cut.build);
  kept.push(cut);
  memory.slow = kept.slice(-SLOW_KEPT);
}

function discard(state) {
  const search = state.current;
  if (!search) return;
  state.current = null;
  if (search.open) keepCut(state.memory, search);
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
  // A turn that starts on the replacement makes at least one match's, so the search ends
  // however slow the clock reads.
  const began = search.phase;
  if (began === "find" && findSome(search, stop) && search.replacement) search.phase = "build";
  if (search.phase === "build" && (began === "build" || !stop())) buildSome(search, stop);
  search.open = false;
  search.watch?.cancel();
  search.watch = null;
  const ended = search.phase === "build" ? search.span !== undefined : search.phase === "found";
  if (ended) {
    state.current = null;
    const { matches, capped, span } = search;
    search.report({ kind: "done", matches, capped, ...(search.replacement ? { span } : {}) }, cx);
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

// Finds on until the clock says stop; true once nothing is left to find (then phase is
// "found", capped set).
function findSome(search, stop) {
  const { parts, query } = search;
  for (;;) {
    const text = parts[search.part];
    const found = matchesFrom(text, query, { from: search.next, limit: search.limit - search.matches.length, stop });
    for (const match of found.matches) {
      search.matches.push(search.base ? { ...match, start: match.start + search.base, end: match.end + search.base } : match);
    }
    search.next = found.next;
    if (!found.done && search.matches.length < search.limit) return false;
    if (!found.done || search.part === parts.length - 1) {
      search.capped = !found.done;
      search.phase = "found";
      return true;
    }
    search.base += text.length + 1;
    search.part++;
    search.next = 0;
    if (stop()) return false;
  }
}

// Makes the replacement on until the clock says stop; span set (null for no match) once done.
function buildSome(search, stop) {
  const { matches } = search;
  if (!matches.length) {
    search.span = null;
    return;
  }
  search.pieces ??= [];
  search.built = spanPieces(search.parts[0], matches, search.replacement, search.pieces, { from: search.built, stop });
  if (search.built === matches.length) search.span = spanOf(matches, search.pieces);
}

function watchRang(state, search, cx) {
  if (state.current !== search || !search.open) return;
  state.current = null;
  keepCut(state.memory, search);
  search.report({ kind: "slow" }, cx);
}
