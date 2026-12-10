// The path picker: the popup cmd-o (`mod.open:side-viewer`, mod.json "overlay") opens over the
// window. main.js makes a copy that knows it is the popup (props().overlay) into one of these.
// It reads the focused conversation's terminal, lists the files named there that its machine
// has (path-picker.js decides which), and hands the pick to main.js's openPicked, which closes
// the popup. Esc and a click beside the card close it without opening anything.
// Keys follow Herdr's own picker mod: the filter input holds the keyboard, Enter is its
// submit, and ↑↓ and Esc are heard on the root.
import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { hc, focused, panes, spaces, machines, closeOverlay, props, settings, shared } from "herdr";
import { conversationOf, pathCandidates, existingPaths, filterPaths, readFailureOf, pickerFailureOf, findPaths } from "../../../core/app/path-picker.js";
import { listHeightOf, pickerWidthOf, ROW, CARD_PAD, CARD_GAP, INPUT_HEIGHT } from "../logic/picker-size.js";
import { machineOf, spaceValue } from "../../../core/app/machine.js";
import { CONVERSATIONS_KEY } from "../../../core/app/sent-conversation.js";
import { accessOf } from "../../out/file-access.js";
import { readListed } from "../../out/listed-extensions.js";
import { paneRecords } from "../../out/pane-records.js";
import { unavailable } from "../../../core/ports/remote-results.js";
import { wordsOf } from "../../../core/i18n/i18n.js";
import { spinner } from "../shared/notice-view.js";

// Room above the card, logical px: where Herdr's own picker popup sits below the window's top.
const CARD_TOP = 40;

export class PathPicker {
  // open({ file, conversation, space }, cx): main.js's openPicked. tr: the viewer's
  // translator when the popup opens, for the filter's placeholder.
  constructor({ open, tr }, cx) {
    this.open = open;
    // finding | listed | none | elsewhere | unreachable | windows | failed | opening
    this.state = "finding";
    this.paths = [];
    // Whether the history above the screen is still being read for older paths.
    this.more = false;
    this.at = 0;
    this.reason = "";
    this.handle = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    this.input = InputState.new({ placeholder: wordsOf(tr)("picker.filter") });
    this.input.on("change", (_e, cx) => {
      this.at = 0;
      this.scroll.scroll_to_item(0);
      cx.notify();
    });
    this.input.on("submit", (_e, cx) => this.pick(this.shown()[this.at], cx));
    this.input.focus();
    // The popup may take the keyboard a moment after it opens, as Herdr's picker finds.
    cx.timer.after(600, () => this.input.focus());
    this.find(cx);
  }

  // The conversation is the one focused when the popup opens: a click on a row moves no
  // focus away from it first. A focused viewer stands for the conversation that last sent its
  // tab a file (sent-conversation.js).
  find(cx) {
    const here = focused();
    const conversation = conversationOf({ focused: here, panes: panes(), conversations: shared(CONVERSATIONS_KEY), records: paneRecords() });
    if (!conversation) {
      this.state = "elsewhere";
      return;
    }
    this.conversation = conversation;
    this.space = spaceValue(here.space);
    const { machine } = machineOf({ space: this.space }, spaces());
    this.machine = machine;
    if (machine && unavailable(machines(), machine)) {
      this.state = "unreachable";
      return;
    }
    this.more = true;
    cx.spawn(async (cx) => {
      try {
        const paths = await findPaths((lines) => this.existing(lines), (found) => this.list(found, cx));
        this.more = false;
        this.list(paths, cx);
      } catch (error) {
        this.more = false;
        ({ state: this.state, reason: this.reason } = pickerFailureOf(error));
        cx.notify();
      }
    });
  }

  // Paths found so far, the screen's or the full list (path-picker.js findPaths). The
  // highlight stays on its path as older paths join. Once a pick is opening they are dropped.
  list(paths, cx) {
    if (this.state !== "finding" && this.state !== "listed") return;
    const highlighted = this.shown()[this.at];
    this.paths = paths;
    this.state = paths.length ? "listed" : "none";
    this.at = Math.max(0, this.shown().indexOf(highlighted));
    cx.notify();
  }

  // The paths in the conversation terminal's screen and `lines` of history above it that are
  // files on its machine. The machine's home comes first: a Windows machine already fails
  // there, where `sh` cannot start, before its terminal is read for paths it could not check.
  async existing(lines) {
    const access = accessOf(this.machine);
    const home = await access.home();
    const read = await hc(["read", this.conversation.terminal, "--lines", String(lines)]);
    if (read.code !== 0) throw readFailureOf(read);
    const groups = await readListed();
    const candidates = pathCandidates({ text: read.stdout, cwd: this.conversation.cwd, home, groups });
    return existingPaths(await access.exists(candidates));
  }

  shown() {
    return this.state === "listed" ? filterPaths(this.paths, this.input.value()) : [];
  }

  pick(path, cx) {
    if (!path || this.state !== "listed") return;
    this.state = "opening";
    this.open({ file: path, conversation: this.conversation.pane, space: this.space }, cx);
    cx.notify();
  }

  close() {
    closeOverlay(props().overlay);
  }

  // Herdr refused the popup a pick asked for (main.js openPicked): the list is back for
  // another pick.
  reopen(cx) {
    if (this.state === "opening") this.state = "listed";
    cx.notify();
  }

  move(by, cx) {
    const count = this.shown().length;
    if (!count) return;
    this.at = (this.at + by + count) % count;
    this.scroll.scroll_to_item(this.at);
    cx.notify();
  }

  // The status line in place of the list, or null when the list or the spinner shows.
  statusLine(shown, tr) {
    const words = wordsOf(tr);
    if (this.state === "none") return words("picker.none");
    if (this.state === "elsewhere") return words("picker.elsewhere");
    if (this.state === "unreachable") return words("body.unreachable", { machine: this.machine });
    if (this.state === "windows") return words("body.windows");
    if (this.state === "failed") return words("picker.failed", { reason: this.reason });
    if (this.state === "listed" && !shown.length) return words("picker.noMatch");
    return null;
  }

  renderRow(t, path, i) {
    const cut = path.lastIndexOf("/");
    const name = path.slice(cut + 1);
    const folder = path.slice(0, cut) || "/";
    return h_flex().id(`svp-row-${i}`).flex_none().h(ROW).mx(4).px(10).gap(10).items_center().rounded(7)
      .cursor_pointer()
      .when(i === this.at, (el) => el.bg(t.hover))
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.pick(path, cx))
      .child(div().flex_none().max_w(280).truncate().text_color(t.foreground).child(name))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(folder));
  }

  // The popup covers the whole window with no frame of Herdr's (mod.json "overlay"), so a
  // card no wider than the window fits in it. The clear backdrop around the card closes the
  // picker on a click, as a click beside a framed popup would; a click on the card stays.
  // The window's size is read on each render: a picker left open while the window is resized
  // keeps its card until it is opened again.
  renderPicker(t, tr) {
    const shown = this.shown();
    this.at = Math.max(0, Math.min(this.at, shown.length - 1));
    const status = this.statusLine(shown, tr);
    const viewport = globalThis.window?.viewport_size?.();
    const zoom = Number(settings()?.zoom) || 1;
    return v_flex().id("side-viewer-picker").track_focus(this.handle).size_full().items_center().pt(CARD_TOP)
      .on_click(() => this.close())
      .on_key_down((e, cx) => {
        if (e.key === "escape") return this.close();
        if (e.key === "down") this.move(1, cx);
        else if (e.key === "up") this.move(-1, cx);
        else return;
        cx.stop_propagation();
      })
      .child(this.renderCard(t, tr, shown, status, viewport, zoom));
  }

  // The card draws the frame Herdr draws around its own picker popup.
  renderCard(t, tr, shown, status, viewport, zoom) {
    return v_flex().id("svp-card").flex_none().w(pickerWidthOf(viewport?.width, zoom)).min_h(0).p(CARD_PAD).gap(CARD_GAP)
      .bg(t.popover).rounded(12).border_1().border_color(t.border).shadow_lg()
      .text_size(13).text_color(t.foreground)
      .on_click((_e, cx) => cx.stop_propagation())
      .child(
        h_flex().h(INPUT_HEIGHT).flex_none().px(10).gap(8).items_center().rounded(9).border_1().border_color(t.accent).bg(t.background)
          .child(Input.new(this.input).flex_1().h_full().text_size(12.8).text_color(t.foreground))
          .child(div().id("svp-esc").flex_none().px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer()
            .hover((s) => s.bg(t.hover).text_color(t.foreground))
            .on_click(() => this.close())
            .child("Esc")),
      )
      .child(this.state === "finding" ? this.renderSpinner(t)
        : status === null
          ? v_flex().id("svp-list").flex_none().h(listHeightOf(shown.length, viewport?.height, zoom)).overflow_y_scrollbar().track_scroll(this.scroll)
            .children(shown.map((path, i) => this.renderRow(t, path, i)))
          : div().flex_none().px(10).pb(6).text_color(t.muted).child(status))
      .when(this.state === "listed" && this.more, (el) => el.child(this.renderMore(t, tr)));
  }

  // Under the screen's paths while older ones are still being looked for: the finding
  // spinner with a line that says so. It goes once the full list replaces them.
  renderMore(t, tr) {
    return h_flex().flex_none().h(20).px(10).pb(2).gap(8).items_center().text_size(11.5).text_color(t.muted)
      .child(spinner(14))
      .child(wordsOf(tr)("picker.more"));
  }

  // While paths are being found: a spinner where the status line starts, as far below the
  // filter as above the card's edge. The card puts CARD_GAP above the row and CARD_PAD below
  // it, so the 4px on top evens the two out.
  renderSpinner(t) {
    return h_flex().flex_none().h(20).pt(CARD_PAD - CARD_GAP).px(10).items_center().text_color(t.muted).child(spinner(14));
  }
}
