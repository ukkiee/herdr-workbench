// Code block cards in the markdown view: the code in a read-only editor for its colors, the
// language's name and a copy button under it. A viewer that makes no editor (the viewer popup,
// viewer-popup.js featuresOf) gives no card editors, and its cards draw the code as lines,
// colored as code rows are (code-rows.js), unwrapped: a line wider than the card is cut at
// its edge. This module imports no EditorState: the editors come from the editor pane's
// CardEditors (card-pool.js, made with editors.js cardEditor), which a card's editor of the
// same language goes back to when the preview tab's view goes, for the next document's cards.
//
// Editor state cannot be made while drawing, so a viewer keeps one CodeCards and calls
// prepare() with the markdown it shows whenever that text or the theme may have changed
// (after a read, on an edit). Drawing then only picks up the state made for each block.
//
// The editor is drawn taller than the code and cut to the code's height (code-blocks.js,
// editorRows), so it has nothing to scroll and a wheel over the card scrolls the document.
// A clear layer over it takes presses: a focused editor always draws its cursor, and a mod
// cannot turn that off.
import { div, svg, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex, Editor } from "gpui-base";
import { parseMarkdown } from "../../../core/domain/markdown-blocks.js";
import { colorBytesOf, COLOR_BYTES } from "../../../core/domain/views.js";
import { codeLanguageOf, wrappedRows, editorRows, cardFill } from "../logic/code-blocks.js";
import { editorsFor, cardPlan } from "../logic/card-pool.js";
import { ASSETS } from "../../../core/ports/mod-name.js";
import { diffSyntax, paintJob, paintSome, layers, KINDS, SLICE } from "../logic/diff-syntax.js";
import { expandTabs, stacked, painted, SYNTAX } from "../shared/code-rows.js";

const FONT = 13;
// The editor's row height at FONT.
const ROW = 21;
const RADIUS = 8;
const PADDING = 16;
// Room the editor may keep beside its text, so the wrap estimate errs toward more rows.
const SLACK = 8;
const COPIED_MS = 1500;
// Characters of one block a line card colors when it is made; the lines after them stay one
// color. It is colored at once, in prepare, so a block of about one paint part (diff-syntax.js
// SLICE) holds up the script thread no longer than a code rows' part does.
const CARD_PAINT = SLICE;

// Every code block in `blocks`, inside lists and quotes too, in the order they are drawn.
function codeBlocksOf(blocks, found = []) {
  for (const block of blocks) {
    if (block.type === "code") found.push(block);
    else if (block.type === "quote") codeBlocksOf(block.blocks, found);
    else if (block.type === "list") for (const item of block.items) codeBlocksOf(item.blocks, found);
  }
  return found;
}

const sameBlock = (card, block) => card.lang === block.lang && card.text === block.text;

export class CodeCards {
  // `parse(text)` is the viewer's shared parse (markdown-chunks.js, parsedOf). `editors`: the
  // pane's card editors (card-pool.js CardEditors), or null for line cards.
  constructor(parse = parseMarkdown, editors = null) {
    this.parse = parse;
    this.editors = editors;
    // One card per code block, in document order.
    this.cards = [];
    this.made = 0;
    // The syntax colors and font the editors were made with: their colors are fixed then.
    this.look = null;
    // Moves on whenever the cards change, so the chunks that draw them are drawn again.
    this.version = 0;
  }

  // Gives the code blocks of `text` their cards. A block whose language and code are unchanged
  // keeps its card; any other takes an editor of its language that a card no longer needs,
  // this view's or, with `spare` (the preview tab's view), one the pane kept for the next
  // preview (card-pool.js editorsFor), and only else a new one. What no block uses is
  // released. `syntax` is the code view's colors, `font` the code font or null. Returns
  // whether any card changed, so the caller can redraw.
  prepare(text, { syntax, font, spare = false }) {
    const blocks = text ? codeBlocksOf(this.parse(text).blocks).map((block) => ({ block, lang: block.lang, text: block.text, language: colorsIn(block) })) : [];
    const look = JSON.stringify([syntax, font ?? null]);
    let changed = false;
    if (look !== this.look) {
      changed = this.cards.length > 0;
      this.release();
      this.look = look;
    }
    const held = this.cards;
    const steps = this.editors
      ? editorsFor(this.editors, held, blocks, look, (wanted) => cardOptions(wanted.block, wanted.language, syntax, font), spare)
      : cardPlan(held, [], blocks).cards;
    const cards = steps.map((step, b) => {
      if (step.keep !== undefined) return held[step.keep];
      changed = true;
      return this.card(blocks[b].block, step.editor ?? null, font);
    });
    if (held.some((card) => !cards.includes(card))) changed = true;
    this.cards = cards;
    if (changed) this.version++;
    return changed;
  }

  // The cards go: their editors are released, or with `park` (the preview tab's view going)
  // kept by the pane for the next document's cards.
  release(park = false) {
    const editors = this.cards.filter((card) => card.editor).map((card) => ({ editor: card.editor, language: card.language }));
    if (park && this.editors) this.editors.park(editors, this.look);
    else for (const { editor } of editors) editor.release();
    this.cards = [];
  }

  // A card for `block`: its code in `editor`, or as lines when there is none (line cards).
  card(block, editor, font) {
    const kind = codeLanguageOf(block.lang);
    if (!editor) return { id: ++this.made, lang: block.lang, text: block.text, ...kind, editor: null, lines: linesOf(block.text, kind.language), font, size: null, copied: 0 };
    // `shell` is for the run-in-terminal button beside the copy button.
    return {
      id: ++this.made, lang: block.lang, text: block.text, ...kind, editor,
      // The card's size from its size report, null until the first one.
      size: null,
      // Nonzero while the copy button shows its check mark.
      copied: 0,
    };
  }

  // A cursor for one drawing of the document, or of a chunk of it whose first code block has
  // card `from`: blocks come in document order, the same order prepare() found them in, so
  // each takes the next card that matches it.
  drawing(from = 0) {
    let next = from;
    return (block) => {
      const at = this.cards.findIndex((card, index) => index >= next && sameBlock(card, block));
      if (at < 0) return null;
      next = at + 1;
      return this.cards[at];
    };
  }
}

// The language a card's editor colors `block` in, or null: none for plain text, nor for code whose
// long words would hold every mod for as long as a large file's colors (views.js colorBytesOf).
function colorsIn(block) {
  const { language } = codeLanguageOf(block.lang);
  return colorBytesOf(block.text, block.text.length, language) > COLOR_BYTES && block.text.length <= COLOR_BYTES ? null : language;
}

// EditorState.new's options for a card's editor of `block`, in `language` (codeLanguageOf's).
function cardOptions(block, language, syntax, font) {
  return {
    value: block.text, readonly: true, soft_wrap: true, line_numbers: false, folding: false,
    font_size: FONT, syntax,
    ...(language ? { language } : {}),
    ...(font ? { font_family: font } : {}),
  };
}

// A line card's lines: { rows: [text, tabs as spaces], colors: diff-syntax.js pieces per row
// (undefined past CARD_PAINT, null for one color) or null when the language has no rules }.
// `language` is the card's (codeLanguageOf), an extension the rules are found by.
function linesOf(text, language) {
  const rows = text.split("\n").map((line) => ({ kind: "line", text: expandTabs(line) }));
  const job = language ? paintJob(diffSyntax(`block.${language}`), rows) : null;
  if (job) paintSome(job, CARD_PAINT);
  return { rows: rows.map((row) => row.text), colors: job ? job.colors : null };
}

// A code block's card. `take` is a CodeCards drawing cursor, or null; a block without a
// prepared card (nothing prepared yet) shows its code as plain text in the same card.
// `onTerminal: (command, cx) => void` is the viewer's `>_`, or null for no such button.
export function renderCodeCard(t, take, block, key, onTerminal = null) {
  const card = take?.(block) ?? null;
  const kind = card ?? codeLanguageOf(block.lang);
  const fill = cardFill(t);
  const id = card ? `side-viewer-code-${card.id}` : `side-viewer-code-${key}`;
  return v_flex().w_full().min_w(0).relative().rounded(RADIUS).bg(fill.solid ?? fill.bottom)
    .child(renderFill(id, card, fill))
    .child(div().absolute().inset_0().rounded(RADIUS).border(1).border_color(t.border))
    .child(v_flex().w_full().min_w(0).pt(PADDING).px(PADDING).pb(12).gap(12)
      .child(card?.editor ? renderCode(id, card) : card?.lines ? renderLines(t, card) : renderPlain(block))
      .child(h_flex().w_full().min_w(0).h(20).items_center().justify_between().gap(8)
        .child(div().min_w(0).truncate().text_size(12).text_color(t.muted).child(kind.label))
        .child(h_flex().flex_none().items_center().gap(4).children(renderActions(t, id, card, block, kind.shell ? onTerminal : null)))));
}

// The gradient on a dark theme, drawn as a rounded shape over the card's plain bottom color.
// Its corners need the card's size, so it appears after the first size report. The layer is
// there on a light theme too: it is what reports the size the wrap estimate needs.
function renderFill(id, card, fill) {
  const layer = div().id(`${id}-fill`).absolute().inset_0()
    .on_size_change((size, cx) => {
      if (!card || (card.size?.width === size.width && card.size?.height === size.height)) return;
      card.size = { width: size.width, height: size.height };
      cx.notify();
    });
  const size = card?.size;
  if (fill.solid || !(size?.width > 2 * RADIUS) || !(size.height > 2 * RADIUS)) return layer;
  const shape = roundedRect(size.width, size.height, RADIUS);
  return layer.child(window.paint_path(shape, Background.linear_gradient(180, fill.top, fill.bottom)).size_full());
}

function roundedRect(width, height, r) {
  return PathBuilder.fill()
    .move_to(r, 0).line_to(width - r, 0).arc_to(r, r, 0, false, true, width, r)
    .line_to(width, height - r).arc_to(r, r, 0, false, true, width - r, height)
    .line_to(r, height).arc_to(r, r, 0, false, true, 0, height - r)
    .line_to(0, r).arc_to(r, r, 0, false, true, r, 0)
    .close().build();
}

// The editor, cut to the code's rows, under the layer that takes presses. Without a press
// the editor never takes the keyboard, so it draws no cursor and selects nothing.
function renderCode(id, card) {
  const width = card.size ? card.size.width - 2 * PADDING - SLACK : null;
  const rows = wrappedRows(card.text, width, FONT);
  const swallow = (_event, cx) => cx.stop_propagation();
  return div().w_full().min_w(0).h(rows * ROW).relative().overflow_hidden()
    .child(Editor.new(card.editor).absolute().top(0).left(0).w_full().h(editorRows(rows) * ROW))
    .child(div().id(`${id}-cover`).absolute().inset_0().cursor_default()
      .on_mouse_down("left", swallow).on_mouse_down("right", swallow).on_mouse_down("middle", swallow));
}

// A line card's code: one row per line in the code font, colored where it was painted.
function renderLines(t, card) {
  const palette = KINDS.map((kind) => t[SYNTAX[kind]]);
  const { rows, colors } = card.lines;
  return v_flex().w_full().min_w(0).text_size(FONT).when(Boolean(card.font), (el) => el.font_family(card.font))
    .children(rows.map((text, i) => renderLine(t, text, colors?.[i], palette)));
}

function renderLine(t, text, colors, palette) {
  const row = h_flex().w_full().min_w(0).h(ROW).items_center();
  if (!colors) return row.child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_color(t.foreground).child(text));
  const parts = layers(text, colors, 0, text.length);
  return row.child(parts ? stacked(parts, palette)
    : h_flex().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().children(painted(text, colors, 0, text.length, palette)));
}

// Before any card is prepared: the code as plain text, line for line.
function renderPlain(block) {
  return v_flex().w_full().min_w(0).text_size(FONT).children(block.text.split("\n")
    .map((line) => div().w_full().min_w(0).min_h(ROW).child(line)));
}

// The buttons at the card's bottom right. A shell block's `>_` goes before the copy button;
// `onTerminal` is null for any other block.
function renderActions(t, id, card, block, onTerminal) {
  const copy = renderCopy(t, id, card, block);
  return onTerminal ? [renderTerminal(t, id, block, onTerminal), copy] : [copy];
}

// Puts the block into the shell pane below the viewer, without Enter (shell-pane.js).
function renderTerminal(t, id, block, onTerminal) {
  return h_flex().id(`${id}-terminal`).flex_none().size(20).rounded(4).items_center().justify_center()
    .cursor_pointer().text_color(t.muted).hover((style) => style.bg(t.hover).text_color(t.foreground))
    .on_click((_event, cx) => {
      cx.stop_propagation();
      onTerminal(block.text, cx);
    })
    .child(svg(`${ASSETS}icons/terminal.svg`).size(16));
}

// Puts the whole block on the clipboard, then shows a check mark for a moment.
function renderCopy(t, id, card, block) {
  return h_flex().id(`${id}-copy`).flex_none().size(20).rounded(4).items_center().justify_center()
    .cursor_pointer().text_color(t.muted).hover((style) => style.bg(t.hover).text_color(t.foreground))
    .on_click((_event, cx) => {
      cx.stop_propagation();
      cx.write_to_clipboard(block.text);
      if (!card) return;
      const turn = card.copied = Date.now();
      cx.notify();
      cx.timer.after(COPIED_MS, (cx) => {
        if (card.copied !== turn) return;
        card.copied = 0;
        cx.notify();
      });
    })
    .child(svg(`${ASSETS}icons/${card?.copied ? "check" : "copy"}.svg`).size(16));
}
