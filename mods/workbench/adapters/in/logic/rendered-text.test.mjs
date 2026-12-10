import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleOf, labelOf } from "./rendered-text.js";

// The source span of the shown characters [start, end), as highlight_range takes it.
const spanOf = (source, shown, labels) => {
  const { text, from, to } = visibleOf(source, labels);
  const at = text.indexOf(shown);
  assert.ok(at >= 0, `${JSON.stringify(shown)} is shown in ${JSON.stringify(text)}`);
  return source.slice(from[at], to[at + shown.length - 1]);
};

test("plain text shows as written, each character from its own place", () => {
  const { text, from, to } = visibleOf("hello world");
  assert.equal(text, "hello world");
  assert.deepEqual(from, [...Array(11).keys()]);
  assert.deepEqual(to, from.map((i) => i + 1));
});

test("emphasis and strikethrough marks show as nothing, and a match spans the marked word", () => {
  const source = "a **bold** and *it* _x_ ~~gone~~ ~one~";
  assert.equal(visibleOf(source).text, "a bold and it x gone one");
  assert.equal(spanOf(source, "bold and it"), "bold** and *it");
});

test("marks that open nothing, or sit between spaces or inside a word, show as written", () => {
  assert.equal(visibleOf("**open").text, "**open");
  assert.equal(visibleOf("2 * 3 * 4").text, "2 * 3 * 4");
  assert.equal(visibleOf("snake_case_name").text, "snake_case_name");
  assert.equal(visibleOf("***both** one*").text, "both one");
});

test("an escape shows its character, from the backslash on", () => {
  const source = "\\*not\\* em";
  assert.equal(visibleOf(source).text, "*not* em");
  assert.equal(spanOf(source, "*not*"), "\\*not\\*");
});

test("code shows as written, marks too, without its backticks or one space each side", () => {
  assert.equal(visibleOf("use `a*b*c` now").text, "use a*b*c now");
  assert.equal(visibleOf("`` a ` b ``").text, "a ` b");
  assert.equal(visibleOf("an `open tick").text, "an `open tick");
});

test("a link shows its text, not its address; an image shows nothing", () => {
  const source = 'see [the **docs**](http://x.y/z "t") here ![alt](a.png) end';
  assert.equal(visibleOf(source).text, "see the docs here  end");
  assert.equal(spanOf(source, "the docs"), "the **docs");
});

test("reference links are links only when the document defines the label", () => {
  const labels = new Set([labelOf("Ref  One")]);
  assert.equal(visibleOf("[text][ref one] and [ref one] and [Ref One][] and [nope]", labels).text,
    "text and ref one and Ref One and [nope]");
});

test("autolinks show their address; inline HTML tags and comments show nothing", () => {
  assert.equal(visibleOf("<https://a.b/c> or <me@x.io>").text, "https://a.b/c or me@x.io");
  assert.equal(visibleOf('a <span class="k">b</span><!-- note --> c').text, "a b c");
  assert.equal(visibleOf("1 < 2 and a<b").text, "1 < 2 and a<b");
});

test("an entity shows its character, from the whole entity; an unknown one shows as written", () => {
  const source = "a &amp; b &#65;&#x42; &unknown;";
  assert.equal(visibleOf(source).text, "a & b AB &unknown;");
  assert.equal(spanOf(source, "& b A"), "&amp; b &#65;");
  // Every HTML named reference shows as its character, as the TextView draws it.
  assert.equal(visibleOf("caf&eacute; &copy; &NotEqualTilde;").text, "café © \u2242\u0338");
  assert.equal(spanOf("caf&eacute;", "café"), "caf&eacute;");
});

test("a line break, with the spaces around it, shows as one space", () => {
  assert.equal(visibleOf("one  \n  two\nthree\\\nfour").text, "one two three four");
});

test("offsets count UTF-16 units, as the editor and TextView do", () => {
  const source = "😀 **가나**";
  const { text, from } = visibleOf(source);
  assert.equal(text, "😀 가나");
  assert.equal(from[text.indexOf("가")], source.indexOf("가"));
});
