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
// is left in latestKept for the popup to take while it is open. The settings button at the
// right end, or a right press anywhere on the bar, opens the Settings popup
// (view-status-settings.js) over it.
//
// Which items show is the person's choice, app-wide (status-settings.js): every copy, in any
// layout, and the popups go by the same module state, read from the settings file when a copy
// starts (from its first timer, before its first read; LAST_LOOK when that read never answers)
// and again whenever a copy saved a choice
// (CHOICES_EVENT). A row pressed in the Settings popup shows at once and is saved by the copy
// that opened the popup (SAVE_EVENT): the popup may close before the save is done, and a closed
// copy runs nothing after its next await.

import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, theme, window, settings, openOverlay } from "herdr";
import { statusPort } from "../../../core/ports/status-port.js";
import { MOD } from "../../../core/ports/mod-name.js";
import { statusItems, keepReading, readStatus, dueRead, FAST_MS, STUCK_MS } from "../../../core/app/status-read.js";
import { NO_CHOICES, STATUS_KEY, takeSettings, choose, savedWith, withPending, unsent, shownOf } from "../../../core/app/status-settings.js";
import { readAppSettings, changeAppSetting, LEAVE } from "../../out/app-files.js";
import { faceOf, CELLS, TONE_COLORS, SETTINGS_ICON } from "../logic/status-face.js";
import { SYSTEM_POPUP } from "../logic/system-cells.js";
import { SETTINGS_POPUP } from "../logic/status-settings-rows.js";
import { popupPress } from "../logic/popup-press.js";
import { pressAbove, zoomOf } from "../logic/ui-size.js";
import { spawnOrUndo, each } from "../logic/later.js";
import { tip, broadcast } from "../shared/ui.js";

// The bar's height, its icons' and its text's size, and a meter cell's size and gap.
export const BAR_HEIGHT = 26;
const ICON = 12, TEXT = 12, CELL_W = 3, CELL_H = 8, CELL_GAP = 2;
// A Section's icons in one color of the theme: the Agent Section's magenta and the System
// Section's cyan; the Git Section's branch in the accent.
const SECTION_COLORS = { agent: "ansi5", git: "accent", system: "ansi6" };
export const DIM = 0.5;
// ms after the bar starts: a first read still unanswered then is made again once.
const FIRST_LOOK = 6000;
// ms after the bar starts: choices still unread then (neither read answered) are waited for no
// longer, and the bar reads by the choices the module holds; an answer after that is still taken.
const LAST_LOOK = 2 * FIRST_LOOK;

// The bus event that tells every copy the choices were saved: they read them again.
export const CHOICES_EVENT = "status-choices";
// The bus event that asks the copy of the bar whose bus id is `owner` to save the presses.
export const SAVE_EVENT = "status-save";

// Module state: the copies share the module.
// The choices last read from the settings file or written to it, and the reason they couldn't
// be read (status-settings.js takeSettings).
let chosen = NO_CHOICES;
// The Settings popup's presses not saved yet, the last per item ({ [id]: boolean }): shown over
// `chosen` until saved, dropped when their save fails.
let pending = {};
// When the save going started, or null: one save at a time; one going longer than STUCK_MS (its
// copy closed while it waited) no longer holds the next.
let savingSince = null;
// Why the last save failed ({ msg, err }, for sentence), or null: kept until a Settings popup has
// shown it and closed, or a save succeeds, so a save that fails after its popup closed is told
// the next time one opens.
let failure = null;
// Counts the reads of the settings file as they are asked (asked), and the newest one taken
// (taken): an answer is dropped only when a newer one was taken before it, never because a newer
// read was only asked. A save that wrote counts as a read asked and taken when it is done. A read
// that failed takes nothing, so it drops nothing either.
let asked = 0, taken = 0;

// statusChoices() → { choices, reason }, what every copy goes by now.
export const statusChoices = () => ({ choices: withPending(chosen.choices, pending), reason: chosen.reason });
// saveFailure() → why the last save failed, or null.
export const saveFailure = () => failure;
// forgetFailure(shown): a Settings popup that showed `shown` (saveFailure's) closed: it is
// forgotten, unless a newer failure came since.
export function forgetFailure(shown) { if (shown && failure === shown) failure = null; }

// takeRead(read, turn): takes what the read numbered `turn` found (a failed read keeps the
// choices from before), unless a newer one was taken.
function takeRead(read, turn) {
  if (turn < taken) return;
  if (read.state !== "error") taken = turn;
  chosen = takeSettings(read, chosen);
}

// loadChoices() → reads the settings file and takes what it holds.
export async function loadChoices() {
  const turn = ++asked;
  takeRead(await readAppSettings(), turn);
}

// pickChoice(id, on): a press of the Settings popup, shown at once; a copy of the bar saves it
// (saveChoices) when told by SAVE_EVENT.
export function pickChoice(id, on) {
  pending = choose(pending, id, on);
  failure = null;
}

// saveChoices(cx): saves the presses not saved yet, in the order they came, each item's last
// press over what the file holds then; then tells every copy (CHOICES_EVENT). A save that fails
// drops the presses it sent and reads the file again; when that read fails too, the choices
// last read or written stay. The host refusing the task leaves no save marked as going.
//
// A save going longer than STUCK_MS may still answer after the next one started. It is no longer
// the one going (mine), so it writes nothing more (each try of changeAppSetting asks again) and
// takes nothing of its answer. A write of it already on its way can still land after the newer
// save's; then the items it sent are saved again as they show now (restate), so the last press
// is what the file keeps.
function saveChoices(cx) {
  if (!Object.keys(pending).length) return;
  const since = Date.now();
  if (savingSince !== null && since - savingSince < STUCK_MS) return;
  savingSince = since;
  const mine = () => savingSince === since;
  spawnOrUndo(cx, () => { savingSince = null; }, async (cx) => {
    while (mine() && Object.keys(pending).length) {
      const sent = pending;
      let written = null;
      const r = await changeAppSetting(STATUS_KEY, (saved) => { written = mine() ? savedWith(saved, sent) : null; return written ?? LEAVE; });
      if (!mine()) { if (r.ok) restate(cx, sent); return; }
      pending = unsent(pending, sent);
      if (r.ok) { taken = ++asked; chosen = { choices: written, reason: null }; failure = null; continue; }
      const turn = ++asked;
      const read = await readAppSettings();
      takeRead(read, turn);
      if (!mine()) return;
      failure = r.left
        ? { msg: { key: "status.settings.keyLeft", args: { file: read.file, key: STATUS_KEY } }, err: `${STATUS_KEY} in ${read.file} isn't an object of item names, so the file was left as it is.` }
        : { msg: r.msg ?? null, err: r.err };
    }
    if (mine()) savingSince = null;
    broadcast({ type: CHOICES_EVENT });
    cx.notify();
  });
}

// restate(cx, sent): the items of the presses `sent` are saved again as they show now. A
// refused task leaves them to the next tick's save.
function restate(cx, sent) {
  pending = { ...shownOf(statusChoices().choices, Object.keys(sent)), ...pending };
  each(() => saveChoices(cx));
}

// statusHere() → the Status bar's port on this Herdr; the System popup reads its items with it too.
export const statusHere = () => statusPort({ snapshot: window, exec, readFile: null, now: Date.now, settings: () => statusChoices().choices });

// The last read any Status bar copy kept, or null. Module state: the copies share the module.
let latest = null;
export const latestKept = () => latest;

const popupKey = (view) => `${view}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export default class StatusBar {
  init(_props, cx) {
    this.port = statusHere();
    // Whether a press that opens a popup opens it or is the one closing it: one for both popups,
    // so the press that closes either opens neither.
    this.presses = popupPress();
    // The first read waits for the choices: with every System item off, nothing is read at all.
    this.choicesRead = false;
    this.kept = keepReading(null, null);
    this.busySince = null;
    this.asks = 0;
    this.answered = false;
    cx.timer.after(0, (cx) => this.readChoices(cx));
    cx.timer.after(FIRST_LOOK, (cx) => this.firstLook(cx));
    cx.timer.after(LAST_LOOK, (cx) => this.lastLook(cx));
    cx.timer.every(FAST_MS, (cx) => this.tick(cx));
  }

  // A read started straight from init, when the layout is switched back to, has been seen to
  // get no answer at all (docs/herdr-mod-platform.md), and while it counts as going (STUCK_MS)
  // no other read starts. So the first read starts from a timer, and one still unanswered at
  // FIRST_LOOK, before any answer, is given up and made again once; so is the first read of the
  // choices.
  firstLook(cx) {
    if (!this.choicesRead) this.readChoices(cx);
    if (this.answered || this.busySince === null) return;
    this.busySince = null;
    this.tick(cx);
  }

  // The choices answered neither read: read the System Section by the choices the module holds (the
  // defaults, or what another copy read) rather than never.
  lastLook(cx) {
    if (this.choicesRead) return;
    this.choicesRead = true;
    this.tick(cx);
    cx.notify();
  }

  // Reads when due; else draws again while a value is on screen, so one read too long ago turns
  // stale and a stale one's age goes on. With no value to age (another platform, every System
  // item off) nothing changes on screen, so nothing is drawn again.
  tick(cx) {
    // Presses whose save the copy that opened the popup never started (it closed first).
    saveChoices(cx);
    if (!this.choicesRead) return;
    if (!dueRead(this.kept, this.port, this.busySince)) {
      if (this.port.snapshot()?.visible && statusItems(this.kept, this.port).some((item) => item.state === "shown" || item.state === "stale")) cx.notify();
      return;
    }
    const ask = ++this.asks;
    this.busySince = this.port.now();
    spawnOrUndo(cx, () => { this.busySince = null; }, async (cx) => {
      const kept = await readStatus(this.port, this.kept);
      if (ask !== this.asks) return;
      this.kept = kept;
      latest = kept;
      this.busySince = null;
      this.answered = true;
      cx.notify();
    });
  }

  // Reads the choices; the first time, then the System Section if due.
  readChoices(cx) {
    cx.spawn(async (cx) => {
      await loadChoices();
      const first = !this.choicesRead;
      this.choicesRead = true;
      if (first) this.tick(cx);
      cx.notify();
    });
  }

  // Another copy saved the choices: read them again. A Settings popup this copy opened was
  // pressed: save the presses.
  event(e, cx) {
    if (e?.type === CHOICES_EVENT) this.readChoices(cx);
    else if (e?.type === SAVE_EVENT && e.owner === this.bus?.id) saveChoices(cx);
  }

  // e: the press that opens the popup. size: SYSTEM_POPUP or SETTINGS_POPUP. edge: pressAbove's.
  // The popup answers its key when it closes (view-system-popup.js, view-status-settings.js).
  openPopup(e, size, props, edge) {
    if (!this.presses.opens()) return;
    const key = popupKey(props.view), answer = this.bus.wait(key), shown = this.presses.opened();
    const at = pressAbove(e, { ...size, edge, zoom: zoomOf(settings()) });
    openOverlay({ mod: MOD, kind: "popup", ...size, ...(at ? { at } : {}), props: { ...props, key, lang: this.lang } });
    answer.finally(() => this.presses.closed(shown));
  }

  render() {
    const t = theme();
    const faces = statusItems(this.kept, this.port).map((item) => ({ section: item.section, face: faceOf(item, this.t) }))
      .filter((one) => one.face);
    return statusBarElement(t, faces, settings()?.font_family, (e) => this.openPopup(e, SYSTEM_POPUP, { view: "system-popup", kept: this.kept }), {
      press: (e, edge) => this.openPopup(e, SETTINGS_POPUP, { view: "status-settings", owner: this.bus?.id ?? null }, edge),
      tip: this.t("status.settings.open"),
    });
  }
}

// The bar for the faces to draw ({ section, face }, in the table's order), the settings button
// at its right end. A zone with no face takes no room: the System Section keeps the right end.
// openSystem(e): what a press on a System item does. settings: { press(e, edge), tip }, what a press
// on the settings button or a right press on the bar does (edge "press" for the right press: the
// bar is the element pressed, so the popup goes at the press) and the button's tooltip; without it
// the button is drawn but does nothing.
export function statusBarElement(t, faces, font, openSystem, settings) {
  const left = faces.filter((one) => one.section !== "system");
  const right = faces.filter((one) => one.section === "system");
  return h_flex().id("status-bar").w_full().h(BAR_HEIGHT).min_w(0).px(8).gap(12).items_center().overflow_hidden()
    .bg(t.chrome).text_color(t.muted).text_size(TEXT)
    .when(Boolean(settings?.press), (el) => el.on_mouse_down("right", (e, cx) => { cx.stop_propagation(); settings.press(e, "press"); }))
    .when(left.length > 0, (el) => el.child(zone(t, "status-left", left, font)))
    .child(div().flex_1())
    .when(right.length > 0, (el) => el.child(zone(t, "status-right", right, font, openSystem)))
    .child(settingsButton(t, settings));
}

// The items and the settings button fill the bar's height: pressAbove puts a popup over the top of
// the element pressed, and only an element as tall as the bar has the bar's top as its own.
function settingsButton(t, settings) {
  const el = h_flex().id("status-settings").flex_none().h_full().items_center()
    .child(svg(SETTINGS_ICON).size(ICON).flex_none().text_color(t.muted))
    .when(Boolean(settings?.press), (el) => el.cursor_pointer().on_mouse_down("left", (e, cx) => { cx.stop_propagation(); settings.press(e); }));
  return tip(el, settings?.tip, "status-settings");
}

function zone(t, id, faces, font, press) {
  return h_flex().id(id).flex_none().h_full().gap(10).items_center().children(faces.map((one) => itemElement(t, one.section, one.face, font, press)));
}

function itemElement(t, section, face, font, press) {
  // A warning with no cell lit (memory pressure with no swap used) shows in the value's color:
  // lit cells would draw swap that isn't used.
  const value = face.tone && face.cells === 0 ? t[TONE_COLORS[face.tone]] ?? t.foreground : t.foreground;
  const el = h_flex().id(`status-item-${face.id}`).flex_none().h_full().gap(4).items_center()
    .when(face.dim, (el) => el.opacity(DIM))
    .when(Boolean(press), (el) => el.cursor_pointer().on_mouse_down("left", (e, cx) => { cx.stop_propagation(); press(e); }))
    .child(svg(face.icon).size(ICON).flex_none().text_color(t[SECTION_COLORS[section]] ?? t.muted))
    .when(face.cells !== null, (el) => el.child(meter(t, face)))
    .child(div().flex_none().whitespace_nowrap().text_color(value).font_family(font ?? "JetBrains Mono").child(face.text));
  return tip(el, face.tip, `status-item-${face.id}`);
}

// CELLS cells, the first face.cells of them lit in the item's warning color or the accent.
function meter(t, face) {
  const lit = t[TONE_COLORS[face.tone]] ?? t.accent;
  const cells = [];
  for (let i = 0; i < CELLS; i++) cells.push(div().w(CELL_W).h(CELL_H).rounded(1).bg(i < face.cells ? lit : t.border));
  return h_flex().flex_none().gap(CELL_GAP).items_center().children(cells);
}
