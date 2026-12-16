// The worktree setup step after New Worktree: the Herdr plugins that run when a worktree is
// made (a `worktree.created` event command), run the way Herdr runs an event command. No
// herdr import: the caller reads the plugin list and hands `exec` in.
//
//   herdrFolders({ xdgConfig, xdgState, home })   Herdr's config and state folders
//   setupHooks(registry, { config, state, platform, worktree })   which commands run, with what
//   runSetupHook(exec, hook, { timeout? })        one command; never throws
//
// What a command gets follows Herdr's src/app/api/plugins/runtime.rs (start_plugin_command,
// run_plugin_event_hooks) and src/plugin_paths.rs. What it doesn't get, as no Herdr server
// runs it here: HERDR_SOCKET_PATH, HERDR_BIN_PATH, and the workspace, tab and pane ids
// (the space opens after the setup). docs/design.md has the whole contract.

export const SETUP_EVENT = "worktree.created";
// The most one command may take: the step waits that long, then goes on without it.
export const SETUP_TIMEOUT = 5 * 60 * 1000;
// Herdr marks a plugin whose manifest it couldn't read this way (src/persist/plugin_registry.rs)
// and runs none of its commands.
const MANIFEST_LOST = "manifest unavailable: ";

const refused = (err, msg) => ({ ok: false, err, msg });
const trim = (path) => path.replace(/\/+$/, "");

// herdrFolders({ xdgConfig, xdgState, home }) → { config, state }, or null without a home
// folder: $XDG_CONFIG_HOME/herdr and $XDG_STATE_HOME/herdr when set, else ~/.config/herdr
// and ~/.local/state/herdr (Herdr's src/config/io.rs config_dir, state_dir).
export function herdrFolders({ xdgConfig = "", xdgState = "", home = "" } = {}) {
  if (!home && (!xdgConfig || !xdgState)) return null;
  return {
    config: xdgConfig ? `${trim(xdgConfig)}/herdr` : `${trim(home)}/.config/herdr`,
    state: xdgState ? `${trim(xdgState)}/herdr` : `${trim(home)}/.local/state/herdr`,
  };
}

// A plugin id as one folder name, as Herdr makes it (plugin_config_path_component): any
// byte but a lowercase ASCII letter, a digit, ".", "_" or "-" as %XX, a last "." as %2E.
// Herdr also hashes an id past 120 characters; such an id isn't handled here.
function component(id) {
  let out = "";
  for (const c of id) {
    const code = c.charCodeAt(0);
    // encodeURIComponent gives a character's UTF-8 bytes as %XX, but leaves some ASCII as it is.
    out += /[a-z0-9._-]/.test(c) ? c : code < 128 ? `%${code.toString(16).toUpperCase().padStart(2, "0")}` : encodeURIComponent(c);
  }
  if (out.endsWith(".")) out = `${out.slice(0, -1)}%2E`;
  return out || "%plugin";
}

const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const goodCommand = (c) => Array.isArray(c) && c.length > 0 && c.every((arg) => typeof arg === "string" && arg !== "");

// setupHooks(registry, { config, state, platform, worktree: { path, branch } }) →
// { ok: true, hooks: [{ id, name, cwd, argv, dirs }] } or { ok: false, err, msg }.
//   registry: Herdr's plugins.json read: { state: "missing" | "ok" | "error", file, text?, err? }.
//   No list: nothing to run. One that can't be read or isn't a list of plugins: refused.
//   A hook per worktree.created command of each enabled plugin, in the list's order, but one
//   whose manifest Herdr lost, whose platforms (the command's, else the plugin's) leave out
//   `platform` (Herdr's window().platform: "macos" | "linux" | "windows"), or whose command
//   Herdr wouldn't run (empty, or an empty argument).
//   argv: `env` with Herdr's variables, then the command; cwd: the plugin's folder; dirs:
//   its config and state folders, which Herdr makes before it runs a command.
export function setupHooks(registry, { config, state, platform, worktree }) {
  const file = registry?.file ?? "plugins.json";
  if (registry?.state === "missing") return { ok: true, hooks: [] };
  if (registry?.state !== "ok") return refused(`Herdr's plugin list (${file}) can't be read, so no worktree setup ran: ${registry?.err ?? ""}`, { key: "worktree.setupUnread", args: { file, err: registry?.err ?? "" } });
  let list;
  try { list = JSON.parse(registry.text); } catch { list = null; }
  if (!Array.isArray(list)) return refused(`Herdr's plugin list (${file}) isn't a list of plugins, so no worktree setup ran.`, { key: "worktree.setupBroken", args: { file } });
  const event = eventJson(worktree);
  const hooks = [];
  for (const plugin of list) {
    if (!isObject(plugin) || plugin.enabled !== true || typeof plugin.plugin_id !== "string" || typeof plugin.plugin_root !== "string" || !plugin.plugin_root) continue;
    if (Array.isArray(plugin.warnings) && plugin.warnings.some((w) => typeof w === "string" && w.startsWith(MANIFEST_LOST))) continue;
    for (const hook of Array.isArray(plugin.events) ? plugin.events : []) {
      if (!isObject(hook) || hook.on !== SETUP_EVENT || !goodCommand(hook.command)) continue;
      const platforms = Array.isArray(hook.platforms) ? hook.platforms : Array.isArray(plugin.platforms) ? plugin.platforms : null;
      if (platforms && !platforms.includes(platform)) continue;
      const id = plugin.plugin_id, part = component(id);
      const dirs = [`${trim(config)}/plugins/config/${part}`, `${trim(state)}/plugins/${part}`];
      const env = {
        HERDR_PLUGIN_ROOT: plugin.plugin_root,
        HERDR_PLUGIN_CONFIG_DIR: dirs[0],
        HERDR_PLUGIN_STATE_DIR: dirs[1],
        HERDR_ENV: "1",
        HERDR_PLUGIN_ID: id,
        HERDR_PLUGIN_CONTEXT_JSON: "{}",
        HERDR_PLUGIN_EVENT: SETUP_EVENT,
        HERDR_PLUGIN_EVENT_JSON: event,
      };
      hooks.push({ id, name: typeof plugin.name === "string" && plugin.name ? plugin.name : id, cwd: plugin.plugin_root, argv: ["env", ...Object.entries(env).map(([k, v]) => `${k}=${v}`), ...hook.command], dirs });
    }
  }
  return { ok: true, hooks };
}

// The event as Herdr's EventEnvelope serializes it (src/api/schema/events.rs): the kind in
// snake case, the data tagged by type, the worktree as WorktreeInfo. Herdr's data also
// holds the workspace; there is none yet here. label: the branch, else the folder's name.
function eventJson({ path, branch }) {
  const label = branch || path.slice(path.lastIndexOf("/") + 1);
  const worktree = { path, ...(branch ? { branch } : {}), is_bare: false, is_detached: !branch, is_prunable: false, is_linked_worktree: true, label };
  return JSON.stringify({ event: "worktree_created", data: { type: "worktree_created", worktree } });
}

// The last lines a failing command said, for the notice.
const tail = (text) => String(text ?? "").trim().split("\n").slice(-3).join(" ").slice(-400);

// runSetupHook(exec, hook, { timeout }) → { ok: true } or { ok: false, code?, err }: makes
// the plugin's folders, then runs the command in its folder for at most `timeout` ms.
// code: the exit code of a command that failed; without it, the command didn't finish (past
// its time, or it couldn't start) and err says why.
export async function runSetupHook(exec, hook, { timeout = SETUP_TIMEOUT } = {}) {
  try {
    const made = await exec("mkdir", ["-p", ...hook.dirs]);
    if (made.code !== 0) return { ok: false, err: tail(made.stderr || made.stdout) || "mkdir failed." };
    const r = await exec(hook.argv[0], hook.argv.slice(1), { cwd: hook.cwd, timeout });
    if (r.code === 0) return { ok: true };
    return { ok: false, code: r.code, err: tail(r.stderr) || tail(r.stdout) };
  } catch (error) {
    return { ok: false, err: String(error?.message ?? error) };
  }
}
