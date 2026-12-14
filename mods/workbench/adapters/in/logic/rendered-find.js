// The find bar over the markdown rendering: which shown words match, how the rendering
// paints them, and where the column has to scroll to show one. The rendering has no editor
// to select in, so a match is a place in the shown text of the document's TextViews, in
// document order, and the current one is the bar's own. No Herdr imports, so it runs under
// `node --test`.
//
// The keys and the text the rendering gives each TextView come from here, and
// markdown-view.js draws with the same helpers, so a match's key finds its TextView.
import { withFootnoteMarks, literalStart } from "../../../core/domain/markdown-blocks.js";
import { visibleOf, labelOf } from "./rendered-text.js";

// The rendering's fixed sizes that place a match (markdown-view.js draws with them): the
// space between blocks in the column, between a list's items, and a table row's height.
export const BLOCK_GAP = 12;
export const ITEM_GAP = 4;
export const ROW_HEIGHT = 32;
// What a table cell holding one of these is drawn as: a TextView; otherwise plain text.
const MARKUP = /[*_`~[\]<>\\&]/;

export const partKey = (key, index) => `${key}.${index}`;
export const footnoteKey = (number) => `fn.${number}`;
export const cellKey = (key, row, column) => `${key}.${row}.${column}`;
export const headingSource = (text, footnotes) => withFootnoteMarks(literalStart(text), footnotes);
export const inlineSource = (text, footnotes) => withFootnoteMarks(text, footnotes);

// A table cell: plain text when it has nothing to style, which takes exactly its own width.
export function cellSource(text, footnotes) {
  const shown = withFootnoteMarks(String(text ?? ""), footnotes);
  return MARKUP.test(shown) ? { plain: false, source: headingSource(String(text ?? ""), footnotes) } : { plain: true, source: shown };
}

const memo = new WeakMap();

// The shown text of a parse (markdown-blocks.js), in document order: one unit per TextView or
// plain cell, { key, top, item, row, source, plain, visible, base }; `texts`, the units' shown
// texts, which the find bar searches each on its own (find-turns.js); and `text`, them joined
// with a line break, where the matches' offsets are (renderedMatches). `top` is the index of the
// document block it sits in (the footnotes count as one block after the last); `item`, the
// item it sits in when that block is a list, and `row`, its row when that block is a table,
// else null; `base`, where its text starts in the whole document's shown text. Code blocks,
// images and rules have none.
export function renderedTextOf(doc) {
  const found = memo.get(doc);
  if (found) return found;
  const footnotes = doc.footnotes ?? [];
  const labels = new Set((doc.references ?? []).map((line) => labelOf(String(line).replace(/^\s*\[([^\]]*)\][\s\S]*$/, "$1"))));
  const units = [];
  const add = (key, top, item, row, source, plain = false) => units.push({ key, top, item, row, source, plain });
  // `top` is null for the document's own blocks; below them it is the block they sit in.
  const walk = (blocks, key, top, item) => blocks.forEach((block, index) => {
    const at = partKey(key, index);
    const place = top ?? index;
    switch (block.type) {
      case "heading": return add(at, place, item, null, headingSource(block.text, footnotes));
      case "list": return block.items.forEach((entry, i) => walk(entry.blocks, partKey(at, i), place, top === null ? i : item));
      case "quote": return walk(block.blocks, at, place, item);
      case "table": return [block.header, ...block.rows].forEach((row, r) => block.header.forEach((_, column) => {
        const { plain, source } = cellSource(row[column], footnotes);
        add(cellKey(at, r, column), place, item, top === null ? r : null, source, plain);
      }));
      case "rule": case "image": case "code": return undefined;
      default: return add(at, place, item, null, inlineSource(block.text, footnotes));
    }
  });
  walk(doc.blocks, "b", null, null);
  for (const note of footnotes) add(footnoteKey(note.number), doc.blocks.length, null, null, inlineSource(note.text, footnotes));
  let base = 0;
  const texts = [];
  const tops = new Map();
  const items = new Map();
  const widen = (spans, key, unit) => {
    const span = spans.get(key) ?? { start: unit.base, end: unit.base };
    span.end = unit.base + unit.visible.text.length;
    spans.set(key, span);
  };
  for (const unit of units) {
    unit.visible = visibleOf(unit.source, labels);
    unit.base = base;
    texts.push(unit.visible.text);
    widen(tops, unit.top, unit);
    if (unit.item !== null) widen(items, `${unit.top}:${unit.item}`, unit);
    base += unit.visible.text.length + 1;
  }
  const rendered = { units, tops, items, length: base, texts, text: texts.join("\n") };
  memo.set(doc, rendered);
  return rendered;
}

// The rendering's matches, from `found`, the matches of the find bar's query in each of
// rendered.texts, at their offsets in rendered.text (find-turns.js with the texts as its
// source), so the editor's rules find in the rendering too, each TextView on its own: a pattern
// reads nothing of the next one, and ^, $ and a whole word stop at each one's ends.
// Each is { start, end } in rendered.text, for find.js matchIndex; `key` and `from`, `to`, the
// source span in that TextView's text, for highlight_range; `top`, `item`, `row` and
// `share`, how far into its list item, else its block, it sits, for the scroll.
// A match that runs past its TextView's text is left out: a highlight paints inside one
// TextView.
export function renderedMatches(rendered, found) {
  const matches = [];
  const units = rendered.units;
  let index = 0;
  for (const match of found) {
    while (index + 1 < units.length && units[index + 1].base <= match.start) index++;
    const unit = units[index];
    if (!unit) break;
    const { text, from, to } = unit.visible;
    const start = match.start - unit.base;
    const end = match.end - unit.base;
    if (start < 0 || end > text.length) continue;
    const span = unit.item === null ? rendered.tops.get(unit.top) : rendered.items.get(`${unit.top}:${unit.item}`);
    matches.push({
      start: match.start, end: match.end, key: unit.key, from: from[start], to: to[end - 1],
      top: unit.top, item: unit.item, row: unit.row,
      share: span.end > span.start ? (match.start - span.start) / (span.end - span.start) : 0,
    });
  }
  return matches;
}

// What each TextView paints: key -> [{ start, end, current }], the current match last so it
// paints over the others.
export function highlightsOf(matches, at) {
  const marks = new Map();
  const mark = (match, current) => {
    const list = marks.get(match.key) ?? [];
    list.push({ start: match.from, end: match.to, current });
    marks.set(match.key, list);
  };
  matches.forEach((match, index) => index !== at && mark(match, false));
  if (matches[at]) mark(matches[at], true);
  return marks;
}

// The blocks whose painting differs between two highlights (null: none), so only the chunks
// holding them draw again.
export function changedTops(rendered, before, after) {
  const keyTop = new Map(rendered.units.map((unit) => [unit.key, unit.top]));
  const tops = new Set();
  for (const key of new Set([...(before?.keys() ?? []), ...(after?.keys() ?? [])])) {
    if (JSON.stringify(before?.get(key) ?? null) !== JSON.stringify(after?.get(key) ?? null)) tops.add(keyTop.get(key));
  }
  tops.delete(undefined);
  return tops;
}

// The column's layout as the rendering reports it: `head`, the room above the first block
// (padding and title); `heights`, each block's height, the footnotes last; `items`, for a
// list block, each item's height. Missing heights count as 0.
const topOfBlock = (heights, head, top) => {
  let y = head;
  for (let i = 0; i < top; i++) y += (heights[i] ?? 0) + BLOCK_GAP;
  return y;
};

// The block at the top of the view when the column has scrolled `offset` down.
export function blockAt(heights, head, offset) {
  let y = head;
  for (let i = 0; i < heights.length; i++) {
    y += (heights[i] ?? 0);
    if (y > offset) return i;
    y += BLOCK_GAP;
  }
  return Math.max(0, heights.length - 1);
}

// Where the shown text of block `top` starts, or of the first block after it that has text.
export function textStartOf(rendered, top) {
  for (const [place, span] of rendered.tops) if (place >= top) return span.start;
  return rendered.length;
}

// Where a match sits in the column: a table row is placed exactly, a list item by the items'
// heights, and inside the item or block by the match's share of its shown text.
export function matchY({ heights, items, head }, { top, item, row, share }) {
  let y = topOfBlock(heights, head, top);
  if (row !== null && row !== undefined) return y + row * ROW_HEIGHT + ROW_HEIGHT / 2;
  const list = item === null || item === undefined ? null : items?.[top];
  if (!list) return y + share * (heights[top] ?? 0);
  for (let i = 0; i < item; i++) y += (list[i] ?? 0) + ITEM_GAP;
  return y + share * (list[item] ?? 0);
}

// The invisible box the column scrolls to so a match sits in the middle of the view: as tall
// as the view, centered on the match, inside the content. ScrollHandle.scroll_to_item reveals
// a child with the least scroll, and a child exactly as tall as the view can only be revealed
// by lining up with it.
export function anchorOf(layout, match, { viewport, content }) {
  const height = Math.max(1, viewport);
  const y = matchY(layout, match);
  const most = Math.max(0, content - height);
  return { top: Math.min(Math.max(0, y - height / 2), most), height };
}
