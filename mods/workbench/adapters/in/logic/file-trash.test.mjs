// node --test: the Move to Trash dialog's decisions (file-trash.js), with a move that only notes
// what it is asked: nothing is ever moved to the Trash here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TRASH_INPUTS, trashJob, trashPress, confirmTrash, failureText } from "./file-trash.js";
import { changedAt } from "./files-tree.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en");
const ko = translator("ko");

function mover(answer) {
  const moved = [];
  const move = async (path) => {
    moved.push(path);
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { move, moved };
}

test("the job: an absolute path to an entry, its name, whether it is a folder", () => {
  assert.deepEqual(trashJob({ path: "/r/src/a.js" }), { path: "/r/src/a.js", folder: false, name: "a.js" });
  assert.deepEqual(trashJob({ path: "/r/src/", folder: true }), { path: "/r/src", folder: true, name: "src" });
  assert.deepEqual(trashJob({ path: "/r/-rf" }), { path: "/r/-rf", folder: false, name: "-rf" });
  for (const props of [{ path: "a.js" }, { path: "/" }, { path: "//" }, { path: "/r/a\0" }, { path: "" }, {}, { path: "/r/a", folder: "yes" }]) {
    assert.equal(trashJob(props), null, JSON.stringify(props));
  }
  assert.equal(trashJob(), null);
});

test("Cancel and Esc close the dialog; the button and Enter move", () => {
  assert.equal(trashPress("cancel"), "close");
  assert.equal(trashPress("escape"), "close");
  assert.equal(trashPress("confirm"), "run");
  assert.equal(trashPress("enter"), "run");
  assert.deepEqual([...TRASH_INPUTS].sort(), ["cancel", "confirm", "enter", "escape"]);
});

test("an Enter held down from the menu that opened the dialog moves nothing; a new press does, and a held Esc still closes", () => {
  assert.equal(trashPress("enter", { held: true }), "none");
  assert.equal(trashPress("enter", { held: false }), "run");
  assert.equal(trashPress("escape", { held: true }), "close");
});

test("while a move runs, no input closes the dialog or moves again", () => {
  for (const input of TRASH_INPUTS) assert.equal(trashPress(input, { waiting: true }), "none", input);
});

test("an input the dialog doesn't know throws", () => {
  for (const input of ["delete", "outside", "", null, undefined]) assert.throws(() => trashPress(input), TypeError, String(input));
});

test("a move that works closes the dialog and announces files-changed once, for the Files panel to read the folder", async () => {
  const { move, moved } = mover({ ok: true });
  const events = [];
  const job = trashJob({ path: "/r/src/a.js" });
  assert.deepEqual(await confirmTrash(move, job, (e) => events.push(e)), { close: true });
  assert.deepEqual(moved, ["/r/src/a.js"]);
  assert.deepEqual(events, [{ type: "files-changed", on: null, folder: "/r/src", path: "/r/src/a.js" }]);
  assert.deepEqual(changedAt(events[0], { root: "/r", on: null }), { path: "src/a.js", open: ["src"] }, "the panel showing /r takes it");
  const top = [];
  await confirmTrash(move, trashJob({ path: "/r/top.md" }), (e) => top.push(e));
  assert.ok(changedAt(top[0], { root: "/r", on: null }), "an entry right under the panel's folder too");
});

test("a move that fails keeps the dialog open with the failure as its line, and announces nothing", async () => {
  const job = trashJob({ path: "/r/a.js" });
  for (const answer of [{ ok: false, reason: "noTrash" }, { ok: false, reason: "failed", detail: "trash: /r/a.js: Operation not permitted" }, { ok: false, reason: "unstarted", detail: "16 execs are running already" }]) {
    const { move } = mover(answer);
    const events = [];
    const r = await confirmTrash(move, job, (e) => events.push(e));
    assert.equal(r.close, false);
    assert.deepEqual(r.line, { reason: answer.reason, ...(answer.detail ? { detail: answer.detail } : {}) });
    assert.deepEqual(events, []);
  }
  const { move } = mover(new Error("boom"));
  assert.deepEqual(await confirmTrash(move, job, () => assert.fail("announced")), { close: false, line: { reason: "failed", detail: "boom" } });
});

test("the failure in words: no trash says what is needed, the rest what trash or exec said", () => {
  assert.equal(failureText(en, { reason: "noTrash" }), en("files.fail.noTrash"));
  assert.match(failureText(ko, { reason: "noTrash" }), /macOS 15/);
  assert.equal(failureText(en, { reason: "failed", detail: "trash: /r/a.js: Operation not permitted" }), "Failed: trash: /r/a.js: Operation not permitted");
  assert.equal(failureText(ko, { reason: "unstarted", detail: "16 execs are running already" }), "실패했습니다: 16 execs are running already");
});

test("a file that is gone or may not be moved reads as the file actions' own words, without trash's log", () => {
  assert.equal(failureText(en, { reason: "missing" }), en("files.fail.missing"));
  assert.equal(failureText(ko, { reason: "denied" }), ko("files.fail.denied"));
  assert.equal(failureText(en, { reason: "denied", detail: "trash[1:2] # Error" }), en("files.fail.denied"));
});
