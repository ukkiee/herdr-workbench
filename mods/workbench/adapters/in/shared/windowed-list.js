// The list that draws only the rows in view (WindowedList), apart from ui.js so the viewer's
// code rows (code-rows.js) can draw with it without reaching the git screens' parts. ui.js
// hands it on to the git screens with ROW, its default row height.
import { div } from "gpui-kit";
import { v_flex } from "gpui-base";

export const ROW = 24;

// A list that draws only the rows in view, with its own wheel handling and scroll
// thumb. Rows are ordinary elements, so a row can hold a checkbox, a chevron and its
// own click and right-click handlers (the virtual list can't).
// Keep one per list on the screen (not made in render):
//   this.list = new WindowedList("changes");
//   this.list.render(rows.length, (i) => rowFor(rows[i]), t)
// Every row must be `rowHeight` tall. Moving the selection: list.reveal(index, count).
// list.onWheel = (rows, cx) => …: called from the wheel handler for each whole row of
// wheel input, whether or not the list moved (rows > 0: down).
export class WindowedList {
  constructor(id, { rowHeight = ROW } = {}) {
    this.id = id;
    this.rowHeight = rowHeight;
    this.top = 0; // index of the first row drawn
    // Times scrollTo moved the list: wheel, thumb, reveal and scrollBy all go through it.
    // Setting top directly does not count. An owner compares it to tell a scroll since.
    this.moves = 0;
    this.fit = 1; // whole rows that fit
    this.height = 0;
    this.wheel = 0;
    this.drag = null;
  }

  limit(count) { return Math.max(0, count - this.fit); }

  scrollTo(top, count) {
    const next = Math.max(0, Math.min(Math.round(top), this.limit(count)));
    const moved = next !== this.top;
    this.top = next;
    if (moved) this.moves++;
    return moved;
  }

  scrollBy(rows, count) { return this.scrollTo(this.top + rows, count); }

  // Scrolls just enough to show a row (for arrow keys).
  reveal(index, count) {
    if (index < 0) return false;
    if (index < this.top) return this.scrollTo(index, count);
    if (index >= this.top + this.fit) return this.scrollTo(index - this.fit + 1, count);
    return false;
  }

  // Rows drawn from top, of `count` rows: the whole ones that fit and one more, which fills
  // the part-row gap at the bottom (the box clips it).
  drawn(count) { return Math.max(0, Math.min(count - this.top, this.fit + 1)); }

  // Rows from the first the list wants held: those drawn and `margin` below them. An owner
  // that reads its rows again to this many lands where nearEnd is still false.
  want(margin) { return this.top + this.fit + 1 + margin; }

  // True when fewer rows are held than want(margin): the last rows are near, time to read
  // the next batch.
  nearEnd(count, margin = 50) { return count < this.want(margin); }

  render(count, renderRow, t) {
    const h = this.rowHeight;
    this.top = Math.max(0, Math.min(this.top, this.limit(count)));
    const shown = this.drawn(count);
    const rows = [];
    for (let i = 0; i < shown; i++) rows.push(renderRow(this.top + i));
    const scrolls = count > this.fit && this.height > 0;
    const thumb = scrolls ? Math.max(24, (this.height * this.fit) / count) : 0;
    const travel = Math.max(1, this.height - thumb), limit = Math.max(1, this.limit(count));
    return div().id(this.id).relative().size_full().min_h(0).overflow_hidden()
      .on_size_change((size, cx) => {
        const fit = Math.max(1, Math.floor(size.height / h));
        if (fit === this.fit && size.height === this.height) return;
        this.fit = fit; this.height = size.height;
        cx.notify();
      })
      .on_scroll_wheel((e, cx) => {
        // Pixels from touchpads and wheels alike; rows move once a full row has built up.
        this.wheel -= e.delta.y;
        const steps = Math.trunc(this.wheel / h);
        if (!steps) return;
        this.wheel -= steps * h;
        if (this.scrollBy(steps, count)) cx.notify();
        // Told even when the list can't move (at its end): the owner may read on.
        this.onWheel?.(steps, cx);
      })
      // The thumb is dragged from the whole list's box: moves only arrive while hovered,
      // and a release outside the box never arrives. A move event doesn't say whether the
      // button is still down, so the drag ends at the release here or at the next press
      // anywhere (in the box but off the thumb, or outside it).
      .on_mouse_move((e, cx) => {
        if (!this.drag) return;
        if (this.scrollTo(this.drag.top + ((e.position.y - this.drag.y) * limit) / travel, count)) cx.notify();
      })
      .on_mouse_up("left", (_e, cx) => { if (this.drag) { this.drag = null; cx.notify(); } })
      .on_mouse_down("left", (_e, cx) => { if (this.drag) { this.drag = null; cx.notify(); } })
      .on_mouse_down_out((_e, cx) => { if (this.drag) { this.drag = null; cx.notify(); } })
      .child(v_flex().w_full().children(rows))
      .when(scrolls, (el) => el.child(
        div().id(`${this.id}-thumb`).absolute().right(1).w(6).rounded(3).h(thumb).top((travel * this.top) / limit)
          .bg(this.drag ? t.muted : t.border).hover((s) => s.bg(t.muted))
          .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.drag = { y: e.position.y, top: this.top }; cx.notify(); })));
  }
}
