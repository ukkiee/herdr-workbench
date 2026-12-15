// node --test: where the change marks beside the editor sit, from a text's changed line ranges.
// Expected places are worked out by hand from small inputs: a mark's top and height are shares
// of the view's height, on the slices of MARK_SLICES (or the slices a test passes).
import { test } from "node:test";
import assert from "node:assert/strict";
import { changeMarks, rangesWithin } from "./change-marks.js";
import { MARK_SLICES } from "./find.js";

const range = (kind, start, end) => ({ kind, start, end, baseStart: 0, baseEnd: 0 });
const mark = (top, height, kind) => ({ top, height, kind });

test("no lines or no ranges make no marks", () => {
  assert.deepEqual(changeMarks([], 10), []);
  assert.deepEqual(changeMarks([range("deleted", 0, 0)], 0), [], "an empty text: the base was taken out whole");
});

test("a range's mark starts at its first line and is as tall as its lines", () => {
  assert.deepEqual(changeMarks([range("modified", 3, 4)], 10), [mark(0.3, 0.1, "modified")]);
  assert.deepEqual(changeMarks([range("whitespace", 9, 10)], 10), [mark(0.9, 0.1, "whitespace")]);
});

test("a long range is one long mark, over every slice it touches", () => {
  assert.deepEqual(changeMarks([range("added", 0, 5)], 10), [mark(0, 0.5, "added")]);
  assert.deepEqual(changeMarks([range("added", 0, 2000)], 4000), [mark(0, 0.5, "added")]);
  // Lines 1 and 2 of 10 fall in slices 0 and 1 of 4: the mark covers both slices whole.
  assert.deepEqual(changeMarks([range("modified", 1, 3)], 10, 4), [mark(0, 0.5, "modified")]);
});

test("a deletion is a mark of no height (drawn at the least) where its next line starts", () => {
  assert.deepEqual(changeMarks([range("deleted", 4, 4)], 10), [mark(0.4, 0, "deleted")]);
  assert.deepEqual(changeMarks([range("deleted", 10, 10)], 10), [mark(499 / 500, 0, "deleted")], "after the last line: the last slice");
  assert.deepEqual(changeMarks([range("deleted", 0, 0), range("deleted", 10, 10)], 100, 10), [mark(0, 0, "deleted"), mark(0.1, 0, "deleted")], "deletions in slices side by side stay apart");
});

test("ranges in one slice share one mark: modified, then added, then whitespace, then deleted", () => {
  // 100 lines in 10 slices: lines 0 to 9 are slice 0.
  for (const [low, high] of [["deleted", "whitespace"], ["whitespace", "added"], ["added", "modified"], ["deleted", "modified"]]) {
    const pair = [range(low, 2, low === "deleted" ? 2 : 3), range(high, 5, 6)];
    assert.deepEqual(changeMarks(pair, 100, 10), [mark(0, 0.1, high)], `${high} over ${low}`);
    assert.deepEqual(changeMarks(pair.reverse(), 100, 10), [mark(0, 0.1, high)], `${high} over ${low}, given the other way round`);
  }
});

test("many ranges make at most a mark per slice, and slices side by side of one kind one mark", () => {
  assert.equal(MARK_SLICES, 500);
  // 4,000 lines: 8 lines a slice. A range on every other line, the four kinds in turn: every
  // slice holds a modified line, so the whole height is one modified mark.
  const kinds = ["modified", "added", "whitespace", "deleted"];
  const every = Array.from({ length: 2000 }, (_, i) => (kinds[i % 4] === "deleted" ? range("deleted", 2 * i, 2 * i) : range(kinds[i % 4], 2 * i, 2 * i + 1)));
  assert.deepEqual(changeMarks(every, 4000), [mark(0, 1, "modified")]);
  // A line added in even slices and a line of whitespace in odd ones: 500 marks, one a slice.
  const turns = Array.from({ length: 500 }, (_, i) => range(i % 2 ? "whitespace" : "added", 8 * i + 3, 8 * i + 4));
  const marks = changeMarks(turns, 4000);
  assert.equal(marks.length, 500);
  assert.deepEqual(marks.slice(0, 2), [mark(0, 1 / 500, "added"), mark(1 / 500, 1 / 500, "whitespace")]);
  assert.deepEqual(marks.at(-1), mark(499 / 500, 1 / 500, "whitespace"));
});

test("an unknown kind, a range outside the lines and lines that are no count are refused", () => {
  assert.throws(() => changeMarks([range("moved", 0, 1)], 10), /no change kind moved/);
  assert.throws(() => changeMarks([range("added", 5, 11)], 10), RangeError);
  assert.throws(() => changeMarks([range("added", 5, 4)], 10), RangeError);
  assert.throws(() => changeMarks([range("added", -1, 1)], 10), RangeError);
  assert.throws(() => changeMarks([], -1), RangeError);
  assert.throws(() => changeMarks([], 1.5), RangeError);
});

test("a view that draws fewer lines than the text has keeps the ranges on its lines, cut at its end", () => {
  const ranges = [range("modified", 1, 2), range("added", 3, 6), range("deleted", 7, 7), range("modified", 8, 9)];
  // 4 lines drawn: the range over lines 3 to 5 ends at the view's end, and those from line 4 on go.
  assert.deepEqual(rangesWithin(ranges, 4), [range("modified", 1, 2), range("added", 3, 4)]);
  // A deletion before the first line not drawn is at the view's end: still drawn.
  assert.deepEqual(rangesWithin([range("deleted", 4, 4)], 4), [range("deleted", 4, 4)]);
  assert.deepEqual(rangesWithin(ranges, 0), [], "no lines drawn");
  assert.deepEqual(rangesWithin(ranges, 9), ranges, "every line drawn: the same ranges");
  assert.doesNotThrow(() => changeMarks(rangesWithin(ranges, 4), 4));
});
