// The worktree setup step after New Worktree: every enabled Herdr plugin with a
// `worktree.created` event command, run the way Herdr's terminal app runs an event command: all
// at once, once the new space is open, with nobody waiting on them. No herdr import: the caller
// hands in exec, the file reader and the hider of URL credentials. docs/design.md ("새 워크트리")
// has the variables and what differs from Herdr.
//
//   herdrFolders({ xdgConfig, xdgState, home })   Herdr's config and state folders
//   runWorktreeSetup({ exec, read, hide, worktree, label, windows?, home?, timeout?, report?,
//                      pause? }) → { ran, notices }
//
// Each command is one exec of `/bin/sh`, which makes the state folder and then becomes
// `env -u <another call's variables>… <plugin variables>… <command>`: the process exec started is
// the command itself, so exec's timeout stops the command.

export const SETUP_EVENT = "worktree.created";
// The most one command may take; Herdr's exec allows up to 10 minutes in one call.
export const SETUP_TIMEOUT = 5 * 60 * 1000;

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
// the home folder, then uname's name for the system, a NUL after each of the first three: a
// folder's path may hold a line break.
const LOOKUP = 'printf "%s\\0%s\\0%s\\0" "$XDG_CONFIG_HOME" "$XDG_STATE_HOME" "$HOME"; uname -s';
const LOOKUP_VALUES = 4;
// Herdr's name for the system it runs on: linux, macos, and windows for any other
// (current_platform in Herdr's src/app/api/plugins/manifest.rs).
const platformOf = (uname) => (uname === "Linux" ? "linux" : uname === "Darwin" ? "macos" : "windows");

// The first line RUN prints, alone, when it can't make the state folder; mkdir's words follow.
const NO_STATE = "@@no-state-folder";
// Run as `sh -c RUN <state folder> env …`: makes the state folder, then replaces itself with
// the rest of its arguments.
const RUN = `e=$(mkdir -p -- "$0" 2>&1) || { printf '%s\\n%s\\n' '${NO_STATE}' "$e"; exit 0; }
exec "$@"`;

// A platforms value: null when absent (none, or null), the list when it is a list of strings,
// else false. A malformed one runs nowhere: read as absent it would run everywhere.
const platformsOf = (v) => (v == null ? null : Array.isArray(v) && v.every((p) => typeof p === "string") ? v : false);

// The commands to run: one per worktree.created command of each enabled plugin, in the
// list's order. enabled must be true itself, as Herdr writes it. A hook's own platforms, else
// the plugin's, must name this system when there are any.
function hooksOf(list, platform) {
  const hooks = [];
  for (const plugin of list) {
    if (!isObject(plugin) || plugin.enabled !== true || typeof plugin.plugin_id !== "string" || typeof plugin.plugin_root !== "string" || !plugin.plugin_root) continue;
    for (const hook of Array.isArray(plugin.events) ? plugin.events : []) {
      if (!isObject(hook) || hook.on !== SETUP_EVENT || !goodCommand(hook.command)) continue;
      const own = platformsOf(hook.platforms);
      const platforms = own === null ? platformsOf(plugin.platforms) : own;
      if (platforms === false || (platforms && !platforms.includes(platform))) continue;
      const id = plugin.plugin_id;
      hooks.push({ id, name: typeof plugin.name === "string" && plugin.name ? plugin.name : id, root: plugin.plugin_root, command: hook.command });
    }
  }
  return hooks;
}

// A string's UTF-8 bytes.
function utf8(text) {
  const bytes = [];
  for (const ch of String(text)) {
    const c = ch.codePointAt(0);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return bytes;
}

const K256 = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

// sha256Hex(text) → the SHA-256 of text's UTF-8 bytes in lowercase hex. The app's engine has no
// crypto module, and Herdr names a long plugin folder with this hash.
export function sha256Hex(text) {
  const bytes = utf8(text);
  const bits = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? Math.floor(bits / 2 ** (8 * i)) & 255 : (bits >>> (8 * i)) & 255);
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = Array.from({ length: 64 }, () => 0);
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let at = 0; at < bytes.length; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[at + 4 * i] << 24) | (bytes[at + 4 * i + 1] << 16) | (bytes[at + 4 * i + 2] << 8) | bytes[at + 4 * i + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, k].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
  }
  return h.map((v) => (v >>> 0).toString(16).padStart(8, "0")).join("");
}

const reserved = (v) => /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/.test(v.split(".")[0].toUpperCase());

// A plugin's folder name under Herdr's plugin folders (plugin_config_path_component in Herdr's
// src/plugin_paths.rs): the id's UTF-8 bytes, all but lowercase ASCII letters, digits, ".", "_"
// and "-" as %XX, a last "." as %2E, an empty name %plugin, a Windows reserved name after a "%",
// and past 120 characters its start, "-" and 12 hex digits of the id's SHA-256.
export function folderPart(id) {
  let c = "";
  for (const b of utf8(id)) {
    const keep = (b >= 97 && b <= 122) || (b >= 48 && b <= 57) || b === 46 || b === 95 || b === 45;
    c += keep ? String.fromCharCode(b) : "%" + b.toString(16).toUpperCase().padStart(2, "0");
  }
  if (c.endsWith(".")) c = c.slice(0, -1) + "%2E";
  if (!c) return "%plugin";
  if (reserved(c)) c = "%" + c;
  if (c.length > 120) { const h = sha256Hex(id).slice(0, 12); return c.slice(0, 120 - h.length - 1) + "-" + h; }
  return c;
}

// The envelope Herdr's terminal app hands an event command (EventEnvelope and WorktreeInfo in
// Herdr's src/api/schema/): event is the kind's serialized name, data its fields in Herdr's
// order. Herdr's data also holds the workspace (WorkspaceInfo) and the worktree its
// open_workspace_id: both are Herdr server ids this app doesn't have (docs/design.md). A detached
// worktree has no branch. label: the repository's name.
export function eventJson({ path, branch }, label) {
  const worktree = {
    path, ...(branch ? { branch } : {}),
    is_bare: false, is_detached: !branch, is_prunable: false, is_linked_worktree: true, label,
  };
  return JSON.stringify({ event: "worktree_created", data: { type: "worktree_created", worktree } });
}

// Herdr's exec keeps the first 8 MiB of each stream (docs/herdr-mod-platform.md).
const OUTPUT_CAP = 8 * 1024 * 1024;
// How much of a stream's end a notice is made from. Hiding costs with the text's length and in
// the app's engine a task step is cut short (docs/design.md), while a hook may print megabytes.
const TAIL_WINDOW = 4096;
// The most characters read one by one in a step: megabytes of them take longer than the app's
// engine lets one step run (docs/herdr-mod-platform.md).
const SCAN = 1024 * 1024;

// Whether exec may have cut this stream at its cap: its UTF-8 bytes come within 3 of the cap (a
// character cut at the end may be dropped or replaced). Bytes are counted only when the length
// leaves it open, so a short output costs nothing. pause(): awaited after each SCAN.
async function atCap(text, pause) {
  const limit = OUTPUT_CAP - 3;
  if (text.length >= limit) return true;
  if (text.length * 3 < limit) return false;
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    // A surrogate pair is 4 bytes: 4 for its first half, none for its second.
    bytes += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c < 0xdc00 ? 4 : c >= 0xdc00 && c < 0xe000 ? 0 : 3;
    if (bytes >= limit) return true;
    if (i % SCAN === SCAN - 1) await pause();
  }
  return false;
}

// The index past a text's last character that isn't a space or a control character; 0 when
// it has none. pause(): awaited after each SCAN.
async function contentEnd(s, pause) {
  let end = s.length;
  for (;;) {
    const stop = Math.max(0, end - SCAN);
    while (end > stop && s.charCodeAt(end - 1) <= 32) end--;
    if (end > stop || end === 0) return end;
    await pause();
  }
}

// The last lines of what a command said, at most 400 characters, from the window at its end,
// URL credentials hidden before the cut to 400. end: the text's contentEnd. A window that starts
// inside a line leaves that line out: the cut may fall inside a URL's user part, where no hider
// finds it. null when that line is the last one.
function tail(s, end, hide) {
  let start = Math.max(0, end - TAIL_WINDOW);
  if (start > 0 && s.charCodeAt(start - 1) !== 10) {
    const line = s.indexOf("\n", start);
    if (line < 0 || line >= end) return null;
    start = line + 1;
  }
  return hide(s.slice(start, end)).trim().split("\n").slice(-3).join(" ").slice(-400);
}

// runWorktreeSetup({ exec, read, hide, worktree, label, windows, home, timeout, report, pause })
//   → { ran, notices }
//   exec: Herdr's exec on this computer; read(file) → text, null when there is no file,
//   rejects when it can't be read (Herdr's readTextFile); hide(text) → text with URL credentials
//   hidden; worktree: { path, branch } (branch null for a detached HEAD); label: the
//   repository's name; windows: this computer runs Windows; home: Herdr's home folder, for an
//   environment without HOME.
//   report(notice): called with each notice as soon as it is known, so one command that never
//   ends holds back no other's notice.
//   pause() → a promise that settles in a later step of the app's engine: awaited while
//   megabytes of a failed command's output are read.
//   ran: the plugin ids whose command was started, in the list's order. notices: the warnings
//   reported, each { title, body } as { key, args }: one when the setup can't run here (Windows,
//   the environment can't be read, the plugin list can't be read or isn't a list), else one per
//   command that failed, ran past `timeout` or couldn't start, in the order they ended. The
//   commands run together, each with its own time. No plugins.json: nothing at all. The answer
//   comes once every command has ended.
export async function runWorktreeSetup({ exec, read, hide, worktree, label = "", windows = false, home = "", timeout = SETUP_TIMEOUT, report = () => {}, pause = async () => {} }) {
  const notices = [];
  const tell = (title, body) => { const n = { title, body }; notices.push(n); report(n); };
  const skipped = (body) => { tell(msg("worktree.setupSkipped"), body); return { ran: [], notices }; };
  if (windows) return skipped(msg("worktree.setupWindows"));
  let said;
  try {
    const r = await exec("/bin/sh", ["-c", LOOKUP]);
    if (r.code !== 0) return skipped(msg("worktree.setupNoEnv", { err: String(r.stderr || r.stdout || `exit ${r.code}`).trim() }));
    said = String(r.stdout).split("\0");
    if (said.length !== LOOKUP_VALUES) return skipped(msg("worktree.setupNoEnv", { err: `sh: ${said.length}/${LOOKUP_VALUES} values` }));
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
  const hooks = hooksOf(list, platformOf(uname.trim()));
  await Promise.all(hooks.map(async (hook) => {
    const body = await runHook(exec, hook, { config, state, event, timeout, hide, pause });
    if (body) tell(msg("worktree.setupFailed", { plugin: hook.name }), body);
  }));
  return { ran: hooks.map((hook) => hook.id), notices };
}

// One command, as Herdr's terminal app starts it: in its plugin's folder, with its folders and
// the event. The config folder is only named: Herdr makes it when it moves an older one there,
// and a folder made here first would stop that move. → a notice's body, null when it worked.
async function runHook(exec, hook, { config, state, event, timeout, hide, pause }) {
  const part = folderPart(hook.id);
  const stateDir = `${state}/plugins/${part}`;
  const env = {
    HERDR_PLUGIN_ROOT: hook.root, HERDR_PLUGIN_CONFIG_DIR: `${config}/plugins/config/${part}`, HERDR_PLUGIN_STATE_DIR: stateDir,
    HERDR_PLUGIN_ID: hook.id, HERDR_PLUGIN_EVENT: SETUP_EVENT, HERDR_PLUGIN_EVENT_JSON: event,
  };
  const args = [
    "-c", RUN, stateDir, "env",
    ...HERDR_CALL_VARS.flatMap((name) => ["-u", name]),
    ...Object.entries(env).map(([name, value]) => `${name}=${value}`),
    ...hook.command,
  ];
  const started = Date.now();
  let r;
  try {
    r = await exec("/bin/sh", args, { cwd: hook.root, timeout });
  } catch (error) {
    // exec rejects both past its timeout and when it can't start; only the first takes the time.
    if (Date.now() - started >= timeout) return msg("worktree.setupTimeout", { minutes: Math.round(timeout / 60000) || 1 });
    return msg("worktree.setupStart", { err: hide(String(error?.message ?? error)) });
  }
  const out = String(r.stdout ?? ""), err = String(r.stderr ?? "");
  if (out.startsWith(`${NO_STATE}\n`)) {
    const why = out.slice(NO_STATE.length + 1);
    return msg("worktree.setupStart", { err: tail(why, await contentEnd(why, pause), hide) ?? "" });
  }
  if (r.code === 0) return null;
  // stderr when it says anything, else stdout. A stream exec cut shows none of its words: its
  // real end is gone, and the cut may fall inside a URL's credentials. Nor does one whose last
  // line is longer than the window tail() looks at.
  const errEnd = await contentEnd(err, pause);
  const said = errEnd > 0 ? err : out, end = errEnd > 0 ? errEnd : await contentEnd(out, pause);
  const cut = msg("worktree.setupExitCut", { code: r.code ?? "?" });
  if (await atCap(said, pause)) return cut;
  const last = tail(said, end, hide);
  return last === null ? cut : msg("worktree.setupExit", { code: r.code ?? "?", said: last });
}
