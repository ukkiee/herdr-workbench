// System popup: what the Status bar's System Section reads of this Mac, a cell per System item
// in a grid of two a row, under a header naming the Mac (props.view "system-popup"). A press on
// a System item opens it right over the item (view-status-bar.js openPopup); Esc or a press
// outside closes it, as Herdr closes a popup. system-cells.js decides what each cell shows.
//
// The popup reads nothing itself: it draws the bar's reads. The read the bar kept comes in its
// props (props.kept), and each tick it takes the bar's newer read, if any (latestKept), so its
// values change as often as the bar reads (status-read.js FAST_MS while the window is in front).
// The tick draws again only when what the popup shows changed (a new read, a value turning stale,
// the age it shows), and never while the window is hidden.
// props: { key, lang, kept, overlay }. The popup answers key with null when it closes.

import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, settings, closeOverlay } from "herdr";
import { statusHere, latestKept, DIM } from "../panels/view-status-bar.js";
import { statusItems, keepReading } from "../../../core/app/status-read.js";
import { systemCells, memoryTotal, POPUP_CELLS, SYSTEM_POPUP } from "../logic/system-cells.js";
import { TONE_COLORS } from "../logic/status-face.js";
import { answerMenu } from "../shared/ui.js";

// How often the popup takes the bar's newer read and looks whether to draw again, ms.
const TICK_MS = 1000;
// The chart's height and one reading's bar width, the meter's height, px.
const CHART_H = 28, BAR_W = 4, METER_H = 6;

export default class SystemPopup {
  init(p, cx) {
    this.key = p.key;
    this.overlay = p.overlay;
    this.port = statusHere();
    this.kept = p.kept?.last ? p.kept : keepReading(null, null);
    this.take();
    this.handle = cx.focus_handle();
    this.handle.focus();
    // What the last render drew (the model as JSON): the tick draws again only when it differs.
    this.drawn = null;
    cx.timer.every(TICK_MS, (cx) => this.tick(cx));
  }

  // Every redraw repaints the whole window, so one is asked for only when the model changed.
  tick(cx) {
    if (!this.port.snapshot()?.visible) return;
    this.take();
    if (JSON.stringify(this.model()) !== this.drawn) cx.notify();
  }

  model() {
    const kept = this.kept ?? keepReading(null, null);
    return systemCells(statusItems(kept, this.port), kept.series, this.t, memoryTotal(kept));
  }

  // The bar's read, when it is as new as the one shown or newer.
  take() {
    const latest = latestKept();
    if (latest && (latest.asked ?? -Infinity) >= (this.kept.asked ?? -Infinity)) this.kept = latest;
  }

  close() {
    answerMenu(this.bus, this.key, null);
    this.kept = null;
  }

  render() {
    const model = this.model();
    this.drawn = JSON.stringify(model);
    return systemPopupElement(theme(), model, settings()?.font_family, this.t)
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        closeOverlay(this.overlay);
        cx.stop_propagation();
      });
  }
}

// The popup for a model (system-cells.js systemCells): the header, then the cells two a row, or
// a line saying nothing has been read. Its height is given in px: a popup overlay is as tall as
// what its mod draws, so size_full() there would end the card under its content.
export function systemPopupElement(t, model, font, words) {
  const rows = [];
  for (let i = 0; i < model.cells.length; i += 2) rows.push(model.cells.slice(i, i + 2));
  const body = rows.length
    ? v_flex().id("system-popup-cells").flex_1().min_h(0).p(10).gap(10)
      .children(rows.map((row, i) => h_flex().id(`system-popup-row-${i}`).flex_1().min_h(0).gap(10).children(row.map((cell) => cellElement(t, cell, font)))))
    : v_flex().id("system-popup-empty").flex_1().items_center().justify_center().text_color(t.muted).child(words("status.popup.empty"));
  return v_flex().id("system-popup").w_full().h(SYSTEM_POPUP.height).min_h(0).overflow_hidden().bg(t.popover).text_color(t.foreground).text_size(12.8)
    .child(h_flex().id("system-popup-head").h(36).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
      .child(div().flex_none().font_semibold().child(model.head.title))
      .when(Boolean(model.head.detail), (el) => el.child(div().flex_none().text_color(t.muted).child(model.head.detail))))
    .child(body);
}

function cellElement(t, cell, font) {
  const tone = t[TONE_COLORS[cell.tone]] ?? t.accent;
  return v_flex().id(`system-cell-${cell.id}`).flex_1().min_w(0).min_h(0).p(10).gap(6).rounded(8).border_1().border_color(t.border)
    .when(cell.dim, (el) => el.opacity(DIM))
    .child(div().flex_none().text_size(12).text_color(t.muted).truncate().child(cell.title))
    .child(h_flex().flex_none().gap(8).items_end().min_w(0)
      .child(div().id("system-big").flex_none().text_size(22).font_family(font ?? "JetBrains Mono").text_color(cell.tone ? tone : t.foreground).child(cell.big))
      .when(Boolean(cell.detail), (el) => el.child(div().id("system-detail").flex_none().text_size(12).text_color(t.muted).whitespace_nowrap().child(cell.detail)))
      .when(Boolean(cell.chart?.length), (el) => el.child(chart(cell.chart, tone))))
    .when(cell.lit !== null, (el) => el.child(meter(t, cell.lit, tone)))
    .when(Boolean(cell.note), (el) => el.child(div().id("system-note").flex_none().text_size(11.5).text_color(t.muted).truncate().child(cell.note)));
}

// One bar per reading, oldest at the left, as tall as its share of CHART_H (at least 1 px). It
// takes the room the value and its detail leave, from the right: with less room than its bars
// need, the oldest are cut at its left instead of the bars running over the cell's edge.
function chart(shares, color) {
  return h_flex().id("system-chart").flex_1().min_w(0).overflow_hidden().justify_end().h(CHART_H).gap(1).items_end()
    .children(shares.map((share) => div().flex_none().w(BAR_W).h(Math.max(1, Math.round(share * CHART_H))).rounded(1).bg(color)));
}

// POPUP_CELLS cells across the cell, the first `lit` of them in the tone's color.
function meter(t, lit, color) {
  const cells = [];
  for (let i = 0; i < POPUP_CELLS; i++) cells.push(div().flex_1().h(METER_H).rounded(1).bg(i < lit ? color : t.border));
  return h_flex().id("system-meter").flex_none().w_full().gap(2).children(cells);
}
