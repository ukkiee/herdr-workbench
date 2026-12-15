// Settings popup: which Status items the Status bar shows, a row per item of the Sections it
// draws, grouped by Section in two columns, under a header counting those shown (props.view
// "status-settings").
// The bar's settings button, or a right press on the bar, opens it right over the bar
// (view-status-bar.js openPopup); Esc or a press outside closes it, as Herdr closes a popup.
// status-settings-rows.js decides what each row shows.
//
// The rows are the items of the Sections the bar draws on this platform (status-read.js
// sectionsOn), so on a computer it reads nothing on the popup lists none and says so.
//
// A row pressed turns its item on or off at once on every copy of the bar (view-status-bar.js
// pickChoice) and asks the bar that opened the popup (props.owner, SAVE_EVENT) to save it
// app-wide (app-files.js settings.json): the popup may close before a save is done. That bar
// tells the other copies (CHOICES_EVENT), which read the file again. A save that fails reads
// the file again, so the bars go back to what it holds, and says why in a line under the header,
// also in the next popup opened when the save failed after this one closed; so does a file that
// isn't one JSON object, or whose statusItems isn't one (status-settings.js).
// props: { key, lang, overlay, owner }. The popup answers key with null when it closes.

import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, closeOverlay } from "herdr";
import { statusHere, latestKept, statusChoices, loadChoices, pickChoice, saveFailure, forgetFailure, CHOICES_EVENT, SAVE_EVENT } from "../panels/view-status-bar.js";
import { statusItems, keepReading, sectionsOn } from "../../../core/app/status-read.js";
import { settingsModel, SETTINGS_POPUP } from "../logic/status-settings-rows.js";
import { SETTINGS_ICON } from "../logic/status-face.js";
import { sentence } from "../../../core/i18n/i18n.js";
import { answerMenu, broadcast, checkbox } from "../shared/ui.js";

// The header's height, px.
const HEAD_H = 40;

export default class StatusSettings {
  init(p, cx) {
    this.key = p.key;
    this.overlay = p.overlay;
    this.owner = p.owner ?? null;
    this.port = statusHere();
    // The save failure this popup last drew (saveFailure's), forgotten when it closes.
    this.shown = null;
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
    });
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
    const chosen = statusChoices(), failed = saveFailure();
    this.shown = failed;
    const drawn = sectionsOn(this.port.snapshot());
    const model = settingsModel(statusItems(latestKept() ?? keepReading(null, null), this.port), chosen.choices, this.t, drawn);
    const notes = [
      drawn.length ? null : this.t("status.settings.nothing"),
      chosen.reason ? this.t(chosen.reason.key, chosen.reason.args ?? {}) : null,
      failed ? this.t("status.settings.saveFailed", { err: sentence(this.t, failed.msg, failed.err) }) : null,
    ].filter(Boolean);
    return statusSettingsElement(theme(), model, notes, (id, on, cx) => this.pick(id, on, cx))
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        closeOverlay(this.overlay);
        cx.stop_propagation();
      });
  }
}

// The popup for a model (status-settings-rows.js settingsModel): the header, a line per note
// (why the choices couldn't be read or saved), then the Sections in their columns.
// pick(id, on, cx): what a press on a row does.
export function statusSettingsElement(t, model, notes, pick) {
  return v_flex().id("status-settings-popup").w_full().h(SETTINGS_POPUP.height).min_h(0).overflow_hidden()
    .bg(t.popover).text_color(t.foreground).text_size(12.8)
    .child(h_flex().id("status-settings-head").h(HEAD_H).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
      .child(svg(SETTINGS_ICON).size(14).flex_none().text_color(t.muted))
      .child(div().flex_none().font_semibold().child(model.head.title))
      .child(div().flex_1())
      .child(div().id("status-settings-count").flex_none().text_color(t.muted).child(model.head.detail)))
    .children(notes.map((note, i) => div().id(`status-settings-note-${i}`).flex_none().px(14).py(6).border_b(1).border_color(t.border)
      .text_size(12).text_color(t.ansi3 ?? t.muted).child(note)))
    .child(h_flex().id("status-settings-columns").flex_1().min_h(0).p(10).gap(10).items_start().overflow_y_scroll()
      .children(model.columns.map((column, i) => v_flex().id(`status-settings-column-${i}`).flex_1().min_w(0).gap(10)
        .children(column.map((section) => sectionElement(t, section, pick))))));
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
