// Side viewer: shows one file in a pane beside the conversation. A cmd-click (link.js) or
// the path picker opens a file through open-beside.js: in the side viewer of the conversation's
// tab, else in a viewer popup, a copy of this view that Herdr shows above the window with the
// props of viewer-popup.js popupProps.
// This file holds the viewer's state and most of its talk with Herdr: reading, saving,
// taking open requests (request.js), watching and viewer tabs. The shown file is read on the
// machine of the viewer's space (machine.js) through file-access.js. Two parts that keep their
// own state and call Herdr themselves sit beside it: shell-pane.js (a shell code block's `>_`)
// and markdown-image-loader.js (the document's image copies). Drawing is in header.js,
// code-card.js and the views' modules (markdown-view.js, code-view.js,
// image-view.js, notice-view.js), which get what to show and callbacks from here.
// The decisions live in modules without Herdr imports, each with its own tests: document.js,
// views.js, image-copies.js, svg-preview.js, history.js, request.js, links.js,
// edit-state.js, viewer-tab.js, viewer-popup.js, open-file.js, checkbox.js,
// markdown-blocks.js, code-blocks.js, markdown-images.js, terminal-insert.js,
// sent-conversation.js, machine.js, remote-results.js and file-probe.js.
import { div } from "gpui-kit";
import { v_flex, EditorState, InputState, ScrollHandle } from "gpui-base";
import { props, readTextFile, writeTextFile, nextCommand, home, appHome, theme, settings, exec, watchFolder, run, spaces, focused, panes, notify, shared, setShared, machines, closeOverlay, window as hostWindow } from "herdr";
// Herdr's built-in module: an image's size is read from its bytes, which readTextFile cannot give.
import * as fs from "fs/promises";
import { contentOf, failedContentOf } from "../../../core/domain/document.js";
import { failureOf, unavailable } from "../../../core/ports/remote-results.js";
import { readProbe, PROBE } from "../../../core/app/file-probe.js";
import { viewOf, textViewOf, editedViewOf, blockerOf, showsLoading, refreshOf, waitsForRead, settledProbe, sameProbe, editable, editorOf, imageState, editedContentOf, blankSvg, sourceOnlySvg, rendersEmpty } from "../../../core/domain/views.js";
import { noEdits, typed, unsaved, shownText, saveOf, saved, diskRead, statusOf, discarded, overwritten, startSave, takeEdit, putEdit, checkboxToggled, writeFailed } from "../../../core/domain/edit-state.js";
import { handoffFile, handoffId, handoffText, handoffFrom, tabProps, viewerTabOf, tabName, placeAfter, placeTab, ownTab, unplacedNotice } from "../../../core/app/viewer-tab.js";
import { toggleCheckbox } from "../../../core/domain/checkbox.js";
import { kindOf, copyName, sizeOf, staleCopies, olderCopies, FOLDER, LIST } from "../../../core/app/image-copies.js";
import { PREVIEW_FOLDER, previewName, pictureOf } from "../../../core/app/svg-preview.js";
import { start, open, back, canGoBack } from "../../../core/domain/history.js";
import { takeRequest } from "../../../core/app/request.js";
import { watchedFolder, linkAction, touches, unshownNotice } from "../../../core/domain/links.js";
import { renderHeader } from "./header.js";
import { renderMarkdown, renderChunk } from "./markdown-view.js";
import { MarkdownDocument } from "./markdown-document.js";
import { parseMemo, parsedOf } from "../logic/markdown-chunks.js";
import { CodeCards } from "./code-card.js";
import { ShellPane } from "../../out/shell-pane.js";
import { renderCode } from "./code-view.js";
import { renderFindBar } from "./find-bar.js";
import { markShares, findMatches, matchIndex, matchAt, findLabel, seedOf } from "../logic/find.js";
import { renderedTextOf, findRendered, highlightsOf, changedTops, blockAt, textStartOf, anchorOf } from "../logic/rendered-find.js";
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
import { openBeside } from "../../out/open-beside.js";
import { paneRecords } from "../../out/pane-records.js";
import { popupOf, popupExits, popupFailedNotice, featuresOf, POPUP_KEY, popupToClose } from "../../../core/app/viewer-popup.js";
import { CONVERSATIONS_KEY, OPENINGS_KEY, afterStart, afterRequest } from "../../../core/app/sent-conversation.js";
import { PathPicker } from "../picker/picker-view.js";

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

// Sets shared state `key` only when `after` differs from `before`: setting it draws every mod again.
function setChanged(key, before, after) {
  if (JSON.stringify(after) !== JSON.stringify(before)) setShared(key, after);
}

// The find bar's keys: cmd-F opens it and Esc closes it. The code editor and the bar's input
// bind keys under their own key context, "Input", and keep them from the viewer's
// on_key_down; a binding under the same context that is made later wins over theirs. Herdr
// closes a popup on Esc before on_key_down hears it, so Esc is bound here too and goes on
// to the editor and Herdr when the bar is shut. The root's bindings answer when the viewer
// itself holds the keyboard. The keymap is the app's: bound once per load of this module.
const FIND_ACTION = "side_viewer_find";
// When the find bar places its current match again, after the next frames, by an up-to-date
// layout: the editor's selection (reveal) and the rendering's box (showInRendering).
const REVEAL_AGAIN_MS = [50, 200];
const CLOSE_FIND_ACTION = "side_viewer_close_find";
const FIND_KEYS = ["SideViewer", "SideViewer > Input"].flatMap((context) => [
  { keystroke: "cmd-f", action: FIND_ACTION, context },
  { keystroke: "escape", action: CLOSE_FIND_ACTION, context },
]);
let findKeysBound = false;

// A theme color as the paint behind a find match: its #rrggbb with `alpha` (two hex digits).
const tint = (color, alpha) => `${/^#[0-9a-fA-F]{6}/.test(color ?? "") ? color.slice(0, 7) : "#808080"}${alpha}`;

export default class SideViewer {
  init(given, cx) {
    // A viewer popup (viewer-popup.js) is a viewer above the window, closed with
    // closeOverlay(props().overlay). Any other copy Herdr shows as an overlay is the path
    // picker (picker-view.js), opened by mod.open (the mod.json overlay), not a viewer:
    // it takes no requests, since it would answer them itself, and reads no file.
    this.popup = popupOf(props()) ?? popupOf(given);
    if (!this.popup && (props()?.overlay ?? given?.overlay)) {
      this.picker = new PathPicker({ open: (pick, cx) => this.openPicked(pick, cx), tr: this.words() }, cx);
      this.askLang(cx, 0);
      return;
    }
    // A popup's keep beside, new tab, × and Esc, one at a time (viewer-popup.js popupExits).
    if (this.popup) {
      this.exits = popupExits({ run, spaces, focused, panes, notify, close: () => closeOverlay(props().overlay), words: () => this.words() });
    }
    this.file = null;
    this.visits = start();
    // The id of the last open request this copy took (request.js).
    this.answered = null;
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
    // Whether this copy has already deleted the old image copies.
    this.swept = false;
    // Whether the markdown or svg view shows the source.
    this.raw = false;
    // The find bar, while it is open: { input, target, matches, at }, and for the rendering
    // also { doc, highlights, anchor } (find.js, rendered-find.js). `target` is "editor" (the
    // code view's or a source's) or "rendering" (the markdown rendering).
    this.find = null;
    // The markdown rendering's scroll, and its layout as its parts report it, in window
    // pixels: the title's and the footnotes' heights, each document block's, and each item's
    // of a list that is one. The find bar scrolls by them (layoutOf).
    this.scroll = ScrollHandle.new();
    this.layout = { title: 0, footnotes: 0, heights: [], items: [] };
    // The last preview of an edited svg (svg-preview.js), and the text being written as one.
    this.preview = null;
    this.previewing = null;
    this.rechecking = false;
    // The folder being watched, and a count that stops the loop of an earlier folder.
    this.watched = null;
    this.watchTurn = 0;
    // The remote check (checkRemote): whether its timer runs, whether a check is under way,
    // and the last mark it took, as { file, access, mark }.
    this.checking = false;
    this.marking = false;
    this.marked = null;
    // What the last read was on: its file access, or UNLISTED (checkPlace).
    this.readOn = null;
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
    // The parse of the last texts shown, shared by the drawing, the code cards and the image
    // copies, so each text is parsed once and never while drawing (markdown-chunks.js).
    this.parses = parseMemo();
    const parse = (text) => parsedOf(this.parses, text);
    // The markdown view's code block cards and their editor state (code-card.js).
    this.codeCards = new CodeCards(parse);
    // The markdown rendering's chunk views (markdown-document.js).
    this.document = new MarkdownDocument({ parse, draw: (part) => this.drawChunk(part), ring: () => run(`${MOD}.click`) });
    // The shell pane a shell code block's `>_` puts its command into (shell-pane.js).
    this.shellPane = new ShellPane();
    // The viewer's own keyboard target: cmd+S is heard on the root that tracks it, whether
    // it or the editor inside it holds the keyboard.
    this.focus = cx.focus_handle();
    if (!findKeysBound) {
      cx.bind_keys(FIND_KEYS);
      findKeysBound = true;
    }
    // A popup takes the keyboard as it shows, so cmd-F finds before a click inside it.
    if (this.popup) this.focus.focus();
    // Copies of the images inside the shown markdown document (markdown-image-loader.js).
    this.images = new MarkdownImages({
      sweep: () => this.sweep(), dropOlder: (path) => this.dropOlder(path), access: () => this.access(), parse,
      changed: (image, cx) => this.document.imageChanged(image, cx),
    });
    // Whether this copy is a viewer tab, a tab whose only pane is it (viewer-tab.js), rather
    // than a viewer beside a conversation. Its props say so, and they never change.
    const tab = viewerTabOf(props()) ?? viewerTabOf(given);
    this.viewerTab = Boolean(tab);
    // What this kind of viewer can do (viewer-popup.js featuresOf): a popup only reads.
    this.features = featuresOf({ ...given, ...props() });
    // The space value its opener gave (machine.js), which never changes. Without one the
    // viewer is on this Mac.
    this.space = props()?.space ?? given?.space ?? null;
    // A viewer split off a conversation carries its opening (viewer-popup.js besideSplit). Only
    // the first start of that opening changes the sent conversation (sent-conversation.js
    // takeOpening), however often this copy starts again. A popup carries none and leaves
    // the sent conversation alone.
    if (!this.popup) this.takeOpened(given);
    else this.replacePopup(given);
    // A viewer tab starts with an empty history, as every new copy does: back only returns
    // to files opened in this tab.
    this.show(given?.file ?? props()?.file, cx);
    if (tab?.handoff) this.receive(tab.handoff, cx);
    this.watch(cx);
    this.listen(cx);
    this.askLang(cx, 0);
  }

  // A new viewer tab taking the unsaved edits its opener handed over (viewer-tab.js). The
  // file's read may already be on screen, so the editor is brought up to the edits, and the
  // file is read again to compare the disk with the text the edits started from.
  receive(id, cx) {
    const path = `${appHome()}/data/${MOD}/${handoffFile(id)}`;
    cx.spawn(async (cx) => {
      const text = await readTextFile(path).catch(() => null);
      exec("rm", ["-f", path]).catch(() => null);
      const handoff = handoffFrom(text, { id, now: Date.now() });
      if (!handoff?.edit) return;
      this.edits = putEdit(this.edits, handoff.file, handoff.edit);
      const content = this.content;
      if (content.file === handoff.file && content.editor) {
        const shown = shownText(this.edits, content.file, content.text);
        if (content.editor.value() !== shown) content.editor.set_value(shown);
      }
      this.ensurePreview(cx);
      this.generation++;
      if (content.file === handoff.file) this.renderingFollows(cx);
      this.probed = null;
      this.load(cx);
      this.redraw(cx);
    });
  }

  // "Open in a new tab": a tab whose only pane is a viewer of this file, right after the tab
  // this viewer is in, and shown. The same file opens a new tab every time. Unsaved edits go
  // with it through a handoff file, and this viewer goes back to the disk text; when the
  // handoff cannot be written they stay here and the tab opens on the disk text.
  openTab(cx) {
    const file = this.file;
    if (!file) return;
    if (this.popup) {
      const placing = this.exits.toTab(file, this.space);
      if (placing) cx.spawn((cx) => placing((ms) => cx.sleep(ms)));
      return;
    }
    // Taken now, while the click is handled: focused() is this viewer's tab.
    const before = spaces();
    const place = placeAfter(before, focused());
    const { edit } = takeEdit(this.edits, file);
    cx.spawn(async (cx) => {
      const folder = `${appHome()}/data/${MOD}`;
      let handoff = null;
      if (edit) {
        const id = handoffId(Date.now(), Math.random());
        try {
          await exec("mkdir", ["-p", folder]);
          await writeTextFile(`${folder}/${handoffFile(id)}`, handoffText({ id, file, edit, now: Date.now() }), null);
          handoff = id;
        } catch {}
      }
      try {
        run("tab.new", {
          name: tabName(file), ...(place ? { space: place.space } : {}),
          mod: MOD, props: tabProps({ file, handoff, space: this.space }),
        });
      } catch {
        if (handoff) exec("rm", ["-f", `${folder}/${handoffFile(handoff)}`]).catch(() => null);
        return;
      }
      if (handoff) this.handedOff(file, cx);
      // A tab Herdr refused to move or show is still open, with no notification: moved
      // already when only tab.select was refused, else where Herdr put it.
      const placed = place ? await placeTab({ spaces, run, sleep: (ms) => cx.sleep(ms) }, { before, place }) : null;
      if (placed === "missing") notify(unplacedNotice(file, this.words()));
      this.redraw(cx);
    });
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

  // The edits of `file` went to a viewer tab: this viewer shows the disk text again.
  handedOff(file, cx) {
    this.edits = takeEdit(this.edits, file).edits;
    const content = this.content;
    if (content.file === file && content.editor && content.editor.value() !== content.text) {
      content.editor.set_value(content.text);
    }
    if (content.state === "markdown") this.generation++;
    if (content.file === file) this.renderingFollows(cx);
    this.probed = null;
    this.load(cx);
  }

  // An open find bar counts again in the text now in the editor: set_value is not seen to
  // report a "change" (edited), so whatever puts text in with it, or swaps the editor, calls
  // this, through renderingFollows or itself.
  findFollows(cx) {
    if (this.find?.input.value()) this.recount(cx);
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

  // A viewer tab's name follows the shown file: after a link, back, and an open request.
  // Not at the start, where tab.new already named it and the shown tab may still be the
  // opener's.
  nameTab() {
    if (!this.viewerTab || !this.file) return;
    const id = ownTab(focused(), panes(), paneRecords());
    if (!id) return;
    try {
      run("tab.rename", { id, name: tabName(this.file) });
    } catch {}
  }

  // Taking files from open-beside.js while this copy is showing: `<mod>.show` (MOD) wakes it, and
  // the request waits in the data folder (request.js). Only a request for this viewer's space
  // is taken, since a file on another machine than the space's is not one it can show.
  listen(cx) {
    const files = {
      read: (path) => readTextFile(path),
      create: (path, text) => writeTextFile(path, text, null),
    };
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        // pane.go gave this copy the keyboard (mod.json "focusable"), or a popup over it closed.
        if (command === "focus") {
          this.focus.focus();
          continue;
        }
        // A click inside the markdown rendering's chunks (markdown-document.js): every showing
        // copy hears it, and only the one with clicks waiting has work.
        if (command === "click") {
          this.document.act(cx);
          continue;
        }
        // A popup takes no request: the side viewer of a tab does (featuresOf).
        if (command !== "show" || !this.features.requests) continue;
        const folder = `${appHome()}/data/${MOD}`;
        const request = await takeRequest(files, { folder, answered: this.answered, now: Date.now(), space: this.space, spaces: spaces() });
        if (!request) continue;
        this.answered = request.id;
        this.keepSent(request.conversation);
        this.show(request.file, cx);
        this.nameTab();
        this.watch(cx);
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

  // Changing the shown file. Every way of opening a file ends here, and it is the only place
  // that adds to the visit history.
  show(file, cx) {
    this.visits = open(this.visits, file);
    // Another file starts in the rendered view.
    if (this.visits.file !== this.file) this.raw = false;
    this.file = this.visits.file;
    this.load(cx);
  }

  // Returning to the file before this one. Not through show(), which would add the file
  // being left to the history again.
  goBack(cx) {
    if (!canGoBack(this.visits)) return;
    this.visits = back(this.visits);
    this.raw = false;
    this.file = this.visits.file;
    this.load(cx);
    this.nameTab();
    this.watch(cx);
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
    if (opened) this.setContent({ state: "loading" }, cx);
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
    this.readOn = this.access();
    this.learnHome(this.readOn, cx);
    cx.spawn(async (cx) => {
      let result;
      try {
        result = await this.read(file, opened ? null : this.probed);
      } catch (error) {
        // Another machine may refuse because it is out of reach or is a Windows machine,
        // which says so instead of "can't read" (remote-results.js).
        const access = this.access();
        const content = access.remote ? failedContentOf(failureOf(error), access.machine) : { state: "unreadable" };
        result = { content, probe: null };
      }
      // Another file was opened meanwhile, and its own read is under way.
      if (turn !== this.reads) return;
      this.reading = null;
      this.probed = result.probe;
      // A file with unsaved edits is not read again over them: a changed or deleted file
      // shows in the header's status instead (edit-state.js). Only a screen without its editor takes the read,
      // and a notice there gives way to the editor of the edits (views.js, editedContentOf).
      const read = diskRead(this.edits, file, result.text);
      this.edits = read.edits;
      const shown = this.content.file === file && this.content.editor;
      const content = read.step === "keep"
        ? editedContentOf(file, result.content, editedViewOf(file, this.groups), this.edits[file]?.disk)
        : result.content;
      if (result.content === null || read.step === "show" || !shown) this.apply(file, content, cx);
      else this.redraw(cx);
      if (this.again) this.load(cx);
    });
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
      ? { state: shown.state, text: shown.text, language: shown.language }
      : null);
    if (!next) return;
    const syntax = this.syntax();
    if (editorOf(next.state)) next.theme = Object.values(syntax).join(" ");
    const step = refreshOf(shown, next);
    if (step === "keep") return;
    if (step === "recolor") {
      const old = shown.editor;
      shown.theme = next.theme;
      shown.editor = this.makeEditor(shown, syntax, editorOf(shown.state));
      old.release();
      this.findFollows(cx);
      this.redraw(cx);
      return;
    }
    if (step === "retext") {
      shown.text = next.text;
      if (next.state === "svg") Object.assign(shown, { path: next.path, size: next.size });
      const text = shownText(this.edits, shown.file, next.text);
      if (shown.editor.value() !== text) shown.editor.set_value(text);
      this.findFollows(cx);
      this.redraw(cx);
      return;
    }
    next.file = file;
    // Editor state cannot be created while drawing, so it is made here, once the text is in.
    const options = editorOf(next.state);
    if (options) next.editor = this.makeEditor(next, syntax, options);
    this.setContent(next, cx);
  }

  // Makes the code cards' editor state for the markdown `content` of `file` shows, with its
  // unsaved edits; any other content leaves no cards. Editor state cannot be made while
  // drawing, so this runs after a read and on an edit.
  prepareCards(file, content, cx) {
    const text = content.state === "markdown" ? shownText(this.edits, file, content.text) : "";
    const font = settings()?.font_family;
    const look = { syntax: this.syntax(), font: typeof font === "string" && font ? font : null };
    if (this.codeCards.prepare(text, look)) this.redraw(cx);
  }

  // Replacing this.content. The code view's editor state is released when it goes, and the
  // generation moves on so the markdown element draws the new text.
  setContent(content, cx) {
    // The bar finds in the editor or the rendering that goes with the old content.
    this.closeFind(null, false);
    // Another file starts at the top; the rendering's scroll is kept in this.scroll.
    if (content.file !== this.content?.file) this.scroll.scroll_to_item(0);
    this.content?.editor?.release();
    this.content = content;
    this.generation++;
    this.redraw(cx);
    if (content.state === "markdown") this.images.prepare(content.file, shownText(this.edits, content.file, content.text), true, cx);
    this.ensurePreview(cx);
  }

  // What to show for a file, as { content, probe, text }: the view's content or the state of a
  // notice, what to remember of the file's size and time for the next read, and the text found
  // on disk (null: the file is gone; undefined: not read). The size is asked first, so a file
  // too large to draw is never read. `known` is what the last read remembered: text that still
  // has that size and time is not read again (content: null).
  async read(file, known) {
    const listed = viewOf(file, await this.listed());
    const access = this.access();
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
        return { content: text === null ? { state: "missing" } : sourceOnlySvg(text), probe: null, text };
      }
      const content = await this.readImage(access, file, probe);
      return { content, probe: null, text: content.text };
    }
    if (sameProbe(known, file, probe)) return { content: null, probe: known };
    const remembered = settledProbe(file, probe, Math.floor(Date.now() / 1000));
    const blocker = blockerOf(found, probe, file);
    if (blocker) {
      return { content: { state: blocker }, probe: remembered, text: blocker === "missing" ? null : undefined };
    }
    const text = await access.read(file);
    return { content: contentOf(file, text, found), probe: remembered, text };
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
  // if it has any. `options` comes from views.js (editorOf). A language of null, or one the
  // editor does not know, draws as plain text.
  makeEditor(content, syntax, options) {
    const font = settings()?.font_family;
    const editor = EditorState.new({
      value: shownText(this.edits, content.file, content.text), ...options, readonly: !this.features.edit,
      ...(content.language ? { language: content.language } : {}),
      ...(typeof font === "string" && font ? { font_family: font } : {}),
      syntax,
    });
    editor.on("change", (_event, cx) => this.edited(editor, cx));
    return editor;
  }

  // The editor's text changed by typing. Text put in with set_value is followed by its
  // caller (renderingFollows). An editor that is no longer on screen is ignored: its content
  // has been replaced.
  edited(editor, cx) {
    const content = this.content;
    if (content.editor !== editor) return;
    const was = unsaved(this.edits, content.file);
    this.edits = typed(this.edits, content.file, content.text, editor.value());
    // The rendering draws the edited text, and the markdown element needs a new id for it.
    if (content.state === "markdown") this.generation++;
    if (content.state === "markdown") this.prepareCards(content.file, content, cx);
    if (content.state === "markdown") this.images.prepare(content.file, editor.value(), false, cx);
    if (unsaved(this.edits, content.file) !== was) this.redraw(cx);
    // The occurrences moved with the edit, so the bar counts again.
    if (this.find?.target === "editor" && this.find.input.value()) this.recount(cx);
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
          this.edits = outcome.failure
            ? writeFailed(this.edits, request.path, outcome.failure, access.machine)
            : diskRead(this.edits, request.path, outcome.disk).edits;
        }
      } finally {
        this.saving = false;
        this.redraw(cx);
        this.takeClicks(cx);
        this.takeSaves(cx);
      }
    });
    return true;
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
    // The source's editor holds the same text, for when it is shown.
    if (content.editor && content.editor.value() !== text) content.editor.set_value(text);
    this.generation++;
    this.prepareCards(file, content, cx);
    this.images.prepare(file, text, false, cx);
    if (click.write) this.save(cx);
    this.redraw(cx);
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
  }

  // Keys reach here while the viewer or the editor inside it holds the keyboard.
  keyDown(event, cx) {
    // Herdr's Esc closes the top dialog, but the editor of the source or the code view may
    // keep the key from it, so a popup closes itself as well.
    if (this.popup && event.key === "escape") {
      this.closePopup();
      cx.stop_propagation();
      return;
    }
    if (this.features.edit && event.keystroke === "cmd-s" && this.save(cx)) cx.stop_propagation();
  }

  // The editor the find bar finds in: the code view's or a shown source's, else null.
  findEditor() {
    return editable(this.content.state, this.raw) ? this.content.editor ?? null : null;
  }

  // What the find bar finds in now: "editor", "rendering" (a markdown document drawn, its
  // chunks made), or null (an image, a notice).
  findTarget() {
    if (this.findEditor()) return "editor";
    const content = this.content;
    return content.state === "markdown" && !this.raw && this.document.shown(content.file).doc ? "rendering" : null;
  }

  // cmd-F: opens the find bar, or takes the keyboard back to it. The editor's selection seeds
  // the query when it is one short line. False when there is nothing to find in (an image, a
  // notice), so the key goes on.
  openFind(cx) {
    const target = this.findTarget();
    if (!target) return false;
    if (this.find) {
      this.find.input.focus();
      return true;
    }
    const editor = this.findEditor();
    const seed = editor ? seedOf(editor.value(), editor.selected_range()) : "";
    const input = InputState.new({ placeholder: this.words()("find.placeholder"), value: seed });
    input.on("change", (_event, cx) => this.findStep("type", cx));
    input.on("submit", (event, cx) => this.findStep(event?.shift ? "previous" : "next", cx));
    this.find = { input, target, matches: [], at: -1, doc: null, highlights: null, anchor: null };
    input.focus();
    if (seed) this.findStep("type", cx);
    this.redraw(cx);
    return true;
  }

  // Selects the occurrence a step lands on (find.js matchIndex), from the editor's selection.
  findStep(step, cx) {
    if (this.find?.target === "rendering") return this.findInRendering(step, cx);
    const editor = this.findEditor();
    if (!this.find || !editor) return;
    const text = editor.value();
    const matches = findMatches(text, this.find.input.value());
    const at = matchIndex(matches, editor.selected_range(), step);
    if (at >= 0) this.reveal(editor, matches[at], cx);
    this.find = { ...this.find, matches, at, marks: markShares(text, matches, at) };
    this.redraw(cx);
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

  // A step in the rendering. With no current match the step starts from the block at the top of
  // the view, so typing finds onward from what is being read.
  findInRendering(step, cx) {
    const doc = this.document.shown(this.content.file).doc;
    if (!doc) return;
    const rendered = renderedTextOf(doc);
    const matches = findRendered(rendered, this.find.input.value());
    const current = this.find.doc === doc ? this.find.matches[this.find.at] : null;
    let from = current;
    if (!from) {
      const layout = this.layoutOf(doc);
      const start = textStartOf(rendered, blockAt(layout.heights, layout.head, this.scroll.offset().y));
      from = { start, end: start };
    } else if (step === "type") {
      from = { start: current.start, end: current.start };
    }
    this.showInRendering(doc, matches, matchIndex(matches, from, step), cx);
  }

  // Paints the rendering's matches, and scrolls the current one to the middle of the view.
  // The sizes it is placed by are the last frame's: another document's after an edit in the
  // source and the switch back. So it is placed again once the rendering has drawn and
  // reported its sizes, while the same match is the current one.
  showInRendering(doc, matches, at, cx, scroll = true) {
    const before = this.find.doc === doc ? this.find.highlights : null;
    const highlights = highlightsOf(matches, at);
    const match = matches[at];
    const anchor = match && scroll ? this.anchorFor(doc, match) : this.find.anchor;
    this.find = { ...this.find, doc, matches, at, highlights, anchor };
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
    this.find = { ...before, target, matches: [], at: -1, doc: null, highlights: null, anchor: null, marks: null };
    before.input.focus();
    this.findStep("type", cx);
  }

  // Counts again after an edit; the place shows only while the selection is still one.
  recount(cx) {
    const editor = this.findEditor();
    if (!this.find || !editor) return;
    const text = editor.value();
    const matches = findMatches(text, this.find.input.value());
    const at = matchAt(matches, editor.selected_range());
    this.find = { ...this.find, matches, at, marks: markShares(text, matches, at) };
    this.redraw(cx);
  }

  // Closes the find bar. The keyboard goes to the editor, where the occurrence stays
  // selected, or to the viewer from the rendering, unless `focus` is false: what it found in
  // is leaving the screen too. No cx: the caller redraws, with a new generation that draws
  // every chunk again.
  closeFind(cx, focus = true) {
    const find = this.find;
    if (!find) return;
    this.find = null;
    find.input.release();
    if (cx && find.target === "rendering" && find.doc) {
      this.document.notifyTops(changedTops(renderedTextOf(find.doc), find.highlights, null), cx);
    }
    if (focus && find.target === "rendering") this.focus.focus();
    else if (focus) this.findEditor()?.focus();
    if (cx) this.redraw(cx);
  }

  // What the find bar shows, and where its clicks go (find-bar.js).
  findBar(tr) {
    const { input, matches, at } = this.find;
    return {
      input, label: findLabel(input.value(), matches, at, tr),
      onPrevious: (cx) => this.findStep("previous", cx),
      onNext: (cx) => this.findStep("next", cx),
      onClose: (cx) => this.closeFind(cx),
    };
  }

  // A viewer popup's keep beside. A conversation pane found gone stays gone, so the popup
  // forgets it and the header drops keep beside (viewer-popup.js popupExits keepBeside).
  keepBeside() {
    if (this.exits?.keepBeside(this.popup, this.file) === "gone") this.popup = { ...this.popup, conversation: null };
  }

  // The header's ×, and Esc, on a viewer popup.
  closePopup() {
    this.exits?.close();
  }

  // Herdr's last call to a copy that goes. A viewer popup that a click beside it or the next
  // popup closed while its new tab was being placed places that tab now, or says it could not,
  // as when the user is on another tab by then (viewer-popup.js closed()): the placing task is
  // cancelled after this.
  async close(cx) {
    await this.exits?.closed((ms) => cx.sleep(ms));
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
  // folder when the viewer is a tab of its own.
  insertIntoTerminal(command, cx) {
    this.shellPane.insert(command, { file: this.file, viewerTab: this.viewerTab === true, tr: this.words() }, cx);
  }

  revealInFinder(cx) {
    const way = systemOpen("reveal", this.file, hostWindow()?.platform ?? null);
    return way ? openWith(way, "reveal", this.words(), cx) : null;
  }

  // A click on a link in the markdown view. links.js decides; a file on this computer that is
  // not markdown is only shown in Finder, never opened, and announced where there is no Finder
  // (system-open.js linkOpening). On another machine `~` is that machine's
  // home, and a file the viewer cannot show is announced.
  followLink(url, cx) {
    const access = this.access();
    if (!access.remote) return this.takeLink(linkAction(url, this.file, home(), this.groups), cx);
    const file = this.file;
    cx.spawn(async (cx) => {
      const folder = await access.home().catch(() => null);
      this.takeLink(linkAction(url, file, folder, this.groups, true), cx);
    });
  }

  // Carries out linkAction's `step`.
  takeLink(step, cx) {
    if (step.action === "show") {
      this.show(step.file, cx);
      this.nameTab();
      this.watch(cx);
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
    if (!this.rechecking) {
      this.rechecking = true;
      cx.timer.every(RECHECK_MS, (cx) => {
        this.watch(cx);
        if (this.file) this.load(cx);
      });
    }
    this.remoteTimer(cx);
    const place = this.place();
    const folder = place.remote || place.unlisted ? null : watchedFolder(this.file, home());
    if (folder === this.watched) return;
    this.watched = folder;
    // A loop for an earlier folder sees a newer turn and stops.
    const turn = ++this.watchTurn;
    if (!folder) return;
    cx.spawn(async (cx) => {
      while (turn === this.watchTurn) {
        let paths;
        try {
          paths = await watchFolder(folder);
        } catch {
          // The folder cannot be watched (it may be gone). Forget it so the recheck tries again.
          if (turn === this.watchTurn) this.watched = null;
          return;
        }
        if (turn !== this.watchTurn) return;
        if (touches(paths, this.file)) this.load(cx);
      }
    });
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
      if (file !== this.file) return;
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
    // current one and no scroll.
    const find = this.find;
    if (find?.target === "rendering" && find.doc) {
      const doc = this.document.shown(this.content.file).doc;
      if (doc && doc !== find.doc) this.showInRendering(doc, findRendered(renderedTextOf(doc), find.input.value()), -1, cx, false);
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

  // What the header shows, and where its clicks go (header.js).
  // A file whose machine is not known yet has no actions of this Mac either.
  header(tr) {
    const place = this.place();
    const access = accessOf(place.machine);
    return {
      file: this.file,
      home: this.headerHome(access),
      canGoBack: canGoBack(this.visits),
      state: this.content.state,
      raw: this.raw,
      remote: access.remote || Boolean(place.unlisted),
      platform: hostWindow()?.platform ?? null,
      features: this.features,
      conversation: this.popup?.conversation ?? null,
      status: statusOf(this.edits, this.file, tr, this.away(access)),
      tr,
      onBack: (cx) => this.goBack(cx),
      onToggleRaw: (cx) => this.toggleRaw(cx),
      onSave: (cx) => this.save(cx),
      onDiscard: (cx) => this.discard(cx),
      onOverwrite: (cx) => this.overwrite(cx),
      onBeside: () => this.keepBeside(),
      onNewTab: (cx) => this.openTab(cx),
      onDefaultApp: (cx) => this.openDefaultApp(cx),
      onFinder: (cx) => this.revealInFinder(cx),
      onClose: () => this.closePopup(),
    };
  }

  // The body, by what this.content holds. tr: the viewer's translator (i18n.js).
  renderBody(t, tr) {
    const content = this.content;
    // The code view and the markdown and svg sources are the same editable editor; sources
    // wrap their lines (views.js, editorOf).
    if (editable(content.state, this.raw)) {
      const marks = this.find?.target === "editor" ? this.find.marks : null;
      return renderCode(t, content, marks && { ...marks, ...this.marksOf(t) });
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

  // The system's language, read once when the copy starts and remembered in Herdr's shared
  // state for every copy, viewer tabs and later viewers too. Writing it there redraws every
  // copy, so a viewer showing another language switches at once. A read that fails leaves the
  // language as it was (English when nothing was ever read) and asks again (askAgainAfter).
  askLang(cx, attempt) {
    cx.spawn(async (cx) => {
      const lang = await readSystemLang();
      if (!lang) {
        cx.timer.after(askAgainAfter(attempt), (cx) => this.askLang(cx, attempt + 1));
        return;
      }
      if (shared(LANG) !== lang) setShared(LANG, lang);
      this.syncDocument(cx);
    });
  }

  // The viewer's translator (i18n.js): the remembered language, English until one is known.
  // Asked for at the moment the words are needed, so a notification written after a wait
  // speaks the language of that moment.
  words() {
    const remembered = shared(LANG);
    const lang = LANGS.includes(remembered) ? remembered : "en";
    if (this.tr?.lang !== lang) this.tr = translator(lang);
    return this.tr;
  }

  render(_cx) {
    const t = theme();
    const tr = this.words();
    if (this.picker) return this.picker.renderPicker(t, tr);
    return v_flex().id("side-viewer").size_full().min_h(0).bg(t.background).text_color(t.foreground)
      .key_context("SideViewer").track_focus(this.focus).on_key_down((event, cx) => this.keyDown(event, cx))
      .on_action(FIND_ACTION, (_event, cx) => {
        if (!this.openFind(cx)) cx.propagate();
      })
      // The find bar's Esc closes the bar, not a popup around it. Enter and shift-Enter are
      // the input's submit (openFind).
      .on_action(CLOSE_FIND_ACTION, (_event, cx) => {
        if (this.find) this.closeFind(cx);
        else cx.propagate();
      })
      .child(renderHeader(t, this.header(tr)))
      .when(Boolean(this.find), (el) => el.child(renderFindBar(t, this.findBar(tr), tr)))
      .child(this.renderBody(t, tr));
  }
}
