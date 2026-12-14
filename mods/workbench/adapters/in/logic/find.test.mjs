// node --test: the find bar's occurrences, steps and count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { markShares, matchIndex, matchAt, findLabel, seedOf, MATCH_LIMIT } from "./find.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en");
const ko = translator("ko");
const M = [{ start: 2, end: 5 }, { start: 10, end: 13 }, { start: 20, end: 23 }];

test("typing keeps the occurrence the selection starts at, or moves to the next one", () => {
  assert.equal(matchIndex(M, { start: 10, end: 12 }, "type"), 1);
  assert.equal(matchIndex(M, { start: 11, end: 11 }, "type"), 2);
  assert.equal(matchIndex(M, { start: 0, end: 0 }, "type"), 0);
  assert.equal(matchIndex(M, { start: 30, end: 30 }, "type"), 0);
});

test("next goes past the selected occurrence and wraps to the first", () => {
  assert.equal(matchIndex(M, { start: 10, end: 13 }, "next"), 2);
  assert.equal(matchIndex(M, { start: 10, end: 10 }, "next"), 1);
  assert.equal(matchIndex(M, { start: 20, end: 23 }, "next"), 0);
});

test("previous goes to the last occurrence before the selection and wraps to the last", () => {
  assert.equal(matchIndex(M, { start: 10, end: 13 }, "previous"), 0);
  assert.equal(matchIndex(M, { start: 2, end: 5 }, "previous"), 2);
  assert.equal(matchIndex(M, { start: 21, end: 21 }, "previous"), 2);
});

test("no occurrence is -1, and an unknown step is refused", () => {
  assert.equal(matchIndex([], { start: 0, end: 0 }, "next"), -1);
  assert.throws(() => matchIndex(M, { start: 0, end: 0 }, "down"), /down/);
});

test("the selection is an occurrence only when it covers one exactly", () => {
  assert.equal(matchAt(M, { start: 10, end: 13 }), 1);
  assert.equal(matchAt(M, { start: 10, end: 12 }), -1);
});

test("a one-line selection seeds the query; a cursor, several lines or a long one don't", () => {
  const text = "if (!$site->isPartnerSite()) {\n  return;\n}";
  const at = text.indexOf("isPartnerSite");
  assert.equal(seedOf(text, { start: at, end: at + 13 }), "isPartnerSite");
  assert.equal(seedOf(text, { start: 5, end: 5 }), "");
  assert.equal(seedOf(text, { start: 0, end: 40 }), "");
  assert.equal(seedOf("x".repeat(300), { start: 0, end: 201 }), "");
  assert.equal(seedOf("x".repeat(300), { start: 0, end: 200 }), "x".repeat(200));
});

test("the count reads nothing, no results, the place among them, or how many", () => {
  assert.equal(findLabel("", 0, -1, en), "");
  assert.equal(findLabel("x", 0, -1, en), "0 results");
  assert.equal(findLabel("x", 0, -1, ko), "결과 0개");
  assert.equal(findLabel("x", M.length, 1, en), "2/3");
  assert.equal(findLabel("x", M.length, -1, en), "3 results");
  assert.equal(findLabel("x", M.length, -1, ko), "결과 3개");
  // English says one result in the singular; Korean has one form.
  assert.equal(findLabel("x", 1, -1, en), "1 result");
  assert.equal(findLabel("x", 1, -1, ko), "결과 1개");
  assert.equal(findLabel("x", 1, 0, en), "1/1");
  assert.equal(findLabel("x", MATCH_LIMIT, 0, en), `1/${MATCH_LIMIT}+`);
  assert.equal(findLabel("x", MATCH_LIMIT, -1, en), `${MATCH_LIMIT}+ results`);
  assert.equal(findLabel("x", MATCH_LIMIT, -1, ko), `결과 ${MATCH_LIMIT}+개`);
  assert.throws(() => findLabel("x", M.length, 0), /translator/);
  assert.throws(() => findLabel("x", M, -1, en), /count/, "a list of matches is not a count");
});

test("a mark sits at its line's place among the text's lines, one per slice", () => {
  const text = "find\nb find find\nc\nd find";
  const matches = [0, 7, 12, 21].map((start) => ({ start, end: start + 4 }));
  assert.deepEqual(matches.map(({ start, end }) => text.slice(start, end)), ["find", "find", "find", "find"]);
  // Four lines: the middles of lines 0, 1 and 3 are at 1/8, 3/8 and 7/8.
  assert.deepEqual(markShares(text, matches, 2, 4), { shares: [0, 0.25, 0.75], current: 3 / 8 });
  assert.deepEqual(markShares(text, matches, -1, 4).current, null);
  assert.deepEqual(markShares("x", [], -1), { shares: [], current: null });
});

test("an empty text drawn as no line has no marks, and no match to mark", () => {
  assert.deepEqual(markShares("", [], -1, 4, 0), { shares: [], current: null });
  assert.throws(() => markShares("", [{ start: 0, end: 1 }], 0, 4, 0), RangeError);
});
