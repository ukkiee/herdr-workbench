// node --test: the titles of an editor pane's file tabs, and the hint that tells same-name files apart.
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { tabLabels, tabTitleColor } from "./tab-labels.js";

test("a name no other tab has shows alone", () => {
  assert.deepEqual(tabLabels(["/repo/src/app.ts", "/repo/README.md"]), [
    { name: "app.ts", hint: null },
    { name: "README.md", hint: null },
  ]);
  assert.deepEqual(tabLabels([]), []);
});

test("two files of the same name show the folder that differs", () => {
  assert.deepEqual(tabLabels(["/repo/src/a/index.js", "/repo/src/b/index.js", "/repo/main.js"]), [
    { name: "index.js", hint: "a" },
    { name: "index.js", hint: "b" },
    { name: "main.js", hint: null },
  ]);
});

test("a shared folder name takes the folders above it until they differ", () => {
  assert.deepEqual(tabLabels(["/repo/a/x/index.js", "/repo/b/x/index.js"]), [
    { name: "index.js", hint: "a/x" },
    { name: "index.js", hint: "b/x" },
  ]);
});

test("each file takes its own shortest hint", () => {
  assert.deepEqual(tabLabels(["/r/a/x/i.js", "/r/b/x/i.js", "/r/c/y/i.js"]), [
    { name: "i.js", hint: "a/x" },
    { name: "i.js", hint: "b/x" },
    { name: "i.js", hint: "y" },
  ]);
});

test("a folder path that ends another one still reads apart from it", () => {
  assert.deepEqual(tabLabels(["/r/a/i.js", "/r/x/a/i.js"]), [
    { name: "i.js", hint: "r/a" },
    { name: "i.js", hint: "x/a" },
  ]);
});

test("a file at the root shows / and a bare name shows .", () => {
  assert.deepEqual(tabLabels(["/i.js", "/a/i.js"]), [
    { name: "i.js", hint: "/" },
    { name: "i.js", hint: "a" },
  ]);
  assert.deepEqual(tabLabels(["i.js", "a/i.js"]), [
    { name: "i.js", hint: "." },
    { name: "i.js", hint: "a" },
  ]);
});

test("names that differ only in case are different names", () => {
  assert.deepEqual(tabLabels(["/a/README.md", "/b/Readme.md"]), [
    { name: "README.md", hint: null },
    { name: "Readme.md", hint: null },
  ]);
});

test("a kept tab's title is the foreground while shown, the preview's a step dimmer", () => {
  const t = { foreground: "#eeeeee", muted: "#999999", dim: "#555555" };
  assert.equal(tabTitleColor(t, { shown: true, pinned: true }), "#eeeeee");
  assert.equal(tabTitleColor(t, { shown: false, pinned: true }), "#999999");
  assert.equal(tabTitleColor(t, { shown: true, pinned: false }), "#999999");
  assert.equal(tabTitleColor(t, { shown: false, pinned: false }), "#555555");
});
