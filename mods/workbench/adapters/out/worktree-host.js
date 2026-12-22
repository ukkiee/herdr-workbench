// What New Worktree needs beyond git: Herdr's own settings (worktrees.directory), the
// home folder of the space's machine (file-access.js), and the setup step's Herdr plugins
// on this computer (worktree-setup.js). Herdr's files are only read.

import { exec, readTextFile, appHome, home, window as hostWindow } from "herdr";
import { accessOf } from "./file-access.js";
import { hideCredentials } from "./git-console.js";
import { makeGit } from "./git.js";
import { setupFacts } from "../../core/app/git-worktree.js";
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

// worktreeSetup({ path, root, branch }, report, clock) → worktree-setup.js runWorktreeSetup's
// answer, on this computer: { ran, notices }, each notice also given to report as it comes. The
// checkout's branch and the repository's name are read here first (git-worktree.js setupFacts),
// with the serving copy's clock (clock: its wait) so a git that never answers is given up on.
// The same clock ends a step while a long output is read; without one it is read in one step.
export async function worktreeSetup(made, report, clock) {
  const pause = () => new Promise((resolve) => {
    try { if (clock) clock(0, resolve); else resolve(); } catch { resolve(); }
  });
  const { worktree, label } = await setupFacts(makeGit(exec, null, { wait: clock }), made);
  return runWorktreeSetup({
    exec, read: readTextFile, hide: hideCredentials, worktree, label, report, pause,
    windows: hostWindow()?.platform === "windows", home: home(),
  });
}
