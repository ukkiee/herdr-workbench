// What the PR popup's two lists share, the pull requests (view-pr-popup.js) and the Blockers view
// (pr-blockers.js): lines of several heights, of which only those in view are drawn, scrolled by px
// (logic/pr-rows.js linesView), the thumb beside them, and the mark of the line the keyboard is on.

import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { settings } from "herdr";
import { linesView, lineTop, lineShown, revealLine } from "../logic/pr-rows.js";
import { zoomOf } from "../logic/ui-size.js";

// A list's place and what moves it. A list extends it with look() → { lines, room, … } (what it shows) and
// near(lines, i) → the index that stands for a line gone from index i, or -1.
export class LineScroll {
  constructor() {
    this.at = null; // the key of the line the keyboard is on
    this.scroll = 0;
    this.thumb = null; // the thumb held: { y, scroll, per }, from where and list px a window px of it
  }

  index() { return this.at === null ? -1 : this.look().lines.findIndex((line) => line.key === this.at); }

  // Other lines came in place of `before`'s: one that is gone hands the keyboard to the line now
  // nearest its place. The keyboard's line stays in view if it was, where its place or the room
  // changed: else the list stands as the person scrolled it, and always under a held thumb.
  follow(before) {
    const was = before.lines.findIndex((line) => line.key === this.at);
    if (was < 0) return;
    const { lines, room } = this.look(), shown = lineShown(before.lines, was, this.scroll, before.room);
    if (this.index() < 0) this.at = lines[this.near(lines, was)]?.key ?? null;
    if (shown && !this.thumb && (room !== before.room || lineTop(lines, this.index()) !== lineTop(before.lines, was))) this.reveal();
  }

  reveal() {
    const { lines, room } = this.look(), i = this.index();
    if (i >= 0) this.scroll = revealLine(lines, i, linesView(lines, this.scroll, room).scroll, room);
  }

  scrollTo(scroll, cx) {
    const { lines, room } = this.look(), before = this.scroll;
    this.scroll = linesView(lines, scroll, room).scroll;
    if (this.scroll !== before) cx.notify();
  }

  // The thumb held at the pointer. per: list px a window px of its way. Where that changed under it,
  // as a read brought other lines, it is held anew from there; with no button down it was let go
  // outside the list, which isn't told.
  hold(e, per) { this.thumb = { y: e.position.y, scroll: this.scroll, per }; }
  drag(e, per, cx) {
    if (!this.thumb) return;
    if (e.pressed_button !== "left") this.thumb = null;
    else if (this.thumb.per !== per) this.hold(e, per);
    else this.scrollTo(this.thumb.scroll + (e.position.y - this.thumb.y) * per, cx);
  }
}

// The lines in view and the thumb. still: a menu is open over them, so the wheel moves nothing. does: the
// LineScroll. draw(line, i) → a line's element.
export function linesElement(id, t, { lines, view, room }, still, does, draw) {
  const thumb = view.limit > 0 ? Math.max(24, (room * room) / view.total) : 0, travel = Math.max(1, room - thumb);
  // The pointer is told of in window px, Herdr's zoom many to one of the popup's own.
  const per = view.limit / travel / zoomOf(settings());
  return div().id(id).relative().size_full().overflow_hidden()
    .on_scroll_wheel((e, cx) => { if (!still) does.scrollTo(does.scroll - e.delta.y, cx); })
    // The thumb is dragged from the whole list's box, as shared/windowed-list.js drags its own.
    .on_mouse_move((e, cx) => does.drag(e, per, cx))
    .on_mouse_up("left", () => { does.thumb = null; })
    .child(v_flex().absolute().top(view.top).left(0).w_full()
      .children(lines.slice(view.from, view.to).map((line, i) => draw(line, view.from + i))))
    .when(thumb > 0, (el) => el.child(div().id("pr-thumb").absolute().right(1).w(5).rounded(3).h(thumb).top((travel * view.scroll) / view.limit).bg(t.border).hover((s) => s.bg(t.muted))
      .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); does.hold(e, per); })));
}

// The line the keyboard is on: the background, and over the line's left end a bar, which tells it from
// the line under the pointer and moves none of its text.
export const lit = (el, t) => el.relative().bg(t.selected).child(div().id("pr-on").absolute().left(0).top(0).bottom(0).w(2).bg(t.accent));
