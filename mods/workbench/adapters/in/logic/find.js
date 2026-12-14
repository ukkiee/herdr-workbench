// Find in the code view and the sources (the find bar): where a query occurs in the editor's
// text, which occurrence a step moves to, and what the bar's count reads. No Herdr imports, so
// it runs under `node --test`. Offsets are UTF-16 code units, as the editor's selected_range()
// and set_selected_range() count them, and as JS strings index.
import { wordsOf } from "../../../core/i18n/i18n.js";
import { queryOf, matchesFrom } from "../../../core/domain/find-query.js";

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

// The occurrences of `query` in `text`, ignoring case, as [{ start, end }] in order, at most
// `limit`: find-query.js with match case, words and regex off. An empty query has none.
export function findMatches(text, query, limit = MATCH_LIMIT) {
  const found = queryOf({ text: String(query ?? ""), matchCase: false, words: false, regex: false });
  // Written-as-is text always compiles and never matches the empty string.
  if (!found.ok) throw new Error(`find of written text failed: ${found.error}`);
  return matchesFrom(String(text ?? ""), found, { limit }).matches.map(({ start, end }) => ({ start, end }));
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

// Where the marks beside the editor sit, as shares (0 to 1) of the editor's height: `shares`,
// one per slice (MARK_SLICES) holding an occurrence, in order, at the slice's start; `current`,
// the middle of occurrence `at`'s line, or null. The share of a line is its place among the
// text's lines, which is where the editor draws it while no line wraps: exact in the code
// view, close in a source, whose long lines wrap.
export function markShares(text, matches, at, slices = MARK_SLICES) {
  const source = String(text ?? "");
  let lines = 1;
  for (let i = source.indexOf("\n"); i >= 0; i = source.indexOf("\n", i + 1)) lines++;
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

// What the bar's count reads for `query`: nothing before a query is typed, "0 results",
// "3/12" on an occurrence, or the count alone ("1 result", "12 results"). A count at the limit
// reads "10000+".
export function findLabel(query, matches, at, tr) {
  const words = wordsOf(tr);
  if (!query) return "";
  if (!matches.length) return words("find.none");
  const count = matches.length >= MATCH_LIMIT ? `${MATCH_LIMIT}+` : String(matches.length);
  if (at >= 0) return words("find.at", { at: at + 1, count });
  return matches.length === 1 ? words("find.one") : words("find.count", { count });
}
