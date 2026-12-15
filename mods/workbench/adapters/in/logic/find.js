// Find in the code view and the sources (the find bar): which occurrence a step moves to, where
// the marks beside the editor sit, and what the bar's count reads; the matches themselves come
// from core/domain/find-query.js through find-turns.js. No Herdr imports, so
// it runs under `node --test`. Offsets are UTF-16 code units, as the editor's selected_range()
// and set_selected_range() count them, and as JS strings index.
import { wordsOf } from "../../../core/i18n/i18n.js";

// More occurrences than this are not counted: a one-letter query in a 1 MB file would make a
// list too long to be of use, and the bar then reads "10000+".
export const MATCH_LIMIT = 10000;

const STEPS = ["type", "next", "previous"];

// A selection longer than this does not seed the query.
const SEED_LIMIT = 200;

// How finely the marks beside the editor are placed: the occurrences whose lines fall in one of
// this many slices of the text share one mark.
export const MARK_SLICES = 500;

// The query the find bar starts with: the editor's selection (`range` of `text`) when it is
// one line of at most SEED_LIMIT units, else nothing.
export function seedOf(text, range) {
  const picked = String(text ?? "").slice(range.start, range.end);
  return picked && !picked.includes("\n") && picked.length <= SEED_LIMIT ? picked : "";
}

// The occurrence a step lands on, from the editor's `selection` ({ start, end }), wrapping
// around the text; -1 when there is none.
//   "type"      the query changed: the first that starts at or after the selection's start,
//               so typing on keeps the occurrence in place
//   "next"      the first after the selection, past it when it is an occurrence
//   "previous"  the last that starts before the selection's start
export function matchIndex(matches, selection, step) {
  if (!STEPS.includes(step)) throw new Error(`no find step ${String(step)}`);
  if (!matches.length) return -1;
  const { start, end } = selection;
  if (step === "previous") {
    for (let i = matches.length - 1; i >= 0; i--) if (matches[i].start < start) return i;
    return matches.length - 1;
  }
  const from = step === "next" ? end : start;
  const at = matches.findIndex((match) => match.start >= from);
  return at < 0 ? 0 : at;
}

// How many lines the editor draws for `text`: one more than its line breaks, so a last line
// break starts an empty line. The marks beside the editor are placed among these.
export function lineCount(text) {
  let lines = 1;
  for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) lines++;
  return lines;
}

// Where the marks beside the editor sit, as shares (0 to 1) of the editor's height: `shares`,
// one per slice (MARK_SLICES) holding an occurrence, in order, at the slice's start; `current`,
// the middle of occurrence `at`'s line, or null. The share of a line is its place among the
// text's lines, which is where the editor draws it while no line wraps: exact in the code
// view, close in a source, whose long lines wrap. `lines`, when given, is how many lines are
// drawn, for a view that draws no line after a last line break (code-rows.js): none for an
// empty text, which has no match to mark either.
export function markShares(text, matches, at, slices = MARK_SLICES, lines = null) {
  const source = String(text ?? "");
  if (lines === null) lines = lineCount(source);
  if (!Number.isInteger(lines) || lines < 0 || (lines === 0 && matches.length)) throw new RangeError(`markShares: lines ${String(lines)} for ${matches.length} matches`);
  if (lines === 0) return { shares: [], current: null };
  const shares = [];
  let current = null;
  let line = 0;
  let next = source.indexOf("\n");
  let last = -1;
  matches.forEach((match, index) => {
    while (next >= 0 && next < match.start) {
      line++;
      next = source.indexOf("\n", next + 1);
    }
    const share = (line + 0.5) / lines;
    const slice = Math.min(slices - 1, Math.floor(share * slices));
    if (slice !== last) shares.push(slice / slices);
    last = slice;
    if (index === at) current = share;
  });
  return { shares, current };
}

// The occurrence the selection is exactly, or -1: after an edit the bar counts again and
// shows a place only while the selection still covers one.
export function matchAt(matches, selection) {
  return matches.findIndex((match) => match.start === selection.start && match.end === selection.end);
}

// What the bar's count reads for `query` with `count` matches found (so far, while a search
// goes on): nothing before a query is typed, "0 results", "3/12" on an occurrence, or the count
// alone ("1 result", "12 results"). A count at the limit reads "10000+".
export function findLabel(query, count, at, tr) {
  const words = wordsOf(tr);
  if (!Number.isInteger(count) || count < 0) throw new TypeError(`findLabel: count ${String(count)}`);
  if (!query) return "";
  if (!count) return words("find.none");
  const shown = count >= MATCH_LIMIT ? `${MATCH_LIMIT}+` : String(count);
  if (at >= 0) return words("find.at", { at: at + 1, count: shown });
  return count === 1 ? words("find.one") : words("find.count", { count: shown });
}
