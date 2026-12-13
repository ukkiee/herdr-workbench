// bun tools/temp-dir.test.mjs: a folder made with tempDir is gone when its process ends, however
// it ends, also when the test closed a folder in it (chmod 000), on bun and on node; and no test
// or tool makes a temporary folder of its own (mkdtemp on os.tmpdir()), which a failing assertion
// would leave behind.
import "./test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { accessSync, constants, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, delimiter, dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tempDir } from "./temp-dir.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const HELPER = pathToFileURL(join(here, "temp-dir.mjs")).href;

// The runtime running this test, and the other one when it is on PATH: tests run on bun, the
// install's on node too.
const onPath = (name) => (process.env.PATH ?? "").split(delimiter).map((dir) => join(dir, name)).find((path) => {
  try { accessSync(path, constants.X_OK); return true; } catch { return false; }
});
const other = onPath(process.versions.bun ? "node" : "bun");
const runtimes = [process.execPath, ...(other ? [other] : [])];
if (!other) console.log(`skip: ${process.versions.bun ? "node" : "bun"} is not on PATH, so tempDir is tried on ${basename(process.execPath)} only`);

// A process that makes a folder with tempDir, closes a folder and a file in it, says the
// folder's path, then ends as `end` has it.
const ENDS = {
  done: { code: "", status: 0 },
  "process.exit(3)": { code: "process.exit(3);", status: 3 },
  "a failed assertion": { code: 'const { default: assert } = await import("node:assert/strict");\nassert.equal(1, 2);', status: 1 },
  "an unhandled rejection": { code: 'Promise.reject(new Error("unhandled"));', status: 1 },
  SIGTERM: { code: 'setInterval(() => {}, 1000);\nprocess.kill(process.pid, "SIGTERM");', signal: "SIGTERM" },
};
const scratch = tempDir("temp-dir-test-");
for (const runtime of runtimes) {
  for (const [end, { code, status, signal }] of Object.entries(ENDS)) {
    const own = join(scratch, "tmp");
    const file = join(scratch, "child.mjs");
    writeFileSync(file, `import { tempDir } from ${JSON.stringify(HELPER)};
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
const dir = tempDir("child-");
mkdirSync(\`\${dir}/closed\`);
writeFileSync(\`\${dir}/closed/file\`, "x");
chmodSync(\`\${dir}/closed/file\`, 0o000);
chmodSync(\`\${dir}/closed\`, 0o000);
console.log(dir);
${code}
`);
    mkdirSync(own, { recursive: true });
    const r = spawnSync(runtime, [file], { encoding: "utf8", env: { ...process.env, TMPDIR: own } });
    const what = `${basename(runtime)}, ${end}`;
    const made = r.stdout.trim();
    assert.equal(dirname(made), own, `${what}: the folder is made under TMPDIR\n${r.stdout}${r.stderr}`);
    assert.deepEqual({ status: r.status, signal: r.signal }, { status: status ?? null, signal: signal ?? null }, `${what}: it ends as it would without tempDir\n${r.stderr}`);
    assert.equal(existsSync(made), false, `${what}: the folder is gone`);
    assert.deepEqual(readdirSync(own), [], `${what}: nothing is left in TMPDIR`);
  }
}

// The pattern below finds a temporary folder made apart from tempDir, in its usual spellings.
const OWN_MKDTEMP = /\bmkdtemp(?:Sync)?\([^;]*\btmpdir\(\)/;
for (const [text, found] of [
  ["const dir = mkdtempSync(join(tmpdir(), \"a-\"));", true],
  ['const dir = realpathSync(mkdtempSync(`${tmpdir()}/a-`));', true],
  ["const dir = fs.mkdtempSync(path.join(os.tmpdir(), \"a-\"));", true],
  ["const dir = await mkdtemp(join(tmpdir(), \"a-\"));", true],
  ['const dir = mkdtempSync(`${base}/fold-`);', false],
  ["const dir = tempDir(\"a-\");", false],
]) assert.equal(OWN_MKDTEMP.test(text), found, text);

// Every script of the repository (tests, tools, the install) makes its temporary folders with
// tempDir. A folder made inside one of them (`${base}/x-`) goes with it.
{
  const SKIP_DIRS = new Set([".git", "node_modules", "icons"]);
  const scripts = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name)); }
      else if (entry.name.endsWith(".mjs")) scripts.push(join(dir, entry.name));
    }
  };
  walk(root);
  const SELF = new Set([join(here, "temp-dir.mjs"), fileURLToPath(import.meta.url)]);
  const own = scripts.filter((file) => !SELF.has(file) && OWN_MKDTEMP.test(readFileSync(file, "utf8"))).map((file) => relative(root, file));
  assert.ok(scripts.length > 100, String(scripts.length));
  assert.deepEqual(own, [], "scripts that make a temporary folder without tools/temp-dir.mjs");
}

console.log("temp-dir: ok");
