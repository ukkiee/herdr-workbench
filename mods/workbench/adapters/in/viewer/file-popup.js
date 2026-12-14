// The viewer's two overlays. A viewer popup (ViewerPopup) shows one file above the window, read
// only and with no editor made for it, closed with closeOverlay(props().overlay): a file view
// (file-view.js) whose code and sources are code rows and whose code blocks are lines, whose
// header has Diff (a Files panel popup's file with a git mark), keep beside, new tab, the
// default app, Finder and ×, and whose links and back stay in the popup. Its code and sources
// start at the line its props carry, marked (line-aim.js popupStart). Herdr opens it with
// the props of viewer-popup.js popupProps, for a cmd-click or a pick (open-beside.js) and for a
// file pressed in the Files panel (ui.js openFilePopup). Any other copy Herdr shows as an
// overlay is the path picker (PickerOverlay, picker-view.js), opened by mod.open (the mod.json
// overlay): it takes no requests, since it would answer them itself, and reads no file.
//
// No module this file reaches imports EditorState (tools/viewer-modules.test.mjs): the editor
// pane's editors come from editors.js, which only editor-pane.js imports. Find (cmd-F) works in
// a markdown rendering only: code rows have no find yet.
import { props, nextCommand, theme, run, spaces, focused, panes, notify, shared, setShared, closeOverlay, openOverlay, exec } from "herdr";
import { start, open, back, canGoBack } from "../../../core/domain/history.js";
import { popupOf, popupExits, popupFailedNotice, featuresOf, POPUP_KEY, popupToClose, POPUP_CLOSED_KEY, closedNote, showsOpened, shownDiff } from "../../../core/app/viewer-popup.js";
import { popupOverlay as diffOverlay, diffProps, strayPress } from "../logic/diff-popup.js";
import { diffTarget } from "../logic/files-tree.js";
import { popupStart } from "../logic/line-aim.js";
import { readMark } from "../../out/files-data.js";
import { ShellPane } from "../../out/shell-pane.js";
import { openBeside } from "../../out/open-beside.js";
import { PathPicker } from "../picker/picker-view.js";
import { FileView, askLang, wordsFor, newFindMemory } from "./file-view.js";

// How often a Files panel popup reads its file's git mark again, for its Diff button.
const MARK_POLL_MS = 10000;
// ms: a first read still unanswered then is made again once (FileView readAgain).
const FIRST_LOOK_MS = 6000;

// Sets shared state `key` only when `after` differs from `before`: setting it draws every mod again.
function setChanged(key, before, after) {
  if (JSON.stringify(after) !== JSON.stringify(before)) setShared(key, after);
}

export class ViewerPopup {
  init(given, cx) {
    this.popup = popupOf(props()) ?? popupOf(given);
    // The popup's keep beside, new tab, × and Esc, one at a time (viewer-popup.js popupExits).
    this.exits = popupExits({ run, spaces, focused, panes, notify, close: () => closeOverlay(props().overlay), words: () => this.words() });
    this.visits = start();
    this.shellPane = new ShellPane();
    // A popup is no tab of its own: a shell block's `>_` starts its shell where the sent
    // conversation is (shell-pane.js).
    this.ownTab = false;
    // What a popup can do (viewer-popup.js featuresOf): it only reads.
    this.features = featuresOf({ ...given, ...props() });
    this.space = props()?.space ?? given?.space ?? null;
    // What the find bar remembers while the popup lives, across the files its links show
    // (file-view.js).
    this.findMemory = newFindMemory();
    // How it closed: "escape" when Esc closed it, which the Files panel is told (close).
    this.how = null;
    // The Diff button's target (view-diff.js openDiff's argument), or null: what the Files
    // panel gave, then what the file's git mark says at each read of it (watchMark).
    this.diff = this.popup?.diff ?? null;
    this.marks = null;
    this.marking = false;
    this.closed = false;
    // A popup carries no opening and leaves the sent conversation alone.
    this.replacePopup(given);
    const file = given?.file ?? props()?.file ?? null;
    if (file) this.visits = open(this.visits, file);
    // The file is read from a timer, and once more should that read still have no answer
    // (FileView readAgain): a popup opened in the press that closed another may not hear a
    // read started in init.
    this.view = new FileView(this, { id: null, file: null }, cx);
    // A cmd-click on `path:line:column`: code and source rows open at that line, marked, once
    // the file is read (FileView aimAt). A markdown rendering and a picture have no lines to start at.
    const aim = popupStart(props()) ?? popupStart(given);
    if (file && aim) this.view.aimAt(aim.line, aim.column, cx);
    if (file) {
      this.view.setContent({ state: "loading" }, cx);
      cx.timer.after(0, (cx) => {
        if (!this.closed) this.view.show(file, cx);
      });
      cx.timer.after(FIRST_LOOK_MS, (cx) => {
        if (!this.closed) this.view.readAgain(cx);
      });
    }
    this.watchMark(cx);
    // A popup takes the keyboard as it shows, so cmd-F finds before a click inside it.
    this.view.focus.focus();
    this.listen(cx);
    askLang(this, cx, 0);
  }

  // A Files panel popup of a file in a repository reads the file's git mark now and every
  // MARK_POLL_MS: the Diff button comes and goes with it. A read git refuses keeps what was
  // known. The mark is the opened file's, so it is not read while a link shows another file
  // (shownDiff). The timer is cancelled in close.
  watchMark(cx) {
    const git = this.popup?.git;
    if (!git) return;
    const read = (cx) => {
      if (this.marking || this.closed || !this.onOpened()) return;
      this.marking = true;
      cx.spawn(async (cx) => {
        try {
          const r = await readMark(exec, git.root, git.path, { on: git.on });
          if (this.closed || !r.ok) return;
          const next = diffTarget({ repoRoot: git.root, on: git.on, path: git.path, mark: r.mark });
          if (JSON.stringify(next) === JSON.stringify(this.diff)) return;
          this.diff = next;
          cx.notify();
        } catch {
          // The mark stays as it was.
        } finally {
          this.marking = false;
        }
      });
    };
    cx.timer.after(0, read);
    this.marks = cx.timer.every(MARK_POLL_MS, read);
  }

  // One viewer popup at a time: a popup that opens while another is shown closes that one
  // (viewer-popup.js popupToClose) and leaves its own overlay id in shared state for the next.
  // The id is set only when it changes, since setting shared state draws every mod again; a
  // start again after a mod file is saved finds its own id there and does nothing.
  replacePopup(given) {
    const own = props()?.overlay ?? given?.overlay ?? null;
    const shown = shared(POPUP_KEY);
    const other = popupToClose({ shown, own });
    // herdr.d.ts does not say what closeOverlay does with another mod copy's id or one already
    // closed (Esc, a click beside it); whatever it does, this popup still opens.
    if (other) {
      try {
        closeOverlay(other);
      } catch {}
    }
    if (typeof own === "string" && own) setChanged(POPUP_KEY, shown, own);
  }

  // pane.go gave this copy the keyboard, or a click inside the rendering's chunks
  // (markdown-document.js) waits: a popup takes no open request.
  listen(cx) {
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "focus") this.view.focus.focus();
        else if (command === "click") this.view.document.act(cx);
      }
    });
  }

  // ---- the host of the file view (file-view.js): no tabs, no size rule

  words() {
    return wordsFor(this);
  }

  previewing() {
    return null;
  }

  typed() {}

  pin() {}

  // A link opens in the popup, which keeps its own history.
  navigate(file, cx) {
    this.visits = open(this.visits, file);
    this.view.show(file, cx);
    this.view.watch(cx);
  }

  canGoBack() {
    return canGoBack(this.visits);
  }

  goBack(cx) {
    if (!canGoBack(this.visits)) return;
    this.visits = back(this.visits);
    this.view.raw = false;
    this.view.show(this.visits.file, cx);
    this.view.watch(cx);
  }

  conversation() {
    return this.popup?.conversation ?? null;
  }

  // Keep beside. A conversation pane found gone stays gone, so the popup forgets it and the
  // header drops keep beside (viewer-popup.js popupExits keepBeside).
  keepBeside(view) {
    if (this.exits.keepBeside(this.popup, view.file) === "gone") this.popup = { ...this.popup, conversation: null };
  }

  // "Open in a new tab": the popup's own way (viewer-popup.js popupExits toTab).
  openTab(view, cx) {
    if (!view.file) return;
    const placing = this.exits.toTab(view.file, this.space);
    if (placing) cx.spawn((cx) => placing((ms) => cx.sleep(ms)));
  }

  // Whether the popup shows the file it opened on, whose Diff and git mark it has: not while a
  // link or back shows another (viewer-popup.js shownDiff).
  onOpened() {
    return showsOpened({ opened: this.popup?.file ?? null, shown: this.view?.file ?? null });
  }

  // The header's Diff: the file's Diff popup, then this popup closes, as the Files panel's
  // Show Diff did. Its keep beside splits the pane this popup's would have. A second press of
  // a double-click does nothing (diff-popup.js strayPress). Only on the file the popup opened
  // on: another file shown by a link has no Diff button.
  diffNow() {
    return shownDiff({ opened: this.popup?.file ?? null, shown: this.view?.file ?? null, diff: this.diff });
  }

  diffShown() {
    return Boolean(this.diffNow());
  }

  showDiff(press) {
    const diff = this.diffNow();
    if (!diff || strayPress(press)) return;
    try {
      openOverlay(diffOverlay("diff", diffProps(diff), { anchor: this.popup?.conversation ?? null, lang: this.words().lang }));
    } catch (error) {
      notify(popupFailedNotice(error, this.words()));
      return;
    }
    this.closePopup();
  }

  // The header's ×, and Esc.
  closePopup() {
    this.exits.close();
  }

  // Esc, which the popup takes from Herdr even while its new tab is being placed and the popup
  // stays (popupExits close): only an Esc that closes it is told to the Files panel (close).
  // The reason is set before the close, which may reach close(cx) before it returns.
  escape() {
    this.how = "escape";
    if (!this.exits.close()) this.how = null;
    return true;
  }

  langKnown(cx) {
    this.view.syncDocument(cx);
  }

  // Herdr's last call to a copy that goes. A popup that a click beside it or the next popup
  // closed while its new tab was being placed places that tab now, or says it could not, as
  // when the user is on another tab by then (viewer-popup.js closed()): the placing task is
  // cancelled after this.
  // A Files panel popup tells the panel it closed, and whether Esc closed it: the panel then
  // gives its search box the keyboard back (view-files.js popupGone).
  // A closed copy is never freed, and main.js letGo empties only what has this popup or its view
  // as host: the view lets go of the rest (its markdown, code cards, image copies, folder watch)
  // as an editor pane's closed tab does (file-view.js dispose), first, as the wait below may
  // outlast the time Herdr gives close. A copy whose init stopped before its view has none.
  async close(cx) {
    this.closed = true;
    this.marks?.cancel();
    this.view?.dispose(cx, false);
    if (this.popup?.files) setShared(POPUP_CLOSED_KEY, closedNote(props()?.overlay ?? null, this.how === "escape", Date.now()));
    await this.exits.closed((ms) => cx.sleep(ms));
  }

  // The second press of the Files panel's double-click that opened the popup, landing beside
  // it, is kept from closing it (diff-popup.js strayPress); a single press beside it closes it.
  render(cx) {
    return this.view.render(cx).on_mouse_down_out((press, cx) => {
      if (strayPress(press)) cx.stop_propagation();
    });
  }
}

export class PickerOverlay {
  init(_given, cx) {
    this.picker = new PathPicker({ open: (pick, cx) => this.openPicked(pick, cx), tr: this.words() }, cx);
    askLang(this, cx, 0);
  }

  words() {
    return wordsFor(this);
  }

  // The path picker's pick, opened as a cmd-click opens a file (open-beside.js): in the side
  // viewer of the conversation's tab, else in a viewer popup. The picker closes only once that
  // is settled: a closed copy's tasks are cancelled, and the wait would end with them. A popup
  // Herdr refuses leaves the picker open with its list, and a notification with Herdr's words.
  //   conversation: the conversation's pane id; space: its space value (machine.js)
  openPicked({ file, conversation, space }, cx) {
    const fail = (error) => notify(popupFailedNotice(error, this.words()));
    cx.spawn(async (cx) => {
      const opened = await openBeside({ file, conversation, space, kind: "picker", sleep: (ms) => cx.sleep(ms), settle: () => closeOverlay(props().overlay), fail })
        .catch((error) => {
          fail(error);
          return false;
        });
      if (!opened) this.picker.reopen(cx);
    });
  }

  render() {
    return this.picker.renderPicker(theme(), this.words());
  }
}
