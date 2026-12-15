// The read-only code of the File popup, and of a File tab whose file it can't edit: the
// file's lines as rows of plain elements, numbered and colored by its language
// (diff-syntax.js), only the rows in view drawn (ui.js WindowedList). No EditorState: what a
// released editor held may not come back to the heap every mod shares, and a popup opens and
// closes for each file pressed. The Diff screen (view-diff.js) draws its lines with the same
// parts: expandTabs, stacked, painted and the sizes.
//
// One per screen, made in init with the screen as its host, so a closed screen's rows go with
// the rest of its data (let-go.js empties an object whose host is the screen):
//   this.code = new CodeRows("file-rows", this);
//   this.code.show(text, path)   after each read: the lines (file-edit.js codeLines) and their
//                                paint, made again only when the text changed
//   this.code.render(t, cx)      the rows; their colors are worked out a part per timer turn
//   this.code.act(name)          a scroll by name (SCROLL_KEYS' values) → whether it moved
//   this.code.top()              the 1-based line at the top of the view
//   this.code.scrollToLine(line) that line marked, in the middle of the view once its height
//                                is known (line-aim.js aimedRows); past the end, the last line
//   this.code.cut                "lines" | "chars" | null: what show left out
//   this.code.source             the text the rows show, as the find bar searches it: the
//                                start of show's text, up to where the cut is
//   this.code.showFound(matches, at)  the find bar's matches (UTF-16 offsets in source) and
//                                the current one (-1: none): its line marked and scrolled to,
//                                sideways too; null matches: none painted
//   this.code.clearFound()       the find bar closes: no match painted, and its place, its
//                                line's mark and its scroll not made yet go; a line marked
//                                by scrollToLine stays
//   this.code.mark               the 0-based row drawn marked: the find bar's current match's
//                                line while it has one, else scrollToLine's, or null
//   this.code.place              the current match the find bar last landed on, or null
//   this.code.topOffset()        where the line at the top of the view starts in source
//   this.code.render(t, cx, find)  with find { shares, current, colors } (find.js markShares,
//                                the view's find colors): the matches painted, the marks beside
//   this.code.render(t, cx, find, changes)  with changes (change-marks.js changeMarks): the
//                                change marks beside the rows, under the find bar's
//   this.code.stop()             the screen goes: the paint stops, a part already waiting for
//                                its timer does nothing, and the lines go

import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { settings } from "herdr";
import { WindowedList } from "./windowed-list.js";
import { oneTimer } from "../logic/later.js";
import { codeLines } from "../logic/file-edit.js";
import { changeColor } from "../logic/change-colors.js";
import { aimedRows } from "../logic/line-aim.js";
import { diffSyntax, paintJob, paintSome, KINDS, pieceStart, pieceKind, layers } from "../logic/diff-syntax.js";

export const LINE = 20; // row height
export const SIZE = 12; // text size
// The width of one character in a monospace font at SIZE, near enough for JetBrains Mono
// and Geist Mono (0.6 em). Only the gutter width and sideways scrolling depend on it.
export const CHAR = SIZE * 0.6;
const TAB = 4;
export const STEP = 8; // columns per sideways step

// The keys that scroll a code view, by keystroke: the name act() takes.
export const SCROLL_KEYS = { up: "up", down: "down", pageup: "page-up", pagedown: "page-down", home: "top", end: "end", left: "left", right: "right", space: "page-down", "shift-space": "page-up" };

// The theme color of each kind of text (diff-syntax.js KINDS), as the editor's syntax colors
// are given (view-file.js).
export const SYNTAX = { plain: "foreground", keyword: "ansi5", string: "ansi2", comment: "dim", function: "ansi4", type: "ansi3", number: "ansi1", constant: "ansi6" };

// The spaces a tab at `column` becomes: up to the next tab stop. expandTabs and the find
// bar's columns (tabStops) both count by it, so a match's columns are where its characters
// are drawn.
const tabWidth = (column) => TAB - (column % TAB);

// Tabs become spaces up to the next tab stop: a row is one text run and a raw tab
// character has no width of its own there.
export function expandTabs(text) {
  if (!text.includes("\t")) return text;
  let out = "";
  for (const ch of text) out += ch === "\t" ? " ".repeat(tabWidth(out.length)) : ch;
  return out;
}

// tabStops(line) → where the tabs of `line` sit, so a column costs a search over its tabs
// rather than a walk over its characters: null for a line with no tab, else { at, column },
// each tab's UTF-16 offset and the column it starts at once the tabs before it are expanded.
export function tabStops(line) {
  if (!line.includes("\t")) return null;
  const at = [], column = [];
  let col = 0, from = 0;
  for (let i = line.indexOf("\t"); i >= 0; i = line.indexOf("\t", i + 1)) {
    col += i - from;
    at.push(i);
    column.push(col);
    col += tabWidth(col);
    from = i + 1;
  }
  return { at, column };
}

// columnAt(stops, offset) → the column of UTF-16 offset `offset` of a line once its tabs are
// expanded (expandTabs), `stops` that line's tabStops.
export function columnAt(stops, offset) {
  if (!stops) return offset;
  let lo = 0, hi = stops.at.length - 1, k = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (stops.at[mid] < offset) { k = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (k < 0) return offset;
  const column = stops.column[k];
  return column + tabWidth(column) + offset - stops.at[k] - 1;
}

// offsetAt(stops, column, length) → the last UTF-16 offset of a line `length` long, `stops`
// its tabStops, whose column (columnAt) is at most `column`: what lies before it is drawn
// left of that column.
function offsetAt(stops, column, length) {
  if (!stops) return Math.min(column, length);
  let lo = 0, hi = length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (columnAt(stops, mid) <= column) lo = mid; else hi = mid - 1;
  }
  return lo;
}

// tabColumns(line, offsets) → the column of each UTF-16 offset of `line` once its tabs are
// expanded (expandTabs), for offsets in ascending order; an offset past the end is the end.
export function tabColumns(line, offsets, stops = tabStops(line)) {
  let last = 0;
  return offsets.map((offset) => {
    const to = Math.min(Math.max(0, offset), line.length);
    if (to < last) throw new RangeError(`tabColumns: offset ${offset} after ${last}`);
    last = to;
    return columnAt(stops, to);
  });
}

// shownSource(text, lines, cut) → { starts, source }: where each of codeLines' lines starts in
// `text` (UTF-16 offsets), and the part of `text` they show: all of it, or up to the end of
// the last line shown when codeLines cut it. Offsets in `source` are offsets in `text`.
export function shownSource(text, lines, cut) {
  const starts = [];
  let at = 0;
  for (let i = 0; i < lines.length; i++) {
    starts.push(at);
    const end = text.indexOf("\n", at);
    at = end < 0 ? text.length : end + 1;
  }
  const end = cut && lines.length ? starts.at(-1) + lines.at(-1).length : text.length;
  return { starts, source: end === text.length ? text : text.slice(0, end) };
}

// The row whose line holds `offset` (starts: shownSource's), -1 before the first.
export function rowOf(starts, offset) {
  let lo = 0, hi = starts.length - 1, row = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (starts[mid] <= offset) { row = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return row;
}

// rowFinds({ line, start, matches, at, from, to, most, stops }) → the parts of the find bar's matches
// (in order, not overlapping) on the row of raw `line`, which starts at offset `start`, as
// [{ from, to, current }] in expanded columns (tabColumns) cut to the columns from..to in
// view; current: the part is match `at`'s. A match over several lines has a part on each, and
// matches that touch (a pattern like "." finds every character) paint as one. At most `most`
// parts: the current one, then the first others. `stops` is the line's tabStops, made once
// per line by the caller that draws it often. The matches left of the view are skipped by a
// search, not looked at one by one: a row scrolled far right can have thousands of them.
export function rowFinds({ line, start, matches, at, from, to, most = Infinity, stops = tabStops(line) }) {
  const end = start + line.length;
  // A match ending at or before this offset ends at or left of column `from`.
  const first = start + offsetAt(stops, from, line.length);
  let lo = 0, hi = matches.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (matches[mid].end <= first) lo = mid + 1; else hi = mid;
  }
  // The current match is on this row and still to come: room is kept for it.
  const ahead = (k) => at > k && at < matches.length && matches[at].start < end;
  const out = [];
  for (let k = lo; k < matches.length && matches[k].start < end; k++) {
    const rawStart = Math.max(matches[k].start, start) - start;
    // A column is never left of its offset, so a match from `to` on is out of view; the
    // column itself stops the walk where tabs push the rest past the view's right edge.
    if (rawStart >= to || columnAt(stops, rawStart) >= to) break;
    const current = k === at;
    if (!current && out.length >= most - (ahead(k) ? 1 : 0)) {
      if (!ahead(k)) break;
      k = at - 1;
      continue;
    }
    const s = Math.max(columnAt(stops, rawStart), from), e = Math.min(columnAt(stops, Math.min(matches[k].end, end) - start), to);
    if (e <= s) continue;
    const last = out.at(-1);
    if (last && last.to === s && !last.current && !current) last.to = e;
    else out.push({ from: s, to: e, current });
  }
  return out;
}

// The paints one draw makes at most, shared by the rows drawn (rowFinds' most): each is a few
// elements, and a draw of thousands (a one-letter query over dense lines) runs past the 50 ms
// Herdr gives a render.
export const FIND_PAINTS = 600;

// The first column of the view (left) that shows the columns from..to of a match, for a view
// `columns` wide scrolled to `left`, at most `most`: left as it is when the match is in
// view, else the match a step (STEP) in from the edge it was past. A match the line's first
// view shows a step in from its right edge takes the view back to the line's start, so the
// start is never left a few columns out of view.
export function leftFor({ left, columns, most }, from, to) {
  if (from >= left && to <= left + columns) return left;
  if (to + STEP <= columns) return 0;
  const next = from < left ? from - STEP : Math.min(from - STEP, to - columns + STEP);
  return Math.max(0, Math.min(next, most));
}

// A text color that draws nothing: a match's layer holds the row's text so its paint sits
// where the text's own run puts those characters, and the run above it shows them.
const CLEAR = "#00000000";

// The paint behind one match on a row: the columns before it and its own, drawn over the row
// from the same place, the text in CLEAR. Each match is its own layer, so a piece's width
// rounding to whole pixels (stacked) can move a paint by one piece's at most.
function findLayer(text, left, part, colors) {
  const layer = h_flex().absolute().top_0().left_0().whitespace_nowrap().text_color(CLEAR);
  return (part.from > left ? layer.child(text.slice(left, part.from)) : layer)
    .child(div().bg(part.current ? colors.current : colors.match).child(text.slice(part.from, part.to)));
}

// One of the find bar's marks beside the rows and beside the editor (code-view.js): at
// `share` (find.js markShares) of the height, the current match's taller.
const MARK_WIDTH = 6;
const MARK_HEIGHT = 2;
const CURRENT_HEIGHT = 3;
export function findMark(share, current, color) {
  return div().absolute().right(0).w(MARK_WIDTH).h(current ? CURRENT_HEIGHT : MARK_HEIGHT).top(`${(share * 100).toFixed(3)}%`).bg(color);
}

// One of the change marks (change-marks.js changeMarks) on the left half of the find marks'
// strip, from `top` for `height` (shares of the height), never shorter than a find mark. The
// find marks are drawn after the change marks, so they are on top where they meet. No mouse
// handlers, so a press goes to what is under the strip: the editor's scrollbar while it shows
// (just after a wheel scroll), else the editor's text.
const CHANGE_WIDTH = MARK_WIDTH / 2;
export function changeMark(top, height, color) {
  return div().absolute().right(MARK_WIDTH - CHANGE_WIDTH).w(CHANGE_WIDTH)
    .top(`${(top * 100).toFixed(3)}%`).h(`${(height * 100).toFixed(3)}%`).min_h(MARK_HEIGHT).bg(color);
}

// The change marks of `changes` (changeMarks' list, or null for none) in theme `t`'s colors.
export function changeMarksOf(t, changes) {
  return (changes ?? []).map((mark) => changeMark(mark.top, mark.height, changeColor(t, mark.kind)));
}

// A colored line as one text per color (diff-syntax.js layers), drawn over each other from
// the same place, so every column is where a one-color line has it. Pieces side by side
// don't line up: a line of 60 pieces ends 4 to 5 columns right of where it should (each text
// element's width seems to be rounded up to a whole pixel; not confirmed in the source).
export function stacked(parts, palette) {
  return div().relative().flex_1().min_w(0).whitespace_nowrap().overflow_hidden()
    .children(parts.map((p, n) => (n ? div().absolute().top_0().left_0() : div()).text_color(palette[p.kind]).child(p.text)));
}

// The colored pieces of a line that fall in the columns from..to, side by side, for a line
// layers can't draw: each later piece is a little right of its column (stacked).
export function painted(text, colors, from, to, palette) {
  const out = [];
  for (let k = 0; k < colors.length; k++) {
    const s = Math.max(pieceStart(colors[k]), from);
    if (s >= to) break;
    const e = Math.min(k + 1 < colors.length ? pieceStart(colors[k + 1]) : text.length, to);
    if (e > s) out.push(div().flex_none().text_color(palette[pieceKind(colors[k])]).child(text.slice(s, e)));
  }
  return out;
}

export class CodeRows {
  constructor(id, host) {
    this.id = id;
    this.host = host;
    this.list = new WindowedList(id, { rowHeight: LINE });
    this.text = null; // the text shown, to tell a read that changed nothing
    this.path = null; // the file shown: another one starts at the top, unmarked
    // The 0-based row of the line the view was opened at (scrollToLine) and of the find bar's
    // current match (showFound), each drawn marked (mark) or null; and the 1-based line still
    // to be scrolled to once the list knows how many rows fit (render), aimByFind when the
    // find bar asked for it. The find bar's go when it closes, the others stay.
    this.lineMark = null; this.findMark = null;
    this.aim = null; this.aimByFind = false;
    this.rows = []; this.digits = 1; this.widest = 0; this.cut = null;
    this.left = 0; // columns scrolled sideways
    this.width = 0; this.sideways = 0;
    this.paint = null; // the rows' colors, worked out a part at a time (diff-syntax.js paintJob)
    this.painter = oneTimer();
    this.lines = []; this.starts = []; this.source = ""; this.stops = [];
    // The find bar's matches in source and the current one's index (showFound), and the
    // current match last landed on, which the next step starts from as an editor's selection.
    this.found = null; this.at = -1; this.place = null;
  }

  show(text, path) {
    if (path !== this.path) {
      this.path = path;
      this.lineMark = null; this.findMark = null;
      this.aim = null; this.aimByFind = false;
      this.list.top = 0;
    }
    if (text === this.text) return;
    this.text = text;
    const { lines, cut } = codeLines(text);
    Object.assign(this, shownSource(text, lines, cut));
    this.lines = lines;
    this.stops = lines.map(tabStops);
    this.found = null; this.at = -1; this.place = null;
    let widest = 0;
    this.rows = lines.map((line) => {
      const expanded = expandTabs(line);
      if (expanded.length > widest) widest = expanded.length;
      return { kind: "line", text: expanded };
    });
    this.widest = widest; this.cut = cut;
    this.digits = String(Math.max(1, this.rows.length)).length;
    this.left = Math.min(this.left, this.maxLeft());
    this.paint = paintJob(diffSyntax(path), this.rows);
  }

  stop() {
    this.paint = null;
    this.rows = [];
    this.text = null;
    this.lines = []; this.starts = []; this.source = ""; this.stops = [];
    this.found = null; this.at = -1; this.place = null;
  }

  topOffset() { return this.starts[this.list.top] ?? 0; }

  get mark() { return this.findMark ?? this.lineMark; }

  // The find bar's matches and its current one. The current match's line is marked and, when
  // it is out of view, scrolled to the middle (scrollToLine); the view slides sideways to show
  // the match. -1 leaves the view, the place and the mark as they are.
  showFound(matches, at) {
    this.found = matches;
    this.at = matches && at >= 0 && at < matches.length ? at : -1;
    if (this.at < 0) return;
    const match = matches[this.at];
    this.place = match;
    const row = rowOf(this.starts, match.start);
    if (row < 0) return;
    const { top, fit } = this.list;
    if (row >= top && row < top + Math.max(1, fit) && this.list.height > 0) this.findMark = row;
    else this.aimAt(row + 1, true);
    const start = this.starts[row];
    const [from, to] = tabColumns(this.lines[row], [match.start - start, Math.min(match.end, start + this.lines[row].length) - start], this.stops[row]);
    this.left = leftFor({ left: this.left, columns: this.columns(), most: this.maxLeft() }, from, Math.max(to, from + 1));
  }

  clearFound() {
    this.found = null; this.at = -1; this.place = null;
    this.findMark = null;
    if (this.aimByFind) {
      this.aim = null;
      this.aimByFind = false;
    }
  }

  top() { return this.list.top + 1; }
  // A line asked for from outside the find bar (a link, a line to open at): its mark is the
  // one drawn until the bar lands again.
  scrollToLine(line) {
    this.findMark = null;
    this.aimAt(line, false);
  }

  aimAt(line, byFind) {
    const { mark } = aimedRows({ line, count: this.rows.length, fit: this.list.fit });
    if (byFind) this.findMark = mark;
    else this.lineMark = mark;
    this.aim = line;
    this.aimByFind = byFind;
    this.aimNow();
  }

  // The view moves to the line asked for once the list has its height: before its first size
  // report it holds one row, and the middle of the view is not known.
  aimNow() {
    if (this.aim === null || !(this.list.height > 0)) return;
    const { top } = aimedRows({ line: this.aim, count: this.rows.length, fit: this.list.fit });
    this.aim = null;
    this.aimByFind = false;
    this.list.scrollTo(top, this.rows.length);
  }

  // One part of the paint, in a timer. The rows in view are drawn again once they have
  // their colors; the next part waits for the next turn, so the screen keeps drawing between.
  paintMore(cx) {
    const job = this.paint;
    if (!job || job.done) return;
    const from = job.next, done = paintSome(job);
    const top = this.list.top;
    if (done || (from <= top + this.list.fit + 1 && job.next > top)) cx.notify();
    if (!done) this.painter.after(cx, 0, (cx) => this.paintMore(cx));
  }

  gutter() { return this.digits * CHAR + 22; }
  // Columns of text that fit beside the number column.
  columns() { return Math.max(20, Math.floor((this.width - this.gutter() - 16) / CHAR)); }
  maxLeft() { return Math.max(0, this.widest - this.columns() + 4); }

  slide(columns) {
    const next = Math.max(0, Math.min(this.left + columns, this.maxLeft()));
    if (next === this.left) return false;
    this.left = next;
    return true;
  }

  act(name) {
    const n = this.rows.length, page = Math.max(1, this.list.fit - 1);
    if (name === "up") return this.list.scrollBy(-1, n);
    if (name === "down") return this.list.scrollBy(1, n);
    if (name === "page-up") return this.list.scrollBy(-page, n);
    if (name === "page-down") return this.list.scrollBy(page, n);
    if (name === "top") return this.list.scrollTo(0, n);
    if (name === "end") return this.list.scrollTo(n, n);
    if (name === "left") return this.slide(-STEP);
    if (name === "right") return this.slide(STEP);
    return false;
  }

  renderRow(i, t, look) {
    const text = this.rows[i].text;
    // Only the columns in view are handed over: a 100,000-character line costs the same
    // as a short one, and sideways scrolling is a different slice.
    const to = this.left + look.columns + 8;
    const colors = this.paint?.colors[i];
    const parts = colors ? layers(text, colors, this.left, to) : null;
    const marked = i === this.mark;
    const line = parts ? stacked(parts, look.palette)
      : colors ? h_flex().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().children(painted(text, colors, this.left, to, look.palette))
      : div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_color(t.foreground).child(text.slice(this.left, to));
    const finds = look.find && this.found?.length
      ? rowFinds({ line: this.lines[i], start: this.starts[i], matches: this.found, at: this.at, from: this.left, to: Math.min(to, text.length), most: look.paints, stops: this.stops[i] })
      : [];
    return h_flex().h(LINE).w_full().flex_none().items_center().when(marked, (row) => row.bg(t.selected))
      .child(div().w(look.gutter).flex_none().pr(12).text_right().text_color(marked ? t.foreground : t.dim).child(String(i + 1)))
      .child(finds.length
        ? div().relative().flex_1().min_w(0).overflow_hidden().children(finds.map((part) => findLayer(text, this.left, part, look.find))).child(line)
        : line);
  }

  render(t, cx, find = null, changes = null) {
    // Nothing may start inside render but a timer: the next part of the paint is one.
    if (this.paint && !this.paint.done && !this.painter.busy()) this.painter.after(cx, 0, (cx) => this.paintMore(cx));
    // The list's size report redraws, and this draw scrolls to a line asked for before it.
    this.aimNow();
    const look = {
      gutter: this.gutter(), columns: this.columns(), palette: KINDS.map((kind) => t[SYNTAX[kind]]),
      find: find?.colors ?? null, paints: Math.max(1, Math.floor(FIND_PAINTS / Math.max(1, this.list.drawn(this.rows.length)))),
    };
    // Only the lines are in the terminal's font; notices stay in the interface's.
    return div().id(`${this.id}-body`).relative().size_full().min_h(0).min_w(0).overflow_hidden()
      .font_family(settings().font_family ?? "JetBrains Mono").text_size(SIZE)
      .on_size_change((size, cx) => {
        if (size.width === this.width) return;
        this.width = size.width;
        this.left = Math.min(this.left, this.maxLeft());
        cx.notify();
      })
      // Up and down is the list's own; this takes what a touchpad or shift-wheel sends
      // sideways, and only when the gesture is mostly sideways.
      .on_scroll_wheel((e, cx) => {
        if (Math.abs(e.delta.x) <= Math.abs(e.delta.y)) return;
        this.sideways -= e.delta.x;
        const steps = Math.trunc(this.sideways / CHAR);
        if (!steps) return;
        this.sideways -= steps * CHAR;
        if (this.slide(steps)) cx.notify();
      })
      .child(this.list.render(this.rows.length, (i) => this.renderRow(i, t, look), t))
      .children(changeMarksOf(t, changes))
      .when(Boolean(find), (el) => el.children(find.shares.map((share) => findMark(share, false, find.colors.tick)))
        .when(find.current !== null, (el) => el.child(findMark(find.current, true, find.colors.currentTick))));
  }
}
