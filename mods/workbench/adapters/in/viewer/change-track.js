// The change marks of one file view of an editor pane (file-view.js): the file as HEAD has it
// (head-file.js), read once per file, and the marks beside the editor (change-marks.js) of the
// editor's text against it, or beside the code rows of a large preview tab of their text (the
// disk's: rows don't edit). The view counts again whenever its text is put in, once typing has
// stopped for SETTLE_MS, and when the editor gives up the keyboard: a letter still being
// composed (an input method) reaches the editor's value with no change event. The pane's HEAD
// watch (head-watch.js) tells when HEAD names another commit, and the file is read from HEAD
// again, and so it is when the file is read from disk changed, gone, or turned into a link or
// back. A file git doesn't know to be a regular file on disk (file-git.js workTreeFile:
// a symbolic link, whose target the editor shows, a path out of the index or one git skips
// looking at) gets no marks, nor does a text with a NUL in it. Drawing reads `marks` and counts
// nothing.
import { fileRepo, workTreeFile } from "../../out/file-git.js";
import { POLL } from "../../out/head-watch.js";
import { checkoutConverts, readHead, readHeadFile } from "../../../core/app/head-file.js";
import { lineChanges } from "../../../core/domain/line-changes.js";
import { changeMarks, rangesWithin } from "../logic/change-marks.js";
import { lineCount } from "../logic/find.js";
import { EDIT_CHARS } from "../logic/file-edit.js";

// ms typing must stop for before the marks are counted again.
export const SETTLE_MS = 300;
// ms after which a repository lookup git failed at is made again, while the view shows and the
// pane is drawn: as often as the HEAD watch reads HEAD, and paced by it (head-watch.js pace).
export const FIND_AGAIN_MS = POLL;

// new ChangeTrack(host, recount)
//   host: the editor pane's { gitOf(on), heads }: the git runner of machine `on` (null: this
//   computer) and its HEAD watches (head-watch.js makeHeadWatches).
//   recount(cx): the view counts again with its editor's text (count) and draws.
// Fields the view reads: file (the file followed, null for none), marks (changeMarks' list,
// null for no marks: no base, an editor of another file, a text past EDIT_CHARS or with a NUL in
// it, or a diff past its limit), ranges (lineChanges' ranges of that count, or null), base (the
// text they are of).
export class ChangeTrack {
  constructor(host, recount) {
    this.host = host;
    this.recount = recount;
    this.file = null;
    this.on = null;
    // { on, root } and the file's path from the root, once the repository is known.
    this.repo = null;
    this.path = null;
    // The file's text in HEAD, and the commit it was read at; null when there is none to count
    // against (state other than "text", or no regular file on disk).
    this.base = null;
    this.head = null;
    // Whether git could not be asked for the file's repository, and the pace that asks again.
    this.lost = false;
    this.lookup = null;
    this.listener = null;
    // Whether the host refused to start a read of the base since the last one began (readAgain),
    // and how many it has refused in all: a rollback under way looks for one more.
    this.owed = false;
    this.refusals = 0;
    this.ranges = null;
    this.marks = null;
    // Counts the reads, so one that answers after the file was let go of, or read again, does nothing.
    this.reads = 0;
    this.settle = null;
    this.shown = false;
  }

  // Follows `file` of machine `on`: its repository and its text in HEAD are read, and the
  // pane's HEAD watch listens for it. A file followed already is not read again.
  follow(file, on, cx) {
    if (file === this.file && on === this.on) return;
    this.drop();
    this.file = file;
    this.on = on;
    this.find(++this.reads, cx);
  }

  // The file's repository. A lookup git could not answer (unlike a file in no repository), or one
  // the host refused to start (its task limit), is made again FIND_AGAIN_MS later while the view
  // shows and the pane is drawn (lookAgain), never at each key typed.
  find(turn, cx) {
    const ask = async (cx) => {
      const where = await fileRepo(this.host.gitOf(this.on), this.file);
      if (turn !== this.reads) return;
      this.lost = !where.ok;
      if (this.lost) this.lookAgain(cx);
      else this.lookup?.cancel();
      if (!where.ok || !where.root) return;
      this.repo = { on: this.on, root: where.root };
      this.path = where.path;
      await this.readBase(turn, cx);
    };
    try {
      cx.spawn(ask);
    } catch {
      this.lost = true;
      this.lookAgain(cx);
    }
  }

  // The pane's HEAD watches pace the lookup as they pace their reads of HEAD: a pane not drawn
  // since the last lookup (behind another Herdr tab) asks nothing until it is drawn again.
  lookAgain(cx) {
    if (!this.lost || !this.shown) return;
    this.lookup ??= this.host.heads.pace((cx) => {
      if (this.lost && this.file !== null) this.find(++this.reads, cx);
    });
    this.lookup.after(cx);
  }

  // The file read from HEAD, and whether it is a regular file on disk. Every state but "outside"
  // is listened for, as a commit may bring the file in, and the listener learns the commit each
  // read was at (null for none yet): a read made outside the watch (current, reread) moves it
  // too, so HEAD going back tells. A read that failed, one the host refused meanwhile, or one of a
  // text a partial clone lacks, asks the HEAD watch to tell again at the next read of HEAD that
  // works, so it is made again even when HEAD stays on that commit.
  async readBase(turn, cx) {
    this.owed = false;
    const git = this.host.gitOf(this.on);
    const read = await readHeadFile(git, this.repo.root, this.path, { limit: EDIT_CHARS });
    if (turn !== this.reads) return;
    let failed = read.state === "failed", text = read.state === "text" ? read.text : null;
    if (text !== null) {
      const kind = await workTreeFile(git, this.repo.root, this.path, read.head);
      if (turn !== this.reads) return;
      failed = !kind.ok;
      if (!kind.ok || !kind.plain) text = null;
    }
    this.base = text;
    this.head = text !== null ? read.head : null;
    if (!this.listener && read.state !== "outside") {
      this.listener = this.host.heads.listen(this.repo, {
        head: read.head ?? null,
        tell: (_hash, cx) => this.headMoved(cx),
        shown: this.shown,
      }, cx);
    }
    if (failed || this.owed || read.state === "unfetched") this.listener?.retry();
    else this.listener?.know(read.head ?? null);
    this.recount(cx);
  }

  // Whether the base is still what to roll back to: the file a regular one on disk, checkout not
  // converting it (its attributes may have changed since the base was read), HEAD still on the
  // commit the base was read at, and the file still in that repository (its folder may have become
  // one of its own). HEAD is read last, after every other read, so a commit made while those
  // answer tells. Anything else reads the base again, in the repository the file
  // is in now (the marks follow), and answers false, as does a read that fails or a base read
  // again meanwhile.
  async current(cx) {
    if (!this.repo || this.base === null) return false;
    const turn = this.reads, git = this.host.gitOf(this.on), root = this.repo.root;
    // A read of the base the host refuses while these answer: what it was for (the disk or HEAD
    // changed) may have come after the answers here.
    const refusals = this.refusals;
    const kind = await workTreeFile(git, root, this.path, this.head);
    if (turn !== this.reads || !kind.ok) return false;
    const [attrs, where] = await Promise.all([checkoutConverts(git, root, this.path), fileRepo(git, this.file)]);
    if (turn !== this.reads || !attrs.ok || !where.ok) return false;
    // Plain or not: the repository around may have dropped the file from its index. In no
    // repository, as when it is gone with its folder, there is nothing to roll back to now, and it
    // stays followed where it was, for when it comes back.
    if (where.root !== null && (where.root !== root || where.path !== this.path)) {
      this.leaveRepo();
      this.recount(cx);
      this.find(++this.reads, cx);
      return false;
    }
    const at = await readHead(git, root);
    if (turn !== this.reads || refusals !== this.refusals || !at.ok) return false;
    const still = where.root !== null && at.hash === this.head && kind.plain && !attrs.converts;
    if (!still) await this.readBase(++this.reads, cx);
    return still;
  }

  // The followed file was read from disk and found changed: what is at its path may be gone, or
  // have turned into a link or back into a file, with HEAD on the same commit, so the base is read
  // again.
  reread(file, cx) {
    if (file === this.file) this.readAgain(cx);
  }

  // HEAD names another commit: told in the HEAD watch's read, whose cx starts the read of the file.
  headMoved(cx) {
    this.readAgain(cx);
  }

  // The base read again in a task of its own. One the host refuses leaves a read under way to
  // answer, and the marks as they are until the next read of HEAD that works, which tells whatever
  // commit it names.
  readAgain(cx) {
    if (!this.repo) return;
    const turn = this.reads + 1;
    try {
      cx.spawn((cx) => this.readBase(turn, cx));
    } catch {
      this.owed = true;
      this.refusals++;
      this.listener?.retry();
      return;
    }
    this.reads = turn;
  }

  // The marks of `text`, the text shown now (null: no editor or rows show the followed file).
  // drawn: how many lines the view draws when it draws fewer than the text has (code-rows.js
  // stops at its limits), else null; the marks are of those lines, the ranges of the whole text.
  count(text, drawn = null) {
    this.settle?.cancel();
    this.settle = null;
    // A NUL is a binary file's, as head-file.js tells HEAD's: its lines are no text to roll back.
    const r = this.base !== null && typeof text === "string" && text.length <= EDIT_CHARS && !text.includes("\0") ? lineChanges(this.base, text) : null;
    this.ranges = r ? r.ranges : null;
    this.marks = r ? (drawn === null ? changeMarks(r.ranges, lineCount(text)) : changeMarks(rangesWithin(r.ranges, drawn), drawn)) : null;
  }

  // Typing: the view counts again once it has stopped for SETTLE_MS; a timer Herdr refuses
  // counts at once.
  typed(cx) {
    if (this.base === null) return;
    this.settle?.cancel();
    this.settle = null;
    try {
      this.settle = cx.timer.after(SETTLE_MS, (cx) => {
        this.settle = null;
        this.recount(cx);
      });
    } catch {
      this.recount(cx);
    }
  }

  // Whether the view is on screen: its repository's HEAD is read every few seconds only then
  // (and only while the pane is drawn: head-watch.js drawn), and a failed lookup of the
  // repository made again.
  show(shown, cx) {
    this.shown = Boolean(shown);
    this.listener?.show(this.shown, cx);
    if (this.shown) this.lookAgain(cx);
    else this.lookup?.cancel();
  }

  // The repository is let go of, with the listener and the text read from it.
  leaveRepo() {
    this.listener?.stop();
    this.listener = null;
    this.owed = false;
    this.repo = null;
    this.path = null;
    this.base = null;
    this.head = null;
  }

  // The file is let go of: the listener stops, and its texts go.
  drop() {
    this.reads++;
    this.leaveRepo();
    this.settle?.cancel();
    this.settle = null;
    // Let go of, not only cancelled: its callback holds this tracker, and Herdr's runtime never
    // collects a cycle (docs/herdr-mod-platform.md).
    this.lookup?.cancel();
    this.lookup = null;
    this.lost = false;
    this.file = null;
    this.on = null;
    this.ranges = null;
    this.marks = null;
  }
}
