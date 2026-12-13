// node --test: the editor pane's key bindings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { editorKeys, keyStep } from "./editor-keys.js";

const CONTEXTS = ["WorkbenchEditor", "WorkbenchEditor > Input"];
const bound = (platform, keystroke) => editorKeys(platform).filter((b) => b.keystroke === keystroke);

test("the platform's save key saves in the view and in its editor", () => {
  for (const [platform, key] of [["macos", "cmd-s"], ["windows", "ctrl-s"], ["linux", "ctrl-s"]]) {
    assert.deepEqual(
      bound(platform, key),
      CONTEXTS.map((context) => ({ keystroke: key, action: "workbench_editor_save", context })),
      platform,
    );
  }
  assert.deepEqual(bound("windows", "cmd-s"), [], "cmd is the Windows key there");
  assert.deepEqual(bound("linux", "cmd-s"), []);
  assert.deepEqual(bound("macos", "ctrl-s"), []);
});

test("cmd-W is left to Herdr: no binding takes it, nor ctrl-W", () => {
  for (const platform of ["macos", "windows", "linux", null]) {
    for (const key of ["cmd-w", "ctrl-w"]) assert.deepEqual(bound(platform, key), [], `${platform} ${key}`);
  }
});

test("find opens on cmd-F and closes on Esc in both contexts", () => {
  assert.deepEqual(bound("macos", "cmd-f"), CONTEXTS.map((context) => ({ keystroke: "cmd-f", action: "workbench_editor_find", context })));
  assert.deepEqual(bound("macos", "escape"), CONTEXTS.map((context) => ({ keystroke: "escape", action: "workbench_editor_close_find", context })));
});

// Every combination of an open find bar, a popup and an editing view, for each action.
const FLAGS = [false, true].flatMap((findOpen) => [false, true].flatMap((popup) => [false, true].map((edits) => ({ findOpen, popup, edits }))));

test("Esc closes the find bar first, then a popup, and in a pane with no bar does nothing", () => {
  for (const flags of FLAGS) {
    const want = flags.findOpen ? "close-find" : flags.popup ? "close-popup" : "none";
    assert.equal(keyStep("workbench_editor_close_find", flags), want, JSON.stringify(flags));
  }
});

test("the save key saves only in a view that edits, and cmd-F always asks the find bar", () => {
  for (const flags of FLAGS) {
    assert.equal(keyStep("workbench_editor_save", flags), flags.edits ? "save" : "none", JSON.stringify(flags));
    assert.equal(keyStep("workbench_editor_find", flags), "open-find", JSON.stringify(flags));
  }
});

test("an action no binding sends, or a flag that is not a boolean, is refused", () => {
  const flags = { findOpen: false, popup: false, edits: true };
  assert.throws(() => keyStep("overlay.close", flags));
  assert.throws(() => keyStep(undefined, flags));
  assert.throws(() => keyStep("workbench_editor_save", { ...flags, popup: null }));
  assert.throws(() => keyStep("workbench_editor_save", { findOpen: false, edits: true }));
});

test("every binding is under the view's context or its editor's", () => {
  for (const b of editorKeys("linux")) assert.ok(CONTEXTS.includes(b.context), b.context);
  assert.equal(editorKeys("macos").length, 6);
});
