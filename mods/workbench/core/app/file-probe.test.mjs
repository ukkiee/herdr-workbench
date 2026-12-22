// node --test: the command that asks about a file before it is read, run with a real sh.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync, chmodSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { readProbe, PROBE } from "./file-probe.js";

// The probe is the script the mod runs to learn about a file before reading it.
const run = (file) => readProbe(spawnSync("sh", ["-c", PROBE, "sh", file], { encoding: "utf8" }).stdout);

test("the probe reports a file's size and first bytes without reading it into the mod", () => {
  const dir = tempDir("side-viewer-probe-");
  const file = join(dir, "a b.txt");
  writeFileSync(file, "GIF89a" + "x".repeat(5000));
  const seen = run(file);
  assert.equal(seen.found, true);
  assert.equal(seen.readable, true);
  assert.equal(seen.bytes, 5006);
  assert.equal(seen.head.length, 4096);
  assert.deepEqual(seen.head.slice(0, 6), [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
  assert.ok(seen.modified > 0);
});

test("the probe tells a link to a file from the file, with the size and time of the file", () => {
  const dir = tempDir("side-viewer-probe-");
  const file = join(dir, "a.txt"), link = join(dir, "link.txt");
  writeFileSync(file, "text\n");
  symlinkSync(file, link);
  assert.equal(run(file).link, false);
  assert.deepEqual(run(link), { ...run(file), link: true });
  symlinkSync(join(dir, "none.txt"), join(dir, "broken.txt"));
  assert.deepEqual(run(join(dir, "broken.txt")), { found: false });
});

test("the probe tells a missing file from one that cannot be read", () => {
  const dir = tempDir("side-viewer-probe-");
  assert.deepEqual(run(join(dir, "none.txt")), { found: false });
  assert.deepEqual(run(dir), { found: true, readable: false });
  const locked = join(dir, "locked.txt");
  writeFileSync(locked, "secret");
  chmodSync(locked, 0o000);
  assert.deepEqual(run(locked), { found: true, readable: false });
  assert.deepEqual(readProbe(""), { found: true, readable: false });
});
