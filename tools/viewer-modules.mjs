// The viewer's modules, for the tests that hold one half of the mod to a rule of its own:
// every module its entry files (the editor pane, the popup and path picker, link.js) reach through
// relative imports, by its path from the mod folder ("adapters/out/shell-pane.js"). The message
// tables and the mod's name (core/i18n/, core/ports/) are left out: the git screens use them too.
import { readFileSync } from "node:fs";
import { posix, join } from "node:path";

export const VIEWER_ENTRIES = ["adapters/in/viewer/editor-pane.js", "adapters/in/viewer/file-popup.js", "link.js"];

// The viewer popup's and the path picker's file: no module it reaches may make an editor
// (viewer-popup.js featuresOf, the popup's "editor": false), which viewer-modules.test.mjs holds
// it to by EditorState appearing in none of them.
export const POPUP_ENTRY = "adapters/in/viewer/file-popup.js";

// relativeImports(code) → the relative paths a module imports from, in single or double quotes:
// `import … from`, `export … from`, a bare `import "…"` and `import("…")`.
export const relativeImports = (code) => [...code.matchAll(/\b(?:from|import)\s*\(?\s*(["'])(\.{1,2}\/[^"'\n]+)\1/g)].map((m) => m[2]);

// modulesFrom(modRoot, entries) → every module the entries reach through relative imports, the
// entries among them, by path from the mod folder.
export function modulesFrom(modRoot, entries) {
  const seen = new Set(), todo = [...entries];
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const path of relativeImports(readFileSync(join(modRoot, file), "utf8"))) {
      todo.push(posix.normalize(posix.join(posix.dirname(file), path)));
    }
  }
  return seen;
}

export function viewerModules(modRoot) {
  return new Set([...modulesFrom(modRoot, VIEWER_ENTRIES)].filter((file) => !file.startsWith("core/i18n/") && !file.startsWith("core/ports/")));
}
