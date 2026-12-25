// Turns Herdr's `main` layout into the `workbench` layout: the Changes button opens the Commit panel,
// the Files button the Files panel, a Git panel (the Log panel and the Git console as tabs)
// is a card of its own under `main`'s card (the `sheet`, which holds the work area and the
// side panel), and a Git button beside the Changes button shows and hides it, with the VCS
// widget and the PR button left of it, and the Status bar runs along the window's bottom edge. It needs the
// `main` of Herdr 0.1.19 or later, the first with the `sheet`. See
// docs/adr/0001-clone-main-layout.md.
//
//   node layout.mjs <main.json>              check only: exit 1 and the reason if it can't be done
//   node layout.mjs <main.json> <out.json>   write the transformed layout to out.json
//   node layout.mjs --portable <main.json> <out.json> [<herdr version>]
//                                            write the layout the repository ships
//                                            (`toPortable`), for the version given or
//                                            else the one `herdr-app --version` prints

import nodePath from "node:path";
import { SHIPPED } from "./mods/workbench/core/ports/mod-name.js";
import { COMMIT_PANEL_VIEW } from "./mods/workbench-commit/pick-main.js";

// The mod the layout's blocks show under the name it ships as, and the layout's own name. An
// install under another name passes that name to toMainGit.
export const MOD = SHIPPED;
export const LAYOUT = "workbench";
export const LOG_ID = "git-log";
// The Git panel is a stack under LOG_ID, the id an older layout's Log panel block had: the
// keys, the Git button and the height and shown state Herdr saved for that id carry over.
// Its children show the Log panel and the Git console; its header is the tab line between
// them. Herdr's own header ("tabs") names the children only by number.
export const LOG_CHILD_ID = "git-log-panel";
export const CONSOLE_CHILD_ID = "git-console";
export const TAB_LINE_HEIGHT = 28;
// The sheet and the Git panel share a column that takes the sheet's place in `work-body`,
// between Herdr's margin nodes: `work-body` is a row that can't be resized, and in a
// column of its own the Git panel's boundary can be dragged. WRAP_GAP apart, as wide as
// those margins, so the two read as separate cards.
export const WRAP_ID = "git-work";
export const WRAP_GAP = 8;
export const LOG_HEIGHT = 320;
// The first Herdr whose `main` has the `sheet`; an older `main` is refused.
export const HERDR_SINCE = "0.1.19";
// The tab bar draws the Files and Changes buttons itself and takes no others, so the Git
// button is a block of its own right of it, in a row that takes the tab bar's place. Its
// width holds the button, drawn as the tab bar's own, and the tab bar's right padding
// (mods/workbench/adapters/in/logic/ui-size.js gitButtonWidth).
export const TABS_ROW_ID = "git-tabs";
export const BUTTON_ID = "git-log-button";
export const BUTTON_WIDTH = 68;
// The VCS widget (branch, commits to pull and push, an operation in progress) sits left
// of the Git button in the same row. A block's width is fixed in the layout, so the
// widget gets one that holds a usual branch name and cuts longer ones short.
export const WIDGET_ID = "git-vcs-widget";
export const WIDGET_WIDTH = 240;
// The PR button sits between the two, in a block that sizes itself to the button as the
// widget's does; this width holds its icon, its word and a one-digit number until then.
export const PR_ID = "git-pr-button";
export const PR_WIDTH = 76;
// The Status bar is a block along the window's bottom edge, under the sidebar too: the
// layout's root becomes a column (STATUS_ROOT_ID) of `main`'s root and the bar. Its height is
// the bar's own (mods/workbench/adapters/in/panels/view-status-bar.js BAR_HEIGHT).
export const STATUS_ROOT_ID = "status-root";
export const STATUS_BAR_ID = "status-bar";
export const STATUS_BAR_HEIGHT = 26;
// The keys any node may have, and a stack's own (`active`, `header`): they stay on `main`'s root
// when it moves under the new root. Every other key of that root is one Herdr reads only on the
// root (the title bar, the options, the look, the clone's note), so it goes up, a key a later Herdr
// adds too.
const NODE_KEYS = ["id", "type", "children", "floating", "background", "border", "radius", "shadow", "focus", "corners", "padding", "gap", "divider", "active", "header", "resizable", "movable", "window_drag", "size", "min", "max", "hidden"];

// The nodes beside the bar in a layout whose root has the new root's id.
const besideBar = (layout) => (Array.isArray(layout.children) ? layout.children : []).filter((c) => c?.id !== STATUS_BAR_ID);

// putBack(layout, inner) → inner, a child of the new root, with the new root's keys on it.
const putBack = ({ id: _id, type: _type, resizable: _resizable, children: _children, ...rootKeys }, inner) => ({ ...inner, ...rootKeys });

// unwrap(layout) → the layout as `main` has it: on our own output (a column of the bar and one
// other node), `main`'s root with the new root's keys back on it; any other layout as it is, also
// one whose root only has the new root's id: its other children would be lost.
const unwrap = (layout) => {
  if (layout?.id !== STATUS_ROOT_ID || layout.type !== "column" || !Array.isArray(layout.children) || layout.children.length !== 2) return layout;
  const [inner, ...rest] = besideBar(layout);
  const bar = layout.children.find((c) => c?.id === STATUS_BAR_ID);
  return inner && rest.length === 0 && bar.type === "block" ? putBack(layout, inner) : layout;
};

// withStatusBar(root, mod) → the column of `root` and the Status bar, `root`'s root-only keys on it.
const withStatusBar = (root, mod) => {
  const top = { id: STATUS_ROOT_ID, type: "column", resizable: false }, kept = {};
  for (const [key, value] of Object.entries(root)) (NODE_KEYS.includes(key) ? kept : top)[key] = value;
  // The window's color under the bar too, as under `main`'s root.
  if (root.background !== undefined) top.background = root.background;
  const bar = { id: STATUS_BAR_ID, type: "block", size: { px: STATUS_BAR_HEIGHT }, content: { mod, props: { view: "status-bar" } } };
  top.children = [kept, bar];
  return top;
};

const find = (node, id) => {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const hit = find(child, id);
    if (hit) return hit;
  }
  return null;
};

const fail = (error) => ({ ok: false, error });

// Pure: returns { ok: true, layout } or { ok: false, error }, never touches its input.
// It fails rather than guesses when `main` isn't shaped as expected: a Herdr update that
// moves these nodes must be noticed, not papered over. Given its own output, it gives the
// same layout back.
// button: whether the Git button and the blocks left of it go beside the tab bar. Without it the tab bar is left
// (or put back) as Herdr has it. mod: the name the mod is installed under.
export function toMainGit(main, { button = true, mod = MOD } = {}) {
  const root = unwrap(main);
  if (!root || typeof root !== "object" || !Array.isArray(root.children)) return fail("the layout has no node tree");
  // Herdr's node ids are unique. On our own output unwrap has already taken these two out.
  for (const id of [STATUS_ROOT_ID, STATUS_BAR_ID]) {
    if (nodes(root).some((node) => node.id === id)) return fail(`the layout already has a node \`${id}\`, the id the Status bar's node takes`);
  }
  const layout = structuredClone(root);

  const work = find(layout, "work");
  if (!work) return fail("node `work` (the column right of the sidebar) is missing");
  if (work.type !== "column" || !Array.isArray(work.children)) return fail("node `work` is not a column");

  // On our own output, the tab bar already sits inside its row.
  const oldRow = work.children.find((c) => c.id === TABS_ROW_ID);
  const tabs = (oldRow?.children ?? work.children).find((c) => c.id === "tabs");
  if (!tabs) return fail("node `tabs` (the tab bar) is missing from `work`");
  if (tabs.type !== "block") return fail("node `tabs` is not a block");

  const body = work.children.find((c) => c.id === "work-body");
  if (!body) return fail("node `work-body` (the row under the tab bar) is missing from `work`");

  // On our own output, the sheet already sits inside the wrapper.
  const oldWrap = (body.children ?? []).find((c) => c.id === WRAP_ID);
  const sheet = ((oldWrap ?? body).children ?? []).find((c) => c.id === "sheet");
  if (!sheet) return fail(`node \`sheet\` (the card that holds the work area and the side panel) is missing from \`work-body\`; it came with Herdr ${HERDR_SINCE}, so update Herdr to ${HERDR_SINCE} or later and run this again`);
  if (sheet.type !== "row" || !Array.isArray(sheet.children)) return fail("node `sheet` is not a row");

  const stack = find(sheet, "panel-body");
  if (!stack) return fail("node `panel-body` (the side panel's stack) is missing from `sheet`");
  if (stack.type !== "stack" || !Array.isArray(stack.children)) return fail("node `panel-body` is not a stack");
  const changes = stack.children.find((c) => c.id === "changes");
  if (!changes) return fail("node `changes` (what the Changes button opens) is missing from `panel-body`");
  if (changes.type !== "block") return fail("node `changes` is not a block");
  const files = stack.children.find((c) => c.id === "files");
  if (!files) return fail("node `files` (what the Files button opens) is missing from `panel-body`");
  if (files.type !== "block") return fail("node `files` is not a block");

  // The tab bar's Changes and Files buttons open the nodes by id, so the ids stay and
  // the mod changes. A panel is bare (no frame of its own, the sheet's surface around it)
  // exactly when `main` has Herdr's own panel there bare.
  const bare = (node) => (node.content?.props?.bare === true ? { bare: true } : {});
  changes.content = { mod, props: { view: COMMIT_PANEL_VIEW, ...bare(changes) } };
  files.content = { mod, props: { view: "files", ...bare(files) } };

  // The Git panel is a card like the sheet: its background and its corners, which cut its
  // bare children. The `options` that patch the sheet (Pane gaps) leave it as it is.
  const look = {};
  for (const key of ["background", "corners"]) if (sheet[key] !== undefined) look[key] = structuredClone(sheet[key]);
  const log = {
    id: LOG_ID, type: "stack", hidden: true, size: { px: LOG_HEIGHT }, min: 120, max: 900, ...look,
    header: { content: { mod, props: { view: "panel-tabs" } }, height: TAB_LINE_HEIGHT },
    active: LOG_CHILD_ID,
    children: [
      { id: LOG_CHILD_ID, type: "block", content: { mod, props: { view: "log", bare: true } } },
      // panel: a layout block, not the space tab the console otherwise is (focus-repo.js isTabScreen).
      { id: CONSOLE_CHILD_ID, type: "block", content: { mod, props: { view: "console", panel: true, bare: true } } },
    ],
  };
  const wrap = { id: WRAP_ID, type: "column", gap: WRAP_GAP, children: [sheet, log] };
  body.children[body.children.indexOf(oldWrap ?? sheet)] = wrap;
  // The picture Settings shows is of Herdr's main, which has no Git panel.
  delete layout.preview;

  // The row is as tall as the tab bar was; inside it the tab bar takes the width left
  // over, so its own size (a height) goes to the row. No boundary to drag between them.
  const height = oldRow ? oldRow.size : tabs.size;
  const { size: _height, ...bar } = tabs;
  // The button's block is the window's top right corner, which was the tab bar's: around
  // the button it moves the window when the tab bar does.
  const drag = tabs.window_drag === undefined ? {} : { window_drag: tabs.window_drag };
  const widget = { id: WIDGET_ID, type: "block", size: { px: WIDGET_WIDTH }, ...drag, content: { mod, props: { view: "vcs-widget" } } };
  const prButton = { id: PR_ID, type: "block", size: { px: PR_WIDTH }, ...drag, content: { mod, props: { view: "pr-button" } } };
  const gitButton = { id: BUTTON_ID, type: "block", size: { px: BUTTON_WIDTH }, ...drag, content: { mod, props: { view: "log-button" } } };
  const row = { id: TABS_ROW_ID, type: "row", ...(height ? { size: height } : {}), resizable: false, children: [bar, widget, prButton, gitButton] };
  work.children[work.children.indexOf(oldRow ?? tabs)] = button ? row : { ...bar, ...(height ? { size: height } : {}) };
  return { ok: true, layout: withStatusBar(layout, mod) };
}

// toPortable(main, version) → { ok: true, layout } or { ok: false, error }: the layout the
// repository ships as layouts/workbench.json, which Herdr's gallery copies as it is to
// every OS. So it has no Git button, no VCS widget block and no PR button block (`button:
// false`): the tab bar ends with the window's own buttons on every OS but macOS, and a block
// right of it would sit outside them. The Log panel's Commit list toolbar draws the widget and
// the PR button instead. The Status
// bar, along the bottom edge, is clear of those buttons and ships. It has no
// `link_handlers`, which Herdr fills in for each person from the mods they have.
// `cloned_from` is the note Herdr's own clone writes: the Herdr version whose `main` it
// was built from. Herdr keeps that note and never updates a clone from it.
export function toPortable(main, version) {
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+\S*$/.test(version)) return fail(`"${version}" is not a Herdr version`);
  const r = toMainGit(main, { button: false });
  if (!r.ok) return r;
  const { link_handlers: _handlers, cloned_from: _note, ...layout } = r.layout;
  return { ok: true, layout: { ...layout, cloned_from: { name: "main", version } } };
}

// herdrVersion(text) → the version in what `herdr-app --version` prints ("herdr-app 0.1.18"),
// or null.
export const herdrVersion = (text) => /^herdr-app (\d+\.\d+\.\d+\S*)\s*$/.exec(String(text).trim())?.[1] ?? null;

// carryOver(layout, old, { renamed }) → `layout` with what the layout file it replaces holds
// that isn't built from `main`:
//   - `cloned_from`, the note Herdr's clone left, unless `layout` has its own.
//   - `link_handlers`, the mods that take Ctrl/Cmd-clicks on terminal links, in order.
//     Herdr adds a mod with link rules to a layout's list once and then remembers it did,
//     so a list lost here would never come back. The old list wins over one `main`
//     carries: the person may have reordered it or taken mods out. Whichever list stays
//     goes through `renameHandlers` with `renamed`.
// Then each mod in `add` the list lacks goes at its end, a list made for it if there is none.
// `old`: the parsed old file, or null. Neither argument is modified.
export function carryOver(layout, old, { renamed = {}, add = [] } = {}) {
  const out = { ...layout };
  if (old?.cloned_from && !out.cloned_from) out.cloned_from = old.cloned_from;
  const handlers = old?.link_handlers;
  if (Array.isArray(handlers) && handlers.every((id) => typeof id === "string")) out.link_handlers = handlers;
  if (Array.isArray(out.link_handlers)) out.link_handlers = renameHandlers(out.link_handlers, renamed);
  const missing = add.filter((name) => !(out.link_handlers ?? []).includes(name));
  if (missing.length) out.link_handlers = [...(out.link_handlers ?? []), ...missing];
  return out;
}

// renameHandlers(list, renamed) → the `link_handlers` list with each mod named in `renamed`
// ({ old: new }) put in its place under the new name, in the same order. A new name that would
// then come twice is kept at its first place only: Herdr may have added the new mod to the
// list itself. Other entries stay as they are, a name the person listed twice too. The list is
// not modified.
export function renameHandlers(list, renamed) {
  const out = [], added = new Set(Object.keys(renamed).map((id) => renamed[id]));
  for (const id of list) {
    const name = Object.hasOwn(renamed, id) ? renamed[id] : id;
    if (!(added.has(name) && out.includes(name))) out.push(name);
  }
  return out;
}

// The keys Herdr reads a node's child nodes from: its "children" and its "floating" blocks.
const CHILD_KEYS = ["children", "floating"];
const nodes = (node, out = []) => {
  if (!node || typeof node !== "object") return out;
  out.push(node);
  for (const key of CHILD_KEYS) if (Array.isArray(node[key])) for (const child of node[key]) nodes(child, out);
  return out;
};

// keepOthers(layout, old, isOther) → `layout` with what another mod's install, or the person,
// put in the layout file `old` it replaces:
//   - the root's `toast`, when it names such a mod.
//   - each block that shows such a mod and whose id `layout` lacks, under the node that held it
//     and after the nearest of its earlier neighbors still there. A block whose parent is gone
//     stays out, and so does a row or column with what it holds.
// isOther(mod): whether that mod is one of those. Herdr's own must not be: a block Herdr took out
// of `main` would come back. `old`: the parsed old file, or null. Neither argument is modified.
export function keepOthers(layout, old, isOther) {
  const out = structuredClone(layout);
  if (typeof old?.toast === "string" && isOther(old.toast)) out.toast = old.toast;
  const there = new Map(nodes(out).filter((node) => typeof node.id === "string").map((node) => [node.id, node]));
  // Herdr's floating blocks have no `type`: only among `children` does it tell a block from a row.
  const others = (node, key) => (key === "floating" || node?.type === "block") && typeof node?.id === "string" && typeof node.content?.mod === "string" && isOther(node.content.mod);
  for (const parent of nodes(old)) {
    const target = there.get(parent.id);
    if (!target) continue;
    for (const key of CHILD_KEYS) {
      if (!Array.isArray(parent[key]) || (key === "children" && !Array.isArray(target.children))) continue;
      parent[key].forEach((node, i) => {
        if (!others(node, key) || there.has(node.id)) return;
        // Without its own floating blocks: each comes to this same check when the walk reaches it.
        const { floating: _floating, ...own } = node;
        const block = structuredClone(own), list = (target[key] ??= []);
        const before = parent[key].slice(0, i).map((c) => list.findIndex((n) => n.id !== undefined && n.id === c?.id)).filter((at) => at >= 0).at(-1) ?? -1;
        list.splice(before + 1, 0, block);
        there.set(block.id, block);
      });
    }
  }
  return out;
}

// What `toMainGit` leaves out itself: the picture of `main`, and the Git button's row and
// blocks when it builds without them (`button: false`).
const OWN_KEYS = ["preview"];
const OWN_IDS = [TABS_ROW_ID, WIDGET_ID, PR_ID, BUTTON_ID];

// dropped(layout, old) → { nodes: [{ id, mod? }], keys }: what the layout file `old`
// held that `layout`, the file written over it, doesn't. nodes: every node, anywhere in
// the tree, whose id `layout` has nowhere, in the order of `old`, with the block's
// `content.mod` when it has one. keys: the top-level keys `layout` lacks. Neither counts
// what `toMainGit` leaves out itself, and a node that stays counts as kept whatever its
// fields.
// `old`: the parsed old file, or null.
export function dropped(layout, old) {
  if (!old || typeof old !== "object" || Array.isArray(old)) return { nodes: [], keys: [] };
  const kept = new Set(nodes(layout).map((node) => node.id));
  const gone = nodes(old)
    .filter((node) => typeof node.id === "string" && !kept.has(node.id) && !OWN_IDS.includes(node.id))
    .map(({ id, content }) => (typeof content?.mod === "string" ? { id, mod: content.mod } : { id }));
  // Keys are compared on `main`'s root with the new root's keys back on it, so a key that
  // only moved between the two isn't counted.
  // Either may hold more nodes beside the bar, which count as nodes above.
  const whole = (root) => {
    if (root.id !== STATUS_ROOT_ID) return root;
    const beside = besideBar(root), inner = beside.find((node) => nodes(node).some(({ id }) => id === "work")) ?? beside[0];
    return inner ? putBack(root, inner) : root;
  };
  const now = whole(layout);
  const keys = Object.keys(whole(old)).filter((key) => !(key in now) && !OWN_KEYS.includes(key));
  return { nodes: gone, keys };
}

// droppedReport({ nodes, keys }, file, own) → the lines that tell the person what `dropped`
// found in `file` and what to do about it, or [] when nothing was dropped. own: the name the
// layout's own mod is installed under, which needs no other install run.
export function droppedReport({ nodes: gone, keys }, file, own = MOD) {
  if (gone.length === 0 && keys.length === 0) return [];
  const mods = [...new Set(gone.map((node) => node.mod).filter((mod) => mod !== undefined && mod !== own))];
  return [
    `${file} was rebuilt from main without these parts of the old file:`,
    ...gone.map(({ id, mod }) => `  node ${id}${mod === undefined ? "" : ` (mod ${mod})`}`),
    ...keys.map((key) => `  key ${key}`),
    `If another mod's install added them, run that install again${mods.length ? ` (${mods.join(", ")})` : ""}. If Herdr's main no longer has them, there is nothing to do.`,
  ];
}

// readMain(fs, from, { button, mod }) → { ok: true, layout } or { ok: false, error }: reads
// Herdr's main layout from the file `from` and transforms it with `toMainGit`. `error` is
// a sentence for the person, naming the file. `fs`: node's fs module.
export function readMain(fs, from, { button = true, mod = MOD } = {}) {
  let main;
  try { main = JSON.parse(fs.readFileSync(from, "utf8")); }
  catch (e) { return fail(`Cannot read ${from}: ${e.message}`); }
  const r = toMainGit(main, { button, mod });
  return r.ok ? r : fail(`${from} is not shaped like the Herdr main layout this was built for: ${r.error}.`);
}

// writeLayout(fs, layout, to, { renamed, add, isOther, pid }) → `dropped`: writes `layout` to the file `to`
// whole (`replaceFile`, so a link stays a link), with what the file it replaces carries over
// (`carryOver`, which renames the link handlers in `renamed` and adds those in `add`, and
// `keepOthers` for the mods `isOther` says yes to, none by default), and returns what that file held and the written one doesn't. Throws as fs does. A file at `to`
// that can't be read or isn't JSON throws before anything is written: its `link_handlers`
// can't be carried over, and once replaced they would never come back.
export function writeLayout(fs, layout, to, { renamed = {}, add = [], isOther = () => false, pid = process.pid } = {}) {
  let text = null;
  try { text = fs.readFileSync(to, "utf8"); }
  catch (error) { if (error?.code !== "ENOENT") throw error; }
  let old = null;
  if (text !== null) {
    try { old = JSON.parse(text); }
    catch (error) { throw new Error(`it isn't JSON (${error.message}), and rebuilding it would lose its link_handlers: fix it, or remove it to start again from a copy of main`); }
  }
  const next = keepOthers(carryOver(layout, old, { renamed, add }), old, isOther);
  // Worked out first, so whatever throws here leaves the file as it was.
  const gone = dropped(next, old);
  replaceFile(fs, to, JSON.stringify(next, null, 2) + "\n", pid);
  return gone;
}

// replaceFile(fs, file, text, pid, { path }): writes `text` over the file at `file` (the
//   person's keys.json, a layout of theirs), or makes it. It is written beside the real file
//   (links resolved, so the rename can't cross disks), with that file's permissions, and renamed
//   over it: a write that fails halfway leaves the file as it was, a file that is a link stays a
//   link, and one only its owner may read stays so. A link to nothing throws: writing at its
//   place would turn it into a file. `pid` names the file beside. path: node:path or one of its
//   platform forms, which splits the real path into folder and name. Throws as fs does.
export function replaceFile(fs, file, text, pid, { path = nodePath } = {}) {
  let target = file, mode = null;
  try {
    target = fs.realpathSync(file);
    mode = fs.statSync(target).mode & 0o7777;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    let link = null;
    try { link = fs.readlinkSync(file); } catch { /* not a link: a new file */ }
    if (link !== null) throw new Error(`${file} is a link to ${link}, which isn't there`);
  }
  // A new file gets the permissions any new file gets; one that is there keeps its own, and
  // until then only its owner may read the text.
  const temp = writeBeside(fs, path.dirname(target), path.basename(target), pid, text, mode === null ? {} : { mode: 0o600 }, { path });
  try {
    if (mode !== null) fs.chmodSync(temp, mode);
    fs.renameSync(temp, target);
  } catch (error) {
    try { fs.unlinkSync(temp); } catch {}
    throw error;
  }
}

// besideName(name, pid, n) → the name writeBeside gives its n-th try for `name`.
const besideName = (name, pid, n) => `.${name}.${pid}${n ? `-${n}` : ""}.tmp`;
const BESIDE = /^\.(.+)\.[0-9]+(?:-[0-9]+)?\.tmp$/;

// besideOf(name) → the name of the file a file named `name` was written beside, when `name`
//   has the shape of one writeBeside makes (what a run that stopped before its rename
//   leaves), else null. A name of that shape may be anyone's: only its place says whose.
export const besideOf = (name) => BESIDE.exec(name)?.[1] ?? null;

// writeBeside(fs, dir, name, pid, data, options, { path }) → the path of a new hidden file in
//   `dir` holding `data`, named after `name` and `pid`. It is created with "wx", so a file or
//   link already at that name (another run's, or one planted there) is never written through:
//   the next name is tried. When the write fails the file is removed, as wx means it is this
//   run's.
export function writeBeside(fs, dir, name, pid, data, options = {}, { path = nodePath } = {}) {
  for (let n = 0; ; n++) {
    const temp = path.join(dir, besideName(name, pid, n));
    try {
      fs.writeFileSync(temp, data, { ...options, flag: "wx" });
      return temp;
    } catch (error) {
      if (error.code === "EEXIST" && n < 9) continue;
      if (error.code !== "EEXIST") { try { fs.unlinkSync(temp); } catch {} }
      throw error;
    }
  }
}

const invoked = typeof process !== "undefined" && process.argv[1] && import.meta.url === (await import("node:url")).pathToFileURL(process.argv[1]).href;
if (invoked) {
  const fs = await import("node:fs");
  if (process.argv[2] === "--portable") {
    const [source, target, given] = process.argv.slice(3);
    if (!source || !target) { console.error("usage: node layout.mjs --portable <main.json> <out.json> [<herdr version>]"); process.exit(2); }
    let version = given;
    if (!version) {
      const { spawnSync } = await import("node:child_process");
      version = herdrVersion(spawnSync("herdr-app", ["--version"], { encoding: "utf8" }).stdout ?? "");
      if (!version) { console.error("Cannot tell the Herdr version from `herdr-app --version`: give it after <out.json>."); process.exit(2); }
    }
    let main;
    try { main = JSON.parse(fs.readFileSync(source, "utf8")); }
    catch (e) { console.error(`Cannot read ${source}: ${e.message}`); process.exit(1); }
    const r = toPortable(main, version);
    if (!r.ok) { console.error(`${source} is not shaped like the Herdr main layout this was built for: ${r.error}.`); process.exit(1); }
    // Written whole, with nothing carried over from the file it replaces.
    try { replaceFile(fs, target, JSON.stringify(r.layout, null, 2) + "\n", process.pid); }
    catch (e) { console.error(`Cannot write ${target}: ${e.message}. The old file is unchanged.`); process.exit(1); }
    process.exit(0);
  }
  const [from, to] = process.argv.slice(2);
  if (!from) { console.error("usage: node layout.mjs <main.json> [<out.json>]"); process.exit(2); }
  // Only on macOS: elsewhere the tab bar ends with the window's own buttons (minimize,
  // maximize, close), and a block right of it would sit outside them.
  const r = readMain(fs, from, { button: process.platform === "darwin" });
  if (!r.ok) { console.error(r.error); process.exit(1); }
  if (to) {
    let gone;
    try { gone = writeLayout(fs, r.layout, to); }
    catch (e) { console.error(`Cannot write ${to}: ${e.message}. The old file is unchanged.`); process.exit(1); }
    for (const line of droppedReport(gone, to)) console.error(line);
  }
}
