// New Branch dialog, and the question asked before a branch is deleted (the same small
// dialog with other words): about the commits only that branch has, or about the worktree
// that has it checked out, which is detached first and keeps its files (git-worktree-detach.js).
// Either is one question: what it shows was read before it opened, and the owner reads it
// again when it is answered. A worktree that can't be detached safely is refused before the
// question: the panel's strip says why and no question opens.
//
// Neither runs git that writes: they ask the Log panel copy that opened them
// (props.owner) to create or delete the branch under the repository's write lock
// (serveBranch, ui.js serveRequest). Herdr closes a dialog on Esc even while it waits;
// the branch, the "changed" for the panels and git's error must not go with it, so the
// panel does all three and shows a failure in its own error strip. While the dialog
// waits, Cancel, × and branch-dialog-cancel do nothing; on success it closes itself.
//
// Commands while one is open (keys, scripts): git-tools.branch-new-create,
// branch-new-toggle-checkout, branch-new-name:<text>, branch-delete-confirm (either question),
// branch-dialog-cancel. A command reaches every shown copy, so create, name and confirm
// are only obeyed for a repository with `gittools.scripted` set (ui.js scriptedRepo) or
// when the dialog was opened from a Log tab on a chosen folder (`chosen`).

import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { exec, theme, terminals, panes, spaces } from "herdr";
import { makeGit } from "../../out/git.js";
import { checkBranchName, createBranch, deleteBranch } from "../../../core/app/git-branch.js";
import { readDetachDelete, detachAndDelete, spacesInside } from "../../../core/app/git-worktree-detach.js";
import { keepAsked, takeAsked } from "../logic/asked-deletes.js";
import { openDialog, dialogFrame, button, checkbox, close, scriptedRepo, askOwner, serveRequest, writeBlock, workName, scrollText, sentence, failureOf, notify, broadcast } from "../shared/ui.js";

const NAME_COMMAND = "branch-new-name:";

// spacesUsing(path, on) → { spaces, terminals }: the terminals in the worktree at `path` on
// machine `on` (git-worktree-detach.js spacesInside), read from Herdr now.
export function spacesUsing(path, on = null) {
  return spacesInside({ terminals: terminals(), panes: panes(), spaces: spaces() }, path, on);
}

// detachPorts(on) → git-worktree-detach.js's ports for the repository on machine `on`.
const detachPorts = (on) => ({ spacesAt: (path) => spacesUsing(path, on) });

// askDelete(repo, name, r, { keeper, chosen, lang }) → what a panel's Delete returns
//   After deleteBranch(repo.git, repo.root, name) answered r without the question: commits
//   only the branch has open the Delete Branch dialog on them; a worktree that has the branch
//   checked out is read (readDetachDelete) and, unless that is refused, the dialog asks
//   whether to detach it and delete the branch. Either comes back quiet. A refusal comes back
//   for the panel's error strip, anything else as it is.
//   keeper: the screen whose copy serves the dialog (serveBranch); the worktree read stays
//   with it (asked-deletes.js) and its bus id is the dialog's owner.
export async function askDelete(repo, name, r, { keeper, chosen = false, lang } = {}) {
  if (r.ok) return r;
  const owner = keeper?.bus?.id ?? null;
  if (r.unmerged > 0) {
    openBranchDelete({ root: repo.root, on: repo.on, name, unmerged: r.unmerged, chosen, owner, lang });
    return { ok: false, quiet: true };
  }
  if (r.msg?.key !== "branches.checkedOutElsewhere" || !keeper) return r;
  const read = await readDetachDelete(repo.git, repo.root, name, detachPorts(repo.on));
  if (!read.ok) return read;
  if (!read.target) return r;
  const ask = keepAsked(keeper, repo, read.target);
  openBranchDelete({ root: repo.root, on: repo.on, name, worktree: read.target, ask, chosen, owner, lang });
  return { ok: false, quiet: true };
}

// serveBranch(panel, e, cx) → true when it took the request
//   The owner's side: "branch-create" { name, from, checkout }, "branch-delete" { name }
//   (the confirmed delete of a branch with unmerged commits) and "branch-delete-worktree"
//   { name, ask } (the worktree delete askDelete asked about, by its number) in
//   e.args.root, under the write lock (ui.js serveRequest). The worktree delete also holds the
//   lock of the worktree it detaches, so no write of a screen on that worktree runs meanwhile.
//   panel: the Log panel (view-log.js) or a VCS widget's host; a delete tells it
//   panel.noteDeleted when it has one (the Log panel's Restore notice).
export function serveBranch(panel, e, cx) {
  const a = e.args ?? {}, name = typeof a.name === "string" ? a.name : "";
  if (e.action === "branch-create") {
    serveRequest(panel, e, { key: "dialogs.branch.creating" }, (repo) => createBranch(makeGit(exec, repo.on, { wait: panel.wait }), repo.root,
      { name, from: typeof a.from === "string" ? a.from : null, checkout: a.checkout !== false }), cx);
  } else if (e.action === "branch-delete" || e.action === "branch-delete-worktree") {
    // Its label is the Branch tree's own: the tree's delete button spins while the lock
    // holds exactly that text.
    const work = { key: "log.deleting" };
    serveRequest(panel, e, work, async (repo) => {
      const git = makeGit(exec, repo.on, { wait: panel.wait });
      if (e.action === "branch-delete-worktree") return runAskedDelete(panel, git, repo, { ...a, name });
      const r = await deleteBranch(git, repo.root, name, { confirmed: true });
      if (r.ok) panel.noteDeleted?.(repo, r.deleted);
      return r;
    }, cx);
  } else return false;
  return true;
}

// runAskedDelete(panel, git, repo, args) → detachAndDelete's answer
//   The worktree delete request args { name, ask } names (asked-deletes.js), run by the screen
//   that asked, under the lock of that worktree too: a screen on it may be checking out or
//   fetching there. The caller holds the lock of `repo` (serveRequest). The success goes to
//   the Log panel's Restore notice (panel.noteDeleted answers true) or else to a notification:
//   a screen without that notice, or a Log panel that has moved to another repository, still
//   tells it when Esc closed the dialog first. A detached worktree's screens (a Push dialog on
//   it, say) are told "changed" for its own root once its lock is free, the branch deleted or
//   not: serveRequest tells only `repo`'s.
export async function runAskedDelete(panel, git, repo, args, work = { key: "log.deleting" }) {
  const asked = takeAsked(panel, repo, args);
  if (!asked.ok) return asked;
  const target = asked.target, there = { root: target.path, on: repo.on ?? null };
  const took = panel.locks?.take(there, workName(work, panel.t), work);
  if (!took?.ok) {
    const label = took?.label ?? "…";
    return { ok: false, code: -1, out: "", err: `Nothing was deleted: another git operation is running in the worktree at ${target.path}: ${label}`, msg: { key: "branches.worktreeBusy", args: { path: target.path, label } } };
  }
  let r = null;
  try {
    r = await detachAndDelete(git, repo.root, target, detachPorts(repo.on));
    if (r.ok && panel.noteDeleted?.(repo, r.deleted) !== true) notify({ title: panel.t("branches.worktreeDetached", { path: target.path, name: target.name }), level: "info" }, panel.t);
    return r;
  } finally {
    panel.locks.release(there);
    if (r?.ok || r?.changed) broadcast({ type: "changed", root: target.path });
  }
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

// openBranchDelete({ root, on, name, unmerged, worktree, ask, chosen, owner, lang })
//   Asks before deleting local branch `name`, which has `unmerged` commits nothing else
//   has (git-branch.js `deleteBranch` refused it and said how many), or, given `worktree`
//   (readDetachDelete's target, for its words only) and `ask` (keepAsked's number), is
//   checked out in that worktree. Delete (or Detach and Delete) has the owner do it, the
//   screens are told "changed" the same way, and it closes; Cancel changes nothing. A failure stays in the
//   dialog and goes to the owner's own strip or notification too. lang: as for openBranchNew.
export function openBranchDelete({ root, on = null, name, unmerged = 0, worktree = null, ask = null, chosen = false, owner = null, lang } = {}) {
  return openDialog("branch-new", { mode: "delete", root, on, name, unmerged, worktree, ask, chosen, owner, lang }, { width: 420, height: worktree ? 280 : 190 });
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
    this.spent = false; // the worktree question was answered and failed: the owner no longer holds it
    this.error = null; // git's words when Create or Delete failed
    this.handle = cx.focus_handle();
    this.scripted = p.chosen === true; // script commands that write are obeyed
    if (!this.scripted && this.root) {
      cx.spawn(async (cx) => { if (await scriptedRepo(this.git, this.root)) { this.scripted = true; cx.notify(); } });
    }
    if (this.deleting) {
      this.name = String(p.name ?? "");
      this.unmerged = Number(p.unmerged) || 0;
      // The worktree question's words; what is detached is what the owner kept (ask).
      const w = p.worktree && typeof p.worktree === "object" ? p.worktree : null;
      this.target = w ? { path: String(w.path ?? ""), unmerged: Number(w.unmerged) || 0 } : null;
      this.ask = Number.isInteger(p.ask) ? p.ask : null;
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
    if (this.waiting || this.spent || !this.root || this.writing()) return;
    this.waiting = true; this.error = null;
    cx.notify();
    const action = this.target ? "branch-delete-worktree" : "branch-delete";
    const args = { root: this.root, on: this.on, name: this.name, ...(this.target ? { ask: this.ask } : {}) };
    askOwner(this, action, args, "ui.logPanel", cx, (r) => {
      this.waiting = false;
      if (r.ok) { close(this.overlay); return; }
      // The owner takes the question before it runs anything, so pressing again could only be
      // told to ask again: Close is left, and Delete in the panel asks anew.
      if (this.target) this.spent = true;
      this.error = failureOf(this.t, r);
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
    const n = this.unmerged, shut = () => this.shut(), writing = this.writing(), said = this.error ?? writing, w = this.target;
    // The worktree question, with the branch's own commits when it has some.
    const lines = w
      ? [this.t("branches.worktreeAsk", { name: this.name, path: w.path }),
        ...(w.unmerged > 0 ? [this.t("branches.worktreeUnmerged", { n: w.unmerged, name: this.name })] : [])]
      : [this.t("dialogs.branch.unmergedLost", { n, name: this.name })];
    const note = w ? "" : this.t("dialogs.branch.noOtherHas", { n });
    const ok = w ? "branches.detachAndDelete" : "dialogs.branch.delete";
    const body = v_flex().size_full().min_h(0).px(14).py(12).gap(8)
      .children(lines.map((line) => div().w_full().child(line)))
      .when(Boolean(note), (el) => el.child(div().w_full().text_size(12).text_color(t.muted).child(note)))
      .when(Boolean(said), (el) => el.child(scrollText("branch-delete-error", said ?? "", t, { maxHeight: 40, color: this.error ? t.ansi1 : t.muted })));
    if (this.spent) return this.shell("branch-delete", this.t("dialogs.branch.deleteTitle"), t, body, [button("branch-delete-cancel", this.t("ui.close"), t, { onClick: shut })]);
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
