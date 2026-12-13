// Opening a file for the path picker, a cmd-click (adapters/out/open-beside.js gives it Herdr)
// and a press in the Files panel. An editor pane showing in the conversation's tab takes it as a
// request (request.js) within about 0.4 s, else it opens elsewhere: by default in a viewer popup
// above the window (viewer-popup.js), no pane split. Without a conversation (a layout's terminal
// block) the request goes out first whatever panes() lists: an editor pane a layout placed is
// not in panes() and may be on screen. Such a request names the Herdr tab shown at the click
// (`tab`), so a layout's editor pane in that tab takes it and another tab's does not.
// The request carries the space value, so only an editor pane of the conversation's space takes
// the file, the Herdr tab of the conversation, so only an editor pane shown in that tab takes it
// (another tab may be shown by the time the request is written), the conversation, which that
// pane remembers as the tab's sent conversation when
// `remember` says so, and the opening (request.js openingOf): the preview tab or a tab of its
// own, and the line and column the cursor goes to. The popup gets the same, so it reads from
// that space's machine and can start at the line.
import { openTargetOf, pickedRequest } from "./path-picker.js";
import { REQUEST_FILE, answerFile, CLEAR_ANSWERS, openingOf } from "./request.js";
import { popupOverlay } from "./viewer-popup.js";
import { tabProps, tabName } from "./viewer-tab.js";
import { editorId } from "./editor-start.js";
import { spaceValue } from "./machine.js";
import { MOD } from "../ports/mod-name.js";

// What openOverlay gets for the viewer popup of a file that no editor pane took: viewer-popup.js
// popupOverlay, with the line and column in its props when there is a line.
export function popupOpening({ file, space, conversation, line = null, column = null }) {
  const overlay = popupOverlay({ file, space, conversation });
  return line === null ? overlay : { ...overlay, props: { ...overlay.props, line, column } };
}

// Opens `file`. Resolves true once an editor pane took it or it opened elsewhere, false when
// Herdr refused that: fail(error) then gets Herdr's error, and settle() does not run. Rejects,
// before anything is written or opened, for an opening request.js openingOf refuses.
//   host: Herdr's run, panes, exec, appHome, readTextFile, writeTextFile and openOverlay, and
//   records(), pane-family.js's { git } (pane-records.js paneRecords)
//   conversation: the conversation's pane address, or null (a layout's terminal block)
//   tab: the Herdr tab shown at the click (focused().tab, taken while the click is handled), or
//   null; the request names it when the conversation's tab is not known
//   space: its space value (machine.js)
//   kind: the opener's word in the id ("picker", "link", "files")
//   how: "preview" (the default: a cmd-click, cmd-o, a press in Files) or "pin"
//   line, column: 1-based, or null (request.js openingOf)
//   remember: whether the editor pane keeps the conversation as its tab's sent conversation
//   elsewhere(): opens the file where no editor pane took it, throwing when Herdr refuses; by
//   default the viewer popup (popupOpening)
//   sleep(ms): waits; a view has cx.sleep, a link handler has no cx and runs `sleep`
//   settle(): runs once it is settled where the file goes: an editor pane took it, or it opened
//   elsewhere (after that, never before it)
//   fail(error): runs when Herdr refused to open it elsewhere
export async function openFile(host, { file, conversation, space, kind, sleep, tab: clicked = null, how = "preview", line = null, column = null, remember = true, elsewhere = null, settle = () => {}, fail = () => {} }) {
  const opening = openingOf({ how, line, column });
  const at = Math.floor(Date.now() / 1000);
  const id = `${at}-${kind}-${Math.random().toString(36).slice(2, 10)}`;
  // The conversation's Herdr tab; without a conversation, or once it is gone, the tab shown at
  // the click: a layout's block is in no tab panes() lists.
  const tab = (conversation && host.panes().find((p) => p.pane === conversation)?.tab) || (typeof clicked === "string" && clicked) || null;
  const request = { ...pickedRequest({ id, file, at, space, conversation, ...opening, remember }), tab };
  const open = elsewhere ?? (() => host.openOverlay(popupOpening({ file, space, conversation, line: opening.line, column: opening.column })));
  // It opens before settle() runs: the path picker's settle closes the picker, and a closed
  // copy's tasks are cancelled.
  const instead = () => {
    try {
      open();
    } catch (error) {
      fail(error);
      return false;
    }
    settle();
    return true;
  };
  if (conversation && openTargetOf({ conversation, panes: host.panes(), records: host.records() }).popup) return instead();
  const folder = `${host.appHome()}/data/${MOD}`;
  const answer = `${folder}/${answerFile(id)}`;
  const taken = async () => (await host.readTextFile(answer).catch(() => null)) !== null;
  try {
    await host.exec("sh", ["-c", CLEAR_ANSWERS, "sh", folder]).catch(() => null);
    const path = `${folder}/${REQUEST_FILE}`;
    const before = await host.readTextFile(path).catch(() => null);
    await host.writeTextFile(path, `${JSON.stringify(request)}\n`, before);
    host.run(`${MOD}.show`);
    for (let tries = 8; tries > 0; tries--) {
      await sleep(50);
      if (await taken()) {
        settle();
        return true;
      }
    }
  } catch {}
  // Taking the answer's name ends the request, so an editor pane that wakes now cannot take the
  // file as well, whatever cut the wait short. One that took it first leaves the name taken.
  try {
    await host.writeTextFile(answer, `${id}\n`, null);
  } catch {
    if (await taken()) {
      settle();
      return true;
    }
  }
  return instead();
}

// The tab.new that opens `file` in a tab of its own whose only pane is an editor pane holding it
// pinned (viewer-tab.js tabProps): Open in New Tab in Files, Edit Source in a compare tab.
//   space: the space value (machine.js) of the file's machine, or null: this Mac
//   now, random: what the pane's new editor id is made of (editor-start.js editorId)
export function editorTabOf({ file, space = null, now = Date.now(), random = Math.random() }) {
  return { name: tabName(file), mod: MOD, props: tabProps({ file, space, editor: editorId(now, random) }) };
}

// The space an editor pane opening a file of the machine `on` (null: this Mac) is given, as
// { space }: the space value (machine.js) of the shown space when it is on that machine, else of
// the first listed space on it. This Mac's file with no space of this Mac listed gets
// { space: null }, which an editor pane reads as this Mac. Null for another machine's file when
// no space of that machine is listed: a pane without its space would read this Mac's file of
// that path instead.
//   spaces: Herdr's spaces()
export function editorSpace({ on = null, spaces = [] }) {
  const of = (s) => (s.machine ?? null) === on;
  const space = spaces.find((s) => s.active && of(s)) ?? spaces.find(of);
  if (space) return { space: spaceValue(space.id) };
  return on === null ? { space: null } : null;
}
