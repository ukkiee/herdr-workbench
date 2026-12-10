// bun tools/viewer-modules.test.mjs: the side viewer's module list reads every relative import,
// whichever quotes it is written with, as a JavaScript parser (Bun's) reads them.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { viewerModules, relativeImports, VIEWER_ENTRIES } from "./viewer-modules.mjs";

// A mod whose entries import with single quotes, double quotes, re-exports, a bare import and
// a dynamic one: every module they reach is listed.
{
  const root = mkdtempSync(join(tmpdir(), "viewer-modules-"));
  try {
    const put = (rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); };
    put(VIEWER_ENTRIES[0], "import { a } from './a.js';\nimport \"./b.js\";\n");
    put(VIEWER_ENTRIES[1], "export * from './c.js';\nconst d = () => import('./adapters/in/viewer/d.js');\n");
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

console.log("ok");
