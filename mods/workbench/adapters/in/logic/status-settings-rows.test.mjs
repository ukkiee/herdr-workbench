// bun status-settings-rows.test.mjs: the Settings popup's model: every item of the Sections the
// Status bar draws once, under its Section, in two columns; on or off as chosen; an item's reason
// line.
import assert from "node:assert/strict";
import { settingsModel, foldersModel, SETTINGS_COLUMNS, SETTINGS_POPUP, FOLDERS_COLUMN } from "./status-settings-rows.js";
import { SECTIONS, STATUS_ITEMS } from "../../../core/domain/status-items.js";
import { DRAWN_SECTIONS } from "../../../core/app/status-read.js";
import { PR_REASONS } from "../../../core/app/status-pr.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en"), ko = translator("ko");
const none = STATUS_ITEMS.map((item) => ({ id: item.id, section: item.section, state: "none" }));

// Two columns holding every Section once.
assert.equal(SETTINGS_COLUMNS.length, 2);
assert.deepEqual(SETTINGS_COLUMNS.flat().sort(), [...SECTIONS].sort());
assert.deepEqual(SETTINGS_POPUP, { width: 620, height: 430 });

// Every Section drawn, nothing chosen: all fourteen on, each under its own Section, in the
// table's order.
{
  const model = settingsModel(none, null, en, SECTIONS);
  assert.deepEqual(model.head, { title: "Status bar", detail: "14 of 14 shown" });
  const sections = model.columns.flat();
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
  const rows = Object.fromEntries(model.columns.flat().flatMap((s) => s.rows).map((r) => [r.id, r]));
  assert.equal(rows.cpu.on, false);
  assert.equal(rows.pr.on, false);
  assert.equal(rows.disk.on, true);
  assert.equal(model.head.detail, "14개 중 12개 보임");
  assert.equal(rows.pressure.title, "메모리 압력");
}

// An item's reader saying why it is hidden: that line under its row, in the copy's language.
// The pr item's reasons (status-pr.js prReason), each with its words filled in.
{
  const whyOf = (why, t) => {
    const items = none.map((item) => (item.id === "pr" ? { ...item, why } : item));
    const rows = settingsModel(items, null, t, SECTIONS).columns.flat().flatMap((s) => s.rows);
    const lines = rows.filter((r) => r.why);
    assert.deepEqual(lines.map((r) => r.id), ["pr"]);
    return lines[0].why;
  };
  const reasons = [
    [{ key: PR_REASONS.noGh, args: {} }, "Install gh, the GitHub CLI, to see the pull request", "풀 리퀘스트를 보려면 gh(GitHub CLI)를 설치하세요"],
    [{ key: PR_REASONS.signedOut, args: {} }, "Sign in to gh (gh auth login) to see the pull request", "풀 리퀘스트를 보려면 gh에 로그인하세요(gh auth login)"],
    [{ key: PR_REASONS.noAccess, args: { repo: "octo-home/demo" } }, "No signed-in gh account can read octo-home/demo", "octo-home/demo 저장소를 읽을 수 있는 gh 계정이 없습니다"],
    [{ key: PR_REASONS.notGithub, args: {} }, "The branch's remote isn't on GitHub", "브랜치의 원격이 GitHub에 있지 않습니다"],
    [{ key: PR_REASONS.noPr, args: { branch: "feat/bar" } }, "No pull request from feat/bar", "feat/bar 브랜치의 풀 리퀘스트가 없습니다"],
    [{ key: PR_REASONS.noBranch, args: {} }, "HEAD is detached: no branch to find a pull request from", "분리된 HEAD라 풀 리퀘스트를 찾을 브랜치가 없습니다"],
  ];
  assert.deepEqual(reasons.map(([why]) => why.key).sort(), Object.values(PR_REASONS).sort(), "every reason told");
  for (const [why, english, korean] of reasons) assert.deepEqual([whyOf(why, en), whyOf(why, ko)], [english, korean]);
}

// The account folders: under the Agent Section, a row per folder with its path from the home as
// ~, what it is and whether it was found, added or removed; a folder the person added can be
// taken off the list. While they are looked for, and when that failed, a line instead of rows.
{
  assert.deepEqual(SETTINGS_COLUMNS[FOLDERS_COLUMN], ["agent"]);
  const HOME = "/Users/me";
  const list = { ok: true, rows: [
    { path: "/Users/me/.claude", real: "/Users/me/.claude", kind: "claude", how: "found", on: true },
    { path: "/Users/me/.codex", real: "/Users/me/.codex", kind: "codex", how: "found", on: false },
    { path: "/Volumes/work/agent", real: "/Volumes/work/agent", kind: "claude", how: "added", on: true },
    { path: "/Users/me/old", real: null, kind: null, how: "added", on: true },
    { path: "/Users/me/.claude-gone", real: null, kind: null, how: "removed", on: false },
  ] };
  const model = foldersModel(list, HOME, ko);
  assert.equal(model.title, "계정 폴더");
  assert.equal(model.local, "이 컴퓨터에만 적용됩니다. 다른 기계의 space는 그 기계에서 폴더를 찾습니다.");
  assert.equal(model.add, "폴더 더하기…");
  assert.equal(model.empty, null);
  assert.deepEqual(model.rows.map((r) => [r.shown, r.tag, r.on, r.forget]), [
    ["~/.claude", "Claude Code · 찾음", true, false],
    ["~/.codex", "Codex · 뺌", false, false],
    ["/Volumes/work/agent", "Claude Code · 더함", true, true],
    ["~/old", "기록 없음 · 더함", true, true],
    ["~/.claude-gone", "뺌", false, false],
  ]);
  assert.deepEqual(model.rows.map((r) => r.row), list.rows, "each row carries the folder it stands for");
  assert.equal(new Set(model.rows.map((r) => r.id)).size, 5);
  assert.equal(foldersModel(null, HOME, en).empty, "Looking for account folders…");
  assert.equal(foldersModel({ ok: true, rows: [] }, HOME, en).empty, "No account folders found");
  assert.equal(foldersModel({ ok: false, msg: { key: "status.accountsFailed", args: { detail: "sh: bad" } } }, HOME, en).empty, "Couldn't list the agent account folders: sh: bad");
  assert.equal(foldersModel({ ok: true, rows: [{ path: HOME, real: HOME, kind: "claude", how: "added", on: true }] }, HOME, en).rows[0].shown, "~");
}

// Only the Sections the bar draws are listed, and the count is theirs: a choice saved for an item
// of another Section counts for nothing. A column left with no Section is left out.
{
  const model = settingsModel(none, { model: false, pr: false, cpu: false }, en, ["system"]);
  assert.deepEqual(model.columns.map((column) => column.map((s) => s.id)), [["system"]]);
  assert.deepEqual(model.columns[0][0].rows.map((r) => [r.id, r.on]), [["cpu", false], ["memory", true], ["pressure", true], ["disk", true]]);
  assert.deepEqual(model.head, { title: "Status bar", detail: "3 of 4 shown" });
  const two = settingsModel(none, null, en, ["agent", "system"]);
  assert.deepEqual(two.columns.map((column) => column.map((s) => s.id)), [["agent"], ["system"]]);
  assert.equal(two.head.detail, "10 of 10 shown");
}

// By default the popup lists what the Status bar draws (status-read.js DRAWN_SECTIONS), in the
// columns' order.
{
  const listed = settingsModel(none, null, en).columns.flat().map((s) => s.id);
  assert.deepEqual(listed, SETTINGS_COLUMNS.flat().filter((id) => DRAWN_SECTIONS.includes(id)));
  // Every Section has its reader: all three listed, the fourteen items counted.
  assert.deepEqual(listed, ["agent", "git", "system"]);
  assert.equal(settingsModel(none, null, en).head.detail, "14 of 14 shown");
  // The view puts the account folders under the column at FOLDERS_COLUMN of these columns.
  assert.deepEqual(settingsModel(none, null, en).columns[FOLDERS_COLUMN]?.map((s) => s.id), ["agent"]);
}

console.log("ok");
