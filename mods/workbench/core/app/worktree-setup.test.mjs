// bun worktree-setup.test.mjs: the worktree setup step after New Worktree: which Herdr
// plugins it runs (the plugin list as Herdr keeps it), with what, and what a failure or a
// command past its time gives. The commands are real scripts in a throwaway folder.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { herdrFolders, setupHooks, runSetupHook, SETUP_EVENT, SETUP_TIMEOUT } from "./worktree-setup.js";
import { translator } from "../i18n/i18n.js";

const base = realpathSync(tempDir("worktree-setup-"));
const exec = (cmd, args = [], { cwd, timeout } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd, timeout }, (err, stdout, stderr) => {
    // Past its timeout the program is stopped and the call rejects, as Herdr's exec does.
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
const en = translator("en"), ko = translator("ko");
const worded = (r, key) => {
  assert.equal(r.ok, false);
  assert.equal(r.msg?.key, key, r.err);
  assert.equal(en(r.msg.key, r.msg.args), r.err);
  assert.notEqual(ko(r.msg.key, r.msg.args), r.msg.key, `${key} has Korean`);
};

assert.equal(SETUP_EVENT, "worktree.created");
assert.equal(SETUP_TIMEOUT, 5 * 60 * 1000);

// Herdr's folders: $XDG_CONFIG_HOME/herdr and $XDG_STATE_HOME/herdr, else under the home
// folder (Herdr's src/config/io.rs config_dir and state_dir).
assert.deepEqual(herdrFolders({ xdgConfig: "", xdgState: "", home: "/home/me" }), { config: "/home/me/.config/herdr", state: "/home/me/.local/state/herdr" });
assert.deepEqual(herdrFolders({ xdgConfig: "/x/conf", xdgState: "/x/state/", home: "/home/me" }), { config: "/x/conf/herdr", state: "/x/state/herdr" });
assert.equal(herdrFolders({ xdgConfig: "", xdgState: "", home: "" }), null);

const folders = { config: `${base}/config/herdr`, state: `${base}/state/herdr` };
const worktree = { path: `${base}/wt/app/topic`, branch: "topic" };
const plan = (registry) => setupHooks(registry, { ...folders, platform: "macos", worktree });
const file = `${folders.config}/plugins.json`;
const listed = (list) => plan({ state: "ok", file, text: JSON.stringify(list) });
const plugin = (id, extra = {}) => ({ plugin_id: id, name: id, plugin_root: `${base}/plugins/${id}`, enabled: true, events: [{ on: "worktree.created", command: ["./run"] }], ...extra });

// No plugin list: nothing to run. One that can't be read or isn't Herdr's list: said, and
// nothing runs.
assert.deepEqual(plan({ state: "missing", file }), { ok: true, hooks: [] });
worded(plan({ state: "error", file, err: "EACCES" }), "worktree.setupUnread");
assert.match(plan({ state: "error", file, err: "EACCES" }).err, /EACCES/);
worded(plan({ state: "ok", file, text: "{ not json" }), "worktree.setupBroken");
worded(plan({ state: "ok", file, text: "{}" }), "worktree.setupBroken");

// Every enabled plugin with a worktree.created command, in the list's order, each of its
// commands: the others' (off, no such event, a manifest Herdr couldn't read, another
// platform, a command Herdr wouldn't run) are left out.
{
  const r = listed([
    plugin("a"),
    plugin("off", { enabled: false }),
    plugin("other-event", { events: [{ on: "pane.focused", command: ["./run"] }] }),
    plugin("no-events", { events: undefined }),
    plugin("lost", { warnings: ["manifest unavailable: gone"] }),
    plugin("warned", { warnings: ["something else"] }),
    plugin("linux-only", { platforms: ["linux"] }),
    plugin("hook-mac", { platforms: ["linux"], events: [{ on: "worktree.created", command: ["./run"], platforms: ["macos"] }] }),
    plugin("empty-command", { events: [{ on: "worktree.created", command: [] }] }),
    plugin("blank-arg", { events: [{ on: "worktree.created", command: ["./run", ""] }] }),
    plugin("two", { events: [{ on: "worktree.created", command: ["./one"] }, { on: "worktree.created", command: ["./two"] }] }),
    { plugin_id: "no-root", enabled: true, events: [{ on: "worktree.created", command: ["./run"] }] },
    "junk",
  ]);
  assert.equal(r.ok, true, r.err);
  assert.deepEqual(r.hooks.map((h) => [h.id, h.argv.at(-1)]), [["a", "./run"], ["warned", "./run"], ["hook-mac", "./run"], ["two", "./one"], ["two", "./two"]]);
  assert.equal(r.hooks[0].name, "a");
  assert.equal(r.hooks[0].cwd, `${base}/plugins/a`);
}

// What a command gets, as Herdr gives it to an event command: the plugin folder as its
// folder, the plugin's config and state folders (made when missing), the event's name and
// JSON with the new worktree.
{
  const root = `${base}/plugins/Ab.Setup.`;
  mkdirSync(root, { recursive: true });
  writeFileSync(`${root}/run`, `#!/bin/sh
{ pwd; env | grep '^HERDR_' | sort; } > "${base}/seen"
`, { mode: 0o755 });
  const r = listed([plugin("Ab.Setup.", { plugin_root: root })]);
  assert.equal(r.ok, true, r.err);
  assert.equal(r.hooks.length, 1);
  const ran = await runSetupHook(exec, r.hooks[0]);
  assert.deepEqual(ran, { ok: true });
  const [cwd, ...lines] = readFileSync(`${base}/seen`, "utf8").trim().split("\n");
  assert.equal(realpathSync(cwd), root);
  const env = Object.fromEntries(lines.map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  // Herdr's src/plugin_paths.rs plugin_config_path_component: anything but lowercase ASCII
  // letters, digits, ".", "_" and "-" as %XX, and a last "." as %2E.
  const component = "%41b.%53etup%2E";
  assert.equal(env.HERDR_PLUGIN_CONFIG_DIR, `${folders.config}/plugins/config/${component}`);
  assert.equal(env.HERDR_PLUGIN_STATE_DIR, `${folders.state}/plugins/${component}`);
  assert.ok(existsSync(env.HERDR_PLUGIN_CONFIG_DIR) && existsSync(env.HERDR_PLUGIN_STATE_DIR));
  assert.equal(env.HERDR_PLUGIN_ROOT, root);
  assert.equal(env.HERDR_PLUGIN_ID, "Ab.Setup.");
  assert.equal(env.HERDR_ENV, "1");
  assert.equal(env.HERDR_PLUGIN_EVENT, "worktree.created");
  assert.deepEqual(JSON.parse(env.HERDR_PLUGIN_CONTEXT_JSON), {});
  assert.deepEqual(JSON.parse(env.HERDR_PLUGIN_EVENT_JSON), {
    event: "worktree_created",
    data: { type: "worktree_created", worktree: { path: worktree.path, branch: "topic", is_bare: false, is_detached: false, is_prunable: false, is_linked_worktree: true, label: "topic" } },
  });
}

// A command that fails: its exit code and the end of what it said. One past its time: the
// call's failure. Neither throws.
{
  const root = `${base}/plugins/bad`;
  mkdirSync(root, { recursive: true });
  writeFileSync(`${root}/run`, "#!/bin/sh\necho starting\necho 'config missing' >&2\nexit 3\n", { mode: 0o755 });
  writeFileSync(`${root}/slow`, "#!/bin/sh\nexec sleep 5\n", { mode: 0o755 });
  const failed = await runSetupHook(exec, listed([plugin("bad", { plugin_root: root })]).hooks[0]);
  assert.equal(failed.ok, false);
  assert.equal(failed.code, 3);
  assert.match(failed.err, /config missing/);
  const started = Date.now();
  const slow = await runSetupHook(exec, listed([plugin("bad", { plugin_root: root, events: [{ on: "worktree.created", command: ["./slow"] }] })]).hooks[0], { timeout: 300 });
  assert.equal(slow.ok, false);
  assert.ok(slow.err);
  assert.ok(Date.now() - started < 4000, "the wait ends at the timeout");
}

console.log("ok");
