// The code view's body, and the markdown source's: the editor state main.js made after the read.
import { div } from "gpui-kit";
import { Editor, v_flex } from "gpui-base";

// The find bar's marks beside the editor (find.js markShares): one per slice of the text that
// holds a match, and the current match's over them. They sit on the editor's scrollbar, where
// its thumb is while that part of the text shows; they have no mouse handlers, so the
// scrollbar still takes the clicks and drags.
const MARK_WIDTH = 6;
const MARK_HEIGHT = 2;
const CURRENT_HEIGHT = 3;

// `marks`: { shares, current, tick, currentTick }, or null while the find bar has none here.
// `top`: an element over the editor (a large file's bar), or null. The body takes the rest of
// the column by flex_1, so it must be a direct child of a flex column: inside a plain div its
// height is the editor's own, a line or two.
export function renderCode(_t, content, marks = null, top = null) {
  const mark = (share, height, color) => div().absolute().right(0).w(MARK_WIDTH).h(height)
    .top(`${(share * 100).toFixed(3)}%`).bg(color);
  const body = div().flex_1().min_h(0).overflow_hidden().relative().child(Editor.new(content.editor).size_full())
    .when(Boolean(marks), (el) => el.children(marks.shares.map((share) => mark(share, MARK_HEIGHT, marks.tick)))
      .when(marks.current !== null, (el) => el.child(mark(marks.current, CURRENT_HEIGHT, marks.currentTick))));
  if (!top) return body;
  return v_flex().size_full().min_h(0).child(top).child(body);
}
