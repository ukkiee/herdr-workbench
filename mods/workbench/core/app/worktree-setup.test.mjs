// bun worktree-setup.test.mjs: the worktree setup step after New Worktree: which Herdr
// plugins it runs (the plugin list as Herdr keeps it), in what order, with what folder and
// variables, and what a missing list, a broken one, a failure or a command past its time
// gives. The plugin list and the commands are real files in a throwaway folder.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { herdrFolders, runWorktreeSetup, SETUP_EVENT, SETUP_TIMEOUT } from "./worktree-setup.js";
import { translator } from "../i18n/i18n.js";

const base = realpathSync(tempDir("worktree-setup-"));
// Herdr's exec: the exit code and output, or a rejection past the timeout or when the
// program can't start.
const exec = (cmd, args = [], { cwd, timeout } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd, timeout }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
// Herdr's readTextFile: null for a file that isn't there, a rejection for one it can't read.
const read = async (file) => {
  try { return readFileSync(file, "utf8"); } catch (error) { if (error.code === "ENOENT") return null; throw error; }
};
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
// A fresh Herdr config folder with plugins.json holding `list` (a string as it is, an
// array as JSON, undefined: no file), and a log the scripts append to.
function setup(list) {
  const at = `${base}/r${++round}`;
  const folders = { config: `${at}/config/herdr`, state: `${at}/state/herdr` };
  mkdirSync(folders.config, { recursive: true });
  if (list !== undefined) writeFileSync(`${folders.config}/plugins.json`, typeof list === "string" ? list : JSON.stringify(list));
  return { at, folders, log: `${at}/log` };
}
// A plugin folder with an executable script `run` that does `body`.
function pluginAt(at, id, body) {
  const root = `${at}/plugins/${id}`;
  mkdirSync(root, { recursive: true });
  writeFileSync(`${root}/run`, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return root;
}
const entry = (id, root, extra = {}) => ({ plugin_id: id, name: `Plugin ${id}`, plugin_root: root, enabled: true, events: [{ on: "worktree.created", command: ["./run"] }], ...extra });
const worktree = { path: `${base}/wt/app/topic`, branch: "topic" };
const logged = (log) => (existsSync(log) ? readFileSync(log, "utf8") : "");

// No plugin list: nothing runs and nothing is said.
{
  const { folders } = setup(undefined);
  let ran = 0;
  const r = await runWorktreeSetup({ exec: (...a) => { ran++; return exec(...a); }, read, folders, worktree });
  assert.deepEqual(r, { ran: [], notices: [] });
  assert.equal(ran, 0);
}

// A list that can't be read, or isn't JSON, or isn't a list: one warning naming the file,
// and nothing runs.
{
  const { folders } = setup(undefined);
  mkdirSync(`${folders.config}/plugins.json`);
  const r = await runWorktreeSetup({ exec, read, folders, worktree });
  assert.deepEqual(r.ran, []);
  assert.equal(r.notices.length, 1);
  worded(r.notices[0], "worktree.setupSkipped", "worktree.setupUnread");
  assert.equal(r.notices[0].body.args.file, `${folders.config}/plugins.json`);
  for (const text of ["{ not json", "{}", ""]) {
    const s = setup(text);
    const b = await runWorktreeSetup({ exec, read, folders: s.folders, worktree });
    assert.deepEqual(b.ran, [], text);
    assert.equal(b.notices.length, 1, text);
    worded(b.notices[0], "worktree.setupSkipped", "worktree.setupBroken");
    assert.equal(b.notices[0].body.args.file, `${s.folders.config}/plugins.json`);
  }
}

// Only enabled plugins with a worktree.created command run, in the list's order, one at a
// time (each waits for the one before): a plugin turned off, one without the event, one with
// a command Herdr wouldn't run, and an entry that isn't a plugin don't.
{
  const { at, folders, log } = setup(undefined);
  const step = (id) => pluginAt(at, id, `echo "${id} start" >> "${log}"; sleep 0.2; echo "${id} end" >> "${log}"`);
  const list = [
    entry("b", step("b")),
    entry("off", step("off"), { enabled: false }),
    entry("text-on", step("text-on"), { enabled: "true" }),
    entry("other-event", step("other-event"), { events: [{ on: "pane.focused", command: ["./run"] }] }),
    entry("no-events", step("no-events"), { events: undefined }),
    entry("empty-command", step("empty-command"), { events: [{ on: "worktree.created", command: [] }] }),
    entry("string-command", step("string-command"), { events: [{ on: "worktree.created", command: "./run" }] }),
    { plugin_id: "no-root", enabled: true, events: [{ on: "worktree.created", command: ["./run"] }] },
    "junk",
    entry("a", step("a"), { events: [{ on: "pane.focused", command: ["./other"] }, { on: "worktree.created", command: ["./run"] }] }),
  ];
  writeFileSync(`${folders.config}/plugins.json`, JSON.stringify(list));
  const r = await runWorktreeSetup({ exec, read, folders, worktree });
  assert.deepEqual(r, { ran: ["b", "a"], notices: [] });
  assert.equal(logged(log), "b start\nb end\na start\na end\n");
}

// What a command gets, as Herdr's terminal app gives an event command: the plugin's folder
// as its folder, its config and state folders (made when missing), the event's name and
// the event JSON with the new worktree. A detached worktree has no branch.
{
  const { at, folders } = setup(undefined);
  const root = pluginAt(at, "Ab.Setup.", `{ pwd; env | grep '^HERDR_PLUGIN_' | sort; } > "${at}/seen-$(basename "$PWD")"`);
  writeFileSync(`${folders.config}/plugins.json`, JSON.stringify([entry("Ab.Setup.", root)]));
  const r = await runWorktreeSetup({ exec, read, folders, worktree });
  assert.deepEqual(r, { ran: ["Ab.Setup."], notices: [] });
  const [cwd, ...lines] = readFileSync(`${at}/seen-Ab.Setup.`, "utf8").trim().split("\n");
  assert.equal(realpathSync(cwd), root);
  const env = Object.fromEntries(lines.map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  // Herdr's folder name for a plugin id: anything but lowercase ASCII letters, digits, ".",
  // "_" and "-" as %XX, and a last "." as %2E.
  const part = "%41b.%53etup%2E";
  assert.equal(env.HERDR_PLUGIN_ROOT, root);
  assert.equal(env.HERDR_PLUGIN_CONFIG_DIR, `${folders.config}/plugins/config/${part}`);
  assert.equal(env.HERDR_PLUGIN_STATE_DIR, `${folders.state}/plugins/${part}`);
  assert.ok(existsSync(env.HERDR_PLUGIN_CONFIG_DIR) && existsSync(env.HERDR_PLUGIN_STATE_DIR));
  assert.equal(env.HERDR_PLUGIN_EVENT, "worktree.created");
  assert.deepEqual(JSON.parse(env.HERDR_PLUGIN_EVENT_JSON), {
    event: "worktree.created",
    data: { type: "worktree_created", worktree: { path: worktree.path, branch: "topic" } },
  });

  await runWorktreeSetup({ exec, read, folders, worktree: { path: `${base}/wt/app/detached`, branch: null } });
  const again = readFileSync(`${at}/seen-Ab.Setup.`, "utf8");
  const json = again.split("\n").find((l) => l.startsWith("HERDR_PLUGIN_EVENT_JSON="));
  assert.deepEqual(JSON.parse(json.slice(json.indexOf("=") + 1)).data.worktree, { path: `${base}/wt/app/detached` });
}

// A command that fails, one past its time and one that can't start: each a warning naming
// the plugin with why, and the next plugin still runs.
{
  const { at, folders, log } = setup(undefined);
  const bad = pluginAt(at, "bad", "echo starting\necho 'config missing' >&2\nexit 3");
  const slow = pluginAt(at, "slow", "exec sleep 5");
  const gone = pluginAt(at, "gone", "true");
  const last = pluginAt(at, "last", `echo last >> "${log}"`);
  writeFileSync(`${folders.config}/plugins.json`, JSON.stringify([entry("bad", bad), entry("slow", slow), entry("gone", gone), entry("last", last)]));
  // Herdr's exec rejects a program that can't start: here the one for "gone".
  const execGone = (cmd, args, opts) => (opts?.cwd === gone ? Promise.reject(new Error("spawn env ENOENT")) : exec(cmd, args, opts));
  const started = Date.now();
  const r = await runWorktreeSetup({ exec: execGone, read, folders, worktree, timeout: 300 });
  assert.ok(Date.now() - started < 4000, "the wait ends at the timeout");
  assert.deepEqual(r.ran, ["bad", "slow", "gone", "last"]);
  assert.equal(logged(log), "last\n");
  assert.equal(r.notices.length, 3);
  const [exit, late, start] = r.notices;
  worded(exit, "worktree.setupFailed", "worktree.setupExit");
  assert.equal(exit.title.args.plugin, "Plugin bad");
  assert.equal(exit.body.args.code, 3);
  assert.match(exit.body.args.said, /config missing/);
  worded(late, "worktree.setupFailed", "worktree.setupTimeout");
  assert.equal(late.title.args.plugin, "Plugin slow");
  worded(start, "worktree.setupFailed", "worktree.setupStart");
  assert.equal(start.title.args.plugin, "Plugin gone");
  assert.match(start.body.args.err, /ENOENT/);
}

// A plugin without a name is named by its id.
{
  const { at, folders } = setup(undefined);
  const root = pluginAt(at, "plain", "exit 1");
  writeFileSync(`${folders.config}/plugins.json`, JSON.stringify([{ ...entry("plain", root), name: undefined }]));
  const r = await runWorktreeSetup({ exec, read, folders, worktree });
  assert.equal(r.notices[0].title.args.plugin, "plain");
}

console.log("ok");
