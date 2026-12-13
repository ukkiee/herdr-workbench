// Move to Trash dialog of the Files panel: "Move 'name' to the Trash?", for a folder a line that
// all it holds goes too, Cancel and Move to Trash. The dialog moves the entry itself (trash.js,
// this Mac's /usr/bin/trash) and, once it is done, tells the Files panel with a "files-changed"
// broadcast and closes. A failure keeps it open with the failure as its error line. Nothing here
// deletes for good: the Trash is the only way. The decisions are in logic/file-trash.js.
//
// props: { view: "trash", path, folder, lang, overlay } (file-trash.js trashJob).

import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { exec, theme } from "herdr";
import { moveToTrash } from "../../out/trash.js";
import { trashJob, trashPress, confirmTrash, failureText } from "../logic/file-trash.js";
import { spawnOrUndo } from "../logic/later.js";
import { openDialog, dialogFrame, button, close, scrollText, broadcast } from "../shared/ui.js";

// openTrash({ path, folder, lang }): path: the entry on this Mac (absolute). folder: whether it
// is a folder. Throws for props trashJob refuses, before anything opens.
export function openTrash({ path, folder = false, lang } = {}) {
  const job = trashJob({ path, folder });
  if (!job) throw new TypeError(`trash: not an entry to move to the Trash: ${JSON.stringify({ path, folder })}`);
  return openDialog("trash", { path: job.path, folder: job.folder, lang }, { width: 420, height: 150 });
}

export default class TrashView {
  init(p, cx) {
    this.overlay = p.overlay;
    this.job = trashJob(p);
    this.handle = cx.focus_handle();
    if (!this.job) { close(this.overlay); return; }
    this.waiting = false;
    this.line = null;
    this.handle.focus();
  }

  press(input, cx, { held = false } = {}) {
    if (!this.job) return;
    const act = trashPress(input, { waiting: this.waiting, held });
    if (act === "close") close(this.overlay);
    else if (act === "run") this.run(cx);
  }

  run(cx) {
    this.waiting = true; this.line = null;
    cx.notify();
    spawnOrUndo(cx, () => { this.waiting = false; }, async (cx) => {
      const r = await confirmTrash((path) => moveToTrash(exec, path), this.job, broadcast);
      this.waiting = false;
      if (r.close) { close(this.overlay); return; }
      this.line = r.line;
      cx.notify();
    });
  }

  render() {
    const t = theme();
    if (!this.job) return div();
    const body = v_flex().size_full().min_h(0).px(14).py(12).gap(6)
      .child(div().w_full().child(this.t("files.trash.body", { name: this.job.name })))
      .when(this.job.folder, (el) => el.child(div().w_full().text_size(12).text_color(t.muted).child(this.t("files.trash.folder"))))
      .when(Boolean(this.line), (el) => el.child(scrollText("trash-error", failureText(this.t, this.line), t, { maxHeight: 40, color: t.ansi1 })));
    return dialogFrame("trash", this.t("files.trash.title"), t, {
      body, onClose: () => this.press("cancel"),
      footer: [
        button("trash-cancel", this.t("dialogs.cancel"), t, { disabled: this.waiting, onClick: (_e, cx) => this.press("cancel", cx) }),
        button("trash-ok", this.t("files.trash.confirm"), t, { kind: "primary", busy: this.waiting, onClick: (_e, cx) => this.press("confirm", cx) }),
      ],
    }).track_focus(this.handle).on_key_down((e, cx) => {
      if (e.key === "escape") this.press("escape", cx);
      else if (e.key === "enter") this.press("enter", cx, { held: e.is_held === true });
      else return;
      cx.stop_propagation();
    });
  }
}
