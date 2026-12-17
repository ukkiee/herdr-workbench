// The worktree setup step after New Worktree: every enabled Herdr plugin with a
// `worktree.created` event command, run one after another the way Herdr's terminal app runs
// an event command. No herdr import: the caller hands in exec, the file reader and the hider of
// URL credentials. docs/design.md ("새 워크트리") has the variables and what differs from Herdr.
//
//   herdrFolders({ xdgConfig, xdgState, home })   Herdr's config and state folders
//   runWorktreeSetup({ exec, read, hide, worktree, label, windows?, home?, timeout? })
//     → { ran, notices }
//
// Each command runs under a node supervisor (SETUP_SCRIPT), not as Herdr's exec's own process:
// exec kills only the process it started when its time is up, and waits without end for any
// process left holding that process's output. The supervisor starts the command in a group of
// its own with its output in unlinked files, ends the whole group past the time (SIGTERM, then
// SIGKILL), and answers once the command itself has ended, whatever it left running.

import { LAUNCH, NO_NODE } from "./node-helper.js";

export const SETUP_EVENT = "worktree.created";
// The most one command may take.
export const SETUP_TIMEOUT = 5 * 60 * 1000;
// From SIGTERM to SIGKILL for a command past its time.
export const KILL_AFTER = 3000;
// Herdr's exec gives up this much after the supervisor would have: only when the supervisor
// itself hangs. Herdr's exec allows up to 10 minutes in one call.
const EXEC_SLACK = 15000;
// The most of each output stream the supervisor keeps, its end, in bytes.
export const OUTPUT_KEEP = 8192;

// The variables Herdr's terminal app sets for a plugin command (src/app/api/plugins/runtime.rs,
// env.rs, panes.rs in Herdr's source). One inherited from the app's own environment would tell a
// command about another call: they go before this step sets its own.
export const HERDR_CALL_VARS = [
  "HERDR_SOCKET_PATH", "HERDR_ENV", "HERDR_BIN_PATH",
  "HERDR_PLUGIN_ID", "HERDR_PLUGIN_ROOT", "HERDR_PLUGIN_CONFIG_DIR", "HERDR_PLUGIN_STATE_DIR",
  "HERDR_PLUGIN_CONTEXT_JSON", "HERDR_PLUGIN_ACTION_ID", "HERDR_PLUGIN_EVENT", "HERDR_PLUGIN_EVENT_JSON",
  "HERDR_PLUGIN_ENTRYPOINT_ID", "HERDR_PLUGIN_CLICKED_URL", "HERDR_PLUGIN_LINK_HANDLER_ID",
  "HERDR_WORKSPACE_ID", "HERDR_TAB_ID", "HERDR_PANE_ID",
];

const trim = (path) => path.replace(/\/+$/, "");
const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const goodCommand = (c) => Array.isArray(c) && c.length > 0 && c.every((arg) => typeof arg === "string" && arg !== "");
const msg = (key, args = {}) => ({ key, args });
const skipped = (body) => ({ ran: [], notices: [{ title: msg("worktree.setupSkipped"), body }] });

// herdrFolders({ xdgConfig, xdgState, home }) → { config, state }, or null without a home
// folder: $XDG_CONFIG_HOME/herdr and $XDG_STATE_HOME/herdr when set, else ~/.config/herdr
// and ~/.local/state/herdr.
export function herdrFolders({ xdgConfig = "", xdgState = "", home = "" } = {}) {
  if (!home && (!xdgConfig || !xdgState)) return null;
  return {
    config: xdgConfig ? `${trim(xdgConfig)}/herdr` : `${trim(home)}/.config/herdr`,
    state: xdgState ? `${trim(xdgState)}/herdr` : `${trim(home)}/.local/state/herdr`,
  };
}

// What this computer's exec says of Herdr's folders and of the system: the two XDG variables,
// the home folder, then uname's name for the system.
const LOOKUP = 'printf "%s\\n%s\\n%s\\n" "$XDG_CONFIG_HOME" "$XDG_STATE_HOME" "$HOME"; uname -s';
// Herdr's name for the system it runs on: linux, macos, and windows for any other
// (current_platform in Herdr's src/app/api/plugins/manifest.rs).
const platformOf = (uname) => (uname === "Linux" ? "linux" : uname === "Darwin" ? "macos" : "windows");

// The commands to run: one per worktree.created command of each enabled plugin, in the
// list's order. enabled must be true itself, as Herdr writes it. A hook's own platforms, else
// the plugin's, must name this system when there are any.
function hooksOf(list, platform) {
  const hooks = [];
  for (const plugin of list) {
    if (!isObject(plugin) || plugin.enabled !== true || typeof plugin.plugin_id !== "string" || typeof plugin.plugin_root !== "string" || !plugin.plugin_root) continue;
    for (const hook of Array.isArray(plugin.events) ? plugin.events : []) {
      if (!isObject(hook) || hook.on !== SETUP_EVENT || !goodCommand(hook.command)) continue;
      const platforms = Array.isArray(hook.platforms) ? hook.platforms : Array.isArray(plugin.platforms) ? plugin.platforms : null;
      if (platforms && !platforms.includes(platform)) continue;
      const id = plugin.plugin_id;
      hooks.push({ id, name: typeof plugin.name === "string" && plugin.name ? plugin.name : id, root: plugin.plugin_root, command: hook.command });
    }
  }
  return hooks;
}

// The envelope Herdr's terminal app hands an event command (EventEnvelope and WorktreeInfo in
// Herdr's src/api/schema/): event is the kind's serialized name, data its fields in Herdr's
// order. Herdr's data also holds the workspace, and the worktree its open_workspace_id: there is
// no space yet here, as it opens after the setup. A detached worktree has no branch.
// label: the repository's name.
export function eventJson({ path, branch }, label) {
  const worktree = {
    path, ...(branch ? { branch } : {}),
    is_bare: false, is_detached: !branch, is_prunable: false, is_linked_worktree: true, label,
  };
  return JSON.stringify({ event: "worktree_created", data: { type: "worktree_created", worktree } });
}

// The last lines of what a command said, its URL credentials hidden before the cut: a cut can
// leave a URL's user and password without its scheme, where no hider finds them. cut: the
// supervisor kept only the end, whose first line may have lost its start.
function tail(text, cut, hide) {
  let s = String(text ?? "");
  if (cut) s = s.includes("\n") ? s.slice(s.indexOf("\n") + 1) : "";
  return hide(s).trim().split("\n").slice(-3).join(" ").slice(-400);
}

// runWorktreeSetup({ exec, read, hide, worktree, label, windows, home, timeout, killAfter })
//   → { ran, notices }
//   exec: Herdr's exec on this computer; read(file) → text, null when there is no file,
//   rejects when it can't be read (Herdr's readTextFile); hide(text) → text with URL credentials
//   hidden; worktree: { path, branch } (branch null for a detached HEAD); label: the
//   repository's name; windows: this computer runs Windows; home: Herdr's home folder, for an
//   environment without HOME.
//   ran: the plugin ids whose command was handed to the supervisor, in order. notices: the
//   warnings to show, each { title, body } as { key, args }: one when the setup can't run here
//   (Windows, the environment can't be read, no node, the plugin list can't be read or isn't a
//   list), else one per command that failed, ran past `timeout` or couldn't start (the
//   commands after it still run). No plugins.json: nothing at all.
export async function runWorktreeSetup({ exec, read, hide, worktree, label = "", windows = false, home = "", timeout = SETUP_TIMEOUT, killAfter = KILL_AFTER }) {
  if (windows) return skipped(msg("worktree.setupWindows"));
  let said;
  try {
    const r = await exec("/bin/sh", ["-c", LOOKUP]);
    if (r.code !== 0) return skipped(msg("worktree.setupNoEnv", { err: String(r.stderr || r.stdout || `exit ${r.code}`).trim() }));
    said = String(r.stdout).split("\n");
  } catch (error) {
    return skipped(msg("worktree.setupNoEnv", { err: String(error?.message ?? error) }));
  }
  const [xdgConfig = "", xdgState = "", own = "", uname = ""] = said;
  const folders = herdrFolders({ xdgConfig, xdgState, home: own || home });
  if (!folders) return skipped(msg("worktree.setupNoHome"));
  const config = trim(folders.config), state = trim(folders.state);
  const file = `${config}/plugins.json`;
  let text;
  try { text = await read(file); } catch (error) { return skipped(msg("worktree.setupUnread", { file, err: String(error?.message ?? error) })); }
  if (text == null) return { ran: [], notices: [] };
  let list;
  try { list = JSON.parse(text); } catch { list = null; }
  if (!Array.isArray(list)) return skipped(msg("worktree.setupBroken", { file }));
  const event = eventJson(worktree, label);
  const ran = [], notices = [];
  for (const hook of hooksOf(list, platformOf(uname.trim()))) {
    const job = {
      argv: hook.command, cwd: hook.root, id: hook.id, config, state, drop: HERDR_CALL_VARS,
      env: { HERDR_PLUGIN_ROOT: hook.root, HERDR_PLUGIN_ID: hook.id, HERDR_PLUGIN_EVENT: SETUP_EVENT, HERDR_PLUGIN_EVENT_JSON: event },
      timeout, killAfter, keep: OUTPUT_KEEP,
    };
    let r;
    try {
      r = await exec("/bin/sh", ["-c", LAUNCH, SETUP_SCRIPT, JSON.stringify(job)], { timeout: timeout + killAfter + EXEC_SLACK });
    } catch (error) {
      ran.push(hook.id);
      notices.push({ title: msg("worktree.setupFailed", { plugin: hook.name }), body: msg("worktree.setupStart", { err: String(error?.message ?? error) }) });
      continue;
    }
    if (String(r.stdout).startsWith(NO_NODE)) return { ran, notices: [...notices, { title: msg("worktree.setupSkipped"), body: msg("worktree.setupNoNode") }] };
    ran.push(hook.id);
    const body = outcome(r, timeout, hide);
    if (body) notices.push({ title: msg("worktree.setupFailed", { plugin: hook.name }), body });
  }
  return { ran, notices };
}

// The supervisor's answer as a notice's body, null when the command worked.
function outcome(r, timeout, hide) {
  let a = null;
  try { a = JSON.parse(String(r.stdout).trim().split("\n").pop()); } catch { a = null; }
  if (!isObject(a)) return msg("worktree.setupStart", { err: tail(r.stderr || r.stdout || `exit ${r.code}`, false, hide) });
  if (!a.started) return msg("worktree.setupStart", { err: hide(String(a.error ?? "")) });
  if (a.timedOut) return msg("worktree.setupTimeout", { minutes: Math.round(timeout / 60000) || 1 });
  if (a.code === 0) return null;
  const said = tail(a.err, a.errCut, hide) || tail(a.out, a.outCut, hide);
  return msg("worktree.setupExit", { code: a.code ?? a.signal ?? "?", said });
}

// The supervisor, run by node with the job as its one argument. Folders, as Herdr makes them
// (src/plugin_paths.rs and plugin_managed_path_component in src/api/schema/plugins.rs): the
// config folder is made, or copied from an older folder for the plugin when there is one and the
// config folder isn't there yet; the state folder is made. A folder that can't be made stops the
// command before it starts, as in Herdr.
export const SETUP_SCRIPT = String.raw`
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");
const J = JSON.parse(process.argv[1]);
const answer = (o) => { fs.writeSync(1, JSON.stringify(o) + "\n"); process.exit(0); };
const sha12 = (v) => crypto.createHash("sha256").update(v, "utf8").digest("hex").slice(0, 12);
const reserved = (v) => /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/.test(v.split(".")[0].toUpperCase());
function configPart(id) {
  let c = "";
  for (const b of Buffer.from(id, "utf8")) {
    const keep = (b >= 97 && b <= 122) || (b >= 48 && b <= 57) || b === 46 || b === 95 || b === 45;
    c += keep ? String.fromCharCode(b) : "%" + b.toString(16).toUpperCase().padStart(2, "0");
  }
  if (c.endsWith(".")) c = c.slice(0, -1) + "%2E";
  if (!c) return "%plugin";
  if (reserved(c)) c = "%" + c;
  if (c.length > 120) { const h = sha12(id); return c.slice(0, 120 - h.length - 1) + "-" + h; }
  return c;
}
function managedPart(id) {
  let slug = Array.from(id, (ch) => (/^[A-Za-z0-9._-]$/.test(ch) ? ch : "-")).join("");
  while (slug.includes("--")) slug = slug.split("--").join("-");
  slug = slug.replace(/^[-_.]+|[-_.]+$/g, "");
  slug = slug ? Array.from(slug).slice(0, 80).join("") : "plugin";
  if (reserved(slug)) slug = slug.split(".").join("-");
  return slug + "-" + sha12(id);
}
const plugins = path.join(J.config, "plugins");
const configDir = path.join(plugins, "config", configPart(J.id));
const stateDir = path.join(J.state, "plugins", configPart(J.id));
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
try {
  if (!fs.existsSync(configDir)) {
    const hashed = path.join(plugins, managedPart(J.id));
    const old = ["config", "github", "github-installations", ".locks"].includes(J.id) ? null : path.resolve(plugins, J.id);
    const legacy = [old !== hashed ? old : null, hashed].filter(Boolean).find(isDir);
    if (legacy) fs.cpSync(legacy, configDir, { recursive: true, dereference: true });
  }
  fs.mkdirSync(configDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });
} catch (e) { answer({ started: false, error: String(e.message) }); }
const env = Object.assign({}, process.env);
for (const k of J.drop) delete env[k];
Object.assign(env, J.env, { HERDR_PLUGIN_CONFIG_DIR: configDir, HERDR_PLUGIN_STATE_DIR: stateDir });
// Unlinked files, not pipes, take the output: what the command leaves running can write on
// without a reader and without holding this answer back.
const sink = () => {
  const p = path.join(os.tmpdir(), "herdr-setup-" + process.pid + "-" + crypto.randomBytes(6).toString("hex"));
  const fd = fs.openSync(p, "w+");
  fs.unlinkSync(p);
  return fd;
};
let out, err;
try { out = sink(); err = sink(); } catch (e) { answer({ started: false, error: String(e.message) }); }
const end = (fd) => {
  const size = fs.fstatSync(fd).size, n = Math.min(size, J.keep), b = Buffer.alloc(n);
  fs.readSync(fd, b, 0, n, size - n);
  return [b.toString("utf8"), size > n];
};
let child;
try { child = spawn(J.argv[0], J.argv.slice(1), { cwd: J.cwd, env, stdio: ["ignore", out, err], detached: true }); }
catch (e) { answer({ started: false, error: String(e.message) }); }
child.on("error", (e) => answer({ started: false, error: String(e.message) }));
let late = false;
const group = (sig) => { try { process.kill(-child.pid, sig); return true; } catch { return false; } };
child.on("exit", (code, signal) => {
  if (late) return;
  const [o, oc] = end(out), [e, ec] = end(err);
  answer({ started: true, code, signal, timedOut: false, out: o, outCut: oc, err: e, errCut: ec });
});
setTimeout(() => {
  late = true;
  group("SIGTERM");
  const until = Date.now() + J.killAfter;
  const tick = setInterval(() => {
    if (group(0) && Date.now() < until) return;
    clearInterval(tick);
    group("SIGKILL");
    answer({ started: true, timedOut: true });
  }, 50);
}, J.timeout);
`;
