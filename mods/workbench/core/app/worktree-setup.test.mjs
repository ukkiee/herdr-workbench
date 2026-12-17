// bun worktree-setup.test.mjs: the worktree setup step after New Worktree: which Herdr
// plugins it runs (the plugin list as Herdr keeps it), in what order, with what folder,
// variables and event, how it stops a command past its time with what that command left
// running, and what a missing list, a broken one, a failure or a missing node gives. The plugin
// list and the commands are real files in a throwaway folder, which the environment points
// Herdr's folders at. The expected values are copied from Herdr's source (v0.9.5).
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { dirname } from "node:path";
import { herdrFolders, runWorktreeSetup, SETUP_EVENT, SETUP_TIMEOUT } from "./worktree-setup.js";
import { hideCredentials } from "../../adapters/out/git-console.js";
import { translator } from "../i18n/i18n.js";

const base = realpathSync(tempDir("worktree-setup-"));
const host = process.platform === "darwin" ? "macos" : "linux";
const other = host === "macos" ? "linux" : "macos";
// What the app's own environment may hold from another Herdr call: none of it reaches a command.
const INHERITED = { HERDR_PANE_ID: "p_other", HERDR_SOCKET_PATH: "/tmp/other.sock", HERDR_PLUGIN_ACTION_ID: "other.action", HERDR_PLUGIN_CONTEXT_JSON: "{}", HERDR_ENV: "1", KEEP_ME: "kept" };
// The node binary itself, found before the folders move: a version manager's node shim reads its
// settings from XDG_CONFIG_HOME and XDG_STATE_HOME, so under the moved folders it finds no node
// or no longer trusts the repository's own config.
const nodeDir = dirname(execFileSync("node", ["-p", "process.execPath"], { encoding: "utf8" }).trim());
// Herdr's exec with the environment pointing Herdr's folders under `at`: the exit code and
// output, or a rejection past the timeout or when the program can't start.
const execIn = (at, extra = {}) => (cmd, args = [], { cwd = base, timeout } = {}) => new Promise((resolve, reject) => {
  const env = { ...process.env, PATH: `${nodeDir}:${process.env.PATH ?? ""}`, ...INHERITED, XDG_CONFIG_HOME: `${at}/config`, XDG_STATE_HOME: `${at}/state`, ...extra };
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
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const pidIn = (file) => Number(readFileSync(file, "utf8").trim());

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

// Only enabled plugins with a worktree.created command for this system run, in the list's
// order, one at a time. A hook's own platforms win over the plugin's; without either it runs
// (Herdr's effective_platforms and ensure_platform_supported).
{
  const s = setup(undefined);
  const step = (id) => pluginAt(s.at, id, `echo "${id} start" >> "${s.log}"; sleep 0.2; echo "${id} end" >> "${s.log}"`);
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
  assert.equal(logged(s.log), "b start\nb end\nhook-here start\nhook-here end\na start\na end\n");
}

// What a command gets, as Herdr's terminal app gives an event command: the plugin's folder as
// its folder, its folders (made), the plugin id, the event's name and its JSON; another call's
// Herdr variables gone, the rest of the environment kept.
{
  const s = setup(undefined);
  const root = pluginAt(s.at, "Ab.Setup.", `{ pwd; env | grep -E '^(HERDR_|KEEP_ME=)' | sort; } > "${s.at}/seen"`);
  list(s, [entry("Ab.Setup.", root)]);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree, label: "app" });
  assert.deepEqual(r, { ran: ["Ab.Setup."], notices: [] });
  const [cwd, ...lines] = readFileSync(`${s.at}/seen`, "utf8").trim().split("\n");
  assert.equal(realpathSync(cwd), root);
  const env = Object.fromEntries(lines.map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  // plugin_config_path_component in Herdr's src/plugin_paths.rs.
  const part = "%41b.%53etup%2E";
  assert.deepEqual(Object.keys(env).sort(), ["HERDR_PLUGIN_CONFIG_DIR", "HERDR_PLUGIN_EVENT", "HERDR_PLUGIN_EVENT_JSON", "HERDR_PLUGIN_ID", "HERDR_PLUGIN_ROOT", "HERDR_PLUGIN_STATE_DIR", "KEEP_ME"]);
  assert.equal(env.KEEP_ME, "kept");
  assert.equal(env.HERDR_PLUGIN_ID, "Ab.Setup.");
  assert.equal(env.HERDR_PLUGIN_ROOT, root);
  assert.equal(env.HERDR_PLUGIN_CONFIG_DIR, `${s.folders.config}/plugins/config/${part}`);
  assert.equal(env.HERDR_PLUGIN_STATE_DIR, `${s.folders.state}/plugins/${part}`);
  assert.ok(existsSync(env.HERDR_PLUGIN_CONFIG_DIR) && existsSync(env.HERDR_PLUGIN_STATE_DIR));
  // The selector is the dotted name (EventKind::dot_name), the envelope's event the serialized
  // kind (snake_case), and the worktree WorktreeInfo's fields in its order.
  assert.equal(env.HERDR_PLUGIN_EVENT, "worktree.created");
  assert.equal(env.HERDR_PLUGIN_EVENT_JSON, JSON.stringify({
    event: "worktree_created",
    data: { type: "worktree_created", worktree: { path: worktree.path, branch: "topic", is_bare: false, is_detached: false, is_prunable: false, is_linked_worktree: true, label: "app" } },
  }));

  await runWorktreeSetup({ exec: s.exec, read, hide, worktree: { path: `${base}/wt/app/detached`, branch: null }, label: "app" });
  const json = readFileSync(`${s.at}/seen`, "utf8").split("\n").find((l) => l.startsWith("HERDR_PLUGIN_EVENT_JSON="));
  assert.deepEqual(JSON.parse(json.slice(json.indexOf("=") + 1)).data.worktree, { path: `${base}/wt/app/detached`, is_bare: false, is_detached: true, is_prunable: false, is_linked_worktree: true, label: "app" });
}

// Folder names and the old config folder, as Herdr's src/plugin_paths.rs: a reserved name gets a
// "%", a name past 120 characters its start and a hash, and an older folder for the plugin is
// copied over when the config folder isn't there yet.
{
  const s = setup(undefined);
  const ids = ["con", "A".repeat(120), "legacy.one"];
  const say = `echo "$HERDR_PLUGIN_CONFIG_DIR" >> "${s.log}"`;
  mkdirSync(`${s.folders.config}/plugins/legacy.one`, { recursive: true });
  writeFileSync(`${s.folders.config}/plugins/legacy.one/settings.toml`, "token_file = 'x'\n");
  list(s, ids.map((id) => entry(id, pluginAt(s.at, id, say))));
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.deepEqual(r.notices, []);
  const hash = createHash("sha256").update("A".repeat(120)).digest("hex").slice(0, 12);
  const long = `${"%41".repeat(120).slice(0, 120 - 12 - 1)}-${hash}`;
  assert.deepEqual(logged(s.log).trim().split("\n"), ["%con", long, "legacy.one"].map((p) => `${s.folders.config}/plugins/config/${p}`));
  assert.equal(readFileSync(`${s.folders.config}/plugins/config/legacy.one/settings.toml`, "utf8"), "token_file = 'x'\n");
}

// Past its time the command's whole group is ended, what ignores SIGTERM too, and the next
// plugin runs. A command that ends while what it started still holds its output is answered at
// once. Each pid a test starts is ended by the test.
{
  const s = setup(undefined);
  const slow = pluginAt(s.at, "slow", `(trap '' TERM; while :; do sleep 1; done) &\necho $! > "${s.at}/slow-child"\nexec sleep 30`);
  const quick = pluginAt(s.at, "quick", `sleep 30 &\necho $! > "${s.at}/quick-child"\necho done`);
  const last = pluginAt(s.at, "last", `echo last >> "${s.log}"`);
  list(s, [entry("slow", slow), entry("quick", quick), entry("last", last)]);
  const started = Date.now();
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree, timeout: 1500, killAfter: 400 });
  const took = Date.now() - started;
  const leftover = pidIn(`${s.at}/quick-child`);
  try {
    assert.ok(took < 8000, `the wait ends at the timeout and at the command's end (${took} ms)`);
    assert.deepEqual(r.ran, ["slow", "quick", "last"]);
    assert.equal(logged(s.log), "last\n");
    assert.equal(r.notices.length, 1);
    worded(r.notices[0], "worktree.setupFailed", "worktree.setupTimeout");
    assert.equal(r.notices[0].title.args.plugin, "Plugin slow");
    assert.equal(alive(pidIn(`${s.at}/slow-child`)), false, "the group, SIGTERM ignored, is gone");
    assert.equal(alive(leftover), true, "a quick command's child is left running, as Herdr leaves it");
  } finally {
    if (alive(leftover)) process.kill(leftover, "SIGKILL");
  }
}

// A command that fails says why with the end of its output, its URL credentials hidden before
// the cut (a cut through a URL leaves no scheme to find them by); one that can't start says so.
{
  const s = setup(undefined);
  const url = "https://u" + "ser:SECRETTOKEN@example.com/" + "p".repeat(372);
  const bad = pluginAt(s.at, "bad", `i=0; while [ $i -lt 3000 ]; do echo "early line $i"; i=$((i+1)); done\necho 'config missing' >&2\necho '${url}' >&2\nexit 3`);
  list(s, [entry("bad", bad), { ...entry("gone", bad), events: [{ on: "worktree.created", command: ["./missing"] }] }]);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.equal(r.notices.length, 2);
  const [exit, start] = r.notices;
  worded(exit, "worktree.setupFailed", "worktree.setupExit");
  assert.equal(exit.body.args.code, 3);
  assert.match(exit.body.args.said, /example\.com/);
  assert.doesNotMatch(exit.body.args.said, /SECRETTOKEN/);
  worded(start, "worktree.setupFailed", "worktree.setupStart");
  assert.equal(start.title.args.plugin, "Plugin gone");
  assert.match(start.body.args.err, /ENOENT/);
}

// No node on the exec's PATH: one warning for the whole step, nothing runs.
{
  const s = setup(undefined, { PATH: "/usr/bin:/bin" });
  const root = pluginAt(s.at, "one", `echo ran >> "${s.log}"`);
  list(s, [entry("one", root), entry("two", root)]);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.equal(logged(s.log), "");
  assert.equal(r.notices.length, 1);
  worded(r.notices[0], "worktree.setupSkipped", "worktree.setupNoNode");
}

// A plugin without a name is named by its id.
{
  const s = setup(undefined);
  list(s, [{ ...entry("plain", pluginAt(s.at, "plain", "exit 1")), name: undefined }]);
  const r = await runWorktreeSetup({ exec: s.exec, read, hide, worktree });
  assert.equal(r.notices[0].title.args.plugin, "plain");
}

console.log("ok");
