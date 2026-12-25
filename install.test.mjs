// node install.test.mjs (or bun test ./install.test.mjs): install.mjs against a stand-in app
// home and a stand-in herdr-app, in temporary folders only: the order of its steps, where it
// stops having changed nothing, how it copies the two mods, how it merges keys, and what it
// carries over from the two mods Workbench replaces (git-tools and Side Viewer).
import "./tools/test-env.mjs";
import { tempDir } from "./tools/temp-dir.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { install, mergeKeys, keysFor, atLeast, lookProblem, installName, renameInLayouts, carryAppFiles, stamp, OLD_KEYS, BUILT_LAYOUT } from "./install.mjs";
import { LOG_ID, BUTTON_ID, toMainGit, replaceFile } from "./layout.mjs";
import { MAIN_MARK, LAUNCHER_MARK } from "./mods/workbench-commit/pick-main.js";

const REPO = fileURLToPath(new URL(".", import.meta.url)).replace(/\/$/, "");
const REPO_KEYS = JSON.parse(fs.readFileSync(`${REPO}/keys.json`, "utf8"));

// ---- keys

test("the repository's keys: cmd-o opens the path picker everywhere, the rest only in the workbench layout", () => {
  assert.deepEqual(REPO_KEYS, {
    global: { "cmd-o": "mod.open:workbench" },
    "layout:workbench": { "cmd-k": "mod.open:workbench-commit", "cmd-shift-g": "layout.toggle:git-log", "cmd-shift-v": "workbench.vcs-ops", "cmd-shift-n": "workbench.new-worktree" },
  });
});

test("keys take the names the mods are installed as", () => {
  const frozen = structuredClone(REPO_KEYS);
  assert.deepEqual(keysFor(REPO_KEYS, { workbench: "workbench-2", "workbench-commit": "workbench-commit" }), {
    global: { "cmd-o": "mod.open:workbench-2" },
    "layout:workbench": { "cmd-k": "mod.open:workbench-commit", "cmd-shift-g": "layout.toggle:git-log", "cmd-shift-v": "workbench-2.vcs-ops", "cmd-shift-n": "workbench-2.new-worktree" },
  });
  assert.deepEqual(REPO_KEYS, frozen, "the argument is not modified");
  assert.deepEqual(keysFor({ s: { a: "mod.open:workbench-commit", b: "workbench-commit.x", c: "workbenchy.x", d: { command: "workbench.x" }, e: "mod.open:other" } }, { workbench: "w2", "workbench-commit": "c3" }),
    { s: { a: "mod.open:c3", b: "c3.x", c: "workbenchy.x", d: { command: "workbench.x" }, e: "mod.open:other" } });
});

const WANTED = { global: { "cmd-o": "mod.open:workbench" }, "layout:workbench": { "cmd-k": "mod.open:workbench-commit" } };

test("without a keys.json nothing is written and the lines to add by hand are given", () => {
  const result = mergeKeys(null, WANTED);
  assert.equal(result.text, null);
  assert.deepEqual(result.lines, [
    "No keys.json yet: once Herdr has written one, add by hand:",
    '  in "global": "cmd-o": "mod.open:workbench"',
    '  in "layout:workbench": "cmd-k": "mod.open:workbench-commit"',
  ]);
});

// A keys.json shaped like the example in Herdr's AGENTS.md ("Keys: keys.json").
const person = {
  global: {
    "ctrl-shift-t": "tab.new",
    "alt-1": "space.select:1",
    "ctrl-shift-r": { command: "layout.resize", args: { id: "sidebar", px: 240 } },
  },
  terminal: { "ctrl-shift-c": "terminal.copy", "ctrl-1": "terminal" },
  "layout:terminals": { "ctrl-shift-pagedown": "space.next" },
  "mod:editor": { "ctrl-s": "editor.save" },
};

test("free keys are added to their sections and every other key and section stays as it was", () => {
  const result = mergeKeys(JSON.stringify(person, null, 2), WANTED);
  assert.deepEqual(JSON.parse(result.text), { ...person, global: { ...person.global, "cmd-o": "mod.open:workbench" }, "layout:workbench": { "cmd-k": "mod.open:workbench-commit" } });
  assert.deepEqual(result.lines, ['cmd-o → "mod.open:workbench" (global)', 'cmd-k → "mod.open:workbench-commit" (layout:workbench)']);
});

test("merging twice leaves one line each and the second time writes nothing", () => {
  const once = mergeKeys(JSON.stringify(person), WANTED);
  const twice = mergeKeys(once.text, WANTED);
  assert.equal(twice.text, null);
  assert.deepEqual(twice.lines, ['cmd-o → "mod.open:workbench" (global): already there.', 'cmd-k → "mod.open:workbench-commit" (layout:workbench): already there.']);
});

// A global key meets a binding in any section; a layout's key meets one in any section but
// another layout's.
for (const [section, action] of [["global", "app.palette"], ["terminal", "terminal"], ["layout:terminals", "space.next"], ["mod:editor", { command: "editor.open", args: {} }]]) {
  test(`a global key bound in ${section} is left as it is and the person is told`, () => {
    const keys = { global: { "alt-1": "space.select:1" } };
    (keys[section] ??= {})["cmd-o"] = action;
    const result = mergeKeys(JSON.stringify(keys), { global: { "cmd-o": "mod.open:workbench" } });
    assert.equal(result.text, null);
    assert.deepEqual(result.lines, [`cmd-o is already ${JSON.stringify(action)} (${section}): left as it is. Bind "mod.open:workbench" to another key in global by hand.`]);
  });
}
for (const [section, blocked] of [["layout:workbench", true], ["global", true], ["terminal", true], ["mod:editor", true], ["layout:git-tools", false], ["layout:terminals", false]]) {
  test(`a layout key bound in ${section} ${blocked ? "is left as it is" : "doesn't stop it: another layout"}`, () => {
    const keys = { [section]: { "cmd-k": "mod.open:git-tools" } };
    const result = mergeKeys(JSON.stringify(keys), { "layout:workbench": { "cmd-k": "mod.open:workbench-commit" } });
    if (blocked) {
      assert.equal(result.text, null);
      assert.match(result.lines[0], new RegExp(`^cmd-k is already "mod.open:git-tools" \\(${section}\\): left as it is`));
    } else {
      assert.deepEqual(JSON.parse(result.text), { ...keys, "layout:workbench": { "cmd-k": "mod.open:workbench-commit" } }, "the other layout's key stays");
    }
  });
}

test("the old Side Viewer's cmd-o, exactly as its installer wrote it, gives way; any other stays", () => {
  const replaced = mergeKeys(JSON.stringify({ global: { "cmd-o": "mod.open:side-viewer", "alt-1": "space.select:1" } }), WANTED, { old: OLD_KEYS });
  assert.deepEqual(JSON.parse(replaced.text).global, { "alt-1": "space.select:1", "cmd-o": "mod.open:workbench" });
  assert.deepEqual(replaced.lines.slice(0, 2), ['cmd-o was "mod.open:side-viewer" (global), an older install\'s: replaced.', 'cmd-o → "mod.open:workbench" (global)']);
  for (const keys of [{ global: { "cmd-o": "mod.open:side-viewer-2" } }, { global: { "cmd-o": { command: "mod.open", args: { name: "side-viewer" } } } }, { global: { "cmd-o": "mod.open:my-picker" } }]) {
    const kept = mergeKeys(JSON.stringify(keys), { global: WANTED.global }, { old: OLD_KEYS });
    assert.equal(kept.text, null, JSON.stringify(keys));
    assert.match(kept.lines[0], /^cmd-o is already .* \(global\): left as it is\./);
  }
  // The old binding in another section is someone's own: it stays and blocks.
  const elsewhere = mergeKeys(JSON.stringify({ "mod:editor": { "cmd-o": "mod.open:side-viewer" } }), { global: WANTED.global }, { old: OLD_KEYS });
  assert.equal(elsewhere.text, null);
  // The old binding goes only when the new one can take its place.
  const blocked = { global: { "cmd-o": "mod.open:side-viewer" }, "mod:editor": { "cmd-o": "editor.open" } };
  const kept = mergeKeys(JSON.stringify(blocked), { global: WANTED.global }, { old: OLD_KEYS });
  assert.equal(kept.text, null);
  assert.deepEqual(kept.lines, ['cmd-o is already "editor.open" (mod:editor): left as it is. Bind "mod.open:workbench" to another key in global by hand.']);
});

test("a keys.json that is not valid JSON, or not an object of sections, is not written", () => {
  for (const text of ['{ "global": { "alt-1": "space.select:1", }', "null", "[]", '{ "global": "cmd-o" }']) {
    const result = mergeKeys(text, WANTED);
    assert.equal(result.text, null, text);
    assert.ok(result.lines.includes('  in "global": "cmd-o": "mod.open:workbench"'), text);
  }
});

test("an action that isn't a string is compared as JSON and added as it is", () => {
  const added = mergeKeys("{}", { "layout:workbench": { "cmd-l": { do: "b" } } });
  assert.deepEqual(JSON.parse(added.text), { "layout:workbench": { "cmd-l": { do: "b" } } });
  assert.equal(mergeKeys(added.text, { "layout:workbench": { "cmd-l": { do: "b" } } }).text, null);
});

// replaceFile writes the merged keys and renamed layouts over the person's files.
test("replacing a file keeps its permissions, and a link stays a link", () => {
  const dir = tempDir("workbench-keys-");
  try {
    const real = `${dir}/dotfiles/keys.json`, link = `${dir}/keys.json`;
    fs.mkdirSync(`${dir}/dotfiles`);
    fs.writeFileSync(real, "{}\n", { mode: 0o600 });
    fs.chmodSync(real, 0o600);
    fs.symlinkSync(real, link);
    replaceFile(fs, link, '{"global":{}}\n', 4242);
    assert.equal(fs.readFileSync(link, "utf8"), '{"global":{}}\n');
    assert.equal(fs.lstatSync(link).isSymbolicLink(), true);
    assert.equal(fs.statSync(real).mode & 0o777, 0o600);
    assert.deepEqual(fs.readdirSync(`${dir}/dotfiles`), ["keys.json"]);
    fs.chmodSync(real, 0o644);
    replaceFile(fs, link, "{ }\n", 4242);
    assert.equal(fs.statSync(real).mode & 0o777, 0o644, "readable by others stays so");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a file already at the temporary name beside keys.json is neither written through nor removed", () => {
  const dir = tempDir("workbench-keys-");
  try {
    const file = `${dir}/keys.json`, theirs = `${dir}/theirs.json`;
    fs.writeFileSync(file, "{}\n");
    fs.writeFileSync(theirs, "theirs\n");
    fs.symlinkSync(theirs, `${dir}/.keys.json.4242.tmp`);
    const failing = { ...fs, renameSync: () => { throw new Error("EIO: i/o error, rename"); } };
    assert.throws(() => replaceFile(failing, file, "{ }\n", 4242), /EIO/);
    assert.deepEqual(fs.readdirSync(dir).sort(), [".keys.json.4242.tmp", "keys.json", "theirs.json"], "only the file this run made is gone");
    replaceFile(fs, file, "{ }\n", 4242);
    assert.equal(fs.readFileSync(file, "utf8"), "{ }\n");
    assert.equal(fs.readFileSync(theirs, "utf8"), "theirs\n");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a version is new enough from 0.1.19 on, the first whose main has the sheet", () => {
  for (const version of ["0.1.19", "0.1.21", "0.2.0", "1.0", "0.1.19-beta", "0.1.20.3"]) assert.equal(atLeast(version, "0.1.19"), true, version);
  for (const version of ["0.1.18", "0.1.17", "0.1", "", "v0.1.21", "nothing"]) assert.equal(atLeast(version, "0.1.19"), false, version);
});

// What a look note is made of: Herdr's look problems only. A broken theme file's part ends
// in serde's tail as a refusal does; a part of any other form keeps the whole a refusal.
test("a look note is only Herdr's look problems", () => {
  for (const [reason, look] of [
    ["font_size 100 is outside 6..72", true],
    ["font_weight_bold 950 is outside 100..900", true],
    ["minimum_contrast 0 is outside 1..21", true],
    ['colors.k-check: "nothex" is not #rrggbb or #rrggbbaa', true],
    ['colors.accent: "#000; #fff" is not #rrggbb or #rrggbbaa', true],
    ['colors.accent: "a\\"; b" is not #rrggbb or #rrggbbaa; font_size 5 is outside 6..72', true],
    ['colors.accent: "a; b" is not #rrggbb or #rrggbbaa; expected value at line 1 column 1', false],
    ['colors.accent: "a; b is not #rrggbb or #rrggbbaa', false],
    ['theme "gone" is not one of light, dark and there is no themes/gone.json; themes/mine.json: expected value at line 1 column 1', true],
    ["expected value at line 1 column 1", false],
    ["missing field `type` at line 4 column 3", false],
    ["font_size 5 is outside 6..72; unknown field `x` at line 3 column 5", false],
    ["", false],
  ]) assert.equal(lookProblem(reason), look, reason);
});

test("old mods are put away under the time, as a folder name", () => {
  assert.equal(stamp(new Date("2026-12-10T09:41:07.123Z")), "2026-12-10T09-41-07Z");
});

// ---- install, against a stand-in repository, app home and herdr-app

const put = (file, data) => {
  fs.mkdirSync(file.slice(0, file.lastIndexOf("/")), { recursive: true });
  fs.writeFileSync(file, data);
};
const readJSON = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
// Every file under dir, in subfolders too, hidden ones included.
const names = (dir, rel = "") => (fs.existsSync(`${dir}/${rel}`) ? fs.readdirSync(`${dir}/${rel}`, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? names(dir, `${rel}${e.name}/`) : [`${rel}${e.name}`])).sort() : []);
// Every file with its bytes: what "nothing was changed" is checked against.
const snapshot = (dir) => Object.fromEntries(names(dir).map((n) => [n, fs.readFileSync(`${dir}/${n}`, "utf8")]));
// Every entry under dir, links as links and folders as folders, with what each file holds:
// what "nothing was changed there" is checked against where links are in play.
const entries = (dir) => {
  const out = {};
  const walk = (rel) => {
    for (const e of fs.readdirSync(rel ? `${dir}/${rel}` : dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name, p = `${dir}/${r}`;
      if (e.isSymbolicLink()) out[r] = `-> ${fs.readlinkSync(p)}`;
      else if (e.isDirectory()) { out[r] = "<dir>"; walk(r); }
      else out[r] = fs.readFileSync(p, "utf8");
    }
  };
  if (fs.existsSync(dir)) walk("");
  return out;
};

// The parts of Herdr's shipped `main` (0.1.19 and later) the transform needs.
const main = () => ({
  id: "root", type: "row", children: [
    { id: "work", type: "column", resizable: false, children: [
      { id: "tabs", type: "block", size: { px: 46 }, content: { mod: "sheet-tabs" } },
      { id: "work-body", type: "row", resizable: false, children: [
        { id: "sheet-left-margin", type: "row", size: { px: 8 }, hidden: true, children: [] },
        { id: "sheet", type: "row", children: [
          { id: "main", type: "block", content: { tab: "active" } },
          { id: "panel", type: "column", hidden: true, children: [
            { id: "panel-body", type: "stack", children: [
              { id: "files", type: "block", content: { mod: "files", props: { bare: true } } },
              { id: "changes", type: "block", content: { mod: "changes", props: { bare: true } } },
            ] },
          ] },
        ] },
        { id: "sheet-right-margin", type: "row", size: { px: 8 }, children: [] },
      ] },
      { id: "work-bottom", type: "row", size: { px: 8 }, children: [] },
    ] },
  ],
});

// The mods' files as installed: each mod without its tests, its mark among them.
const INSTALLED = [MAIN_MARK.file, "core/app/machine.js", "gpui-kit.d.ts", "icons/x.svg", "link.js", "main.js", "mod.json"].sort();
const LAUNCHED = ["main.js", "mod.json", LAUNCHER_MARK.file].sort();

// A repository (here) with both mods (modules in subfolders, tests, their marks and the file
// herdr-app check writes) and the repository's keys.json, and an app home Herdr has opened
// once: its main layout and its keys.json are there.
const withSetup = (fn, { mainLayout = main(), keys = { global: { "alt-1": "space.select:1" } } } = {}) => {
  const dir = fs.realpathSync(tempDir("workbench-install-"));
  try {
    const here = `${dir}/repo`, home = `${dir}/home`;
    const source = `${here}/mods/workbench`, launcherSource = `${here}/mods/workbench-commit`;
    put(`${source}/main.js`, "export default 1;\n");
    put(`${source}/link.js`, "export default 2;\n");
    put(`${source}/mod.json`, "{}\n");
    put(`${source}/gpui-kit.d.ts`, "declare module 'gpui-kit';\n");
    put(`${source}/${MAIN_MARK.file}`, `${MAIN_MARK.line}\n`);
    put(`${source}/core/app/machine.js`, "export const machine = 1;\n");
    put(`${source}/core/app/machine.test.mjs`, "the test of machine.js\n");
    put(`${source}/layers.test.mjs`, "the layer test\n");
    put(`${source}/icons/x.svg`, "<svg/>\n");
    put(`${launcherSource}/main.js`, "export default 3;\n");
    put(`${launcherSource}/mod.json`, "{}\n");
    put(`${launcherSource}/${LAUNCHER_MARK.file}`, `${LAUNCHER_MARK.line}\n`);
    put(`${launcherSource}/pick-main.test.mjs`, "its test\n");
    put(`${here}/keys.json`, JSON.stringify(REPO_KEYS, null, 2) + "\n");
    if (mainLayout) put(`${home}/layouts/main.json`, JSON.stringify(mainLayout, null, 2) + "\n");
    if (keys) put(`${home}/keys.json`, JSON.stringify(keys, null, 2) + "\n");
    fn({ dir, here, home, source, launcherSource, mod: `${home}/mods/workbench`, launcher: `${home}/mods/workbench-commit`, layout: `${home}/layouts/workbench.json`, router: `${dir}/Side Viewer Router.app` });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

// A stand-in for herdr-app: answers --version, status, check and the two layout commands as
// Herdr does and records each call with how its output was to be shown. layout.clone copies
// the layout and the clicks Herdr saved for it, and notes where it came from. refuse: why
// layout.switch doesn't apply the layout, said as Herdr says it, in status's errors and
// (unless errorFile is false) in the app home's layout.error. errors: status's errors before
// that. readable: false makes reading status fail.
const fakeHerdr = (home, { version = "herdr-app 0.1.21\n", missing = false, running = true, check = {}, refuse = null, errorFile = true, errors = [], readable = true } = {}) => {
  const calls = [];
  let refused = null;
  const answer = (code, stdout = "") => ({ code, stdout, missing: false });
  const herdr = (args, output) => {
    calls.push(`${args.join(" ")} [${output}]`);
    if (missing) return { code: 127, stdout: "", missing: true };
    if (args[0] === "--version") return answer(0, version);
    if (args[0] === "status" && output === "captured") {
      return readable ? answer(0, JSON.stringify({ layout: "workbench", errors: [...errors, ...(refused ? [refused] : [])] })) : answer(1);
    }
    if (args[0] === "status") return answer(running ? 0 : 1);
    if (args[0] === "check") return answer(check[args[1].split("/").at(-1)] ?? 0);
    if (args[1] === "layout.clone") {
      const { name, as } = JSON.parse(args[2]);
      fs.writeFileSync(`${home}/layouts/${as}.json`, JSON.stringify({ ...readJSON(`${home}/layouts/${name}.json`), cloned_from: { name, version: "0.1.21" } }));
      const state = `${home}/layouts/.state/${name}.json`;
      if (fs.existsSync(state)) fs.copyFileSync(state, `${home}/layouts/.state/${as}.json`);
      return answer(0);
    }
    if (args[1] === "layout.switch") {
      if (refuse) {
        refused = `layouts/workbench.json was not applied: ${refuse}`;
        if (errorFile) fs.writeFileSync(`${home}/layout.error`, refused);
      }
      return answer(0);
    }
    return answer(2);
  };
  return { herdr, calls };
};

const NOW = new Date("2026-12-10T09:41:07.123Z");
const run = (paths, herdr, { useFs = fs, platform = "darwin", removeOld = false } = {}) => {
  const out = [], err = [];
  const code = install({
    fs: useFs, herdr, platform, here: paths.here, home: paths.home, router: paths.router, pid: 4242, now: NOW, removeOld,
    log: (l) => out.push(l), warn: (l) => err.push(l),
  });
  return { code, out, err };
};
const runOk = (paths, options = {}) => {
  const fake = fakeHerdr(paths.home, options.herdr);
  const r = run(paths, fake.herdr, options);
  assert.equal(r.code, 0, [...r.out, ...r.err].join("\n"));
  return { ...r, calls: fake.calls };
};

// fs with each write, rename, link and removal recorded in order, as "op path-from-root".
const spyFs = (root, ops) => {
  const rel = (p) => p.slice(root.length + 1);
  return {
    ...fs,
    writeFileSync: (p, ...a) => { ops.push(`write ${rel(p)}`); return fs.writeFileSync(p, ...a); },
    renameSync: (a, b) => { ops.push(`rename ${rel(b)}`); return fs.renameSync(a, b); },
    linkSync: (a, b) => { ops.push(`link ${rel(b)}`); return fs.linkSync(a, b); },
    rmSync: (p, ...a) => { ops.push(`rm ${rel(p)}`); return fs.rmSync(p, ...a); },
    unlinkSync: (p) => { ops.push(`unlink ${rel(p)}`); return fs.unlinkSync(p); },
  };
};

// The blocks' mods in a layout file.
const modsIn = (layout) => {
  const out = new Set();
  const walk = (node) => {
    if (typeof node?.content?.mod === "string") out.add(node.content.mod);
    if (node?.header) walk(node.header);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layout);
  return [...out].sort();
};

// The keys and the layout the git-tools installer left: in place, they're what moves over.
const GIT_TOOLS_KEYS = { "cmd-k": "mod.open:git-tools", "cmd-shift-g": "layout.toggle:git-log", "cmd-shift-v": "git-tools.vcs-ops" };
const addKeys = (paths, keys) => {
  const file = `${paths.home}/keys.json`;
  const current = fs.existsSync(file) ? readJSON(file) : {};
  for (const [section, binds] of Object.entries(keys)) current[section] = { ...current[section], ...binds };
  put(file, JSON.stringify(current, null, 2) + "\n");
};
// What the git-tools installer and mod left: the mod, the layout it built (its link_handlers
// and the clicks Herdr saved for it), the mod's files in the app home and its keys.
const oldGitTools = (paths, { handlers = null } = {}) => {
  put(`${paths.home}/mods/git-tools/main.js`, "the old git-tools\n");
  const layout = { ...toMainGit(main(), { mod: "git-tools" }).layout, cloned_from: { name: "main", version: "0.1.19" }, ...(handlers ? { link_handlers: handlers } : {}) };
  put(`${paths.home}/layouts/git-tools.json`, JSON.stringify(layout, null, 2) + "\n");
  put(`${paths.home}/layouts/.state/git-tools.json`, JSON.stringify({ [LOG_ID]: { hidden: false, size: { px: 500 } } }) + "\n");
  put(`${paths.home}/git-tools/settings.json`, '{"update":"rebase"}\n');
  put(`${paths.home}/git-tools/console.jsonl`, '{"command":"git status"}\n');
  put(`${paths.home}/git-tools/remote-saves/a.txt`, "scratch\n");
  addKeys(paths, { "layout:git-tools": GIT_TOOLS_KEYS });
};
// What the Side Viewer installer and mod left: the mod, its data, the cmd-o key, and its link
// handler in a personal layout, where Herdr put it.
const oldSideViewer = (paths) => {
  put(`${paths.home}/mods/side-viewer/main.js`, "the old side viewer\n");
  put(`${paths.home}/data/side-viewer/request.json`, "{}\n");
  put(`${paths.home}/layouts/mine.json`, JSON.stringify({ id: "root", type: "row", children: [], link_handlers: ["browser", "side-viewer"] }, null, 2) + "\n");
  addKeys(paths, { global: { "cmd-o": "mod.open:side-viewer" } });
};

// ---- a first install, then again

const FIRST_CALLS = (paths, from = "main") => [
  "--version [captured]",
  "status [quiet]",
  `check ${paths.source} [shown]`,
  `check ${paths.launcherSource} [shown]`,
  `do layout.clone {"name":"${from}","as":"workbench"} [errors]`,
  'do layout.switch {"name":"workbench"} [errors]',
  "status [captured]",
];
const KEY_LINES = (main = "workbench", launcher = "workbench-commit") => [
  `  cmd-o → "mod.open:${main}" (global)`,
  `  cmd-k → "mod.open:${launcher}" (layout:workbench)`,
  '  cmd-shift-g → "layout.toggle:git-log" (layout:workbench)',
  `  cmd-shift-v → "${main}.vcs-ops" (layout:workbench)`,
  `  cmd-shift-n → "${main}.new-worktree" (layout:workbench)`,
];

test("with no older install: checks Herdr and both mods, copies them, builds the layout, adds the keys", () => {
  withSetup((paths) => {
    const mainBefore = fs.readFileSync(`${paths.home}/layouts/main.json`, "utf8");
    const r = runOk(paths);
    assert.deepEqual(r.calls, FIRST_CALLS(paths));
    assert.deepEqual(names(paths.mod), INSTALLED, "the mod without its tests, subfolders included");
    assert.deepEqual(names(paths.launcher), LAUNCHED);
    assert.deepEqual(r.out, [
      "mods/workbench: 7 files updated, 0 already the same.",
      "mods/workbench-commit: 3 files updated, 0 already the same.",
      "Layout workbench is shown. cmd-shift-l switches layouts; Herdr's main is unchanged.",
      `Shortcut keys (${paths.home}/keys.json):`,
      ...KEY_LINES(),
      "",
      "Installed.",
    ]);
    assert.deepEqual(r.err, []);
    const layout = readJSON(paths.layout);
    assert.deepEqual(modsIn(layout), ["sheet-tabs", "workbench"]);
    assert.notEqual(JSON.stringify(layout).indexOf(`"id":"${LOG_ID}"`), -1, "the file is the built layout");
    assert.deepEqual(layout.cloned_from, { name: "main", version: "0.1.21" }, "what the clone left is kept");
    // Herdr adds a mod to a layout's link_handlers only the first time it sees the mod: one
    // seen in another layout before would never take cmd-clicks in this one.
    assert.deepEqual(layout.link_handlers, ["workbench"], "the clone gets the mod's link handler");
    assert.equal(fs.readFileSync(`${paths.home}/layouts/main.json`, "utf8"), mainBefore, "main is never written");
    assert.deepEqual(readJSON(`${paths.home}/keys.json`), { global: { "alt-1": "space.select:1", "cmd-o": "mod.open:workbench" }, "layout:workbench": REPO_KEYS["layout:workbench"] });
    assert.deepEqual(names(`${paths.home}/workbench`), [BUILT_LAYOUT], "the app folder holds only the note of the layout written");

    // Again: no second clone, only the layout file rewritten (to the same bytes), nothing else.
    const before = snapshot(paths.home), ops = [];
    const again = runOk(paths, { useFs: spyFs(paths.home, ops) });
    assert.deepEqual(again.calls, FIRST_CALLS(paths).filter((c) => !c.includes("layout.clone")));
    assert.deepEqual(ops.filter((op) => !/ layouts\/\.?workbench\.json\b/.test(op)), [], "only the layout and the file written beside it");
    assert.deepEqual(again.out.slice(0, 3), ["mods/workbench: 0 files updated, 7 already the same.", "mods/workbench-commit: 0 files updated, 3 already the same.", "Layout workbench is shown. cmd-shift-l switches layouts; Herdr's main is unchanged."]);
    assert.equal(again.out[4], '  cmd-o → "mod.open:workbench" (global): already there.');
    assert.deepEqual(snapshot(paths.home), before);
  });
});

// ---- carrying over the two mods Workbench replaces

test("git-tools only: its layout is cloned with its clicks, its settings and console copied, its keys and mod left", () => {
  withSetup((paths) => {
    oldGitTools(paths);
    const oldLayout = fs.readFileSync(`${paths.home}/layouts/git-tools.json`, "utf8");
    const r = runOk(paths);
    assert.deepEqual(r.calls, FIRST_CALLS(paths, "git-tools"));
    const layout = readJSON(paths.layout);
    assert.deepEqual(modsIn(layout), ["sheet-tabs", "workbench"], "rebuilt for the new mod");
    assert.deepEqual(layout.cloned_from, { name: "git-tools", version: "0.1.21" });
    assert.equal(fs.readFileSync(`${paths.home}/layouts/.state/workbench.json`, "utf8"), fs.readFileSync(`${paths.home}/layouts/.state/git-tools.json`, "utf8"), "the sizes and shown panels came with the clone");
    assert.equal(fs.readFileSync(`${paths.home}/layouts/git-tools.json`, "utf8"), oldLayout, "the old layout stays");
    for (const name of ["settings.json", "console.jsonl"]) {
      assert.equal(fs.readFileSync(`${paths.home}/workbench/${name}`, "utf8"), fs.readFileSync(`${paths.home}/git-tools/${name}`, "utf8"), name);
    }
    assert.deepEqual(names(`${paths.home}/workbench`), [BUILT_LAYOUT, "console.jsonl", "settings.json"], "scratch files stay behind");
    assert.equal(fs.existsSync(`${paths.home}/git-tools/settings.json`), true, "the old files stay");
    const keys = readJSON(`${paths.home}/keys.json`);
    assert.deepEqual(keys["layout:git-tools"], GIT_TOOLS_KEYS, "the old layout's keys stay");
    assert.deepEqual(keys["layout:workbench"], REPO_KEYS["layout:workbench"], "the old layout's cmd-k doesn't stop the new layout's");
    assert.equal(fs.readFileSync(`${paths.home}/mods/git-tools/main.js`, "utf8"), "the old git-tools\n");
    assert.deepEqual(r.out.slice(0, 4), [
      "git-tools/settings.json copied to workbench/settings.json.",
      "git-tools/console.jsonl copied to workbench/console.jsonl.",
      "mods/workbench: 7 files updated, 0 already the same.",
      "mods/workbench-commit: 3 files updated, 0 already the same.",
    ]);
    assert.equal(r.out[4], "Layout workbench was made from your git-tools layout, with its sizes and what it showed; git-tools stays as it was.");
    assert.deepEqual(r.out.slice(-5), [
      `Note: the mods Workbench replaces are still in ${paths.home}/mods and Herdr still runs them: git-tools.`,
      "  git-tools: the git-tools layout still shows it, with its old keys (layout:git-tools).",
      "  To move them out of mods/ (nothing is deleted): node install.mjs --remove-old",
      "",
      "Installed.",
    ]);
  });
});

test("Side Viewer only: its link handler and its cmd-o go to the new mod, its data stays", () => {
  withSetup((paths) => {
    oldSideViewer(paths);
    const r = runOk(paths);
    assert.deepEqual(r.calls, FIRST_CALLS(paths, "main"));
    assert.deepEqual(readJSON(`${paths.home}/layouts/mine.json`).link_handlers, ["browser", "workbench"]);
    assert.ok(r.out.includes(`${paths.home}/layouts/mine.json: link_handlers side-viewer → workbench`), r.out.join("\n"));
    assert.equal(readJSON(`${paths.home}/keys.json`).global["cmd-o"], "mod.open:workbench");
    const keyLines = r.out.slice(r.out.indexOf(`Shortcut keys (${paths.home}/keys.json):`) + 1, -2).filter((l) => l.startsWith("  "));
    assert.deepEqual(keyLines.slice(0, 2), ['  cmd-o was "mod.open:side-viewer" (global), an older install\'s: replaced.', '  cmd-o → "mod.open:workbench" (global)']);
    assert.equal(fs.readFileSync(`${paths.home}/data/side-viewer/request.json`, "utf8"), "{}\n", "Side Viewer's data is not touched");
    assert.deepEqual(names(`${paths.home}/workbench`), [BUILT_LAYOUT], "nothing of Side Viewer's goes to the app folder");
    assert.ok(r.out.includes(`Note: the mods Workbench replaces are still in ${paths.home}/mods and Herdr still runs them: side-viewer.`));
    assert.ok(r.out.includes("  side-viewer: in a layout whose link_handlers still name it, it takes cmd-clicks as well as workbench, and both may open the same file."));
  });
});

test("both: every layout's Side Viewer handler is the new mod's in its place, once", () => {
  withSetup((paths) => {
    oldGitTools(paths, { handlers: ["side-viewer", "browser"] });
    oldSideViewer(paths);
    const r = runOk(paths);
    assert.deepEqual(r.calls, FIRST_CALLS(paths, "git-tools"));
    assert.deepEqual(readJSON(paths.layout).link_handlers, ["workbench", "browser"], "the new layout, from the old one's list");
    assert.deepEqual(readJSON(`${paths.home}/layouts/git-tools.json`).link_handlers, ["workbench", "browser"], "the old layout is a personal one too");
    assert.deepEqual(readJSON(`${paths.home}/layouts/mine.json`).link_handlers, ["browser", "workbench"]);
    assert.ok(r.out.includes(`Note: the mods Workbench replaces are still in ${paths.home}/mods and Herdr still runs them: git-tools, side-viewer.`));
    assert.deepEqual(readJSON(`${paths.home}/keys.json`), {
      global: { "alt-1": "space.select:1", "cmd-o": "mod.open:workbench" },
      "layout:git-tools": GIT_TOOLS_KEYS,
      "layout:workbench": REPO_KEYS["layout:workbench"],
    });
  });
});

test("running again carries nothing over twice, and a handler Herdr added itself is kept once", () => {
  withSetup((paths) => {
    oldGitTools(paths, { handlers: ["side-viewer"] });
    oldSideViewer(paths);
    runOk(paths);
    const before = snapshot(paths.home);
    const again = runOk(paths);
    assert.deepEqual(snapshot(paths.home), before, "the same files with the same bytes");
    assert.equal(again.calls.some((c) => c.includes("layout.clone")), false);
    assert.equal(again.out.some((l) => / copied to |: link_handlers |replaced\./.test(l)), false, again.out.join("\n"));

    // Herdr adds a mod with link rules to a personal layout once by itself: a layout that has
    // both names keeps the new one at the old one's place.
    put(`${paths.home}/layouts/mine.json`, JSON.stringify({ id: "root", type: "row", children: [], link_handlers: ["side-viewer", "browser", "workbench"] }));
    runOk(paths);
    assert.deepEqual(readJSON(`${paths.home}/layouts/mine.json`).link_handlers, ["workbench", "browser"]);
  });
});

test("files the new mod already has in its app folder are never replaced", () => {
  withSetup((paths) => {
    oldGitTools(paths);
    put(`${paths.home}/workbench/settings.json`, '{"mine":true}\n');
    const r = runOk(paths);
    assert.equal(fs.readFileSync(`${paths.home}/workbench/settings.json`, "utf8"), '{"mine":true}\n');
    assert.equal(r.out.includes("git-tools/settings.json copied to workbench/settings.json."), false);
    assert.ok(r.out.includes("git-tools/console.jsonl copied to workbench/console.jsonl."));
  });
});

test("a cmd-o the person changed stays theirs, and they are told", () => {
  withSetup((paths) => {
    oldSideViewer(paths);
    addKeys(paths, { global: { "cmd-o": "mod.open:my-picker" } });
    const r = runOk(paths);
    assert.equal(readJSON(`${paths.home}/keys.json`).global["cmd-o"], "mod.open:my-picker");
    assert.ok(r.out.includes('  cmd-o is already "mod.open:my-picker" (global): left as it is. Bind "mod.open:workbench" to another key in global by hand.'), r.out.join("\n"));
  });
});

test("--remove-old moves the old mods under the new mod's app folder once all else is done and nothing names them", () => {
  withSetup((paths) => {
    oldGitTools(paths);
    oldSideViewer(paths);
    runOk(paths);
    // The person's move: the git-tools layout shows the old mod; its keys (layout:git-tools) go with it.
    fs.rmSync(`${paths.home}/layouts/git-tools.json`);
    const r = runOk(paths, { removeOld: true });
    const away = `${paths.home}/workbench/old-mods/2026-12-10T09-41-07Z`;
    assert.deepEqual(fs.readdirSync(`${paths.home}/mods`).sort(), ["workbench", "workbench-commit"]);
    assert.equal(fs.readFileSync(`${away}/git-tools/main.js`, "utf8"), "the old git-tools\n");
    assert.equal(fs.readFileSync(`${away}/side-viewer/main.js`, "utf8"), "the old side viewer\n");
    assert.deepEqual(r.out.slice(-4), [
      `mods/git-tools moved to ${away}/git-tools.`,
      `mods/side-viewer moved to ${away}/side-viewer.`,
      "",
      "Installed.",
    ]);
    assert.equal(r.out.some((l) => l.startsWith("Note: the mods Workbench replaces")), false);
    assert.equal(fs.existsSync(`${paths.home}/data/side-viewer/request.json`), true, "data stays where it is");
    const again = runOk(paths, { removeOld: true });
    assert.ok(again.out.includes("--remove-old: no older mod to move."));
  });
});

test("--remove-old that can't move a mod leaves it in mods/ and ends in an error", () => {
  withSetup((paths) => {
    oldSideViewer(paths);
    const failing = { ...fs, renameSync: (a, b) => { if (String(a).endsWith("/mods/side-viewer")) throw Object.assign(new Error("EXDEV: cross-device link not permitted"), { code: "EXDEV" }); return fs.renameSync(a, b); } };
    const r = run(paths, fakeHerdr(paths.home).herdr, { useFs: failing, removeOld: true });
    assert.equal(r.code, 1);
    assert.match(r.err.join("\n"), /^Cannot move .*\/mods\/side-viewer to .*EXDEV.* It stays in mods\/\.$/m);
    assert.equal(fs.existsSync(`${paths.home}/mods/side-viewer/main.js`), true);
    assert.equal(r.out.at(-1), "Installed, with the problems above.");
  });
});

// ---- the gallery's names

test("the gallery's copy as workbench-2, the launcher under its own name: both updated there, keys and layout by those names", () => {
  withSetup((paths) => {
    put(`${paths.home}/mods/workbench/main.js`, "someone else's mod\n");
    put(`${paths.home}/mods/workbench/mod.json`, "{}\n");
    put(`${paths.home}/mods/workbench-2/${MAIN_MARK.file}`, `${MAIN_MARK.line}\n`);
    put(`${paths.home}/mods/workbench-2/main.js`, "an older copy\n");
    put(`${paths.home}/mods/workbench-commit/${LAUNCHER_MARK.file}`, `${LAUNCHER_MARK.line}\n`);
    oldGitTools(paths);
    const theirs = entries(paths.mod);
    const r = runOk(paths);
    assert.deepEqual(entries(paths.mod), theirs, "the other mod is not touched");
    assert.deepEqual(names(`${paths.home}/mods/workbench-2`), INSTALLED);
    assert.deepEqual(names(paths.launcher), LAUNCHED);
    assert.deepEqual(r.out.slice(0, 5), [
      "mods/workbench holds another mod, so workbench installs as workbench-2.",
      "git-tools/settings.json copied to workbench/installed-as/workbench-2/settings.json.",
      "git-tools/console.jsonl copied to workbench/installed-as/workbench-2/console.jsonl.",
      "mods/workbench-2: 6 files updated, 1 already the same.",
      "mods/workbench-commit: 2 files updated, 1 already the same.",
    ]);
    assert.deepEqual(modsIn(readJSON(paths.layout)), ["sheet-tabs", "workbench-2"]);
    const keys = readJSON(`${paths.home}/keys.json`);
    assert.equal(keys.global["cmd-o"], "mod.open:workbench-2");
    assert.deepEqual(keys["layout:workbench"], { "cmd-k": "mod.open:workbench-commit", "cmd-shift-g": "layout.toggle:git-log", "cmd-shift-v": "workbench-2.vcs-ops", "cmd-shift-n": "workbench-2.new-worktree" });
  });
});

test("another mod named workbench and no copy of ours: installs as workbench-2 and leaves it", () => {
  withSetup((paths) => {
    put(`${paths.home}/mods/workbench/main.js`, "someone else's mod\n");
    const theirs = entries(paths.mod);
    const r = runOk(paths);
    assert.deepEqual(entries(paths.mod), theirs);
    assert.deepEqual(names(`${paths.home}/mods/workbench-2`), INSTALLED);
    assert.equal(r.out[0], "mods/workbench holds another mod, so workbench installs as workbench-2.");
    const again = runOk(paths);
    assert.equal(again.out[0], "mods/workbench holds another mod, so workbench installs as workbench-2.");
    assert.equal(again.out[1], "mods/workbench-2: 0 files updated, 7 already the same.");
  });
});

test("a folder of the mod's name holding only a file shaped like one written beside its place, for a place the mod hasn't, is another's", () => {
  withSetup((paths) => {
    put(`${paths.mod}/drafts/.notes.md.1324.tmp`, "the person's notes\n");
    const r = runOk(paths);
    assert.equal(fs.readFileSync(`${paths.mod}/drafts/.notes.md.1324.tmp`, "utf8"), "the person's notes\n");
    assert.deepEqual(names(`${paths.home}/mods/workbench-2`), INSTALLED);
    assert.equal(r.out[0], "mods/workbench holds another mod, so workbench installs as workbench-2.");
  });
});

test("the install name: a copy holding the mark first (lowest number), else the first free name", () => {
  const dir = fs.realpathSync(tempDir("workbench-names-"));
  try {
    const home = `${dir}/home`, mods = `${home}/mods`;
    assert.equal(installName(fs, home, "workbench", MAIN_MARK, [MAIN_MARK.file]), "workbench", "no mods folder yet");
    put(`${mods}/workbench/main.js`, "another mod\n");
    put(`${mods}/workbench-2/main.js`, "another mod\n");
    assert.equal(installName(fs, home, "workbench", MAIN_MARK, [MAIN_MARK.file]), "workbench-3");
    put(`${mods}/workbench-x/${MAIN_MARK.file}`, MAIN_MARK.line);
    put(`${mods}/workbench-07/${MAIN_MARK.file}`, MAIN_MARK.line);
    assert.equal(installName(fs, home, "workbench", MAIN_MARK, [MAIN_MARK.file]), "workbench-3", "only shipped and shipped-N count");
    put(`${mods}/workbench-10/${MAIN_MARK.file}`, MAIN_MARK.line);
    put(`${mods}/workbench-4/${MAIN_MARK.file}`, MAIN_MARK.line);
    assert.equal(installName(fs, home, "workbench", MAIN_MARK, [MAIN_MARK.file]), "workbench-4");
    assert.equal(installName(fs, home, "workbench-commit", LAUNCHER_MARK, [LAUNCHER_MARK.file]), "workbench-commit");
    put(`${mods}/workbench-commit/.pick-main.js.4242.tmp`, "a first copy's file, not renamed yet\n");
    assert.equal(installName(fs, home, "workbench-commit", LAUNCHER_MARK, [LAUNCHER_MARK.file]), "workbench-commit", "only this install's files beside their place: free");
    put(`${mods}/workbench-commit/sub/.x.js.4242-1.tmp`, "a first copy's file, not renamed yet\n");
    assert.equal(installName(fs, home, "workbench-commit", LAUNCHER_MARK, [LAUNCHER_MARK.file, "sub/x.js"]), "workbench-commit", "beside a file the mod has in a folder: free");
    assert.equal(installName(fs, home, "workbench-commit", LAUNCHER_MARK, [LAUNCHER_MARK.file, "x.js"]), "workbench-commit-2", "beside a place the mod has in another folder: another's");
    put(`${mods}/workbench-commit/drafts/.notes.md.1324.tmp`, "someone's draft\n");
    assert.equal(installName(fs, home, "workbench-commit", LAUNCHER_MARK, [LAUNCHER_MARK.file, "sub/x.js"]), "workbench-commit-2", "the shape of a file beside its place, for a place the mod doesn't have: another's");
    fs.rmSync(`${mods}/workbench-commit/drafts`, { recursive: true });
    fs.rmSync(`${mods}/workbench-commit/sub`, { recursive: true });
    put(`${mods}/workbench-commit/.notes`, "someone's\n");
    assert.equal(installName(fs, home, "workbench-commit", LAUNCHER_MARK, [LAUNCHER_MARK.file]), "workbench-commit-2", "anything else there: another's");
    fs.symlinkSync(`${dir}/elsewhere`, `${mods}/workbench-3`);
    assert.equal(installName(fs, home, "workbench", MAIN_MARK, [MAIN_MARK.file]), "workbench-3", "a link is the mod's place, for installPlace to refuse");
    const failing = { ...fs, readFileSync: (p, ...a) => { if (String(p).includes("/workbench-4/")) throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" }); return fs.readFileSync(p, ...a); } };
    fs.unlinkSync(`${mods}/workbench-3`);
    assert.throws(() => installName(failing, home, "workbench", MAIN_MARK, [MAIN_MARK.file]), /EACCES/, "a mark that can't be read is not read as absent");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("layouts: Herdr's own and those skipped are never written, one that isn't JSON is named, a link stays a link", () => {
  const dir = fs.realpathSync(tempDir("workbench-layouts-"));
  try {
    const home = `${dir}/home`, layouts = `${home}/layouts`;
    const shipped = JSON.stringify({ link_handlers: ["side-viewer"] });
    put(`${layouts}/main.json`, shipped);
    put(`${layouts}/win98.json`, shipped);
    put(`${layouts}/workbench.json`, shipped);
    put(`${layouts}/broken.json`, "{ not json");
    put(`${layouts}/none.json`, JSON.stringify({ id: "root" }));
    put(`${layouts}/other.json`, JSON.stringify({ link_handlers: ["browser"] }));
    put(`${layouts}/twice.json`, JSON.stringify({ id: "root", link_handlers: ["browser", "browser"] }));
    put(`${dir}/dotfiles/linked.json`, JSON.stringify({ id: "x", link_handlers: ["side-viewer"] }));
    fs.symlinkSync(`${dir}/dotfiles/linked.json`, `${layouts}/linked.json`);
    put(`${layouts}/.state/mine.json`, shipped);
    const before = snapshot(layouts);
    const r = renameInLayouts(fs, home, ["workbench"], { "side-viewer": "workbench" }, 4242);
    assert.deepEqual(r.changed, [`${layouts}/linked.json`]);
    assert.equal(r.problems.length, 1);
    assert.match(r.problems[0], /broken\.json .*its link_handlers were left as they are\.$/);
    assert.equal(fs.lstatSync(`${layouts}/linked.json`).isSymbolicLink(), true);
    assert.deepEqual(readJSON(`${dir}/dotfiles/linked.json`), { id: "x", link_handlers: ["workbench"] });
    const after = snapshot(layouts);
    delete before["linked.json"];
    delete after["linked.json"];
    assert.deepEqual(after, before, "no other file written");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("an app file that appears while it is copied is not replaced, and nothing is left beside it", () => {
  const dir = fs.realpathSync(tempDir("workbench-carry-"));
  try {
    put(`${dir}/git-tools/settings.json`, "old\n");
    const racing = { ...fs, linkSync: (a, b) => { fs.writeFileSync(b, "the new mod's\n"); return fs.linkSync(a, b); } };
    const r = carryAppFiles(racing, dir, "workbench", 4242);
    assert.deepEqual(r, { lines: [], problems: [] });
    assert.equal(fs.readFileSync(`${dir}/workbench/settings.json`, "utf8"), "the new mod's\n");
    assert.deepEqual(fs.readdirSync(`${dir}/workbench`), ["settings.json"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---- what is the person's, kept

test("a workbench layout this install didn't build is copied out of layouts/ before it is rebuilt", () => {
  withSetup((paths) => {
    put(`${paths.home}/mods/workbench/main.js`, "someone else's mod\n");
    const theirs = JSON.stringify({ id: "root", type: "row", gap: 4, children: [{ id: "my-shell", type: "block", content: { mod: "workbench" } }] }, null, 2) + "\n";
    put(paths.layout, theirs);
    fs.chmodSync(paths.layout, 0o600);
    const r = runOk(paths);
    const away = `${paths.home}/workbench/installed-as/workbench-2/old-layouts/2026-12-10T09-41-07Z/workbench.json`;
    assert.equal(fs.readFileSync(away, "utf8"), theirs);
    assert.equal(fs.statSync(away).mode & 0o777, 0o600, "the copy keeps its permissions");
    assert.ok(r.out.includes(`layouts/workbench.json was not built by this install: copied to ${away} before it is rebuilt.`), r.out.join("\n"));
    assert.deepEqual(modsIn(readJSON(paths.layout)), ["sheet-tabs", "workbench-2"]);
    assert.deepEqual(readJSON(paths.layout).link_handlers, ["workbench-2"], "never the mod's before: it gets its handler");
    const again = runOk(paths);
    assert.equal(again.out.some((l) => l.includes("not built by this install")), false, "the rebuilt one is this install's");
    assert.deepEqual(fs.readdirSync(`${paths.home}/workbench/installed-as/workbench-2/old-layouts`), ["2026-12-10T09-41-07Z"]);
  });
});

test("a workbench layout that is JSON but no layout object is copied aside before it is rebuilt", () => {
  withSetup((paths) => {
    const theirs = JSON.stringify([{ id: "my-shell", type: "block", content: { tab: "active" } }], null, 2) + "\n";
    put(paths.layout, theirs);
    const r = runOk(paths);
    const away = `${paths.home}/workbench/old-layouts/2026-12-10T09-41-07Z/workbench.json`;
    assert.equal(fs.readFileSync(away, "utf8"), theirs);
    assert.ok(r.out.includes(`layouts/workbench.json was not built by this install: copied to ${away} before it is rebuilt.`), r.out.join("\n"));
    assert.equal(Array.isArray(readJSON(paths.layout)), false);
  });
});

// Showing this mod or git-tools doesn't make a layout this install's: only the text it wrote does.
test("a workbench layout this install didn't write is copied aside and gets the handler, whatever mods it shows", () => {
  for (const mod of ["git-tools", "workbench"]) {
    withSetup((paths) => {
      const theirs = JSON.stringify({ ...main(), children: [...main().children, { id: "my-shell", type: "block", content: { mod } }] }, null, 2) + "\n";
      put(paths.layout, theirs);
      const r = runOk(paths);
      const away = `${paths.home}/workbench/old-layouts/2026-12-10T09-41-07Z/workbench.json`;
      assert.equal(fs.readFileSync(away, "utf8"), theirs, mod);
      assert.ok(r.out.includes(`layouts/workbench.json was not built by this install: copied to ${away} before it is rebuilt.`), r.out.join("\n"));
      assert.deepEqual(readJSON(paths.layout).link_handlers, ["workbench"], mod);
      const again = runOk(paths);
      assert.equal(again.out.some((l) => l.includes("not built by this install")), false, "the rebuilt one is this install's");
    });
  }
  withSetup((paths) => {
    runOk(paths);
    const edited = readJSON(paths.layout);
    edited.children.push({ id: "my-shell", type: "block", content: { tab: "active" } });
    const theirs = JSON.stringify(edited, null, 2) + "\n";
    put(paths.layout, theirs);
    runOk(paths);
    assert.equal(fs.readFileSync(`${paths.home}/workbench/old-layouts/2026-12-10T09-41-07Z/workbench.json`, "utf8"), theirs, "a block the person added to the built one");
  });
});

test("a note of the layout written that can't be written ends in an error, and the next run copies the layout aside", () => {
  withSetup((paths) => {
    const failing = { ...fs, renameSync: (a, b) => { if (String(b).endsWith(`/${BUILT_LAYOUT}`)) throw Object.assign(new Error("EROFS: read-only file system"), { code: "EROFS" }); return fs.renameSync(a, b); } };
    const r = run(paths, fakeHerdr(paths.home).herdr, { useFs: failing });
    assert.equal(r.code, 1);
    assert.match(r.err.join("\n"), /^Cannot write .*\/workbench\/built-layout\.sha256: EROFS.* The next run copies layouts\/workbench\.json aside before it rebuilds it\.$/m);
    assert.equal(r.out.at(-1), "Installed, with the problems above.");
    const built = fs.readFileSync(paths.layout, "utf8");
    runOk(paths);
    assert.equal(fs.readFileSync(`${paths.home}/workbench/old-layouts/2026-12-10T09-41-07Z/workbench.json`, "utf8"), built);
  });
});

test("a workbench layout of another's that can't be copied aside is not rebuilt", () => {
  withSetup((paths) => {
    // It shows this mod, which this run copies before it gets to the layout.
    const theirs = JSON.stringify({ id: "root", type: "row", children: [{ id: "mine", type: "block", content: { mod: "workbench" } }] }) + "\n";
    put(paths.layout, theirs);
    const failing = { ...fs, copyFileSync: () => { throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" }); } };
    const fake = fakeHerdr(paths.home);
    const r = run(paths, fake.herdr, { useFs: failing });
    assert.equal(r.code, 1);
    assert.equal(fs.readFileSync(paths.layout, "utf8"), theirs);
    assert.match(r.err.join("\n"), /^Cannot copy .*\/layouts\/workbench\.json to .*\/workbench\/old-layouts\/.*EACCES.* It was not rebuilt\.$/m);
    assert.equal(fake.calls.some((c) => c.includes("layout.")), false, "Herdr is not asked to clone or switch");
  });
});

test("a layout this install wrote and the person changed since is copied aside and keeps the list the person left", () => {
  withSetup((paths) => {
    runOk(paths);
    const edited = readJSON(paths.layout);
    edited.children.push({ id: "my-shell", type: "block", content: { tab: "active" } });
    const theirs = JSON.stringify({ ...edited, link_handlers: [] }, null, 2) + "\n";
    put(paths.layout, theirs);
    runOk(paths);
    assert.equal(fs.readFileSync(`${paths.home}/workbench/old-layouts/2026-12-10T09-41-07Z/workbench.json`, "utf8"), theirs);
    assert.deepEqual(readJSON(paths.layout).link_handlers, [], "taken out by the person: not put back");
  });
});

test("a layout this install clones gets the mod in its link_handlers; one it rebuilds keeps the list the person left", () => {
  withSetup((paths) => {
    put(`${paths.home}/mods/workbench/main.js`, "someone else's mod\n");
    runOk(paths);
    assert.deepEqual(readJSON(paths.layout).link_handlers, ["workbench-2"], "under the name it is installed as");
    put(paths.layout, JSON.stringify({ ...readJSON(paths.layout), link_handlers: ["browser"] }));
    runOk(paths);
    assert.deepEqual(readJSON(paths.layout).link_handlers, ["browser"], "taken out by the person: not put back");
    assert.equal(fs.existsSync(`${paths.home}/workbench/installed-as/workbench-2/old-layouts`), false, "a list Herdr or the person changed is carried over, not copied aside");
  });
});

test("a first install that failed before its first file is taken up again by the next run", () => {
  withSetup((paths) => {
    const full = { ...fs, writeFileSync: (p, ...a) => { if (String(p).includes("/mods/workbench/")) throw Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" }); return fs.writeFileSync(p, ...a); } };
    const first = run(paths, fakeHerdr(paths.home).herdr, { useFs: full });
    assert.equal(first.code, 1);
    assert.equal(fs.statSync(paths.mod).isDirectory(), true, "the failed copy left its folders");
    assert.deepEqual(names(paths.mod), [], "and no file");
    runOk(paths);
    assert.deepEqual(fs.readdirSync(`${paths.home}/mods`).sort(), ["workbench", "workbench-commit"]);
    assert.deepEqual(names(paths.mod), INSTALLED);
    assert.equal(readJSON(`${paths.home}/keys.json`).global["cmd-o"], "mod.open:workbench");
  });
});

test("a first install that failed between its renames left the mark first, so the next run takes it up", () => {
  withSetup((paths) => {
    let renames = 0;
    const failing = { ...fs, renameSync: (a, b) => {
      if (String(b).includes("/mods/workbench-commit/") && ++renames === 2) throw Object.assign(new Error("EIO: i/o error"), { code: "EIO" });
      return fs.renameSync(a, b);
    } };
    const first = run(paths, fakeHerdr(paths.home).herdr, { useFs: failing });
    assert.equal(first.code, 1);
    assert.deepEqual(names(paths.launcher), [LAUNCHER_MARK.file], "the mark is the first file in place");
    runOk(paths);
    assert.deepEqual(fs.readdirSync(`${paths.home}/mods`).sort(), ["workbench", "workbench-commit"]);
    assert.deepEqual(names(paths.launcher), LAUNCHED);
  });
});

// A first install the process stops in (killed, the machine off) at a write or a rename of the
// copy: install.mjs in a child that ends itself there, with exit 75, then a run to completion.
const stopIn = (paths, folder, op, nth) => {
  const script = `${paths.dir}/stop.mjs`;
  put(script, [
    'import fs from "node:fs";',
    `import { install } from ${JSON.stringify(new URL("./install.mjs", import.meta.url).href)};`,
    "const [home, here, folder, op, nth] = process.argv.slice(2);",
    "let seen = 0;",
    "const stop = (p) => { if (String(p).includes(`/mods/${folder}/`) && ++seen === Number(nth)) process.exit(75); };",
    "const cut = { ...fs,",
    "  writeFileSync: (p, ...a) => { fs.writeFileSync(p, ...a); if (op === 'write') stop(p); },",
    "  renameSync: (a, b) => { fs.renameSync(a, b); if (op === 'rename') stop(b); },",
    "};",
    "const herdr = (args) => ({ code: 0, stdout: args[0] === '--version' ? 'herdr-app 0.1.21' : '{\"errors\":[]}', missing: false });",
    "process.exitCode = install({ fs: cut, herdr, platform: 'darwin', here, home, router: `${home}/router`, pid: process.pid, log: () => {}, warn: () => {} });",
    "",
  ].join("\n"));
  return spawnSync(process.execPath, [script, paths.home, paths.here, folder, op, String(nth)], { encoding: "utf8" });
};

test("a first install stopped at any write or rename of its copy is taken up again under the same names", () => {
  for (const [folder, op, nth] of [["workbench", "write", 1], ["workbench", "write", 3], ["workbench", "rename", 1], ["workbench-commit", "write", 1]]) {
    withSetup((paths) => {
      const stopped = stopIn(paths, folder, op, nth);
      const at = `${folder} ${op} ${nth}`;
      assert.equal(stopped.status, 75, `${at}: ${stopped.stdout}${stopped.stderr}`);
      runOk(paths);
      assert.deepEqual(fs.readdirSync(`${paths.home}/mods`).sort(), ["workbench", "workbench-commit"], at);
      assert.deepEqual(names(paths.mod), INSTALLED, at);
      assert.deepEqual(names(paths.launcher), LAUNCHED, at);
      assert.equal(readJSON(`${paths.home}/keys.json`).global["cmd-o"], "mod.open:workbench", at);
    });
  }
});

test("--remove-old leaves an old mod a key or a layout still names, says where, and ends in an error", () => {
  withSetup((paths) => {
    oldGitTools(paths);
    oldSideViewer(paths);
    // cmd-o is the terminal's: the old Side Viewer's global cmd-o can't give way, so it stays.
    addKeys(paths, { terminal: { "cmd-o": "terminal" } });
    const r = run(paths, fakeHerdr(paths.home).herdr, { removeOld: true });
    assert.equal(r.code, 1);
    assert.deepEqual(fs.readdirSync(`${paths.home}/mods`).sort(), ["git-tools", "side-viewer", "workbench", "workbench-commit"]);
    const err = r.err.join("\n");
    assert.ok(err.includes([
      "mods/git-tools stays in mods/: these still name it:",
      '  layouts/git-tools.json: its blocks',
      '  keys.json: "cmd-k" in "layout:git-tools" → "mod.open:git-tools"',
      '  keys.json: "cmd-shift-v" in "layout:git-tools" → "git-tools.vcs-ops"',
    ].join("\n")), err);
    assert.ok(err.includes([
      "mods/side-viewer stays in mods/: these still name it:",
      '  keys.json: "cmd-o" in "global" → "mod.open:side-viewer"',
    ].join("\n")), err);
    assert.equal(r.out.at(-1), "Installed, with the problems above.");
  });
});

test("--remove-old leaves an old mod a personal layout's link_handlers still name after a write that failed", () => {
  withSetup((paths) => {
    oldSideViewer(paths);
    const failing = { ...fs, renameSync: (a, b) => { if (String(b).endsWith("/layouts/mine.json")) throw Object.assign(new Error("EROFS: read-only file system"), { code: "EROFS" }); return fs.renameSync(a, b); } };
    const r = run(paths, fakeHerdr(paths.home).herdr, { useFs: failing, removeOld: true });
    assert.equal(r.code, 1);
    assert.equal(fs.existsSync(`${paths.home}/mods/side-viewer/main.js`), true);
    assert.ok(r.err.join("\n").includes("mods/side-viewer stays in mods/: these still name it:\n  layouts/mine.json: link_handlers"), r.err.join("\n"));
  });
});

// Herdr's AGENTS.md ("Keys"): an object action names an app command and its arguments.
test("--remove-old leaves an old mod a key opens with the object form of mod.open", () => {
  withSetup((paths) => {
    oldSideViewer(paths);
    fs.rmSync(`${paths.home}/layouts/mine.json`);
    const opens = { command: "mod.open", args: { name: "side-viewer" } };
    addKeys(paths, { global: { "cmd-o": "mod.open:workbench", "alt-o": opens, "alt-p": { command: "mod.open", args: { name: "side-viewer-2" } } } });
    const r = run(paths, fakeHerdr(paths.home).herdr, { removeOld: true });
    assert.equal(r.code, 1);
    assert.equal(fs.existsSync(`${paths.home}/mods/side-viewer/main.js`), true);
    assert.ok(r.err.join("\n").includes(`mods/side-viewer stays in mods/: these still name it:\n  keys.json: "alt-o" in "global" → ${JSON.stringify(opens)}\n  Take`), r.err.join("\n"));
  });
});

test("a workbench layout that is a link stays a link, and the file it links to keeps its permissions", () => {
  withSetup((paths) => {
    runOk(paths);
    const real = `${paths.dir}/dotfiles/workbench.json`;
    put(real, JSON.stringify({ ...readJSON(paths.layout), link_handlers: ["side-viewer"] }));
    fs.chmodSync(real, 0o600);
    fs.rmSync(paths.layout);
    fs.symlinkSync(real, paths.layout);
    runOk(paths);
    assert.equal(fs.lstatSync(paths.layout).isSymbolicLink(), true);
    assert.deepEqual(readJSON(real).link_handlers, ["workbench"]);
    assert.equal(fs.statSync(real).mode & 0o777, 0o600);
    assert.deepEqual(fs.readdirSync(`${paths.dir}/dotfiles`), ["workbench.json"], "nothing left beside it");
  });
});

test("old app files that are links are copied from what they link to, with its permissions; one that can't be read is named", () => {
  const dir = fs.realpathSync(tempDir("workbench-carry-"));
  try {
    put(`${dir}/dotfiles/settings.json`, '{"update":"rebase"}\n');
    fs.chmodSync(`${dir}/dotfiles/settings.json`, 0o600);
    fs.mkdirSync(`${dir}/git-tools`);
    fs.symlinkSync(`${dir}/dotfiles/settings.json`, `${dir}/git-tools/settings.json`);
    fs.symlinkSync(`${dir}/dotfiles/missing.jsonl`, `${dir}/git-tools/console.jsonl`);
    const r = carryAppFiles(fs, dir, "workbench", 4242);
    assert.deepEqual(r.lines, ["git-tools/settings.json copied to workbench/settings.json."]);
    assert.equal(r.problems.length, 1);
    assert.match(r.problems[0], /^Cannot copy .*\/git-tools\/console\.jsonl \(a link to .*\/dotfiles\/missing\.jsonl\) to .*ENOENT/);
    assert.equal(fs.lstatSync(`${dir}/workbench/settings.json`).isFile(), true, "a file of its own, not a link");
    assert.equal(fs.readFileSync(`${dir}/workbench/settings.json`, "utf8"), '{"update":"rebase"}\n');
    assert.equal(fs.statSync(`${dir}/workbench/settings.json`).mode & 0o777, 0o600);
    assert.deepEqual(fs.readdirSync(`${dir}/workbench`), ["settings.json"]);

    // A plain file only its owner may read stays so in its copy.
    put(`${dir}/b/git-tools/console.jsonl`, "{}\n");
    fs.chmodSync(`${dir}/b/git-tools/console.jsonl`, 0o600);
    carryAppFiles(fs, `${dir}/b`, "workbench", 4242);
    assert.equal(fs.statSync(`${dir}/b/workbench/console.jsonl`).mode & 0o777, 0o600);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a link where a folder of the mod goes is replaced before anything under it is looked at: nothing outside is removed", () => {
  withSetup((paths) => {
    runOk(paths);
    // Outside the mod, a folder where the mod has a file under core/app.
    put(`${paths.dir}/outside/app/machine.js/keep.txt`, "keep\n");
    fs.rmSync(`${paths.mod}/core/app`, { recursive: true });
    fs.symlinkSync(`${paths.dir}/outside/app`, `${paths.mod}/core/app`);
    const before = entries(`${paths.dir}/outside`);
    runOk(paths);
    assert.deepEqual(entries(`${paths.dir}/outside`), before);
    assert.equal(fs.lstatSync(`${paths.mod}/core/app`).isDirectory(), true);
    assert.deepEqual(names(paths.mod), INSTALLED);
  });
});

test("a path the copy would write or remove that leads out of the mod stops it before anything there is removed", () => {
  withSetup((paths) => {
    runOk(paths);
    put(`${paths.dir}/outside/app/machine.js/keep.txt`, "keep\n");
    fs.rmSync(`${paths.mod}/core/app`, { recursive: true });
    const before = entries(`${paths.dir}/outside`);
    // A link swapped in right after the folder is made, as another program could.
    const swapping = { ...fs, mkdirSync: (p, o) => (p === `${paths.mod}/core/app` ? fs.symlinkSync(`${paths.dir}/outside/app`, p) : fs.mkdirSync(p, o)) };
    const r = run(paths, fakeHerdr(paths.home).herdr, { useFs: swapping });
    assert.equal(r.code, 1);
    assert.match(r.err.join("\n"), /^Cannot copy to .*\/mods\/workbench: .*core\/app\/machine\.js leads out of .*\/mods\/workbench\b/m);
    assert.deepEqual(entries(`${paths.dir}/outside`), before);
  });
});

// ---- stopping before anything is written

// Each check stops before anything is written; an older install stays as it was.
for (const [name, options, setup, err, out, calls] of [
  ["herdr-app not on PATH", { herdr: { missing: true } }, null,
    ["herdr-app not found on PATH: install the Herdr app (https://herdr.dev), then run this again. Nothing was changed."], [], ["--version [captured]"]],
  ["Herdr older than 0.1.19", { herdr: { version: "herdr-app 0.1.18\n" } }, null,
    ["Workbench needs Herdr 0.1.19 or newer; herdr-app says '0.1.18'. Update Herdr (Settings > Updates), then run this again. Nothing was changed."], [], ["--version [captured]"]],
  ["a herdr-app that prints no version", { herdr: { version: "" } }, null,
    ["Workbench needs Herdr 0.1.19 or newer; herdr-app says 'nothing'. Update Herdr (Settings > Updates), then run this again. Nothing was changed."], [], ["--version [captured]"]],
  ["no main layout yet", {}, (paths) => fs.rmSync(`${paths.home}/layouts/main.json`), [],
    (paths) => [`No ${paths.home}/layouts/main.json: open Herdr once so it writes its layouts, then run this again. Nothing was changed.`], ["--version [captured]"]],
  ["Herdr not running", { herdr: { running: false } }, null, [],
    ["Herdr isn't running (herdr-app status failed): open it, then run this again. Nothing was changed."], ["--version [captured]", "status [quiet]"]],
]) {
  test(`${name}: stops and changes nothing`, () => {
    withSetup((paths) => {
      oldGitTools(paths);
      oldSideViewer(paths);
      setup?.(paths);
      const before = snapshot(paths.home);
      const fake = fakeHerdr(paths.home, options.herdr);
      const r = run(paths, fake.herdr, { platform: options.platform });
      assert.equal(r.code, 1);
      assert.deepEqual(r.err, err);
      assert.deepEqual(r.out, typeof out === "function" ? out(paths) : out);
      assert.deepEqual(fake.calls, calls);
      assert.deepEqual(snapshot(paths.home), before);
    });
  });
}

// The main of Herdr 0.1.18 and before has no sheet; a main that isn't JSON can't be read.
test("a main layout this wasn't built for stops before Herdr is asked to change anything", () => {
  const old = main();
  const body = old.children[0].children[1];
  body.children = body.children[1].children;
  withSetup((paths) => {
    const before = snapshot(paths.home);
    const fake = fakeHerdr(paths.home);
    const r = run(paths, fake.herdr);
    assert.equal(r.code, 1);
    assert.equal(r.err.length, 1);
    assert.match(r.err[0], /main\.json is not shaped like the Herdr main layout this was built for: node `sheet`.* is missing from `work-body`.* update Herdr to 0\.1\.19 or later and run this again\.$/);
    assert.deepEqual(r.out, ["Nothing was changed."]);
    assert.deepEqual(fake.calls, ["--version [captured]"]);
    assert.deepEqual(snapshot(paths.home), before);
  }, { mainLayout: old });
  withSetup((paths) => {
    fs.writeFileSync(`${paths.home}/layouts/main.json`, "{ not json");
    const r = run(paths, fakeHerdr(paths.home).herdr);
    assert.equal(r.code, 1);
    assert.match(r.err[0], /^Cannot read .*main\.json: /);
    assert.deepEqual(r.out, ["Nothing was changed."]);
  });
});

for (const failing of ["workbench", "workbench-commit"]) {
  test(`a failed herdr-app check of ${failing} stops with its exit code and changes nothing`, () => {
    withSetup((paths) => {
      oldGitTools(paths);
      put(`${paths.mod}/old.js`, "an older install\n");
      const before = snapshot(paths.home);
      const fake = fakeHerdr(paths.home, { check: { [failing]: 3 } });
      const r = run(paths, fake.herdr);
      assert.equal(r.code, 3);
      assert.deepEqual(fake.calls, FIRST_CALLS(paths).slice(0, failing === "workbench" ? 3 : 4));
      assert.deepEqual([r.out, r.err], [["Nothing was changed."], []]);
      assert.deepEqual(snapshot(paths.home), before);
    });
  });
}

// ---- Herdr's answer to the layout

test("Herdr refuses the layout: its reason is shown and no key is added", () => {
  withSetup((paths) => {
    const keysBefore = fs.readFileSync(`${paths.home}/keys.json`, "utf8");
    const r = run(paths, fakeHerdr(paths.home, { refuse: "unknown variant `deck`, expected one of `row` at line 9 column 21\n" }).herdr);
    assert.equal(r.code, 1);
    assert.deepEqual(r.out.slice(-2), ["Herdr refused the new layout:", "unknown variant `deck`, expected one of `row` at line 9 column 21"]);
    assert.equal(fs.readFileSync(`${paths.home}/keys.json`, "utf8"), keysBefore);
  });
});

// The refusal said in status only (no layout.error), or in layout.error only (status not
// read): either one stops the install.
for (const [what, options] of [["status", { errorFile: false }], ["layout.error", { readable: false }]]) {
  test(`a refusal said in ${what} only stops the install`, () => {
    withSetup((paths) => {
      const r = run(paths, fakeHerdr(paths.home, { refuse: 'invalid type: string "top", expected struct Header at line 9 column 14\n', ...options }).herdr);
      assert.equal(r.code, 1);
      assert.deepEqual(r.out.slice(-2), ["Herdr refused the new layout:", 'invalid type: string "top", expected struct Header at line 9 column 14']);
    });
  });
}

test("Herdr's note on the look settings is a warning: the install goes on and adds the keys", () => {
  withSetup((paths) => {
    const reason = 'colors.accent: "#000; #fff" is not #rrggbb or #rrggbbaa; font_size 5 is outside 6..72';
    const r = run(paths, fakeHerdr(paths.home, { refuse: `${reason}\n` }).herdr);
    assert.equal(r.code, 0, r.out.join("\n"));
    assert.ok(r.out.includes("Layout workbench is shown. cmd-shift-l switches layouts; Herdr's main is unchanged."));
    assert.deepEqual(r.err, [
      "Herdr says a look setting is wrong (this install adds none):",
      reason,
      "Look in Herdr's settings.json and the theme it names, and in the look settings of layouts/main.json (theme, colors, font_size…), which this layout copies.",
      "Fix it there. Until then that note would also hide a refusal of this layout: if the Git panel doesn't show, run this again once it's fixed.",
    ]);
    assert.equal(readJSON(`${paths.home}/keys.json`)["layout:workbench"]["cmd-shift-g"], "layout.toggle:git-log");
  });
});

test("another layout's refusal, in status and left in layout.error, isn't this install's", () => {
  withSetup((paths) => {
    const other = "layouts/win98.json was not applied: unknown field\n";
    fs.writeFileSync(`${paths.home}/layout.error`, other);
    runOk(paths, { herdr: { errors: [other, "mod zz: reloading failed"] } });
  });
});

// ---- what a rebuild drops from the layout it replaces

test("parts another mod's install added are named once the rebuilt layout is written", () => {
  withSetup((paths) => {
    runOk(paths);
    const added = readJSON(paths.layout);
    added.children.push({ id: "notifier-watch", type: "block", size: { px: 0 }, content: { mod: "notifier", props: { role: "watch" } } });
    added.toast = "notifier";
    fs.writeFileSync(paths.layout, JSON.stringify(added, null, 2) + "\n");
    const r = runOk(paths);
    assert.deepEqual(r.err, [
      `${paths.layout} was rebuilt from main without these parts of the old file:`,
      "  node notifier-watch (mod notifier)",
      "  key toast",
      "If another mod's install added them, run that install again (notifier). If Herdr's main no longer has them, there is nothing to do.",
    ]);
    const written = readJSON(paths.layout);
    assert.equal(written.toast, undefined);
    assert.equal(written.children.some((c) => c.id === "notifier-watch"), false);
  });
});

// What another mod's install put in the layout stays while that mod is installed. Herdr's record
// of the mods it ships (installed.json) tells it from a part Herdr took out of main.
const HERDR_MODS = { files: { "main.js": "1" }, changes: { "main.js": "2" }, "sheet-tabs": { "main.js": "3" }, "old-part": { "main.js": "4" }, "layout:main": { json: "5" } };
const withOthers = (layout) => {
  const added = structuredClone(layout);
  added.children.push({ id: "notifier-watch", type: "block", size: { px: 0 }, content: { mod: "notifier", props: { role: "watch" } } });
  added.children.push({ id: "herdr-old", type: "block", content: { mod: "old-part" } });
  added.toast = "notifier";
  return added;
};
test("another installed mod's block and toast stay in the rebuilt layout, however often it is rebuilt", () => {
  withSetup((paths) => {
    put(`${paths.home}/installed.json`, JSON.stringify(HERDR_MODS));
    put(`${paths.home}/mods/notifier/main.js`, "its mod\n");
    put(`${paths.home}/mods/old-part/main.js`, "Herdr's\n");
    runOk(paths);
    const added = withOthers(readJSON(paths.layout));
    put(paths.layout, JSON.stringify(added, null, 2) + "\n");
    const r = runOk(paths);
    assert.deepEqual(r.err, [
      `${paths.layout} was rebuilt from main without these parts of the old file:`,
      "  node herdr-old (mod old-part)",
      "If another mod's install added them, run that install again (old-part). If Herdr's main no longer has them, there is nothing to do.",
    ]);
    const kept = readJSON(paths.layout);
    assert.equal(kept.toast, "notifier");
    assert.deepEqual(kept.children.map((c) => c.id), ["root", "status-bar", "notifier-watch"]);
    assert.deepEqual(kept.children[2], added.children[2]);
    const again = runOk(paths);
    assert.deepEqual(again.err, []);
    assert.equal(again.out.some((l) => l.includes("not built by this install")), false);
    assert.deepEqual(readJSON(paths.layout), kept);
    fs.rmSync(`${paths.home}/mods/notifier`, { recursive: true });
    assert.deepEqual(runOk(paths).err.slice(1, 3), ["  node notifier-watch (mod notifier)", "  key toast"], "a mod that is gone leaves nothing behind");
    assert.equal(readJSON(paths.layout).toast, undefined);
  });
});

test("another mod that has this one's name keeps its parts, and this one's own old blocks don't stay", () => {
  withSetup((paths) => {
    put(`${paths.home}/installed.json`, JSON.stringify(HERDR_MODS));
    put(`${paths.home}/mods/workbench/main.js`, "someone else's mod\n");
    runOk(paths);
    const added = readJSON(paths.layout);
    added.children.push({ id: "theirs", type: "block", content: { mod: "workbench" } }, { id: "ours-before", type: "block", content: { mod: "workbench-2" } });
    added.toast = "workbench";
    put(paths.layout, JSON.stringify(added));
    assert.deepEqual(runOk(paths).err.slice(1, -1), ["  node ours-before (mod workbench-2)"]);
    const kept = readJSON(paths.layout);
    assert.equal(kept.toast, "workbench");
    assert.deepEqual(kept.children.map((c) => c.id), ["root", "status-bar", "theirs"]);
  });
});

test("a mod folder or Herdr's record that can't be looked at stops the rebuild with the layout as it was", () => {
  for (const [op, unreadable] of [["statSync", "mods/notifier/main.js"], ["readFileSync", "installed.json"]]) {
    withSetup((paths) => {
      put(`${paths.home}/installed.json`, JSON.stringify(HERDR_MODS));
      put(`${paths.home}/mods/notifier/main.js`, "its mod\n");
      runOk(paths);
      const theirs = JSON.stringify(withOthers(readJSON(paths.layout)));
      put(paths.layout, theirs);
      const failing = { ...fs, [op]: (p, ...rest) => { if (String(p) === `${paths.home}/${unreadable}`) throw Object.assign(new Error("EIO: i/o error"), { code: "EIO" }); return fs[op](p, ...rest); } };
      const r = run(paths, fakeHerdr(paths.home).herdr, { useFs: failing });
      assert.equal(r.code, 1, unreadable);
      assert.match(r.err.join("\n"), /EIO: i\/o error\. .* is unchanged\.$/m);
      assert.equal(fs.readFileSync(paths.layout, "utf8"), theirs);
    });
  }
});

test("Herdr's record that can't be read stops a first install before Herdr clones a layout", () => {
  withSetup((paths) => {
    const failing = { ...fs, readFileSync: (p, ...rest) => { if (String(p).endsWith("/installed.json")) throw Object.assign(new Error("EIO: i/o error"), { code: "EIO" }); return fs.readFileSync(p, ...rest); } };
    const fake = fakeHerdr(paths.home);
    assert.equal(run(paths, fake.herdr, { useFs: failing }).code, 1);
    assert.equal(fake.calls.some((c) => c.includes("layout.")), false);
    assert.equal(fs.existsSync(paths.layout), false);
  });
});

test("a toast that names no mod with a view right in mods/ doesn't stay", () => {
  for (const toast of ["", ".", "..", "notifier/icons", "notifier"]) {
    withSetup((paths) => {
      put(`${paths.home}/installed.json`, JSON.stringify(HERDR_MODS));
      put(`${paths.home}/mods/notifier/icons/main.js`, "not a mod\n");
      put(`${paths.home}/mods/main.js`, "not a mod\n");
      runOk(paths);
      put(paths.layout, JSON.stringify({ ...readJSON(paths.layout), toast }));
      assert.ok(runOk(paths).err.includes("  key toast"), toast);
      assert.equal(readJSON(paths.layout).toast, undefined, toast);
    });
  }
});

test("without Herdr's record of its own mods nothing is kept, and what is dropped is named", () => {
  for (const record of [null, "not JSON", "[]"]) {
    withSetup((paths) => {
      if (record !== null) put(`${paths.home}/installed.json`, record);
      put(`${paths.home}/mods/notifier/main.js`, "its mod\n");
      runOk(paths);
      put(paths.layout, JSON.stringify(withOthers(readJSON(paths.layout))));
      const r = runOk(paths);
      assert.ok(r.err.includes("  node notifier-watch (mod notifier)") && r.err.includes("  key toast"), String(record));
      assert.equal(readJSON(paths.layout).toast, undefined);
    });
  }
});

test("a first install over Herdr's clone of a main with its picture, and one over carried-over fields, name nothing", () => {
  withSetup((paths) => {
    const first = runOk(paths);
    assert.deepEqual(first.err, []);
    const old = readJSON(paths.layout);
    fs.writeFileSync(paths.layout, JSON.stringify({ ...old, link_handlers: ["viewer"], cloned_from: { name: "main", version: "0.1.15" } }));
    assert.deepEqual(runOk(paths).err, []);
  }, { mainLayout: { ...main(), preview: "main.png" } });
});

test("a layout file that isn't JSON stops the install before it is written over", () => {
  withSetup((paths) => {
    runOk(paths);
    fs.writeFileSync(paths.layout, '{ "toast": "notifier",\n');
    const fake = fakeHerdr(paths.home);
    const r = run(paths, fake.herdr);
    assert.equal(r.code, 1);
    assert.equal(r.err.length, 1);
    assert.match(r.err[0], /^Cannot write .*workbench\.json: it isn't JSON .*The old file is unchanged\.$/);
    assert.equal(fs.readFileSync(paths.layout, "utf8"), '{ "toast": "notifier",\n');
    assert.equal(fake.calls.some((c) => c.includes("layout.switch")), false);
  });
  // One that can't be read stops the same way, and is not copied aside.
  withSetup((paths) => {
    runOk(paths);
    const before = fs.readFileSync(paths.layout, "utf8");
    const failing = { ...fs, readFileSync: (p, ...a) => { if (String(p) === paths.layout) throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" }); return fs.readFileSync(p, ...a); } };
    const fake = fakeHerdr(paths.home);
    const r = run(paths, fake.herdr, { useFs: failing });
    assert.equal(r.code, 1);
    assert.match(r.err.join("\n"), /^Cannot write .*workbench\.json: EACCES.*The old file is unchanged\.$/m);
    assert.equal(fs.readFileSync(paths.layout, "utf8"), before);
    assert.equal(fs.existsSync(`${paths.home}/workbench/old-layouts`), false);
    assert.equal(fake.calls.some((c) => c.includes("layout.switch")), false);
  });
});

// ---- the person's keys.json

test("without a keys.json none is made and the lines to add by hand are printed", () => {
  withSetup((paths) => {
    const r = runOk(paths);
    assert.deepEqual(r.out.slice(3, 7), [
      `Shortcut keys (${paths.home}/keys.json):`,
      "  No keys.json yet: once Herdr has written one, add by hand:",
      '    in "global": "cmd-o": "mod.open:workbench"',
      '    in "layout:workbench": "cmd-k": "mod.open:workbench-commit"',
    ]);
    assert.equal(fs.existsSync(`${paths.home}/keys.json`), false);
  }, { keys: null });
});

test("a keys.json that cannot be read is left as it is, the keys are printed, and the install ends in an error", () => {
  withSetup((paths) => {
    fs.mkdirSync(`${paths.home}/keys.json`);
    const r = run(paths, fakeHerdr(paths.home).herdr);
    assert.equal(r.code, 1);
    assert.equal(r.err.length, 1);
    assert.match(r.err[0], /EISDIR/);
    assert.deepEqual(r.out.slice(3), [
      `Shortcut keys (${paths.home}/keys.json):`,
      "keys.json was not changed.",
      "Add these keys to it by hand:",
      JSON.stringify(REPO_KEYS, null, 2),
      "",
      "Installed, with the problems above.",
    ]);
  }, { keys: null });
});

test("on Linux and Windows the same install has no Git button and no note on the router app, a macOS app", () => {
  const hasButton = (paths) => JSON.stringify(readJSON(paths.layout)).includes(`"id":"${BUTTON_ID}"`);
  withSetup((paths) => {
    runOk(paths, { platform: "darwin" });
    assert.equal(hasButton(paths), true, "macOS: the tab bar's Git button");
  });
  for (const platform of ["linux", "win32"]) {
    withSetup((paths) => {
      fs.mkdirSync(paths.router);
      const r = runOk(paths, { platform });
      assert.deepEqual(r.calls, FIRST_CALLS(paths), platform);
      assert.deepEqual(r.err, [], platform);
      assert.deepEqual(r.out.filter((l) => l.includes("router")), [], platform);
      assert.deepEqual(r.out.slice(-2), ["", "Installed."], platform);
      assert.equal(hasButton(paths), false, `${platform}: no Git button`);
      assert.notEqual(JSON.stringify(readJSON(paths.layout)).indexOf(`"id":"${LOG_ID}"`), -1, `${platform}: the Git panel is there`);
    });
  }
});

test("an older Side Viewer's router app gets a note on giving its extensions back", () => {
  withSetup((paths) => {
    fs.mkdirSync(paths.router);
    const r = runOk(paths);
    assert.deepEqual(r.out.slice(-5), [
      "Note: the router app of an older Side Viewer is still installed. Give its extensions back, then delete it:",
      `  "${paths.router}/Contents/MacOS/SideViewerRouter" --restore`,
      '  (README.md, "Upgrading from the router")',
      "",
      "Installed.",
    ]);
  });
});

// ---- how the mods are copied

test("only a changed file is written, and what the repository does not hold is removed after the writes", () => {
  withSetup((paths) => {
    runOk(paths);
    put(`${paths.source}/core/app/machine.js`, "export const machine = 2;\n");
    put(`${paths.source}/core/domain/rules.js`, "export const rules = 1;\n");
    // What an older version left: a module, a folder, and a test an older install copied.
    put(`${paths.mod}/old.js`, "old\n");
    put(`${paths.mod}/old-folder/x.js`, "old\n");
    put(`${paths.mod}/core/app/machine.test.mjs`, "old test\n");
    const ops = [];
    const r = runOk(paths, { useFs: spyFs(paths.home, ops) });
    assert.equal(r.out[0], "mods/workbench: 2 files updated, 6 already the same, 3 removed.");
    const copied = ops.filter((op) => op.includes("mods/workbench/"));
    assert.deepEqual(copied.slice(0, 4), [
      "write mods/workbench/core/app/.machine.js.4242.tmp",
      "write mods/workbench/core/domain/.rules.js.4242.tmp",
      "rename mods/workbench/core/app/machine.js",
      "rename mods/workbench/core/domain/rules.js",
    ]);
    assert.deepEqual(copied.slice(4).sort(), ["rm mods/workbench/core/app/machine.test.mjs", "rm mods/workbench/old-folder", "rm mods/workbench/old.js"]);
    assert.deepEqual(names(paths.mod), [...INSTALLED, "core/domain/rules.js"].sort());
  });
});

test("a write that fails leaves no half file and the installed mod as it was", () => {
  withSetup((paths) => {
    runOk(paths);
    put(`${paths.source}/main.js`, "export default 10;\n");
    put(`${paths.source}/link.js`, "export default 20;\n");
    put(`${paths.mod}/old.js`, "old\n");
    const before = snapshot(paths.home);
    let writes = 0;
    const failing = { ...fs, writeFileSync: (...a) => { if (++writes === 2) throw new Error("ENOSPC: no space left on device"); return fs.writeFileSync(...a); } };
    const fake = fakeHerdr(paths.home);
    const r = run(paths, fake.herdr, { useFs: failing });
    assert.equal(r.code, 1);
    assert.deepEqual(r.err, [`Cannot copy to ${paths.mod}: ENOSPC: no space left on device. Files already there are whole.`]);
    assert.deepEqual(snapshot(paths.home), before, "no temporary file, nothing removed");
    assert.equal(fake.calls.some((c) => c.includes("layout.")), false, "no layout is built");
  });
});

test("a link inside the installed mod is replaced or removed, never followed", () => {
  withSetup((paths) => {
    runOk(paths);
    put(`${paths.dir}/outside/app/machine.js`, "outside\n");
    put(`${paths.dir}/outside-main.js`, "export default 1;\n");
    fs.rmSync(`${paths.mod}/core`, { recursive: true });
    fs.symlinkSync(`${paths.dir}/outside`, `${paths.mod}/core`);
    fs.rmSync(`${paths.mod}/main.js`);
    fs.symlinkSync(`${paths.dir}/outside-main.js`, `${paths.mod}/main.js`);
    fs.symlinkSync(`${paths.dir}/outside`, `${paths.mod}/extra`);
    const outside = entries(`${paths.dir}/outside`);
    runOk(paths);
    assert.deepEqual(entries(`${paths.dir}/outside`), outside);
    assert.equal(fs.readFileSync(`${paths.dir}/outside-main.js`, "utf8"), "export default 1;\n");
    assert.equal(fs.lstatSync(`${paths.mod}/core`).isDirectory(), true);
    assert.equal(fs.lstatSync(`${paths.mod}/main.js`).isFile(), true);
    assert.equal(fs.existsSync(`${paths.mod}/extra`), false);
    assert.deepEqual(names(paths.mod), INSTALLED);
  });
});

test("a file already at a temporary name in the mod is neither written through nor cleaned up by a failed copy", () => {
  withSetup((paths) => {
    runOk(paths);
    put(`${paths.source}/main.js`, "export default 10;\n");
    put(`${paths.dir}/theirs.js`, "theirs\n");
    fs.symlinkSync(`${paths.dir}/theirs.js`, `${paths.mod}/.main.js.4242.tmp`);
    const failing = { ...fs, renameSync: () => { throw new Error("EIO: i/o error, rename"); } };
    const r = run(paths, fakeHerdr(paths.home).herdr, { useFs: failing });
    assert.equal(r.code, 1);
    assert.equal(fs.lstatSync(`${paths.mod}/.main.js.4242.tmp`).isSymbolicLink(), true, "not this run's to remove");
    assert.equal(fs.readFileSync(`${paths.dir}/theirs.js`, "utf8"), "theirs\n");
    assert.deepEqual(names(paths.mod).filter((n) => n.endsWith(".tmp")), [".main.js.4242.tmp"]);
    assert.equal(fs.readFileSync(`${paths.mod}/main.js`, "utf8"), "export default 1;\n");
  });
});

// macOS volumes are case-insensitive unless formatted otherwise; these tests need one that is.
const caseInsensitive = (() => {
  const dir = tempDir("workbench-case-");
  try { fs.writeFileSync(`${dir}/a`, ""); return fs.existsSync(`${dir}/A`); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})();

test("a file or folder whose name changes only in case is renamed, not removed", { skip: !caseInsensitive && "needs a case-insensitive volume" }, () => {
  withSetup((paths) => {
    runOk(paths);
    const recase = (from, to) => { fs.renameSync(from, `${from}.recase`); fs.renameSync(`${from}.recase`, to); };
    recase(`${paths.source}/icons/x.svg`, `${paths.source}/icons/X.svg`);
    recase(`${paths.source}/core/app`, `${paths.source}/core/App`);
    put(`${paths.source}/core/App/machine.js`, "export const machine = 2;\n");
    const r = runOk(paths);
    assert.deepEqual(names(paths.mod), [MAIN_MARK.file, "core/App/machine.js", "gpui-kit.d.ts", "icons/X.svg", "link.js", "main.js", "mod.json"].sort());
    assert.equal(r.out[0], "mods/workbench: 1 file updated, 6 already the same.");
  });
});

// The installed mod without what a person keeps beside it, as entries() lists it.
const installedLike = (paths) => Object.fromEntries(Object.entries(entries(paths.source)).filter(([n]) => !n.endsWith(".test.mjs")));

test("a file that became a folder and a folder that became a file are installed", () => {
  withSetup((paths) => {
    runOk(paths);
    put(`${paths.mod}/y`, "an older file\n");
    put(`${paths.mod}/z/module.js`, "an older module\n");
    put(`${paths.source}/y/module.js`, "export const y = 1;\n");
    put(`${paths.source}/z`, "a file now\n");
    runOk(paths);
    assert.deepEqual(entries(paths.mod), installedLike(paths));
    assert.equal(runOk(paths).out[0], "mods/workbench: 0 files updated, 9 already the same.");
  });
});

test("a copy that fails while an entry changes kind is finished by running again", () => {
  withSetup((paths) => {
    runOk(paths);
    put(`${paths.mod}/y`, "an older file\n");
    put(`${paths.mod}/z/module.js`, "an older module\n");
    put(`${paths.source}/y/module.js`, "export const y = 1;\n");
    put(`${paths.source}/z`, "a file now\n");
    const failing = { ...fs, writeFileSync: () => { throw new Error("ENOSPC: no space left on device"); } };
    assert.equal(run(paths, fakeHerdr(paths.home).herdr, { useFs: failing }).code, 1);
    runOk(paths);
    assert.deepEqual(entries(paths.mod), installedLike(paths));
  });
});

// ---- where the mods go: links and folders that overlap

const refusedUnchanged = (paths, r, pattern, before, where = paths.dir) => {
  assert.equal(r.code, 1);
  assert.deepEqual(r.out, ["Nothing was changed."]);
  assert.match(r.err.join("\n"), pattern);
  assert.deepEqual(entries(where), before);
};

test("a mod folder that is a link to this repository's mod stops before anything is written", () => {
  withSetup((paths) => {
    fs.mkdirSync(`${paths.home}/mods`);
    fs.symlinkSync(paths.source, paths.mod);
    const before = entries(paths.dir);
    const r = run(paths, fakeHerdr(paths.home).herdr);
    refusedUnchanged(paths, r, /is a link to this repository's mod/, before);
    assert.deepEqual(r.err, [`${paths.mod} is a link to this repository's mod (${paths.source}), so Herdr already runs the mod from there: nothing was copied. To install a copy instead, remove the link ${paths.mod} and run this again.`]);
  });
});

test("a mod folder that is a link to another folder stops and leaves that folder as it was", () => {
  withSetup((paths) => {
    put(`${paths.dir}/personal/notes.md`, "mine\n");
    fs.mkdirSync(`${paths.home}/mods`);
    fs.symlinkSync(`${paths.dir}/personal`, paths.launcher);
    const before = entries(paths.dir);
    const r = run(paths, fakeHerdr(paths.home).herdr);
    refusedUnchanged(paths, r, /is a link to .*\/personal: nothing was copied, as installing removes what the mod does not hold/, before);
  });
});

test("a mods folder that is a link to the repository's mods stops before anything is written", () => {
  withSetup((paths) => {
    fs.symlinkSync(`${paths.here}/mods`, `${paths.home}/mods`);
    const before = entries(paths.dir);
    refusedUnchanged(paths, run(paths, fakeHerdr(paths.home).herdr), /are the same folder or one holds the other: nothing was copied/, before);
  });
});

test("an app home inside the repository's mod stops before anything is written", () => {
  withSetup((paths) => {
    const home = `${paths.source}/home`;
    put(`${home}/layouts/main.json`, JSON.stringify(main()));
    const before = entries(paths.dir);
    refusedUnchanged(paths, run({ ...paths, home }, fakeHerdr(home).herdr), /are the same folder or one holds the other: nothing was copied/, before);
  });
});

test("a repository inside the installed mod stops before anything is written", () => {
  withSetup((paths) => {
    runOk(paths);
    const here = `${paths.mod}/repo`;
    fs.cpSync(paths.here, here, { recursive: true });
    const before = entries(paths.dir);
    refusedUnchanged(paths, run({ ...paths, here }, fakeHerdr(paths.home).herdr), /are the same folder or one holds the other: nothing was copied/, before);
  });
});

test("a mod folder that links to nothing names what it links to", () => {
  withSetup((paths) => {
    fs.mkdirSync(`${paths.home}/mods`);
    fs.symlinkSync(`${paths.dir}/nowhere`, paths.mod);
    const r = run(paths, fakeHerdr(paths.home).herdr);
    assert.equal(r.code, 1);
    assert.ok(r.err.join("\n").includes(`is a link to ${fs.readlinkSync(paths.mod)}:`), r.err.join("\n"));
  });
});

test("an app home whose mods links to itself stops with the check's error", () => {
  withSetup((paths) => {
    fs.symlinkSync(`${paths.home}/mods`, `${paths.home}/mods`);
    const r = run(paths, fakeHerdr(paths.home).herdr);
    assert.equal(r.code, 1);
    assert.match(r.err.join("\n"), /^Cannot check /);
    assert.deepEqual(r.out, ["Nothing was changed."]);
  });
});

test("a check that can't look (a disk error) stops instead of reading as no folder there", () => {
  withSetup((paths) => {
    const failing = { ...fs, statSync: (p, ...rest) => {
      if (String(p).toLowerCase().endsWith("/mods/workbench")) throw Object.assign(new Error("i/o error"), { code: "EIO" });
      return fs.statSync(p, ...rest);
    } };
    const r = run(paths, fakeHerdr(paths.home).herdr, { useFs: failing });
    assert.equal(r.code, 1);
    assert.match(r.err.join("\n"), /^Cannot check .*i\/o error/);
    assert.equal(fs.existsSync(paths.mod), false);
  });
});

// The data volume's second name for the same folders, on macOS.
const dataVolume = (p) => {
  const other = `/System/Volumes/Data${p}`;
  try { return fs.statSync(other).ino === fs.statSync(p).ino ? other : null; } catch { return null; }
};

test("the repository as the app home under the data volume's name stops before anything is written", { skip: !dataVolume(fs.realpathSync(tmpdir())) && "needs macOS's data volume" }, () => {
  withSetup((paths) => {
    put(`${paths.here}/layouts/main.json`, JSON.stringify(main()));
    const before = entries(paths.dir);
    refusedUnchanged(paths, run({ ...paths, home: dataVolume(paths.here) }, fakeHerdr(paths.here).herdr), /are the same folder or one holds the other: nothing was copied/, before);
  });
});

// A repository checked out at <home>/mods/Workbench is, on such a volume, what Herdr finds at
// mods/workbench: a folder without the mod's mark at its root, so the copy goes beside it.
test("a repository at the mod's place under its name in other case is left as it is", { skip: !caseInsensitive && "needs a case-insensitive volume" }, () => {
  withSetup((paths) => {
    const here = `${paths.home}/mods/Workbench`;
    fs.cpSync(paths.here, here, { recursive: true });
    const before = entries(here);
    const r = runOk({ ...paths, here });
    assert.equal(r.out[0], "mods/workbench holds another mod, so workbench installs as workbench-2.");
    assert.deepEqual(entries(here), before, "the repository's tests are still there");
    assert.deepEqual(names(`${paths.home}/mods/workbench-2`), INSTALLED);
  });
});

test("a mods path that is a file stops with a line on stderr", () => {
  withSetup((paths) => {
    put(`${paths.home}/mods`, "not a folder\n");
    const r = run(paths, fakeHerdr(paths.home).herdr);
    assert.equal(r.code, 1);
    assert.match(r.err.join("\n"), /^Cannot copy to /);
    assert.equal(fs.readFileSync(`${paths.home}/mods`, "utf8"), "not a folder\n");
  });
});

test("a mods folder that is a link to a folder of mods installs there and leaves the other mods", () => {
  withSetup((paths) => {
    put(`${paths.dir}/dotfiles/mods/other/main.js`, "another mod\n");
    fs.symlinkSync(`${paths.dir}/dotfiles/mods`, `${paths.home}/mods`);
    runOk(paths);
    assert.deepEqual(names(`${paths.dir}/dotfiles/mods/workbench`), INSTALLED);
    assert.deepEqual(names(`${paths.dir}/dotfiles/mods/workbench-commit`), LAUNCHED);
    assert.equal(fs.readFileSync(`${paths.dir}/dotfiles/mods/other/main.js`, "utf8"), "another mod\n");
  });
});

// ---- the script as people run it

// A herdr-app on PATH that answers like Herdr and records its calls: its clone copies main.
const posixOnly = { skip: process.platform === "win32" && "the stand-in herdr-app is a sh script" };
const cli = (paths, script, args = []) => {
  const bin = `${paths.dir}/bin`, calls = `${paths.dir}/calls`;
  put(`${bin}/herdr-app`, [
    "#!/bin/sh",
    'echo "$*" >> "$HERDR_FAKE_CALLS"',
    'case "$1" in',
    '  --version) echo "herdr-app 0.1.21" ;;',
    "  status) echo '{\"errors\":[]}' ;;",
    '  do) if [ "$2" = layout.clone ]; then cp "$HERDR_APP_HOME/layouts/main.json" "$HERDR_APP_HOME/layouts/workbench.json"; fi ;;',
    "esac",
    "",
  ].join("\n"));
  fs.chmodSync(`${bin}/herdr-app`, 0o755);
  const r = spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, HERDR_APP_HOME: paths.home, SIDE_VIEWER_ROUTER_APP: paths.router, HERDR_FAKE_CALLS: calls },
  });
  return { r, calls: fs.existsSync(calls) ? fs.readFileSync(calls, "utf8").trim().split("\n") : [] };
};

test("running install.mjs installs this repository's two mods into HERDR_APP_HOME", posixOnly, () => {
  withSetup((paths) => {
    const { r, calls } = cli(paths, `${REPO}/install.mjs`);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(calls, [
      "--version", "status", `check ${REPO}/mods/workbench`, `check ${REPO}/mods/workbench-commit`,
      'do layout.clone {"name":"main","as":"workbench"}', 'do layout.switch {"name":"workbench"}', "status",
    ]);
    assert.match(r.stdout, /\nInstalled\.\n$/);
    // What Herdr runs is each repository mod without its tests, every file byte for byte.
    for (const mod of ["workbench", "workbench-commit"]) {
      const source = `${REPO}/mods/${mod}`, installed = names(`${paths.home}/mods/${mod}`);
      const shipped = names(source).filter((n) => !n.endsWith(".test.mjs"));
      assert.deepEqual(installed, shipped, mod);
      for (const n of shipped) assert.ok(fs.readFileSync(`${paths.home}/mods/${mod}/${n}`).equals(fs.readFileSync(`${source}/${n}`)), n);
    }
    assert.deepEqual(readJSON(`${paths.home}/keys.json`), { global: { "alt-1": "space.select:1", "cmd-o": "mod.open:workbench" }, "layout:workbench": REPO_KEYS["layout:workbench"] });
  });
});

test("running install.mjs through a link to the repository installs too", posixOnly, () => {
  withSetup((paths) => {
    fs.symlinkSync(REPO, `${paths.dir}/checkout`);
    const { r } = cli(paths, `${paths.dir}/checkout/install.mjs`);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /\nInstalled\.\n$/);
  });
});

test("an option install.mjs doesn't know stops it before anything is asked or written", () => {
  withSetup((paths) => {
    const before = snapshot(paths.home);
    const { r, calls } = cli(paths, `${REPO}/install.mjs`, ["--remove-olds"]);
    assert.equal(r.status, 2);
    assert.equal(r.stderr, "usage: node install.mjs [--remove-old]   (not an option: --remove-olds). Nothing was changed.\n");
    assert.deepEqual(calls, []);
    assert.deepEqual(snapshot(paths.home), before);
  });
});
