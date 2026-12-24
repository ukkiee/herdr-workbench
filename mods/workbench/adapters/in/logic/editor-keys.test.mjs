// node --test: the editor pane's key bindings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { editorKeys, keyStep, keyLabel, findKeyLabels, EDITOR_ACTIONS } from "./editor-keys.js";
import { saveKey } from "./file-edit.js";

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

// The find keys by platform, each bound in both contexts to its action.
const FIND_KEYS = {
  macos: [["cmd-f", "find"], ["cmd-r", "replace"], ["cmd-g", "find_next"], ["f3", "find_next"], ["shift-f3", "find_previous"], ["escape", "close_find"]],
  windows: [["ctrl-f", "find"], ["ctrl-r", "replace"], ["f3", "find_next"], ["shift-f3", "find_previous"], ["escape", "close_find"]],
  linux: [["ctrl-f", "find"], ["ctrl-r", "replace"], ["f3", "find_next"], ["shift-f3", "find_previous"], ["escape", "close_find"]],
};

test("each platform's find keys reach their actions in both contexts", () => {
  for (const [platform, keys] of Object.entries(FIND_KEYS)) {
    for (const [key, action] of keys) {
      assert.deepEqual(bound(platform, key), CONTEXTS.map((context) => ({ keystroke: key, action: `workbench_editor_${action}`, context })), `${platform} ${key}`);
    }
  }
  assert.deepEqual(editorKeys(null), editorKeys("macos"), "a platform not known has macOS's keys, as its save key");
});

// The change keys by platform: next and previous change, and the rollback of the lines.
const CHANGE_KEYS = {
  macos: [["ctrl-alt-shift-down", "next_change"], ["ctrl-alt-shift-up", "previous_change"], ["cmd-alt-z", "rollback_lines"]],
  windows: [["ctrl-alt-shift-down", "next_change"], ["ctrl-alt-shift-up", "previous_change"], ["ctrl-alt-z", "rollback_lines"]],
  linux: [["ctrl-alt-shift-down", "next_change"], ["ctrl-alt-shift-up", "previous_change"], ["ctrl-alt-z", "rollback_lines"]],
};

test("each platform's change keys reach their actions in both contexts", () => {
  for (const [platform, keys] of Object.entries(CHANGE_KEYS)) {
    for (const [key, action] of keys) {
      assert.deepEqual(bound(platform, key), CONTEXTS.map((context) => ({ keystroke: key, action: `workbench_editor_${action}`, context })), `${platform} ${key}`);
    }
  }
  assert.deepEqual(bound("windows", "cmd-alt-z"), [], "cmd is the Windows key there");
  assert.deepEqual(bound("macos", "ctrl-alt-z"), []);
});

test("every binding is a find key, a change key or the save key: nothing else is taken", () => {
  for (const [platform, keys] of Object.entries(FIND_KEYS)) {
    const want = [...keys.map(([key]) => key), ...CHANGE_KEYS[platform].map(([key]) => key), saveKey(platform).keystroke].sort();
    for (const context of CONTEXTS) {
      assert.deepEqual(editorKeys(platform).filter((b) => b.context === context).map((b) => b.keystroke).sort(), want, `${platform} ${context}`);
    }
  }
});

test("cmd-shift-G stays the Git panel's: no binding takes it on any platform", () => {
  for (const platform of ["macos", "windows", "linux", null]) {
    for (const key of ["cmd-shift-g", "shift-cmd-g", "ctrl-shift-g"]) {
      assert.deepEqual(bound(platform, key), [], `${platform} ${key}`);
    }
  }
});

test("the find bar's tooltips name the platform's keys from the same table", () => {
  assert.deepEqual(findKeyLabels("macos"), { previous: "⇧F3", next: "⌘G", close: "Esc" });
  assert.deepEqual(findKeyLabels(null), findKeyLabels("macos"));
  for (const platform of ["windows", "linux"]) assert.deepEqual(findKeyLabels(platform), { previous: "Shift+F3", next: "F3", close: "Esc" }, platform);
  // Each label is of a key that is bound to its action.
  for (const platform of ["macos", "windows", "linux"]) {
    const labels = findKeyLabels(platform);
    for (const [name, action] of [["previous", EDITOR_ACTIONS.findPrevious], ["next", EDITOR_ACTIONS.findNext], ["close", EDITOR_ACTIONS.closeFind]]) {
      assert.ok(editorKeys(platform).some((b) => b.action === action && keyLabel(b.keystroke, platform) === labels[name]), `${platform} ${name}`);
    }
  }
});

test("a key is written as the save key's label writes it", () => {
  for (const platform of ["macos", "windows", "linux", null]) {
    assert.equal(keyLabel(saveKey(platform).keystroke, platform), saveKey(platform).label, String(platform));
  }
  assert.equal(keyLabel("shift-cmd-g", "macos"), "⇧⌘G", "macOS orders its modifiers itself");
  assert.equal(keyLabel("ctrl-shift-r", "linux"), "Ctrl+Shift+R");
  assert.equal(keyLabel("ctrl-alt-shift-down", "macos"), "⌃⌥⇧↓", "an arrow key is written as its arrow");
  assert.equal(keyLabel("alt-shift-right", "windows"), "Alt+Shift+→");
  assert.throws(() => keyLabel("hyper-g", "macos"), /modifier/);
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

test("cmd-R opens the replace row only in a view that edits, else the find bar alone", () => {
  for (const flags of FLAGS) assert.equal(keyStep("workbench_editor_replace", flags), flags.edits ? "open-replace" : "open-find", JSON.stringify(flags));
});

test("the next and previous keys step whether the bar is open or not", () => {
  for (const flags of FLAGS) {
    assert.equal(keyStep("workbench_editor_find_next", flags), "find-next", JSON.stringify(flags));
    assert.equal(keyStep("workbench_editor_find_previous", flags), "find-previous", JSON.stringify(flags));
  }
});

test("the change keys move only outside a popup, and the rollback only in a view that edits", () => {
  for (const flags of FLAGS) {
    const label = JSON.stringify(flags);
    assert.equal(keyStep("workbench_editor_next_change", flags), flags.popup ? "none" : "next-change", label);
    assert.equal(keyStep("workbench_editor_previous_change", flags), flags.popup ? "none" : "prev-change", label);
    assert.equal(keyStep("workbench_editor_rollback_lines", flags), flags.edits && !flags.popup ? "rollback-lines" : "none", label);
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
});
