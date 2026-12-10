// The markdown view's rendering. It only draws: the text comes from main.js, and a click on a
// link goes back through onLink. The source is main.js's editor (code-view.js).
//
// The document is drawn in two parts (markdown-chunks.js): renderMarkdown draws the column
// with the title, the chunks and the footnotes, and renderChunk draws one chunk's blocks
// inside a view of its own (markdown-document.js).
//
// renderMarkdown(t, {
//   file,         the shown file, for the folder and name at the top
//   home,         the home folder of the file's machine, which that folder shows as `~` as the
//                 header's does (main.js headerHome); null shortens nothing
//   empty,        whether the text draws nothing (views.js, rendersEmpty)
//   chunks,       the chunks' views, in order
//   doc,          the parse the chunks were drawn from (markdown-blocks.js), or null
//   generation,   main.js's count of content replacements when that parse was taken
//   onLink: (url, cx) => void
//   tr,
//   scroll,       the column's ScrollHandle, which the find bar scrolls through
//   anchor,       { top, height }: the invisible box the column scrolls to for the find bar's
//                 current match (rendered-find.js anchorOf), or null
//   highlights,   key -> [{ start, end, current }]: what each TextView paints for the find
//                 bar (rendered-find.js highlightsOf), or null
//   marks,        { match, current }: the colors of those paints
//   onTitleSize, onFootnotesSize: (height) => void   the title's and footnotes' heights
// })
//
// renderChunk(t, {
//   blocks,       the chunk's blocks
//   start,        the index of its first block in the document
//   doc, generation, onLink, tr,   as above
//   takeCard,     a CodeCards drawing cursor (code-card.js) at the chunk's first card
//   images,       the document's image copies (markdown-image-loader.js, forDocument)
//   onTerminal: (command, cx) => void   a shell code block's `>_`
//   onCheckbox: (line, cx) => void   a click on a checkbox, with its source line; null for a
//                 viewer that cannot save a click (a popup), whose boxes then take no click
//   highlights, marks,   as above
//   onBlockSize: (index, height) => void   each document block's height, for the find bar's
//                 scroll (rendered-find.js)
//   onItemSize: (index, item, height) => void   each item's height in a list that is a
//                 document block, for the same
// })
//
// The rendering draws markdown-blocks.js's blocks one by one, each kind in its own function:
// renderHeading, renderParagraph, renderList (renderMarker, renderCheckbox), renderQuote,
// renderTable, renderRule, renderImageBlock, renderCodeBlock, renderFootnotes. Text inside a
// block is a TextView: a mod has no way to style single characters, and TextView keeps links,
// bold, italic, inline code and strikethrough working.
import { div, image, svg } from "gpui-kit";
import { v_flex, h_flex, TextView } from "gpui-base";
import { labelOf, noticeFor } from "../../../core/domain/document.js";
import { partKey, footnoteKey, cellKey, headingSource, inlineSource, cellSource, ITEM_GAP, ROW_HEIGHT } from "../logic/rendered-find.js";
import { renderCodeCard } from "./code-card.js";
import { imageBoxOf } from "../logic/image-box.js";
import { wordsOf } from "../../../core/i18n/i18n.js";
import { ASSETS } from "../../../core/ports/mod-name.js";

const BODY = 13;
const HEADING_SIZE = { 1: 24, 2: 19, 3: 16 };
// One line of body text, so a list marker sits level with the item's first line.
const LINE = 20;

// What the drawing of blocks needs from a parse. tr: the viewer's translator (i18n.js), for
// the words the view writes itself.
function contextOf(t, { doc, generation, onLink, tr, highlights, marks }) {
  return {
    t, tr: wordsOf(tr), onLink, footnotes: doc?.footnotes ?? [], highlights: highlights ?? null, marks,
    // A TextView sees one block, so reference-style links need the definitions next to them.
    references: doc?.references.length ? `\n\n${doc.references.join("\n")}` : "",
    // A TextView keeps drawing its first text under the same id. Unsaved edits change the
    // text without a new generation, so the id also carries a hash of what it draws.
    id: (key, drawn) => `side-viewer-md-${generation}-${key}-${hashOf(drawn)}`,
  };
}

// The scrolling column. The chunks sit in it the way blocks sit beside each other, 12 apart,
// so the column looks as one list of blocks.
// The anchor is the column's second child: scroll_to_item(1) reveals it.
export function renderMarkdown(t, { file, home, empty, chunks, doc, generation, onLink, tr, scroll, anchor, highlights, marks, onTitleSize, onFootnotesSize }) {
  const area = div().id("side-viewer-scroll").flex_1().min_h(0).overflow_y_scrollbar()
    .when(Boolean(scroll), (el) => el.track_scroll(scroll));
  const ctx = contextOf(t, { doc, generation, onLink, tr, highlights, marks });
  return area.child(v_flex().w_full().min_w(0).overflow_hidden().px(28).py(24).gap(12).text_size(BODY)
    .when(Boolean(file), (el) => el.child(renderTitle(t, file, home, onTitleSize)))
    // A blank document has no blocks: the notice under the title says so.
    .when(empty, (el) => el.child(div().text_color(t.dim).child(noticeFor("empty", ctx.tr))))
    .children(chunks)
    .when(ctx.footnotes.length > 0, (el) => el.child(renderFootnotes(ctx, onFootnotesSize))))
    .when(Boolean(anchor), (el) => el.child(div().absolute().left(0).top(anchor.top).w(1).h(anchor.height)));
}

// One chunk's blocks, 12 apart like the column's. Its keys and its headings' room above
// count from the document's first block, so a chunk draws its blocks as the whole document
// would.
// Each document block sits in a box that reports its height, so the find bar knows where
// the block is in the column.
export function renderChunk(t, { blocks, start, doc, generation, onLink, takeCard, images, onTerminal, onCheckbox, tr, highlights, marks, onBlockSize, onItemSize }) {
  const ctx = {
    ...contextOf(t, { doc, generation, onLink, tr, highlights, marks }),
    takeCard: takeCard ?? null,
    images,
    onTerminal: onTerminal ?? null,
    onCheckbox,
    onItemSize: onItemSize ?? null,
  };
  const drawn = renderBlocks(ctx, blocks, "b", 0, start);
  return v_flex().w_full().min_w(0).gap(12).text_size(BODY).text_color(t.foreground)
    .children(onBlockSize ? drawn.map((block, offset) => v_flex().id(`side-viewer-block-${start + offset}`).w_full().min_w(0)
      .on_size_change((size) => onBlockSize(start + offset, size.height)).child(block)) : drawn);
}

// The folder, dimmed, then the file name.
function renderTitle(t, file, home, onSize) {
  const { name, folder } = labelOf(file, home);
  return h_flex().id("side-viewer-title").min_w(0).gap(4).text_size(12).mb(4)
    .when(Boolean(onSize), (el) => el.on_size_change((size) => onSize(size.height)))
    .child(div().min_w(0).truncate().text_color(t.muted).child(folder === "/" ? "/" : `${folder}/`))
    .child(div().flex_none().font_semibold().child(name));
}

// `depth` counts the lists around these blocks, for the bullet's look. `first` is the index
// of the first of them among their siblings.
function renderBlocks(ctx, blocks, key, depth, first = 0) {
  return blocks.map((block, offset) => {
    const index = first + offset;
    const at = partKey(key, index);
    switch (block.type) {
      case "heading": return renderHeading(ctx, block, at, index);
      // Only the document's own blocks sit under the key "b" itself.
      case "list": return renderList(ctx, block, at, depth, key === "b" ? index : null);
      case "quote": return renderQuote(ctx, block, at, depth);
      case "table": return renderTable(ctx, block, at);
      case "rule": return renderRule(ctx);
      case "image": return renderImageBlock(ctx, block, at);
      case "code": return renderCodeBlock(ctx, block, at);
      default: return renderParagraph(ctx, block, at);
    }
  });
}

function hashOf(text) {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = (hash * 33 + text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

// `shown` is the block's text as rendered-find.js gives it, so the find bar's offsets fall on
// it; the reference definitions after it draw nothing.
function renderInline(ctx, key, shown) {
  const drawn = shown + ctx.references;
  let view = TextView.markdown(ctx.id(key, drawn), drawn)
    .selectable(true).on_link_click((url, cx) => ctx.onLink(url, cx));
  for (const mark of ctx.highlights?.get(key) ?? []) {
    view = view.highlight_range(mark.start, mark.end, mark.current ? ctx.marks.current : ctx.marks.match);
  }
  return view;
}

// Sizes 24, 19, 16 for levels 1 to 3, body size for the rest; bold, no underline. A heading
// below other blocks gets a little more room above it.
function renderHeading(ctx, block, key, index) {
  return div().w_full().min_w(0).text_size(HEADING_SIZE[block.level] ?? BODY).font_semibold()
    .when(index > 0, (el) => el.mt(block.level <= 2 ? 10 : 4))
    .child(renderInline(ctx, key, headingSource(block.text, ctx.footnotes)));
}

function renderParagraph(ctx, block, key) {
  return div().w_full().min_w(0).child(renderInline(ctx, key, inlineSource(block.text, ctx.footnotes)));
}

// Each item is its marker, then its own blocks (text, nested lists, code) in a column.
// `top`: the list's index when it is a document block, whose items report their heights.
function renderList(ctx, block, key, depth, top) {
  const width = block.items.some((item) => item.kind === "ordered")
    ? 8 + 7 * Math.max(...block.items.map((item) => String(item.number ?? "").length))
    : 16;
  const measured = top !== null && Boolean(ctx.onItemSize);
  return v_flex().w_full().min_w(0).gap(ITEM_GAP).children(block.items.map((item, index) => {
    const at = partKey(key, index);
    return h_flex().w_full().min_w(0).items_start().gap(6)
      .when(measured, (el) => el.id(`side-viewer-item-${top}-${index}`)
        .on_size_change((size) => ctx.onItemSize(top, index, size.height)))
      .child(h_flex().flex_none().w(width).h(LINE).items_center().justify_end()
        .child(renderMarker(ctx, item, at, depth)))
      .child(v_flex().flex_1().min_w(0).gap(4).children(renderBlocks(ctx, item.blocks, at, depth + 1)));
  }));
}

// A filled dot on the first level, a hollow one below it, the number, or a checkbox.
function renderMarker(ctx, item, key, depth) {
  const { t } = ctx;
  if (item.kind === "task") return renderCheckbox(ctx, item, key);
  if (item.kind === "ordered") return div().text_color(t.muted).child(`${item.number}.`);
  const dot = div().size(6).mr(4).rounded_full();
  return depth === 0 ? dot.bg(t.foreground) : dot.border(1).border_color(t.foreground);
}

// A click turns the box over in the source, through onCheckbox with the item's source line.
function renderCheckbox(ctx, item, key) {
  const { t } = ctx;
  const box = h_flex().id(`side-viewer-checkbox-${key}`).size(14).rounded(3).border(1).items_center().justify_center()
    .when(Boolean(ctx.onCheckbox), (el) => el.cursor_pointer().on_click((_event, cx) => ctx.onCheckbox(item.line, cx)));
  return item.checked
    ? box.border_color(t.accent).bg(t.accent).text_color(t.accent_foreground)
      .child(svg(`${ASSETS}icons/checkbox-check.svg`).size(10))
    : box.border_color(t.muted);
}

// A bar on the left and dimmed text; the blocks inside follow the same rules.
function renderQuote(ctx, block, key, depth) {
  const { t } = ctx;
  return v_flex().w_full().min_w(0).gap(8).pl(12).border_l(3).border_color(t.border).text_color(t.muted)
    .children(renderBlocks(ctx, block.blocks, key, depth));
}

// As wide as its content, scrolling sideways when wider than the pane. Columns sit side by
// side, so each column takes the width of its widest cell. Lines run only between rows.
function renderTable(ctx, block, key) {
  const { t } = ctx;
  const rows = [block.header, ...block.rows];
  const justify = { left: "justify_start", center: "justify_center", right: "justify_end" };
  return div().id(`side-viewer-table-${key}`).w_full().min_w(0).overflow_x_scrollbar()
    .child(h_flex().flex_none().items_start().children(block.header.map((_, column) =>
      v_flex().flex_none().children(rows.map((row, index) => {
        const cell = h_flex().w_full().h(ROW_HEIGHT).px(10).items_center()[justify[block.align[column]] ?? "justify_start"]()
          .whitespace_nowrap()
          .when(index < rows.length - 1, (el) => el.border_b(1).border_color(t.border))
          .when(index === 0, (el) => el.font_semibold());
        return cell.child(renderCell(ctx, cellKey(key, index, column), row[column]));
      })))));
}

// A cell with nothing to style is plain text, which takes exactly its own width; the find
// bar's matches in it are pieces with a background.
function renderCell(ctx, key, text) {
  const { plain, source } = cellSource(text, ctx.footnotes);
  if (!plain) return renderInline(ctx, key, source);
  const marks = ctx.highlights?.get(key);
  if (!marks?.length) return source;
  const pieces = [];
  let at = 0;
  for (const mark of [...marks].sort((a, b) => a.start - b.start)) {
    if (mark.start > at) pieces.push(div().child(source.slice(at, mark.start)));
    pieces.push(div().bg(mark.current ? ctx.marks.current : ctx.marks.match).child(source.slice(mark.start, mark.end)));
    at = mark.end;
  }
  if (at < source.length) pieces.push(div().child(source.slice(at)));
  return h_flex().children(pieces);
}

function renderRule(ctx) {
  return div().w_full().h(3).my(4).rounded(2).bg(ctx.t.border);
}

// An image alone on its line, drawn from its copy (markdown-image-loader.js) at its own size,
// shrunk to the block's width and 420 high, centered. The width comes from the block's size
// report, so the image waits for the first one. A remote image is left out entirely:
// TextView could fetch and draw it, and remote images are not drawn.
function renderImageBlock(ctx, block, key) {
  const { t, tr, images } = ctx;
  const found = images?.of(block.src) ?? { state: "remote" };
  if (found.state === "remote") return div();
  const box = h_flex().id(`side-viewer-md-image-${key}`).w_full().min_w(0).justify_center()
    .on_size_change((size, cx) => images.setRoom(key, size.width, cx));
  if (found.state === "failed") {
    return box.child(div().min_w(0).text_color(t.muted).child(tr("body.imageFailed", { src: block.src })));
  }
  const room = images.room(key);
  if (found.state !== "ready" || !(room > 0)) return box;
  const { width, height } = imageBoxOf(found.size, room);
  return box.child(image(found.path).w(width).h(height).flex_none());
}

// A code block is a card (code-card.js). Inside a list item or a quote it takes the column
// that item's or quote's other blocks take. The document's column puts 12 between blocks;
// 2 more on each side keeps two cards 16 apart there.
function renderCodeBlock(ctx, block, key) {
  return renderCodeCard(ctx.t, ctx.takeCard, block, key, ctx.onTerminal).my(2);
}

// The footnotes' text, numbered as their marks in the body, at the end of the document.
function renderFootnotes(ctx, onSize) {
  const { t } = ctx;
  return v_flex().id("side-viewer-footnotes").w_full().min_w(0).mt(8).pt(12).gap(4).border_t(1).border_color(t.border)
    .when(Boolean(onSize), (el) => el.on_size_change((size) => onSize(size.height)))
    .text_size(12).text_color(t.muted)
    .children(ctx.footnotes.map((note) => h_flex().w_full().min_w(0).items_start().gap(6)
      .child(div().flex_none().h(LINE).flex().items_center().child(`${note.number}.`))
      .child(div().flex_1().min_w(0).child(renderInline(ctx, footnoteKey(note.number), inlineSource(note.text, ctx.footnotes))))));
}
