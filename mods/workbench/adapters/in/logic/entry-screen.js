// Which of the mod's two kinds of copy main.js starts for a copy's props: a file screen (the
// editor pane, the file popup, the path picker) or a git screen (main.js VIEWS). No Herdr
// imports, so bun tests it (entry-screen.test.mjs).

// isViewer(props) → true for the file screens' copies: every copy whose props carry no view.
// Those are the path picker (mod.open, the mod.json overlay: an overlay with no view), the file
// popup ({ popup: true, file, … }, viewer-popup.js popupProps), and an editor pane: opened beside
// a conversation ({ file, space, id, conversation? }, path-picker.js pickedSplit), alone in a new
// tab ({ file, viewerTab: true, editor, … }, viewer-tab.js tabProps), or a layout's block, with a
// start file ({ file }) or with no props at all ({"content": {"mod": "workbench"}}), which starts
// as an empty editor pane that takes files. Props saved by panes of before are among these
// (editor-start.js paneStart). Every git screen's copy names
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
