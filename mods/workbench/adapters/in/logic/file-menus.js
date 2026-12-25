// The file menus as one table: a Files panel row's menu, the menu of the empty space below the
// rows, an editor tab's menu and the editor body's menu. Each menu lists every item it can
// have, in the order shown, with the lines between groups. No `herdr` import: node tests it
// (file-menus.test.mjs).
//
// An item is an action id, and the id is what a pick returns. A screen names the ids it
// carries out; menuItems shows only those, so an action no screen does yet never shows, and
// the lines close up around what is left (log-menus.js works the same way).
//
// An action's `shown` decides whether it is there at all, from where the file is (another
// machine, the window's platform) and what it is (a folder, a file with a git mark). Its `off`
// decides whether it is there but disabled, from the state of the moment (nothing selected, an
// empty clipboard, a fact still being read). Finder and the default app ask machine.js
// systemOpens, as the viewer's header does, so the menus and the header agree on where they
// can be done, and use the header's own words.
//
// facts, as the screens hand them. A place fact left out counts as not known, which hides
// what needs it:
//   remote     true: the file is on another machine; false: on this computer
//   platform   the window's platform: "macos" | "linux" | "windows", null with no window
//   folder     the row is a folder (the empty space stands for the panel's folder)
//   beside     a pane has the focus to open beside (diff-popup.js anchorPane)
//   diff       the file has a git mark Show Diff can show; null while that is being read
//   repo       the file is in a git repository; null while that is being read
//   relative   null while the path Copy Relative Path copies is being read
//   clipboard  the file clipboard holds files to paste; null while that is being read
//   at, last   the tab's place in its pane and the pane's last place (at -1: no such tab)
//   preview    the tab is the pane's preview tab
//   editable   the editor takes edits; selection: text is selected; text: the clipboard holds text

import { systemOpens } from "../../../core/app/machine.js";

const RULE = "|";

const local = (f) => f.remote === false;
const file = (f) => f.folder !== true;
// A file command runs `sh` on the file's machine. Herdr runs it on another machine, which has
// one; this computer has none in a Windows window.
const runsSh = (f) => f.remote === true || (local(f) && (f.platform === "macos" || f.platform === "linux"));
// The file clipboard is this computer's macOS one, which only osascript reaches
// (file-clipboard.js); pasting runs `sh` here.
const clips = (f) => local(f) && f.platform === "macos";
// The Trash is /usr/bin/trash, on this computer from a macOS window.
const trashes = (f) => local(f) && f.platform === "macos";
const opens = (kind) => (f) => systemOpens(kind, { remote: !local(f), platform: f.platform ?? null });
// A fact that is true, false, or null while it is read: shown unless false, on only when true.
const known = (name) => ({ shown: (f) => file(f) && (f[name] === true || f[name] === null), off: (f) => f[name] !== true });
const tabAt = (f) => Number.isInteger(f.at) && f.at >= 0;

export const ACTIONS = {
  newFile: { key: "files.newFile", shown: runsSh },
  newFolder: { key: "files.newFolder", shown: runsSh },
  copy: { key: "files.copy", shown: clips },
  path: { key: "files.copyPath" },
  relative: { key: "files.copyRelativePath", off: (f) => f.relative === null },
  paste: { key: "files.paste", shown: clips, off: (f) => f.clipboard !== true },
  tab: { key: "files.openInNewTab", shown: file },
  rename: { key: "files.rename", shown: runsSh },
  duplicate: { key: "files.duplicate", shown: runsSh },
  trash: { key: "files.trash", shown: trashes },
  beside: { key: "files.openBeside", shown: (f) => file(f) && f.beside === true },
  reveal: { key: "header.finder", shown: opens("reveal") },
  defaultApp: { key: "header.defaultApp", shown: (f) => file(f) && opens("app")(f) },
  diff: { key: "files.showDiff", ...known("diff") },
  history: { key: "files.showHistory", ...known("repo") },
  revealInFiles: { key: "editor.menu.revealInFiles" },
  // The closes are editor-tabs.js CLOSE_KINDS, each under its own kind.
  this: { key: "editor.menu.close", off: (f) => !tabAt(f) },
  others: { key: "editor.menu.closeOthers", off: (f) => !tabAt(f) || f.last < 1 },
  all: { key: "editor.menu.closeAll", off: (f) => !tabAt(f) },
  left: { key: "editor.menu.closeLeft", off: (f) => !tabAt(f) || f.at === 0 },
  right: { key: "editor.menu.closeRight", off: (f) => !tabAt(f) || f.at === f.last },
  keep: { key: "editor.menu.keepOpen", off: (f) => f.preview !== true },
  cut: { key: "editor.body.cut", off: (f) => !(f.editable === true && f.selection === true) },
  copyText: { key: "editor.body.copy", off: (f) => f.selection !== true },
  pasteText: { key: "editor.body.paste", off: (f) => !(f.editable === true && f.text === true) },
};

export const MENUS = {
  row: [
    "newFile", "newFolder", RULE,
    "copy", "path", "relative", "paste", "tab", RULE,
    "rename", "duplicate", RULE,
    "trash", RULE,
    "beside", "reveal", "defaultApp", RULE,
    "diff", "history",
  ],
  background: ["newFile", "newFolder", RULE, "path", "paste", RULE, "reveal"],
  tab: [
    "this", "others", "all", "left", "right", RULE,
    "path", RULE,
    "keep", RULE,
    "revealInFiles", "reveal", "defaultApp", RULE,
    "diff", "history",
  ],
  body: ["cut", "copyText", "pasteText"],
};

// menuItems(menu, facts, handled) → [{ value, key, rule, disabled }] in order.
//   menu: a MENUS name. handled: the ids the screen carries out (an array or a Set).
//   value: the action id a pick returns. key: its label's message key.
//   rule: a line goes above this item (ui.js openMenu's `rule`); only between items shown:
//   never first, never last, never two in a row.
// An unknown menu, or a handled id no action has, throws before anything is listed.
export function menuItems(menu, facts, handled) {
  if (!Object.hasOwn(MENUS, menu)) throw new Error(`file-menus: unknown menu ${JSON.stringify(menu)}`);
  const ids = new Set(handled);
  for (const id of ids) if (!Object.hasOwn(ACTIONS, id)) throw new Error(`file-menus: unknown action ${JSON.stringify(id)}`);
  const f = facts ?? {};
  const out = [];
  let ruled = false;
  for (const id of MENUS[menu]) {
    if (id === RULE) { ruled = out.length > 0; continue; }
    const action = ACTIONS[id];
    if (!ids.has(id) || (action.shown && !action.shown(f))) continue;
    out.push({ value: id, key: action.key, rule: ruled, disabled: Boolean(action.off?.(f)) });
    ruled = false;
  }
  return out;
}

// labeled(items, tr) → menuItems' items as ui.js openMenu takes them: { label, value, disabled,
// rule? }. tr: the screen's translator (i18n.js).
export function labeled(items, tr) {
  return items.map(({ value, key, rule, disabled }) => ({ label: tr(key), value, disabled, ...(rule ? { rule: true } : {}) }));
}
