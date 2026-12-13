// node --test: where a picked or clicked file opens (open-file.js), with a Herdr stand-in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { openFile, editorTabOf, editorSpace } from "./open-file.js";
import { REQUEST_FILE, answerFile, requestFrom } from "./request.js";

const FOLDER = "/app/data/workbench";
const FILE = "/work/plan.md";

// A Herdr stand-in: files in a map, `side-viewer.show` heard by `viewer` (a copy on screen,
// listed in panes() or not), which takes the request by creating its answer file. With
// `shownTab`, the viewer reads the request as an editor pane does (request.js requestFrom) with
// that Herdr tab shown, and takes only what it accepts.
function openHost({ panes = [], viewer = null, refuse = false, records = { git: {} }, shownTab } = {}) {
  const files = new Map();
  const events = [];
  // What the viewer read from request.json when it took it, and every overlay asked for.
  const taken = [];
  const overlays = [];
  const host = {
    events, files, taken, overlays,
    panes: () => panes,
    records: () => records,
    appHome: () => "/app",
    exec: async () => ({ code: 0, stdout: "" }),
    readTextFile: async (path) => {
      if (!files.has(path)) throw new Error("no file");
      return files.get(path);
    },
    writeTextFile: async (path, text, expected) => {
      if ((files.get(path) ?? null) !== expected) throw new Error("changed");
      files.set(path, text);
    },
    run: (command) => {
      events.push(command);
      if (command === "workbench.show" && viewer) {
        const text = files.get(`${FOLDER}/${REQUEST_FILE}`);
        if (shownTab !== undefined && !requestFrom(text, { answered: null, now: Date.now(), space: "s1", spaces: [{ id: "s1", machine: null }], tab: shownTab })) return;
        taken.push(text);
        const { id } = JSON.parse(text);
        files.set(`${FOLDER}/${answerFile(id)}`, `${id}\n`);
      }
    },
    openOverlay: (overlay) => {
      if (refuse) throw new Error("overlay refused");
      events.push(["openOverlay", overlay.props.conversation]);
      overlays.push(overlay);
      return "o1";
    },
  };
  return host;
}

const opening = (host, more = {}) => {
  const settled = [];
  const failed = [];
  const result = openFile(host, {
    file: FILE, space: "s1", conversation: null, kind: "link", sleep: async () => {},
    settle: () => settled.push(true), fail: (error) => failed.push(error.message), ...more,
  });
  return result.then((opened) => ({ opened, settled: settled.length, failed }));
};

test("a click from no conversation pane asks the side viewer on screen first, one panes() does not list", async () => {
  const host = openHost({ panes: [], viewer: "layout copy" });
  assert.deepEqual(await opening(host), { opened: true, settled: 1, failed: [] });
  assert.deepEqual(host.events, ["workbench.show"]);
});

test("a click from no conversation pane that no viewer takes opens a popup without a conversation", async () => {
  const host = openHost({ panes: [] });
  let waits = 0;
  assert.deepEqual(await opening(host, { sleep: async () => { waits++; } }), { opened: true, settled: 1, failed: [] });
  assert.deepEqual(host.events, ["workbench.show", ["openOverlay", null]]);
  assert.equal(waits, 8);
});

test("a conversation whose tab shows no side viewer opens a popup at once, asking no viewer", async () => {
  const host = openHost({ panes: [{ pane: "p1", tab: "t1", terminal: "term1" }] });
  assert.deepEqual(await opening(host, { conversation: "p1" }), { opened: true, settled: 1, failed: [] });
  assert.deepEqual(host.events, [["openOverlay", "p1"]]);
});

// A Git Diff kept beside the conversation is a pane of this mod, but no side viewer: the file
// opens in a popup at once, and no viewer elsewhere (one a layout placed) is woken to take it.
// Any other pane of this mod in that tab is a side viewer, and is asked first.
test("a git screen in the conversation's tab is no side viewer: the file opens in a popup at once", async () => {
  const panes = [{ pane: "p1", tab: "t1", terminal: "term1" }, { pane: "p2", tab: "t1", terminal: null, mod: "workbench" }];
  const git = { p2: { root: "/r", on: null, mod: "workbench" } };
  {
    const host = openHost({ panes, viewer: "layout copy", records: { git } });
    assert.deepEqual(await opening(host, { conversation: "p1" }), { opened: true, settled: 1, failed: [] });
    assert.deepEqual(host.events, [["openOverlay", "p1"]]);
  }
  const host = openHost({ panes, viewer: "side viewer", records: { git: {} } });
  assert.deepEqual(await opening(host, { conversation: "p1" }), { opened: true, settled: 1, failed: [] });
  assert.deepEqual(host.events, ["workbench.show"]);
});

test("a popup Herdr refuses resolves false and hands its error over, settling nothing", async () => {
  for (const conversation of ["p1", null]) {
    const host = openHost({ panes: [{ pane: "p1", tab: "t1", terminal: "term1" }], refuse: true });
    assert.deepEqual(await opening(host, { conversation }), { opened: false, settled: 0, failed: ["overlay refused"] });
  }
});

test("the request tells the editor pane how to open the file, where the cursor goes and whether to keep the conversation", async () => {
  const host = openHost({ panes: [{ pane: "p1", tab: "t1", terminal: "term1" }, { pane: "p2", tab: "t1", terminal: null, mod: "workbench" }], viewer: "editor pane" });
  const before = Date.now();
  assert.deepEqual(await opening(host, { conversation: "p1", how: "pin", line: 42, column: 7, remember: false }), { opened: true, settled: 1, failed: [] });
  assert.equal(host.taken.length, 1);
  // Read back as the editor pane reads it.
  const request = requestFrom(host.taken[0], { answered: null, now: before, space: "s1", spaces: [{ id: "s1", machine: null }], tab: "t1" });
  assert.deepEqual({ ...request, id: "-" }, { id: "-", file: FILE, conversation: "p1", how: "pin", line: 42, column: 7, remember: false });
  assert.equal(JSON.parse(host.taken[0]).tab, "t1");
});

// The conversation's tab A has an editor pane; by the time the request is written, tab B is
// shown, and only B's editor pane hears the command. It leaves the request, and the file
// opens in a popup instead of in B.
test("the request is for the editor pane of the conversation's tab: another tab's leaves it", async () => {
  const panes = [{ pane: "p1", tab: "tA", terminal: "term1" }, { pane: "p2", tab: "tA", terminal: null, mod: "workbench" }, { pane: "p3", tab: "tB", terminal: null, mod: "workbench" }];
  const other = openHost({ panes, viewer: "tab B's editor pane", shownTab: "tB" });
  assert.deepEqual(await opening(other, { conversation: "p1", how: "pin" }), { opened: true, settled: 1, failed: [] });
  assert.deepEqual(other.events, ["workbench.show", ["openOverlay", "p1"]]);
  const own = openHost({ panes, viewer: "tab A's editor pane", shownTab: "tA" });
  assert.deepEqual(await opening(own, { conversation: "p1", how: "pin" }), { opened: true, settled: 1, failed: [] });
  assert.deepEqual(own.events, ["workbench.show"]);
});

test("a request from no conversation names no tab, and any editor pane on screen takes it", async () => {
  const host = openHost({ panes: [], viewer: "layout copy", shownTab: "t9" });
  assert.deepEqual(await opening(host), { opened: true, settled: 1, failed: [] });
  assert.equal(JSON.parse(host.taken[0]).tab, null);
});

// Files in tab A's layout block (no conversation pane: focused() names tab A, pane null). The
// request waits behind an earlier one while tab B is shown, and only B's editor pane hears it.
test("a request from no conversation names the tab shown at the click, which another tab's editor pane leaves", async () => {
  const other = openHost({ panes: [], viewer: "tab B's editor pane", shownTab: "tB" });
  assert.deepEqual(await opening(other, { tab: "tA" }), { opened: true, settled: 1, failed: [] });
  assert.deepEqual(other.events, ["workbench.show", ["openOverlay", null]]);
  assert.deepEqual(other.taken, []);
  // Tab A's editor pane, a layout's block or a pane, takes it.
  const own = openHost({ panes: [], viewer: "tab A's layout editor", shownTab: "tA" });
  assert.deepEqual(await opening(own, { tab: "tA" }), { opened: true, settled: 1, failed: [] });
  assert.deepEqual(own.events, ["workbench.show"]);
  assert.equal(JSON.parse(own.taken[0]).tab, "tA");
});

test("a request names the conversation's tab over the tab given for the click", async () => {
  const host = openHost({ panes: [{ pane: "p1", tab: "t1", terminal: "term1" }, { pane: "p2", tab: "t1", terminal: null, mod: "workbench" }], viewer: "editor pane" });
  await opening(host, { conversation: "p1", tab: "t2" });
  assert.equal(JSON.parse(host.taken[0]).tab, "t1");
});

test("a preview with no line asks for none, and keeps the conversation", async () => {
  const host = openHost({ panes: [], viewer: "layout copy" });
  await opening(host);
  const { how, line, column, remember } = JSON.parse(host.taken[0]);
  assert.deepEqual({ how, line, column, remember }, { how: "preview", line: null, column: null, remember: true });
});

test("a tab with no editor pane opens the popup at the line and column", async () => {
  const host = openHost({ panes: [{ pane: "p1", tab: "t1", terminal: "term1" }] });
  assert.deepEqual(await opening(host, { conversation: "p1", line: 42, column: 7 }), { opened: true, settled: 1, failed: [] });
  assert.deepEqual(host.overlays.map((o) => o.props), [{ popup: true, file: FILE, space: "s1", conversation: "p1", line: 42, column: 7 }]);
  // Without a line the popup's props are as they always were.
  const plain = openHost({ panes: [{ pane: "p1", tab: "t1", terminal: "term1" }] });
  await opening(plain, { conversation: "p1" });
  assert.deepEqual(plain.overlays.map((o) => o.props), [{ popup: true, file: FILE, space: "s1", conversation: "p1" }]);
});

test("an opening the editor pane would refuse is refused before anything is written or opened", async () => {
  for (const bad of [{ how: "tab" }, { how: "beside" }, { line: 0 }, { line: 4.5 }, { line: 3, column: 0 }, { column: 2 }, { remember: "yes" }]) {
    const host = openHost({ panes: [{ pane: "p1", tab: "t1", terminal: "term1" }], viewer: "editor pane" });
    await assert.rejects(opening(host, { conversation: null, ...bad }), Error, JSON.stringify(bad));
    assert.deepEqual([host.events, [...host.files.keys()]], [[], []], JSON.stringify(bad));
  }
});

test("a file no editor pane takes opens where the opener says, instead of the popup", async () => {
  const calls = [];
  const elsewhere = () => calls.push("elsewhere");
  const alone = openHost({ panes: [{ pane: "p1", tab: "t1", terminal: "term1" }] });
  assert.deepEqual(await opening(alone, { conversation: "p1", elsewhere }), { opened: true, settled: 1, failed: [] });
  const unanswered = openHost({ panes: [] });
  assert.deepEqual(await opening(unanswered, { elsewhere }), { opened: true, settled: 1, failed: [] });
  assert.deepEqual([calls, alone.events, unanswered.events], [["elsewhere", "elsewhere"], [], ["workbench.show"]]);
  // An editor pane that takes it leaves the other way alone.
  const taker = openHost({ panes: [], viewer: "layout copy" });
  await opening(taker, { elsewhere });
  assert.deepEqual(calls, ["elsewhere", "elsewhere"]);
  // Herdr refusing the other way is a refusal like the popup's.
  const refused = openHost({ panes: [{ pane: "p1", tab: "t1", terminal: "term1" }] });
  const split = () => { throw new Error("split refused"); };
  assert.deepEqual(await opening(refused, { conversation: "p1", elsewhere: split }), { opened: false, settled: 0, failed: ["split refused"] });
});

test("Open in New Tab makes a tab whose only pane is an editor pane holding the file", () => {
  assert.deepEqual(editorTabOf({ file: "/work/src/app.ts", space: "s1", now: 1764500000000, random: 0.5 }), {
    name: "app.ts", mod: "workbench", props: { file: "/work/src/app.ts", viewerTab: true, editor: "emillqpkw-89oqgw", space: "s1" },
  });
  assert.deepEqual(editorTabOf({ file: "/work/src/app.ts", space: null, now: 1764500000000, random: 0.5 }).props, { file: "/work/src/app.ts", viewerTab: true, editor: "emillqpkw-89oqgw" });
  // Each tab is a pane of its own: two tabs of the same file keep apart (editor-start.js editorKeyOf).
  assert.notEqual(editorTabOf({ file: "/work/src/app.ts" }).props.editor, editorTabOf({ file: "/work/src/app.ts" }).props.editor);
});

test("an editor pane for a machine's file gets the space value of a space on that machine", () => {
  const spaces = [
    { id: "s-here", machine: null, active: false },
    { id: "mini/s-far", machine: "mini", active: false },
    { id: "s-shown", machine: null, active: true },
    { id: "mini/s-far2", machine: "mini", active: false },
  ];
  assert.deepEqual(editorSpace({ on: null, spaces }), { space: "s-shown" }, "the shown space when it is on the machine");
  assert.deepEqual(editorSpace({ on: "mini", spaces }), { space: "s-far" }, "else the first listed one on it, without the machine prefix");
  assert.equal(editorSpace({ on: "box", spaces }), null, "a machine no listed space is on gives no space");
  assert.deepEqual(editorSpace({ on: null, spaces: [{ id: "mini/s-far", machine: "mini", active: true }] }), { space: null }, "this Mac with no space of its own listed");
});
