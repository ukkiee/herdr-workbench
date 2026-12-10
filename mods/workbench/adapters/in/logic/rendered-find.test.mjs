import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMarkdown } from "../../../core/domain/markdown-blocks.js";
import { renderedTextOf, findRendered, highlightsOf, changedTops, blockAt, textStartOf, anchorOf, matchY, cellSource, BLOCK_GAP, ITEM_GAP, ROW_HEIGHT } from "./rendered-find.js";
import { matchIndex } from "./find.js";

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
