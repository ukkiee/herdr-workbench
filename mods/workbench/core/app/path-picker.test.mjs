// node --test: the path picker's decisions. Which paths a conversation's text offers, which of
// them exist on the machine, what typing keeps, which terminal is read and where a pick opens.
// The conversations below are made up in the shape agents print: tool calls, listed files,
// paths inside sentences, code spans and line numbers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { takeOpening } from "./sent-conversation.js";
import { pathCandidates, existingPaths, filterPaths, conversationOf, openTargetOf, pickedRequest, pickedSplit, readFailureOf, pickerFailureOf, findPaths, HISTORY_LINES } from "./path-picker.js";

const groups = JSON.parse(readFileSync(new URL("../../extensions.json", import.meta.url), "utf8"));
const HOME = "/Users/me";
const CWD = "/Users/me/work/app";
const candidates = (text, cwd = CWD) => pathCandidates({ text, cwd, home: HOME, groups });

const CONVERSATION = [
  "❯ 문서 정리해 줘",
  "",
  "⏺ Read(docs/plan.md)",
  "  ⎿  Read 120 lines",
  "",
  "⏺ 바꾼 파일:",
  "  - `mods/side-viewer/path-picker.js`",
  "  - mods/side-viewer/path-picker.test.mjs",
  "  - /Users/me/work/app/README.md:12",
  "  자세한 내용은 docs/notes.md를 보세요. 오류는 src/main.ts:40:7 에 있어요.",
  "  참고: https://example.com/guide.md, Makefile, docs/plan 은 열 수 없어요.",
  "  ~/notes/todo.md 와 /Users/me/work/app/docs/plan.md 도 바꿨어요.",
].join("\n");

test("a conversation offers its file paths, the latest first, each file once", () => {
  assert.deepEqual(candidates(CONVERSATION), [
    "/Users/me/work/app/docs/plan.md",
    "/Users/me/notes/todo.md",
    "/Users/me/work/app/src/main.ts",
    "/Users/me/work/app/docs/notes.md",
    "/Users/me/work/app/README.md",
    "/Users/me/work/app/mods/side-viewer/path-picker.test.mjs",
    "/Users/me/work/app/mods/side-viewer/path-picker.js",
  ]);
});

test("line numbers come off: a.md:12 and a.md:12:3 are a.md", () => {
  assert.deepEqual(candidates("see a.md:12 then b.md:12:3"), [`${CWD}/b.md`, `${CWD}/a.md`]);
});

test("relative paths resolve against the terminal's folder, ./ and ../ included", () => {
  assert.deepEqual(candidates("./docs/a.md ../shared/b.md"), [
    "/Users/me/work/shared/b.md",
    "/Users/me/work/app/docs/a.md",
  ]);
});

test("a code span keeps a path with spaces whole", () => {
  assert.ok(candidates("열었어요: `My Docs/report.md`").includes(`${CWD}/My Docs/report.md`));
  assert.ok(candidates("`/Users/me/My Notes/a.md` 를 보세요").includes("/Users/me/My Notes/a.md"));
});

test("a markdown link and bold text give the path inside", () => {
  assert.deepEqual(candidates("[계획](docs/plan.md) 과 **notes.md**"), [`${CWD}/notes.md`, `${CWD}/docs/plan.md`]);
});

test("only extensions the side viewer knows are offered, in any case", () => {
  assert.deepEqual(candidates("report.pdf notes.diff a.md.bak SHOT.PNG Makefile docs/plan"), [`${CWD}/SHOT.PNG`]);
});

test("web addresses are not files", () => {
  assert.deepEqual(candidates("https://example.com/a.md http://localhost:3000/app.js"), []);
});

test("without a folder for the terminal only absolute and ~ paths are offered", () => {
  assert.deepEqual(candidates("docs/a.md ~/b.md /tmp/c.md", null), ["/tmp/c.md", "/Users/me/b.md"]);
});

test("a text with no paths offers none", () => {
  assert.deepEqual(candidates("모두 끝났어요. 테스트 통과."), []);
  assert.deepEqual(candidates(""), []);
});

// Which candidates are files, and in what order, is machine.js existingOf's (machine.test.mjs).
test("more than 30 files that exist show the 30 latest", () => {
  const listed = Array.from({ length: 40 }, (_, i) => `  - docs/note-${i + 1}.md`).join("\n");
  const offered = candidates(listed);
  assert.equal(offered.length, 40);
  const shown = existingPaths(offered);
  assert.equal(shown.length, 30);
  assert.equal(shown[0], `${CWD}/docs/note-40.md`);
  assert.equal(shown[29], `${CWD}/docs/note-11.md`);
});

test("typing keeps the paths that contain what was typed, in any case", () => {
  const shown = ["/Users/me/work/app/docs/plan.md", "/Users/me/notes/Todo.md", "/Users/me/work/app/README.md"];
  assert.deepEqual(filterPaths(shown, "readme"), ["/Users/me/work/app/README.md"]);
  assert.deepEqual(filterPaths(shown, "TODO"), ["/Users/me/notes/Todo.md"]);
  assert.deepEqual(filterPaths(shown, "work/app"), ["/Users/me/work/app/docs/plan.md", "/Users/me/work/app/README.md"]);
  assert.deepEqual(filterPaths(shown, ""), shown);
  assert.deepEqual(filterPaths(shown, "없는"), []);
});

// Herdr's panes(): a terminal pane, or a mod pane (terminal null).
const pane = (id, tab, more = {}) => ({
  pane: id, tab, terminal: null, cwd: null, status: null, zoomed: false,
  program: { key: "shell", agent: false, shell: true }, ...more,
});
const agentPane = (id, tab, terminal, cwd) =>
  pane(id, tab, { terminal, cwd, status: "idle", program: { key: "claude", agent: true, shell: false } });
const shellPane = (id, tab, terminal, cwd) => pane(id, tab, { terminal, cwd });
const viewerPane = (id, tab, more = {}) =>
  pane(id, tab, { mod: "workbench", program: { key: "mod", agent: false, shell: false }, ...more });
const otherModPane = (id, tab) => pane(id, tab, { mod: "notes", program: { key: "mod", agent: false, shell: false } });
// Herdr's focused() on pane `id`.
const focusOn = (p) => ({ space: "s1", tab: p.tab, pane: p.pane, terminal: p.terminal, shown: null, agent: null, cwd: p.cwd });

const conversation = agentPane("p1", "w1", "t1", CWD);
const shell = shellPane("p2", "w1", "t2", "/tmp");
const viewer = viewerPane("p3", "w1");
const viewerTab = viewerPane("p9", "w2");
const PANES = [conversation, shell, viewer, viewerTab];
// The git screens' record (pane-family.js): none among the panes the tests below use.
const RECORDS = { git: {} };

test("a focused terminal is the conversation that is read", () => {
  assert.deepEqual(conversationOf({ records: RECORDS, focused: focusOn(conversation), panes: PANES }), { pane: "p1", terminal: "t1", cwd: CWD });
  assert.deepEqual(conversationOf({ records: RECORDS, focused: focusOn(shell), panes: PANES }), { pane: "p2", terminal: "t2", cwd: "/tmp" });
});

test("a focused side viewer beside a conversation reads that conversation, an agent before a shell", () => {
  assert.deepEqual(conversationOf({ records: RECORDS, focused: focusOn(viewer), panes: PANES }), { pane: "p1", terminal: "t1", cwd: CWD });
  const shellOnly = [shellPane("p5", "w3", "t5", "/srv"), viewerPane("p6", "w3")];
  assert.deepEqual(conversationOf({ records: RECORDS, focused: focusOn(shellOnly[1]), panes: shellOnly }), { pane: "p5", terminal: "t5", cwd: "/srv" });
});

test("a focused side viewer reads the conversation that last sent its tab a file", () => {
  const second = agentPane("p5", "w1", "t5", "/work/b");
  const panes = [...PANES, second];
  assert.deepEqual(conversationOf({ records: RECORDS, focused: focusOn(viewer), panes, conversations: { w1: "p5" } }), { pane: "p5", terminal: "t5", cwd: "/work/b" });
  // A plain shell that sent the file counts as well.
  assert.deepEqual(conversationOf({ records: RECORDS, focused: focusOn(viewer), panes, conversations: { w1: "p2" } }), { pane: "p2", terminal: "t2", cwd: "/tmp" });
});

test("without a live sent conversation in its tab a focused side viewer reads the tab's agent", () => {
  const elsewhere = agentPane("p6", "w3", "t6", "/work/c");
  const panes = [...PANES, elsewhere];
  const first = { pane: "p1", terminal: "t1", cwd: CWD };
  for (const conversations of [undefined, {}, { w1: "p8" }, { w1: "p6" }, { w1: "p3" }, { w3: "p6" }]) {
    assert.deepEqual(conversationOf({ records: RECORDS, focused: focusOn(viewer), panes, conversations }), first, JSON.stringify(conversations));
  }
});

test("a focused terminal is read whatever conversation sent the file", () => {
  const second = agentPane("p5", "w1", "t5", "/work/b");
  const panes = [...PANES, second];
  assert.deepEqual(conversationOf({ records: RECORDS, focused: focusOn(conversation), panes, conversations: { w1: "p5" } }), { pane: "p1", terminal: "t1", cwd: CWD });
});

test("a remote conversation keeps its machine address", () => {
  const remote = [agentPane("p7", "w4", "box/t3", "/home/me/app"), viewerPane("p8", "w4")];
  assert.deepEqual(conversationOf({ records: RECORDS, focused: focusOn(remote[1]), panes: remote }), { pane: "p7", terminal: "box/t3", cwd: "/home/me/app" });
});

test("focus on a viewer tab, another mod or nothing has no conversation", () => {
  const notes = otherModPane("p4", "w1");
  assert.equal(conversationOf({ records: RECORDS, focused: focusOn(viewerTab), panes: PANES }), null);
  assert.equal(conversationOf({ records: RECORDS, focused: focusOn(notes), panes: [...PANES, notes] }), null);
  assert.equal(conversationOf({ records: RECORDS, focused: { ...focusOn(conversation), pane: null, terminal: null }, panes: PANES }), null);
  assert.equal(conversationOf({ records: RECORDS, focused: null, panes: PANES }), null);
});

test("a pick opens in the side viewer shown in the conversation's tab", () => {
  assert.deepEqual(openTargetOf({ records: RECORDS, conversation: "p1", panes: PANES }), { viewer: "p3" });
});

test("without a shown side viewer in its tab a pick opens in a viewer popup, splitting nothing", () => {
  const alone = [conversation, viewerTab];
  assert.deepEqual(openTargetOf({ records: RECORDS, conversation: "p1", panes: alone }), { popup: { conversation: "p1" } });
  const zoomed = [{ ...conversation, zoomed: true }, viewer];
  assert.deepEqual(openTargetOf({ records: RECORDS, conversation: "p1", panes: zoomed }), { popup: { conversation: "p1" } });
});

// A git screen kept beside a conversation is a pane of this mod too, but no side viewer: cmd-o
// asks for a click and a file opens in a popup, as before the two kinds were one mod.
test("a git screen is never taken for a side viewer", () => {
  const diff = viewerPane("p4", "w1");
  const records = { git: { p4: { root: "/r", on: null, mod: "workbench" } } };
  const panes = [conversation, shell, diff];
  assert.equal(conversationOf({ records, focused: focusOn(diff), panes }), null);
  assert.deepEqual(openTargetOf({ records, conversation: "p1", panes }), { popup: { conversation: "p1" } });
  assert.deepEqual(openTargetOf({ records, conversation: "p1", panes: [conversation, diff, viewer] }), { viewer: "p3" });
  // An entry another installed copy wrote is no git screen of this one.
  assert.equal(conversationOf({ records: { git: { p3: { root: "/r", on: null, mod: "workbench-2" } } }, focused: focusOn(viewer), panes: PANES })?.pane, "p1");
  assert.equal(conversationOf({ records: { git: { p3: { root: "/r", on: null, mod: "workbench" } } }, focused: focusOn(viewer), panes: PANES }), null);
});

// A side viewer split beside a conversation by hand (pane.split with props.file alone) is a
// viewer as any other pane of this mod the git screens didn't record: cmd-o reads the
// conversation, and a pick opens in it. A viewers' record some builds left is not read.
test("a side viewer no record names is a side viewer", () => {
  const panes = [conversation, viewer];
  for (const records of [{ git: {} }, {}, { git: {}, viewers: { "p-other": { claim: "k" } } }]) {
    assert.deepEqual(conversationOf({ records, focused: focusOn(viewer), panes }), { pane: "p1", terminal: "t1", cwd: CWD });
    assert.deepEqual(openTargetOf({ records, conversation: "p1", panes }), { viewer: "p3" });
  }
});

// A local conversation and a remote one may share a short pane id: a file from the remote one
// opens in the remote tab's viewer, never beside the local one, whose tab holds a git screen.
test("a remote conversation's viewer is found by the conversation's full address", () => {
  const local = agentPane("p1", "t1", "term1", CWD), gitPane = viewerPane("p-git", "t1");
  const remote = agentPane("box/p1", "box/t1", "box/term1", "/home/me"), remoteViewer = viewerPane("box/p-v", "box/t1");
  const panes = [local, gitPane, remote, remoteViewer];
  const records = { git: { "p-git": { root: "/r", on: null, mod: "workbench" } } };
  assert.deepEqual(openTargetOf({ records, conversation: "box/p1", panes }), { viewer: "box/p-v" });
  assert.deepEqual(openTargetOf({ records, conversation: "p1", panes }), { popup: { conversation: "p1" } });
  assert.deepEqual(conversationOf({ records, focused: focusOn(remoteViewer), panes }), { pane: "box/p1", terminal: "box/term1", cwd: "/home/me" });
  assert.equal(conversationOf({ records, focused: focusOn(gitPane), panes }), null);
});

test("a conversation panes() no longer lists opens in a viewer popup", () => {
  assert.deepEqual(openTargetOf({ records: RECORDS, conversation: "p7", panes: PANES }), { popup: { conversation: "p7" } });
});

// A pick of /b/plan.md in the conversation studio/p7 of the remote space studio/s3, at AT.
const AT = 1800000000;
const PICK = { file: "/b/plan.md", space: "s3", conversation: "studio/p7" };
const ID = `${AT}-picker-ab12`;

test("a pick's request names the conversation as this screen does, for the viewers on this screen", () => {
  assert.deepEqual(pickedRequest({ id: ID, at: AT, ...PICK, how: "preview" }), {
    id: `${AT}-picker-ab12`, file: "/b/plan.md", at: AT, space: "s3", conversation: "studio/p7",
    how: "preview", line: null, column: null, remember: true,
  });
  assert.deepEqual(pickedRequest({ id: ID, at: AT, ...PICK, how: "preview", space: "s1", conversation: "p1" }).conversation, "p1");
});

test("a request carries its opening, and one the editor pane would refuse is not written", () => {
  const request = pickedRequest({ id: ID, at: AT, ...PICK, how: "pin", line: 42, column: 7, remember: false });
  assert.deepEqual([request.how, request.line, request.column, request.remember], ["pin", 42, 7, false]);
  for (const bad of [{ how: "beside" }, {}, { how: "pin", line: 0 }, { how: "pin", line: 3, column: 1.5 }, { how: "pin", remember: "yes" }]) {
    assert.throws(() => pickedRequest({ id: ID, at: AT, ...PICK, ...bad }), Error, JSON.stringify(bad));
  }
});

test("a pick's new viewer splits off the conversation, and its props keep the conversation without the machine and the opening's id", () => {
  assert.deepEqual(pickedSplit({ ...PICK, id: ID }), { pane: "studio/p7", direction: "right", mod: "workbench", props: { file: "/b/plan.md", space: "s3", conversation: "p7", id: ID } });
  assert.deepEqual(pickedSplit({ ...PICK, id: ID, space: "s1", conversation: "p1" }).props, { file: "/b/plan.md", space: "s1", conversation: "p1", id: ID });
});

test("the new viewer finds the picked conversation on a screen that calls the machine by another name", () => {
  const { props } = pickedSplit({ ...PICK, id: ID });
  const start = (machine) =>
    takeOpening({ conversations: {}, openings: [], props, spaces: [{ id: `${machine}/s3`, machine }], panes: [{ pane: `${machine}/p7`, tab: `${machine}/tab5`, terminal: `${machine}/t7` }], viewer: null, focused: null });
  assert.deepEqual(start("mini").conversations, { "mini/tab5": "mini/p7" });
  assert.deepEqual(start("studio").conversations, { "studio/tab5": "studio/p7" });
});

// `hc read t9999 --lines 1` for a terminal that is gone: exit 3, on stderr.
const NO_TERMINAL = { code: 3, stdout: "", stderr: '{"error":{"hint":"see `hc ls --all`","kind":"not_found","message":"no terminal \\"t9999\\""}}\n' };

test("a failed read of the conversation's terminal fails the picker with hc's own words", () => {
  assert.deepEqual(pickerFailureOf(readFailureOf(NO_TERMINAL)), { state: "failed", reason: 'no terminal "t9999"' });
});

test("a read that says nothing fails the picker with its exit code", () => {
  assert.deepEqual(pickerFailureOf(readFailureOf({ code: 5, stdout: "", stderr: "" })), { state: "failed", reason: "hc read exited 5" });
  assert.deepEqual(pickerFailureOf(readFailureOf({ code: 1, stdout: "", stderr: "sh: hc: not found\n" })), { state: "failed", reason: "sh: hc: not found" });
});

test("a machine out of reach or a Windows machine gets its own state, not a failure", () => {
  assert.equal(pickerFailureOf(new Error("machine linux-box is unreachable")).state, "unreachable");
  assert.equal(pickerFailureOf(new Error("`herdr.exec`: [hc] timed out after 1005 ms: ended")).state, "unreachable");
  assert.equal(pickerFailureOf(new Error("cannot start sh: program not found")).state, "windows");
});

test("a failure's reason is its first line", () => {
  assert.deepEqual(pickerFailureOf(new Error("first\nsecond")), { state: "failed", reason: "first" });
});

// A terminal read as findPaths gets it: the paths for each line count asked, or an error.
function lister(answers) {
  const asked = [];
  const list = async (lines) => {
    asked.push(lines);
    const answer = answers[lines];
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { list, asked };
}

test("the screen's paths show at once, then the full list with history comes", async () => {
  const { list, asked } = lister({ 0: ["/w/b.md"], [HISTORY_LINES]: ["/w/b.md", "/w/a.md"] });
  const shown = [];
  assert.deepEqual(await findPaths(list, (paths) => shown.push(paths)), ["/w/b.md", "/w/a.md"]);
  assert.deepEqual(shown, [["/w/b.md"]]);
  assert.deepEqual(asked, [0, HISTORY_LINES]);
});

test("a screen with no paths shows nothing before the history's list", async () => {
  const { list } = lister({ 0: [], [HISTORY_LINES]: ["/w/a.md"] });
  const shown = [];
  assert.deepEqual(await findPaths(list, (paths) => shown.push(paths)), ["/w/a.md"]);
  assert.deepEqual(shown, []);
});

test("a failed history read keeps the screen's paths, or fails with none", async () => {
  const failed = new Error("history");
  const kept = lister({ 0: ["/w/b.md"], [HISTORY_LINES]: failed });
  assert.deepEqual(await findPaths(kept.list, () => {}), ["/w/b.md"]);
  const none = lister({ 0: [], [HISTORY_LINES]: failed });
  await assert.rejects(findPaths(none.list, () => {}), failed);
});

test("a failed screen read fails before any history is read", async () => {
  const failed = new Error("screen");
  const { list, asked } = lister({ 0: failed, [HISTORY_LINES]: ["/w/a.md"] });
  await assert.rejects(findPaths(list, () => assert.fail("nothing to show")), failed);
  assert.deepEqual(asked, [0]);
});
