// bun test ./props-order.test.mjs: the props of the panes and tabs the mod makes are in the
// key order Herdr keeps them in after a restart, so a pane's localStorage is the same before
// and after (props-order.js). Also that every tab.new and pane.split in the mods' code passes
// its arguments through withSortedProps: one that doesn't fails here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sortedKeys, withSortedProps } from "./props-order.js";

const json = (value) => JSON.stringify(value);

test("sortedKeys puts the keys in code-unit order", () => {
  // An editor pane's props as a new tab gets them, and as Herdr gives them back after a restart.
  assert.equal(json(sortedKeys({ file: "/r/a.js", viewerTab: true, editor: "e1", space: "sp1" })),
    '{"editor":"e1","file":"/r/a.js","space":"sp1","viewerTab":true}');
  assert.equal(json(sortedKeys({ file: "/r/a.js", space: "sp1", conversation: "p1", id: "9-beside-1", editor: "e1" })),
    '{"conversation":"p1","editor":"e1","file":"/r/a.js","id":"9-beside-1","space":"sp1"}');
  assert.equal(json(sortedKeys({ b: 1, B: 2, a: 3, _: 4 })), '{"B":2,"_":4,"a":3,"b":1}');
});

test("sortedKeys sorts nested objects, keeps arrays in order and leaves the values", () => {
  assert.equal(json(sortedKeys({ z: { y: [{ q: 1, p: 2 }, 3, "c", null], x: false }, a: null })),
    '{"a":null,"z":{"x":false,"y":[{"p":2,"q":1},3,"c",null]}}');
  assert.deepEqual(sortedKeys([3, 1, 2]), [3, 1, 2]);
  for (const value of [null, undefined, 0, "", "text", true]) assert.equal(sortedKeys(value), value);
});

test("sortedKeys keeps a __proto__ key as a field of the copy", () => {
  const out = sortedKeys(JSON.parse('{"z":2,"__proto__":{"b":1,"a":0}}'));
  assert.equal(json(out), '{"__proto__":{"a":0,"b":1},"z":2}');
  assert.equal(Object.getPrototypeOf(out), Object.prototype);
});

test("sortedKeys makes a copy and leaves what it was given as it was", () => {
  const given = { b: { d: 1, c: 2 }, a: [1] };
  const out = sortedKeys(given);
  assert.equal(json(given), '{"b":{"d":1,"c":2},"a":[1]}');
  assert.notEqual(out.b, given.b);
});

test("withSortedProps sorts only the props", () => {
  const args = { pane: "p1", direction: "right", mod: "workbench", props: { view: "diff", path: "a", claim: "c" } };
  const out = withSortedProps(args);
  assert.equal(json(out.props), '{"claim":"c","path":"a","view":"diff"}');
  assert.deepEqual({ ...out, props: null }, { ...args, props: null });
  assert.equal(json(args.props), '{"view":"diff","path":"a","claim":"c"}');
  // A shell split has no props.
  const shell = { direction: "down", pane: "p1", argv: ["/bin/zsh", "-c", "x"] };
  assert.equal(withSortedProps(shell), shell);
});

// The places in `text` that name tab.new or pane.split in code other than as the first
// argument of run(…) or host.run(…) whose second argument starts with withSortedProps(, as
// "line N". Comments are left out: a whole-line one, and what follows // on a line.
function bypasses(text) {
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\*)/.test(line)) return;
    for (const m of line.matchAll(/(["'`])(tab\.new|pane\.split)\1/g)) {
      const before = line.slice(0, m.index), after = line.slice(m.index + m[0].length);
      if (before.includes("//")) continue;
      if (!(/\brun\(\s*$/.test(before) && /^\s*,\s*withSortedProps\(/.test(after))) out.push(`line ${i + 1}`);
    }
  });
  return out;
}

test("the check finds a tab.new or pane.split that skips withSortedProps", () => {
  assert.deepEqual(bypasses('run("tab.new", { name, mod: MOD, props });'), ["line 1"]);
  assert.deepEqual(bypasses('x();\n    host.run("pane.split", split);'), ["line 2"]);
  assert.deepEqual(bypasses('const OPEN = "tab.new";'), ["line 1"]);
  assert.deepEqual(bypasses('run(\n  "pane.split", withSortedProps(a));'), ["line 2"]);
  assert.deepEqual(bypasses('run("tab.new", withSortedProps({ name }));\nhost.run("pane.split", withSortedProps(split));'), []);
  assert.deepEqual(bypasses('// run("tab.new", { mod, props })\nf(); // or "pane.split"'), []);
});

test("every tab.new and pane.split in the mods goes through withSortedProps", () => {
  const mods = join(dirname(fileURLToPath(import.meta.url)), "../../..");
  const problems = [];
  let seen = 0;
  for (const mod of readdirSync(mods, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const dir = join(mods, mod.name);
    for (const path of readdirSync(dir, { recursive: true })) {
      if (!path.endsWith(".js") || path.startsWith("icons/")) continue;
      const text = readFileSync(join(dir, path), "utf8");
      seen += (text.match(/\brun\(\s*"(tab\.new|pane\.split)",\s*withSortedProps\(/g) ?? []).length;
      for (const at of bypasses(text)) problems.push(`${mod.name}/${path} ${at}`);
    }
  }
  assert.deepEqual(problems, []);
  assert.ok(seen > 0, "no tab.new or pane.split found: the mods folder was not read");
});
