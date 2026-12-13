// bun tools/viewer-modules.test.mjs: the viewer's module list reads every relative import,
// whichever quotes it is written with, as a JavaScript parser (Bun's) reads them.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { viewerModules, relativeImports, modulesFrom, VIEWER_ENTRIES, POPUP_ENTRY } from "./viewer-modules.mjs";

// A mod whose entries import with single quotes, double quotes, re-exports, a bare import and
// a dynamic one: every module they reach is listed.
{
  const root = mkdtempSync(join(tmpdir(), "viewer-modules-"));
  try {
    const put = (rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); };
    put(VIEWER_ENTRIES[0], "import { a } from './a.js';\nimport \"./b.js\";\n");
    // The last entry, link.js, sits at the mod root, where these paths start.
    for (const entry of VIEWER_ENTRIES.slice(1, -1)) put(entry, "");
    put(VIEWER_ENTRIES.at(-1), "export * from './c.js';\nconst d = () => import('./adapters/in/viewer/d.js');\n");
    for (const rel of ["adapters/in/viewer/a.js", "adapters/in/viewer/b.js", "c.js", "adapters/in/viewer/d.js"]) put(rel, "export const x = 1;\n");
    put("core/i18n/en.js", "");
    assert.deepEqual([...viewerModules(root)].sort(), [...VIEWER_ENTRIES, "adapters/in/viewer/a.js", "adapters/in/viewer/b.js", "adapters/in/viewer/d.js", "c.js"].sort());
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// Over every module of the mod, the relative imports read are the ones Bun's parser finds.
{
  const mod = fileURLToPath(new URL("../mods/workbench", import.meta.url));
  const transpiler = new Bun.Transpiler({ loader: "js" });
  const files = readdirSync(mod, { recursive: true }).filter((f) => f.endsWith(".js"));
  assert.ok(files.length > 50, "the mod's modules were found");
  for (const file of files) {
    const code = readFileSync(join(mod, file), "utf8");
    const parsed = transpiler.scanImports(code).map((i) => i.path).filter((p) => /^\.{1,2}\//.test(p));
    assert.deepEqual([...new Set(relativeImports(code))].sort(), [...new Set(parsed)].sort(), file);
  }
}

// The modules of `files` (paths from modRoot) whose code, comments left out as Bun's
// transpiler leaves them, names EditorState: an import of it, a namespace's `.EditorState`,
// anything that could make an editor.
const transpiler = new Bun.Transpiler({ loader: "js" });
const editorStateIn = (modRoot, files) => [...files].filter((file) => /\bEditorState\b/.test(transpiler.transformSync(readFileSync(join(modRoot, file), "utf8")))).sort();

// The check finds EditorState two imports away from the popup's file, through a namespace too,
// and not in a comment or in a module the popup does not reach.
{
  const root = mkdtempSync(join(tmpdir(), "popup-modules-"));
  try {
    const put = (rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); };
    put(POPUP_ENTRY, "import { a } from './a.js';\nimport { c } from './c.js';\n// EditorState is not made here.\nexport const p = [a, c];\n");
    put("adapters/in/viewer/a.js", "import { b } from '../b.js';\nexport const a = b;\n");
    put("adapters/in/b.js", "import * as base from 'gpui-base';\nexport const b = () => base.EditorState.new({});\n");
    put("adapters/in/viewer/c.js", "/* makes no EditorState */ export const c = 1;\n");
    put("adapters/in/viewer/away.js", "import { EditorState } from 'gpui-base';\nexport const e = () => EditorState.new({});\n");
    assert.deepEqual(editorStateIn(root, modulesFrom(root, [POPUP_ENTRY])), ["adapters/in/b.js"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// The viewer popup makes no editor: no module its file reaches names EditorState (the editor
// pane's come from editors.js, which only editor-pane.js imports). The editor pane still does.
{
  const mod = fileURLToPath(new URL("../mods/workbench", import.meta.url));
  const popup = modulesFrom(mod, [POPUP_ENTRY]);
  assert.ok(popup.has("adapters/in/viewer/file-view.js") && popup.has("adapters/in/viewer/code-card.js"), "the popup's modules include the file view and the code cards");
  assert.deepEqual(editorStateIn(mod, popup), [], "popup modules that name EditorState");
  assert.deepEqual(editorStateIn(mod, modulesFrom(mod, ["adapters/in/viewer/editor-pane.js"])), ["adapters/in/viewer/editors.js"]);
}

console.log("ok");
