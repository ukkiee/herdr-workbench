// Checks what oxlint cannot see in mods/workbench: which folders hold modules, that every test
// sits beside its module, and that every relative import is written in its shortest form and names
// a file the installed mod holds. The launcher (mods/workbench-commit) gets the same checks, with
// every module at its root. The import direction between the folders, bare imports and cycles
// are oxlint's (.oxlintrc.json, bun run lint); its folder rules match the import text, so they hold
// only while that text is the shortest form checked here.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MOD_DIR = "mods/workbench";
const MOD = path.join(REPO, MOD_DIR);
const ROOT = "root";
// main.js and link.js are the entry files Herdr loads by name, so they stay at the mod root.
const ROOT_FILES = ["main.js", "link.js"];
const FOLDERS = [
  "core/domain",
  "core/app",
  "core/ports",
  "core/i18n",
  "adapters/in/viewer",
  "adapters/in/picker",
  "adapters/in/panels",
  "adapters/in/tabs",
  "adapters/in/dialogs",
  "adapters/in/shared",
  "adapters/in/logic",
  "adapters/out",
];

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".") || entry.name === "node_modules") return [];
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const files = walk(MOD).map((full) => path.relative(MOD, full).split(path.sep).join("/"));
const fileSet = new Set(files);
const scripts = files.filter((rel) => rel.endsWith(".js") || rel.endsWith(".mjs"));
const isTest = (rel) => rel.endsWith(".test.mjs");
const modules = scripts.filter((rel) => rel.endsWith(".js"));
const tests = scripts.filter(isTest);

// The screens' tests named for what they check across several modules, not for one module.
const UNPAIRED_TESTS = new Set([
  "core/app/git-operation-rebase.test.mjs", "core/app/git-operation-merge.test.mjs", "core/app/git-operation-pick.test.mjs",
  "core/app/git-rewrite-fixup.test.mjs", "adapters/in/tabs/console-view.test.mjs", "adapters/in/tabs/diff-nav-scene.test.mjs", "adapters/in/tabs/diff-list-scene.test.mjs", "adapters/in/tabs/read-marks-scene.test.mjs",
  "adapters/in/panels/commit-move.test.mjs",
  "adapters/in/panels/log-wait.test.mjs", "adapters/in/panels/idle-reads.test.mjs", "adapters/in/panels/vcs-widget-start.test.mjs", "adapters/in/panels/commit-press.test.mjs",
  "adapters/in/panels/status-bar-scene.test.mjs", "adapters/in/dialogs/system-popup-scene.test.mjs", "adapters/in/dialogs/agent-popup-scene.test.mjs",
  "adapters/in/dialogs/status-settings-scene.test.mjs", "adapters/in/dialogs/pr-popup-scene.test.mjs", "adapters/in/dialogs/worktree-pr-scene.test.mjs",
  "adapters/in/shared/ui-menus.test.mjs", "adapters/in/shared/ui-serve.test.mjs", "adapters/in/shared/tab-storage.test.mjs", "adapters/in/shared/screen-fields.test.mjs",
  "adapters/in/shared/ui-ids.test.mjs", "adapters/in/shared/failure-fields.test.mjs", "adapters/in/shared/failure-words.test.mjs",
  "adapters/in/shared/first-reads.test.mjs", "adapters/in/dialogs/remotes-shown.test.mjs", "adapters/in/dialogs/closed-dialogs.test.mjs",
  "adapters/in/dialogs/vcs-popup-keys.test.mjs", "adapters/in/dialogs/push-shown.test.mjs",
  "adapters/in/viewer/code-body-height.test.mjs", "adapters/in/viewer/view-wiring.test.mjs", "adapters/in/viewer/popup-esc.test.mjs",
  "adapters/in/viewer/new-tab-draft.test.mjs", "adapters/in/viewer/save-tip.test.mjs", "adapters/in/viewer/rows-to-editor.test.mjs",
  "adapters/in/viewer/popup-close.test.mjs", "adapters/in/viewer/find-bar-rows.test.mjs",
  "adapters/in/viewer/find-wiring.test.mjs", "adapters/in/viewer/find-rows.test.mjs", "adapters/in/viewer/change-wiring.test.mjs",
  "adapters/in/shared/code-rows-find.test.mjs",
]);

// A test may import the repository's test helpers (tools/*.mjs): tests stay in the repository.
const toRepoTool = ({ rel, target }) => isTest(rel) && /^tools\/[^/]+\.mjs$/.test(path.posix.normalize(path.posix.join(MOD_DIR, target)));
// A test may name a folder of the mod with new URL ("../../": the mod root).
const toModFolder = ({ rel, spec, target }) => isTest(rel) && spec.endsWith("/") && fs.existsSync(path.join(MOD, target)) && fs.statSync(path.join(MOD, target)).isDirectory();

function folderOf(rel) {
  const dir = path.posix.dirname(rel);
  if (dir === ".") return ROOT_FILES.includes(rel) ? ROOT : null;
  return FOLDERS.includes(dir) ? dir : null;
}

// A specifier must be a plain literal: a template with ${} is computed at run time and skipped.
const PATTERNS = [
  ["import", /^[ \t]*import\s+[\w$*{}\s,]+?\s*from\s*(["'])([^"'\n]+)\1/gm],
  ["import", /^[ \t]*export\s+(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*(["'])([^"'\n]+)\1/gm],
  ["import", /^[ \t]*import\s*(["'])([^"'\n]+)\1/gm],
  ["import()", /\bimport\s*\(\s*(["'`])([^"'`$\n]+)\1\s*\)/g],
  ["new URL", /\bnew\s+URL\s*\(\s*(["'`])([^"'`$\n]+)\1\s*,\s*import\.meta\.url\s*\)/g],
];

// A "/" here starts a regex literal rather than a division.
const BEFORE_REGEX = new Set([..."(,=:[!&|?{};+-*%<>~^", "return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await"]);

// Turns every comment into spaces, newlines kept, so prose that quotes an import is not read as one
// while code after a comment on the same line still is, and line numbers stay right. Strings,
// templates and regex literals are passed over whole, so a "//" or "/*" inside one is not a comment.
function withoutComments(source) {
  const blank = (text) => text.replace(/[^\n]/g, " ");
  // One entry per open `${`: how many "{" opened inside it are still open.
  const templates = [];
  let out = "";
  let at = 0;
  let previous = "";
  const templateFrom = (start) => {
    let end = start;
    while (end < source.length) {
      if (source[end] === "\\") end += 2;
      else if (source[end] === "`") return end + 1;
      else if (source[end] === "$" && source[end + 1] === "{") {
        templates.push(0);
        previous = "{";
        return end + 2;
      } else end += 1;
    }
    return source.length;
  };
  while (at < source.length) {
    const char = source[at];
    const next = source[at + 1];
    let end = at + 1;
    if (char === "/" && next === "/") {
      end = source.indexOf("\n", at);
      if (end < 0) end = source.length;
      out += blank(source.slice(at, end));
      at = end;
      continue;
    }
    if (char === "/" && next === "*") {
      end = source.indexOf("*/", at + 2);
      end = end < 0 ? source.length : end + 2;
      out += blank(source.slice(at, end));
      at = end;
      continue;
    }
    if (/\s/.test(char)) {
      out += char;
      at = end;
      continue;
    }
    const regexMayStart = previous === "" || BEFORE_REGEX.has(previous);
    previous = "value";
    if (char === '"' || char === "'") {
      while (end < source.length && source[end] !== char && source[end] !== "\n") end += source[end] === "\\" ? 2 : 1;
      end = Math.min(end + 1, source.length);
    } else if (char === "`") {
      end = templateFrom(at + 1);
    } else if (char === "}" && templates.length > 0 && templates.at(-1) === 0) {
      templates.pop();
      end = templateFrom(at + 1);
    } else if (char === "/" && regexMayStart) {
      let inClass = false;
      while (end < source.length && source[end] !== "\n" && (inClass || source[end] !== "/")) {
        if (source[end] === "\\") end += 1;
        else if (source[end] === "[") inClass = true;
        else if (source[end] === "]") inClass = false;
        end += 1;
      }
      end += 1;
      while (end < source.length && /[a-z]/i.test(source[end])) end += 1;
    } else if (/[\w$]/.test(char)) {
      while (end < source.length && /[\w$]/.test(source[end])) end += 1;
      previous = source.slice(at, end);
    } else {
      if (char === "{" && templates.length > 0) templates[templates.length - 1] += 1;
      if (char === "}" && templates.length > 0) templates[templates.length - 1] -= 1;
      previous = char;
    }
    out += source.slice(at, end);
    at = end;
  }
  return out;
}

function importsOf(rel) {
  return importsIn(rel, fs.readFileSync(path.join(MOD, rel), "utf8"));
}

function importsIn(rel, source) {
  const code = withoutComments(source);
  return PATTERNS.flatMap(([kind, pattern]) =>
    [...code.matchAll(pattern)].map((match) => {
      const spec = match[2];
      const line = code.slice(0, match.index).split("\n").length;
      // new URL("x.json", import.meta.url) is relative even without "./".
      const relative = kind === "new URL" ? !/^[a-z][\w+.-]*:/i.test(spec) : spec.startsWith("./") || spec.startsWith("../");
      const target = relative ? path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec)) : null;
      return { rel, spec, relative, target, where: `${MOD_DIR}/${rel}:${line} ${kind} "${spec}"` };
    }),
  );
}

const relativeImports = scripts.flatMap(importsOf).filter((found) => found.relative);

// The shortest way to write a relative specifier: "./" or "../" only at the start, no "a/.." and
// no "//". A new URL path may also start bare ("extensions.json").
function shortestOf(spec) {
  const normal = path.posix.normalize(spec);
  return normal.startsWith("../") || !spec.startsWith("./") ? normal : `./${normal}`;
}

// Whether the path climbs above the mod root on the way, even if it comes back in: the folder it
// passes through is named by wherever the mod is installed, not by this repository.
function leavesMod(rel, spec) {
  let depth = path.posix.dirname(rel) === "." ? 0 : path.posix.dirname(rel).split("/").length;
  for (const part of spec.split("/")) {
    if (part === "..") depth -= 1;
    else if (part !== "." && part !== "") depth += 1;
    if (depth < 0) return true;
  }
  return false;
}

function failWith(rule, problems) {
  if (problems.length === 0) return;
  assert.fail(`${rule}: ${problems.join("\n")}\n(${problems.length} in all)`);
}

test("the exceptions name files that are there", () => {
  for (const rel of UNPAIRED_TESTS) assert.ok(fileSet.has(rel), `${rel} is gone: take it out of UNPAIRED_TESTS`);
  assert.equal(toRepoTool({ rel: "core/app/a.test.mjs", target: "../../tools/test-env.mjs" }), true);
  assert.equal(toRepoTool({ rel: "core/app/a.js", target: "../../tools/test-env.mjs" }), false, "a module, which is installed");
  assert.equal(toRepoTool({ rel: "core/app/a.test.mjs", target: "../../install.mjs" }), false);
});

test("the scan read the whole mod, so the checks below cannot pass on nothing", () => {
  assert.ok(modules.length > 30, `only ${modules.length} .js modules found under ${MOD}`);
  assert.ok(tests.length > 15, `only ${tests.length} .test.mjs files found`);
  assert.ok(relativeImports.length > 80, `only ${relativeImports.length} relative imports read`);
  for (const folder of [ROOT, ...FOLDERS]) {
    assert.ok(modules.some((rel) => folderOf(rel) === folder), `no module found in ${folder}`);
  }
});

test("every module sits in an allowed folder and every test beside its module", () => {
  const problems = [];
  for (const rel of scripts) {
    if (isTest(rel)) {
      const module = rel.replace(/\.test\.mjs$/, ".js");
      if (!fileSet.has(module) && !UNPAIRED_TESTS.has(rel)) problems.push(`${MOD_DIR}/${rel} has no ${module} beside it`);
    } else if (rel.endsWith(".mjs")) {
      problems.push(`${MOD_DIR}/${rel} is an .mjs that is not a test; Herdr loads the mod's modules as .js`);
    } else if (!folderOf(rel)) {
      const dir = path.posix.dirname(rel);
      problems.push(
        dir === "."
          ? `${MOD_DIR}/${rel} is at the mod root, where only ${ROOT_FILES.join(" and ")} belong`
          : `${MOD_DIR}/${rel} is in ${dir}/, which is not one of ${FOLDERS.join(", ")}`,
      );
    }
  }
  failWith("folders", problems);
});

test("every relative import and new URL points at a file that exists", () => {
  const problems = relativeImports
    .filter((found) => !toModFolder(found))
    .filter(({ target }) => !fs.existsSync(path.join(MOD, target)) || !fs.statSync(path.join(MOD, target)).isFile())
    .map(({ where, target }) => `${where}: no file ${target}`);
  failWith("imports", problems);
});

test("every relative import is written in its shortest form, the text oxlint's folder rules read", () => {
  const problems = relativeImports
    .filter(({ spec }) => spec !== shortestOf(spec))
    .map(({ where, spec }) => `${where}: write it "${shortestOf(spec)}"`);
  failWith("import paths", problems);
});

test("every relative import names a file the installed mod holds, and none an entry file", () => {
  const problems = [];
  for (const found of relativeImports) {
    const { where, rel, spec, target } = found;
    if (toRepoTool(found) || toModFolder(found)) continue;
    if (leavesMod(rel, spec)) problems.push(`${where}: leaves ${MOD_DIR}, which is installed on its own`);
    else if (isTest(target)) problems.push(`${where}: ${target} is a test, which the installer leaves out`);
    else if (!fileSet.has(target)) problems.push(`${where}: no file ${target} in the mod`);
    else if (ROOT_FILES.includes(target)) problems.push(`${where}: ${target} is an entry file Herdr loads, so nothing imports it`);
  }
  failWith("import targets", problems);
});

// The launcher is installed on its own, beside the main mod: a few modules at its root (main.js,
// the entry file, and what it imports), each test beside its module, imports that stay inside it.
// A test may read the main mod's files, to check that what the launcher looks for is there.
const LAUNCHER_DIR = "mods/workbench-commit";
test("the launcher's modules sit at its root, each test beside its module, its imports inside it", () => {
  const dir = path.join(REPO, LAUNCHER_DIR);
  const all = walk(dir).map((full) => path.relative(dir, full).split(path.sep).join("/"));
  const present = new Set(all);
  assert.ok(present.has("main.js") && present.has("mod.json"), `${LAUNCHER_DIR} has main.js and mod.json`);
  const problems = [];
  for (const rel of all.filter((name) => name.endsWith(".js") || name.endsWith(".mjs"))) {
    if (rel.includes("/")) problems.push(`${LAUNCHER_DIR}/${rel} is in a folder: the launcher's modules sit at its root`);
    else if (isTest(rel)) {
      if (!present.has(rel.replace(/\.test\.mjs$/, ".js"))) problems.push(`${LAUNCHER_DIR}/${rel} has no module beside it`);
    } else if (rel.endsWith(".mjs")) problems.push(`${LAUNCHER_DIR}/${rel} is an .mjs that is not a test; Herdr loads the mod's modules as .js`);
    else {
      for (const { spec, relative, target } of importsIn(rel, fs.readFileSync(path.join(dir, rel), "utf8"))) {
        if (!relative) continue;
        const where = `${LAUNCHER_DIR}/${rel} imports "${spec}"`;
        if (spec !== shortestOf(spec)) problems.push(`${where}: write it "${shortestOf(spec)}"`);
        if (leavesMod(rel, spec)) problems.push(`${where}: it leaves ${LAUNCHER_DIR}, which is installed on its own`);
        else if (!present.has(target) || isTest(target)) problems.push(`${where}: no module ${target} in the launcher`);
        else if (target === "main.js") problems.push(`${where}: main.js is the entry file Herdr loads, so nothing imports it`);
      }
    }
  }
  failWith("launcher", problems);
});

test("the shortest form keeps short paths and rewrites the long ways round", () => {
  for (const spec of ["./a.js", "../a.js", "../../b/c.js", "extensions.json"]) assert.equal(shortestOf(spec), spec);
  assert.equal(shortestOf("./../a.js"), "../a.js");
  assert.equal(shortestOf("a/../b.js"), "b.js");
  assert.equal(shortestOf("../x/./y.js"), "../x/y.js");
  assert.equal(shortestOf("../../.././link.js"), "../../../link.js");
  assert.equal(shortestOf("./a//b.js"), "./a/b.js");
  assert.equal(leavesMod("core/app/x.js", "../../main.js"), false);
  assert.equal(leavesMod("core/app/x.js", "../../../side-viewer/main.js"), true);
  assert.equal(leavesMod("main.js", "../install.mjs"), true);
});

test("the import reader reads code after a comment and not imports quoted in comments", () => {
  const read = (source) => importsIn("core/domain/x.js", source).map(({ spec, where }) => `${spec}@${where.split(":")[1].split(" ")[0]}`).sort();
  const source = [
    '/* note */ import "./a.js";',
    'export { b } /* c */ from "./b.js";',
    '// import "./quoted-line.js";',
    "/*",
    ' * import d from "./quoted-block.js";',
    " */",
    'const s = "/* not a comment";',
    'import "./after-string.js";',
    "const r = /[\"'/]/g;",
    'import "./after-regex.js";',
    "const t = `${\"}\"} // ${{ a: `/*` }.a}`;",
    'import "./after-template.js";',
    "const half = 4 / 2; // a division, then a comment",
    'import "./after-division.js";',
  ].join("\n");
  assert.deepEqual(read(source), [
    "./a.js@1",
    "./after-division.js@14",
    "./after-regex.js@10",
    "./after-string.js@8",
    "./after-template.js@12",
    "./b.js@2",
  ]);
});
