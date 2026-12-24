// The PR popup's Blockers view: the failed checks and the open review conversations of one of the person's own
// pull requests, in the popup's place for its list (view-pr-popup.js, which keeps the list as it was). The person
// reads them, takes out what isn't to be fixed and copies the rest as a text for an agent (core/domain/blockers.js).
//
// The button's copy reads them (shared/pr-state.js); this view asks for a read when it opens and by Refresh, and
// draws what came. A failed check's annotations and log are read only once its line is opened, and again only where
// that failed (askChecks). blocker-rows.js decides the lines. A comment is drawn whole, however long: its height is
// known only once it is drawn (on_size_change), so until then its line has a guessed one. So is a log.

import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { closeOverlay, settings } from "herdr";
import { fixText, placeText, shownLine } from "../../../core/domain/blockers.js";
import { PR_POPUP, HEAD_H, STRIP_H, COLUMNS, linesView, lineTop, lineShown, rowPlaces } from "../logic/pr-rows.js";
import { BAR_H, COMMENT, LOG, blockerLines, blockersNote, endShown, insteadOfBlockers, measured, openAtFirst, openEnd, openShown, picked, readOn, stopFrom, stopNear, threadTip, toldOf } from "../logic/blocker-rows.js";
import { CI_ICONS, CI_COLORS } from "../logic/status-face.js";
import { zoomOf } from "../logic/ui-size.js";
import { PR_BLOCKERS_EVENT, PR_CHECKS_EVENT, askPrBlockers, askPrChecks, leavePrBlockers, prBlockers, prBlockersReading, prCheck, prPlaces, prRevision } from "../shared/pr-state.js";
import { broadcast, button, checkbox, darkLook, icon, iconButton, notice, spacer, tip, uiGlyph } from "../shared/ui.js";
import { LineScroll, linesElement, lit } from "./pr-lines.js";

const PAD = COLUMNS.pad, TEXT = 12.8, SMALL = 11.5; // px
const ARROW = 16; // the room of a line's arrow, kept where there is none
// The most a conversation's place and author take of its line: the first comment's words have the rest.
const PLACE_W = 270, WHO_W = 110;
// How much of the first comment its line is given: more than fits.
const SNIPPET = 200;
// How long the copy button says that it copied, ms.
const COPIED_MS = 1500;

export class PrBlockers extends LineScroll {
  // popup: the PrPopup it is drawn in (openUrl, goTo, back, t, owner, overlay). row: the pull request's.
  constructor(popup, row) {
    super();
    this.popup = popup;
    this.row = row;
    this.out = new Set(); // the keys of what the person took out of the copy
    this.open = new Set(); // the keys of the conversations and checks opened
    this.ending = null; // the key of the check whose end stays in view until the person moves (blocker-rows.js endShown)
    this.heights = new Map(); // the comments' and logs' heights (blocker-rows.js blockerLines)
    this.begun = false; // an answer was drawn
    this.copies = 0;
    this.copied = null; // the copy the button still tells of, by its number
    this.looked = null; // what the view shows (look)
    this.stale = false;
    this.placed = null; // the pull request's worktree as last worked out (pr-rows.js rowPlaces)
    this.refresh();
  }

  refresh() {
    if (askPrBlockers(this.row)) broadcast({ type: PR_BLOCKERS_EVENT, owner: this.popup.owner });
    this.askChecks(() => true);
  }

  // Asks for the words of the open checks: those never asked for, as one that ran again, and those not read where
  // again(check) is true. The popup's timer calls it too, since a render may not ask.
  askChecks(again) {
    const read = prBlockers()?.read ?? null;
    this.begin(read);
    const open = (read?.checks ?? []).filter((check) => this.open.has(check.key));
    if (askPrChecks(open, again)) broadcast({ type: PR_CHECKS_EVENT, owner: this.popup.owner });
  }

  // The first answer: what is open from the start.
  begin(read) {
    if (!read || this.begun) return;
    this.begun = true;
    const key = openAtFirst(read);
    if (key === null) return;
    this.open.add(key);
    if (read.checks.some((check) => check.key === key)) this.ending = key;
  }

  // Whether something was read since what is shown was worked out.
  behind() { return this.looked?.stamp !== prRevision(); }

  // As the popup's: only a render takes up what was read since.
  look() {
    if (this.looked && !this.stale) return this.looked;
    const before = this.looked;
    this.looked = this.work();
    this.stale = false;
    if (before) this.follow(before);
    return this.looked;
  }

  near(lines, i) { return stopNear(lines, i); }

  work() {
    const { t } = this.popup, { row } = this, state = prBlockers() ?? { read: null, failed: null }, { read } = state;
    this.begin(read);
    const told = new Map((read?.checks ?? []).filter((check) => check.id !== null && this.open.has(check.key)).map((check) => [check.key, toldOf(prCheck(check.id))]));
    const instead = insteadOfBlockers(state, row.login, t), said = blockersNote(state, row.login, t), note = instead?.failed ? "" : said;
    const lines = instead ? [] : blockerLines(read, { open: this.open, told, heights: this.heights, url: row.url, login: row.login, t });
    this.placed = rowPlaces([{ kind: "pr", row }], prPlaces(), this.placed);
    return {
      stamp: prRevision(), row, lines, instead, note, reading: prBlockersReading(Date.now()), tree: this.placed.trees.get(row.url).tree,
      picks: picked(read, this.out), told, font: settings()?.font_family, room: PR_POPUP.height - HEAD_H - BAR_H - (note ? STRIP_H : 0),
    };
  }

  touch(cx) { this.stale = true; cx.notify(); }

  // The app keeps a closed popup's objects (let-go.js): what was read goes here.
  leave() {
    leavePrBlockers();
    this.looked = this.placed = this.ending = null;
    for (const held of [this.out, this.open, this.heights]) held.clear();
  }

  // ---- what a press or a key does

  // Into the copy or out of it.
  toggle(key, cx) {
    this.at = key;
    if (!this.out.delete(key)) this.out.add(key);
    this.copied = null;
    this.touch(cx);
  }

  // A conversation opened shows as much of its comments as fits under its line, a check the end of its log.
  unfold(key, open, cx) {
    this.at = key;
    this.ending = null;
    if (open) this.open.add(key);
    else this.open.delete(key);
    if (open) this.askChecks((check) => check.key === key);
    this.touch(cx);
    const { lines, room } = this.look(), i = this.index();
    if (open && lines[i].kind === "check") { this.ending = key; return; }
    if (open) this.scroll = Math.max(this.scroll, Math.min(openEnd(lines, i) - room, lineTop(lines, i)));
    this.reveal();
  }

  // The wheel or the thumb.
  scrollTo(scroll, cx) {
    this.ending = null;
    super.scrollTo(scroll, cx);
  }

  // A comment or a log as it was drawn, in window px, Herdr's zoom many to one of the popup's own.
  sized(key, px, cx) {
    const height = px / zoomOf(settings()), { lines } = this.look(), line = lines.find((one) => one.key === key);
    if (!line || Math.abs(line.height - height) < 0.5) return;
    this.scroll = measured(lines, key, height, this.scroll);
    this.heights.set(key, height);
    this.touch(cx);
  }

  copy(cx) {
    const { picks: { checks, threads, n }, told } = this.look();
    if (!n) return;
    const shown = checks.map((check) => ({ ...check, told: told.get(check.key)?.words ?? null }));
    cx.write_to_clipboard(fixText({ pr: this.row, checks: shown, threads }, this.popup.t));
    const copy = ++this.copies;
    cx.timer.after(COPIED_MS, (cx) => {
      if (this.copied !== copy) return;
      this.copied = null;
      cx.notify();
    });
    this.copied = copy;
    cx.notify();
  }

  step(by) {
    this.ending = null;
    const { lines, room } = this.look(), i = this.index(), scroll = readOn(lines, i, by, this.scroll, room);
    if (scroll !== null) { this.scroll = scroll; return; }
    const next = stopFrom(lines, i, by);
    if (next < 0) return;
    this.at = lines[next].key;
    this.reveal();
  }

  // → whether the key was one of the view's.
  keyDown({ key }, cx) {
    const { lines, room } = this.look(), i = this.index(), line = lines[i];
    if (key === "down" || key === "up") this.step(key === "down" ? 1 : -1);
    else if (key === "escape" || (key === "left" && !line?.open)) this.popup.back(cx);
    else if (key === "left") this.unfold(line.key, false, cx);
    // A line out of view is shown first: nobody acts on what they don't see. Of an open one, for
    // Enter and →, what stands under it is enough.
    else if (["space", "enter", "right"].includes(key)) {
      if (!line) return true;
      const folds = line.open && key !== "space";
      if (!(folds ? openShown : lineShown)(lines, i, this.scroll, room)) { this.ending = null; this.reveal(); }
      else if (key === "space") { if (line.kind !== "more") this.toggle(line.key, cx); }
      else if (line.open !== undefined) { if (key === "enter" || !line.open) this.unfold(line.key, !line.open, cx); }
      else if (line.kind === "check" && key === "enter") this.toggle(line.key, cx);
      else if (line.kind === "more" && key === "enter") this.popup.openUrl(line.url, cx);
    } else return false;
    return true;
  }

  element(t) {
    if (this.behind()) this.stale = true;
    const looked = this.look();
    if (this.ending !== null) this.scroll = endShown(looked.lines, this.ending, this.scroll, looked.room);
    const view = linesView(looked.lines, this.scroll, looked.room);
    this.scroll = view.scroll;
    return prBlockersElement(t, { ...looked, view, on: this.at, out: this.out, copied: this.copied !== null }, this.popup.t, this);
  }
}

// The view for what look() gives, with view (linesView), on (the keyboard's line), out (the keys taken out) and
// copied (the button says so). words: the copy's t. does: the PrBlockers, whose methods the presses call.
export function prBlockersElement(t, shown, words, does) {
  const { instead, note, room } = shown;
  return v_flex().id("pr-blockers").relative().w_full().h(PR_POPUP.height).min_h(0).overflow_hidden().bg(t.popover).text_color(t.foreground).text_size(TEXT)
    .child(headElement(t, shown, words, does))
    .when(Boolean(note), (el) => el.child(tip(h_flex().id("pr-blockers-note").h(STRIP_H).flex_none().px(PAD).items_center().border_b(1).border_color(t.border).text_size(SMALL).text_color(t.ansi3), note, "pr-blockers-note")
      .child(div().flex_1().min_w(0).truncate().child(note))))
    .child(div().h(room).w_full().flex_none().child(instead
      ? notice(instead.text, t, { busy: instead.busy, color: instead.failed ? t.ansi3 : t.muted })
      : linesElement("pr-blockers-list", t, shown, false, does, (line, i) => lineElement(t, line, i, shown, words, does))))
    .child(barElement(t, shown, words, does));
}

function headElement(t, { row, reading }, words, does) {
  const { popup } = does;
  return h_flex().id("pr-head").h(HEAD_H).flex_none().pl(8).pr(8).gap(8).items_center().border_b(1).border_color(t.border)
    .child(iconButton("pr-back", "back", t, { title: words("prs.back"), onClick: (_e, cx) => popup.back(cx) }))
    .child(div().flex_none().text_color(t.muted).child(`${row.repo} #${row.number}`))
    .child(tip(div().id("pr-blockers-title").flex_1().min_w(0).truncate().font_semibold(), row.title, "pr-blockers-title").child(row.title))
    .child(iconButton("pr-refresh", "refresh", t, { title: words("prs.refresh"), busy: reading, onClick: (_e, cx) => { does.refresh(); cx.notify(); } }))
    .child(iconButton("pr-close", "x", t, { title: words("prs.close"), onClick: () => closeOverlay(popup.overlay) }));
}

function barElement(t, { row, tree, picks: { n }, copied }, words, does) {
  return h_flex().id("pr-blockers-bar").h(BAR_H).flex_none().px(PAD).gap(8).items_center().border_t(1).border_color(t.border)
    .when(Boolean(tree && !tree.current), (el) => el.child(button("pr-blockers-go", words("prs.go"), t, { title: words(tree.held ? "prs.goTerminal" : "prs.goSpace"), onClick: () => does.popup.goTo(row, tree) })))
    .child(spacer())
    .child(button("pr-blockers-copy", copied ? words("prs.copied") : [words("prs.copyFixes"), ...(n ? [n] : [])].join(" "), t, { kind: "primary", disabled: n === 0, onClick: (_e, cx) => does.copy(cx) }));
}

// Handlers hold a line's key and address, never the line: the app keeps them once the popup closed.
function lineElement(t, line, i, shown, words, does) {
  const { kind, key, height } = line;
  if (kind === "comment") return commentElement(t, line, words, does);
  if (kind === "note" || kind === "said") return saidElement(t, line, does);
  if (kind === "log") return logElement(t, line, shown.font, words, does);
  if (kind === "head") {
    return h_flex().id(`pr-blockers-head-${i}`).h(height).w_full().flex_none().px(PAD).gap(8).items_center()
      .child(div().flex_none().font_semibold().child(line.label))
      .child(div().flex_none().text_color(t.muted).child(line.count));
  }
  const row = h_flex().id(`pr-blocker-${i}`).h(height).w_full().flex_none().pl(PAD).pr(PAD).gap(6).items_center().cursor_pointer()
    .when(key === shown.on, (el) => lit(el, t)).hover((s) => s.bg(t.hover));
  if (kind === "more") {
    const { url } = line;
    return row.pl(COMMENT.indent).text_color(t.accent).on_click((_e, cx) => does.popup.openUrl(url, cx)).child(div().min_w(0).truncate().child(line.label));
  }
  const box = checkbox(`pr-pick-${i}`, !shown.out.has(key), t, { onClick: (_e, cx) => does.toggle(key, cx) });
  const { url } = kind === "check" ? line.check : line.thread;
  const see = div().size(COLUMNS.button).flex_none()
    .when(url !== null, (el) => el.child(iconButton(`pr-see-${i}`, "new-tab", t, { title: words(kind === "check" ? "prs.seeCheck" : "prs.seeThread"), size: COLUMNS.button, onClick: (_e, cx) => does.popup.openUrl(url, cx) })));
  const arrow = (open) => uiGlyph(open ? "chevron-down" : "chevron-right", { dark: darkLook(t.popover), size: ARROW }).text_color(t.muted);
  if (kind === "check") {
    const { check: { name }, open } = line, folds = open !== undefined;
    return row.on_click((_e, cx) => (folds ? does.unfold(key, !open, cx) : does.toggle(key, cx))).child(box)
      .child(folds ? div().id(`pr-fold-${i}`).size(ARROW).flex_none().child(arrow(open)) : div().size(ARROW).flex_none())
      .child(h_flex().w(ARROW).flex_none().justify_center().child(svg(CI_ICONS.fail).size(COLUMNS.ci).text_color(t[CI_COLORS.fail])))
      .child(tip(div().id(`pr-check-${i}`).flex_1().min_w(0).truncate(), name, `pr-check-${i}`).child(name)).child(see);
  }
  const { thread, open } = line, [{ author, text }] = thread.comments;
  return row.on_click((_e, cx) => does.unfold(key, !open, cx)).child(box)
    .child(arrow(open))
    // The end of a path tells more than its start.
    .child(tip(div().id(`pr-place-${i}`).flex_none().max_w(PLACE_W).overflow_hidden().whitespace_nowrap().text_ellipsis_start(), threadTip(thread, words), `pr-place-${i}`).child(placeText(thread)))
    .when(thread.outdated, (el) => el.child(div().id("pr-outdated").flex_none().px(5).rounded(4).border_1().border_color(t.border).text_size(SMALL).text_color(t.muted).child(words("prs.outdated"))))
    .child(div().id("pr-by").flex_none().max_w(WHO_W).truncate().text_size(SMALL).text_color(t.muted).child(`@${author}`))
    // Open, the words are right below.
    .child(div().id("pr-snippet").flex_1().min_w(0).truncate().text_color(t.muted).child(open ? "" : shownLine(text.slice(0, SNIPPET))))
    .child(see);
}

// An open check's annotation, or what else there is to say of it.
function saidElement(t, { kind, key, text, bad, busy }, does) {
  const color = bad ? t.ansi3 : kind === "note" ? t.foreground : t.muted;
  return h_flex().id(`pr-${kind === "note" ? "note" : "status"}-${key}`).w_full().flex_none().items_start().gap(6).pl(COMMENT.indent).pr(PAD).pb(COMMENT.end)
    .on_size_change((size, cx) => does.sized(key, size.height, cx))
    .when(Boolean(busy), (el) => el.child(h_flex().h(COMMENT.line).flex_none().items_center().child(svg(icon("spinner")).size(12).text_color(t.muted).spin(900))))
    .child(div().flex_1().min_w(0).whitespace_normal().text_size(COMMENT.text).line_height(COMMENT.line).text_color(color).child(text));
}

// The end of an open check's log, which ends with why it failed where the log says so.
function logElement(t, { key, runs, cut }, font, words, does) {
  return v_flex().id(`pr-log-${key}`).w_full().flex_none().pl(COMMENT.indent).pr(PAD).pb(COMMENT.end)
    .on_size_change((size, cx) => does.sized(key, size.height, cx))
    .child(v_flex().w_full().min_w(0).px(LOG.padX).py(LOG.padY).rounded(4).border_1().border_color(t.border).text_size(LOG.text).line_height(LOG.line)
      .when(cut, (el) => el.child(div().id("pr-log-cut").text_color(t.muted).child(words("prs.logCut"))))
      .children(runs.map(({ text, error }) => div().id(error ? "pr-log-error" : "pr-log-text").w_full().min_w(0).whitespace_normal()
        // An empty text would have no line of its own.
        .font_family(font ?? "JetBrains Mono").text_color(error ? t.ansi1 : t.foreground).child(text || " "))));
}

function commentElement(t, { key, comment: { author, text } }, words, does) {
  return v_flex().id(`pr-comment-${key}`).w_full().flex_none().pl(COMMENT.indent).pr(PAD).pb(COMMENT.end)
    .on_size_change((size, cx) => does.sized(key, size.height, cx))
    .child(div().h(COMMENT.author).flex_none().text_size(SMALL).font_semibold().text_color(t.muted).child(`@${author}`))
    .child(div().id("pr-said").w_full().min_w(0).whitespace_normal().text_size(COMMENT.text).line_height(COMMENT.line).when(!text, (el) => el.text_color(t.muted)).child(text || words("prs.noText")));
}
