// The editor pane's editors: the only viewer module that makes an EditorState. The viewer
// popup (file-popup.js) shares file-view.js and code-card.js with the editor pane but must make
// no editor (viewer-popup.js featuresOf), so those two get their editors from the pane
// (editor-pane.js makeEditor, cardEditors) and never import EditorState themselves;
// tools/viewer-modules.test.mjs fails a popup module that does.
import { EditorState } from "gpui-base";

// An editor of EditorState.new's `options` whose typing, and its giving up the keyboard, go to
// the view `slot.view` holds then. A host that hands the editor to another view moves
// slot.view, and the handlers stay.
export function newEditor(options, slot) {
  const editor = EditorState.new(options);
  editor.on("change", (_event, cx) => changed(slot, editor, cx));
  editor.on("blur", (_event, cx) => slot.view?.blurred(editor, cx));
  return editor;
}

function changed(slot, editor, cx) {
  slot.view?.edited(editor, cx);
}

// A markdown code block card's editor (code-card.js): read only, never typed in.
export function cardEditor(options) {
  return EditorState.new(options);
}
