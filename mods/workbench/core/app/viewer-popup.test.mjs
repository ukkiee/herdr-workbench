// node --test: what a viewer popup is given when it opens, and how a copy knows it is one,
// without Herdr.
import { test } from "node:test";
import assert from "node:assert/strict";
import { popupProps, popupOf, popupOverlay, besideSplit, featuresOf, popupToClose, popupExits, popupFailedNotice, closedNote, POPUP_CLOSED_KEY, POPUP_KEY, spaceOn, shownDiff } from "./viewer-popup.js";
import { tabProps } from "./viewer-tab.js";
import { pickedSplit } from "./path-picker.js";

const FILE = "/work/notes/plan.md";

test("a popup's props name its file, its space and the clicked conversation, and say it is a popup", () => {
  assert.deepEqual(popupProps({ file: FILE, space: "s3", conversation: "studio/p7" }), { popup: true, file: FILE, space: "s3", conversation: "studio/p7" });
  assert.deepEqual(popupOf(popupProps({ file: FILE, space: "s3", conversation: "studio/p7" })), { file: FILE, space: "s3", conversation: "studio/p7", files: false, git: null, diff: null });
});

// What the Files panel gives for a file of a repository (ui.js openFilePopup).
const GIT = { root: "/work", path: "notes/plan.md", on: null };
const DIFF = { root: "/work", on: null, path: "notes/plan.md", status: "modified" };

test("the Files panel's popup also carries its repository and Diff target, and that its close is told", () => {
  const props = popupProps({ file: FILE, space: "s1", conversation: "p2", files: true, git: GIT, diff: DIFF });
  assert.deepEqual(props, { popup: true, file: FILE, space: "s1", conversation: "p2", files: true, git: { root: "/work", path: "notes/plan.md", on: null }, diff: DIFF });
  assert.deepEqual(popupOf(props), { file: FILE, space: "s1", conversation: "p2", files: true, git: { root: "/work", path: "notes/plan.md", on: null }, diff: DIFF });
  // A file on another machine keeps the machine git runs on.
  assert.deepEqual(popupOf(popupProps({ file: FILE, space: "s4", conversation: null, files: true, git: { ...GIT, on: "studio" } })).git, { root: "/work", path: "notes/plan.md", on: "studio" });
  // A file outside any repository has neither.
  assert.deepEqual(popupOf(popupProps({ file: FILE, space: null, conversation: null, files: true })), { file: FILE, space: null, conversation: null, files: true, git: null, diff: null });
});

test("a popup's repository or Diff target of the wrong shape is dropped, and only the Files panel's popup reads them", () => {
  const props = { popup: true, file: FILE, files: true, git: { root: 4, path: "a" }, diff: { root: "/work" } };
  assert.deepEqual(popupOf(props), { file: FILE, space: null, conversation: null, files: true, git: null, diff: null });
  assert.equal(popupOf({ popup: true, file: FILE, files: true, git: { root: "/work" } }).git, null);
  assert.deepEqual(popupOf({ popup: true, file: FILE, git: GIT, diff: DIFF }), { file: FILE, space: null, conversation: null, files: false, git: null, diff: null });
});

test("a Files panel popup of a file on this computer reads it through no space", () => {
  assert.deepEqual(spaceOn(null, { spaces: [{ id: "s1", machine: null }], focused: { space: "s1" } }), { space: null });
  assert.deepEqual(spaceOn(null, { spaces: [], focused: null }), { space: null });
});

test("a Files panel popup of another machine's file reads it through the focused space on that machine, else the first listed one", () => {
  const spaces = [{ id: "s1" }, { id: "studio/s2", machine: "studio" }, { id: "studio/s5", machine: "studio" }, { id: "lab/s3", machine: "lab" }];
  assert.deepEqual(spaceOn("studio", { spaces, focused: { space: "studio/s5" } }), { space: "s5" });
  assert.deepEqual(spaceOn("studio", { spaces, focused: { space: "s1" } }), { space: "s2" });
  assert.deepEqual(spaceOn("lab", { spaces, focused: null }), { space: "s3" });
});

// The Files panel showed a folder of "office", whose space then left spaces(). A popup with no
// space value would read this computer's file of the same path.
test("a Files panel popup of a machine no listed space is on has no place to read from", () => {
  const spaces = [{ id: "s1", machine: null, active: true }];
  assert.equal(spaceOn("office", { spaces, focused: { space: "s1" } }), null);
  assert.equal(spaceOn("office", { spaces: [], focused: null }), null);
});

test("the popup's Diff is for the file it opened on, and goes while a link shows another", () => {
  const diff = { root: "/review", on: null, path: "a.md", status: "modified" };
  assert.equal(shownDiff({ opened: "/review/a.md", shown: "/review/a.md", diff }), diff);
  assert.equal(shownDiff({ opened: "/review/a.md", shown: "/review/b.md", diff }), null);
  // Not shown yet (the first read waits for a timer), and no file opened.
  assert.equal(shownDiff({ opened: "/review/a.md", shown: null, diff }), null);
  assert.equal(shownDiff({ opened: null, shown: null, diff }), null);
  assert.equal(shownDiff({ opened: "/review/a.md", shown: "/review/a.md", diff: null }), null);
});

const NOW_CLOSED = 1764500000123;

test("the Files panel hears its popup closed under the key it has always read, with the overlay, Esc and the time", () => {
  assert.equal(POPUP_CLOSED_KEY, "workbench.file-popup-closed");
  assert.deepEqual(closedNote("o4", true, NOW_CLOSED), { overlay: "o4", escaped: true, at: NOW_CLOSED });
  assert.deepEqual(closedNote("o4", undefined, NOW_CLOSED), { overlay: "o4", escaped: false, at: NOW_CLOSED });
});

test("every popup, the Files panel's and a cmd-click's, is one popup at a time through one key", () => {
  assert.equal(POPUP_KEY, "workbench.popup");
});

test("a popup opened from no conversation pane has no conversation", () => {
  assert.deepEqual(popupOf(popupProps({ file: FILE, space: "s1", conversation: null })), { file: FILE, space: "s1", conversation: null, files: false, git: null, diff: null });
});

test("the props of a viewer beside a conversation, a viewer tab or the path picker are not a popup's", () => {
  const others = [null, undefined, {}, { file: FILE, space: "s1", conversation: "p1", id: "1-link-a" }, tabProps({ file: FILE, handoff: null }), { overlay: "o1" }, { popup: "yes", file: FILE }];
  for (const props of others) assert.equal(popupOf(props), null, JSON.stringify(props));
});

test("a popup opens as a dialog in the middle of the window, 0.8 of its width and height, with the popup's props", () => {
  const pick = { file: FILE, space: "s3", conversation: "studio/p7" };
  assert.deepEqual(popupOverlay(pick), { mod: "workbench", kind: "dialog", width: 0.8, height: 0.8, props: { popup: true, file: FILE, space: "s3", conversation: "studio/p7" } });
});

// panes() while the clicked conversation is still open.
const PANES = [{ pane: "studio/p7", tab: "tb1", mod: undefined }, { pane: "studio/p9", tab: "tb2" }];
const POPUP = { file: FILE, space: "s3", conversation: "studio/p7" };
const NOW = 1764500000000;

test("keep beside splits the popup's conversation as a cmd-click split it, for the shown file, with a new opening id", () => {
  const split = besideSplit(POPUP, { panes: PANES, now: NOW, random: 0.5 });
  const id = "1764500000-beside-500000000";
  const editor = "emillqpkw-89oqgw";
  assert.deepEqual(split, pickedSplit({ file: FILE, space: "s3", conversation: "studio/p7", id, editor }));
  assert.deepEqual(split, { pane: "studio/p7", direction: "right", mod: "workbench", props: { file: FILE, space: "s3", conversation: "p7", id, editor } });
  // The file a link inside the popup went on to is the one kept beside.
  assert.equal(besideSplit({ ...POPUP, file: "/work/notes/other.md" }, { panes: PANES, now: NOW, random: 0.5 }).props.file, "/work/notes/other.md");
});

test("keep beside of the Files panel's popup puts an editor pane of the file right of the pane that had the focus, with none of the popup's own props", () => {
  const popup = popupOf(popupProps({ file: FILE, space: "s3", conversation: "studio/p9", files: true, git: GIT, diff: DIFF }));
  const split = besideSplit(popup, { panes: PANES, now: NOW, random: 0.5 });
  assert.deepEqual(split, { pane: "studio/p9", direction: "right", mod: "workbench", props: { file: FILE, space: "s3", conversation: "p9", id: "1764500000-beside-500000000", editor: "emillqpkw-89oqgw" } });
  // An editor pane: it edits, and makes editors.
  assert.equal(featuresOf(split.props).editor, true);
  assert.equal(popupOf(split.props), null);
});

test("each keep beside is an opening of its own, with an id a viewer takes (sent-conversation.js)", () => {
  const ids = [[NOW, 0.5], [NOW, 0.25], [NOW + 1000, 0.5]].map(([now, random]) => besideSplit(POPUP, { panes: PANES, now, random }).props.id);
  assert.equal(new Set(ids).size, 3);
  for (const id of ids) assert.match(id, /^[A-Za-z0-9_-]+$/);
});

test("a popup from no conversation pane, or whose conversation pane has closed, has nothing to split beside", () => {
  assert.equal(besideSplit({ ...POPUP, conversation: null }, { panes: PANES, now: NOW, random: 0.5 }), null);
  assert.equal(besideSplit(POPUP, { panes: [{ pane: "studio/p9", tab: "tb2" }], now: NOW, random: 0.5 }), null);
  assert.equal(besideSplit(POPUP, { panes: [], now: NOW, random: 0.5 }), null);
});

test("a viewer popup only reads and makes no editor: no typing, no checkbox clicks, no >_ and no open requests, with keep beside and ×", () => {
  const popup = { editor: false, edit: false, checkbox: false, terminal: false, requests: false, beside: true, close: true };
  assert.deepEqual(featuresOf(popupProps({ file: FILE, space: "s3", conversation: "studio/p7" })), popup);
  assert.deepEqual(featuresOf(popupProps({ file: FILE, space: "s1", conversation: null })), popup);
  assert.deepEqual(featuresOf(popupProps({ file: FILE, space: "s1", conversation: "p2", files: true, git: GIT, diff: DIFF })), popup);
});

test("a viewer beside a conversation and a viewer tab still edit, save checkbox clicks, have >_ and take open requests, with no keep beside or ×", () => {
  const split = pickedSplit({ file: FILE, space: "s1", conversation: "p7", id: "1764500000-link-1" }).props;
  // herdr-app check draws a copy with no props at all.
  for (const props of [split, tabProps({ file: FILE, handoff: null }), null]) {
    assert.deepEqual(featuresOf(props), { editor: true, edit: true, checkbox: true, terminal: true, requests: true, beside: false, close: false }, JSON.stringify(props));
  }
});

test("a popup that opens while another is shown closes that one: shared state holds another overlay's id", () => {
  assert.equal(popupToClose({ shown: "o4", own: "o7" }), "o4");
});

test("a popup closes nothing when shared state holds its own id, as on a start again after a mod file is saved, or no id", () => {
  assert.equal(popupToClose({ shown: "o7", own: "o7" }), null);
  assert.equal(popupToClose({ shown: undefined, own: "o7" }), null);
  assert.equal(popupToClose({ shown: null, own: "o7" }), null);
});

test("a popup ignores a shared value that is no overlay id", () => {
  for (const shown of ["", 4, {}, ["o4"], { id: "o4" }, true]) assert.equal(popupToClose({ shown, own: "o7" }), null, JSON.stringify(shown));
});

// A Herdr stand-in for a popup's ways out: spaces() lists the new tab once tab.new ran and it
// was asked for `lag` more times; `refuse` names commands that throw. A test may change
// host.opts as it goes.
function exitsHost(given = {}) {
  const opts = { lag: 0, refuse: [], never: false, ...given };
  const events = [];
  let made = false;
  let asked = 0;
  const host = {
    events, opts,
    spaces: () => {
      const tabs = [{ id: "t1", index: 1 }, { id: "t2", index: 2 }];
      if (made && !opts.never && asked++ >= opts.lag) tabs.push({ id: "t9", index: 3 });
      return [{ id: "s1", tabs }];
    },
    focused: () => ({ space: "s1", tab: "t1" }),
    panes: () => [{ pane: "p1", tab: "t1" }],
    run: (command, args) => {
      if (opts.refuse.includes(command)) throw new Error(`${command} refused`);
      if (command === "tab.new") made = true;
      events.push([command, args]);
    },
    notify: (notice) => events.push(["notify", notice.title]),
    close: () => events.push(["close"]),
    words: () => (key) => key,
  };
  return host;
}
const names = (host) => host.events.map(([name]) => name);
const instantly = async () => {};

test("a popup's new tab is an editor tab of the shown file on the popup's space, which edits and makes editors", () => {
  const host = exitsHost();
  popupExits(host).toTab(FILE, "s3");
  const [command, args] = host.events[0];
  assert.equal(command, "tab.new");
  const { editor, ...props } = args.props;
  assert.deepEqual({ ...args, props }, { name: "plan.md", space: "s1", focus: false, mod: "workbench", props: { file: FILE, viewerTab: true, space: "s3" } });
  assert.match(editor, /^[A-Za-z0-9_-]+$/, "a new editor id: the tab keeps its drafts and tabs apart from every other");
  assert.equal(featuresOf(args.props).editor, true);
  assert.equal(popupOf(args.props), null);
});

test("a popup's new tab closes the popup only once the tab is moved right after this tab and shown", async () => {
  const host = exitsHost({ lag: 2 });
  const placing = popupExits(host).toTab(FILE, "s1");
  assert.equal(names(host).join(), "tab.new");
  assert.equal(host.events[0][1].focus, false);
  await placing(instantly);
  assert.deepEqual(host.events.slice(1), [["tab.move", { id: "t9", index: 2 }], ["tab.select", { id: "t9" }], ["close"]]);
});

for (const refused of ["tab.move", "tab.select"]) {
  test(`a ${refused} Herdr refuses in the click says the tab is not shown, then closes the popup`, () => {
    const host = exitsHost({ refuse: [refused] });
    assert.equal(popupExits(host).toTab(FILE, "s1"), null);
    assert.deepEqual(names(host).filter((name) => name !== "tab.move"), ["tab.new", "notify", "close"]);
    assert.equal(host.events.at(-2)[1], "alerts.unplacedTitle");
  });
  test(`a ${refused} Herdr refuses in the placing task says the tab is not shown, then closes the popup`, async () => {
    const host = exitsHost({ lag: 1, refuse: [refused] });
    await popupExits(host).toTab(FILE, "s1")(instantly);
    assert.deepEqual(names(host).filter((name) => name !== "tab.move"), ["tab.new", "notify", "close"]);
  });
}

test("a new tab spaces() never lists says so, then closes the popup", async () => {
  const host = exitsHost({ never: true });
  let waits = 0;
  await popupExits(host).toTab(FILE, "s1")(async () => { waits++; });
  assert.ok(waits > 0);
  assert.deepEqual(names(host), ["tab.new", "notify", "close"]);
});

test("a current tab spaces() no longer lists says the tab is not shown, then closes the popup", () => {
  const host = exitsHost();
  host.focused = () => ({ space: "s1", tab: "t2" });
  const spaces = host.spaces;
  let calls = 0;
  host.spaces = () => (calls++ === 0 ? spaces() : spaces().map((s) => ({ ...s, tabs: s.tabs.filter((t) => t.id !== "t2") })));
  assert.equal(popupExits(host).toTab(FILE, "s1"), null);
  assert.deepEqual(names(host), ["tab.new", "notify", "close"]);
});

test("while the new tab is being placed, another new tab, keep beside, × and Esc do nothing", async () => {
  const host = exitsHost({ lag: 1 });
  const exits = popupExits(host);
  const placing = exits.toTab(FILE, "s1");
  assert.equal(exits.toTab(FILE, "s1"), null);
  exits.keepBeside({ file: FILE, space: "s1", conversation: "p1" }, FILE);
  assert.equal(exits.close(), false, "× and Esc say the popup stays");
  assert.deepEqual(names(host), ["tab.new"]);
  await placing(instantly);
  assert.deepEqual(names(host), ["tab.new", "tab.move", "tab.select", "close"]);
});


test("a tab.new Herdr refuses keeps the popup open with Herdr's words, and places nothing", () => {
  const host = exitsHost({ refuse: ["tab.new"] });
  const exits = popupExits(host);
  assert.equal(exits.toTab(FILE, "s1"), null);
  exits.close();
  assert.deepEqual(names(host), ["notify", "close"]);
});

test("keep beside splits the conversation, then closes the popup; with no conversation pane it stays and says so", () => {
  const host = exitsHost();
  assert.equal(popupExits(host).keepBeside({ file: FILE, space: "s1", conversation: "p1" }, FILE), "kept");
  assert.deepEqual(names(host), ["pane.split", "close"]);
  const gone = exitsHost();
  assert.equal(popupExits(gone).keepBeside({ file: FILE, space: "s1", conversation: "p7" }, FILE), "gone");
  assert.deepEqual(names(gone), ["notify"]);
});

test("a split Herdr refuses keeps the popup and says so, but tells the conversation pane is not gone", () => {
  const host = exitsHost({ refuse: ["pane.split"] });
  assert.equal(popupExits(host).keepBeside({ file: FILE, space: "s1", conversation: "p1" }, FILE), "refused");
  assert.deepEqual(names(host), ["notify"]);
});

test("a popup Herdr refuses is told with Herdr's words under the popup's title", () => {
  assert.deepEqual(popupFailedNotice(new Error("overlay refused"), (key) => key), { title: "alerts.popupFailedTitle", body: "overlay refused", level: "warning" });
});

test("a new tab spaces() lists at once is placed in the click: the popup closes with no task left to cancel", () => {
  const host = exitsHost();
  assert.equal(popupExits(host).toTab(FILE, "s1"), null);
  assert.deepEqual(host.events, [
    ["tab.new", host.events[0][1]], ["tab.move", { id: "t9", index: 2 }], ["tab.select", { id: "t9" }], ["close"],
  ]);
});

for (const failure of ["tab.move", "tab.select", "never listed"]) {
  test(`a placing that failed (${failure}) makes one tab: the popup is closed, and the next popup starts with nothing left over`, async () => {
    const host = exitsHost(failure === "never listed" ? { never: true } : { refuse: [failure], lag: 1 });
    await popupExits(host).toTab(FILE, "s1")?.(instantly);
    assert.deepEqual(names(host).filter((name) => name !== "tab.move").slice(-2), ["notify", "close"]);
    assert.equal(names(host).filter((name) => name === "tab.new").length, 1, names(host).join());
  });
}

test("a popup that goes while its new tab is being placed (a click beside it, the next popup) places the tab as it goes", async () => {
  const host = exitsHost({ lag: 2 });
  const exits = popupExits(host);
  assert.equal(typeof exits.toTab(FILE, "s1"), "function");
  await exits.closed(instantly);
  assert.deepEqual(host.events.slice(1), [["tab.move", { id: "t9", index: 2 }], ["tab.select", { id: "t9" }]]);
});

test("a popup that goes while its new tab is not listed yet looks for it only for the time it has, then says so", async () => {
  const host = exitsHost({ never: true });
  const exits = popupExits(host);
  exits.toTab(FILE, "s1");
  let waited = 0;
  await exits.closed(async (ms) => { waited += ms; });
  assert.deepEqual(names(host), ["tab.new", "notify"]);
  assert.ok(waited > 0 && waited <= 250, String(waited));
});

test("the placing task finds the tab placed as the popup went, and neither closes nor warns", async () => {
  const host = exitsHost({ lag: 1 });
  const exits = popupExits(host);
  const placing = exits.toTab(FILE, "s1");
  await exits.closed(instantly);
  await placing(instantly);
  assert.ok(!names(host).includes("close") && !names(host).includes("notify"), names(host).join());
});

test("a popup that goes with nothing being placed places nothing", async () => {
  const placed = exitsHost();
  const exits = popupExits(placed);
  exits.toTab(FILE, "s1");
  await exits.closed(instantly);
  assert.deepEqual(names(placed), ["tab.new", "tab.move", "tab.select", "close"]);
  const failed = exitsHost({ refuse: ["tab.move"] });
  const after = popupExits(failed);
  after.toTab(FILE, "s1");
  await after.closed(instantly);
  assert.deepEqual(names(failed), ["tab.new", "notify", "close"]);
  const idle = exitsHost();
  await popupExits(idle).closed(instantly);
  assert.deepEqual(names(idle), []);
});

// A sleep the test wakes by hand, so the placing task and closed() wake in the order a test picks.
function sleeper() {
  const waiting = [];
  const sleep = () => new Promise((wake) => waiting.push(wake));
  const wakeAll = async () => {
    for (const wake of waiting.splice(0)) wake();
    await new Promise((settle) => setTimeout(settle, 0));
  };
  return { sleep, wakeAll, waiting };
}

for (const first of ["closed()", "the placing task"]) {
  test(`once closed() takes the placing over, the tab is moved and shown once, whichever wakes first (${first})`, async () => {
    const host = exitsHost({ never: true });
    const exits = popupExits(host);
    const task = sleeper();
    const closing = sleeper();
    const placing = exits.toTab(FILE, "s1")(task.sleep);
    await new Promise((settle) => setTimeout(settle, 0));
    const goes = exits.closed(closing.sleep);
    await new Promise((settle) => setTimeout(settle, 0));
    assert.equal(task.waiting.length, 1);
    assert.equal(closing.waiting.length, 1);
    host.opts.never = false;
    const order = first === "closed()" ? [closing, task] : [task, closing];
    await order[0].wakeAll();
    await order[1].wakeAll();
    await Promise.all([placing, goes]);
    assert.equal(names(host).filter((name) => name === "tab.move").length, 1, names(host).join());
    assert.equal(names(host).filter((name) => name === "tab.select").length, 1, names(host).join());
    // Nothing runs after the tab is shown, so a tab the user picks next stays picked.
    assert.equal(names(host).at(-1), "tab.select", names(host).join());
    assert.ok(!names(host).includes("notify") && !names(host).includes("close"), names(host).join());
  });
}


// The tab the user is on, for a host's focused(): tab.select shows the tab it names, and pick()
// stands for the user picking a tab.
function showing(host, tab = "t1") {
  let shown = { space: "s1", tab };
  host.focused = () => shown;
  const run = host.run;
  host.run = (command, args) => {
    run(command, args);
    if (command === "tab.select") shown = { space: "s1", tab: args.id };
  };
  return { pick: (picked) => { shown = picked ? { space: "s1", tab: picked } : null; }, shown: () => shown?.tab ?? null };
}

for (const first of ["closed()", "the placing task"]) {
  for (const picked of ["t2", null]) {
    test(`a tab the user picks after the popup went stays picked: closed() moves and shows nothing and says so once (${first} wakes first, picked ${picked})`, async () => {
      const host = exitsHost({ never: true });
      const user = showing(host);
      const exits = popupExits(host);
      const task = sleeper();
      const closing = sleeper();
      const placing = exits.toTab(FILE, "s1")(task.sleep);
      await new Promise((settle) => setTimeout(settle, 0));
      const goes = exits.closed(closing.sleep);
      await new Promise((settle) => setTimeout(settle, 0));
      host.opts.never = false;
      // The user picks a tab before closed() wakes; with the placing task first, after that
      // task woke and stopped.
      if (first === "closed()") {
        user.pick(picked);
        await closing.wakeAll();
        await task.wakeAll();
      } else {
        await task.wakeAll();
        assert.deepEqual(names(host), ["tab.new"]);
        user.pick(picked);
        await closing.wakeAll();
      }
      await Promise.all([placing, goes]);
      assert.deepEqual(names(host), ["tab.new", "notify"]);
      assert.equal(user.shown(), picked);
    });
  }
}

test("a tab the user picks between closed()'s tab.move and tab.select stays picked: no tab.select, one notification", async () => {
  const host = exitsHost({ lag: 1 });
  const user = showing(host);
  const run = host.run;
  host.run = (command, args) => {
    run(command, args);
    if (command === "tab.move") user.pick("t2");
  };
  const exits = popupExits(host);
  exits.toTab(FILE, "s1");
  await exits.closed(instantly);
  assert.deepEqual(names(host), ["tab.new", "tab.move", "notify"]);
  assert.equal(user.shown(), "t2");
});

test("closed() still places the tab when the user stayed on the clicked tab", async () => {
  const host = exitsHost({ lag: 1 });
  const user = showing(host);
  const exits = popupExits(host);
  exits.toTab(FILE, "s1");
  await exits.closed(instantly);
  assert.deepEqual(names(host), ["tab.new", "tab.move", "tab.select"]);
  assert.equal(user.shown(), "t9");
});

test("while the popup is open, its placing does not look at the shown tab: in the click and in the task the tab is placed", async () => {
  const inClick = exitsHost();
  const clickUser = showing(inClick);
  const run = inClick.run;
  inClick.run = (command, args) => {
    run(command, args);
    if (command === "tab.new") clickUser.pick("t2");
  };
  assert.equal(popupExits(inClick).toTab(FILE, "s1"), null);
  assert.deepEqual(names(inClick), ["tab.new", "tab.move", "tab.select", "close"]);
  const inTask = exitsHost({ lag: 1 });
  const taskUser = showing(inTask);
  const placing = popupExits(inTask).toTab(FILE, "s1");
  taskUser.pick("t2");
  await placing(instantly);
  assert.deepEqual(names(inTask), ["tab.new", "tab.move", "tab.select", "close"]);
});
