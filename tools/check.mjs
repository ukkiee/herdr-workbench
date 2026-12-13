// Full offline check: every *.test.mjs, then `herdr-app check` on every mod under mods/, then the
// render budget.
//   bun tools/check.mjs
// One line per test file and per step (PASS, FAIL or skipped, its time, and the gist), with the
// last lines of what failed, then the totals. Exits 1 when a test or a step fails.
//
// - Tests: every *.test.mjs outside node_modules and icons/, on the runtime running this script
//   (process.execPath). The two kinds run their own way: a file that imports node:test under the
//   runner (`bun test ./file`, node: `--test`), as it stops outside it; any other file as a script
//   (`bun file`).
// - Each test file runs with a TMPDIR of its own, empty, and fails when it leaves anything there:
//   the line names what it left, and the folder is cleared for the next file. A test makes its
//   temporary folders with tempDir (tools/temp-dir.mjs), which removes them however it ends.
// - A test that prints "skip: …" still passes; the line shows what it left out. The icon theme's
//   reproduction check is one: it runs only with ICON_THEME_SOURCE set to the unpacked source
//   (see tools/gen-icon-theme.mjs), and this script passes the variable through.
// - `herdr-app check` loads the mod in Herdr's own script engine, which catches what bun can't:
//   a missing `herdr` or `gpui-*` export, a bad mod.json.
// - The render budget (tools/render-budget.mjs) fails when drawing a long document comes near
//   the 50 ms Herdr allows a render().
// Both Herdr steps need the Herdr app's command line on PATH. Without it they are reported as
// skipped, not failed: the tests alone still say whether the modules hold.
import { spawnSync } from "node:child_process";
import { accessSync, constants, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { delimiter, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { removeTree, tempDir } from "./temp-dir.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
// Every mod the repository ships: the workbench mod and its launcher.
const MODS = readdirSync(join(root, "mods"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => `mods/${entry.name}`).sort();
const onBun = Boolean(process.versions.bun);

// Generated icons hold no tests; .git and node_modules are not ours to walk.
const SKIP_DIRS = new Set([".git", "node_modules", "icons"]);
function findTests(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) findTests(join(dir, entry.name), out); }
    else if (entry.name.endsWith(".test.mjs")) out.push(join(dir, entry.name));
  }
  return out;
}

const lines = (text) => text.trim().split("\n").filter(Boolean);
const usesRunner = (file) => /^\s*import\s[^;]*\bfrom\s*["']node:test["']/m.test(readFileSync(file, "utf8"));
// The runner's own totals: bun ends with "N pass / N fail / Ran N tests across N files", node
// with "ℹ tests N / ℹ pass N / ℹ fail N".
function totals(out) {
  if (onBun) return lines(out).filter((l) => /^\s*(\d+ (pass|fail|skip|todo)\b|Ran \d+ tests)/.test(l)).map((l) => l.trim()).join(", ");
  return lines(out).filter((l) => /^(#|ℹ) (tests|pass|fail|skipped|todo) \d+/.test(l)).map((l) => l.slice(2)).join(", ");
}

// What a test left in its TMPDIR, each entry removed so the next file starts empty.
const leftIn = (dir) => readdirSync(dir).sort().map((name) => {
  try { removeTree(join(dir, name)); return name; } catch (e) { return `${name} (not removed: ${e.code ?? e.message})`; }
});

const tests = findTests(root).sort();
const failed = [];
let skipped = 0;
const tmpRoot = tempDir("workbench-check-");
for (const [index, file] of tests.entries()) {
  const rel = relative(root, file);
  const runner = usesRunner(file);
  const args = runner ? (onBun ? ["test", `./${rel}`] : ["--test", rel]) : [file];
  const tmp = join(tmpRoot, String(index));
  mkdirSync(tmp);
  const started = Date.now();
  const r = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8", timeout: 600000, env: { ...process.env, TMPDIR: tmp } });
  const left = leftIn(tmp);
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  const ok = r.status === 0 && left.length === 0;
  const skips = lines(r.stdout ?? "").filter((l) => /^skip\b/i.test(l));
  if (skips.length) skipped++;
  if (!ok) failed.push(rel);
  const gist = runner ? totals(out) : lines(r.stdout ?? "").at(-1) ?? "";
  console.log(`${ok ? "PASS" : "FAIL"} ${rel} (${Date.now() - started} ms) ${gist}${skips.length ? ` [${skips.join("; ")}]` : ""}`);
  if (left.length) console.log(`left in its TMPDIR: ${left.join(", ")}`);
  if (r.status !== 0) console.log(lines(`${out}${r.error ? `\n${r.error.message}` : ""}`).slice(-40).join("\n"));
}
console.log(`tests: ${tests.length} files, ${tests.length - failed.length} passed, ${failed.length} failed, ${skipped} with a skip${failed.length ? `: ${failed.join(", ")}` : ""}`);

const steps = [
  ...MODS.map((mod) => ({ name: `herdr-app check ${mod}`, command: "herdr-app", args: ["check", mod] })),
  { name: "render budget", args: [join(root, "tools/render-budget.mjs")], gist: (out) => lines(out).join("; ") },
];
// Looked up on PATH rather than run: the app binary is not a plain CLI to probe with a flag.
const hasHerdr = (process.env.PATH ?? "").split(delimiter).some((dir) => {
  try { accessSync(join(dir, "herdr-app"), constants.X_OK); return true; } catch { return false; }
});
let stepsFailed = 0;
for (const step of steps) {
  if (!hasHerdr) {
    console.log(`skipped ${step.name} (herdr-app is not on PATH)`);
    continue;
  }
  const started = Date.now();
  const r = spawnSync(step.command ?? process.execPath, step.args, { cwd: root, encoding: "utf8", timeout: 600000 });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  const ok = r.status === 0;
  if (!ok) stepsFailed++;
  const gist = ok && step.gist ? step.gist(out) : "";
  console.log(`${ok ? "PASS" : "FAIL"} ${step.name} (${Date.now() - started} ms)${gist ? ` ${gist}` : ""}`);
  if (!ok) console.log(lines(`${out}${r.error ? `\n${r.error.message}` : ""}`).slice(-40).join("\n"));
}
// exitCode, not exit(): a piped stdout on macOS is written asynchronously and exit() can cut it.
process.exitCode = failed.length === 0 && stepsFailed === 0 ? 0 : 1;
