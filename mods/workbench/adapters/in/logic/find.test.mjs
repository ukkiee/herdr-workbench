// node --test: the find bar's occurrences, steps and count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { markShares, findMatches, matchIndex, matchAt, findLabel, seedOf, MATCH_LIMIT } from "./find.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en");
const ko = translator("ko");
const spans = (text, query) => findMatches(text, query).map(({ start, end }) => text.slice(start, end));

test("occurrences are found in order, ignoring case, at the offsets the editor counts", () => {
  assert.deepEqual(findMatches("Site site SITE", "site"), [{ start: 0, end: 4 }, { start: 5, end: 9 }, { start: 10, end: 14 }]);
  // An emoji is two UTF-16 units, so what follows it starts two later.
  assert.deepEqual(findMatches("😀 도움말 도움말", "도움말"), [{ start: 3, end: 6 }, { start: 7, end: 10 }]);
  assert.deepEqual(spans("isPartnerSite() && !isB2bSite()", "site()"), ["Site()", "Site()"]);
});

test("a query is matched as written, its regex characters too", () => {
  assert.deepEqual(spans("a.b axb a.b", "a.b"), ["a.b", "a.b"]);
  assert.deepEqual(spans("$site->x() [1] {2} a|b \\n", "$site->x()"), ["$site->x()"]);
  for (const query of ["[1]", "{2}", "a|b", "\\n", "(", "^", "*", "+?"]) {
    assert.doesNotThrow(() => findMatches("x", query), query);
  }
  assert.deepEqual(spans("a\\nb", "\\n"), ["\\n"]);
});

test("an empty query finds nothing, and a long list stops at the limit", () => {
  assert.deepEqual(findMatches("abc", ""), []);
  assert.equal(findMatches("e".repeat(MATCH_LIMIT + 5), "e").length, MATCH_LIMIT);
  assert.equal(findMatches("aaaa", "a", 2).length, 2);
});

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
  assert.equal(findLabel("", [], -1, en), "");
  assert.equal(findLabel("x", [], -1, en), "0 results");
  assert.equal(findLabel("x", [], -1, ko), "결과 0개");
  assert.equal(findLabel("x", M, 1, en), "2/3");
  assert.equal(findLabel("x", M, -1, en), "3 results");
  assert.equal(findLabel("x", M, -1, ko), "결과 3개");
  // English says one result in the singular; Korean has one form.
  assert.equal(findLabel("x", M.slice(0, 1), -1, en), "1 result");
  assert.equal(findLabel("x", M.slice(0, 1), -1, ko), "결과 1개");
  assert.equal(findLabel("x", M.slice(0, 1), 0, en), "1/1");
  const many = Array.from({ length: MATCH_LIMIT }, (_, i) => ({ start: i, end: i + 1 }));
  assert.equal(findLabel("x", many, 0, en), `1/${MATCH_LIMIT}+`);
  assert.equal(findLabel("x", many, -1, en), `${MATCH_LIMIT}+ results`);
  assert.equal(findLabel("x", many, -1, ko), `결과 ${MATCH_LIMIT}+개`);
  assert.throws(() => findLabel("x", M, 0), /translator/);
});

test("a mark sits at its line's place among the text's lines, one per slice", () => {
  const text = "find\nb find find\nc\nd find";
  const matches = findMatches(text, "find");
  // Four lines: the middles of lines 0, 1 and 3 are at 1/8, 3/8 and 7/8.
  assert.deepEqual(markShares(text, matches, 2, 4), { shares: [0, 0.25, 0.75], current: 3 / 8 });
  assert.deepEqual(markShares(text, matches, -1, 4).current, null);
  assert.deepEqual(markShares("x", [], -1), { shares: [], current: null });
});
