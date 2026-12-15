// What the Settings popup shows: its header and the Status items of the Sections the Status bar
// draws (status-read.js DRAWN_SECTIONS) in two columns, grouped by Section, each row the item's
// name, whether it shows, and the reason it is hidden though on, when its reader gives one (an
// item's `why` from status-read.js statusItems). Pure: no `herdr`, tested by
// status-settings-rows.test.mjs.

import { STATUS_ITEMS, itemShown } from "../../../core/domain/status-items.js";
import { DRAWN_SECTIONS } from "../../../core/app/status-read.js";

// The popup's size, px.
export const SETTINGS_POPUP = { width: 620, height: 430 };

// The Sections each column holds, top to bottom: every Section once (status-settings-rows.test.mjs).
export const SETTINGS_COLUMNS = [["agent"], ["git", "system"]];

// settingsModel(items, choices, t, drawn?) → { head: { title, detail }, columns }: columns, as
// SETTINGS_COLUMNS with only the drawn Sections and no empty column, hold { id, title, rows } per
// Section, a row { id, title, on, why } per item of the table in its order; the count is of those
// rows. items: statusItems' (only their why is read: a message, or none). choices: the saved
// choices (status-settings.js), or null; those of other Sections are left as they are.
// drawn: the Sections listed, DRAWN_SECTIONS by default; the popup gives those the bar draws on
// this platform (status-read.js sectionsOn).
export function settingsModel(items, choices, t, drawn = DRAWN_SECTIONS) {
  const whys = new Map(items.filter((item) => item.why).map((item) => [item.id, item.why]));
  const rowOf = (item) => {
    const why = whys.get(item.id);
    return { id: item.id, title: t(`status.item.${item.id}`), on: itemShown(item, choices), why: why ? t(why.key, why.args ?? {}) : null };
  };
  const listed = STATUS_ITEMS.filter((item) => drawn.includes(item.section));
  const rows = listed.map(rowOf);
  const sectionOf = (id) => ({ id, title: t(`status.section.${id}`), rows: rows.filter((row, i) => listed[i].section === id) });
  return {
    head: { title: t("status.settings.title"), detail: t("status.settings.shown", { shown: rows.filter((row) => row.on).length, total: rows.length }) },
    columns: SETTINGS_COLUMNS.map((column) => column.filter((id) => drawn.includes(id)).map(sectionOf)).filter((column) => column.length > 0),
  };
}
