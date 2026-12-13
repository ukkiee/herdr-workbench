import { test } from "node:test";
import assert from "node:assert/strict";
import { noEdits, typed, unsaved, shownText, saveOf, saved, unwritten, overtaken, diskRead, barOf as barIn, statusOf as statusIn, discarded, overwritten, startSave, takeEdit, putEdit, checkboxToggled, writeFailed } from "./edit-state.js";
import { refusalFailureOf } from "../ports/write-refusal.js";
import { translator } from "../i18n/i18n.js";

const A = "/work/a.md";
// The header as a Korean system shows it; the English words have their own test at the end.
const ko = translator("ko");
const barOf = (edits, file) => barIn(edits, file, ko);
const statusOf = (edits, file) => statusIn(edits, file, ko);
// A save on this Mac that writeTextFile refused for a reason other than a change on disk, as
// the file access hands it on (file-access.js) and the viewer takes it.
const refused = (edits, file, error) => writeFailed(edits, file, refusalFailureOf(error), null);

test("a file with no edits is not unsaved and shows what is on disk", () => {
  const edits = noEdits();
  assert.equal(unsaved(edits, A), false);
  assert.equal(shownText(edits, A, "# A\n"), "# A\n");
});

test("typing something other than the disk text makes the file unsaved and shows the edit", () => {
  const edits = typed(noEdits(), A, "# A\n", "# A!\n");
  assert.equal(unsaved(edits, A), true);
  assert.equal(shownText(edits, A, "# A\n"), "# A!\n");
});

test("each file keeps its own edits, so coming back to a file brings its edits back", () => {
  const B = "/work/b.go";
  let edits = typed(noEdits(), A, "# A\n", "# A!\n");
  // Another file is shown and edited meanwhile.
  edits = typed(edits, B, "package b\n", "package bb\n");
  assert.equal(shownText(edits, B, "package b\n"), "package bb\n");
  assert.equal(unsaved(edits, A), true);
  assert.equal(shownText(edits, A, "# A\n"), "# A!\n");
  // A file never edited shows its disk text.
  assert.equal(unsaved(edits, "/work/c.md"), false);
  assert.equal(shownText(edits, "/work/c.md", "c"), "c");
});

test("saving a file with no edits does nothing", () => {
  assert.equal(saveOf(noEdits(), A), null);
  const reverted = typed(typed(noEdits(), A, "a", "ab"), A, "a", "a");
  assert.equal(saveOf(reverted, A), null);
  assert.equal(saveOf(noEdits(), null), null);
});

test("saving writes the edited text, expecting the disk text read before the edit", () => {
  let edits = typed(noEdits(), A, "one\n", "one!\n");
  edits = typed(edits, A, "one\n", "one!!\n");
  assert.deepEqual(saveOf(edits, A), { path: A, text: "one!!\n", expected: "one\n" });
});

test("a finished save leaves nothing unsaved, and the saved text is what is on disk", () => {
  const edits = typed(noEdits(), A, "one\n", "two\n");
  const after = saved(edits, A, "two\n");
  assert.equal(unsaved(after, A), false);
  assert.equal(saveOf(after, A), null);
  // Typing it back to the old text is now an edit against the saved text.
  const again = typed(after, A, "two\n", "one\n");
  assert.deepEqual(saveOf(again, A), { path: A, text: "one\n", expected: "two\n" });
});

test("typing that lands while a save is under way stays unsaved, against the saved text", () => {
  let edits = typed(noEdits(), A, "one\n", "two\n");
  edits = typed(edits, A, "one\n", "three\n");
  const after = saved(edits, A, "two\n");
  assert.equal(unsaved(after, A), true);
  assert.deepEqual(saveOf(after, A), { path: A, text: "three\n", expected: "two\n" });
});

// The disk holds "base"; "A" is being saved when the editor is typed back to "base". Once the
// save lands the disk holds "A", so the "base" the person typed last is an unsaved edit.
test("typing back to the text read before while a save is under way stays unsaved once the save lands", () => {
  let edits = typed(noEdits(), A, "base\n", "A\n");
  const start = startSave(edits, A);
  assert.deepEqual(start.write, { path: A, text: "A\n", expected: "base\n" });
  edits = typed(start.edits, A, "base\n", "base\n");
  assert.equal(unsaved(edits, A), true);
  assert.equal(shownText(edits, A, "base\n"), "base\n");
  edits = saved(edits, A, "A\n");
  assert.equal(unsaved(edits, A), true);
  assert.deepEqual(saveOf(edits, A), { path: A, text: "base\n", expected: "A\n" });
  // With no save under way, typing back to the disk text is no edit again.
  assert.equal(unsaved(typed(edits, A, "A\n", "A\n"), A), false);
});

test("a save that ends without writing leaves an edit typed back to the text read before as no edit", () => {
  let edits = startSave(typed(noEdits(), A, "base\n", "A\n"), A).edits;
  edits = typed(edits, A, "base\n", "base\n");
  const failed = writeFailed(unwritten(edits, A), A, { reason: "permission" }, null);
  assert.equal(unsaved(failed, A), false);
  // The disk changed meanwhile: the text typed back is not on disk, so it stays, under the conflict.
  const changed = overtaken(edits, A, "theirs\n");
  assert.deepEqual([unsaved(changed, A), changed[A].writing, barOf(changed, A).kind], [true, undefined, "conflict"]);
  // Other typing stays, under the failure, and typing back after it is no edit.
  let other = startSave(typed(noEdits(), A, "base\n", "A\n"), A).edits;
  other = typed(other, A, "base\n", "B\n");
  other = writeFailed(unwritten(other, A), A, { reason: "permission" }, null);
  assert.equal(statusOf(other, A).message, "쓰기 권한이 없습니다");
  assert.deepEqual(saveOf(other, A), { path: A, text: "B\n", expected: "base\n" });
  assert.equal(unsaved(typed(other, A, "base\n", "base\n"), A), false);
});

test("a save of one file leaves the edits of the others alone", () => {
  const B = "/work/b.go";
  let edits = typed(noEdits(), A, "a", "a!");
  edits = typed(edits, B, "b", "b!");
  const after = saved(edits, A, "a!");
  assert.equal(unsaved(after, B), true);
  assert.equal(shownText(after, B, "b"), "b!");
});

test("an unsaved file read again keeps its edits, and its save still expects the text read before the edit", () => {
  let edits = typed(noEdits(), A, "one\n", "one!\n");
  // The file changed on disk; the editor reports its text against the new read.
  assert.equal(shownText(edits, A, "changed\n"), "one!\n");
  edits = typed(edits, A, "changed\n", "one!!\n");
  assert.deepEqual(saveOf(edits, A), { path: A, text: "one!!\n", expected: "one\n" });
});

test("typing the text back to what is on disk leaves nothing unsaved", () => {
  let edits = typed(noEdits(), A, "# A\n", "# A!\n");
  edits = typed(edits, A, "# A\n", "# A\n");
  assert.equal(unsaved(edits, A), false);
  assert.equal(shownText(edits, A, "# A\n"), "# A\n");
});

test("a file with no edits that changed on disk is read again, as before", () => {
  const read = diskRead(noEdits(), A, "new\n");
  assert.equal(read.step, "show");
  assert.equal(unsaved(read.edits, A), false);
  assert.equal(barOf(read.edits, A), null);
  // A file without edits that is gone shows the plain notice: nothing to keep.
  assert.equal(diskRead(noEdits(), A, null).step, "show");
});

test("a file with edits that changed on disk keeps the edits on screen and raises the bar", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  const read = diskRead(edits, A, "theirs\n");
  assert.equal(read.step, "keep");
  assert.equal(unsaved(read.edits, A), true);
  assert.equal(shownText(read.edits, A, "theirs\n"), "mine\n");
  assert.deepEqual(barOf(read.edits, A), { kind: "conflict", message: "외부에서 바뀌었습니다" });
  // A save still expects the text the edit started from, so writeTextFile refuses it.
  assert.deepEqual(saveOf(read.edits, A), { path: A, text: "mine\n", expected: "one\n" });
});

test("a file with edits that is read again unchanged raises no bar", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  const read = diskRead(edits, A, "one\n");
  assert.equal(read.step, "keep");
  assert.equal(barOf(read.edits, A), null);
  assert.equal(unsaved(read.edits, A), true);
});

test("a file with edits that is deleted keeps the edits and says it is gone", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  const read = diskRead(edits, A, null);
  assert.equal(read.step, "keep");
  assert.equal(shownText(read.edits, A, "one\n"), "mine\n");
  assert.deepEqual(barOf(read.edits, A), { kind: "failed", message: "파일이 지워졌습니다" });
});

test("a file whose disk text comes back to what the edit started from drops the bar", () => {
  let edits = typed(noEdits(), A, "one\n", "mine\n");
  edits = diskRead(edits, A, "theirs\n").edits;
  edits = diskRead(edits, A, "one\n").edits;
  assert.equal(barOf(edits, A), null);
  assert.equal(unsaved(edits, A), true);
});

test("a failed save's bar outlives a read that finds the disk as it was", () => {
  for (const [error, message] of [
    [new Error("Permission denied (os error 13)"), "쓰기 권한이 없습니다"],
    [new Error("disk full"), "저장하지 못했습니다"],
  ]) {
    let edits = typed(noEdits(), A, "one\n", "mine\n");
    edits = refused(edits, A, error);
    const read = diskRead(edits, A, "one\n");
    assert.equal(read.step, "keep");
    assert.equal(barOf(read.edits, A).message, message);
  }
  let large = typed(noEdits(), A, "one\n", "x".repeat(1024 * 1024 + 1));
  large = startSave(large, A).edits;
  assert.deepEqual(barOf(diskRead(large, A, "one\n").edits, A), { kind: "failed", message: "너무 커서 저장할 수 없습니다" });
});

test("a deleted file's bar goes when the file comes back as it was", () => {
  let edits = typed(noEdits(), A, "one\n", "mine\n");
  edits = diskRead(edits, A, null).edits;
  edits = diskRead(edits, A, "one\n").edits;
  assert.equal(barOf(edits, A), null);
  assert.equal(unsaved(edits, A), true);
});

test("a disk that now holds the edited text leaves nothing unsaved", () => {
  // As when the viewer's own save is read back before the save has finished.
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  const read = diskRead(edits, A, "mine\n");
  assert.equal(read.step, "show");
  assert.equal(unsaved(read.edits, A), false);
  assert.equal(barOf(read.edits, A), null);
});

test("a disk that cannot be read leaves the edits and the bar as they are", () => {
  let edits = typed(noEdits(), A, "one\n", "mine\n");
  edits = diskRead(edits, A, "theirs\n").edits;
  const read = diskRead(edits, A, undefined);
  assert.equal(read.step, "keep");
  assert.equal(barOf(read.edits, A).kind, "conflict");
});

test("typing goes on under the bar, and the bar stays until one of its buttons is pressed", () => {
  let edits = typed(noEdits(), A, "one\n", "mine\n");
  edits = diskRead(edits, A, "theirs\n").edits;
  edits = typed(edits, A, "one\n", "mine, more\n");
  assert.equal(barOf(edits, A).kind, "conflict");
  assert.equal(shownText(edits, A, "one\n"), "mine, more\n");
  // Typing back to the text the edit started from is still not what is on disk now.
  edits = typed(edits, A, "one\n", "one\n");
  assert.equal(barOf(edits, A).kind, "conflict");
  assert.equal(unsaved(edits, A), true);
});

test("discarding drops the edits and the bar, so the file shows what is on disk", () => {
  let edits = typed(noEdits(), A, "one\n", "mine\n");
  edits = diskRead(edits, A, "theirs\n").edits;
  const after = discarded(edits, A);
  assert.equal(unsaved(after, A), false);
  assert.equal(barOf(after, A), null);
  assert.equal(shownText(after, A, "theirs\n"), "theirs\n");
  assert.equal(saveOf(after, A), null);
});

test("overwriting saves my text, expecting what is on disk now", () => {
  let edits = typed(noEdits(), A, "one\n", "mine\n");
  edits = diskRead(edits, A, "theirs\n").edits;
  edits = overwritten(edits, A);
  assert.equal(barOf(edits, A), null);
  assert.deepEqual(saveOf(edits, A), { path: A, text: "mine\n", expected: "theirs\n" });
  // A later change on disk is a conflict again, against the text overwritten.
  edits = diskRead(edits, A, "theirs again\n").edits;
  assert.equal(barOf(edits, A).kind, "conflict");
  edits = overwritten(edits, A);
  assert.deepEqual(saveOf(edits, A), { path: A, text: "mine\n", expected: "theirs again\n" });
});

test("overwriting with nothing to overwrite leaves the edits alone", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  assert.deepEqual(saveOf(overwritten(edits, A), A), { path: A, text: "mine\n", expected: "one\n" });
  assert.deepEqual(overwritten(noEdits(), A), noEdits());
});

test("the bar for some other failure shows Herdr's wording without the function name", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  assert.equal(barOf(refused(edits, A, new Error("`herdr.writeTextFile`: No space left on device (os error 28)")), A).detail,
    "No space left on device (os error 28)");
});

test("a failed save keeps the edits and says why", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  const permission = refused(edits, A, new Error("Permission denied (os error 13)"));
  assert.equal(shownText(permission, A, "one\n"), "mine\n");
  assert.deepEqual(saveOf(permission, A), { path: A, text: "mine\n", expected: "one\n" });
  assert.deepEqual(barOf(permission, A), { kind: "failed", message: "쓰기 권한이 없습니다" });
  assert.equal(barOf(refused(edits, A, new Error("Text file exceeds 1 MiB")), A).message, "너무 커서 저장할 수 없습니다");
  assert.deepEqual(barOf(refused(edits, A, new Error("No space left on device (os error 28)")), A),
    { kind: "failed", message: "저장하지 못했습니다", detail: "No space left on device (os error 28)" });
});

test("a failure bar goes once the text is typed back to what is on disk, or the save goes through", () => {
  let edits = typed(noEdits(), A, "one\n", "mine\n");
  edits = refused(edits, A, new Error("Permission denied (os error 13)"));
  assert.equal(barOf(typed(edits, A, "one\n", "one\n"), A), null);
  edits = typed(edits, A, "one\n", "mine!\n");
  assert.equal(barOf(edits, A).kind, "failed");
  assert.equal(barOf(saved(edits, A, "mine!\n"), A), null);
});

test("a save of up to 1,048,576 UTF-8 bytes goes ahead; a larger one is stopped before writing", () => {
  const at = "a".repeat(1048576);
  let edits = typed(noEdits(), A, "one\n", at);
  let save = startSave(edits, A);
  assert.deepEqual(save.write, { path: A, text: at, expected: "one\n" });
  assert.equal(barOf(save.edits, A), null);

  edits = typed(noEdits(), A, "one\n", at + "b");
  save = startSave(edits, A);
  assert.equal(save.write, null);
  assert.equal(barOf(save.edits, A).message, "너무 커서 저장할 수 없습니다");
  assert.equal(unsaved(save.edits, A), true);

  // Bytes, not characters: "가" is three bytes in UTF-8 and "😀" four.
  const hangul = "가".repeat(349525) + "a"; // 1,048,576 bytes, 349,526 characters
  assert.notEqual(startSave(typed(noEdits(), A, "one\n", hangul), A).write, null);
  assert.equal(startSave(typed(noEdits(), A, "one\n", hangul + "a"), A).write, null);
  const emoji = "😀".repeat(262144); // 1,048,576 bytes
  assert.notEqual(startSave(typed(noEdits(), A, "one\n", emoji), A).write, null);
  assert.equal(startSave(typed(noEdits(), A, "one\n", emoji + "a"), A).write, null);
});

test("starting a save with nothing to save writes nothing", () => {
  assert.deepEqual(startSave(noEdits(), A), { edits: noEdits(), write: null });
});

test("handing a file's edits to a viewer tab leaves this viewer showing the disk text", () => {
  const B = "/work/b.md";
  let edits = typed(noEdits(), A, "# A\n", "# A!\n");
  edits = typed(edits, B, "# B\n", "# B!\n");
  const out = takeEdit(edits, A);
  assert.deepEqual(out.edit, { disk: "# A\n", text: "# A!\n" });
  assert.equal(unsaved(out.edits, A), false);
  assert.equal(shownText(out.edits, A, "# A\n"), "# A\n");
  // The other file keeps its edits here.
  assert.equal(shownText(out.edits, B, "# B\n"), "# B!\n");
});

test("a file without edits has nothing to hand over", () => {
  const edits = typed(noEdits(), A, "# A\n", "# A!\n");
  const out = takeEdit(edits, "/work/other.md");
  assert.equal(out.edit, null);
  assert.equal(unsaved(out.edits, A), true);
});

test("the viewer tab that takes the edits shows them as unsaved and saves against the same disk text", () => {
  const { edit } = takeEdit(typed(noEdits(), A, "# A\n", "# A!\n"), A);
  const edits = putEdit(noEdits(), A, edit);
  assert.equal(unsaved(edits, A), true);
  assert.equal(shownText(edits, A, "# A\n"), "# A!\n");
  assert.deepEqual(saveOf(edits, A), { path: A, text: "# A!\n", expected: "# A\n" });
});

test("a conflict bar moves with the edits", () => {
  let edits = typed(noEdits(), A, "one\n", "mine\n");
  edits = diskRead(edits, A, "theirs\n").edits;
  const moved = putEdit(noEdits(), A, takeEdit(edits, A).edit);
  assert.equal(barOf(moved, A).message, "외부에서 바뀌었습니다");
  assert.deepEqual(saveOf(overwritten(moved, A), A), { path: A, text: "mine\n", expected: "theirs\n" });
});

test("a missing or broken edit puts nothing in", () => {
  for (const edit of [null, undefined, {}, { disk: "a" }, { text: "a" }, { disk: 1, text: "a" }, "text"]) {
    assert.equal(unsaved(putEdit(noEdits(), A, edit), A), false, JSON.stringify(edit));
  }
});

test("a deleted file's edits stay even when typed back to the text read before", () => {
  let edits = typed(noEdits(), A, "one\n", "mine\n");
  edits = diskRead(edits, A, null).edits;
  edits = typed(edits, A, "one\n", "one\n");
  assert.equal(unsaved(edits, A), true);
  assert.equal(barOf(edits, A).message, "파일이 지워졌습니다");
});

test("a checkbox clicked in a file without edits is saved at once, expecting the disk text", () => {
  const click = checkboxToggled(noEdits(), A, "- [ ] a\n", "- [x] a\n");
  assert.deepEqual(click.write, { path: A, text: "- [x] a\n", expected: "- [ ] a\n" });
  // The box shows its new state while the save is under way.
  assert.equal(shownText(click.edits, A, "- [ ] a\n"), "- [x] a\n");
  // Once written, nothing is left unsaved.
  assert.equal(unsaved(saved(click.edits, A, "- [x] a\n"), A), false);
});

test("a checkbox save refused because the disk changed keeps the click and raises the bar", () => {
  const click = checkboxToggled(noEdits(), A, "- [ ] a\n", "- [x] a\n");
  // writeTextFile refused; reading again finds someone else's text.
  const read = diskRead(click.edits, A, "- [ ] a\n- [ ] b\n");
  assert.equal(read.step, "keep");
  assert.equal(barOf(read.edits, A).message, "외부에서 바뀌었습니다");
  assert.equal(shownText(read.edits, A, "- [ ] a\n- [ ] b\n"), "- [x] a\n");
  // The bar's two buttons work on the click as on any edit.
  assert.deepEqual(saveOf(overwritten(read.edits, A), A), { path: A, text: "- [x] a\n", expected: "- [ ] a\n- [ ] b\n" });
  assert.equal(unsaved(discarded(read.edits, A), A), false);
});

test("a checkbox clicked in a file with edits joins them and stays unsaved", () => {
  const edits = typed(noEdits(), A, "# T\n- [ ] a\n", "# Title\n- [ ] a\n");
  const click = checkboxToggled(edits, A, "# T\n- [ ] a\n", "# Title\n- [x] a\n");
  assert.equal(click.write, null);
  assert.equal(unsaved(click.edits, A), true);
  assert.deepEqual(saveOf(click.edits, A), { path: A, text: "# Title\n- [x] a\n", expected: "# T\n- [ ] a\n" });
});

test("a checkbox clicked while the bar is up joins the edits and the bar stays", () => {
  let edits = typed(noEdits(), A, "- [ ] a\n", "- [ ] a!\n");
  edits = diskRead(edits, A, "- [ ] a\n- [ ] b\n").edits;
  const click = checkboxToggled(edits, A, "- [ ] a\n- [ ] b\n", "- [x] a!\n");
  assert.equal(click.write, null);
  assert.equal(barOf(click.edits, A).message, "외부에서 바뀌었습니다");
  assert.equal(shownText(click.edits, A, "- [ ] a\n- [ ] b\n"), "- [x] a!\n");
});

test("clicking a checkbox back to the text on disk leaves nothing unsaved", () => {
  // The first click was refused for a reason other than a change on disk.
  const edits = refused(checkboxToggled(noEdits(), A, "- [ ] a\n- [ ] b\n", "- [x] a\n- [ ] b\n").edits, A, new Error("disk full"));
  const click = checkboxToggled(edits, A, "- [ ] a\n- [ ] b\n", "- [ ] a\n- [ ] b\n");
  assert.equal(click.write, null);
  assert.equal(unsaved(click.edits, A), false);
});

test("a checkbox click in a file too large to save raises the bar instead of writing", () => {
  const big = "- [ ] a\n" + "a".repeat(1024 * 1024);
  const click = checkboxToggled(noEdits(), A, big, big.replace("[ ]", "[x]"));
  assert.equal(click.write, null);
  assert.equal(barOf(click.edits, A).message, "너무 커서 저장할 수 없습니다");
  assert.equal(unsaved(click.edits, A), true);
});

test("the header shows no status for a file without edits", () => {
  assert.equal(statusOf(noEdits(), A), null);
  assert.equal(statusOf(typed(noEdits(), A, "one\n", "mine\n"), null), null);
});

test("a file with edits and nothing wrong reads 편집됨 with the save button", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  assert.deepEqual(statusOf(edits, A), { kind: "edited", message: "편집됨", tip: "편집됨", buttons: ["save"] });
});

test("a failed save reads why in the header, keeps the save button, and hovers to the same words", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  const permission = refused(edits, A, new Error("`herdr.writeTextFile`: Permission denied (os error 13)"));
  assert.deepEqual(statusOf(permission, A),
    { kind: "failed", message: "쓰기 권한이 없습니다", tip: "쓰기 권한이 없습니다", buttons: ["save"] });
  assert.deepEqual(statusOf(diskRead(edits, A, null).edits, A),
    { kind: "failed", message: "파일이 지워졌습니다", tip: "파일이 지워졌습니다", buttons: ["save"] });
  const large = startSave(typed(noEdits(), A, "one\n", "x".repeat(1024 * 1024 + 1)), A).edits;
  assert.deepEqual(statusOf(large, A),
    { kind: "failed", message: "너무 커서 저장할 수 없습니다", tip: "너무 커서 저장할 수 없습니다", buttons: ["save"] });
});

test("some other failed save reads 저장하지 못했습니다 and hovers to Herdr's wording without the function name", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  const other = refused(edits, A, new Error("`herdr.writeTextFile`: No space left on device (os error 28)"));
  assert.deepEqual(statusOf(other, A),
    { kind: "failed", message: "저장하지 못했습니다", tip: "No space left on device (os error 28)", buttons: ["save"] });
});

test("a file changed outside reads 외부에서 바뀌었습니다 with read again and overwrite instead of save", () => {
  const edits = diskRead(typed(noEdits(), A, "one\n", "mine\n"), A, "theirs\n").edits;
  assert.deepEqual(statusOf(edits, A),
    { kind: "conflict", message: "외부에서 바뀌었습니다", tip: "외부에서 바뀌었습니다", buttons: ["discard", "overwrite"] });
  // Overwrite turns the conflict back into plain edits, saved against the disk text found.
  assert.equal(statusOf(overwritten(edits, A), A).kind, "edited");
  assert.equal(statusOf(discarded(edits, A), A), null);
});

test("the header's status in English: short states, and Herdr's wording kept as it is", () => {
  const en = translator("en");
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  const failed = (error) => refused(edits, A, new Error(error));
  assert.deepEqual(statusIn(edits, A, en), { kind: "edited", message: "Edited", tip: "Edited", buttons: ["save"] });
  assert.deepEqual(statusIn(diskRead(edits, A, "theirs\n").edits, A, en),
    { kind: "conflict", message: "Changed on disk", tip: "Changed on disk", buttons: ["discard", "overwrite"] });
  assert.equal(statusIn(diskRead(edits, A, null).edits, A, en).message, "File deleted");
  assert.equal(statusIn(failed("Permission denied (os error 13)"), A, en).message, "No write permission");
  assert.equal(statusIn(failed("Text file exceeds 1 MiB"), A, en).message, "Too large to save");
  assert.deepEqual(statusIn(failed("`herdr.writeTextFile`: No space left on device (os error 28)"), A, en),
    { kind: "failed", message: "Couldn't save", tip: "No space left on device (os error 28)", buttons: ["save"] });
  // Without a translator the status throws rather than speaking English.
  assert.throws(() => statusIn(edits, A), /translator/);
  assert.throws(() => barIn(diskRead(edits, A, "theirs\n").edits, A), /translator/);
});

// Saves to another machine: remote-results.js saveFailureOf says why one failed.
// The header's status words: polite Korean, no full stop, as the other statuses.
test("a remote save that cannot reach the machine keeps the edits and names the machine", () => {
  const edits = writeFailed(typed(noEdits(), A, "one\n", "mine\n"), A, { reason: "unreachable" }, "linux-box");
  assert.equal(shownText(edits, A, "one\n"), "mine\n");
  assert.deepEqual(statusOf(edits, A),
    { kind: "failed", message: "linux-box 기계에 연결할 수 없습니다", tip: "linux-box 기계에 연결할 수 없습니다", buttons: ["save"] });
  assert.equal(statusIn(edits, A, translator("en")).message, "Can't reach linux-box");
});

test("edits shown while their machine is out of reach say so, and the save button stays", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  assert.deepEqual(statusIn(edits, A, ko, "linux-box"),
    { kind: "failed", message: "linux-box 기계에 연결할 수 없습니다", tip: "linux-box 기계에 연결할 수 없습니다", buttons: ["save"] });
  assert.equal(statusIn(edits, A, translator("en"), "linux-box").message, "Can't reach linux-box");
  // Back in reach: the edits read as edited again, and are still there.
  assert.equal(statusIn(edits, A, ko, null).message, "편집됨");
  assert.equal(shownText(edits, A, "one\n"), "mine\n");
});

test("being out of reach says nothing for a file without edits", () => {
  assert.equal(statusIn(noEdits(), A, ko, "linux-box"), null);
});

test("being out of reach comes before a conflict or a failure the edits carry", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  const conflict = diskRead(edits, A, "theirs\n").edits;
  const denied = writeFailed(edits, A, { reason: "permission" }, "linux-box");
  for (const shown of [conflict, denied]) {
    assert.deepEqual(statusIn(shown, A, ko, "linux-box"),
      { kind: "failed", message: "linux-box 기계에 연결할 수 없습니다", tip: "linux-box 기계에 연결할 수 없습니다", buttons: ["save"] });
  }
  assert.equal(statusIn(conflict, A, ko, null).message, "외부에서 바뀌었습니다");
});

test("a remote save refused for permission or otherwise shows as a save here does", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  const denied = writeFailed(edits, A, { reason: "permission" }, "linux-box");
  const other = writeFailed(edits, A, { reason: "other", detail: "/w/a.md: Is a directory (os error 21)" }, "linux-box");
  assert.equal(statusOf(denied, A).message, "쓰기 권한이 없습니다");
  assert.deepEqual(statusOf(other, A),
    { kind: "failed", message: "저장하지 못했습니다", tip: "/w/a.md: Is a directory (os error 21)", buttons: ["save"] });
  assert.equal(shownText(other, A, "one\n"), "mine\n");
});

test("a save that could not reach the machine reads 편집됨 again once a read reaches it", () => {
  let edits = writeFailed(typed(noEdits(), A, "one\n", "mine\n"), A, { reason: "unreachable" }, "linux-box");
  edits = typed(edits, A, "one\n", "mine!\n");
  // While the machine is still out of reach, its reads fail and the status stays.
  edits = diskRead(edits, A, undefined).edits;
  assert.equal(statusOf(edits, A).message, "linux-box 기계에 연결할 수 없습니다");
  // Back in reach: the read finds the disk as it was, and the edits are plain edits again.
  const read = diskRead(edits, A, "one\n");
  assert.equal(read.step, "keep");
  assert.deepEqual(statusIn(read.edits, A, ko, null), { kind: "edited", message: "편집됨", tip: "편집됨", buttons: ["save"] });
  assert.equal(shownText(read.edits, A, "one\n"), "mine!\n");
});

test("a remote save refused for permission keeps its reason through a read of the disk as it was", () => {
  const edits = writeFailed(typed(noEdits(), A, "one\n", "mine\n"), A, { reason: "permission" }, "linux-box");
  assert.equal(statusIn(diskRead(edits, A, "one\n").edits, A, ko, null).message, "쓰기 권한이 없습니다");
});

// This Mac's saves go through the file access as remote ones do: its refusals become the
// same failures, and show as v2 showed them.
test("a refusal on this Mac is a failure a write shows as v2 did", () => {
  const edits = typed(noEdits(), A, "one\n", "mine\n");
  const failed = (message) => writeFailed(edits, A, refusalFailureOf(new Error(message)), null);
  assert.deepEqual(refusalFailureOf(new Error("`herdr.writeTextFile`: Permission denied (os error 13)")), { reason: "permission" });
  assert.deepEqual(refusalFailureOf(new Error("Text file exceeds 1 MiB")), { reason: "large" });
  assert.deepEqual(refusalFailureOf(new Error("`herdr.writeTextFile`: No space left on device (os error 28)")),
    { reason: "other", detail: "No space left on device (os error 28)" });
  assert.equal(statusOf(failed("Permission denied (os error 13)"), A).message, "쓰기 권한이 없습니다");
  assert.equal(statusOf(failed("Text file exceeds 1 MiB"), A).message, "너무 커서 저장할 수 없습니다");
  assert.deepEqual(statusOf(failed("`herdr.writeTextFile`: No space left on device (os error 28)"), A),
    { kind: "failed", message: "저장하지 못했습니다", tip: "No space left on device (os error 28)", buttons: ["save"] });
});

test("a save whose look at the file's permission gave no answer says so, in both languages, and keeps the edits", () => {
  const edits = writeFailed(typed(noEdits(), A, "one\n", "mine\n"), A, { reason: "unchecked" }, null);
  assert.deepEqual(statusOf(edits, A), { kind: "failed", message: "권한을 확인할 수 없어 저장하지 않았습니다", tip: "권한을 확인할 수 없어 저장하지 않았습니다", buttons: ["save"] });
  assert.equal(statusIn(edits, A, translator("en")).message, "Not saved: couldn't check permission");
  assert.equal(shownText(edits, A, "one\n"), "mine\n");
  // Nothing was written, so a read of the disk as it was leaves the status.
  assert.equal(statusOf(diskRead(edits, A, "one\n").edits, A).message, "권한을 확인할 수 없어 저장하지 않았습니다");
});

test("a remote save's failure on a file without edits changes nothing", () => {
  const edits = noEdits();
  assert.equal(writeFailed(edits, A, { reason: "unreachable" }, "linux-box"), edits);
});

test("an edit typed back during a save stays until that save ends, a read of the old text meanwhile included", () => {
  let edits = startSave(typed(noEdits(), A, "base\n", "A\n"), A).edits;
  edits = typed(edits, A, "base\n", "base\n");
  const read = diskRead(edits, A, "base\n");
  assert.deepEqual([read.step, unsaved(read.edits, A)], ["keep", true], "the save may still write A");
  const after = saved(read.edits, A, "A\n");
  assert.deepEqual(saveOf(after, A), { path: A, text: "base\n", expected: "A\n" });
  // The save's own text read back ends the edit as before.
  const own = startSave(typed(noEdits(), A, "base\n", "A\n"), A).edits;
  assert.equal(unsaved(diskRead(own, A, "A\n").edits, A), false);
});

test("a save refused over a changed disk keeps an edit typed back, under the conflict, and one the disk holds goes", () => {
  let edits = startSave(typed(noEdits(), A, "base\n", "A\n"), A).edits;
  edits = typed(edits, A, "base\n", "base\n");
  const conflict = overtaken(edits, A, "third party\n");
  assert.deepEqual(conflict[A], { disk: "base\n", text: "base\n", bar: { kind: "conflict", disk: "third party\n" } });
  assert.equal(unsaved(overtaken(edits, A, "base\n"), A), false, "the disk holds the text typed back");
  assert.deepEqual(overtaken(edits, A, undefined)[A], { disk: "base\n", text: "base\n" }, "a disk not read keeps it");
});
