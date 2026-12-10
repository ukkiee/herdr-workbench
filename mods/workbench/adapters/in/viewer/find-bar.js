// The find bar under the header of the code view and the sources. It only draws: the input
// state, the count and where its clicks go come from main.js (findBar).
//
// bar: {
//   input,        the query's input state, which holds the keyboard while the bar is open
//   label,        the count (find.js findLabel)
//   onPrevious, onNext, onClose: (cx) => void
// }
// tr: the viewer's translator for the buttons' tooltips (i18n.js)
import { div } from "gpui-kit";
import { h_flex, Input } from "gpui-base";

export function renderFindBar(t, { input, label, onPrevious, onNext, onClose }, tr) {
  return h_flex().h(36).flex_none().px(12).gap(6).items_center().border_b(1).border_color(t.border)
    .child(h_flex().flex_1().min_w(0).h(26).px(8).items_center().rounded(5)
      .border_1().border_color(t.accent ?? t.border).bg(t.background)
      .child(Input.new(input).flex_1().h_full().text_size(12.5).text_color(t.foreground)))
    .child(div().flex_none().min_w(56).text_right().text_size(11).text_color(t.dim).child(label))
    .child(renderKey(t, "side-viewer-find-previous", "↑", tr("find.previous"), onPrevious))
    .child(renderKey(t, "side-viewer-find-next", "↓", tr("find.next"), onNext))
    .child(renderKey(t, "side-viewer-find-close", "×", tr("find.close"), onClose));
}

// A button drawn as a letter, the size of the header's.
function renderKey(t, id, letter, tip, onClick) {
  return div().id(id).flex_none().size(24).rounded(4)
    .flex().items_center().justify_center().text_size(14).text_color(t.muted).cursor_pointer()
    .hover((s) => s.bg(t.hover)).tooltip(tip).on_click((_event, cx) => onClick(cx))
    .child(letter);
}
