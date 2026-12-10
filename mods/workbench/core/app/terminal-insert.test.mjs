// node --test: putting a shell code block into a terminal's input line (the `>_` button).
// What the hc commands are, which folder the shell starts in, which pane is reused and when a
// shell is too busy to take it.
import "../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { handoffOf, keymapOf, HANDOFF_THERE, FIND_ZSH, findsZsh, zshOf, prepareLine, insertText, insertPlan, pressOutcome, shellOf, isRemote, machineOfAddress, waitsOf, cutOff, KEY_WAIT_MS, PREPARE_WAIT_MS, shellState, noticeOf, shellFolder, viewerPaneOf, liveShell, openedShell, splitOf, stateOfGet, handoffLook, handoffTaken } from "./terminal-insert.js";
import { translator } from "../i18n/i18n.js";
import { en as alertsEn, ko as alertsKo } from "../i18n/messages-alerts.js";

// The notices as a Korean system shows them.
const ko = translator("ko");

// Herdr's panes(): a terminal pane, or a mod pane (terminal null).
const pane = (id, tab, more = {}) => ({
  pane: id, tab, terminal: null, cwd: null, status: null, program: { key: "shell", agent: false, shell: true }, ...more,
});
const agentPane = (id, tab, terminal, cwd) =>
  pane(id, tab, { terminal, cwd, status: "idle", program: { key: "claude", agent: true, shell: false } });
const shellPane = (id, tab, terminal, cwd) => pane(id, tab, { terminal, cwd });
const viewerPane = (id, tab) => pane(id, tab, { mod: "workbench", program: { key: "mod", agent: false, shell: false } });
const HOME = "/Users/me";

// `hc get <t> --json` of a live terminal whose foreground process is `name`.
const terminal = (name, argv = [`/bin/${name}`]) =>
  ({ address: "t7", state: "live", argv: ["/bin/zsh", "-l"], status: null, foreground: { name, argv, pid: 2 } });

const APP = "/Users/me/.config/herdr-app";
const FILE = `${APP}/data/workbench/shell/t7.txt`;
const KEYMAP = `${APP}/data/workbench/shell/t7.keymap`;
// Two presses' marks.
const MARK = "m1a2b3-x9";
const OLD_MARK = "m0a0b0-y8";

test("each shell has its own handoff file, named after its address with a remote one's \"/\" made \"_\"", () => {
  assert.equal(handoffOf({ terminal: "t7", app: APP, home: HOME }).file, FILE);
  assert.equal(handoffOf({ terminal: "t12", app: APP, home: HOME }).file, `${APP}/data/workbench/shell/t12.txt`);
  assert.equal(handoffOf({ terminal: "mini/t12", app: APP, home: "/home/me" }).file, "/home/me/.cache/workbench/shell/mini_t12.txt");
});

test("a shell here uses the data folder's handoff and keymap files; a shell on another machine ones in that machine's ~/.cache", () => {
  assert.deepEqual(handoffOf({ terminal: "t7", app: APP, home: HOME }), { folder: `${APP}/data/workbench/shell`, file: FILE, keymapFile: KEYMAP });
  assert.deepEqual(handoffOf({ terminal: "mini/t7", app: APP, home: "/home/me" }), {
    folder: "/home/me/.cache/workbench/shell",
    file: "/home/me/.cache/workbench/shell/mini_t7.txt",
    keymapFile: "/home/me/.cache/workbench/shell/mini_t7.keymap",
  });
});

// HANDOFF_THERE as the other machine's sh runs it, here in a scratch folder.
function handOff(folder, file, text) {
  return execFileSync("sh", ["-c", HANDOFF_THERE, "sh", folder, file, text], { encoding: "utf8" });
}

test("the command that writes the handoff file there makes the folder the owner's only and writes the text as it is", () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "handoff-"));
  try {
    const folder = path.join(scratch, ".cache/workbench/shell");
    const file = path.join(folder, "mini_t7.txt");
    const text = "echo 'q' \"a b\" | wc -c; printf '%s\\n' 한글 $HOME `pwd` a\\nb\n  -n second line";
    handOff(folder, file, text);
    assert.equal(fs.readFileSync(file, "utf8"), text);
    assert.equal(fs.statSync(folder).mode & 0o777, 0o700);
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    // An earlier press's file, and a folder someone opened up, are written over.
    fs.chmodSync(folder, 0o755);
    handOff(folder, file, "-n");
    assert.equal(fs.readFileSync(file, "utf8"), "-n");
    assert.equal(fs.statSync(folder).mode & 0o777, 0o700);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test("a handoff file already there that others could read is the owner's only once written over", () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "handoff-"));
  try {
    const folder = path.join(scratch, ".cache/workbench/shell");
    const file = path.join(folder, "mini_t7.txt");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(file, "old");
    fs.chmodSync(file, 0o644);
    handOff(folder, file, "echo new");
    assert.equal(fs.readFileSync(file, "utf8"), "echo new");
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

// The prepare line for the handoff file `file` and the keymap file `keymap` as zsh quotes
// them, and the press's mark: the widget, its key in every keymap, the mark and then the main
// keymap written over the keymap file, the handoff file's text put on the buffer stack for the
// next prompt, then clear.
const widget = (file, keymap, mark = MARK) =>
  ` _side_viewer_insert() { local f=${file}; [[ -r "$f" ]] || return 0; [[ -n $BUFFER ]] && zle push-line;` +
  ' BUFFER="$(<"$f")"; command rm -f -- "$f"; CURSOR=$#BUFFER };' +
  " zle -N _side_viewer_insert;" +
  " bindkey -M emacs '\\e[24;7~' _side_viewer_insert; bindkey -M viins '\\e[24;7~' _side_viewer_insert;" +
  " bindkey -M vicmd '\\e[24;7~' _side_viewer_insert;" +
  ` command rm -f -- ${keymap}; { print -r -- '${mark}'; bindkey -lL main } >| ${keymap} 2>/dev/null;` +
  ` [[ -r ${file} ]] && print -rz -- "$(<${file})"; command rm -f -- ${file}; clear`;

test("the prepare line binds ctrl+alt+F12 in every keymap, leaves this press's mark and the main keymap in the keymap file, puts the handoff file's text in itself, then clears", () => {
  assert.equal(prepareLine(FILE, KEYMAP, MARK), widget(`'${FILE}'`, `'${KEYMAP}'`));
});

test("each press's prepare line writes its own mark first in the keymap file", () => {
  assert.equal(prepareLine(FILE, KEYMAP, OLD_MARK), widget(`'${FILE}'`, `'${KEYMAP}'`, OLD_MARK));
  assert.notEqual(prepareLine(FILE, KEYMAP, OLD_MARK), prepareLine(FILE, KEYMAP, MARK));
});

test("the prepare line writes the keymap file over one already there, before it removes the handoff file", () => {
  const line = prepareLine(FILE, KEYMAP, MARK);
  const written = line.indexOf(`>| '${KEYMAP}'`);
  assert.ok(written > line.indexOf("bindkey -M vicmd"));
  assert.ok(written < line.indexOf(`command rm -f -- '${FILE}'`));
});

test("the prepare line removes the keymap file before it writes it, so an old one it can't write over is never read as this zsh's", () => {
  const line = prepareLine(FILE, KEYMAP, MARK);
  const removed = line.indexOf(`command rm -f -- '${KEYMAP}'`);
  assert.ok(removed > line.indexOf("bindkey -M vicmd"));
  assert.ok(removed < line.indexOf(`>| '${KEYMAP}'`));
});

test("handoff and keymap file paths with a quote stay one word for zsh", () => {
  assert.equal(prepareLine("/Users/it's me/t7.txt", "/Users/it's me/t7.keymap", MARK),
    widget("'/Users/it'\\''s me/t7.txt'", "'/Users/it'\\''s me/t7.keymap'"));
});

test("a shell still starting is neither ready nor busy", () => {
  const live = terminal("zsh");
  assert.deepEqual(shellState({ ...live, foreground: undefined }), { state: "starting" });
  assert.deepEqual(shellState({ ...live, foreground: null }), { state: "starting" });
});

test("only the short zsh that opens the shell pane is starting, in whatever folder", () => {
  // A Linux zsh lives at /usr/bin/zsh, and the folder is any machine's.
  const linux = ["/usr/bin/zsh", "-c", "cd -- \"$1\" 2>/dev/null; exec \"$2\" -l", "zsh", "/tmp/side-viewer-remote", "/usr/bin/zsh"];
  assert.deepEqual(shellState(running({ argv: linux, name: "zsh" })), { state: "starting" });
  assert.deepEqual(shellState(running({ argv: splitOf("p2", "/work/it's here").argv, name: "zsh" })), { state: "starting" });
  const elsewhere = [...linux];
  elsewhere[4] = "/home/me/other folder";
  assert.deepEqual(shellState(running({ argv: elsewhere, name: "zsh" })), { state: "starting" });
});

test("a -c run shaped almost like the shell pane's short zsh is busy", () => {
  const split = ["/bin/zsh", "-c", "cd -- \"$1\" 2>/dev/null; exec \"$2\" -l", "zsh", "/w", "/bin/zsh"];
  const differing = (at, value) => split.map((word, i) => (i === at ? value : word));
  const busy = { state: "busy", program: "zsh" };
  assert.deepEqual(shellState(running({ argv: differing(3, "sh"), name: "zsh" })), busy);
  assert.deepEqual(shellState(running({ argv: differing(5, "/usr/bin/zsh"), name: "zsh" })), busy);
  assert.deepEqual(shellState(running({ argv: differing(2, "cd -- \"$1\"; exec \"$2\" -l"), name: "zsh" })), busy);
  assert.deepEqual(shellState(running({ argv: [...split, "more"], name: "zsh" })), busy);
  assert.deepEqual(shellState(running({ argv: split.slice(0, 5), name: "zsh" })), busy);
});

// `hc get --json` of a live terminal whose foreground is `foreground` ({ name, argv }), in the
// shape macOS reports it, with a fixed pid.
const running = (foreground) => ({ address: "t7", state: "live", argv: ["/bin/zsh", "-l"], status: null, foreground: { ...foreground, pid: 2 } });

test("a program started with -c in the shell pane is busy and named, even when it is zsh", () => {
  const python = running({
    argv: ["/Library/Developer/CommandLineTools/Library/Frameworks/Python3.framework/Versions/3.9/Resources/Python.app/Contents/MacOS/Python", "-c", "import time; time.sleep(3)"],
    name: "Python",
  });
  assert.deepEqual(shellState(python), { state: "busy", program: "Python" });
  assert.deepEqual(shellState(running({ argv: ["sh", "-c", "sleep 3; true"], name: "bash" })), { state: "busy", program: "bash" });
  assert.deepEqual(shellState(running({ argv: ["zsh", "-c", "sleep 3; true"], name: "zsh" })), { state: "busy", program: "zsh" });
});

test("single quotes, Korean, symbols and backslashes go into the handoff file as they are", () => {
  const command = "echo 'q' \"a b\" | wc -c > /dev/null; ls $HOME ~ 한글 & `pwd` a\\nb";
  assert.equal(insertText(command), command);
});

// A zsh waiting at its prompt, as splitOf starts it.
const ready = (pid) => ({ state: "ready", pid, argv: ["/bin/zsh", "-l"] });
// A keymap file as a prepare line leaves it: this press's mark on its first
// line, then `bindkey -lL main` as zsh prints it (`zsh -f` and a login zsh, then after
// `bindkey -v`).
const left = (text, mark = MARK) => `${mark}\n${text}`;

test("the keymap file of an emacs zsh, marked by this press, says emacs", () => {
  assert.equal(keymapOf(left("bindkey -A emacs main\n"), MARK), "emacs");
});

test("the keymap file of a vi zsh, marked by this press, says vi, in insert or command mode", () => {
  assert.equal(keymapOf(left("bindkey -A viins main\n"), MARK), "vi");
  assert.equal(keymapOf(left("bindkey -A vicmd main\n"), MARK), "vi");
});

test("an empty keymap file, none, or another keymap is not known", () => {
  assert.equal(keymapOf("", MARK), null);
  assert.equal(keymapOf(null, MARK), null);
  assert.equal(keymapOf(left(""), MARK), null);
  assert.equal(keymapOf(left("bindkey -A mykeys main\n"), MARK), null);
  assert.equal(keymapOf(left("emacs"), MARK), null);
});

test("a keymap file with more than one line after the mark, even two keymaps, is not known", () => {
  assert.equal(keymapOf(left("bindkey -A emacs main\nbindkey -A viins main\n"), MARK), null);
  assert.equal(keymapOf(left("zsh: something\nbindkey -A emacs main\n"), MARK), null);
  assert.equal(keymapOf(left("bindkey -A viins main\nmore\n"), MARK), null);
  assert.equal(keymapOf(left("bindkey -A emacs main"), MARK), "emacs");
});

test("a keymap file an earlier press left, which this one could neither remove nor write over, is not known", () => {
  assert.equal(keymapOf(left("bindkey -A emacs main\n", OLD_MARK), MARK), null);
  assert.equal(keymapOf(left("bindkey -A viins main\n", OLD_MARK), MARK), null);
});

test("a keymap file without a mark, as an older prepare line wrote it, is not known", () => {
  assert.equal(keymapOf("bindkey -A emacs main\n", MARK), null);
  assert.equal(keymapOf("bindkey -A vicmd main\n", MARK), null);
});

test("without this press's mark nothing is known, even from a file that carries one", () => {
  assert.equal(keymapOf(left("bindkey -A emacs main\n"), undefined), null);
  assert.equal(keymapOf(left("bindkey -A emacs main\n", ""), ""), null);
});

test("a vi zsh whose keymap file an earlier emacs press left is prepared again with ctrl+c, not alt+q", () => {
  const keymap = keymapOf(left("bindkey -A emacs main\n", OLD_MARK), MARK);
  assert.deepEqual(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: ready(41), prepared: shellOf(ready(40)), keymap, fresh: false, stale: false, tr: ko }).commands,
    [["keys", "t7", "ctrl+c"], ["send", "t7", prepareLine(FILE, KEYMAP, MARK)]]);
});

const KEY = ["keys", "t7", "ctrl+alt+f12"];

test("a shell just opened is prepared, and the prepare line itself puts the command in; no key, no Enter", () => {
  assert.deepEqual(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: ready(40), prepared: null, fresh: true, stale: false, tr: ko }), {
    commands: [["send", "t7", prepareLine(FILE, KEYMAP, MARK)]],
    notice: null,
    wait: PREPARE_WAIT_MS,
    kind: "prepare",
  });
});

test("a shell already prepared only gets the key", () => {
  assert.deepEqual(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: ready(40), prepared: shellOf(ready(40)), fresh: false, stale: false, tr: ko }), {
    commands: [KEY],
    notice: null,
    wait: KEY_WAIT_MS,
    kind: "key",
  });
});

test("a shell that is now another emacs zsh is prepared again, its draft pushed aside first", () => {
  assert.deepEqual(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: ready(41), prepared: shellOf(ready(40)), keymap: "emacs", fresh: false, stale: false, tr: ko }), {
    commands: [["keys", "t7", "alt+q"], ["send", "t7", prepareLine(FILE, KEYMAP, MARK)]],
    notice: null,
    wait: PREPARE_WAIT_MS,
    kind: "prepare",
  });
});

test("after exec zsh, which keeps the pid, a zsh started with other arguments is prepared again", () => {
  const exec = { state: "ready", pid: 40, argv: ["zsh"] };
  assert.deepEqual(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: exec, prepared: shellOf(ready(40)), keymap: "emacs", fresh: false, stale: false, tr: ko }).commands,
    [["keys", "t7", "alt+q"], ["send", "t7", prepareLine(FILE, KEYMAP, MARK)]]);
});

test("a handoff file the last press left behind means the zsh lacks the widget, so it is prepared again", () => {
  assert.deepEqual(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: ready(40), prepared: shellOf(ready(40)), keymap: "emacs", fresh: false, stale: true, tr: ko }).commands,
    [["keys", "t7", "alt+q"], ["send", "t7", prepareLine(FILE, KEYMAP, MARK)]]);
});

test("a shell prepared again whose zsh was vi gets ctrl+c, not alt+q, right before the prepare line", () => {
  assert.deepEqual(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: ready(41), prepared: shellOf(ready(40)), keymap: "vi", fresh: false, stale: false, tr: ko }), {
    commands: [["keys", "t7", "ctrl+c"], ["send", "t7", prepareLine(FILE, KEYMAP, MARK)]],
    notice: null,
    wait: PREPARE_WAIT_MS,
    kind: "prepare",
  });
});

test("a shell prepared again whose keymap is not known gets ctrl+c too", () => {
  assert.deepEqual(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: ready(40), prepared: shellOf(ready(40)), keymap: null, fresh: false, stale: true, tr: ko }).commands,
    [["keys", "t7", "ctrl+c"], ["send", "t7", prepareLine(FILE, KEYMAP, MARK)]]);
});

test("a shell just opened gets only the prepare line, whatever the keymap", () => {
  for (const keymap of ["emacs", "vi", null]) {
    assert.deepEqual(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: ready(40), prepared: null, keymap, fresh: true, stale: false, tr: ko }).commands,
      [["send", "t7", prepareLine(FILE, KEYMAP, MARK)]]);
  }
});

test("a prepared vi zsh only gets the key; its widget pushes the draft aside", () => {
  assert.deepEqual(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: ready(40), prepared: shellOf(ready(40)), keymap: "vi", fresh: false, stale: false, tr: ko }), {
    commands: [KEY],
    notice: null,
    wait: KEY_WAIT_MS,
    kind: "key",
  });
});

test("a plan names what it does, the key or the prepare line, apart from how long it waits", () => {
  const plan = (more) => insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: ready(40), prepared: shellOf(ready(40)), keymap: "emacs", fresh: false, stale: false, tr: ko, ...more }).kind;
  assert.equal(plan({}), "key");
  assert.equal(plan({ stale: true }), "prepare");
  assert.equal(plan({ prepared: null, fresh: true }), "prepare");
  assert.equal(plan({ state: { state: "busy", program: "sleep" } }), null);
});

// A Linux zsh at its prompt, as `hc get` shows one (`/usr/bin/zsh -l`).
const readyThere = (pid) => ({ state: "ready", pid, argv: ["/usr/bin/zsh", "-l"] });
const THERE = "mini/t7";
const FILE_THERE = "/home/me/.cache/workbench/shell/mini_t7.txt";
const KEYMAP_THERE = "/home/me/.cache/workbench/shell/mini_t7.keymap";

test("a shell on another machine is prepared like one here, and gets more time to take the handoff file", () => {
  assert.deepEqual(insertPlan({ terminal: THERE, file: FILE_THERE, keymapFile: KEYMAP_THERE, mark: MARK, state: readyThere(40), prepared: null, fresh: true, stale: false, tr: ko }), {
    commands: [["send", THERE, prepareLine(FILE_THERE, KEYMAP_THERE, MARK)]],
    notice: null,
    wait: 5000,
    kind: "prepare",
  });
  assert.deepEqual(insertPlan({ terminal: THERE, file: FILE_THERE, keymapFile: KEYMAP_THERE, mark: MARK, state: readyThere(40), prepared: shellOf(readyThere(40)), fresh: false, stale: false, tr: ko }), {
    commands: [["keys", THERE, "ctrl+alt+f12"]],
    notice: null,
    wait: 1500,
    kind: "key",
  });
  assert.deepEqual(insertPlan({ terminal: THERE, file: FILE_THERE, keymapFile: KEYMAP_THERE, mark: MARK, state: readyThere(41), prepared: shellOf(readyThere(40)), keymap: "emacs", fresh: false, stale: false, tr: ko }), {
    commands: [["keys", THERE, "alt+q"], ["send", THERE, prepareLine(FILE_THERE, KEYMAP_THERE, MARK)]],
    notice: null,
    wait: 5000,
    kind: "prepare",
  });
});

test("a shell on another machine prepared again whose keymap is not known gets ctrl+c, with that machine's wait", () => {
  assert.deepEqual(insertPlan({ terminal: THERE, file: FILE_THERE, keymapFile: KEYMAP_THERE, mark: MARK, state: readyThere(41), prepared: shellOf(readyThere(40)), keymap: null, fresh: false, stale: false, tr: ko }), {
    commands: [["keys", THERE, "ctrl+c"], ["send", THERE, prepareLine(FILE_THERE, KEYMAP_THERE, MARK)]],
    notice: null,
    wait: 5000,
    kind: "prepare",
  });
});

test("a busy shell on another machine gets nothing, only the same notice as here", () => {
  const busy = { state: "busy", program: "sleep" };
  assert.deepEqual(insertPlan({ terminal: THERE, file: FILE_THERE, keymapFile: KEYMAP_THERE, mark: MARK, state: busy, prepared: null, fresh: false, stale: false, tr: ko }), {
    commands: [],
    notice: { title: "터미널에 넣지 않았습니다", body: "셸에서 다른 프로그램(sleep)이 실행 중입니다. 끝난 뒤 다시 누르세요.", level: "warning" },
    wait: 0,
    kind: null,
  });
});

test("the waits: 0.5 s after the key and 3 s after the prepare line here, looking every 50 ms; 1.5 s, 5 s and 100 ms on another machine", () => {
  assert.deepEqual(waitsOf(null), { key: 500, prepare: 3000, step: 50 });
  assert.deepEqual(waitsOf("mini"), { key: 1500, prepare: 5000, step: 100 });
  assert.equal(KEY_WAIT_MS, 500);
  assert.equal(PREPARE_WAIT_MS, 3000);
});

test("the machine of an hc address is its prefix; a bare address is this Mac", () => {
  assert.equal(machineOfAddress("mini/t7"), "mini");
  assert.equal(machineOfAddress("mini/p3"), "mini");
  assert.equal(machineOfAddress("t7"), null);
  assert.equal(isRemote("mini/t7"), true);
  assert.equal(isRemote("t7"), false);
});

test("a press whose handoff file was taken keeps the zsh as prepared", () => {
  assert.deepEqual(pressOutcome({ left: false, state: ready(40), keyed: true, tr: ko }), { prepared: shellOf(ready(40)), notice: null });
});

test("a key press whose handoff file is still there forgets the zsh and says the command did not go in", () => {
  assert.deepEqual(pressOutcome({ left: true, state: ready(40), keyed: true, tr: ko }), { prepared: null, notice: noticeOf({ state: "unprepared" }, ko) });
});

test("a prepare line that has not taken the handoff file in time sends no key, so its notice says only that the shell was not ready", () => {
  assert.deepEqual(pressOutcome({ left: true, state: ready(40), keyed: false, tr: ko }), { prepared: null, notice: noticeOf({ state: "unready" }, ko) });
  assert.deepEqual(noticeOf({ state: "unready" }, ko), {
    title: "터미널에 넣지 못했습니다",
    body: "셸이 아직 명령을 받을 준비가 안 됐습니다. 잠시 뒤 다시 누르세요.",
    level: "error",
  });
});

test("the notice for a shell that did not take the command", () => {
  assert.deepEqual(noticeOf({ state: "unprepared" }, ko), {
    title: "터미널에 넣지 못했습니다",
    body: "셸이 다시 시작돼서(exec zsh 등) 명령을 받지 않았습니다. 입력 칸에 ;7~가 남았다면 지우고 다시 누르세요.",
    level: "error",
  });
});

test("there is no notice refusing another machine's shell any more", () => {
  assert.ok(!Object.keys(alertsEn).includes("alerts.remote"));
  assert.ok(!Object.keys(alertsKo).includes("alerts.remote"));
});

test("no zsh on that machine: the notice says so and points to the copy button", () => {
  assert.deepEqual(noticeOf({ state: "noZsh" }, ko), {
    title: "터미널에 넣지 못했습니다",
    body: "그 기계에 zsh가 없어서 넣을 수 없습니다. 복사 버튼으로 복사해서 붙여 넣으세요.",
    level: "error",
  });
  assert.deepEqual(noticeOf({ state: "noZsh" }, translator("en")), {
    title: "Couldn't insert into the terminal",
    body: "There's no zsh on that machine, so it can't be inserted. Use the copy button and paste it.",
    level: "error",
  });
});

test("a machine that can't be reached: the notice names it, in the viewer's words", () => {
  assert.deepEqual(noticeOf({ state: "unreachable", machine: "mini" }, ko), {
    title: "터미널에 넣지 못했습니다",
    body: "mini 기계에 연결할 수 없습니다.",
    level: "error",
  });
  assert.deepEqual(noticeOf({ state: "unreachable", machine: "mini" }, translator("en")), {
    title: "Couldn't insert into the terminal",
    body: "Can't reach the machine mini",
    level: "error",
  });
});

// Herdr's machines(), with mini cut off.
const OFFLINE = [{ name: null, layout: "ready" }, { name: "studio", layout: "ready" }, { name: "mini", layout: "unavailable" }];

test("a machine Herdr lists as unavailable is cut off before anything is sent", () => {
  assert.equal(cutOff({ machine: "mini", machines: OFFLINE }), true);
  assert.equal(cutOff({ machine: "studio", machines: OFFLINE }), false);
  assert.equal(cutOff({ machine: null, machines: OFFLINE }), false);
});

test("a remote command refused for the connection means the machine is cut off; any other refusal does not", () => {
  // Herdr's words for exec (herdr.d.ts), and hc machine ls's `why` for a machine it lost.
  assert.equal(cutOff({ machine: "mini", failure: new Error("`herdr.exec`: the machine is unreachable") }), true);
  assert.equal(cutOff({ machine: "mini", failure: new Error("cannot reach studio: ssh: connect to host 192.0.2.10 port 22: Operation timed out") }), true);
  // A nonzero hc answer, its JSON error on stderr.
  const answer = (message) => ({ code: 1, stdout: "", stderr: JSON.stringify({ error: { kind: "x", message } }) });
  assert.equal(cutOff({ machine: "mini", failure: answer("request timed out after 10000 ms") }), true);
  assert.equal(cutOff({ machine: "mini", failure: answer("unknown machine \"no-such-machine\"") }), false);
  assert.equal(cutOff({ machine: "mini", failure: { code: 1, stdout: "", stderr: "sh: 1: cannot create /x: Permission denied" } }), false);
  // This Mac's own failures are never a lost connection.
  assert.equal(cutOff({ machine: null, failure: new Error("the machine is unreachable") }), false);
});

// `hc get <t> --json` answers: a live zsh at its prompt, and failures with hc's JSON error.
const got = (info) => ({ code: 0, stdout: JSON.stringify(info), stderr: "" });
const gotError = (kind, message) => ({ code: 1, stdout: "", stderr: JSON.stringify({ error: { kind, message } }) });
const LOST = gotError("timeout", "request timed out after 10000 ms");

test("a terminal on another machine whose `hc get` failed for the connection is unreachable, not gone", () => {
  assert.deepEqual(stateOfGet({ machine: "mini", answer: LOST }), { state: "unreachable", machine: "mini" });
  assert.deepEqual(noticeOf(stateOfGet({ machine: "mini", answer: LOST }), ko).body, "mini 기계에 연결할 수 없습니다.");
});

test("any other `hc get` failure, or one here, is a terminal that is gone; an answer is read as the shell's state", () => {
  assert.deepEqual(stateOfGet({ machine: "mini", answer: gotError("not_found", "no terminal t7") }), { state: "gone" });
  assert.deepEqual(stateOfGet({ machine: null, answer: LOST }), { state: "gone" });
  assert.deepEqual(stateOfGet({ machine: null, answer: { code: 0, stdout: "not json", stderr: "" } }), { state: "gone" });
  assert.deepEqual(stateOfGet({ machine: "mini", answer: got(terminal("zsh", ["/bin/zsh", "-l"])) }), { state: "ready", pid: 2, argv: ["/bin/zsh", "-l"] });
  assert.deepEqual(stateOfGet({ machine: null, answer: got(terminal("sleep", ["sleep", "9"])) }), { state: "busy", program: "sleep" });
});

test("a look at the handoff file: gone is taken, still there is left, a read refused for the connection is unreachable", () => {
  assert.equal(handoffLook({ machine: "mini", text: null }), "taken");
  assert.equal(handoffLook({ machine: "mini", text: "echo hi" }), "left");
  assert.equal(handoffLook({ machine: "mini", failure: new Error("`herdr.readTextFile`: the machine is unreachable") }), "unreachable");
  // Any other refusal, and every refusal here, counts as taken.
  assert.equal(handoffLook({ machine: "mini", failure: new Error("file too large") }), "taken");
  assert.equal(handoffLook({ machine: null, failure: new Error("the machine is unreachable") }), "taken");
});

// handoffTaken on a clock that moves only when a look takes `readMs` or a sleep runs. `looks`
// gives each look's answer in turn, the last one repeated. Returns what it said and when.
async function timed({ wait, step, readMs, looks = ["left"] }) {
  let clock = 0;
  let n = 0;
  const said = await handoffTaken({
    look: async () => {
      clock += readMs;
      return looks[Math.min(n++, looks.length - 1)];
    },
    sleep: async (ms) => {
      clock += ms;
    },
    now: () => clock,
    wait,
    step,
  });
  return { said, at: clock };
}

test("a file left on another machine is given up once the wait is over by the clock, however long each read takes", async () => {
  const { key, prepare, step } = waitsOf("mini");
  // 100 ms a read there, as a slow link gives.
  const keyed = await timed({ wait: key, step, readMs: 100 });
  assert.equal(keyed.said, "left");
  assert.ok(keyed.at >= 1500 && keyed.at <= 1600, `gave up at ${keyed.at} ms`);
  const prepared = await timed({ wait: prepare, step, readMs: 100 });
  assert.equal(prepared.said, "left");
  assert.ok(prepared.at >= 5000 && prepared.at <= 5100, `gave up at ${prepared.at} ms`);
});

test("a file left here is given up after 0.5 s after the key and 3 s after the prepare line", async () => {
  const { key, prepare, step } = waitsOf(null);
  assert.deepEqual(await timed({ wait: key, step, readMs: 0 }), { said: "left", at: 500 });
  assert.deepEqual(await timed({ wait: prepare, step, readMs: 0 }), { said: "left", at: 3000 });
});

test("the wait ends at the first look that finds the file taken, or a look refused for the connection", async () => {
  const { key, step } = waitsOf("mini");
  assert.deepEqual(await timed({ wait: key, step, readMs: 100, looks: ["left", "left", "taken"] }), { said: "taken", at: 500 });
  assert.deepEqual(await timed({ wait: key, step, readMs: 100, looks: ["left", "unreachable"] }), { said: "unreachable", at: 300 });
});

test("a busy shell gets nothing, only a notice", () => {
  const busy = { state: "busy", program: "sleep" };
  assert.deepEqual(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: busy, prepared: shellOf(ready(40)), fresh: false, stale: false, tr: ko }), {
    commands: [],
    notice: noticeOf(busy, ko),
    wait: 0,
    kind: null,
  });
});

test("a shell waiting at its prompt is ready; zsh is told by its foreground process, whose pid names it", () => {
  assert.deepEqual(shellState(terminal("zsh", ["/bin/zsh", "-l"])), { state: "ready", pid: 2, argv: ["/bin/zsh", "-l"] });
  assert.deepEqual(shellState(terminal("-zsh", ["-zsh"])), { state: "ready", pid: 2, argv: ["-zsh"] });
  assert.deepEqual(shellState(running({ argv: ["/bin/zsh", "-f"], name: "zsh" })), { state: "ready", pid: 2, argv: ["/bin/zsh", "-f"] });
});

test("a zsh with -c anywhere among its arguments runs a line, not a prompt, so it is busy", () => {
  assert.deepEqual(shellState(running({ argv: ["zsh", "-l", "-c", "sleep 3; true"], name: "zsh" })), { state: "busy", program: "zsh" });
});

test("a zsh whose short options bundle c, as -fc or -ic, runs a line too, so it is busy", () => {
  const busy = { state: "busy", program: "zsh" };
  assert.deepEqual(shellState(running({ argv: ["zsh", "-fc", "sleep 3; true"], name: "zsh" })), busy);
  assert.deepEqual(shellState(running({ argv: ["/bin/zsh", "-ic", "sleep 3"], name: "zsh" })), busy);
  assert.deepEqual(shellState(running({ argv: ["zsh", "-l", "-cf", "sleep 3"], name: "zsh" })), busy);
});

test("a digit is a short option too, so -4c bundles c and is busy", () => {
  assert.deepEqual(shellState(running({ argv: ["zsh", "-4c", "sleep 3; true"], name: "zsh" })), { state: "busy", program: "zsh" });
});

test("the rest of a bundle after o is an option's name, so the c in -oemacs runs nothing", () => {
  for (const argv of [["zsh", "-oemacs"], ["zsh", "-foemacs"], ["/bin/zsh", "-l", "-ocorrect"]]) {
    assert.deepEqual(shellState(running({ argv, name: "zsh" })), { state: "ready", pid: 2, argv }, argv.join(" "));
  }
});

test("long options and short ones without c leave a zsh at its prompt ready", () => {
  for (const argv of [["zsh", "--c"], ["zsh", "--cd"], ["zsh", "--norcs"], ["/bin/zsh", "-f"], ["/bin/zsh", "-l"], ["zsh", "-i"], ["zsh", "-f", "-o", "emacs"]]) {
    assert.deepEqual(shellState(running({ argv, name: "zsh" })), { state: "ready", pid: 2, argv }, argv.join(" "));
  }
});

test("a zsh running a script file, its first word after the options, is busy", () => {
  for (const argv of [["zsh", "task.zsh"], ["zsh", "-f", "task.zsh"], ["zsh", "-o", "emacs", "task.zsh"], ["/bin/zsh", "--emacs", "./run me.zsh", "a"]]) {
    assert.deepEqual(shellState(running({ argv, name: "zsh" })), { state: "busy", program: "zsh" }, argv.join(" "));
  }
});

test("words after -- or - are arguments, so a -c there runs nothing, and -s reads commands from the terminal", () => {
  for (const argv of [["zsh", "-fis", "--", "-c"], ["zsh", "-s", "--", "a", "b"], ["zsh", "-s", "foo"], ["zsh", "-i", "-"], ["zsh", "--emacs"], ["zsh", "-o", "emacs"]]) {
    assert.deepEqual(shellState(running({ argv, name: "zsh" })), { state: "ready", pid: 2, argv }, argv.join(" "));
  }
});

test("a zsh running a line or a script gets neither a key nor a prepare line", () => {
  for (const argv of [["zsh", "task.zsh"], ["zsh", "-c", "read x"], ["zsh", "-cf", "read x"]]) {
    const state = shellState(running({ argv, name: "zsh" }));
    for (const prepared of [null, { pid: 2, argv }]) {
      for (const keymap of ["vi", "emacs", null]) {
        const plan = insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state, prepared, keymap, fresh: false, stale: false, tr: ko });
        assert.deepEqual(plan.commands, [], argv.join(" "));
        assert.equal(plan.kind, null);
      }
    }
  }
});

test("a shell running another program is busy, and the program is named", () => {
  assert.deepEqual(shellState(terminal("sleep", ["sleep", "20"])), { state: "busy", program: "sleep" });
  assert.deepEqual(shellState(terminal("vim")), { state: "busy", program: "vim" });
});

test("a shell that is not zsh is not used: the insert widget is zsh's", () => {
  assert.deepEqual(shellState(terminal("bash")), { state: "busy", program: "bash" });
  assert.deepEqual(shellState(terminal("fish")), { state: "busy", program: "fish" });
});

test("a terminal that has ended, or could not be asked about, is gone", () => {
  assert.deepEqual(shellState(null), { state: "gone" });
  assert.deepEqual(shellState({ ...terminal("zsh"), state: "exited", foreground: null }), { state: "gone" });
});

test("a busy shell's notice says what runs there and what to do", () => {
  assert.deepEqual(noticeOf({ state: "busy", program: "sleep" }, ko), {
    title: "터미널에 넣지 않았습니다",
    body: "셸에서 다른 프로그램(sleep)이 실행 중입니다. 끝난 뒤 다시 누르세요.",
    level: "warning",
  });
});

test("a shell pane that could not be opened or found says so", () => {
  assert.deepEqual(noticeOf({ state: "failed" }, ko), { title: "터미널에 넣지 못했습니다", body: "셸 pane을 열거나 찾지 못했습니다.", level: "error" });
});

test("the notices in English, the program's name kept as it is", () => {
  const en = translator("en");
  assert.deepEqual(noticeOf({ state: "busy", program: "sleep" }, en), {
    title: "Not inserted into the terminal",
    body: "Another program (sleep) is running in the shell. Press again when it ends.",
    level: "warning",
  });
  const failed = "Couldn't insert into the terminal";
  assert.deepEqual(noticeOf({ state: "unprepared" }, en), {
    title: failed,
    body: "The shell didn't take the command (it was restarted, e.g. by exec zsh). If ;7~ is left in the input line, delete it and press again.",
    level: "error",
  });
  assert.deepEqual(noticeOf({ state: "unready" }, en), { title: failed, body: "The shell isn't ready for commands yet. Press again in a moment.", level: "error" });
  assert.deepEqual(noticeOf({ state: "failed" }, en), { title: failed, body: "Couldn't open or find the shell pane.", level: "error" });
  // The plan and the press word their notices in the language they are given, and throw without one.
  const busy = { state: "busy", program: "sleep" };
  assert.equal(insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: busy, prepared: null, fresh: false, stale: false, tr: en }).notice.title,
    "Not inserted into the terminal");
  assert.equal(pressOutcome({ left: true, state: ready(40), keyed: false, tr: en }).notice.title, failed);
  assert.throws(() => insertPlan({ terminal: "t7", file: FILE, keymapFile: KEYMAP, mark: MARK, state: busy, prepared: null, fresh: false, stale: false }), /translator/);
  assert.throws(() => pressOutcome({ left: true, state: ready(40), keyed: false }), /translator/);
});

test("beside a conversation the shell starts in the conversation terminal's folder", () => {
  const panes = [
    agentPane("p1", "tab1", "t1", "/work/elsewhere"),
    agentPane("p2", "tab2", "t2", "/work/api"),
    viewerPane("p3", "tab2"),
  ];
  assert.equal(shellFolder({ viewerTab: false, file: "/notes/a.md", viewer: "p3", panes, shell: null, home: HOME }), "/work/api");
});

test("the conversation is the agent's terminal, not a plain shell or the viewer's own shell", () => {
  const panes = [
    shellPane("p1", "tab1", "t1", "/work/logs"),
    agentPane("p2", "tab1", "t2", "/work/api"),
    viewerPane("p3", "tab1"),
    shellPane("p4", "tab1", "t4", "/work/api/sub"),
  ];
  const shell = { pane: "p4", terminal: "t4" };
  assert.equal(shellFolder({ viewerTab: false, file: "/notes/a.md", viewer: "p3", panes, shell, home: HOME }), "/work/api");
  // Without an agent, the first terminal that is not the viewer's shell.
  const plain = [panes[0], panes[2], panes[3]];
  assert.equal(shellFolder({ viewerTab: false, file: "/notes/a.md", viewer: "p3", panes: plain, shell, home: HOME }), "/work/logs");
});

test("beside two conversations the shell starts in the folder of the one that sent the file", () => {
  const panes = [
    agentPane("p1", "tab1", "t1", "/work/a"),
    agentPane("p2", "tab1", "t2", "/work/b"),
    viewerPane("p3", "tab1"),
  ];
  assert.equal(shellFolder({ viewerTab: false, file: "/notes/a.md", viewer: "p3", panes, shell: null, conversation: "p2", home: HOME }), "/work/b");
  assert.equal(shellFolder({ viewerTab: false, file: "/notes/a.md", viewer: "p3", panes, shell: null, conversation: null, home: HOME }), "/work/a");
});

test("a sent conversation that cannot start the shell gives way to the tab's agent", () => {
  const panes = [
    agentPane("p1", "tab1", "t1", "/work/a"),
    pane("p2", "tab1", { terminal: "t2", cwd: null }),
    viewerPane("p3", "tab1"),
    shellPane("p4", "tab1", "t4", "/work/a/sub"),
    agentPane("p5", "tab2", "t5", "/work/c"),
  ];
  const shell = { pane: "p4", terminal: "t4" };
  const folder = (conversation) => shellFolder({ viewerTab: false, file: "/notes/a.md", viewer: "p3", panes, shell, conversation, home: HOME });
  // Without a folder, the viewer's own shell pane, in another tab, closed, or a mod pane.
  for (const conversation of ["p2", "p4", "p5", "p8", "p3"]) assert.equal(folder(conversation), "/work/a", conversation);
});

test("in a viewer tab the shell starts in the document's folder even with a sent conversation", () => {
  const panes = [agentPane("p1", "tab1", "t1", "/work/api"), viewerPane("p2", "tab1")];
  assert.equal(shellFolder({ viewerTab: true, file: "/notes/plans/a.md", viewer: "p2", panes, shell: null, conversation: "p1", home: HOME }), "/notes/plans");
});

test("in a viewer tab the shell starts in the document's folder", () => {
  const panes = [agentPane("p1", "tab1", "t1", "/work/api"), viewerPane("p2", "tab2")];
  assert.equal(shellFolder({ viewerTab: true, file: "/notes/plans/a.md", viewer: "p2", panes, shell: null, home: HOME }), "/notes/plans");
  assert.equal(shellFolder({ viewerTab: true, file: "/a.md", viewer: "p2", panes, shell: null, home: HOME }), "/");
});

test("with no conversation terminal or no document the shell starts at home", () => {
  const panes = [agentPane("p1", "tab1", "t1", "/work/api"), viewerPane("p2", "tab2")];
  assert.equal(shellFolder({ viewerTab: false, file: "/notes/a.md", viewer: "p2", panes, shell: null, home: HOME }), HOME);
  assert.equal(shellFolder({ viewerTab: true, file: null, viewer: "p2", panes, shell: null, home: HOME }), HOME);
  assert.equal(shellFolder({ viewerTab: false, file: "/notes/a.md", viewer: null, panes, shell: null, home: HOME }), HOME);
});

test("the viewer's pane: its props first, then the focused viewer, then the tab's only viewer", () => {
  const panes = [agentPane("p1", "tab1", "t1", "/w"), viewerPane("p2", "tab1"), viewerPane("p3", "tab2"), viewerPane("p4", "tab2")];
  const focusOn = (pane, tab) => ({ space: "s1", tab, pane, terminal: null });
  const records = { git: {} };
  assert.equal(viewerPaneOf({ props: { pane: "p3" }, focused: focusOn("p2", "tab1"), panes, records }), "p3");
  assert.equal(viewerPaneOf({ props: { file: "/a.md" }, focused: focusOn("p4", "tab2"), panes, records }), "p4");
  assert.equal(viewerPaneOf({ props: {}, focused: focusOn("p1", "tab1"), panes, records }), "p2");
  // Two viewers in the focused tab and neither holds the keyboard: no way to tell.
  assert.equal(viewerPaneOf({ props: {}, focused: focusOn(null, "tab2"), panes, records }), null);
  assert.equal(viewerPaneOf({ props: null, focused: null, panes, records }), null);
});

// On this computer a Linux zsh may be anywhere on PATH, so it is looked up there as on another
// machine; macOS keeps its own /bin/zsh. No zsh found is told, and on this computer the notice
// says this computer, not "that machine".
test("the zsh is looked up on another machine and on this computer under Linux, never on macOS", () => {
  assert.equal(findsZsh({ remote: true, platform: "macos" }), true);
  assert.equal(findsZsh({ remote: false, platform: "linux" }), true);
  assert.equal(findsZsh({ remote: false, platform: "macos" }), false);
  assert.equal(findsZsh({ remote: false, platform: null }), false);
  assert.equal(splitOf("p1", "/home/me", zshOf("login /usr/local/bin/zsh\n")).argv[0], "/usr/local/bin/zsh");
  const words = (key) => key;
  assert.equal(noticeOf({ state: "noZsh", here: true }, words).body, "alerts.noZshHere");
  assert.equal(noticeOf({ state: "noZsh" }, words).body, "alerts.noZsh");
});

test("a git screen of this mod in the tab is never the viewer's pane", () => {
  const focusOn = (pane, tab) => ({ space: "s1", tab, pane, terminal: null });
  // A Git Diff kept beside the conversation, beside the tab's side viewer p2.
  const panes = [agentPane("p1", "tab1", "t1", "/w"), viewerPane("p2", "tab1"), viewerPane("p5", "tab1")];
  const records = { git: { p5: { root: "/w", on: null, mod: "workbench" } } };
  assert.equal(viewerPaneOf({ props: {}, focused: focusOn("p1", "tab1"), panes, records }), "p2");
  assert.equal(viewerPaneOf({ props: {}, focused: focusOn("p5", "tab1"), panes, records }), "p2");
  // Before the Diff records itself it reads as a viewer too: two in the tab, no telling which.
  assert.equal(viewerPaneOf({ props: {}, focused: focusOn("p1", "tab1"), panes, records: { git: {} } }), null);
});

// A side viewer split beside a conversation by hand (props.file alone) opens its shell below
// itself, whatever a viewers' record some builds left says.
test("a side viewer no record names is the viewer's pane", () => {
  const focusOn = (pane, tab) => ({ space: "s1", tab, pane, terminal: null });
  const panes = [agentPane("p1", "tab1", "t1", "/w"), viewerPane("p-v", "tab1")];
  for (const records of [{ git: {} }, {}, { git: {}, viewers: { "p-other": {} } }]) {
    assert.equal(viewerPaneOf({ props: { file: "/readme.md" }, focused: focusOn("p-v", "tab1"), panes, records }), "p-v");
    assert.equal(viewerPaneOf({ props: { file: "/readme.md" }, focused: focusOn("p1", "tab1"), panes, records }), "p-v");
  }
});

test("the shell pane a viewer opened is used again while it shows the same terminal", () => {
  const shell = { pane: "p4", terminal: "t4" };
  assert.deepEqual(liveShell(shell, [viewerPane("p3", "tab1"), shellPane("p4", "tab1", "t4", "/w")]), shell);
  assert.equal(liveShell(shell, [viewerPane("p3", "tab1")]), null);
  assert.equal(liveShell(shell, [shellPane("p4", "tab1", "t9", "/w")]), null);
  assert.equal(liveShell(null, [shellPane("p4", "tab1", "t4", "/w")]), null);
});

test("the shell pane a split opened is the new terminal pane in the viewer's tab", () => {
  const before = [agentPane("p1", "tab1", "t1", "/w"), viewerPane("p2", "tab1"), shellPane("p5", "tab2", "t5", "/x")];
  assert.equal(openedShell(before, before, "p2"), null);
  const after = [...before, shellPane("p6", "tab2", "t6", "/x"), shellPane("p7", "tab1", "t7", "/w")];
  assert.deepEqual(openedShell(before, after, "p2"), { pane: "p7", terminal: "t7" });
});

test("a new shell is zsh, split below the viewer and started in the folder", () => {
  assert.deepEqual(splitOf("p2", "/work/it's here"), {
    direction: "down",
    pane: "p2",
    argv: ["/bin/zsh", "-c", "cd -- \"$1\" 2>/dev/null; exec \"$2\" -l", "zsh", "/work/it's here", "/bin/zsh"],
  });
});

test("a shell on another machine is the zsh found there, split below the viewer and started in the folder", () => {
  assert.deepEqual(splitOf("mini/p3", "/home/me/work", "/usr/bin/zsh"), {
    direction: "down",
    pane: "mini/p3",
    argv: ["/usr/bin/zsh", "-c", "cd -- \"$1\" 2>/dev/null; exec \"$2\" -l", "zsh", "/home/me/work", "/usr/bin/zsh"],
  });
});

test("a zsh path with a space stays one word when the short zsh becomes the login shell", () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "split-"));
  try {
    const tools = path.join(scratch, "My Tools");
    const work = path.join(scratch, "it's here");
    fs.mkdirSync(tools);
    fs.mkdirSync(work);
    // Stands in for zsh: prints its own path, its arguments and the folder it started in.
    const zsh = path.join(tools, "zsh");
    fs.writeFileSync(zsh, '#!/bin/sh\nprintf "%s|%s|%s" "$0" "$*" "$(pwd -P)"\n', { mode: 0o755 });
    const { argv } = splitOf("mini/p3", work, zsh);
    // This Mac's zsh runs the short zsh's line in its place.
    const said = execFileSync("/bin/zsh", argv.slice(1), { encoding: "utf8" });
    assert.equal(said, `${zsh}|-l|${fs.realpathSync(work)}`);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

// FIND_ZSH's answers as `hc exec --on <machine> sh -l -c FIND_ZSH sh` gives them, on Linux and on a Mac.
const LINUX = "login /usr/bin/zsh\npath /bin/zsh\npath /usr/bin/zsh\n";
const MAC = "login /bin/zsh\npath /bin/zsh\n";

test("the zsh there is the login shell's `command -v zsh` first", () => {
  assert.equal(zshOf(LINUX), "/usr/bin/zsh");
  assert.equal(zshOf(MAC), "/bin/zsh");
  // Lines a login profile prints before the answer are not taken for it.
  assert.equal(zshOf("Welcome to mini\npath of least resistance\nlogin /usr/local/bin/zsh\n"), "/usr/local/bin/zsh");
});

test("without a login answer, the zsh there is the first of /bin, /usr/bin, /usr/local/bin and /opt/homebrew/bin", () => {
  assert.equal(zshOf("login \npath /bin/zsh\npath /usr/bin/zsh\n"), "/bin/zsh");
  assert.equal(zshOf("login \npath /opt/homebrew/bin/zsh\npath /usr/local/bin/zsh\n"), "/usr/local/bin/zsh");
  assert.equal(zshOf("login \npath /opt/homebrew/bin/zsh\n"), "/opt/homebrew/bin/zsh");
});

test("no zsh there: no login answer and none of the four paths", () => {
  assert.equal(zshOf("login \n"), null);
  assert.equal(zshOf(""), null);
  assert.equal(zshOf("login zsh\n"), null);
});

test("the zsh lookup answers with the login shell's zsh only when it is a program file", () => {
  // Run here with PATH only `bin`, from the folder `cwd`, after `profile` (what a login profile
  // may have set up).
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "find-zsh-"));
  try {
    const run = (bin, profile = "") =>
      execFileSync("/bin/sh", ["-c", `${profile}${FIND_ZSH}`, "sh"], { encoding: "utf8", cwd: scratch, env: { PATH: bin } });
    // A profile's zsh function: `command -v` answers with the bare name, which here is a folder.
    fs.mkdirSync(path.join(scratch, "zsh"));
    fs.mkdirSync(path.join(scratch, "a"));
    assert.match(run(path.join(scratch, "a"), "zsh() { :; }; "), /^login \n/);
    fs.mkdirSync(path.join(scratch, "b"));
    fs.writeFileSync(path.join(scratch, "b/zsh"), "#!/bin/sh\n", { mode: 0o755 });
    assert.match(run(path.join(scratch, "b")), new RegExp(`^login ${scratch}/b/zsh\n`));
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test("beside a conversation on another machine with no conversation terminal, the shell starts in that machine's home", () => {
  const panes = [agentPane("mini/p1", "mini/tab1", "mini/t1", "/home/me/api"), viewerPane("mini/p2", "mini/tab2")];
  assert.equal(shellFolder({ viewerTab: false, file: "/home/me/a.md", viewer: "mini/p2", panes, shell: null, home: "/home/me" }), "/home/me");
  assert.equal(shellFolder({ viewerTab: true, file: null, viewer: "mini/p2", panes, shell: null, home: "/home/me" }), "/home/me");
  // With one, its folder there; in a viewer tab, the document's folder there.
  const beside = [agentPane("mini/p1", "mini/tab1", "mini/t1", "/home/me/api"), viewerPane("mini/p2", "mini/tab1")];
  assert.equal(shellFolder({ viewerTab: false, file: "/home/me/a.md", viewer: "mini/p2", panes: beside, shell: null, home: "/home/me" }), "/home/me/api");
  assert.equal(shellFolder({ viewerTab: true, file: "/home/me/notes/a.md", viewer: "mini/p2", panes: beside, shell: null, home: "/home/me" }), "/home/me/notes");
});

test("a block of several lines stays several lines, without its last newline", () => {
  assert.equal(insertText("for f in *; do\n  echo \"$f\"\ndone\n"), "for f in *; do\n  echo \"$f\"\ndone");
});
