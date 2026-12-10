// Which of the mod's two kinds of copy main.js starts for a copy's props: the side viewer's
// (side-viewer.js) or a git screen (main.js VIEWS). No Herdr imports, so bun tests it
// (entry-screen.test.mjs).

// isViewer(props) → true for the side viewer's copies: every copy whose props carry no view.
// Those are the path picker (mod.open, the mod.json overlay: an overlay with no view), a viewer
// popup ({ popup: true, file, … }, viewer-popup.js popupProps), a side viewer ({ file, space, id,
// conversation? }, path-picker.js pickedSplit), a viewer tab ({ file, viewerTab: true, … },
// viewer-tab.js tabProps), and a layout's viewer block, with a start file ({ file }) or with no
// props at all ({"content": {"mod": "workbench"}}), which starts as an empty viewer that takes
// files, as the side viewer did before the two kinds were one mod. Every git screen's copy names
// its screen in props.view: the layout blocks layout.mjs makes (entry-screen.test.mjs checks
// them), the overlay that opens the Commit panel (OPEN_COMMIT_PANEL) and every screen the mod
// opens itself.
// The props.view of the copy that shows the Commit panel and closes itself (main.js
// OpenCommitPanel). Another mod opens it with openOverlay({ mod: <this mod's installed name>,
// kind: "popup", width: 1, height: 1, props: { view: OPEN_COMMIT_PANEL } }): a value other
// mods write down, so it stays as it is.
export const OPEN_COMMIT_PANEL = "open-commit-panel";

export function isViewer(props) {
  return props?.view === undefined || props.view === null;
}
