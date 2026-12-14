import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMarkdown } from "../../../core/domain/markdown-blocks.js";
import { renderedTextOf, renderedMatches, highlightsOf, changedTops, blockAt, textStartOf, anchorOf, matchY, cellSource, BLOCK_GAP, ITEM_GAP, ROW_HEIGHT } from "./rendered-find.js";
import { matchIndex, MATCH_LIMIT } from "./find.js";
import { queryOf, matchesFrom } from "../../../core/domain/find-query.js";
import { findTurns } from "./find-turns.js";

const OFF = { matchCase: false, words: false, regex: false };

// The find bar's search of the rendering, as the file view runs it through find-turns.js: the
// query's matches in each TextView's shown text, then the rendering's matches among them. A
// small document is found in the first turn; the host's timers are only held.
function findRendered(rendered, text, limit = MATCH_LIMIT, options = OFF) {
  assert.ok(queryOf({ text, ...options }).ok, text);
  const cx = { timer: { after: () => ({ cancel() {} }) } };
  let done = null;
  findTurns().find(cx, { source: rendered.texts, query: { text, ...options }, limit }, (event) => {
    if (event.kind === "done") done = event.matches;
    else if (event.kind === "empty") done = [];
  });
  assert.ok(done, `${text} was found in one turn`);
  return renderedMatches(rendered, done);
}

const DOC = [
  "# Install **now**",
  "",
  "Run the [installer](https://x.y/install) once.[^1]",
  "",
  "> Quote with *install* inside",
  "",
  "- first item",
  "  - nested install",
  "",
  "| name | note |",
  "|---|---|",
  "| plain install | **bold install** |",
  "",
  "```sh",
  "install inside code",
  "```",
  "",
  "[^1]: The install note.",
].join("\n");

test("every TextView's shown text is found, in document order, with the key the rendering draws it under", () => {
  const rendered = renderedTextOf(parseMarkdown(DOC));
  const found = findRendered(rendered, "install");
  assert.deepEqual(found.map((match) => match.key), ["b.0", "b.1", "b.2.0", "b.3.0.1.0.0", "b.4.1.0", "b.4.1.1", "fn.1"]);
  assert.deepEqual(found.map((match) => match.top), [0, 1, 2, 3, 4, 4, 6]);
});

test("a match's source span is where its words sit in that TextView's text", () => {
  const doc = parseMarkdown(DOC);
  const rendered = renderedTextOf(doc);
  const source = (key) => rendered.units.find((unit) => unit.key === key).source;
  const [heading, link] = findRendered(rendered, "install");
  assert.equal(source(heading.key).slice(heading.from, heading.to), "Install");
  assert.equal(source(link.key).slice(link.from, link.to), "install");
  const across = findRendered(rendered, "install now")[0];
  assert.equal(source(across.key).slice(across.from, across.to), "Install **now");
});

test("link addresses, code blocks and footnote labels are not shown text", () => {
  const rendered = renderedTextOf(parseMarkdown(DOC));
  assert.deepEqual(findRendered(rendered, "x.y"), []);
  assert.deepEqual(findRendered(rendered, "inside code"), []);
  assert.deepEqual(findRendered(rendered, "[^1]"), []);
});

test("matches don't run from one TextView into the next, and steps go through them in order", () => {
  const rendered = renderedTextOf(parseMarkdown("one two\n\nthree two"));
  assert.deepEqual(findRendered(rendered, "two three"), []);
  const found = findRendered(rendered, "two");
  assert.equal(matchIndex(found, found[0], "next"), 1);
  assert.equal(matchIndex(found, found[1], "next"), 0);
  assert.equal(matchIndex(found, { start: 0, end: 0 }, "type"), 0);
});

test("a pattern runs in each TextView on its own: it reads nothing of the next one", () => {
  const rendered = renderedTextOf(parseMarkdown("a\n\nb"));
  const REGEX = { ...OFF, regex: true };
  const texts = (text) => findRendered(rendered, text, MATCH_LIMIT, REGEX).map((match) => rendered.text.slice(match.start, match.end));
  assert.deepEqual(texts("a\\s+b|b"), ["b"], "a match across the two does not take the b after it");
  assert.deepEqual(texts("a(?=\\sb)"), [], "a lookahead does not see the next paragraph");
  assert.deepEqual(texts("[\\s\\S]+"), ["a", "b"], "a match runs to its TextView's end");
});

test("the count stops at the limit", () => {
  const rendered = renderedTextOf(parseMarkdown("a a a\n\na a"));
  assert.equal(findRendered(rendered, "a", 4).length, 4);
  assert.equal(findRendered(rendered, "").length, 0);
});

test("a table cell with nothing to style is plain text, one with marks a TextView", () => {
  assert.deepEqual(cellSource("plain", []), { plain: true, source: "plain" });
  assert.deepEqual(cellSource("**b**", []), { plain: false, source: "**b**" });
  assert.deepEqual(cellSource("1. x", []), { plain: true, source: "1. x" });
  assert.deepEqual(cellSource("1. *x*", []), { plain: false, source: "1\\. *x*" });
});

test("the current match paints last; only blocks whose painting changed draw again", () => {
  const rendered = renderedTextOf(parseMarkdown("a b a\n\nb\n\na"));
  const found = findRendered(rendered, "a");
  const first = highlightsOf(found, 0);
  assert.deepEqual(first.get("b.0"), [{ start: 4, end: 5, current: false }, { start: 0, end: 1, current: true }]);
  const third = highlightsOf(found, 2);
  assert.deepEqual([...changedTops(rendered, first, third)].sort(), [0, 2]);
  assert.deepEqual([...changedTops(rendered, null, first)].sort(), [0, 2]);
  assert.deepEqual([...changedTops(rendered, first, first)], []);
});

test("a match's share is how far into its block it sits, or into its item in a list", () => {
  const rendered = renderedTextOf(parseMarkdown("x\n\n0123456789\n\n- a\n- 0123456789\n  - nested 5"));
  const [inBlock, inItem, nested] = findRendered(rendered, "5");
  assert.deepEqual([inBlock.top, inBlock.item, inBlock.share], [1, null, 0.5]);
  assert.deepEqual([inItem.top, inItem.item, inItem.share], [2, 1, 5 / 19]);
  assert.deepEqual([nested.top, nested.item], [2, 1]);
});

test("a match is placed by its block, then its list item or table row", () => {
  const layout = { heights: [100, 400, 300], items: [undefined, [50, 150, 200]], head: 40 };
  const second = 40 + 100 + BLOCK_GAP;
  assert.equal(matchY(layout, { top: 1, item: null, row: null, share: 0.25 }), second + 100);
  assert.equal(matchY(layout, { top: 1, item: 2, row: null, share: 0.5 }), second + 50 + 150 + 2 * ITEM_GAP + 100);
  assert.equal(matchY(layout, { top: 2, item: null, row: 3, share: 0 }), second + 400 + BLOCK_GAP + 3 * ROW_HEIGHT + ROW_HEIGHT / 2);
  const rendered = renderedTextOf(parseMarkdown("| a | b |\n|---|---|\n| c | find |"));
  const [cell] = findRendered(rendered, "find");
  assert.deepEqual([cell.top, cell.item, cell.row], [0, null, 1]);
});

test("the block at the top of the view, and where its shown text starts", () => {
  const heights = [100, 50, 200];
  assert.equal(blockAt(heights, 40, 0), 0);
  assert.equal(blockAt(heights, 40, 139), 0);
  assert.equal(blockAt(heights, 40, 140), 1);
  assert.equal(blockAt(heights, 40, 140 + 50 + BLOCK_GAP), 2);
  assert.equal(blockAt(heights, 40, 99999), 2);
  const rendered = renderedTextOf(parseMarkdown("ab\n\n---\n\ncd"));
  assert.equal(textStartOf(rendered, 0), 0);
  assert.equal(textStartOf(rendered, 1), 3);
  assert.equal(textStartOf(rendered, 9), rendered.length);
});

test("the anchor is as tall as the view and centers the match, inside the content", () => {
  const layout = { heights: [100, 400, 100], items: [], head: 40 };
  const at = (top, share, content = 2000) => anchorOf(layout, { top, item: null, row: null, share }, { viewport: 300, content });
  assert.deepEqual(at(1, 0.5), { top: 40 + 100 + BLOCK_GAP + 200 - 150, height: 300 });
  assert.deepEqual(at(0, 0), { top: 0, height: 300 });
  assert.deepEqual(at(2, 1, 500), { top: 200, height: 300 });
});

test("each option finds in the rendering what it finds in the editor's text", () => {
  // One paragraph, so the rendering's shown text is the text as written.
  const text = "Find find FIND finder refind 찾기 찾기를 a1 b22 end";
  const rendered = renderedTextOf(parseMarkdown(text));
  assert.equal(rendered.text, text);
  const cases = [
    ["find", OFF], ["find", { ...OFF, matchCase: true }], ["find", { ...OFF, words: true }],
    ["찾기", { ...OFF, words: true }], ["[a-z]\\d+", { ...OFF, regex: true }], ["^find", { ...OFF, regex: true }],
    ["FIND", { matchCase: true, words: true, regex: false }], ["f\\w+d", { matchCase: false, words: true, regex: true }],
  ];
  for (const [query, options] of cases) {
    const found = queryOf({ text: query, ...options });
    const editor = matchesFrom(text, found).matches.map(({ start, end }) => [start, end]);
    assert.ok(editor.length > 0, `${query} ${JSON.stringify(options)} finds something to compare`);
    assert.deepEqual(findRendered(rendered, query, MATCH_LIMIT, options).map(({ start, end }) => [start, end]), editor, `${query} ${JSON.stringify(options)}`);
  }
});

test("^ and $ and whole words stop at each TextView's ends, and a regex match over two is left out", () => {
  const rendered = renderedTextOf(parseMarkdown("alpha beta\n\ngamma alpha"));
  const regex = { ...OFF, regex: true };
  assert.deepEqual(findRendered(rendered, "^\\w+", MATCH_LIMIT, regex).map((m) => rendered.text.slice(m.start, m.end)), ["alpha", "gamma"]);
  assert.deepEqual(findRendered(rendered, "\\w+$", MATCH_LIMIT, regex).map((m) => rendered.text.slice(m.start, m.end)), ["beta", "alpha"]);
  assert.deepEqual(findRendered(rendered, "beta\\sgamma", MATCH_LIMIT, regex), []);
  assert.deepEqual(findRendered(rendered, "\\s", MATCH_LIMIT, regex).map((m) => m.key), ["b.0", "b.1"], "the joining line break is no match");
});
