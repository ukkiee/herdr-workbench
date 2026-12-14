// What the Settings popup shows: its header and the Status items in two columns, grouped by
// Section, each row the item's name, whether it shows, and the reason it is hidden though on,
// when its reader gives one (an item's `why` from status-read.js statusItems). Pure: no
// `herdr`, tested by status-settings-rows.test.mjs.

import { STATUS_ITEMS, itemShown } from "../../../core/domain/status-items.js";

// The popup's size, px.
export const SETTINGS_POPUP = { width: 620, height: 430 };

// The Sections each column holds, top to bottom: every Section once (status-settings-rows.test.mjs).
export const SETTINGS_COLUMNS = [["agent"], ["git", "system"]];

// settingsModel(items, choices, t) → { head: { title, detail }, columns }: columns, as
// SETTINGS_COLUMNS, hold { id, title, rows } per Section, a row { id, title, on, why } per item
// of the table in its order. items: statusItems' (only their why is read: a message, or none).
// choices: the saved choices (status-settings.js), or null.
export function settingsModel(items, choices, t) {
  const whys = new Map(items.filter((item) => item.why).map((item) => [item.id, item.why]));
  const rowOf = (item) => {
    const why = whys.get(item.id);
    return { id: item.id, title: t(`status.item.${item.id}`), on: itemShown(item, choices), why: why ? t(why.key, why.args ?? {}) : null };
  };
  const rows = STATUS_ITEMS.map(rowOf);
  const sectionOf = (id) => ({ id, title: t(`status.section.${id}`), rows: rows.filter((row, i) => STATUS_ITEMS[i].section === id) });
  return {
    head: { title: t("status.settings.title"), detail: t("status.settings.shown", { shown: rows.filter((row) => row.on).length, total: rows.length }) },
    columns: SETTINGS_COLUMNS.map((column) => column.map(sectionOf)),
  };
}
