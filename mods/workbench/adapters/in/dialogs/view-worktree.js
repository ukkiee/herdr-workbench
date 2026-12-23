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
// Opened for a pull request (openPrWorktree, props.pr), the dialog first has the opener fetch the
// PR's branch ("worktree-fetch") and starts from it alone: Source branch can't be changed, and
// Create stays off, with the reason, until that branch is there. With no local branch of its name,
// New branch is on with the name, and the branch made tracks the remote one while it keeps that
// name. A local branch of its name that tracks another branch is still what opens, with a warning
// that names what it tracks. Esc closes the dialog while it fetches; the fetch goes on and opens nothing.
//
// props: { view: "worktree", root, on, source: { name, scope } | null, pr: { branch, remote, headRepo } |
// null, owner, lang, who, overlay }.

import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { exec, theme, run, pickFolder } from "herdr";
import { makeGit } from "../../out/git.js";
import { readHerdrSettings, homeOn, worktreeSetup } from "../../out/worktree-host.js";
import { fetchBranch } from "../../../core/app/git-branch.js";
import { remoteFailure } from "../../../core/app/git-remote.js";
import { worktreeSources, sourceOnRemote, worktreesRoot, worktreeFolder, worktreePath, createWorktree, sourceTaken } from "../../../core/app/git-worktree.js";
import { openDialog, openMenu, dialogFrame, button, checkbox, iconButton, uiGlyph, close, askOwner, writeBlock, scrollText, shownUrl, failureOf, failure, notify } from "../shared/ui.js";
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

// openPrWorktree(host, repo, pr, who): Open as Worktree… on a pull request. pr: { branch, remote,
// headRepo }, the PR's head branch, its head repository ("owner/name") and the repository's remote that
// is it; the rest as openNewWorktree takes it. Nothing while another write runs, or without all
// three names.
export function openPrWorktree(host, repo, pr, who = "ui.logPanel") {
  if (!repo || !pr?.branch || !pr.remote || !pr.headRepo || writeBlock(host, repo)) return;
  openDialog("worktree", { root: repo.root, on: repo.on ?? null, source: null, pr: { branch: pr.branch, remote: pr.remote, headRepo: pr.headRepo }, owner: host.bus.id, lang: host.lang, who }, { width: 520, height: 420 });
}

// The opener's side of "worktree-fetch" { remote, branch, headRepo } (serve-actions.js), under the lock.
// A remote whose address isn't headRepo by then fetches nothing: the dialog was opened on an earlier
// read. A request that names none is refused the same way. A remote without that branch is told in our words; any other failure as every fetch's is
// (git-remote.js remoteFailure).
export async function runWorktreeFetch(git, root, args, panel) {
  const r = await fetchBranch(git, root, { remote: args.remote, branch: args.branch, repo: typeof args.headRepo === "string" ? args.headRepo : "" });
  return r.absent ? r : remoteFailure(panel.t, r, "fetch");
}

// { remote, branch } of a request's upstream, null when it asks for none.
const upstreamOf = (value) => (typeof value?.remote === "string" && typeof value.branch === "string" ? { remote: value.remote, branch: value.branch } : null);

// The opener's side of "worktree-create" { source, newBranch, upstream, path, on } (serve-actions.js),
// under the lock: makes the worktree. A worktree git made and then failed on (a hook) counts
// as made, and git's words come as a notification: the dialog closes on it. A made one comes
// back with root, for the setup step: what it reads of the repository and the new checkout
// waits until then, out of the lock.
export async function runWorktreeCreate(git, root, args, panel) {
  const source = args.source && typeof args.source.name === "string" ? { name: args.source.name, scope: args.source.scope === "remote" ? "remote" : "local" } : null;
  const path = typeof args.path === "string" ? args.path : "";
  const r = await createWorktree(git, root, {
    source, newBranch: typeof args.newBranch === "string" ? args.newBranch : "", upstream: upstreamOf(args.upstream), path,
  });
  if (r.ok && r.msg) notify({ title: panel.t(r.msg.key, r.msg.args), body: "", level: "warning" }, panel.t);
  return r.ok ? { ...r, root } : r;
}

// openWorktree(panel, args, r, deps?), once the worktree is made (r: runWorktreeCreate's,
// with root) and the lock given back: a new space on the folder on the space's machine, then,
// for a space on this computer, the setup step (worktree-setup.js), started only after the
// dialog's answer (serveRequest calls what this returns then) and awaited by nobody, as Herdr's
// terminal app sends worktree.created once the space is open. Each failure comes as a warning
// when its command ends, the dialog long closed. Another machine's Herdr plugins can't be read from here, so
// its space gets no setup. The space gets no name, as one Herdr makes for a worktree: it then
// follows the checkout's folder and sits under the repository in the sidebar.
// deps: { open(folder, machine), setup({ path, root, branch }, report), warn(notice) }, for tests.
export function openWorktree(panel, args, r, deps = {}) {
  const t = panel.t;
  const {
    open = (folder, machine) => run("space.new", { folder, machine }),
    setup = (made, report) => worktreeSetup(made, report, panel.wait),
    warn = (n) => notify({ title: t(n.title.key, n.title.args), body: t(n.body.key, n.body.args), level: "warning" }, t),
  } = deps;
  const on = typeof args.on === "string" ? args.on : null;
  open(r.path, on ?? "");
  if (on) return undefined;
  return () => Promise.resolve()
    .then(() => setup({ path: r.path, root: r.root, branch: r.branch ?? null }, warn))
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
    // The pull request's { branch, remote, headRepo }, or null for a dialog that starts from any branch.
    // fetching: its branch is on the way. blocked: why there is no branch to start from, shown
    // until the dialog closes. apart: how far a local branch of its name is from it
    // (git-worktree.js sourceOnRemote). tracks: what that local branch tracks when it isn't the
    // PR's branch, worded, or "".
    this.pr = p.pr ?? null;
    this.fetching = false;
    this.blocked = null;
    this.apart = null;
    this.tracks = "";
    this.closed = false;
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
      if (this.closed) return;
      this.follow();
      cx.notify();
    });
    if (this.pr) { this.fetch(cx); return; }
    cx.spawn(async (cx) => {
      const r = await worktreeSources(makeGit(exec, this.on, { wait: this.wait }), this.root);
      if (this.closed) return;
      if (!r.ok) { this.error = failure(r.err, this.t); this.sources = []; cx.notify(); return; }
      this.sources = r.branches;
      const w = this.wanted;
      this.source = (w && r.branches.find((b) => b.name === w.name && b.scope === w.scope))
        ?? r.branches.find((b) => b.scope === "local" && b.name === r.current) ?? r.branches[0] ?? null;
      this.follow();
      cx.notify();
    });
  }

  // The pull request's branch: fetched by the opener, then read here. No other branch stands in
  // for it.
  fetch(cx) {
    const { remote, branch, headRepo } = this.pr;
    this.fetching = true;
    askOwner(this, "worktree-fetch", { root: this.root, on: this.on, remote, branch, headRepo }, this.who, cx, (r, cx) => {
      if (!r.ok) { this.fetching = false; this.blocked = failureOf(this.t, r, "ui.gitFailed"); return; }
      const refused = () => { this.fetching = false; this.blocked = failure(this.t("ui.hostBusy"), this.t); cx.notify(); };
      spawnOrUndo(cx, refused, async (cx) => {
        const at = await sourceOnRemote(makeGit(exec, this.on, { wait: this.wait }), this.root, { remote, branch, headRepo });
        if (this.closed) return;
        this.fetching = false;
        if (!at.ok) { this.blocked = failureOf(this.t, at, "ui.gitFailed"); cx.notify(); return; }
        this.source = at.source;
        this.apart = at.apart;
        this.tracks = this.tracksText(at.tracks);
        this.makeBranch = at.source.scope === "remote";
        if (this.makeBranch) this.branchInput.set_value(branch);
        this.follow();
        cx.notify();
      });
    });
  }

  // The remote branch the new branch is to track, or null: the pull request's, while the new
  // branch has its name.
  upstream() {
    const named = this.pr && this.source?.scope === "remote" && this.makeBranch && this.branchInput.value().trim() === this.pr.branch;
    return named ? { remote: this.pr.remote, branch: this.pr.branch } : null;
  }

  // The line on a local branch that isn't at the pull request's commit, or "".
  apartText() {
    if (!this.apart) return "";
    const { ahead, behind, err } = this.apart, args = { branch: this.pr.branch, name: `${this.pr.remote}/${this.pr.branch}` };
    if (err) return this.t("worktree.apartUnread", { ...args, err });
    if (ahead && behind) return this.t("worktree.aheadBehind", { ...args, ahead, behind });
    return ahead ? this.t("worktree.ahead", { ...args, ahead }) : behind ? this.t("worktree.behind", { ...args, behind }) : "";
  }

  // The warning on a local branch that tracks another branch than the pull request's, or "". Worded
  // once: an address it tracks may hold credentials, which are hidden.
  tracksText(tracks) {
    if (!tracks) return "";
    const { branch } = this.pr;
    if (tracks.err) return this.t("worktree.tracksUnread", { branch, err: tracks.err });
    return this.t("worktree.tracksOther", { branch, name: tracks.remote === null ? tracks.branch : `${shownUrl(tracks.remote, this.t)}/${tracks.branch}` });
  }

  close() { this.closed = true; }

  // The location follows the branch while it still shows what was suggested, in the same
  // turn as the change that moved it, so Create never sends a branch with the last one's
  // path. A remote source without a new branch is named after what follows its remote's
  // name. Until the folder is read there is no suggestion, and Create waits for a path.
  follow() {
    const s = this.source;
    const branch = (this.makeBranch && this.branchInput.value().trim()) || (this.pr ? this.pr.branch : s?.scope === "remote" ? s.local ?? s.name : s?.name) || "";
    const next = worktreePath(this.folder, branch);
    if (this.pathInput.value() === this.suggested && next !== this.suggested) this.pathInput.set_value(next);
    this.suggested = next;
  }

  // Another write on the repository, or null. This dialog's own run under `waiting` and `fetching`.
  writing() { return this.waiting || this.fetching || !this.root ? null : writeBlock(this, { root: this.root, on: this.on }); }

  ready() { return Boolean(this.source) && Boolean(this.pathInput.value().trim()) && (!this.makeBranch || Boolean(this.branchInput.value().trim())) && !this.waiting && !this.writing(); }

  ok(cx) {
    if (!this.ready()) return;
    this.waiting = true; this.error = null;
    cx.notify();
    const args = {
      root: this.root, on: this.on, source: { name: this.source.name, scope: this.source.scope },
      newBranch: this.makeBranch ? this.branchInput.value().trim() : "", upstream: this.upstream(), path: this.pathInput.value().trim(),
    };
    askOwner(this, "worktree-create", args, this.who, cx, (r) => {
      this.waiting = false;
      if (r.ok) close(this.overlay);
      else this.error = failureOf(this.t, r, "ui.gitFailed");
    });
  }

  // The Source branch list, opened where it was pressed (at: window coordinates).
  pickSource(cx, at) {
    if (this.pr || this.waiting || this.listOpen || !this.sources?.length) return;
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
    const t = theme(), b = this.source, pr = this.pr;
    let said = this.error ?? this.writing();
    if (this.blocked) said = this.blocked;
    const name = b ? b.name : pr ? `${pr.remote}/${pr.branch}` : this.sources === null ? "…" : this.t("worktree.noSources");
    // Until the pull request's branch is there, New branch has nothing to start from.
    const off = this.waiting || Boolean(pr && !b), apart = this.apartText(), upstream = this.upstream();
    const body = v_flex().size_full().min_h(0).px(14).py(12).gap(10).text_size(12.5)
      .child(h_flex().w_full().items_center().child(this.label(t, this.t("worktree.source")))
        .child(h_flex().id("worktree-source").flex_1().min_w(0).h(28).px(8).gap(6).items_center().rounded(6).border_1()
          .border_color(this.listOpen ? t.accent : t.input).bg(t.background).when(!pr, (el) => el.cursor_pointer()).when(Boolean(pr), (el) => el.opacity(0.7))
          .on_mouse_down("left", (e, cx) => { this.pickSource(cx, e.position); cx.stop_propagation(); })
          .child(div().flex_1().min_w(0).truncate().child(name))
          .when(!pr, (el) => el.child(uiGlyph("chevron-down").text_color(t.muted)))))
      .when(this.fetching, (el) => el.child(div().w_full().pl(LABEL_W).text_size(11.5).text_color(t.dim).child(this.t("worktree.fetching", { name }))))
      .when(Boolean(apart), (el) => el.child(div().w_full().pl(LABEL_W).child(scrollText("worktree-apart", apart, t, { maxHeight: 48, color: t.muted }))))
      .when(sourceTaken(b, { newBranch: this.makeBranch }), (el) => el.child(h_flex().w_full().pl(LABEL_W).gap(6).items_center().text_color(t.ansi3)
        .child(div().flex_1().min_w(0).child(`⚠ ${this.t("worktree.checkedOut")}`))))
      .when(Boolean(this.tracks) && !this.makeBranch, (el) => el.child(div().w_full().pl(LABEL_W)
        .child(scrollText("worktree-tracks", `⚠ ${this.tracks}`, t, { maxHeight: 48, color: t.ansi3 }))))
      .child(h_flex().w_full().items_center()
        .child(h_flex().w(LABEL_W).flex_none().gap(6).items_center()
          .child(checkbox("worktree-new-branch", this.makeBranch, t, { disabled: off, onClick: (_e, cx) => { this.makeBranch = !this.makeBranch; this.error = null; this.follow(); if (this.makeBranch) this.branchInput.focus(); cx.notify(); } }))
          .child(div().text_color(t.muted).child(this.t("worktree.newBranch"))))
        .child(this.field("worktree-branch", this.branchInput, t, { disabled: !this.makeBranch || off })))
      .when(Boolean(upstream), (el) => el.child(div().w_full().pl(LABEL_W).text_size(11.5).text_color(t.dim).child(this.t("worktree.tracksPr", { name: `${upstream.remote}/${upstream.branch}` }))))
      .child(h_flex().w_full().gap(6).items_center().child(this.label(t, this.t("worktree.location")))
        .child(this.field("worktree-path", this.pathInput, t))
        .when(!this.on, (el) => el.child(iconButton("worktree-pick", "folder", t, { title: this.t("worktree.pickFolder"), disabled: this.waiting, onClick: (_e, cx) => this.pickPath(cx) }))))
      .when(Boolean(this.placeNote), (el) => el.child(div().w_full().pl(LABEL_W).child(scrollText("worktree-place", this.placeNote ?? "", t, { maxHeight: 48, color: t.ansi3 }))))
      .when(!this.placeNote, (el) => el.child(div().w_full().pl(LABEL_W).text_size(11.5).text_color(t.dim).child(this.t("worktree.locationHint"))))
      .when(Boolean(said), (el) => el.child(scrollText("worktree-error", said ?? "", t, { maxHeight: 48, color: this.blocked || this.error ? t.ansi1 : t.muted })));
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
