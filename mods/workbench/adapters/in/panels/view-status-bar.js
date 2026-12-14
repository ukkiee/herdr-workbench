// Status bar: one row of Status items along the window, Agent and Git at its left and the
// System Section at its right (props.view "status-bar"). status-read.js decides what each
// item shows and when to read again; status-face.js how it reads on screen; this file only
// draws and keeps the copy's one timer.
//
// The copy reads only while the window shows (window().visible): a timer every FAST_MS asks
// dueRead, which also stretches the reads to SLOW_MS while the window is behind others. One
// read at a time; a read that never answers is given up after STUCK_MS, and its late answer
// is dropped.

import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, theme, window, settings } from "herdr";
import { statusPort } from "../../../core/ports/status-port.js";
import { statusItems, keepReading, readStatus, dueRead, FAST_MS } from "../../../core/app/status-read.js";
import { faceOf, CELLS } from "../logic/status-face.js";
import { tip } from "../shared/ui.js";

// The bar's height, its icons' and its text's size, and a meter cell's size and gap.
export const BAR_HEIGHT = 26;
const ICON = 12, TEXT = 12, CELL_W = 3, CELL_H = 8, CELL_GAP = 2;
// A Section's icons in one light color of the theme.
const SECTION_COLORS = { agent: "ansi5", git: "ansi2", system: "ansi4" };
const TONE_COLORS = { warn: "ansi3", bad: "ansi1" };
const DIM = 0.5;

// The person's choices of which items show: none are saved yet, so every item keeps its
// default (status-items.js).
const choices = () => null;

export default class StatusBar {
  init(_props, cx) {
    this.port = statusPort({ snapshot: window, exec, readFile: null, now: Date.now, settings: choices });
    this.kept = keepReading(null, null);
    this.busySince = null;
    this.asks = 0;
    this.tick(cx);
    cx.timer.every(FAST_MS, (cx) => this.tick(cx));
  }

  // Reads when due; else draws again, so a value read too long ago turns stale on screen.
  tick(cx) {
    if (!dueRead(this.kept, this.port, this.busySince)) {
      if (this.port.snapshot()?.visible) cx.notify();
      return;
    }
    const ask = ++this.asks;
    this.busySince = this.port.now();
    cx.spawn(async (cx) => {
      const kept = await readStatus(this.port, this.kept);
      if (ask !== this.asks) return;
      this.kept = kept;
      this.busySince = null;
      cx.notify();
    });
  }

  render() {
    const t = theme();
    const faces = statusItems(this.kept, this.port).map((item) => ({ section: item.section, face: faceOf(item, this.t) }))
      .filter((one) => one.face);
    return statusBarElement(t, faces, settings()?.font_family);
  }
}

// The bar for the faces to draw ({ section, face }, in the table's order). A zone with no
// face takes no room: the System Section keeps the right end.
export function statusBarElement(t, faces, font) {
  const left = faces.filter((one) => one.section !== "system");
  const right = faces.filter((one) => one.section === "system");
  return h_flex().id("status-bar").w_full().h(BAR_HEIGHT).min_w(0).px(8).gap(12).items_center().overflow_hidden()
    .bg(t.chrome).text_color(t.muted).text_size(TEXT)
    .when(left.length > 0, (el) => el.child(zone(t, "status-left", left, font)))
    .child(div().flex_1())
    .when(right.length > 0, (el) => el.child(zone(t, "status-right", right, font)));
}

function zone(t, id, faces, font) {
  return h_flex().id(id).flex_none().gap(10).items_center().children(faces.map((one) => itemElement(t, one.section, one.face, font)));
}

function itemElement(t, section, face, font) {
  const el = h_flex().id(`status-item-${face.id}`).flex_none().gap(4).items_center()
    .when(face.dim, (el) => el.opacity(DIM))
    .child(svg(face.icon).size(ICON).flex_none().text_color(t[SECTION_COLORS[section]] ?? t.muted))
    .when(face.cells !== null, (el) => el.child(meter(t, face)))
    .child(div().flex_none().whitespace_nowrap().text_color(t.foreground).font_family(font ?? "JetBrains Mono").child(face.text));
  return tip(el, face.tip, `status-item-${face.id}`);
}

// CELLS cells, the first face.cells of them lit in the item's warning color or the accent.
function meter(t, face) {
  const lit = t[TONE_COLORS[face.tone]] ?? t.accent;
  const cells = [];
  for (let i = 0; i < CELLS; i++) cells.push(div().w(CELL_W).h(CELL_H).rounded(1).bg(i < face.cells ? lit : t.border));
  return h_flex().flex_none().gap(CELL_GAP).items_center().children(cells);
}
