// Diff: one file's unified diff, drawn line by line, in a Diff popup, a pane or a Diff tab.
// The platform has no diff viewer and its Editor can't color a line's background, so each
// line is a row of plain elements (no side-by-side view). A line's text is colored by the
// file's language (diff-syntax.js): the colors are worked out after each read, a part per
// timer turn, and a line not worked out yet is drawn in one color.
//
// openDiff shows it in a Diff popup over the window (diff-popup.js). The popup's header
// moves it: Keep Beside into a pane right of the pane that had the focus, Open in New Tab
// into a tab of its own. Each is a copy of its own that reads the diff again. A dialog
// opens a tab directly.
//
// The arrows at the header's left go from change to change (diff-nav.js); a band at the left
// of its lines says which change that is, as at the end of a file the list can't scroll to it.
// In a popup opened from a list of files, the ones beside them go to the list's other files:
// the copy stays, and everything it holds of a file becomes the next one's (toFile). The
// opener hears of it and moves its selection along (DIFF_MOVED).
//
// props: { view: "diff", root, on, path, commit, status, oldPath } (see openDiff), and the
// popup's anchor, lang and files (diff-popup.js, diff-nav.js filesProp), a split pane's beside
// (focus-repo.js), a tab's tabName (ui.js newTab). A pane's and a tab's are saved with it, so
// it reads its diff again after a restart.
//
// A working file's diff follows the file: it is read again when a folder watch reports a
// change that can touch it (this computer only), every POLL, and after a git write
// another copy announced. A commit's diff never changes and is read once.
//
// Commands (`git-tools.<name>`, for keys and scripts; the same as the keys while the tab
// has the keyboard): refresh, diff-up, diff-down, diff-page-up, diff-page-down, diff-top,
// diff-end, diff-left, diff-right, diff-next-change, diff-prev-change, diff-next-file,
// diff-prev-file, diff-toggle-read.
//
// A working file can be marked as read (read-marks.js), by the check in the header, by a key, or
// by the press past its last change. What is marked is the version of the file whose lines are
// shown, and the check is on while they are the lines of the version marked.

import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, theme, settings, panes, window as hostWindow } from "herdr";
import { openTab, openDiffPopup, splitPane, close, broadcast, DIFF_MOVED, watchSettled, notice, skeleton, skeletonSize, iconButton, errorStrip, spacer, fileGlyph, darkLook, WindowedList, notify, readFailure, shownOnce, reworded } from "../shared/ui.js";
import { oneTimer, spawnOrUndo, each } from "../logic/later.js";
import { readTurns } from "../logic/read-turns.js";
import { popupExits, strayPress, diffProps } from "../logic/diff-popup.js";
import { changesOf, nextChange, landing, nearestChange, pressEnd, endWords, withFiles, fileProps, workingFiles, stepFile, nextUnread, filePlace, navAction, navLabels } from "../logic/diff-nav.js";
import { makeGit } from "../../out/git.js";
import { readDiff, touchesDiff, MAX_ROWS, MAX_CHARS } from "../../../core/app/git-diff.js";
import { fileKey, readState, sameVersion } from "../../../core/domain/read-marks.js";
import { markKeeper, marksHere } from "../shared/read-state.js";
import { same } from "../logic/commit-shown.js";
import { rowColor } from "../logic/diff-colors.js";
import { diffSyntax, paintJob, paintSome, KINDS, layers } from "../logic/diff-syntax.js";
import { LINE, SIZE, CHAR, STEP, SCROLL_KEYS, SYNTAX, expandTabs, stacked, painted } from "../shared/code-rows.js";

// openDiff({ root, on, path, commit?, status?, oldPath? }, { tab?, anchor?, files? })
//   Opens the file's diff in a Diff popup over the window, or with tab: true a Diff tab in
//   the shown space, titled with the file's name (a dialog's: a popup over a dialog isn't
//   known to work). anchor: the pane the popup's Keep Beside splits, when not the one that
//   has the focus now (a File popup's Show Diff hands on its own).
//   files: the list the file was opened from (diff-nav.js filesProp's `list`), for the popup to
//   go through; none for a place that shows one file.
//   root: repository root. on: the machine git runs on (null: this computer).
//   path: the file, relative to root.
//   commit: omitted or null → the working file against HEAD;
//           a commit hash → that commit against its first parent.
//   status: optional hint for a working file ("modified" | "added" | "deleted" |
//           "conflict" | "unversioned"), as git-status.js reports it.
//   oldPath: for a file the commit renamed, the path it had before (git-show.js `from`):
//           the diff is then against that file.
//   A pane's or a tab's props are saved with it, so everything here is plain JSON.
export function openDiff(target, { tab = false, anchor, files = null } = {}) {
  const props = diffProps(target);
  const { path } = props;
  if (tab) openTab("diff", props, path.split("/").pop());
  else openDiffPopup("diff", withFiles(props, files), { anchor });
}

// How often a working file's diff is read again without a watch saying so: a space on
// another machine has no watch at all, and a watch can miss things.
const POLL = 10000;
// ms: a first read still unanswered then is made again once.
const FIRST_LOOK = 6000;
// ms a file moved to has an empty body while it is read. Most answer sooner, and a skeleton for
// a frame or two at every move would flicker.
const BLANK = 150;
// The most reads going at once. A file moved to is read beside the one left, whose git goes on;
// walking fast through a list starts no more, and the file stopped at is read when one ends.
const READS = 2;

// Added lines are blue and deleted lines red: red-green color blindness can't tell red and
// green rows apart. Blue here means added only; file lists keep blue for modified. The rows
// are deep shades of these hues (diff-colors.js), the signs and numbers the colors themselves.
const ADD = "ansi4";
const DEL = "ansi1";
// The band at the left of the lines of the change it is at, px.
const BAND = 3;
// The height of the line under the diff that says what the next press does, px.
const SAID = 26;

// Two reads that gave the same lines: their colors are the same too.
function sameRows(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i].kind !== b[i].kind || a[i].text !== b[i].text) return false;
  return true;
}

// 5000 → "5,000". Written out: toLocaleString doesn't group digits in the app's runtime.
const count = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");

export default class DiffView {
  init(p, cx) {
    this.width = 0; this.height = 0; // the body's
    this.list = new WindowedList("diff-rows", { rowHeight: LINE });
    // The wheel counts as moving the diff also where the list is at its end already.
    this.list.onWheel = (_rows, cx) => { if (this.unsay()) cx.notify(); };
    this.handle = cx.focus_handle();
    this.reads = readTurns({ most: READS });
    this.waking = oneTimer(); // render's read for a tab shown again, in a timer
    this.painter = oneTimer(); // the next part of the paint
    this.watcher = null; // the folder watch while the tab is shown (watch)
    this.polling = null; this.looking = null; this.blanking = null; // timers (follow, lookAgain, toFile)
    // In a Diff popup: its overlay id, its anchor (null: no Keep Beside), the files it goes
    // through (diff-nav.js filesProp; null: this one alone), the props it was opened with, and
    // those it moves with: the file's that is shown. Null in a pane or a tab.
    this.overlay = p.overlay ?? null; this.anchor = p.anchor ?? null;
    const { files = null, ...own } = p;
    this.files = this.overlay ? files : null;
    this.base = this.overlay ? own : null;
    this.opened = this.base;
    this.exits = null;
    // The Read marks of the repository, and which of the list's files are read (read-state.js).
    // The words of a mark that wasn't saved, apart from the read's (error), which the next read
    // clears.
    this.keeper = markKeeper(this.bus.id);
    this.marked = { marks: new Map(), states: new Map() };
    this.markError = null;
    this.take(own);
    this.empty();
    // The popup's Keep Beside and Open in New Tab close it in the same click that opens
    // this copy. A new copy's first read started directly in init went unanswered when one
    // press closed a popup and opened another, and when one command closed a tab of this
    // mod and opened another, while one started from a timer answered
    // (docs/herdr-mod-platform.md). This move is the same shape, though untested for that
    // gap, so the first read starts from a timer. Should it still get no answer, once, a
    // little later, it reads again beside it. A first read that is only slow (past
    // FIRST_LOOK on a large repository or another machine) then runs alongside the second:
    // both only read, each draws its diff as it lands and the one that lands last stays, so
    // a working file can show the older of the two until the next read (the watch, POLL).
    cx.timer.after(0, (cx) => { if (this.closed) return; this.load(cx); cx.notify(); });
    this.lookAgain(cx);
    this.follow(cx);
    // A popup takes the keyboard: the arrows and page keys scroll it at once.
    if (this.overlay) this.handle.focus();
  }

  // ---- the file shown

  // What says which file and which of its diffs, from its props.
  take(p) {
    this.root = p.root ?? null; this.on = p.on ?? null;
    this.path = p.path ?? ""; this.commit = p.commit ?? null; this.status = p.status ?? null;
    this.oldPath = p.oldPath ?? null;
  }

  // Everything held of the file's diff, as before its first read. `file` is this showing of the
  // file: an answer is used only while it is the same one, so what the file before still had
  // to say is dropped however it ends.
  empty() {
    this.file = { reading: false, again: false };
    this.result = null; // the last diff read
    this.rows = []; this.adds = 0; this.dels = 0; this.digits = 1; this.widest = 0;
    this.sides = 2; this.olds = true; this.news = true;
    this.error = null;
    this.left = 0; this.sideways = 0; // columns scrolled sideways
    this.list.top = 0;
    // drawn: render ran since the last wake. stale: a wake came while it hadn't.
    this.drawn = false; this.stale = false;
    this.paint = null; // the rows' colors, worked out a part at a time (diff-syntax.js paintJob)
    // The changes (diff-nav.js changesOf), the one it is at, and the list's count of moves when
    // it went there.
    this.changes = []; this.now = -1; this.placed = this.list.moves;
    this.arrive = 0; // where a file moved to opens: its first change (1), its last (-1)
    this.blank = false; // the body is empty while the file is read
    // The last press found no change that way (diff-nav.js pressEnd): { dir, moves, to, marks },
    // moves the list's count then, to where in the files the next press goes (null: nowhere),
    // marks whether it marks this file as read first. Null, or a list moved since: nothing is
    // said.
    this.end = null;
  }

  // To the next file (1) or the one before (-1) of the list the popup was opened from, at its
  // first change, or with `last` at its last. Everything of the file left goes here, once; its
  // read may go on, and lands on nothing.
  toFile(dir, cx, last = false) { return this.goFile(stepFile(this.files, dir), cx, last); }

  // To the file `at` in the list.
  goFile(at, cx, last = false) {
    if (this.closed || at === null) return false;
    this.files = { ...this.files, at };
    this.opened = fileProps(this.base, this.files);
    this.take(this.opened);
    this.empty();
    this.arrive = last ? -1 : 1;
    const file = this.file;
    this.blanking?.cancel();
    // With no timer to end it, the body waits as any other does.
    try { this.blanking = cx.timer.after(BLANK, (cx) => { if (file === this.file && this.blank) { this.blank = false; cx.notify(); } }); this.blank = true; }
    catch { this.blanking = null; }
    each(() => this.load(cx), () => this.lookAgain(cx), () => this.follow(cx));
    const { by, list } = this.files;
    broadcast({ type: DIFF_MOVED, to: by, root: this.root, on: this.on, path: this.path, commit: this.commit, mark: list[at].mark ?? null });
    return true;
  }

  // ---- reading

  // The language changed (main.js): a failure the tab worded is worded again (ui.js reworded).
  spoke() { this.error = reworded(this.error, this.t); this.markError = reworded(this.markError, this.t); }

  // Whether the props say what to read, and the read (git-diff.js's answer). A screen of another
  // comparison has its own of these two; load is the same for all.
  readable() { return Boolean(this.root && this.path); }
  read(git) { return readDiff(git, this.root, { path: this.path, commit: this.commit, status: this.status, oldPath: this.oldPath }); }

  // Reads the file shown: one read at a time for one showing of a file (an ask meanwhile reads
  // once more after it), beside the read of a file left (READS). A closed copy neither reads nor
  // keeps what lands after: letGo emptied it (main.js close).
  load(cx) {
    if (this.closed) return;
    const file = this.file;
    if (file.reading) { file.again = true; return; }
    // error: prepared where it comes in (ui.js readFailure); spoke words ours again.
    if (!this.readable()) { this.result = { ok: false }; this.error = readFailure(this.t, { msg: { key: "dialogs.diff.noFileTab" } }); return; }
    // As many as may go are going: when one ends, the file shown then is read.
    const turn = this.reads.ask();
    if (turn === null) return;
    file.reading = true; file.again = false;
    each(() => this.lookMarks(cx));
    const over = () => { this.reads.end(turn); file.reading = false; };
    spawnOrUndo(cx, over, async (cx) => {
      try {
        const r = await this.read(makeGit(exec, this.on, { wait: this.wait }));
        if (this.closed) return;
        if (file !== this.file) return;
        // A failed read keeps the diff that was read before; git's words go in the strip.
        if (r.ok || !this.result?.ok) this.apply(r);
        this.error = r.ok || !r.err ? null : readFailure(this.t, r);
      } catch (error) {
        if (this.closed || file !== this.file) return;
        this.error = shownOnce(String(error?.message ?? error), this.t);
        this.result ??= { ok: false };
      } finally {
        over();
        if (this.reads.again() || (file === this.file && file.again)) this.load(cx);
        cx.notify();
      }
    });
  }

  // Reads the file shown once more when it has had no answer FIRST_LOOK ms after it was shown.
  // One timer: the one for a file left goes.
  lookAgain(cx) {
    const file = this.file;
    this.looking?.cancel();
    this.looking = null;
    this.looking = cx.timer.after(FIRST_LOOK, (cx) => {
      if (this.result || this.closed || file !== this.file) return;
      file.reading = false;
      this.load(cx);
    });
  }

  // Keeps a working file's diff up to date. The timer goes on while the tab is hidden (a
  // copy stays alive behind another tab), so it only wakes it. A commit's file ends both.
  follow(cx) {
    if (this.commit || !this.root || !this.path) {
      this.polling?.cancel();
      this.polling = null;
      this.unwatch();
      return;
    }
    this.polling ??= cx.timer.every(POLL, (cx) => this.wake(cx));
    this.watch(cx);
  }

  // Only this computer's folders can be watched. Reads don't write under .git (git-port.js
  // READ), so reading the diff never wakes its own watch. A tab nobody looks at doesn't
  // watch: its first wake while hidden stops the watch (wake), and the read when it is
  // drawn again starts it again.
  watch(cx) {
    if (this.on || this.commit || !this.root || !this.path || this.watcher || this.closed) return;
    const mine = this.watcher = { handle: null };
    mine.handle = watchSettled(this.root, {
      live: () => !this.closed, settle: 0,
      wakes: (changed) => touchesDiff(changed, this.root, this.path), wake: (cx) => this.wake(cx),
      // The folder can't be watched (too large on Linux, gone, or the host refused it): the
      // timer still reads, and the next read tries the watch again, as the Commit panel does.
      failed: () => { if (this.watcher === mine) this.watcher = null; },
    }, cx);
  }

  unwatch() {
    const mine = this.watcher;
    this.watcher = null;
    mine?.handle?.stop();
  }

  // Reads again, but only a tab that was drawn since its last wake: every read ends in a
  // redraw, so a tab on screen is drawn again and the next wake reads; a tab nobody looks
  // at stays stale at no cost and reads when it is next drawn (render).
  wake(cx) {
    if (!this.drawn) { this.stale = true; this.unwatch(); return; }
    this.drawn = false; this.stale = false;
    this.load(cx);
    this.watch(cx);
  }

  close() { this.closed = true; this.unwatch(); this.keeper.close(); }

  // ---- the Read marks

  // Whether this screen's files can be marked: a commit's never change.
  marks() { return !this.commit; }

  // The version shown, or null when there is none to mark.
  version() { return this.marks() && this.result?.ok ? this.result.version ?? null : null; }

  isRead() { return readState(this.marked.marks.get(this.path), this.version()) === "read"; }

  // Reads the marks again, and which of the list's files are still as they were read.
  lookMarks(cx, soon = false) {
    if (this.closed || !this.marks()) return;
    const ask = () => ({ git: makeGit(exec, this.on, { wait: this.wait }), repo: { root: this.root, on: this.on }, files: workingFiles(this.base, this.files), before: this.marked.states });
    this.keeper.read(cx, ask, (marked, cx) => {
      if (same(marked, this.marked)) return;
      this.marked = marked;
      cx.notify();
    }, { soon });
  }

  // Marks the file as read at the version shown, or takes its mark away. Shown at once, and taken
  // back when it couldn't be saved.
  setRead(read, cx) {
    const version = this.version();
    if (!version) return false;
    const { path } = this, was = this.marked, key = fileKey(this);
    const marks = new Map(was.marks), states = new Map(was.states);
    if (read) { marks.set(path, { head: version.head, work: version.work, mode: version.mode, at: Date.now() }); states.set(key, "read"); }
    else { marks.delete(path); states.delete(key); }
    this.marked = { marks, states };
    this.markError = null;
    this.keeper.save(cx, { root: this.root, on: this.on }, () => [{ path, version: read ? version : null }], (r, cx) => {
      if (!r.ok) { this.marked = was; this.markError = readFailure(this.t, r); }
      this.lookMarks(cx, true);
      cx.notify();
    });
    return true;
  }

  // Whether the press past the last change marks the file: not one read already, nor one whose
  // end isn't shown.
  endMarks() { return this.version() !== null && !this.result.truncated && !this.isRead(); }

  // The Diff popup's ways out (diff-popup.js), right of Refresh: Keep Beside only with an
  // anchor, Open in New Tab, ×.
  popupButtons(t) {
    // One set for as long as the popup is open: it ignores the second click of a double-click
    // once the first has moved the diff or closed the popup.
    const screen = this;
    const exits = () => (this.exits ??= popupExits({ get props() { return screen.opened; }, panes, split: splitPane, openTab, notify: (n) => notify(n, this.t), close: () => close(this.overlay), t: this.t }));
    return [
      ...(this.anchor ? [iconButton("diff-beside", "beside", t, { title: this.t("dialogs.diff.keepBeside"), onClick: (e) => { exits().keepBeside(e); } })] : []),
      iconButton("diff-new-tab", "new-tab", t, { title: this.t("dialogs.diff.newTab"), onClick: (e) => { exits().toTab(e); } }),
      iconButton("diff-close", "x", t, { title: this.t("ui.close"), onClick: (e) => { exits().close(e); } }),
    ];
  }

  // Everything render needs is worked out here, once per read.
  apply(r) {
    // What was said of the next press was said of the version shown then, also where no line
    // tells the two apart (a binary file, a new mode).
    if (!sameVersion(this.result?.version ?? null, r.version ?? null)) this.end = null;
    this.result = r;
    const before = this.rows;
    let adds = 0, dels = 0, last = 1, widest = 0, olds = false, news = false;
    this.rows = r.rows.map((row) => {
      if (row.kind === "add") adds++;
      else if (row.kind === "del") dels++;
      last = Math.max(last, row.old ?? 0, row.new ?? 0);
      olds ||= row.old !== null; news ||= row.new !== null;
      const text = expandTabs(row.text);
      if (row.kind !== "hunk") widest = Math.max(widest, text.length);
      return { kind: row.kind, old: row.old, new: row.new, text };
    });
    this.adds = adds; this.dels = dels; this.widest = widest;
    this.digits = String(last).length;
    // A side with no lines at all (a new file's old side, a deleted file's new side)
    // gets no number column.
    this.sides = (olds ? 1 : 0) + (news ? 1 : 0);
    this.olds = olds; this.news = news;
    this.left = Math.min(this.left, this.maxLeft());
    // A working file is read again every POLL: the same lines keep the colors they have, and
    // what was said under them stands.
    const same = sameRows(before, this.rows);
    if (!this.paint || !same) this.paint = paintJob(diffSyntax(this.path), this.rows);
    if (!same) this.end = null;
    const line = this.changes[this.now]?.line ?? null;
    this.changes = changesOf(this.rows);
    this.now = this.arrive < 0 ? this.changes.length - 1 : nearestChange(this.changes, line);
    // A file moved to opens where its change shows, a file opened at its top.
    if (this.arrive && this.now >= 0) this.goTo(this.now);
    if (r.ok) this.arrive = 0;
  }

  // One part of the paint, in a timer. The lines in view are drawn again once they have
  // their colors; the next part waits for the next turn, so the screen keeps drawing between.
  paintMore(cx) {
    const job = this.paint;
    if (!job || job.done || this.closed) return;
    const from = job.next, done = paintSome(job);
    const top = this.list.top;
    if (done || (from <= top + this.list.fit + 1 && job.next > top)) cx.notify();
    if (!done) this.painter.after(cx, 0, (cx) => this.paintMore(cx));
  }

  // ---- scrolling

  gutter() { return this.digits * CHAR + 14; }
  // Columns of text that fit beside the two number columns and the sign.
  columns() { return Math.max(20, Math.floor((this.width - this.sides * this.gutter() - 30) / CHAR)); }
  maxLeft() { return Math.max(0, this.widest - this.columns() + 4); }

  slide(columns) {
    const next = Math.max(0, Math.min(this.left + columns, this.maxLeft()));
    if (next === this.left) return false;
    this.left = next;
    return true;
  }

  // The rows in view, for diff-nav.js. The body's own height: the list isn't measured until it
  // is drawn, and a file moved to is placed before that.
  sight() { return { top: this.list.top, fit: this.height > 0 ? Math.max(1, Math.floor(this.height / LINE)) : this.list.fit, still: this.list.moves === this.placed }; }

  goTo(change) {
    this.now = change;
    this.list.scrollTo(landing(this.changes[change], this.sight()), this.rows.length);
    this.placed = this.list.moves;
  }

  // What the line under the diff stands for (diff-nav.js pressEnd's armed): gone once the list
  // moved, whatever moved it.
  armed() { return this.end && this.end.moves === this.list.moves ? this.end.dir : null; }
  // Takes that line away; true when it was there.
  unsay() { const was = this.armed() !== null; this.end = null; return was; }

  // To the next change (1) or the one before (-1). Past the last one, a line under the diff says
  // that one more press goes to the next file, and that press goes there. On the way forward it
  // marks this file as read first, and goes to the next one that isn't.
  toChange(dir, cx, held = false) {
    if (!this.result) return false;
    const next = nextChange(this.changes, this.now, this.sight(), dir);
    if (next !== null) {
      this.end = null;
      this.goTo(next);
      return true;
    }
    const marks = dir > 0 && this.endMarks();
    const to = marks ? nextUnread(this.files, (file) => this.marked.states.get(fileKey(file)) === "read") : stepFile(this.files, dir);
    const { armed, go } = pressEnd(this.armed(), dir, { held, file: marks || to !== null });
    if (go) {
      // Where the line said, whatever was marked or read since it did.
      const end = this.end;
      this.end = null;
      if (end.marks && marks) this.setRead(true, cx);
      return this.goFile(end.to, cx, dir < 0) || end.marks;
    }
    this.end = { dir: armed, moves: this.list.moves, to, marks };
    return true;
  }

  // held: the key repeats itself while it is held down: it goes on through a diff, never to
  // another file. Returns whether to draw again.
  act(name, cx, held = false) {
    if (this.closed) return false;
    if (name === "next-change") return this.toChange(1, cx, held);
    if (name === "prev-change") return this.toChange(-1, cx, held);
    if (name === "next-file") return !held && this.toFile(1, cx);
    if (name === "prev-file") return !held && this.toFile(-1, cx);
    if (name === "toggle-read") {
      if (held || !this.setRead(!this.isRead(), cx)) return false;
      this.end = null;
      return true;
    }
    const said = this.unsay();
    return this.scroll(name) || said;
  }

  scroll(name) {
    const n = this.rows.length, page = Math.max(1, this.list.fit - 1);
    if (name === "up") return this.list.scrollBy(-1, n);
    if (name === "down") return this.list.scrollBy(1, n);
    if (name === "page-up") return this.list.scrollBy(-page, n);
    if (name === "page-down") return this.list.scrollBy(page, n);
    if (name === "top") return this.list.scrollTo(0, n);
    if (name === "end") return this.list.scrollTo(n, n);
    if (name === "left") return this.slide(-STEP);
    if (name === "right") return this.slide(STEP);
    return false;
  }

  command(name, cx) {
    if (name === "refresh") this.load(cx);
    else if (name === "focus") this.handle.focus();
    else if (name.startsWith("diff-")) this.act(name.slice(5), cx);
  }

  // A git write somewhere else (a commit, a rollback) changes what a working file's diff
  // is. A commit's own diff never changes.
  event(e, cx) {
    if (e.type === "changed" && !this.commit && (!e.root || e.root === this.root)) this.load(cx);
    if (marksHere(this, e, this)) this.lookMarks(cx, true);
  }

  // ---- drawing

  renderRow(i, t, look) {
    const r = this.rows[i];
    const now = i >= look.now.from && i <= look.now.to;
    if (r.kind === "hunk") {
      return h_flex().h(LINE).w_full().flex_none().items_center().px(10).bg(t.raised).text_color(t.dim)
        .child(div().min_w(0).whitespace_nowrap().overflow_hidden().child(r.text));
    }
    const mark = r.kind === "add" ? t[ADD] : r.kind === "del" ? t[DEL] : t.dim;
    const number = (n) => div().w(look.gutter).flex_none().pr(6).text_right().text_color(mark).child(n === null ? "" : String(n));
    // Only the columns in view are handed over: a 100,000-character line costs the same
    // as a short one, and sideways scrolling is a different slice.
    const to = this.left + look.columns + 8;
    const colors = r.kind === "note" ? null : this.paint?.colors[i];
    const parts = colors ? layers(r.text, colors, this.left, to) : null;
    const text = colors ? null : r.text.slice(this.left, to);
    return h_flex().h(LINE).w_full().flex_none().items_center()
      .when(now, (el) => el.relative().child(div().absolute().left(0).top(0).w(BAND).h(LINE).bg(t.accent)))
      .when(r.kind === "add", (el) => el.bg(look.addBg))
      .when(r.kind === "del", (el) => el.bg(look.delBg))
      .when(this.olds, (el) => el.child(number(r.old)))
      .when(this.news, (el) => el.child(number(r.new)))
      .child(div().w(18).flex_none().pl(6).text_color(mark)
        .child(r.kind === "add" ? "+" : r.kind === "del" ? "-" : ""))
      .child(parts ? stacked(parts, look.palette)
        : colors ? h_flex().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().children(painted(r.text, colors, this.left, to, look.palette))
        : div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden()
          .text_color(r.kind === "note" ? t.dim : t.foreground)
          .child(r.kind === "note" ? `\\ ${r.text}` : text));
  }

  compared() {
    const r = this.result;
    if (!r || (!r.from && !r.to)) return this.commit ? String(this.commit).slice(0, 7) : "";
    // A working file is compared with the working tree (git-diff.js's "Working Tree").
    const to = this.commit ? r.to : this.t("dialogs.diff.workingTree");
    return r.from ? `${r.from} → ${to}` : to;
  }

  // The header's ways through the diff, and in a popup opened from a list its files' and which
  // of them this is. One that goes nowhere is faint; at the last change the arrow goes on while
  // there is a next file, or this one to mark as read.
  navButtons(t) {
    const keys = navLabels(hostWindow()?.platform ?? null);
    const go = (name) => (_e, cx) => { if (this.act(name, cx)) cx.notify(); };
    const step = (dir) => Boolean(this.result) && (nextChange(this.changes, this.now, this.sight(), dir) !== null || stepFile(this.files, dir) !== null || (dir > 0 && this.endMarks()));
    const way = (name, glyph, word, on) => iconButton(`diff-${name}`, glyph, t, { title: this.t(word, { key: keys[name] }), disabled: !on, onClick: go(name) });
    const place = this.files ? filePlace(this.files) : null;
    return h_flex().flex_none().gap(2).items_center()
      .child(way("prev-change", "previous-change", "dialogs.diff.previousChange", step(-1)))
      .child(way("next-change", "next-change", "dialogs.diff.nextChange", step(1)))
      .when(Boolean(place), (el) => el
        .child(way("prev-file", "previous-file", "dialogs.diff.previousFile", stepFile(this.files, -1) !== null))
        .child(way("next-file", "next-file", "dialogs.diff.nextFile", stepFile(this.files, 1) !== null))
        .child(div().flex_none().px(4).text_size(12).text_color(t.muted).child(place ? `${count(place.at)} / ${count(place.total)}` : "")));
  }

  // The check that marks the file as read: on while the version shown is the one marked, faint
  // while there is none to mark.
  readToggle(t) {
    const read = this.isRead(), key = navLabels(hostWindow()?.platform ?? null)["toggle-read"];
    return iconButton("diff-toggle-read", "check", t, {
      title: this.t(read ? "dialogs.diff.markUnread" : "dialogs.diff.markRead", { key }), active: read, disabled: !this.version(),
      onClick: (_e, cx) => { if (this.act("toggle-read", cx)) cx.notify(); },
    });
  }

  // The line under the diff takes its height from it, and may leave the change it speaks of
  // below the view. Not a move of the list's own: the line would go with it.
  keepInView() {
    const at = this.changes[this.now], { top, fit } = this.sight();
    if (at && at.from >= top && at.to >= top + fit) this.list.top = Math.min(at.from, at.to - fit + 1);
  }

  render(cx) {
    this.drawn = true;
    // Nothing may start inside render: the read a hidden tab skipped starts in a timer.
    if (this.stale) {
      this.waking.after(cx, 0, (cx) => this.wake(cx));
    }
    if (this.paint && !this.paint.done && !this.painter.busy()) this.painter.after(cx, 0, (cx) => this.paintMore(cx));
    const t = theme(), r = this.result;
    const renamed = Boolean(this.commit && this.oldPath && this.oldPath !== this.path);
    const parts = this.path.split("/"), name = parts.pop(), folder = parts.join("/");
    const dark = darkLook(t.background);
    const armed = this.armed();
    if (armed !== null) this.keepInView();
    const look = { now: this.changes[this.now] ?? { from: -1, to: -1 }, gutter: this.gutter(), columns: this.columns(), addBg: rowColor(t[ADD], dark) ?? t.raised, delBg: rowColor(t[DEL], dark) ?? t.raised };
    look.palette = KINDS.map((kind) => t[SYNTAX[kind]]);
    const body = !r ? (this.blank ? div().size_full() : skeleton(t, undefined, this.listSize ??= skeletonSize("diff-wait")))
      : !r.ok ? notice(this.t("dialogs.diff.cantShow"), t)
      : r.binary ? notice(this.t("dialogs.diff.binary"), t)
      : !this.rows.length ? notice(this.t(renamed ? "dialogs.diff.renamedOnly" : r.from ? "dialogs.diff.identical" : "dialogs.diff.empty"), t)
      // Only the lines are in the terminal's font; notices stay in the interface's.
      : div().size_full().min_h(0).font_family(settings().font_family ?? "JetBrains Mono").text_size(SIZE)
        .child(this.list.render(this.rows.length, (i) => this.renderRow(i, t, look), t));
    const cut = r?.ok && r.truncated
      ? (this.rows.length >= MAX_ROWS ? this.t("dialogs.diff.cutLines", { n: count(MAX_ROWS) }) : this.t("dialogs.diff.cutChars", { n: count(MAX_CHARS) }))
      : null;
    return v_flex().id("diff-tab").size_full().min_w(0).min_h(0).bg(t.background).text_color(t.foreground).text_size(13)
      .track_focus(this.handle)
      .on_mouse_down("left", () => this.handle.focus())
      // In a popup, the second press of a double-click landing beside it is kept from closing
      // it (diff-popup.js strayPress).
      .when(Boolean(this.overlay), (el) => el.on_mouse_down_out((e, cx) => { if (strayPress(e)) cx.stop_propagation(); }))
      .on_key_down((e, cx) => {
        const name = SCROLL_KEYS[e.keystroke] ?? navAction(e.keystroke, hostWindow()?.platform ?? null);
        if (!name) return;
        cx.stop_propagation();
        if (this.act(name, cx, e.is_held === true)) cx.notify();
      })
      .child(h_flex().h(34).flex_none().w_full().min_w(0).px(10).gap(8).items_center().border_b(1).border_color(t.border)
        .child(this.navButtons(t))
        .when(this.marks(), (el) => el.child(this.readToggle(t)))
        .child(fileGlyph(this.path, { dark: darkLook() }))
        .child(div().flex_none().max_w(360).truncate().font_semibold().child(name))
        .when(Boolean(folder), (el) => el.child(div().min_w(0).truncate().text_color(t.dim).child(folder)))
        .when(renamed, (el) => el.child(div().min_w(0).truncate().text_size(12).text_color(t.dim).child(this.t("dialogs.diff.renamedFrom", { from: this.oldPath }))))
        .child(div().flex_none().text_size(12).text_color(t.muted).child(this.compared()))
        .child(spacer())
        .when(Boolean(r?.ok && this.adds), (el) => el.child(div().flex_none().text_size(12).text_color(t[ADD]).child(`+${count(this.adds)}`)))
        .when(Boolean(r?.ok && this.dels), (el) => el.child(div().flex_none().text_size(12).text_color(t[DEL]).child(`−${count(this.dels)}`)))
        .child(iconButton("diff-refresh", "refresh", t, { title: this.t("dialogs.diff.refresh"), busy: Boolean(this.file.reading && r), onClick: (_e, cx) => { this.load(cx); cx.notify(); } }))
        .when(Boolean(this.overlay), (el) => el.children(this.popupButtons(t))))
      .when(Boolean(cut), (el) => el.child(div().flex_none().w_full().px(10).py(5).border_b(1).border_color(t.border).bg(t.raised).text_size(12).text_color(t.ansi3).child(cut ?? "")))
      .child(div().id("diff-body").flex_1().min_h(0).min_w(0).overflow_hidden()
        .on_size_change((size, cx) => {
          if (size.width === this.width && size.height === this.height) return;
          this.width = size.width; this.height = size.height;
          this.left = Math.min(this.left, this.maxLeft());
          cx.notify();
        })
        // Up and down is the list's own; this takes what a touchpad or shift-wheel sends
        // sideways, and only when the gesture is mostly sideways.
        .on_scroll_wheel((e, cx) => {
          if (Math.abs(e.delta.x) <= Math.abs(e.delta.y)) return;
          this.sideways -= e.delta.x;
          const steps = Math.trunc(this.sideways / CHAR);
          if (!steps) return;
          this.sideways -= steps * CHAR;
          const said = this.unsay();
          if (this.slide(steps) || said) cx.notify();
        })
        .child(body))
      .when(armed !== null, (el) => el.child(h_flex().id("diff-end").flex_none().w_full().h(SAID).px(10).items_center()
        .border_t(1).border_color(t.border).bg(t.raised).text_size(12)
        .child(div().min_w(0).truncate().child(this.t(...endWords(armed ?? 1, this.files?.list[this.end?.to ?? -1]?.path ?? null, this.end?.marks))))))
      .when(Boolean(this.error), (el) => el.child(errorStrip("diff-error", this.error ?? "", t, r?.ok ? (_e, cx) => { this.error = null; cx.notify(); } : null)))
      .when(Boolean(this.markError), (el) => el.child(errorStrip("diff-error-mark", this.markError ?? "", t, (_e, cx) => { this.markError = null; cx.notify(); })));
  }
}
