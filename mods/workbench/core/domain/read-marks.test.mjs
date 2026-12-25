// node --test read-marks.test.mjs: what a Read mark says of a file, and the file the marks are in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MARK_MS, MARKS_BYTES, AS_HEAD, fileKey, readState, committed, judge, countRead, marksIn, changeMarks } from "./read-marks.js";

const NOW = 1.8e12;
const [A, B, C] = ["a", "b", "c"].map((c) => c.repeat(40));
const at = (head, work, mode = "100644", headMode = head === "" ? "" : "100644") => ({ head, headMode, work, mode });
const mark = (head, work, mode = "100644") => ({ head, work, mode, at: NOW });
const REPO = { root: "/w/app", on: null };

test("a file is read while its version is the one marked, and changed once either side or its mode isn't", () => {
  assert.equal(readState(undefined, at(A, B)), null);
  assert.equal(readState(mark(A, B), at(A, B)), "read");
  assert.equal(readState(mark(A, B), at(A, C)), "changed");
  assert.equal(readState(mark(A, B), at(A, B, "100755")), "changed");
  assert.equal(readState(mark(A, B), at(C, B)), "changed", "HEAD's side moved to other content");
  assert.equal(readState(mark(A, B), at(A, B)), "read", "put back as it was, it is read again");
  assert.equal(readState(mark(A, B), AS_HEAD), "changed", "no difference from HEAD any more");
  assert.equal(readState(mark("", B), at("", "", "")), "changed", "a new file deleted");
});

test("what was read and is HEAD's now is committed: the mark is over", () => {
  assert.equal(committed(mark(A, B), at(B, C)), true);
  assert.equal(readState(mark(A, B), at(B, C)), null);
  assert.equal(readState(mark("", B), at(B, C)), null, "a new file");
  assert.equal(readState(mark(A, "", ""), at("", C)), null, "a deletion, and a new file of that name");
  assert.equal(readState(mark(A, B), at(C, B)), "changed", "a part of it committed");
  // A mode alone: one content on both sides.
  assert.equal(readState(mark(A, A, "100755"), at(A, A, "100755")), "read");
  assert.equal(readState(mark(A, A, "100755"), at(A, B, "100755", "100755")), null, "the mode is committed");
  assert.equal(readState(mark(A, A, "100755"), at(A, B, "100644")), "changed", "the mode was put back");
});

test("judge gives each listed file's state, keeps the one shown for a file that couldn't be read, and names the marks to clear", () => {
  const files = ["read", "changed", "unread", "gone", "over", "dark"].map((path) => ({ path, status: "modified" }));
  const marks = new Map([["read", mark(A, B)], ["changed", mark(A, B)], ["gone", mark(A, B)], ["over", mark(A, B)], ["dark", mark(A, B)], ["elsewhere", mark(A, B)]]);
  const versions = new Map([["=read", at(A, B)], ["=changed", at(A, C)], ["=unread", at(A, B)], ["=over", at(B, C)]]);
  const { states, done } = judge(files, marks, versions, new Map([["=gone", "read"]]));
  assert.deepEqual([...states], [["=read", "read"], ["=changed", "changed"], ["=gone", "read"]]);
  assert.deepEqual(done, [{ path: "over", mark: mark(A, B) }]);
  assert.equal(countRead(files, states), 2);
  assert.equal(countRead(files.slice(2, 3), states), 0);
});

test("of a path listed twice, only the one it was read as has the mark", () => {
  const files = [{ path: "x", status: "deleted" }, { path: "x", status: "unversioned" }];
  const versions = new Map([[fileKey(files[0]), at(A, "", "")], [fileKey(files[1]), at("", A)]]);
  assert.deepEqual(judge(files, new Map([["x", mark("", A)]]), versions), { states: new Map([["?x", "read"]]), done: [] });
  assert.deepEqual(judge(files, new Map([["x", mark(A, "", "")]]), versions), { states: new Map([["=x", "read"]]), done: [] });
});

test("marks of the same path are apart by machine and by root", () => {
  let text = changeMarks(null, REPO, [{ path: "a.txt", version: at(A, B) }], NOW);
  text = changeMarks(text, { root: "/w/app", on: "far" }, [{ path: "a.txt", version: at(A, C) }], NOW);
  assert.deepEqual([...marksIn(text, REPO, NOW)], [["a.txt", mark(A, B)]]);
  assert.deepEqual([...marksIn(text, { root: "/w/app", on: "far" }, NOW)], [["a.txt", mark(A, C)]]);
  assert.deepEqual([...marksIn(text, { root: "/w/other", on: null }, NOW)], []);
  text = changeMarks(text, REPO, [{ path: "a.txt", version: null }], NOW);
  assert.equal(marksIn(text, REPO, NOW).size, 0);
  assert.equal(marksIn(text, { root: "/w/app", on: "far" }, NOW).size, 1);
});

test("a mark goes 30 days after it was made, with the next change of the file", () => {
  const text = changeMarks(null, REPO, [{ path: "old", version: at(A, B) }], NOW);
  assert.equal(marksIn(text, REPO, NOW + MARK_MS).size, 1);
  assert.equal(marksIn(text, REPO, NOW + MARK_MS + 1).size, 0);
  const next = changeMarks(text, { root: "/w/other", on: null }, [{ path: "new", version: at(A, B) }], NOW + MARK_MS + 1);
  assert.equal(next.includes("old"), false);
});

test("a committed mark is cleared only while it is still that one", () => {
  const text = changeMarks(null, REPO, [{ path: "a", version: at(A, B) }], NOW);
  assert.equal(changeMarks(text, REPO, [{ path: "a", version: null, mark: mark(A, C) }], NOW), text, "marked again meanwhile");
  assert.equal(marksIn(changeMarks(text, REPO, [{ path: "a", version: null, mark: mark(A, B) }], NOW), REPO, NOW).size, 0);
  assert.equal(changeMarks(text, REPO, [{ path: "never", version: null }], NOW), text);
});

test("a text that isn't a marks file is told apart from an empty one and never written over", () => {
  for (const text of ["{", "[]", "3", "{}", '{"repos":[]}', '{"repos":{"x":1}}']) {
    assert.equal(marksIn(text, REPO, NOW), null, text);
    assert.equal(changeMarks(text, REPO, [{ path: "a", version: at(A, B) }], NOW), null, text);
  }
  assert.equal(marksIn(null, REPO, NOW).size, 0);
  assert.equal(marksIn("", REPO, NOW).size, 0);
});

test("any path is kept as it is", () => {
  const paths = ["__proto__", "constructor", "새 폴더/한글 이름.txt", 'a "b"\n.txt'];
  const text = changeMarks(null, REPO, paths.map((path) => ({ path, version: at(A, B) })), NOW);
  assert.deepEqual([...marksIn(text, REPO, NOW).keys()], paths);
});

test("the file stays small enough for Herdr to read, the oldest marks going first", () => {
  const many = (name, n) => Array.from({ length: n }, (_, i) => ({ path: "폴더/" + name + i, version: at(A, B) }));
  let text = changeMarks(null, REPO, many("first", 2000), NOW);
  assert.equal(marksIn(text, REPO, NOW).size, 2000);
  text = changeMarks(text, REPO, many("second", 3000), NOW + 1);
  const bytes = new TextEncoder().encode(text).length;
  assert.ok(bytes <= MARKS_BYTES && bytes > MARKS_BYTES * 0.95, String(bytes));
  const left = [...marksIn(text, REPO, NOW + 1).keys()];
  assert.equal(left.filter((path) => path.includes("second")).length, 3000);
  assert.ok(left.length < 5000);
});
