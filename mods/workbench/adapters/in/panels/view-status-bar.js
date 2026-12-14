// Status bar: one row of Status items along the window, Agent and Git at its left and the
// System Section at its right (props.view "status-bar"). status-read.js decides what each
// item shows and when to read again; status-face.js how it reads on screen; this file only
// draws and keeps the copy's one timer.
//
// The copy reads only while the window shows (window().visible): a timer every FAST_MS asks
// dueRead, which also stretches the reads to SLOW_MS while the window is behind others. One
// read at a time; a read that never answers is given up after STUCK_MS, and its late answer
// is dropped. The first read starts from a timer, not from init (firstLook).
//
// A press on a System item opens the System popup (view-system-popup.js) right over it. The
// popup draws this copy's reads: what was kept goes with it as it opens, and each read after
// is left in latestKept for the popup to take while it is open.

import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, theme, window, settings, openOverlay } from "herdr";
import { statusPort } from "../../../core/ports/status-port.js";
import { MOD } from "../../../core/ports/mod-name.js";
import { statusItems, keepReading, readStatus, dueRead, FAST_MS } from "../../../core/app/status-read.js";
import { faceOf, CELLS, TONE_COLORS } from "../logic/status-face.js";
import { SYSTEM_POPUP } from "../logic/system-cells.js";
import { popupPress } from "../logic/popup-press.js";
import { pressAbove } from "../logic/ui-size.js";
import { tip } from "../shared/ui.js";

// The bar's height, its icons' and its text's size, and a meter cell's size and gap.
export const BAR_HEIGHT = 26;
const ICON = 12, TEXT = 12, CELL_W = 3, CELL_H = 8, CELL_GAP = 2;
// A Section's icons in one color of the theme: the Agent Section's magenta and the System
// Section's cyan; the Git Section's branch in the accent.
const SECTION_COLORS = { agent: "ansi5", git: "accent", system: "ansi6" };
export const DIM = 0.5;
// ms after the bar starts: a first read still unanswered then is made again once.
const FIRST_LOOK = 6000;

// The person's choices of which items show: none are saved yet, so every item keeps its
// default (status-items.js).
const choices = () => null;

// statusHere() → the Status bar's port on this Herdr; the System popup reads its items with it too.
export const statusHere = () => statusPort({ snapshot: window, exec, readFile: null, now: Date.now, settings: choices });

// The last read any Status bar copy kept, or null. Module state: the copies share the module.
let latest = null;
export const latestKept = () => latest;

const popupKey = () => `system-popup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export default class StatusBar {
  init(_props, cx) {
    this.port = statusHere();
    this.presses = popupPress(); // whether a press on a System item opens the popup or closes it
    this.kept = keepReading(null, null);
    this.busySince = null;
    this.asks = 0;
    this.answered = false;
    cx.timer.after(0, (cx) => this.tick(cx));
    cx.timer.after(FIRST_LOOK, (cx) => this.firstLook(cx));
    cx.timer.every(FAST_MS, (cx) => this.tick(cx));
  }

  // A read started straight from init, when the layout is switched back to, has been seen to
  // get no answer at all (docs/herdr-mod-platform.md), and while it counts as going (STUCK_MS)
  // no other read starts. So the first read starts from a timer, and one still unanswered at
  // FIRST_LOOK, before any answer, is given up and made again once.
  firstLook(cx) {
    if (this.answered || this.busySince === null) return;
    this.busySince = null;
    this.tick(cx);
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
      latest = kept;
      this.busySince = null;
      this.answered = true;
      cx.notify();
    });
  }

  // e: the press on a System item. The popup answers its key when it closes (view-system-popup.js).
  openSystem(e) {
    if (!this.presses.opens()) return;
    const key = popupKey(), answer = this.bus.wait(key), shown = this.presses.opened();
    const at = pressAbove(e, SYSTEM_POPUP);
    openOverlay({ mod: MOD, kind: "popup", ...SYSTEM_POPUP, ...(at ? { at } : {}), props: { view: "system-popup", key, lang: this.lang, kept: this.kept } });
    answer.finally(() => this.presses.closed(shown));
  }

  render() {
    const t = theme();
    const faces = statusItems(this.kept, this.port).map((item) => ({ section: item.section, face: faceOf(item, this.t) }))
      .filter((one) => one.face);
    return statusBarElement(t, faces, settings()?.font_family, (e) => this.openSystem(e));
  }
}

// The bar for the faces to draw ({ section, face }, in the table's order). A zone with no
// face takes no room: the System Section keeps the right end. openSystem(e): what a press on a
// System item does.
export function statusBarElement(t, faces, font, openSystem) {
  const left = faces.filter((one) => one.section !== "system");
  const right = faces.filter((one) => one.section === "system");
  return h_flex().id("status-bar").w_full().h(BAR_HEIGHT).min_w(0).px(8).gap(12).items_center().overflow_hidden()
    .bg(t.chrome).text_color(t.muted).text_size(TEXT)
    .when(left.length > 0, (el) => el.child(zone(t, "status-left", left, font)))
    .child(div().flex_1())
    .when(right.length > 0, (el) => el.child(zone(t, "status-right", right, font, openSystem)));
}

function zone(t, id, faces, font, press) {
  return h_flex().id(id).flex_none().gap(10).items_center().children(faces.map((one) => itemElement(t, one.section, one.face, font, press)));
}

function itemElement(t, section, face, font, press) {
  const el = h_flex().id(`status-item-${face.id}`).flex_none().gap(4).items_center()
    .when(face.dim, (el) => el.opacity(DIM))
    .when(Boolean(press), (el) => el.cursor_pointer().on_mouse_down("left", (e, cx) => { cx.stop_propagation(); press(e); }))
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
