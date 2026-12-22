// Settings popup: which Status items the Status bar shows, a row per item of the Sections it
// draws, a column per Section, under a header counting those on; and under them the account
// folders (props.view "status-settings").
// The bar's settings button, or a right press on the bar, opens it right over the bar
// (view-status-bar.js openPopup); Esc or a press outside closes it, as Herdr closes a popup.
// status-settings-rows.js decides what each row shows.
//
// The rows are the items of the Sections the bar draws on this platform (status-read.js
// sectionsOn), so on a computer the System Section isn't read on the popup lists none of it.
//
// A row pressed turns its item on or off at once on every copy of the bar (view-status-bar.js
// pickChoice) and asks the bar that opened the popup (props.owner, SAVE_EVENT) to save it
// app-wide (app-files.js settings.json): the popup may close before a save is done. That bar
// tells the other copies (CHOICES_EVENT), which read the file again. A save that fails reads
// the file again, so the bars go back to what it holds, and says why in a line under the header,
// also in the next popup opened when the save failed after this one closed; so does a file that
// isn't one JSON object, or whose statusItems isn't one (status-settings.js).
//
// Under the Sections, the account folders the Active session looks in (agent-accounts.js
// listFolders, listed again as the popup opens and after each change): a folder unticked is
// removed and ticked again put back, a folder picked with the system's picker is added unless it
// holds no session records or is a folder of the list by its real path, and an added folder can
// be taken off the list. Saved and told like the items' choices, under their own key, by the
// same bar; that bar also opens the picker and checks the folder (FOLDER_EVENT), as the popup
// may close while the picker is open. This computer's only.
// A row's reason line comes from the bar's reads: the pr item's from what a bar's Git Section drew
// last (view-status-bar.js latestGitStates), as the popup draws.
// props: { key, lang, overlay, owner }. The popup answers key with null when it closes.

import { div, svg } from "gpui-kit";
import { v_flex, h_flex, Scrollbar, ScrollHandle } from "gpui-base";
import { theme, closeOverlay, home } from "herdr";
import { statusHere, latestKept, latestGitStates, statusChoices, statusFolders, loadChoices, pickChoice, pickFolders, saveFailure, folderNotice, forgetFailure, CHOICES_EVENT, SAVE_EVENT, FOLDER_EVENT } from "../panels/view-status-bar.js";
import { statusItems, keepReading, sectionsOn } from "../../../core/app/status-read.js";
import { withFolder, withoutFolder, forgotFolder } from "../../../core/app/status-settings.js";
import { listFolders } from "../../../core/app/agent-accounts.js";
import { settingsModel, foldersModel, settingsNote, folderNote, addedAt, SETTINGS_POPUP } from "../logic/status-settings-rows.js";
import { HEAD_H } from "../logic/system-rows.js";
import { SETTINGS_ICON } from "../logic/status-face.js";
import { answerMenu, broadcast, checkbox, iconButton, button, tip } from "../shared/ui.js";

// The popup's side padding, and the part of it a row takes, so its hover reaches past its box, px.
const PAD = 14, ROW_PAD = 6;
// An item's or a folder's row, a Section's name, the folders' own header, px.
const ROW_H = 26, TITLE_H = 16, FOLDERS_H = 44;
// Beside two other Sections, Git's column is the wide one: it holds the reason line, px.
const GIT_W = 238;
// What a folder is and how it is listed, a column each, px.
const KIND_W = 88, TAG_W = 62;
// A note or a reason line takes two lines at most: the Sections don't scroll, so what the lines
// over the folders take comes off the folders' list. The tooltip has the whole text.
const LINE = "16px", TWO_LINES = 32;
// The folder list's id, which its scrollbar shares.
const LIST_ID = "status-settings-folders";

export default class StatusSettings {
  init(p, cx) {
    this.key = p.key;
    this.overlay = p.overlay;
    this.owner = p.owner ?? null;
    this.port = statusHere();
    // The save failure and the folders' note this popup last drew (saveFailure's and
    // folderNotice's), forgotten when it closes.
    this.shown = null;
    this.home = home();
    // The account folders as listed last (listFolders' answer), null until then.
    this.folders = null;
    // The folders gone by (statusFolders') when a list was last read, undefined until then.
    this.listedBy = undefined;
    this.folderAsks = 0;
    this.scroll = ScrollHandle.new();
    this.handle = cx.focus_handle();
    this.handle.focus();
    // From a timer, not from init: the press that opened the popup may be the one that closed
    // another, and then a call made from init gets no answer (docs/herdr-mod-platform.md).
    cx.timer.after(0, (cx) => this.reread(cx));
  }

  reread(cx) {
    cx.spawn(async (cx) => {
      await loadChoices();
      cx.notify();
      this.readFolders(cx);
    });
  }

  readFolders(cx) {
    const ask = ++this.folderAsks;
    cx.spawn(async (cx) => {
      const by = statusFolders().folders;
      const list = await listFolders(this.port, this.home, by);
      if (ask !== this.folderAsks) return;
      // A folder just added comes after those found, so it may be below the list's edge.
      const at = this.listedBy === undefined ? -1 : addedAt(this.listedBy, by, list);
      if (list.ok || this.listedBy === undefined) this.listedBy = by;
      this.folders = list;
      if (at >= 0) this.scroll.scroll_to_item(at);
      cx.notify();
    });
  }

  // change(folders) → the folders after the change (status-settings.js withFolder and the rest):
  // taken at once by every copy of the bar, then saved by the bar that opened the popup.
  changeFolders(change, cx) {
    pickFolders(change);
    broadcast({ type: SAVE_EVENT, owner: this.owner });
    cx.notify();
  }

  // A folder's row (foldersModel's) ticked or unticked.
  flipFolder(item, cx) {
    const on = !item.on;
    if (this.folders?.ok) this.folders = { ok: true, rows: this.folders.rows.map((row) => (row === item.row ? { ...row, on } : row)) };
    this.changeFolders((folders) => (on ? withFolder(folders, item.row) : withoutFolder(folders, item.row)), cx);
  }

  forgetFolder(item, cx) {
    this.changeFolders((folders) => forgotFolder(folders, item.row.path), cx);
  }

  // The system's folder picker is on this computer only, as the folders are. The bar that opened
  // the popup opens it and adds the folder picked.
  addFolder(cx) {
    broadcast({ type: FOLDER_EVENT, owner: this.owner });
    cx.notify();
  }

  // Another copy of the popup saved a choice.
  event(e, cx) {
    if (e?.type === CHOICES_EVENT) this.reread(cx);
  }

  // The item `id` turned on or off.
  pick(id, on, cx) {
    pickChoice(id, on);
    broadcast({ type: SAVE_EVENT, owner: this.owner });
    cx.notify();
  }

  close() {
    answerMenu(this.bus, this.key, null);
    forgetFailure(this.shown);
  }

  render() {
    const chosen = statusChoices(), failed = saveFailure(), note = folderNotice();
    this.shown = { failure: failed, note };
    const drawn = sectionsOn(this.port.snapshot());
    const model = settingsModel(statusItems(latestKept() ?? keepReading(null, null), this.port, latestGitStates()), chosen.choices, this.t, drawn);
    const said = settingsNote(this.t, this.home, { nothing: !drawn.length, reason: chosen.reason, failed });
    const folders = {
      model: foldersModel(this.folders, this.home, this.t),
      note: folderNote(this.t, this.home, { reason: statusFolders().reason, note }),
      scroll: this.scroll,
      flip: (item, cx) => this.flipFolder(item, cx),
      forget: (item, cx) => this.forgetFolder(item, cx),
      add: (cx) => this.addFolder(cx),
    };
    return statusSettingsElement(theme(), model, said, (id, on, cx) => this.pick(id, on, cx), folders)
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        closeOverlay(this.overlay);
        cx.stop_propagation();
      });
  }
}

// The popup for a model (status-settings-rows.js settingsModel): the header, its note, the
// Sections side by side, then the account folders, whose list takes the rest of the height and
// scrolls alone, with a scrollbar over it: the overlay keeps the height it opened with, so a long
// list ends cut at the popup's bottom edge, and the bar shows there is more. The list is a plain
// overflow_y_scroll() with the bar laid over it, as ui.js scrollText's is. note: settingsNote's.
// pick(id, on, cx): what a press on a row does. folders: { model (foldersModel's), note
// (folderNote's), scroll (the list's ScrollHandle), flip(item, cx), forget(item, cx), add(cx) }.
export function statusSettingsElement(t, model, note, pick, folders) {
  const { sections } = model;
  return v_flex().id("status-settings-popup").w_full().h(SETTINGS_POPUP.height).min_h(0).overflow_hidden()
    .bg(t.popover).text_color(t.foreground).text_size(12.8)
    .child(h_flex().id("status-settings-head").h(HEAD_H).flex_none().px(PAD).gap(8).items_center().border_b(1).border_color(t.border)
      .child(svg(SETTINGS_ICON).size(14).flex_none().text_color(t.muted))
      .child(div().flex_none().font_semibold().child(model.head.title))
      .child(div().flex_1())
      .child(div().id("status-settings-count").flex_none().text_color(t.muted).child(model.head.detail)))
    .when(Boolean(note), (el) => el.child(div().id("status-settings-note").flex_none().px(PAD).py(6).border_b(1).border_color(t.border)
      .child(twoLines(note, "status-settings-said").text_size(12).text_color(t.ansi3 ?? t.muted))))
    .child(h_flex().id("status-settings-sections").flex_none().items_stretch().px(PAD - ROW_PAD).py(12)
      .children(sections.flatMap((section, i) => {
        const column = sectionElement(t, section, pick);
        const sized = section.id === "git" && sections.length > 2 ? column.w(GIT_W).flex_none() : column.flex_1();
        return i === 0 ? [sized] : [div().w(1).flex_none().mx(PAD - ROW_PAD).bg(t.border), sized];
      })))
    .child(foldersElement(t, folders));
}

// A note ({ text, tip }) in two lines at most, whole in its tooltip.
const twoLines = (note, id) => tip(div().max_h(TWO_LINES).overflow_hidden().line_height(LINE), note.tip, id).child(note.text);

function foldersElement(t, folders) {
  const { model, note } = folders;
  return v_flex().id("status-folders").flex_1().min_h(0).border_t(1).border_color(t.border)
    .child(h_flex().h(FOLDERS_H).flex_none().px(PAD).gap(8).items_center()
      .child(div().flex_none().font_semibold().child(model.title))
      .child(tip(div().flex_initial().min_w(0).truncate().text_size(11.5).text_color(t.muted), model.local, "status-folders-about").child(model.about))
      .child(div().flex_1())
      .child(button("status-folder-add", model.add, t, { onClick: (_e, cx) => folders.add(cx) })))
    .when(Boolean(note), (el) => el.child(div().id("status-folder-note").flex_none().px(PAD).pb(6)
      .child(twoLines(note, "status-folder-said").text_size(11.5).text_color(t.ansi3 ?? t.muted))))
    .child(model.empty
      ? div().id("status-folder-empty").flex_none().px(PAD).text_color(t.muted).child(model.empty)
      : div().relative().flex_1().min_h(0).w_full()
        .child(v_flex().id(LIST_ID).size_full().pl(PAD - ROW_PAD).pr(PAD).pb(8).overflow_y_scroll().track_scroll(folders.scroll)
          .children(model.rows.map((item) => folderElement(t, item, folders))))
        .child(Scrollbar.vertical(LIST_ID).absolute().inset_0()));
}

// A folder's row. Its path loses its start when it is too long: the last folder tells accounts apart.
function folderElement(t, item, folders) {
  const flip = (_e, cx) => folders.flip(item, cx);
  const small = () => div().flex_none().text_size(11.5).text_color(t.muted);
  return h_flex().id(`status-${item.id}`).h(ROW_H).flex_none().px(ROW_PAD).gap(8).items_center().rounded(4).cursor_pointer().hover((s) => s.bg(t.hover))
    .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); flip(e, cx); })
    .child(checkbox(`status-${item.id}-check`, item.on, t, { onClick: flip }))
    .child(h_flex().flex_1().min_w(0)
      .child(tip(div().flex_initial().min_w(0).overflow_hidden().whitespace_nowrap().text_ellipsis_start(), item.row.path, `status-${item.id}-path`).child(item.shown)))
    .child(small().id(`status-${item.id}-kind`).w(KIND_W).child(item.kind))
    .child(small().id(`status-${item.id}-tag`).w(TAG_W).child(item.tag))
    .child(div().w(18).flex_none()
      .when(Boolean(item.forget), (el) => el.child(iconButton(`status-${item.id}-forget`, "x", t, { title: item.forget, size: 18, onClick: (_e, cx) => folders.forget(item, cx) }))));
}

function sectionElement(t, section, pick) {
  return v_flex().id(`status-settings-section-${section.id}`).min_w(0)
    .child(h_flex().h(TITLE_H).flex_none().px(ROW_PAD).mb(6).items_center().font_semibold().child(section.title))
    .children(section.rows.map((row) => rowElement(t, row, pick)));
}

function rowElement(t, row, pick) {
  const flip = (_e, cx) => pick(row.id, !row.on, cx);
  return v_flex().id(`status-settings-row-${row.id}`).flex_none().px(ROW_PAD).rounded(4).cursor_pointer().hover((s) => s.bg(t.hover))
    .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); flip(e, cx); })
    .child(h_flex().h(ROW_H).flex_none().gap(8).items_center()
      .child(checkbox(`status-settings-check-${row.id}`, row.on, t, { onClick: flip }))
      .child(div().flex_1().min_w(0).truncate().child(row.title)))
    .when(Boolean(row.why), (el) => el.child(div().id(`status-settings-why-${row.id}`).flex_none().pl(22).pb(4)
      .child(twoLines({ text: row.why, tip: row.why }, `status-settings-reason-${row.id}`).text_size(11.5).text_color(t.muted))));
}
