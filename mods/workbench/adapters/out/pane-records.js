// The record pane-family.js tells this mod's git screens and viewers apart by, as Herdr's
// shared state holds it. The git screens write it in ui.js (claimTab, newTab, splitPane).
import { shared } from "herdr";
import { GIT_TABS } from "../../core/app/pane-family.js";

// paneRecords() → { git }, what pane-family.js familyOf reads.
export const paneRecords = () => ({ git: shared(GIT_TABS) ?? {} });
