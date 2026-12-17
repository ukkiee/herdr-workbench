// New Worktree dialog: Source branch ▾ (with a warning when another worktree has it
// checked out), ☐ New branch [field], Location [path] with a line on what it is, Cancel
// and Create Worktree and Open. The location is where Herdr puts a worktree it makes
// (git-worktree.js worktreesRoot, worktreeFolder, worktreePath) and follows the branch until
// it is edited; when Herdr's setting or the repository's folder can't be read the line under
// it says why and the field stays empty for a path typed in.
//
// The dialog runs no git that writes: it asks the screen copy that opened it
// (props.owner) to make the worktree under the repository's write lock
// ("worktree-create" in serve-actions.js). Once the lock is given back that copy opens the
// new space on the folder, on the space's machine, and answers the dialog; then, for a space on
// this computer, it runs the setup step with nobody waiting on it. Herdr closes a dialog on Esc
// even while it waits; the opener still finishes and opens the space.
//
// props: { view: "worktree", root, on, source: { name, scope } | null, owner, lang, who, overlay }.

import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { exec, theme, run, pickFolder } from "herdr";
import { makeGit } from "../../out/git.js";
import { readHerdrSettings, homeOn, worktreeSetup } from "../../out/worktree-host.js";
import { worktreeSources, worktreesRoot, worktreeFolder, worktreePath, createWorktree, sourceTaken, repositoryName } from "../../../core/app/git-worktree.js";
import { openDialog, openMenu, dialogFrame, button, checkbox, iconButton, uiGlyph, close, askOwner, writeBlock, scrollText, failureOf, failure, notify } from "../shared/ui.js";
import { spawnOrUndo } from "../logic/later.js";

// openNewWorktree(host, repo, source, who): New Worktree… from the VCS widget popup
// (source null: the current branch) or a branch's menu (source { name, scope }). host:
// the opening screen (its bus, lang); repo: { root, on }; who: the host's name key for the
// words when it doesn't answer. Nothing while another write runs.
export function openNewWorktree(host, repo, source, who = "ui.logPanel") {
  if (!repo || writeBlock(host, repo)) return;
  const from = source && (source.scope === "local" || source.scope === "remote") && source.name ? { name: source.name, scope: source.scope } : null;
  openDialog("worktree", { root: repo.root, on: repo.on ?? null, source: from, owner: host.bus.id, lang: host.lang, who }, { width: 520, height: 300 });
}

// The opener's side of "worktree-create" { source, newBranch, path, on } (serve-actions.js),
// under the lock: makes the worktree. A worktree git made and then failed on (a hook) counts
// as made, and git's words come as a notification: the dialog closes on it. A made one comes
// back with label, the repository's name for the setup's event (git-worktree.js
// repositoryName; the folder's name when git can't say).
export async function runWorktreeCreate(git, root, args, panel) {
  const source = args.source && typeof args.source.name === "string" ? { name: args.source.name, scope: args.source.scope === "remote" ? "remote" : "local" } : null;
  const path = typeof args.path === "string" ? args.path : "";
  const r = await createWorktree(git, root, {
    source, newBranch: typeof args.newBranch === "string" ? args.newBranch : "", path,
  });
  if (r.ok && r.msg) notify({ title: panel.t(r.msg.key, r.msg.args), body: "", level: "warning" }, panel.t);
  if (!r.ok) return r;
  const name = await repositoryName(git, root);
  return { ...r, label: name.ok ? name.name : String(root ?? "").replace(/\/+$/, "").split("/").pop() ?? "" };
}

// openWorktree(panel, args, r, deps?), once the worktree is made (r: runWorktreeCreate's,
// with label) and the lock given back: a new space on the folder on the space's machine, then,
// for a space on this computer, the setup step (worktree-setup.js), started only after the
// dialog's answer (serveRequest calls what this returns then) and awaited by nobody, as Herdr's
// terminal app sends worktree.created once the space is open. Its failures come as warnings when
// it ends, the dialog long closed. Another machine's Herdr plugins can't be read from here, so
// its space gets no setup. The space gets no name, as one Herdr makes for a worktree: it then
// follows the checkout's folder and sits under the repository in the sidebar.
// deps: { open(folder, machine), setup(worktree, label), warn(notice) }, for tests.
export function openWorktree(panel, args, r, deps = {}) {
  const t = panel.t;
  const {
    open = (folder, machine) => run("space.new", { folder, machine }),
    setup = worktreeSetup,
    warn = (n) => notify({ title: t(n.title.key, n.title.args), body: t(n.body.key, n.body.args), level: "warning" }, t),
  } = deps;
  const on = typeof args.on === "string" ? args.on : null;
  open(r.path, on ?? "");
  if (on) return undefined;
  return () => Promise.resolve()
    .then(() => setup({ path: r.path, branch: r.branch ?? null }, String(r.label ?? "")))
    .then(({ notices }) => { for (const n of notices) warn(n); })
    .catch((error) => warn({ title: { key: "worktree.setupSkipped", args: {} }, body: { key: "worktree.setupError", args: { err: String(error?.message ?? error) } } }));
}

const LABEL_W = 110;

export default class NewWorktree {
  init(p, cx) {
    this.overlay = p.overlay;
    this.root = p.root ?? null;
    this.on = p.on ?? null;
    this.owner = p.owner ?? null;
    this.who = typeof p.who === "string" ? p.who : "ui.logPanel";
    this.wanted = p.source ?? null;
    this.sources = null;
    this.source = null;
    this.makeBranch = false;
    this.waiting = false;
    this.error = null;
    this.suggested = "";
    // The folder suggested locations go in (git-worktree.js worktreeFolder), or null until it
    // is read; placeNote: why there is none.
    this.folder = null;
    this.placeNote = null;
    this.handle = cx.focus_handle();
    this.branchInput = InputState.new({ value: "" });
    this.branchInput.on("change", (_e, cx) => {
      if (this.branchInput.value().trim()) this.makeBranch = true;
      this.error = null; this.follow(); cx.notify();
    });
    this.branchInput.on("submit", (_e, cx) => this.ok(cx));
    this.pathInput = InputState.new({ value: "" });
    this.pathInput.on("change", (_e, cx) => { this.error = null; cx.notify(); });
    this.pathInput.on("submit", (_e, cx) => this.ok(cx));
    this.read(cx);
  }

  read(cx) {
    if (!this.root) return;
    cx.spawn(async (cx) => {
      const [settings, home] = await Promise.all([readHerdrSettings(), homeOn(this.on)]);
      const base = worktreesRoot(settings, home);
      const place = base.ok ? await worktreeFolder(makeGit(exec, this.on, { wait: this.wait }), this.root, base.root) : base;
      if (place.ok) this.folder = place.folder;
      else this.placeNote = failureOf(this.t, place);
      this.follow();
      cx.notify();
    });
    cx.spawn(async (cx) => {
      const r = await worktreeSources(makeGit(exec, this.on, { wait: this.wait }), this.root);
      if (!r.ok) { this.error = failure(r.err, this.t); this.sources = []; cx.notify(); return; }
      this.sources = r.branches;
      const w = this.wanted;
      this.source = (w && r.branches.find((b) => b.name === w.name && b.scope === w.scope))
        ?? r.branches.find((b) => b.scope === "local" && b.name === r.current) ?? r.branches[0] ?? null;
      this.follow();
      cx.notify();
    });
  }

  // The location follows the branch while it still shows what was suggested, in the same
  // turn as the change that moved it, so Create never sends a branch with the last one's
  // path. A remote source without a new branch is named after what follows its remote's
  // name. Until the folder is read there is no suggestion, and Create waits for a path.
  follow() {
    const s = this.source;
    const branch = (this.makeBranch && this.branchInput.value().trim()) || (s?.scope === "remote" ? s.local ?? s.name : s?.name) || "";
    const next = worktreePath(this.folder, branch);
    if (this.pathInput.value() === this.suggested && next !== this.suggested) this.pathInput.set_value(next);
    this.suggested = next;
  }

  // Another write on the repository, or null. This dialog's own runs under `waiting`.
  writing() { return this.waiting || !this.root ? null : writeBlock(this, { root: this.root, on: this.on }); }

  ready() { return Boolean(this.source) && Boolean(this.pathInput.value().trim()) && (!this.makeBranch || Boolean(this.branchInput.value().trim())) && !this.waiting && !this.writing(); }

  ok(cx) {
    if (!this.ready()) return;
    this.waiting = true; this.error = null;
    cx.notify();
    const args = {
      root: this.root, on: this.on, source: { name: this.source.name, scope: this.source.scope },
      newBranch: this.makeBranch ? this.branchInput.value().trim() : "", path: this.pathInput.value().trim(),
    };
    askOwner(this, "worktree-create", args, this.who, cx, (r) => {
      this.waiting = false;
      if (r.ok) close(this.overlay);
      else this.error = failureOf(this.t, r, "ui.gitFailed");
    });
  }

  // The Source branch list, opened where it was pressed (at: window coordinates).
  pickSource(cx, at) {
    if (this.waiting || this.listOpen || !this.sources?.length) return;
    this.listOpen = true;
    cx.notify();
    spawnOrUndo(cx, () => { this.listOpen = false; }, async (cx) => {
      const items = [];
      this.sources.forEach((b, i) => {
        items.push({ label: b.name, value: String(i), checked: b === this.source, rule: i > 0 && b.scope !== this.sources[i - 1].scope });
      });
      const picked = await openMenu(this.bus, items, { width: 300, at, lang: this.lang });
      this.listOpen = false;
      const b = picked == null ? null : this.sources[Number(picked)];
      if (!this.waiting && b) { this.source = b; this.error = null; this.follow(); }
      cx.notify();
    });
  }

  // The system's folder picker is on this computer only.
  pickPath(cx) {
    if (this.waiting || this.on) return;
    cx.spawn(async (cx) => {
      const folder = await pickFolder({ prompt: this.t("worktree.pickFolder") });
      if (folder) { this.pathInput.set_value(folder); this.error = null; }
      cx.notify();
    });
  }

  shut() { if (!this.waiting) close(this.overlay); }

  label(t, text) { return div().w(LABEL_W).flex_none().text_color(t.muted).child(text); }

  field(id, state, t, { disabled = false } = {}) {
    return div().id(id).flex_1().min_w(0).h(28).px(8).flex().items_center().rounded(6).border_1()
      .border_color(t.input).bg(t.background).cursor_text().when(disabled, (el) => el.opacity(0.5))
      .on_mouse_down("left", (_e, cx) => { if (!disabled) state.focus(); cx.stop_propagation(); })
      .child(Input.new(state).w_full().h_full().text_size(13).text_color(t.foreground));
  }

  render() {
    const t = theme(), said = this.error ?? this.writing(), b = this.source;
    const name = this.sources === null ? "…" : b ? b.name : this.t("worktree.noSources");
    const body = v_flex().size_full().min_h(0).px(14).py(12).gap(10).text_size(12.5)
      .child(h_flex().w_full().items_center().child(this.label(t, this.t("worktree.source")))
        .child(h_flex().id("worktree-source").flex_1().min_w(0).h(28).px(8).gap(6).items_center().rounded(6).border_1()
          .border_color(this.listOpen ? t.accent : t.input).bg(t.background).cursor_pointer()
          .on_mouse_down("left", (e, cx) => { this.pickSource(cx, e.position); cx.stop_propagation(); })
          .child(div().flex_1().min_w(0).truncate().child(name))
          .child(uiGlyph("chevron-down").text_color(t.muted))))
      .when(sourceTaken(b, { newBranch: this.makeBranch }), (el) => el.child(h_flex().w_full().pl(LABEL_W).gap(6).items_center().text_color(t.ansi3)
        .child(div().flex_1().min_w(0).child(`⚠ ${this.t("worktree.checkedOut")}`))))
      .child(h_flex().w_full().items_center()
        .child(h_flex().w(LABEL_W).flex_none().gap(6).items_center()
          .child(checkbox("worktree-new-branch", this.makeBranch, t, { disabled: this.waiting, onClick: (_e, cx) => { this.makeBranch = !this.makeBranch; this.error = null; this.follow(); if (this.makeBranch) this.branchInput.focus(); cx.notify(); } }))
          .child(div().text_color(t.muted).child(this.t("worktree.newBranch"))))
        .child(this.field("worktree-branch", this.branchInput, t, { disabled: !this.makeBranch })))
      .child(h_flex().w_full().gap(6).items_center().child(this.label(t, this.t("worktree.location")))
        .child(this.field("worktree-path", this.pathInput, t))
        .when(!this.on, (el) => el.child(iconButton("worktree-pick", "folder", t, { title: this.t("worktree.pickFolder"), disabled: this.waiting, onClick: (_e, cx) => this.pickPath(cx) }))))
      .when(Boolean(this.placeNote), (el) => el.child(div().w_full().pl(LABEL_W).child(scrollText("worktree-place", this.placeNote ?? "", t, { maxHeight: 48, color: t.ansi3 }))))
      .when(!this.placeNote, (el) => el.child(div().w_full().pl(LABEL_W).text_size(11.5).text_color(t.dim).child(this.t("worktree.locationHint"))))
      .when(Boolean(said), (el) => el.child(scrollText("worktree-error", said ?? "", t, { maxHeight: 48, color: this.error ? t.ansi1 : t.muted })));
    return dialogFrame("worktree", this.t("worktree.title"), t, {
      body, onClose: () => this.shut(),
      footer: [
        button("worktree-cancel", this.t("dialogs.cancel"), t, { disabled: this.waiting, onClick: () => this.shut() }),
        button("worktree-ok", this.t("worktree.create"), t, { kind: "primary", disabled: !this.ready() && !this.waiting, busy: this.waiting, onClick: (_e, cx) => this.ok(cx) }),
      ],
    }).track_focus(this.handle).on_key_down((e, cx) => {
      if (e.key !== "escape") return;
      this.shut();
      cx.stop_propagation();
    });
  }
}
