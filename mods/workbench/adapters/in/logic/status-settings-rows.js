// What the Settings popup shows: its header and the Status items of the Sections the Status bar
// draws (status-read.js DRAWN_SECTIONS) in two columns, grouped by Section, each row the item's
// name, whether it shows, and the reason it is hidden though on, when its reader gives one (an
// item's `why` from status-read.js statusItems); and under the Agent Section the account folders
// (agent-accounts.js listFolders). Pure: no `herdr`, tested by status-settings-rows.test.mjs.

import { STATUS_ITEMS, itemShown } from "../../../core/domain/status-items.js";
import { readerByKey } from "../../../core/domain/agent-readers.js";
import { DRAWN_SECTIONS } from "../../../core/app/status-read.js";

// The popup's size, px.
export const SETTINGS_POPUP = { width: 620, height: 430 };

// The Sections each column holds, top to bottom: every Section once (status-settings-rows.test.mjs).
export const SETTINGS_COLUMNS = [["agent"], ["git", "system"]];
// The column the account folders sit in, below its Sections: an index into settingsModel's
// columns, which leave out a column with no drawn Section, so it must still be Agent's.
export const FOLDERS_COLUMN = 0;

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

// foldersModel(list, home, t) → { title, local, add, empty, rows }: the account folders' block.
// list: null while the folders are looked for, else listFolders' answer. local: the line saying
// the choices are this computer's only. empty: a line in place of rows (looking, none, or why
// the folders couldn't be listed), else null. rows: { id, row, shown, tag, on, forget } per
// folder, row the listed one, shown its path with the home as ~, tag what it is and how it came
// to be listed, forget whether it can be taken off the list (the person added it).
export function foldersModel(list, home, t) {
  const rows = list?.ok ? list.rows.map((row, i) => ({
    id: `folder-${i}`, row, shown: fromHome(row.path, home), tag: tagOf(row, t), on: row.on, forget: row.how === "added",
  })) : [];
  const empty = !list ? t("status.folders.looking") : !list.ok ? t(list.msg.key, list.msg.args ?? {}) : rows.length ? null : t("status.folders.none");
  return { title: t("status.folders.title"), local: t("status.folders.local"), add: t("status.folders.add"), empty, rows };
}

const fromHome = (path, home) => (home && path === home ? "~" : home && path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path);

function tagOf(row, t) {
  const what = row.how === "removed" ? null : readerByKey(row.kind)?.name ?? t("status.folders.noRecords");
  const how = !row.on ? t("status.folders.removed") : t(`status.folders.${row.how}`);
  return what ? `${what} · ${how}` : how;
}
