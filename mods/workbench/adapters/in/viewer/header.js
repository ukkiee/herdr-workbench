// The side viewer's header. It only draws: what to show comes from main.js as `header`, and
// every click goes back through one of its callbacks.
//
// header: {
//   file,         the shown file, or null
//   home,         the home folder of the file's machine, which the folder shows as `~`; null
//                 shortens nothing
//   canGoBack,    whether there is a file to go back to
//   state,        this.content.state of the viewer
//   raw,          whether the markdown or svg view shows the source
//   status,       what the shown file's edits read, or null without edits (edit-state.js statusOf):
//                 { kind: "edited" | "failed" | "conflict", message, tip, buttons }
//   remote,       whether the file is on another machine: no default app and no Finder then
//   platform,     the window's platform (window().platform), or null: the default app and Finder
//                 are there only where it has a way to do them (system-open.js), and the save
//                 button's tooltip names its save key (file-edit.js saveKey)
//   features,     what the viewer's kind can do (viewer-popup.js featuresOf): its beside and
//                 close draw keep beside and ×
//   conversation, a viewer popup's conversation, or null: keep beside splits it
//   diff,         whether a popup's file has a diff for the Diff button (machine.js headerActions)
//   tr,           the viewer's translator for the buttons' words (i18n.js)
//   onBack, onToggleRaw, onSave, onDiscard, onOverwrite, onDiff, onBeside, onNewTab, onDefaultApp,
//   onFinder, onClose: (cx) => void
// }
//
// Left to right: back, file name, folder, the status, then its buttons, the "rendering | source"
// switch and the actions (Diff, keep beside, new tab, default app, Finder, ×).
//
// Narrowing takes room in this order: the name and the folder, then the status, then whole
// buttons from the right end; the save button goes last. The texts sit in a flex_1 group, whose
// zero basis gives it nothing to shrink, so the buttons give room only once the texts have none.
// The buttons are one wrapping row clipped to one line: a button that no longer fits wraps under
// the header out of sight, so none is cut in half or drawn over another.
import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { labelOf } from "../../../core/domain/document.js";
import { switchable, opensInTab } from "../../../core/domain/views.js";
import { headerActions } from "../../../core/app/machine.js";
import { ASSETS, TITLE } from "../../../core/ports/mod-name.js";
import { saveKey } from "../logic/file-edit.js";

export function renderHeader(t, header) {
  const { file, canGoBack, state, status } = header;
  const label = file ? labelOf(file, header.home) : { name: TITLE, folder: "" };
  const edited = Boolean(file && status);
  const actions = file ? headerActions({ remote: header.remote === true, newTab: opensInTab(state), beside: header.features?.beside === true, close: header.features?.close === true, conversation: header.conversation ?? null, platform: header.platform ?? null, diff: header.diff === true }) : [];
  // Each button with the room before it: 6px after the status and between its buttons, 8px
  // before the switch and the actions, 2px between actions.
  const buttons = [
    ...(edited ? renderStatus(t, header).map((button) => [6, button]) : []),
    // The switch belongs to a drawn markdown document or svg, not to a notice about one.
    ...(switchable(state) ? [[8, renderSwitch(t, header)]] : []),
    ...renderActions(t, header, actions).map((button, i) => [i === 0 ? 8 : 2, button]),
  ];
  return h_flex().h(40).flex_none().px(12).items_center().border_b(1).border_color(t.border)
    .when(canGoBack, (el) => el.child(renderBack(t, header).mr(8)))
    .child(h_flex().flex_1().min_w(0).gap(8).items_center()
      .child(div().min_w(0).truncate().text_size(13).font_semibold().child(label.name))
      .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(label.folder))
      .when(edited, (el) => el.child(renderStatusText(t, status))))
    .when(buttons.length > 0, (el) => el.child(renderButtonRow(buttons)));
}

// The first button's room is the row's own margin, so the row starts that far from the texts.
// The empty first item makes even the first button wrap away whole: a wrapped line never starts
// empty, so without it the first button would stay on the line and be cut.
function renderButtonRow(buttons) {
  return h_flex().flex_wrap().justify_end().min_w(0).h(24).overflow_hidden().ml(buttons[0][0])
    .child(div().w(0).h(24))
    .children(buttons.map(([room, button], i) => (i === 0 ? button : button.ml(room))));
}

// Back, drawn only while there is a file to go back to.
function renderBack(t, { onBack }) {
  return div().id("side-viewer-back").flex_none().w(24).h(24).rounded(4)
    .flex().items_center().justify_center().text_size(14).text_color(t.muted).cursor_pointer()
    .hover((s) => s.bg(t.hover))
    .on_click((_event, cx) => onBack(cx))
    .child("←");
}

// The status, drawn only while the shown file has unsaved edits. A failure or conflict reads in
// the theme's attention color; hovering the message shows `tip`, the words a narrow header cuts.
// A tiny shrink keeps the message whole while the name and the folder still have room.
function renderStatusText(t, status) {
  const color = status.kind === "edited" ? (t.accent ?? t.foreground) : (t.blocked ?? t.ansi1 ?? t.foreground);
  return div().id("side-viewer-status").min_w(0).flex_shrink(0.01).truncate().text_size(11).text_color(color)
    .tooltip(status.tip).child(status.message);
}

// The status's buttons: save, or for a conflict "read again" and "overwrite".
function renderStatus(t, { status, tr, platform, onSave, onDiscard, onOverwrite }) {
  return status.buttons.map((button) => STATUS_BUTTONS[button](t, { tr, platform, onSave, onDiscard, onOverwrite }));
}

const STATUS_BUTTONS = {
  save: (t, { tr, platform, onSave }) => renderTextButton(t, "side-viewer-save", tr("header.save"), tr("header.saveTip", { key: saveKey(platform ?? null).label }), onSave),
  discard: (t, { tr, onDiscard }) => renderTextButton(t, "side-viewer-discard", tr("header.discard"), tr("header.discardTip"), onDiscard),
  overwrite: (t, { tr, onOverwrite }) => renderTextButton(t, "side-viewer-overwrite", tr("header.overwrite"), tr("header.overwriteTip"), onOverwrite),
};

function renderTextButton(t, id, label, tip, onClick) {
  return h_flex().id(id).flex_none().h(24).px(8).items_center().rounded(4)
    .border(1).border_color(t.border).text_size(12).cursor_pointer()
    .hover((s) => s.bg(t.hover)).tooltip(tip)
    .on_click((_event, cx) => onClick(cx))
    .child(label);
}

// "Rendered | Source": two cells, the one shown filled. Only the other cell switches.
function renderSwitch(t, { raw, tr, onToggleRaw }) {
  return h_flex().id("side-viewer-switch").flex_none().h(24).p(2).gap(2).items_center().rounded(5)
    .border(1).border_color(t.border)
    .child(renderCell(t, "side-viewer-rendered", tr("header.rendered"), !raw, onToggleRaw))
    .child(renderCell(t, "side-viewer-source", tr("header.source"), raw, onToggleRaw));
}

function renderCell(t, id, label, selected, onToggleRaw) {
  const cell = h_flex().id(id).flex_none().h_full().px(8).items_center().rounded(3).text_size(12);
  if (selected) return cell.bg(t.hover).text_color(t.foreground).child(label);
  return cell.text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.hover))
    .on_click((_event, cx) => onToggleRaw(cx))
    .child(label);
}

// A popup's "Diff", "Keep beside", "Open in a new tab", "Open in the default app", "Show in
// Finder" and a popup's ×, those of `actions` (machine.js headerActions) that apply.
function renderActions(t, { tr, onDiff, onBeside, onNewTab, onDefaultApp, onFinder, onClose }, actions) {
  return actions.map((action) => ACTIONS[action](t, { tr, onDiff, onBeside, onNewTab, onDefaultApp, onFinder, onClose }));
}

const ACTIONS = {
  diff: (t, { tr, onDiff }) => renderButton(t, "side-viewer-diff", "ui/icons/expui/vcs/diff", tr("editor.popup.diff"), (event, cx) => onDiff(event, cx)),
  beside: (t, { tr, onBeside }) => renderButton(t, "side-viewer-beside", "beside", tr("header.beside"), (_event, cx) => onBeside(cx)),
  newTab: (t, { tr, onNewTab }) => renderButton(t, "side-viewer-new-tab", "new-tab", tr("header.newTab"), (_event, cx) => onNewTab(cx)),
  defaultApp: (t, { tr, onDefaultApp }) => renderButton(t, "side-viewer-default-app", "default-app", tr("header.defaultApp"), (_event, cx) => onDefaultApp(cx)),
  finder: (t, { tr, onFinder }) => renderButton(t, "side-viewer-finder", "finder", tr("header.finder"), (_event, cx) => onFinder(cx)),
  close: (t, { tr, onClose }) => renderClose(t, { tr, onClose }),
};

// ×, drawn as a letter like back's arrow, in a button the size of the others.
function renderClose(t, { tr, onClose }) {
  return div().id("side-viewer-close").flex_none().size(24).rounded(4)
    .flex().items_center().justify_center().text_size(16).text_color(t.muted).cursor_pointer()
    .hover((s) => s.bg(t.hover)).tooltip(tr("header.close")).on_click((_event, cx) => onClose(cx))
    .child("×");
}

function renderButton(t, id, icon, label, onClick) {
  return h_flex().id(id).flex_none().size(24).items_center().justify_center().rounded(4)
    .text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.hover)).tooltip(label).on_click(onClick)
    .child(svg(`${ASSETS}icons/${icon}.svg`).size(14));
}
