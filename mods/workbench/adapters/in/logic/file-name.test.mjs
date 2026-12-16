// node --test: the name dialog's decisions (file-name.js): what it opens with, and what a
// confirm does with each answer of file-ops.js, through a stand-in runner. The operations on
// real files are file-ops.test.mjs's.
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { NAME_USES, FILES_CHANGED, nameJob, titleKey, startField, proposeField, confirmName, failureText } from "./file-name.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en");
const ko = translator("ko");

// A runner that answers every command with `answer` (an object, or an Error to reject with),
// and keeps the calls.
function runner(answer) {
  const calls = [];
  const run = async (command, args, opts) => {
    calls.push({ command, args, opts });
    if (answer instanceof Error) throw answer;
    return { code: 0, stdout: "", stderr: "", ...answer };
  };
  return { run, calls };
}
function announcer() {
  const events = [];
  return { announce: (e) => events.push(e), events };
}

test("nameJob takes the four uses with an absolute path, and refuses the rest before opening", () => {
  assert.deepEqual([...NAME_USES].sort(), ["duplicate", "newFile", "newFolder", "rename"]);
  assert.deepEqual(nameJob({ use: "rename", path: "/w/a.txt" }), { use: "rename", path: "/w/a.txt", on: null, folder: false });
  assert.deepEqual(nameJob({ use: "newFile", path: "/w/src/", on: "box", folder: true }), { use: "newFile", path: "/w/src", on: "box", folder: false });
  assert.equal(nameJob({ use: "delete", path: "/w/a.txt" }), null);
  assert.equal(nameJob({ use: undefined, path: "/w/a.txt" }), null);
  assert.equal(nameJob({ use: "rename", path: "w/a.txt" }), null);
  assert.equal(nameJob({ use: "rename", path: "/" }), null);
  assert.equal(nameJob({ use: "duplicate", path: "/" }), null);
  assert.ok(nameJob({ use: "newFolder", path: "/" }));
  assert.equal(nameJob({ use: "rename", path: "/w/a", on: "" }), null);
  assert.equal(nameJob({ use: "rename", path: "/w/a", folder: "yes" }), null);
});

test("each use has its title in both languages", () => {
  assert.deepEqual(NAME_USES.map((use) => en(titleKey(use))), ["New File", "New Directory", "Rename", "Duplicate"]);
  for (const use of NAME_USES) assert.notEqual(ko(titleKey(use)), titleKey(use), use);
});

test("rename opens with the name, selected up to the extension; a new entry opens empty", () => {
  const field = (job) => startField(nameJob(job));
  assert.deepEqual(field({ use: "rename", path: "/w/report.test.mjs" }), { value: "report.test.mjs", range: { start: 0, end: 11 } });
  assert.deepEqual(field({ use: "rename", path: "/w/.env" }), { value: ".env", range: { start: 0, end: 4 } });
  assert.deepEqual(field({ use: "rename", path: "/w/v1.2", folder: true }), { value: "v1.2", range: { start: 0, end: 4 } });
  assert.deepEqual(field({ use: "newFile", path: "/w" }), { value: "", range: { start: 0, end: 0 } });
  assert.deepEqual(field({ use: "newFolder", path: "/w" }), { value: "", range: { start: 0, end: 0 } });
});

test("duplicate proposes copyName's free name, selected up to the extension", async () => {
  const job = nameJob({ use: "duplicate", path: "/w/notes.md", on: "box" });
  // copyName's survey answer: the source is a file, then the names its folder holds.
  const { run, calls } = runner({ stdout: "f\nnotes.md\nnotes 2.md\n" });
  assert.deepEqual(await proposeField(run, job), { field: { value: "notes 3.md", range: { start: 0, end: 7 } } });
  assert.equal(calls.length, 1);
});

test("duplicate falls back to the entry's own name and says why when no name can be proposed", async () => {
  const job = nameJob({ use: "duplicate", path: "/w/notes.md", on: "box" });
  const r = await proposeField(runner(new Error("machine box is not connected")).run, job);
  assert.deepEqual(r.field, { value: "notes.md", range: { start: 0, end: 5 } });
  assert.equal(r.failure.reason, "unreachable");
  assert.equal(failureText(en, r.failure), "The machine is out of reach.");
});

test("an unusable name is shown under the field and runs nothing", async () => {
  const job = nameJob({ use: "newFile", path: "/w" });
  for (const name of ["", ".", "..", "a/b"]) {
    const { run, calls } = runner({});
    const { announce, events } = announcer();
    const r = await confirmName(run, job, name, announce);
    assert.equal(r.close, false, name);
    assert.equal(failureText(en, r.field), "This name can't be used.", name);
    assert.equal(r.line, undefined, name);
    assert.equal(calls.length, 0, name);
    assert.equal(events.length, 0, name);
  }
});

test("a taken name keeps the dialog open with the words under the field, and announces nothing", async () => {
  const { run, calls } = runner({ code: 17 });
  const { announce, events } = announcer();
  const r = await confirmName(run, nameJob({ use: "newFile", path: "/w" }), "a.txt", announce);
  assert.equal(r.close, false);
  assert.equal(failureText(en, r.field), "'a.txt' already exists.");
  assert.equal(failureText(ko, r.field), "'a.txt' 항목이 이미 있습니다.");
  assert.equal(r.line, undefined);
  assert.equal(calls.length, 1);
  assert.equal(events.length, 0);
});

test("any other failure is the dialog's error line", async () => {
  const job = nameJob({ use: "rename", path: "/w/a.txt" });
  const cases = [
    [{ code: 3 }, "The file is no longer there."],
    [{ code: 4 }, "No permission."],
    [{ code: 1, stderr: "mv: disk full\nmore" }, "Failed: mv: disk full"],
    [new Error("exec failed"), "The machine is out of reach."],
  ];
  for (const [answer, words] of cases) {
    const { announce, events } = announcer();
    const r = await confirmName(runner(answer).run, job, "b.txt", announce);
    assert.equal(r.close, false, words);
    assert.equal(r.field, undefined, words);
    assert.equal(failureText(en, r.line), words);
    assert.equal(events.length, 0, words);
  }
});

test("a success announces files-changed once, with the folder and the new path, and closes", async () => {
  const cases = [
    [{ use: "newFile", path: "/w/src", on: "box" }, "a.txt", { folder: "/w/src", path: "/w/src/a.txt", on: "box" }],
    [{ use: "newFolder", path: "/" }, "tmp2", { folder: "/", path: "/tmp2", on: null }],
    [{ use: "rename", path: "/w/src/a.txt" }, "b.txt", { folder: "/w/src", path: "/w/src/b.txt", on: null }],
    [{ use: "duplicate", path: "/w/src/lib", folder: true }, "lib 2", { folder: "/w/src", path: "/w/src/lib 2", on: null }],
  ];
  for (const [props, name, want] of cases) {
    const { run, calls } = runner({ code: 0 });
    const { announce, events } = announcer();
    const r = await confirmName(run, nameJob(props), name, announce);
    assert.deepEqual(r, { close: true, path: want.path }, props.use);
    assert.deepEqual(events, [{ type: FILES_CHANGED, on: want.on, folder: want.folder, path: want.path }], props.use);
    assert.equal(calls.length, 1, props.use);
  }
  assert.equal(FILES_CHANGED, "files-changed");
});
