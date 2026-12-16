// What New Worktree needs beyond git: Herdr's own settings (worktrees.directory), the
// names in a folder of the space's machine (the free location, git-worktree.js
// worktreePlace), and the worktree setup step's Herdr plugins on this computer
// (worktree-setup.js), read and run here. Herdr's files are only read.

import { exec, readTextFile, home, appHome, window as hostWindow } from "herdr";
import { accessOf } from "./file-access.js";
import { readObjectFile } from "./app-files.js";
import { herdrFolders, setupHooks, runSetupHook } from "../../core/app/worktree-setup.js";

// readHerdrSettings() → app-files.js readObjectFile's answer for Herdr's settings.json in
// the app's home: { state: "missing" | "ok" | "broken" | "error", file, value?, err? }.
export const readHerdrSettings = () => readObjectFile(`${appHome()}/settings.json`);

// Prints the folder's names one a line, nothing when it isn't there; fails when it can't
// be read.
const NAMES = 'test -d "$1" || exit 0; ls -A "$1"';

// folderNames(on, folder) → Promise<string[]>: the names in `folder` on machine `on` (null:
// this computer), [] when there is no such folder. Rejects when they can't be read.
export async function folderNames(on, folder) {
  const r = await accessOf(on).run("sh", ["-c", NAMES, "sh", folder]);
  if (r.code !== 0) throw new Error((r.stderr || r.stdout || `ls exited ${r.code}`).trim());
  return r.stdout.split("\n").filter(Boolean);
}

// Herdr's folders follow the person's environment; exec runs in it.
const FOLDERS = 'printf "%s\\n%s\\n%s" "$XDG_CONFIG_HOME" "$XDG_STATE_HOME" "$HOME"';

// setupPlan(worktree) → worktree-setup.js setupHooks's answer for this computer's Herdr
// plugin list: { ok: true, hooks } or { ok: false, err, msg }. worktree: { path, branch }.
export async function setupPlan(worktree) {
  let folders = null, file = "plugins.json";
  try {
    const r = await exec("sh", ["-c", FOLDERS]);
    const [xdgConfig = "", xdgState = "", own = ""] = r.code === 0 ? r.stdout.split("\n") : [];
    folders = herdrFolders({ xdgConfig, xdgState, home: own || home() });
  } catch (error) {
    return setupHooks({ state: "error", file, err: String(error?.message ?? error) }, { worktree });
  }
  if (!folders) return setupHooks({ state: "error", file, err: "no home folder" }, { worktree });
  file = `${folders.config}/plugins.json`;
  let registry;
  try {
    const text = await readTextFile(file);
    registry = text == null ? { state: "missing", file } : { state: "ok", file, text };
  } catch (error) {
    registry = { state: "error", file, err: String(error?.message ?? error) };
  }
  return setupHooks(registry, { ...folders, platform: hostWindow()?.platform ?? null, worktree });
}

// runHook(hook) → worktree-setup.js runSetupHook's answer, on this computer.
export const runHook = (hook) => runSetupHook(exec, hook);
