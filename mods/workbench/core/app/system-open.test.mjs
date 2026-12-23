// node --test: which of this computer's apps open a file or an address, by the window's platform.
import { test } from "node:test";
import assert from "node:assert/strict";
import { systemOpen, canOpen, linkOpening, runOpening, openFailedNotice } from "./system-open.js";
import { translator } from "../i18n/i18n.js";

const FILE = "/Users/me/notes/plan.pdf";

test("macOS opens files and addresses with open, and shows a file in Finder with open -R", () => {
  assert.deepEqual(systemOpen("app", FILE, "macos"), { argv: ["open", FILE] });
  assert.deepEqual(systemOpen("reveal", FILE, "macos"), { argv: ["open", "-R", FILE] });
  assert.deepEqual(systemOpen("address", "mailto:a@b.c", "macos"), { argv: ["open", "mailto:a@b.c"] });
  assert.equal(canOpen("app", "macos") && canOpen("reveal", "macos") && canOpen("address", "macos"), true);
});

test("Linux opens files and addresses with xdg-open and has no way to show a file in its folder", () => {
  assert.deepEqual(systemOpen("app", FILE, "linux"), { argv: ["xdg-open", FILE] });
  assert.deepEqual(systemOpen("address", "https://herdr.dev", "linux"), { argv: ["xdg-open", "https://herdr.dev"] });
  assert.equal(systemOpen("reveal", FILE, "linux"), null);
  assert.equal(canOpen("reveal", "linux"), false);
});

test("Windows opens only web addresses, through the window, and no file", () => {
  assert.deepEqual(systemOpen("address", "https://herdr.dev/docs", "windows"), { url: "https://herdr.dev/docs" });
  assert.equal(systemOpen("address", "mailto:a@b.c", "windows"), null);
  assert.equal(systemOpen("app", "C:/notes/plan.pdf", "windows"), null);
  assert.equal(systemOpen("reveal", "C:/notes/plan.pdf", "windows"), null);
  assert.deepEqual([canOpen("app", "windows"), canOpen("reveal", "windows"), canOpen("address", "windows")], [false, false, true]);
});

test("no window, or a platform not known, has no way at all", () => {
  for (const platform of [null, undefined, "freebsd", "toString"]) {
    for (const kind of ["app", "reveal", "address"]) {
      assert.equal(systemOpen(kind, FILE, platform), null, `${kind} on ${platform}`);
      assert.equal(canOpen(kind, platform), false, `${kind} on ${platform}`);
    }
  }
});

test("an empty target has nothing to open", () => {
  assert.equal(systemOpen("app", "", "macos"), null);
  assert.equal(systemOpen("address", null, "linux"), null);
});

test("a kind not listed is refused before anything runs", () => {
  assert.throws(() => systemOpen("run", FILE, "macos"), /no kind "run"/);
  assert.throws(() => canOpen("Reveal", "macos"), /no kind "Reveal"/);
});

test("a link's step opens where the platform has a way, and is announced as unshown where it has none", () => {
  assert.deepEqual(linkOpening({ action: "reveal", file: FILE }, "macos"), { argv: ["open", "-R", FILE] });
  assert.deepEqual(linkOpening({ action: "reveal", file: FILE }, "linux"), { unshown: FILE });
  assert.deepEqual(linkOpening({ action: "system", url: "https://herdr.dev" }, "windows"), { url: "https://herdr.dev" });
  assert.deepEqual(linkOpening({ action: "system", url: "mailto:a@b.c" }, "windows"), { unshown: "mailto:a@b.c" });
  assert.deepEqual(linkOpening({ action: "system", url: "mailto:a@b.c" }, null), { unshown: "mailto:a@b.c" });
  assert.throws(() => linkOpening({ action: "show", file: FILE }, "macos"), /not "show"/);
});

// Herdr's exec stand-in: resolves `answer` for the command, or rejects as Herdr does when the
// program can't start.
const execOf = (answer) => {
  const calls = [];
  const exec = async (program, args) => {
    calls.push([program, ...args]);
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { exec, calls };
};
const XDG = { argv: ["xdg-open", FILE] };

test("an opening that ran tells success from a command that couldn't start or ended badly", async () => {
  const ok = execOf({ code: 0, stdout: "", stderr: "" });
  assert.deepEqual(await runOpening(XDG, { exec: ok.exec }), { ok: true });
  assert.deepEqual(ok.calls, [["xdg-open", FILE]]);
  assert.deepEqual(await runOpening(XDG, execOf({ code: 3, stdout: "", stderr: "xdg-open: no method available for opening '/x'\nmore" })),
    { ok: false, reason: "exit", program: "xdg-open", code: 3, detail: "xdg-open: no method available for opening '/x'" });
  assert.deepEqual(await runOpening(XDG, execOf({ code: 1, stdout: "", stderr: "" })), { ok: false, reason: "exit", program: "xdg-open", code: 1, detail: "" });
  assert.deepEqual(await runOpening(XDG, execOf(new Error("cannot run xdg-open: No such file or directory (os error 2)"))),
    { ok: false, reason: "unstarted", program: "xdg-open", detail: "cannot run xdg-open: No such file or directory (os error 2)" });
});

test("an address through the window's opener: called in the click, and its refusal told", async () => {
  const opened = [];
  const pending = runOpening({ url: "https://herdr.dev" }, { openUrl: (url) => opened.push(url) });
  // Called before runOpening waited on anything: cx.open_url only works in the click.
  assert.deepEqual(opened, ["https://herdr.dev"]);
  assert.deepEqual(await pending, { ok: true });
  const refuse = () => { throw new TypeError("cx.open_url(url) expects an absolute HTTP(S) URL with a host"); };
  assert.deepEqual(await runOpening({ url: "https://example.org:bad/doc" }, { openUrl: refuse }),
    { ok: false, reason: "refused", detail: "cx.open_url(url) expects an absolute HTTP(S) URL with a host" });
  await assert.rejects(runOpening(null, {}), /runOpening takes a way/);
});

test("a failed opening's notification: its kind's title and what went wrong, the command's words first", () => {
  const en = translator("en"), ko = translator("ko");
  const exited = { ok: false, reason: "exit", program: "xdg-open", code: 3, detail: "" };
  assert.deepEqual(openFailedNotice("app", exited, en), { title: "Couldn't open the file", body: "xdg-open ended with exit code 3.", level: "warning" });
  assert.deepEqual(openFailedNotice("app", { ...exited, detail: "no handler" }, en).body, "no handler");
  assert.deepEqual(openFailedNotice("reveal", { ok: false, reason: "unstarted", program: "open", detail: "" }, en),
    { title: "Couldn't show the file in its folder", body: "open couldn't be started on this computer.", level: "warning" });
  assert.deepEqual(openFailedNotice("address", { ok: false, reason: "refused", detail: "" }, ko),
    { title: "주소를 열지 못했습니다", body: "이 창에서 해당 주소를 열 수 없습니다.", level: "warning" });
  assert.equal(openFailedNotice("app", exited, ko).body, "xdg-open 프로그램이 실패했습니다(종료 코드 3).");
  assert.throws(() => openFailedNotice("print", exited, en), /no kind "print"/);
});
