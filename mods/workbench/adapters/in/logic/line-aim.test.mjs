// node --test: where a viewer popup's code rows start for a line in its props, and which row
// is marked.
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { aimedRows, popupStart } from "./line-aim.js";
import { popupOpening } from "../../../core/app/open-file.js";

test("the line asked for is marked in the middle of the view", () => {
  assert.deepEqual(aimedRows({ line: 42, count: 100, fit: 20 }), { mark: 41, top: 32 });
  assert.deepEqual(aimedRows({ line: 42, count: 100, fit: 21 }), { mark: 41, top: 31 });
  assert.deepEqual(aimedRows({ line: 42, count: 100, fit: 1 }), { mark: 41, top: 41 });
});

test("near the start or the end the view stops at the first or last screenful", () => {
  assert.deepEqual(aimedRows({ line: 1, count: 100, fit: 20 }), { mark: 0, top: 0 });
  assert.deepEqual(aimedRows({ line: 5, count: 100, fit: 20 }), { mark: 4, top: 0 });
  assert.deepEqual(aimedRows({ line: 99, count: 100, fit: 20 }), { mark: 98, top: 80 });
  assert.deepEqual(aimedRows({ line: 5, count: 10, fit: 20 }), { mark: 4, top: 0 });
});

test("a line past the end marks the last line", () => {
  assert.deepEqual(aimedRows({ line: 500, count: 100, fit: 20 }), { mark: 99, top: 80 });
  assert.deepEqual(aimedRows({ line: 3, count: 1, fit: 20 }), { mark: 0, top: 0 });
});

test("no rows mark nothing", () => {
  assert.deepEqual(aimedRows({ line: 3, count: 0, fit: 20 }), { mark: null, top: 0 });
});

test("the popup reads the line and column open-file.js put in its props", () => {
  const overlay = popupOpening({ file: "/repo/src/app.ts", space: null, conversation: "w1:p1", line: 42, column: 7 });
  assert.deepEqual(popupStart(overlay.props), { line: 42, column: 7 });
  const lineOnly = popupOpening({ file: "/repo/src/app.ts", space: null, conversation: null, line: 3 });
  assert.deepEqual(popupStart(lineOnly.props), { line: 3, column: null });
  assert.equal(popupStart(popupOpening({ file: "/repo/src/app.ts", space: null, conversation: null }).props), null);
});

test("a line the requests refuse starts the popup at the top", () => {
  for (const props of [{ line: 0 }, { line: -2 }, { line: "42" }, { line: 2.5 }, { line: 3, column: 0 }, { line: 3, column: "7" }, { column: 4 }, null, undefined]) {
    assert.equal(popupStart(props), null, JSON.stringify(props));
  }
});
