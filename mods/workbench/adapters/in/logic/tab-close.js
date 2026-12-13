// Closing an editor pane's file tabs (editor-pane.js): the menu a right press on a tab opens,
// the tabs still to be asked about after an answer, and the pane that goes with the last tab.
// No Herdr imports, so it runs under `node --test`.
import { MOD } from "../../../core/ports/mod-name.js";
import { CLOSE_KINDS } from "../../../core/domain/editor-tabs.js";
import { menuItems, labeled } from "./file-menus.js";

// The picks the editor pane carries out (editor-pane.js openTabMenu): each close under its
// editor-tabs.js CLOSE_KINDS kind and "keep", which pins the preview tab, in the pane itself;
// the rest through file-actions.js runFileAction (FILE_ACTIONS, which tab-close.test.mjs holds
// this list to).
export const TAB_FILE_ACTIONS = Object.freeze(["path", "revealInFiles", "reveal", "defaultApp", "diff", "history"]);
const TAB_HANDLED = [...CLOSE_KINDS, "keep", ...TAB_FILE_ACTIONS];

// The menu of the tab `id`, as ui.js openMenu items: file-menus.js's tab menu, with the picks
// the pane carries out. An item with no tab to close, or Keep Tab Open on a tab that is no
// preview, is disabled.
//   tr: the pane's translator (i18n.js).
//   place: { remote, platform }: remote true for a file on another machine, false on this
//   computer, null while its machine is not known (Finder and the default app are left out
//   unless it is this computer's); platform: the window's.
//   git: { diff, repo }: the file has a git mark Show Diff can show, it is in a repository.
//   Each is true, false, or null while it is read. Diff and History are always listed, on only
//   when true: the menu opens before git answers, and ui.js openMenu's live can turn a row on
//   or off but not add or drop one, so the rows a later call gives match the first one's.
export function tabMenu(pane, id, tr, { remote = null, platform = null } = {}, { diff = null, repo = null } = {}) {
  const at = pane.tabs.findIndex((t) => t.id === id);
  const listed = (fact) => (fact === true ? true : null);
  const facts = { at, last: pane.tabs.length - 1, preview: at >= 0 && !pane.tabs[at].pinned, remote, platform, diff: listed(diff), repo: listed(repo) };
  return labeled(menuItems("tab", facts, TAB_HANDLED), tr);
}

// liveMenu(rowsOf) → { rows(), open(update), settle(facts) }: a menu that opens before some of
// its facts are read, for ui.js openMenu's live: a tab's git facts here, the file clipboard in the
// Files panel (view-files.js). rowsOf(facts): the menu's rows for those facts ({} while unread).
// rows(): the rows to open with; open(update): openMenu's live callback; settle(facts): the facts
// read. The rows go to update once the menu is open and the facts are in, whichever of the two
// comes first.
export function liveMenu(rowsOf) {
  let git = null, update = null;
  const send = () => { if (update && git) update(rowsOf(git)); };
  return {
    rows: () => rowsOf(git ?? {}),
    open: (set) => { update = set; send(); },
    settle: (facts) => { git = facts; send(); },
  };
}

// After the tab asked about first in `ask` is answered for (closed, or found clean), the rest
// of `ask` split as editor-tabs.js closePlan splits a close: `close`, the tabs that are clean
// by now and go at once, and `ask`, those still unsaved, asked about next in order. A tab the
// pane no longer holds drops out.
//   unsaved(id): whether the tab has unsaved edits now
export function askedAfter(pane, ask, unsaved) {
  const close = [], next = [];
  for (const id of ask.slice(1)) {
    if (!pane.tabs.some((t) => t.id === id)) continue;
    (unsaved(id) ? next : close).push(id);
  }
  return { close, ask: next };
}

// Whether the props are an editor pane's split beside a conversation (viewer-popup.js
// besideSplit, path-picker.js pickedSplit: { file, space, conversation, id }). A viewer tab
// (viewer-tab.js tabProps) and a layout's block (no props) are not.
export function besideProps(props) {
  return Boolean(props && props.viewerTab !== true && props.conversation && typeof props.id === "string" && props.id);
}

// The one pane of this mod in the Herdr tab `tab`, when that tab holds another pane too, else
// null. Every pane of this mod counts, a git screen's as much as an editor pane's: the record of
// which pane is a git screen (pane-family.js) is a guess for a pane that opened a moment ago,
// and a wrong guess here would close another screen.
//   panes: Herdr's panes()
function soleModPane(panes, tab) {
  if (!tab) return null;
  const inTab = (panes ?? []).filter((p) => p.tab === tab);
  const mods = inTab.filter((p) => p.mod === MOD);
  return mods.length === 1 && inTab.length >= 2 ? mods[0].pane : null;
}

// What a press that may close the last file tab takes of where it was, for paneToClose:
// { tab, pane }, the Herdr tab focused() names while the press is handled and the one pane of
// this mod in it (soleModPane), or pane null when there is none or more than one. A mod pane
// does not know its own id (Herdr gives it only to pane headers); a press in it is in its tab,
// so the one pane of this mod there is this one.
//   focused: Herdr's focused(); panes: Herdr's panes()
export function pressOf({ focused, panes }) {
  const tab = focused?.tab ?? null;
  return { tab, pane: soleModPane(panes, tab) };
}

// The pane to close once the last file tab of an editor pane closed, or null to leave it empty.
// Only a pane beside a conversation goes, and only while its Herdr tab holds another pane: the
// tab's only pane stays, as closing it could close the tab. It goes only when the one pane of
// this mod in the tab is the same at the press and now, just before pane.close: with two panes
// of this mod there, which one is this can't be told, and a pane moved since may have left
// another screen alone in that tab.
//   props: the copy's props(); press: pressOf in the press that closed it; panes: Herdr's panes() now
export function paneToClose({ props, press, panes }) {
  if (!besideProps(props) || !press?.pane) return null;
  const now = soleModPane(panes, press.tab);
  return now === press.pane ? now : null;
}
