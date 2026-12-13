// Name dialog of the Files panel: New File, New Directory, Rename and Duplicate, one dialog. A
// title, the name field, Cancel and OK. Rename opens with the entry's name, Duplicate with the
// name file-ops.js copyName proposes, each selected up to the extension. The dialog runs the
// file operation itself (file-ops.js, on the files' machine) and, once it is done, tells the
// Files panel with a "files-changed" broadcast and closes. A failure keeps it open: a taken or
// unusable name under the field, anything else as its error line. The decisions are in
// logic/file-name.js.
//
// props: { view: "file-name", use, path, on, folder, lang, overlay } (file-name.js nameJob).

import { div } from "gpui-kit";
import { v_flex, InputState, Input } from "gpui-base";
import { theme } from "herdr";
import { accessOf } from "../../out/file-access.js";
import { nameJob, titleKey, startField, proposeField, confirmName, failureText } from "../logic/file-name.js";
import { spawnOrUndo } from "../logic/later.js";
import { openDialog, dialogFrame, button, close, scrollText, broadcast } from "../shared/ui.js";

// openFileName({ use, path, on, folder, lang }): use: one of file-name.js NAME_USES. path: the
// folder a new entry goes in, or the entry to rename or duplicate (absolute). on: the machine,
// null for this Mac. folder: whether that entry is a folder. Throws for props nameJob refuses,
// before anything opens.
export function openFileName({ use, path, on = null, folder = false, lang } = {}) {
  const job = nameJob({ use, path, on, folder });
  if (!job) throw new TypeError(`file-name: not a name dialog: ${JSON.stringify({ use, path, on, folder })}`);
  return openDialog("file-name", { ...job, lang }, { width: 420, height: 170 });
}

// set_selected_range throws for a range outside the text; the field keeps the cursor it has.
function fill(input, { value, range }) {
  input.set_value(value);
  try { input.set_selected_range(range); } catch { /* the cursor stays where the field put it */ }
}

export default class FileNameView {
  init(p, cx) {
    this.overlay = p.overlay;
    this.job = nameJob(p);
    this.handle = cx.focus_handle();
    if (!this.job) { close(this.overlay); return; }
    this.run = accessOf(this.job.on).run;
    this.waiting = false;
    this.proposing = this.job.use === "duplicate";
    this.field = null;
    this.line = null;
    this.input = InputState.new({ value: "" });
    fill(this.input, startField(this.job));
    this.input.on("change", (_e, cx) => { this.field = null; cx.notify(); });
    this.input.on("submit", (_e, cx) => this.confirm(cx));
    this.input.focus();
    cx.timer.after(300, () => { if (!this.waiting) this.input.focus(); });
    if (this.proposing) {
      spawnOrUndo(cx, () => { this.proposing = false; }, async (cx) => {
        const r = await proposeField(this.run, this.job);
        this.proposing = false;
        // A name typed while the proposal was on its way stays.
        if (!this.input.value()) fill(this.input, r.field);
        this.line = r.failure ?? null;
        cx.notify();
      });
    }
  }

  confirm(cx) {
    if (!this.job || this.waiting || this.proposing) return;
    const name = this.input.value();
    this.waiting = true; this.field = null; this.line = null;
    cx.notify();
    spawnOrUndo(cx, () => { this.waiting = false; }, async (cx) => {
      let r;
      try { r = await confirmName(this.run, this.job, name, broadcast); }
      catch (error) { r = { close: false, line: { reason: "failed", detail: String(error?.message ?? error) } }; }
      this.waiting = false;
      if (r.close) { close(this.overlay); return; }
      this.field = r.field ?? null;
      this.line = r.line ?? null;
      cx.notify();
    });
  }

  shut() { if (!this.waiting) close(this.overlay); }

  render() {
    const t = theme();
    if (!this.job) return div();
    const body = v_flex().size_full().min_h(0).px(14).py(12).gap(6)
      .child(div().text_size(12.5).child(this.t("files.name.field")))
      .child(div().id("file-name-field").w_full().min_w(0).h(30).px(9).flex().items_center().rounded(6).border_1()
        .border_color(this.field ? t.ansi1 : t.accent).bg(t.background).cursor_text()
        .on_mouse_down("left", (_e, cx) => { this.input.focus(); cx.stop_propagation(); })
        .child(Input.new(this.input).w_full().h_full().text_size(13).text_color(t.foreground)))
      .when(Boolean(this.field), (el) => el.child(div().text_size(12).text_color(t.ansi1).child(failureText(this.t, this.field))))
      .when(Boolean(this.line), (el) => el.child(scrollText("file-name-error", failureText(this.t, this.line), t, { maxHeight: 40, color: t.ansi1 })));
    return dialogFrame("file-name", this.t(titleKey(this.job.use)), t, {
      body, onClose: () => this.shut(),
      footer: [
        button("file-name-cancel", this.t("dialogs.cancel"), t, { disabled: this.waiting, onClick: () => this.shut() }),
        button("file-name-ok", this.t("files.name.confirm"), t, { kind: "primary", disabled: this.proposing, busy: this.waiting, onClick: (_e, cx) => this.confirm(cx) }),
      ],
    }).track_focus(this.handle).on_key_down((e, cx) => {
      if (e.key !== "escape") return;
      this.shut();
      cx.stop_propagation();
    });
  }
}
