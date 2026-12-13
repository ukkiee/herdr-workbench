// The editor pane's file tabs (editor-pane.js): one row that scrolls sideways, never wraps,
// and brings the active tab into sight whenever another tab becomes active or the tabs change.
// It only draws: the pane hands over its tabs and where presses go.
//
// tabs: {
//   tabs,    [{ id, file, pinned, unsaved }] in screen order (editor-tabs.js); pinned: false is
//            the preview tab, its title a step dimmer and in italics (tab-labels.js
//            tabTitleColor); unsaved draws a dot before ×
//   active,  the id of the tab shown
//   onPress(id, clickCount, cx), onClose(id, cx), onMenu(id, event, cx): a right press, whose
//   event carries the window position the tab menu opens at
// }
//
// A tab is its title (the file's name, and for a name two tabs share the folder that tells them
// apart, tab-labels.js) and ×. The title and × are siblings, so a press on × never reaches the
// title. A middle press anywhere on the tab closes it too, and a right press opens its menu.
import { div } from "gpui-kit";
import { h_flex, ScrollHandle } from "gpui-base";
import { tabLabels, tabTitleColor } from "../logic/tab-labels.js";

// The strip's state across draws: its scroll, the titles of the files it last drew, and which
// active tab it last brought into sight. Made in the pane's init(), where a ScrollHandle has to
// be made.
export function newStrip() {
  return { scroll: ScrollHandle.new(), files: null, labels: [], revealed: null };
}

// The titles are worked out again only when the files change, not on every draw.
function labelsFor(strip, files) {
  const key = files.join("\n");
  if (strip.files !== key) {
    strip.files = key;
    strip.labels = tabLabels(files);
  }
  return strip.labels;
}

// scroll_to_item is a request taken once after layout that leaves a tab already in sight where
// it is, so it is asked only when the active tab, its place or the number of tabs changed: asked
// on every draw it would pull the row back each time it is scrolled by hand.
function reveal(strip, tabs, active) {
  const at = tabs.findIndex((tab) => tab.id === active);
  const key = `${active}:${at}:${tabs.length}`;
  if (at < 0 || strip.revealed === key) return;
  strip.revealed = key;
  strip.scroll.scroll_to_item(at);
}

export function renderTabStrip(t, strip, tabs, tr) {
  const labels = labelsFor(strip, tabs.tabs.map((tab) => tab.file));
  reveal(strip, tabs.tabs, tabs.active);
  return h_flex().id("editor-tabs").w_full().h(32).flex_none().overflow_x_scroll().track_scroll(strip.scroll)
    .border_b_1().border_color(t.border).text_size(12)
    .children(tabs.tabs.map((tab, i) => renderTab(t, tab, labels[i], tab.id === tabs.active, tabs, tr)));
}

function renderTab(t, tab, label, shown, { onPress, onClose, onMenu }, tr) {
  return h_flex().id(`editor-tab-${tab.id}`).flex_none().h_full().items_center().pr_1().border_r_1().border_color(t.border)
    .when(shown, (el) => el.bg(t.hover))
    .on_mouse_down("middle", (_event, cx) => onClose(tab.id, cx))
    .on_mouse_down("right", (event, cx) => onMenu(tab.id, event, cx))
    .child(h_flex().id(`editor-tab-title-${tab.id}`).flex_none().h_full().pl_3().pr_1().gap_1().items_center().cursor_pointer()
      .tooltip(tab.file)
      .on_click((event, cx) => onPress(tab.id, event.click_count, cx))
      .child(div().flex_none().max_w(200).truncate().text_color(tabTitleColor(t, { shown, pinned: tab.pinned }))
        .when(!tab.pinned, (el) => el.italic())
        .child(label.name))
      .when(label.hint !== null, (el) => el.child(div().flex_none().max_w(160).truncate().text_size(11).text_color(t.dim).child(label.hint))))
    .when(tab.unsaved, (el) => el.child(div().flex_none().text_size(10).text_color(t.accent ?? t.foreground).child("●")))
    .child(div().id(`editor-tab-close-${tab.id}`).flex_none().size(18).rounded(4).flex().items_center().justify_center()
      .text_size(14).text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.border))
      .tooltip(tr("header.close")).on_click((_event, cx) => onClose(tab.id, cx))
      .child("×"));
}
