// Revision file tab (view "compare-file"): one file in a tab, read only. As a commit has it
// (Open Repository Version: `rev`), the tab named with its short hash; or as it is on disk, in
// a tab Herdr saved before files were edited in editor panes, followed as the disk changes and
// with Open in Editor in its header (editor-start.js opensInEditor), which opens the file pinned
// in a new tab holding an editor pane. Edit Source opens a file on disk so only when no listed
// space is on its machine (view-compare-files.js editSource), without that button.
//
// props, saved with the tab (plain JSON): { root, on, path, rev, line, at }. root: the folder
// `path` is from, on its machine (null: this computer). line: the 1-based line the cursor
// starts on. at: when it was opened (Date.now()): only a copy opened just now takes the
// keyboard, not one Herdr makes again after a restart.
//
// The text shows in a read-only editor; one over EDIT_CHARS characters is drawn as rows
// (code-rows.js); a binary or unreadable file is a notice.

import { div } from "gpui-kit";
import { h_flex, v_flex, Editor, EditorState } from "gpui-base";
import { exec, run, theme, settings, readTextFile, spaces } from "herdr";
import { ROW, fileGlyph, darkLook, spacer, notice, skeleton, skeletonSize, button, openTab, watchSettled, grouped } from "../shared/ui.js";
import { CodeRows, SCROLL_KEYS, SYNTAX, SIZE } from "../shared/code-rows.js";
import { makeGit } from "../../out/git.js";
import { readRevisionFile } from "../../../core/app/git-compare.js";
import { editorTabOf, editorSpace } from "../../../core/app/open-file.js";
import { opensInEditor } from "../../../core/app/editor-start.js";
import { colorsFor } from "../logic/editor-language.js";
import { oneTimer, spawnOrUndo } from "../logic/later.js";
import { withSortedProps } from "../../../core/domain/props-order.js";
import { joinPath, touchesFile, readOf, readRefusal, readStep, headerMarks, keyboardOf, lineStart, reloadEdit, NOTES, EDIT_CHARS, SHOW_LINES, SHOW_CHARS } from "../logic/file-edit.js";

const SHORT = 7;
const short = (hash) => String(hash ?? "").slice(0, SHORT);
// How often the file on disk is read again without a watch saying so (another machine has
// no watch, and a watch can miss things).
const POLL = 10000;
// ms: a first read still unanswered then is made again once: a read started in a copy's
// first moments can be lost.
const FIRST_LOOK = 6000;
// ms: a copy opened longer ago than this was made again by Herdr (a restart), not just now.
const FRESH = 10000;
// ms after the editor is first drawn with its cursor at the end of the text: the cursor then
// goes up to the line asked for, and the editor, scrolling up only as far as it must, shows
// that line at its top. A frame has been drawn by then.
const AIM = 50;

// ---- opening

const nameOf = (path) => String(path ?? "").split("/").pop();
const propsOf = ({ root, on = null, path, rev = null, line = 1 }) => ({ root, on, path, rev, line, at: Date.now() });

// openFileView(t, { root, on, path, rev, line }): a Revision file tab in the shown space. rev: a
// commit (Open Repository Version, the tab named with its short hash), or null: the file on
// disk, which only Edit Source still opens so, for a file of a machine no listed space is on.
// t: the opener's t (its language names a commit's tab).
export function openFileView(t, file) {
  const name = nameOf(file.path);
  openTab("compare-file", propsOf({ ...file, rev: file.rev ?? null }), file.rev ? t("compare.revisionFileTab", { name, rev: short(file.rev) }) : name);
}

// openEditorTab({ file, space }): `file` (an absolute path) pinned in a new tab whose only pane
// is an editor pane (open-file.js editorTabOf), in the shown space. Not recorded as a git
// screen's tab: an editor pane is a viewer (pane-family.js). Throws when Herdr refuses tab.new.
//   space: the space value (machine.js) of the file's machine, or null: this Mac
export function openEditorTab(target) {
  run("tab.new", withSortedProps(editorTabOf(target)));
}

// ---- the tab

export default class FileTab {
  init(p, cx) {
    this.root = p.root ?? null; this.on = p.on ?? null; this.path = p.path ?? ""; this.rev = p.rev ?? null;
    this.line = Number.isInteger(p.line) && p.line > 1 ? p.line : 1;
    this.file = this.root && this.path ? joinPath(this.root, this.path) : null;
    this.fresh = typeof p.at === "number" && Date.now() - p.at < FRESH;
    // What is shown, one of: the editor (EditorState, read only), the rows
    // (CodeRows: a text over EDIT_CHARS characters), a note (a message key), or, before the
    // first answer, none of them.
    this.editor = null; this.rows = null; this.note = null;
    this.shown = null; // the text the editor or the rows were made from
    this.placed = false; // the cursor was put on `line`
    // Which file it shows: "rev" (a commit's) or "disk", null while it shows none.
    this.lock = null;
    // Whether its header has Open in Editor: a file on disk (editor-start.js opensInEditor).
    this.toEditor = opensInEditor(p);
    // read: an answer was taken (until then any answer shows, a missing file too). unread: why
    // the disk can't be read now, while there are edits to keep (file-edit.js readStep).
    this.read = false; this.unread = null;
    // made: a body (editor, rows) was made before: only the first one may take the keyboard
    // for being fresh (file-edit.js keyboardOf). typing: the editor has the keyboard.
    this.made = false; this.typing = false;
    // The line the cursor goes to once the editor has been drawn (AIM), or null.
    this.aim = null; this.aiming = oneTimer();
    this.handle = cx.focus_handle();
    // drawn: render ran since the last wake. stale: a wake came while it hadn't.
    this.drawn = false; this.stale = false;
    this.waking = oneTimer();
    this.watcher = null;
    cx.timer.after(0, (cx) => { if (this.closed) return; this.load(cx); cx.notify(); });
    cx.timer.after(FIRST_LOOK, (cx) => { if (!this.answered && !this.closed) { this.loading = false; this.load(cx); } });
    // A commit's file doesn't change: only the file on disk is followed.
    if (!this.rev) {
      cx.timer.every(POLL, (cx) => this.wake(cx));
      this.watch(cx);
    }
  }

  // A closed copy neither reads nor keeps what lands after: letGo emptied it (main.js close).
  load(cx) {
    if (this.closed) return;
    if (this.loading) { this.again = true; return; }
    if (!this.file) { this.answered = true; this.note = NOTES.unreadable; return; }
    this.loading = true; this.again = false;
    spawnOrUndo(cx, () => { this.loading = false; }, async (cx) => {
      try {
        if (this.rev) {
          const r = await readRevisionFile(makeGit(exec, this.on, { wait: this.wait }), this.root, { rev: this.rev, path: this.path });
          if (this.closed) return;
          this.answered = true;
          this.take(r.ok ? { text: r.binary ? "\0" : r.text } : { refused: "unreadable" });
        } else {
          const text = await readTextFile(this.file, { on: this.on });
          if (this.closed) return;
          this.answered = true;
          this.take({ text });
        }
      } catch (error) {
        if (this.closed) return;
        this.answered = true;
        this.take({ refused: readRefusal(error) });
      } finally {
        this.loading = false;
        if (this.again && !this.closed) this.load(cx);
        if (!this.closed) cx.notify();
      }
    });
  }

  // A read's answer: { text } (readTextFile's: null when no file is there) or { refused }
  // (file-edit.js readRefusal), as readStep decides: there are never edits to keep.
  take(answer) {
    const first = !this.read;
    this.read = true;
    const step = readStep({ read: !first, shown: this.shown, note: this.note, unread: this.unread, dirty: false }, answer);
    if (step === "same") return;
    if (step.unread) { this.unread = step.unread; return; }
    this.unread = null;
    if (step.note) { this.showNote(step.note); return; }
    const read = readOf(answer.text);
    if (!this.refresh(answer.text, read)) this.show(answer.text, read);
  }

  // A read-only text that changed on disk goes into the editor or the rows already showing
  // it, not new ones: a released editor's memory may not come back to the mods' heap.
  // False when it needs show (another kind of text, a size that needs the other body, or long
  // words that need an editor without colors, or no longer do).
  refresh(text, read) {
    if (read.kind !== "text" || this.note) return false;
    if (this.editor && text.length <= EDIT_CHARS && colorsFor(this.path, text, EDIT_CHARS) === this.language) this.setText(text);
    else if (this.rows && text.length > EDIT_CHARS) this.rows.show(text, this.path);
    else return false;
    this.shown = text;
    return true;
  }

  // A notice in place of the text (a NOTES key): what was shown goes.
  showNote(note) {
    this.drop();
    this.shown = null; this.lock = null;
    this.note = note;
  }

  // Whether the body shown now has the keyboard: the editor (its focus and blur), or the rows
  // (the tab's own handle).
  hasKeyboard() {
    if (this.editor) return this.typing;
    return Boolean(this.rows) && this.handle.is_focused();
  }

  // Whether the body about to be made takes the keyboard (file-edit.js keyboardOf).
  takesKeyboard(had) {
    const takes = keyboardOf({ first: !this.made, fresh: this.fresh, had });
    this.made = true;
    return takes;
  }

  // Shows a text afresh: in a read-only editor, as rows, or as a note.
  show(text, read) {
    const at = this.cursor(), had = this.hasKeyboard();
    this.drop();
    this.shown = text;
    if (read.kind !== "text") { this.note = NOTES[read.kind]; this.lock = null; return; }
    this.note = null;
    this.lock = this.rev ? "rev" : "disk";
    if (text.length > EDIT_CHARS) {
      this.rows = new CodeRows("file-tab-rows", this);
      this.rows.show(text, this.path);
      if (!this.placed) { this.rows.scrollToLine(this.line); this.placed = true; }
      if (this.takesKeyboard(had)) this.handle.focus();
      return;
    }
    const t = theme(), tabs = /^\t/m.test(text);
    this.language = colorsFor(this.path, text, EDIT_CHARS);
    this.editor = EditorState.new({
      language: this.language, readonly: true, value: text,
      font_family: settings().font_family, font_size: SIZE,
      tab_size: tabs ? 4 : 2, hard_tabs: tabs,
      syntax: Object.fromEntries(Object.entries(SYNTAX).filter(([kind]) => kind !== "plain").map(([kind, color]) => [kind, t[color]])),
    });
    this.editor.on("focus", () => { this.typing = true; });
    this.editor.on("blur", () => { this.typing = false; });
    // The cursor on the line asked for, the first time; afterwards where it was. An editor
    // scrolls only as far as shows its cursor, so the first time the cursor starts at the end
    // and goes up to the line once drawn (AIM): the line is then at the top.
    if (this.placed) this.put(Math.min(at, text.length));
    else {
      const start = lineStart(text, this.line);
      this.put(start > 0 ? text.length : 0);
      this.aim = start > 0 ? start : null;
    }
    this.placed = true;
    if (this.takesKeyboard(had)) this.editor.focus();
  }

  cursor() {
    try { return this.editor ? this.editor.selected_range().start : 0; } catch { return 0; }
  }

  // set_selected_range throws for a place outside the text: the callers keep it inside.
  put(at) {
    try { this.editor.set_selected_range({ start: at, end: at }); } catch { /* the cursor stays where the editor put it */ }
  }

  // The file's new text in the editor, the cursor and the view where they were. Not
  // set_value, which puts the cursor at the start and the view at the top: the stretch that
  // changed is selected and replaced (file-edit.js reloadEdit), then the cursor goes where the
  // change carried it. The view stays while the cursor is in it (a cursor out of view is
  // scrolled to). The replace is one undo step. set_value when the editor's text came out
  // otherwise (a selection the editor widened to a whole character).
  setText(text) {
    const edit = reloadEdit(this.editor.value(), text, this.cursor());
    if (!edit) return;
    try {
      this.editor.set_selected_range({ start: edit.start, end: edit.end });
      this.editor.replace(edit.text);
    } catch { /* set_value below */ }
    if (this.editor.value() !== text) this.editor.set_value(text);
    this.put(edit.cursor);
  }

  drop() {
    this.editor?.release();
    this.editor = null; this.rows = null; this.typing = false; this.aim = null;
  }

  // Only this computer's folders can be watched; the root's watch is shared with the Files
  // panel's (Herdr gives a folder one watch for every caller).
  watch(cx) {
    if (this.on || this.rev || !this.root || !this.path || this.watcher || this.closed) return;
    const mine = this.watcher = { handle: null };
    mine.handle = watchSettled(this.root, {
      live: () => !this.closed, settle: 0,
      wakes: (changed) => touchesFile(changed, this.root, this.path), wake: (cx) => this.wake(cx),
      // The folder can't be watched: the timer still reads, and the next read tries again.
      failed: () => { if (this.watcher === mine) this.watcher = null; },
    }, cx);
  }

  unwatch() {
    const mine = this.watcher;
    this.watcher = null;
    mine?.handle?.stop();
  }

  // Reads again, but only a copy drawn since its last wake (as view-diff.js wake).
  wake(cx) {
    if (!this.drawn) { this.stale = true; this.unwatch(); return; }
    this.drawn = false; this.stale = false;
    this.load(cx);
    this.watch(cx);
  }

  // What a closed copy holds goes now: letGo (main.js close) empties one level of the screen
  // only.
  close() {
    this.closed = true; this.unwatch(); this.drop();
    this.shown = null;
  }

  // The words after the file's name (file-edit.js headerMarks): the commit, or that the file
  // on disk is read only here.
  marks(t) {
    const words = {
      rev: () => [t.muted, short(this.rev)],
      lock: () => [t.muted, this.t("editor.fileTab.readOnly")],
    };
    return headerMarks({ rev: Boolean(this.rev), lock: Boolean(this.lock) }).map((mark) => {
      const [color, text] = words[mark]();
      return div().min_w(0).flex_shrink_1().truncate().text_size(12).text_color(color).child(text);
    });
  }

  // Where Open in Editor opens the file: the space of its machine (open-file.js editorSpace),
  // looked up as the header is drawn and again at the press. Null while no listed space is on
  // that machine, and the header has no Open in Editor then: an editor pane without one would
  // read this Mac's file of that path.
  editorPlace() {
    if (!this.toEditor || !this.file) return null;
    return editorSpace({ on: this.on, spaces: spaces() });
  }

  // Open in Editor: the file pinned in a new tab holding an editor pane. This tab stays.
  openInEditor() {
    const place = this.editorPlace();
    if (!place) return;
    try { openEditorTab({ file: this.file, space: place.space }); } catch { /* Herdr refused tab.new: this tab stays as it is */ }
  }

  // Herdr hands this tab the keyboard (mod.json "focusable": pane.go onto it, or a popup over
  // it closed): the editor when the text is in one, else the tab, as show() gives it.
  command(name) {
    if (name === "focus") (this.editor ?? this.handle).focus();
  }

  render(cx) {
    this.drawn = true;
    // Nothing may start inside render: the read a hidden copy skipped starts in a timer.
    if (this.stale) this.waking.after(cx, 0, (cx) => this.wake(cx));
    if (this.aim !== null && this.editor) this.aiming.after(cx, AIM, () => { if (this.aim !== null && this.editor) this.put(this.aim); this.aim = null; });
    const t = theme();
    const parts = this.path.split("/"), name = parts.pop(), folder = parts.join("/");
    const body = this.editor ? Editor.new(this.editor).flex_1().min_h(0)
      : this.rows ? div().flex_1().min_h(0).min_w(0).overflow_hidden().child(this.rows.render(t, cx))
      : this.note ? notice(this.t(this.note), t)
      : div().flex_1().min_h(0).w_full().child(skeleton(t, undefined, this.waitSize ??= skeletonSize("file-tab-wait")));
    const cut = this.rows?.cut === "lines" ? this.t("files.read.cutLines", { n: grouped(SHOW_LINES) })
      : this.rows?.cut === "chars" ? this.t("files.read.cutChars", { n: grouped(SHOW_CHARS) }) : null;
    const marks = this.marks(t), toEditor = Boolean(this.editorPlace());
    return v_flex().id("file-tab").size_full().min_w(0).min_h(0).bg(t.background).text_color(t.foreground).text_size(13)
      .track_focus(this.handle)
      .when(Boolean(this.rows), (el) => el.on_mouse_down("left", () => this.handle.focus()))
      // Keys reach here while the tab or the editor in it has the keyboard.
      .on_key_down((e, cx) => {
        const scroll = this.rows && SCROLL_KEYS[e.keystroke];
        if (!scroll) return;
        cx.stop_propagation();
        if (this.rows.act(scroll)) cx.notify();
      })
      .child(h_flex().h(ROW + 10).flex_none().w_full().min_w(0).px(10).gap(8).items_center().border_b(1).border_color(t.border)
        .child(fileGlyph(this.path, { dark: darkLook(t.background) }))
        .child(div().flex_shrink_1().min_w(0).max_w(360).truncate().font_semibold().child(name))
        .when(Boolean(folder), (el) => el.child(div().flex_shrink_1().min_w(0).truncate().text_color(t.dim).child(folder)))
        .children(marks)
        .child(spacer())
        .when(toEditor, (el) => el.child(button("file-tab-editor", this.t("editor.fileTab.open"), t, {
          kind: "primary", onClick: (_e, cx) => { this.openInEditor(); cx.notify(); },
        }))))
      .when(Boolean(cut), (el) => el.child(div().flex_none().w_full().px(10).py(5).border_b(1).border_color(t.border).bg(t.raised).text_size(12).text_color(t.ansi3).child(cut ?? "")))
      .child(body);
  }
}
