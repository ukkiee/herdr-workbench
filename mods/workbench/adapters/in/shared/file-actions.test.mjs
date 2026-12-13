// node --test: what a pick in the Files panel's menus does (file-actions.js runFileAction), with
// a host that records what it is asked, and the menus the panel shows with the picks it carries
// out (file-menus.js through files-tree.js rowFacts).
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { FILE_ACTIONS, runFileAction, failureText } from "./file-actions.js";
import { MENUS, menuItems } from "../logic/file-menus.js";
import { rowFacts } from "../logic/files-tree.js";
import { translator } from "../../../core/i18n/i18n.js";
import { OSASCRIPT, WRITE, READ } from "../../out/file-clipboard.js";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

const en = translator("en");

// A host and a context that note every call, and an exec that answers as told.
function fake({ code = 0, stderr = "", refuse = null, logPath = { ok: true }, throws = null } = {}) {
  const calls = [];
  const host = {
    exec: async (program, args) => {
      calls.push(["exec", program, ...args]);
      if (refuse) throw new Error(refuse);
      return { code, stdout: "", stderr };
    },
    open: (how) => { calls.push(["open", how]); },
    openDiff: (diff) => { calls.push(["openDiff", diff]); },
    openName: (props) => { if (throws) throw new Error(throws); calls.push(["openName", props]); },
    openTrash: (props) => { calls.push(["openTrash", props]); },
    logPath: (request) => { calls.push(["logPath", request]); return logPath; },
    reveal: (request) => { calls.push(["reveal", request]); return { ok: true }; },
  };
  const cx = { write_to_clipboard: (text) => { calls.push(["clipboard", text]); } };
  return { host, cx, calls };
}

const DIFF = { root: "/r", path: "src/a.js", rev: null };
const file = { path: "/r/src/a.js", relative: "src/a.js", on: null, folder: false, platform: "macos", diff: DIFF, repo: "/r" };
const folder = { ...file, path: "/r/src", relative: "src", folder: true, diff: null };
const remote = { ...file, on: "devbox" };

const values = (items) => items.map((it) => it.value);
const menu = (name, facts) => values(menuItems(name, rowFacts(facts), FILE_ACTIONS));

test("every action carried out is in the row menu or the tab menu", () => {
  for (const id of FILE_ACTIONS) assert.ok(MENUS.row.includes(id) || MENUS.tab.includes(id), id);
});

test("a file's row menu on this Mac, in the table's order", () => {
  assert.deepEqual(menu("row", { platform: "macos", diff: true, beside: true, repo: true }), [
    "newFile", "newFolder", "copy", "path", "relative", "paste", "tab", "rename", "duplicate", "trash", "beside", "reveal", "defaultApp", "diff", "history",
  ]);
  assert.deepEqual(menu("row", { platform: "macos", folder: true, diff: true, beside: true, repo: true }), [
    "newFile", "newFolder", "copy", "path", "relative", "paste", "rename", "duplicate", "trash", "reveal",
  ], "a folder opens nothing and has no Diff or History");
  assert.deepEqual(menu("row", { platform: "macos" }), ["newFile", "newFolder", "copy", "path", "relative", "paste", "tab", "rename", "duplicate", "trash", "reveal", "defaultApp"], "no git mark, no repository, no pane beside");
});

test("another machine's space: no Finder, default app, Trash or file clipboard, the paths and its file commands stay", () => {
  const ids = menu("row", { on: "devbox", platform: "macos", diff: true, beside: true, repo: true, clipboard: true });
  for (const id of ["reveal", "defaultApp", "trash", "copy", "paste"]) assert.ok(!ids.includes(id), id);
  assert.ok(!menu("row", { on: "devbox", platform: "macos", folder: true }).includes("trash"), "nor for a folder there");
  for (const id of ["path", "relative", "newFile", "newFolder", "rename", "duplicate", "diff", "history"]) assert.ok(ids.includes(id), id);
  assert.deepEqual(menu("background", { on: "devbox", platform: "macos", folder: true }), ["newFile", "newFolder", "path"]);
});

test("the space below the rows: the panel's folder", () => {
  assert.deepEqual(menu("background", { platform: "macos", folder: true }), ["newFile", "newFolder", "path", "paste", "reveal"]);
  assert.deepEqual(menu("background", { platform: "windows", folder: true }), ["path"], "a Windows window runs no sh here");
});

test("a value runFileAction doesn't carry out throws before anything runs", () => {
  const { host, cx, calls } = fake();
  for (const value of ["copyText", "close", null, undefined]) {
    assert.throws(() => runFileAction(value, file, host, cx), TypeError, String(value));
  }
  assert.throws(() => runFileAction("path", { ...file, path: "" }, host, cx), TypeError);
  assert.deepEqual(calls, []);
});

test("opening and the copies", async () => {
  for (const how of ["beside", "tab"]) {
    const { host, cx, calls } = fake();
    assert.deepEqual(await runFileAction(how, file, host, cx), { ok: true });
    assert.deepEqual(calls, [["open", how]]);
  }
  const { host, cx, calls } = fake();
  await runFileAction("path", file, host, cx);
  await runFileAction("relative", file, host, cx);
  await runFileAction("path", remote, host, cx);
  assert.deepEqual(calls, [["clipboard", "/r/src/a.js"], ["clipboard", "src/a.js"], ["clipboard", "/r/src/a.js"]]);
});

test("Finder and the default app run this computer's command on the path", async () => {
  const { host, cx, calls } = fake();
  assert.deepEqual(await runFileAction("reveal", file, host, cx), { ok: true });
  assert.deepEqual(await runFileAction("defaultApp", file, host, cx), { ok: true });
  assert.deepEqual(await runFileAction("defaultApp", { ...file, platform: "linux" }, host, cx), { ok: true });
  assert.deepEqual(calls, [["exec", "open", "-R", "/r/src/a.js"], ["exec", "open", "/r/src/a.js"], ["exec", "xdg-open", "/r/src/a.js"]]);
});

test("Finder and the default app never get another machine's path, nor a platform without a way", async () => {
  const { host, cx, calls } = fake();
  assert.deepEqual(await runFileAction("reveal", remote, host, cx), { ok: false, reason: "unavailable" });
  assert.deepEqual(await runFileAction("defaultApp", remote, host, cx), { ok: false, reason: "unavailable" });
  assert.deepEqual(await runFileAction("reveal", { ...file, platform: "linux" }, host, cx), { ok: false, reason: "unavailable" });
  assert.deepEqual(await runFileAction("defaultApp", { ...file, platform: "windows" }, host, cx), { ok: false, reason: "unavailable" });
  assert.deepEqual(calls, []);
});

test("a failed opening says what the command said, or what went wrong", async () => {
  const exited = fake({ code: 1, stderr: "LSOpenURLsWithRole() failed\nmore" });
  const r = await runFileAction("defaultApp", file, exited.host, exited.cx);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "exit");
  assert.equal(failureText("defaultApp", r, en), "LSOpenURLsWithRole() failed");
  const refused = fake({ refuse: "spawn open ENOENT" });
  const u = await runFileAction("reveal", file, refused.host, refused.cx);
  assert.equal(u.reason, "unstarted");
  assert.equal(failureText("reveal", u, en), "spawn open ENOENT");
});

test("Show Diff opens the file's diff; with none it opens nothing", async () => {
  const { host, cx, calls } = fake();
  assert.deepEqual(await runFileAction("diff", file, host, cx), { ok: true });
  assert.deepEqual(await runFileAction("diff", folder, host, cx), { ok: false, reason: "unavailable" });
  assert.deepEqual(calls, [["openDiff", DIFF]]);
});

test("Show History asks for the file in its repository, and hands back a refusal", async () => {
  const { host, cx, calls } = fake();
  assert.deepEqual(await runFileAction("history", remote, host, cx), { ok: true });
  assert.deepEqual(calls, [["logPath", { root: "/r", on: "devbox", path: "/r/src/a.js" }]]);
  const outside = fake({ logPath: { ok: false, reason: "outside" } });
  const r = await runFileAction("history", file, outside.host, outside.cx);
  assert.deepEqual(r, { ok: false, reason: "outside" });
  assert.equal(failureText("history", r, en), "The file is outside the repository.");
});

test("Show History's refusals are told in words of their own, in both languages", () => {
  const ko = translator("ko");
  assert.equal(failureText("history", { ok: false, reason: "outside" }, ko), "파일이 저장소 밖에 있습니다.");
  assert.equal(failureText("history", { ok: false, reason: "invalid" }, en), "Show History can't use this path.");
  assert.equal(failureText("history", { ok: false, reason: "invalid" }, ko), "기록 표시에 이 경로를 쓸 수 없습니다.");
  // Another pick's reason of the same name is not Show History's.
  assert.doesNotMatch(failureText("revealInFiles", { ok: false, reason: "invalid" }, en), /Show History/);
});

test("Select File in Files Panel asks for the file on its machine", async () => {
  const { host, cx, calls } = fake();
  assert.deepEqual(await runFileAction("revealInFiles", remote, host, cx), { ok: true });
  assert.deepEqual(calls, [["reveal", { on: "devbox", path: "/r/src/a.js" }]]);
});

test("the name dialog: a new entry in the folder picked or beside the file, the entry itself to rename or duplicate", async () => {
  const { host, cx, calls } = fake();
  await runFileAction("newFile", file, host, cx);
  await runFileAction("newFolder", folder, host, cx);
  await runFileAction("newFile", { ...file, path: "/top.txt" }, host, cx);
  await runFileAction("rename", folder, host, cx);
  await runFileAction("duplicate", remote, host, cx);
  assert.deepEqual(calls, [
    ["openName", { use: "newFile", path: "/r/src", on: null, folder: false }],
    ["openName", { use: "newFolder", path: "/r/src", on: null, folder: false }],
    ["openName", { use: "newFile", path: "/", on: null, folder: false }],
    ["openName", { use: "rename", path: "/r/src", on: null, folder: true }],
    ["openName", { use: "duplicate", path: "/r/src/a.js", on: "devbox", folder: false }],
  ]);
});

test("a host call that throws comes back as a failure with its words, not a rejection", async () => {
  const { host, cx } = fake({ throws: "file-name: not a name dialog" });
  const r = await runFileAction("rename", file, host, cx);
  assert.deepEqual(r, { ok: false, reason: "failed", detail: "file-name: not a name dialog" });
  assert.equal(failureText("rename", r, en), en("files.fail.failed", { detail: "file-name: not a name dialog" }));
});

test("Move to Trash is in this computer's rows in a macOS window only, never in the empty space below", () => {
  for (const folder of [false, true]) {
    assert.ok(menu("row", { platform: "macos", folder }).includes("trash"), `macOS, folder ${folder}`);
    for (const platform of ["linux", "windows", null]) assert.ok(!menu("row", { platform, folder }).includes("trash"), `${platform}, folder ${folder}`);
    assert.ok(!menu("row", { on: "devbox", platform: "linux", folder }).includes("trash"), "another machine from Linux");
  }
  assert.ok(!menu("background", { platform: "macos", folder: true }).includes("trash"));
  assert.ok(!MENUS.tab.includes("trash"), "an editor tab's menu has no Move to Trash");
});

test("Move to Trash opens the confirmation for the entry; it moves nothing itself", async () => {
  const { host, cx, calls } = fake();
  assert.deepEqual(await runFileAction("trash", file, host, cx), { ok: true });
  assert.deepEqual(await runFileAction("trash", folder, host, cx), { ok: true });
  assert.deepEqual(calls, [
    ["openTrash", { path: "/r/src/a.js", folder: false }],
    ["openTrash", { path: "/r/src", folder: true }],
  ], "no exec: the dialog moves it once confirmed");
});

test("Move to Trash for another machine's file or outside a macOS window opens nothing", async () => {
  const { host, cx, calls } = fake();
  for (const target of [remote, { ...file, platform: "linux" }, { ...file, platform: "windows" }, { ...file, platform: null }]) {
    assert.deepEqual(await runFileAction("trash", target, host, cx), { ok: false, reason: "unavailable" }, JSON.stringify(target));
  }
  assert.deepEqual(calls, []);
});

// A host whose exec plays this Mac's clipboard for osascript, holding `held`, and runs every other
// command for real, in the shape of Herdr's exec. The real clipboard is never touched.
function clipboardHost(held = []) {
  const clipboard = { paths: [...held] };
  const announced = [];
  const ran = [];
  const exec = (program, args = []) => {
    ran.push(program);
    if (program === OSASCRIPT) {
      const script = args[3];
      if (script === WRITE) { clipboard.paths = args.slice(4); return Promise.resolve({ code: 0, stdout: "written\n", stderr: "" }); }
      if (script === READ) return Promise.resolve({ code: 0, stdout: `${JSON.stringify(clipboard.paths)}\n`, stderr: "" });
      throw new Error("an osascript the clipboard does not know");
    }
    return new Promise((resolve, reject) => {
      execFile(program, args, (err, stdout, stderr) => {
        if (err && typeof err.code !== "number") return reject(err);
        resolve({ code: err ? err.code : 0, stdout, stderr });
      });
    });
  };
  return { host: { exec, announce: (e) => announced.push(e) }, clipboard, announced, ran };
}

function scratch() {
  const dir = realpathSync(mkdtempSync(`${tmpdir()}/workbench-file-actions-`));
  mkdirSync(`${dir}/src`); writeFileSync(`${dir}/src/a.txt`, "a");
  mkdirSync(`${dir}/to`); writeFileSync(`${dir}/to/b.txt`, "b");
  return dir;
}

const here = (path, folder = false) => ({ path, relative: "", on: null, folder, platform: "macos", diff: null, repo: null });

test("Copy puts the row's path on the clipboard and reads it back", async () => {
  const { host, clipboard, ran } = clipboardHost(["/old"]);
  assert.deepEqual(await runFileAction("copy", here("/r/src/a b.txt"), host, {}), { ok: true });
  assert.deepEqual(clipboard.paths, ["/r/src/a b.txt"]);
  assert.deepEqual(ran, [OSASCRIPT, OSASCRIPT]);
});

test("Paste copies the clipboard's files into the folder picked, beside the file picked, or into the panel's folder", async () => {
  const dir = scratch();
  try {
    const { host, announced } = clipboardHost([`${dir}/src/a.txt`]);
    assert.deepEqual(await runFileAction("paste", here(`${dir}/to`, true), host, {}), { ok: true });
    assert.deepEqual(await runFileAction("paste", here(`${dir}/to/b.txt`), host, {}), { ok: true });
    assert.deepEqual(await runFileAction("paste", here(dir, true), host, {}), { ok: true });
    assert.deepEqual(readdirSync(`${dir}/to`).sort(), ["a 2.txt", "a.txt", "b.txt"], "a taken name gets the next free one");
    assert.equal(readFileSync(`${dir}/to/a 2.txt`, "utf8"), "a");
    assert.equal(readFileSync(`${dir}/a.txt`, "utf8"), "a");
    assert.deepEqual(announced, [
      { type: "files-changed", on: null, folder: `${dir}/to`, path: `${dir}/to/a.txt` },
      { type: "files-changed", on: null, folder: `${dir}/to`, path: `${dir}/to/a 2.txt` },
      { type: "files-changed", on: null, folder: dir, path: `${dir}/a.txt` },
    ]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("Paste with several files announces the first, and stops at a failure keeping what it made", async () => {
  const dir = scratch();
  try {
    writeFileSync(`${dir}/src/c.txt`, "c");
    const { host, announced } = clipboardHost([`${dir}/src/a.txt`, `${dir}/src/gone`, `${dir}/src/c.txt`]);
    const r = await runFileAction("paste", here(`${dir}/to`, true), host, {});
    assert.deepEqual(r, { ok: false, reason: "missing", at: `${dir}/src/gone` });
    assert.deepEqual(readdirSync(`${dir}/to`).sort(), ["a.txt", "b.txt"]);
    assert.deepEqual(announced, [{ type: "files-changed", on: null, folder: `${dir}/to`, path: `${dir}/to/a.txt` }]);
    assert.equal(failureText("paste", r, en), "The file is no longer there.");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("Paste of an empty clipboard, or of a folder into itself, makes nothing and says why", async () => {
  const dir = scratch();
  try {
    const empty = clipboardHost([]);
    const r = await runFileAction("paste", here(`${dir}/to`, true), empty.host, {});
    assert.deepEqual(r, { ok: false, reason: "empty" });
    assert.equal(failureText("paste", r, en), "The clipboard holds no files to paste.");
    const inside = clipboardHost([`${dir}/src`]);
    const s = await runFileAction("paste", here(`${dir}/src/a.txt`), inside.host, {});
    assert.equal(s.reason, "invalid");
    assert.equal(failureText("paste", s, translator("ko")), "디렉터리를 자기 안에 붙여넣을 수 없습니다.");
    assert.deepEqual(readdirSync(`${dir}/src`), ["a.txt"]);
    assert.deepEqual([...empty.announced, ...inside.announced], []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("Copy and Paste for another machine's file or outside a macOS window run nothing", async () => {
  const { host, ran } = clipboardHost(["/r/a"]);
  for (const target of [{ ...here("/r/a"), on: "devbox" }, { ...here("/r/a"), platform: "linux" }, { ...here("/r/a"), platform: "windows" }, { ...here("/r/a"), platform: null }]) {
    for (const value of ["copy", "paste"]) {
      assert.deepEqual(await runFileAction(value, target, host, {}), { ok: false, reason: "unavailable" }, `${value} ${JSON.stringify(target)}`);
    }
  }
  assert.deepEqual(ran, []);
});

test("the file clipboard's failures in words", () => {
  const ko = translator("ko");
  assert.equal(failureText("copy", { ok: false, reason: "partial", held: 1, written: 2 }, en), "Only 1 of 2 files reached the clipboard. Copy again.");
  assert.equal(failureText("copy", { ok: false, reason: "partial", held: 1, written: 2 }, ko), "파일 2개 중 1개만 클립보드에 들어갔습니다. 다시 복사하세요.");
  assert.equal(failureText("paste", { ok: false, reason: "noOsascript" }, en), "This computer has no file clipboard (osascript is missing).");
  assert.equal(failureText("paste", { ok: false, reason: "exists", at: "/r/src/a.txt" }, en), "'a.txt' already exists.");
  assert.equal(failureText("copy", { ok: false, reason: "unstarted", detail: "16 execs are running already" }, en), en("files.fail.failed", { detail: "16 execs are running already" }));
});
