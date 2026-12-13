// node --test: which of the mod's two kinds of screen a pane of panes() shows. Both kinds are
// panes of the one installed mod, so the git screens' record alone tells them apart.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { familyOf, panesOf, ownerOf, GIT_TABS, UNNAMED_OWNERS } from "./pane-family.js";
import { viewerModules } from "../../../../tools/viewer-modules.mjs";

const modPane = (pane, tab, extra = {}) => ({ pane, terminal: null, mod: "workbench", tab, title: "Workbench", name: null, focused: false, zoomed: false, ...extra });
const termPane = (pane, tab) => ({ pane, terminal: `t-${pane}`, tab, cwd: "/w" });
const git = (mod = "workbench") => ({ root: "/r", on: null, claim: "c", mod });

test("the git screens' record is every installed copy's", () => {
  assert.equal(GIT_TABS, "git-tools.tabs");
});

// A viewer can't tell its own pane (Herdr gives a mod pane no id of its own), so no viewer
// records one: no module of the mod names a viewers' record.
test("no module of the mod writes or reads a viewers' record", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const named = readdirSync(root, { recursive: true }).filter((f) => f.endsWith(".js"))
    .filter((f) => readFileSync(join(root, f), "utf8").includes("viewer-panes"));
  assert.deepEqual(named, []);
});

test("a pane of this mod is a git screen when the record has it for this copy, else a viewer", () => {
  const records = { git: { p1: git() } };
  assert.equal(familyOf(modPane("p1", "t1"), records), "git");
  assert.equal(familyOf(modPane("p2", "t2"), records), "viewer");
  // A terminal or another mod's pane is neither, whatever the record says.
  assert.equal(familyOf(termPane("p1", "t1"), records), null);
  assert.equal(familyOf(modPane("p1", "t1", { mod: "notes" }), records), null);
  assert.equal(familyOf(null, records), null);
  // An entry for another installed copy, or one the old Git mod wrote, is no git screen of this one.
  assert.equal(familyOf(modPane("p1", "t1"), { git: { p1: git("workbench-2") } }), "viewer");
  // An entry with no mod on this copy's own pane is its own, written under the shipped name.
  assert.equal(familyOf(modPane("p1", "t1"), { git: { p1: { root: "/r", on: null } } }), "git");
  // A record that is missing or malformed has no git screen.
  assert.equal(familyOf(modPane("p1", "t1"), {}), "viewer");
  assert.equal(familyOf(modPane("p1", "t1")), "viewer");
  assert.equal(familyOf(modPane("p1", "t1"), { git: [] }), "viewer");
  assert.equal(familyOf(modPane("p1", "t1"), { git: { p1: "x" } }), "viewer");
});

// A viewers' record some builds kept in shared state guessed wrong (a Diff or the Console taken
// for a viewer, a plain side viewer left out); it is not read.
test("a viewers' record left in shared state changes no pane's kind", () => {
  const stale = { "p-git": { claim: "view" }, "p-v": {} };
  assert.equal(familyOf(modPane("p-git", "t1"), { git: { "p-git": git() }, viewers: stale }), "git");
  assert.equal(familyOf(modPane("p-v", "t1"), { git: {}, viewers: {} }), "viewer");
  assert.equal(familyOf(modPane("p-v", "t1"), { git: {}, viewers: stale }), "viewer");
});

// The old Git mod left `mod` out as "git-tools", and this mod as "workbench"; an entry is
// written by the copy of its own pane, so the pane's name tells which wrote one with none.
test("an entry with no mod is its pane's when that pane is the old Git mod's or this mod's shipped name", () => {
  assert.deepEqual(UNNAMED_OWNERS, ["git-tools", "workbench"]);
  assert.equal(ownerOf({ root: "/r" }, { mod: "git-tools" }), "git-tools");
  assert.equal(ownerOf({ root: "/r", mod: "" }, { mod: "workbench" }), "workbench");
  assert.equal(ownerOf({ root: "/r" }, { mod: "workbench-2" }), "git-tools");
  assert.equal(ownerOf({ root: "/r" }), "git-tools");
  assert.equal(ownerOf({ root: "/r", mod: "workbench-2" }, { mod: "workbench" }), "workbench-2");
});

// Git's Compare Versions replaces the space's tab of that kind by name; a viewer tab whose
// file's name fits the same pattern is a tab of this mod too, and is never among the git ones.
test("a viewer tab named like a git tab is not among the git screens' panes", () => {
  const panes = [termPane("p0", "t0"), modPane("p-note", "t-note"), modPane("p-old", "t-old")];
  const records = { git: { "p-old": git() } };
  assert.deepEqual(panesOf(panes, records, "git").map((p) => p.tab), ["t-old"]);
  assert.deepEqual(panesOf(panes, records, "viewer").map((p) => p.tab), ["t-note"]);
});


// An editor pane (editor-pane.js) never records itself among the git screens, whatever its props
// (a new pane's editor id, an older side viewer's or viewer tab's), so it reads as a viewer: the
// git screens' tab replacing and Show Console close only "git" panes (space-tabs.js), never the
// editor pane and the unsaved text in it.
test("an editor pane reads as a viewer and is never among the git screens' panes, beside a git tab or in a tab named like one", () => {
  const records = { git: { "p-log": git(), "p-cmp": git() } };
  const editor = modPane("p-ed", "t1", { title: "Workbench" });
  const named = modPane("p-ed2", "t-cmp2", { name: "Compare Versions" });
  const panes = [termPane("p0", "t1"), editor, modPane("p-log", "t2"), modPane("p-cmp", "t-cmp"), named];
  assert.equal(familyOf(editor, records), "viewer");
  assert.equal(familyOf(named, records), "viewer");
  assert.deepEqual(panesOf(panes, records, "git").map((p) => p.pane), ["p-log", "p-cmp"]);
  assert.deepEqual(panesOf(panes, records, "viewer").map((p) => p.pane), ["p-ed", "p-ed2"]);
});

test("no module of the editor pane writes the git screens' record", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const modules = [...viewerModules(root)];
  assert.ok(modules.includes("adapters/in/viewer/editor-pane.js") && modules.includes("adapters/in/viewer/file-view.js"), "the editor pane's modules are listed");
  const writers = modules.filter((f) => /setShared\(\s*GIT_TABS|\b(?:claimTab|registerTab|noteOpened)\(/.test(readFileSync(join(root, f), "utf8")));
  assert.deepEqual(writers, []);
});
