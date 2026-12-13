// node --test: the file menus' table (file-menus.js): every item's words in both languages,
// the order of each menu, what is left out and what is off, and Finder and the default app
// where the viewer's header has them.
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTIONS, MENUS, menuItems, labeled } from "./file-menus.js";
import { headerActions } from "../../../core/app/machine.js";
import { CLOSE_KINDS } from "../../../core/domain/editor-tabs.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en");
const ko = translator("ko");
const ALL = Object.keys(ACTIONS);
const RULE = "|";
// Every fact that shows or turns on an item, on this Mac.
const mac = { remote: false, platform: "macos", beside: true, diff: true, repo: true, clipboard: true, at: 1, last: 2, preview: true, editable: true, selection: true, text: true };
const values = (items) => items.map((it) => it.value);
const shown = (menu, facts) => values(menuItems(menu, facts, ALL));
const offIn = (menu, facts) => menuItems(menu, facts, ALL).filter((it) => it.disabled).map((it) => it.value);
const PLACE_BOUND = ["copy", "paste", "trash", "reveal", "defaultApp"];

test("every action has its words in both languages, and is in a menu", () => {
  for (const [id, { key }] of Object.entries(ACTIONS)) {
    assert.notEqual(en(key), key, `${id}: ${key} in English`);
    assert.notEqual(ko(key), key, `${id}: ${key} in Korean`);
  }
  const listed = new Set(Object.values(MENUS).flat());
  for (const id of ALL) assert.ok(listed.has(id), `${id} is in a menu`);
  for (const id of listed) assert.ok(id === RULE || ALL.includes(id), `${id} is an action`);
});

test("the tab menu's closes are editor-tabs.js CLOSE_KINDS, one item each", () => {
  const closes = MENUS.tab.filter((id) => CLOSE_KINDS.includes(id));
  assert.deepEqual([...closes].sort(), [...CLOSE_KINDS].sort());
});

test("each menu in its order, with a line between groups, in both languages", () => {
  assert.deepEqual(labeled(menuItems("row", mac, ALL), ko).map((it) => (it.rule ? `─ ${it.label}` : it.label)), [
    "새 파일…", "새 디렉터리…",
    "─ 복사", "경로 복사", "상대 경로 복사", "붙여넣기", "새 탭으로 열기",
    "─ 이름 변경…", "복제…",
    "─ 휴지통으로 이동…",
    "─ 오른쪽 분할에서 열기", "Finder에서 표시", "연결된 애플리케이션에서 열기",
    "─ 동일한 저장소 버전과 비교", "기록 표시",
  ]);
  assert.deepEqual(labeled(menuItems("tab", mac, ALL), ko).map((it) => (it.rule ? `─ ${it.label}` : it.label)), [
    "탭 닫기", "다른 탭 닫기", "모든 탭 닫기", "왼쪽 탭 닫기", "오른쪽 탭 닫기",
    "─ 경로 복사",
    "─ 탭을 열린 상태로 유지",
    "─ 파일 패널에서 파일 선택", "Finder에서 표시", "연결된 애플리케이션에서 열기",
    "─ 동일한 저장소 버전과 비교", "기록 표시",
  ]);
  assert.deepEqual(labeled(menuItems("body", mac, ALL), ko).map((it) => it.label), ["잘라내기", "복사", "붙여넣기"]);
  assert.deepEqual(labeled(menuItems("row", mac, ALL), en).map((it) => (it.rule ? `─ ${it.label}` : it.label)), [
    "New File…", "New Directory…",
    "─ Copy", "Copy Path", "Copy Relative Path", "Paste", "Open in New Tab",
    "─ Rename…", "Duplicate…",
    "─ Move to Trash…",
    "─ Open in Right Split", "Reveal in Finder", "Open in Associated Application",
    "─ Compare with Same Repository Version", "Show History",
  ]);
  assert.deepEqual(labeled(menuItems("tab", mac, ALL), en).map((it) => (it.rule ? `─ ${it.label}` : it.label)), [
    "Close Tab", "Close Other Tabs", "Close All Tabs", "Close Tabs to the Left", "Close Tabs to the Right",
    "─ Copy Path",
    "─ Keep Tab Open",
    "─ Select File in Files Panel", "Reveal in Finder", "Open in Associated Application",
    "─ Compare with Same Repository Version", "Show History",
  ]);
  assert.deepEqual(labeled(menuItems("background", { ...mac, folder: true }, ALL), en).map((it) => (it.rule ? `─ ${it.label}` : it.label)), [
    "New File…", "New Directory…", "─ Copy Path", "Paste", "─ Reveal in Finder",
  ]);
});

test("a line only ever sits between two items shown", () => {
  for (const handled of [["path", "reveal"], ["reveal", "diff"], ["trash"], ["diff", "history"], ["newFile", "trash", "history"]]) {
    const items = menuItems("row", mac, handled);
    assert.equal(items[0].rule, false, `${handled}: not first`);
    assert.deepEqual(values(items), MENUS.row.filter((id) => handled.includes(id)), `${handled}: in the table's order`);
  }
  assert.deepEqual(menuItems("row", mac, ["path", "relative", "reveal"]).map((it) => it.rule), [false, false, true]);
  assert.deepEqual(menuItems("row", mac, []), []);
});

test("a screen sees only the items it carries out, and a name the table lacks throws", () => {
  assert.deepEqual(values(menuItems("row", mac, new Set(["reveal", "path"]))), ["path", "reveal"]);
  assert.throws(() => menuItems("row", mac, ["path", "delete"]), /unknown action "delete"/);
  assert.throws(() => menuItems("tree", mac, ["path"]), /unknown menu "tree"/);
});

test("another machine's files have no Finder, default app, file clipboard or Trash", () => {
  const remote = { ...mac, remote: true };
  for (const menu of ["row", "background", "tab"]) {
    const ids = shown(menu, remote);
    for (const id of PLACE_BOUND) assert.ok(!ids.includes(id), `${menu}: ${id}`);
  }
  // What runs there, or copies only words, stays.
  assert.deepEqual(shown("row", remote), ["newFile", "newFolder", "path", "relative", "tab", "rename", "duplicate", "beside", "diff", "history"]);
  assert.deepEqual(shown("body", remote), ["cut", "copyText", "pasteText"]);
});

test("where the file is not known, nothing that needs the place shows", () => {
  const rest = { ...mac };
  delete rest.remote;
  delete rest.platform;
  for (const menu of ["row", "background", "tab"]) {
    const ids = shown(menu, rest);
    for (const id of [...PLACE_BOUND, "newFile", "newFolder", "rename", "duplicate"]) assert.ok(!ids.includes(id), `${menu}: ${id}`);
  }
});

test("a Windows window has no file commands for this computer's files, but has them for another machine's", () => {
  const ids = shown("row", { ...mac, platform: "windows" });
  for (const id of ["newFile", "newFolder", "rename", "duplicate", "copy", "paste", "trash", "reveal", "defaultApp"]) assert.ok(!ids.includes(id), id);
  assert.deepEqual(shown("row", { ...mac, platform: "linux" }).filter((id) => ["newFile", "rename", "copy", "paste", "trash", "reveal", "defaultApp"].includes(id)), ["newFile", "rename", "defaultApp"], "Linux: no file clipboard, no Trash, no Finder");
  assert.ok(!shown("background", { ...mac, platform: "linux" }).includes("paste"), "nor Paste below the rows");
  const there = shown("row", { ...mac, platform: "windows", remote: true });
  for (const id of ["newFile", "newFolder", "rename", "duplicate"]) assert.ok(there.includes(id), id);
});

test("Finder and the default app are in the menus exactly where the viewer's header has them, in the header's words", () => {
  for (const remote of [true, false]) {
    for (const platform of ["macos", "linux", "windows", null]) {
      const header = headerActions({ remote, newTab: true, platform });
      for (const menu of ["row", "tab"]) {
        const ids = shown(menu, { ...mac, remote, platform });
        assert.equal(ids.includes("reveal"), header.includes("finder"), `${menu} ${remote} ${platform}: Finder`);
        assert.equal(ids.includes("defaultApp"), header.includes("defaultApp"), `${menu} ${remote} ${platform}: default app`);
      }
    }
  }
  for (const tr of [en, ko]) {
    const label = (menu, id) => labeled(menuItems(menu, mac, [id]), tr)[0].label;
    for (const menu of ["row", "tab"]) {
      assert.equal(label(menu, "reveal"), tr("header.finder"));
      assert.equal(label(menu, "defaultApp"), tr("header.defaultApp"));
    }
  }
});

test("a folder has no opening, default app, Show Diff or Show History", () => {
  const ids = shown("row", { ...mac, folder: true });
  for (const id of ["tab", "beside", "defaultApp", "diff", "history"]) assert.ok(!ids.includes(id), id);
  for (const id of ["newFile", "rename", "duplicate", "trash", "reveal", "path"]) assert.ok(ids.includes(id), id);
});

test("what the moment rules out is off, not gone", () => {
  assert.deepEqual(offIn("row", { ...mac, clipboard: false }), ["paste"]);
  // Show Diff and Show History wait, off, while the git facts are read; with none they go.
  assert.deepEqual(offIn("tab", { ...mac, diff: null, repo: null }), ["diff", "history"]);
  assert.ok(!shown("tab", { ...mac, diff: false, repo: false }).some((id) => id === "diff" || id === "history"));
  assert.deepEqual(offIn("body", { ...mac, selection: false }), ["cut", "copyText"]);
  assert.deepEqual(offIn("body", { ...mac, editable: false }), ["cut", "pasteText"], "read only: copy only");
  assert.deepEqual(offIn("body", { ...mac, text: false }), ["pasteText"]);
  assert.deepEqual(offIn("body", mac), []);
});
