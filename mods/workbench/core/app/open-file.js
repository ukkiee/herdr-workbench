// Opening a file for the path picker and a cmd-click (adapters/out/open-beside.js gives it
// Herdr). A side viewer showing in the conversation's tab takes it as a request (request.js)
// within about 0.4 s, else it opens in a viewer popup above the window (viewer-popup.js); no
// pane is split. Without a conversation (a layout's terminal block) the request goes out first
// whatever panes() lists: a side viewer a layout placed is not in panes() and may be on screen.
// The request carries the space value, so only a viewer of the conversation's space takes the
// file, and the conversation, which that viewer remembers as the tab's sent conversation. The
// popup gets the same two, so it reads from that space's machine.
import { openTargetOf, pickedRequest } from "./path-picker.js";
import { REQUEST_FILE, answerFile, CLEAR_ANSWERS } from "./request.js";
import { popupOverlay } from "./viewer-popup.js";
import { MOD } from "../ports/mod-name.js";

// Opens `file`. Resolves true once a viewer took it or the popup opened, false when Herdr
// refused the popup: fail(error) then gets Herdr's error, and settle() does not run.
//   host: Herdr's run, panes, exec, appHome, readTextFile, writeTextFile and openOverlay, and
//   records(), pane-family.js's { git } (pane-records.js paneRecords)
//   conversation: the conversation's pane address, or null (a layout's terminal block)
//   space: its space value (machine.js)
//   kind: the opener's word in the id ("picker", "link")
//   sleep(ms): waits; a view has cx.sleep, a link handler has no cx and runs `sleep`
//   settle(): runs once it is settled where the file goes: a viewer took it, or the popup
//   opened (after openOverlay, never before it)
//   fail(error): runs when Herdr refused the popup
export async function openFile(host, { file, conversation, space, kind, sleep, settle = () => {}, fail = () => {} }) {
  const at = Math.floor(Date.now() / 1000);
  const id = `${at}-${kind}-${Math.random().toString(36).slice(2, 10)}`;
  // The popup opens before settle() runs: the path picker's settle closes the picker, and a
  // closed copy's tasks are cancelled.
  const popup = () => {
    try {
      host.openOverlay(popupOverlay({ file, space, conversation }));
    } catch (error) {
      fail(error);
      return false;
    }
    settle();
    return true;
  };
  if (conversation && openTargetOf({ conversation, panes: host.panes(), records: host.records() }).popup) return popup();
  const folder = `${host.appHome()}/data/${MOD}`;
  const answer = `${folder}/${answerFile(id)}`;
  const taken = async () => (await host.readTextFile(answer).catch(() => null)) !== null;
  try {
    await host.exec("sh", ["-c", CLEAR_ANSWERS, "sh", folder]).catch(() => null);
    const request = `${folder}/${REQUEST_FILE}`;
    const before = await host.readTextFile(request).catch(() => null);
    await host.writeTextFile(request, `${JSON.stringify(pickedRequest({ id, file, at, space, conversation }))}\n`, before);
    host.run(`${MOD}.show`);
    for (let tries = 8; tries > 0; tries--) {
      await sleep(50);
      if (await taken()) {
        settle();
        return true;
      }
    }
  } catch {}
  // Taking the answer's name ends the request, so a viewer that wakes now cannot take the
  // file as well as the popup, whatever cut the wait short. A viewer that took it first
  // leaves the name taken.
  try {
    await host.writeTextFile(answer, `${id}\n`, null);
  } catch {
    if (await taken()) {
      settle();
      return true;
    }
  }
  return popup();
}
