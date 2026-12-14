// node --test: what a find query means, the matches it has, and what a replacement puts there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { queryOf, matchesFrom, replacementOf, replacedText, replaceAllSpan } from "./find-query.js";

const OFF = { matchCase: false, words: false, regex: false };
const query = (text, options = {}) => queryOf({ ...OFF, ...options, text });
const spans = (text, find, options) => matchesFrom(text, query(find, options)).matches.map(({ start, end }) => [start, end]);
const words = (text, find, options) => matchesFrom(text, query(find, options)).matches.map(({ start, end }) => text.slice(start, end));

test("the flags are g and u, m with regex, i without match case", () => {
  assert.equal(query("a").pattern.flags, "giu");
  assert.equal(query("a", { matchCase: true }).pattern.flags, "gu");
  assert.equal(query("a", { regex: true }).pattern.flags, "gimu");
  assert.equal(query("a", { regex: true, matchCase: true }).pattern.flags, "gmu");
});

test("an option that is not a boolean, or a text that is not a string, is refused", () => {
  assert.throws(() => queryOf({ ...OFF, text: "a", regex: "yes" }), TypeError);
  assert.throws(() => queryOf({ text: "a", matchCase: false, regex: false }), /words/);
  assert.throws(() => queryOf({ ...OFF, text: 1 }), TypeError);
});

test("an empty text is no error and has no matches", () => {
  for (const regex of [false, true]) {
    const empty = query("", { regex });
    assert.equal(empty.ok, true);
    assert.equal(empty.pattern, null);
    assert.deepEqual(matchesFrom("abc", empty), { matches: [], next: 0, done: true });
  }
});

test("case is ignored unless match case is on", () => {
  assert.deepEqual(words("Site site SITE", "site"), ["Site", "site", "SITE"]);
  assert.deepEqual(words("Site site SITE", "site", { matchCase: true }), ["site"]);
  assert.deepEqual(words("Site site SITE", "s\\w+", { regex: true, matchCase: true }), ["site"]);
});

test("without regex the text is found as written, its regex characters too", () => {
  assert.deepEqual(words("a.b axb", "a.b"), ["a.b"]);
  assert.deepEqual(words("a.b axb", "a.b", { regex: true }), ["a.b", "axb"]);
  for (const text of ["[1]", "{2}", "a|b", "\\n", "(", "^", "*", "+?", "$1", "-/"]) {
    assert.deepEqual(words("x" + text + "x", text), [text], text);
  }
});

test("a regex that does not compile is invalid, one that matches the empty string is vague", () => {
  for (const text of ["(", "[", "a{2,1}", "\\q", "(?<a>x)(?<a>y)"]) {
    assert.deepEqual(query(text, { regex: true }), { ok: false, error: "invalid" }, text);
  }
  for (const text of ["a*", "^", "^$", "$", "(?:)", "x?|y"]) {
    assert.deepEqual(query(text, { regex: true }), { ok: false, error: "vague" }, text);
  }
  // The same texts without regex are found as written.
  assert.equal(query("(").ok, true);
  assert.deepEqual(words("a* b", "a*"), ["a*"]);
});

test("a zero-length match is skipped and the search goes on", () => {
  assert.deepEqual(spans("ab", "(?=a)|b", { regex: true }), [[1, 2]]);
  // The zero-length alternative takes the place first, as it would in String.prototype.replace.
  assert.deepEqual(spans("x😀a", "(?=😀)|a", { regex: true }), [[3, 4]]);
  assert.deepEqual(spans("b", "(?=b)|b", { regex: true }), []);
});

test("offsets are UTF-16 units: a character outside the BMP is two", () => {
  assert.deepEqual(spans("😀 도움말 도움말", "도움말"), [[3, 6], [7, 10]]);
  assert.deepEqual(spans("😀a", ".", { regex: true }), [[0, 2], [2, 3]]);
  assert.deepEqual(spans("a𝐀b", "𝐀"), [[1, 3]]);
});

test("words keeps only matches that are not cut out of a longer word", () => {
  assert.deepEqual(spans("가나 가", "가", { words: true }), [[3, 4]]);
  assert.deepEqual(spans("가나 가", "가"), [[0, 1], [3, 4]]);
  // Digits and the underscore are word characters; other signs are not.
  assert.deepEqual(spans("1 11 a1 1_ 1-1", "1", { words: true }), [[0, 1], [11, 12], [13, 14]]);
  assert.deepEqual(words("x_y x.y x", "x", { words: true }), ["x", "x"]);
  // A text that ends in a space only checks its start.
  assert.deepEqual(spans("a ba b", "a ", { words: true }), [[0, 2]]);
  // The same for a regex.
  assert.deepEqual(words("ba abc", "a\\w*", { regex: true, words: true }), ["abc"]);
  // A letter outside the BMP is one character, so it joins the word; an emoji is not a letter.
  assert.deepEqual(spans("𝐀a a", "a", { words: true }), [[4, 5]]);
  assert.deepEqual(spans("😀a", "a", { words: true }), [[2, 3]]);
});

test("after a match inside a word is dropped, the search goes on one character after its start", () => {
  assert.deepEqual(spans("aaa aa", "aa", { words: true }), [[4, 6]]);
  assert.deepEqual(spans("𝐀𝐀𝐀 𝐀𝐀", "𝐀𝐀", { words: true }), [[7, 11]]);
  // A shorter match inside the dropped one is still found.
  assert.deepEqual(words("ab-c", "ab-c|c", { regex: true, words: true }), ["ab-c"]);
  assert.deepEqual(words("xab-c", "ab-c|c", { regex: true, words: true }), ["c"]);
});

test("each match holds its numbered and named groups", () => {
  const [match] = matchesFrom("on 2026-12", query("(?<year>\\d{4})-(\\d\\d)", { regex: true })).matches;
  assert.deepEqual({ ...match, groups: { ...match.groups } }, { start: 3, end: 10, captures: ["2026", "12"], groups: { year: "2026" } });
  const [other] = matchesFrom("b", query("(a)|(b)", { regex: true })).matches;
  assert.deepEqual(other.captures, [undefined, "b"]);
  assert.equal(other.groups, null);
});

test("the limit stops the search, and the rest is found from next", () => {
  const found = query("a");
  assert.deepEqual(matchesFrom("aaaaa", found, { limit: 3 }), {
    matches: [0, 1, 2].map((start) => ({ start, end: start + 1, captures: [], groups: null })), next: 3, done: false,
  });
  assert.equal(matchesFrom("aaaaa", found, { from: 3, limit: 3 }).matches.length, 2);
  assert.equal(matchesFrom("aaaaa", found, { from: 3, limit: 3 }).done, true);
  assert.throws(() => matchesFrom("a", found, { limit: 0 }), RangeError);
  assert.throws(() => matchesFrom("a", found, { from: 2 }), RangeError);
  assert.throws(() => matchesFrom("a", { ok: false, error: "invalid" }), TypeError);
});

// Searches whose matches include skipped ones (zero-length, inside a word) and characters
// outside the BMP, so a resumed call has something to get wrong.
const RESUMED = [
  ["aaa aa a 가나 가 😀a 𝐀a a", "a", { words: true }],
  ["x1 y22 z333 1 22", "\\d+", { regex: true, words: true }],
  ["ab\r\ncd\r\n\r\nef", "(?=c)|\\r?\\n|^e", { regex: true }],
  ["Site site SITE sites", "site", { matchCase: false }],
];

test("calls resumed at next find what one call finds, whatever stops them", () => {
  for (const [text, find, options] of RESUMED) {
    const found = query(find, options);
    const whole = matchesFrom(text, found);
    assert.equal(whole.done, true);
    const ways = [
      ...[1, 2, 3].map((limit) => ({ limit })),
      { stop: () => true },
      { limit: 2, stop: () => true },
    ];
    for (const way of ways) {
      const parts = [];
      let from = 0;
      for (let calls = 0; ; calls++) {
        assert.ok(calls <= text.length + 1, find + ": the calls end");
        const { matches, next, done } = matchesFrom(text, found, { ...way, from });
        parts.push(...matches);
        if (done) break;
        assert.ok(next > from, find + ": next moves forward");
        from = next;
      }
      assert.deepEqual(parts, whole.matches, find + " " + JSON.stringify(way));
    }
  }
});

test("stop is asked after every attempt, kept or skipped", () => {
  let asked = 0;
  const { matches, done } = matchesFrom("aa a", query("a", { words: true }), { stop: () => ++asked >= 2 });
  assert.equal(asked, 2);
  assert.deepEqual(matches, []);
  assert.equal(done, false);
});

test("in a CRLF text, $ and ^ meet at the line ends and \\r?\\n takes a CRLF whole", () => {
  assert.deepEqual(spans("ab\r\ncd", "b$", { regex: true }), [[1, 2]]);
  assert.deepEqual(spans("ab\r\ncd", "^c", { regex: true }), [[4, 5]]);
  assert.deepEqual(spans("a\r\nb\nc", "\\r?\\n", { regex: true }), [[1, 3], [4, 5]]);
  const found = query("\\r?\\n", { regex: true });
  const text = "a\r\nb\nc";
  const span = replaceAllSpan(text, matchesFrom(text, found).matches, replacementOf(found, "\\n").replacement);
  assert.deepEqual(span, { start: 1, end: 5, text: "\nb\n" });
});

// The text with the span in place of what it covers.
const spliced = (text, { start, end, text: middle }) => text.slice(0, start) + middle + text.slice(end);

// Replacements without a backslash read $ as String.prototype.replace does, so its result over
// the whole text, with the same pattern written out here, is what the span must give.
const SAME_AS_REPLACE = [
  { text: "on 2026-12, by 2027-01.", find: "(?<y>\\d{4})-(\\d\\d)", flags: "gimu", templates: ["$2/$1", "[$&]", "$<y>", "$$1", "$1$", "$x", "$01", "-$2$1-"] },
  { text: "Foo foo FOO", find: "f(o+)", flags: "gimu", templates: ["b$1r", "$&$&"] },
  { text: "Foo foo FOO", find: "f(o+)", flags: "gmu", matchCase: true, templates: ["b$1r"] },
  { text: "abcdefghijk", find: "(a)(b)(c)(d)(e)(f)(g)(h)(i)(j)", flags: "gimu", templates: ["$10", "$11", "$9$10"] },
  { text: "x(a)y", find: "(a)", flags: "gimu", templates: ["$10"] },
  { text: "😀a😀a", find: "(.)a", flags: "gimu", templates: ["<$1>"] },
  { text: "a\r\nb\r\n\r\nc", find: "\\r?\\n", flags: "gimu", templates: ["|", ""] },
  { text: "ab\r\ncd\r\n", find: "(\\w)$", flags: "gimu", templates: ["[$1]"] },
];

test("$ in a replacement reads as String.prototype.replace reads it, over the whole text", () => {
  for (const { text, find, flags, matchCase = false, templates } of SAME_AS_REPLACE) {
    const found = query(find, { regex: true, matchCase });
    const matches = matchesFrom(text, found).matches;
    for (const template of templates) {
      const { ok, replacement } = replacementOf(found, template);
      assert.equal(ok, true, template);
      assert.equal(spliced(text, replaceAllSpan(text, matches, replacement)), text.replace(new RegExp(find, flags), template), find + " → " + template);
    }
  }
});

test("without regex the replacement goes in as written", () => {
  const text = "a.b a.b";
  const found = query("a.b");
  const template = "$1 $& $$ \\n \\";
  const { ok, replacement } = replacementOf(found, template);
  assert.equal(ok, true);
  const span = replaceAllSpan(text, matchesFrom(text, found).matches, replacement);
  assert.equal(spliced(text, span), text.replace(/a\.b/g, () => template));
});

// The backslash escapes, by hand: String.prototype.replace has none.
const expand = (find, text, template) => {
  const found = query(find, { regex: true });
  const [match] = matchesFrom(text, found).matches;
  const read = replacementOf(found, template);
  assert.equal(read.ok, true, template);
  return replacedText(text, match, read.replacement);
};

test("a regex replacement reads \\n, \\t and \\\\", () => {
  assert.equal(expand("b", "abc", "1\\n2\\t3\\\\4"), "1\n2\t3\\4");
  assert.equal(expand("b", "abc", "\\\\n"), "\\n");
});

test("\\l and \\u change the next character, from the text or a group", () => {
  assert.equal(expand("(\\w+) (\\w+)", "hello WORLD", "\\u$1 \\l$2"), "Hello wORLD");
  assert.equal(expand("(x)", "x", "\\uabc"), "Abc");
  // A group that matched nothing leaves the change for the next character.
  assert.equal(expand("(a)?b", "b", "\\u$1c"), "C");
  assert.equal(expand("(\\w)", "a", "\\u😀$1"), "😀a");
});

test("\\L and \\U change what follows up to \\E or the end", () => {
  assert.equal(expand("(\\w+) (\\w+)", "hello World", "\\U$1\\E $2"), "HELLO World");
  assert.equal(expand("(\\w+) (\\w+)", "HELLO World", "\\L$1 $2"), "hello world");
  assert.equal(expand("(\\w+)", "hello", "\\L\\u$1"), "Hello");
  assert.equal(expand("(\\w+)", "hello", "x\\E$1"), "xhello");
});

const malformedAt = (find, template) => {
  const read = replacementOf(query(find, { regex: true }), template);
  assert.equal(read.ok, false, template);
  assert.equal(read.error, "malformed");
  return read.at;
};

test("a regex replacement is malformed at a group the pattern lacks, an unknown escape or a lone backslash", () => {
  assert.equal(malformedAt("(a)", "x$2"), 1);
  assert.equal(malformedAt("(a)", "$0"), 0);
  assert.equal(malformedAt("a", "$1"), 0);
  assert.equal(malformedAt("(?<n>a)", "$<m>"), 0);
  assert.equal(malformedAt("(?<n>a)", "ab$<n"), 2);
  assert.equal(malformedAt("a", "$<n>"), 0);
  assert.equal(malformedAt("a", "x\\q"), 1);
  assert.equal(malformedAt("a", "\\r"), 0);
  assert.equal(malformedAt("a", "ab\\"), 2);
  // An empty find has no groups.
  assert.equal(replacementOf(query("", { regex: true }), "$1").ok, false);
  assert.equal(replacementOf(query("", { regex: true }), "x").ok, true);
});

test("all the matches make one span from the first one's start to the last one's end", () => {
  const text = "<a> keep <b> keep";
  const found = query("<(\\w)>", { regex: true });
  const span = replaceAllSpan(text, matchesFrom(text, found).matches, replacementOf(found, "[\\U$1]").replacement);
  assert.deepEqual(span, { start: 0, end: 12, text: "[A] keep [B]" });
  assert.equal(replaceAllSpan(text, [], replacementOf(found, "x").replacement), null);
});
