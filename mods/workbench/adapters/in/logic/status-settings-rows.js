// What the Settings popup shows: its header and the Status items of the Sections the Status bar
// draws (status-read.js DRAWN_SECTIONS), a column per Section, each row the item's name, whether
// it is on, and the reason it is hidden though on, when its reader gives one (an item's `why`
// from status-read.js statusItems); under them the account folders (agent-accounts.js
// listFolders); and the notes of both. Pure: no `herdr`, tested by status-settings-rows.test.mjs.

import { STATUS_ITEMS, SECTIONS, itemShown } from "../../../core/domain/status-items.js";
import { readerByKey } from "../../../core/domain/agent-readers.js";
import { DRAWN_SECTIONS } from "../../../core/app/status-read.js";
import { sentence } from "../../../core/i18n/i18n.js";

// The popup's size, px.
export const SETTINGS_POPUP = { width: 620, height: 430 };

// settingsModel(items, choices, t, drawn?) → { head: { title, detail }, sections }: sections, the
// drawn ones in the bar's order, hold { id, title, rows }, a row { id, title, on, why } per item
// of the table in its order; the count is of those rows. items: statusItems' (only their why is
// read: a message, or none). choices: the saved choices (status-settings.js), or null; those of
// other Sections are left as they are. drawn: the Sections listed, DRAWN_SECTIONS by default; the
// popup gives those the bar draws on this platform (status-read.js sectionsOn).
export function settingsModel(items, choices, t, drawn = DRAWN_SECTIONS) {
  const whys = new Map(items.filter((item) => item.why).map((item) => [item.id, item.why]));
  const rowOf = (item) => {
    const why = whys.get(item.id);
    return { id: item.id, title: t(`status.item.${item.id}`), on: itemShown(item, choices), why: why ? t(why.key, why.args ?? {}) : null };
  };
  const listed = STATUS_ITEMS.filter((item) => drawn.includes(item.section));
  const rows = listed.map(rowOf);
  return {
    head: { title: t("status.settings.title"), detail: t("status.settings.on", { on: rows.filter((row) => row.on).length, total: rows.length }) },
    sections: SECTIONS.filter((id) => drawn.includes(id))
      .map((id) => ({ id, title: t(`status.section.${id}`), rows: rows.filter((row, i) => listed[i].section === id) })),
  };
}

// foldersModel(list, home, t) → { title, about, local, add, empty, rows }: the account folders'
// block. list: null while the folders are looked for, else listFolders' answer. about: what the
// folders are for; local: that a space of another machine doesn't go by them. empty: a line in
// place of rows (looking, none, or why the folders couldn't be listed), else null. rows: { id,
// row, shown, kind, tag, on, forget } per folder, row the listed one, shown its path with the
// home as ~, kind its agent's name ("" without records), tag what an unticked box doesn't say (no
// records, added by the person) or "", forget the tooltip of its × when it can be taken off the
// list (the person added it), else null.
export function foldersModel(list, home, t) {
  const rows = list?.ok ? list.rows.map((row, i) => {
    const shown = fromHome(row.path, home), added = row.how === "added";
    return {
      id: `folder-${i}`, row, shown, kind: readerByKey(row.kind)?.name ?? "",
      tag: !row.kind ? t("status.folders.noRecords") : added ? t("status.folders.added") : "",
      on: row.on, forget: added ? t("status.folders.forget", { path: shown }) : null,
    };
  }) : [];
  const empty = !list ? t("status.folders.looking") : !list.ok ? t(list.msg.key, list.msg.args ?? {}) : rows.length ? null : t("status.folders.none");
  return { title: t("status.folders.title"), about: t("status.folders.about"), local: t("status.folders.local"), add: t("status.folders.add"), empty, rows };
}

// addedAt(before, list) → the index in list's rows of the first folder the person added since
// before (both listFolders' answers, before null at first), or -1.
export function addedAt(before, list) {
  if (!before?.ok || !list.ok) return -1;
  const known = new Set(before.rows.map((row) => row.path));
  return list.rows.findIndex((row) => row.how === "added" && !known.has(row.path));
}

// A note is { text, tip }: the popup draws two lines of text at most, so the tooltip has it whole,
// with the paths in full. The sentences below say more in their tooltip than in their line.
const TIPS = {
  "status.folders.refusedNoRecords": "status.folders.refusedNoRecordsTip",
  "status.folders.refusedSame": "status.folders.refusedSameTip",
};
// The failures of a save that found the file, or its key, unusable. The read's reason has the
// same cause, so it isn't told beside one: two notes would leave the folders no room.
const UNUSABLE = ["ui.settingsUnreadable", "status.settings.keyLeft", "status.folders.keyLeft"];

// settingsNotes(t, home, { reason, failed, nothing }) → the notes under the header: nothing, that
// no Section is drawn on this computer; reason, why the choices couldn't be read (a message);
// failed, why the last save failed ({ msg, err }). Each may be left out.
export function settingsNotes(t, home, { reason, failed, nothing }) {
  return [
    nothing ? noteOf(t, home, { key: "status.settings.nothing" }) : null,
    reason && !UNUSABLE.includes(failed?.msg?.key) ? noteOf(t, home, reason) : null,
    failed ? failedNote(t, home, failed) : null,
  ].filter(Boolean);
}

// folderNotes(t, home, { reason, note }) → the notes over the folders: reason, why some of the
// file's folders are left out (a message); note, the last one (view-status-bar.js folderNotice):
// a message, or { failed: { msg, err } } for a save.
export function folderNotes(t, home, { reason, note }) {
  const cause = note?.failed ? note.failed.msg?.key : note?.key;
  return [
    reason && !UNUSABLE.includes(cause) ? noteOf(t, home, reason) : null,
    !note ? null : note.failed ? failedNote(t, home, note.failed) : noteOf(t, home, note),
  ].filter(Boolean);
}

const noteOf = (t, home, { key, args = {} }) => ({ text: t(key, shownArgs(args, home)), tip: t(TIPS[key] ?? key, args) });

function failedNote(t, home, { msg, err }) {
  const said = (args) => t("status.settings.saveFailed", { err: sentence(t, msg ? { ...msg, args } : msg, err) });
  return { text: said(shownArgs(msg?.args ?? {}, home)), tip: said(msg?.args ?? {}) };
}

const shownArgs = (args, home) => Object.fromEntries(Object.entries(args).map(([name, value]) => [name, typeof value === "string" ? fromHome(value, home) : value]));
const fromHome = (path, home) => (home && path === home ? "~" : home && path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path);
