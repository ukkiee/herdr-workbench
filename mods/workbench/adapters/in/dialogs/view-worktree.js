// New Worktree dialog: Source branch ▾ (with a warning when another worktree has it
// checked out), ☐ New branch [field], Location [path] with a line on what it is, Cancel
// and Create Worktree and Open. The location is where Herdr's own New worktree puts one
// (git-worktree.js worktreesRoot, worktreePlace, worktreePath) and follows the branch until
// it is edited; when Herdr's setting can't be used the line under it says why and the
// field stays empty for a path typed in.
//
// The dialog runs no git that writes: it asks the screen copy that opened it
// (props.owner) to make the worktree under the repository's write lock
// ("worktree-create" in serve-actions.js). That copy then, with the lock given back, runs
// the worktree setup step on this computer (afterWorktreeCreate) and opens the new space
// on the folder, on the space's machine. Herdr closes a dialog on Esc even while it waits;
// the opener still finishes, runs the setup and opens the space.
//
// props: { view: "worktree", root, on, source: { name, scope } | null, owner, lang, who, overlay }.

import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { exec, theme, run, pickFolder } from "herdr";
import { makeGit } from "../../out/git.js";
import { accessOf } from "../../out/file-access.js";
import { readHerdrSettings, folderNames, setupPlan, runHook } from "../../out/worktree-host.js";
import { worktreeSources, worktreesRoot, worktreePlace, worktreePath, createWorktree, sourceTaken } from "../../../core/app/git-worktree.js";
import { openDialog, openMenu, dialogFrame, button, checkbox, iconButton, uiGlyph, close, askOwner, writeBlock, scrollText, failureOf, failure, broadcast, notify } from "../shared/ui.js";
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

// The opener's side of "worktree-create" { source, newBranch, path, on, tag } (serve-actions.js),
// under the lock: makes the worktree.
export async function runWorktreeCreate(git, root, args) {
  const source = args.source && typeof args.source.name === "string" ? { name: args.source.name, scope: args.source.scope === "remote" ? "remote" : "local" } : null;
  return createWorktree(git, root, {
    source, newBranch: typeof args.newBranch === "string" ? args.newBranch : "", path: typeof args.path === "string" ? args.path : "",
  });
}

// The progress the opener tells the dialog that asked (props tag) while the setup runs.
const SETUP_EVENT = "worktree-setup";

// afterWorktreeCreate(panel, args, r): once the worktree is made (r: runWorktreeCreate's,
// with path and branch) and the lock given back: the worktree setup step, on this
// computer only, then a new space on the folder on the space's machine. The setup runs each
// Herdr plugin with a worktree.created command, one after another, each for at most
// worktree-setup.js SETUP_TIMEOUT; one that fails or runs out of time is a warning
// notice naming it, and the worktree stays and its space still opens.
export async function afterWorktreeCreate(panel, args, r) {
  const on = typeof args.on === "string" ? args.on : null;
  const tag = typeof args.tag === "string" ? args.tag : null;
  if (!on) await runSetup(panel, { path: r.path, branch: r.branch ?? null }, tag);
  run("space.new", { folder: r.path, machine: on ?? "", name: r.branch });
}

async function runSetup(panel, worktree, tag) {
  const t = panel.t;
  const plan = await setupPlan(worktree);
  if (!plan.ok) {
    notify({ title: t("worktree.setupSkipped"), body: t(plan.msg.key, plan.msg.args), level: "warning" }, t);
    return;
  }
  for (const hook of plan.hooks) {
    if (tag) broadcast({ type: SETUP_EVENT, tag, plugin: hook.name });
    const done = await runHook(hook);
    if (done.ok) continue;
    const body = typeof done.code === "number" ? t("worktree.setupExit", { code: done.code, said: done.err }) : t("worktree.setupStopped", { err: done.err });
    notify({ title: t("worktree.setupFailed", { plugin: hook.name }), body, level: "warning" }, t);
  }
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
    // Where suggested locations go (git-worktree.js worktreePlace), or null; placeNote: why
    // there is none. setting: the plugin the opener's setup step runs now (event).
    this.place = null;
    this.placeNote = null;
    this.setting = null;
    this.tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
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
      const [settings, home] = await Promise.all([readHerdrSettings(), accessOf(this.on).home().catch(() => null)]);
      const base = worktreesRoot(settings, home);
      const place = base.ok ? await worktreePlace(makeGit(exec, this.on, { wait: this.wait }), this.root, base.root, (folder) => folderNames(this.on, folder)) : base;
      if (place.ok) this.place = place;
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

  // The location follows the branch while it still shows what was suggested. A remote
  // source without a new branch is checked out as the local branch of its name.
  follow() {
    if (!this.root) return;
    const s = this.source;
    const branch = (this.makeBranch && this.branchInput.value().trim()) || (s?.scope === "remote" ? s.local : s?.name) || "";
    const next = worktreePath(this.place, branch);
    const now = this.pathInput.value();
    if (now === this.suggested && next !== now) this.pathInput.set_value(next);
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
      newBranch: this.makeBranch ? this.branchInput.value().trim() : "", path: this.pathInput.value().trim(), tag: this.tag,
    };
    askOwner(this, "worktree-create", args, this.who, cx, (r) => {
      this.waiting = false;
      this.setting = null;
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

  // The opener's word that its setup step runs a plugin for this dialog's worktree.
  event(e, cx) {
    if (e?.type !== SETUP_EVENT || e.tag !== this.tag || !this.waiting || typeof e.plugin !== "string") return;
    this.setting = e.plugin;
    cx.notify();
  }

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
        button("worktree-ok", this.waiting && this.setting ? this.t("worktree.settingUp", { plugin: this.setting }) : this.t("worktree.create"), t, { kind: "primary", disabled: !this.ready() && !this.waiting, busy: this.waiting, onClick: (_e, cx) => this.ok(cx) }),
      ],
    }).track_focus(this.handle).on_key_down((e, cx) => {
      if (e.key !== "escape") return;
      this.shut();
      cx.stop_propagation();
    });
  }
}
