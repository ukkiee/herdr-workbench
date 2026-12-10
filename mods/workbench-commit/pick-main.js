// Which installed mod the launcher opens the Commit panel of. The gallery installs each mod under
// a name of its own (workbench-2 when workbench is taken), and nothing in Herdr tells one mod
// another's name, so the launcher looks in the app home's mods/ for the folders that hold the
// main mod's mark. No Herdr imports: install.mjs reads the same marks, and bun tests this
// (pick-main.test.mjs).

// The names the two mods ship under.
export const MAIN = "workbench";
export const LAUNCHER = "workbench-commit";

// The props.view of the main mod's copy that shows the Commit panel and closes itself
// (mods/workbench/adapters/in/logic/entry-screen.js OPEN_COMMIT_PANEL).
export const COMMIT_VIEW = "open-commit-panel";
// The props.view of the layout's block that shows the Commit panel (the `changes` block
// layout.mjs builds; mods/workbench/main.js names the view).
export const COMMIT_PANEL_VIEW = "commit";

// A mark: a file only that mod holds, with a line only that mod has in it. The gallery renames
// a mod's folder and the paths that name it, never the files inside or what they say.
//   MAIN_MARK: the main mod's file that names the view above.
//   LAUNCHER_MARK: this file, with the line that names the launcher.
export const MAIN_MARK = { file: "adapters/in/logic/entry-screen.js", line: `export const OPEN_COMMIT_PANEL = "${COMMIT_VIEW}";` };
export const LAUNCHER_MARK = { file: "pick-main.js", line: `export const LAUNCHER = "${LAUNCHER}";` };

// hasMark(text, mark) → whether the file text holds the mark's line, as a whole line.
export const hasMark = (text, mark) => String(text ?? "").split("\n").some((line) => line.trim() === mark.line);

// nameIn(stack, file) → the name of the mod folder that holds `file` (a path from the mod
// root) in an Error's `stack`, or null when no frame has it. QuickJS writes a frame as
// `    at <anonymous> (<app home>/mods/<name>/<file>?v=<n>:16:21)`; a Windows path has `\`.
export function nameIn(stack, file) {
  const text = String(stack ?? "").replace(/\\/g, "/");
  const at = text.indexOf(`/${file}`);
  if (at < 0) return null;
  const before = text.slice(0, at);
  const cut = before.includes("/") ? before.lastIndexOf("/") : before.lastIndexOf("(");
  const name = before.slice(cut + 1);
  return name && name !== "." && name !== ".." && !name.includes("\n") ? name : null;
}

// suffixOf(name, shipped) → what the install name adds to the shipped one ("-2" for
// workbench-2, "" for workbench itself), or null for a name that doesn't start with it.
export const suffixOf = (name, shipped) => (typeof name === "string" && name.startsWith(shipped) ? name.slice(shipped.length) : null);

// modsShown(tree, view) → the mod names the blocks of a layout tree (layout()) show: every
// `content.mod`, in children, floating blocks and headers alike. view: only the blocks whose
// props.view is that.
export function modsShown(tree, view = null) {
  const out = new Set();
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { for (const item of node) walk(item); return; }
    if (typeof node.content?.mod === "string" && (view === null || node.content.props?.view === view)) out.add(node.content.mod);
    for (const value of Object.values(node)) walk(value);
  };
  walk(tree);
  return out;
}

// byName(a, b): names in order, a number at the end counted as a number (workbench-2 before
// workbench-10). No localeCompare: its options need Intl, which QuickJS lacks.
const parts = (name) => { const m = /^(.*?)(\d*)$/.exec(name); return [m[1], m[2] === "" ? -1 : Number(m[2])]; };
export function byName(a, b) {
  const [pa, na] = parts(a), [pb, nb] = parts(b);
  if (pa !== pb) return pa < pb ? -1 : 1;
  return na - nb;
}

// pickMain(marked, { self, layout }) → the main mod to open, or null when no folder holds its
// mark. marked: the mod folders that hold MAIN_MARK. self: the launcher's install name.
// layout: the current layout's tree (layout()). When there are several, each rule below
// narrows them unless none would be left, then the first by name wins:
//   1. the ones whose block in the layout shows the Commit panel: the focus event goes to the
//      copy that opens it, and only the panel of that copy is there to take it;
//   2. the ones the layout has any other block of;
//   3. the one whose suffix is the launcher's (workbench-2 for workbench-commit-2), as the
//      two were most likely installed together.
export function pickMain(marked, { self = LAUNCHER, layout = null } = {}) {
  let left = [...new Set(marked)].sort(byName);
  if (left.length === 0) return null;
  const own = suffixOf(self, LAUNCHER);
  const panel = modsShown(layout, COMMIT_PANEL_VIEW), shown = modsShown(layout);
  const rules = [(name) => panel.has(name), (name) => shown.has(name), (name) => own !== null && suffixOf(name, MAIN) === own];
  for (const keep of rules) {
    const kept = left.filter(keep);
    if (kept.length) left = kept;
  }
  return left[0];
}
