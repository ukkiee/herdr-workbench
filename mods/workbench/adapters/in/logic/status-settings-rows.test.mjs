// bun status-settings-rows.test.mjs: the Settings popup's model: every item of the Sections the
// Status bar draws once, under its Section; on or off as chosen; an item's reason line; the
// account folders' rows; and the note over each.
import assert from "node:assert/strict";
import { settingsModel, foldersModel, settingsNote, folderNote, addedAt, SETTINGS_POPUP } from "./status-settings-rows.js";
import { SECTIONS, STATUS_ITEMS } from "../../../core/domain/status-items.js";
import { DRAWN_SECTIONS } from "../../../core/app/status-read.js";
import { PR_REASONS } from "../../../core/app/status-pr.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en"), ko = translator("ko");
const none = STATUS_ITEMS.map((item) => ({ id: item.id, section: item.section, state: "none" }));

assert.deepEqual(SETTINGS_POPUP, { width: 620, height: 430 });

// Every Section drawn, nothing chosen: all fourteen on, each under its own Section, in the
// table's order.
{
  const model = settingsModel(none, null, en, SECTIONS);
  assert.deepEqual(model.head, { title: "Status bar", detail: "14 of 14 on" });
  const { sections } = model;
  assert.deepEqual(sections.map((s) => [s.id, s.title]), [["agent", "Agent"], ["git", "Git"], ["system", "System"]]);
  const rows = sections.flatMap((s) => s.rows);
  assert.deepEqual(sections.map((s) => s.rows.map((r) => r.id)), [
    ["model", "context", "cache", "tokens", "limits", "version"],
    ["branch", "sync", "operation", "pr"],
    ["cpu", "memory", "pressure", "disk"],
  ]);
  assert.ok(rows.every((r) => r.on && r.why === null && r.title && !r.title.startsWith("status.")));
}

// Choices: off where chosen off; the count follows.
{
  const model = settingsModel(none, { cpu: false, pr: false, disk: true }, ko, SECTIONS);
  const rows = Object.fromEntries(model.sections.flatMap((s) => s.rows).map((r) => [r.id, r]));
  assert.equal(rows.cpu.on, false);
  assert.equal(rows.pr.on, false);
  assert.equal(rows.disk.on, true);
  assert.equal(model.head.detail, "14개 중 12개 켬");
  assert.equal(rows.pressure.title, "메모리 압력");
}

// An item's reader saying why it is hidden: that line under its row, in the copy's language.
// The pr item's reasons (status-pr.js prReason), each with its words filled in.
{
  const whyOf = (why, t) => {
    const items = none.map((item) => (item.id === "pr" ? { ...item, why } : item));
    const rows = settingsModel(items, null, t, SECTIONS).sections.flatMap((s) => s.rows);
    const lines = rows.filter((r) => r.why);
    assert.deepEqual(lines.map((r) => r.id), ["pr"]);
    return lines[0].why;
  };
  const reasons = [
    [{ key: PR_REASONS.noGh, args: {} }, "Install gh, the GitHub CLI", "gh(GitHub CLI) 설치가 필요합니다"],
    [{ key: PR_REASONS.signedOut, args: {} }, "Sign in to gh (gh auth login)", "gh 로그인이 필요합니다 (gh auth login)"],
    [{ key: PR_REASONS.noAccess, args: { repo: "octo-home/demo" } }, "No signed-in gh account can read it · octo-home/demo", "gh에 로그인한 어느 계정으로도 저장소를 읽을 수 없음 · octo-home/demo"],
    [{ key: PR_REASONS.notGithub, args: {} }, "The branch's remote isn't on GitHub", "브랜치의 원격이 GitHub이 아닙니다"],
    [{ key: PR_REASONS.noPr, args: { branch: "feat/bar" } }, "No pull request · feat/bar", "풀 리퀘스트 없음 · feat/bar"],
    [{ key: PR_REASONS.noBranch, args: {} }, "HEAD is detached: no branch to find a pull request from", "분리된 HEAD라 풀 리퀘스트를 찾을 브랜치가 없습니다"],
  ];
  assert.deepEqual(reasons.map(([why]) => why.key).sort(), Object.values(PR_REASONS).sort(), "every reason told");
  for (const [why, english, korean] of reasons) assert.deepEqual([whyOf(why, en), whyOf(why, ko)], [english, korean]);
}

// The account folders: a row per folder with its path from the home as ~, its agent, and for one
// the person added that they did, or that it holds no records. One the person added can be taken
// off the list, ticked or not. One left out that wasn't found says nothing: nobody looked into it. While they are looked for, and when that failed, a line instead of rows.
{
  const HOME = "/Users/me";
  const list = { ok: true, rows: [
    { path: "/Users/me/.claude", real: "/Users/me/.claude", kind: "claude", how: "found", on: true },
    { path: "/Users/me/.codex", real: "/Users/me/.codex", kind: "codex", how: "found", on: false },
    { path: "/Volumes/work/agent", real: "/Volumes/work/agent", kind: "claude", how: "added", on: false },
    { path: "/Users/me/old", real: null, kind: null, how: "added", on: true },
    { path: "/Users/me/.claude-gone", real: null, kind: null, how: "removed", on: false },
  ] };
  const model = foldersModel(list, HOME, ko);
  assert.equal(model.title, "계정 폴더");
  assert.equal(model.about, "이 컴퓨터에서 세션 기록을 찾는 곳");
  assert.equal(model.local, "다른 기계의 space는 그 기계에서 폴더를 찾습니다.");
  assert.equal(model.add, "폴더 추가…");
  assert.equal(model.empty, null);
  assert.deepEqual(model.rows.map((r) => [r.shown, r.kind, r.tag, r.on, r.forget]), [
    ["~/.claude", "Claude Code", "", true, null],
    ["~/.codex", "Codex", "", false, null],
    ["/Volumes/work/agent", "Claude Code", "추가됨", false, "목록에서만 지우기 · /Volumes/work/agent"],
    ["~/old", "", "기록 없음", true, "목록에서만 지우기 · ~/old"],
    ["~/.claude-gone", "", "", false, null],
  ]);
  assert.deepEqual(model.rows.map((r) => r.row), list.rows, "each row carries the folder it stands for");
  assert.equal(new Set(model.rows.map((r) => r.id)).size, 5);
  assert.equal(foldersModel(null, HOME, en).empty, "Looking for account folders…");
  assert.equal(foldersModel({ ok: true, rows: [] }, HOME, en).empty, "No account folders found");
  assert.equal(foldersModel({ ok: false, msg: { key: "status.accountsFailed", args: { detail: "sh: bad" } } }, HOME, en).empty, "Couldn't list the agent account folders: sh: bad");
  assert.equal(foldersModel({ ok: true, rows: [{ path: HOME, real: HOME, kind: "claude", how: "added", on: true }] }, HOME, en).rows[0].shown, "~");

  // The folder added since, by its place in the list: one new to it, or one left out before, a row
  // already. None when nothing was added, and none in a list that failed.
  const by = (...add) => ({ add, remove: [] });
  assert.equal(addedAt(by("/Volumes/work/agent"), by("/Volumes/work/agent", "/Users/me/old"), list), 3);
  assert.equal(addedAt(null, by("/Volumes/work/agent"), list), 2);
  assert.equal(addedAt({ add: [], remove: ["/Volumes/work/agent"] }, by("/Volumes/work/agent"), list), 2);
  assert.equal(addedAt(by("/Users/me/old"), by("/Users/me/old"), list), -1);
  assert.equal(addedAt(by("/Users/me/old"), null, list), -1);
  assert.equal(addedAt(null, by("/Users/me/elsewhere"), list), -1);
  assert.equal(addedAt(null, by("/Users/me/old"), { ok: false, msg: null }), -1);
}

// The notes: one line of text and its tooltip, the home as ~ in the line and in full in the tooltip.
{
  const HOME = "/Users/me", FILE = "/Users/me/.config/settings.json", SHOWN = "~/.config/settings.json";
  assert.equal(settingsNote(en, HOME, { nothing: false, reason: null, failed: null }), null);
  const broken = { key: "status.settings.broken", args: { file: FILE } };
  const keyBroken = { key: "status.settings.keyBroken", args: { file: FILE, key: "statusItems" } };
  const unreadable = { key: "ui.settingsUnreadable", args: { file: FILE } };
  const read = settingsNote(en, HOME, { reason: broken });
  assert.ok(read.text.startsWith(`${SHOWN} isn't one JSON object`) && read.tip.startsWith(`${FILE} isn't one JSON object`), JSON.stringify(read));
  // A save that failed for what the read's reason says: only the save's.
  for (const [reason, msg] of [[broken, unreadable], [keyBroken, { key: "status.settings.keyLeft", args: { file: FILE, key: "statusItems" } }]]) {
    assert.deepEqual(settingsNote(en, HOME, { reason, failed: { msg, err: "in English" } }), {
      text: `Couldn't save the choice: ${en(msg.key, { ...msg.args, file: SHOWN })}`,
      tip: `Couldn't save the choice: ${en(msg.key, msg.args)}`,
    });
  }
  // A save that failed for another reason, the file's own trouble among them (mended since, but for
  // the key): both, the save's first, in the one note.
  for (const [reason, failed, first] of [[broken, { msg: null, err: "EACCES" }, "EACCES"], [keyBroken, { msg: unreadable, err: "" }, en(unreadable.key, unreadable.args)]]) {
    const { text, tip } = settingsNote(en, HOME, { reason, failed });
    assert.equal(tip, `Couldn't save the choice: ${first}\n${en(reason.key, reason.args)}`);
    assert.ok(text.startsWith("Couldn't save the choice: ") && text.endsWith(` · ${en(reason.key, { ...reason.args, file: SHOWN })}`), text);
  }
  assert.equal(settingsNote(ko, HOME, { failed: { msg: null, err: "EACCES" } }).text, "고른 것을 저장하지 못했습니다: EACCES");
  assert.equal(settingsNote(en, HOME, { nothing: true }).text, "Nothing the Status bar shows can be read on this computer.");

  // A folder refused: the outcome and why, then the path; the tooltip says it in a sentence.
  assert.deepEqual(folderNote(ko, HOME, { reason: null, note: { key: "status.folders.refusedNoRecords", args: { path: "/Users/me/plain" } } }),
    { text: "추가하지 않음 · 세션 기록 없음 · ~/plain", tip: "/Users/me/plain 폴더에 세션 기록(sessions/·projects/)이 없어 추가하지 않았습니다." });
  assert.deepEqual(folderNote(en, HOME, { reason: null, note: { key: "status.folders.refusedSame", args: { path: "/Users/me/link", other: "/Users/me/.claude" } } }),
    { text: "Not added · already in the list · ~/.claude", tip: "/Users/me/link is the same folder as /Users/me/.claude, which is in the list already." });
  const notObject = { key: "status.folders.notObject", args: { file: FILE } };
  const left = { key: "status.folders.keyLeft", args: { file: FILE, key: "accountFolders" } };
  assert.equal(folderNote(en, HOME, { reason: notObject, note: left }).tip, en(left.key, left.args));
  assert.equal(folderNote(en, HOME, { reason: notObject, note: { key: "status.folders.pickFailed", args: { detail: "x" } } }).tip, `Couldn't open the folder picker: x\n${en(notObject.key, notObject.args)}`);
  assert.equal(folderNote(en, HOME, { reason: null, note: { failed: { msg: null, err: "EACCES" } } }).text, "Couldn't save the choice: EACCES");
  assert.equal(folderNote(en, HOME, { reason: null, note: null }), null);
}

// Only the Sections the bar draws are listed, and the count is theirs: a choice saved for an item
// of another Section counts for nothing.
{
  const model = settingsModel(none, { model: false, pr: false, cpu: false }, en, ["system"]);
  assert.deepEqual(model.sections.map((s) => s.id), ["system"]);
  assert.deepEqual(model.sections[0].rows.map((r) => [r.id, r.on]), [["cpu", false], ["memory", true], ["pressure", true], ["disk", true]]);
  assert.deepEqual(model.head, { title: "Status bar", detail: "3 of 4 on" });
  const two = settingsModel(none, null, en, ["system", "agent"]);
  assert.deepEqual(two.sections.map((s) => s.id), ["agent", "system"], "in the bar's order");
  assert.equal(two.head.detail, "10 of 10 on");
}

// By default the popup lists what the Status bar draws (status-read.js DRAWN_SECTIONS): every
// Section has its reader, so all three, the fourteen items counted.
{
  const model = settingsModel(none, null, en);
  assert.deepEqual(model.sections.map((s) => s.id), DRAWN_SECTIONS);
  assert.deepEqual(DRAWN_SECTIONS, ["agent", "git", "system"]);
  assert.equal(model.head.detail, "14 of 14 on");
}

console.log("ok");
