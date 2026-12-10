// bun test ./mods/workbench-commit/pick-main.test.mjs: how the launcher finds the main mod
// (pick-main.js), and that the marks it looks for are what the repository's mods hold.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { MAIN, LAUNCHER, COMMIT_VIEW, MAIN_MARK, LAUNCHER_MARK, hasMark, nameIn, suffixOf, modsShown, byName, pickMain } from "./pick-main.js";
import { OPEN_COMMIT_PANEL as MAIN_VIEW } from "../workbench/adapters/in/logic/entry-screen.js";
import { SHIPPED } from "../workbench/core/ports/mod-name.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the main mod holds its mark, ships under MAIN and opens the view the launcher asks for", () => {
  assert.equal(SHIPPED, MAIN);
  assert.equal(MAIN_VIEW, COMMIT_VIEW);
  assert.equal(hasMark(read(`../${MAIN}/${MAIN_MARK.file}`), MAIN_MARK), true, `mods/${MAIN}/${MAIN_MARK.file} lost the line ${MAIN_MARK.line}`);
  assert.equal(hasMark(read(`../${MAIN}/${MAIN_MARK.file}`), LAUNCHER_MARK), false);
});

test("the launcher holds its own mark and not the main mod's", () => {
  assert.equal(hasMark(read(LAUNCHER_MARK.file), LAUNCHER_MARK), true);
  assert.equal(existsSync(new URL(MAIN_MARK.file, import.meta.url)), false);
  assert.equal(hasMark(read(LAUNCHER_MARK.file), MAIN_MARK), false);
});

test("a mark is a whole line: a comment or a longer value that holds it doesn't count", () => {
  assert.equal(hasMark(`a\r\n  ${MAIN_MARK.line}\r\nb`, MAIN_MARK), true);
  assert.equal(hasMark(`// ${MAIN_MARK.line}`, MAIN_MARK), false);
  assert.equal(hasMark(MAIN_MARK.line.replace("panel", "panel-2"), MAIN_MARK), false);
  assert.equal(hasMark(null, MAIN_MARK), false);
});

// Frames as QuickJS writes them in a mod (mods/workbench/core/ports/mod-name.test.mjs has
// the shape), with made-up home folders.
const frame = (path) => `    at <anonymous> (${path}?v=1:12:20)\n`;
test("the launcher reads its install name from the stack", () => {
  const home = "/home/홍 길동/.config/herdr-app";
  assert.equal(nameIn(frame(`${home}/mods/workbench-commit/main.js`), "main.js"), "workbench-commit");
  assert.equal(nameIn(frame(`${home}/mods/workbench-commit-2/main.js`), "main.js"), "workbench-commit-2");
  assert.equal(nameIn(frame("C:\\herdr-app\\mods\\커밋 (2)\\main.js"), "main.js"), "커밋 (2)");
  assert.equal(nameIn(`Error\n    at ${home}/mods/x/main.js:3:1`, "main.js"), "x");
  assert.equal(nameIn("    at <anonymous> (workbench-commit/main.js?v=1:1:1)", "main.js"), "workbench-commit");
  assert.equal(nameIn("Error\n    at <eval>", "main.js"), null);
  assert.equal(nameIn(undefined, "main.js"), null);
});

test("a suffix is what the install name adds to the shipped one", () => {
  assert.equal(suffixOf("workbench", MAIN), "");
  assert.equal(suffixOf("workbench-2", MAIN), "-2");
  assert.equal(suffixOf("workbench-commit-2", LAUNCHER), "-2");
  assert.equal(suffixOf("my-bench", MAIN), null);
});

test("the layout's mods are read from every block, headers and floating ones too", () => {
  const tree = { id: "root", children: [
    { id: "a", type: "block", content: { mod: "workbench-2", props: { view: "commit" } } },
    { id: "s", type: "stack", header: { content: { mod: "tabs-mod" } }, children: [{ id: "t", type: "block", content: { tab: "active" } }] },
    { id: "r", type: "row", floating: [{ id: "f", type: "block", content: { mod: "floater" } }], children: [] },
  ] };
  assert.deepEqual([...modsShown(tree)].sort(), ["floater", "tabs-mod", "workbench-2"]);
  assert.deepEqual([...modsShown(null)], []);
});

test("names are ordered with their trailing number counted as a number", () => {
  assert.deepEqual(["workbench-10", "workbench-2", "workbench", "a"].sort(byName), ["a", "workbench", "workbench-2", "workbench-10"]);
});

test("no marked folder: nothing to open", () => {
  assert.equal(pickMain([], { self: LAUNCHER, shown: new Set(["workbench"]) }), null);
});

test("one marked folder is the one, whatever its name or the launcher's", () => {
  assert.equal(pickMain(["workbench-2"], { self: LAUNCHER }), "workbench-2");
  assert.equal(pickMain(["my-bench"], { self: "workbench-commit-3" }), "my-bench");
});

// A layout tree with a block of each [mod, view] given, as layout() returns it.
const layoutOf = (...blocks) => ({ id: "root", type: "row", children: blocks.map(([mod, view], i) => ({ id: `b${i}`, type: "block", content: { mod, ...(view ? { props: { view } } : {}) } })) });

test("several: the current layout's Commit panel first, then its other blocks, then the launcher's suffix, then the first by name", () => {
  const all = ["workbench-3", "workbench", "workbench-2"];
  // The Commit panel the layout shows is the one cmd-k must open, whatever the launcher's name
  // and whichever other copy shows another block there.
  assert.equal(pickMain(["workbench", "workbench-2"], { self: "workbench-commit-2", layout: layoutOf(["workbench", "commit"], ["workbench-2", "files"]) }), "workbench");
  assert.equal(pickMain(["workbench", "workbench-2"], { self: LAUNCHER, layout: layoutOf(["workbench", "files"], ["workbench-2", "commit"]) }), "workbench-2");
  assert.equal(pickMain(["workbench", "workbench-2"], { self: "workbench-commit-2", layout: layoutOf(["workbench", "log"], ["sheet-tabs"]) }), "workbench");
  assert.equal(pickMain(all, { self: "workbench-commit-2", layout: layoutOf(["workbench-3", "files"]) }), "workbench-3");
  assert.equal(pickMain(all, { self: "workbench-commit-2", layout: layoutOf(["workbench-3", "files"], ["workbench-2", "log"]) }), "workbench-2", "two shown, neither the Commit panel: the suffix picks");
  assert.equal(pickMain(all, { self: "workbench-commit-2", layout: layoutOf(["other", "commit"]) }), "workbench-2", "none shown: the suffix picks");
  assert.equal(pickMain(all, { self: LAUNCHER, layout: layoutOf(["workbench-3", "files"]) }), "workbench-3");
  assert.equal(pickMain(all, { self: LAUNCHER }), "workbench");
  assert.equal(pickMain(["workbench-3", "workbench-2"], { self: LAUNCHER, layout: layoutOf(["workbench-3"]) }), "workbench-3");
  assert.equal(pickMain(["workbench-3", "workbench-2"], { self: "renamed", layout: layoutOf(["workbench-3"]) }), "workbench-3");
  assert.equal(pickMain(["workbench-10", "workbench-2"], { self: "renamed" }), "workbench-2");
  assert.equal(pickMain(["workbench-2", "workbench-2"], { self: LAUNCHER }), "workbench-2");
});
