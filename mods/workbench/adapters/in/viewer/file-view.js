// File view: one file of an editor pane's tab (editor-pane.js) or of a viewer popup
// (file-popup.js), with its header, find bar and body. It reads the file on the machine of its
// space (machine.js) through file-access.js, shows it in its view (code, a markdown rendering
// or source, an image, an svg, a notice), keeps its unsaved edits and saves them, finds in it,
// and watches it for changes. Two parts that keep their own state and call Herdr themselves
// sit beside it: shell-pane.js (a shell code block's `>_`) and markdown-image-loader.js (the
// document's image copies). Drawing is in header.js, code-card.js and the views' modules
// (markdown-view.js, code-view.js, image-view.js, notice-view.js, code-rows.js), which get
// what to show and callbacks from here.
//
// What is not one file's is its host's, the copy it is drawn in, which the view calls as
// this.host:
//   features, space, ownTab, shellPane      what the copy can do, its space value, whether it
//                                            is alone in a tab of its own, its shell pane
//                                            (shell-pane.js)
//   words()                                 the copy's translator
//   previewing(view)                        true in the preview tab, false in a pinned one,
//                                            null in a popup (views.js bodyOf)
//   makeEditor(view, options)               an EditorState for EditorState.new's options,
//                                            whose typing reaches view.edited (editors.js)
//   cardEditors                             the code cards' editors (card-pool.js CardEditors)
//   freeEditor(view, editor)                the editor back: released, or kept for the next
//                                            preview
//   editorKey, liveEditors()                the key the pane keeps drafts under (editor-start.js,
//                                            null: none) and the keys of the open panes
//   draftRead(view, cx)                     the tab's first look for its draft has ended
//                                            (read, or failed): the pane's question may go on
//   findMemory                              what the find bar remembers (newFindMemory), for
//                                            all the host's views; without it, each its own.
//                                            A bar starts from it and writes to it, and an
//                                            open bar never reads it again
// The editor calls come only from a host whose features have `editor` (viewer-popup.js
// featuresOf). A popup's has not: its code and sources are code rows and its code cards lines,
// and this module imports no EditorState, so the popup's modules make none.
//   typed(view, cx), pin(view, cx)          the first typing; the rows' "edit"
//   navigate(file, cx)                      a markdown link to a file this view can show
//   canGoBack(), goBack(cx), conversation(), keepBeside(view), openTab(view, cx),
//   closePopup(), escape(cx)                the header's history and actions, and Esc
//   diffShown(), showDiff(press)            a popup's Diff button, when the host has one
//   active()                                an editor pane's view shown, its active tab's; a
//                                            popup has none, as it shows only this view
//   gitOf(on), heads                        an editor pane's git runners and HEAD watches, for
//                                            the change marks (change-track.js); a popup has
//                                            none and draws no change marks
//
// The decisions live in modules without Herdr imports, each with its own tests: document.js,
// views.js, image-copies.js, svg-preview.js, links.js, edit-state.js, checkbox.js,
// markdown-blocks.js, code-blocks.js, markdown-images.js, terminal-insert.js, machine.js,
// remote-results.js and file-probe.js.
import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, ScrollHandle } from "gpui-base";
import { readTextFile, writeTextFile, home, appHome, theme, settings, exec, watchFolder, run, spaces, notify, shared, setShared, machines, window as hostWindow } from "herdr";
// Herdr's built-in module: an image's size is read from its bytes, which readTextFile cannot give.
import * as fs from "fs/promises";
import { contentOf, failedContentOf } from "../../../core/domain/document.js";
import { failureOf, unavailable } from "../../../core/ports/remote-results.js";
import { readProbe, PROBE } from "../../../core/app/file-probe.js";
import { viewOf, textViewOf, editedViewOf, blockerOf, showsLoading, refreshOf, waitsForRead, settledProbe, sameProbe, editable, editorOf, imageState, editedContentOf, blankSvg, sourceOnlySvg, rendersEmpty, bodyOf, colorBytesOf } from "../../../core/domain/views.js";
import { noEdits, typed, unsaved, shownText, saveOf, saved, overtaken, diskRead, statusOf, discarded, overwritten, startSave, takeEdit, putEdit, checkboxToggled, writeFailed } from "../../../core/domain/edit-state.js";
import { toggleCheckbox } from "../../../core/domain/checkbox.js";
import { kindOf, copyName, sizeOf, staleCopies, olderCopies, FOLDER, LIST } from "../../../core/app/image-copies.js";
import { PREVIEW_FOLDER, previewName, pictureOf } from "../../../core/app/svg-preview.js";
import { watchedFolder, linkAction, touches, unshownNotice } from "../../../core/domain/links.js";
import { renderHeader } from "./header.js";
import { renderMarkdown, renderChunk } from "./markdown-view.js";
import { MarkdownDocument } from "./markdown-document.js";
import { parseMemo, parsedOf } from "../logic/markdown-chunks.js";
import { CodeCards } from "./code-card.js";
import { renderCode } from "./code-view.js";
import { renderFindBar, newReplaceInput, FIND_OPTIONS } from "./find-bar.js";
import { markShares, matchIndex, matchAt, findLabel, seedOf, lineCount, MATCH_LIMIT, MARK_SLICES } from "../logic/find.js";
import { findTurns } from "../logic/find-turns.js";
import { queryOf, replacementOf, replacedText } from "../../../core/domain/find-query.js";
import { renderedTextOf, renderedMatches, highlightsOf, changedTops, blockAt, textStartOf, anchorOf } from "../logic/rendered-find.js";
import { lineStart, reloadEdit } from "../logic/file-edit.js";
import { pressRange } from "../logic/editor-clipboard.js";
import { EDITOR_CONTEXT, EDITOR_ACTIONS, editorKeys, keyStep, findKeyLabels } from "../logic/editor-keys.js";
import { CodeRows, SCROLL_KEYS } from "../shared/code-rows.js";
import { renderImage } from "./image-view.js";
import { renderNotice } from "../shared/notice-view.js";
import { MarkdownImages } from "../../out/markdown-image-loader.js";
import { LANGS, translator, askAgainAfter } from "../../../core/i18n/i18n.js";
import { readSystemLang } from "../../out/system-lang.js";
import { MOD, sharedKey } from "../../../core/ports/mod-name.js";
import { machineOf } from "../../../core/app/machine.js";
import { systemOpen, linkOpening, runOpening, openFailedNotice } from "../../../core/app/system-open.js";
import { accessOf } from "../../out/file-access.js";
import { readListed } from "../../out/listed-extensions.js";
import { DraftLine, readDraft, hideOffered, orphanDrafts, readOffered, dropOffered } from "../../out/draft-store.js";
import { probeFor, lastWrite, lookTold, Landed } from "../logic/draft-tab.js";
import { watchSettled } from "../../out/folder-watch.js";
import { letGoView, askLink, stillAsked } from "../logic/view-life.js";
import { diskMarkOf, nextWriteAt, revivedEdit, draftTime, draftStep, orphanCheck, draftStatus } from "../../../core/app/drafts.js";
import { afterHandoff } from "../../../core/domain/edit-handoff.js";
import { lineOf } from "../../../core/app/editor-start.js";
import { nextChange, prevChange, rollbackEdit } from "../../../core/domain/line-changes.js";
import { ChangeTrack } from "./change-track.js";

// Where the copies keep the system's language in Herdr's shared state ("ko" | "en"), for every
// screen of the mod and the link handler's notifications.
const LANG = sharedKey("lang");

// The folder watch can miss a change, so the shown file is also read again this often.
const RECHECK_MS = 15000;
// Another machine's file has no folder watch: its checksum is asked for this often, and a
// check that takes longer than the timeout counts as the machine out of reach.
const REMOTE_CHECK_MS = 3000;
const REMOTE_CHECK_TIMEOUT_MS = 10000;
// What a read was on (readOn) when the viewer's space was not listed: no access.
const UNLISTED = "unlisted";
// ms after the cursor is first put on the line asked for: it is put there again, by the
// layout of the editor's first frame.
const AIM_AGAIN_MS = 50;

// The files the hosts read and create in the data folder: open requests (request.js) and
// handoff files (viewer-tab.js).
export const viewerFiles = {
  read: (path) => readTextFile(path),
  create: (path, text) => writeTextFile(path, text, null),
};

// What draft-store.js works with: the drafts are files in this computer's app home.
export const draftHost = { exec, readTextFile, writeTextFile, appHome };

// Carries out a way system-open.js gave, a command on this computer or the window's opener,
// and says so when it fails (system-open.js runOpening): `kind`, "app", "reveal" or
// "address", picks the title. Called in the click, as cx.open_url wants: runOpening calls it
// before it waits on anything. tr: the viewer's translator.
function openWith(way, kind, tr, cx) {
  return runOpening(way, { exec, openUrl: (url) => cx.open_url(url) }).then((result) => {
    if (!result.ok) notify(openFailedNotice(kind, result, tr));
    return result;
  });
}

// The keymap is the app's: the editor's keys (editor-keys.js) are bound once per load of this
// module, with the save key of the window's platform then.
let editorKeysBound = false;

function bindEditorKeys(cx) {
  if (editorKeysBound) return;
  cx.bind_keys(editorKeys(hostWindow()?.platform ?? null));
  editorKeysBound = true;
}

// What a host keeps for the find bar of all its views while it lives, so a bar opened again,
// in this file or another, starts where the last one changed it: the query, the replacement,
// the options (find-bar.js FIND_OPTIONS), each off at first, and the patterns searches were
// cut on (find-turns.js slow), which no bar of the host runs again. An open bar keeps its own
// copy of the rest (openFind): what another tab's bar changes meanwhile reaches only the bars
// opened after.
export function newFindMemory() {
  return { text: "", replacement: "", options: Object.fromEntries(FIND_OPTIONS.map((name) => [name, false])), slow: [] };
}

// The steps a search under way keeps when an edit makes the bar count again (recount).
const KEPT_STEPS = ["type", "next", "previous"];

// When the find bar places its current match again, after the next frames, by an up-to-date
// layout: the editor's selection (reveal) and the rendering's box (showInRendering).
const REVEAL_AGAIN_MS = [50, 200];

// A theme color as the paint behind a find match: its #rrggbb with `alpha` (two hex digits).
const tint = (color, alpha) => `${/^#[0-9a-fA-F]{6}/.test(color ?? "") ? color.slice(0, 7) : "#808080"}${alpha}`;

// Where an editor's cursor is (UTF-16 offset), 0 when it can't say.
function cursorOf(editor) {
  try {
    return editor.selected_range().start;
  } catch {
    return 0;
  }
}

// The 1-based line and column of an editor's cursor, counted in its text (unsaved edits
// included), as aimNow takes them.
function placeOf(editor) {
  const text = editor.value();
  const at = Math.min(cursorOf(editor), text.length);
  const line = lineOf(text, at);
  return { line, column: at - lineStart(text, line) + 1 };
}

// set_selected_range throws for a place outside the text: the callers keep it inside.
function placeCursor(editor, at) {
  try {
    editor.set_selected_range({ start: at, end: at });
  } catch {}
}

// The body content of an editor state has now: "rows", "plain-editor" or "editor".
function bodyIn(content) {
  if (content.rows) return "rows";
  if (content.plain) return "plain-editor";
  return editorOf(content.state) ? "editor" : null;
}

// The size of content of an editor state in bytes, by its text when its disk size was not taken.
const bytesOf = (content) => (Number.isInteger(content.bytes) ? content.bytes : byteLength(content.text ?? ""));

// A text's length in UTF-8 bytes, for content whose disk size was not taken (edits over a notice).
function byteLength(text) {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

// The system's language, read once when a copy starts and remembered in Herdr's shared state
// for every copy, viewer tabs and later viewers too. Writing it there redraws every copy, so a
// viewer showing another language switches at once. A read that fails leaves the language as
// it was (English when nothing was ever read) and asks again (askAgainAfter). `holder`, the
// copy, hears langKnown(cx) once it is known.
export function askLang(holder, cx, attempt) {
  cx.spawn(async (cx) => {
    const lang = await readSystemLang();
    if (!lang) {
      cx.timer.after(askAgainAfter(attempt), (cx) => askLang(holder, cx, attempt + 1));
      return;
    }
    if (shared(LANG) !== lang) setShared(LANG, lang);
    holder.langKnown?.(cx);
  });
}

// A copy's translator (i18n.js): the remembered language, English until one is known. Asked
// for at the moment the words are needed, so a notification written after a wait speaks the
// language of that moment. Kept in holder.tr.
export function wordsFor(holder) {
  const remembered = shared(LANG);
  const lang = LANGS.includes(remembered) ? remembered : "en";
  if (holder.tr?.lang !== lang) holder.tr = translator(lang);
  return holder.tr;
}

export class FileView {
  // tab: { id, file }, the editor pane's tab id (null in a popup and for no file) and the file.
  constructor(host, tab, cx) {
    this.host = host;
    this.tab = tab.id;
    this.features = host.features;
    this.space = host.space;
    // Set once the tab is closed: its timers and reads still under way do nothing then.
    this.gone = false;
    this.file = null;
    this.content = { state: "none" };
    // Counts content replacements: the markdown element needs a new id to draw new text.
    this.generation = 0;
    // Counts reads, so one that finishes late cannot replace a newer one.
    this.reads = 0;
    // The file the last load was for: only a newly opened file shows "loading".
    this.loadedFile = null;
    // The file being read, and whether it has to be read once more when that read ends.
    this.reading = null;
    this.again = false;
    // The size and time of the shown text file at its last read (views.js, settledProbe).
    this.probed = null;
    // extensions.json, once it has been read.
    this.groups = null;
    // Whether this view has already deleted the old image copies.
    this.swept = false;
    // Whether the markdown or svg view shows the source.
    this.raw = false;
    // The code rows of a large preview (views.js bodyOf), made once one is shown.
    this.rows = null;
    // Whether a large pinned file's colors were asked for.
    this.colored = false;
    // The line and column to put the cursor on once the editor is up (aimAt).
    this.aim = null;
    // Whether putText is putting a disk text in: not typing.
    this.putting = false;
    // The body editor's selection as the last right press found it before the editor took the
    // press (bodyMenu): { position, editor, range }, or null.
    this.beforePress = null;
    // The find bar, while it is open (openFind): its inputs, its search (find-turns.js) and
    // what it found, and for the rendering also { doc, highlights, anchor } (find.js,
    // rendered-find.js). `target` is "editor" (the code view's or a source's), "rows" (code
    // rows, code-rows.js) or "rendering" (the markdown rendering).
    this.find = null;
    // Whether the find bar's replace is putting its text in (put): the editor's change then is
    // not counted at once.
    this.replacing = false;
    // The markdown rendering's scroll, and its layout as its parts report it, in window
    // pixels: the title's and the footnotes' heights, each document block's, and each item's
    // of a list that is one. The find bar scrolls by them (layoutOf).
    this.scroll = ScrollHandle.new();
    this.layout = { title: 0, footnotes: 0, heights: [], items: [] };
    // The last preview of an edited svg (svg-preview.js), and the text being written as one.
    this.preview = null;
    this.previewing = null;
    // The slow recheck (watch): its timer, cancelled when the tab closes.
    this.recheck = null;
    // The folder being watched, and its watch (folder-watch.js watchSettled), stopped when the
    // shown file's folder changes and when the view goes.
    this.watched = null;
    this.folderWatch = null;
    // Counts the links followed, so a late answer of an earlier one does nothing (followLink).
    this.linkTurn = 0;
    // The remote check (checkRemote): whether its timer runs, whether a check is under way,
    // and the last mark it took, as { file, access, mark }.
    this.checking = false;
    this.marking = false;
    this.marked = null;
    // What the last read was on: its file access, or UNLISTED (checkPlace).
    this.readOn = null;
    // The file access of the machine whose text is shown, or is what the unsaved edits shown are
    // of; null before the file's first read (onTrack). And what the last read found at the path:
    // "file", "link" (to a file) or "gone", null before the first.
    this.textOn = null;
    this.foundOnDisk = null;
    // Another machine's home folder once it answered, as { access, folder } (headerHome), and
    // the access being asked.
    this.homeFor = null;
    this.learning = null;
    // The body's width, from its size report. Null until the first one.
    this.room = null;
    // Unsaved edits by file (edit-state.js). They live as long as this copy does.
    this.edits = noEdits();
    // Whether a save is under way: a second cmd+S waits for it instead of writing twice.
    this.saving = false;
    // Saves asked for during a save, as file -> whether it is the conflict's overwrite, taken
    // when it ends (takeSaves).
    this.saves = new Map();
    // Checkbox clicks that came during a save, as { file, line }, taken when it ends.
    this.clicks = [];
    // Who waits for the saves under way to end (saveThen): done(clean, cx) each.
    this.saveWaits = [];
    // The tab's draft (drafts.js): the unsaved text kept on disk under the pane's key while it
    // is typed. None in a pane without a key or in a popup, which does not edit.
    //   draftKey: the pane's key; drafts: the tab's DraftLine, made at the first need
    //   typing: { first, last }, the times of the inputs not written yet; draftTimer: the Task
    //     of the next write (nextWriteAt)
    //   written: { text, disk } of the entry last handed to the draft, null when the draft is
    //     known to be gone; landed: what is known to be the draft on disk (draft-tab.js Landed,
    //     for lastWrite)
    //   diskMark: { disk, mark }, the mark (diskMarkOf) of the disk text the edits stand on,
    //     hashed once per such text, as it can be 400,000 characters
    //   draftState: the tab's look for its draft (draft-tab.js DRAFT_STATES): "looking" until
    //     the first read of the file, "unread" when the look failed and every read looks again,
    //     "read" once it has, or in a view that keeps no draft
    //   orphans: other panes' drafts of the file to offer back (drafts.js pickOrphans), the
    //     first one shown in the band
    //   draftNotice: what the header's status says about the draft (drafts.js draftStatus), or null
    this.draftKey = this.features.edit ? host.editorKey ?? null : null;
    this.drafts = null;
    this.typing = null;
    this.draftTimer = null;
    this.written = null;
    this.landed = new Landed();
    this.diskMark = null;
    this.draftState = this.draftKey !== null ? "looking" : "read";
    this.orphans = [];
    this.draftNotice = null;
    // Whether a draft of the tab may be on disk: written, or brought back, and not dropped since.
    this.onDisk = false;
    // The parse of the last texts shown, shared by the drawing, the code cards and the image
    // copies, so each text is parsed once and never while drawing (markdown-chunks.js).
    this.parses = parseMemo();
    const parse = (text) => parsedOf(this.parses, text);
    // The markdown view's code block cards (code-card.js): editors from the host, or lines.
    this.codeCards = new CodeCards(parse, this.features.editor ? host.cardEditors : null);
    // The markdown rendering's chunk views (markdown-document.js).
    this.document = new MarkdownDocument({ parse, draw: (part) => this.drawChunk(part), ring: () => run(`${MOD}.click`) });
    // The change marks beside the editor (change-track.js), in a host that watches HEAD.
    this.changes = this.features.editor && host.heads ? new ChangeTrack(host, (cx) => this.countChanges(cx)) : null;
    // Whether the view's tab is the one shown (showChanges).
    this.tabShown = false;
    // The view's own keyboard target: the editor's key actions (save, find) reach the root
    // that tracks it, whether it or the editor inside it holds the keyboard.
    this.focus = cx.focus_handle();
    bindEditorKeys(cx);
    // Copies of the images inside the shown markdown document (markdown-image-loader.js).
    this.images = new MarkdownImages({
      sweep: () => this.sweep(), dropOlder: (path) => this.dropOlder(path), access: () => this.access(), parse,
      changed: (image, cx) => this.document.imageChanged(image, cx),
    });
    this.show(tab.file, cx);
    this.watch(cx);
  }

  // The copy's translator.
  words() {
    return this.host.words();
  }

  // Changing the shown file (a popup's link and back; a tab keeps its file). Another file
  // starts in the rendered view.
  show(file, cx) {
    if (file !== this.file) this.raw = false;
    this.file = file ?? null;
    this.load(cx);
  }

  // A closed tab: its editor and its code cards' editors go back to the host (`park`: it was the
  // preview tab's, whose editors the next preview may take), the rendering's views are released,
  // and what it held is let go (view-life.js letGoView). Its recheck timer is cancelled and its
  // folder watch and rows' paint stopped; the other timers and reads under way see `gone` and
  // stop.
  dispose(cx, park) {
    this.gone = true;
    this.recheck?.cancel();
    this.recheck = null;
    this.draftTimer?.cancel();
    this.draftTimer = null;
    this.typing = null;
    this.orphans = [];
    this.closeFind(null, false);
    this.changes?.drop();
    const editor = this.content?.editor;
    if (editor) this.host.freeEditor(this, editor, park);
    this.codeCards.release(park);
    this.document.sync(null, cx);
    this.content = { state: "none" };
    this.edits = noEdits();
    this.saveWaits = [];
    this.preview = null;
    letGoView(this);
  }

  // Unsaved edits of `file` handed over from the viewer that opened this tab (viewer-tab.js).
  // The file's read may already be on screen, so the editor is brought up to the edits, and the
  // file is read again to compare the disk with the text the edits started from.
  receiveEdit(file, edit, cx) {
    this.edits = putEdit(this.edits, file, edit);
    this.editsShown(file, cx);
    this.probed = null;
    this.load(cx);
    this.draftFollows(cx);
  }

  // Edits of `file` put in otherwise than by typing (a handoff, a draft offered back): the
  // editor, the rendering and an svg's preview show them.
  editsShown(file, cx) {
    const content = this.content;
    if (content.file === file && content.editor) {
      const shown = shownText(this.edits, content.file, content.text);
      if (content.editor.value() !== shown) content.editor.set_value(shown);
    }
    this.ensurePreview(cx);
    this.generation++;
    if (content.file === file) this.renderingFollows(cx);
    this.redraw(cx);
  }

  // The unsaved edit of `file`, for a new tab to take (null without one).
  editOf(file) {
    return takeEdit(this.edits, file).edit;
  }

  // The edit `handed` of `file` went to a viewer tab: this view shows the disk text again,
  // unless it was typed in since, when its edits stay here (edit-handoff.js).
  handedOff(file, handed, cx) {
    const before = this.edits;
    this.edits = afterHandoff(before, file, handed);
    if (this.edits === before) return;
    const content = this.content;
    if (content.file === file && content.editor && content.editor.value() !== content.text) {
      content.editor.set_value(content.text);
    }
    if (content.state === "markdown") this.generation++;
    if (content.file === file) this.renderingFollows(cx);
    this.probed = null;
    this.load(cx);
    this.draftFollows(cx);
  }

  // An open find bar and the change marks count again in the text now in the editor: set_value
  // is not seen to report a "change" (edited), so whatever puts text in with it, or swaps the
  // editor, calls this, through renderingFollows or itself.
  findFollows(cx) {
    if (this.find?.input.value()) this.recount(cx);
    this.countChanges(cx);
  }

  // The change marks follow the text shown now (change-track.js), the editor's or the code
  // rows': the file it shows is followed once an editor or rows show, on the machine the space
  // shows, and counted at once. A rendering, which keeps its source's editor, draws no marks and
  // starts no read of git. The rows' marks are of the lines they draw. A space not listed shows
  // none, as the marks are of a machine.
  countChanges(cx) {
    const track = this.changes;
    if (!track || this.gone) return;
    const content = this.content;
    const rows = content.rows && this.rows ? this.rows : null;
    const editor = this.findEditor();
    const place = this.place();
    if ((editor || rows) && content.file && !place.unlisted) track.follow(content.file, place.machine ?? null, cx);
    const followed = content.file === track.file && this.onTrack(track);
    this.aimChanges(cx);
    if (editor && followed) track.count(editor.value());
    else if (rows && followed && typeof rows.text === "string") track.count(rows.text, rows.lines.length);
    else track.count(null);
    this.redraw(cx);
  }

  // The editor the change keys act on, its text counted now (the marks may wait for typing to
  // settle), and the changed ranges of that count; null with no marks, or with no editor
  // showing the followed file (rows, a rendering).
  // Marks read on another machine than the space shows now say nothing of its commit: they
  // follow that machine (countChanges), and the keys do nothing until they have.
  changesNow(cx) {
    const track = this.changes;
    const editor = this.findEditor();
    if (!track || this.gone || !editor || this.content.file !== track.file) return null;
    if (!this.onTrack(track)) {
      this.countChanges(cx);
      return null;
    }
    const text = editor.value();
    track.count(text);
    this.redraw(cx);
    return track.ranges ? { editor, text, ranges: track.ranges, base: track.base } : null;
  }

  // Whether the space shows, listed, the machine `track`'s marks were read on, and the text shown
  // was read there too: after a move to another machine the editor holds the text of the one
  // before until the read there ends, or for as long as it has unsaved edits the disk there differs
  // from, and that text is not to be measured against this one's commit.
  onTrack(track) {
    const place = this.place();
    if (place.unlisted || (place.machine ?? null) !== track.on) return false;
    return this.textOn === null || this.textOn === this.access();
  }

  // The next or the previous change key: the caret goes before the first line of the changed
  // range after or before the caret's line, or to the text's end for a deletion after its last
  // line. Past the last range, or before the first, it stays. With a last line without a newline,
  // its end is also that deletion's place: a caret there goes back from it, so a deletion at the
  // last line's start is reached both ways.
  moveToChange(forward, cx) {
    const now = this.changesNow(cx);
    if (!now) return;
    const { editor, text, ranges } = now;
    const caret = cursorOf(editor), count = lineCount(text);
    const atEnd = caret === text.length && !text.endsWith("\n") && ranges.some((range) => range.start >= count);
    const line = !forward && atEnd ? count : lineOf(text, caret) - 1;
    const range = forward ? nextChange(ranges, line) : prevChange(ranges, line);
    if (!range) return;
    const at = range.start < lineCount(text) ? lineStart(text, range.start + 1) : text.length;
    placeCursor(editor, at);
    this.redraw(cx);
  }

  // The rollback key: the changed ranges on the selection's lines, or the caret's, take back the
  // last commit's lines, with one replace() so one undo takes it back (line-changes.js
  // rollbackEdit). A selection that ends at a line's start leaves that line out. The marks may
  // be of a commit HEAD has left, or of a file turned into a link, so HEAD is read first
  // (change-track.js current): then, or when the text, the selection or the editor changed
  // meanwhile, nothing is put in, and the marks follow the new commit for the next press. As
  // the find bar's replace does (put), the edit is followed in the next step if the editor tells
  // no change for it, so a refused timer puts nothing in; the marks are counted at once.
  rollbackLines(cx) {
    if (this.features.edit !== true) return;
    const now = this.changesNow(cx);
    if (!now) return;
    const { editor, text, ranges, base } = now;
    let selection;
    try { selection = editor.selected_range(); } catch { return; }
    const start = Math.min(selection.start, selection.end), end = Math.max(selection.start, selection.end);
    const from = lineOf(text, start) - 1;
    let to = lineOf(text, end) - 1;
    if (end > start && to > from && lineStart(text, to + 1) === end) to -= 1;
    const edit = rollbackEdit(base, text, ranges, from, to);
    if (!edit) return;
    const track = this.changes, on = track.on;
    const still = () => {
      if (this.gone || this.findEditor() !== editor || this.changes !== track || track.base !== base) return false;
      if (track.on !== on || !this.onTrack(track)) return false;
      try {
        const range = editor.selected_range();
        return range.start === selection.start && range.end === selection.end && editor.value() === text;
      } catch {
        return false;
      }
    };
    const follow = (cx) => {
      if (this.findEditor() !== editor) return;
      const content = this.content;
      if (editor.value() !== shownText(this.edits, content.file, content.text)) this.edited(editor, cx);
    };
    try {
      cx.spawn(async (cx) => {
        if (!(await track.current(cx)) || !still()) return;
        let later;
        try { later = cx.timer.after(0, follow); } catch { return; }
        try {
          editor.set_selected_range({ start: edit.from, end: edit.to });
          editor.replace(edit.text);
        } catch {
          later.cancel();
          return;
        }
        this.countChanges(cx);
      });
    } catch { /* refused: the key does nothing */ }
  }

  // Whether this view's tab is the one shown, for the change marks' HEAD reads (aimChanges).
  showChanges(shown, cx) {
    this.tabShown = Boolean(shown);
    this.aimChanges(cx);
  }

  // HEAD is read every few seconds (change-track.js show) only while the marks can be seen: the
  // tab shown, with a body that draws them (the code view, a source, the code rows). A markdown
  // or svg rendering keeps its source's editor but draws none.
  aimChanges(cx) {
    const content = this.content;
    if (!this.changes || !content) return;
    this.changes.show(this.tabShown && (this.findEditor() !== null || Boolean(content.rows && this.rows)), cx);
  }

  // The markdown rendering's code cards and pictures follow the text now shown, and the find
  // bar its matches. Whatever puts text into the editor with set_value calls this itself:
  // set_value is not seen to report a "change" (edited).
  renderingFollows(cx) {
    this.findFollows(cx);
    const content = this.content;
    if (content.state !== "markdown") return;
    this.prepareCards(content.file, content, cx);
    this.images.prepare(content.file, shownText(this.edits, content.file, content.text), false, cx);
  }

  // The shown file read once more, leaving a read still unanswered behind: a popup that opens
  // in the same press that closes another (a file pressed in the Files panel while its popup is
  // open) may never hear its first read. Its late answer, should it come, is dropped (load's turn).
  readAgain(cx) {
    if (!this.reading || this.gone) return;
    this.reading = null;
    this.load(cx);
  }

  // Reading the shown file into this.content.
  load(cx) {
    const file = this.file;
    const opened = showsLoading(this.loadedFile, file);
    this.loadedFile = file;
    if (!file) {
      // A read under way is left behind.
      this.reads++;
      this.reading = null;
      if (this.content.state !== "none") this.setContent(contentOf(null, null, null), cx);
      return;
    }
    // The watch reads the shown file again every few seconds: only a newly opened file
    // shows "loading", and a read that finds nothing new leaves the screen alone.
    if (opened) {
      this.textOn = null;
      this.foundOnDisk = null;
      this.setContent({ state: "loading" }, cx);
    }
    // A space not listed yet may be another machine's, so nothing is read until it is listed
    // (checkPlace reads then); a read under way is left behind.
    if (this.place().unlisted) {
      this.reads++;
      this.reading = null;
      this.readOn = UNLISTED;
      return;
    }
    // The same file is being read: let that read finish, then read once more.
    if (waitsForRead(this.reading, file)) {
      this.again = true;
      return;
    }
    const turn = ++this.reads;
    this.reading = file;
    this.again = false;
    const access = this.access();
    // Another machine's file may have the same size and time.
    if (access !== this.readOn) this.probed = null;
    this.readOn = access;
    this.learnHome(access, cx);
    cx.spawn(async (cx) => {
      let result;
      try {
        result = await this.read(file, probeFor({ opened, state: this.draftState, probed: this.probed }), access);
      } catch (error) {
        // Another machine may refuse because it is out of reach or is a Windows machine,
        // which says so instead of "can't read" (remote-results.js).
        const content = access.remote ? failedContentOf(failureOf(error), access.machine) : { state: "unreadable" };
        result = { content, probe: null };
      }
      // The tab's draft, looked for at the first read, and at every read after a look that
      // failed; one another pane hid as an orphan is this tab's too (readDraft). A file that
      // could not be read (a machine out of reach among the causes) ends the look as failed
      // (drafts.js draftStep): the draft stays, and a question waiting on the tab acts on the
      // edits shown.
      const draft = this.draftState === "read" ? null
        : result.text === undefined ? { failure: "unread file" } : await readDraft(draftHost, this.draftPlace());
      // Another file was opened meanwhile, and its own read is under way; or the tab closed.
      if (turn !== this.reads || this.gone) return;
      this.reading = null;
      // The space shows another machine, or is no longer listed: this answer is of neither the
      // file shown nor its unsaved edits, which it could take for saved.
      if (this.place().unlisted || access !== this.access()) {
        this.load(cx);
        return;
      }
      this.probed = result.probe;
      const looked = draft ? this.revive(file, draft, result.text, cx) : false;
      // A file with unsaved edits is not read again over them: a changed or deleted file
      // shows in the header's status instead (edit-state.js). Only a screen without its editor takes the read,
      // and a notice there gives way to the editor of the edits (views.js, editedContentOf).
      const read = diskRead(this.edits, file, result.text);
      this.edits = read.edits;
      const shown = this.content.file === file && this.content.editor;
      const before = this.content.file === file ? this.content.text : undefined;
      const content = read.step === "keep"
        ? editedContentOf(file, result.content, editedViewOf(file, this.groups), this.edits[file]?.disk)
        : result.content;
      // Edits of the text of the machine before stay its, unless the disk here holds the same.
      const from = this.textOn, edit = this.edits[file];
      if (result.text !== undefined && (from === null || !edit || edit.disk === result.text)) this.textOn = access;
      const moved = from !== null && this.textOn !== from;
      if (result.content === null || read.step === "show" || !shown) this.apply(file, content, cx);
      else this.redraw(cx);
      // The marks wait for the first text of the machine moved to (onTrack), and one that is the
      // same leaves the editor as it is.
      if (moved) this.countChanges(cx);
      // A file whose text on disk changed may have turned into a link, or back, as may one with
      // the same text; a file gone from disk has no marks (change-track.js reread).
      const was = this.foundOnDisk;
      if (result.text !== undefined) this.foundOnDisk = result.text === null ? "gone" : result.link ? "link" : "file";
      const turned = was !== null && this.foundOnDisk !== was;
      if (turned || (typeof result.text === "string" && result.text !== before)) this.changes?.reread(file, cx);
      // The disk may have caught up with the edits (another pane saved the same text).
      this.draftFollows(cx);
      if (this.again) this.load(cx);
      // Last: the pane may close this tab now (a question about a tab found clean).
      if (looked) this.host.draftRead?.(this, cx);
    });
  }

  // ---- the tab's draft (drafts.js, draft-store.js)

  draftPlace() {
    return { editor: this.draftKey, space: this.space ?? null, file: this.file };
  }

  // A new file gets a new line, and nothing is known to be its draft on disk yet.
  draftLine() {
    if (!this.drafts || this.drafts.place.file !== this.file) {
      this.drafts = new DraftLine(draftHost, this.draftPlace());
      this.landed = new Landed();
    }
    return this.drafts;
  }

  // The tab's draft (readDraft's answer) against the disk text `text` its read found
  // (drafts.js revivedEdit): the draft's text comes back as the tab's unsaved edits, under the
  // conflict band when the disk changed since, and a preview tab holding them is pinned (the
  // host's typed). A draft the disk already holds goes. Edits the tab took meanwhile (an older
  // build's handoff) stay, and their own draft is the newer one. A tab with no draft of its own
  // looks for other panes' drafts of the file to offer back.
  // Only a draft shown, or found to hold the disk's text, becomes the tab's to delete (DraftLine
  // know); one that could not be read is looked for again at every read, and stays on disk
  // whatever the tab writes or drops meanwhile.
  // Says whether the pane hears of this look once the read is through (load, draft-tab.js
  // lookTold): the first look ending, read or failed, or a later one that read the draft.
  revive(file, got, text, cx) {
    const step = draftStep(got, text);
    if (step.step === "wait") return false;
    const before = this.draftState;
    if (step.step === "retry") {
      this.draftState = "unread";
      return lookTold(before, this.draftState);
    }
    this.draftState = "read";
    if (step.step === "same") {
      this.draftLine().know(got.id);
      if (!unsaved(this.edits, file)) this.dropOwn();
    }
    if (step.step === "none" || step.step === "same") {
      this.lookForOrphans(cx);
    } else if (!unsaved(this.edits, file)) {
      this.onDisk = true;
      this.draftLine().know(got.id);
      this.edits = putEdit(this.edits, file, step.edit);
      this.written = { text: step.edit.text, disk: step.edit.disk };
      this.landed.read(this.written);
      this.host.typed(this, cx);
    }
    return lookTold(before, this.draftState);
  }

  // The drafts the tab knows go (DraftLine drop); none is known to be on disk from now.
  dropOwn() {
    const line = this.draftLine();
    this.landed.handed();
    line.drop();
  }

  // The tab's edits changed: an entry not on disk yet is written once typing pauses
  // (nextWriteAt: 1 s after the last input, 5 s at most after the first one not written), and
  // a tab left without one drops its draft (a save, the conflict's read again, typing back to
  // the disk text).
  draftFollows(cx) {
    if (this.draftKey === null || !this.file || this.gone) return;
    const entry = this.edits[this.file];
    if (!entry) {
      this.typing = null;
      this.draftTimer?.cancel();
      this.draftTimer = null;
      this.written = null;
      // No edits left: nothing is unkept.
      if (this.draftNotice === "unkept") this.draftNotice = null;
      if (this.onDisk) {
        this.onDisk = false;
        this.dropOwn();
      }
      return;
    }
    if (this.written?.text === entry.text && this.written.disk === entry.disk) return;
    // What Restore found is old news once the tab has edits of its own.
    if (this.draftNotice !== "unkept") this.draftNotice = null;
    const now = Date.now();
    this.typing = { first: this.typing?.first ?? now, last: now };
    if (!this.draftTimer) this.armDraft(now, cx);
  }

  armDraft(now, cx) {
    const at = nextWriteAt(this.typing.first, this.typing.last);
    this.draftTimer = cx.timer.after(Math.max(0, at - now), (cx) => this.draftDue(cx));
  }

  // One timer waits for the write: typing since it was set moves the write later, so it sets
  // itself again for what is left.
  draftDue(cx) {
    this.draftTimer = null;
    if (this.gone || !this.typing) return;
    const now = Date.now();
    if (now < nextWriteAt(this.typing.first, this.typing.last)) {
      this.armDraft(now, cx);
      return;
    }
    const writing = this.writeDraft();
    cx.spawn(async (cx) => this.draftWritten(await writing, cx));
  }

  // A write's outcome in the header's status: a draft not written says so until one is.
  draftWritten(outcome, cx) {
    if (this.gone || !outcome || outcome.skipped) return;
    const notice = outcome.written ? null : "unkept";
    if (this.draftNotice === notice) return;
    this.draftNotice = notice;
    this.redraw(cx);
  }

  // Resolves with DraftLine's outcome once the draft is written or not (undefined: nothing to
  // write), never rejects.
  writeDraft() {
    const entry = this.file ? this.edits[this.file] : null;
    const at = this.typing?.last ?? Date.now();
    this.typing = null;
    if (!entry) return Promise.resolve();
    const written = { text: entry.text, disk: entry.disk };
    this.written = written;
    this.onDisk = true;
    const line = this.draftLine();
    const turn = this.landed.handed();
    return line.write({ mark: this.markOf(entry.disk), text: entry.text, at }).then((outcome) => {
      if (outcome.written) this.landed.landed(turn, written);
      // Not written (a full disk, a text past DRAFT_CHARS): the next change tries again.
      if (!outcome.written && !outcome.skipped && this.written === written) this.written = null;
      return outcome;
    });
  }

  // The pane is going: edits not known to be on disk (typing not written yet, or a write still
  // under way) are written now, under the line's next name (DraftLine last), without waiting for
  // the write under way: Herdr gives close 250 ms. Null when nothing is to be written.
  flushDraft() {
    if (this.gone || this.draftKey === null || !this.file) return null;
    this.draftTimer?.cancel();
    this.draftTimer = null;
    this.typing = null;
    const entry = this.edits[this.file];
    if (!lastWrite({ entry, landed: this.landed.value })) return null;
    return this.draftLine().last({ mark: this.markOf(entry.disk), text: entry.text, at: Date.now() });
  }

  // The mark of the disk text the edits stand on, hashed once for each such text.
  markOf(disk) {
    if (this.diskMark?.disk !== disk) this.diskMark = { disk, mark: diskMarkOf(disk) };
    return this.diskMark.mark;
  }

  // The tab's edits are let go unsaved (Don't Save before a close): the drafts the tab knows go
  // with them, while the pane closes the tab at once. A drop that fails leaves the draft to come
  // back when the file opens again; one the tab could not read stays too.
  discardDraft() {
    this.draftTimer?.cancel();
    this.draftTimer = null;
    this.typing = null;
    this.written = null;
    if (this.draftKey === null || !this.file) return;
    this.onDisk = false;
    this.dropOwn();
  }

  // Other panes' drafts of the file (draft-store.js orphanDrafts): those of the panes still open
  // stay theirs. Found, the first is offered back in the band.
  lookForOrphans(cx) {
    if (this.draftKey === null || !this.file) return;
    const place = this.draftPlace();
    const live = this.host.liveEditors?.() ?? [];
    cx.spawn(async (cx) => {
      const found = await orphanDrafts(draftHost, { ...place, live });
      if (this.gone || this.file !== place.file || !found.orphans?.length) return;
      this.orphans = found.orphans;
      this.redraw(cx);
    });
  }

  // The band shows while the tab has no unsaved edits of its own and its text is read.
  orphanShown() {
    return this.orphans.length > 0 && !unsaved(this.edits, this.file)
      && this.content.file === this.file && typeof this.content.text === "string";
  }

  // Restore: the offered draft becomes this tab's unsaved edits (under the conflict band when the
  // disk changed since it was typed) and this tab's own draft; the other pane's goes once this
  // one is on disk. The rest of the offers stay on disk for another time.
  // Only the draft offered moves, and only when, at the press, its pane is not open and its file
  // still holds what was offered (drafts.js orphanCheck): else the band goes and the header's
  // status says why. Once this tab's own draft is written, the offered file and the earlier
  // writes of its line go (draft-store.js dropOffered); anything its pane wrote since stays.
  restoreOrphan(cx) {
    const orphan = this.orphans[0];
    if (!orphan || !this.orphanShown()) return;
    this.orphans = [];
    const file = this.content.file;
    const theirs = { editor: orphan.editor, space: orphan.space, file: orphan.file, id: orphan.id };
    const live = () => this.host.liveEditors?.() ?? [];
    if (live().includes(orphan.editor)) {
      this.draftNotice = "live";
      this.redraw(cx);
      return;
    }
    cx.spawn(async (cx) => {
      const now = await readOffered(draftHost, theirs);
      if (this.gone || this.file !== file) return;
      const check = orphanCheck(orphan, { live: live(), now });
      if (check !== "restore") {
        this.draftNotice = check;
        this.redraw(cx);
        return;
      }
      // Typed in meanwhile: the offer waits for the tab to be without edits again.
      if (unsaved(this.edits, file) || this.content.file !== file || typeof this.content.text !== "string") {
        this.orphans = [orphan];
        this.redraw(cx);
        return;
      }
      this.takeOrphan(orphan, theirs, cx);
    });
  }

  takeOrphan(orphan, theirs, cx) {
    const file = this.content.file;
    const step = revivedEdit(orphan, this.content.text);
    if (step.step !== "edit" && step.step !== "conflict") {
      dropOffered(draftHost, theirs);
      this.redraw(cx);
      return;
    }
    this.edits = putEdit(this.edits, file, step.edit);
    this.editsShown(file, cx);
    this.host.pin(this, cx);
    this.draftTimer?.cancel();
    this.draftTimer = null;
    this.typing = null;
    const written = { text: step.edit.text, disk: step.edit.disk };
    this.written = written;
    this.onDisk = true;
    const line = this.draftLine();
    const turn = this.landed.handed();
    const writing = line.write({ mark: this.markOf(written.disk), text: written.text, at: orphan.at });
    cx.spawn(async (cx) => {
      const outcome = await writing;
      if (outcome.written) {
        this.landed.landed(turn, written);
        dropOffered(draftHost, theirs);
      }
      else if (!outcome.skipped && this.written === written) this.written = null;
      this.draftWritten(outcome, cx);
    });
  }

  // Discard: the offered draft, and the earlier writes of its line, are hidden, not deleted, and
  // the next offer, if any, shows. Its pane may be open yet not started (a tab not looked at since
  // the app started), and takes it back at its first read (draft-store.js hideOffered); otherwise
  // the 30-day cleanup deletes it.
  discardOrphan(cx) {
    const orphan = this.orphans[0];
    if (!orphan) return;
    this.orphans = this.orphans.slice(1);
    hideOffered(draftHost, { editor: orphan.editor, space: orphan.space, file: orphan.file, id: orphan.id });
    this.redraw(cx);
  }

  renderOrphan(t, tr) {
    const orphan = this.orphans[0];
    const button = (choice, label, onPress) => h_flex().id(`editor-orphan-${choice}`).flex_none().h(24).px(8).items_center().rounded(4)
      .border(1).border_color(choice === "restore" ? (t.accent ?? t.border) : t.border).text_size(12).text_color(t.foreground)
      .cursor_pointer().hover((s) => s.bg(t.hover)).child(label).on_click((_event, cx) => onPress(cx));
    return h_flex().id("editor-orphan").w_full().flex_none().gap(8).px(10).py(5).items_center()
      .border_b(1).border_color(t.border).bg(t.raised).text_size(12.5)
      .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(tr("editor.orphan.text", { time: draftTime(orphan.at) })))
      .child(button("restore", tr("editor.orphan.restore"), (cx) => this.restoreOrphan(cx)))
      .child(button("discard", tr("editor.orphan.discard"), (cx) => this.discardOrphan(cx)));
  }

  // The 1-based line of the editor's cursor, for the pane's restore text; null without an editor.
  cursorLine() {
    const editor = this.content.editor;
    if (!editor || this.content.file !== this.file) return null;
    return lineOf(editor.value(), cursorOf(editor));
  }

  // Puts a finished read of `file` on screen. Null means the file is as it was at the last read.
  // `text` stays the disk text; a file with unsaved edits shows those instead (edit-state.js),
  // so a read never drops them.
  apply(file, content, cx) {
    // Before the early returns below: unchanged markdown (null) still needs new cards
    // after a change of theme.
    this.prepareCards(file, content ?? this.content, cx);
    const shown = this.content;
    // Unchanged code and markdown are compared all the same, so their editors' colors follow
    // a change of theme.
    const next = content ?? (shown.state === "code" || shown.state === "markdown"
      ? { state: shown.state, text: shown.text, language: shown.language, bytes: shown.bytes }
      : null);
    if (!next) return;
    const syntax = this.syntax();
    if (editorOf(next.state)) next.theme = Object.values(syntax).join(" ");
    const body = this.bodyFor(next);
    let step = refreshOf(shown, next);
    // Rows and an editor, or an editor with colors and one without, are different bodies.
    if (step !== "replace" && shown.state === next.state && bodyIn(shown) !== body) step = "replace";
    if (step === "keep") return;
    if (step === "recolor") {
      this.host.freeEditor(this, shown.editor);
      shown.theme = next.theme;
      shown.editor = this.makeEditor(shown, syntax, editorOf(shown.state), false);
      this.findFollows(cx);
      this.redraw(cx);
      return;
    }
    if (step === "retext") {
      shown.text = next.text;
      shown.bytes = next.bytes;
      shown.longWords = this.longWords(shown, body);
      if (next.state === "svg") Object.assign(shown, { path: next.path, size: next.size });
      const text = shownText(this.edits, shown.file, next.text);
      if (shown.editor.value() !== text) this.putText(shown.editor, text);
      this.findFollows(cx);
      this.redraw(cx);
      return;
    }
    next.file = file;
    // The editor goes back first, so a preview tab's next editor can be this one again.
    if (shown.editor) {
      this.host.freeEditor(this, shown.editor);
      shown.editor = null;
    }
    this.showFilled(next, body, cx);
  }

  // Gives content of an editor state its body (bodyFor): code rows, or an editor, made here,
  // once the text is in: editor state cannot be created while drawing.
  fill(content, body) {
    content.longWords = this.longWords(content, body);
    if (body === "rows") {
      content.rows = true;
      this.rows ??= new CodeRows("side-viewer-rows", this);
      this.rows.show(shownText(this.edits, content.file, content.text), content.file);
      return;
    }
    const options = editorOf(content.state);
    if (!options) return;
    content.plain = body === "plain-editor";
    content.editor = this.makeEditor(content, this.syntax(), options, content.plain);
  }

  // The body `content` gets in this tab (views.js bodyOf): a popup's is always code rows, as it
  // makes no editor; a pinned tab's past the color limit gets colors once asked for.
  bodyFor(content) {
    if (!this.features.editor) return editorOf(content.state) ? "rows" : null;
    const preview = this.host.previewing(this);
    const body = bodyOf(content.state, colorBytesOf(content.text, bytesOf(content), content.language), preview);
    return body === "plain-editor" && this.colored ? "editor" : body;
  }

  // Whether only its long words (views.js colorBytesOf) keep `content`, whose body is `body`,
  // from an editor with colors: the line over the body then names them, not the file's size.
  longWords(content, body) {
    return body !== "editor" && this.features.editor && bodyOf(content.state, bytesOf(content), this.host.previewing(this)) === "editor";
  }

  // The shown content takes the body it should have now: after its tab was pinned (rows give
  // way to the editor) or colors were asked for. Same file, so the edits stay. Rows giving way
  // to the editor hand it the line they showed (rowsLine), and an editor giving way to another
  // (colors on) hands it its cursor's place (placeOf); the new cursor goes there (showFilled),
  // as a new editor starts at the top. A place already asked for (aimAt) goes first.
  repaint(cx) {
    const shown = this.content;
    if (!editorOf(shown.state) || !shown.file || shown.text === undefined) return;
    const body = this.bodyFor(shown);
    if (body === bodyIn(shown)) return;
    const line = shown.rows ? this.rowsLine() : null;
    const place = shown.editor ? placeOf(shown.editor) : line !== null ? { line, column: 1 } : null;
    const next = { state: shown.state, text: shown.text, language: shown.language, bytes: shown.bytes, theme: shown.theme, file: shown.file };
    if (shown.state === "svg") Object.assign(next, { path: shown.path, size: shown.size });
    if (shown.editor) {
      this.host.freeEditor(this, shown.editor);
      shown.editor = null;
    }
    if (place && !this.aim) this.aim = place;
    this.showFilled(next, body, cx);
  }

  // Shows `next` with its body (fill) and puts the cursor where it was asked for (aimNow); the
  // change marks count the text shown. The editor is made last, and its cursor and its count
  // come at the next step, in a timer set before it is made: making a large colored editor
  // (EditorState.new) can take longer than Herdr lets one step run, and Herdr then stops the
  // step at the JS it runs after that call, a timer it would set included
  // (docs/herdr-mod-platform.md). A refused timer leaves them to this step. Rows make no editor
  // and scroll and count at once.
  showFilled(next, body, cx) {
    this.setContent(next, cx);
    let later = null;
    if (body !== "rows" && editorOf(next.state)) {
      try {
        later = cx.timer.after(0, (cx) => {
          this.aimNow(cx);
          this.countChanges(cx);
        });
      } catch {
        later = null;
      }
    }
    this.fill(next, body);
    if (later && next.editor) return;
    if (next.editor || next.rows) this.countChanges(cx);
    else this.aimChanges(cx);
    this.aimNow(cx);
  }

  // The 1-based line the code rows show: the line the file was opened at (code-rows.js mark)
  // while it is in view, else the middle line of the rows in view. Null with no rows.
  rowsLine() {
    const rows = this.rows;
    if (!rows || rows.rows.length === 0) return null;
    const { top, fit } = rows.list;
    if (rows.mark !== null && rows.mark >= top && rows.mark < top + fit) return rows.mark + 1;
    return Math.min(top + Math.floor((Math.max(1, fit) - 1) / 2), rows.rows.length - 1) + 1;
  }

  // A large pinned file's "turn colors on" (the bar over its editor).
  colorsOn(cx) {
    this.colored = true;
    this.repaint(cx);
  }

  // A new disk text in the editor, with the cursor and the view where they were: the stretch
  // that changed is selected and replaced (file-edit.js reloadEdit), then the cursor goes where
  // the change carried it. set_value would put the cursor at the start and the view at the top;
  // it is used only when the editor's text came out otherwise (a selection the editor widened
  // to a whole character). What this puts in is not typing (edited).
  putText(editor, text) {
    const edit = reloadEdit(editor.value(), text, cursorOf(editor));
    if (!edit) return;
    this.putting = true;
    try {
      try {
        editor.set_selected_range({ start: edit.start, end: edit.end });
        editor.replace(edit.text);
      } catch {}
      if (editor.value() !== text) editor.set_value(text);
      placeCursor(editor, edit.cursor);
    } finally {
      this.putting = false;
    }
  }

  // Opening the file at 1-based `line` and `column`: the cursor goes there once the editor is
  // up, or the rows scroll to the line. Asked before the read ends, it waits for it (apply).
  aimAt(line, column, cx) {
    if (!Number.isInteger(line) || line < 1) return;
    this.aim = { line, column: Number.isInteger(column) && column >= 1 ? column : 1 };
    this.aimNow(cx);
  }

  aimNow(cx) {
    const aim = this.aim;
    const content = this.content;
    if (!aim || content.file !== this.file) return;
    if (content.rows && this.rows) {
      this.aim = null;
      this.rows.scrollToLine(aim.line);
      this.redraw(cx);
      return;
    }
    const editor = content.editor;
    if (!editor) return;
    this.aim = null;
    const text = editor.value();
    const start = lineStart(text, aim.line);
    const end = text.indexOf("\n", start);
    const at = Math.min(start + aim.column - 1, end < 0 ? text.length : end);
    placeCursor(editor, at);
    // The editor scrolls to a selection by its last layout, which a new editor has not had yet.
    cx.timer.after(AIM_AGAIN_MS, (cx) => {
      if (this.content.editor !== editor || cursorOf(editor) !== at) return;
      placeCursor(editor, at);
      this.redraw(cx);
    });
    this.redraw(cx);
  }

  // Makes the code cards' editor state for the markdown `content` of `file` shows, with its
  // unsaved edits; any other content leaves no cards. Editor state cannot be made while
  // drawing, so this runs after a read and on an edit. Only the preview tab's view takes the
  // card editors the last preview left (card-pool.js).
  prepareCards(file, content, cx) {
    const text = content.state === "markdown" ? shownText(this.edits, file, content.text) : "";
    const font = settings()?.font_family;
    const look = { syntax: this.syntax(), font: typeof font === "string" && font ? font : null, spare: this.host.previewing(this) === true };
    if (this.codeCards.prepare(text, look)) this.redraw(cx);
  }

  // Replacing this.content. The code view's editor state is released when it goes, and the
  // generation moves on so the markdown element draws the new text.
  setContent(content, cx) {
    // The bar finds in the editor or the rendering that goes with the old content.
    this.closeFind(null, false);
    // Another file starts at the top; the rendering's scroll is kept in this.scroll.
    if (content.file !== this.content?.file) this.scroll.scroll_to_item(0);
    if (this.content?.editor) this.host.freeEditor(this, this.content.editor);
    // The change marks are of one file: another file's content lets it go.
    if (this.changes && content.state !== "loading" && content.file !== this.changes.file) this.changes.drop();
    this.content = content;
    this.generation++;
    this.redraw(cx);
    if (content.state === "markdown") this.images.prepare(content.file, shownText(this.edits, content.file, content.text), true, cx);
    this.ensurePreview(cx);
  }

  // What to show for a file, as { content, probe, text, link }: the view's content or the state of
  // a notice, what to remember of the file's size and time for the next read, the text found
  // on disk (null: the file is gone; undefined: not read), and whether that text was read through
  // a symbolic link. The size is asked first, so a file too large to draw is never read. `known`
  // is what the last read remembered: text that still has that size and time is not read again
  // (content: null). `access`: the machine's to read it on.
  async read(file, known, access) {
    const listed = viewOf(file, await this.listed());
    if (access.remote && unavailable(machines(), access.machine)) {
      return { content: failedContentOf("unreachable", access.machine), probe: null };
    }
    const probe = readProbe((await access.run("sh", ["-c", PROBE, "sh", file])).stdout);
    // A file with no listed extension gets the code view when its first bytes read as text.
    // One with no view at all (null) goes on to blockerOf, which first says whether the file
    // is gone or can't be read.
    const found = listed ?? textViewOf(probe);
    // An image goes on: its bytes are not read again anyway, and showing it has to touch
    // its copy, or the 30-day cleanup would take it. An svg's text goes with it, for edits.
    if (found?.view === "image") {
      const blocker = blockerOf(found, probe, file);
      if (blocker) return { content: { state: blocker }, probe: null, text: blocker === "missing" ? null : undefined };
      // An svg with nothing in it yet has no picture to copy, only its source to write in.
      if (blankSvg(file, probe)) {
        const text = await access.read(file);
        return { content: text === null ? { state: "missing" } : sourceOnlySvg(text), probe: null, text, link: probe.link };
      }
      const content = await this.readImage(access, file, probe);
      return { content, probe: null, text: content.text, link: probe.link };
    }
    if (sameProbe(known, file, probe)) return { content: null, probe: known };
    const remembered = settledProbe(file, probe, Math.floor(Date.now() / 1000));
    const blocker = blockerOf(found, probe, file);
    if (blocker) {
      return { content: { state: blocker }, probe: remembered, text: blocker === "missing" ? null : undefined };
    }
    const text = await access.read(file);
    const content = contentOf(file, text, found);
    // Its size on disk picks the tab's body (views.js bodyOf).
    if (editorOf(content.state)) content.bytes = probe.bytes;
    return { content, probe: remembered, text, link: probe.link };
  }

  // This viewer's machine (machine.js), asked again at each use: a viewer that starts before
  // Herdr lists its space is `unlisted`, on no machine, until it does.
  place() {
    return machineOf({ space: this.space }, spaces());
  }

  // The file access of this viewer's machine (file-access.js).
  access() {
    return accessOf(this.place().machine);
  }

  // The home folder the header shortens to `~`: this Mac's, or another machine's once it has
  // answered (learnHome); until then a remote folder is shown whole.
  headerHome(access) {
    if (!access.remote) return home();
    return this.homeFor?.access === access ? this.homeFor.folder : null;
  }

  learnHome(access, cx) {
    if (!access.remote || this.homeFor?.access === access || this.learning === access) return;
    this.learning = access;
    cx.spawn(async (cx) => {
      const folder = await access.home().catch(() => null);
      if (this.learning === access) this.learning = null;
      if (!folder) return;
      this.homeFor = { access, folder };
      this.redraw(cx);
    });
  }

  // The name of the shown file's machine while it cannot be reached, for the header's status
  // over unsaved edits; null on this Mac or while it can.
  away(access) {
    if (!access.remote) return null;
    const marked = this.marked;
    const lost = unavailable(machines(), access.machine)
      || (marked?.file === this.file && marked.access === access && marked.mark === "unreachable");
    return lost ? access.machine : null;
  }

  // The listed extensions by group (listed-extensions.js), or null while they can't be read:
  // then a file opens only as text that passes views.js textViewOf.
  async listed() {
    if (!this.groups) {
      try {
        this.groups = await readListed();
      } catch {
        this.groups = null;
      }
    }
    return this.groups;
  }

  // An image is drawn from a copy in the data folder on this Mac, made through `access` from
  // the file on its machine. Only a file whose bytes are an image's is copied, so nothing else
  // can be pulled into the app home through here.
  async readImage(access, file, probe) {
    const kind = kindOf(file, probe.head);
    if (!kind) return { state: "unsupported" };
    const path = `${FOLDER}/${copyName(access.key(file), probe, kind)}`;
    const copied = await access.copy(file, `${appHome()}/${path}`, probe.bytes);
    if (copied.code !== 0) return { state: "unreadable" };
    // The same copy as the one on screen: its size, and an svg's text, are known, so the
    // file is not read again. The name holds the size and time, so the bytes are the same.
    const drawn = this.content.state === "image" || this.content.state === "svg";
    const shown = drawn && this.content.path === path ? this.content : null;
    let size = shown?.size ?? null;
    if (!shown) {
      try {
        size = sizeOf(await fs.readFile(`${appHome()}/${path}`));
      } catch {}
    }
    this.sweep().catch(() => null);
    if (!shown) this.dropOlder(path).catch(() => null);
    const state = imageState(file, kind, probe.bytes);
    if (state !== "svg") return { state, path, size };
    const text = shown?.text ?? await access.read(file);
    // Gone between the probe and the read: the next read says so.
    if (text === null) return { state: "missing" };
    return { state, path, size, text };
  }

  // Deleting the earlier copies of the image whose copy is at `path`, a path under `under`
  // (the disk copies' folder, or the svg previews').
  async dropOlder(path, under = FOLDER) {
    const folder = `${appHome()}/${under}`;
    const listing = await exec("sh", ["-c", LIST, "sh", folder]);
    const older = olderCopies(listing.stdout, path.slice(under.length + 1));
    if (older.length) await exec("rm", ["-f", ...older.map((name) => `${folder}/${name}`)]);
  }

  // Deleting copies and svg previews not shown for 30 days. Once per viewer is enough.
  async sweep() {
    if (this.swept) return;
    this.swept = true;
    for (const under of [FOLDER, PREVIEW_FOLDER]) {
      const folder = `${appHome()}/${under}`;
      const listing = await exec("sh", ["-c", LIST, "sh", folder]);
      const stale = staleCopies(listing.stdout, Math.floor(Date.now() / 1000));
      if (stale.length) await exec("rm", ["-f", ...stale.map((name) => `${folder}/${name}`)]);
    }
  }

  // An svg shown rendered with unsaved edits is drawn from a preview of the edited text in the
  // data folder, never from the file, which keeps its disk text until a save. The rendering
  // shows "loading" until the preview of the text on screen is written.
  ensurePreview(cx) {
    const content = this.content;
    if (content.state !== "svg" || this.raw) return;
    const text = shownText(this.edits, content.file, content.text);
    // Blank text has nothing to draw: its rendering is the empty notice.
    if (rendersEmpty(text)) return;
    if (pictureOf(content, text, this.preview) || this.previewing === text) return;
    this.previewing = text;
    const file = content.file;
    const path = `${PREVIEW_FOLDER}/${previewName(file, text)}`;
    cx.spawn(async (cx) => {
      const full = `${appHome()}/${path}`;
      let preview;
      try {
        // Private like the disk copies (image-copies.js, COPY).
        await exec("sh", ["-c", 'umask 077; mkdir -p "$1"', "sh", `${appHome()}/${PREVIEW_FOLDER}`]);
        // writeTextFile creates only with null and replaces only the text it is given. The
        // same name holds the same text, so a preview already there is only touched for the
        // 30-day cleanup.
        const there = await readTextFile(full).catch(() => null);
        if (there === text) await exec("touch", [full]);
        else await writeTextFile(full, text, there);
        let size = null;
        try {
          size = sizeOf(await fs.readFile(full));
        } catch {}
        preview = { file, text, path, size };
      } catch {
        // Drawn as a file that cannot be read, until the text changes again.
        preview = { file, text, path: null, size: null };
      }
      if (this.previewing === text) this.previewing = null;
      this.preview = preview;
      // A preview written after the text changed again is not on screen: the earlier ones are
      // deleted only by the preview that is.
      const current = this.content.file === file && shownText(this.edits, file, this.content.text) === text;
      if (current && preview.path) this.dropOlder(path, PREVIEW_FOLDER).catch(() => null);
      this.ensurePreview(cx);
      this.redraw(cx);
    });
  }

  // The code view's colors under the theme of the moment.
  syntax() {
    const t = theme();
    return {
      keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4, type: t.ansi3,
      number: t.ansi1, constant: t.ansi6, boolean: t.ansi1, operator: t.muted, punctuation: t.muted,
    };
  }

  // Editor state for the code view and the markdown source, holding the file's unsaved edits
  // if it has any, from the tab's host (editor-pane.js, file-popup.js), which may hand back
  // the preview tab's editor with this text in it. `options` comes from views.js (editorOf).
  // A language of null, one the editor does not know, or `plain` draws as plain text.
  makeEditor(content, syntax, options, plain) {
    const font = settings()?.font_family;
    return this.host.makeEditor(this, {
      value: shownText(this.edits, content.file, content.text), ...options, readonly: !this.features.edit,
      ...(content.language && !plain ? { language: content.language } : {}),
      ...(typeof font === "string" && font ? { font_family: font } : {}),
      syntax,
    });
  }

  // The editor's text changed by typing. Text put in with set_value is followed by its
  // caller (renderingFollows), and a disk text put in by putText is not typing. An editor that
  // is no longer on screen is ignored: its content has been replaced. The first typing in a
  // preview tab pins it (the host's typed).
  edited(editor, cx) {
    const content = this.content;
    if (content.editor !== editor || this.putting) return;
    const was = unsaved(this.edits, content.file);
    this.edits = typed(this.edits, content.file, content.text, editor.value());
    // The rendering draws the edited text, and the markdown element needs a new id for it.
    if (content.state === "markdown") this.generation++;
    if (content.state === "markdown") this.prepareCards(content.file, content, cx);
    if (content.state === "markdown") this.images.prepare(content.file, editor.value(), false, cx);
    const now = unsaved(this.edits, content.file);
    if (now !== was) this.redraw(cx);
    if (now) this.host.typed(this, cx);
    this.draftFollows(cx);
    this.changes?.typed(cx);
    // The occurrences moved with the edit, so the bar counts again.
    if (this.find?.target === "editor" && this.find.input.value() && !this.replacing) this.recount(cx);
  }

  // The editor gave up the keyboard: a letter composed with an input method is in its value
  // with no "change" (edited), so the change marks count again.
  // A tab already closed has no content to count.
  blurred(editor, cx) {
    if (!this.gone && this.content?.editor === editor) this.countChanges(cx);
  }

  // Writes the shown file's unsaved edits through the file access of the viewer's machine.
  // Returns false when there is nothing to save. A file that no longer holds the text the edit
  // started from is not written, and its text goes to diskRead (changed or deleted); a refused
  // or failed save keeps the edits, and the header's status says why (edit-state.js), a machine
  // out of reach among the reasons. Asked during another save, it waits for that one to end
  // (takeSaves). A viewer whose space is not listed yet writes nothing: the file may be
  // another machine's.
  save(cx, file = this.file) {
    if (!saveOf(this.edits, file)) return false;
    if (this.place().unlisted) return true;
    if (this.saving) {
      if (!this.saves.has(file)) this.saves.set(file, false);
      return true;
    }
    const start = startSave(this.edits, file);
    this.edits = start.edits;
    const request = start.write;
    if (!request) {
      this.redraw(cx);
      return true;
    }
    this.saving = true;
    cx.spawn(async (cx) => {
      try {
        const access = this.access();
        const outcome = access.remote && unavailable(machines(), access.machine)
          ? { saved: false, failure: { reason: "unreachable" } }
          : await access.write(request.path, request.text, request.expected);
        if (outcome.saved) {
          this.edits = saved(this.edits, request.path, request.text);
          if (this.content.file === request.path) this.content.text = request.text;
        } else {
          // Refused over a changed disk: the edits stand against what it holds now, an edit
          // typed back during the save included (edit-state.js overtaken).
          this.edits = outcome.failure
            ? writeFailed(this.edits, request.path, outcome.failure, access.machine)
            : overtaken(this.edits, request.path, outcome.disk);
        }
      } finally {
        this.saving = false;
        this.redraw(cx);
        this.draftFollows(cx);
        this.takeClicks(cx);
        this.takeSaves(cx);
        this.settleSaves(cx);
      }
    });
    return true;
  }

  // Saving the shown file for the pane's question before a close: done(clean, cx) runs once no
  // save of this view is under way, at once when none starts, with whether the file has no
  // unsaved edits left. A failed or refused save keeps them (false), and the header's status
  // says why; so does typing that came during the save.
  // A tab still looking for its draft has edits not in the view yet: it is not taken for clean
  // (false), so it stays open. The question takes no Save until the look ends (draft-tab.js
  // answerable); after a look that failed, the save is of the edits shown.
  saveThen(cx, done) {
    if (this.draftState === "looking") {
      done(false, cx);
      return;
    }
    this.saveWaits.push(done);
    this.save(cx);
    this.settleSaves(cx);
  }

  settleSaves(cx) {
    if (this.saving || !this.saveWaits.length) return;
    const waits = this.saveWaits;
    this.saveWaits = [];
    const clean = !unsaved(this.edits, this.file);
    for (const done of waits) done(clean, cx);
  }

  // The saves asked for during a save, in order. One that starts a save makes the rest wait
  // for it again.
  takeSaves(cx) {
    const saves = this.saves;
    this.saves = new Map();
    for (const [file, overwrite] of saves) {
      if (overwrite) this.overwrite(cx, file);
      else this.save(cx, file);
    }
  }

  // A click on a checkbox in the rendering, at source line `line` (checkbox.js). A file
  // without edits is saved at once; with edits, the click joins them (edit-state.js).
  toggleCheckbox(line, cx) {
    if (!this.features.checkbox) return;
    const content = this.content;
    const file = content.file;
    if (content.state !== "markdown" || !file) return;
    // Taken against the text a save under way writes, the click would be left unsaved, or
    // undone by the save; it waits for the save to end (takeClicks).
    if (this.saving) {
      this.clicks.push({ file, line });
      return;
    }
    const text = toggleCheckbox(shownText(this.edits, file, content.text), line);
    if (text === null) return;
    const click = checkboxToggled(this.edits, file, content.text, text);
    this.edits = click.edits;
    // Like the first typing: a preview tab holding the click is kept open (the host's typed),
    // so the next preview cannot take its place before the click is saved.
    if (unsaved(this.edits, file)) this.host.typed(this, cx);
    // The source's editor holds the same text, for when it is shown.
    if (content.editor && content.editor.value() !== text) content.editor.set_value(text);
    this.generation++;
    this.prepareCards(file, content, cx);
    this.images.prepare(file, text, false, cx);
    if (click.write) this.save(cx);
    this.redraw(cx);
    this.draftFollows(cx);
  }

  // The checkbox clicks that waited for a save, in order. Clicks on a file no longer shown
  // are dropped.
  takeClicks(cx) {
    const clicks = this.clicks;
    this.clicks = [];
    for (const { file, line } of clicks) if (file === this.content.file) this.toggleCheckbox(line, cx);
  }

  // The conflict's "read again", which discards the edits. The editor goes back to the last read at
  // once, and the read that follows puts the disk's text on screen.
  discard(cx) {
    const file = this.file;
    this.edits = discarded(this.edits, file);
    const content = this.content;
    if (content.file === file && content.editor && content.editor.value() !== content.text) {
      content.editor.set_value(content.text);
    }
    if (content.state === "markdown") this.generation++;
    if (content.file === file) this.renderingFollows(cx);
    this.probed = null;
    this.load(cx);
    this.redraw(cx);
    this.draftFollows(cx);
  }

  // The conflict's "overwrite": a save that expects the disk text the conflict found. During
  // another save it waits, since the save under way may change what the status says.
  overwrite(cx, file = this.file) {
    if (this.saving) {
      this.saves.set(file, true);
      return;
    }
    this.edits = overwritten(this.edits, file);
    // My text was already what the disk holds: nothing to write, only the screen to catch up.
    if (!saveOf(this.edits, file)) {
      if (file === this.file) {
        this.probed = null;
        this.load(cx);
      }
    } else {
      this.save(cx, file);
    }
    this.redraw(cx);
    this.draftFollows(cx);
  }

  // Keys reach here while the view or the editor inside it holds the keyboard.
  keyDown(event, cx) {
    // Herdr's Esc closes the top dialog, but the editor of the source or the code view may
    // keep the key from it, so a popup closes itself as well (the host's escape).
    if (event.key === "escape" && this.host.escape(cx)) {
      cx.stop_propagation();
      return;
    }
    // Code rows have no editor to scroll them with the keys.
    const scroll = this.rowsShown() ? SCROLL_KEYS[event.keystroke] : null;
    if (scroll && this.rows.act(scroll)) {
      cx.stop_propagation();
      cx.notify();
    }
  }

  // An action of the view's key bindings (editor-keys.js), done as keyStep says. Only a popup's
  // view has the header's × (viewer-popup.js featuresOf).
  keyAction(action, cx) {
    const step = keyStep(action, { findOpen: Boolean(this.find), popup: Boolean(this.features.close), edits: Boolean(this.features.edit) });
    if (step === "open-find") this.openFind(cx);
    else if (step === "open-replace" && this.findTarget() === "rows" && this.features.editor) this.replaceFromRows(cx);
    else if (step === "open-replace") this.openFind(cx, { replace: true });
    else if (step === "find-next") this.findKey("next", cx);
    else if (step === "find-previous") this.findKey("previous", cx);
    else if (step === "close-find") this.closeFind(cx);
    else if (step === "close-popup") this.host.escape(cx);
    else if (step === "save") this.save(cx);
    else if (step === "next-change" || step === "prev-change") this.moveToChange(step === "next-change", cx);
    else if (step === "rollback-lines") this.rollbackLines(cx);
  }

  // The editor the find bar finds in: the code view's or a shown source's, else null.
  findEditor() {
    return editable(this.content.state, this.raw) ? this.content.editor ?? null : null;
  }

  // The body editor a body menu works on, and whether it takes edits: the same fact that makes
  // the editor read only (makeEditor). Null while the body shows no editor.
  bodyTarget() {
    const editor = this.findEditor();
    return editor ? { editor, editable: this.features.edit === true } : null;
  }

  // The body's right press, for a host with a body menu (editor-pane.js openBodyMenu); null for
  // one without (a popup). The editor moves its cursor to a right press, so the selection from
  // before it took the press is read first (before, code-view.js pressWatch), and the one handed
  // over is that selection for a press inside it, else the one the press left
  // (editor-clipboard.js pressRange). The text it is of goes with it, for the pick to tell
  // whether it is still that text.
  bodyMenu() {
    if (typeof this.host.openBodyMenu !== "function") return null;
    return {
      before: (event) => {
        this.beforePress = null;
        if (event.button !== "right") return;
        const editor = this.findEditor();
        try {
          if (editor) this.beforePress = { position: event.position, editor, range: editor.selected_range() };
        } catch {}
      },
      press: (event, cx) => {
        const target = this.bodyTarget();
        const before = this.beforePress;
        this.beforePress = null;
        if (!target) return;
        const same = before && before.editor === target.editor
          && before.position.x === event.position.x && before.position.y === event.position.y;
        let after, text;
        try {
          after = target.editor.selected_range();
          text = target.editor.value();
        } catch {
          return;
        }
        const range = pressRange(same ? before.range : null, after);
        if (!range) return;
        this.host.openBodyMenu(this, { ...target, range, text }, event, cx);
      },
    };
  }

  // A body menu's edit (editor-pane.js bodyAction): `range` of `editor` replaced by `text` as
  // typing would, one undo step. Says whether it was done: not when the body holds another
  // editor by now, or the editor refused. The edit is taken as typing here when the editor's
  // change event has not done so by the time replace returns.
  replaceBody(editor, range, text, cx) {
    const content = this.content;
    if (this.findEditor() !== editor) return false;
    try {
      editor.set_selected_range(range);
      editor.replace(text);
    } catch {
      return false;
    }
    if (editor.value() !== shownText(this.edits, content.file, content.text)) this.edited(editor, cx);
    return true;
  }

  // What the find bar finds in now: "editor", "rows" (code rows: a popup's code and sources, a
  // preview past the preview limit), "rendering" (a markdown document drawn, its chunks made),
  // or null (an image, a notice).
  findTarget() {
    if (this.findEditor()) return "editor";
    if (this.rowsShown()) return "rows";
    const content = this.content;
    return content.state === "markdown" && !this.raw && this.document.shown(content.file).doc ? "rendering" : null;
  }

  // What the find bar remembers while the bar is closed: the host's, shared by its views
  // (newFindMemory), or this view's own for a host that keeps none.
  findMemory() {
    return this.host.findMemory ?? (this.ownFindMemory ??= newFindMemory());
  }

  // The bar's query now, as find-query.js queryOf reads it: its text and its options.
  findQuery() {
    return { text: this.find.input.value(), ...this.find.options };
  }

  // The bar's query and options as one value: the last search's matches are taken again only
  // while it is the same.
  queryKey() {
    return JSON.stringify(this.findQuery());
  }

  // Whether the last search that ended found in `source` with the bar's query now, so a step
  // can take its matches without a search.
  foundHolds(source) {
    const find = this.find;
    return !find.searching && find.found?.source === source && find.found.key === this.queryKey();
  }

  // The find key (and the replace key, with `replace`): opens the find bar on the editor's
  // selection when it is one short line, else on the last query, which it selects so typing
  // replaces it, or takes the keyboard back to an open bar. The find key shows the find row
  // alone, the replace key the replace row under it too (replaceShown). Opened on the last
  // query, the bar counts its matches and leaves the selection where it is.
  // With `step` ("next" or "previous", the key of either with the bar closed), the bar opens
  // on the last query alone, the keyboard stays where it is, and the step is taken.
  // With `place` (a range of the editor's text), the bar opens on the last query with that
  // range selected, so the count shows it as the current match (replaceFromRows); with
  // `query` ({ text, options }), on that query rather than the memory's, which becomes it.
  // False when there is nothing to find in (an image, a notice).
  openFind(cx, { replace = false, step = null, place = null, query = null } = {}) {
    const target = this.findTarget();
    if (!target) return false;
    if (this.find) {
      this.showReplace(replace);
      const into = this.replaceShown() && this.find.input.value() ? this.find.replaceInput : this.find.input;
      into.focus();
      this.redraw(cx);
      return true;
    }
    const memory = this.findMemory();
    const editor = this.findEditor();
    const seed = editor && !step && !place ? seedOf(editor.value(), editor.selected_range()) : "";
    const value = seed || (query ? query.text : memory.text);
    memory.text = value;
    if (query) memory.options = { ...query.options };
    const input = InputState.new({ placeholder: this.words()("find.placeholder"), value });
    if (value && !seed) input.set_selected_range({ start: 0, end: value.length });
    input.on("change", (_event, cx) => {
      this.findMemory().text = input.value();
      this.findStep("type", cx);
    });
    input.on("submit", (event, cx) => this.findStep(event?.shift ? "previous" : "next", cx));
    // options, replacement: the bar's own, copied from the memory now. Another tab's bar can
    // change the memory while this one is open, and a search under way here must keep
    // meaning what it meant when it started.
    // searching: the step a search under way lands with (findStep), null when none is.
    // found: { source, key, matches, capped } of the last search that ended, while they still
    // hold: the text searched, the query (queryKey), and every match there (up to MATCH_LIMIT;
    // capped: more may follow).
    // count: what the count says, the matches so far while a search goes on.
    this.find = {
      input, replaceInput: null, replacing: false, target, turns: findTurns({ memory }),
      options: { ...memory.options }, replacement: memory.replacement,
      matches: [], at: -1, count: 0, error: null, searching: null, found: null, marks: null,
      doc: null, searchDoc: null, highlights: null, anchor: null,
    };
    this.showReplace(replace);
    if (place && editor) this.reveal(editor, place, cx);
    if (!step) (this.replaceShown() && value ? this.find.replaceInput : input).focus();
    if (step) this.findStep(step, cx);
    else if (value) this.findStep(seed ? "type" : "count", cx);
    this.redraw(cx);
    return true;
  }

  // The next or previous key: a step in the open bar, or the bar opened on the last query and
  // the step taken (openFind). With no last query it opens the bar as the find key does.
  findKey(step, cx) {
    if (this.find) return this.findStep(step, cx);
    if (!this.findMemory().text) return this.openFind(cx);
    return this.openFind(cx, { step });
  }

  // The replace row is asked for (the replace key) or not (the find key). Its input is made
  // once, holding the replacement the bar opened with; the row shows where replaceShown says.
  showReplace(wanted) {
    const find = this.find;
    if (wanted && !find.replaceInput) {
      const input = newReplaceInput(this.words(), (cx) => this.replaceOne(cx), find.replacement);
      input.on("change", (_event, cx) => {
        this.findMemory().replacement = input.value();
        if (this.find?.error === "malformed") {
          this.find = { ...this.find, error: null };
          this.redraw(cx);
        }
      });
      this.find = { ...this.find, replaceInput: input };
    }
    this.find = { ...this.find, replacing: wanted };
  }

  // Whether the bar shows its replace row: asked for, and finding in the editor of a view that
  // edits. This is what keeps a read-only view's text as it is: replace() changes the text of a
  // read-only editor too (measured).
  replaceShown() {
    const find = this.find;
    return Boolean(find?.replacing && find.replaceInput && find.target === "editor" && this.features.edit === true);
  }

  // An option button: the option flips in this bar, which finds again, and the memory takes
  // that option alone for the bars opened next: the others there may be another tab's later
  // presses.
  toggleOption(name, cx) {
    if (!FIND_OPTIONS.includes(name)) throw new Error(`find option ${JSON.stringify(name)}`);
    const options = { ...this.find.options, [name]: !this.find.options[name] };
    this.find = { ...this.find, options };
    const memory = this.findMemory();
    memory.options = { ...memory.options, [name]: options[name] };
    this.findStep("type", cx);
    this.redraw(cx);
  }

  // A step of the find bar, from the editor's selection (find.js matchIndex):
  //   "type"      the query or an option changed: found again, the match at or after the selection
  //   "next", "previous"
  //   "count"     the text changed: found again, the place shown only while the selection is one
  //   "replace"   the replace row's Replace (replaceAt)
  // Every search runs in the bar's turns (find-turns.js), the only way a pattern is run on the
  // text: they split it into timer turns and stop a pattern that would hold one step. A step
  // over the matches of the text as it is now takes them without a search.
  findStep(step, cx) {
    const find = this.find;
    if (!find) return;
    if (find.target === "rendering") return this.findInRendering(step, cx);
    if (find.target === "rows") return this.findInRows(step, cx);
    const editor = this.findEditor();
    if (!editor) return;
    const source = editor.value();
    if (step !== "type" && this.foundHolds(source)) return this.landEditor(editor, step, cx);
    this.searchEditor(editor, source, step, cx);
  }

  searchEditor(editor, source, step, cx) {
    const find = this.find;
    const key = this.queryKey();
    this.find = { ...find, searching: step };
    find.turns.find(cx, { source, query: this.findQuery(), limit: MATCH_LIMIT }, (event, cx) => this.editorFound(editor, source, key, event, cx));
  }

  // What a search in the editor reports (find-turns.js): the count so far, the matches, or why
  // there are none. Once it ends the step it was started for lands. A refused search leaves no
  // matches to step over, replace or mark, the count it reached aside: the next step searches
  // again.
  editorFound(editor, source, key, event, cx) {
    const find = this.find;
    if (!find || this.findEditor() !== editor) return;
    if (event.kind === "progress") {
      this.find = { ...find, at: -1, count: event.count };
      this.redraw(cx);
      return;
    }
    if (event.kind === "refused") {
      this.find = { ...find, matches: [], at: -1, count: event.count, marks: null, searching: null, found: null };
      this.redraw(cx);
      return;
    }
    if (event.kind !== "done") {
      const empty = event.kind === "empty";
      this.find = { ...find, matches: [], at: -1, count: 0, marks: null, searching: null, found: empty ? { source, key, matches: [], capped: false } : null, error: empty ? null : event.kind };
      this.redraw(cx);
      return;
    }
    const step = find.searching ?? "count";
    this.find = { ...find, searching: null, error: null, found: { source, key, matches: event.matches, capped: event.capped } };
    this.landEditor(editor, step, cx);
  }

  // A step over the matches of the last search, which hold for the editor's text now.
  landEditor(editor, step, cx) {
    if (step === "replace") return this.replaceAt(editor, cx);
    const find = this.find;
    const { source, matches } = find.found;
    const selection = editor.selected_range();
    const at = step === "count" ? matchAt(matches, selection) : matchIndex(matches, selection, step);
    if (at >= 0 && step !== "count") this.reveal(editor, matches[at], cx);
    this.find = { ...find, matches, at, count: matches.length, marks: markShares(source, matches, at) };
    this.redraw(cx);
  }

  // The replace row's replacement for the bar's query now, { pieces, text }: find-query.js
  // replacementOf's, and the text it was read from. Null when there is nothing to replace
  // with: the row is not shown, the query finds nothing or does not compile (a search says
  // why), or the replacement is malformed (the bar says so).
  replacementNow(cx) {
    if (!this.replaceShown()) return null;
    const query = queryOf(this.findQuery());
    if (!query.ok || !query.pattern) {
      this.findStep("type", cx);
      return null;
    }
    const text = this.find.replaceInput.value();
    const replacement = replacementOf(query, text);
    if (replacement.ok) return { pieces: replacement.replacement, text };
    this.find = { ...this.find, error: "malformed" };
    this.redraw(cx);
    return null;
  }

  // Replace, or Enter in the replacement's input: the match the selection is, replaced, then
  // the next one selected. A selection that is no match only moves to the next one.
  replaceOne(cx) {
    if (!this.replacementNow(cx)) return;
    this.findStep("replace", cx);
  }

  // The replace step over the last search's matches. A text that changed since that search
  // began (an edit whose change has not come yet) is not replaced in: the bar counts again.
  // Only a counted match is replaced: a selection past the last one counted (MATCH_LIMIT),
  // a match or not, moves to the next one as any other selection does.
  replaceAt(editor, cx) {
    const replacement = this.replacementNow(cx);
    if (!replacement) return;
    const { source, matches } = this.find.found;
    if (editor.value() !== source) return this.findStep("count", cx);
    const at = matchAt(matches, editor.selected_range());
    if (at >= 0) return this.put(editor, matches[at], replacedText(source, matches[at], replacement.pieces), "next", cx);
    this.landEditor(editor, "next", cx);
  }

  // Replace All: every match, with no limit, found and the span from the first to the last made
  // (find-query.js replaceAllSpan) in the bar's turns, which stop it as slow when a turn is
  // cut; then the span put in at once, one undo step. Nothing is replaced when the text is no
  // longer the one searched.
  replaceAll(cx) {
    const replacement = this.replacementNow(cx);
    if (!replacement) return;
    const editor = this.findEditor();
    const find = this.find;
    const source = editor.value();
    const key = this.queryKey();
    this.find = { ...find, searching: "replace-all" };
    find.turns.find(cx, { source, query: this.findQuery(), replacement: replacement.pieces, replacementText: replacement.text }, (event, cx) => {
      if (event.kind !== "done") return this.editorFound(editor, source, key, event, cx);
      if (!this.find || this.findEditor() !== editor) return;
      this.find = { ...this.find, searching: null };
      const span = event.span;
      if (!span || editor.value() !== source) return this.findStep("count", cx);
      this.put(editor, span, span.text, "count", cx);
    });
  }

  // Puts `text` in place of `range` as typing would, one undo step, as the last thing this
  // step does: replace() redraws a colored editor natively, over half a second for 100 KB
  // (measured on Herdr 0.1.21), and JS run after it in the same step can be cut. The next
  // timer turn takes the edit as typing if the editor's change has not (replaceBody does the
  // same) and finds again, landing with `then`. The change that replace() reports does not
  // count again meanwhile (edited, this.replacing). A refused timer puts nothing in: a cut
  // after replace() would leave the edit untaken and the flag up, so the press does nothing
  // and the next one tries again.
  put(editor, range, text, then, cx) {
    const follow = (cx) => {
      // Herdr can cut this step right after replace() returns, before the line that clears
      // the flag runs; this timer, set before, still comes.
      this.replacing = false;
      if (this.findEditor() !== editor) return;
      const content = this.content;
      if (editor.value() !== shownText(this.edits, content.file, content.text)) this.edited(editor, cx);
      if (this.find) this.findStep(then, cx);
    };
    let later;
    try { later = cx.timer.after(0, follow); } catch { return; }
    this.replacing = true;
    try {
      editor.set_selected_range({ start: range.start, end: range.end });
      editor.replace(text);
    } catch {
      this.replacing = false;
      later.cancel();
      return;
    }
    this.replacing = false;
  }

  // Selects a match in the editor, which scrolls to it. The editor places it by its last
  // layout: none yet for a source that has just come on screen, and wrapped rows away from the
  // view counted before they are drawn. So the same match is selected again once the editor
  // has drawn, and again after that, unless the selection has moved meanwhile.
  reveal(editor, match, cx) {
    const range = { start: match.start, end: match.end };
    editor.set_selected_range(range);
    const again = (cx) => {
      // Another file or a reload meanwhile released this editor, which can't be read then.
      if (this.findEditor() !== editor) return;
      const now = editor.selected_range();
      if (now.start !== range.start || now.end !== range.end) return;
      editor.set_selected_range(range);
      this.redraw(cx);
    };
    for (const ms of REVEAL_AGAIN_MS) cx.timer.after(ms, again);
  }

  // A step in the code rows, over the text they show (code-rows.js source), in the bar's turns
  // as in the editor. The current match the rows last landed on (code-rows.js place) stands
  // for the editor's selection; with none, a step starts from the line at the top of the view.
  findInRows(step, cx) {
    if (!this.rowsShown()) return;
    const find = this.find;
    const source = this.rows.source;
    if (step !== "type" && this.foundHolds(source)) return this.landRows(step, cx);
    const key = this.queryKey();
    this.find = { ...find, searching: step };
    find.turns.find(cx, { source, query: this.findQuery(), limit: MATCH_LIMIT }, (event, cx) => this.rowsFound(source, key, event, cx));
  }

  rowsFound(source, key, event, cx) {
    const find = this.find;
    if (find?.target !== "rows" || !this.rowsShown() || this.rows.source !== source) return;
    if (event.kind === "progress") {
      this.find = { ...find, at: -1, count: event.count };
      this.redraw(cx);
      return;
    }
    // As in the editor (editorFound): nothing left painted, marked or current.
    if (event.kind === "refused") {
      this.rows.clearFound();
      this.find = { ...find, matches: [], at: -1, count: event.count, marks: null, searching: null, found: null };
      this.redraw(cx);
      return;
    }
    if (event.kind !== "done") {
      const empty = event.kind === "empty";
      this.rows.showFound(null, -1);
      this.find = { ...find, matches: [], at: -1, count: 0, marks: null, searching: null, found: empty ? { source, key, matches: [], capped: false } : null, error: empty ? null : event.kind };
      this.redraw(cx);
      return;
    }
    const step = find.searching ?? "count";
    this.find = { ...find, searching: null, error: null, found: { source, key, matches: event.matches, capped: event.capped } };
    this.landRows(step, cx);
  }

  // A step over the matches of the rows' last search. "count" shows no current match. The
  // marks place a match among the rows drawn, which leave out the empty line after a last
  // line break.
  landRows(step, cx) {
    const find = this.find;
    const { source, matches } = find.found;
    let at = -1;
    if (step !== "count") {
      const place = this.rows.place;
      const top = this.rows.topOffset();
      const from = !place ? { start: top, end: top } : step === "type" ? { start: place.start, end: place.start } : place;
      at = matchIndex(matches, from, step);
    }
    this.rows.showFound(matches, at);
    this.find = { ...find, matches, at, count: matches.length, marks: markShares(source, matches, at, MARK_SLICES, this.rows.lines.length) };
    this.redraw(cx);
  }

  // The replace key in an editor pane's code rows (a preview past the preview limit): the tab
  // is pinned and its rows give way to the editor (repaint), as the rows' "edit" does, and the
  // find bar opens there with its replace row on the rows' bar's query and options (the
  // memory's when that bar is closed), the rows' current match selected while it was found
  // with them. Making the editor can run the step past Herdr's limit, which stops it at the JS
  // after that call (showFilled), so the bar opens in a timer set before. A tab that keeps its
  // rows gets the find row alone there.
  replaceFromRows(cx) {
    const file = this.content.file;
    const source = this.rows.source;
    const find = this.find?.target === "rows" ? this.find : null;
    const query = find ? { text: find.input.value(), options: { ...find.options } } : null;
    const match = find && find.at >= 0 && find.found?.key === this.queryKey() ? find.matches[find.at] : null;
    cx.timer.after(0, (cx) => {
      if (this.content.file !== file) return;
      const editor = this.findEditor();
      const place = editor && match && editor.value().slice(match.start, match.end) === source.slice(match.start, match.end) ? match : null;
      // The cursor goes to the match, not to the line the rows showed (repaint's aim).
      if (place) this.aim = null;
      this.openFind(cx, { replace: true, place, query });
    });
    this.host.pin(this, cx);
  }

  // A step in the rendering, over the shown text of each TextView (rendered-find.js), each
  // searched on its own, in the bar's turns as in the editor. "count" finds again with no
  // current match and no scroll.
  findInRendering(step, cx) {
    const doc = this.document.shown(this.content.file).doc;
    if (!doc) return;
    const rendered = renderedTextOf(doc);
    const find = this.find;
    if (step !== "type" && find.doc === doc && this.foundHolds(rendered.text)) return this.landRendering(doc, step, cx);
    const key = this.queryKey();
    this.find = { ...find, searching: step, searchDoc: doc };
    find.turns.find(cx, { source: rendered.texts, query: this.findQuery(), limit: MATCH_LIMIT }, (event, cx) => this.renderingFound(doc, key, event, cx));
  }

  // A refused search ends the search of this document as no matches, shown as found in it
  // (find.doc), so a draw does not start it again (syncDocument): the next step does.
  renderingFound(doc, key, event, cx) {
    const find = this.find;
    if (find?.target !== "rendering" || find.searchDoc !== doc) return;
    if (event.kind === "progress") {
      this.find = { ...find, at: -1, count: event.count };
      this.redraw(cx);
      return;
    }
    const rendered = renderedTextOf(doc);
    if (event.kind === "refused") {
      this.find = { ...find, searching: null, searchDoc: null, found: null };
      this.showInRendering(doc, [], -1, cx, false, event.count);
      return;
    }
    if (event.kind !== "done") {
      const empty = event.kind === "empty";
      this.find = { ...find, searching: null, searchDoc: null, found: empty ? { source: rendered.text, key, matches: [], capped: false } : null, error: empty ? null : event.kind };
      this.showInRendering(doc, [], -1, cx, false);
      return;
    }
    this.find = { ...find, searching: null, searchDoc: null, error: null, found: { source: rendered.text, key, matches: renderedMatches(rendered, event.matches), capped: event.capped } };
    this.landRendering(doc, find.searching ?? "count", cx);
  }

  // A step over the rendering's matches. With no current match the step starts from the block
  // at the top of the view, so typing finds onward from what is being read.
  landRendering(doc, step, cx) {
    const { matches } = this.find.found;
    if (step === "count") return this.showInRendering(doc, matches, -1, cx, false);
    const current = this.find.doc === doc ? this.find.matches[this.find.at] : null;
    let from = current;
    if (!from) {
      const layout = this.layoutOf(doc);
      const start = textStartOf(renderedTextOf(doc), blockAt(layout.heights, layout.head, this.scroll.offset().y));
      from = { start, end: start };
    } else if (step === "type") {
      from = { start: current.start, end: current.start };
    }
    this.showInRendering(doc, matches, matchIndex(matches, from, step), cx);
  }

  // Paints the rendering's matches, and scrolls the current one to the middle of the view.
  // The sizes it is placed by are the last frame's: another document's after an edit in the
  // source and the switch back. So it is placed again once the rendering has drawn and
  // reported its sizes, while the same match is the current one. `count` is what the bar
  // says, the matches' unless a search stopped before it found them all.
  showInRendering(doc, matches, at, cx, scroll = true, count = matches.length) {
    const before = this.find.doc === doc ? this.find.highlights : null;
    const highlights = highlightsOf(matches, at);
    const match = matches[at];
    const anchor = match && scroll ? this.anchorFor(doc, match) : this.find.anchor;
    this.find = { ...this.find, doc, matches, at, count, highlights, anchor };
    this.document.notifyTops(changedTops(renderedTextOf(doc), before, highlights), cx);
    this.redraw(cx);
    if (!match || !scroll) return;
    this.scroll.scroll_to_item(1);
    const again = (cx) => {
      const find = this.find;
      if (find?.target !== "rendering" || find.doc !== doc || find.matches !== matches || find.at !== at) return;
      const placed = this.anchorFor(doc, match);
      if (placed.top === find.anchor?.top && placed.height === find.anchor?.height) return;
      this.find = { ...find, anchor: placed };
      this.redraw(cx);
      this.scroll.scroll_to_item(1);
    };
    for (const ms of REVEAL_AGAIN_MS) cx.timer.after(ms, again);
  }

  // The invisible box that puts `match` in the middle of the view (rendered-find.js anchorOf).
  anchorFor(doc, match) {
    return anchorOf(this.layoutOf(doc), match, { viewport: this.scroll.viewport_size().height, content: this.scroll.content_size().height });
  }

  // The rendering's layout for rendered-find.js, in the pixels a script writes, which the
  // scroll uses: the reported sizes are window pixels, Herdr's zoom times those. `head` is
  // the room above the first block, the column's padding and the title with its margin and
  // the gap after it; the footnotes come last among the heights, with the room above them
  // (markdown-view.js renderMarkdown, renderFootnotes).
  layoutOf(doc) {
    const zoom = Number(settings()?.zoom) || 1;
    const { title, footnotes, heights, items } = this.layout;
    const blocks = Array.from({ length: doc.blocks.length }, (_, index) => (heights[index] ?? 0) / zoom);
    if (doc.footnotes?.length) blocks.push(footnotes / zoom + 8);
    return {
      heights: blocks,
      items: items.map((list) => list?.map((height) => (height ?? 0) / zoom)),
      head: 24 + (this.file ? title / zoom + 4 + 12 : 0),
    };
  }

  // The find bar now finds in what the switch shows: the source's editor or the rendering.
  // The query stays; the matches are found again from the top of the view or the selection.
  retarget(cx) {
    const before = this.find;
    const target = this.findTarget();
    if (!target) return this.closeFind(cx, false);
    if (before.target === "rendering" && before.doc) {
      this.document.notifyTops(changedTops(renderedTextOf(before.doc), before.highlights, null), cx);
    }
    if (before.target === "rows") this.rows?.clearFound();
    this.find = {
      ...before, target, matches: [], at: -1, count: 0, error: null, searching: null, found: null, marks: null,
      doc: null, searchDoc: null, highlights: null, anchor: null,
    };
    before.input.focus();
    this.findStep("type", cx);
  }

  // Counts again after an edit; the place shows only while the selection is still one. A step
  // a search is under way for still lands, unless it is a replace: the text it would replace
  // in has changed.
  recount(cx) {
    const find = this.find;
    if (!find || !this.findEditor()) return;
    this.findStep(KEPT_STEPS.includes(find.searching) ? find.searching : "count", cx);
  }

  // Closes the find bar: its search stops, and the query, the replacement and the options stay
  // in the memory (findMemory). The keyboard goes to the editor, where the occurrence stays
  // selected, or to the viewer from the rendering and the code rows, unless `focus` is false:
  // what it found in is leaving the screen too. No cx: the caller redraws, with a new generation that draws
  // every chunk again.
  closeFind(cx, focus = true) {
    const find = this.find;
    if (!find) return;
    this.find = null;
    find.turns.drop();
    find.input.release();
    find.replaceInput?.release();
    if (cx && find.target === "rendering" && find.doc) {
      this.document.notifyTops(changedTops(renderedTextOf(find.doc), find.highlights, null), cx);
    }
    if (find.target === "rows") this.rows?.clearFound();
    if (focus && find.target === "editor") this.findEditor()?.focus();
    else if (focus) this.focus.focus();
    if (cx) this.redraw(cx);
  }

  // What the find bar shows, and where its clicks go (find-bar.js).
  findBar(tr) {
    const find = this.find;
    const replace = this.replaceShown()
      ? { input: find.replaceInput, onReplace: (cx) => this.replaceOne(cx), onReplaceAll: (cx) => this.replaceAll(cx) }
      : undefined;
    return {
      input: find.input, label: findLabel(find.input.value(), find.count, find.at, tr),
      keys: findKeyLabels(hostWindow()?.platform ?? null),
      options: find.options, onOption: (name, cx) => this.toggleOption(name, cx),
      // The replacement's error goes with its row: hidden, the row says nothing over the count.
      error: find.error === "malformed" && !replace ? null : find.error,
      onPrevious: (cx) => this.findStep("previous", cx),
      onNext: (cx) => this.findStep("next", cx),
      onClose: (cx) => this.closeFind(cx),
      ...(replace ? { replace } : {}),
    };
  }


  toggleRaw(cx) {
    this.raw = !this.raw;
    // The find bar stays and finds in what shows now; the rendering's chunks are made first.
    if (this.find) {
      this.syncDocument(cx);
      this.retarget(cx);
    }
    // The source's editor leaves the screen and takes the keyboard with it; the viewer keeps
    // it, so cmd+S still saves from the rendering. An open find bar keeps it instead.
    if (!this.raw && !this.find) this.focus.focus();
    // An svg edited in the source is drawn from its edited text.
    this.ensurePreview(cx);
    // Counted now: a checkbox pressed in the rendering changed the source with no change event.
    this.countChanges(cx);
    this.redraw(cx);
  }

  // The app this computer opens the file with, as a double click in its file manager would.
  // The header has the button only where the platform has a way (machine.js headerActions).
  openDefaultApp(cx) {
    const way = systemOpen("app", this.file, hostWindow()?.platform ?? null);
    return way ? openWith(way, "app", this.words(), cx) : null;
  }

  // A shell code block's `>_`: into the shell pane below this viewer, which starts in the
  // folder of the conversation that sent the file (else the tab's agent), or in the document's
  // folder when the viewer is alone in a tab of its own (the host's ownTab).
  insertIntoTerminal(command, cx) {
    this.host.shellPane.insert(command, { file: this.file, viewerTab: this.host.ownTab === true, tr: this.words() }, cx);
  }

  revealInFinder(cx) {
    const way = systemOpen("reveal", this.file, hostWindow()?.platform ?? null);
    return way ? openWith(way, "reveal", this.words(), cx) : null;
  }

  // A click on a link in the markdown view. links.js decides; a file on this computer that is
  // not markdown is only shown in Finder, never opened, and announced where there is no Finder
  // (system-open.js linkOpening). On another machine `~` is that machine's
  // home, and a file the viewer cannot show is announced.
  // The home folder's answer acts only while the view still shows that file, is still the
  // pane's active tab, and no other link was followed since (view-life.js stillAsked): a tab
  // closed or left meanwhile opens nothing.
  followLink(url, cx) {
    const ask = askLink(this);
    const access = this.access();
    if (!access.remote) return this.takeLink(linkAction(url, this.file, home(), this.groups), cx);
    cx.spawn(async (cx) => {
      const folder = await access.home().catch(() => null);
      if (!stillAsked(this, ask, this.shownView())) return;
      this.takeLink(linkAction(url, ask.file, folder, this.groups, true), cx);
    });
  }

  // The view its host shows: an editor pane's active tab's (host.active()), or this one in a
  // popup, which shows only it.
  shownView() {
    return typeof this.host.active === "function" ? this.host.active() : this;
  }

  // Carries out linkAction's `step`.
  takeLink(step, cx) {
    if (step.action === "show") {
      this.host.navigate(step.file, cx);
    } else if (step.action === "system" || step.action === "reveal") {
      const way = linkOpening(step, hostWindow()?.platform ?? null);
      if (way.unshown) notify(unshownNotice(way.unshown, this.words()));
      else openWith(way, step.action === "system" ? "address" : "reveal", this.words(), cx);
    } else if (step.action === "unshown") {
      notify(unshownNotice(step.file, this.words()));
    }
  }

  // Keeps the folder watch on the shown file's folder, and starts the slow recheck and the
  // remote check once. Call it again whenever this.file may have changed: it does nothing if
  // the folder is the same. A file in the home folder or the root is not watched, only
  // rechecked (links.js). Another machine's file, or one whose machine is not known yet, has no
  // folder here to watch: the remote check follows it instead.
  watch(cx) {
    if (!this.recheck) {
      this.recheck = cx.timer.every(RECHECK_MS, (cx) => {
        if (this.gone) return;
        this.watch(cx);
        if (this.file) this.load(cx);
      });
    }
    this.remoteTimer(cx);
    const place = this.place();
    const folder = place.remote || place.unlisted ? null : watchedFolder(this.file, home());
    if (folder === this.watched) return;
    this.watched = folder;
    // The earlier folder's watch lets go of its pending call now: it would wait for that
    // folder's next change, which in a quiet folder never comes.
    this.folderWatch?.stop();
    this.folderWatch = null;
    if (!folder) return;
    this.folderWatch = watchSettled(watchFolder, folder, {
      settle: 0,
      wakes: (paths) => touches(paths, this.file),
      wake: (cx) => this.load(cx),
      // The folder cannot be watched (it may be gone). Forget it so the recheck tries again.
      failed: () => {
        this.watched = null;
      },
    }, cx);
  }

  // The remote check's timer: it runs only while the viewer is on another machine or on one not
  // known yet, and the 15-second recheck (watch) starts it again when that begins.
  remoteTimer(cx) {
    if (this.checking) return;
    const place = this.place();
    if (!place.remote && !place.unlisted) return;
    this.checking = true;
    cx.timer.after(REMOTE_CHECK_MS, (cx) => {
      this.checking = false;
      if (this.gone) return;
      this.checkPlace(cx);
      this.checkRemote(cx);
      this.remoteTimer(cx);
    });
  }

  // The shown file is read again at once when its machine is not the one its last read was
  // on: Herdr has listed the viewer's space since, or lists it on another machine.
  checkPlace(cx) {
    if (!this.file) return;
    const now = this.place().unlisted ? UNLISTED : this.access();
    if (now === this.readOn) return;
    this.probed = null;
    this.watch(cx);
    this.load(cx);
    // The change marks follow the machine now shown, though the read may find the same text.
    this.countChanges(cx);
  }

  // The remote check: another machine's shown file is read again only when its mark changes
  // (file-access.js mark, remote-results.js). Being out of reach is a mark too, so losing the
  // machine reads the file into the "can't reach" notice, and getting it back reads it again;
  // a file with unsaved edits is never read over them (load). The first mark of a file is only
  // taken, since showing it has just read it. A check still under way skips its turn.
  checkRemote(cx) {
    const file = this.file;
    const access = this.access();
    if (!file || !access.remote || this.marking) return;
    this.marking = true;
    cx.spawn(async (cx) => {
      let mark;
      if (unavailable(machines(), access.machine)) mark = "unreachable";
      else {
        try {
          mark = await access.mark(file, { timeout: REMOTE_CHECK_TIMEOUT_MS });
        } catch (error) {
          mark = failureOf(error);
        }
      }
      this.marking = false;
      if (file !== this.file || this.gone) return;
      const last = this.marked;
      this.marked = { file, access, mark };
      if (last?.file !== file || last.access !== access || last.mark === mark) return;
      this.probed = null;
      this.load(cx);
    });
  }

  // The image view's width, from its size report.
  setRoom(width, cx) {
    if (width === this.room) return;
    this.room = width;
    this.redraw(cx);
  }

  // Every redraw the viewer asks for goes through here: the markdown rendering's chunk views
  // follow what it shows first (markdown-document.js). They can't be made or changed while
  // drawing, nor from work a render() woke, so this is where they keep up.
  redraw(cx) {
    this.syncDocument(cx);
    cx.notify();
  }

  syncDocument(cx) {
    const want = this.documentWanted();
    if (this.document && want !== undefined) this.document.sync(want, cx);
    // The rendering's text changed under the find bar: its matches are found again, with no
    // current one and no scroll, unless a search of that text is under way.
    const find = this.find;
    if (find?.target === "rendering" && find.doc) {
      const doc = this.document.shown(this.content.file).doc;
      if (doc && doc !== find.doc && doc !== find.searchDoc) this.findInRendering("count", cx);
    }
  }

  // What the markdown rendering shows, as markdown-document.js compares it: null when it is
  // not shown, undefined while the source is, so its views stay for when it is shown again.
  documentWanted() {
    const content = this.content;
    if (content?.state !== "markdown") return null;
    if (this.raw) return undefined;
    return {
      file: content.file, text: shownText(this.edits, content.file, content.text),
      generation: this.generation, cards: this.codeCards.version, lang: this.words().lang,
    };
  }

  // One chunk of the markdown rendering, drawn in the chunk's own view (markdown-document.js).
  // Its clicks run in the chunk's call, so the viewer's work for them goes through the
  // document's post(), which hands it to a call of the viewer's.
  drawChunk(part) {
    const t = theme();
    const find = this.find?.target === "rendering" && this.find.doc === part.doc ? this.find : null;
    return renderChunk(t, {
      blocks: part.blocks, start: part.start, doc: part.doc, generation: part.generation,
      onLink: (url) => this.document.post((cx) => this.followLink(url, cx)),
      takeCard: this.codeCards.drawing(part.from),
      images: this.images.forDocument(part.file),
      onTerminal: this.features.terminal ? (command) => this.document.post((cx) => this.insertIntoTerminal(command, cx)) : null,
      onCheckbox: this.features.checkbox ? (line) => this.document.post((cx) => this.toggleCheckbox(line, cx)) : null,
      tr: this.words(),
      highlights: find?.highlights ?? null,
      marks: this.marksOf(t),
      onBlockSize: (index, height) => {
        this.layout.heights[index] = height;
      },
      onItemSize: (index, item, height) => {
        (this.layout.items[index] ??= [])[item] = height;
      },
    });
  }

  // The find bar's colors: the paint over the rendering's matches, and the marks beside the
  // editor (code-view.js), which are smaller and so more opaque.
  marksOf(t) {
    return { match: tint(t.ansi3, "59"), current: tint(t.accent, "99"), tick: tint(t.ansi3, "cc"), currentTick: tint(t.accent, "ff") };
  }

  // What the header shows, and where its clicks go (header.js); the history, keep beside, new
  // tab and × are the host's.
  // A file whose machine is not known yet has no actions of this Mac either.
  header(tr) {
    const place = this.place();
    const access = accessOf(place.machine);
    return {
      file: this.file,
      home: this.headerHome(access),
      canGoBack: this.host.canGoBack(),
      state: this.content.state,
      raw: this.raw,
      remote: access.remote || Boolean(place.unlisted),
      platform: hostWindow()?.platform ?? null,
      features: this.features,
      conversation: this.host.conversation(),
      diff: this.host.diffShown?.() === true,
      status: draftStatus(statusOf(this.edits, this.file, tr, this.away(access)), this.draftNotice, tr),
      tr,
      onBack: (cx) => this.host.goBack(cx),
      onToggleRaw: (cx) => this.toggleRaw(cx),
      onSave: (cx) => this.save(cx),
      onDiscard: (cx) => this.discard(cx),
      onOverwrite: (cx) => this.overwrite(cx),
      onDiff: (event) => this.host.showDiff(event),
      onBeside: () => this.host.keepBeside(this),
      onNewTab: (cx) => this.host.openTab(this, cx),
      onDefaultApp: (cx) => this.openDefaultApp(cx),
      onFinder: (cx) => this.revealInFinder(cx),
      onClose: () => this.host.closePopup(),
    };
  }

  // The line over a body drawn otherwise than in full: what it is, and the button that changes it.
  renderBar(t, note, label, onPress) {
    return h_flex().w_full().flex_none().gap_2().px_3().py_1().items_center().border_b_1().border_color(t.border).text_size(12)
      .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(note))
      .child(div().id("side-viewer-body-bar").flex_none().px_2().rounded_md().border_1().border_color(t.border).cursor_pointer()
        .text_color(t.foreground).child(label).on_click((_event, cx) => onPress(cx)));
  }

  // The body, by what this.content holds. tr: the viewer's translator (i18n.js).
  // Whether the body is code rows: content given rows (bodyFor) that shows its text, not a
  // popup's markdown or svg drawn as a rendering or a picture.
  rowsShown() {
    return Boolean(this.content.rows && this.rows) && editable(this.content.state, this.raw);
  }

  renderBody(t, tr, cx) {
    const content = this.content;
    // A popup's code and sources: rows, read only, no line over them.
    const rowsFind = this.find?.target === "rows" ? { shares: this.find.marks?.shares ?? [], current: this.find.marks?.current ?? null, colors: this.marksOf(t) } : null;
    if (this.rowsShown() && !this.features.editor) return div().size_full().min_h(0).child(this.rows.render(t, cx, rowsFind));
    // A preview of code past the preview limit: rows, no editor (views.js bodyOf).
    if (this.rowsShown()) {
      const changes = this.changes?.file === content.file ? this.changes.marks : null;
      return v_flex().size_full().min_h(0)
        .child(this.renderBar(t, tr(content.longWords ? "editor.rows.words" : "editor.rows.note"), tr("editor.rows.edit"), (cx) => this.host.pin(this, cx)))
        .child(div().flex_1().min_h(0).w_full().child(this.rows.render(t, cx, rowsFind, changes)));
    }
    // The code view and the markdown and svg sources are the same editable editor; sources
    // wrap their lines (views.js, editorOf).
    if (editable(content.state, this.raw)) {
      const marks = this.find?.target === "editor" ? this.find.marks : null;
      const bar = content.plain ? this.renderBar(t, tr(content.longWords ? "editor.plain.words" : "editor.plain.note"), tr("editor.plain.colors"), (cx) => this.colorsOn(cx)) : null;
      const changes = this.changes?.file === content.file ? this.changes.marks : null;
      return renderCode(t, content, marks && { ...this.marksOf(t), ...marks }, bar, this.bodyMenu(), changes);
    }
    if (content.state === "markdown") {
      const text = shownText(this.edits, content.file, content.text);
      const shown = this.document.shown(content.file);
      // A chunk view Herdr refuses to mount is drawn here instead: slower, but the document
      // still shows whole.
      const chunks = shown.views.map((view, index) => {
        try {
          return div().w_full().min_w(0).child(view);
        } catch {
          return this.drawChunk(this.document.parts[index]);
        }
      });
      const find = this.find?.target === "rendering" && this.find.doc === shown.doc ? this.find : null;
      return renderMarkdown(t, {
        file: this.file, home: this.headerHome(this.access()), empty: rendersEmpty(text), chunks, doc: shown.doc,
        generation: shown.generation, onLink: (url, cx) => this.followLink(url, cx), tr,
        scroll: this.scroll, anchor: find?.anchor ?? null, highlights: find?.highlights ?? null, marks: this.marksOf(t),
        onTitleSize: (height) => {
          this.layout.title = height;
        },
        onFootnotesSize: (height) => {
          this.layout.footnotes = height;
        },
      });
    }
    if (content.state === "image" || content.state === "svg") {
      // An svg draws its disk copy, or the preview of its unsaved edits (svg-preview.js).
      // With no text yet, the notice says it is empty; the source is a click away.
      const text = content.state === "svg" ? shownText(this.edits, content.file, content.text) : null;
      if (content.state === "svg" && rendersEmpty(text)) return renderNotice(t, "empty", tr);
      const picture = content.state === "svg" ? pictureOf(content, text, this.preview) : content;
      if (!picture) return renderNotice(t, "loading", tr);
      if (!picture.path) return renderNotice(t, "unreadable", tr);
      return renderImage(t, { content: picture, room: this.room, onRoom: (width, cx) => this.setRoom(width, cx) });
    }
    // The whole content, so the "can't reach" notice can name its machine (document.js).
    return renderNotice(t, content, tr);
  }

  render(cx) {
    const t = theme();
    const tr = this.words();
    const root = v_flex().id("side-viewer").size_full().min_h(0).bg(t.background).text_color(t.foreground)
      .key_context(EDITOR_CONTEXT).track_focus(this.focus).on_key_down((event, cx) => this.keyDown(event, cx));
    // No handler passes its action on (editor-keys.js keyStep). Enter and shift-Enter in the
    // find bar are the input's submit (openFind). The find bar keeps the rollback key pressed in
    // its fields: it would change the file's lines while the person types elsewhere.
    return Object.values(EDITOR_ACTIONS).reduce((el, action) => el.on_action(action, (_event, cx) => this.keyAction(action, cx)), root)
      .child(renderHeader(t, this.header(tr)))
      .when(this.orphanShown(), (el) => el.child(this.renderOrphan(t, tr)))
      .when(Boolean(this.find), (el) => el.child(renderFindBar(t, this.findBar(tr), tr).on_action(EDITOR_ACTIONS.rollbackLines, () => {})))
      .child(this.renderBody(t, tr, cx));
  }
}
