// What New Worktree needs beyond git: Herdr's own settings (worktrees.directory) and the
// file system of the space's machine (worktree-folder.js, through file-access.js). Herdr's
// file is only read.

import { readTextFile, appHome } from "herdr";
import { accessOf } from "./file-access.js";
import { folderPlace, pathTaken } from "./worktree-folder.js";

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

// placeOn(on) → folderPlace on machine `on`; takenOn(on) → pathTaken there.
export const placeOn = (on) => (folder) => folderPlace(accessOf(on).run, folder);
export const takenOn = (on) => (path) => pathTaken(accessOf(on).run, path);
