// workbench: one mod, many screens. A copy is either a file screen (editor-pane.js: an editor
// pane beside a conversation, alone in a tab, or in a layout's block; file-popup.js: the file
// popup, the path picker) or a git screen's (GitTools below); entry-screen.js isViewer tells
// them apart by the props. For a git
// screen the layout, an overlay or a tab says which screen it is with props.view; this file
// only routes. Git screens live in view-*.js.
//
// A screen is a plain class (default export of its file):
//   init(props, cx)      once; props is props() (view, overlay id, whatever the opener passed)
//   render(cx)           returns the element tree
//   command(name, cx)    optional: a `<installed name>.<name>` key or script command, for shown copies
//   event(e, cx)         optional: something another screen broadcast (ui.js `broadcast`)
//   close(cx)            optional: the last call before the copy goes (250 ms at most)
//   serve(e, cx)         optional: a dialog's request { key, action, args } for this copy
//                        to run (ui.js `serveRequest`); returns true when it took it
//   this.bus             set before init: this copy's side of the bus, for ui.js
//                        `openMenu` and `answerMenu` (never another copy's); an editor
//                        pane gets one too, for its tab menu (withBus)
//   this.locks           set before init: this copy's side of the repository write locks
//                        (ui.js `takeWrite`, `writeBlock`)
//   this.wait            set before init: this copy's clock, wait(ms, ring) → stop (clock.js);
//                        handed to makeGit (git.js `wait`) so a git call whose answer never
//                        comes doesn't hold the screen
//   this.lang, this.t    set before init: the copy's language ("en" | "ko") and its
//                        t(key, args) (i18n.js). Both are replaced when the system's
//                        language turns out different, followed by a redraw: call
//                        this.t when drawing, and word again any text kept from before
//                        in spoke(cx) (optional), called right after they are replaced.
//   A screen never assigns these fields: its own state goes in fields of other names
//   (screen-fields.test.mjs fails on `this.wait ??= …` and the like).
//
// The copy's language: props.lang when the opener gave one (dialogs and menus get the
// opener's, ui.js openDialog/openMenu), else the language last read on this computer
// (ui.js rememberedLang), else English; a copy without props.lang then reads the
// system's language and switches when it differs. Right after the app starts the system
// may not answer yet: the copy asks again, and follows what another copy remembered.

import { View, div } from "gpui-kit";
import { props, nextCommand, theme } from "herdr";
import { popupOf } from "./core/app/viewer-popup.js";
import { subscribe, broadcast, lockSide, LOCK_BEAT, UNKNOWN, openCommitPanel, openMenu, close, speakAs, fixedLang, rememberedLang, rememberLang, claimTab, tabRecorded } from "./adapters/in/shared/ui.js";
import { readSystemLang } from "./adapters/out/system-lang.js";
import { isTabScreen } from "./adapters/in/logic/focus-repo.js";
import { isViewer, OPEN_COMMIT_PANEL } from "./adapters/in/logic/entry-screen.js";
import EditorPane from "./adapters/in/viewer/editor-pane.js";
import { ViewerPopup, PickerOverlay } from "./adapters/in/viewer/file-popup.js";
import { letGo } from "./adapters/in/logic/let-go.js";
import { translator } from "./core/i18n/i18n.js";
import { warmIcons } from "./adapters/in/logic/icon-theme.js";
import Commit from "./adapters/in/panels/view-commit.js";
import Log from "./adapters/in/panels/view-log.js";
import Diff from "./adapters/in/tabs/view-diff.js";
import Push from "./adapters/in/dialogs/view-push.js";
import Rollback from "./adapters/in/dialogs/view-rollback.js";
import Restore from "./adapters/in/dialogs/view-restore.js";
import BranchNew from "./adapters/in/dialogs/view-branch-new.js";
import Menu from "./adapters/in/dialogs/view-menu.js";
import IconSheet from "./adapters/in/tabs/view-icon-sheet.js";
import LogButton from "./adapters/in/panels/view-log-button.js";
import PanelTabs from "./adapters/in/panels/view-panel-tabs.js";
import DeletedBranches from "./adapters/in/dialogs/view-deleted-branches.js";
import Files from "./adapters/in/panels/view-files.js";
import { recordWith } from "./adapters/out/git.js";
import { makeClock } from "./adapters/out/clock.js";
import { oneTimer } from "./adapters/in/logic/later.js";
import { recordGit } from "./adapters/out/app-files.js";
import { sweepDrafts } from "./adapters/out/draft-store.js";
import { SweepTurn } from "./core/app/drafts.js";
import { draftHost } from "./adapters/in/viewer/file-view.js";
import Console from "./adapters/in/tabs/view-console.js";
import CompareFiles, { FileDiff } from "./adapters/in/tabs/view-compare-files.js";
import FileTab from "./adapters/in/tabs/view-file.js";
import CompareBranches from "./adapters/in/tabs/view-compare-branches.js";
import Conflicts from "./adapters/in/dialogs/view-conflicts.js";
import Reset from "./adapters/in/dialogs/view-reset.js";
import ResetHead from "./adapters/in/dialogs/view-reset-head.js";
import RevisionTree from "./adapters/in/tabs/view-revision-tree.js";
import HistoryTab from "./adapters/in/tabs/view-history-tab.js";
import Patch from "./adapters/in/dialogs/view-patch.js";
import GoToHash from "./adapters/in/dialogs/view-go-to-hash.js";
import MergeRevisions from "./adapters/in/dialogs/view-merge-revisions.js";
import Stash from "./adapters/in/dialogs/view-stash.js";
import Unstash from "./adapters/in/dialogs/view-unstash.js";
import VcsWidget from "./adapters/in/panels/view-vcs-widget.js";
import PrButton from "./adapters/in/panels/view-pr-button.js";
import StatusBar from "./adapters/in/panels/view-status-bar.js";
import SystemPopup from "./adapters/in/dialogs/view-system-popup.js";
import AgentPopup from "./adapters/in/dialogs/view-agent-popup.js";
import StatusSettings from "./adapters/in/dialogs/view-status-settings.js";
import PrPopup from "./adapters/in/dialogs/view-pr-popup.js";
import VcsPopup from "./adapters/in/dialogs/view-vcs-popup.js";
import VcsOps, { vcsOpsCommand, VCS_COMMANDS } from "./adapters/in/dialogs/view-vcs-ops.js";
import Reword from "./adapters/in/dialogs/view-reword.js";
import Squash from "./adapters/in/dialogs/view-squash.js";
import DropCommits from "./adapters/in/dialogs/view-drop-commits.js";
import Smart from "./adapters/in/dialogs/view-smart.js";
import Tag from "./adapters/in/dialogs/view-tag.js";
import RenameBranch from "./adapters/in/dialogs/view-rename-branch.js";
import Remote from "./adapters/in/dialogs/view-remote.js";
import Pull from "./adapters/in/dialogs/view-pull.js";
import UpdateProject from "./adapters/in/dialogs/view-update-project.js";
import UpdateInfo from "./adapters/in/tabs/view-update-info.js";
import Extract from "./adapters/in/dialogs/view-extract.js";
import Merge from "./adapters/in/dialogs/view-merge.js";
import Rebase from "./adapters/in/dialogs/view-rebase.js";
import InteractiveRebase from "./adapters/in/dialogs/view-interactive-rebase.js";
import NewWorktree from "./adapters/in/dialogs/view-worktree.js";
import CheckoutRef from "./adapters/in/dialogs/view-checkout-ref.js";
import CreatePatch from "./adapters/in/dialogs/view-create-patch.js";
import ApplyPatch from "./adapters/in/dialogs/view-apply-patch.js";
import Remotes from "./adapters/in/dialogs/view-remotes.js";
import FileName from "./adapters/in/dialogs/view-file-name.js";
import Trash from "./adapters/in/dialogs/view-trash.js";

// The Git console's recorder: one function for every copy, so each copy installs the same one.
const recordConsole = (call) => recordGit(call, broadcast);

// When the system's language isn't known yet, how long to wait before each next ask.
const ASK_AGAIN = [1000, 3000, 10000];

// The screen table: props.view → the screen's class.
export const VIEWS = {
  "commit": Commit, // Commit panel: the `changes` block of the workbench layout
  "log": Log, // Log panel: the Log tab of the workbench layout's Git panel (the `git-log` stack)
  "log-button": LogButton, // Git button: the `git-log-button` block right of the tab bar
  "panel-tabs": PanelTabs, // Git panel tab line: the header of the `git-log` stack
  "diff": Diff, // a file's diff: Diff popup (openOverlay, the default), a pane beside (pane.split) or a Diff tab (tab.new), each { mod, props }
  "push": Push, // Push dialog
  "rollback": Rollback, // Rollback dialog
  "restore": Restore, // Restore dialog
  "branch-new": BranchNew, // New Branch dialog
  "menu": Menu, // popup menus (ui.js `openMenu`)
  "icon-sheet": IconSheet, // every Icon theme icon, for checking: tab.new { mod, props } only
  "deleted-branches": DeletedBranches, // Deleted Branches dialog
  "files": Files, // Files panel: the `files` block of the workbench layout
  "console": Console, // Git console: the Git panel's Console tab (props.panel), else a space tab (ui.js showConsole)
  "compare-files": CompareFiles, // working tree, local and version compare tabs (space-tabs.js)
  "compare-diff": FileDiff, // one file between two revisions: opens as "diff" does
  "compare-file": FileTab, // Revision file tab: one file as a commit has it, or as on disk in tabs saved before, read only: tab.new { mod, props }
  "compare-branches": CompareBranches, // branch compare tab (space-tabs.js)
  "conflicts": Conflicts, // Conflicts dialog (view-conflicts.js openConflicts)
  "reset": Reset, // Git Reset dialog (view-reset.js openReset)
  "reset-head": ResetHead, // Reset Head dialog (view-reset-head.js openResetHead)
  "revision-tree": RevisionTree, // repository at revision tab (space-tabs.js)
  "history": HistoryTab, // history up to here tab (space-tabs.js)
  "patch": Patch, // Patch File Settings dialog
  "go-to-hash": GoToHash, // Go to Hash/Branch/Tag popup
  "merge-revisions": MergeRevisions, // Merge Revisions dialog (Resolve Manually in the Conflicts dialog)
  "stash": Stash, // Stash dialog, and the Drop and Clear questions (view-stash.js openStash, openStashConfirm)
  "unstash": Unstash, // Unstash dialog (view-unstash.js openUnstash)
  "vcs-widget": VcsWidget, // VCS widget: the `git-vcs-widget` block left of the Git button
  "pr-button": PrButton, // PR button: the `git-pr-button` block between the VCS widget and the Git button
  "pr-popup": PrPopup, // PR popup: a press on the PR button (view-pr-button.js press)
  "status-bar": StatusBar, // Status bar: a row of Status items along the window
  "system-popup": SystemPopup, // System popup: a System item's press on the Status bar (view-status-bar.js openPopup)
  "agent-popup": AgentPopup, // Agent popup: an Agent item's press on the Status bar (view-status-bar.js openPopup)
  "status-settings": StatusSettings, // Settings popup: the Status bar's settings button or a right press on it (view-status-bar.js openPopup)
  "vcs-popup": VcsPopup, // VCS widget popup, and the question before an abort
  "vcs-ops": VcsOps, // VCS Operations popup (cmd-shift-v, view-vcs-ops.js vcsOpsCommand)
  "reword": Reword, // Edit Commit Message dialog (view-reword.js openReword)
  "squash": Squash, // Squashed Commit Message dialog (view-squash.js openSquash)
  "drop-commits": DropCommits, // Drop Commits confirmation (view-drop-commits.js openDropCommits)
  "smart": Smart, // Smart dialog: local changes in the way of a request (view-smart.js openSmart)
  "tag": Tag, // New Tag dialog (view-tag.js openTag)
  "rename-branch": RenameBranch, // Rename Branch dialog (view-rename-branch.js openRenameBranch)
  "remote": Remote, // Define Remote dialog and the Remove Remote question (view-remote.js)
  "pull": Pull, // Pull dialog (view-pull.js openPull)
  "update-project": UpdateProject, // Update Project dialog (view-update-project.js openUpdateProject)
  "update-info": UpdateInfo, // Update Info tab: what an update brought in (view-update-info.js openUpdateInfo)
  "extract": Extract, // Extract Selected Changes dialog, and the first-commit question (view-extract.js openExtract)
  "merge": Merge, // Merge dialog (view-merge.js openMerge)
  "rebase": Rebase, // Rebase dialog (view-rebase.js openRebase)
  "interactive-rebase": InteractiveRebase, // Rebasing Commits dialog (view-interactive-rebase.js openInteractiveRebase)
  "worktree": NewWorktree, // New Worktree dialog (view-worktree.js openNewWorktree)
  "checkout-ref": CheckoutRef, // Checkout Tag or Revision popup (view-checkout-ref.js checkoutRefFrom)
  "create-patch": CreatePatch, // Create Patch dialog on local changes (view-create-patch.js createPatchFrom)
  "apply-patch": ApplyPatch, // Apply Patch dialog, from a file or the clipboard (view-apply-patch.js openApplyPatch)
  "remotes": Remotes, // Git Remotes dialog (view-remotes.js openRemotes)
  "file-name": FileName, // name dialog of the Files panel: new file, new folder, rename, duplicate (view-file-name.js openFileName)
  "trash": Trash, // Move to Trash dialog of the Files panel (view-trash.js openTrash)
};

// The overlay another mod opens with props.view OPEN_COMMIT_PANEL (entry-screen.js) to show the
// Commit panel. No single app command both selects a stack child and shows its hidden parent,
// and a mod command only reaches copies that are already shown, so this copy does the two steps
// and closes itself.
class OpenCommitPanel {
  init(p) { openCommitPanel(); close(p.overlay); }
  render() { return div(); }
}

class Unknown {
  init(p) { this.view = p.view; }
  render() { return div().p(12).text_color(theme().dim).child(this.t("ui.noScreen", { view: this.view ?? "" })); }
}

// A git screen's copy: the screen props.view names, with the bus, locks, clock and language
// every git screen gets.
class GitTools {
  init(_props, cx) {
    const p = props() ?? {};
    // What render leaves to a timer, one at a time (later.js).
    this.turning = oneTimer();
    this.claiming = oneTimer();
    // Made here, per copy: the modules may be shared by every copy (ui.js).
    this.events = subscribe(p.view === "log" && !isTabScreen(p));
    this.locks = lockSide(this.events.id);
    this.screen = new (p.view === OPEN_COMMIT_PANEL ? OpenCommitPanel : VIEWS[p.view] ?? Unknown)();
    this.screen.bus = this.events;
    this.screen.locks = this.locks;
    // One timer for all the copy's git calls (clock.js). init's cx is the copy's async
    // context: valid across awaits while the copy lives, and it throws once the copy closes
    // (the runner then waits without a limit).
    this.clock = makeClock((ms, fire) => cx.timer.after(ms, fire));
    this.screen.wait = this.clock.wait;
    const fixed = fixedLang(p);
    this.fixed = Boolean(fixed);
    this.speak(fixed ?? rememberedLang() ?? "en");
    // Here, not in a screen's first render: the copies share the module, so only the
    // first copy pays for it.
    warmIcons();
    // Every runner records its writes in the Git console (git.js). Each copy installs the
    // same function, before its screen can run git.
    recordWith(recordConsole);
    this.say(() => this.screen.init(p, cx));
    // A tab's screen records its pane with its repository, so the panels follow that
    // repository while the tab has the focus (ui.js claimTab). Again from render while
    // it has no record: the pane may be known only once the tab has the focus.
    this.props = p;
    this.tabPane = null;
    this.claimTab(cx);
    if (!fixed) this.askLang(cx, 0);
    // A lock this copy holds stays alive only while it beats (lock.js STALE). Writes
    // nothing while the copy holds none.
    cx.timer.every(LOCK_BEAT, () => this.locks.beat());
    // In both loops one command or event that throws (a task or timer the host refused, past
    // its limit) ends neither loop: the copy would never hear another.
    cx.spawn(async (cx) => {
      for (;;) {
        const name = await nextCommand();
        try {
          // cmd-shift-v and cmd-shift-n reach every shown copy; the Log or Commit panel takes it.
          if (Object.prototype.hasOwnProperty.call(VCS_COMMANDS, name)) this.say(() => vcsOpsCommand(this.screen, p.view, cx, { folder: p.folder ?? null, item: VCS_COMMANDS[name] }));
          else this.say(() => this.screen.command?.(name, cx));
        } catch { /* this command is lost; the next one comes */ }
        cx.notify();
      }
    });
    cx.spawn(async (cx) => {
      for (;;) {
        const e = await this.events.next();
        if (!e) return;
        let served = false;
        try {
          if (e.type === "request") served = this.say(() => this.screen.serve?.(e, cx));
          else this.say(() => this.screen.event?.(e, cx));
        } catch { /* this event is lost; the next one comes */ }
        // Answered either way, so the dialog never waits for a screen that can't run it (an
        // answer already given stands).
        if (e.type === "request" && !served) this.events.answer(e.key, { ok: false, err: this.t("ui.cantServe"), msg: { key: "ui.cantServe" } });
        cx.notify();
      }
    });
  }

  // Reads the system's language and remembers it for every copy; not known, it asks
  // again a few times.
  askLang(cx, attempt) {
    cx.spawn(async (cx) => {
      const lang = await readSystemLang();
      if (!lang) {
        if (attempt < ASK_AGAIN.length) cx.timer.after(ASK_AGAIN[attempt], (cx) => this.askLang(cx, attempt + 1));
        return;
      }
      rememberLang(lang);
      this.turnTo(lang, cx);
    });
  }

  // Switches the copy to `lang` when it speaks another, and draws again.
  turnTo(lang, cx) {
    if (!lang || lang === this.lang) return;
    this.speak(lang);
    this.say(() => this.screen.spoke?.(cx));
    cx.notify();
  }

  // The copy's language, on this view and its screen.
  speak(lang) {
    this.t = translator(lang);
    this.lang = this.t.lang;
    this.screen.t = this.t;
    this.screen.lang = this.lang;
  }

  // Runs one of the screen's calls with the shared parts speaking its language (ui.js
  // speakAs): what they word while it runs is in this copy's language.
  say(fn) { return speakAs(this.t, fn); }

  render(cx) {
    // What other copies posted since this one last looked (ui.js): the loop in init gets it.
    this.events.pump(cx);
    // The remembered language changed (another copy read the system's): this copy follows.
    // In a timer: nothing may be redrawn from inside render.
    if (!this.fixed && (rememberedLang() ?? this.lang) !== this.lang) this.turning.after(cx, 0, (cx) => this.turnTo(rememberedLang(), cx));
    if (isTabScreen(this.props) && !tabRecorded(this.tabPane)) this.claimTab(cx);
    return this.say(() => this.screen.render(cx));
  }

  // In a timer: the shared value can't be set from inside render.
  claimTab(cx) {
    if (!isTabScreen(this.props)) return;
    this.claiming.after(cx, 0, () => {
      this.tabPane = claimTab(this.props) ?? this.tabPane;
      // The screen may ask which tab it is in (view-console.js).
      this.screen.tabPane = this.tabPane;
    });
  }

  async close(cx) {
    // A dialog may wait on a write this copy took: it is told the result is unknown (git
    // may still be running), never that nothing started.
    this.events.stop(UNKNOWN);
    // First and synchronous: the 250 ms may run out in the screen's own close.
    this.locks.releaseAll();
    // The pane's entry in git-tools.tabs stays: close runs when the app quits too, and the
    // copy that starts again finds its pane by that entry (ui.js claimTab). A closed pane's
    // entry goes at the next write of the record.
    // The calls still waiting let go of their deadlines, and the clock's timer goes.
    this.clock.close();
    // The screen's own close first (it answers a menu, releases an editor), then what the
    // screen held: closed, it is never freed, so its data goes now (let-go.js).
    try { await this.say(() => this.screen.close?.(cx)); }
    finally {
      letGo(this.screen);
      // The props too: a dialog's are what its opener passed (the files, the commits).
      this.props = null;
    }
  }
}

// The file screen for its props: the file popup (viewer-popup.js popupProps), the path picker
// (any other overlay: mod.open, the mod.json overlay), else an editor pane.
// owner: the Workbench copy, which holds the cleanup's turn while its editor pane does (sweepOnce).
function viewerCopy(given, cx, owner) {
  if (popupOf(props()) ?? popupOf(given)) return new ViewerPopup();
  if (props()?.overlay ?? given?.overlay) return new PickerOverlay();
  owner.sweeper = true;
  sweepOnce(owner, cx);
  return withBus(new EditorPane(), cx);
}

// The editor panes' drafts not written for 30 days go (draft-store.js sweepDrafts), once each
// time the mod loads (a start of Herdr, an install), a while after an editor pane starts, out of
// the way of its first reads. Drafts of open panes are written as they are typed, so only those
// left alone that long go. One pane at a time holds the turn (drafts.js SweepTurn): one closed
// before its cleanup ended, or whose cleanup failed or could not look at every folder, leaves it to the next editor pane that
// draws, an open one included: every editor pane asks for the turn as it draws (render), and the
// closing pane's change of the open panes' list draws every mod again.
const SWEEP_AFTER_MS = 10000;
const sweeps = new SweepTurn();

// A timer the host refuses gives the turn back (SweepTurn take), and the render goes on: the next
// one asks again. A cleanup that failed or saw only part of the drafts folder gives it back too.
function sweepOnce(owner, cx) {
  sweeps.take(owner, () => {
    owner.sweepTimer = cx.timer.after(SWEEP_AFTER_MS, () => {
      owner.sweepTimer = null;
      sweepDrafts(draftHost, Math.floor(Date.now() / 1000)).then((outcome) => sweeps.settle(owner, outcome));
    });
  });
}

// The copy goes: its cleanup's timer with it, and the turn back for the next pane.
function sweepEnd(owner) {
  owner.sweepTimer?.cancel();
  owner.sweepTimer = null;
  sweeps.release(owner);
}

// An editor pane's side of the bus and its menu (ui.js openMenu on that bus), set before its
// init: the answer of a menu it opens settles in its own pump. The file screens' modules do not
// import ui.js, so the menu is handed over here. Every event is taken, so none pile up in its
// queue, and handed to the pane's event with the cx of this task, which lives as long as the
// copy: the pane's HEAD watches start their reads with it. The pane looks only at "changed"; the
// loop ends when the copy's close stops the bus.
function withBus(pane, cx) {
  const bus = subscribe();
  pane.bus = bus;
  pane.menu = (items, options) => openMenu(bus, items, options);
  cx.spawn(async (cx) => {
    for (let e = await bus.next(); e; e = await bus.next()) pane.event(e, cx);
  });
  return pane;
}

// The copy Herdr starts: a file screen or a git screen, chosen once from its props. Herdr
// calls init, render and close on this class only, so each goes to the copy it chose.
export default class Workbench extends View {
  init(given, cx) {
    this.copy = isViewer(props() ?? given) ? viewerCopy(given, cx, this) : new GitTools();
    this.copy.init(given, cx);
  }

  render(cx) {
    if (this.sweeper) sweepOnce(this, cx);
    return this.copy.render(cx);
  }

  close(cx) {
    sweepEnd(this);
    return this.copy.close?.(cx);
  }
}
