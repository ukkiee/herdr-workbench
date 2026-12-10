// The listed extensions by group (extensions.json), read from the installed mod under the app
// home while the mod runs: a mod cannot import JSON or ask where its files are (ADR 0008).
import { appHome, readTextFile } from "herdr";
import { groupsOf } from "../../core/domain/views.js";
import { ASSETS } from "../../core/ports/mod-name.js";

// Rejects when the file is missing, can't be read or isn't JSON (views.js groupsOf).
export async function readListed() {
  return groupsOf(await readTextFile(`${appHome()}/${ASSETS}extensions.json`));
}
