// node layout.test.mjs: the main → workbench transform, on layouts shaped like Herdr's
// `main`, how the install writes files the person already has, and whether the
// repository's layouts/workbench.json is still what Herdr's `main` gives. That last check
// reads layouts/main.json in the app home (`$HERDR_APP_HOME`, else ~/.config/herdr-app)
// and prints "skip: …" where there is none, as on CI.
import "./tools/test-env.mjs";
import { tempDir } from "./tools/temp-dir.mjs";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { win32 } from "node:path";
import { toMainGit, toPortable, herdrVersion, carryOver, keepOthers, renameHandlers, droppedReport, dropped, writeLayout, replaceFile, writeBeside, besideOf, readMain, STATUS_BAR_ID, STATUS_ROOT_ID, LOG_ID, LOG_CHILD_ID, CONSOLE_CHILD_ID, TAB_LINE_HEIGHT, MOD, TABS_ROW_ID, BUTTON_ID, BUTTON_WIDTH, WIDGET_ID, WIDGET_WIDTH, PR_ID, PR_WIDTH, WRAP_ID } from "./layout.mjs";
import { gitButtonWidth } from "./mods/workbench/adapters/in/logic/ui-size.js";

// The parts of Herdr's shipped `main` (0.1.19 and later) the transform touches, plus a
// field of each kind it must leave alone: the sheet (the card around the work area and the
// side panel) between two margin nodes, an option that patches it, and the picture
// Settings shows.
const CORNERS = { radii: [11, 11, 11, 11], outside: "chrome" };
const main = () => ({
  id: "root", type: "row", titlebar: "none", background: "chrome", preview: "mods/sheet-tabs/preview.svg",
  options: {
    pane_gaps: {
      kind: "choice", label: "Pane gaps", default: "off",
      choices: [{ value: "off", label: "Off" }, { value: "8", label: "8" }],
      set: { "8": {
        sheet: { background: "chrome", corners: null, gap: 8, divider: null },
        main: { background: "chrome", content: { pane: { gap: 8, corners: CORNERS } } },
        panel: { background: "background", corners: CORNERS, padding: 0 },
      } },
    },
  },
  children: [
    { id: "sidebar", type: "column", size: { px: 268 }, resizable: false, children: [
      { id: "spaces", type: "block", content: { mod: "sheet-side", props: { part: "spaces" } } },
    ] },
    { id: "work", type: "column", resizable: false, children: [
      { id: "tabs", type: "block", size: { px: 46 }, window_drag: true, content: { mod: "sheet-tabs" } },
      { id: "work-body", type: "row", resizable: false, children: [
        { id: "sheet-left-margin", type: "row", size: { px: 8 }, hidden: true, children: [] },
        { id: "sheet", type: "row", background: "background", corners: CORNERS, divider: { width: 1, color: "border" }, children: [
          { id: "main", type: "block", background: "border", content: { tab: "active" } },
          { id: "panel", type: "column", hidden: true, size: { px: 368 }, min: 280, max: 900, padding: [1, 0], children: [
            { id: "panel-body", type: "stack", active: "files", children: [
              { id: "files", type: "block", content: { mod: "files", props: { bare: true } } },
              { id: "changes", type: "block", content: { mod: "changes", props: { bare: true } } },
            ] },
          ] },
        ] },
        { id: "sheet-right-margin", type: "row", size: { px: 8 }, children: [] },
      ] },
      { id: "work-bottom", type: "row", size: { px: 8 }, children: [] },
    ] },
  ],
});

const find = (node, id) => {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) { const hit = find(child, id); if (hit) return hit; }
  return null;
};
const parentOf = (node, id) => {
  for (const child of node?.children ?? []) {
    if (child.id === id) return node;
    const hit = parentOf(child, id);
    if (hit) return hit;
  }
  return null;
};

// Changes button: the node keeps its id (the tab bar opens it by id), only the mod changes.
{
  const input = main(), before = JSON.stringify(input);
  const r = toMainGit(input);
  assert.equal(r.ok, true);
  assert.equal(JSON.stringify(input), before, "the input layout is not modified");
  const changes = find(r.layout, "changes");
  assert.deepEqual(changes, { id: "changes", type: "block", content: { mod: MOD, props: { view: "commit", bare: true } } });
  assert.equal(parentOf(r.layout, "changes").id, "panel-body");
  assert.deepEqual(find(r.layout, "sidebar"), find(main(), "sidebar"), "the sidebar is untouched");
  assert.equal(r.layout.titlebar, "none");
  assert.deepEqual(r.layout.options, main().options, "the options and the nodes they patch stay as Herdr has them");
  assert.equal("preview" in r.layout, false, "Herdr's picture of main shows no Git panel");
}

// Bare: the Files and Commit panels draw no frame of their own exactly where Herdr's own
// panel in that place is bare.
{
  const input = main();
  delete find(input, "files").content.props;
  find(input, "changes").content.props = { bare: false };
  const { layout } = toMainGit(input);
  assert.deepEqual(find(layout, "files").content, { mod: MOD, props: { view: "files" } });
  assert.deepEqual(find(layout, "changes").content, { mod: MOD, props: { view: "commit" } });
}

// Files button: the same, for the `files` node and the Files panel. The stack still opens
// on the Files panel and keeps both children in their order.
{
  const r = toMainGit(main());
  assert.deepEqual(find(r.layout, "files"), { id: "files", type: "block", content: { mod: MOD, props: { view: "files", bare: true } } });
  const stack = find(r.layout, "panel-body");
  assert.deepEqual(stack.children.map((c) => c.id), ["files", "changes"]);
  assert.equal(stack.active, "files");
  // Without the Git button (every OS but macOS) the Files panel is still there.
  assert.deepEqual(find(toMainGit(main(), { button: false }).layout, "files"), find(r.layout, "files"));
  // Fields Herdr may add to the block later are kept; only the content is the mod's.
  const input = main();
  Object.assign(find(input, "files"), { padding: 4, hidden: false });
  assert.deepEqual(find(toMainGit(input).layout, "files"), { id: "files", type: "block", padding: 4, hidden: false, content: { mod: MOD, props: { view: "files", bare: true } } });
}

// Git panel: a card of its own under the sheet, between Herdr's margins, hidden, 320px,
// behind a boundary that can be dragged. A stack: the Log panel in front, the Git console
// behind it (a block, props.panel), the tab line in its header; both bare inside the card.
{
  const { layout } = toMainGit(main());
  const log = find(layout, LOG_ID);
  assert.equal(log.type, "stack");
  assert.deepEqual(log.children, [
    { id: LOG_CHILD_ID, type: "block", content: { mod: MOD, props: { view: "log", bare: true } } },
    { id: CONSOLE_CHILD_ID, type: "block", content: { mod: MOD, props: { view: "console", panel: true, bare: true } } },
  ]);
  assert.equal(log.active, LOG_CHILD_ID);
  assert.deepEqual(log.header, { content: { mod: MOD, props: { view: "panel-tabs" } }, height: TAB_LINE_HEIGHT });
  assert.equal("content" in log, false, "a stack has children, no content");
  assert.equal(log.hidden, true);
  assert.deepEqual(log.size, { px: 320 });
  assert.deepEqual([log.min, log.max, log.padding], [120, 900, undefined]);
  // The sheet's look, so the two read as cards of one kind.
  assert.deepEqual([log.background, log.corners], ["background", CORNERS]);
  const wrap = parentOf(layout, LOG_ID);
  assert.equal(wrap.type, "column");
  assert.notEqual(wrap.resizable, false, "the Log panel's boundary can be dragged");
  assert.equal(wrap.gap, 8, "apart from the sheet by as much as the margins");
  assert.deepEqual(wrap.children.map((c) => c.id), ["sheet", LOG_ID], "below the work area and the side panel");
  assert.deepEqual(find(layout, "work-body").children.map((c) => c.id), ["sheet-left-margin", WRAP_ID, "sheet-right-margin"], "in the sheet's place, between the margins");
  const work = find(layout, "work");
  assert.equal(work.resizable, false, "the work column itself stays as it was");
  assert.deepEqual(work.children.map((c) => c.id), [TABS_ROW_ID, "work-body", "work-bottom"], "below the tab bar, above the bottom margin");
  // Expected from a fresh copy of the input, with the one allowed change made by hand:
  // the side panel keeps its width, limits and hidden state, the sheet its look.
  const expected = main();
  find(expected, "changes").content = { mod: MOD, props: { view: "commit", bare: true } };
  find(expected, "files").content = { mod: MOD, props: { view: "files", bare: true } };
  assert.deepEqual(find(layout, "sheet"), find(expected, "sheet"));
  // A sheet without a background or corners: the Git panel has none either.
  const plain = main();
  delete find(plain, "sheet").background;
  delete find(plain, "sheet").corners;
  const bareLog = find(toMainGit(plain).layout, LOG_ID);
  assert.equal("background" in bareLog || "corners" in bareLog, false);
}

// The Git button's block holds the button the mod draws there and the row's right padding.
assert.ok(BUTTON_WIDTH >= gitButtonWidth(), `BUTTON_WIDTH ${BUTTON_WIDTH}px, the Git button needs ${gitButtonWidth()}px`);

// Git button: a block right of the tab bar, so it sits beside the Changes button. The two
// share a row that takes the tab bar's place and height; the tab bar keeps the rest of
// what it had (dragging it still moves the window).
{
  const { layout } = toMainGit(main());
  const row = find(layout, TABS_ROW_ID);
  assert.equal(row.type, "row");
  assert.deepEqual(row.size, { px: 46 }, "as tall as the tab bar was");
  assert.equal(row.resizable, false, "no boundary to drag between the tab bar and the button");
  assert.deepEqual(row.children.map((c) => c.id), ["tabs", WIDGET_ID, PR_ID, BUTTON_ID]);
  assert.deepEqual(find(layout, "tabs"), { id: "tabs", type: "block", window_drag: true, content: { mod: "sheet-tabs" } });
  assert.deepEqual(find(layout, BUTTON_ID), { id: BUTTON_ID, type: "block", size: { px: BUTTON_WIDTH }, window_drag: true, content: { mod: MOD, props: { view: "log-button" } } });
}

// VCS widget: a block of its own in the same row, left of the Git button, a fixed width
// the tab bar gives up. Around the widget the strip moves the window as the tab bar does.
{
  const { layout } = toMainGit(main());
  assert.deepEqual(find(layout, WIDGET_ID), { id: WIDGET_ID, type: "block", size: { px: WIDGET_WIDTH }, window_drag: true, content: { mod: MOD, props: { view: "vcs-widget" } } });
  assert.equal(parentOf(layout, WIDGET_ID).id, TABS_ROW_ID);
  const input = main();
  delete find(input, "tabs").window_drag;
  assert.deepEqual(find(toMainGit(input).layout, WIDGET_ID), { id: WIDGET_ID, type: "block", size: { px: WIDGET_WIDTH }, content: { mod: MOD, props: { view: "vcs-widget" } } });
  // A layout an older install made before the widget existed (the row holds the tab bar and the Git
  // button only) gets it on the next install, in its place.
  const older = toMainGit(main()).layout;
  const oldRow = find(older, TABS_ROW_ID);
  oldRow.children = oldRow.children.filter((c) => c.id !== WIDGET_ID);
  const again = toMainGit(older);
  assert.equal(again.ok, true);
  assert.deepEqual(again.layout, layout);
  // Only with the Git button: elsewhere the Log panel's toolbar draws the widget.
  assert.equal(find(toMainGit(main(), { button: false }).layout, WIDGET_ID), null);
  assert.equal(find(toMainGit(layout, { button: false }).layout, WIDGET_ID), null);
}

// PR button: a block of its own between the VCS widget and the Git button, moving the window around
// the button as the tab bar does. Installing again keeps one, and a workbench layout from before
// it, with the widget and the Git button only, gets it in its place.
{
  const { layout } = toMainGit(main());
  assert.deepEqual(find(layout, PR_ID), { id: PR_ID, type: "block", size: { px: PR_WIDTH }, window_drag: true, content: { mod: MOD, props: { view: "pr-button" } } });
  const input = main();
  delete find(input, "tabs").window_drag;
  assert.equal("window_drag" in find(toMainGit(input).layout, PR_ID), false);
  assert.deepEqual(find(toMainGit(layout).layout, TABS_ROW_ID).children.map((c) => c.id), ["tabs", WIDGET_ID, PR_ID, BUTTON_ID]);
  const older = toMainGit(main()).layout, oldRow = find(older, TABS_ROW_ID);
  oldRow.children = oldRow.children.filter((c) => c.id !== PR_ID);
  assert.deepEqual(toMainGit(older).layout, layout);
  // The block goes with the Git button, and an old file that had it loses nothing of the person's.
  const plain = toMainGit(layout, { button: false }).layout;
  assert.equal(find(plain, PR_ID), null);
  assert.deepEqual(dropped(plain, layout), { nodes: [], keys: [] });
}

// The strip around the button moves the window exactly when the tab bar does: the block
// is the window's top right corner, which was the tab bar's.
{
  const input = main();
  delete find(input, "tabs").window_drag;
  const { layout } = toMainGit(input);
  assert.deepEqual(find(layout, BUTTON_ID), { id: BUTTON_ID, type: "block", size: { px: BUTTON_WIDTH }, content: { mod: MOD, props: { view: "log-button" } } });
}

// Without the button, the tab bar is as Herdr has it; asked for on a layout that has the
// button, the tab bar goes back to that.
{
  const plain = toMainGit(main(), { button: false });
  assert.equal(plain.ok, true);
  assert.deepEqual(find(plain.layout, "tabs"), find(main(), "tabs"));
  assert.equal(find(plain.layout, TABS_ROW_ID), null);
  assert.equal(find(plain.layout, BUTTON_ID), null);
  assert.deepEqual(find(plain.layout, "work").children.map((c) => c.id), ["tabs", "work-body", "work-bottom"]);
  assert.deepEqual(toMainGit(toMainGit(main()).layout, { button: false }).layout, plain.layout);
  assert.deepEqual(toMainGit(plain.layout).layout, toMainGit(main()).layout);
}

// Running it on its own output changes nothing.
{
  const once = toMainGit(main()).layout;
  const twice = toMainGit(once);
  assert.equal(twice.ok, true);
  assert.deepEqual(twice.layout, once);
}

// Status bar: a 26 px block of its own along the window's bottom edge, under the sidebar too,
// so the layout's root becomes a column of `main`'s root and the bar. `main`'s root keeps
// its id and what any node may have; what Herdr reads only on the root (the window's title bar,
// the options, the look, the clone's note) goes to the new root.
const BAR = { id: "status-bar", type: "block", size: { px: 26 }, content: { mod: MOD, props: { view: "status-bar" } } };
{
  const { layout } = toMainGit(main());
  assert.equal(layout.type, "column");
  assert.equal(layout.resizable, false, "the bar's edge can't be dragged");
  assert.deepEqual(layout.children.map((c) => c.id), ["root", "status-bar"]);
  assert.deepEqual(layout.children.at(-1), BAR);
  assert.deepEqual(layout.children[0].children.map((c) => c.id), ["sidebar", "work"]);
  assert.deepEqual(Object.keys(layout).sort(), ["background", "children", "id", "options", "resizable", "titlebar", "type"]);
  assert.deepEqual(Object.keys(layout.children[0]).sort(), ["background", "children", "id", "type"]);
  assert.deepEqual(layout.options, main().options);
  assert.equal(layout.titlebar, "none");
  // With and without the Git button: the bar sits clear of the window's own buttons.
  assert.deepEqual(toMainGit(main(), { button: false }).layout.children.at(-1), BAR);
  // Under another install name, the block shows that mod.
  assert.deepEqual(toMainGit(main(), { mod: "workbench-2" }).layout.children.at(-1).content, { mod: "workbench-2", props: { view: "status-bar" } });
}

// Every root-only key and the look go up; a node key stays on `main`'s root.
{
  const look = {
    traffic_lights: [12, 16], terminal_padding: [6, 18], link_handlers: ["viewer"], cloned_from: { name: "main", version: "0.1.21" },
    window_blur: true, title: "Herdr", terminal_menu: "my-menu", toast: "my-toast",
    theme: { light: "paper", dark: "ink" }, colors: { accent: "#a7b4c6" }, font: "Geist Mono", font_size: 15, ui_font: "Geist",
  };
  const node = { divider: { width: 1, color: "border" }, gap: 4, padding: 2, movable: false };
  const { layout } = toMainGit({ ...main(), ...look, ...node });
  for (const [key, value] of Object.entries(look)) {
    assert.deepEqual(layout[key], value, key);
    assert.equal(key in layout.children[0], false, key);
  }
  for (const [key, value] of Object.entries(node)) {
    assert.deepEqual(layout.children[0][key], value, key);
    assert.equal(key in layout, false, key);
  }
  assert.equal(layout.background, "chrome");
  assert.equal(layout.children[0].background, "chrome");
}

// Herdr's own list of root-only keys, where Herdr is installed: each goes up.
{
  const guide = `${process.env.HERDR_APP_HOME || `${homedir()}/.config/herdr-app`}/AGENTS.md`;
  if (!fs.existsSync(guide)) console.log(`skip: no ${guide}, so the root-only keys were not compared with Herdr's guide`);
  else {
    const keys = [...fs.readFileSync(guide, "utf8").matchAll(/^- Root only: `"([a-z_]+)"/gm)].map((m) => m[1]);
    assert.ok(keys.length >= 5, `found the root-only keys in ${guide}`);
    const { layout } = toMainGit({ ...main(), ...Object.fromEntries(keys.map((key) => [key, `x-${key}`])) });
    for (const key of keys.filter((key) => key !== "preview")) {
      assert.equal(layout[key], `x-${key}`, key);
      assert.equal(key in layout.children[0], false, key);
    }
  }
}

// Again on its own output, with or without the Git button: one bar, one new root. A layout an
// older install made (no bar, the root keys on `main`'s root) gets the bar on the next install,
// and keeps every node id: Herdr saves sizes and shown state by node id (layouts/.state/).
{
  const count = (node, id) => (node.id === id ? 1 : 0) + (node.children ?? []).reduce((n, c) => n + count(c, id), 0);
  const once = toMainGit(main()).layout;
  for (const again of [toMainGit(once).layout, toMainGit(toMainGit(once, { button: false }).layout).layout]) {
    assert.deepEqual(again, once);
    assert.equal(count(again, "status-bar"), 1);
    assert.equal(count(again, STATUS_ROOT_ID), 1);
  }
  const { children: [inner], id: _id, type: _type, resizable: _resizable, ...rootKeys } = once;
  const older = { ...inner, ...rootKeys };
  assert.equal(find(older, "status-bar"), null);
  assert.deepEqual(toMainGit(older).layout, once);
  assert.deepEqual(dropped(once, older), { nodes: [], keys: [] }, "no node or key of the older layout is lost");
  // A bar another hand moved or resized is put back.
  const moved = structuredClone(once);
  moved.children.reverse();
  moved.children[0].size = { px: 40 };
  assert.deepEqual(toMainGit(moved).layout, once);
}
assert.equal(STATUS_BAR_ID, "status-bar");

// A root of the id `status-root` that isn't the transform's own (a column of `main`'s root and the
// bar) is refused, naming the id: taking one of its children for `main`'s root would lose the rest.
{
  const once = toMainGit(main()).layout, [inner, bar] = once.children;
  const [sidebar, work] = main().children;
  for (const [what, layout] of [
    ["a root of that name", { ...main(), id: STATUS_ROOT_ID, children: [work, sidebar] }],
    ["another node beside the bar and the root", { ...once, children: [inner, { id: "other", type: "block", content: { mod: "other" } }, bar] }],
    ["the bar alone", { ...once, children: [bar] }],
    ["a node of the bar's id that holds others", { ...once, children: [work, { id: STATUS_BAR_ID, type: "column", children: [sidebar] }] }],
    ["a row", { ...once, type: "row" }],
  ]) {
    const r = toMainGit(layout);
    assert.equal(r.ok, false, what);
    assert.match(r.error, /`status-root`/, what);
  }
  // Children that are no list are refused as in any layout, not thrown on.
  assert.equal(toMainGit({ ...once, children: "ab" }).ok, false);
  // In an old file rebuilt from `main`, a node put beside the two is what was lost, no key is.
  const added = { ...once, children: [inner, { id: "other", type: "block", content: { mod: "other" } }, bar] };
  assert.deepEqual(dropped(once, added), { nodes: [{ id: "other", mod: "other" }], keys: [] });
}

// A stack shows the child it names (`active`) under its `header`: both stay on it when it is
// `main`'s root.
{
  const { type: _type, children, ...look } = main();
  const stack = { ...look, type: "stack", active: "frame", header: "tabs", children: [{ id: "frame", type: "row", children }, { id: "notes", type: "block", content: { mod: "notes" } }] };
  const { layout } = toMainGit(stack);
  assert.deepEqual([layout.children[0].active, layout.children[0].header], ["frame", "tabs"]);
  assert.deepEqual(["active", "header"].filter((key) => key in layout), []);
  assert.deepEqual(toMainGit(layout).layout, layout);
}

// The paint any node may have (Herdr's guide: border, radius, shadow, focus) stays on `main`'s
// root: a border around it doesn't take in the bar, and an option that patches the node still
// finds it there.
{
  const paint = { border: { width: 1, color: "border" }, radius: 6, shadow: "sm", focus: { border: { width: 2, color: "accent" } } };
  const { layout } = toMainGit({ ...main(), ...paint });
  for (const [key, value] of Object.entries(paint)) {
    assert.deepEqual(layout.children[0][key], value, key);
    assert.equal(key in layout, false, key);
  }
  assert.deepEqual(toMainGit(layout).layout, layout);
}

// A layout that already has a node of an id the transform adds fails and names it: Herdr's node
// ids are unique, and two nodes of one id can't be told apart.
for (const id of [STATUS_BAR_ID, STATUS_ROOT_ID]) {
  const taken = main();
  taken.children.push({ id, type: "block", content: { mod: "other", props: {} } });
  const r = toMainGit(taken);
  assert.equal(r.ok, false, id);
  assert.match(r.error, new RegExp(`\`${id}\``), id);
}

// A `main` without an expected node fails and names the node.
for (const id of ["work", "tabs", "work-body", "sheet", "panel-body", "changes", "files"]) {
  const input = main();
  const parent = parentOf(input, id);
  parent.children = parent.children.filter((c) => c.id !== id);
  const r = toMainGit(input);
  assert.equal(r.ok, false, `${id} missing`);
  assert.equal(r.layout, undefined);
  assert.match(r.error, new RegExp(`\\b${id}\\b`));
}

// The main of Herdr 0.1.18 and before, with the work area and the side panel in work-body
// itself and no sheet: refused, with the Herdr it needs.
{
  const old = main();
  find(old, "work-body").children = find(old, "sheet").children;
  const r = toMainGit(old);
  assert.equal(r.ok, false);
  assert.match(r.error, /`sheet`.*update Herdr to 0\.1\.19 or later/);
}

// The right ids in the wrong places fail too, instead of producing a layout that looks fine.
{
  const input = main();
  const body = find(input, "work-body"), work = find(input, "work");
  work.children = work.children.filter((c) => c.id !== "work-body");
  find(input, "sidebar").children.push(body);
  assert.equal(toMainGit(input).ok, false, "work-body outside work");
}
{
  const input = main();
  const stack = find(input, "panel-body");
  const changes = stack.children.pop();
  find(input, "work-body").children.push(changes);
  assert.equal(toMainGit(input).ok, false, "changes outside panel-body");
}
{
  const input = main();
  const stack = find(input, "panel-body");
  const files = stack.children.shift();
  find(input, "work-body").children.push(files);
  assert.equal(toMainGit(input).ok, false, "files outside panel-body");
}
{
  const input = main();
  find(input, "files").type = "column";
  find(input, "files").children = [];
  const r = toMainGit(input);
  assert.equal(r.ok, false, "files is not a block");
  assert.match(r.error, /\bfiles\b/);
}
{
  const input = main();
  find(input, "work").type = "row";
  assert.equal(toMainGit(input).ok, false, "work is not a column");
}
assert.equal(toMainGit(null).ok, false);
assert.equal(toMainGit({}).ok, false);

// ---- what a rebuild keeps from the layout file it replaces

// Herdr adds a mod with link rules to a layout's `link_handlers` once and then remembers
// it did, so a list the rebuild dropped would not come back. The old file's list wins,
// with its order and its removals; `cloned_from` stays as before.
{
  const built = () => toMainGit(main()).layout;
  const old = { cloned_from: { name: "main", version: "0.1.15" }, link_handlers: ["viewer", "browser"] };
  const input = built(), before = JSON.stringify(input);
  const kept = carryOver(input, old);
  assert.equal(JSON.stringify(input), before, "the new layout is not modified");
  assert.deepEqual(kept.link_handlers, ["viewer", "browser"]);
  assert.deepEqual(kept.cloned_from, old.cloned_from);
  const { link_handlers: _l, cloned_from: _c, ...rest } = kept;
  assert.deepEqual(rest, built(), "everything else is the new build");

  // A list `main` itself carries gives way to the old file's, and stays when there is none.
  const fromMain = toMainGit({ ...main(), link_handlers: ["shipped"] }).layout;
  assert.deepEqual(fromMain.link_handlers, ["shipped"]);
  assert.deepEqual(carryOver(fromMain, old).link_handlers, ["viewer", "browser"]);
  assert.deepEqual(carryOver(fromMain, { link_handlers: [] }).link_handlers, []);
  assert.deepEqual(carryOver(fromMain, {}).link_handlers, ["shipped"]);
  assert.deepEqual(carryOver(fromMain, null).link_handlers, ["shipped"]);

  // Something that isn't a list of mod names is left behind.
  assert.equal(carryOver(built(), { link_handlers: "viewer" }).link_handlers, undefined);
  assert.equal(carryOver(built(), { link_handlers: ["viewer", 1] }).link_handlers, undefined);

  // The new build's own `cloned_from` is kept over the old one.
  const note = { name: "main", version: "0.1.17" };
  assert.deepEqual(carryOver({ ...built(), cloned_from: note }, old).cloned_from, note);

  // A renamed mod takes the old name's place in whichever list stays, the old file's or main's.
  const renamed = { "side-viewer": "workbench-2" };
  assert.deepEqual(carryOver(built(), { link_handlers: ["browser", "side-viewer", "viewer"] }, { renamed }).link_handlers, ["browser", "workbench-2", "viewer"]);
  assert.deepEqual(carryOver(fromMain, null, { renamed: { shipped: "mine" } }).link_handlers, ["mine"]);
  assert.equal(carryOver(built(), null, { renamed }).link_handlers, undefined, "no list: none is made");

  // A mod to add goes at the end of whichever list stays, or makes one; one already there stays put.
  assert.deepEqual(carryOver(built(), null, { add: ["workbench"] }).link_handlers, ["workbench"]);
  assert.deepEqual(carryOver(built(), { link_handlers: ["browser"] }, { add: ["workbench"] }).link_handlers, ["browser", "workbench"]);
  assert.deepEqual(carryOver(built(), { link_handlers: ["workbench", "browser"] }, { add: ["workbench"] }).link_handlers, ["workbench", "browser"]);
  assert.deepEqual(carryOver(built(), { link_handlers: ["browser", "side-viewer"] }, { renamed, add: ["workbench-2"] }).link_handlers, ["browser", "workbench-2"]);
}

// keepOthers: another mod's blocks go back where they were, under the node that held them and
// after the neighbor they followed; what isn't a block of its own, or whose place is gone, stays out.
{
  const other = (name) => name === "notes" || name === "notifier";
  const block = (id, mod) => ({ id, type: "block", content: { mod } });
  // Herdr's floating blocks have no `type`.
  const float = (id, mod) => ({ id, content: { mod }, edge: "left", align: "center" });
  const base = toMainGit(main()).layout, old = structuredClone(base);
  old.toast = "notifier";
  old.children.push(block("watch", "notifier"));
  find(old, "panel-body").children.splice(1, 0, block("notes", "notes"));
  find(old, "work-body").children.unshift(block("first", "notes"));
  find(old, "sheet").floating = [float("pinned", "notes"), { id: "shell", type: "block", content: { tab: "active" } }];
  find(old, "work").children.push({ id: "gone", type: "row", children: [block("inside", "notes")] }, block("herdrs", "files"), { type: "block", content: { mod: "notes" } });
  const before = JSON.stringify([base, old]);
  const kept = keepOthers(base, old, other);
  assert.equal(JSON.stringify([base, old]), before, "neither argument is modified");
  assert.equal(kept.toast, "notifier");
  const ids = (id, key = "children") => find(kept, id)[key].map((c) => c.id);
  assert.deepEqual(kept.children.map((c) => c.id), [...base.children.map((c) => c.id), "watch"]);
  assert.deepEqual(ids("panel-body"), find(old, "panel-body").children.map((c) => c.id));
  assert.equal(ids("work-body")[0], "first");
  assert.deepEqual(ids("sheet", "floating"), ["pinned"]);
  assert.deepEqual(ids("work"), find(base, "work").children.map((c) => c.id));
  assert.deepEqual(dropped(kept, old), { nodes: [{ id: "shell" }, { id: "gone" }, { id: "inside", mod: "notes" }, { id: "herdrs", mod: "files" }], keys: [] });
  assert.deepEqual(keepOthers(kept, old, other), kept, "a node that is there isn't put in twice");
  // A kept block's own floating blocks go by the same rule, once each however often it is rebuilt.
  old.children.at(-1).floating = [float("badge", "notes"), float("herdrs-2", "files")];
  let again = old;
  for (let i = 0; i < 3; i++) {
    again = keepOthers(base, again, other);
    assert.deepEqual(find(again, "watch").floating, [float("badge", "notes")]);
  }
  delete old.children.at(-1).floating;
  // Keys are compared on main's own root, wherever among its neighbors it is.
  const ahead = structuredClone(base);
  ahead.children.unshift({ id: "mine", type: "row", children: [] }, block("watch", "notifier"));
  assert.deepEqual(dropped(keepOthers(base, ahead, other), ahead), { nodes: [{ id: "mine" }], keys: [] });
  assert.deepEqual(keepOthers(base, old, () => false), base);
  for (const none of [null, [], "x"]) assert.deepEqual(keepOthers(base, none, other), base);
}

// renameHandlers: the new name in the old one's place, order kept, a name only once (Herdr
// may have added the new mod itself), the list itself untouched.
{
  const list = ["browser", "side-viewer", "viewer"];
  assert.deepEqual(renameHandlers(list, { "side-viewer": "workbench" }), ["browser", "workbench", "viewer"]);
  assert.deepEqual(list, ["browser", "side-viewer", "viewer"], "the list is not modified");
  assert.deepEqual(renameHandlers(["side-viewer", "browser", "workbench"], { "side-viewer": "workbench" }), ["workbench", "browser"]);
  assert.deepEqual(renameHandlers(["workbench", "side-viewer"], { "side-viewer": "workbench" }), ["workbench"]);
  assert.deepEqual(renameHandlers(["browser"], { "side-viewer": "workbench" }), ["browser"]);
  assert.deepEqual(renameHandlers(["toString", "constructor"], {}), ["toString", "constructor"], "only the names given");
  // Only the new names are kept once: another name the person listed twice stays twice.
  assert.deepEqual(renameHandlers(["browser", "browser", "side-viewer"], { "side-viewer": "workbench" }), ["browser", "browser", "workbench"]);
  // Running it again changes nothing.
  const once = renameHandlers(["side-viewer", "browser"], { "side-viewer": "workbench" });
  assert.deepEqual(renameHandlers(once, { "side-viewer": "workbench" }), once);
}

// The mod installed under another name (the gallery's workbench-2): every block the build
// makes shows that name, and the report of dropped parts counts it as the layout's own.
{
  const r = toMainGit(main(), { mod: "workbench-2" });
  assert.equal(r.ok, true);
  const mods = [];
  const walk = (node) => { if (typeof node?.content?.mod === "string") mods.push(node.content.mod); if (node?.header) walk(node.header); for (const c of node?.children ?? []) walk(c); };
  walk(r.layout);
  const own = mods.filter((m) => m.startsWith("workbench"));
  assert.ok(own.length >= 7, own.join(" "));
  assert.deepEqual([...new Set(own)], ["workbench-2"]);
  assert.deepEqual(droppedReport({ nodes: [{ id: "x", mod: "workbench-2" }, { id: "y", mod: "notes" }], keys: [] }, "f.json", "workbench-2").at(-1),
    "If another mod's install added them, run that install again (notes). If Herdr's main no longer has them, there is nothing to do.");
}

// ---- the layout the repository ships

// The gallery file: no Git button and no VCS widget block on any OS, the tab bar as Herdr
// has it, no `link_handlers`, and `cloned_from` naming the version of `main` it came from.
{
  const input = { ...main(), cloned_from: { name: "terminals", version: "0.1.2" }, link_handlers: ["viewer"] };
  const before = JSON.stringify(input);
  const r = toPortable(input, "0.1.18");
  assert.equal(r.ok, true);
  assert.equal(JSON.stringify(input), before, "the input layout is not modified");
  const { cloned_from, ...rest } = r.layout;
  assert.deepEqual(cloned_from, { name: "main", version: "0.1.18" });
  assert.equal("link_handlers" in r.layout, false);
  assert.deepEqual(rest, toMainGit(main(), { button: false }).layout);
  assert.equal(find(r.layout, TABS_ROW_ID), null);
  assert.equal(find(r.layout, WIDGET_ID), null);
  assert.equal(find(r.layout, PR_ID), null);
  assert.equal(find(r.layout, BUTTON_ID), null);
  // From a layout that has the Git button, the same file.
  assert.deepEqual(toPortable(toMainGit(main()).layout, "0.1.18").layout, toPortable(main(), "0.1.18").layout);
  // A `main` it can't transform fails as `toMainGit` does; so does a version that isn't one.
  const broken = main();
  find(broken, "panel-body").children = [];
  assert.match(toPortable(broken, "0.1.18").error, /\bchanges\b/);
  for (const version of [undefined, "", "herdr-app 0.1.18", "0.1"]) assert.equal(toPortable(main(), version).ok, false, String(version));
}

// What `herdr-app --version` prints.
assert.equal(herdrVersion("herdr-app 0.1.18\n"), "0.1.18");
assert.equal(herdrVersion("herdr-app 0.2.0-beta.1"), "0.2.0-beta.1");
assert.equal(herdrVersion(""), null);
assert.equal(herdrVersion("gpui-shell 0.7.1"), null);

// ---- writing files the person already has

// A disk that fills up halfway: the write puts part of the text down, then fails.
const tmp = realpathSync(tempDir("workbench-layout-"));
const halfFs = { ...fs, writeFileSync(path, data) { fs.writeFileSync(path, String(data).slice(0, 10)); throw Object.assign(new Error("no space left"), { code: "ENOSPC" }); } };
const leftovers = (dir, name) => fs.readdirSync(dir).filter((entry) => entry !== name);

// The layout file is replaced whole or not at all: a failed write leaves the old file.
{
  const dir = `${tmp}/layout`, file = `${dir}/workbench.json`;
  fs.mkdirSync(dir);
  fs.writeFileSync(file, "the old layout\n");
  assert.throws(() => replaceFile(halfFs, file, "the new layout, much longer\n", 4242), /no space left/);
  assert.equal(fs.readFileSync(file, "utf8"), "the old layout\n");
  assert.deepEqual(leftovers(dir, "workbench.json"), [], "no half-written file left behind");
  replaceFile(fs, file, "the new layout\n", 4242);
  assert.equal(fs.readFileSync(file, "utf8"), "the new layout\n");
  assert.deepEqual(leftovers(dir, "workbench.json"), []);
}

// A layout file that is a link stays a link: the file it links to is written, and keeps the
// permissions it had.
{
  const dir = `${tmp}/linked`, real = `${tmp}/dotfiles/workbench.json`, to = `${dir}/workbench.json`;
  fs.mkdirSync(dir);
  fs.mkdirSync(`${tmp}/dotfiles`);
  fs.writeFileSync(real, JSON.stringify({ ...toMainGit(main()).layout, link_handlers: ["side-viewer"] }));
  fs.chmodSync(real, 0o600);
  fs.symlinkSync(real, to);
  writeLayout(fs, toMainGit(main()).layout, to, { renamed: { "side-viewer": "workbench" } });
  assert.equal(fs.lstatSync(to).isSymbolicLink(), true, "the link stays");
  assert.deepEqual(JSON.parse(fs.readFileSync(real, "utf8")).link_handlers, ["workbench"]);
  assert.equal(fs.statSync(real).mode & 0o777, 0o600, "its permissions stay");
  assert.deepEqual(leftovers(dir, "workbench.json"), []);
  assert.deepEqual(leftovers(`${tmp}/dotfiles`, "workbench.json"), []);
}

// The file beside is made in the real file's folder under its name, whatever the path's
// separator: a Windows drive path and a UNC path, as realpath gives them there.
for (const target of ["C:\\Users\\reader\\herdr\\keys.json", "\\\\server\\share\\herdr\\keys.json"]) {
  const folder = target.slice(0, target.lastIndexOf("\\")), ops = [];
  const windows = {
    realpathSync: () => target,
    statSync: () => ({ mode: 0o100600 }),
    writeFileSync: (p, _data, options) => ops.push(`write ${p} ${options.flag}`),
    chmodSync: (p, mode) => ops.push(`chmod ${p} ${mode.toString(8)}`),
    renameSync: (a, b) => ops.push(`rename ${a} ${b}`),
    unlinkSync: (p) => ops.push(`unlink ${p}`),
  };
  replaceFile(windows, target, "{}\n", 54, { path: win32 });
  const temp = `${folder}\\.keys.json.54.tmp`;
  assert.deepEqual(ops, [`write ${temp} wx`, `chmod ${temp} 600`, `rename ${temp} ${target}`], target);
}

// `node layout.mjs <main.json> <out.json>` over an existing workbench.json, as the install
// rebuilds it: the new build, with that file's `cloned_from` and `link_handlers`.
{
  const dir = `${tmp}/rebuild`, from = `${dir}/main.json`, to = `${dir}/workbench.json`;
  fs.mkdirSync(dir);
  fs.writeFileSync(from, JSON.stringify(main()));
  const old = { ...toMainGit(main()).layout, cloned_from: { name: "main", version: "0.1.15" }, link_handlers: ["viewer"] };
  fs.writeFileSync(to, JSON.stringify(old));
  execFileSync(process.execPath, [fileURLToPath(new URL("./layout.mjs", import.meta.url)), from, to]);
  const written = JSON.parse(fs.readFileSync(to, "utf8"));
  assert.deepEqual(written.link_handlers, ["viewer"]);
  assert.deepEqual(written.cloned_from, old.cloned_from);
  assert.notEqual(find(written, LOG_ID), null, "the file is the rebuilt layout");
}

// A workbench.json that isn't JSON stops the rebuild before anything is written: its
// `link_handlers` can't be read, and a file written over it would lose them for good. With
// no file yet, the build is written as it is.
{
  const dir = `${tmp}/broken`, to = `${dir}/workbench.json`, broken = '{ "link_handlers": ["viewer"],\n';
  fs.mkdirSync(dir);
  fs.writeFileSync(to, broken);
  assert.throws(() => writeLayout(fs, toMainGit(main()).layout, to), /isn't JSON/);
  assert.equal(fs.readFileSync(to, "utf8"), broken);
  assert.deepEqual(leftovers(dir, "workbench.json"), [], "no temporary file left behind");
  const fresh = `${dir}/fresh.json`;
  writeLayout(fs, toMainGit(main()).layout, fresh);
  assert.notEqual(find(JSON.parse(fs.readFileSync(fresh, "utf8")), LOG_ID), null);
}

// What a rebuild drops from the workbench.json it replaces is named, so the person can
// put it back: the parts another mod's install added (a block, a top-level key) are not
// built from `main` and are not carried over. What `toMainGit` takes out itself (`preview`)
// and what `carryOver` keeps are not named, nor are sizes and other fields of nodes that stay.
{
  const dir = `${tmp}/dropped`, from = `${dir}/main.json`, to = `${dir}/workbench.json`;
  fs.mkdirSync(dir);
  fs.writeFileSync(from, JSON.stringify(main()));
  const added = () => {
    const old = { ...toMainGit(main()).layout, cloned_from: { name: "main", version: "0.1.15" }, link_handlers: ["viewer"], toast: "notifier" };
    old.children.push({ id: "notifier-watch", type: "block", size: { px: 0 }, content: { mod: "notifier", props: { role: "watch" } } });
    // Deeper in the tree, and among a node's floating blocks, which Herdr reads as nodes too.
    find(old, "panel-body").children.push({ id: "notes", type: "block", content: { mod: "notes" } });
    find(old, "sheet").floating = [{ id: "pinned", type: "block", content: { tab: "active" } }];
    find(old, "tabs").hidden = true;
    return old;
  };
  fs.writeFileSync(to, JSON.stringify(added()));
  assert.deepEqual(writeLayout(fs, toMainGit(main()).layout, to), {
    nodes: [{ id: "notes", mod: "notes" }, { id: "pinned" }, { id: "notifier-watch", mod: "notifier" }],
    keys: ["toast"],
  });

  // The same through `node layout.mjs <main.json> <out.json>`, on stderr, exit 0.
  fs.writeFileSync(to, JSON.stringify(added()));
  const script = fileURLToPath(new URL("./layout.mjs", import.meta.url));
  const cli = spawnSync(process.execPath, [script, from, to], { encoding: "utf8" });
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(cli.stdout, "");
  assert.equal(cli.stderr, [
    `${to} was rebuilt from main without these parts of the old file:`,
    "  node notes (mod notes)",
    "  node pinned",
    "  node notifier-watch (mod notifier)",
    "  key toast",
    "If another mod's install added them, run that install again (notes, notifier). If Herdr's main no longer has them, there is nothing to do.",
  ].join("\n") + "\n");
  assert.equal(JSON.parse(fs.readFileSync(to, "utf8")).toast, undefined, "nothing is carried over for them");

  // A first install, over Herdr's clone of `main` with its picture: nothing to name.
  fs.writeFileSync(to, JSON.stringify({ ...main(), preview: "main.png", cloned_from: { name: "main", version: "0.1.21" } }));
  assert.deepEqual(writeLayout(fs, toMainGit({ ...main(), preview: "main.png" }).layout, to), { nodes: [], keys: [] });
  fs.writeFileSync(to, JSON.stringify({ ...main(), preview: "main.png" }));
  const first = spawnSync(process.execPath, [script, from, to], { encoding: "utf8" });
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.stderr, "");

  // An old file that differs only in what is carried over, or in a field of a node that stays.
  const same = { ...toMainGit(main()).layout, cloned_from: { name: "main", version: "0.1.15" }, link_handlers: ["viewer"] };
  find(same, LOG_ID).size = { px: 500 };
  fs.writeFileSync(to, JSON.stringify(same));
  assert.deepEqual(writeLayout(fs, toMainGit(main()).layout, to), { nodes: [], keys: [] });

  // Without the Git button (off macOS), its row and blocks are the build's own to leave out.
  fs.writeFileSync(to, JSON.stringify(toMainGit(main()).layout));
  assert.deepEqual(writeLayout(fs, toMainGit(main(), { button: false }).layout, to), { nodes: [], keys: [] });

  // What it drops is worked out first: a file it can't walk throws with nothing written.
  const odd = toMainGit(main()).layout;
  odd.children.unshift({ id: "odd", type: "row", children: {} });
  fs.writeFileSync(to, JSON.stringify(odd));
  assert.deepEqual(writeLayout(fs, toMainGit(main()).layout, to), { nodes: [{ id: "odd" }], keys: [] });

  // No old file: nothing to name.
  assert.deepEqual(writeLayout(fs, toMainGit(main()).layout, `${dir}/new.json`), { nodes: [], keys: [] });
}

// `node layout.mjs --portable <main.json> <out.json> <version>` writes the shipped layout
// whole: nothing of the file it replaces comes along, `link_handlers` included.
{
  const dir = `${tmp}/portable`, from = `${dir}/main.json`, to = `${dir}/workbench.json`;
  fs.mkdirSync(dir);
  fs.writeFileSync(from, JSON.stringify(main()));
  fs.writeFileSync(to, JSON.stringify({ ...toMainGit(main()).layout, link_handlers: ["viewer"] }));
  execFileSync(process.execPath, [fileURLToPath(new URL("./layout.mjs", import.meta.url)), "--portable", from, to, "0.1.99"]);
  const text = fs.readFileSync(to, "utf8");
  assert.equal(text, JSON.stringify(toPortable(main(), "0.1.99").layout, null, 2) + "\n");
  assert.deepEqual(fs.readdirSync(dir).sort(), ["main.json", "workbench.json"], "no temporary file left behind");
}

// readMain names the file in what it says goes wrong.
{
  const dir = `${tmp}/read`;
  fs.mkdirSync(dir);
  fs.writeFileSync(`${dir}/main.json`, JSON.stringify(main()));
  fs.writeFileSync(`${dir}/bad.json`, "{ not json");
  fs.writeFileSync(`${dir}/empty.json`, "{}");
  assert.equal(readMain(fs, `${dir}/main.json`).ok, true);
  assert.match(readMain(fs, `${dir}/bad.json`).error, /^Cannot read .*bad\.json: /);
  assert.equal(readMain(fs, `${dir}/empty.json`).error, `${dir}/empty.json is not shaped like the Herdr main layout this was built for: the layout has no node tree.`);
}

// What writeBeside names its files is what besideOf reads back, the name of the file each was
// written beside (install.mjs takes a folder holding only those, beside the mod's own files,
// for what a stopped first copy left), on the first try and the next ones.
{
  const dir = realpathSync(tempDir("workbench-beside-"));
  try {
    const first = writeBeside(fs, dir, "entry-screen.js", 4242, "a");
    const second = writeBeside(fs, dir, "entry-screen.js", 4242, "b");
    for (const temp of [first, second]) assert.equal(besideOf(temp.slice(dir.length + 1)), "entry-screen.js", temp);
    assert.equal(besideOf(writeBeside(fs, dir, "a.1.js", 7, "c").slice(dir.length + 1)), "a.1.js");
    assert.notEqual(first, second);
    for (const name of ["entry-screen.js", ".notes", ".DS_Store", ".x.tmp", "x.4242.tmp"]) assert.equal(besideOf(name), null, name);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ---- the repository's layouts/workbench.json

// Always: the file is the shipped layout's shape, written by `--portable` (so a rebuild
// from the same `main` gives the same bytes).
const shippedPath = fileURLToPath(new URL("./layouts/workbench.json", import.meta.url));
const shippedText = fs.readFileSync(shippedPath, "utf8");
const shipped = JSON.parse(shippedText);
{
  assert.deepEqual(find(shipped, "changes")?.content, { mod: MOD, props: { view: "commit", bare: true } });
  assert.deepEqual(find(shipped, "files")?.content, { mod: MOD, props: { view: "files", bare: true } });
  assert.deepEqual(find(shipped, LOG_CHILD_ID)?.content, { mod: MOD, props: { view: "log", bare: true } });
  assert.deepEqual(find(shipped, CONSOLE_CHILD_ID)?.content, { mod: MOD, props: { view: "console", panel: true, bare: true } });
  assert.equal(find(shipped, LOG_ID)?.type, "stack");
  assert.equal(find(shipped, TABS_ROW_ID), null, "no row beside the tab bar");
  assert.equal(find(shipped, WIDGET_ID), null);
  assert.equal(find(shipped, PR_ID), null);
  assert.equal(find(shipped, BUTTON_ID), null);
  assert.equal(parentOf(shipped, "tabs")?.id, "work", "the tab bar as Herdr has it");
  assert.equal(shipped.id, STATUS_ROOT_ID);
  assert.deepEqual(shipped.children.at(-1), BAR, "the Status bar ships too");
  assert.equal("link_handlers" in shipped, false, "no link_handlers: Herdr fills them in for each person");
  assert.equal(shipped.cloned_from?.name, "main");
  const again = toMainGit(shipped, { button: false });
  assert.equal(again.ok, true);
  assert.deepEqual(again.layout, shipped, "toMainGit(file, { button: false }) gives the file back");
  assert.deepEqual(toPortable(shipped, shipped.cloned_from.version).layout, shipped);
  assert.equal(shippedText, JSON.stringify(shipped, null, 2) + "\n", "written by layout.mjs --portable, not by hand");
}

// Where Herdr is installed: its `main` still gives the same file. Herdr rewrites `main` to
// the running version's on every start, so a difference means an update changed it.
{
  const herdrMain = `${process.env.HERDR_APP_HOME || `${homedir()}/.config/herdr-app`}/layouts/main.json`;
  const rebuild = `node layout.mjs --portable ${herdrMain} layouts/workbench.json`;
  if (!fs.existsSync(herdrMain)) console.log(`skip: no ${herdrMain}, so layouts/workbench.json was not compared with Herdr's main`);
  else {
    const r = toPortable(JSON.parse(fs.readFileSync(herdrMain, "utf8")), shipped.cloned_from.version);
    assert.ok(r.ok, `Herdr's main changed and no longer transforms (${r.error}): fix layout.mjs, then rebuild with ${rebuild}`);
    assert.deepEqual(r.layout, shipped, `Herdr's main changed: rebuild layouts/workbench.json with ${rebuild}`);
  }
}

console.log("ok");
