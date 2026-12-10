// bun mods/workbench/adapters/in/logic/entry-screen.test.mjs
// Which copy main.js starts: the side viewer's for the props its openers give, a git screen for
// every other copy.
import assert from "node:assert/strict";
import { isViewer, OPEN_COMMIT_PANEL } from "./entry-screen.js";
import { popupProps } from "../../../core/app/viewer-popup.js";
import { pickedSplit } from "../../../core/app/path-picker.js";
import { tabProps } from "../../../core/app/viewer-tab.js";

// The side viewer's copies, with the props its own openers build, and the path picker mod.open
// opens with no props of its own. Herdr adds the overlay id to an overlay's props.
{
  const FILE = "/Users/me/work/plan.md";
  assert.equal(isViewer({ ...popupProps({ file: FILE, space: "s3", conversation: "studio/p7" }), overlay: "o1" }), true, "a viewer popup");
  assert.equal(isViewer(pickedSplit({ file: FILE, space: "s3", conversation: "p7", id: "1-beside-2" }).props), true, "a side viewer");
  assert.equal(isViewer(tabProps({ file: FILE, handoff: null, space: "s3" })), true, "a viewer tab");
  assert.equal(isViewer(tabProps({ file: FILE, handoff: "h1" })), true, "a viewer tab with a handoff");
  assert.equal(isViewer({ overlay: "o2" }), true, "the path picker");
  // A layout's viewer block: with a start file, or with no props at all (Herdr gives {} or
  // nothing), an empty viewer that takes files, as the side viewer always started.
  assert.equal(isViewer({ file: FILE }), true, "a layout viewer with a start file");
  assert.equal(isViewer({}), true, "a layout viewer with no props");
  assert.equal(isViewer(null), true);
  assert.equal(isViewer(undefined), true);
  assert.equal(isViewer({ file: 42 }), true, "a viewer whose file isn't a path shows none");
}

// The git screens: every copy names its screen in props.view, some with a file of their own;
// the one that opens the Commit panel too, under the view other mods write down.
{
  assert.equal(isViewer({ view: "commit" }), false);
  assert.equal(isViewer({ view: "compare-file", file: "/r/a.js", root: "/r" }), false);
  assert.equal(isViewer({ view: "diff", file: "a.js" }), false);
  assert.equal(OPEN_COMMIT_PANEL, "open-commit-panel");
  assert.equal(isViewer({ view: OPEN_COMMIT_PANEL, overlay: "o3" }), false, "the Commit panel's opener");
  assert.equal(isViewer({ view: "menu", overlay: "o4", items: [] }), false, "a menu");
  assert.equal(isViewer({ view: "not-a-screen" }), false, "a view no screen has: the Unknown screen");
}
console.log("ok");
