// Agent popup: where the Active session's tokens went, in three tabs, This session, Today and
// Accounts, under a header naming the agent (props.view "agent-popup"). A press on an Agent item
// of the Status bar opens it right over the item (view-status-bar.js openPopup); Esc or a press
// outside closes it, as Herdr closes a popup. agent-popup-model.js decides what each part shows.
//
// This session runs the session helper (session-helper.js) on the session the bar followed when
// it opened (props.target), only while that tab shows: first from a timer, then again every
// REREAD_MS while the popup is open, one run at a time; a run answering after the popup closed is
// dropped. Today and Accounts run the usage index helper (usage-index.js) on this computer's
// account folders (agent-accounts.js, with the person's choices) only while one of them shows:
// again at once while the index is behind, then every USAGE_MS; Accounts also reads each Claude
// account's limits. When node can't run on this computer every tab is off and says why; the bar
// goes on without it.
//
// The session summary outlives the popup (agent-popup-model.js rememberSession), a failure does
// not: one opened again on the same session draws the summary from its first render and runs the summary once
// as soon as the tab shows, without the kept stamp, so its first run reads the records whole.
// Today's and Accounts' last good answer outlives it too (rememberUsage): the next popup draws it
// while the account folders chosen, the folders found and the local day are the same
// (agent-popup-model.js usageShown), and reads again as it would without it. That check runs on a
// draw, so one timer redraws at the drawn answer's ends (dayEnds), and the tick draws Accounts
// again when one of its cards changes by the clock (a reset, a forecast's time, the mod's local
// midnight under a reset's day words, or its values turning stale). A tab with nothing
// yet draws its parts' places as faint blocks until its first answer.
// props: { key, lang, tab, target, head, overlay }: tab the tab it opens on (agent-popup-model.js
// openingTab: This session without one; the Status bar's limits item opens Accounts, whose reads
// start from the first tick as after a press on its tab). The popup answers key with null when it
// closes.

import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex, Scrollbar } from "gpui-base";
import { exec, home, theme, window, settings, closeOverlay, knownAgents } from "herdr";
import { statusPort } from "../../../core/ports/status-port.js";
import { readSummary } from "../../../core/app/session-helper.js";
import { checkNode } from "../../../core/app/node-helper.js";
import { readAccounts } from "../../../core/app/agent-accounts.js";
import { readUsage, accountLimits, TODAY_ROWS } from "../../../core/app/usage-index.js";
import { usageIndexFile } from "../../out/app-files.js";
import { statusFolders } from "../panels/view-status-bar.js";
import { AGENT_POPUP, USAGE_SPANS, TOP_ROWS, sameBar, openingTab, agentTabs, stepTab, BAR_KEYS, chartLanes, startBar, walkedLane, walkedBar, stepBar, popupHead, headSummary, sessionModel, todayModel, accountsModel, nextRun, rememberSession, recallSession,
  usageShown, rememberUsage, recallUsage, forgetUsage, keptLimits, sameAccounts, sameFolders, nextMarksAsk, rememberMarks, agentMarks } from "../logic/agent-popup-model.js";
import { STATUS_ICONS, TONE_COLORS } from "../logic/status-face.js";
import { answerMenu, tip } from "../shared/ui.js";
import { spawnOrUndo } from "../logic/later.js";

// How often the popup looks whether a run is due, ms.
const TICK_MS = 1000;
// The parts' heights, px: a popup's height follows what it draws (docs/design.md 5).
const HEAD_H = 36, TABS_H = 30, MIX_H = 8, ROW_H = 16;
// A large number's row, and a small line under a name, px.
const STAT_H = 20, LABEL_H = 14;
// This session's chart: a row of bars a kind, px; the context's bar and its compaction mark.
const PEAK_H = 34, METER_BAR_H = 6, METER_MARK_H = 12;
// This session's lists: a row, and the time's column, wide enough for "12 days ago 20:58" in the
// small size (agent-popup-scene.test.mjs measures both languages), px.
const LIST_ROW_H = 18, TIME_W = 118;
// The cache reads' column beside the new tokens, px.
const READ_W = 170;
// Every tab's spacing, px: BLOCK_GAP between its blocks, TITLE_GAP under a block's title (and
// between This session's numbers and their small line), the rows of a list closer still. A line a
// tab doesn't have takes no place, so the room left over gathers at the bottom. The gaps are as
// wide as lets This session at its fullest fit the body, and Today at its fullest with the note
// over it (agent-popup-scene.test.mjs measures both languages).
const BLOCK_GAP = 10, TITLE_GAP = 4, ROW_GAP = 2;
// The Today tab's chart of days, px.
const DAYS_H = 44;
// A row of the Today tab's lists, px: room for a name and the start under it.
const ENTRY_H = 36;
// A day's bar other than today's is drawn this faint, today's whole and named in the axis.
const PAST_DAY = 0.45;
// The chart's column of row names and scales on the left, px: the scale fits "unrecorded" in the
// small size beside its right padding (agent-popup-scene.test.mjs).
const SCALE_W = 80;
// The small words of the chart's axis and of the mix's legend, px.
const SMALL = 11.5;
// A tab's box, px: every tab the same whichever is shown, so no label moves. The side padding lines
// the first label up with the header's text (PAD); the corners follow Herdr's menu rows' (7 px on
// 31 px) at this height.
const TAB_H = 22, TAB_PX = 8, TAB_RADIUS = 5;
// The Accounts tab, px. SECTION_GAP between the limits, the sums and the notes, CARD_TITLE_GAP
// under the limits' and the sums' titles. Each account's limits and the table of sums sit in a
// card: CARD_PX and CARD_PY inside a 1 px border with CARD_RADIUS corners, CARD_GAP between the
// accounts' cards.
const SECTION_GAP = 16, CARD_TITLE_GAP = 8, CARD_GAP = 7, CARD_PX = 11, CARD_PY = 6, CARD_RADIUS = 8;
// A card's first line: the agent's icon in a MARK_W box, the account, how old its values are, and
// the plan in a pill at the right end, CAP_GAP apart; CAP_BELOW over the window rows.
const CAP_H = 20, CAP_GAP = 9, CAP_BELOW = 4, MARK_W = 16, MARK_ICON = 14, PILL_PX = 8, PILL_RADIUS = 10;
// The circled "i" beside the limits' title, whose tooltip says how the forecasts are made.
const INFO_W = 13;
// A limit window's row: its name, a bar filling the room left, the share right-aligned, the words
// of running out when the forecast says so, and the reset, METER_GAP apart. Every column but the
// bar's is as wide in every row, so the shares and the resets line up across the cards: the name's
// fits "Weekly", the share's "100%", the reset's "12월 28일 06:56".
const METER_H = 20, METER_GAP = 12, LIMIT_NAME_W = 48, LIMIT_BAR_H = 6, LIMIT_PCT_W = 39, RESET_W = 92;
// A row of the table of sums, and its columns of spans, SUM_GAP apart; the model's name takes the rest.
const SUM_ROW_H = 26, SPAN_W = 82, SUM_GAP = 8;
// The Accounts tab's scrolling area's id, which its scrollbar shares.
const ACCOUNTS_ID = "agent-accounts-rows";
// The Accounts tab's columns of sums (agent-popup-model.js USAGE_SPANS), and what its skeleton
// draws: one account's two windows and a few models' rows of sums.
const USAGE_COLUMNS = USAGE_SPANS.length, SKELETON_WINDOWS = 2, SKELETON_MODELS = 3;
const BODY_H = AGENT_POPUP.height - HEAD_H - TABS_H;
const PAD = 14;
// The colors of the kinds (agent-popup-model.js FRESH_KINDS, the chart's rows), of a bar after a
// compaction, and of the cache kept.
const KIND_COLORS = { write: "accent", output: "ansi2", input: "ansi3" };
const MARK_COLOR = "ansi5";
const KEPT_COLOR = "ansi2";
// The words of a limit running out before its reset, in the warning color.
const OUT_COLOR = "ansi3";

export default class AgentPopup {
  init(p, cx) {
    this.key = p.key;
    this.overlay = p.overlay;
    this.target = p.target ?? { none: { key: "status.agent.noSession", args: {} } };
    this.head = p.head ?? null;
    this.tab = openingTab(p.tab);
    // The bar lit in the shown tab's chart (sameBar's), or null, and what lit it: "pointer" or "keys".
    this.bar = null;
    this.barBy = null;
    // Whether the keyboard walks the shown chart's bars (Tab) rather than the tabs, and the bar the
    // walk stands on (sameBar's). That one outlives the lit bar: the pointer leaving the chart
    // clears the lit bar, and the keys go on from the walk's.
    this.walking = false;
    this.walkAt = null;
    // What an earlier popup kept for this session, drawn at once and read again by the first run
    // (agent-popup-model.js nextRun). Its stamp is left behind: the stamp sees sub-agent records
    // only by count, total size and newest time, so a popup's first run reads the records whole,
    // and its later runs pass the stamp that run answered.
    const recalled = this.target.path ? recallSession(this.target) : null;
    this.kept = recalled ? { ...recalled, stamp: null } : null;
    this.recheck = { summary: Boolean(this.kept) };
    // The summary drawn from that, which the header leaves to the bar's head off This session
    // until this popup reads its own (agent-popup-model.js headSummary).
    this.recalledSummary = recalled?.summary ?? null;
    // The Today and Accounts tabs': the index's last answer, the account folders found that it was
    // run on, the Claude accounts' limits, and the account folders chosen that all three were read
    // for; recalled what an earlier popup left (recallUsage), drawn until this popup's own answer.
    this.usage = null;
    this.accounts = null;
    this.limits = null;
    this.folders = null;
    this.recalled = recallUsage();
    // The end of the day the Today and Accounts sums drawn are of (usage.ends), and the timer that
    // draws the tab again then (dayEnds).
    this.endsAt = null;
    this.endsTimer = null;
    // When a card the Accounts tab drew last changes by the clock alone (accountsModel's turn), or
    // null: the tick draws the tab again then, a read going on or not.
    this.turnAt = null;
    // Whether this popup asked Herdr for the agents' icons (askMarks).
    this.marksAsked = false;
    this.home = home();
    this.running = false;
    this.noNode = null;
    this.nodeKnown = false;
    this.closed = false;
    // this.wait: the copy's clock (main.js), the deadline of a helper's run.
    this.port = statusPort({ snapshot: window, exec, now: Date.now, settings: () => null, home: () => this.home, wait: this.wait ?? null });
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(0, (cx) => this.tick(cx));
    cx.timer.every(TICK_MS, (cx) => this.tick(cx));
  }

  tick(cx) {
    if (this.closed) return;
    // A clock moved forward past the end of the day drawn leaves its timer, set as a delay, to
    // ring late: the tick, which runs while a read goes too, draws the tab again in its place.
    if (this.endsAt !== null && this.port.now() >= this.endsAt) this.dayEnded(cx);
    // Once only: the draw it asks for sets the next turn, a clock set back included.
    if (this.turnAt !== null && this.port.now() >= this.turnAt) {
      this.turnAt = null;
      cx.notify();
    }
    this.followFolders();
    if (this.tab === "accounts" && !this.marksAsked) this.askMarks(cx);
    const run = nextRun(this, this.port.now());
    if (run === "node") this.spawn(cx, () => this.learnNode());
    else if (run === "summary") this.spawn(cx, () => this.summarize());
    else if (run === "usage") this.spawn(cx, (cx) => this.index(cx));
    else if (run === "limits") this.spawn(cx, () => this.readLimits());
  }

  // One run at a time; a task the host refuses leaves nothing running, and the next tick asks again.
  spawn(cx, work) {
    this.running = true;
    try {
      spawnOrUndo(cx, () => { this.running = false; }, async (cx) => {
        try { await work(cx); } finally { this.running = false; }
        if (!this.closed) cx.notify();
      });
    } catch { /* refused: nothing runs, and the next tick asks again */ }
  }

  // The icons Herdr's program table gives the agents (knownAgents' Program icon), asked once a
  // popup, when Accounts first shows: knownAgents checks the shell agents start in, which the other
  // tabs don't need. Until it answers, or when it fails, the names draw the icons an earlier popup
  // kept (agent-popup-model.js rememberMarks), else the model item's robot. A popup closed by
  // then keeps nothing, and an answer to an ask older than the one kept is dropped.
  askMarks(cx) {
    this.marksAsked = true;
    try {
      const ask = nextMarksAsk();
      spawnOrUndo(cx, () => {}, async (cx) => {
        let programs;
        try { programs = await knownAgents(); } catch { return; }
        if (this.closed) return;
        rememberMarks(programs, ask);
        if (!this.closed) cx.notify();
      });
    } catch { /* refused: the icons kept stay */ }
  }

  async learnNode() {
    const ran = await checkNode(this.port);
    if (this.closed || ran.why === "busy") return;
    this.nodeKnown = true;
    if (ran.why === "noNode") this.noNode = ran.msg;
  }

  async summarize() {
    this.recheck.summary = false;
    const next = await readSummary(this.port, this.target, this.kept);
    if (this.closed) return;
    this.kept = next;
    rememberSession(next);
    if (!this.target.on) {
      this.nodeKnown = true;
      if (next.why === "noNode") this.noNode = next.fail;
    }
  }

  // The account folders chosen changed since this popup's answers were read: they are dropped, so
  // the next run lists the folders again and reads the index anew.
  followFolders() {
    if ((this.accounts || this.usage) && !sameFolders(this.folders, statusFolders().folders)) {
      this.usage = null;
      this.accounts = null;
      this.limits = null;
      this.folders = null;
    }
  }

  // One run of the index helper, after the account folders when this popup hasn't listed them;
  // then the Claude accounts' limits when the Accounts tab shows, after the sums are drawn: their
  // read may take a while. A run while the tab has no sums to draw leaves the lent reading of the
  // index to the runs after it (usage-index.js readUsage's lend). A run whose folders were chosen
  // anew while it went is dropped. Folders found unlike those of the recalled answer drop it, from
  // the memory too, and draw the tab again at once: the index run after may take long or fail.
  async index(cx) {
    const asked = statusFolders().folders;
    const moved = () => this.closed || !sameFolders(statusFolders().folders, asked);
    if (!this.accounts) {
      const read = await readAccounts(this.port, this.home, asked);
      if (moved()) return;
      this.folders = asked;
      if (!read.ok) { this.usage = { at: this.port.now(), usage: this.usage?.usage ?? null, fail: read.msg, why: "failed" }; return; }
      if (this.recalled && !sameAccounts(this.recalled.accounts, read.accounts)) {
        forgetUsage(this.recalled);
        this.recalled = null;
        cx.notify();
      }
      this.accounts = read.accounts;
    }
    const accounts = this.accounts;
    const lend = Boolean(usageShown(this, asked, this.port.now()).usage?.usage);
    const next = await readUsage(this.port, usageIndexFile(), accounts, this.usage, { lend });
    if (moved() || this.accounts !== accounts) return;
    this.usage = next;
    this.nodeKnown = true;
    if (next.why === "noNode") { this.noNode = next.fail; return; }
    rememberUsage({ folders: asked, accounts, usage: next, limits: this.limits });
    if (this.tab !== "accounts") return;
    cx.notify();
    await this.readLimits();
  }

  // The first read of a popup stands on the limits an earlier popup kept, so one that fails
  // keeps them: its reason shows in this popup only (rememberUsage drops it).
  async readLimits() {
    const accounts = this.accounts, folders = this.folders;
    const before = this.limits ?? keptLimits(folders, accounts);
    const limits = await accountLimits(this.port, this.home, accounts, before, this.port.now());
    if (this.closed || this.accounts !== accounts) return;
    this.limits = limits;
    rememberUsage({ folders, accounts, usage: this.usage, limits });
  }

  pick(id, cx) {
    if (this.noNode || id === this.tab) return;
    this.tab = id;
    this.bar = null;
    this.walking = false;
    this.walkAt = null;
    cx.notify();
    this.tick(cx);
  }

  // The pointer came onto a bar (Today: its index; This session: { row, i }) or left the chart
  // (null): drawn again only when that changes, so resting on a bar draws nothing.
  // The pointer owns the bar it is on even when the keys lit that one already, so ending the walk
  // leaves it lit; the walk goes on from it.
  point(bar, cx) {
    this.barBy = "pointer";
    if (this.walking && bar !== null) this.walkAt = bar;
    if (sameBar(this.bar, bar)) return;
    this.bar = bar;
    cx.notify();
  }

  // A key on the popup, other than Esc (Herdr's overlay.close takes that first and closes it).
  // ←/→ move between the tabs; Tab walks the shown chart's bars, where ←/→, Home/End and ↑/↓ move
  // the lit bar, until Tab or Shift-Tab again. A key with a modifier is another keystroke and none
  // of these. lanes: chartLanes of the body drawn; tabs: agentTabs drawn. Whether it took the key.
  keyDown(keystroke, lanes, tabs, cx) {
    if (keystroke === "tab" || keystroke === "shift-tab") {
      if (this.walking) {
        this.walking = false;
        this.walkAt = null;
        if (this.barBy === "keys") this.bar = null;
      } else {
        if (keystroke === "shift-tab" || lanes.length === 0) return false;
        this.walking = true;
        this.bar = startBar(lanes);
        this.walkAt = this.bar;
        this.barBy = "keys";
      }
      cx.notify();
      return true;
    }
    if (this.walking && BAR_KEYS.includes(keystroke)) {
      const next = stepBar(lanes, this.walkAt, keystroke);
      this.walkAt = next;
      if (!sameBar(next, this.bar)) {
        this.bar = next;
        this.barBy = "keys";
        cx.notify();
      }
      return true;
    }
    if (keystroke !== "left" && keystroke !== "right") return false;
    const id = stepTab(tabs, keystroke === "left" ? -1 : 1);
    if (id !== null) this.pick(id, cx);
    return true;
  }

  // The sums drawn are of the day the helper read them on: when that day ends the tab is drawn
  // again, as usageShown no longer draws them as today's, rather than waiting for a run that may
  // be going still. One timer for the day drawn last. The timer forgets the day it was set for when
  // it rings: a clock set back makes it ring before that day ends, and the draw it asks for then
  // sets it again for the rest.
  dayEnds(cx, usage, now) {
    const ends = usage?.usage?.ends ?? null;
    if (ends === null || ends === this.endsAt) return;
    this.endsAt = ends;
    this.endsTimer?.cancel?.();
    try {
      this.endsTimer = cx.timer.after(Math.max(0, ends - now), (cx) => { this.endsTimer = null; this.dayEnded(cx); });
    } catch { this.endsAt = null; this.endsTimer = null; }
  }

  // The day drawn ended (its timer rang, or a tick found the clock past it): the tab is drawn again.
  dayEnded(cx) {
    this.endsTimer?.cancel?.();
    this.endsTimer = null;
    this.endsAt = null;
    if (!this.closed) cx.notify();
  }

  close() {
    this.closed = true;
    this.endsTimer?.cancel?.();
    this.endsTimer = null;
    answerMenu(this.bus, this.key, null);
    this.kept = null;
    this.usage = null;
    this.accounts = null;
    this.limits = null;
    this.recalled = null;
    this.recalledSummary = null;
  }

  render(cx) {
    const t = this.t;
    const now = this.port.now();
    const shown = this.tab === "session" ? null : usageShown(this, statusFolders().folders, now);
    if (shown && cx) this.dayEnds(cx, shown.usage, now);
    const bodyOf = () => (this.tab === "session" ? sessionModel({ noNode: this.noNode, none: this.target.none ?? null, kept: this.kept, bar: this.bar }, t, now)
      : this.tab === "today" ? todayModel({ noNode: this.noNode, usage: shown.usage, bar: this.bar, home: this.home }, t, now)
        : accountsModel({ noNode: this.noNode, usage: shown.usage, limits: shown.limits, home: this.home }, t, this.port.now()));
    let body = bodyOf();
    // A tab drawn without bars (its first read, a failure, a chart of none) ends the walk, and the
    // bar the keys lit goes with it, so the next summary doesn't light it with no pointer there.
    // While the walk goes on, a summary of fewer bars brings its bar back into its row.
    const lanes = chartLanes(body);
    if (lanes.length === 0) {
      this.walking = false;
      this.walkAt = null;
      if (this.barBy === "keys") this.bar = null;
    } else if (this.walking) {
      this.walkAt = walkedBar(lanes, this.walkAt);
      if (this.barBy === "keys" && !sameBar(this.walkAt, this.bar)) {
        this.bar = this.walkAt;
        body = bodyOf();
      }
    }
    this.turnAt = this.tab === "accounts" || this.tab === "session" ? body.turn ?? null : null;
    const summary = headSummary({ tab: this.tab, summary: this.kept?.summary ?? null, recalled: this.recalledSummary });
    const walk = this.walking ? lanes[walkedLane(lanes, this.walkAt)].row : undefined;
    const model = { head: popupHead(this.head, summary, t), icon: this.head, tabs: agentTabs(this.tab, this.noNode, t), body, marks: agentMarks(), walk };
    return agentPopupElement(theme(), model, settings()?.font_family, (id, cx) => this.pick(id, cx), (bar, cx) => this.point(bar, cx))
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") {
          closeOverlay(this.overlay);
          cx.stop_propagation();
          return;
        }
        if (this.keyDown(e.keystroke, lanes, model.tabs, cx)) cx.stop_propagation();
      });
  }
}

// The popup for a model ({ head, icon, tabs, body, marks, walk }: agent-popup-model.js popupHead,
// agentTabs, and sessionModel, todayModel or accountsModel; icon the bar's head, for the agent's
// icon; marks agentMarks', the agents' icons for Accounts, absent for none; walk, while the keyboard
// walks the chart, the lane it is on: This session's kind, null for Today's days; absent when it doesn't). pick(id, cx): a press on a tab that
// is not off. point(bar, cx): the pointer came onto a chart's bar (its index) or left the chart (null).
export function agentPopupElement(t, model, font, pick, point = () => {}) {
  return v_flex().id("agent-popup").w(AGENT_POPUP.width).h(AGENT_POPUP.height).overflow_hidden().bg(t.popover).text_color(t.foreground).text_size(12.8)
    .child(headElement(t, model.head, model.icon, font))
    .child(tabsElement(t, model.tabs, pick))
    .child(bodyElement(t, model.body, font, point, model.marks ?? {}, model.walk));
}

function headElement(t, head, icon, font) {
  const own = icon?.icon;
  const mark = own && !icon.tint ? image(own).size(14).flex_none() : svg(own ?? STATUS_ICONS.model).size(14).flex_none().text_color(t.ansi5 ?? t.muted);
  return h_flex().id("agent-popup-head").h(HEAD_H).flex_none().px(PAD).gap(8).items_center().border_b(1).border_color(t.border)
    .child(mark)
    .child(div().flex_none().font_semibold().child(head.title))
    .when(Boolean(head.detail), (el) => el.child(div().flex_none().text_color(t.muted).child(head.detail)))
    .child(div().flex_1())
    .when(Boolean(head.total), (el) => el.child((head.tip ? tip(div(), head.tip, "agent-popup-total") : div().id("agent-popup-total")).flex_none().font_family(font ?? "JetBrains Mono").child(head.total)));
}

// The tab shown on the selected background, as Herdr's menus mark their row; the others in muted
// text, lit under the pointer. The line under the row stays: with no line under the tab shown, it
// is what parts the tabs from the body.
function tabsElement(t, tabs, pick) {
  return h_flex().id("agent-popup-tabs").role("tab_list").h(TABS_H).flex_none().px(PAD - TAB_PX).gap(2).items_center().border_b(1).border_color(t.border)
    .children(tabs.map((tab) => h_flex().id("agent-tab-" + tab.id).role("tab").aria_selected(tab.on).h(TAB_H).px(TAB_PX).rounded(TAB_RADIUS).items_center().flex_none()
      .text_color(tab.on ? t.foreground : t.muted)
      .when(tab.on, (el) => el.bg(t.selected))
      .when(tab.off, (el) => el.opacity(0.5).disabled(true))
      .when(!tab.off && !tab.on, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); pick(tab.id, cx); }))
      .child(tab.label)));
}

function bodyElement(t, body, font, point, marks, walk) {
  if (body.kind === "line") {
    return v_flex().id("agent-popup-line").h(BODY_H).flex_none().px(PAD).items_center().justify_center().text_color(t.muted)
      .when(body.dim, (el) => el.opacity(0.8))
      .child(div().text_center().child(body.text));
  }
  if (body.kind === "skeleton") return skeletonElement(t, body);
  if (body.kind === "today") return todayElement(t, body, font, point, walk);
  if (body.kind === "accounts") return accountsElement(t, body, font, marks);
  // The note (a failed rerun) comes first, in the warning color, its reason in its tooltip. Then
  // the context and the cache side by side, the new tokens beside the cache's reads, the chart,
  // and the two lists side by side.
  return v_flex().id("agent-popup-body").h(BODY_H).flex_none().px(PAD).py(10).gap(BLOCK_GAP).overflow_hidden()
    .when(Boolean(body.note), (el) => el.child(tip(warnElement(t, "agent-note", body.note.text), body.note.tip, "agent-note")))
    .child(h_flex().id("agent-session-top").flex_none().items_start().min_w(0)
      .child(contextElement(t, body.context, font))
      .child(cacheElement(t, body.cache)))
    .child(mixRow(t, body.fresh, body.read, font))
    .child(sessionChart(t, body.chart, font, point, walk))
    .child(h_flex().id("agent-session-lists").flex_none().gap(PAD).items_start().min_w(0)
      .children(body.lists.map((list) => sessionList(t, list, font))));
}

// A part's title line: the title semibold and a circled "i", the whole line holding the tooltip;
// right: small muted words at the right end, or null.
function titleLine(t, id, title, tipText, right, height = ROW_H) {
  return tip(h_flex().h(height).flex_none().gap(6).items_center().min_w(0), tipText, id + "~title")
    .child(div().flex_none().font_semibold().child(title))
    .child(infoMark(t, id + "-info"))
    .child(div().flex_1())
    .when(Boolean(right), (el) => el.child(div().id(id + "-right").flex_initial().min_w(0).truncate().text_size(SMALL).text_color(t.muted).child(right)));
}

// A bar of share filled, the compaction point's mark across it when there is one: the track is cut
// at the mark, each side filled as far as the share reaches into it.
function meterElement(t, id, share, mark) {
  const track = (fill) => div().h(METER_BAR_H).rounded(3).overflow_hidden().bg(t.border)
    .when(fill > 0, (el) => el.child(div().h(METER_BAR_H).w(Math.round(Math.min(1, fill) * 1000) / 10 + "%").bg(t.accent)));
  const row = h_flex().id(id).flex_1().min_w(0).h(METER_MARK_H).items_center();
  if (mark === null || mark <= 0) return row.child(track(share).w_full());
  return row
    .child(track(share / mark).w(Math.round(mark * 1000) / 10 + "%").flex_none())
    .child(div().id(id + "-mark").w(2).h(METER_MARK_H).flex_none().bg(t.foreground))
    .when(mark < 1, (el) => el.child(track((share - mark) / (1 - mark)).flex_1().min_w(0)));
}

// The context: its title with how far it is to the compaction point; under it the tokens sent
// large, the window muted, and the bar.
function contextElement(t, c, font) {
  return v_flex().id("agent-context").flex_1().min_w(0).gap(TITLE_GAP).pr(PAD)
    .child(titleLine(t, "agent-context", c.title, c.tip, c.right))
    .child(h_flex().h(STAT_H).flex_none().gap(8).items_center().min_w(0)
      .child(div().id("agent-context-used").flex_none().text_size(17).font_semibold().font_family(font ?? "JetBrains Mono").child(c.used))
      .when(Boolean(c.of), (el) => el.child(div().id("agent-context-of").flex_none().text_color(t.muted).font_family(font ?? "JetBrains Mono").child(c.of)))
      .when(c.share !== null, (el) => el.child(meterElement(t, "agent-context-bar", c.share, c.mark))));
}

// The prompt cache: its title with the input hits; under it whether it is kept, in the kept color,
// the warning color once it expired, muted when not known, with the minutes left.
function cacheElement(t, c) {
  const color = c.state === "kept" ? t[KEPT_COLOR] ?? t.foreground : c.state === "cold" ? t[OUT_COLOR] ?? t.foreground : t.muted;
  return v_flex().id("agent-cache").flex_1().min_w(0).gap(TITLE_GAP).pl(PAD).border_l(1).border_color(t.border)
    .child(titleLine(t, "agent-cache", c.title, c.tip, c.hits))
    .child(h_flex().h(STAT_H).flex_none().gap(6).items_center().min_w(0)
      .child(div().id("agent-cache-state").flex_none().font_semibold().text_color(color).child(c.text))
      .when(Boolean(c.left), (el) => el.child(div().flex_none().text_color(t.muted).child("·"))
        .child(div().id("agent-cache-left").flex_initial().min_w(0).truncate().child(c.left))));
}

// The new tokens large in the accent, the band of their kinds, and a dot of each kind's color with
// its name and tokens (the words carry what the color shows); beside them the cache's reads with
// their share of every token.
function mixRow(t, fresh, read, font) {
  const color = (kind) => t[KIND_COLORS[kind]] ?? t.accent;
  return h_flex().id("agent-mix").flex_none().items_start().min_w(0)
    .child(v_flex().id("agent-fresh").flex_1().min_w(0).gap(TITLE_GAP).pr(PAD)
      .child(tip(h_flex().h(STAT_H).flex_none().gap(8).items_center().min_w(0), fresh.tip, "agent-fresh~title")
        .child(div().flex_none().font_semibold().child(fresh.title))
        .child(div().id("agent-fresh-total").flex_none().text_size(17).font_semibold().font_family(font ?? "JetBrains Mono").text_color(t.accent).child(fresh.total))
        .child(infoMark(t, "agent-fresh-info")))
      .child(h_flex().id("agent-fresh-band").h(MIX_H).w_full().flex_none().rounded(3).overflow_hidden().bg(t.border)
        .children(fresh.parts.filter((part) => part.share > 0).map((part) => div().id("agent-fresh-band-" + part.kind).h(MIX_H)
          .w(Math.max(0.5, Math.round(part.share * 1000) / 10) + "%").bg(color(part.kind)))))
      .child(h_flex().id("agent-fresh-legend").h(ROW_H).flex_none().gap(12).items_center().min_w(0)
        .children(fresh.parts.map((part, i) => h_flex().id("agent-fresh-part-" + part.kind).flex_1().min_w(0).gap(6).items_center().text_size(SMALL)
          .when(i === fresh.parts.length - 1, (el) => el.justify_end())
          .child(div().size(8).flex_none().rounded(4).when(part.known, (el) => el.bg(color(part.kind))).when(!part.known, (el) => el.border(1).border_color(t.muted)))
          .child(div().flex_initial().min_w(0).truncate().child(part.name))
          .child(div().flex_none().font_family(font ?? "JetBrains Mono").when(!part.known, (el) => el.text_color(t.muted)).child(part.value))))))
    .child(v_flex().id("agent-read").w(READ_W).flex_none().gap(TITLE_GAP).pl(PAD).border_l(1).border_color(t.border)
      .child(tip(h_flex().h(STAT_H).flex_none().items_center(), read.tip, "agent-read~title").child(div().flex_none().font_semibold().child(read.title)))
      .child(h_flex().h(MIX_H + TITLE_GAP + ROW_H).flex_none().gap(8).items_center().min_w(0)
        .child(div().id("agent-read-value").flex_none().text_size(17).font_semibold().font_family(font ?? "JetBrains Mono").when(!read.share, (el) => el.text_color(t.muted)).child(read.value))
        .when(Boolean(read.share), (el) => el.child(div().id("agent-read-share").flex_initial().min_w(0).truncate().text_size(SMALL).text_color(t.muted).child(read.share)))));
}

// The head: the requests and how many a bar holds, with the circled "i" of how to read the rows,
// the sub-agents' tokens apart, and at the right the compactions' legend (a square of the mark's
// color with the words). Under it a row of bars a kind, its name and scale on the left, each bar
// in a column as tall as the row that the pointer reads; under them the axis.
function sessionChart(t, chart, font, point, walk) {
  const mark = t[MARK_COLOR] ?? t.accent;
  return v_flex().id("agent-chart").flex_none().gap(TITLE_GAP)
    .child(h_flex().id("agent-chart-head").h(ROW_H).flex_none().gap(8).items_center().min_w(0)
      .child(tip(h_flex().flex_initial().min_w(0).gap(8).items_center(), chart.tip, "agent-chart~title")
        .child(div().flex_none().font_semibold().child(chart.title))
        .when(Boolean(chart.note), (el) => el.child(div().id("agent-chart-per").flex_initial().min_w(0).truncate().text_size(SMALL).text_color(t.muted).child(chart.note)))
        .child(infoMark(t, "agent-chart-info")))
      .when(Boolean(chart.sub), (el) => el.child(tip(div(), chart.subTip, "agent-chart-sub").flex_initial().min_w(0).truncate().text_size(SMALL).text_color(t.muted).child(chart.sub)))
      .child(div().flex_1())
      .when(Boolean(chart.legend), (el) => el.child(tip(h_flex(), chart.legendTip, "agent-chart-legend").flex_none().gap(4).items_center().text_size(SMALL)
        .child(div().id("agent-legend-mark").size(8).flex_none().rounded(1).bg(mark))
        .child(div().flex_none().child(chart.legend)))))
    .child(v_flex().flex_none().gap(2)
      .children(chart.rows.map((row) => peakRow(t, row, font, point, mark, walk === row.kind)))
      .child(axisElement(t, "agent-chart-axis", chart.axis, SCALE_W)));
}

function peakRow(t, row, font, point, mark, walked) {
  const color = t[KIND_COLORS[row.kind]] ?? t.accent;
  return h_flex().id("agent-row-" + row.kind).h(PEAK_H).flex_none().items_end().min_w(0)
    .child(v_flex().id("agent-scale-" + row.kind).w(SCALE_W).h(PEAK_H).flex_none().pr(6).justify_center()
      .child(div().h(ROW_H).flex_none().truncate().child(row.label))
      .child(div().id("agent-scale-value-" + row.kind).h(LABEL_H).flex_none().truncate().text_size(SMALL).text_color(t.muted).font_family(font ?? "JetBrains Mono").child(row.scale)))
    .child(h_flex().id("agent-bars-" + row.kind).flex_1().min_w(0).h(PEAK_H).gap(1).items_end()
      .on_hover((over, cx) => { if (!over) point(null, cx); })
      .children(row.bars.map((bar, i) => v_flex().id("agent-col-" + row.kind + "-" + i).flex_1().min_w(0).h(PEAK_H).justify_end().rounded(1)
        .when(bar.on, (el) => el.bg(t.hover))
        .on_hover((over, cx) => { if (over) point({ row: row.kind, i }, cx); })
        .child(div().id("agent-bar-" + row.kind + "-" + i).h(Math.max(1, Math.round(bar.share * PEAK_H))).w_full().rounded(1).bg(bar.marked ? mark : color))))
      .when(walked, (el) => el.relative().child(walkFrame(t))));
}

// The frame around the bars the keyboard walks. Laid over them rather than as their border, so the
// bars keep their place and the tab its height when the walk starts and ends.
const walkFrame = (t) => div().id("agent-chart-walk").absolute().inset_0().rounded(2).border(1).border_color(t.accent);

// A list: its title semibold with how many rows it shows, what it ranks by in its tooltip; then a
// card of rows: the time muted, the reason (after a compaction in the mark's color) or a bar of the
// share of the first row, and the tokens at the right; the row in full in its tooltip. A list
// without rows says why in the card.
function sessionList(t, list, font) {
  const id = "agent-list-" + list.kind;
  const mark = t[MARK_COLOR] ?? t.accent;
  const color = t[KIND_COLORS[list.kind]] ?? t.accent;
  return v_flex().id(id).flex_1().min_w(0).gap(TITLE_GAP)
    .child(tip(h_flex().h(ROW_H).flex_none().gap(8).items_center().min_w(0), list.tip, id + "~title")
      .child(div().flex_none().font_semibold().child(list.title))
      .child(div().flex_initial().min_w(0).truncate().text_size(SMALL).text_color(t.muted).child(list.count)))
    .child(card(t, v_flex().id(id + "-card")).min_w(0).gap(ROW_GAP)
      .when(Boolean(list.empty), (el) => el.child(div().id(id + "-empty").h(LIST_ROW_H).flex_none().truncate().text_color(t.muted).child(list.empty)))
      .children(list.rows.map((row, i) => tip(h_flex().h(LIST_ROW_H).flex_none().gap(8).items_center().min_w(0), row.tip, id + "-" + i)
        .child(div().id(id + "-time-" + i).w(TIME_W).flex_none().truncate().text_size(SMALL).text_color(t.muted).font_family(font ?? "JetBrains Mono").child(row.time))
        .child(row.share === null
          ? div().id(id + "-why-" + i).flex_1().min_w(0).truncate().text_size(SMALL).when(row.after, (el) => el.text_color(mark)).child(row.why)
          : div().id(id + "-meter-" + i).flex_1().min_w(0).h(METER_BAR_H).rounded(3).overflow_hidden().bg(t.border)
            .child(div().h(METER_BAR_H).w(Math.round(row.share * 1000) / 10 + "%").rounded(3).bg(color)))
        .child(div().id(id + "-tokens-" + i).flex_none().font_family(font ?? "JetBrains Mono").child(row.right)))));
}

// ---- Before a tab's first answer: its parts' places at the sizes the parts take, as faint
// blocks that don't move (no pulse: a timer and a draw per frame for a wait of a second or so).
// No words, the first row included: the blocks alone say that something is on its way.

// A text row's faint bar: 8 px tall in a row of ROW_H.
function faintRow(t, width) {
  return h_flex().h(ROW_H).flex_none().items_center()
    .child(div().h(8).w(width).flex_none().rounded(4).bg(t.border));
}
const NAME_BARS = [150, 110, 170, 96, 130, 120];

function skeletonElement(t, body) {
  const frame = v_flex().id("agent-popup-skeleton").h(BODY_H).flex_none().py(10).overflow_hidden();
  if (body.shape === "today") {
    // The head line, the days and their axis, then the two lists' titles and cards of TODAY_ROWS
    // rows, each as tall as the part it stands for.
    const faintCard = (i) => v_flex().flex_1().min_w(0).gap(CARD_TITLE_GAP)
      .child(faintRow(t, 96))
      .child(card(t, v_flex()).min_w(0).children(Array.from({ length: TODAY_ROWS }, (_, j) => h_flex().h(ENTRY_H).flex_none().gap(8).items_center().min_w(0)
        .child(div().flex_1().min_w(0).child(div().h(8).w(NAME_BARS[(i + j) % NAME_BARS.length]).max_w_full().rounded(4).bg(t.border)))
        .child(div().h(8).w(36).flex_none().rounded(4).bg(t.border)))));
    return frame.px(PAD).gap(BLOCK_GAP)
      .child(v_flex().flex_none().gap(TITLE_GAP)
        .child(h_flex().h(STAT_H).flex_none().items_center().child(div().h(12).w(160).flex_none().rounded(4).bg(t.border)))
        .child(v_flex().flex_none().gap(2)
          .child(div().h(DAYS_H).flex_none().rounded(2).bg(t.border))
          .child(faintRow(t, 0))))
      .child(h_flex().flex_none().gap(PAD).items_start().child(faintCard(0)).child(faintCard(3)));
  }
  if (body.shape === "accounts") {
    // Each part as tall as the part it stands for: the limits' title and one account's card of
    // SKELETON_WINDOWS windows, the sums' title and the models' table of SKELETON_MODELS rows.
    const bar = (width) => div().h(8).w(width).max_w_full().rounded(4).bg(t.border);
    const right = (width, w) => div().w(w).flex_none().flex().justify_end().child(bar(width));
    const sums = (width) => h_flex().h(SUM_ROW_H).flex_none().gap(SUM_GAP).items_center().min_w(0)
      .child(div().flex_1().min_w(0).child(bar(width)))
      .children(Array.from({ length: USAGE_COLUMNS }, () => right(44, SPAN_W)));
    return frame.px(PAD).gap(SECTION_GAP)
      .child(v_flex().id("agent-skeleton-limits").flex_none().gap(CARD_TITLE_GAP)
        .child(faintRow(t, 64))
        .child(card(t, v_flex()).gap(CAP_BELOW)
          .child(h_flex().h(CAP_H).flex_none().gap(CAP_GAP).items_center().min_w(0)
            .child(div().size(MARK_W).flex_none().rounded(4).bg(t.border))
            .child(bar(NAME_BARS[0]))
            .child(div().flex_1())
            .child(bar(40)))
          .child(v_flex().flex_none().children(Array.from({ length: SKELETON_WINDOWS }, (_, i) => h_flex().id("agent-skeleton-limit-" + i).h(METER_H).flex_none().gap(METER_GAP).items_center()
            .child(div().w(LIMIT_NAME_W).flex_none().child(bar(32)))
            .child(div().flex_1().min_w(0).h(LIMIT_BAR_H).rounded(3).bg(t.border))
            .child(right(28, LIMIT_PCT_W))
            .child(right(60, RESET_W)))))))
      .child(v_flex().id("agent-skeleton-table").flex_none().gap(CARD_TITLE_GAP)
        .child(h_flex().h(ROW_H).flex_none().items_center().min_w(0).child(bar(120)))
        .child(card(t, v_flex())
          .child(sums(48))
          .children(Array.from({ length: SKELETON_MODELS }, (_, i) => sums(NAME_BARS[i])))));
  }
  // The summary's shape, each part as tall as the part it stands for: the context and the cache,
  // the new tokens and the cache's reads, the chart's two rows and its axis, and the two lists of
  // TOP_ROWS rows.
  const large = (width) => h_flex().h(STAT_H).flex_none().items_center().child(div().h(12).w(width).flex_none().rounded(4).bg(t.border));
  const faintCard = () => v_flex().flex_1().min_w(0).gap(TITLE_GAP)
    .child(faintRow(t, 96))
    .child(card(t, v_flex()).min_w(0).gap(ROW_GAP).children(Array.from({ length: TOP_ROWS }, (_, i) => h_flex().h(LIST_ROW_H).flex_none().gap(8).items_center().min_w(0)
      .child(div().flex_1().min_w(0).child(div().h(8).w(NAME_BARS[i % NAME_BARS.length]).max_w_full().rounded(4).bg(t.border)))
      .child(div().h(8).w(36).flex_none().rounded(4).bg(t.border)))));
  return frame.px(PAD).gap(BLOCK_GAP)
    .child(h_flex().id("agent-skeleton-top").flex_none().gap(PAD).items_start()
      .children([180, 140].map((width) => v_flex().flex_1().min_w(0).gap(TITLE_GAP).child(faintRow(t, 96)).child(large(width)))))
    .child(h_flex().id("agent-skeleton-mix").flex_none().gap(PAD).items_start()
      .child(v_flex().flex_1().min_w(0).gap(TITLE_GAP).child(large(120)).child(div().h(MIX_H).flex_none().rounded(3).bg(t.border)).child(faintRow(t, 300)))
      .child(v_flex().w(READ_W).flex_none().gap(TITLE_GAP).child(large(72)).child(h_flex().h(MIX_H + TITLE_GAP + ROW_H).flex_none().items_center().child(div().h(12).w(96).flex_none().rounded(4).bg(t.border)))))
    .child(v_flex().flex_none().gap(TITLE_GAP)
      .child(faintRow(t, 160))
      .child(v_flex().flex_none().gap(2)
        .child(div().id("agent-skeleton-chart").h(PEAK_H).flex_none().ml(SCALE_W).rounded(2).bg(t.border))
        .child(div().h(PEAK_H).flex_none().ml(SCALE_W).rounded(2).bg(t.border))
        .child(faintRow(t, 0))))
    .child(h_flex().id("agent-skeleton-lists").flex_none().gap(PAD).items_start().child(faintCard()).child(faintCard()));
}

function noteElement(t, id, note) {
  return div().id(id).h(ROW_H).flex_none().truncate().text_color(t.muted).child(note);
}

// The day's head line: Today with its tokens large and a circled "i" whose tooltip says what is
// counted and the dollars; at the right the average of the days before. Under it a bar a day,
// today's whole and the others faint, each in a column as tall as the chart that the pointer reads,
// a day with nothing a blank; under them the first day's word with a circled "i" saying what a
// blank means, and today's, or the day under the pointer read out. Then the projects and the
// sessions side by side.
function todayElement(t, body, font, point, walk) {
  const { chart } = body;
  return v_flex().id("agent-today").h(BODY_H).flex_none().px(PAD).py(10).gap(BLOCK_GAP).overflow_hidden()
    .when(Boolean(body.note), (el) => el.child(tip(warnElement(t, "agent-usage-note", body.note), body.noteTip, "agent-usage-note")))
    .child(v_flex().id("agent-today-head").flex_none().gap(TITLE_GAP)
      .child(todayLine(t, body, font))
      .child(v_flex().id("agent-today-chart").flex_none().gap(2)
        .child(h_flex().id("agent-days").h(DAYS_H).flex_none().gap(2).items_end()
          .on_hover((over, cx) => { if (!over) point(null, cx); })
          .children(chart.bars.map((bar, i) => v_flex().id("agent-daycol-" + i).flex_1().min_w(0).h(DAYS_H).justify_end().rounded(1)
            .when(bar.on, (el) => el.bg(t.hover))
            .on_hover((over, cx) => { if (over) point(i, cx); })
            .when(!bar.empty, (el) => el.child(div().id("agent-day-" + i).h(Math.max(1, Math.round(bar.share * DAYS_H))).w_full().rounded(1).bg(t.accent)
              .when(!bar.today, (day) => day.opacity(PAST_DAY))))))
          .when(walk === null, (el) => el.relative().child(walkFrame(t))))
        .child(todayAxis(t, chart))))
    .when(body.projects.rows.length > 0 || body.sessions.rows.length > 0, (el) => el.child(h_flex().id("agent-today-lists").flex_none().gap(PAD).items_start()
      .child(todayList(t, "agent-projects", body.projects, font))
      .child(todayList(t, "agent-sessions", body.sessions, font))));
}

// The head line: the value large in the accent for tokens, in the text color for no use, muted
// when today's use isn't known.
function todayLine(t, body, font) {
  const { today, average } = body;
  const color = today.state === "tokens" ? t.accent : today.state === "none" ? t.foreground : t.muted;
  return h_flex().id("agent-today-line").h(STAT_H).flex_none().gap(8).items_center().min_w(0)
    .child(tip(h_flex().flex_none().gap(8).items_center(), today.tip, "agent-today-tip")
      .child(div().flex_none().font_semibold().child(today.label))
      .child(div().id("agent-today-total").flex_none().text_size(17).font_semibold().text_color(color)
        .when(today.state === "tokens", (el) => el.font_family(font ?? "JetBrains Mono")).child(today.value))
      .child(infoMark(t, "agent-today-info")))
    .child(div().flex_1())
    .when(Boolean(average), (el) => el.child(tip(h_flex().flex_initial().min_w(0).gap(8).items_center(), average.tip, "agent-today-average")
      .child(div().flex_initial().min_w(0).truncate().text_color(t.muted).child(average.label))
      .child(div().id("agent-today-mean").flex_none().font_family(font ?? "JetBrains Mono").child(average.value))));
}

// Under the days: the first day's word with the circled "i" of what a blank means, and today's at
// the right; or the day under the pointer read out.
function todayAxis(t, chart) {
  const id = "agent-today-axis";
  const row = h_flex().id(id).h(ROW_H).flex_none().gap(8).items_center().min_w(0).text_size(SMALL).text_color(t.muted);
  if (chart.axis.text) return row.child(div().id(id + "-read").min_w(0).truncate().text_color(t.foreground).child(chart.axis.text));
  return row
    .child(tip(h_flex().flex_none().gap(6).items_center(), chart.tip, id + "-from")
      .child(div().flex_none().child(chart.axis.from))
      .child(infoMark(t, "agent-today-blank")))
    .child(div().flex_1())
    .child(div().id(id + "-to").flex_none().child(chart.axis.to));
}

// A list of today: its title semibold with how many rows show, the total in its tooltip; then a
// card of rows, each its name (the folder's part before it faint), the agent's short name when the
// row has one, its start under the name when the row has one, and its tokens at the right; the row
// in full in its tooltip.
function todayList(t, id, list, font) {
  return v_flex().id(id).flex_1().min_w(0).gap(CARD_TITLE_GAP)
    .child(tip(h_flex().h(ROW_H).flex_none().gap(8).items_center().min_w(0), list.tip, id + "~title")
      .child(div().flex_none().font_semibold().child(list.title))
      .child(div().flex_initial().min_w(0).truncate().text_size(SMALL).text_color(t.muted).child(list.count)))
    .child(card(t, v_flex().id(id + "-card")).min_w(0)
      .children(list.rows.map((row, i) => tip(h_flex().h(ENTRY_H).flex_none().gap(8).items_center().min_w(0).rounded(TAB_RADIUS).hover((s) => s.bg(t.selected)), row.tip, id + "-" + i)
        .child(v_flex().flex_1().min_w(0)
          .child(h_flex().h(ROW_H).flex_none().gap(6).items_center().min_w(0).overflow_hidden()
            .child(h_flex().flex_initial().min_w(0).overflow_hidden()
              .when(Boolean(row.prefix), (el) => el.child(div().flex_initial().min_w(0).truncate().text_color(t.muted).child(row.prefix)))
              .child(div().flex_initial().min_w(0).truncate().child(row.name)))
            .when(Boolean(row.tag), (el) => el.child(div().flex_none().text_size(SMALL).text_color(t.muted).child(row.tag))))
          .when(Boolean(row.sub), (el) => el.child(div().h(LABEL_H).flex_none().truncate().text_size(SMALL).text_color(t.muted).child(row.sub))))
        .child(div().flex_none().font_family(font ?? "JetBrains Mono").child(row.right)))));
}

// A line in the warning color with a dot before it: what keeps today's sums from being whole.
function warnElement(t, id, note) {
  const color = t[OUT_COLOR] ?? t.muted;
  return h_flex().id(id).h(ROW_H).flex_none().gap(6).items_center().min_w(0).text_size(SMALL).text_color(color)
    .child(div().size(6).flex_none().rounded(3).bg(color))
    .child(div().flex_initial().min_w(0).truncate().child(note));
}

// The circled "i" beside words whose tooltip says more.
function infoMark(t, id) {
  return h_flex().id(id).w(INFO_W).h(INFO_W).flex_none().items_center().justify_center().rounded(INFO_W / 2).border(1).border_color(t.muted)
    .text_size(9).font_semibold().text_color(t.muted).child("i");
}

// A chart's row under its bars: the two ends' words with what lies between them in the middle when
// given, or what the bar under the pointer reads.
function axisElement(t, id, axis, inset) {
  const row = h_flex().id(id).h(ROW_H).flex_none().gap(8).items_center().pl(inset).min_w(0).text_size(SMALL).text_color(t.muted);
  if (axis.text) return row.child(div().id(id + "-read").min_w(0).truncate().text_color(t.foreground).child(axis.text));
  return row
    .child(div().id(id + "-from").flex_none().child(axis.from))
    .child(div().flex_1())
    .when(Boolean(axis.mid), (el) => el.child(div().id(id + "-mid").flex_none().child(axis.mid)).child(div().flex_1()))
    .child(div().id(id + "-to").flex_none().child(axis.to));
}

// An agent's icon in a box of its own, as Herdr's program table gives it (agent-popup-model.js
// agentMarks): a one-color glyph in the header's color, a picture as it is; the model item's robot,
// muted, for an agent without one.
function agentMark(t, kind, marks) {
  const own = marks[kind];
  const glyph = own && !own.tint ? image(own.icon).size(MARK_ICON).flex_none()
    : svg(own?.icon ?? STATUS_ICONS.model).size(MARK_ICON).flex_none().text_color(own ? t.ansi5 ?? t.muted : t.muted);
  return h_flex().w(MARK_W).h(MARK_W).flex_none().items_center().justify_center().child(glyph);
}

// One row of the models' table: the agent's icon and the model's name (kind null: none, as in the
// heading row), then a cell a span, numbers right-aligned; name: the name's tooltip, or null. A row
// whose agent has no icon kept gets the name with the agent's short name (agent-popup-model.js
// modelTable named): the robot drawn in its place is the same for every agent. head: the table's
// heading row, its title semibold and the spans' words in muted.
function spanRow(t, id, kind, label, cells, font, head, marks, name = null) {
  return h_flex().id(id).h(SUM_ROW_H).flex_none().gap(SUM_GAP).items_center().min_w(0)
    .child(tip(h_flex(), name, "agent-name-" + id).flex_1().min_w(0).gap(CAP_GAP).items_center()
      .when(kind !== null, (el) => el.child(agentMark(t, kind, marks)))
      .child(div().flex_1().min_w(0).truncate().when(head, (el) => el.font_semibold()).child(label)))
    .children(cells.map((one) => div().w(SPAN_W).flex_none().truncate().text_right()
      .when(head, (el) => el.text_color(t.muted))
      .when(!head, (el) => el.font_family(font ?? "JetBrains Mono")).child(one)));
}

// A part's title line: the title semibold on the left, a note at 11.5px in muted on the right,
// the note cut short before the title is.
function headRow(t, id, title, note) {
  return h_flex().id(id).h(ROW_H).flex_none().gap(8).items_center().min_w(0)
    .child(div().flex_none().font_semibold().child(title))
    .child(div().flex_1())
    .when(Boolean(note), (el) => el.child(div().id(id + "-note").flex_initial().min_w(0).truncate().text_size(SMALL).text_color(t.muted).child(note)));
}

// The note stays at the top; the limits, the sums and the notes under them scroll when they are
// taller than the tab, with a scrollbar over them: the overlay keeps the height it opened with, so
// without it the last rows end cut at the popup's bottom edge. The limits come first: on a
// subscription they, not the money, are what runs out. The area is a plain overflow_y_scroll()
// with the bar laid over it, as ui.js scrollText's is, and runs to the popup's right edge so the
// bar sits in the padding, off the numbers.
function accountsElement(t, body, font, marks) {
  return v_flex().id("agent-accounts").h(BODY_H).flex_none().py(10).gap(BLOCK_GAP).overflow_hidden()
    .when(Boolean(body.note), (el) => el.child(div().flex_none().px(PAD).child(noteElement(t, "agent-usage-note", body.note))))
    .child(div().relative().flex_1().min_h(0).w_full()
      .child(v_flex().id(ACCOUNTS_ID).size_full().px(PAD).gap(SECTION_GAP).overflow_y_scroll()
        .when(Boolean(body.limits), (el) => el.child(limitsElement(t, body.limits, font, marks)))
        .child(sumsElement(t, body.sums, font, marks))
        .child(footElement(t, body.foot)))
      .child(Scrollbar.vertical(ACCOUNTS_ID).absolute().inset_0()));
}

// A card: a 1 px border with round corners around an account's limits or a table of sums.
const card = (t, el) => el.flex_none().px(CARD_PX).py(CARD_PY).rounded(CARD_RADIUS).border(1).border_color(t.border);

// The sums: the title line, then the models' table (agent-popup-model.js accountsModel sums) in a
// card under its heading row.
function sumsElement(t, sums, font, marks) {
  return v_flex().id("agent-accounts-table").flex_none().gap(CARD_TITLE_GAP)
    .child(headRow(t, "agent-sums~title", sums.title, null))
    .child(card(t, v_flex().id("agent-sums-card"))
      .child(spanRow(t, "agent-sums-head", null, sums.head, sums.heads, null, true, marks))
      .children(sums.rows.map((row, i) => spanRow(t, "agent-model-sums-" + i, row.kind, marks[row.kind] ? row.label : row.named, row.cells, font, false, marks, row.tip))));
}

// Under the table, small and muted: when the counting began, with what a dash means at the right
// end when one shows; then the notes that apply, a line each.
function footElement(t, foot) {
  const line = (id) => div().id(id).h(ROW_H).flex_none().truncate().text_size(SMALL).text_color(t.muted);
  return v_flex().id("agent-accounts-foot").flex_none().gap(ROW_GAP)
    .child(h_flex().id("agent-accounts-foot-start").h(ROW_H).flex_none().gap(8).items_center().min_w(0).text_size(SMALL).text_color(t.muted)
      .child(div().flex_initial().min_w(0).truncate().child(foot.start))
      .child(div().flex_1())
      .when(Boolean(foot.none), (el) => el.child(div().id("agent-accounts-foot-none").flex_none().child(foot.none))))
    .children(foot.notes.map((note, i) => line("agent-accounts-foot-" + i).child(note)));
}

// The accounts' limits: the title with a circled "i" whose tooltip says what the shares are and how the forecasts are made,
// then a card an account (accountCard).
function limitsElement(t, limits, font, marks) {
  return v_flex().id("agent-limits").flex_none().gap(CARD_TITLE_GAP)
    .child(tip(h_flex().h(ROW_H).flex_none().gap(6).items_center(), limits.hint, "agent-limits~title")
      .child(div().flex_none().font_semibold().child(limits.title))
      .child(infoMark(t, "agent-limits-info")))
    .child(v_flex().flex_none().gap(CARD_GAP).children(limits.accounts.map((account, i) => accountCard(t, account, i, font, marks))));
}

// An account's card: the agent's icon, the account semibold, how old the values are when they are
// stale, the plan in a pill at the right end (the whole line in words in its tooltip, as a long name
// is cut); a row a window; why the last read failed (alone when there are no values), in full in its
// tooltip, as a long folder in it pushes the rest past the card's edge.
function accountCard(t, account, i, font, marks) {
  return card(t, v_flex().id("agent-limit-account-" + i)).gap(CAP_BELOW)
    .child(tip(h_flex().h(CAP_H).flex_none().gap(CAP_GAP).items_center().min_w(0), account.tip, "agent-limit-head-" + i)
      .child(agentMark(t, account.kind, marks))
      .child(div().id("agent-limit-label-" + i).flex_initial().min_w(0).truncate().font_semibold().child(account.label))
      .when(Boolean(account.age), (el) => el.child(div().id("agent-limit-age-" + i).flex_none().text_size(SMALL).text_color(t.muted).child(account.age)))
      .child(div().flex_1())
      .when(Boolean(account.plan), (el) => el.child(div().id("agent-limit-plan-" + i).flex_none().px(PILL_PX).rounded(PILL_RADIUS).border(1).border_color(t.muted)
        .text_size(SMALL).child(account.plan))))
    .when(account.windows.length > 0, (el) => el.child(v_flex().id("agent-limit-rows-" + i).flex_none()
      .children(account.windows.map((one, j) => limitRow(t, one, i + "-" + j, font)))))
    .when(Boolean(account.fail), (el) => el.child(tip(noteElement(t, "agent-limit-fail-" + i, account.fail), account.fail, "agent-limit-fail-" + i)));
}

// A window's row, its whole reading in the tooltip: the name, the bar filled by the share left and
// the share left in the Status bar's warning colors (the accent above them), the words of running out
// in the warning color when the forecast says so, and the reset, muted. A window past its reset: the
// name, the dash and the words for a reset, all muted, and no groove where the bar goes, only its
// room: an empty groove is what a window with nothing left shows.
function limitRow(t, one, key, font) {
  const tone = one.past ? t.muted : one.tone ? t[TONE_COLORS[one.tone]] ?? t.accent : t.accent;
  return tip(h_flex().h(METER_H).flex_none().gap(METER_GAP).items_center().min_w(0), one.tip, "agent-limit-" + key)
    .child(div().id("agent-limit-name-" + key).w(LIMIT_NAME_W).flex_none().truncate().when(one.past, (el) => el.text_color(t.muted)).child(one.name))
    .child(div().id("agent-limit-bar-" + key).flex_1().min_w(0).h(LIMIT_BAR_H).rounded(3).overflow_hidden().when(!one.past, (el) => el.bg(t.border))
      .when(one.share > 0, (el) => el.child(div().id("agent-limit-fill-" + key).h(LIMIT_BAR_H).w(Math.round(one.share * 1000) / 10 + "%").rounded(3).bg(tone))))
    .child(div().id("agent-limit-percent-" + key).w(LIMIT_PCT_W).flex_none().text_right().font_family(font ?? "JetBrains Mono").text_color(tone).child(one.percent))
    .when(Boolean(one.out), (el) => el.child(div().id("agent-limit-out-" + key).flex_none().text_color(t[OUT_COLOR] ?? t.foreground).child(one.out)))
    .child(div().id("agent-limit-reset-" + key).w(RESET_W).flex_none().truncate().text_right().text_size(SMALL).text_color(t.muted).child(one.time));
}
