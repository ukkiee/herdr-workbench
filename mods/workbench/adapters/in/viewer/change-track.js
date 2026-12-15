// The change marks of one file view of an editor pane (file-view.js): the file as HEAD has it
// (head-file.js), read once per file, and the marks beside the editor (change-marks.js) of the
// editor's text against it, or beside the code rows of a large preview tab of their text (the
// disk's: rows don't edit). The view counts again whenever its text is put in, once typing has
// stopped for SETTLE_MS, and when the editor gives up the keyboard: a letter still being
// composed (an input method) reaches the editor's value with no change event. The pane's HEAD
// watch (head-watch.js) tells when HEAD names another commit, and the file is read from HEAD
// again. Drawing reads `marks` and counts nothing.
import { fileRepo } from "../../out/file-git.js";
import { readHeadFile } from "../../../core/app/head-file.js";
import { lineChanges } from "../../../core/domain/line-changes.js";
import { changeMarks, rangesWithin } from "../logic/change-marks.js";
import { lineCount } from "../logic/find.js";
import { EDIT_CHARS } from "../logic/file-edit.js";

// ms typing must stop for before the marks are counted again.
export const SETTLE_MS = 300;

// new ChangeTrack(host, recount)
//   host: the editor pane's { gitOf(on), heads, later(fn) }: the git runner of machine `on`
//   (null: this computer), its HEAD watches (head-watch.js makeHeadWatches), and fn(cx) at the
//   pane's next step, for what the HEAD watch tells outside of one.
//   recount(cx): the view counts again with its editor's text (count) and draws.
// Fields the view reads: file (the file followed, null for none), marks (changeMarks' list,
// null for no marks: no base, an editor of another file, or a diff past its limit), ranges
// (lineChanges' ranges of that count, or null).
export class ChangeTrack {
  constructor(host, recount) {
    this.host = host;
    this.recount = recount;
    this.file = null;
    this.on = null;
    // { on, root } and the file's path from the root, once the repository is known.
    this.repo = null;
    this.path = null;
    // The file's text in HEAD; null when there is none to count against (state other than "text").
    this.base = null;
    this.listener = null;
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
    const turn = ++this.reads;
    cx.spawn(async (cx) => {
      const where = await fileRepo(this.host.gitOf(on), file);
      if (turn !== this.reads || !where.ok || !where.root) return;
      this.repo = { on, root: where.root };
      this.path = where.path;
      await this.readBase(turn, cx);
    });
  }

  // The file read from HEAD. Every state but "outside" is listened for, as a commit may bring
  // the file in: with the commit it was read at, or null for none (no commit yet, or a read
  // that failed, which the next read of HEAD that works then tries again).
  async readBase(turn, cx) {
    const read = await readHeadFile(this.host.gitOf(this.on), this.repo.root, this.path, { limit: EDIT_CHARS });
    if (turn !== this.reads) return;
    this.base = read.state === "text" ? read.text : null;
    if (!this.listener && read.state !== "outside") {
      this.listener = this.host.heads.listen(this.repo, {
        head: read.head ?? null,
        tell: () => this.headMoved(),
        shown: this.shown,
      });
    }
    this.recount(cx);
  }

  // HEAD names another commit. Told outside of a step, so the read goes in the pane's next one;
  // a step Herdr refuses leaves the marks against the commit read before, until the file is
  // opened again.
  headMoved() {
    try {
      this.host.later((cx) => {
        if (!this.repo) return;
        const turn = ++this.reads;
        cx.spawn((cx) => this.readBase(turn, cx));
      });
    } catch { /* refused: see above */ }
  }

  // The marks of `text`, the text shown now (null: no editor or rows show the followed file).
  // drawn: how many lines the view draws when it draws fewer than the text has (code-rows.js
  // stops at its limits), else null; the marks are of those lines, the ranges of the whole text.
  count(text, drawn = null) {
    this.settle?.cancel();
    this.settle = null;
    const r = this.base !== null && typeof text === "string" ? lineChanges(this.base, text) : null;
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

  // Whether the view is on screen: its repository's HEAD is read every few seconds only then.
  show(shown) {
    this.shown = Boolean(shown);
    this.listener?.show(this.shown);
  }

  // The file is let go of: the listener stops, and its texts go.
  drop() {
    this.reads++;
    this.listener?.stop();
    this.listener = null;
    this.settle?.cancel();
    this.settle = null;
    this.file = null;
    this.on = null;
    this.repo = null;
    this.path = null;
    this.base = null;
    this.ranges = null;
    this.marks = null;
  }
}
