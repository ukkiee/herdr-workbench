// Editor pane: the files of one Herdr tab, each in a file tab, beside a conversation, alone in a
// tab of its own, or as a layout's block. A cmd-click (link.js), the path picker or a press
// in the Files panel opens a file through open-beside.js: in the editor pane of the
// conversation's tab, as the preview tab or pinned (editor-tabs.js), else in a popup.
// The tabs are drawn in one row over the shown view (tab-strip.js) whenever the pane holds one.
// The pane holds the tabs and a file view (file-view.js) for each tab once it has been shown:
// a tab never shown makes no view, so no editor (views.js viewPlan). The preview tab's editor
// is kept when the preview moves to another file and takes that file's text when its look is
// the same (views.js reusable); a pinned tab's editor is its own and is released with its view.
// Closing goes through one path for ×, a middle press and the tab menu (closeKind): the tabs it
// takes are set at the press, clean tabs close at once, and each tab with unsaved edits is shown
// in turn under a band that asks Save, Don't Save or Cancel (renderAsk). A tab not shown yet
// counts as unsaved while its draft may be on disk, by what the pane's draft folder held when it
// started (draft-tab.js tabUnsaved): when in doubt it is asked about, never closed unasked.
// The last tab closed takes a pane beside a conversation with it (tab-close.js paneToClose).
// The tabs come back after a restart from the pane's localStorage, and each tab's unsaved text
// from its draft in the app home (file-view.js, drafts.js), both kept under the pane's key
// (editor-start.js paneStart); a layout's block has none and keeps neither.
// Besides the tabs the pane does what is the copy's: taking open requests (request.js), the
// sent conversation (sent-conversation.js), the name of a tab it is alone in and an older
// build's handoff (viewer-tab.js), and the history behind the header's back (history.js).
import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, nextCommand, appHome, theme, exec, run, spaces, focused, panes, notify, shared, setShared, openOverlay, window as hostWindow } from "herdr";
import { noTabs, openPreview, openPinned, pin, activate, tabOf, closePlan, closeTabs, restoreText, CLOSE_KINDS } from "../../../core/domain/editor-tabs.js";
import { labelOf } from "../../../core/domain/document.js";
import { tabMenu, liveMenu, askedAfter, pressOf, paneToClose } from "../logic/tab-close.js";
import { unsaved } from "../../../core/domain/edit-state.js";
import { lookOf, reusable, viewPlan } from "../../../core/domain/views.js";
import { handoffFile, handoffFrom, tabProps, tabName, placeAfter, placeTab, ownTab, unplacedNotice } from "../../../core/app/viewer-tab.js";
import { editorId, paneStart, startTabs, readStored, keepRestore, liveKeys, withLive, withoutLive } from "../../../core/app/editor-start.js";
import { writeDraft, dropDraft, listDraftKeys, newLineId } from "../../out/draft-store.js";
import { fileKey } from "../../../core/app/drafts.js";
import { tabUnsaved, answerable } from "../logic/draft-tab.js";
import { start, open, back, canGoBack } from "../../../core/domain/history.js";
import { takeRequest } from "../../../core/app/request.js";
import { featuresOf } from "../../../core/app/viewer-popup.js";
import { CONVERSATIONS_KEY, OPENINGS_KEY, afterStart, afterRequest } from "../../../core/app/sent-conversation.js";
import { MOD, sharedKey } from "../../../core/ports/mod-name.js";
import { ShellPane } from "../../out/shell-pane.js";
import { paneRecords } from "../../out/pane-records.js";
import { FileView, askLang, wordsFor, viewerFiles, draftHost, newFindMemory } from "./file-view.js";
import { newEditor, cardEditor } from "./editors.js";
import { CardEditors } from "../logic/card-pool.js";
import { releasePane } from "../logic/view-life.js";
import { newStrip, renderTabStrip } from "./tab-strip.js";
import { withSortedProps } from "../../../core/domain/props-order.js";
import { machineOf } from "../../../core/app/machine.js";
import { ACTIONS, menuItems, labeled } from "../logic/file-menus.js";
import { BODY_ACTIONS, bodyFacts, bodyStep } from "../logic/editor-clipboard.js";
import { diffTarget } from "../logic/files-tree.js";
import { popupOverlay as diffOverlay, diffProps, anchorPane } from "../logic/diff-popup.js";
import { runFileAction, failureText } from "../shared/file-actions.js";
import { requestLogPath, requestFilesReveal } from "../shared/panel-requests.js";
import { readFileGit } from "../../out/file-git.js";
import { makeClock } from "../../out/clock.js";
import { makeGit } from "../../out/git.js";
import { makeHeadWatches } from "../../out/head-watch.js";

// The pane's localStorage, as editor-start.js readStored and keepRestore take it. A use that
// throws (the storage unread, the write refused) is told apart there.
const STORE = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, text) => localStorage.setItem(key, text),
};

// ms between the looks of the pane's own timer at its tab menu (watchMenu).
const MENU_LOOK = 100;

// Sets shared state `key` only when `after` differs from `before`: setting it draws every mod again.
function setChanged(key, before, after) {
  if (JSON.stringify(after) !== JSON.stringify(before)) setShared(key, after);
}

// The open editor panes' keys and the run each started in (editor-start.js liveKeys), and this
// run's id: made when the module loads, so a reload or a restart starts a new one.
const LIVE_KEY = sharedKey("editors");
const RUN = editorId(Date.now(), Math.random());

// Set before init by main.js (withBus): this.bus, the copy's side of the bus, pumped in render
// and, while a tab menu is open, in watchMenu; and this.menu(items, options), ui.js openMenu on
// that bus, for the tab menu and the body menu. The file screens' modules do not import ui.js, the git screens'
// (i18n.test.mjs).
export default class EditorPane {
  init(given, cx) {
    this.tabs = noTabs();
    // The question before a close, while a tab with unsaved edits is asked about (closeKind):
    // { ask, press, closed, saving }. ask: the tab ids still to ask about, the shown one first;
    // press: where the press that closed was (tab-close.js pressOf); closed: whether this close
    // took a tab yet; saving: Save was pressed and the save is under way.
    this.asking = null;
    // The views of the tabs shown so far, by tab id, and the view of no file while there is
    // no tab (the empty viewer of a layout block).
    this.views = new Map();
    this.blank = null;
    // The preview tab's editor once its view let it go, waiting for the next preview, as the
    // slot newEditor routes its typing through: { view, editor, look }.
    this.parked = null;
    // The markdown code cards' editors of every view here, and those the preview tab's cards
    // left for the next preview's (card-pool.js).
    this.cardEditors = new CardEditors(cardEditor);
    // The tab row's scroll and titles (tab-strip.js).
    this.strip = newStrip();
    // What the find bar of every tab here remembers while this copy lives (file-view.js).
    this.findMemory = newFindMemory();
    // Every editor this pane made, by editor: its slot.
    this.slots = new Map();
    // The files opened in this pane, for the header's back.
    this.visits = start();
    // The id of the last open request this copy took (request.js).
    this.answered = null;
    // The shell pane a shell code block's `>_` puts its command into (shell-pane.js).
    this.shellPane = new ShellPane();
    // The props it was opened with, which never change: those of now or those Herdr kept from
    // panes of before (editor-start.js paneStart), and which tell a pane beside a conversation
    // (tab-close.js).
    this.opened = { ...given, ...props() };
    const begin = paneStart(this.opened);
    // Whether this pane was opened alone in a new tab (viewer-tab.js), whose name follows the
    // shown file, rather than beside a conversation.
    this.ownTab = begin.ownTab;
    // What this kind of pane can do (viewer-popup.js featuresOf).
    this.features = featuresOf(this.opened);
    // The space value its opener gave (machine.js), which never changes. Without one the
    // pane is on this Mac.
    this.space = props()?.space ?? given?.space ?? null;
    // The key its tabs and drafts are kept under, null for a layout's block, which keeps
    // neither; listed among the open panes while the copy runs.
    this.editorKey = begin.key;
    if (this.editorKey) setChanged(LIVE_KEY, shared(LIVE_KEY), withLive(shared(LIVE_KEY), this.editorKey, RUN));
    // The cursor line of each open file (1-based), restored or seen when its tab was left, the
    // restore text last written (keepTabs), and whether this copy writes it: not when the
    // storage could not be read at the start, so the tabs it may hold are not written over.
    this.lines = {};
    this.kept = null;
    this.keeps = true;
    // What the pane's draft folder held as it started (draft-store.js listDraftKeys): null until
    // it answers, { keys } or { failure }. A pane that keeps no drafts has none.
    this.startDrafts = this.editorKey ? null : { keys: [] };
    if (this.editorKey) this.listDrafts(cx);
    // A pane split off a conversation carries its opening (viewer-popup.js besideSplit). Only
    // the first start of that opening changes the sent conversation (sent-conversation.js
    // takeOpening), however often this copy starts again.
    this.takeOpened(given);
    // The tabs it had before a restart (editor-start.js startTabs), else the file its props name,
    // pinned: it was put here on purpose.
    const stored = this.editorKey ? readStored(STORE) : null;
    const begun = startTabs({ stored, file: begin.file });
    this.kept = stored?.text ?? null;
    this.keeps = begun.keeps;
    this.lines = begun.lines;
    this.tabs = begun.pane;
    const shown = this.tabs.tabs.find((t) => t.id === this.tabs.active);
    if (shown) this.visits = open(this.visits, shown.file);
    // The clock of the git reads of its tabs' menus and change marks, closed with the copy.
    this.clock = makeClock((ms, fire) => cx.timer.after(ms, fire));
    // The file views' change marks (file-view.js, change-track.js): one git runner per machine
    // for all the tabs, so the reads of their HEAD files, which a commit starts together, wait
    // in one runner's queue (git.js PARALLEL) rather than each past Herdr's limit of running
    // execs; and one HEAD watch per repository (head-watch.js), poked by a "changed" on the bus
    // (event) and told by render that the pane is drawn.
    const runners = new Map();
    this.gitOf = (on) => {
      const key = on ?? null;
      if (!runners.has(key)) runners.set(key, makeGit(exec, key, { wait: this.clock.wait }));
      return runners.get(key);
    };
    this.heads = makeHeadWatches({ gitOf: this.gitOf });
    this.pokeHeads(cx);
    this.sync(cx, noTabs());
    if (begin.handoff) this.receive(begin.handoff, cx);
    this.listen(cx);
    askLang(this, cx, 0);
    // The tab menus open and whether an answer is waiting to be drawn (openTabMenu, watchMenu).
    this.menusOpen = 0;
    this.menuAnswered = false;
    // The body editor a body menu took the keyboard from, until Herdr hands the keyboard back
    // (takeKeys): { view, editor }, or null.
    this.bodyKeys = null;
    // Refused by Herdr (past its limit of outstanding tasks), the menu's answer waits for a
    // render to be pumped and is drawn by its task alone.
    try {
      this.menuLook = cx.timer.every(MENU_LOOK, (cx) => this.watchMenu(cx));
    } catch {
      this.menuLook = null;
    }
  }

  // The view shown: the active tab's, or the empty one.
  active() {
    return this.views.get(this.tabs.active) ?? this.blank;
  }

  // Opening `file`: "preview" (an open request's, a link) or "pin" (an open request's, the
  // props' file). Every way of opening a file ends here, and it is the only place that adds to
  // the history. A file already open shows in its tab, pinned there by "pin" (its rows give way
  // to the editor, as a double press on the tab does). line, column: where the cursor goes,
  // 1-based (no line: where it was).
  open(file, how, cx, { line = null, column = null } = {}) {
    const before = this.tabs;
    this.tabs = how === "pin" ? openPinned(before, file) : openPreview(before, file, (id) => this.unsavedTab(id));
    this.visits = open(this.visits, file);
    this.sync(cx, before);
    const was = tabOf(before, file);
    if (how === "pin" && was && !was.pinned) this.views.get(was.id)?.repaint(cx);
    if (line !== null) this.active()?.aimAt(line, column, cx);
  }

  // The views follow the tabs (views.js viewPlan): a closed tab's view goes, the preview's
  // editor kept for the next one (`before`: the tabs as they were, which say whether it was
  // the preview), and the active tab gets a view if it has none yet.
  sync(cx, before) {
    this.noteLine(this.views.get(before.active));
    const plan = viewPlan(this.tabs, [...this.views.keys()]);
    for (const id of plan.drop) {
      const view = this.views.get(id);
      this.views.delete(id);
      const was = before.tabs.find((tab) => tab.id === id);
      view.dispose(cx, Boolean(was && !was.pinned));
    }
    if (plan.make !== null) {
      const tab = this.tabs.tabs.find((t) => t.id === plan.make);
      const view = new FileView(this, tab, cx);
      this.views.set(tab.id, view);
      // A tab brought back by a restart opens on the line its cursor was on.
      if (this.lines[tab.file]) view.aimAt(this.lines[tab.file], 1, cx);
    }
    if (this.tabs.active === null && !this.blank) this.blank = new FileView(this, { id: null, file: null }, cx);
    if (this.tabs.active !== null && this.blank) {
      this.blank.dispose(cx, false);
      this.blank = null;
    }
    // Only the shown tab's change marks read HEAD every few seconds, and only while the pane is
    // drawn (render): a pane behind another Herdr tab keeps its active tab.
    for (const [id, view] of this.views) view.showChanges(id === this.tabs.active, cx);
    // The question is about the tab it shows: another tab shown, or that tab gone, ends it.
    if (this.asking && this.tabs.active !== this.asking.ask[0]) this.asking = null;
    this.keepTabs();
    cx.notify();
  }

  // ---- what a restart brings back (editor-start.js)

  // The tabs, the shown one and each tab's cursor line, kept in localStorage (editor-tabs.js
  // restoreText) whenever they change; a write that fails is tried again at the next change
  // (editor-start.js keepRestore). Lines of files no tab holds are let go.
  keepTabs() {
    if (!this.editorKey || !this.keeps) return;
    for (const file of Object.keys(this.lines)) if (!tabOf(this.tabs, file)) delete this.lines[file];
    this.kept = keepRestore(STORE, this.kept, restoreText(this.tabs, this.lines));
  }

  // The cursor line of `view` as it is now, for the restore text: when its tab is left, and when
  // the copy goes. A view without an editor keeps the line it had.
  noteLine(view) {
    const line = view?.cursorLine();
    if (line && view.file) this.lines[view.file] = line;
  }

  // The keys of the editor panes open in this run, for the drafts offered back (file-view.js).
  liveEditors() {
    return liveKeys(shared(LIVE_KEY), RUN);
  }

  // ---- the host of the file views (file-view.js)

  words() {
    return wordsFor(this);
  }

  previewing(view) {
    const tab = this.tabs.tabs.find((t) => t.id === view.tab);
    return tab ? !tab.pinned : false;
  }

  // The preview tab's view takes the parked editor when it has the same look, with the new text
  // put in by set_value (which empties its undo history); with another look the parked one is
  // released and a new one made.
  makeEditor(view, options) {
    const look = lookOf(options);
    const parked = this.parked;
    if (parked && this.previewing(view)) {
      this.parked = null;
      if (reusable(parked.look, look)) {
        parked.view = view;
        parked.editor.set_value(options.value);
        return parked.editor;
      }
      this.release(parked);
    }
    const slot = { view, editor: null, look };
    slot.editor = newEditor(options, slot);
    this.slots.set(slot.editor, slot);
    return slot.editor;
  }

  // `park`: keep the editor for the next preview (the preview tab's view let it go). Else, or
  // for an editor this pane did not make, it is released.
  freeEditor(view, editor, park = this.previewing(view)) {
    const slot = this.slots.get(editor);
    if (!slot) {
      editor.release();
      return;
    }
    if (!park) {
      this.release(slot);
      return;
    }
    if (this.parked && this.parked !== slot) this.release(this.parked);
    slot.view = null;
    this.parked = slot;
  }

  release(slot) {
    this.slots.delete(slot.editor);
    slot.view = null;
    if (this.parked === slot) this.parked = null;
    slot.editor.release();
  }

  // The first typing in the preview tab pins it; the editor stays with it.
  typed(view, cx) {
    if (!this.previewing(view)) return;
    this.tabs = pin(this.tabs, view.tab);
    this.keepTabs();
    cx.notify();
  }

  // Pinning the tab of `view`: its rows give way to the editor (file-view.js repaint).
  pin(view, cx) {
    this.tabs = pin(this.tabs, view.tab);
    view.repaint(cx);
    this.keepTabs();
    cx.notify();
  }

  // A markdown link to a file: it opens as a preview, as a cmd-click does.
  navigate(file, cx) {
    this.open(file, "preview", cx);
    this.nameTab();
  }

  canGoBack() {
    return canGoBack(this.visits);
  }

  // Back to the file before this one, in its tab or as the preview. Not through open(), which
  // would add the file being left to the history again.
  goBack(cx) {
    if (!canGoBack(this.visits)) return;
    this.visits = back(this.visits);
    const before = this.tabs;
    this.tabs = openPreview(before, this.visits.file, (id) => this.unsavedTab(id));
    this.sync(cx, before);
    this.nameTab();
  }

  // Keep beside and × are a popup's.
  conversation() {
    return null;
  }

  keepBeside() {}

  closePopup() {}

  escape() {
    return false;
  }

  // "Open in a new tab": a tab whose only pane is an editor pane on the file of `view`, right after
  // the tab this pane is in, and shown. The same file opens a new tab every time. Unsaved edits
  // go with it as the new pane's draft, under the editor id its props carry, which it brings back
  // as it reads the file (file-view.js revive), and this view goes back to the disk text; when
  // the draft cannot be written they stay here and the tab opens on the disk text.
  openTab(view, cx) {
    const file = view.file;
    if (!file) return;
    // Taken now, while the click is handled: focused() is this pane's tab.
    const before = spaces();
    const place = placeAfter(before, focused());
    const edit = view.editOf(file);
    const editor = editorId(Date.now(), Math.random());
    const space = this.space ?? null;
    cx.spawn(async (cx) => {
      let handed = false;
      // The new pane's first draft, under a line of its own: the new pane reads and so knows it.
      const id = { at: Date.now(), line: newLineId(), seq: 1 };
      if (edit) {
        const draft = await writeDraft(draftHost, { editor, space, file, mark: view.markOf(edit.disk), text: edit.text, at: Date.now() }, { id });
        handed = draft.written === true;
      }
      try {
        run("tab.new", withSortedProps({
          name: tabName(file), ...(place ? { space: place.space } : {}),
          mod: MOD, props: tabProps({ file, space, editor }),
        }));
      } catch {
        if (handed) dropDraft(draftHost, { editor, space, file }, { known: { [id.line]: id.seq } });
        return;
      }
      if (handed && !view.gone) view.handedOff(file, edit, cx);
      // A tab Herdr refused to move or show is still open, with no notification: moved
      // already when only tab.select was refused, else where Herdr put it.
      const placed = place ? await placeTab({ spaces, run, sleep: (ms) => cx.sleep(ms) }, { before, place }) : null;
      if (placed === "missing") notify(unplacedNotice(file, this.words()));
      cx.notify();
    });
  }

  // The system's language is known: the shown rendering speaks it.
  langKnown(cx) {
    this.active()?.syncDocument(cx);
  }

  // ---- the copy's own

  // A tab opened by an older build taking the unsaved edits its opener handed over
  // (viewer-tab.js), into the view of their file.
  receive(id, cx) {
    const path = `${appHome()}/data/${MOD}/${handoffFile(id)}`;
    cx.spawn(async (cx) => {
      const text = await viewerFiles.read(path).catch(() => null);
      exec("rm", ["-f", path]).catch(() => null);
      const handoff = handoffFrom(text, { id, now: Date.now() });
      if (!handoff?.edit) return;
      const view = this.views.get(tabOf(this.tabs, handoff.file)?.id);
      view?.receiveEdit(handoff.file, handoff.edit, cx);
    });
  }

  // The name of a tab this pane is alone in follows the shown file: after a link, back, a tab
  // pressed, and an open request. Not at the start, where tab.new already named it and the shown tab may still be
  // the opener's.
  nameTab() {
    const file = this.active()?.file;
    if (!this.ownTab || !file) return;
    const id = ownTab(focused(), panes(), paneRecords());
    if (!id) return;
    try {
      run("tab.rename", { id, name: tabName(file) });
    } catch {}
  }

  // Taking files from open-beside.js while this copy is showing: `<mod>.show` (MOD) wakes it, and
  // the request waits in the data folder (request.js). Only a request for this pane's space
  // is taken, since a file on another machine than the space's is not one it can show, and only
  // one for the Herdr tab shown (a showing copy's tab is the one focused() names). The
  // request says how the file opens (preview or pinned), where the cursor goes, and whether its
  // conversation becomes the tab's sent conversation.
  listen(cx) {
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        // pane.go gave this copy the keyboard (mod.json "focusable"), or a popup over it closed.
        if (command === "focus") {
          this.takeKeys();
          continue;
        }
        // A click inside the markdown rendering's chunks (markdown-document.js): every showing
        // copy hears it, and only the one with clicks waiting has work.
        if (command === "click") {
          this.active()?.document.act(cx);
          continue;
        }
        if (command !== "show" || !this.features.requests) continue;
        const folder = `${appHome()}/data/${MOD}`;
        const request = await takeRequest(viewerFiles, { folder, answered: this.answered, now: Date.now(), space: this.space, spaces: spaces(), tab: focused()?.tab ?? null });
        if (!request) continue;
        this.answered = request.id;
        if (request.remember) this.keepSent(request.conversation);
        this.open(request.file, request.how, cx, { line: request.line, column: request.column });
        this.nameTab();
      }
    });
  }

  // The sent conversation (sent-conversation.js afterRequest): `conversation`, the pane that
  // sent this viewer a file, is remembered for its tab; null, a request that names none, takes
  // this viewer's tab out. This copy's opening still kept with no tab (this.unfilled) gets the
  // tab of the conversation its props named once that pane shows. Setting shared state draws
  // every mod again, so each value is set only when it changes.
  keepSent(conversation) {
    const conversations = shared(CONVERSATIONS_KEY);
    const openings = shared(OPENINGS_KEY);
    const after = afterRequest({ conversation, unfilled: this.unfilled, props: props(), focused: focused(), panes: panes(), spaces: spaces(), conversations, openings, records: paneRecords() });
    setChanged(CONVERSATIONS_KEY, conversations ?? {}, after.conversations ?? {});
    setChanged(OPENINGS_KEY, openings, after.openings);
    this.unfilled = after.unfilled;
  }

  // The opening in this copy's props, taken on its first start only (sent-conversation.js
  // afterStart): its conversation remembered for the tab, or the viewer's tab forgotten. An
  // opening left with no tab is kept in this.unfilled for the requests this copy takes.
  takeOpened(given) {
    const conversations = shared(CONVERSATIONS_KEY);
    const openings = shared(OPENINGS_KEY);
    const after = afterStart({ given, props: props(), focused: focused(), panes: panes(), spaces: spaces(), conversations, openings, records: paneRecords() });
    setChanged(CONVERSATIONS_KEY, conversations ?? {}, after.conversations ?? {});
    setChanged(OPENINGS_KEY, openings, after.openings);
    this.unfilled = after.unfilled;
  }

  // A press on a tab's name: the tab shows, and a double press pins it.
  pressTab(id, count, cx) {
    const before = this.tabs;
    this.tabs = activate(before, id);
    this.sync(cx, before);
    const view = this.active();
    if (count === 2 && view) this.pin(view, cx);
    view?.focus.focus();
    this.nameTab();
  }

  // The files the pane has drafts of, listed once as it starts, for its tabs not shown yet.
  listDrafts(cx) {
    const key = this.editorKey;
    cx.spawn(async (cx) => {
      const start = await listDraftKeys(draftHost, key);
      this.startDrafts = start;
      cx.notify();
    });
  }

  // Whether the tab `id` counts as unsaved (draft-tab.js tabUnsaved): its view's edits, or a
  // draft not read yet that may be on disk.
  unsavedTab(id) {
    const tab = this.tabs.tabs.find((t) => t.id === id);
    if (!tab) return false;
    const view = this.views.get(id);
    return tabUnsaved({
      state: view ? view.draftState : null,
      edited: Boolean(view && unsaved(view.edits, view.file)),
      start: this.startDrafts,
      key: fileKey(this.space ?? null, tab.file),
    });
  }

  // Closing `kind` (editor-tabs.js CLOSE_KINDS) relative to the tab `id`: ×, a middle press
  // or the tab menu. A question still open ends. The tabs it takes are those of the press: the
  // clean ones go at once, then each one unsaved is asked about in turn (askNext). press: where
  // the press was (pressed), taken in it (focused() names the shown tab while a press in it is
  // handled).
  closeKind(kind, id, cx, press = this.pressed()) {
    this.asking = null;
    const plan = closePlan(this.tabs, kind, id, (other) => this.unsavedTab(other));
    const closed = this.dropTabs(plan.close, cx);
    this.askNext({ ask: plan.ask, press, closed, saving: false }, cx);
  }

  // Where a press that closes tabs is, for the pane that may go with the last one (tab-close.js
  // pressOf). Called in the press.
  pressed() {
    return pressOf({ focused: focused(), panes: panes() });
  }

  // The tabs `ids` close; says whether any did.
  dropTabs(ids, cx) {
    if (!ids.length) return false;
    const before = this.tabs;
    this.tabs = closeTabs(before, ids);
    this.sync(cx, before);
    this.active()?.focus.focus();
    this.nameTab();
    return true;
  }

  // The first tab of state.ask shows with the question band; with none left the close is done.
  askNext(state, cx) {
    if (!state.ask.length) {
      this.asking = null;
      if (state.closed && this.tabs.tabs.length === 0) this.closePane(state.press);
      cx.notify();
      return;
    }
    const before = this.tabs;
    this.tabs = activate(before, state.ask[0]);
    this.sync(cx, before);
    this.asking = state;
    this.active()?.focus.focus();
    this.nameTab();
    cx.notify();
  }

  // The band's answer about the tab it shows: "save" closes it once saved (a failed save keeps
  // it, with the header's status saying why, and ends the question), "discard" closes it at once
  // with its edits, "cancel" leaves it and every tab still to ask about open. Until the tab has
  // looked for its draft only "cancel" is taken (draft-tab.js answerable). Neither close waits
  // for the draft's delete: one that fails leaves the draft to come back with the file.
  answer(choice, cx) {
    const state = this.asking;
    if (!state || state.saving) return;
    const id = state.ask[0];
    const view = this.views.get(id);
    if (!answerable(choice, view ? view.draftState : null)) return;
    if (choice === "cancel") {
      this.asking = null;
      cx.notify();
      return;
    }
    if (choice === "discard") {
      view.discardDraft();
      this.closeAsked(state, id, cx);
      return;
    }
    state.saving = true;
    cx.notify();
    try {
      view.saveThen(cx, (clean, cx) => this.saveEnded(state, id, clean, cx));
    } catch {
      // The save could not start (Herdr refused the task): the band takes presses again.
      state.saving = false;
      this.asking = null;
      cx.notify();
    }
  }

  // The save asked by the band ended: a clean tab closes now, its draft's delete going on behind.
  // Edits left (a failed save, typing during it) keep the tab, and the question ends.
  saveEnded(state, id, clean, cx) {
    if (this.asking !== state) return;
    state.saving = false;
    if (!clean) {
      this.asking = null;
      cx.notify();
      return;
    }
    this.closeAsked(state, id, cx);
  }

  // A tab's look for its draft ended (file-view.js revive, draft-tab.js lookTold): the first one,
  // or a later one that read the draft after one that failed. The tab the band asks about that
  // turns out clean closes without a question; else the band's buttons take presses now.
  draftRead(view, cx) {
    const state = this.asking;
    if (state && !state.saving && state.ask[0] === view.tab && !this.unsavedTab(view.tab)) {
      this.closeAsked(state, view.tab, cx);
      return;
    }
    cx.notify();
  }

  // The tab asked about goes, with the tabs to ask about that are clean by now (tab-close.js
  // askedAfter); the next one still unsaved is asked about.
  closeAsked(state, id, cx) {
    const rest = askedAfter(this.tabs, state.ask, (other) => this.unsavedTab(other));
    this.asking = null;
    const closed = this.dropTabs([id, ...rest.close], cx) || state.closed;
    this.askNext({ ask: rest.ask, press: state.press, closed, saving: false }, cx);
  }

  // The last tab closed: a pane beside a conversation goes too, the tab's only pane stays empty
  // (tab-close.js paneToClose). Looked at again now, as the panes may have changed since the
  // press: it goes only when the one pane of this mod in that Herdr tab is the same as then.
  closePane(press) {
    const pane = paneToClose({ props: this.opened, press, panes: panes() });
    if (!pane) return;
    try {
      run("pane.close", { pane });
    } catch {}
  }

  // A right press on a tab: its menu (tab-close.js tabMenu) where the press was. Where the press
  // was, the file and its machine are taken now, in the press: the answer comes after the menu
  // closes. Show Diff and Show History open off and turn on once the file's git facts are read
  // behind the open menu (ui.js openMenu's live); a machine not listed yet reads nothing.
  openTabMenu(id, event, cx) {
    if (!this.menu) return;
    const press = this.pressed();
    const tr = this.words();
    const pane = this.tabs;
    const tab = pane.tabs.find((t) => t.id === id) ?? null;
    const place = machineOf({ space: this.space }, spaces());
    const platform = hostWindow()?.platform ?? null;
    const where = { remote: place.unlisted ? null : place.remote, platform };
    // The pane a Diff popup's Keep Beside splits: this one, which has the focus in the press.
    const anchor = anchorPane({ focused: focused(), panes: panes() });
    // The file's git facts once read: { root, diff } (diff: files-tree.js diffTarget's).
    let git = null;
    const menu = liveMenu((facts) => tabMenu(pane, id, tr, where, facts));
    if (tab && !place.unlisted) {
      cx.spawn(async () => {
        let r = null;
        try {
          r = await readFileGit(exec, tab.file, { on: place.machine, wait: this.clock.wait });
        } catch {}
        const root = r?.ok ? r.root : null;
        git = { root, diff: root ? diffTarget({ repoRoot: root, on: place.machine, path: r.path, mark: r.mark }) : null };
        menu.settle({ diff: Boolean(git.diff), repo: Boolean(root) });
      });
    }
    this.bodyKeys = null;
    cx.spawn(async (cx) => {
      this.menusOpen += 1;
      let picked = null;
      try {
        picked = await this.menu(menu.rows(), { at: event?.position, lang: tr.lang, live: menu.open });
      } finally {
        this.menusOpen -= 1;
      }
      // Closed without a pick (Esc, a press beside it): the keyboard comes back as soon as the
      // menu answers, not only when Herdr's "focus" for the closed popup comes.
      if (!picked) this.takeKeys();
      if (picked === "keep") this.keepOpen(id, cx);
      else if (CLOSE_KINDS.includes(picked)) this.closeKind(picked, id, cx, press);
      else if (picked && tab) await this.tabAction(picked, tab, { on: place.machine, platform, git, anchor, tr }, cx);
      this.menuAnswered = true;
      cx.notify();
    });
  }

  // A file pick in a tab's menu (file-actions.js runFileAction) on that tab's file. A failure is
  // told in a notification under the pick's name: the pane has no error line.
  async tabAction(picked, tab, { on, platform, git, anchor, tr }, cx) {
    const target = { path: tab.file, relative: tab.file, on, folder: false, platform, diff: git?.diff ?? null, repo: git?.root ?? null };
    const host = {
      exec,
      openDiff: (diff) => openOverlay(diffOverlay("diff", diffProps(diff), { anchor, lang: tr.lang })),
      logPath: (request) => requestLogPath(request),
      reveal: (request) => requestFilesReveal(request),
    };
    const r = await runFileAction(picked, target, host, cx);
    if (!r.ok) notify({ title: tr(ACTIONS[picked]?.key ?? picked), body: failureText(picked, r, tr), level: "warning" });
  }

  // The init timer's look at the tab menu. After a pick the tab row has been seen to stay as it
  // was for seconds, until something else redrew the window (docs/herdr-mod-platform.md), and a
  // timer set in init is what draws reliably here: so while a menu is open the bus is pumped
  // here, without waiting for a render, and an answer handled is drawn here too. With neither it does nothing,
  // so it never redraws the window on its own.
  watchMenu(cx) {
    if (this.menusOpen > 0) this.bus?.pump(cx);
    if (!this.menuAnswered) return;
    this.menuAnswered = false;
    cx.notify();
  }

  // A right press in a view's editor (file-view.js bodyMenu): cut, copy and paste where the
  // press was (editor-clipboard.js). target: { editor, editable, range, text }, the selection
  // and the editor's text taken at the press. Paste is on when the clipboard holds text now; the pick reads it again.
  // However the menu closes, picked or not, the keyboard goes back to that editor.
  openBodyMenu(view, target, event, cx) {
    if (!this.menu) return;
    const tr = this.words();
    let clip;
    try {
      clip = cx.read_from_clipboard();
    } catch {}
    const rows = labeled(menuItems("body", bodyFacts({ range: target.range, editable: target.editable, clip }), BODY_ACTIONS), tr);
    const keys = { view, editor: target.editor };
    this.bodyKeys = keys;
    cx.spawn(async (cx) => {
      this.menusOpen += 1;
      let picked = null;
      try {
        picked = await this.menu(rows, { at: event?.position, lang: tr.lang });
      } finally {
        this.menusOpen -= 1;
      }
      if (picked) this.bodyAction(view, target, picked, cx);
      // Herdr's "focus" for the closed popup may come before this answer or after it: before,
      // it has put the keyboard on the editor already and cleared bodyKeys; after, it still finds them.
      this.keysTo(keys);
      this.menuAnswered = true;
      cx.notify();
    });
  }

  // A body menu's pick, on the text as it is now. Nothing is done when the view holds another
  // editor by now, or the pick is off for this moment, or the text is no longer the one pressed
  // (editor-clipboard.js bodyStep): the menu closed on a state that changed under it.
  bodyAction(view, target, picked, cx) {
    const editor = target.editor;
    if (view.bodyTarget()?.editor !== editor) return;
    let text;
    try {
      text = editor.value();
    } catch {
      return;
    }
    let clip;
    try {
      if (picked === "pasteText") clip = cx.read_from_clipboard();
    } catch {}
    const step = bodyStep(picked, { text, pressed: target.text, range: target.range, editable: target.editable, clip });
    if (!step.ok) return;
    if (step.copy !== null) cx.write_to_clipboard(step.copy);
    if (step.insert !== null) view.replaceBody(editor, step.range, step.insert, cx);
  }

  // Herdr hands this copy the keyboard (mod.json "focusable": pane.go onto it, or a popup over it
  // closed): to the body editor a body menu was opened from, else to the shown view.
  takeKeys() {
    const keys = this.bodyKeys;
    this.bodyKeys = null;
    if (!keys || !this.keysTo(keys)) this.active()?.focus.focus();
  }

  // The keyboard to `keys.editor`, while it is still the body editor of the shown view. Says
  // whether it went there.
  keysTo(keys) {
    if (this.active() !== keys.view || keys.view.bodyTarget()?.editor !== keys.editor) return false;
    try {
      keys.editor.focus();
    } catch {
      return false;
    }
    return true;
  }

  // Keep Tab Open: the preview tab `id` is pinned where it stands.
  keepOpen(id, cx) {
    const view = this.views.get(id);
    if (view) {
      this.pin(view, cx);
      view.focus.focus();
      return;
    }
    this.tabs = pin(this.tabs, id);
    this.keepTabs();
    cx.notify();
  }

  // The band over the asked tab's view: its question and Save, Don't Save, Cancel.
  renderAsk(t, tr) {
    const state = this.asking;
    const tab = this.tabs.tabs.find((x) => x.id === state.ask[0]);
    const name = tab ? labelOf(tab.file, null).name : "";
    return h_flex().id("editor-ask").w_full().flex_none().gap(8).px(10).py(5).items_center()
      .border_b(1).border_color(t.border).bg(t.raised).text_size(12.5)
      .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(tr("editor.ask.text", { name })))
      .child(this.renderAnswer(t, "save", tr("editor.ask.save"), state))
      .child(this.renderAnswer(t, "discard", tr("editor.ask.discard"), state))
      .child(this.renderAnswer(t, "cancel", tr("editor.ask.cancel"), state));
  }

  // One of the band's buttons, drawn as the header's status buttons are (header.js). While the
  // save runs none takes a press, nor Save and Don't Save while the tab looks for its draft
  // (draft-tab.js answerable), and those are dimmed.
  renderAnswer(t, choice, label, state) {
    const view = this.views.get(state.ask[0]);
    const off = state.saving || !answerable(choice, view ? view.draftState : null);
    const el = h_flex().id(`editor-ask-${choice}`).flex_none().h(24).px(8).items_center().rounded(4)
      .border(1).border_color(choice === "save" ? (t.accent ?? t.border) : t.border).text_size(12)
      .text_color(off ? t.dim : t.foreground)
      .child(label);
    if (off) return el;
    return el.cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_event, cx) => this.answer(choice, cx));
  }

  // The copy goes: a menu it opened stops waiting for its answer, edits not known to be in a
  // draft are written at once (file-view.js flushDraft, which waits for no earlier write), and
  // the tabs are kept with the shown tab's cursor line. Its drafts stay: close comes when the
  // app quits too. Herdr gives close 250 ms, so a write that takes longer is lost with the last
  // seconds of typing. Then every view and editor it holds goes (view-life.js
  // releasePane): a closed copy is never freed, so what it reaches goes now. The writes took
  // their texts already.
  async close(cx) {
    this.menuLook?.cancel();
    this.menuLook = null;
    this.heads?.close();
    if (this.pokes) {
      this.pokes.closed = true;
      this.pokes.wake?.();
    }
    this.clock?.close();
    this.bus?.stop();
    const writes = [...this.views.values()].map((view) => view.flushDraft()).filter(Boolean);
    this.noteLine(this.active());
    this.keepTabs();
    if (this.editorKey) setChanged(LIVE_KEY, shared(LIVE_KEY), withoutLive(shared(LIVE_KEY), this.editorKey));
    releasePane(this, cx);
    // localStorage writes in the background; on quit the write has to land before the app goes.
    try {
      writes.push(localStorage.flush());
    } catch {}
    await Promise.all(writes).catch(() => null);
  }

  // An event of the bus (main.js withBus): a git write of Workbench's may have moved HEAD, so
  // the HEAD watches read it now (head-watch.js): those of the repository the "changed" names,
  // on any machine, as it names no machine; every one for a "changed" without a root, which
  // stands for events that went unseen. An event comes with no cx (main.js withBus), so the
  // pane's own task (pokeHeads) pokes; without that task the read waits for the pane's next
  // drawing or HEAD timer (head-watch.js poke).
  event(e) {
    if (e?.type !== "changed") return;
    const root = typeof e.root === "string" && e.root !== "" ? e.root : null;
    const pokes = this.pokes;
    if (!pokes) {
      if (root) this.heads?.pokeRoot(root);
      else this.heads?.poke();
      return;
    }
    if (root) pokes.roots.add(root);
    else pokes.all = true;
    pokes.wake?.();
  }

  // The task that makes the bus's pokes (event) with a cx of its own, for as long as the copy
  // lives. One Herdr refuses leaves the pokes to the next drawing.
  pokeHeads(cx) {
    const pokes = { roots: new Set(), all: false, wake: null, closed: false };
    this.pokes = pokes;
    try {
      cx.spawn(async (cx) => {
        while (!pokes.closed) {
          if (!pokes.all && pokes.roots.size === 0) {
            await new Promise((go) => { pokes.wake = go; });
            pokes.wake = null;
            continue;
          }
          const all = pokes.all, roots = [...pokes.roots];
          pokes.all = false;
          pokes.roots.clear();
          if (all) this.heads.poke(null, cx);
          else for (const root of roots) this.heads.pokeRoot(root, cx);
        }
      });
    } catch {
      this.pokes = null;
    }
  }

  // What the tab row draws and where its presses go (tab-strip.js).
  stripTabs() {
    return {
      tabs: this.tabs.tabs.map((tab) => ({ id: tab.id, file: tab.file, pinned: tab.pinned, unsaved: this.unsavedTab(tab.id) })),
      active: this.tabs.active,
      onPress: (id, count, cx) => this.pressTab(id, count, cx),
      onClose: (id, cx) => this.closeKind("this", id, cx),
      onMenu: (id, event, cx) => this.openTabMenu(id, event, cx),
    };
  }

  // The tab row over the active tab's view; with no tab, the empty view alone.
  render(cx) {
    // A menu's answer settles in this copy's own pump (ui.js openMenu).
    this.bus?.pump(cx);
    // A pane behind another Herdr tab is not drawn, and its HEAD watches read nothing until it is.
    this.heads?.drawn(cx);
    const view = this.active();
    if (this.tabs.tabs.length === 0) return view.render(cx);
    const t = theme();
    const tr = this.words();
    return v_flex().id("editor-pane").size_full().min_h(0).bg(t.background)
      .child(renderTabStrip(t, this.strip, this.stripTabs(), tr))
      .when(Boolean(this.asking), (el) => el.child(this.renderAsk(t, tr)))
      .child(v_flex().flex_1().min_h(0).w_full().child(view.render(cx)));
  }
}
