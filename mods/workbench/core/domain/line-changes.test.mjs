// node --test: which lines a text changed against its base, moving between those changes, and
// the edit that puts a change's base lines back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lineChanges, nextChange, prevChange, rollbackEdit } from "./line-changes.js";

const range = (kind, start, end, baseStart, baseEnd) => ({ kind, start, end, baseStart, baseEnd });
const ranges = (base, text) => lineChanges(base, text).ranges;
const apply = (text, edit) => text.slice(0, edit.from) + edit.text + text.slice(edit.to);

test("a line put in is added, a line taken out is deleted and sits before the next line", () => {
  assert.deepEqual(ranges("a\nb\n", "a\nx\nb\n"), [range("added", 1, 2, 1, 1)]);
  assert.deepEqual(ranges("a\nb\nc\n", "a\nc\n"), [range("deleted", 1, 1, 1, 2)]);
  assert.deepEqual(ranges("a\nb\n", "a\n"), [range("deleted", 1, 1, 1, 2)], "after the last line");
});

test("a changed line is modified, one that differs only in spaces is whitespace", () => {
  assert.deepEqual(ranges("a\nb\nc\n", "a\nB\nc\n"), [range("modified", 1, 2, 1, 2)]);
  assert.deepEqual(ranges("a\n  b c\nd\n", "a\nb  c\t\nd\n"), [range("whitespace", 1, 2, 1, 2)]);
  assert.deepEqual(ranges("a b\n", "a c\n"), [range("modified", 0, 1, 0, 1)]);
  assert.deepEqual(ranges("f(a, b)\nz\n", "f(a,\n  b)\nz\n"), [range("whitespace", 0, 2, 0, 1)], "one line split in two, the same without spaces");
});

test("ranges come in order of their lines", () => {
  assert.deepEqual(ranges("1\n2\n3\n4\n5\n6\n", "1\nTWO\n3\n5\n6\n7\n"), [
    range("modified", 1, 2, 1, 2),
    range("deleted", 3, 3, 3, 4),
    range("added", 5, 6, 6, 6),
  ]);
});

test("line ends: CRLF and LF lines are the same, and so are a text with and without its last newline", () => {
  assert.deepEqual(ranges("a\nb\nc\n", "a\r\nb\r\nc\r\n"), []);
  assert.deepEqual(ranges("a\nb\nc\n", "a\r\nB\r\nc\r\n"), [range("modified", 1, 2, 1, 2)]);
  assert.deepEqual(ranges("a\r\nb\r\n", "a\nb\n"), []);
  assert.deepEqual(ranges("a\nb", "a\nb\n"), []);
  assert.deepEqual(ranges("a\nb\n", "a\nb"), []);
});

test("empty texts: nothing changed, every line added or every line deleted", () => {
  assert.deepEqual(ranges("", ""), []);
  assert.deepEqual(ranges("", "a\nb\n"), [range("added", 0, 2, 0, 0)]);
  assert.deepEqual(ranges("a\n", ""), [range("deleted", 0, 0, 0, 1)]);
  assert.deepEqual(ranges("", "\n"), [range("added", 0, 1, 0, 0)], "one empty line");
});

test("too many differing lines give null; a long text with one change does not", () => {
  const many = (n, word) => Array.from({ length: n }, (_, i) => `${word} ${i}`).join("\n") + "\n";
  assert.equal(lineChanges(many(50000, "old"), many(50000, "new")), null);
  const long = many(60000, "row");
  assert.deepEqual(ranges(long, long.replace("row 30000\n", "row 30000 changed\n")), [range("modified", 30000, 30001, 30000, 30001)]);
});

// Changes on lines 2-3, a deletion before line 6, and line 9 added.
const R = [range("modified", 2, 4, 2, 4), range("deleted", 6, 6, 6, 7), range("added", 9, 10, 10, 10)];

test("the next change starts below the caret line and does not hold it; none past the last", () => {
  assert.equal(nextChange(R, 0), R[0]);
  assert.equal(nextChange(R, 2), R[1], "the caret is in the first change");
  assert.equal(nextChange(R, 3), R[1]);
  assert.equal(nextChange(R, 5), R[1]);
  assert.equal(nextChange(R, 6), R[2], "a deletion holds the line after it");
  assert.equal(nextChange(R, 9), null, "does not go round to the first");
  assert.equal(nextChange(R, 12), null);
  assert.equal(nextChange([], 0), null);
});

test("the previous change starts above the caret line and does not hold it; none before the first", () => {
  assert.equal(prevChange(R, 12), R[2]);
  assert.equal(prevChange(R, 9), R[1], "the caret is in the last change");
  assert.equal(prevChange(R, 7), R[1]);
  assert.equal(prevChange(R, 6), R[0], "a deletion holds the line after it");
  assert.equal(prevChange(R, 4), R[0]);
  assert.equal(prevChange(R, 3), null, "does not go round to the last");
  assert.equal(prevChange(R, 0), null);
  assert.equal(prevChange([], 5), null);
});

// rollback(base, text, from, to) → the edit, after checking it leaves only the changes it didn't touch.
function rollback(base, text, from, to = from) {
  const before = ranges(base, text);
  const edit = rollbackEdit(base, text, before, from, to);
  if (edit) {
    const after = ranges(base, apply(text, edit));
    assert.ok(after.length < before.length, `the edit takes away a change: ${JSON.stringify(after)}`);
  }
  return edit;
}

test("rollback puts the base lines back in place of the change on the caret line", () => {
  assert.deepEqual(rollback("a\nb\nc\n", "a\nB\nc\n", 1), { from: 2, to: 4, text: "b\n" });
  assert.deepEqual(rollback("a\nb\nc\n", "a\nc\n", 1), { from: 2, to: 2, text: "b\n" }, "a deletion, from the line after it");
  assert.deepEqual(rollback("a\nc\n", "a\nb\nc\n", 1), { from: 2, to: 4, text: "" }, "an added line goes");
  assert.equal(rollback("a\nb\nc\n", "a\nB\nc\n", 0), null, "nothing changed on the caret line");
  assert.equal(rollback("a\n", "a\n", 0), null);
});

test("rollback writes the base lines with the text's own line end", () => {
  assert.deepEqual(rollback("a\nb\nc\n", "a\r\nB\r\nc\r\n", 1), { from: 3, to: 6, text: "b\r\n" });
  assert.deepEqual(rollback("a\nb\nc\n", "a\r\nc\r\n", 1), { from: 3, to: 3, text: "b\r\n" });
  assert.deepEqual(rollback("a\r\nb\r\n", "a\nB\n", 1), { from: 2, to: 4, text: "b\n" }, "a CRLF base into an LF text");
});

test("a selection rolls back every change it touches and keeps the lines between as they are", () => {
  const base = "a\nb\nc\nd\ne\n";
  assert.deepEqual(rollback(base, "a\nB\nc\nD\ne\n", 1, 3), { from: 2, to: 8, text: "b\nc\nd\n" });
  assert.deepEqual(rollback(base, "a\r\nB\r\nc\r\nD\r\ne\r\n", 0, 2), { from: 3, to: 6, text: "b\r\n" }, "only the first");
  assert.deepEqual(rollback(base, "a\r\nB\r\nc\nD\r\ne\r\n", 1, 3), { from: 3, to: 11, text: "b\r\nc\nd\r\n" }, "a line between keeps its own end");
  assert.deepEqual(rollback(base, "a\nB\nc\nD\ne\n", 3, 4), { from: 6, to: 8, text: "d\n" }, "only the second");
});

test("rollback at a last line without a newline keeps it without one", () => {
  assert.deepEqual(rollback("a\nb\n", "a\nB", 1), { from: 2, to: 3, text: "b" });
  assert.deepEqual(rollback("a\nb", "a", 0), { from: 1, to: 1, text: "\nb" }, "a deletion after the last line, from that line");
  assert.deepEqual(rollback("a", "a\nX", 1), { from: 1, to: 3, text: "" }, "an added last line goes with the newline before it");
});

test("rollback with an empty text or an empty base", () => {
  assert.deepEqual(rollback("a\nb\n", "", 0), { from: 0, to: 0, text: "a\nb\n" });
  assert.deepEqual(rollback("", "x\ny\n", 1), { from: 0, to: 4, text: "" });
});
