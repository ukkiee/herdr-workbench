// workbench-commit: opened with mod.open (cmd-k in the workbench layout), it opens the Commit
// panel of the installed workbench mod and closes itself. It shows nothing of its own.
// The main mod is found by its mark in the app home's mods/ (pick-main.js), as the gallery may
// have installed it, or this launcher, under another name. With no main mod installed it posts
// a notification and opens nothing: a mod of the shipped name that isn't ours must not be
// opened in its place.

import { View, div } from "gpui-kit";
import { props, closeOverlay, openOverlay, notify, layout, appHome, checking } from "herdr";
import * as fs from "fs/promises";
import { LAUNCHER, MAIN_MARK, COMMIT_VIEW, hasMark, nameIn, pickMain } from "./pick-main.js";

// This copy's install name, read from where Herdr loaded this file.
const SELF = nameIn(new Error().stack, "main.js") ?? LAUNCHER;

// marked(home) → the mod folders under home/mods that hold the main mod's mark. A folder
// whose mark file can't be read doesn't hold it.
async function marked(home) {
  const found = [];
  for (const name of await fs.readdir(`${home}/mods`)) {
    let text = null;
    try { text = await fs.readFile(`${home}/mods/${name}/${MAIN_MARK.file}`, "utf8"); } catch { continue; }
    if (hasMark(text, MAIN_MARK)) found.push(name);
  }
  return found;
}

export default class WorkbenchCommit extends View {
  init(_props, cx) {
    const overlay = props()?.overlay;
    // herdr-app check runs init for real: no overlay or notification from a check.
    if (checking()) return;
    // From a timer, not from init itself: an exec started in the init of a copy that another
    // mod's key opened was seen to get no answer.
    cx.timer.after(0, (cx) => cx.spawn(async () => {
      try {
        const main = pickMain(await marked(appHome()), { self: SELF, layout: layout() });
        if (main === null) {
          notify({ title: "Workbench is not installed", body: "No mod in Herdr's mods folder is Workbench, so the Commit panel was not opened.", level: "warning" });
        } else {
          openOverlay({ mod: main, kind: "popup", width: 1, height: 1, props: { view: COMMIT_VIEW } });
        }
      } catch (error) {
        notify({ title: "Workbench", body: `The Commit panel was not opened: ${error?.message ?? String(error)}`, level: "error" });
      } finally {
        if (overlay) closeOverlay(overlay);
      }
    }));
  }

  render() { return div(); }
}
