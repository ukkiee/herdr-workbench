// bun worktree-setup.test.mjs: the worktree setup step after New Worktree: which Herdr
// plugins it runs (the plugin list as Herdr keeps it), all at once with the notices in the list's
// order, with what folder, variables and event, what a command past its time gives, and what a
// missing list, a broken one or a failure gives. The plugin list and the commands are real files
// in a throwaway folder, which the environment points Herdr's folders at. The expected values are
// copied from Herdr's source (v0.9.5).
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { herdrFolders, runWorktreeSetup, sha256Hex, SETUP_EVENT, SETUP_TIMEOUT } from "./worktree-setup.js";
import { hideCredentials } from "../../adapters/out/git-console.js";
import { translator } from "../i18n/i18n.js";

const base = realpathSync(tempDir("worktree-setup-"));
const host = process.platform === "darwin" ? "macos" : "linux";
const other = host === "macos" ? "linux" : "macos";
// Variables Herdr sets for another call, as the app's own environment may hold them: none of
// these reaches a command.
const INHERITED = { HERDR_PANE_ID: "p_other", HERDR_SOCKET_PATH: "/tmp/other.sock", HERDR_PLUGIN_ACTION_ID: "other.action", HERDR_PLUGIN_CONTEXT_JSON: "{}", HERDR_ENV: "1", HERDR_PLUGIN_ID: "other.plugin" };
// Herdr's exec with the environment pointing Herdr's folders under `at`: the exit code and
// output, or a rejection past the timeout or when the program can't start.
const execIn = (at, extra = {}) => (cmd, args = [], { cwd = base, timeout } = {}) => new Promise((resolve, reject) => {
  const env = { ...process.env, ...INHERITED, KEEP_ME: "kept", XDG_CONFIG_HOME: `${at}/config`, XDG_STATE_HOME: `${at}/state`, ...extra };
  execFile(cmd, args, { cwd, timeout, env, maxBuffer: 1 << 26 }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
// Herdr's readTextFile: null for a file that isn't there, a rejection for one it can't read.
const read = async (file) => {
  try { return readFileSync(file, "utf8"); } catch (error) { if (error.code === "ENOENT") return null; throw error; }
};
const hide = hideCredentials;
const en = translator("en"), ko = translator("ko");
// A notice's words exist in both languages, and its plugin or file is in them.
const worded = (n, title, body) => {
  assert.equal(n.title.key, title);
  assert.equal(n.body.key, body);
  for (const m of [n.title, n.body]) {
    assert.notEqual(en(m.key, m.args), m.key, `${m.key} has English`);
    assert.notEqual(ko(m.key, m.args), m.key, `${m.key} has Korean`);
    assert.doesNotMatch(en(m.key, m.args), /\{\w+\}/, `${m.key} fills every blank`);
  }
};

assert.equal(SETUP_EVENT, "worktree.created");
assert.equal(SETUP_TIMEOUT, 5 * 60 * 1000);

// The hash in a long folder name: SHA-256 of the UTF-8 bytes, as node's crypto gives it.
for (const text of ["", "abc", "A".repeat(120), "플러그인.😀".repeat(30), "x".repeat(55), "x".repeat(56), "x".repeat(64)]) {
  assert.equal(sha256Hex(text), createHash("sha256").update(text, "utf8").digest("hex"), text.slice(0, 20));
}

// Herdr's folders: $XDG_CONFIG_HOME/herdr and $XDG_STATE_HOME/herdr when set, else under
// the home folder.
assert.deepEqual(herdrFolders({ xdgConfig: "", xdgState: "", home: "/home/me" }), { config: "/home/me/.config/herdr", state: "/home/me/.local/state/herdr" });
assert.deepEqual(herdrFolders({ xdgConfig: "/x/conf", xdgState: "/x/state/", home: "/home/me" }), { config: "/x/conf/herdr", state: "/x/state/herdr" });
assert.equal(herdrFolders({ xdgConfig: "", xdgState: "", home: "" }), null);

let round = 0;
// A fresh place: Herdr's config folder with plugins.json holding \`list\` (a string as it is,
// an array as JSON, undefined: no file), the exec pointing there, and a log the scripts append to.
function setup(list, extra) {
  const at = `${base}/r${++round}`;
  const folders = { config: `${at}/config/herdr`, state: `${at}/state/herdr` };
  mkdirSync(folders.config, { recursive: true });
  if (list !== undefined) writeFileSync(`${folders.config}/plugins.json`, typeof list === "string" ? list : JSON.stringify(list));
  return { at, folders, exec: execIn(at, extra), log: `${at}/log` };
}
const list = (s, plugins) => writeFileSync(`${s.folders.config}/plugins.json`, JSON.stringify(plugins));
// A plugin folder with an executable script \`run\` that does \`body\`.
function pluginAt(at, id, body) {
  const root = `${at}/plugins/${id.replace(/[^A-Za-z0-9._-]/g, "_")}`;
  mkdirSync(root, { recursive: true });
  writeFileSync(`${root}/run`, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return root;
}
const entry = (id, root, extra = {}) => ({ plugin_id: id, name: `Plugin ${id}`, plugin_root: root, enabled: true, events: [{ on: "worktree.created", command: ["./run"] }], ...extra });
const worktree = { path: `${base}/wt/app/topic`, branch: "topic" };
const logged = (log) => (existsSync(log) ? readFileSync(log, "utf8") : "");

// Windows: one warning, and nothing runs.
{
  let calls = 0;
  const r = await runWorktreeSetup({ exec: () => { calls++; return Promise.reject(new Error("no")); }, read, hide, worktree, windows: true });
  assert.equal(calls, 0);
  assert.deepEqual(r.ran, []);
  assert.equal(r.notices.length, 1);
  worded(r.notices[0], "worktree.setupSkipped", "worktree.setupWindows");
}

// The environment can't be read (the exec refused or failed): one warning, no fall back to
// ~/.config, nothing read.
for (const lookup of [() => Promise.reject(new Error("exec refused")), async () => ({ code: 2, stdout: "", stderr: "sh: broken" })]) {
  let reads = 0;
  const r = await runWorktreeSetup({ exec: lookup, read: async () => { reads++; return "[]"; }, hide, worktree, home: "/home/me" });
  assert.equal(reads, 0);
  assert.deepEqual(r.ran, []);
  assert.equal(r.notices.length, 1);
  worded(r.notices[0], "worktree.setupSkipped", "worktree.setupNoEnv");
}

// No plugin list: nothing runs and nothing is said.
{
  const s = setup(undefined);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.deepEqual(r, { ran: [], notices: [] });
}

// A list that can't be read, or isn't JSON, or isn't a list: one warning naming the file,
// and nothing runs.
{
  const s = setup(undefined);
  mkdirSync(`${s.folders.config}/plugins.json`);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.deepEqual(r.ran, []);
  worded(r.notices[0], "worktree.setupSkipped", "worktree.setupUnread");
  assert.equal(r.notices[0].body.args.file, `${s.folders.config}/plugins.json`);
  for (const text of ["{ not json", "{}", ""]) {
    const b = setup(text);
    const got = await runWorktreeSetup({ exec: b.exec, read, hide, worktree });
    assert.deepEqual(got.ran, [], text);
    assert.equal(got.notices.length, 1, text);
    worded(got.notices[0], "worktree.setupSkipped", "worktree.setupBroken");
  }
}

// Only enabled plugins with a worktree.created command for this system run. A hook's own
// platforms win over the plugin's; without either it runs (Herdr's effective_platforms and
// ensure_platform_supported).
{
  const s = setup(undefined);
  const step = (id) => pluginAt(s.at, id, `echo "${id}" >> "${s.log}"`);
  const hook = (platforms) => ({ events: [{ on: "worktree.created", platforms, command: ["./run"] }] });
  list(s, [
    entry("b", step("b")),
    entry("off", step("off"), { enabled: false }),
    entry("text-on", step("text-on"), { enabled: "true" }),
    entry("other-event", step("other-event"), { events: [{ on: "pane.focused", command: ["./run"] }] }),
    entry("empty-command", step("empty-command"), { events: [{ on: "worktree.created", command: [] }] }),
    entry("plugin-elsewhere", step("plugin-elsewhere"), { platforms: [other] }),
    entry("hook-elsewhere", step("hook-elsewhere"), { platforms: [host], ...hook([other]) }),
    entry("hook-here", step("hook-here"), { platforms: [other], ...hook([host]) }),
    { plugin_id: "no-root", enabled: true, events: [{ on: "worktree.created", command: ["./run"] }] },
    "junk",
    entry("a", step("a"), { platforms: [host, other], events: [{ on: "pane.focused", command: ["./other"] }, { on: "worktree.created", command: ["./run"] }] }),
  ]);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.deepEqual(r, { ran: ["b", "hook-here", "a"], notices: [] });
  assert.deepEqual(logged(s.log).trim().split("\n").sort(), ["a", "b", "hook-here"]);
}

// The commands start together, as Herdr's terminal app starts each on a thread of its own: a
// slow one holds no other back. The notices still come in the list's order.
{
  const s = setup(undefined);
  const slow = pluginAt(s.at, "slow", `sleep 1.5; echo "slow end" >> "${s.log}"; exit 4`);
  const quick = pluginAt(s.at, "quick", `echo "quick end" >> "${s.log}"; exit 5`);
  list(s, [entry("slow", slow), entry("quick", quick)]);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.equal(logged(s.log), "quick end\nslow end\n", "the quick command ends while the slow one still runs");
  assert.deepEqual(r.ran, ["slow", "quick"]);
  assert.deepEqual(r.notices.map((n) => [n.title.args.plugin, n.body.args.code]), [["Plugin slow", 4], ["Plugin quick", 5]]);
}

// What a command gets, as Herdr's terminal app gives an event command: the plugin's folder as
// its folder, its folder paths (the state folder made, the config folder not), the plugin id, the
// event's name and its JSON; the Herdr variables of another call gone, the rest kept.
{
  const s = setup(undefined);
  const root = pluginAt(s.at, "Ab.Setup.", `pwd > "${s.at}/cwd"; env > "${s.at}/env"`);
  list(s, [entry("Ab.Setup.", root)]);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree, label: "app" });
  assert.deepEqual(r, { ran: ["Ab.Setup."], notices: [] });
  assert.equal(realpathSync(readFileSync(`${s.at}/cwd`, "utf8").trim()), root);
  const env = Object.fromEntries(readFileSync(`${s.at}/env`, "utf8").split("\n").filter((l) => /^[A-Z_][A-Z0-9_]*=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  for (const name of ["HERDR_PANE_ID", "HERDR_SOCKET_PATH", "HERDR_PLUGIN_ACTION_ID", "HERDR_PLUGIN_CONTEXT_JSON", "HERDR_ENV"]) assert.equal(env[name], undefined, `${name} is gone`);
  assert.equal(env.KEEP_ME, "kept");
  assert.equal(env.HERDR_PLUGIN_ID, "Ab.Setup.");
  assert.equal(env.HERDR_PLUGIN_ROOT, root);
  // plugin_config_path_component in Herdr's src/plugin_paths.rs.
  const part = "%41b.%53etup%2E";
  assert.equal(env.HERDR_PLUGIN_CONFIG_DIR, `${s.folders.config}/plugins/config/${part}`);
  assert.equal(env.HERDR_PLUGIN_STATE_DIR, `${s.folders.state}/plugins/${part}`);
  assert.ok(existsSync(env.HERDR_PLUGIN_STATE_DIR), "the state folder is made");
  assert.equal(existsSync(env.HERDR_PLUGIN_CONFIG_DIR), false, "the config folder isn't: Herdr moves an older one there when it makes it");
  // The selector is the dotted name (EventKind::dot_name), the envelope's event the serialized
  // kind (snake_case), and the worktree WorktreeInfo's fields in its order.
  assert.equal(env.HERDR_PLUGIN_EVENT, "worktree.created");
  assert.equal(env.HERDR_PLUGIN_EVENT_JSON, JSON.stringify({
    event: "worktree_created",
    data: { type: "worktree_created", worktree: { path: worktree.path, branch: "topic", is_bare: false, is_detached: false, is_prunable: false, is_linked_worktree: true, label: "app" } },
  }));

  await runWorktreeSetup({ exec: s.exec, read, hide, worktree: { path: `${base}/wt/app/detached`, branch: null }, label: "app" });
  const json = readFileSync(`${s.at}/env`, "utf8").split("\n").find((l) => l.startsWith("HERDR_PLUGIN_EVENT_JSON="));
  assert.deepEqual(JSON.parse(json.slice(json.indexOf("=") + 1)).data.worktree, { path: `${base}/wt/app/detached`, is_bare: false, is_detached: true, is_prunable: false, is_linked_worktree: true, label: "app" });
}

// Folder names, as Herdr's src/plugin_paths.rs: a reserved name gets a "%", a name past 120
// characters its start and a hash.
{
  const s = setup(undefined);
  const ids = ["con", "A".repeat(120)];
  list(s, ids.map((id) => entry(id, pluginAt(s.at, id, `echo "$HERDR_PLUGIN_CONFIG_DIR" > "${s.at}/${id.slice(0, 3)}"`))));
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.deepEqual(r.notices, []);
  const hash = createHash("sha256").update("A".repeat(120)).digest("hex").slice(0, 12);
  const long = `${"%41".repeat(120).slice(0, 120 - 12 - 1)}-${hash}`;
  assert.equal(readFileSync(`${s.at}/con`, "utf8").trim(), `${s.folders.config}/plugins/config/%con`);
  assert.equal(readFileSync(`${s.at}/AAA`, "utf8").trim(), `${s.folders.config}/plugins/config/${long}`);
}

// A state folder that can't be made stops that command before it starts, as in Herdr.
{
  const s = setup(undefined);
  mkdirSync(s.folders.state, { recursive: true });
  writeFileSync(`${s.folders.state}/plugins`, "a file where the folder goes");
  list(s, [entry("one", pluginAt(s.at, "one", `echo ran >> "${s.log}"`))]);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.equal(logged(s.log), "");
  assert.equal(r.notices.length, 1);
  worded(r.notices[0], "worktree.setupFailed", "worktree.setupStart");
  assert.match(r.notices[0].body.args.err, /plugins/);
}

// Past its time a command is stopped and named; the others run on to their end.
{
  const s = setup(undefined);
  const slow = pluginAt(s.at, "slow", "exec sleep 30");
  const last = pluginAt(s.at, "last", `sleep 0.3; echo last >> "${s.log}"`);
  list(s, [entry("slow", slow), entry("last", last)]);
  const started = Date.now();
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree, timeout: 1500 });
  const took = Date.now() - started;
  assert.ok(took < 8000, `the wait ends at the timeout (${took} ms)`);
  assert.deepEqual(r.ran, ["slow", "last"]);
  assert.equal(logged(s.log), "last\n");
  assert.equal(r.notices.length, 1);
  worded(r.notices[0], "worktree.setupFailed", "worktree.setupTimeout");
  assert.equal(r.notices[0].title.args.plugin, "Plugin slow");
}

// A command that fails says why with the end of its output, its URL credentials hidden before
// the cut (a cut through a URL leaves no scheme to find them by); a missing program fails the
// same way, and a plugin folder that isn't there can't start.
{
  const s = setup(undefined);
  const url = "https://u" + "ser:SECRETTOKEN@example.com/" + "p".repeat(372);
  const bad = pluginAt(s.at, "bad", `i=0; while [ $i -lt 3000 ]; do echo "early line $i"; i=$((i+1)); done\necho 'config missing' >&2\necho '${url}' >&2\nexit 3`);
  list(s, [
    entry("bad", bad),
    { ...entry("gone", bad), events: [{ on: "worktree.created", command: ["./missing"] }] },
    entry("nowhere", `${s.at}/no-such-folder`),
  ]);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.equal(r.notices.length, 3);
  const [exit, gone, nowhere] = r.notices;
  worded(exit, "worktree.setupFailed", "worktree.setupExit");
  assert.equal(exit.body.args.code, 3);
  assert.match(exit.body.args.said, /example\.com/);
  assert.doesNotMatch(exit.body.args.said, /SECRETTOKEN/);
  worded(gone, "worktree.setupFailed", "worktree.setupExit");
  assert.equal(gone.title.args.plugin, "Plugin gone");
  assert.match(gone.body.args.said, /missing/);
  worded(nowhere, "worktree.setupFailed", "worktree.setupStart");
  assert.equal(nowhere.title.args.plugin, "Plugin nowhere");
}

// A plugin without a name is named by its id.
{
  const s = setup(undefined);
  list(s, [{ ...entry("plain", pluginAt(s.at, "plain", "exit 1")), name: undefined }]);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.equal(r.notices[0].title.args.plugin, "plain");
}

console.log("ok");
