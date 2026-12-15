// The Status bar's item table: every Status item, its Section and whether it shows when the
// person has chosen nothing. The Status bar draws the items in this order and the Settings
// popup lists them from it, so an item a new reader brings is one more row here. Pure: no
// `herdr`, tested by status-items.test.mjs.

export const SECTIONS = ["agent", "git", "system"];

// id: the item's name in saved settings and on screen. section: one of SECTIONS. shown: the
// default when nothing is saved for the id.
export const STATUS_ITEMS = [
  { id: "model", section: "agent", shown: true },
  { id: "context", section: "agent", shown: true },
  { id: "cache", section: "agent", shown: true },
  { id: "tokens", section: "agent", shown: true },
  { id: "limits", section: "agent", shown: true },
  { id: "version", section: "agent", shown: true },
  { id: "branch", section: "git", shown: true },
  { id: "sync", section: "git", shown: true },
  { id: "operation", section: "git", shown: true },
  { id: "pr", section: "git", shown: true },
  { id: "cpu", section: "system", shown: true },
  { id: "memory", section: "system", shown: true },
  { id: "pressure", section: "system", shown: true },
  { id: "disk", section: "system", shown: true },
];

// itemShown(item, saved) → whether the item shows. saved: the person's choices by id (the
// settings store's), or null. Only a true or false counts as a choice.
export function itemShown(item, saved) {
  const chosen = saved?.[item.id];
  return typeof chosen === "boolean" ? chosen : item.shown;
}
