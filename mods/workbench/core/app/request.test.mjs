// node --test: reading the request open-beside.js leaves for a showing viewer, without Herdr.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync, utimesSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { REQUEST_FILE, answerFile, requestFrom, takeRequest, CLEAR_ANSWERS, openingOf, OPEN_HOWS } from "./request.js";

const NOW = 1_800_000_000_000;
const AT = NOW / 1000;
// A request as open-beside.js writes it: a preview with no line, kept as the sent conversation,
// unless the test says otherwise.
const text = (request) => JSON.stringify({ how: "preview", remember: true, ...request });
const PREVIEW = { how: "preview", line: null, column: null, remember: true };
const fresh = { answered: null, now: NOW };

test("a request names the file to show and the id to answer with", () => {
  const request = requestFrom(text({ id: "1800000000-4242", file: "/work/notes/plan.md", at: AT }), fresh);
  assert.deepEqual(request, { id: "1800000000-4242", file: "/work/notes/plan.md", conversation: null, ...PREVIEW });
});

test("a request names the conversation pane that sent the file", () => {
  const request = requestFrom(text({ id: "a1", file: "/a.md", at: AT, conversation: "p23db72f7" }), fresh);
  assert.deepEqual(request, { id: "a1", file: "/a.md", conversation: "p23db72f7", ...PREVIEW });
  const remote = requestFrom(text({ id: "a1", file: "/a.md", at: AT, conversation: "mini/p7" }), fresh);
  assert.equal(remote.conversation, "mini/p7");
});

test("a request without a usable conversation is still taken, with no conversation", () => {
  for (const conversation of [undefined, null, "", 7, true, { pane: "p1" }, ["p1"]]) {
    const request = requestFrom(text({ id: "a1", file: "/a.md", at: AT, conversation }), fresh);
    assert.deepEqual(request, { id: "a1", file: "/a.md", conversation: null, ...PREVIEW }, String(conversation));
  }
});

test("a request says how the editor pane opens the file and where the cursor goes", () => {
  const pinned = requestFrom(text({ id: "a1", file: "/src/app.ts", at: AT, how: "pin", line: 42, column: 7 }), fresh);
  assert.deepEqual(pinned, { id: "a1", file: "/src/app.ts", conversation: null, how: "pin", line: 42, column: 7, remember: true });
  const line = requestFrom(text({ id: "a1", file: "/src/app.ts", at: AT, line: 42 }), fresh);
  assert.deepEqual([line.how, line.line, line.column], ["preview", 42, null]);
  const none = requestFrom(text({ id: "a1", file: "/src/app.ts", at: AT, line: null, column: null }), fresh);
  assert.deepEqual([none.line, none.column], [null, null]);
});

test("a request with an unknown way of opening, or none, is refused", () => {
  assert.deepEqual(OPEN_HOWS, ["preview", "pin"]);
  for (const how of [undefined, null, "", "Preview", "popup", "beside", "tab", 1, true, ["pin"]]) {
    assert.equal(requestFrom(text({ id: "a1", file: "/a.md", at: AT, how }), fresh), null, String(how));
  }
});

test("a request whose line or column is no whole number of 1 or more is refused", () => {
  for (const bad of [0, -3, 1.5, "42", true, [42], {}]) {
    assert.equal(requestFrom(text({ id: "a1", file: "/a.md", at: AT, line: bad }), fresh), null, `line ${JSON.stringify(bad)}`);
    assert.equal(requestFrom(text({ id: "a1", file: "/a.md", at: AT, line: 3, column: bad }), fresh), null, `column ${JSON.stringify(bad)}`);
  }
  // A column says where on a line: without one it is refused too.
  assert.equal(requestFrom(text({ id: "a1", file: "/a.md", at: AT, column: 7 }), fresh), null);
});

test("a request says whether its conversation is kept, and one that does not say so is refused", () => {
  const kept = requestFrom(text({ id: "a1", file: "/a.md", at: AT, conversation: "p1", remember: false }), fresh);
  assert.deepEqual([kept.conversation, kept.remember], ["p1", false]);
  for (const remember of [undefined, null, "true", 1]) {
    assert.equal(requestFrom(text({ id: "a1", file: "/a.md", at: AT, remember }), fresh), null, String(remember));
  }
});

test("an opening is checked the same way before a request is written", () => {
  assert.deepEqual(openingOf({ how: "pin", line: 42, column: 7 }), { how: "pin", line: 42, column: 7 });
  assert.deepEqual(openingOf({ how: "preview" }), { how: "preview", line: null, column: null });
  assert.deepEqual(openingOf({ how: "preview", line: 9 }), { how: "preview", line: 9, column: null });
  for (const bad of [{ how: "tab" }, {}, { how: "pin", line: 0 }, { how: "pin", line: 2.5 }, { how: "pin", line: 1, column: -1 }, { how: "pin", column: 4 }]) {
    assert.throws(() => openingOf(bad), Error, JSON.stringify(bad));
  }
});

test("the request and the answer have fixed names in the data folder", () => {
  assert.equal(REQUEST_FILE, "request.json");
  assert.equal(answerFile("1800000000-4242"), "answer-1800000000-4242");
});

test("a path with spaces, quotes, a backslash and Korean comes through intact", () => {
  const file = '/work/내 문서/it\'s "final" a\\b 계획.md';
  assert.equal(requestFrom(text({ id: "a1", file, at: AT }), fresh).file, file);
});

test("no request file means there is nothing to take", () => {
  assert.equal(requestFrom(null, fresh), null);
  assert.equal(requestFrom(undefined, fresh), null);
  assert.equal(requestFrom("", fresh), null);
});

test("a broken request is ignored", () => {
  for (const broken of ['{"id":"a1","file":"/a.md"', "not json", "null", "[]", '"text"', "7"]) {
    assert.equal(requestFrom(broken, fresh), null, broken);
  }
});

test("a request without a usable id is ignored", () => {
  for (const id of [undefined, null, "", 7, "../escape", "a/b", "a b", "a.b"]) {
    assert.equal(requestFrom(text({ id, file: "/a.md", at: AT }), fresh), null, String(id));
  }
});

test("a request without an absolute file path is ignored", () => {
  for (const file of [undefined, null, "", 7, "notes/plan.md", "~/plan.md"]) {
    assert.equal(requestFrom(text({ id: "a1", file, at: AT }), fresh), null, String(file));
  }
});

test("a request this viewer already answered is not taken again", () => {
  const same = text({ id: "a1", file: "/a.md", at: AT });
  assert.equal(requestFrom(same, { answered: "a1", now: NOW }), null);
  assert.deepEqual(requestFrom(same, { answered: "a0", now: NOW }), { id: "a1", file: "/a.md", conversation: null, ...PREVIEW });
});

test("a request nobody is waiting on any more is ignored", () => {
  const at = (seconds) => requestFrom(text({ id: "a1", file: "/a.md", at: AT - seconds }), fresh);
  assert.notEqual(at(0), null);
  assert.notEqual(at(5), null);
  assert.equal(at(6), null);
  assert.equal(at(3600), null);
});

test("a request stamped slightly ahead of the viewer's clock is still taken, a far one is not", () => {
  const at = (seconds) => requestFrom(text({ id: "a1", file: "/a.md", at: AT + seconds }), fresh);
  assert.notEqual(at(1), null);
  assert.equal(at(3600), null);
});

test("a request without a time is ignored", () => {
  assert.equal(requestFrom(text({ id: "a1", file: "/a.md", conversation: null, ...PREVIEW }), fresh), null);
  assert.equal(requestFrom(text({ id: "a1", file: "/a.md", at: "soon" }), fresh), null);
});

// Spaces as spaces() gives them: two of this Mac's, bare, and a
// remote one with its `<machine>/` prefix. A viewer's space value is the id without it.
const HERE = "spfcbfd8b278fa8d8e02972c005e05b6ea";
const OTHER_HERE = "sp9f0a3f5d62c03718f911c1c8acd35d53";
const REMOTE = "spa386c8aedeec27b60120366586cddf4b";
const SPACES = [
  { id: HERE, machine: null, name: "work", tabs: [] },
  { id: OTHER_HERE, machine: null, name: "home", tabs: [] },
  { id: `mac-box/${REMOTE}`, machine: "mac-box", name: "studio", tabs: [] },
];
const asked = (space) => text({ id: "a1", file: "/a.md", at: AT, ...(space === undefined ? {} : { space }) });
const viewerIn = (space) => ({ ...fresh, space, spaces: SPACES });
const TAKEN = { id: "a1", file: "/a.md", conversation: null, ...PREVIEW };

test("a viewer takes a request for its own space and leaves one for another space", () => {
  assert.deepEqual(requestFrom(asked(HERE), viewerIn(HERE)), TAKEN);
  assert.deepEqual(requestFrom(asked(REMOTE), viewerIn(REMOTE)), TAKEN);
  assert.equal(requestFrom(asked(OTHER_HERE), viewerIn(HERE)), null);
  assert.equal(requestFrom(asked(HERE), viewerIn(REMOTE)), null);
  assert.equal(requestFrom(asked(REMOTE), viewerIn(HERE)), null);
});

test("a request without a space value is for this Mac, so a remote space's viewer leaves it", () => {
  assert.deepEqual(requestFrom(asked(undefined), viewerIn(HERE)), TAKEN);
  assert.deepEqual(requestFrom(asked(null), viewerIn(HERE)), TAKEN);
  assert.deepEqual(requestFrom(asked(undefined), viewerIn(null)), TAKEN);
  assert.equal(requestFrom(asked(undefined), viewerIn(REMOTE)), null);
});

test("a viewer opened without a space value is on this Mac, so it leaves a remote space's request", () => {
  assert.deepEqual(requestFrom(asked(HERE), viewerIn(null)), TAKEN);
  assert.deepEqual(requestFrom(asked(HERE), viewerIn(undefined)), TAKEN);
  assert.equal(requestFrom(asked(REMOTE), viewerIn(null)), null);
});

test("a viewer whose space is not listed yet leaves a request without a space value", () => {
  // As after a restart, before Herdr lists a remote space: the viewer's space may be another
  // machine's, so a request for this Mac is not its to take.
  const UNLISTED = "sp0d6a4b1e9c7f2a3b5d8e0f1a2b3c4d5e";
  assert.equal(requestFrom(asked(undefined), viewerIn(UNLISTED)), null);
  assert.equal(requestFrom(asked(null), viewerIn(UNLISTED)), null);
  // A request for its own space is still its own.
  assert.deepEqual(requestFrom(asked(UNLISTED), viewerIn(UNLISTED)), TAKEN);
});

// A Files press in a remote space sends the request; the space leaves spaces() before an
// editor pane on this Mac reads it. That pane would read this Mac's file of the same path.
test("a request for a space no longer listed is left by a viewer on this Mac", () => {
  const GONE = "sp7c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f";
  assert.equal(requestFrom(asked(GONE), viewerIn(null)), null);
  assert.equal(requestFrom(asked(GONE), viewerIn(undefined)), null);
  assert.equal(requestFrom(asked(GONE), viewerIn(HERE)), null);
  assert.equal(requestFrom(asked(GONE), viewerIn(REMOTE)), null);
});

test("a request whose space value is no text is ignored", () => {
  for (const space of [7, {}, ["x"]]) assert.equal(requestFrom(asked(space), viewerIn(HERE)), null, String(space));
});

test("a request for a Herdr tab is taken only by a viewer showing that tab", () => {
  const forTab = (tab) => text({ id: "a1", file: "/a.md", at: AT, ...(tab === undefined ? {} : { tab }) });
  assert.deepEqual(requestFrom(forTab("t1"), { ...fresh, tab: "t1" }), TAKEN);
  assert.equal(requestFrom(forTab("t1"), { ...fresh, tab: "t2" }), null);
  // A viewer that names no shown tab, or a caller that gives none, leaves it too.
  assert.equal(requestFrom(forTab("t1"), { ...fresh, tab: null }), null);
  assert.equal(requestFrom(forTab("t1"), fresh), null);
  // A request with no tab (a layout's terminal block) is any viewer's.
  for (const tab of [undefined, null, ""]) assert.deepEqual(requestFrom(forTab(tab), { ...fresh, tab: "t2" }), TAKEN, String(tab));
  for (const tab of [7, {}, ["t1"]]) assert.equal(requestFrom(forTab(tab), { ...fresh, tab: "t1" }), null, JSON.stringify(tab));
});

test("a viewer of another tab leaves the request unanswered, for the asker to open elsewhere", async () => {
  const data = folder({ "/data/request.json": text({ id: "a1", file: "/a.md", at: AT, tab: "t1" }) });
  assert.equal(await takeRequest(data.files, { ...here, tab: "t2" }), null);
  assert.equal(data.held.has("/data/answer-a1"), false);
  assert.deepEqual(await takeRequest(data.files, { ...here, tab: "t1" }), TAKEN);
  assert.ok(data.held.has("/data/answer-a1"));
});

test("a viewer takes its own space's request from the data folder, and leaves another's unanswered", async () => {
  const data = folder({ "/data/request.json": asked(HERE) });
  assert.equal(await takeRequest(data.files, { ...here, space: REMOTE, spaces: SPACES }), null);
  assert.equal(data.held.has("/data/answer-a1"), false);
  assert.deepEqual(await takeRequest(data.files, { ...here, space: HERE, spaces: SPACES }), TAKEN);
  assert.ok(data.held.has("/data/answer-a1"));
});

// A data folder in memory. `create` refuses a name that is taken, as the real one does.
function folder(files = {}) {
  const held = new Map(Object.entries(files));
  return {
    held,
    files: {
      read: async (path) => (held.has(path) ? held.get(path) : null),
      create: async (path, text) => {
        if (held.has(path)) throw new Error("exists");
        held.set(path, text);
      },
    },
  };
}
const waiting = (id = "a1", file = "/a.md") => folder({ "/data/request.json": text({ id, file, at: AT }) });
const here = { folder: "/data", answered: null, now: NOW };

test("a viewer that takes a request leaves the answer the asker waits for", async () => {
  const data = waiting();
  assert.deepEqual(await takeRequest(data.files, here), { id: "a1", file: "/a.md", conversation: null, ...PREVIEW });
  assert.ok(data.held.has("/data/answer-a1"));
});

test("of two viewers showing in one tab, only the first takes the request", async () => {
  const data = waiting();
  const taken = [await takeRequest(data.files, here), await takeRequest(data.files, here)];
  assert.deepEqual(taken, [{ id: "a1", file: "/a.md", conversation: null, ...PREVIEW }, null]);
});

test("a request the asker has already closed is not taken", async () => {
  const data = waiting();
  data.held.set("/data/answer-a1", "");
  assert.equal(await takeRequest(data.files, here), null);
});

test("with no request, or one that cannot be read, nothing is taken and no answer is left", async () => {
  const empty = folder();
  assert.equal(await takeRequest(empty.files, here), null);
  const failing = { read: async () => { throw new Error("denied"); }, create: empty.files.create };
  assert.equal(await takeRequest(failing, here), null);
  assert.equal(empty.held.size, 0);
});

test("a request already answered by this viewer leaves no second answer", async () => {
  const data = waiting();
  assert.equal(await takeRequest(data.files, { ...here, answered: "a1" }), null);
  assert.equal(data.held.has("/data/answer-a1"), false);
});

test("answers older than a minute are cleared before a request; newer ones and other files stay", () => {
  const folder = tempDir("side-viewer-answers-");
  const old = Date.now() / 1000 - 120;
  for (const name of ["answer-1-old", "request.json", "handoff-1"]) {
    writeFileSync(join(folder, name), "x");
    utimesSync(join(folder, name), old, old);
  }
  writeFileSync(join(folder, "answer-2-new"), "x");
  const run = spawnSync("/bin/sh", ["-c", CLEAR_ANSWERS, "sh", folder]);
  assert.equal(run.status, 0);
  assert.deepEqual(readdirSync(folder).sort(), ["answer-2-new", "handoff-1", "request.json"]);
});

test("clearing answers in a folder that is not there still exits 0", () => {
  const run = spawnSync("/bin/sh", ["-c", CLEAR_ANSWERS, "sh", join(tmpdir(), "side-viewer-no-such-folder")]);
  assert.equal(run.status, 0);
});
