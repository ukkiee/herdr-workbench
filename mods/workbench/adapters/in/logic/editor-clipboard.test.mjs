// node --test: the editor body menu's pure part (editor-clipboard.js): which items are on, and
// what cut, copy and paste copy and leave, in UTF-16 offsets as the editor gives them.
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { BODY_ACTIONS, bodyFacts, bodyStep, pressRange } from "./editor-clipboard.js";
import { menuItems } from "./file-menus.js";

const offOf = (state) => menuItems("body", bodyFacts(state), BODY_ACTIONS).filter((it) => it.disabled).map((it) => it.value);
const at = (n) => ({ start: n, end: n });

test("every body item is carried out, in the menu's order", () => {
  assert.deepEqual(menuItems("body", {}, BODY_ACTIONS).map((it) => it.value), ["cut", "copyText", "pasteText"]);
});

test("no selection: cut and copy are off and do nothing, paste puts the text at the cursor", () => {
  const state = { text: "abc", pressed: "abc", range: at(1), editable: true, clip: "X" };
  assert.deepEqual(offOf(state), ["cut", "copyText"]);
  assert.deepEqual(bodyStep("cut", state), { ok: false, reason: "off" });
  assert.deepEqual(bodyStep("copyText", state), { ok: false, reason: "off" });
  const paste = bodyStep("pasteText", state);
  assert.equal(paste.copy, null);
  assert.deepEqual(paste.after, { text: "aXbc", selection: at(2) });
});

test("read only: copy only, and cut and paste edit nothing", () => {
  const state = { text: "hello", pressed: "hello", range: { start: 0, end: 5 }, editable: false, clip: "X" };
  assert.deepEqual(offOf(state), ["cut", "pasteText"]);
  assert.deepEqual(bodyStep("cut", state), { ok: false, reason: "off" });
  assert.deepEqual(bodyStep("pasteText", state), { ok: false, reason: "off" });
  const copy = bodyStep("copyText", state);
  assert.equal(copy.copy, "hello");
  assert.equal(copy.insert, null);
  assert.deepEqual(copy.after, { text: "hello", selection: { start: 0, end: 5 } });
});

test("a clipboard with no text, or an empty one, turns paste off", () => {
  for (const clip of [undefined, ""]) {
    const state = { text: "abc", pressed: "abc", range: { start: 0, end: 1 }, editable: true, clip };
    assert.deepEqual(offOf(state), ["pasteText"], String(clip));
    assert.deepEqual(bodyStep("pasteText", state), { ok: false, reason: "off" });
  }
});

test("several lines: cut takes them with their line ends, paste keeps the clipboard's as they are", () => {
  const text = "one\r\ntwo\nthree\n";
  const cut = bodyStep("cut", { text, pressed: text, range: { start: 2, end: 9 }, editable: true, clip: undefined });
  assert.equal(cut.copy, "e\r\ntwo\n");
  assert.deepEqual(cut.range, { start: 2, end: 9 });
  assert.equal(cut.insert, "");
  assert.deepEqual(cut.after, { text: "onthree\n", selection: at(2) });
  const paste = bodyStep("pasteText", { text, pressed: text, range: { start: 5, end: 8 }, editable: true, clip: "a\nb\r\n" });
  assert.deepEqual(paste.after, { text: "one\r\na\nb\r\n\nthree\n", selection: at(10) });
});

test("a selection made backwards works as the same selection", () => {
  const step = bodyStep("cut", { text: "abcdef", pressed: "abcdef", range: { start: 4, end: 1 }, editable: true, clip: undefined });
  assert.equal(step.copy, "bcd");
  assert.deepEqual(step.range, { start: 1, end: 4 });
  assert.deepEqual(step.after, { text: "aef", selection: at(1) });
});

test("an emoji's surrogate pair is copied and cut whole, and a pasted one moves the cursor two places", () => {
  // "a" is 0, the emoji takes the UTF-16 places 1 and 2, "b" is 3.
  const text = "a\u{1F600}b";
  assert.equal(text.length, 4);
  const state = { text, pressed: text, range: { start: 1, end: 3 }, editable: true, clip: "\u{1F680}" };
  assert.equal(bodyStep("copyText", state).copy, "\u{1F600}");
  assert.deepEqual(bodyStep("cut", state).after, { text: "ab", selection: at(1) });
  assert.deepEqual(bodyStep("pasteText", { ...state, range: at(3) }).after, { text: "a\u{1F600}\u{1F680}b", selection: at(5) });
});

test("a text that changed since the press does nothing, even where the press's range still fits it", () => {
  // The press selected "cd"; the file was read again from disk with a line put before it, so
  // the same offsets now cover "ne".
  const state = { text: "new\nabcdef", pressed: "abcdef", range: { start: 2, end: 4 }, editable: true, clip: "X" };
  for (const action of BODY_ACTIONS) assert.deepEqual(bodyStep(action, state), { ok: false, reason: "changed" }, action);
  assert.deepEqual(bodyStep("cut", { ...state, text: "abcdef" }).after, { text: "abef", selection: at(2) });
});

test("a range past the text is told apart from an item that is off", () => {
  const state = { text: "ab", pressed: "ab", range: { start: 1, end: 5 }, editable: true, clip: "X" };
  for (const action of BODY_ACTIONS) assert.deepEqual(bodyStep(action, state), { ok: false, reason: "outside" }, action);
});

test("no selection read counts as none, and a pick that is not a body item throws", () => {
  assert.deepEqual(bodyFacts({ range: null, editable: true, clip: "X" }), { editable: true, selection: false, text: true });
  assert.throws(() => bodyStep("paste", { text: "a", range: at(0), editable: true, clip: "X" }), /unknown action/);
});

test("a press inside a selection, its ends included, keeps that selection", () => {
  const before = { start: 3, end: 8 };
  for (const n of [3, 5, 8]) assert.equal(pressRange(before, at(n)), before, String(n));
});

test("a press outside the selection works where the press put the cursor", () => {
  const before = { start: 3, end: 8 };
  for (const n of [0, 2, 9]) assert.deepEqual(pressRange(before, at(n)), at(n), String(n));
});

test("with no selection before the press, or no look at it, the press's cursor counts", () => {
  assert.deepEqual(pressRange(at(12), at(0)), at(0));
  assert.deepEqual(pressRange(at(4), at(4)), at(4));
  assert.deepEqual(pressRange(null, at(7)), at(7));
});

test("a selection made backwards is kept for a press inside it and dropped for one outside", () => {
  const before = { start: 8, end: 3 };
  assert.equal(pressRange(before, at(5)), before);
  assert.deepEqual(pressRange(before, at(10)), at(10));
});

test("a press that left no readable selection gives none", () => {
  assert.equal(pressRange({ start: 0, end: 4 }, null), null);
  assert.equal(pressRange({ start: 0, end: 4 }, { start: 1 }), null);
});
