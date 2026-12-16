// New Branch dialog, and the questions asked before a branch is deleted (the same small
// dialog with other words): about the commits only that branch has, and about the worktree
// that has it checked out, which goes first (git-worktree-remove.js).
//
// Neither runs git that writes: they ask the Log panel copy that opened them
// (props.owner) to create or delete the branch under the repository's write lock
// (serveBranch, ui.js serveRequest). Herdr closes a dialog on Esc even while it waits;
// the branch, the "changed" for the panels and git's error must not go with it, so the
// panel does all three and shows a failure in its own error strip. While the dialog
// waits, Cancel, × and branch-dialog-cancel do nothing; on success it closes itself.
//
// Commands while one is open (keys, scripts): git-tools.branch-new-create,
// branch-new-toggle-checkout, branch-new-name:<text>, branch-delete-confirm (any question),
// branch-dialog-cancel. A command reaches every shown copy, so create, name and confirm
// are only obeyed for a repository with `gittools.scripted` set (ui.js scriptedRepo) or
// when the dialog was opened from a Log tab on a chosen folder (`chosen`).

import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { exec, theme, terminals, panes, spaces } from "herdr";
import { makeGit } from "../../out/git.js";
import { checkBranchName, createBranch, deleteBranch } from "../../../core/app/git-branch.js";
import { worktreeRemovable, removeWorktreeAndDelete, spacesInside } from "../../../core/app/git-worktree-remove.js";
import { openDialog, dialogFrame, button, checkbox, close, scriptedRepo, askOwner, serveRequest, writeBlock, scrollText, sentence, failureOf } from "../shared/ui.js";

const NAME_COMMAND = "branch-new-name:";

// The refusals a delete answers with that the Delete Branch dialog turns into its next
// question, so the panel shows no error strip for them.
const NEXT_QUESTION = new Set(["log.unmerged", "branches.checkedOutElsewhere", "branches.worktreeDirty"]);

// spacesUsing(path, on) → the names of the spaces with a terminal in the worktree at `path`
// on machine `on` (git-worktree-remove.js spacesInside), read from Herdr now.
export function spacesUsing(path, on = null) {
  return spacesInside({ terminals: terminals(), panes: panes(), spaces: spaces() }, path, on);
}

// runBranchDelete(git, root, args) → deleteBranch's answer, quiet when the dialog asks next
//   The two deletes the dialog asks for: args { name, on } deletes the branch confirmed
//   ("branch-delete"); with path ("branch-delete-worktree") the worktree there goes first,
//   with force when args.force is true, and the branch is deleted unconfirmed. The spaces
//   using the worktree are read as it runs, not when the dialog opened.
export async function runBranchDelete(git, root, args = {}) {
  const name = typeof args.name === "string" ? args.name : "", on = typeof args.on === "string" ? args.on : null;
  const path = typeof args.path === "string" && args.path ? args.path : null;
  const r = path
    ? await removeWorktreeAndDelete(git, root, { name, path, force: args.force === true, using: spacesUsing(path, on) })
    : await deleteBranch(git, root, name, { confirmed: true });
  return !r.ok && NEXT_QUESTION.has(r.msg?.key) ? { ...r, quiet: true } : r;
}

// askDelete(repo, name, r, { chosen, owner, lang }) → what a panel's Delete returns
//   After deleteBranch(repo.git, repo.root, name) answered r without the question: commits
//   only the branch has, or a worktree that has it checked out, open the Delete Branch dialog
//   and come back quiet; a worktree that may not be removed (worktreeRemovable) comes back as
//   that refusal, for the panel's error strip. Anything else comes back as it is.
export async function askDelete(repo, name, r, { chosen = false, owner = null, lang } = {}) {
  if (r.ok) return r;
  if (r.unmerged > 0) {
    openBranchDelete({ root: repo.root, on: repo.on, name, unmerged: r.unmerged, chosen, owner, lang });
    return { ok: false, quiet: true };
  }
  if (!r.worktree) return r;
  const can = await worktreeRemovable(repo.git, repo.root, { name, path: r.worktree, using: spacesUsing(r.worktree, repo.on) });
  if (!can.ok) return can;
  openBranchDelete({ root: repo.root, on: repo.on, name, worktree: r.worktree, chosen, owner, lang });
  return { ok: false, quiet: true };
}

// serveBranch(panel, e, cx) → true when it took the request
//   The Log panel's side: "branch-create" { name, from, checkout }, "branch-delete"
//   { name } (the confirmed delete of a branch with unmerged commits) and
//   "branch-delete-worktree" { name, path, force } (runBranchDelete) in e.args.root, under the
//   write lock (ui.js serveRequest). `panel` is the Log panel (view-log.js): a delete tells
//   it panel.noteDeleted.
export function serveBranch(panel, e, cx) {
  const a = e.args ?? {}, name = typeof a.name === "string" ? a.name : "";
  if (e.action === "branch-create") {
    serveRequest(panel, e, { key: "dialogs.branch.creating" }, (repo) => createBranch(makeGit(exec, repo.on, { wait: panel.wait }), repo.root,
      { name, from: typeof a.from === "string" ? a.from : null, checkout: a.checkout !== false }), cx);
  } else if (e.action === "branch-delete" || e.action === "branch-delete-worktree") {
    // The panel shows the Restore notice for it, as for a delete without the question.
    // Its label is the Branch tree's own: the tree's delete button spins while the lock
    // holds exactly that text.
    serveRequest(panel, e, { key: "log.deleting" }, async (repo) => {
      const r = await runBranchDelete(makeGit(exec, repo.on, { wait: panel.wait }), repo.root, { ...a, name, on: repo.on, ...(e.action === "branch-delete" ? { path: null } : {}) });
      if (r.ok) panel.noteDeleted(repo, r.deleted);
      return r;
    }, cx);
  } else return false;
  return true;
}

// openBranchNew({ root, on, from, label, name, chosen, owner, lang })
//   Opens the New Branch dialog.
//   root, on: the repository and its machine (null: this computer).
//   from: where the branch starts: a full ref name ("refs/heads/x", "refs/remotes/origin/x")
//   or a full commit hash; null or omitted → HEAD. createBranch refuses a short name.
//   label: how to name that start point in the title ("HEAD", "feature/login", "a1b2c3d").
//   name: optional text the name input starts with.
//   chosen: true when the opener is a Log tab on a chosen folder (props.folder): script
//   commands are obeyed then, as in that tab.
//   owner: the opening Log panel's bus id; that copy creates the branch (serveBranch).
//   After creating the branch the screens on that repository are told
//   { type: "changed", root } and the dialog closes itself.
//   lang: the opener's language ("en" | "ko"), so the dialog draws in it from the start
//   (ui.js openDialog). Pass `lang: this.lang`.
export function openBranchNew({ root, on = null, from = null, label = "HEAD", name = "", chosen = false, owner = null, lang } = {}) {
  return openDialog("branch-new", { root, on, from, label, name, chosen, owner, lang }, { width: 420, height: 214 });
}

// openBranchDelete({ root, on, name, unmerged, worktree, chosen, owner, lang })
//   Asks before deleting local branch `name`, which has `unmerged` commits nothing else
//   has (git-branch.js `deleteBranch` refused it and said how many), or, given `worktree`
//   (deleteBranch's `worktree`), is checked out in the worktree at that path. Delete (or
//   Remove Worktree and Delete) has the owner do it, the screens are told "changed" the same
//   way, and it closes; Cancel changes nothing. When the owner answers with the next question
//   (files that only force removes, commits only the branch has, another worktree holding the
//   branch), the dialog asks it in place. lang: as for openBranchNew.
export function openBranchDelete({ root, on = null, name, unmerged = 0, worktree = null, chosen = false, owner = null, lang } = {}) {
  return openDialog("branch-new", { mode: "delete", root, on, name, unmerged, worktree, chosen, owner, lang }, { width: 420, height: 230 });
}

export default class BranchNewView {
  init(p, cx) {
    this.overlay = p.overlay;
    this.root = p.root ?? null;
    this.on = p.on ?? null;
    this.owner = p.owner ?? null; // the Log panel copy that runs Create and Delete
    this.git = makeGit(exec, this.on, { wait: this.wait });
    this.deleting = p.mode === "delete";
    this.waiting = false; // asked the owner, no answer yet
    this.error = null; // git's words when Create or Delete failed
    this.handle = cx.focus_handle();
    this.scripted = p.chosen === true; // script commands that write are obeyed
    if (!this.scripted && this.root) {
      cx.spawn(async (cx) => { if (await scriptedRepo(this.git, this.root)) { this.scripted = true; cx.notify(); } });
    }
    if (this.deleting) {
      this.name = String(p.name ?? "");
      this.unmerged = Number(p.unmerged) || 0;
      // The question asked now: "unmerged", "worktree" (remove it, then delete) or "force"
      // (the worktree has files only a forced removal takes).
      this.path = typeof p.worktree === "string" && p.worktree ? p.worktree : null;
      this.step = this.path ? "worktree" : "unmerged";
      this.handle.focus();
      return;
    }
    this.from = p.from ?? null;
    this.label = p.label ?? "HEAD";
    this.switch = true; // "Checkout branch"
    this.verdict = { name: "", ok: false, reason: "" }; // checkBranchName's answer for `name`
    this.turn = 0;
    this.input = InputState.new({ placeholder: this.t("dialogs.branch.namePlaceholder"), value: String(p.name ?? "") });
    this.input.on("change", (_e, cx) => { this.error = null; this.check(cx); cx.notify(); });
    this.input.on("submit", (_e, cx) => this.create(cx));
    this.input.focus();
    // The dialog takes the keyboard as it opens; ask for it once more after that.
    cx.timer.after(300, () => { if (!this.waiting) this.input.focus(); });
    this.check(cx);
  }

  wanted() { return this.input.value().trim(); }

  // Asks git about the name as typed. Create stays off until the answer for exactly
  // this text is in.
  check(cx) {
    const name = this.wanted(), turn = ++this.turn;
    if (!name) { this.verdict = { name, ok: false, reason: "" }; return; }
    cx.spawn(async (cx) => {
      const r = await checkBranchName(this.git, this.root, name);
      if (turn !== this.turn) return;
      this.verdict = { name, ok: r.ok, reason: r.reason, msg: r.msg };
      cx.notify();
    });
  }

  // Another write on the repository, or null. This dialog's own runs under `waiting`.
  writing() { return this.waiting || !this.root ? null : writeBlock(this, { root: this.root, on: this.on }); }

  ready() { const name = this.wanted(); return Boolean(name) && !this.waiting && !this.writing() && this.verdict.ok && this.verdict.name === name; }

  create(cx) {
    if (!this.ready() || !this.root) return;
    this.waiting = true; this.error = null;
    cx.notify();
    const args = { root: this.root, on: this.on, name: this.wanted(), from: this.from, checkout: this.switch };
    askOwner(this, "branch-create", args, "ui.logPanel", cx, (r, cx) => {
      this.waiting = false;
      if (r.ok) { close(this.overlay); return; }
      // git refused (changes in the way of the checkout, a start point that is gone):
      // its words stay in the dialog and nothing was made.
      this.error = failureOf(this.t, r);
      this.check(cx);
    });
  }

  confirmDelete(cx) {
    if (this.waiting || !this.root || this.writing()) return;
    this.waiting = true; this.error = null;
    cx.notify();
    const action = this.step === "unmerged" ? "branch-delete" : "branch-delete-worktree";
    const args = { root: this.root, on: this.on, name: this.name, ...(this.step === "unmerged" ? {} : { path: this.path, force: this.step === "force" }) };
    askOwner(this, action, args, "ui.logPanel", cx, (r) => {
      this.waiting = false;
      if (r.ok) { close(this.overlay); return; }
      const key = r.msg?.key, a = r.msg?.args ?? {};
      if (key === "branches.worktreeDirty") this.step = "force";
      else if (key === "log.unmerged") { this.step = "unmerged"; this.unmerged = Number(a.n) || 0; }
      else if (key === "branches.checkedOutElsewhere" && typeof a.path === "string") { this.step = "worktree"; this.path = a.path; }
      else this.error = failureOf(this.t, r);
    });
  }

  // Not while the owner runs git: the dialog shows how it ends. (Esc closes it anyway,
  // Herdr's doing; the panel still finishes and shows a failure.)
  shut() { if (!this.waiting) close(this.overlay); }

  command(name, cx) {
    if (name === "branch-dialog-cancel") this.shut();
    else if (name === "branch-new-toggle-checkout") { if (!this.deleting && !this.waiting) this.switch = !this.switch; }
    else if (!this.scripted) return;
    else if (this.deleting) { if (name === "branch-delete-confirm") this.confirmDelete(cx); }
    else if (name === "branch-new-create") this.create(cx);
    else if (name.startsWith(NAME_COMMAND)) { if (!this.waiting) { this.input.set_value(name.slice(NAME_COMMAND.length)); this.error = null; this.check(cx); } }
  }

  shell(id, title, t, body, footer) {
    return dialogFrame(id, title, t, { body, footer, onClose: () => this.shut() })
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") this.shut();
        else if (e.key === "enter" && this.deleting) this.confirmDelete(cx);
        else return;
        cx.stop_propagation();
      });
  }

  renderDelete(t) {
    const n = this.unmerged, shut = () => this.shut(), writing = this.writing(), said = this.error ?? writing;
    const [line, note, ok] = this.step === "worktree"
      ? [this.t("branches.worktreeAsk", { name: this.name, path: this.path }), "", "branches.removeAndDelete"]
      : this.step === "force"
        ? [this.t("branches.worktreeDirty"), this.path, "branches.forceRemoveAndDelete"]
        : [this.t("dialogs.branch.unmergedLost", { n, name: this.name }), this.t("dialogs.branch.noOtherHas", { n }), "dialogs.branch.delete"];
    const body = v_flex().size_full().min_h(0).px(14).py(12).gap(8)
      .child(div().w_full().child(line))
      .when(Boolean(note), (el) => el.child(div().w_full().text_size(12).text_color(t.muted).child(note)))
      .when(Boolean(said), (el) => el.child(scrollText("branch-delete-error", said ?? "", t, { maxHeight: 40, color: this.error ? t.ansi1 : t.muted })));
    return this.shell("branch-delete", this.t("dialogs.branch.deleteTitle"), t, body, [
      button("branch-delete-cancel", this.t("dialogs.cancel"), t, { disabled: this.waiting, onClick: shut }),
      button("branch-delete-ok", this.t(ok), t, { kind: "primary", disabled: Boolean(writing), busy: this.waiting, onClick: (_e, cx) => this.confirmDelete(cx) }),
    ]);
  }

  render() {
    const t = theme();
    if (this.deleting) return this.renderDelete(t);
    const shut = () => this.shut(), name = this.wanted();
    // Why Create is off: git's refusal after a try, another write on the repository, or
    // what is wrong with the name typed.
    const writing = this.writing();
    const verdict = this.verdict;
    const reason = this.error ?? writing ?? (name && verdict.name === name && !verdict.ok ? sentence(this.t, verdict.msg, verdict.reason) : "");
    const body = v_flex().size_full().min_h(0).px(14).py(12).gap(8)
      .child(div().id("branch-new-name").w_full().min_w(0).h(30).px(9).flex().items_center().rounded(6).border_1()
        .border_color(reason ? t.ansi1 : t.accent).bg(t.background).cursor_text()
        .on_mouse_down("left", (_e, cx) => { this.input.focus(); cx.stop_propagation(); })
        .child(Input.new(this.input).w_full().h_full().text_size(13).text_color(t.foreground)))
      .child(div().w_full().h(32).child(scrollText("branch-new-reason", reason, t, { maxHeight: 32 })))
      .child(h_flex().id("branch-new-checkout-row").flex_none().gap(7).items_center().cursor_pointer()
        .on_click((_e, cx) => { this.switch = !this.switch; cx.notify(); })
        .child(checkbox("branch-new-checkout", this.switch, t, { onClick: (_e, cx) => { this.switch = !this.switch; cx.notify(); } }))
        .child(this.t("dialogs.branch.checkout")));
    return this.shell("branch-new", this.t("dialogs.branch.newTitle", { label: this.label }), t, body, [
      button("branch-new-cancel", this.t("dialogs.cancel"), t, { disabled: this.waiting, onClick: shut }),
      button("branch-new-create", this.t("dialogs.branch.create"), t, { kind: "primary", disabled: !this.ready() && !this.waiting, busy: this.waiting, onClick: (_e, cx) => this.create(cx) }),
    ]);
  }
}
