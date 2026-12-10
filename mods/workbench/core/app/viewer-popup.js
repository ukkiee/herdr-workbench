// The viewer popup: a copy of the side viewer that Herdr shows above the window
// (openOverlay) when the conversation's tab has no side viewer to take the file (ADR 0010).
// No Herdr imports, so it runs under `node --test`; open-beside.js opens it and main.js
// becomes it.

import { pickedSplit } from "./path-picker.js";
import { viewerTabOf, tabProps, tabName, placeAfter, placeNow, placeTab, unplacedNotice } from "./viewer-tab.js";
import { wordsOf } from "../i18n/i18n.js";
import { MOD, sharedKey } from "../ports/mod-name.js";

// The props of a viewer popup. `space` is the conversation's space value (machine.js), so the
// popup reads from that machine. `conversation` is the clicked conversation's pane address as
// panes() gives it, or null for a click from no pane. Overlay props are not stored (the popup
// is gone after a restart), so the address keeps its machine prefix here.
export function popupProps({ file, space, conversation }) {
  return { popup: true, file, space, conversation };
}

// What a copy's props say: { file, space, conversation } for a viewer popup, or null for any
// other copy (a viewer beside a conversation, a viewer tab, the path picker).
export function popupOf(props) {
  if (props?.popup !== true) return null;
  const text = (value) => (typeof value === "string" && value ? value : null);
  return { file: text(props.file), space: text(props.space), conversation: text(props.conversation) };
}

// What openOverlay gets for a popup of `file`: a dialog, centered and dimming the window, 0.8 of
// its width and height. Esc and a click beside a dialog close it.
export function popupOverlay({ file, space, conversation }) {
  return { mod: MOD, kind: "dialog", width: 0.8, height: 0.8, props: popupProps({ file, space, conversation }) };
}

// The pane.split "Keep beside" asks for: path-picker.js pickedSplit right of the popup's
// conversation, for the file the popup shows now, with a new opening id so the new viewer remembers that conversation as its tab's sent
// conversation (sent-conversation.js takeOpening). Null without a conversation, or once its pane
// is gone from `panes` (Herdr's panes()): a split of a missing pane would not land beside it.
//   now: milliseconds; random: in [0, 1), as Math.random() gives
export function besideSplit({ file, space, conversation }, { panes, now, random }) {
  if (!conversation || !(panes ?? []).some((p) => p.pane === conversation)) return null;
  const id = `${Math.floor(now / 1000)}-beside-${Math.floor(random * 1e9)}`;
  return pickedSplit({ file, space, conversation, id });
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
// closes it at once, so text typed or a box ticked there would be lost unsaved. It has no
// viewer pane to split a shell below, so no `>_`, and it takes no open request
// (request.js): the side viewer of a tab takes those, and a popup asking too would take one
// meant for it. main.js hides or ignores each feature this says no to.
//   edit: typing in the code view and the source, and cmd-S; checkbox: a click on a checkbox
//   saves the file; terminal: a shell code block's `>_`; requests: `<installed name>.show` takes
//   request.json; beside, close: the header's keep beside and × (machine.js headerActions,
//   which also wants a conversation for keep beside)
const FEATURES = {
  beside: { edit: true, checkbox: true, terminal: true, requests: true, beside: false, close: false },
  tab: { edit: true, checkbox: true, terminal: true, requests: true, beside: false, close: false },
  popup: { edit: false, checkbox: false, terminal: false, requests: false, beside: true, close: true },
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
    close() {
      if (!placing) host.close();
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
        host.run("pane.split", split);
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
        host.run("tab.new", {
          name: tabName(file), ...(place ? { space: place.space, focus: false } : {}),
          mod: MOD, props: tabProps({ file, handoff: null, space }),
        });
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
