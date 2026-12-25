// Files panel: the focused pane's folder as a tree that opens folder by folder, with the
// Icon theme's icons and git marks (the name in its status color, a letter on the right, a
// dot beside a folder with changed files below it, ignored ones dim). Kept fresh by a folder
// watch (this computer) and a 10 s timer (everywhere), like the Commit panel; both keep
// reading while the panel is hidden and rest while the window is (idleRefresh). Each space and
// folder keeps its open folders.
//
// A file pressed opens in the preview tab of the editor pane in the focused pane's tab, and a
// double press pins it there (editor-pane.js, through a request: open-file.js); in a tab with no
// editor pane it opens in a File popup over the window (view-file-popup.js). With cmd held it
// opens pinned in that editor pane, else in a new editor pane right of the focused pane. Open
// in New Tab opens a tab holding an editor pane. The tree stays as it is.
//
// props: { view: "files" }: the `files` block of the Workbench layout.
//
// Reading is files-data.js's and every decision (which rows show, what a mark means for
// a row) files-tree.js's; this file draws. The rows as drawn are `this.rows`
// (visibleRows) and the chosen row is `this.current` (its path): what moves the choice
// works on these two.
//
// The search box under the header: typed letters put the search's results in the
// tree's place (rankSearch over readSearchList's files, `this.ranked`, the chosen result
// `this.hit`); an empty box brings the tree back. The file list is read when a search
// starts, again in another folder, and on a refresh while searching at most once per
// 10 s: outside a repository it is a walk of up to 20,000 files.
//
// Keys: ↑ ↓ ← → Enter on the tree (moveKey), ↑ ↓ Enter on the results, Esc ends the
// search. Enter on a file opens it as a press does.
//
// A right-click on a row or a result opens the row menu, one on the space below the rows the
// menu of the panel's folder: file-menus.js's "row" and "background" menus, with the picks
// file-actions.js runFileAction carries out (FILE_ACTIONS). The name dialog (New File, New
// Directory, Rename, Duplicate) tells the panel what it made with a "files-changed" event: the
// panel reads its folder again and selects the new entry (event). The Move to Trash dialog sends
// the same event for the entry it moved: the folder is read again, with no row left to select. That event is the only
// refresh another machine's folder gets before the timer, as it has no watch.
//
// An editor tab's Select File in Files Panel sends a "files-reveal" request (files-reveal.js),
// with this panel brought to the front first: the folders down to the file open and it is
// selected (takeReveal). A copy started by that bringing forward, the panel's first showing,
// starts after the event was posted and takes it from the events the bus still keeps (init).
//
// Copy and Paste use this Mac's file clipboard (file-clipboard.js), so Finder's copies paste here
// and these paste in Finder. A menu with Paste opens with it off and turns it on once the
// clipboard is read and holds files (tab-close.js liveMenu, ui.js openMenu's live); the pick reads
// it again and the copies made announce themselves with "files-changed", the first one selected.

import { div, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { exec, run, panes, focused, spaces, theme, window as hostWindow } from "herdr";
import { readFolder, readMarks, readSearchList, roomFor, PER_FOLDER, TOTAL, SEARCH_LIMIT } from "../../out/files-data.js";
import { markLookup, visibleRows, keepPressed, pressLands, stripFailure, pressFailure, failureKey, rankSearch, moveKey, pressOf, repeatedOpen, rowFacts, changedAt, diffTarget, LETTER, SEARCH_SHOWN, searchShown, focusTarget } from "../logic/files-tree.js";
import { menuItems, labeled } from "../logic/file-menus.js";
import { liveMenu } from "../logic/tab-close.js";
import { readFiles } from "../../out/file-clipboard.js";
import { revealAction, FILES_REVEAL } from "../logic/files-reveal.js";
import { tip, location, peeking, unseen, watchSettled, ICON, icon, uiGlyph, fileGlyph, folderGlyph, darkLook, panelFrame, toolbar, row, notice, skeleton, skeletonSize, errorStrip, WindowedList, openMenu, readFailure, reworded, openFilePopup, popupClosed, canOpenBeside, notify, requestLogPath, activeSpaceId, broadcast } from "../shared/ui.js";
import { waitingRequest, tookRequest } from "../shared/panel-requests.js";
import { WATCH_GAP } from "../../out/folder-watch.js";
import { runFileAction, failureText, FILE_ACTIONS } from "../shared/file-actions.js";
import { openFileName } from "../dialogs/view-file-name.js";
import { openTrash } from "../dialogs/view-trash.js";
import { oneTimer, dwell, peekHold, awayHold, each, spawnOrUndo } from "../logic/later.js";
import { openDiff } from "../tabs/view-diff.js";
import { openEditorTab } from "../tabs/view-file.js";
import { anchorPane } from "../logic/diff-popup.js";
import { openBeside } from "../../out/open-beside.js";
import { paneRecords } from "../../out/pane-records.js";
import { openTargetOf } from "../../../core/app/path-picker.js";
import { editorSpace } from "../../../core/app/open-file.js";
import { folderChanged } from "../../../core/app/git-log.js";
import { besideSplit, popupFailedNotice } from "../../../core/app/viewer-popup.js";
import { shownOf } from "../logic/files-shown.js";
import { sameShown } from "../logic/commit-shown.js";
import { moveRecent } from "../logic/recent.js";
import { joinPath } from "../logic/file-edit.js";
import { passNotice } from "../../../core/app/link-target.js";
import { withSortedProps } from "../../../core/domain/props-order.js";

const POLL = 10000;
// How many folders besides the one shown the tree is kept for, to show at once on coming
// back (see remember).
const SEEN = 8;
const NO_LOOKUP = markLookup({});
// ms: how long the first look at a folder waits for its git marks once its folders are read. A
// repository that answers sooner is drawn once, its colors with it, so they don't blink in late;
// one that takes seconds shows its files meanwhile (refresh).
export const MARKS_WAIT = 100;
// The picks whose failure is a notification, with its title.
const NOTIFIED = { history: "files.showHistory", copy: "files.copy", paste: "files.paste" };

// The Commit panel's colors, so a file reads the same in both panels. Untracked files are
// "added" here: the panel tells them apart only by the letter's tooltip.
function statusColor(mark, t) {
  return { modified: t.ansi4, added: t.ansi2, deleted: t.muted, conflict: t.ansi9 ?? t.ansi1, ignored: t.dim }[mark] ?? t.foreground;
}

// 5000 → "5,000": the runtime has no Intl.
const grouped = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

// What readMarks says of the folder, indexed once for the tree and for every menu opened while
// it was read: { ok, repo, lookup } (lookup null when git failed).
async function readLookup(root, on) {
  const m = await readMarks(exec, root, { on });
  return { ok: m.ok, repo: m.repo, lookup: m.ok ? markLookup(m.marks) : null };
}

const folderName = (path) => String(path ?? "").split(/[\\/]/).filter(Boolean).pop() ?? "";

export default class FilesView {
  init(p, cx) {
    // The layout's card draws the frame (ui.js panelFrame).
    this.bare = p?.bare === true;
    // context key → { open } the panel left there (see enter).
    this.saved = new Map();
    // context key → what the tree showed there when it left, the SEEN newest (see remember).
    this.seen = new Map();
    this.context = null;
    // What render leaves to a timer, each one at a time: a move, a new search input.
    this.moving = oneTimer(); this.relabeling = oneTimer();
    this.stay = dwell(); // whether a folder moved to is read now or once it has stayed (refresh)
    // A refresh under a peek waits for it to close (refresh); one that takes a move up then
    // draws it, as the first read does.
    this.peek = peekHold(peeking, (cx) => { if (this.refresh(cx)) cx.notify(); });
    this.away = awayHold(unseen, (cx) => this.refresh(cx)); // what the timer and the watch leave unread (idleRefresh)
    this.watching = null;
    // What the last frame drew (files-shown.js shownOf), for a read to tell whether it changed any.
    this.drawn = null;
    this.reset();
    this.list = new WindowedList("files-tree");
    this.found = new WindowedList("files-found");
    this.waits = { tree: skeletonSize("files-tree-wait"), found: skeletonSize("files-found-wait") };
    this.opening = null; // { path, how, at }: the last file opened (files-tree.js repeatedOpen)
    // A reveal request that came before the panel had its folder, taken up once it has (refresh).
    // Herdr starts a copy the first time it shows, after the sender posted its request: its side
    // of the bus starts past that event (bus.js makeCopy), so it is taken from what the bus keeps.
    this.revealWaiting = waitingRequest(FILES_REVEAL, activeSpaceId());
    this.revealTaken = null; // the key of the reveal request acted on last (takeReveal)
    // The last request for an editor pane, settled or not: the next one waits for it (openInEditor).
    this.sending = Promise.resolve();
    // The File popup this panel opened and hasn't heard closed: { id, search, at } (search:
    // Enter in the search box opened it; at: when). Its close is read in render (ui.js
    // popupClosed) and taken in a timer.
    this.popup = null; this.unpopping = oneTimer();
    // The panel takes the keyboard when a row is pressed, as the Commit panel does, and when
    // Herdr hands it over (command "focus"). keysAt: where it had it last, "tree" or "query"
    // (the search box), which is where a handover puts it back.
    this.handle = cx.focus_handle();
    this.keysAt = "tree";
    this.makeInput("");
    // The folder is taken up now, so the first frame shows its skeleton, and read from a
    // timer: a host call made from a task init starts, after its first await and before the
    // first draw, has been seen to get no answer at all in a copy started by switching back
    // to the layout (docs/herdr-mod-platform.md), and this panel's reads have no clock.
    this.enter(cx);
    // A focus moved before the first draw may be taken up here before render's timer rings,
    // and that one then finds nothing to do: so this one redraws when refresh moved or read.
    cx.timer.after(0, (cx) => { if (this.refresh(cx)) cx.notify(); });
    // The watch misses things (a remote space has none at all), so the timer stays on.
    cx.timer.every(POLL, (cx) => this.idleRefresh(cx));
  }

  where() { return location(); }
  contextKey() { const { folder, on, space } = this.where(); return JSON.stringify([folder, on, space]); }

  // The language changed (main.js): a failure the panel worded is worded again (ui.js reworded).
  spoke() { this.listedError = reworded(this.listedError, this.t); }

  // What the panel shows of one folder, emptied when it moves to another.
  reset() {
    this.root = null; this.on = null;
    // folder path ("" for the root) → readFolder's result, failed ones too; `entries` and
    // `limited` are worked out from it (rebuild).
    this.folders = new Map();
    this.entries = new Map(); // folder path → its entries, the folders read fine
    this.open = new Set();
    this.pending = new Set(); // folders being read after a press
    this.marks = NO_LOOKUP; this.prefix = ""; this.repoRoot = null;
    // The first look's marks while they are read (readLookup's promise), else null: whether the
    // folder is in a repository isn't known yet.
    this.marking = null;
    this.rows = []; this.current = null;
    // A path the name dialog made or a reveal asked for (event), selected once a read shows it
    // (rebuild); `revealing` while it is a reveal's, told as gone when the read lacks it. The
    // later request takes the place of the earlier: `revealing` is null or `want`.
    this.want = null; this.revealing = null;
    this.limited = false; this.gone = false; this.read = false; this.loading = false; this.again = false;
    this.error = null; this.rootError = null;
    // The folder read failure in the error strip, if that is what it shows, and the ones
    // closed by hand (stripFailure).
    this.errorFailure = null; this.closedFailures = new Set();
    this.unwatch();
    // The search: readSearchList's answer for this folder, whether it is being read, and
    // rankSearch's answer for what is typed (null until the list is in).
    this.listed = null; this.listing = false; this.ranked = null; this.hit = null;
    this.listedAt = 0; // Date.now() when the last list came in
  }

  // The placeholder is fixed when the input is made: a copy whose language changed since
  // gets a new input holding what was typed (see render).
  makeInput(value) {
    this.inputLang = this.lang;
    this.query = InputState.new({ placeholder: this.t("files.search"), value });
    this.query.on("change", (_e, cx) => {
      this.hit = null;
      this.found.top = 0;
      // A search starting (the box was empty) reads the list again: files made since the
      // last search show up.
      const started = this.searching() && !this.searchOn;
      this.searchOn = this.searching();
      if (started && !this.listing) this.listed = null;
      if (this.searching()) this.readList(cx);
      this.rank();
      cx.notify();
    });
    this.query.on("submit", (_e, cx) => { this.openHit(cx); cx.notify(); });
    this.query.on("focus", (_e, cx) => { this.typing = true; this.keysAt = "query"; cx.notify(); });
    this.query.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
  }

  // ---- reading

  // A folder change is taken up first: the open folders of the folder left are kept for
  // coming back, and what its tree showed too (remember).
  // → true when the folder changed.
  enter(_cx) {
    const key = this.contextKey();
    if (key === this.context?.key) return false;
    if (this.context) this.saved.set(this.context.key, { open: this.open });
    const left = this.context?.key, kept = this.remember();
    const { folder, on } = this.where();
    this.reset();
    this.context = { key };
    this.root = folder; this.on = on;
    const was = this.saved.get(key);
    if (was) this.open = new Set(was.open);
    if (this.list) this.list.top = 0;
    this.recall(moveRecent(this.seen, left, kept, key, SEEN));
    if (this.found) this.found.top = 0;
    // A search still typed is read with the folder (refresh): a folder passed through reads
    // nothing.
    this.arrived = true;
    if (left !== undefined) this.stay.moved();
    return true;
  }

  // What the tree shows of the folder left, so coming back draws it at once instead of the
  // loading skeleton; the read that follows puts it right. Only the SEEN newest folders:
  // the open folders of every folder stay in `saved`. → what to keep
  // (enter puts it in `seen`, recent.js moveRecent), or null. A tree still without its marks isn't
  // kept: back on it, it would show as one outside a repository.
  remember() {
    if (!this.context || !this.read || this.marking || !this.root || this.gone || this.rootError || !this.folders.size) return null;
    return { folders: this.folders, marks: this.marks, prefix: this.prefix, repoRoot: this.repoRoot, top: this.list.top };
  }

  // Back on a folder kept by remember, with its open folders already back (enter).
  recall(was) {
    if (!was) return;
    this.folders = was.folders; this.marks = was.marks; this.prefix = was.prefix; this.repoRoot = was.repoRoot;
    this.rebuild();
    this.read = true;
    if (this.list) this.list.top = was.top;
  }

  // The timer's read and the watch's: put off while nobody can see the window, and made once
  // someone can (ui.js unseen). A folder not read yet, or a reveal still to take up, is not put off.
  idleRefresh(cx) {
    const due = !this.read || this.contextKey() !== this.context?.key || this.stay.late() || Boolean(this.revealWaiting);
    if (due || !this.away.hold(cx)) this.refresh(cx);
  }

  // → false when it changed nothing to draw: the same folder, and nothing read (no folder
  // here, or one whose read waits for it to stay: later.js dwell).
  refresh(cx) {
    const moved = this.enter(cx);
    if (this.revealWaiting && this.root) {
      const e = this.revealWaiting;
      this.revealWaiting = null;
      this.takeReveal(e);
    }
    const context = this.context, root = this.root, on = this.on;
    // Under a peek nothing is read, the search list included: one refresh is made once it
    // closes (later.js peekHold). Asked before the folder: one started under a peek has none
    // until it closes (ui.js location).
    if (this.peek.hold(cx) || !root || this.stay.hold(cx, (cx) => this.refresh(cx))) return moved;
    // The search list is read apart from the folder: one the host refuses costs the folder's
    // read nothing. A search still typed searches the new folder.
    if (this.arrived) {
      this.arrived = false;
      if (this.searching()) each(() => this.readList(cx));
    }
    // A search under way follows the folder too, but reads its list at most once per POLL:
    // outside a repository the list is a walk of up to 20,000 files, and a watch can fire
    // many times a second while files are written.
    if (this.searching() && this.listed?.ok && Date.now() - this.listedAt >= POLL) each(() => this.readList(cx, { again: true }));
    // A change that lands while a read is running is read once that one is done.
    if (this.loading) { this.again = true; return true; }
    this.loading = true; this.again = false;
    this.away.read();
    const platform = hostWindow()?.platform ?? null;
    spawnOrUndo(cx, () => { this.loading = false; }, async (cx) => {
      // A path wanted before this read began is given up once it is drawn: it may be past the
      // folder's limit, or gone again. One wanted meanwhile waits for the read after.
      const wanted = this.want;
      // Nothing of this folder is drawn yet: no marks to keep showing either.
      const first = !this.read;
      try {
        const read = new Map(), loaded = new Map(), failures = [];
        for (const path of ["", ...this.open]) {
          if (path && !loaded.has(parentOf(path))) continue;
          const r = await readFolder(exec, path ? `${root}/${path}` : root, { on, platform, room: roomFor(loaded, path) });
          if (this.context !== context) return;
          if (!r.ok && !path) { this.gone = r.gone; this.rootError = r.gone ? null : readError(r, root) || "?"; this.folders = new Map(); this.rebuild(); return; }
          // A folder deleted since it was opened just has nothing under it.
          if (!r.ok && !r.gone && readError(r, path)) failures.push({ folder: path, error: readError(r, path) });
          read.set(path, r);
          if (r.ok) loaded.set(path, r.entries);
        }
        const marks = readLookup(root, on);
        // Before anything is drawn too: a search's results may be in already, with their menus.
        if (first) this.marking = marks;
        let waiting = true, landed = false;
        // Slow marks: the folders are drawn without them. A path to select waits for the whole
        // read, and so does everything when the host refuses the timer.
        if (first) try {
          cx.timer.after(MARKS_WAIT, (cx) => {
            if (!waiting || this.context !== context || this.want) return;
            landed = true; this.read = true;
            this.land(read, failures);
            if (!sameShown(this.drawn, shownOf(this))) cx.notify();
          });
        } catch { /* drawn once the marks are in */ }
        const m = await marks;
        waiting = false;
        if (this.context !== context) return;
        // A failed git read keeps the marks it had and says nothing: the Commit panel
        // shows git's errors, and a machine without git would get one every 10 s.
        // The first look learns the repository all the same when only its status failed.
        if (m.ok) this.marks = m.lookup;
        if (m.ok || (first && m.repo)) { this.prefix = m.repo?.prefix ?? ""; this.repoRoot = m.repo?.root ?? null; }
        // Landed once: a folder or the error strip closed since stays closed.
        if (!landed) this.land(read, failures);
        if (wanted && this.want === wanted) { this.want = null; this.revealGone(wanted); }
        this.watch(cx);
      } finally {
        if (this.context === context) {
          this.loading = false; this.read = true; this.marking = null;
          // The read that waited, refused, still leaves this one drawn: the next refresh reads.
          if (this.again) each(() => this.refresh(cx));
        }
        // What the last frame drew: no redraw, which is the whole window's.
        if (!sameShown(this.drawn, shownOf(this))) cx.notify();
      }
    });
    return true;
  }

  // A read's folders go in the tree, and the first of its failures in the error strip.
  land(read, failures) {
    this.gone = false; this.rootError = null;
    // Folders a press read while this ran keep that read, and folders closed meanwhile
    // go: taken from this.folders as it is now, after the last wait.
    this.folders = keepPressed(read, this.folders, this.open);
    const strip = stripFailure(failures, this.closedFailures);
    this.closedFailures = strip.closed;
    this.errorFailure = strip.show;
    this.error = strip.show?.error ?? null;
    this.rebuild();
  }

  // Only this computer's folders can be watched. Reads write nothing under .git, so a
  // refresh never wakes its own watch. No second look (settle: 0): the watch listens again as
  // soon as it woke, a change during a read is read after it (again), and one during a gap at
  // the gap's end. One watch, the shown root's: leaving the folder stops
  // it (reset), which cancels its pending call at once.
  watch(cx) {
    if (this.on || !this.root || this.watching?.root === this.root) return;
    this.unwatch();
    const mine = this.watching = { root: this.root, handle: null };
    const live = () => this.watching === mine;
    // The folder can't be watched (too large on Linux, gone): the timer still reads, and
    // the next read tries again.
    const failed = () => { if (live()) this.unwatch(); };
    mine.handle = watchSettled(mine.root, { live, settle: 0, gap: WATCH_GAP, wakes: (paths) => folderChanged(mine.root, paths), wake: (cx) => this.idleRefresh(cx), failed }, cx);
  }

  unwatch() {
    const mine = this.watching;
    this.watching = null;
    mine?.handle?.stop();
  }

  // The copy goes (main.js close, then letGo, which leaves a promise as it is): the marks a slow
  // git still brings would stay with the closed copy.
  close() { this.marking = null; }

  // Opens a closed folder (reading it if it isn't yet) or closes an open one. Closing
  // drops what was read inside it, which frees its share of the total.
  toggle(path, cx) {
    if (this.open.has(path)) {
      for (const folder of this.open) if (folder === path || folder.startsWith(`${path}/`)) {
        this.open.delete(folder);
        this.folders.delete(folder);
      }
      this.rebuild();
      return;
    }
    this.open.add(path);
    this.rebuild();
    if (this.folders.has(path) || this.pending.has(path)) return;
    const context = this.context, root = this.root, on = this.on;
    this.pending.add(path);
    spawnOrUndo(cx, () => this.pending.delete(path), async (cx) => {
      try {
        const r = await readFolder(exec, `${root}/${path}`, { on, platform: hostWindow()?.platform ?? null, room: roomFor(this.entries, path) });
        if (this.context !== context || !pressLands(this.folders, this.open, path)) return;
        // Failed or gone is kept too: nothing under it, not a "reading" row that never ends.
        this.folders.set(path, r);
        if (!r.ok && !r.gone && readError(r, path)) {
          const strip = pressFailure({ folder: path, error: readError(r, path) }, this.closedFailures);
          this.closedFailures = strip.closed;
          this.errorFailure = strip.show;
          this.error = strip.show.error;
        }
        this.rebuild();
      } finally {
        if (this.context === context) this.pending.delete(path);
        cx.notify();
      }
    });
  }

  // ---- the search

  searching() { return Boolean(this.query?.value().trim()); }

  // The files to search: read when a search starts, again in another folder while one is
  // typed, and `again` on a refresh (see refresh). A list that failed is asked for again on
  // the next letter. Read again, the old list and its results stay until the new one is
  // in, so they don't blink to "Loading"; a failed read again keeps the old list.
  readList(cx, { again = false } = {}) {
    if (!this.root || this.listing || (this.listed?.ok && !again)) return;
    const context = this.context, root = this.root, on = this.on;
    this.listing = true;
    spawnOrUndo(cx, () => { this.listing = false; }, async (cx) => {
      try {
        const r = await readSearchList(exec, root, { on, platform: hostWindow()?.platform ?? null });
        if (this.context !== context) return;
        this.listedAt = Date.now();
        if (!r.ok && this.listed?.ok) return;
        this.listed = r;
        this.listedError = r.ok ? null : readFailure(this.t, r);
        this.rank();
      } finally {
        if (this.context === context) this.listing = false;
        if (!sameShown(this.drawn, shownOf(this))) cx.notify();
      }
    });
  }

  // The results for what is typed, worked out when the text or the list changes, never
  // in render. The chosen result stays while it is still there; otherwise the first is
  // chosen, so Enter opens it.
  rank() {
    this.ranked = this.listed?.ok ? rankSearch(this.listed.files, this.query.value()) : null;
    const items = this.ranked?.items ?? [];
    if (!items.some((it) => it.path === this.hit)) this.hit = items[0]?.path ?? null;
  }

  chooseHit(path) {
    const items = this.ranked?.items ?? [];
    const at = items.findIndex((it) => it.path === path);
    this.hit = at < 0 ? null : path;
    if (at >= 0) this.found.reveal(at, items.length);
  }

  // Enter in the box: the chosen result opens, as a press opens it.
  openHit(cx, path = this.hit) {
    if (path) this.openFile(path, "preview", cx, { search: true });
  }

  // This panel's File popup closed (closed: ui.js popupClosed). Closed by Esc after Enter in
  // the search box opened it, the box gets the keyboard back, as before it opened.
  popupGone(closed) {
    if (!this.popup || closed?.overlay !== this.popup.id || !(closed.at >= this.popup.at)) return;
    const { search } = this.popup;
    this.popup = null;
    if (closed.escaped && search && this.searching()) this.query.focus();
  }

  // A press's options for files-tree.js pressOf: the window's platform and whether this
  // panel's popup is open. The popup's close is looked at here too: a double-click's second
  // press can come before the redraw that takes it.
  pressing() {
    if (this.popup) this.popupGone(popupClosed());
    return { platform: hostWindow()?.platform ?? null, popupOpen: Boolean(this.popup) };
  }

  // Opens a file of the tree or the results (`path` from the root), as `how` says (files-tree.js
  // pressOf): "preview" (a press, Enter), "pin" (a double press), "beside" (a press with the
  // open-beside key, Open Beside), "tab" (Open in New Tab). The same file asked for the same way
  // twice within TWICE_MS opens once (files-tree.js repeatedOpen). search: Enter in the search
  // box asked.
  openFile(path, how, cx, { search = false } = {}) {
    if (!this.root || !path) return;
    const next = { path, how, at: Date.now() };
    if (repeatedOpen(this.opening, next)) return;
    this.opening = next;
    this.openOn({ root: this.root, on: this.on, path }, how, cx, search);
  }

  // Opens `file` ({ root, on, path }) as openFile says. A file of a machine no listed space is on
  // (open-file.js editorSpace) has no editor pane to go to, nor a File popup (showPopup).
  openOn(file, how, cx, search = false) {
    const place = editorSpace({ on: file.on, spaces: spaces() });
    if (!place) return this.showPopup(file, search);
    const target = { file: joinPath(file.root, file.path), space: place.space };
    if (how === "tab") return openEditorTab(target);
    this.openInEditor(file, target, how, cx, search);
  }

  // "preview", "pin" and "beside" go to the editor pane of the focused pane's tab, asked by a
  // request (open-file.js openFile), "beside" pinned. In a tab with no editor pane, or when none
  // takes the request: "beside" splits a new editor pane right of the focused pane, holding the
  // file pinned; the others, and "beside" with no pane focused, open the File popup, which then
  // has no Keep Beside either. The focused pane is the request's conversation, kept as the tab's
  // sent conversation only when it is a terminal: the panel's folder is that terminal's.
  // Requests go one at a time, as link.js sends them: two at once would both write
  // request.json, and the second, finding the first's, would open elsewhere. With no editor pane
  // in the tab the popup opens in the press, no request made.
  openInEditor(file, target, how, cx, search) {
    const all = panes();
    const shown = focused();
    const conversation = anchorPane({ focused: shown, panes: all });
    const beside = how === "beside";
    const elsewhere = () => {
      if (!beside || !this.splitEditor(target, conversation)) this.showPopup(file, search);
    };
    const fail = (error) => notify(beside
      ? { title: this.t("files.popup.besideFailed"), body: String(error?.message ?? error), level: "warning" }
      : popupFailedNotice(error, this.t), this.t);
    if (conversation && openTargetOf({ conversation, panes: all, records: paneRecords() }).popup) {
      try {
        elsewhere();
      } catch (error) {
        fail(error);
      }
      return;
    }
    const remember = Boolean(all.find((p) => p.pane === conversation)?.terminal);
    // The tab is taken now: the request may wait for an earlier one, and another tab may be shown
    // by then.
    const opening = { ...target, conversation, tab: shown?.tab ?? null, kind: "files", how: beside ? "pin" : how, remember, elsewhere, fail };
    cx.spawn(async (cx) => {
      const turn = this.sending.then(() => openBeside({ ...opening, sleep: (ms) => cx.sleep(ms) }));
      this.sending = turn.catch(() => null);
      await turn.catch(fail);
      cx.notify();
    });
  }

  // The File popup of `file`, read only, with Show Diff for a file with a git mark (one opened
  // before the marks are read has none). A file of a
  // machine no listed space is on (its space left the list while the panel showed it) opens
  // nowhere, as this computer's file of that path would show instead, and a notification says
  // the machine can't be reached.
  showPopup(file, search) {
    const repo = this.repoRoot ? { root: this.repoRoot, prefix: this.prefix } : null;
    const id = openFilePopup({ root: file.root, on: file.on, path: file.path, repo, diff: this.diffFor(file.path) });
    this.popup = id ? { id, search, at: Date.now() } : null;
    if (!id) notify(passNotice({ reason: "unreachable", machine: file.on }, this.t), this.t);
  }

  // A new editor pane right of `conversation` holding `target` pinned, as a viewer popup's Keep
  // Beside splits one (viewer-popup.js besideSplit). False with no pane to split beside; throws
  // when Herdr refuses the split.
  splitEditor(target, conversation) {
    const split = besideSplit({ ...target, conversation }, { panes: panes(), now: Date.now(), random: Math.random() });
    if (!split) return false;
    run("pane.split", withSortedProps(split));
    return true;
  }

  // ---- rows

  // The tree as drawn, built when the data or the folding changes, never in render.
  rebuild() {
    const failed = new Set();
    this.entries = new Map(); this.limited = false;
    for (const [path, r] of this.folders) {
      if (!r.ok) { failed.add(path); continue; }
      this.entries.set(path, r.entries);
      this.limited = this.limited || r.limited;
    }
    this.rows = visibleRows(this.entries, this.open, failed);
    if (this.current && !this.rows.some((r) => r.path === this.current)) this.current = null;
    if (this.want && this.select(this.want)) {
      if (this.revealing === this.want) this.revealing = null;
      this.want = null;
    }
  }

  // Chooses a row by its path (null: none). The list scrolls to show it.
  select(path) {
    const at = this.rows.findIndex((r) => r.path === path);
    this.current = at < 0 ? null : path;
    if (at >= 0) this.list.reveal(at, this.rows.length);
    return at >= 0;
  }

  // A press on a tree row (files-tree.js pressOf): a folder folds or unfolds, a file opens.
  // e: the click (its count and modifiers), or nothing for Enter.
  press(r, cx, e) {
    this.select(r.path);
    const does = pressOf(r, e, this.pressing());
    if (does === "toggle") this.toggle(r.path, cx);
    else if (does) this.openFile(r.path, does, cx);
  }

  // ---- keys

  // The search box empties and the tree comes back.
  endSearch() {
    this.query.set_value("");
    this.searchOn = false; this.hit = null; this.rank();
  }

  // One key, by its keystroke spelling; true when the panel used it. The keys reach the
  // panel from its rows and from the search box (bubbling up), so while the box has the
  // keyboard only ↑ ↓ (and Enter, Esc on results) are taken: ← → move its caret.
  key(name, cx) {
    if (!this.root || this.gone || this.rootError) return false;
    if (this.searching()) {
      if (name === "escape") {
        this.endSearch();
        return true;
      }
      if (name !== "up" && name !== "down" && name !== "enter") return false;
      const move = moveKey(this.ranked?.items ?? [], this.hit, name);
      this.chooseHit(move.current);
      if (move.open) this.openFile(move.open, "preview", cx, { search: true });
      return true;
    }
    if (!["up", "down", "left", "right", "enter"].includes(name)) return false;
    if (this.typing && name !== "up" && name !== "down") return false;
    const move = moveKey(this.rows, this.current, name);
    if (move.current) this.select(move.current);
    if (move.expand && !this.open.has(move.expand)) this.toggle(move.expand, cx);
    if (move.collapse && this.open.has(move.collapse)) this.toggle(move.collapse, cx);
    if (move.open) this.openFile(move.open, "preview", cx);
    return true;
  }

  // ---- the row menu and Show Diff

  // The Diff tab a file with a git mark opens (the working file against HEAD, as the
  // Commit panel opens it), or null. Ignored files have nothing to compare.
  diffFor(path) {
    return diffTarget({ repoRoot: this.repoRoot, prefix: this.prefix, on: this.on, path, mark: this.marks.mark(path) });
  }

  // The tree takes the keyboard.
  takeKeys() {
    this.keysAt = "tree";
    this.handle.focus();
  }

  // Herdr hands this panel the keyboard (mod.json "focusable": pane.go onto the panel, or a
  // popup over it closed): back where it was last, the tree when that was the search box and
  // the box is not drawn now (files-tree.js focusTarget).
  command(name) {
    if (name !== "focus") return;
    if (focusTarget({ keysAt: this.keysAt, shown: searchShown(this) }) === "query") this.query.focus();
    else this.takeKeys();
  }

  // The menu of a tree row or a result (`path` from the root), or with path "" that of the
  // space below the rows: the panel's folder. The target and what each pick reaches are fixed
  // before it opens, so a pick made after the panel moved to another folder still acts on
  // this row. While the marks are read (marking), what needs them is listed off, and turned on
  // when they say so.
  rowMenu(path, folder, cx) {
    if (!this.root) return;
    const background = path === "";
    const diff = folder ? null : this.diffFor(path);
    const platform = hostWindow()?.platform ?? null, marking = this.marking;
    const git = marking ? { diff: null, repo: null, relative: null } : { diff: Boolean(diff), repo: Boolean(this.repoRoot) };
    const place = { on: this.on, platform, folder, beside: canOpenBeside(), ...git };
    const menu = liveMenu((read) => labeled(menuItems(background ? "background" : "row", rowFacts({ ...place, ...read }), FILE_ACTIONS), this.t));
    const items = menu.rows();
    if (!items.length) return;
    const pastes = items.some((it) => it.value === "paste");
    const target = {
      path: background ? this.root : joinPath(this.root, path), relative: `${this.prefix}${path}`,
      on: this.on, folder, platform, diff, repo: this.repoRoot,
    };
    const file = { root: this.root, on: this.on, path };
    const host = {
      exec,
      open: (how) => this.openOn(file, how, cx),
      openDiff: (d) => openDiff(d),
      openName: (p) => openFileName({ ...p, lang: this.lang }),
      openTrash: (p) => openTrash({ ...p, lang: this.lang }),
      logPath: (request) => requestLogPath(request),
      announce: (e) => broadcast(e),
    };
    const known = {}; // the facts read so far: each settle hands the menu all of them
    if (pastes) {
      cx.spawn(async () => {
        const held = await readFiles(exec);
        known.clipboard = held.ok;
        menu.settle(known);
      });
    }
    if (marking) {
      cx.spawn(async () => {
        const m = await marking.catch(() => ({ ok: false }));
        const repo = m.repo ?? null, prefix = repo?.prefix ?? "";
        target.relative = `${prefix}${path}`; target.repo = repo?.root ?? null;
        if (m.ok && repo && !folder) target.diff = diffTarget({ repoRoot: repo.root, prefix, on: target.on, path, mark: m.lookup.mark(path) });
        // An open menu drops no row: what the file turns out not to have stays listed, off.
        known.diff = target.diff ? true : null; known.repo = repo ? true : null; known.relative = true;
        menu.settle(known);
      });
    }
    cx.spawn(async (cx) => {
      const picked = await openMenu(this.bus, items, { lang: this.lang, ...(pastes || marking ? { live: menu.open } : {}) });
      // The menu had the keyboard: it comes back to the tree as soon as the menu answers, not
      // only when Herdr's "focus" for the closed popup comes (command), which puts it there too.
      this.takeKeys();
      if (!picked) return;
      const r = await runFileAction(picked, target, host, cx);
      if (!r.ok) this.actionFailed(picked, r);
      cx.notify();
    });
  }

  // Show History tells of its failure in a notification, as the Log panel tells of its own
  // refusals, and so do Copy and Paste, which leave nothing on the panel to point at; the rest goes
  // to the error strip, Finder with the panel's own words when the command said nothing.
  actionFailed(picked, r) {
    if (Object.hasOwn(NOTIFIED, picked)) {
      notify({ title: this.t(NOTIFIED[picked]), body: failureText(picked, r, this.t), level: "warning" }, this.t);
      return;
    }
    this.error = picked === "reveal" && r.reason === "exit" && !r.detail ? this.t("files.revealFailed") : failureText(picked, r, this.t);
    this.errorFailure = null;
  }

  // The name dialog made, renamed or duplicated an entry, or the Move to Trash dialog moved one
  // (file-name.js FILES_CHANGED). One in this panel's folder, on its machine, is read again with
  // the folders down to it open, and selected once drawn; a moved one has no row, and the read
  // gives it up.
  event(e, cx) {
    if (e?.type === FILES_REVEAL) {
      // The folder followed now is taken up first: the request is judged by it, and the move's
      // reset (enter) would otherwise drop the file the request set to select.
      const moved = this.enter(cx), asked = this.takeReveal(e);
      if ((moved || asked) && (this.refresh(cx) || moved)) cx.notify();
      return;
    }
    const at = changedAt(e, { root: this.root, on: this.on });
    if (!at) return;
    for (const folder of at.open) this.open.add(folder);
    this.want = at.path; this.revealing = null;
    if (this.searching()) this.readList(cx, { again: true });
    if (this.refresh(cx)) cx.notify();
  }

  // Select File in Files Panel (files-reveal.js revealAction), in the window that asked: a file
  // under this panel's folder gets the folders down to it opened and is selected once read, the
  // search giving the tree back first. One anywhere else (another folder, another machine) is
  // told, as Show History tells of another repository, and the panel stays where it is: it
  // follows the focused pane's folder. One that comes before the panel has its folder waits. One
  // acted on is told taken on the bus, so a copy started later doesn't act on it again.
  // → true when the folder is to be read for it (the caller refreshes).
  takeReveal(e) {
    const r = revealAction(e, { space: activeSpaceId(), now: Date.now(), root: this.root, on: this.on, loading: this.where().loading === true, taken: this.revealTaken });
    if (r.act === "ignore") return false;
    if (r.act === "wait") { this.revealWaiting = e; return false; }
    this.revealTaken = typeof e.key === "string" ? e.key : null;
    tookRequest(e);
    if (r.act === "outside") {
      notify({ title: this.t("editor.menu.revealInFiles"), body: this.t("files.reveal.outside"), level: "info" }, this.t);
      return false;
    }
    if (this.searching()) this.endSearch();
    for (const folder of r.open) this.open.add(folder);
    this.want = r.path; this.revealing = r.path;
    return true;
  }

  // A read gave up the reveal's path: no row has it. Told as gone (an editor tab of a file renamed
  // or deleted since) unless its folder holds more entries than the panel lists.
  revealGone(path) {
    if (this.revealing !== path) return;
    this.revealing = null;
    const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    if (this.folders.get(parent)?.limited) return;
    notify({ title: this.t("editor.menu.revealInFiles"), body: this.t("files.fail.missing"), level: "warning" }, this.t);
  }

  // ---- drawing

  // A folder read failure closed here stays closed in later refreshes while it lasts.
  closeError(cx) {
    if (this.errorFailure) this.closedFailures.add(failureKey(this.errorFailure));
    this.error = null; this.errorFailure = null;
    cx.notify();
  }

  // An error as shown: the reader's own words, or a note (readError) worded in the
  // copy's language now, so a language switch rewords it.
  say(error) {
    if (!error) return "";
    return typeof error === "string" ? error : this.t(error.note, { folder: error.folder });
  }

  renderRow(i, t) {
    const r = this.rows[i];
    if (r.loading) {
      return row(`files-row-${r.path}`, t, { depth: r.depth })
        .child(div().size(ICON).flex_none())
        .child(svg(icon("spinner")).size(12).flex_none().text_color(t.dim).spin(900))
        .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(this.t("ui.loading")));
    }
    const mark = this.marks.mark(r.path);
    const ignored = mark === "ignored";
    const el = row(`files-row-${r.path}`, t, { selected: r.path === this.current, depth: r.depth })
      .cursor_pointer()
      .on_click((e, cx) => { this.takeKeys(); this.press(r, cx, e); cx.notify(); })
      .on_mouse_down("right", (_e, cx) => { this.takeKeys(); this.select(r.path); this.rowMenu(r.path, r.folder, cx); cx.stop_propagation(); cx.notify(); })
      .child(r.folder
        ? uiGlyph(r.open ? "chevron-down" : "chevron-right").text_color(t.muted)
        : div().size(ICON).flex_none());
    if (r.folder) {
      const dot = this.marks.dot(r.path);
      return el
        .child(folderGlyph(r.name, { open: r.open }).when(ignored, (g) => g.opacity(0.5)))
        .child(div().flex_none().max_w("85%").truncate().text_color(ignored ? t.dim : t.foreground).child(r.name))
        .when(dot, (el) => el.child(div().id(`files-dot-${r.path}`).size(6).flex_none().rounded(3).bg(t.ansi4).map((el) => tip(el, this.t("files.changedInside")))))
        .child(div().flex_1().min_w(0));
    }
    const letter = LETTER[mark];
    return el
      .child(fileGlyph(`${this.prefix}${r.path}`, { dark: this.dark }).when(ignored, (g) => g.opacity(0.5)))
      .child(div().flex_1().min_w(0).truncate().text_color(statusColor(mark, t))
        .when(mark === "conflict", (el) => el.font_semibold())
        .child(r.name))
      .when(Boolean(letter), (el) => el.child(div().id(`files-mark-${r.path}`).flex_none().text_size(11).text_color(statusColor(mark, t))
        .map((el) => tip(el, this.t(`files.mark.${mark}`))).child(letter)));
  }

  renderTree(t) {
    if (!this.root) return notice(this.t("files.noFolder"), t);
    if (this.gone) return notice(this.t("ui.folderGone", { folder: this.root }), t);
    if (this.rootError) return notice(this.say(this.rootError), t);
    if (!this.read) return skeleton(t, undefined, this.waits.tree);
    if (!this.rows.length) return notice(this.t("files.empty"), t);
    return this.list.render(this.rows.length, (i) => this.renderRow(i, t), t);
  }

  // A result: the file's icon and name in its status color, then its folder, dim.
  renderHit(i, t) {
    const it = this.ranked.items[i];
    const mark = this.marks.mark(it.path);
    return row(`files-hit-${it.path}`, t, { selected: it.path === this.hit })
      .cursor_pointer()
      .on_click((e, cx) => {
        this.takeKeys();
        this.chooseHit(it.path);
        const does = pressOf(it, e, this.pressing());
        if (does) this.openFile(it.path, does, cx);
        cx.notify();
      })
      .on_mouse_down("right", (_e, cx) => { this.takeKeys(); this.chooseHit(it.path); this.rowMenu(it.path, false, cx); cx.stop_propagation(); cx.notify(); })
      .child(fileGlyph(`${this.prefix}${it.path}`, { dark: this.dark }))
      .child(div().flex_none().max_w("70%").truncate().text_color(statusColor(mark, t))
        .when(mark === "conflict", (el) => el.font_semibold())
        .child(it.name))
      .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(it.dir));
  }

  renderFound(t) {
    if (this.listed && !this.listed.ok) return notice(this.listedError ?? "?", t);
    if (!this.ranked) return skeleton(t, undefined, this.waits.found);
    const n = this.ranked.items.length;
    if (!n) return notice(this.t("files.noMatches"), t);
    return this.found.render(n, (i) => this.renderHit(i, t), t);
  }

  // What the search left out: files past the list's limit, and
  // matches past the shown ones.
  foundNotes() {
    const notes = [];
    if (this.listed?.ok && this.listed.limited) notes.push(this.t("files.searchLimited", { n: grouped(SEARCH_LIMIT) }));
    if (this.ranked?.limited) notes.push(this.t("files.moreMatches", { n: grouped(SEARCH_SHOWN) }));
    return notes;
  }

  renderSearchBox(t) {
    return h_flex().id("files-search").h(30).flex_none().w_full().min_w(0).px(10).gap(6).items_center().border_b(1).border_color(t.border)
      .cursor_text().on_mouse_down("left", (_e, cx) => { this.query.focus(); cx.stop_propagation(); })
      .child(uiGlyph("search").text_color(this.typing ? t.accent : t.dim))
      .child(Input.new(this.query).flex_1().min_w(0).h_full().text_size(12.5).text_color(t.foreground));
  }

  render(cx) {
    // Another folder to follow: read in a timer, since nothing may start inside render
    // (cx.notify throws there and cx.spawn runs its first part there). A timer the host
    // refuses leaves nothing set: the next render tries again (later.js). It redraws only
    // when the refresh changed something: a redraw for nothing would come back here and
    // set the next timer, over and over.
    if (this.contextKey() !== this.context?.key || this.stay.late()) {
      this.moving.after(cx, 0, (cx) => { if ((this.contextKey() !== this.context?.key || this.stay.late()) && this.refresh(cx)) cx.notify(); });
    }
    // This panel's File popup closed: setting the value drew every shown copy again.
    const closed = this.popup ? popupClosed() : null;
    if (closed?.overlay === this.popup?.id) this.unpopping.after(cx, 0, () => this.popupGone(closed));
    // Not here: render may not make the redraw a new input needs.
    if (this.inputLang !== this.lang) {
      this.relabeling.after(cx, 1, (cx) => {
        if (this.inputLang === this.lang) return;
        const typing = this.typing;
        this.makeInput(this.query.value());
        if (typing) this.query.focus();
        cx.notify();
      });
    }
    // What this frame draws, for the next read to compare (refresh, readList).
    this.drawn = shownOf(this);
    const t = theme();
    this.dark = darkLook();
    const where = folderName(this.root);
    const shown = searchShown(this);
    const searching = shown && this.searching();
    const notes = searching ? this.foundNotes()
      : this.limited && shown ? [this.t("files.limited", { perFolder: grouped(PER_FOLDER), total: grouped(TOTAL) })] : [];
    return panelFrame("files-panel", t, { bare: this.bare }).track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (!this.key(e.keystroke, cx)) return;
        cx.stop_propagation();
        cx.notify();
      })
      .child(toolbar(t).px(10).gap(8)
        .child(div().flex_none().font_semibold().child(this.t("files.title")))
        .child(div().flex_1().min_w(0).truncate().text_right().text_size(12).text_color(t.dim).child(where ?? "")))
      .when(shown, (el) => el.child(this.renderSearchBox(t)))
      .child(v_flex().flex_1().min_h(0)
        .child(div().id("files-body").flex_1().min_h(0)
          // The space below the rows: a row's own right-click stops before it.
          .when(this.read && !this.gone && !this.rootError, (el) => el.on_mouse_down("right", (_e, cx) => { this.takeKeys(); this.rowMenu("", true, cx); cx.notify(); }))
          .child(searching ? this.renderFound(t) : this.renderTree(t)))
        .children(notes.map((note, i) => div().id(`files-note-${i}`).flex_none().px(10).py(5).border_t(1).border_color(t.border).text_size(11).text_color(t.dim).child(note))))
      .when(Boolean(this.error), (el) => el.child(errorStrip("files-error", this.say(this.error), t, (_e, cx) => this.closeError(cx))));
  }
}

// What a failed readFolder says: a folder without permission gets a note worded when
// drawn (FilesView.say), anything else the reader's own words ("" when it gave none).
function readError(r, folder) {
  return r.denied ? { note: "files.denied", folder } : r.err;
}

// "a/b/c" → "a/b"; "a" → "".
function parentOf(path) {
  const at = path.lastIndexOf("/");
  return at < 0 ? "" : path.slice(0, at);
}
