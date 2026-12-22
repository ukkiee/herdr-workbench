// What the Settings popup shows: its header and the Status items of the Sections the Status bar
// draws (status-read.js DRAWN_SECTIONS), a column per Section, each row the item's name, whether
// it is on, and the reason it is hidden though on, when its reader gives one (an item's `why`
// from status-read.js statusItems); under them the account folders (agent-accounts.js
// listFolders); and a note over each. Pure: no `herdr`, tested by status-settings-rows.test.mjs.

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
// home as ~, kind its agent's name ("" without one), tag "" but for a folder the person added (that
// they did, or that it holds no records), forget the tooltip of its × when it can be taken off the
// list (the person added it), else null. A folder left out that isn't one found has neither kind
// nor tag: the list doesn't look into it.
export function foldersModel(list, home, t) {
  const rows = list?.ok ? list.rows.map((row, i) => {
    const shown = fromHome(row.path, home), added = row.how === "added";
    return {
      id: `folder-${i}`, row, shown, kind: readerByKey(row.kind)?.name ?? "",
      tag: !added ? "" : row.kind ? t("status.folders.added") : t("status.folders.noRecords"),
      on: row.on, forget: added ? t("status.folders.forget", { path: shown }) : null,
    };
  }) : [];
  const empty = !list ? t("status.folders.looking") : !list.ok ? t(list.msg.key, list.msg.args ?? {}) : rows.length ? null : t("status.folders.none");
  return { title: t("status.folders.title"), about: t("status.folders.about"), local: t("status.folders.local"), add: t("status.folders.add"), empty, rows };
}

// addedAt(before, now, list) → the index in list's rows (listFolders' answer, made from now) of
// the first folder the person added since before, or -1. before, now: the account folders gone by
// ({ add, remove } or null, view-status-bar.js statusFolders). The rows alone don't tell: a folder
// left out before is a row already when it is added.
export function addedAt(before, now, list) {
  if (!list.ok) return -1;
  const path = (now?.add ?? []).find((one) => !(before?.add ?? []).includes(one));
  return path === undefined ? -1 : list.rows.findIndex((row) => row.path === path);
}

// A note is { text, tip }, one over the items and one over the folders at most, as each takes from
// the folders' height. The popup draws two lines of text, so the tooltip has it whole, with the
// paths in full. The sentences below say more in their tooltip than in their line.
const TIPS = {
  "status.folders.refusedNoRecords": "status.folders.refusedNoRecordsTip",
  "status.folders.refusedSame": "status.folders.refusedSameTip",
};
// What a read of the file says, and what a save that failed for the same cause says: beside the
// second the first isn't told.
const SAME_CAUSE = {
  "status.settings.broken": "ui.settingsUnreadable",
  "status.settings.keyBroken": "status.settings.keyLeft",
  "status.folders.notObject": "status.folders.keyLeft",
};

// settingsNote(t, home, { reason, failed, nothing }) → the note under the header, or null: failed,
// why the last save failed ({ msg, err }); reason, why the choices couldn't be read (a message);
// nothing, that no Section is drawn on this computer. Each may be left out.
export function settingsNote(t, home, { reason, failed, nothing }) {
  return oneNote([
    failed ? failedNote(t, home, failed) : null,
    toldBy(failed?.msg, reason) ? null : noteOf(t, home, reason),
    nothing ? noteOf(t, home, { key: "status.settings.nothing" }) : null,
  ]);
}

// folderNote(t, home, { reason, note }) → the note over the folders, or null: note, the last one
// (view-status-bar.js folderNotice): a message, or { failed: { msg, err } } for a save; reason,
// why some of the file's folders are left out (a message).
export function folderNote(t, home, { reason, note }) {
  const failed = note?.failed ?? null;
  return oneNote([
    failed ? failedNote(t, home, failed) : noteOf(t, home, note),
    toldBy(failed ? failed.msg : note, reason) ? null : noteOf(t, home, reason),
  ]);
}

const toldBy = (msg, reason) => Boolean(reason && msg && SAME_CAUSE[reason.key] === msg.key);
const noteOf = (t, home, msg) => (msg ? { text: t(msg.key, shownArgs(msg.args ?? {}, home)), tip: t(TIPS[msg.key] ?? msg.key, msg.args ?? {}) } : null);

function oneNote(notes) {
  const told = notes.filter(Boolean);
  return told.length ? { text: told.map((note) => note.text).join(" · "), tip: told.map((note) => note.tip).join("\n") } : null;
}

function failedNote(t, home, { msg, err }) {
  const said = (args) => t("status.settings.saveFailed", { err: sentence(t, msg ? { ...msg, args } : msg, err) });
  return { text: said(shownArgs(msg?.args ?? {}, home)), tip: said(msg?.args ?? {}) };
}

const shownArgs = (args, home) => Object.fromEntries(Object.entries(args).map(([name, value]) => [name, typeof value === "string" ? fromHome(value, home) : value]));
const fromHome = (path, home) => (home && path === home ? "~" : home && path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path);
