// Opening a file for the path picker (main.js openPicked) and a cmd-click (link.js): in the
// side viewer showing in the conversation's tab, else in a viewer popup (core/app/open-file.js,
// which decides; this file gives it Herdr).
import { run, panes, exec, appHome, readTextFile, writeTextFile, openOverlay } from "herdr";
import { openFile } from "../../core/app/open-file.js";
import { paneRecords } from "./pane-records.js";

const HOST = { run, panes, records: paneRecords, exec, appHome, readTextFile, writeTextFile, openOverlay };

// Opens `file`: resolves true once a viewer took it or the popup opened, false when Herdr
// refused the popup (open-file.js openFile, which names the options).
export function openBeside(options) {
  return openFile(HOST, options);
}
