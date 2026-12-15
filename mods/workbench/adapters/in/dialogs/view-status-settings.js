// Settings popup: which Status items the Status bar shows, a row per item of the Sections it
// draws, grouped by Section in two columns, under a header counting those shown (props.view
// "status-settings").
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
// Under the Agent Section, the account folders the Active session looks in (agent-accounts.js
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
import { v_flex, h_flex, Scrollbar } from "gpui-base";
import { theme, closeOverlay, home } from "herdr";
import { statusHere, latestKept, latestGitStates, statusChoices, statusFolders, loadChoices, pickChoice, pickFolders, saveFailure, folderNotice, forgetFailure, CHOICES_EVENT, SAVE_EVENT, FOLDER_EVENT } from "../panels/view-status-bar.js";
import { statusItems, keepReading, sectionsOn } from "../../../core/app/status-read.js";
import { withFolder, withoutFolder, forgotFolder } from "../../../core/app/status-settings.js";
import { listFolders } from "../../../core/app/agent-accounts.js";
import { settingsModel, foldersModel, SETTINGS_POPUP, FOLDERS_COLUMN } from "../logic/status-settings-rows.js";
import { SETTINGS_ICON } from "../logic/status-face.js";
import { sentence } from "../../../core/i18n/i18n.js";
import { answerMenu, broadcast, checkbox, iconButton, button } from "../shared/ui.js";

// The header's height, px.
const HEAD_H = 40;
// The scrolling area's id, which its scrollbar shares.
const COLUMNS_ID = "status-settings-columns";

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
    this.folderAsks = 0;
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
      const list = await listFolders(this.port, this.home, statusFolders().folders);
      if (ask !== this.folderAsks) return;
      this.folders = list;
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
    const notes = [
      drawn.length ? null : this.t("status.settings.nothing"),
      chosen.reason ? this.t(chosen.reason.key, chosen.reason.args ?? {}) : null,
      failed ? this.t("status.settings.saveFailed", { err: sentence(this.t, failed.msg, failed.err) }) : null,
    ].filter(Boolean);
    const why = statusFolders().reason;
    const folderSaid = !note ? null : note.failed ? this.t("status.settings.saveFailed", { err: sentence(this.t, note.failed.msg, note.failed.err) }) : this.t(note.key, note.args ?? {});
    const folders = {
      model: foldersModel(this.folders, this.home, this.t),
      notes: [why ? this.t(why.key, why.args ?? {}) : null, folderSaid].filter(Boolean),
      forgetTip: this.t("status.folders.forget"),
      flip: (item, cx) => this.flipFolder(item, cx),
      forget: (item, cx) => this.forgetFolder(item, cx),
      add: (cx) => this.addFolder(cx),
    };
    return statusSettingsElement(theme(), model, notes, (id, on, cx) => this.pick(id, on, cx), folders)
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        closeOverlay(this.overlay);
        cx.stop_propagation();
      });
  }
}

// The popup for a model (status-settings-rows.js settingsModel): the header, a line per note
// (why the choices couldn't be read or saved), then the Sections in their columns, the account
// folders under the Sections of FOLDERS_COLUMN. The columns scroll together when they are taller
// than the popup, with a scrollbar over them: the overlay keeps the height it opened with, so a
// long folder list ends cut at the popup's bottom edge, and the bar shows there is more. The area
// is a plain overflow_y_scroll() with the bar laid over it, as ui.js scrollText's is. pick(id, on, cx): what a press on a row does. folders: { model (foldersModel's),
// notes, forgetTip, flip(item, cx), forget(item, cx), add(cx) }, or left out for no folders block.
export function statusSettingsElement(t, model, notes, pick, folders) {
  return v_flex().id("status-settings-popup").w_full().h(SETTINGS_POPUP.height).min_h(0).overflow_hidden()
    .bg(t.popover).text_color(t.foreground).text_size(12.8)
    .child(h_flex().id("status-settings-head").h(HEAD_H).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
      .child(svg(SETTINGS_ICON).size(14).flex_none().text_color(t.muted))
      .child(div().flex_none().font_semibold().child(model.head.title))
      .child(div().flex_1())
      .child(div().id("status-settings-count").flex_none().text_color(t.muted).child(model.head.detail)))
    .children(notes.map((note, i) => div().id(`status-settings-note-${i}`).flex_none().px(14).py(6).border_b(1).border_color(t.border)
      .text_size(12).text_color(t.ansi3 ?? t.muted).child(note)))
    .child(div().relative().flex_1().min_h(0).w_full()
      .child(h_flex().id(COLUMNS_ID).size_full().p(10).gap(10).items_start().overflow_y_scroll()
        .children(model.columns.map((column, i) => v_flex().id(`status-settings-column-${i}`).flex_1().min_w(0).gap(10)
          .children(column.map((section) => sectionElement(t, section, pick)))
          .when(i === FOLDERS_COLUMN && Boolean(folders), (el) => el.child(foldersElement(t, folders))))))
      .child(Scrollbar.vertical(COLUMNS_ID).absolute().inset_0()));
}

function foldersElement(t, folders) {
  const { model } = folders;
  return v_flex().id("status-folders").flex_none().py(4).rounded(8).border_1().border_color(t.border)
    .child(div().flex_none().px(10).py(4).text_size(11.5).text_color(t.muted).child(model.title))
    .children(model.rows.map((item) => folderElement(t, item, folders)))
    .when(Boolean(model.empty), (el) => el.child(div().id("status-folder-empty").flex_none().px(10).py(3).text_color(t.muted).child(model.empty)))
    .children(folders.notes.map((note, i) => div().id(`status-folder-note-${i}`).flex_none().px(10).py(3)
      .text_size(11.5).text_color(t.ansi3 ?? t.muted).child(note)))
    .child(h_flex().flex_none().px(10).py(4)
      .child(button("status-folder-add", model.add, t, { onClick: (_e, cx) => folders.add(cx) })))
    .child(div().id("status-folder-local").flex_none().px(10).py(3).text_size(11.5).text_color(t.muted).child(model.local));
}

function folderElement(t, item, folders) {
  const flip = (_e, cx) => folders.flip(item, cx);
  return v_flex().id(`status-${item.id}`).flex_none().px(10).py(3).cursor_pointer().hover((s) => s.bg(t.hover))
    .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); flip(e, cx); })
    .child(h_flex().flex_none().gap(8).items_center()
      .child(checkbox(`status-${item.id}-check`, item.on, t, { onClick: flip }))
      .child(div().flex_1().min_w(0).truncate().child(item.shown))
      .when(item.forget, (el) => el.child(iconButton(`status-${item.id}-forget`, "x", t, { title: folders.forgetTip, size: 18, onClick: (_e, cx) => folders.forget(item, cx) }))))
    .child(div().id(`status-${item.id}-tag`).flex_none().pl(22).text_size(11.5).text_color(t.muted).truncate().child(item.tag));
}

function sectionElement(t, section, pick) {
  return v_flex().id(`status-settings-section-${section.id}`).flex_none().py(4).rounded(8).border_1().border_color(t.border)
    .child(div().flex_none().px(10).py(4).text_size(11.5).text_color(t.muted).child(section.title))
    .children(section.rows.map((row) => rowElement(t, row, pick)));
}

function rowElement(t, row, pick) {
  const flip = (_e, cx) => pick(row.id, !row.on, cx);
  return v_flex().id(`status-settings-row-${row.id}`).flex_none().px(10).py(3).cursor_pointer().hover((s) => s.bg(t.hover))
    .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); flip(e, cx); })
    .child(h_flex().flex_none().gap(8).items_center()
      .child(checkbox(`status-settings-check-${row.id}`, row.on, t, { onClick: flip }))
      .child(div().flex_1().min_w(0).truncate().child(row.title)))
    .when(Boolean(row.why), (el) => el.child(div().id(`status-settings-why-${row.id}`).flex_none().pl(22).text_size(11.5).text_color(t.muted).truncate().child(row.why)));
}
