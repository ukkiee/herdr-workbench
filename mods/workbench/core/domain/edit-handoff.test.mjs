// node --test: what a view keeps of its unsaved edit once a copy went to a new tab (no app).
import "../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { afterHandoff } from "./edit-handoff.js";

const DISK = "line\n";

test("the edit handed to the new tab leaves the view when it is still the view's", () => {
  const edits = { "/w/a.md": { disk: DISK, text: "snapshot\n" }, "/w/b.md": { disk: "b\n", text: "bb\n" } };
  assert.deepEqual(afterHandoff(edits, "/w/a.md", { disk: DISK, text: "snapshot\n" }), { "/w/b.md": { disk: "b\n", text: "bb\n" } });
});

test("text typed after the press stays in the view: its edit is not the one handed", () => {
  const edits = { "/w/a.md": { disk: DISK, text: "snapshot\none more line\n" } };
  assert.deepEqual(afterHandoff(edits, "/w/a.md", { disk: DISK, text: "snapshot\n" }), { "/w/a.md": { disk: DISK, text: "snapshot\none more line\n" } });
  // Saved meanwhile, against another disk text: also not the one handed.
  const saved = { "/w/a.md": { disk: "snapshot\n", text: "snapshot\n!" } };
  assert.deepEqual(afterHandoff(saved, "/w/a.md", { disk: DISK, text: "snapshot\n!" }), saved);
});

test("a view without an edit of the file, or nothing handed, keeps its edits as they are", () => {
  const edits = { "/w/b.md": { disk: "b\n", text: "bb\n" } };
  assert.deepEqual(afterHandoff(edits, "/w/a.md", { disk: DISK, text: "x" }), edits);
  assert.deepEqual(afterHandoff(edits, "/w/b.md", null), edits);
});
