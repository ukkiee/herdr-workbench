// The side viewer's modules, for the tests that hold one half of the mod to a rule of its own:
// every module its entry files (adapters/in/viewer/side-viewer.js, link.js) reach through
// relative imports, by its path from the mod folder ("adapters/out/shell-pane.js"). The message
// tables and the mod's name (core/i18n/, core/ports/) are left out: the git screens use them too.
import { readFileSync } from "node:fs";
import { posix, join } from "node:path";

export const VIEWER_ENTRIES = ["adapters/in/viewer/side-viewer.js", "link.js"];

// relativeImports(code) → the relative paths a module imports from, in single or double quotes:
// `import … from`, `export … from`, a bare `import "…"` and `import("…")`.
export const relativeImports = (code) => [...code.matchAll(/\b(?:from|import)\s*\(?\s*(["'])(\.{1,2}\/[^"'\n]+)\1/g)].map((m) => m[2]);

export function viewerModules(modRoot) {
  const seen = new Set(), todo = [...VIEWER_ENTRIES];
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const path of relativeImports(readFileSync(join(modRoot, file), "utf8"))) {
      todo.push(posix.normalize(posix.join(posix.dirname(file), path)));
    }
  }
  return new Set([...seen].filter((file) => !file.startsWith("core/i18n/") && !file.startsWith("core/ports/")));
}
