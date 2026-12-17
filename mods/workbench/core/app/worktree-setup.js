// The worktree setup step after New Worktree: every enabled Herdr plugin with a
// `worktree.created` event command, run one after another the way Herdr's terminal app runs
// an event command. No herdr import: the caller hands in exec, the file reader and Herdr's
// folders. docs/design.md ("새 워크트리") has the variables and what differs from Herdr.
//
//   herdrFolders({ xdgConfig, xdgState, home })   Herdr's config and state folders
//   runWorktreeSetup({ exec, read, folders, worktree, timeout?, now? })   → { ran, notices }

export const SETUP_EVENT = "worktree.created";
// The most one command may take; Herdr's exec allows up to 10 minutes in one call.
export const SETUP_TIMEOUT = 5 * 60 * 1000;

const trim = (path) => path.replace(/\/+$/, "");
const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const goodCommand = (c) => Array.isArray(c) && c.length > 0 && c.every((arg) => typeof arg === "string" && arg !== "");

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

// A plugin id as one folder name, as Herdr makes it: any byte but a lowercase ASCII letter,
// a digit, ".", "_" or "-" as %XX, a last "." as %2E. Herdr hashes an id past 120
// characters; such an id isn't handled here.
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

// The commands to run: one per worktree.created command of each enabled plugin, in the
// list's order. enabled must be true itself, as Herdr writes it.
function hooksOf(list, { config, state, worktree }) {
  const event = eventJson(worktree);
  const hooks = [];
  for (const plugin of list) {
    if (!isObject(plugin) || plugin.enabled !== true || typeof plugin.plugin_id !== "string" || typeof plugin.plugin_root !== "string" || !plugin.plugin_root) continue;
    for (const hook of Array.isArray(plugin.events) ? plugin.events : []) {
      if (!isObject(hook) || hook.on !== SETUP_EVENT || !goodCommand(hook.command)) continue;
      const id = plugin.plugin_id, part = component(id);
      const dirs = [`${config}/plugins/config/${part}`, `${state}/plugins/${part}`];
      const env = {
        HERDR_PLUGIN_ROOT: plugin.plugin_root,
        HERDR_PLUGIN_CONFIG_DIR: dirs[0],
        HERDR_PLUGIN_STATE_DIR: dirs[1],
        HERDR_PLUGIN_EVENT: SETUP_EVENT,
        HERDR_PLUGIN_EVENT_JSON: event,
      };
      // Herdr's exec takes no environment: `env` sets it for the command.
      const argv = ["env", ...Object.entries(env).map(([k, v]) => `${k}=${v}`), ...hook.command];
      hooks.push({ id, name: typeof plugin.name === "string" && plugin.name ? plugin.name : id, cwd: plugin.plugin_root, argv, dirs });
    }
  }
  return hooks;
}

// The envelope Herdr's terminal app hands an event command, with the fields plugins are
// documented to read. Herdr's data also holds the workspace; there is none yet here, as the
// space opens after the setup. A detached worktree has no branch.
function eventJson({ path, branch }) {
  const worktree = { path, ...(branch ? { branch } : {}) };
  return JSON.stringify({ event: SETUP_EVENT, data: { type: "worktree_created", worktree } });
}

// The last lines a failing command said, for the notice.
const tail = (text) => String(text ?? "").trim().split("\n").slice(-3).join(" ").slice(-400);
const msg = (key, args = {}) => ({ key, args });

// One command: makes the plugin's folders, then runs it in its folder for at most
// `timeout` ms. → null when it worked, else the notice's body. Herdr's exec rejects both
// past the timeout and when the program can't start: the time taken tells them apart.
async function runHook(exec, hook, timeout, now) {
  const started = now();
  try {
    const made = await exec("mkdir", ["-p", ...hook.dirs]);
    if (made.code !== 0) return msg("worktree.setupStart", { err: tail(made.stderr || made.stdout) || "mkdir failed." });
    const r = await exec(hook.argv[0], hook.argv.slice(1), { cwd: hook.cwd, timeout });
    if (r.code === 0) return null;
    return msg("worktree.setupExit", { code: r.code, said: tail(r.stderr) || tail(r.stdout) });
  } catch (error) {
    if (now() - started >= timeout) return msg("worktree.setupTimeout", { minutes: Math.round(timeout / 60000) || 1 });
    return msg("worktree.setupStart", { err: String(error?.message ?? error) });
  }
}

// runWorktreeSetup({ exec, read, folders, worktree, timeout, now }) → { ran, notices }
//   exec: Herdr's exec on this computer; read(file) → text, null when there is no file,
//   rejects when it can't be read (Herdr's readTextFile); folders: herdrFolders's answer;
//   worktree: { path, branch } (branch null for a detached HEAD).
//   ran: the plugin ids whose command started, in order. notices: the warnings to show,
//   each { title, body } as { key, args }: one when the plugin list can't be read or isn't a
//   list (nothing runs then), else one per command that failed, ran past `timeout` or
//   couldn't start (the commands after it still run). No plugins.json: nothing at all.
export async function runWorktreeSetup({ exec, read, folders, worktree, timeout = SETUP_TIMEOUT, now = Date.now }) {
  const skipped = (body) => ({ ran: [], notices: [{ title: msg("worktree.setupSkipped"), body }] });
  if (!folders) return skipped(msg("worktree.setupNoHome"));
  const config = trim(folders.config), state = trim(folders.state);
  const file = `${config}/plugins.json`;
  let text;
  try { text = await read(file); } catch (error) { return skipped(msg("worktree.setupUnread", { file, err: String(error?.message ?? error) })); }
  if (text == null) return { ran: [], notices: [] };
  let list;
  try { list = JSON.parse(text); } catch { list = null; }
  if (!Array.isArray(list)) return skipped(msg("worktree.setupBroken", { file }));
  const ran = [], notices = [];
  for (const hook of hooksOf(list, { config, state, worktree })) {
    ran.push(hook.id);
    const body = await runHook(exec, hook, timeout, now);
    if (body) notices.push({ title: msg("worktree.setupFailed", { plugin: hook.name }), body });
  }
  return { ran, notices };
}
