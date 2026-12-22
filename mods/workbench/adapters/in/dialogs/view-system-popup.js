// System popup: what the Status bar's System Section reads of this Mac, a row per System item
// under a header naming the Mac (props.view "system-popup"). A press on a System item opens it
// right over the item (view-status-bar.js openPopup); Esc or a press outside closes it, as Herdr
// closes a popup. system-rows.js decides what each row shows.
//
// The popup reads nothing itself: it draws the bar's reads. The read the bar kept comes in its
// props (props.kept), and each tick it takes the bar's newer read, if any (latestKept), so its
// values change as often as the bar reads (status-read.js FAST_MS while the window is in front).
// The tick draws again only when what the popup shows changed (a new read, a value turning stale,
// an age it shows), and never while the window is hidden.
//
// The bar under the pointer is read out in the header, not in a tooltip: Herdr shows a tooltip only
// once the pointer rests, and takes it down when its text changes, as each new read would.
// props: { key, lang, kept, height, overlay }, height being the popup's as it was opened, px. The popup answers key with null when it closes.

import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, settings, closeOverlay } from "herdr";
import { statusHere, latestKept, DIM } from "../panels/view-status-bar.js";
import { statusItems, keepReading } from "../../../core/app/status-read.js";
import { systemRows, memoryTotal, HEAD_H } from "../logic/system-rows.js";
import { TONE_COLORS } from "../logic/status-face.js";
import { answerMenu, tip } from "../shared/ui.js";

// How often the popup takes the bar's newer read and looks whether to draw again, ms.
const TICK_MS = 1000;
// The popup's side padding, a row's value column and the room between that and the row's right side, px.
const PAD = 14, VALUE_W = 162, SIDE_GAP = 24;
// A row's lines, px: a title or a label, the large value, the room between them, a bar. A text's own
// line is taller than these, so it sits centered in its row, as truncate() would cut it at a box's end.
const LINE_H = 16, BIG_H = 21, VALUE_GAP = 5, BAR_H = 6;
// The chart, px: SERIES bars with their gaps are as wide as the row's right side
// (system-popup-scene.test.mjs). It gives up height to a note under it, NOTE_GAP between them.
const CHART_H = 52, CHART_BAR_W = 15, CHART_GAP = 2, NOTE_H = 14, NOTE_GAP = 6;
const NOTED_CHART_H = CHART_H - NOTE_H - NOTE_GAP;
// A chart's bar before the last is drawn this faint.
const PAST_BAR = 0.45;

export default class SystemPopup {
  init(p, cx) {
    this.key = p.key;
    this.overlay = p.overlay;
    this.height = p.height;
    this.port = statusHere();
    this.kept = p.kept?.last ? p.kept : keepReading(null, null);
    this.take();
    this.handle = cx.focus_handle();
    this.handle.focus();
    // The chart's bar under the pointer: { id, back } (system-rows.js systemRows), or null.
    this.pointed = null;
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
    return systemRows(statusItems(kept, this.port), kept.series, this.t, memoryTotal(kept), this.pointed && { ...this.pointed, now: this.port.now() });
  }

  // The pointer came onto a bar (over, at { id, back }) or left a row's bars (at { id }). That leave
  // may come after another row's bar was entered, and then changes nothing.
  point(at, over, cx) {
    const was = this.pointed;
    this.pointed = over ? at : was?.id === at.id ? null : was;
    if (this.pointed?.id !== was?.id || this.pointed?.back !== was?.back) cx.notify();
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
    return systemPopupElement(theme(), model, settings()?.font_family, this.t, this.height, (at, over, cx) => this.point(at, over, cx))
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        closeOverlay(this.overlay);
        cx.stop_propagation();
      });
  }
}

// The popup for a model (system-rows.js systemRows): the header, then the rows, or a line saying
// nothing has been read. height: the popup's, px (systemPopupSize): a popup overlay is as tall as
// what its mod draws, so size_full() there would end the card under its content. The rows scroll
// when an item turned on elsewhere since it opened leaves them taller than that. point(at, over,
// cx): the pointer on the charts' bars (SystemPopup point).
export function systemPopupElement(t, model, font, words, height, point = () => {}) {
  const body = model.rows.length
    ? v_flex().id("system-popup-rows").flex_1().min_h(0).overflow_y_scroll().px(PAD).children(model.rows.map((row, i) => rowElement(t, row, i, font ?? "JetBrains Mono", point)))
    : v_flex().id("system-popup-empty").flex_1().items_center().justify_center().text_color(t.muted).child(words("status.popup.empty"));
  return v_flex().id("system-popup").w_full().h(height).min_h(0).overflow_hidden().bg(t.popover).text_color(t.foreground).text_size(12.8)
    .child(h_flex().id("system-popup-head").h(HEAD_H).flex_none().px(PAD).gap(8).items_center().border_b(1).border_color(t.border)
      .child(div().flex_none().font_semibold().child(model.head.title))
      .when(Boolean(model.head.detail), (el) => el.child(div().flex_none().text_color(t.muted).child(model.head.detail)))
      .child(div().flex_1())
      .when(Boolean(model.head.read), (el) => el.child(div().id("system-popup-read").flex_none().child(model.head.read))))
    .child(body);
}

// A row: on the left the item's title, its value and the value's bar; on the right its chart, or a
// line with its own bar, and under it why the row is dim. That reason stays at full strength.
function rowElement(t, row, i, font, point) {
  const tone = toneOf(t, row.tone);
  const faint = (el) => el.when(row.dim, (one) => one.opacity(DIM));
  return h_flex().id(`system-row-${row.id}`).h(row.height).flex_none().min_w(0).gap(SIDE_GAP).items_center().when(i > 0, (el) => el.border_t(1).border_color(t.border))
    .child(faint(v_flex().id("system-reading").w(VALUE_W).flex_none().gap(VALUE_GAP))
      .child(h_flex().h(LINE_H).flex_none().items_center().min_w(0).font_semibold().child(div().flex_initial().min_w(0).truncate().child(row.title)))
      .child(h_flex().h(BIG_H).flex_none().gap(6).items_center().min_w(0)
        .child(div().id("system-big").flex_none().text_size(17).font_semibold().font_family(font).text_color(row.tone ? tone : t.foreground).child(row.big))
        .when(Boolean(row.rest), (el) => el.child(div().id("system-rest").flex_none().font_family(font).text_color(t.muted).child(row.rest))))
      .when(row.share !== null, (el) => el.child(bar(t, row.share, tone))))
    .child(v_flex().flex_1().min_w(0).gap(NOTE_GAP)
      .when(Boolean(row.chart?.length), (el) => el.child(faint(chart(t, row, tone, row.note ? NOTED_CHART_H : CHART_H, point))))
      .when(Boolean(row.line), (el) => el.child(faint(lineElement(t, row.line, font))))
      .when(Boolean(row.note), (el) => el.child(tip(h_flex().h(NOTE_H).items_center().min_w(0).text_size(11.5).text_color(row.failed ? toneOf(t, "warn") : t.muted), row.note, `system-note-${row.id}`)
        .child(div().flex_initial().min_w(0).truncate().child(row.note)))));
}

// A line beside the value: its label at the left, its value and the words after it at the right,
// and the bar of its share under them. An amount out of a total is in the bar's font, words aren't.
function lineElement(t, line, font) {
  return v_flex().id("system-line").gap(NOTE_GAP)
    .child(h_flex().h(LINE_H).gap(6).items_center().min_w(0)
      .child(div().flex_1().min_w(0).truncate().child(line.label))
      .child(div().flex_none().when(Boolean(line.rest), (el) => el.font_family(font)).child(line.value))
      .when(Boolean(line.rest), (el) => el.child(div().flex_none().font_family(font).text_color(t.muted).child(line.rest))))
    .child(bar(t, line.share, toneOf(t, line.tone)));
}

// One bar per reading, oldest at the left, as tall as its share of height (at least 1 px): the
// last, which is the value shown, in the tone's color, and the ones before it faint but the one the
// pointer is on. Each stands in a column as tall as the chart, so a low bar is as easy to point at.
// Fewer than SERIES readings gather at the right.
function chart(t, row, color, height, point) {
  return h_flex().id("system-chart").min_w(0).overflow_hidden().justify_end().h(height)
    .child(h_flex().id(`system-cols-${row.id}`).flex_none().h(height).gap(CHART_GAP)
      .on_hover((over, cx) => { if (!over) point({ id: row.id }, false, cx); })
      // Only a column's enter: its leave into the gap keeps it lit, so a slow drag doesn't flicker.
      .children(row.chart.map(({ share, back, on }) => v_flex().id(`system-col-${row.id}-${back}`).flex_none().w(CHART_BAR_W).h(height).justify_end().rounded(1)
        .when(on, (el) => el.bg(t.hover))
        .on_hover((over, cx) => { if (over) point({ id: row.id, back }, true, cx); })
        .child(div().h(Math.max(1, Math.round(share * height))).w_full().rounded(1).bg(back === 0 ? color : t.accent).when(back > 0 && !on, (el) => el.opacity(PAST_BAR))))));
}

// A bar filled as far as the share, in the color.
function bar(t, share, color) {
  return div().id("system-bar").h(BAR_H).w_full().flex_none().rounded(3).overflow_hidden().bg(t.border)
    .when(share > 0, (el) => el.child(div().h(BAR_H).w(Math.round(share * 1000) / 10 + "%").rounded(3).bg(color)));
}

const toneOf = (t, tone) => t[TONE_COLORS[tone]] ?? t.accent;
