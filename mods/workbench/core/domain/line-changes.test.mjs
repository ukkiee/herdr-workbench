// node --test: which lines a text changed against its base, moving between those changes, and
// the edit that puts a change's base lines back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lineChanges, nextChange, prevChange, rollbackEdit } from "./line-changes.js";

const range = (kind, start, end, baseStart, baseEnd) => ({ kind, start, end, baseStart, baseEnd });
const ranges = (base, text) => lineChanges(base, text).ranges;
const apply = (text, edit) => text.slice(0, edit.from) + edit.text + text.slice(edit.to);
// Whether offset `at` falls between the "\r" and the "\n" of a CRLF in `text`.
const insideCrlf = (text, at) => text[at - 1] === "\r" && text[at] === "\n";
// The edit as the editor makes it: it moves a selection boundary inside a CRLF to before the CR
// (docs/herdr-mod-platform.md, set_selected_range).
const applyAsEditor = (text, edit) => {
  const at = (n) => (insideCrlf(text, n) ? n - 1 : n);
  return text.slice(0, at(edit.from)) + edit.text + text.slice(at(edit.to));
};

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

test("rollback keeps a carriage return that is part of a base line", () => {
  assert.equal(apply("z\n", rollback("x\r\r\n", "z\n", 0)), "x\r\r\n");
  assert.equal(apply("z\r\n", rollback("x\r\r\n", "z\r\n", 0)), "x\r\r\n");
  assert.equal(apply("z", rollback("x\r\r", "z", 0)), "x\r\r", "a last line without a newline");
  assert.equal(apply("z\n", rollback("a\rb\n", "z\n", 0)), "a\rb\n", "one inside a line");
  assert.equal(apply("z", rollback("\r\r", "z", 0)), "\r\r", "a last line of a \"\r\" alone, without a newline");
});

test("rollback leaves neither end of its edit inside a CRLF, as the editor would move it", () => {
  const text = "x\r\r\nY";
  const edit = rollback("x\r\r", text, 1);
  assert.ok(!insideCrlf(text, edit.from) && !insideCrlf(text, edit.to), JSON.stringify(edit));
  assert.equal(applyAsEditor(text, edit), "x\r\r");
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

test("rollback keeps a line end between the lines it leaves and a deletion after a last line without a newline", () => {
  assert.equal(apply("A\nb", rollback("a\nb\nc", "A\nb", 0, 1)), "a\nb\nc");
  assert.equal(apply("A\r\nb", rollback("a\nb\nc", "A\r\nb", 0, 1)), "a\r\nb\r\nc");
});

test("rollback that leaves an empty last line keeps its newline, as without one it is no line", () => {
  assert.equal(apply("a\nB", rollback("a\n\n", "a\nB", 1)), "a\n\n", "the base's last line is empty");
  assert.equal(apply("a\n\nX", rollback("a\n\n", "a\n\nX", 2)), "a\n\n", "an added line goes after an empty line");
  assert.equal(apply("a", rollback("a\n\n", "a", 0)), "a\n\n", "a deleted empty line after the last line");
});

// A small seeded generator (mulberry32), so a failure names a pair that comes back every run.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("rollback across texts of short, empty, CRLF and unterminated lines leaves what lineChanges defines", () => {
  const random = seeded(20261215);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const words = ["a", "b", "c", "", " a", "ab", "x\r", "a\rb", "\r", "\r\r"];
  const textOf = (lines) => {
    const crlf = random() < 0.3, mixed = random() < 0.1;
    const lineEnd = () => (mixed ? pick(["\n", "\r\n"]) : crlf ? "\r\n" : "\n");
    let text = lines.map((line, i) => (i < lines.length - 1 ? line + lineEnd() : line)).join("");
    if (lines.length && (random() < 0.5 || lines[lines.length - 1] === "")) text += lineEnd();
    return text;
  };
  // The lines lineChanges compares: cut at "\n", one "\r" off each, no line after the last newline.
  const linesOf = (text) => {
    const raw = text.split("\n");
    if (text === "" || text.endsWith("\n")) raw.pop();
    return raw.map((line) => (line.endsWith("\r") ? line.slice(0, -1) : line));
  };
  const closed = (text) => text === "" || text.endsWith("\n");
  let pairs = 0, emptyText = 0, ownReturn = 0;
  while (pairs < 2000) {
    const baseLines = Array.from({ length: Math.floor(random() * 7) }, () => pick(words));
    const lines = baseLines.slice();
    for (let edits = Math.floor(random() * 4); edits > 0; edits--) {
      const at = Math.floor(random() * (lines.length + 1)), op = random();
      if (op < 0.35) lines.splice(at, 0, pick(words));
      else if (op < 0.7) lines.splice(at, 1);
      else if (at < lines.length) lines[at] = pick(words);
    }
    const base = textOf(baseLines), text = textOf(lines);
    pairs += 1;
    const label = JSON.stringify({ base, text });
    const before = ranges(base, text);
    const all = rollbackEdit(base, text, before, 0, lines.length + 1);
    if (!before.length) { assert.equal(all, null, label); continue; }
    assert.ok(!insideCrlf(text, all.from) && !insideCrlf(text, all.to), `no edit end inside a CRLF: ${label} ${JSON.stringify(all)}`);
    const back = applyAsEditor(text, all);
    assert.deepEqual(ranges(base, back), [], `every change rolled back: ${label} → ${JSON.stringify(back)}`);
    assert.deepEqual(linesOf(back), linesOf(base), `the base's lines: ${label} → ${JSON.stringify(back)}`);
    if (text === "" && !closed(base)) emptyText += 1;
    if (linesOf(base).some((line) => line.endsWith("\r"))) ownReturn += 1;
    const was = linesOf(text), count = was.length;
    for (const [k, range] of before.entries()) {
      // The ranges on the line: a deletion sits on the line after it, and one after a last line
      // without a newline also on that last line.
      const line = range.start;
      const held = before.filter((r) => (r.start === r.end ? r.start === line || (!closed(text) && r.start === count && line === count - 1) : r.start <= line && line < r.end));
      const edit = rollbackEdit(base, text, before, line);
      const after = applyAsEditor(text, edit);
      const where = `range ${k} of ${label} → ${JSON.stringify(after)}`;
      assert.ok(!insideCrlf(text, edit.from) && !insideCrlf(text, edit.to), `no edit end inside a CRLF: ${where} ${JSON.stringify(edit)}`);
      const expected = [];
      let next = 0;
      for (const r of held) { expected.push(...was.slice(next, r.start), ...linesOf(base).slice(r.baseStart, r.baseEnd)); next = r.end; }
      expected.push(...was.slice(next));
      assert.deepEqual(linesOf(after), expected, where);
      // The diff may line the rest up anew and join ranges, so the count can fall by more than
      // one; the lines put in and taken out fall by at least the rolled back range's.
      const size = (list) => list.reduce((sum, r) => sum + (r.end - r.start) + (r.baseEnd - r.baseStart), 0);
      const left = ranges(base, after);
      assert.ok(left.length < before.length, where);
      assert.ok(size(left) <= size(before) - size(held), where);
      // A text keeps having, or not having, its last newline, unless it ends up empty or its
      // last line is then an empty one, which needs the newline to be a line.
      const last = linesOf(after).at(-1);
      if (after !== "" && last !== "") assert.equal(closed(after), text === "" ? closed(base) : closed(text), where);
    }
  }
  assert.equal(pairs, 2000);
  assert.ok(emptyText > 0 && ownReturn > 0, `empty texts against a base without a last newline: ${emptyText}, bases with a line ending in its own "\\r": ${ownReturn}`);
});

test("rollback with an empty text or an empty base", () => {
  assert.deepEqual(rollback("a\nb\n", "", 0), { from: 0, to: 0, text: "a\nb\n" });
  assert.deepEqual(rollback("abc", "", 0), { from: 0, to: 0, text: "abc" }, "an empty text takes the base's missing last newline");
  assert.deepEqual(rollback("a\r\nb", "", 0), { from: 0, to: 0, text: "a\r\nb" });
  assert.equal(apply("", rollback("a\n\r", "", 0)), "a\n\n", "but an empty last line keeps its newline");
  assert.deepEqual(rollback("", "x\ny\n", 1), { from: 0, to: 4, text: "" });
});
