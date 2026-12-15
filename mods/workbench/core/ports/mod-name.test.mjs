// bun mods/workbench/core/ports/mod-name.test.mjs
// The mod's installed name (mod-name.js): read from the stack QuickJS gives, "workbench" when
// that fails; under "workbench" every name the mod gives Herdr is the shipped one; a copy of
// the mod in a folder of another name names itself, its children and its tabs by it; what
// repositories and every installed copy share keeps the name "git-tools".
import { tempDir } from "../../../../tools/temp-dir.mjs";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { modName, MOD, SHIPPED, KEPT, TITLE, ASSETS, APP_FOLDER, appFolder, sharedKey, commonKey } from "./mod-name.js";

const modRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

// Frames as QuickJS writes them (herdr-app check, Herdr 0.1.18): this file made at its line 48
// in a mod folder, the path as the app gives it, `?v=<n>` after the file. The home folders
// are made up; the rest of each line is QuickJS's.
const quickjs = (path) => `    at <anonymous> (${path}?v=1:48:24)\n`;
const HOME = "/home/me/.config/herdr-app";
{
  assert.equal(modName(quickjs(`${HOME}/mods/workbench/core/ports/mod-name.js`)), "workbench");
  assert.equal(modName(quickjs(`${HOME}/mods/workbench-2/core/ports/mod-name.js`)), "workbench-2");
  // Spaces, brackets and Korean in the folders above the mod, and in the name itself.
  assert.equal(modName(quickjs("/home/홍 길동 (폴더)/.config/herdr-app/mods/workbench-2/core/ports/mod-name.js")), "workbench-2");
  assert.equal(modName(quickjs(`${HOME}/mods/작업대 (2)/core/ports/mod-name.js`)), "작업대 (2)");
  // A Windows path (made up: the same frame with its separators).
  assert.equal(modName(quickjs("C:\\Data\\홍 길동\\herdr-app\\mods\\workbench-2\\core\\ports\\mod-name.js")), "workbench-2");
  // A frame without the function's name and brackets, as node and bun write one.
  assert.equal(modName(`Error\n    at ${HOME}/mods/workbench-3/core/ports/mod-name.js:40:24`), "workbench-3");
  // A path given from the mods folder.
  assert.equal(modName("    at <anonymous> (workbench-2/core/ports/mod-name.js?v=1:48:24)"), "workbench-2");
  // The first frame with this file's path counts: it is the one the module was made in.
  assert.equal(modName(quickjs(`${HOME}/mods/a/core/ports/mod-name.js`) + quickjs(`${HOME}/mods/b/core/ports/mod-name.js`)), "a");
  // No frame of this file, or nothing to read: the shipped name.
  assert.equal(modName(quickjs(`${HOME}/mods/workbench-2/main.js`)), "workbench");
  assert.equal(modName(quickjs(`${HOME}/mods/workbench-2/core/ports/mod-name.mjs`)), "workbench");
  assert.equal(modName(quickjs("/core/ports/mod-name.js")), "workbench");
  assert.equal(modName(quickjs("/home/me/mods/../core/ports/mod-name.js")), "workbench");
  for (const empty of ["", undefined, null, 42]) assert.equal(modName(empty), "workbench");
}

// Installed as "workbench", every name is the shipped one, byte for byte: the person's shared
// state, console records and settings stay where they are between versions.
{
  assert.equal(SHIPPED, "workbench");
  assert.equal(MOD, "workbench");
  assert.equal(ASSETS, "mods/workbench/");
  assert.equal(APP_FOLDER, "workbench");
  assert.deepEqual(["lang", "bus", "copy", "menu-rows", "menus", "popup", "conversations", "openings"].map(sharedKey),
    ["workbench.lang", "workbench.bus", "workbench.copy", "workbench.menu-rows", "workbench.menus", "workbench.popup", "workbench.conversations", "workbench.openings"]);
}

// What repositories and every installed copy share keeps the name git-tools gave it, whatever
// the mod ships as: renaming the mod leaves the write lock, the tab record and the repository
// news where installed copies of git-tools look for them.
{
  assert.equal(KEPT, "git-tools");
  assert.deepEqual(["lock", "tabs", "bus"].map(commonKey), ["git-tools.lock", "git-tools.tabs", "git-tools.bus"]);
}

// Under another name the folder in the app home is one of the mod's own, never a folder of
// the app home itself: a mod installed as "layouts" would write its settings over a layout.
{
  assert.equal(appFolder("workbench"), "workbench");
  assert.equal(appFolder("workbench-2"), "workbench/installed-as/workbench-2");
  for (const name of ["layouts", "mods", "data", "themes", "작업대 (2)", "git-tools"]) assert.equal(appFolder(name), `workbench/installed-as/${name}`);
}

// A stand-in for the app's modules (herdr, gpui-kit, gpui-base), enough to load the screens'
// shared parts (ui.js): each name the mod imports from them is a function that takes anything
// and gives back the same, but the shared state, the panes, the focus, the spaces and the app
// home's files, which the test sets and reads (globalThis.fakeApp). One module for every
// installed copy, as Herdr's shared state is one for the app.
function fakeApp(root) {
  globalThis.fakeApp = { shared: new Map(), panes: [], focused: null, spaces: [], home: "/" };
  const names = { herdr: new Set(), "gpui-kit": new Set(), "gpui-base": new Set() };
  for (const f of readdirSync(modRoot, { recursive: true }).filter((f) => f.endsWith(".js"))) {
    for (const [, list, from] of readFileSync(join(modRoot, f), "utf8").matchAll(/import \{([^}]*)\} from "(herdr|gpui-kit|gpui-base)"/g)) {
      for (const one of list.split(",")) if (one.trim()) names[from].add(one.trim().split(/\s+as\s+/)[0]);
    }
  }
  const OWN = {
    shared: "(key) => app.shared.get(key)",
    setShared: "(key, value) => { app.shared.set(key, JSON.parse(JSON.stringify(value))); }",
    panes: "() => app.panes", focused: "() => app.focused", spaces: "() => app.spaces",
    machines: "() => []", appHome: "() => app.home", props: "() => ({})", settings: "() => ({})",
    readTextFile: "async (path) => (existsSync(path) ? readFileSync(path, \"utf8\") : null)",
    writeTextFile: "async (path, text) => { writeFileSync(path, text); }",
  };
  const head = [
    `import { existsSync, readFileSync, writeFileSync } from "node:fs";`,
    `const app = globalThis.fakeApp;`,
    `const any = new Proxy(function () {}, { get: (_, key) => (key === "then" ? undefined : key === "prototype" ? {} : any), apply: () => any, construct: () => any });`,
  ];
  for (const [name, list] of Object.entries(names)) {
    const dir = join(root, "node_modules", name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name, type: "module", main: "index.js" }));
    writeFileSync(join(dir, "index.js"), [...head, ...[...list].map((n) => `export const ${n} = ${OWN[n] ?? "any"};`)].join("\n"));
  }
}

// A copy of the mod in a folder of another name, as Herdr's gallery adds it when workbench is
// taken, under folders with spaces, brackets and Korean: the screens' pure modules name it,
// and know its children and panes, by that name, and another installed copy's are not theirs.
{
  const home = tempDir("mod-name-");
  try {
    const root = join(home, "홍 길동 (폴더)");
    const install = (name) => cpSync(modRoot, join(root, "mods", name), { recursive: true, filter: (src) => !relative(modRoot, src).startsWith("icons") && !src.endsWith(".test.mjs") });
    // Made before any import from these folders: bun keeps what it found there.
    fakeApp(root);
    for (const name of ["workbench-2", "workbench", "layouts"]) install(name);
    const loadFrom = (name) => (path) => import(pathToFileURL(join(root, "mods", name, path)).href);
    const load = loadFrom("workbench-2");
    const named = await load("core/ports/mod-name.js");
    assert.equal(named.MOD, "workbench-2");
    assert.equal(named.ASSETS, "mods/workbench-2/");
    assert.equal(named.APP_FOLDER, "workbench/installed-as/workbench-2");
    assert.equal(named.sharedKey("menus"), "workbench-2.menus");
    assert.equal(named.commonKey("tabs"), "git-tools.tabs");

    const { gitPanel, panelTabs, showSteps } = await load("adapters/in/logic/git-panel.js");
    const block = (id, view, mod, extra = {}) => ({ id, type: "block", content: { mod, props: { view, ...extra } } });
    const tree = (mod) => ({ id: "root", type: "row", children: [{
      id: "git-log", type: "stack", active: "git-log-panel",
      header: { content: { mod, props: { view: "panel-tabs" } }, height: 28 },
      children: [block("git-log-panel", "log", mod), block("git-console", "console", mod, { panel: true })],
    }] });
    assert.deepEqual(gitPanel(tree("workbench-2")), { id: "git-log", stack: true, hidden: false, log: "git-log-panel", console: "git-console", active: "git-log-panel" });
    assert.deepEqual(panelTabs(tree("workbench-2")).tabs.map((t) => t.view), ["log", "console"]);
    assert.deepEqual(showSteps(tree("workbench-2"), "console").map((s) => s.name), ["layout.select", "layout.show"]);
    assert.equal(gitPanel(tree("workbench")).console, null, "the other installed copy's children");

    const { newPanes, whereFocused } = await load("adapters/in/logic/focus-repo.js");
    const panes = [{ pane: "p1", mod: "workbench-2", tab: "t1" }, { pane: "p2", mod: "workbench", tab: "t2" }];
    assert.deepEqual(newPanes([], panes), ["p1"]);
    const tabs = { p1: { root: "/r/one", on: null, mod: "workbench-2" }, p2: { root: "/r/two", on: null } };
    assert.equal(whereFocused({ focused: { pane: "p1" }, panes, tabs }).folder, "/r/one");
    // A tab another installed copy opened stands for its repository here too: the entry names
    // its mod, or names none for "workbench". Another mod's pane with an entry doesn't.
    const space = { id: "s", folder: "/r/space" };
    // The entry's mod decides, not the shape of the name: a copy named "my-git" counts, and
    // a "workbench-3" pane with an entry of "workbench-5" doesn't.
    const more = [...panes, { pane: "p3", mod: "workbench-3", tab: "t3" }, { pane: "p4", mod: "files", tab: "t4" },
      { pane: "p5", mod: "my-git", tab: "t5" }, { pane: "p6", mod: "workbench-3", tab: "t6" }];
    const all = { ...tabs, p3: { root: "/r/three", on: null, mod: "workbench-3" }, p4: { root: "/r/four", on: null, mod: "workbench-3" },
      p5: { root: "/r/five", on: null, mod: "my-git" }, p6: { root: "/r/six", on: null, mod: "workbench-5" } };
    for (const [pane, folder] of [["p2", "/r/two"], ["p3", "/r/three"], ["p4", "/r/space"], ["p5", "/r/five"], ["p6", "/r/space"]]) {
      assert.equal(whereFocused({ space, focused: { pane }, panes: more, tabs: all }).folder, folder, pane);
    }
    // This copy's entries carry its name, and keep the others'.
    const { registerTab, rememberTab } = await load("adapters/in/logic/focus-repo.js");
    assert.deepEqual(registerTab({}, { props: { view: "diff", root: "/r/one", pane: "p1", claim: "c1" }, panes: more }).record,
      { p1: { root: "/r/one", on: null, claim: "c1", mod: "workbench-2" } });
    assert.deepEqual(rememberTab(all, [], {}, more), all);

    const { popupOverlay, besideSplit } = await load("adapters/in/logic/diff-popup.js");
    assert.equal(popupOverlay("diff", { path: "a" }).mod, "workbench-2");
    assert.equal(besideSplit({ anchor: "p9" }, [{ pane: "p9" }]).mod, "workbench-2");

    // The side viewer's names: its popup, split and tab, its command, its shared keys and its
    // files in the app home and on another machine.
    const viewerPopup = await load("core/app/viewer-popup.js");
    assert.equal(viewerPopup.popupOverlay({ file: "/a.md", space: "s", conversation: "p1" }).mod, "workbench-2");
    assert.equal(viewerPopup.POPUP_KEY, "workbench-2.popup");
    const picked = (await load("core/app/path-picker.js")).pickedSplit({ file: "/a.md", space: "s", conversation: "p1", id: "1-beside-2" });
    assert.equal(picked.mod, "workbench-2");
    const sent = await load("core/app/sent-conversation.js");
    assert.deepEqual([sent.CONVERSATIONS_KEY, sent.OPENINGS_KEY], ["workbench-2.conversations", "workbench-2.openings"]);
    assert.equal((await load("core/app/image-copies.js")).FOLDER, "data/workbench-2/images");
    assert.equal((await load("core/app/svg-preview.js")).PREVIEW_FOLDER, "data/workbench-2/previews");
    const { handoffOf, viewerPaneOf } = await load("core/app/terminal-insert.js");
    assert.equal(handoffOf({ terminal: "t7", app: "/app", home: "/home/me" }).folder, "/app/data/workbench-2/shell");
    assert.equal(handoffOf({ terminal: "mini/t7", app: "/app", home: "/home/me" }).folder, "/home/me/.cache/workbench-2/shell");
    const viewers = [{ pane: "v1", mod: "workbench", tab: "t1" }, { pane: "v2", mod: "workbench-2", tab: "t1" }];
    const records = { git: {} };
    assert.equal(viewerPaneOf({ props: {}, focused: { tab: "t1" }, panes: viewers, records }), "v2", "its own viewer, not the other installed copy's");
    const { THEME_ROOT } = await load("adapters/in/logic/icon-theme.js");
    assert.equal(THEME_ROOT, "mods/workbench-2/icons/theme");
    const { iconShape, UI_ICONS } = await load("adapters/in/logic/ui-icons.js");
    for (const [name] of Object.entries(UI_ICONS)) assert.ok(iconShape(name).startsWith("mods/workbench-2/icons/"), name);

    // Installed as "workbench" and as "workbench-2" side by side, through the screens'
    // shared parts (ui.js) on one app's shared state.
    const app = globalThis.fakeApp;
    const one = await loadFrom("workbench")("adapters/in/shared/ui.js");
    const two = await load("adapters/in/shared/ui.js");
    assert.deepEqual([one.MOD, two.MOD], ["workbench", "workbench-2"]);

    // One write at a time to a repository, whichever installed copy starts it.
    const A = { on: null, root: "/repo/a" }, B = { on: null, root: "/repo/b" };
    assert.deepEqual(one.lockSide("one").take(A, "Committing…"), { ok: true });
    assert.deepEqual(two.lockSide("two").take(A, "Fetching…"), { ok: false, label: "Committing…" });
    assert.deepEqual(two.lockSide("two").take(B, "Fetching…"), { ok: true });
    assert.deepEqual(one.lockSide("one").take(B, "Committing…"), { ok: false, label: "Fetching…" });

    // A repository change reaches the screens of both; the rest stays with the installed copy
    // that posted it. A timer that runs right after stands for the copy's own; a side stopped
    // once its events are in still hands them out, then null.
    const cx = { timer: { after: (_, fire) => { queueMicrotask(fire); } } };
    const [first, second] = [one.subscribe(), two.subscribe()];
    two.broadcast({ type: "console" });
    one.broadcast({ type: "changed", root: "/repo/a" });
    two.broadcast({ type: "changed", root: "/repo/b" });
    one.broadcast({ type: "options" });
    const heard = async (side) => {
      side.pump(cx);
      await new Promise((resolve) => setTimeout(resolve, 0));
      side.stop();
      const got = [];
      for (let e; (e = await side.next());) got.push(JSON.stringify(e));
      return got.sort();
    };
    const changes = ['{"type":"changed","root":"/repo/a"}', '{"type":"changed","root":"/repo/b"}'];
    assert.deepEqual(await heard(first), [...changes, '{"type":"options"}']);
    assert.deepEqual(await heard(second), [...changes, '{"type":"console"}']);
    // Repository news goes on the bus every installed copy shares, under the kept name, where
    // installed copies of git-tools hear it too; the rest on each installed copy's own.
    assert.deepEqual(app.shared.get("git-tools.bus").events.map((e) => e.type), ["changed", "changed"]);
    assert.deepEqual(app.shared.get("workbench.bus").events.map((e) => e.type), ["options"]);
    assert.deepEqual(app.shared.get("workbench-2.bus").events.map((e) => e.type), ["console"]);

    // The panels follow a tab's repository whichever installed copy opened it: a Diff tab on
    // B, opened before a layout switch, still stands for B in a space whose folder is A.
    app.spaces = [{ id: "s1", active: true, folder: "/repo/a", machine: null, tabs: [] }];
    app.panes = [{ pane: "pB", mod: "workbench", tab: "t1" }, { pane: "pC", mod: "workbench-2", tab: "t2" }, { pane: "pT", tab: "t3" }];
    assert.equal(one.claimTab({ view: "diff", root: "/repo/b", pane: "pB" }), "pB");
    assert.equal(two.claimTab({ view: "diff", root: "/repo/c", pane: "pC" }), "pC");
    assert.deepEqual(app.shared.get("git-tools.tabs"), { pB: { root: "/repo/b", on: null, mod: "workbench" }, pC: { root: "/repo/c", on: null, mod: "workbench-2" } });
    for (const [focus, folder] of [["pB", "/repo/b"], ["pC", "/repo/c"], ["pT", "/repo/a"]]) {
      app.focused = { pane: focus };
      assert.deepEqual([one.location().folder, two.location().folder], [folder, folder], focus);
    }

    // Each keeps its settings in its own folder, the app home's own folders untouched.
    app.home = join(home, "app home");
    mkdirSync(join(app.home, "layouts"), { recursive: true });
    writeFileSync(join(app.home, "layouts", "settings.json"), "{}\n");
    for (const name of ["workbench", "workbench-2", "layouts"]) {
      const files = await loadFrom(name)("adapters/out/app-files.js");
      assert.deepEqual(await files.saveAppSetting("by", name), { ok: true });
    }
    const saved = (path) => JSON.parse(readFileSync(join(app.home, path, "settings.json"), "utf8")).by;
    assert.equal(saved("workbench"), "workbench");
    assert.equal(saved("workbench/installed-as/workbench-2"), "workbench-2");
    assert.equal(saved("workbench/installed-as/layouts"), "layouts");
    assert.equal(readFileSync(join(app.home, "layouts", "settings.json"), "utf8"), "{}\n");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

// No module names the mod with a string of its own. A string with "git-tools" in it is one of
// these, none of which names the mod to Herdr or holds what the mod keeps per name: they belong
// to repositories (refs, git config, scratch files, the author of the mod's own commits). Words
// on screen name it TITLE. The shipped name and the side viewer's old name appear in no string
// outside mod-name.js, but the side viewer's element ids ("side-viewer", "side-viewer-…") and the
// path of its module side-viewer.js.
{
  // Kept in repositories, so a person's refs, settings and scratch files stay where installed
  // copies of git-tools left them: each is in the source as it is here, and a new name fails.
  const KEPT_STRINGS = [
    "refs/git-tools/deleted-branches", "refs/git-tools/rollback",
    "gittools.smart-stash", "gittools.favorite", "gittools.unfavorite", "gittools.scripted",
    "user.name=git-tools", "user.email=git-tools@localhost", "git-tools: deleted-branches",
    "${dir}/git-tools-changes-index", "${dir}/git-tools-rollback-index-${copy}", "git-tools-patch-index",
    "${path}.git-tools-${Math.random().toString(36).slice(2, 10)}.tmp",
    'd="${1:-${TMPDIR:-/tmp}}"; mkdir -p "$d" && mktemp "${d%/}/git-tools-result.XXXXXXXX"',
  ];
  const ALLOWED = new Set(KEPT_STRINGS);
  // The editor's key actions (editor-keys.js) are one name in every installed copy: the keymap is
  // the app's, so copies under other names bind the same keys under the same context to them.
  const KEY_ACTIONS = new Set([
    "workbench_editor_find", "workbench_editor_replace", "workbench_editor_find_next", "workbench_editor_find_previous",
    "workbench_editor_close_find", "workbench_editor_save", "workbench_editor_next_change", "workbench_editor_previous_change",
    "workbench_editor_rollback_lines",
  ]);
  const KEYS_FILE = join("adapters", "in", "logic", "editor-keys.js");
  // A bare "git-tools": KEPT in mod-name.js.
  const BARE = new Set([join("core", "ports", "mod-name.js")]);
  const found = [], seen = new Set();
  const files = readdirSync(modRoot, { recursive: true }).filter((f) => f.endsWith(".js") && !f.startsWith(`icons${sep}`));
  for (const f of files) {
    const code = readFileSync(join(modRoot, f), "utf8").replace(/^\s*\/\/.*$/gm, "");
    // A template literal may run over several lines.
    const strings = code.matchAll(/(["'])((?:\\.|(?!\1)[^\\\n])*)\1|`((?:\\.|[^\\`])*)`/g);
    for (const [, , quoted, template] of strings) {
      const text = quoted ?? template;
      if (ALLOWED.has(text)) seen.add(text);
      const keyAction = f === KEYS_FILE && KEY_ACTIONS.has(text);
      if (text.includes(SHIPPED) && f !== join("core", "ports", "mod-name.js") && !keyAction) found.push(`${f}: ${text}`);
      const elementId = text === "side-viewer" || text.startsWith("side-viewer-"), module = text.endsWith("/side-viewer.js");
      if (text.includes("side-viewer") && !elementId && !module) found.push(`${f}: ${text}`);
      if (!text.includes("git-tools")) continue;
      if (text === "git-tools" ? !BARE.has(f) : !ALLOWED.has(text)) found.push(`${f}: ${text}`);
    }
  }
  assert.deepEqual(found, [], "strings naming the mod outside mod-name.js (use MOD, ASSETS, APP_FOLDER, sharedKey or commonKey)");
  assert.deepEqual(KEPT_STRINGS.filter((text) => !seen.has(text)), [], "the names repositories keep are in the source as they were");
}

// The name on screen is the one Herdr shows for the mod.
assert.equal(TITLE, JSON.parse(readFileSync(join(modRoot, "mod.json"), "utf8")).title, "TITLE is mod.json's title");

console.log("mod-name ok");
