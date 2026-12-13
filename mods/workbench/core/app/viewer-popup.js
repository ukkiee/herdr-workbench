// The viewer popup: one file shown read only above the window (openOverlay), with no editor
// made for it: code and sources as code rows, markdown rendered with its code blocks as lines
// (file-view.js, code-card.js). It opens for a cmd-click or a pick when the conversation's tab
// has no editor pane to take the file (ADR 0010), and for a file pressed in the Files panel
// (ui.js openFilePopup). No Herdr imports, so it runs under `node --test`; open-beside.js and
// ui.js open it and main.js becomes it.

import { pickedSplit } from "./path-picker.js";
import { spaceValue } from "./machine.js";
import { viewerTabOf, tabProps, tabName, placeAfter, placeNow, placeTab, unplacedNotice } from "./viewer-tab.js";
import { editorId } from "./editor-start.js";
import { wordsOf } from "../i18n/i18n.js";
import { MOD, sharedKey } from "../ports/mod-name.js";
import { withSortedProps } from "../domain/props-order.js";

// The props of a viewer popup. `space` is the space value (machine.js) of the machine the file
// is read from. `conversation` is the pane keep beside splits, as panes() gives its address: the
// clicked conversation, or for the Files panel the pane that had the focus; null for none.
// Overlay props are not stored (the popup is gone after a restart), so the address keeps its
// machine prefix here. Only the Files panel's popup has the rest:
//   files: true, so its close is told to the Files panel (POPUP_CLOSED_KEY)
//   git: { root, path, on } of the repository the file is in (its root, the file's path from
//     there with "/", the machine git runs on, null: this computer), whose git mark the popup
//     reads again, or null; diff: what its Diff button opens (view-diff.js openDiff's
//     argument), or null for a file with no mark
export function popupProps({ file, space, conversation, files = false, git = null, diff = null }) {
  return { popup: true, file, space, conversation, ...(files ? { files: true, git: gitOf(git), diff: diffOf(diff) } : {}) };
}

const text = (value) => (typeof value === "string" && value ? value : null);

// A file's repository as the popup keeps it, or null for anything else.
function gitOf(git) {
  return text(git?.root) && text(git.path) ? { root: git.root, path: git.path, on: text(git.on) } : null;
}

// A Diff button's target as the popup keeps it: a plain object with a root and a path, or null.
function diffOf(diff) {
  return diff && typeof diff === "object" && text(diff.root) && text(diff.path) ? diff : null;
}

// What a copy's props say: { file, space, conversation, files, git, diff } for a viewer
// popup, or null for any other copy (an editor pane, the path picker).
export function popupOf(props) {
  if (props?.popup !== true) return null;
  const files = props.files === true;
  return {
    file: text(props.file), space: text(props.space), conversation: text(props.conversation),
    files, git: files ? gitOf(props.git) : null, diff: files ? diffOf(props.diff) : null,
  };
}

// What openOverlay gets for a popup (popupProps' fields): a dialog, centered and dimming the
// window, 0.8 of its width and height. Esc and a click beside a dialog close it.
export function popupOverlay(fields) {
  return { mod: MOD, kind: "dialog", width: 0.8, height: 0.8, props: popupProps(fields) };
}

// Where a Files panel popup reads its file of machine `on` (null: this computer), as { space },
// the space value (machine.js) it gets: null for this computer, which needs none; for another
// machine the focused space's when that space is on `on`, else the first listed space's on it.
// Null when no listed space is on `on` (one that left the list while the panel showed it): a
// popup with no space value reads this computer's file of that path, so none opens.
//   spaces: Herdr's spaces(); focused: its focused()
export function spaceOn(on, { spaces, focused }) {
  if (!text(on)) return { space: null };
  const listed = (spaces ?? []).filter((s) => (s.machine ?? null) === on);
  const space = listed.find((s) => s.id === focused?.space) ?? listed[0];
  return space ? { space: spaceValue(space.id) } : null;
}

// Whether a popup that opened on the file `opened` shows it now, `shown` being the file its
// view shows: not while a link or back shows another.
export const showsOpened = ({ opened, shown }) => Boolean(text(opened)) && shown === opened;

// The Diff button's target while the popup shows `shown`: the target `diff` (the Files panel's,
// then its file's git mark) is the file the popup opened on, `opened`, and once a link or back
// shows another file there is none until that file is shown again.
export function shownDiff({ opened, shown, diff }) {
  return diff && showsOpened({ opened, shown }) ? diff : null;
}

// Where Herdr's shared state keeps the Files panel's last popup that closed, for the panel
// that opened it (view-files.js keeps its popup's overlay id), and the value: { overlay,
// escaped, at }. A value of its own, not a bus event: a popup closes for every file looked
// at, and the bus keeps only its last few events. at: when it closed (Date.now()), since
// overlay ids may come again after a restart.
export const POPUP_CLOSED_KEY = sharedKey("file-popup-closed");
export function closedNote(overlay, escaped, at) {
  return { overlay, escaped: Boolean(escaped), at };
}

// The pane.split "Keep beside" asks for: path-picker.js pickedSplit right of the popup's
// conversation, an editor pane whose props' file opens pinned (editor-pane.js), for the file the
// popup shows now, with a new opening id so the new pane remembers that conversation as its
// tab's sent conversation (sent-conversation.js takeOpening), and a new editor id the pane keeps
// its drafts and tabs under (editor-start.js editorId). Null without a conversation, or once its pane
// is gone from `panes` (Herdr's panes()): a split of a missing pane would not land beside it.
//   now: milliseconds; random: in [0, 1), as Math.random() gives
export function besideSplit({ file, space, conversation }, { panes, now, random }) {
  if (!conversation || !(panes ?? []).some((p) => p.pane === conversation)) return null;
  const id = `${Math.floor(now / 1000)}-beside-${Math.floor(random * 1e9)}`;
  return pickedSplit({ file, space, conversation, id, editor: editorId(now, random) });
}

// The notify() that says keep beside found no conversation pane to split: it closed while the
// popup was open, or Herdr refused the split. The popup stays. Worded by tr (i18n.js).
export function besideFailedNotice(tr) {
  const words = wordsOf(tr);
  return { title: words("alerts.besideFailedTitle"), body: words("alerts.besideFailedBody"), level: "warning" };
}

// The notify() that says Herdr refused to open a viewer popup, with Herdr's words. Worded by
// tr (i18n.js).
export function popupFailedNotice(error, tr) {
  return { title: wordsOf(tr)("alerts.popupFailedTitle"), body: String(error?.message ?? error), level: "warning" };
}

// What each kind of viewer can do. A popup only reads (ADR 0010): Esc or a click beside it
// closes it at once, so text typed or a box ticked there would be lost unsaved. It makes no
// editor either: each one made leaves native memory behind until Herdr quits, and a popup opens
// for every file looked at. It has no
// viewer pane to split a shell below, so no `>_`, and it takes no open request
// (request.js): the side viewer of a tab takes those, and a popup asking too would take one
// meant for it. main.js hides or ignores each feature this says no to.
//   editor: code and sources in an editor and code blocks in editor cards, else as code rows
//   and lines (file-view.js bodyFor, code-card.js)
//   edit: typing in the code view and the source, and cmd-S; checkbox: a click on a checkbox
//   saves the file; terminal: a shell code block's `>_`; requests: `<installed name>.show` takes
//   request.json; beside, close: the header's keep beside and × (machine.js headerActions,
//   which also wants a conversation for keep beside)
const FEATURES = {
  beside: { editor: true, edit: true, checkbox: true, terminal: true, requests: true, beside: false, close: false },
  tab: { editor: true, edit: true, checkbox: true, terminal: true, requests: true, beside: false, close: false },
  popup: { editor: false, edit: false, checkbox: false, terminal: false, requests: false, beside: true, close: true },
};

// The features of the copy whose props are `props`: a viewer popup's (popupOf), a viewer
// tab's (viewer-tab.js viewerTabOf), or else a viewer beside a conversation's, as a copy
// drawn with no props is.
export function featuresOf(props) {
  const kind = popupOf(props) ? "popup" : viewerTabOf(props) ? "tab" : "beside";
  return { ...FEATURES[kind] };
}

// Where Herdr's shared state keeps the overlay id of the viewer popup shown last.
export const POPUP_KEY = sharedKey("popup");

// The overlay id a popup starting with id `own` closes, so one popup is shown at a time:
// `shown`, shared(POPUP_KEY), when it is another popup's; else null. A value that is no
// overlay id (openOverlay gives a non-empty string) is ignored.
export function popupToClose({ shown, own }) {
  return typeof shown === "string" && shown && shown !== own ? shown : null;
}

// How long a popup that goes looks for its new tab: Herdr gives a closing copy's close() at
// most 250 ms.
const CLOSING_WAIT_MS = 200;

// A viewer popup's ways out: keep beside, open in a new tab, and × or Esc. Each closes the
// popup with host.close(), which cancels this copy's tasks, so the new tab closes it only once
// the tab is moved right after this one and shown (viewer-tab.js placeNow), or once it could
// not be and a notification has said so, or at once when focused() named no tab to put it
// after and Herdr put it where it puts new tabs. While a placing task runs, every way out here
// does nothing: closing would cancel the placing and leave the tab unshown. A click beside the
// popup and the next popup still close it; closed() then places what is left.
//   host: Herdr's run, spaces, focused, panes and notify, close() closing this popup, words()
//   the viewer's translator (i18n.js)
export function popupExits(host) {
  // The tab being placed: { file, before, place }, or null.
  let placing = null;
  // Whether closed() took the placing over: the placing task then stops before its next try
  // at placing (placeTab stop), so only closed() runs tab.move and tab.select from then on.
  let gone = false;
  // The notification goes out first: closing cancels this copy's tasks.
  const settled = (result, file) => {
    if (result !== "placed") host.notify(unplacedNotice(file, host.words()));
    host.close();
  };
  return {
    // × and Esc: true when the popup closes, false while a new tab is being placed.
    close() {
      if (placing) return false;
      host.close();
      return true;
    },
    // Keep beside `file`, shown in the popup whose props say `popup` (popupOf): "kept" once
    // the split ran and the popup closed. When the conversation pane is gone the popup stays,
    // says so and gets "gone": that pane does not come back, so main.js drops keep beside. When
    // Herdr refuses the split it stays and says so too, but gets "refused", keeping the button
    // for another try. Null while a new tab is being placed, or with no file.
    keepBeside(popup, file) {
      if (placing || !file) return null;
      const split = besideSplit({ ...popup, file }, { panes: host.panes(), now: Date.now(), random: Math.random() });
      if (!split) {
        host.notify(besideFailedNotice(host.words()));
        return "gone";
      }
      try {
        host.run("pane.split", withSortedProps(split));
      } catch {
        host.notify(besideFailedNotice(host.words()));
        return "refused";
      }
      host.close();
      return "kept";
    },
    // Open in a new tab: the viewer tab of `file` with no edits to hand over, on the space
    // value `space`. tab.new runs here, in the click, not in a task an outside click could
    // cancel first. With a place the tab is made unshown (focus: false), so the popup stays over
    // this tab until the tab is placed, and placed in the click too when spaces() lists it
    // already. Each click that gets here makes one tab: a placing that fails says so and closes
    // the popup, so nothing is left to try again. Returns the placing left, to run as a task
    // with the task's sleep(ms), or null when nothing is left to do: the popup closed, or Herdr
    // refused tab.new (the popup stays and shows Herdr's words, as it has no other place to
    // show them).
    toTab(file, space) {
      if (placing) return null;
      const before = host.spaces();
      const place = placeAfter(before, host.focused());
      try {
        host.run("tab.new", withSortedProps({
          name: tabName(file), ...(place ? { space: place.space, focus: false } : {}),
          mod: MOD, props: tabProps({ file, space, editor: editorId(Date.now(), Math.random()) }),
        }));
      } catch (error) {
        host.notify({ title: wordsOf(host.words())("alerts.unplacedTitle"), body: String(error?.message ?? error), level: "warning" });
        return null;
      }
      if (!place) {
        host.close();
        return null;
      }
      const now = placeNow(host.spaces(), host.run, { before, place });
      if (now) {
        settled(now, file);
        return null;
      }
      placing = { file, before, place };
      const job = placing;
      return async (sleep) => {
        const result = await placeTab({ spaces: host.spaces, run: host.run, sleep }, { ...job, stop: () => gone });
        if (gone) return;
        placing = null;
        settled(result, file);
      };
    },
    // The popup went while its new tab was being placed: a click beside it or the next popup
    // closed it, and its tasks are about to be cancelled. Takes the placing over: places the
    // tab in the time a closing copy has, else says it is not shown. With the popup gone the
    // user may pick another tab meanwhile, so focused() is looked at just before tab.move and
    // before tab.select (placeNow "left"): on another tab, or none, neither runs from there on
    // and the notification says the tab is not shown. Does nothing when no placing runs.
    //   sleep(ms): waits, as the closing copy's cx.sleep
    async closed(sleep) {
      if (!placing || gone) return;
      gone = true;
      const job = placing;
      const result = await placeTab({ spaces: host.spaces, run: host.run, sleep, focused: host.focused }, { ...job, wait: CLOSING_WAIT_MS });
      if (result !== "placed") host.notify(unplacedNotice(job.file, host.words()));
    },
  };
}
