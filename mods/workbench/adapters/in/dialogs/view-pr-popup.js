// PR popup: the open pull requests that are the person's or wait for them, over every repository
// and every account gh is signed in with, in groups that fold (props.view "pr-popup"). The PR button
// opens it right under itself (view-pr-button.js); Esc or a press outside closes it, as Herdr closes
// a popup. pr-list.js groups them, pr-rows.js decides the lines and where a menu goes.
//
// It draws what the button's copy read (shared/pr-state.js) at once, and a timer takes up what that
// copy reads and saves after. The popup itself reads and saves nothing: its copy may close before
// an answer comes, so it asks the button's copy to (props.owner).
//
// The rows are of several heights and may be hundreds, so only those in view are drawn, scrolled by
// px (linesView). The account menu and a row's menu are drawn inside the popup: a second overlay
// can't be placed from here (docs/herdr-mod-platform.md).
// props: { key, lang, owner, overlay }. The popup answers key with what the button's copy is to do,
// or null:
//   { argv }   open an address with that command
//   { go: { on, path, branch, headRepo } }     go to the worktree of a pull request's branch
//   { open: { root, on, branch, remote, headRepo } }     make one, in the New Worktree dialog

import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { theme, settings, window, closeOverlay } from "herdr";
import { systemOpen, runOpening, openFailedNotice } from "../../../core/app/system-open.js";
import { agentsIn } from "../../../core/domain/pr-worktree.js";
import {
  PR_POPUP, HEAD_H, STRIP_H, TITLE, COLUMNS, REASON_COLORS, reasonText, ageOf, rowTip, failedText,
  insteadOf, treeLabel, rowPlaces, prLines, linesView, lineTop, lineShown, lineNear, revealLine, stepLine, menuSpot, isFolded, hidePr, showPr, foldAs, pickAccount,
} from "../logic/pr-rows.js";
import { STATUS_ICONS, CI_ICONS, CI_COLORS, CI_WORDS, clock } from "../logic/status-face.js";
import { menuWidth, zoomOf } from "../logic/ui-size.js";
import { PR_READ_EVENT, PR_SAVE_EVENT, prRevision, prChoices, prModelNow, prPlaces, prAgents, prReadAt, readingAll, changePrChoices } from "../shared/pr-state.js";
import { answerMenu, broadcast, darkLook, iconButton, menuMetrics, notice, notify, takeEscape, tip, uiGlyph } from "../shared/ui.js";

// How often the popup looks whether what it shows changed, ms, and how often an age may.
const TICK_MS = 500, MINUTE = 60000;
const PAD = COLUMNS.pad, INDENT = COLUMNS.indent, ICON = COLUMNS.ci; // px
const TEXT = 12.8, SMALL = 11.5, TREE_ICON = 12, TREE_GAP = 4, DOT = 7;
const MENU_X = 54; // where the account menu starts
const FAINT = 0.85; // the checks of another person's pull request
// The badge's colors but for none, whose thin dashes don't show in dim on the popup.
const CHECK_COLORS = { ...CI_COLORS, none: "muted" };
const stop = (_e, cx) => cx.stop_propagation();
// Tab is bound in a key context of the popup's own: the window takes it before any on_key_down, to
// move the focus (docs/herdr-mod-platform.md). The keymap is the app's, so it is bound once a load,
// under names that every installed copy of the mod shares.
const KEY_CONTEXT = "WorkbenchPrPopup", ACCOUNTS_ACTION = "pr_popup_accounts";
let tabBound = false;
function bindTab(cx) {
  if (tabBound) return;
  cx.bind_keys([{ keystroke: "tab", action: ACCOUNTS_ACTION, context: KEY_CONTEXT }]);
  tabBound = true;
}

export default class PrPopup {
  init(p, cx) {
    this.key = p.key;
    this.owner = p.owner ?? null;
    this.overlay = p.overlay;
    this.at = null; // the key of the line the keyboard is on (pr-rows.js prLines)
    this.whole = null; // the address of the pull request whose title is shown in full
    this.over = null; // the key of the row under the pointer
    this.menu = null; // { kind: "accounts" | "row", items, at, spot, width }
    this.scroll = 0;
    this.thumb = null; // the thumb held: { y, scroll, per }, from where and list px a window px of it
    this.answered = false;
    this.looked = null; // what the popup shows (look)
    this.stale = false; // the person changed something since `looked` was made
    this.placed = null; // the rows' worktrees as last worked out (pr-rows.js rowPlaces)
    this.takeAgents();
    bindTab(cx);
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.every(TICK_MS, (cx) => {
      if (!window()?.visible || this.menu) return;
      this.takeAgents();
      if (this.stamp() !== this.looked?.stamp) cx.notify();
    });
  }

  // The agents as they are now, for the renders until the next look: a render doesn't read them (prAgents).
  // agentStates holds only what a row shows of them, so a title or a folder that changed draws nothing.
  takeAgents() {
    const list = prAgents();
    this.agents = new Map(list.map((one) => [one.address, one]));
    this.agentStates = JSON.stringify(list.map(({ address, status, name }) => [address, status, name]));
  }

  // What changes the popup when nobody touches it: a read or a save, an age, and an agent's state.
  stamp() { return `${prRevision()} ${readingAll(Date.now())} ${Math.floor(Date.now() / MINUTE)} ${this.agentStates}`; }

  // Everything a render needs. Only a render takes up what was read since (render): what a press or
  // a key acts on is what the popup shows.
  look() {
    if (this.looked && !this.stale) return this.looked;
    const before = this.looked;
    this.looked = this.work();
    this.stale = false;
    if (before) this.follow(before);
    return this.looked;
  }

  work() {
    const now = Date.now(), { account, folded } = prChoices();
    const model = prModelNow(now, account);
    // One account shows no login, so no choice of one either.
    const many = model.accounts.length > 1, only = many && model.accounts.some((one) => one.login === account) ? account : null;
    const reading = readingAll(now), instead = insteadOf(model, { only, reading, t: this.t });
    // Words in the list's place leave no line for the keyboard.
    const lines = instead ? [] : prLines(model, { only, folded, whole: this.whole, t: this.t });
    // The accounts that failed, unless the words in the list's place are the same.
    const said = failedText(model.accounts, this.t), failed = instead?.text === said ? "" : said;
    this.placed = rowPlaces(lines, prPlaces(), this.placed);
    return { stamp: this.stamp(), now, model, many, only, folded, lines, trees: this.placed.trees, agents: this.agents, instead, failed, reading, at: prReadAt(), room: PR_POPUP.height - HEAD_H - (failed ? STRIP_H : 0) };
  }

  // Other lines came in place of `before`'s: one that is gone hands the keyboard to the line now
  // nearest its place. The keyboard's line stays in view if it was, where its place or the room
  // changed: else the list stands as the person scrolled it, and always under a held thumb.
  follow(before) {
    const was = before.lines.findIndex((line) => line.key === this.at);
    if (was < 0) return;
    const { lines, room } = this.looked, shown = lineShown(before.lines, was, this.scroll, before.room);
    if (this.index() < 0) this.at = lines[lineNear(lines, was)]?.key ?? null;
    if (shown && !this.thumb && (room !== before.room || lineTop(lines, this.index()) !== lineTop(before.lines, was))) this.reveal();
  }

  touch(cx) { this.stale = true; cx.notify(); }

  // A choice: shown at once here and on the button, saved by the button's copy.
  choose(change, cx) {
    changePrChoices(change);
    broadcast({ type: PR_SAVE_EVENT, owner: this.owner });
    this.touch(cx);
  }

  refresh() { broadcast({ type: PR_READ_EVENT, owner: this.owner }); }

  answer(value) {
    if (this.answered) return;
    this.answered = true;
    answerMenu(this.bus, this.key, value);
  }

  // The app keeps a closed popup's objects (let-go.js): the list goes here.
  close() {
    this.answer(null);
    this.looked = this.menu = this.placed = null;
    this.agents = new Map();
  }

  // Opens an address in the browser and closes the popup. A command is the button's copy's to run
  // (it outlives the popup); the window's own opener wants the press itself.
  openUrl(url, cx) {
    const way = systemOpen("address", url, window()?.platform ?? null);
    if (!way) return;
    if (!way.argv) runOpening(way, { openUrl: (address) => cx.open_url(address) }).then((r) => { if (!r.ok) notify(openFailedNotice("address", r, this.t), this.t); });
    this.leave(way.argv ? way : null);
  }

  // Leaves something for the button's copy to do once the popup has closed.
  leave(what) {
    this.answer(what);
    closeOverlay(this.overlay);
  }

  // To the worktree a pull request's branch is checked out in (tree), or to the New Worktree dialog
  // for one (home).
  goTo(row, tree) { this.leave({ go: { on: tree.on, path: tree.path, branch: row.branch, headRepo: row.headRepo } }); }
  openWorktree(row, home) { this.leave({ open: { ...home, branch: row.branch, headRepo: row.headRepo } }); }

  // ---- the lines

  index() { return this.at === null ? -1 : this.look().lines.findIndex((line) => line.key === this.at); }

  fold(id, shut, cx) {
    // Shutting the group the keyboard is in leaves it on the group's header.
    this.choose(foldAs(id, shut), cx);
    this.reveal();
  }

  // What a press or Enter on a line does.
  act(line, cx) {
    this.at = line.key;
    if (line.kind === "pr") this.openUrl(line.row.url, cx);
    else if (line.kind === "more") this.openUrl(line.url, cx);
    else if (line.kind === "group" || line.kind === "fold") this.fold(line.id, line.open, cx);
  }

  reveal() {
    const { lines, room } = this.look(), i = this.index();
    if (i >= 0) this.scroll = revealLine(lines, i, linesView(lines, this.scroll, room).scroll, room);
  }

  step(by, cx) {
    const { lines } = this.look(), i = stepLine(lines, this.index(), by);
    if (i < 0) return;
    this.at = lines[i].key;
    this.reveal();
    cx.notify();
  }

  // ←: shuts the group the line is in and goes to its header; on a header, shuts it. →: opens it, and on
  // a row opens the row's menu, once the row is in view.
  sideways(open, cx) {
    const { lines, folded } = this.look(), line = lines[this.index()];
    if (!line) return;
    const own = line.kind === "group" || line.kind === "fold";
    if (open) {
      if (own && !line.open) this.fold(line.id, false, cx);
      else if (line.kind === "pr") {
        this.reveal();
        this.rowMenu(line.key, null, cx);
      }
      return;
    }
    const id = own && line.open ? line.id : line.group;
    if (!id || isFolded(folded, id)) return;
    this.at = (lines.find((one) => (one.kind === "group" || one.kind === "fold") && one.id === id) ?? line).key;
    this.fold(id, true, cx);
  }

  // Space: the whole title of the row the keyboard is on, or one line of it again.
  widen(cx) {
    const line = this.look().lines[this.index()];
    if (line?.kind !== "pr") return;
    this.whole = this.whole === line.row.url ? null : line.row.url;
    this.touch(cx);
    this.reveal();
  }

  scrollTo(scroll, cx) {
    const { lines, room } = this.look(), before = this.scroll;
    this.scroll = linesView(lines, scroll, room).scroll;
    if (this.scroll !== before) cx.notify();
  }

  // The thumb held at the pointer. per: list px a window px of its way. Where that changed under it,
  // as a read brought other lines, it is held anew from there; with no button down it was let go
  // outside the list, which isn't told.
  hold(e, per) { this.thumb = { y: e.position.y, scroll: this.scroll, per }; }
  drag(e, per, cx) {
    if (!this.thumb) return;
    if (e.pressed_button !== "left") this.thumb = null;
    else if (this.thumb.per !== per) this.hold(e, per);
    else this.scrollTo(this.thumb.scroll + (e.position.y - this.thumb.y) * per, cx);
  }

  // The pointer came onto a row or left it. A leave told after another row was entered changes nothing.
  hover(key, over, cx) {
    const next = over ? key : this.over === key ? null : this.over;
    if (next === this.over) return;
    this.over = next;
    cx.notify();
  }

  // ---- the menus

  openMenu(kind, items, spot, cx) {
    const width = menuWidth(items, { min: 200 }), m = menuMetrics;
    const height = items.length * m.row + 2 * m.pad + 2;
    this.menu = { kind, items, at: 0, width, spot: menuSpot(spot, { width, height }) };
    cx.notify();
  }

  accountMenu(cx) {
    if (this.menu) { this.shutMenu(cx); return; }
    const { model, only } = this.look(), counted = (n) => (n === null ? "—" : this.t("prs.count", { n }));
    // A sum of none that leaves out an account never read isn't known either.
    const all = model.all === 0 && model.accounts.some((one) => one.count === null) ? null : model.all;
    const items = [
      { label: this.t("prs.allAccounts"), hint: counted(all), checked: only === null, run: (cx) => this.narrow(null, cx) },
      ...model.accounts.map(({ login, count }) => ({ label: login, hint: counted(count), checked: only === login, run: (cx) => this.narrow(login, cx) })),
    ];
    this.openMenu("accounts", items, { x: MENU_X, y: HEAD_H + 1 }, cx);
    this.menu.at = Math.max(0, items.findIndex((item) => item.checked));
  }

  // An account picked in the menu. Another one's list starts at its top: the line the keyboard or the
  // pointer was on stands elsewhere in it, or isn't there.
  narrow(login, cx) {
    if (login !== this.look().only) {
      this.scroll = 0;
      this.at = this.over = this.whole = null;
    }
    this.choose(pickAccount(login), cx);
  }

  // key: the row's line. e: the press on the row, or null for its … button, whose menu hangs under it.
  rowMenu(key, e, cx) {
    const { lines, trees, room, failed } = this.look(), i = lines.findIndex((one) => one.key === key);
    if (i < 0) return;
    const line = lines[i], { row } = line, { tree, home } = trees.get(row.url);
    this.at = key;
    const top = HEAD_H + (failed ? STRIP_H : 0) + lineTop(lines, i) - linesView(lines, this.scroll, room).scroll;
    // A press is in window px, the popup's own px are Herdr's zoom times smaller.
    const zoom = zoomOf(settings()), local = e?.local_position;
    const spot = local ? { x: local.x / zoom, y: top + local.y / zoom } : { x: PR_POPUP.width, y: top + line.height - 8, above: top + 8 };
    const hidden = line.group === "hidden";
    this.openMenu("row", [
      { label: this.t("prs.open"), run: (cx) => this.openUrl(row.url, cx) },
      ...(tree && !tree.current ? [{ label: this.t("prs.go"), run: () => this.goTo(row, tree) }] : []),
      ...(home ? [{ label: this.t("prs.openWorktree"), run: () => this.openWorktree(row, home) }] : []),
      { label: this.t("prs.copyLink"), run: (cx) => cx.write_to_clipboard(row.url) },
      ...(row.branch ? [{ label: this.t("prs.copyBranch"), run: (cx) => cx.write_to_clipboard(row.branch) }] : []),
      hidden ? { label: this.t("prs.show"), run: (cx) => this.choose(showPr(row.url), cx) } : { label: this.t("prs.hide"), run: (cx) => this.choose(hidePr(row.url, row.updatedAt), cx) },
    ], spot, cx);
  }

  shutMenu(cx) { this.menu = null; cx.notify(); }

  pick(i, cx) {
    const item = this.menu?.items[i];
    this.menu = null;
    item?.run(cx);
    cx.notify();
  }

  keyDown(e, cx) {
    const { menu } = this;
    if (menu) {
      const n = menu.items.length;
      if (e.key === "down") menu.at = (menu.at + 1) % n;
      else if (e.key === "up") menu.at = (menu.at + n - 1) % n;
      else if (e.key === "enter") this.pick(menu.at, cx);
      else if (e.key === "left" || e.key === "escape") this.shutMenu(cx);
      else return;
    } else if (e.key === "down") this.step(1, cx);
    else if (e.key === "up") this.step(-1, cx);
    else if (e.key === "left") this.sideways(false, cx);
    else if (e.key === "right") this.sideways(true, cx);
    else if (e.key === "space") this.widen(cx);
    else if (e.key === "enter") {
      const { lines, room } = this.look(), i = this.index();
      // A line out of view is shown first: nobody opens what they don't see.
      if (i >= 0 && lineShown(lines, i, this.scroll, room)) this.act(lines[i], cx);
      else this.reveal();
    } else if (e.key === "escape") closeOverlay(this.overlay);
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  render() {
    // An open menu is of a row where it stands: what was read since waits until it shut.
    if (!this.menu && this.looked?.stamp !== this.stamp()) this.stale = true;
    const looked = this.look();
    const view = linesView(looked.lines, this.scroll, looked.room);
    this.scroll = view.scroll;
    return prPopupElement(theme(), { ...looked, view, on: this.at, over: this.over, menu: this.menu }, this.t, this)
      .track_focus(this.handle)
      // With a menu open or one account, Tab stays the window's own.
      .when(looked.many && !this.menu, (el) => el.key_context(KEY_CONTEXT).on_action(ACCOUNTS_ACTION, (_e, cx) => this.accountMenu(cx)))
      .when(Boolean(this.menu), (el) => takeEscape(el, (cx) => this.shutMenu(cx)))
      .on_key_down((e, cx) => this.keyDown(e, cx));
  }
}

// The popup for what look() gives, with view (linesView), on (the keyboard's line), over (the
// pointer's) and menu. words: the copy's t. does: the popup, whose methods the presses call.
export function prPopupElement(t, shown, words, does) {
  return v_flex().id("pr-popup").relative().w_full().h(PR_POPUP.height).min_h(0).overflow_hidden().bg(t.popover).text_color(t.foreground).text_size(TEXT)
    .child(headElement(t, shown, words, does))
    .when(Boolean(shown.failed), (el) => el.child(tip(h_flex().id("pr-failed").h(STRIP_H).flex_none().px(PAD).items_center().border_b(1).border_color(t.border).text_size(SMALL).text_color(t.ansi3), shown.menu ? null : shown.failed, "pr-failed")
      .child(div().flex_1().min_w(0).truncate().child(shown.failed))))
    .child(div().h(shown.room).w_full().flex_none().child(bodyElement(t, shown, words, does)))
    .when(Boolean(shown.menu), (el) => el.child(menuBack(does)).child(menuElement(t, shown.menu, does)));
}

function headElement(t, { model, many, only, at, reading, menu }, words, does) {
  const dark = darkLook(t.popover);
  return h_flex().id("pr-head").h(HEAD_H).flex_none().pl(PAD).pr(8).gap(8).items_center().border_b(1).border_color(t.border)
    .child(svg(STATUS_ICONS.pr).size(ICON).flex_none().text_color(t.accent))
    .child(div().flex_none().font_semibold().child(words("prs.button")))
    .when(many, (el) => el.child(h_flex().id("pr-account").h(22).px(4).gap(3).min_w(0).items_center().rounded(5).text_color(t.accent).cursor_pointer()
      .when(menu?.kind === "accounts", (one) => one.bg(t.selected)).hover((s) => s.bg(t.hover))
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); does.accountMenu(cx); })
      .child(div().min_w(0).truncate().child(only ?? words("prs.allAccounts")))
      .child(uiGlyph("chevron-down", { dark }))))
    .child(div().flex_1())
    // The time stands out once an account couldn't be read since: what shows may be older.
    .when(at !== null, (el) => el.child(div().id("pr-updated").flex_none().text_size(SMALL).text_color(model.stale ? t.ansi3 : t.muted).child(words("prs.updated", { time: clock(at) }))))
    .child(iconButton("pr-refresh", "refresh", t, { title: menu ? null : words("prs.refresh"), busy: reading, onClick: () => does.refresh() }))
    .child(iconButton("pr-close", "x", t, { title: menu ? null : words("prs.close"), onClick: () => closeOverlay(does.overlay) }));
}

// The list, or the words in its place (pr-rows.js insteadOf).
function bodyElement(t, shown, words, does) {
  const { lines, instead, view, room } = shown;
  if (instead) return notice(instead.text, t, { busy: instead.busy, color: instead.failed ? t.ansi3 : t.muted });
  const thumb = view.limit > 0 ? Math.max(24, (room * room) / view.total) : 0, travel = Math.max(1, room - thumb);
  // The pointer is told of in window px, Herdr's zoom many to one of the popup's own.
  const per = view.limit / travel / zoomOf(settings());
  return div().id("pr-list").relative().size_full().overflow_hidden()
    .on_scroll_wheel((e, cx) => { if (!shown.menu) does.scrollTo(does.scroll - e.delta.y, cx); })
    // The thumb is dragged from the whole list's box, as shared/windowed-list.js drags its own.
    .on_mouse_move((e, cx) => does.drag(e, per, cx))
    .on_mouse_up("left", () => { does.thumb = null; })
    .child(v_flex().absolute().top(view.top).left(0).w_full()
      .children(lines.slice(view.from, view.to).map((line, i) => lineElement(t, line, view.from + i, shown, words, does))))
    .when(thumb > 0, (el) => el.child(div().id("pr-thumb").absolute().right(1).w(5).rounded(3).h(thumb).top((travel * view.scroll) / view.limit).bg(t.border).hover((s) => s.bg(t.muted))
      .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); does.hold(e, per); })));
}

// The line the keyboard is on: the background, and over the line's left end a bar, which tells it from
// the line under the pointer and moves none of its text.
const lit = (el, t) => el.relative().bg(t.selected).child(div().id("pr-on").absolute().left(0).top(0).bottom(0).w(2).bg(t.accent));

function lineElement(t, line, i, shown, words, does) {
  if (line.kind === "pr") return prElement(t, line, i, shown, words, does);
  const base = h_flex().id(`pr-line-${i}`).h(line.height).w_full().flex_none().pr(PAD).gap(8).items_center();
  if (line.kind === "empty") return base.pl(INDENT).text_color(t.muted).child(line.label);
  const row = base.when(line.key === shown.on, (el) => lit(el, t)).when(!shown.menu, (el) => el.hover((s) => s.bg(t.hover)))
    .cursor_pointer().on_click((_e, cx) => does.act(line, cx));
  if (line.kind === "more") return row.pl(INDENT).text_color(t.accent).child(div().min_w(0).truncate().child(line.label));
  const group = line.kind === "group", turn = line.id === "turn";
  return tip(row, shown.menu ? null : line.tip, `pr-line-${i}`).pl(group ? 6 : INDENT).gap(group ? 4 : 6).when(group && !line.open, (el) => el.border_t(1).border_color(t.border))
    .child(uiGlyph(line.open ? "chevron-down" : "chevron-right", { dark: darkLook(t.popover) }).text_color(t.muted))
    // A team's name may be any length: it is cut, and the number and the words at the right stay whole.
    .child(div().min_w(0).truncate().when(group, (el) => el.font_semibold()).text_color(turn ? t.accent : group ? t.foreground : t.muted).child(line.label))
    .when(Boolean(line.count), (el) => el.child(div().id("pr-group-count").flex_none().ml(4).text_color(turn ? t.accent : t.muted).child(line.count)))
    .child(div().flex_1())
    .when(Boolean(line.side), (el) => el.child(div().flex_none().text_size(SMALL).text_color(t.muted).child(line.side)));
}

// An agent's state as the sidebar colors it: a dot, or for idle a ring. It stands still also while the agent
// works: a mark turning on every other row would keep the eye off the titles.
function agentDot(t, { status }) {
  const dot = div().id("pr-agent").size(DOT).flex_none().rounded(DOT / 2);
  return status === "idle" ? dot.border(1.5).border_color(t.idle ?? t.dim) : dot.bg(t[status]);
}

// A pull request's row: its title over the repository, who and the worktree its branch is checked out
// in with a dot for the agents there, then the reason, the checks and the age in columns. The two
// buttons keep their room while they aren't drawn, so the title stays put when the pointer comes. The
// worktree's name has the room the others leave on its line, so it is cut before the login is; its icon
// and the agents' dot always have room.
function prElement(t, { key, row, whole, height }, i, shown, words, does) {
  const { menu, many, now } = shown, line = shown.lines[i];
  const reason = reasonText(row.reason, words), near = !menu && (shown.over === key || shown.on === key);
  const who = row.mine ? (many ? row.login : "") : `@${row.author.login}`;
  const { tree } = shown.trees.get(row.url), agents = tree ? agentsIn(tree, shown.agents) : [], dark = darkLook(t.popover);
  const button = (id) => div().id(id).size(COLUMNS.button).flex_none().flex().items_center().justify_center().rounded(5);
  const live = (one, text, id, press) => tip(one, text, id).hover((s) => s.bg(t.selected)).on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); press(cx); });
  const el = h_flex().id(`pr-row-${i}`).h(height).w_full().flex_none().pl(INDENT).pr(PAD).gap(COLUMNS.gap).items_center().cursor_pointer()
    .when(key === shown.on, (one) => lit(one, t)).when(!menu, (one) => one.hover((s) => s.bg(t.hover)))
    .on_hover((over, cx) => does.hover(key, over, cx))
    .on_click((_e, cx) => does.act(line, cx))
    .on_mouse_down("right", (e, cx) => { cx.stop_propagation(); does.rowMenu(key, e, cx); });
  return tip(el, menu ? null : rowTip(row, words, tree, agents), `pr-row-${i}`)
    .child(v_flex().flex_1().min_w(0).gap(2)
      .child(div().id("pr-title").min_w(0).font_medium().map((one) => (whole ? one.whitespace_normal().line_height(TITLE.line) : one.truncate())).child(row.title))
      .child(h_flex().min_w(0).gap(6).text_size(SMALL).text_color(t.muted).overflow_hidden()
        .child(div().flex_none().child(`${row.repo} #${row.number}`))
        .when(Boolean(who), (one) => one.child(div().id("pr-who").min_w(0).truncate().text_color(row.mine ? t.accent : t.muted).child(who)))
        .when(Boolean(tree?.current), (one) => one.child(h_flex().id("pr-current").flex_none().gap(TREE_GAP).items_center().text_color(t.done)
          .child(treeLabel(tree, words))
          .when(agents.length > 0, (el) => el.child(agentDot(t, agents[0])))))
        .when(Boolean(tree && !tree.current), (one) => one.child(h_flex().id("pr-tree").flex_1().min_w(agents.length ? TREE_ICON + DOT + 2 * TREE_GAP : 0).gap(TREE_GAP).items_center().overflow_hidden()
          .child(uiGlyph("layout", { dark, size: TREE_ICON }))
          .child(div().min_w(0).truncate().child(treeLabel(tree, words)))
          .when(agents.length > 0, (el) => el.child(agentDot(t, agents[0])))))))
    .child(h_flex().flex_none().gap(COLUMNS.buttonGap)
      .child(button("pr-go").when(Boolean(near && tree && !tree.current), (one) => live(one, words(tree.held ? "prs.goTerminal" : "prs.goSpace"), `pr-go-${i}`, () => does.goTo(row, tree))
        .child(uiGlyph("locate", { dark }))))
      .child(button("pr-more").when(near, (one) => live(one, words("prs.menu"), `pr-more-${i}`, (cx) => does.rowMenu(key, null, cx))
        .child(uiGlyph("more", { dark })))))
    .when(Boolean(reason), (one) => one.child(div().id("pr-reason").flex_none().max_w(COLUMNS.reason).truncate().text_color(t[REASON_COLORS[row.tone]] ?? t.muted).child(reason)))
    .child(div().size(ICON).flex_none().when(row.ci !== null, (one) => one.child(tip(div().id(`pr-ci-${i}`).size(ICON), menu ? null : words(CI_WORDS[row.ci]), `pr-ci-${i}`)
      .child(svg(CI_ICONS[row.ci]).size(ICON).text_color(t[CHECK_COLORS[row.ci]]).when(!row.mine, (icon) => icon.opacity(FAINT))))))
    .child(h_flex().w(COLUMNS.age).flex_none().justify_end().text_color(t.muted).child(ageOf(row.updatedAt, now, words)));
}

// Under an open menu, over the rest: a press beside the menu shuts it and does nothing else.
const menuBack = (does) => div().id("pr-menu-back").absolute().inset_0()
  .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); does.shutMenu(cx); })
  .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); does.shutMenu(cx); });

// Picked on the press, as every menu drawn inside a popup (view-vcs-popup.js subMenu).
function menuElement(t, { items, at, spot, width }, does) {
  const m = menuMetrics;
  return v_flex().id("pr-menu").absolute().left(spot.x).top(spot.y).w(width).p(m.pad).bg(t.popover).rounded(8).border_1().border_color(t.border).shadow_lg()
    .on_mouse_down("left", stop).on_mouse_down("right", stop)
    .children(items.map((item, i) => h_flex().id(`pr-menu-${i}`).h(m.row).flex_none().px(8).gap(m.gap).rounded(6).items_center()
      .when(i === at, (el) => el.bg(t.selected)).hover((s) => s.bg(t.hover))
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); does.pick(i, cx); })
      .when(item.checked !== undefined, (el) => el.child(div().size(m.check).flex_none().when(item.checked, (one) => one.child(uiGlyph("check", { size: m.check }).text_color(t.accent)))))
      .child(div().flex_1().min_w(0).truncate().child(item.label))
      .when(Boolean(item.hint), (el) => el.child(div().flex_none().text_size(11).text_color(i === at ? t.foreground : t.muted).child(item.hint)))));
}
