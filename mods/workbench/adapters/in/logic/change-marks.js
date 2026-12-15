// Where the change marks beside the editor sit: one per run of slices of the view's height
// (find.js MARK_SLICES, as the find bar's marks) that hold changed lines. No Herdr imports, so
// it runs under `node --test`.
import { MARK_SLICES } from "./find.js";

// Which kind a slice holding ranges of several kinds is drawn as: the first of these it holds.
const FIRST = ["modified", "added", "whitespace", "deleted"];

// changeMarks(ranges, lines, slices) → [{ top, height, kind }], top and height shares (0 to 1)
// of the view's height, in order from the top. `ranges` are line-changes.js lineChanges'
// ranges and `lines` how many lines the view draws; a line's share is its place among them, as
// in find.js markShares.
// - A range covers every slice its lines touch, so a mark is never shorter than a slice.
// - Slices side by side that are drawn as the same kind make one mark: a long range is one
//   long mark, never a mark per slice.
// - A deletion has no lines: its mark is at the slice where the line after it starts, with a
//   height of 0 (the drawing gives every mark its least height), and is never joined to the
//   next slice's deletion.
// So there are never more marks than slices. No lines, or no ranges, make none.
// rangesWithin(ranges, lines) → the ranges on the first `lines` lines, for a view that draws
// fewer lines than its text has (code-rows.js stops at its limits): a range past them goes,
// one over their end is cut there. A deletion right after the last line drawn stays, at the end.
export function rangesWithin(ranges, lines) {
  return ranges.filter((range) => range.start < lines || (range.start === lines && range.end === lines))
    .map((range) => (range.end > lines ? { ...range, end: lines } : range));
}

export function changeMarks(ranges, lines, slices = MARK_SLICES) {
  if (!Number.isInteger(lines) || lines < 0) throw new RangeError(`changeMarks: lines ${String(lines)}`);
  if (lines === 0 || !ranges.length) return [];
  // Per slice, the index in FIRST of the kind it is drawn as; FIRST.length while it holds none.
  const none = FIRST.length;
  const drawn = new Uint8Array(slices).fill(none);
  for (const range of ranges) {
    const rank = FIRST.indexOf(range.kind);
    if (rank < 0) throw new Error(`no change kind ${String(range.kind)}`);
    const { start, end } = range;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || end > lines) {
      throw new RangeError(`changeMarks: range ${String(start)}..${String(end)} of ${lines} lines`);
    }
    const from = Math.min(slices - 1, Math.floor((start * slices) / lines));
    const to = end > start ? Math.ceil((end * slices) / lines) : from + 1;
    for (let s = from; s < to; s++) if (rank < drawn[s]) drawn[s] = rank;
  }
  const marks = [];
  for (let s = 0; s < slices;) {
    const rank = drawn[s];
    if (rank === none) { s++; continue; }
    const kind = FIRST[rank];
    let next = s + 1;
    if (kind !== "deleted") while (next < slices && drawn[next] === rank) next++;
    marks.push({ top: s / slices, height: kind === "deleted" ? 0 : (next - s) / slices, kind });
    s = next;
  }
  return marks;
}
