// PR button: how many pull requests are the person's turn, over every repository and every account
// gh is signed in with. A press opens the PR popup (view-pr-popup.js) right under it. pr-rows.js
// prFace decides what it shows; shared/pr-state.js holds what was read.
//
// Two places draw it. On macOS the Workbench layout has a block of its own between the VCS widget
// and the Git button (layout.mjs, props.view "pr-button"): the default export below. Elsewhere the
// Log panel draws it right of the VCS widget in the Commit list's toolbar (view-log.js). Each makes
// a PrButton part with a host:
//   bus, lang, t         as main.js sets them on a screen
//   where()              the folder the VCS widget beside the button follows (ui.js location)
//   setBusy, writeFailed, serve   as a panel that serves the New Worktree dialog has them (ui.js
//                        serveRequest, serve-actions.js): the popup's Open as Worktree… opens it with
//                        the host as owner
//   popupRight(origin)?  the rightmost window px the popup may reach (origin: the button's top left)
//
// The host's copy makes the reads and the saves, also the popup's, and does what a pick in the popup
// starts: a popup's copy stops at its next await once it closed (shared/pr-state.js). It reads only
// while the window shows.

import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, theme, window, settings, openOverlay, run, terminals, panes, spaces } from "herdr";
import { oneTimer, each, spawnOrUndo } from "../logic/later.js";
import { popupPress } from "../logic/popup-press.js";
import { pressSpot, widgetBlockWidth, zoomOf, TAB_BAND, GIT_BUTTON } from "../logic/ui-size.js";
import { PR_POPUP, prFace, faceWidth, isNarrow } from "../logic/pr-rows.js";
import { STATUS_ICONS } from "../logic/status-face.js";
import { VCS_BLUE } from "../logic/ui-icons.js";
import { runOpening, openFailedNotice } from "../../../core/app/system-open.js";
import { readPlaces } from "../../../core/app/worktree-places.js";
import { spaceTerminals, judgeWork } from "../../../core/domain/pr-worktree.js";
import { serveAction } from "../shared/serve-actions.js";
import { PR_READ_EVENT, PR_BLOCKERS_EVENT, PR_CHECKS_EVENT, PR_SAVE_EVENT, prCopy, prModelNow, prReadDue, prUnread, readPrList, readPrPlaces, readPrBlockers, readPrChecks, prAgents, readingAll, loadPrChoices, choicesKnown, choicesDue, savePrChoices, prUnsaved } from "../shared/pr-state.js";
import { MOD, location, releaseWrite, takeWrite, writeBlock, tip, notify, sentence } from "../shared/ui.js";
import { openPrWorktree } from "../dialogs/view-worktree.js";

// How often the copy looks whether a read is due and whether what it shows changed, ms.
const TICK_MS = 5000;
// ms after the copy starts: pull requests still unread then are read again once (gh takes seconds).
const LATE_READ = 15000;
// The layout block install.mjs gives the button, sized to it, and its padding each side.
const BLOCK_ID = "git-pr-button";
const PAD = 2;
const DIM = 0.5; // what may be out of date

// The terminals the spaces show now, the ones of the space in front first.
const terminalsNow = () => spaceTerminals({ terminals: terminals(), panes: panes(), spaces: spaces() });
// Why a worktree isn't gone to, by judgeWork's kind.
const NOT_THERE = { gone: "prs.goGone", moved: "prs.goMoved", unread: "prs.goUnread" };

const popupKey = () => `pr-popup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export class PrButton {
  // who: the host as the person knows it, a message key, for what the New Worktree dialog says of its
  // opener.
  init(host, { who = "ui.logPanel" } = {}) {
    this.host = host;
    this.who = who;
    this.drawn = null; // the face last drawn, as JSON: a tick draws again only when it differs
    this.presses = popupPress();
    this.copy = prCopy();
    this.begun = false; // begin() ran
    this.focus = null; // the folder the VCS widget followed when the popup was opened
    this.starting = oneTimer();
  }

  // The copy's first reads. From a timer, never straight from init: a call started there when the
  // Workbench layout is switched back to has been seen to get no answer at all
  // (docs/herdr-mod-platform.md).
  begin(cx) {
    if (this.begun) return;
    this.begun = true;
    each(() => this.tick(cx),
      () => cx.timer.after(LATE_READ, (cx) => { if (prUnread() && window()?.visible) this.read(cx, false); }));
  }

  look(cx) {
    cx.spawn(async (cx) => {
      await loadPrChoices();
      this.redraw(cx);
    });
  }

  tick(cx) {
    if (!this.begun) { this.begin(cx); return; }
    // The settings file first and apart from GitHub's answer, so what was hidden is known when the
    // number comes.
    if (choicesDue(Date.now())) each(() => this.look(cx));
    if (!window()?.visible) return;
    if (prReadDue(Date.now(), this.copy)) this.read(cx, false);
    // Left by a read that found hidden pull requests gone, or by a save its copy didn't finish.
    if (prUnsaved()) each(() => this.save(cx));
    this.redraw(cx);
  }

  // A read of everything that goes brings all the others would.
  read(cx, full) {
    if (readingAll(Date.now(), this.copy)) return;
    each(() => cx.spawn(async (cx) => {
      await readPrList({ full });
      if (prUnsaved()) this.save(cx);
      this.redraw(cx);
    }));
  }

  // The worktrees the open popup marks, seen from the folder followed before it opened: an open popup
  // may hold the focus. again: for the popup already open (pr-state.js readPrPlaces).
  readPlaces(cx, again = false) {
    each(() => cx.spawn(() => readPrPlaces({ focus: this.focus, terminals: terminalsNow(), agents: prAgents() }, { again })));
  }

  save(cx) {
    cx.spawn(async (cx) => {
      const failed = await savePrChoices();
      if (failed) notify({ title: this.host.t("prs.saveFailed"), body: sentence(this.host.t, failed.msg, failed.err), level: "error" }, this.host.t);
      this.redraw(cx);
    });
  }

  redraw(cx) { if (JSON.stringify(this.face()) !== this.drawn) cx.notify(); }

  event(e, cx) {
    if (e?.owner !== this.host.bus?.id) return;
    if (e.type === PR_READ_EVENT) {
      this.read(cx, true);
      this.readPlaces(cx, true);
    } else if (e.type === PR_BLOCKERS_EVENT) {
      each(() => cx.spawn(() => readPrBlockers()));
    } else if (e.type === PR_CHECKS_EVENT) {
      each(() => cx.spawn(() => readPrChecks()));
    } else if (e.type === PR_SAVE_EVENT) {
      this.save(cx);
      this.redraw(cx);
    }
  }

  // tight: the toolbar it sits in has no room for its word.
  face(tight = this.tight) {
    const narrow = Boolean(tight) || isNarrow(globalThis.window?.viewport_size?.()?.width, zoomOf(settings()));
    return prFace(prModelNow(Date.now()), { t: this.host.t, counted: choicesKnown(), narrow });
  }

  width(tight) { return faceWidth(this.face(tight)); }

  // A press on the button: opens the popup and reads everything again, or is the press that closes it.
  press(e, cx) {
    if (!this.presses.opens()) { cx.notify(); return; }
    const { host } = this, key = popupKey(), answer = host.bus.wait(key), shown = this.presses.opened();
    this.focus = host.where();
    const at = pressSpot(e, { width: PR_POPUP.width * zoomOf(settings()), right: (origin) => host.popupRight?.(origin) });
    openOverlay({ mod: MOD, kind: "popup", ...PR_POPUP, ...(at ? { at } : {}), props: { view: "pr-popup", key, lang: host.lang, owner: host.bus.id } });
    this.read(cx, true);
    this.readPlaces(cx);
    const closed = () => this.presses.closed(shown);
    spawnOrUndo(cx, closed, async (cx) => {
      let pick = null;
      try { pick = await answer; } finally { closed(); }
      // The popup is gone by now: what the pick starts is this copy's.
      if (pick?.argv) this.launch(pick);
      else if (pick?.go) await this.goTo(pick.go);
      else if (pick?.open) this.openWorktree(pick.open);
      cx.notify();
    });
    cx.notify();
  }

  launch(way) {
    runOpening(way, { exec }).then((result) => {
      if (!result.ok) notify(openFailedNotice("address", result, this.host.t), this.host.t);
    });
  }

  // To the worktree of a pull request's branch: the focus to a terminal there, or a new space on its
  // folder. All of it is read again first: the popup may show what was read a while ago, and going to a
  // folder that has left the branch would be going to other work.
  async goTo({ on, path, branch, headRepo }) {
    const { t } = this.host, there = () => terminalsNow().filter((one) => one.on === on);
    const read = await readPlaces(exec, on, [...new Set([path, ...there().map((one) => one.folder)])]);
    const to = read.ok ? judgeWork(read, { on, path, branch, headRepo }, there()) : { kind: "unread" };
    let failed = NOT_THERE[to.kind] ? [t(NOT_THERE[to.kind], { path, branch }), ...(read.ok ? [] : [read.err])].join("\n") : null;
    try {
      if (to.kind === "terminal") run("pane.focus", { terminal: to.address });
      else if (to.kind === "new") run("space.new", { folder: path, machine: on ?? "" });
    } catch (error) { failed = String(error?.message ?? error); }
    if (failed) notify({ title: t("prs.goFailed"), body: failed, level: "warning" }, t);
  }

  // The New Worktree dialog for a pull request's branch, which no worktree has. It doesn't open while
  // git writes there.
  openWorktree({ root, on, branch, remote, headRepo }) {
    const { host } = this, blocked = writeBlock(host, { root, on });
    if (blocked) notify({ title: host.t("prs.worktreeFailed"), body: blocked, level: "warning" }, host.t);
    else openPrWorktree(host, { root, on }, { branch, remote, headRepo }, this.who);
  }

  // tight: see face. The button, or an empty element when there is nothing to read with.
  render(cx, { tight = false } = {}) {
    this.tight = tight;
    if (!this.begun) this.starting.after(cx, 0, (cx) => this.begin(cx));
    const t = theme(), face = this.face(tight), b = GIT_BUTTON, open = this.presses.showing();
    this.drawn = JSON.stringify(face);
    if (!face) return div().id("pr-button-none");
    return h_flex().id("git-pr-button").h(b.height).px(b.pad).gap(b.gap).flex_none().items_center().rounded(b.rounded).text_size(b.text)
      .text_color(t.foreground).when(open, (el) => el.bg(t.selected)).hover((s) => s.bg(t.hover))
      // With no number to dim, the button itself says that the read failed.
      .when(face.dim && !face.count, (el) => el.opacity(DIM))
      .map((el) => tip(el, face.tip, "git-pr-button"))
      .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.press(e, cx); })
      .child(svg(STATUS_ICONS.pr).size(b.icon).flex_none().text_color(VCS_BLUE))
      .when(Boolean(face.label), (el) => el.child(face.label))
      .when(Boolean(face.count), (el) => el.child(div().id("pr-count").flex_none().font_semibold().text_color(t.accent).when(face.dim, (one) => one.opacity(DIM)).child(face.count)));
  }
}

// The block between the VCS widget and the Git button (the Workbench layout on macOS).
export default class PrButtonBlock {
  init(_p, cx) {
    this.busy = null; // the work of this copy's git write (ui.js takeWrite)
    this.held = null;
    this.button = new PrButton();
    this.button.init(this, { who: "prs.host" });
    this.unset = [];
    this.resetting = oneTimer();
    this.startTimers(cx, [
      (cx) => cx.timer.after(0, (cx) => this.button.begin(cx)),
      (cx) => cx.timer.every(TICK_MS, (cx) => this.button.tick(cx)),
    ]);
  }

  // A timer the host refuses is kept, and asked for again from the next draw's timer: the button
  // would never read without it.
  startTimers(cx, sets) {
    each(...sets.map((set) => () => {
      try { set(cx); }
      catch (error) { this.unset.push(set); throw error; }
    }));
  }

  event(e, cx) { this.button.event(e, cx); }

  where() { return location(); }

  // The New Worktree dialog's requests: its writes run as this copy's own, under the repository's lock.
  serve(e, cx) { return serveAction(this, e, cx); }
  setBusy(work, cx, repo) {
    let ok = true;
    if (work) ok = takeWrite(this, repo, work);
    else releaseWrite(this);
    cx.notify();
    return ok;
  }
  // There is no room for a strip here. A notification's title is cut to one line, so git's words go in
  // its body.
  writeFailed(said) { if (said) notify({ title: this.t("ui.gitFailed"), body: said, level: "error" }, this.t); }

  // The popup keeps inside the block's right edge. origin: the button's top left, PAD in from the
  // block's left edge. The width is the one fit() gave the block, as a size watch on the strip
  // would stop the window drag there. That and PAD are layout px, the origin window px.
  popupRight(origin) { return this.fitted ? origin.x + (this.fitted - PAD) * zoomOf(settings()) : undefined; }

  render(cx) {
    if (this.unset.length) this.resetting.after(cx, 0, (cx) => this.startTimers(cx, this.unset.splice(0)));
    // The strip continues the tab bar's row as the VCS widget's does: a press on it or on the band,
    // which have no id and no handler, moves the window. With nothing to show the block shrinks to
    // its padding.
    return h_flex().size_full().min_w(0).px(PAD).items_end().overflow_hidden().bg(theme().chrome)
      .child(h_flex().h(TAB_BAND).flex_1().min_w(0).items_center()
        .child(h_flex().id("pr-button-fit").flex_none().items_center()
          .on_size_change((size) => this.fit(size.width))
          .child(this.button.render(cx))));
  }

  // The layout block to the button's width plus the padding; asked only when that changes. content:
  // as measured, in window px, of which a layout px is Herdr's zoom many.
  fit(content) {
    const px = widgetBlockWidth(content / zoomOf(settings()), this.fitted ?? null, PAD);
    if (px === null) return;
    this.fitted = px;
    run("layout.resize", { id: BLOCK_ID, px });
  }
}
