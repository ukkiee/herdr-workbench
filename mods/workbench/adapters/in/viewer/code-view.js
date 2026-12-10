// The code view's body, and the markdown source's: the editor state main.js made after the read.
import { div } from "gpui-kit";
import { Editor } from "gpui-base";

// The find bar's marks beside the editor (find.js markShares): one per slice of the text that
// holds a match, and the current match's over them. They sit on the editor's scrollbar, where
// its thumb is while that part of the text shows; they have no mouse handlers, so the
// scrollbar still takes the clicks and drags.
const MARK_WIDTH = 6;
const MARK_HEIGHT = 2;
const CURRENT_HEIGHT = 3;

// `marks`: { shares, current, tick, currentTick }, or null while the find bar has none here.
export function renderCode(_t, content, marks = null) {
  const body = div().flex_1().min_h(0).overflow_hidden().relative().child(Editor.new(content.editor).size_full());
  if (!marks) return body;
  const mark = (share, height, color) => div().absolute().right(0).w(MARK_WIDTH).h(height)
    .top(`${(share * 100).toFixed(3)}%`).bg(color);
  return body
    .children(marks.shares.map((share) => mark(share, MARK_HEIGHT, marks.tick)))
    .when(marks.current !== null, (el) => el.child(mark(marks.current, CURRENT_HEIGHT, marks.currentTick)));
}
