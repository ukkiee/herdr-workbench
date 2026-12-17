// What New Worktree needs beyond git: Herdr's own settings (worktrees.directory), the
// home folder of the space's machine (file-access.js), and the setup step's Herdr plugins
// on this computer (worktree-setup.js). Herdr's files are only read.

import { exec, readTextFile, appHome, home, window as hostWindow } from "herdr";
import { accessOf } from "./file-access.js";
import { hideCredentials } from "./git-console.js";
import { runWorktreeSetup } from "../../core/app/worktree-setup.js";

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

// worktreeSetup(worktree, label) → worktree-setup.js runWorktreeSetup's answer, on this
// computer: { ran, notices }. worktree: { path, branch }; label: the repository's name.
export function worktreeSetup(worktree, label) {
  return runWorktreeSetup({
    exec, read: readTextFile, hide: hideCredentials, worktree, label,
    windows: hostWindow()?.platform === "windows", home: home(),
  });
}
