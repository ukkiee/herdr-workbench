// What New Worktree needs beyond git: Herdr's own settings (worktrees.directory), the
// home folder of the space's machine (file-access.js), and the setup step's Herdr plugins
// on this computer (worktree-setup.js). Herdr's files are only read.

import { exec, readTextFile, appHome, home } from "herdr";
import { accessOf } from "./file-access.js";
import { herdrFolders, runWorktreeSetup } from "../../core/app/worktree-setup.js";

// readHerdrSettings() → { state: "missing" | "ok" | "error", file, text?, err? }: Herdr's
// settings.json in the app's home, for git-worktree.js worktreesRoot to parse.
export async function readHerdrSettings() {
  const file = `${appHome()}/settings.json`;
  try {
    const text = await readTextFile(file);
    return text == null ? { state: "missing", file } : { state: "ok", file, text };
  } catch (error) {
    return { state: "error", file, err: String(error?.message ?? error) };
  }
}

// homeOn(on) → Promise<string | null>: the home folder of machine `on` (null: this computer),
// null when it can't be read.
export const homeOn = (on) => accessOf(on).home().catch(() => null);

// Herdr's folders follow the person's environment, which exec runs in.
const FOLDERS = 'printf "%s\\n%s\\n%s" "$XDG_CONFIG_HOME" "$XDG_STATE_HOME" "$HOME"';

// worktreeSetup(worktree) → worktree-setup.js runWorktreeSetup's answer, on this computer:
// { ran, notices }. worktree: { path, branch }. Without sh the home folder comes from Herdr.
export async function worktreeSetup(worktree) {
  let said = [];
  try {
    const r = await exec("sh", ["-c", FOLDERS]);
    if (r.code === 0) said = r.stdout.split("\n");
  } catch { /* Herdr's home() below */ }
  const [xdgConfig = "", xdgState = "", own = ""] = said;
  return runWorktreeSetup({ exec, read: readTextFile, folders: herdrFolders({ xdgConfig, xdgState, home: own || home() }), worktree });
}
