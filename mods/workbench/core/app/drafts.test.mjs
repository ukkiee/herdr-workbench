// node --test: naming, checking and timing the editor pane's drafts (no files, no app).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DRAFT_FOLDER, DRAFT_CHARS, DRAFT_BYTES, KEEP_DAYS, draftPlace, draftName, idOf, draftsOf, ownDraftsOf, draftKeys, newLine, LineIds, knows, knowing, knownNames, editorFolder, diskMarkOf, draftText, draftOf, nextWriteAt, staleDrafts, pickOrphans, revivedEdit, draftTime, utf8Bytes, draftStep, orphanCheck, draftStatus, mayHoldDraft, SweepTurn, listedWhole, PARTIAL } from "./drafts.js";
import { EDIT_CHARS } from "../../adapters/in/logic/file-edit.js";
import { noEdits, putEdit, diskRead, statusOf, shownText, saveOf } from "../domain/edit-state.js";
import { translator } from "../i18n/i18n.js";

const DAY = 24 * 60 * 60;
const PANE = { editor: "ed-1", space: "work", file: "/work/notes.md" };
const MARK = { diskHash: "00ff00ff00ff00ff", diskSize: 12 };

test("the same editor, space and file always get the same draft folder and name", () => {
  assert.deepEqual(draftPlace(PANE), draftPlace({ ...PANE }));
  assert.equal(draftName(draftPlace(PANE).key, 3), draftName(draftPlace({ ...PANE }).key, 3));
  assert.deepEqual(draftPlace({ ...PANE, space: null }), draftPlace({ ...PANE, space: undefined }), "no space value is this Mac's either way");
});

test("another editor key, space or file gets another place", () => {
  const here = draftPlace(PANE);
  assert.notEqual(draftPlace({ ...PANE, editor: "ed-2" }).folder, here.folder);
  assert.equal(draftPlace({ ...PANE, editor: "ed-2" }).key, here.key, "the file key is the pane's own folder's business only");
  assert.notEqual(draftPlace({ ...PANE, file: "/work/other.md" }).key, here.key);
  assert.notEqual(draftPlace({ ...PANE, space: "box" }).key, here.key);
  assert.notEqual(draftPlace({ ...PANE, space: null }).key, here.key);
  // The space and the file are kept apart: "a" + "b/c" is not "a/b" + "c".
  assert.notEqual(draftPlace({ editor: "e", space: "a", file: "b/c" }).key, draftPlace({ editor: "e", space: "a/b", file: "c" }).key);
});

test('no "/" or ".." of a path or an editor key reaches the path of a draft', () => {
  for (const fields of [
    { editor: "ed-1", space: "work", file: "../../../etc/passwd" },
    { editor: "../../mods/workbench", space: "../x", file: "/a/b/c.txt" },
    { editor: "a/b", space: null, file: "./.." },
  ]) {
    const { folder, key } = draftPlace(fields);
    assert.ok(folder.startsWith(`${DRAFT_FOLDER}/`));
    const below = `${folder.slice(DRAFT_FOLDER.length + 1)}/${draftName(key, 1)}`;
    assert.equal(below.split("/").length, 2, `one folder and one file under the drafts folder: ${below}`);
    assert.ok(!below.includes(".."), below);
  }
});

test("a pane without an editor key, or a tab without a file, has no draft place", () => {
  assert.equal(editorFolder(""), null);
  assert.equal(editorFolder(undefined), null);
  assert.equal(draftPlace({ ...PANE, editor: undefined }), null);
  assert.equal(draftPlace({ ...PANE, file: "" }), null);
  assert.equal(draftPlace({ ...PANE, space: 7 }), null);
});

test("drafts live in the app home's data/workbench/drafts", () => {
  assert.equal(DRAFT_FOLDER, "data/workbench/drafts");
});

test("a draft written is read back whole", () => {
  const json = draftText({ ...PANE, mark: MARK, text: "edited\n", at: 1700000000000 });
  assert.deepEqual(draftOf(json, PANE), {
    v: 1, editor: "ed-1", space: "work", file: "/work/notes.md",
    diskHash: "00ff00ff00ff00ff", diskSize: 12, text: "edited\n", at: 1700000000000,
  });
  assert.equal(draftOf(draftText({ ...PANE, space: null, mark: MARK, text: "", at: 1 }), { ...PANE, space: undefined }).space, null);
});

test("another editor key's, file's or space's draft, broken JSON and an unknown v are not read", () => {
  const json = draftText({ ...PANE, mark: MARK, text: "edited\n", at: 1 });
  assert.equal(draftOf(json, { ...PANE, editor: "ed-2" }), null);
  assert.equal(draftOf(json, { ...PANE, file: "/work/other.md" }), null);
  assert.equal(draftOf(json, { ...PANE, space: "box" }), null);
  assert.equal(draftOf(json.slice(0, -10), PANE), null, "cut short");
  assert.equal(draftOf("not json", PANE), null);
  assert.equal(draftOf("null", PANE), null);
  const record = { v: 1, editor: "ed-1", space: "work", file: "/work/notes.md", diskHash: "ab", diskSize: 2, text: "x", at: 1 };
  assert.notEqual(draftOf(JSON.stringify(record), PANE), null, "the record below is a draft but for the field each case changes");
  for (const changed of [{ v: 2 }, { v: "1" }, { text: 5 }, { at: "today" }, { diskSize: -1 }, { diskHash: null }, { file: "" }, { editor: 3 }]) {
    assert.equal(draftOf(JSON.stringify({ ...record, ...changed }), PANE), null, JSON.stringify(changed));
  }
  const { v: _, ...noVersion } = record;
  assert.equal(draftOf(JSON.stringify(noVersion), PANE), null, "no v");
});

test("a draft holds at most what the editor edits", () => {
  assert.equal(DRAFT_CHARS, EDIT_CHARS);
  assert.equal(DRAFT_CHARS, 400000);
  assert.notEqual(draftText({ ...PANE, mark: MARK, text: "x".repeat(400000), at: 1 }), null);
  assert.equal(draftText({ ...PANE, mark: MARK, text: "x".repeat(400001), at: 1 }), null);
  const long = JSON.stringify({ v: 1, ...PANE, ...MARK, text: "x".repeat(400001), at: 1 });
  assert.equal(draftOf(long, PANE), null);
});

test("a draft file's name says its write time, line and number, and no other name is a draft's", () => {
  const key = "0123456789abcdef";
  assert.equal(draftName(key, { at: 1700000000000, line: "ab12cd34", seq: 3 }), "0123456789abcdef.1700000000000-ab12cd34-3.json");
  assert.equal(draftName(key, { at: 5, line: "ab12cd34", seq: 1 }, true), "0123456789abcdef.5-ab12cd34-1.hidden.json");
  assert.deepEqual(idOf("0123456789abcdef.1700000000000-ab12cd34-3.json"), { key, at: 1700000000000, line: "ab12cd34", seq: 3, hidden: false });
  assert.deepEqual(idOf("0123456789abcdef.5-ab12cd34-1.hidden.json"), { key, at: 5, line: "ab12cd34", seq: 1, hidden: true });
  for (const name of [`${key}.3.json`, `${key}.5-ab12cd34-0.json`, `${key}.5-AB12CD34-1.json`, `${key}.5-ab12cd3-1.json`, `${key}.5-ab12cd34-1.json.tmp`, "notes.txt"]) {
    assert.equal(idOf(name), null, name);
  }
});

test("a file's drafts come newest first: the later write time, then the higher number", () => {
  const key = "0123456789abcdef", other = "fedcba9876543210";
  const names = [
    `${key}.100-aaaaaaaa-1.json`, `${key}.300-bbbbbbbb-1.json`, `${key}.300-aaaaaaaa-2.json`, `${key}.200-aaaaaaaa-9.json`,
    `${other}.900-cccccccc-1.json`, `${key}.900-cccccccc-1.hidden.json`, `${key}.7.json`,
  ];
  assert.deepEqual(draftsOf(names, key).map((d) => d.name), [
    `${key}.300-aaaaaaaa-2.json`, `${key}.300-bbbbbbbb-1.json`, `${key}.200-aaaaaaaa-9.json`, `${key}.100-aaaaaaaa-1.json`,
  ]);
  assert.deepEqual(draftsOf(names, key, true).map((d) => d.name), [`${key}.900-cccccccc-1.hidden.json`], "a hidden draft is among the hidden only");
  assert.deepEqual(draftKeys(names).sort(), [key, other].sort(), "a plain numbered name counts for no file");
});

test("a pane may delete only what it knows: a line's write and the earlier ones of that line", () => {
  const key = "0123456789abcdef";
  const known = knowing(knowing({}, { line: "aaaaaaaa", seq: 2 }), { line: "aaaaaaaa", seq: 1 });
  assert.deepEqual(known, { aaaaaaaa: 2 }, "knowing an earlier write keeps the later one known");
  assert.equal(knows(known, { line: "aaaaaaaa", seq: 1 }), true);
  assert.equal(knows(known, { line: "aaaaaaaa", seq: 2 }), true);
  assert.equal(knows(known, { line: "aaaaaaaa", seq: 3 }), false, "a later write of the line is another pane's since");
  assert.equal(knows(known, { line: "bbbbbbbb", seq: 1 }), false, "another line's write is not known");
  assert.equal(knows({}, { line: "aaaaaaaa", seq: 1 }), false);
  const names = [
    `${key}.1-aaaaaaaa-1.json`, `${key}.2-aaaaaaaa-2.hidden.json`, `${key}.3-aaaaaaaa-3.json`,
    `${key}.4-bbbbbbbb-1.json`, `fedcba9876543210.1-aaaaaaaa-1.json`, `${key}.1.json`,
  ];
  assert.deepEqual(knownNames(names, key, known), [`${key}.1-aaaaaaaa-1.json`, `${key}.2-aaaaaaaa-2.hidden.json`]);
  assert.deepEqual(knownNames(names, key, { aaaaaaaa: 3 }, `${key}.3-aaaaaaaa-3.json`), [`${key}.1-aaaaaaaa-1.json`, `${key}.2-aaaaaaaa-2.hidden.json`], "the write just made is kept");
});

test("a line id is its make time in 9 base-36 digits, then 8 random characters", () => {
  assert.equal(newLine(0, () => 0), "00000000000000000");
  assert.equal(newLine(36, () => 0.9999999), "000000010zzzzzzzz");
  assert.equal(newLine(35, () => 0), "00000000z00000000");
  assert.match(newLine(Date.now()), /^[0-9a-z]{17}$/);
  assert.throws(() => newLine(undefined), TypeError, "no time, no id: a name no reader takes is never made");
  const key = "0123456789abcdef";
  assert.equal(idOf(`${key}.5-000000010zzzzzzzz-2.json`).line, "000000010zzzzzzzz", "a name holds the whole id");
  assert.equal(idOf(`${key}.5-ab12cd34-2.json`).line, "ab12cd34", "an older build's 8-character id still reads");
});

test("two lines of one load never share an id, the same clock and random draw included", () => {
  const stuck = new LineIds(() => 5000, () => 0);
  const ids = [stuck.next(), stuck.next(), stuck.next()];
  assert.equal(new Set(ids).size, 3);
  let t = 9000;
  const back = new LineIds(() => t, () => 0);
  const first = back.next();
  t = 1000;
  assert.notEqual(back.next(), first, "a clock that went back");
  const key = "0123456789abcdef";
  assert.deepEqual(knownNames([`${key}.1-${ids[0]}-1.json`, `${key}.2-${ids[1]}-1.json`], key, knowing({}, { line: ids[1], seq: 1 })),
    [`${key}.2-${ids[1]}-1.json`], "a line knows only its own writes");
});

test("a pane's own draft is the newest of its shown and hidden writes together", () => {
  const key = "0123456789abcdef";
  const names = [`${key}.1-aaaaaaaa-1.json`, `${key}.2-aaaaaaaa-2.hidden.json`, `${key}.2-bbbbbbbb-1.json`];
  assert.deepEqual(ownDraftsOf(names, key).map((x) => x.name),
    [`${key}.2-aaaaaaaa-2.hidden.json`, `${key}.2-bbbbbbbb-1.json`, `${key}.1-aaaaaaaa-1.json`]);
});

test("a tab's draft may be on disk unless the pane's starting list says it is not", () => {
  assert.equal(mayHoldDraft(null, "k1"), true, "no answer yet");
  assert.equal(mayHoldDraft({ failure: "Permission denied" }, "k1"), true, "a list that failed");
  assert.equal(mayHoldDraft({ keys: ["k1"] }, "k1"), true);
  assert.equal(mayHoldDraft({ keys: ["k1"] }, "k2"), false);
});


test("the next write is 1 s after the last input, and at most 5 s after the first unwritten one", () => {
  assert.equal(nextWriteAt(null, null), null, "nothing to write");
  assert.equal(nextWriteAt(10000, 10000), 11000, "one key");
  assert.equal(nextWriteAt(10000, 13000), 14000, "typing stopped at 13 s");
  assert.equal(nextWriteAt(10000, 14200), 15000, "still typing at 14.2 s: 5 s after the first input");
  assert.equal(nextWriteAt(10000, 20000), 15000, "still typing at 20 s");
});

test("the same disk text gives the same mark, another text another", () => {
  assert.deepEqual(diskMarkOf("abc\n"), diskMarkOf("abc\n"));
  assert.notEqual(diskMarkOf("abc\n").diskHash, diskMarkOf("abd\n").diskHash);
  assert.equal(diskMarkOf("abc\n").diskSize, 4);
  assert.equal(diskMarkOf("").diskSize, 0);
});

test("only drafts last written more than 30 days ago are past keeping", () => {
  assert.equal(KEEP_DAYS, 30);
  const now = 100 * DAY;
  const listing = [
    `${now - 31 * DAY} 0123456789abcdef/fedcba9876543210.1700000000000-ab12cd34-3.json`,
    `${now - 29 * DAY} 0123456789abcdef/aaaaaaaaaaaaaaaa.5-ab12cd34-1.json`,
    `${now - 30 * DAY + 60} 1111111111111111/bbbbbbbbbbbbbbbb.5-ab12cd34-2.json`,
    `${now - 90 * DAY} 0123456789abcdef/notes.txt`,
    `${now - 90 * DAY} ../etc/passwd`,
    `${now - 90 * DAY} 0123456789abcdef/fedcba9876543210.5-ab12cd34-3.json.tmp`,
    `${now - 31 * DAY} 2222222222222222/cccccccccccccccc.5-ab12cd34-4.hidden.json`,
    `${now - 29 * DAY} 2222222222222222/dddddddddddddddd.5-ab12cd34-1.hidden.json`,
    `${now - 31 * DAY} 3333333333333333/eeeeeeeeeeeeeeee.3.json`,
    `${now - 31 * DAY} 3333333333333333/eeeeeeeeeeeeeeee.4.hidden.json`,
  ].join("\n");
  assert.deepEqual(staleDrafts(listing, now), [
    "0123456789abcdef/fedcba9876543210.1700000000000-ab12cd34-3.json",
    "2222222222222222/cccccccccccccccc.5-ab12cd34-4.hidden.json",
    "3333333333333333/eeeeeeeeeeeeeeee.3.json",
    "3333333333333333/eeeeeeeeeeeeeeee.4.hidden.json",
  ]);
  assert.deepEqual(staleDrafts("", now), []);
});

test("orphan drafts are other panes' not known open, each pane's newest, newest pane first", () => {
  const d = (editor, at) => ({ v: 1, editor, space: "work", file: "/work/notes.md", diskHash: "ab", diskSize: 2, text: `${editor}@${at}`, at });
  const drafts = [d("mine", 900), d("closed-a", 100), d("closed-b", 300), d("open", 500), d("closed-a", 200)];
  assert.deepEqual(pickOrphans(drafts, { editor: "mine", live: ["open"] }), [d("closed-b", 300), d("closed-a", 200)]);
  assert.deepEqual(pickOrphans(drafts, { editor: "mine" }), [d("open", 500), d("closed-b", 300), d("closed-a", 200)]);
  assert.deepEqual(pickOrphans([d("mine", 1)], { editor: "mine" }), []);
});


// A draft of "/work/a.js" typed from the disk text "one\ntwo\n" (its mark written out, so a
// change of textHash fails here: drafts already on disk would stop coming back).
const TYPED = { v: 1, editor: "ed-1", space: "work", file: "/work/a.js", diskHash: "52b97693c3d9f209", diskSize: 8, text: "one\ntwo\nthree\n", at: 1000 };

test("a draft whose disk still holds the text it started from comes back as the tab's unsaved edits", () => {
  assert.deepEqual(revivedEdit(TYPED, "one\ntwo\n"), { step: "edit", edit: { disk: "one\ntwo\n", text: "one\ntwo\nthree\n" } });
  // As edits they show, save against that disk text and say 편집됨, not a conflict.
  const edits = putEdit(noEdits(), "/work/a.js", revivedEdit(TYPED, "one\ntwo\n").edit);
  assert.equal(shownText(edits, "/work/a.js", "one\ntwo\n"), "one\ntwo\nthree\n");
  assert.deepEqual(saveOf(edits, "/work/a.js"), { path: "/work/a.js", text: "one\ntwo\nthree\n", expected: "one\ntwo\n" });
  assert.deepEqual(statusOf(edits, "/work/a.js", translator("en")).buttons, ["save"]);
  assert.equal(diskRead(edits, "/work/a.js", "one\ntwo\n").edits, edits, "reading the same disk again leaves them");
});

test("a draft whose disk changed meanwhile comes back under the conflict band", () => {
  // Same size, another text: the mark tells them apart.
  const same = revivedEdit(TYPED, "one\nTWO\n");
  assert.deepEqual(same, { step: "conflict", edit: { disk: "one\ntwo\nthree\n", text: "one\ntwo\nthree\n", bar: { kind: "conflict", disk: "one\nTWO\n" } } });
  // Another size.
  assert.deepEqual(revivedEdit(TYPED, "one\n").edit.bar, { kind: "conflict", disk: "one\n" });
  const edits = putEdit(noEdits(), "/work/a.js", same.edit);
  assert.deepEqual(statusOf(edits, "/work/a.js", translator("en")).buttons, ["discard", "overwrite"], "the conflict's own buttons");
  assert.equal(shownText(edits, "/work/a.js", "one\nTWO\n"), "one\ntwo\nthree\n", "the draft's text stays on screen");
  // The next read of the same changed disk keeps the conflict; a disk that comes to hold the
  // draft's text ends it.
  assert.deepEqual(diskRead(edits, "/work/a.js", "one\nTWO\n").edits["/work/a.js"].bar, { kind: "conflict", disk: "one\nTWO\n" });
  assert.deepEqual(diskRead(edits, "/work/a.js", "one\ntwo\nthree\n"), { edits: {}, step: "show" });
});

test("a draft of a file gone since comes back as deleted, one the disk already holds brings nothing, and an unread file decides nothing", () => {
  assert.deepEqual(revivedEdit(TYPED, null), { step: "conflict", edit: { disk: "one\ntwo\nthree\n", text: "one\ntwo\nthree\n", bar: { kind: "failed", reason: "deleted" } } });
  assert.deepEqual(revivedEdit(TYPED, "one\ntwo\nthree\n"), { step: "same" });
  assert.deepEqual(revivedEdit(TYPED, undefined), { step: "wait" });
  // An empty disk text is a text, and the mark of "" is not this draft's.
  assert.equal(revivedEdit(TYPED, "").step, "conflict");
  assert.equal(revivedEdit({ ...TYPED, diskHash: "488bdcb81aee8d83", diskSize: 0 }, "").step, "edit");
});

test("the orphan band's time is the local date and minute of the last input", () => {
  assert.equal(draftTime(new Date(2026, 11, 11, 4, 42, 59).getTime()), "2026-12-11 04:42");
  assert.equal(draftTime(new Date(2026, 0, 2, 13, 5).getTime()), "2026-01-02 13:05");
});

test("a draft file is never larger than readTextFile reads: 1 MiB, the record around the text included", () => {
  assert.equal(DRAFT_BYTES, 1048576);
  // 349,490 three-byte characters and one more: 1,048,471 bytes of text, under 1 MiB on its own,
  // over it with the record around it.
  const over = "가".repeat(349490) + "x";
  assert.equal(utf8Bytes(over), 1048471);
  assert.equal(draftText({ ...PANE, mark: MARK, text: over, at: 1 }), null);
  const under = "가".repeat(349000);
  const body = draftText({ ...PANE, mark: MARK, text: under, at: 1 });
  assert.notEqual(body, null);
  assert.ok(utf8Bytes(body) <= 1048576);
});

test("the bytes of a text count as UTF-8 writes them", () => {
  assert.equal(utf8Bytes(""), 0);
  assert.equal(utf8Bytes("a"), 1);
  assert.equal(utf8Bytes("é"), 2);
  assert.equal(utf8Bytes("가"), 3);
  assert.equal(utf8Bytes("😀"), 4);
  assert.equal(utf8Bytes("\ud800"), 3, "a lone surrogate is written as U+FFFD");
  assert.equal(utf8Bytes("a가😀"), 8);
});

test("a draft that could not be read is looked for again, not taken for none", () => {
  assert.deepEqual(draftStep({ failure: "Permission denied" }, "disk\n"), { step: "retry" });
  assert.deepEqual(draftStep({ draft: null }, "disk\n"), { step: "none" });
  const draft = { ...PANE, ...diskMarkOf("disk\n"), text: "mine\n", at: 1 };
  const id = { at: 1, line: "aaaaaaaa", seq: 2 };
  assert.deepEqual(draftStep({ draft, id }, "disk\n"), { step: "edit", edit: { disk: "disk\n", text: "mine\n" } });
  assert.deepEqual(draftStep({ draft, id }, undefined), { step: "retry" }, "a file that could not be read ends the look as failed");
  assert.deepEqual(draftStep({ failure: "unread file" }, undefined), { step: "retry" });
});

test("an offered draft is restored only while its pane is closed and its file still holds it", () => {
  const orphan = { editor: "ed-2", space: "work", file: "/work/notes.md", text: "old\n", at: 5, id: { at: 6, line: "aaaaaaaa", seq: 1 } };
  const same = { draft: { ...orphan } };
  assert.equal(orphanCheck(orphan, { live: [], now: same }), "restore");
  assert.equal(orphanCheck(orphan, { live: ["ed-2"], now: same }), "live", "its pane opened since the offer");
  assert.equal(orphanCheck(orphan, { live: [], now: { draft: null } }), "gone", "its pane wrote a newer draft, which deleted this one");
  assert.equal(orphanCheck(orphan, { live: [], now: { draft: { ...orphan, text: "new\n", at: 9 } } }), "gone");
  assert.equal(orphanCheck(orphan, { live: [], now: { failure: "Permission denied" } }), "failed");
});

test("the header's status carries the draft's notice over the edits' own words", () => {
  const tr = translator("en");
  assert.equal(draftStatus(null, null, tr), null);
  const edited = { kind: "edited", message: "Edited", tip: "Edited", buttons: ["save"] };
  assert.equal(draftStatus(edited, null, tr), edited);
  assert.deepEqual(draftStatus(edited, "unkept", tr), { kind: "notice", message: "Unsaved changes not kept as a draft", tip: "Unsaved changes not kept as a draft", buttons: ["save"] });
  assert.deepEqual(draftStatus(null, "live", tr), { kind: "notice", message: "Not restored: the draft's pane is open", tip: "Not restored: the draft's pane is open", buttons: [] });
  const conflict = { kind: "conflict", message: "Changed on disk", tip: "Changed on disk", buttons: ["discard", "overwrite"] };
  assert.deepEqual(draftStatus(conflict, "unkept", tr), { ...conflict, tip: "Changed on disk\nUnsaved changes not kept as a draft" });
  assert.equal(draftStatus(edited, "undropped", tr), edited, "an unknown notice changes nothing");
  assert.equal(translator("ko")("editor.draft.unkept"), "초안을 남기지 못함");
});

test("the 30-day cleanup's turn passes to the next pane when its pane closes first or its cleanup fails", () => {
  const turn = new SweepTurn();
  const a = {}, b = {}, c = {};
  assert.equal(turn.claim(a), true);
  assert.equal(turn.claim(b), false, "one pane at a time");
  turn.release(b);
  assert.equal(turn.claim(b), false, "only the holder gives the turn back");
  turn.release(a);
  assert.equal(turn.claim(b), true, "the first pane closed before its cleanup: the next takes it");
  turn.release(b);
  assert.equal(turn.claim(c), true, "a failed cleanup gives it back too");
  turn.done(c);
  assert.equal(turn.claim(a), false, "a cleanup that ended ends the turns");
});

test("a cleanup whose timer the host refused, that failed or saw only part of the folder gives the turn back", () => {
  const turn = new SweepTurn();
  const a = {}, b = {};
  assert.equal(turn.take(a, () => { throw new Error("too many timers"); }), false, "take says so instead of throwing");
  let armed = 0;
  assert.equal(turn.take(b, () => armed++), true, "the next pane takes it");
  assert.equal(armed, 1);
  turn.settle(b, { removed: [], partial: true });
  assert.equal(turn.claim(a), true, "a cleanup that saw part of the folder is not over");
  turn.settle(a, { failure: "Permission denied" });
  assert.equal(turn.claim(b), true);
  turn.settle(b, { removed: [] });
  assert.equal(turn.claim(a), false, "a whole cleanup ends the turns");
});

test("a listing of the drafts folder is whole only when no folder or file was left unread", () => {
  assert.equal(PARTIAL, "partial");
  assert.equal(listedWhole(["0123456789abcdef/0123456789abcdef.1-aaaaaaaa-1.json"]), true);
  assert.equal(listedWhole([]), true);
  assert.equal(listedWhole(["0123456789abcdef/0123456789abcdef.1-aaaaaaaa-1.json", "partial"]), false);
  const stale = staleDrafts(`100 0123456789abcdef/0123456789abcdef.1-000000010zzzzzzzz-1.json\npartial`, 100 + 31 * DAY);
  assert.deepEqual(stale, ["0123456789abcdef/0123456789abcdef.1-000000010zzzzzzzz-1.json"], "a long line id is cleaned too");
});
