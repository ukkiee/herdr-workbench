// node diff-nav.test.mjs: moving through a diff's changes and an opener's files (no app, no git).
import assert from "node:assert/strict";
import {
  changesOf, nextChange, landing, nearestChange, pressEnd, endWords, filesProp, workingFiles, stepFile, fileProps, filePlace,
  nextUnread, navAction, navLabels, FILES_MOST,
} from "./diff-nav.js";
import { parseDiff } from "../../../core/app/git-diff.js";

// A unified diff's rows, as git prints them and git-diff.js reads them.
const rowsOf = (...lines) => parseDiff(["diff --git a/f b/f", "--- a/f", "+++ b/f", ...lines, ""].join("\n")).rows;
const spans = (rows) => changesOf(rows).map(({ from, to }) => [from, to]);

// ---- the changes of a diff

{
  // Deleted lines and the added ones after them are one change; lines of context part two
  // changes of one hunk.
  const rows = rowsOf("@@ -1,8 +1,8 @@", " a", "-b", "-c", "+B", " d", " e", "+new", " f");
  assert.deepEqual(rows.map((r) => r.kind), ["hunk", "context", "del", "del", "add", "context", "context", "add", "context"]);
  assert.deepEqual(changesOf(rows), [{ from: 2, to: 4, line: 2 }, { from: 7, to: 7, line: 5 }]);
}
{
  // Two hunks: the header between them parts the changes even with no context (first and last
  // lines of a file).
  const rows = rowsOf("@@ -1 +1 @@", "-a", "+A", "@@ -9 +9 @@", "-z", "+Z");
  assert.deepEqual(spans(rows), [[1, 2], [4, 5]]);
}
{
  // git's "No newline at end of file" doesn't break a change, and one after its last line is no
  // part of it.
  const rows = rowsOf("@@ -1,2 +1,2 @@", " a", "-b", "\\ No newline at end of file", "+B", "\\ No newline at end of file");
  assert.deepEqual(rows.map((r) => r.kind), ["hunk", "context", "del", "note", "add", "note"]);
  assert.deepEqual(spans(rows), [[2, 4]]);
}
{
  // The line a change is at is the new file's: the added line's, or where the deleted ones stood;
  // the old file's when the new one is gone.
  assert.deepEqual(changesOf(rowsOf("@@ -4,3 +4,2 @@", " a", "-b", " c")).map((c) => c.line), [5]);
  assert.deepEqual(changesOf(rowsOf("@@ -4,2 +4,1 @@", " a", "-b")).map((c) => c.line), [5], "the last line deleted");
  assert.deepEqual(changesOf(rowsOf("@@ -1,2 +1,1 @@", "-a", " b")).map((c) => c.line), [1], "the first line deleted");
  assert.deepEqual(changesOf(rowsOf("@@ -1,2 +0,0 @@", "-a", "-b")).map((c) => c.line), [1], "the whole file deleted");
}
assert.deepEqual(changesOf([]), [], "a binary file, a rename alone, a diff that couldn't be read");
assert.deepEqual(changesOf(rowsOf("@@ -1,2 +1,2 @@", " a", " b")), []);

// ---- the next change and where the list goes for it

const CHANGES = [{ from: 4, to: 6, line: 4 }, { from: 20, to: 21, line: 19 }, { from: 60, to: 95, line: 58 }, { from: 98, to: 98, line: 60 }];
{
  // From the change it is at, while any of its lines is in view.
  assert.equal(nextChange(CHANGES, 0, { top: 0, fit: 30 }, 1), 1);
  assert.equal(nextChange(CHANGES, 1, { top: 0, fit: 30 }, -1), 0);
  assert.equal(nextChange(CHANGES, 2, { top: 90, fit: 10 }, 1), 3, "its last lines are in view");
  assert.equal(nextChange(CHANGES, 2, { top: 90, fit: 10 }, -1), 1);
  assert.equal(nextChange(CHANGES, 3, { top: 70, fit: 30 }, 1), null, "none after the last");
  assert.equal(nextChange(CHANGES, 0, { top: 0, fit: 30 }, -1), null, "none before the first");
}
{
  // Scrolled away from it: by the first line in view.
  assert.equal(nextChange(CHANGES, 0, { top: 18, fit: 30 }, 1), 1, "the first that starts in view or below");
  assert.equal(nextChange(CHANGES, 0, { top: 20, fit: 30 }, 1), 1, "one that starts at the first line in view");
  assert.equal(nextChange(CHANGES, 0, { top: 21, fit: 30 }, 1), 2);
  assert.equal(nextChange(CHANGES, 3, { top: 30, fit: 20 }, -1), 1, "the last that starts above the view");
  assert.equal(nextChange(CHANGES, 3, { top: 4, fit: 20 }, -1), null);
  assert.equal(nextChange(CHANGES, 0, { top: 99, fit: 20 }, 1), null);
}
// Out of view though nobody scrolled: from the change it is at.
assert.equal(nextChange(CHANGES, 2, { top: 0, fit: 30, still: true }, 1), 3);
assert.equal(nextChange(CHANGES, 2, { top: 0, fit: 30, still: true }, -1), 1);
for (const dir of [1, -1]) assert.equal(nextChange([], -1, { top: 0, fit: 30 }, dir), null, "a diff with no change is at its end both ways");

{
  // Three lines above the change; not at all when the whole change is in view.
  assert.equal(landing(CHANGES[2], { top: 0, fit: 30 }), 57);
  assert.equal(landing(CHANGES[1], { top: 0, fit: 30 }), 0);
  assert.equal(landing(CHANGES[1], { top: 0, fit: 21 }), 17, "its last line is below the view");
  assert.equal(landing(CHANGES[2], { top: 60, fit: 10 }), 57, "taller than the view: its first line three lines down");
  assert.equal(landing({ from: 1, to: 1 }, { top: 5, fit: 30 }), 0, "never above the first line");
  // A view of fewer lines than that still shows it, or the next press would land on it again.
  for (const fit of [1, 2, 3, 4]) {
    const top = landing(CHANGES[1], { top: 0, fit });
    assert.ok(top <= 20 && 20 < top + fit, `fit ${fit}: ${top}`);
  }
}

// ---- after the file is read again

{
  assert.equal(nearestChange(CHANGES, 19), 1);
  assert.equal(nearestChange(CHANGES, 25), 1);
  assert.equal(nearestChange(CHANGES, 57), 2);
  assert.equal(nearestChange(CHANGES, 1000), 3);
  assert.equal(nearestChange(CHANGES, null), 0, "nothing was read before: the first");
  assert.equal(nearestChange([], 4), -1);
}

// ---- pressing on at the end

{
  const free = { held: false, file: true };
  let end = pressEnd(null, 1, free);
  assert.deepEqual(end, { armed: 1, go: false }, "the first press only says so");
  end = pressEnd(end.armed, 1, free);
  assert.deepEqual(end, { armed: null, go: true }, "the second goes");
  assert.deepEqual(pressEnd(1, -1, free), { armed: -1, go: false }, "the other way starts over");
  assert.deepEqual(pressEnd(-1, -1, free), { armed: null, go: true });
  assert.deepEqual(pressEnd(1, 1, { held: true, file: true }), { armed: 1, go: false }, "a key held down never goes");
  assert.deepEqual(pressEnd(1, 1, { held: false, file: false }), { armed: 1, go: false }, "no file to go to");
}
assert.deepEqual(endWords(1, "src/b.js"), ["dialogs.diff.againNext", { name: "b.js" }]);
assert.deepEqual(endWords(-1, "a.js"), ["dialogs.diff.againPrevious", { name: "a.js" }]);
assert.deepEqual(endWords(1, null), ["dialogs.diff.lastChange", {}]);
assert.deepEqual(endWords(1, "src/b.js", true), ["dialogs.diff.againRead", { name: "b.js" }]);
assert.deepEqual(endWords(1, null, true), ["dialogs.diff.againReadHere", {}]);
{
  // A list's working files: not a commit's, whichever of the two the file opened is.
  const list = [{ path: "a" }, { path: "b", status: "unversioned", commit: null }, { path: "c", commit: "abc" }];
  assert.deepEqual(workingFiles({ commit: null }, { list }), [{ path: "a", status: null }, { path: "b", status: "unversioned" }]);
  assert.deepEqual(workingFiles({ commit: "abc" }, { list }), [{ path: "b", status: "unversioned" }]);
  assert.deepEqual(workingFiles(null, null), []);
}
{
  // On to the first unread file after this one, past the read ones; the next one when all are
  // read; nowhere at the end, and never back to one before.
  const files = (at, ...list) => ({ at, list: list.map((path) => ({ path })) }), read = (...paths) => (f) => paths.includes(f.path);
  assert.equal(nextUnread(files(0, "a", "b", "c", "d"), read("b", "c")), 3);
  assert.equal(nextUnread(files(1, "a", "b", "c", "d"), read("c", "d")), 2);
  assert.equal(nextUnread(files(3, "a", "b", "c", "d"), read()), null);
  assert.equal(nextUnread(null, read()), null);
}
assert.deepEqual(endWords(-1, null), ["dialogs.diff.firstChange", {}]);

// ---- the opener's files

const BASE = { root: "/r", on: null, path: "b.js", commit: null, status: "modified", oldPath: null };
const listOf = (targets, at, by = "copy-1") => ({ total: targets.length, at, target: (i) => targets[i], by });
{
  // Each file keeps only what it doesn't share with the one opened, so the props stay small.
  const files = filesProp(BASE, listOf([
    { path: "a.js", commit: null, status: "added", oldPath: null, mark: "changes" },
    { path: "b.js", commit: null, status: "modified", oldPath: null, mark: "changes" },
    { path: "c.js", commit: "abc", status: null, oldPath: "old.js" },
  ], 1));
  assert.deepEqual(files, {
    by: "copy-1", total: 3, first: 0, at: 1,
    list: [{ path: "a.js", status: "added", mark: "changes" }, { path: "b.js", status: "modified", mark: "changes" }, { path: "c.js", oldPath: "old.js", commit: "abc" }],
  });
  assert.deepEqual(JSON.parse(JSON.stringify(files)), files, "plain JSON");
  assert.deepEqual(filePlace(files), { at: 2, total: 3 });

  // The props of the file shown: all of its own, none of another's, no list.
  assert.deepEqual(fileProps({ ...BASE, view: "diff" }, files), { ...BASE, view: "diff" });
  assert.deepEqual(fileProps({ ...BASE, view: "diff" }, { ...files, at: 0 }), { ...BASE, view: "diff", path: "a.js", status: "added" });
  assert.deepEqual(fileProps({ ...BASE, view: "diff" }, { ...files, at: 2 }), { ...BASE, view: "diff", path: "c.js", status: null, oldPath: "old.js", commit: "abc" });
  assert.deepEqual(fileProps(BASE, null), BASE);

  // No turning round at either end.
  assert.equal(stepFile(files, 1), 2);
  assert.equal(stepFile(files, -1), 0);
  assert.equal(stepFile({ ...files, at: 2 }, 1), null);
  assert.equal(stepFile({ ...files, at: 0 }, -1), null);
  assert.equal(stepFile(null, 1), null);
}
{
  // A comparison: its revisions are the list's, said once.
  const base = { root: "/r", on: null, path: "a.js", from: "aaa", commit: "bbb", oldPath: "was.js", reverse: false };
  const files = filesProp(base, listOf([{ path: "a.js", from: "aaa", commit: "bbb", oldPath: "was.js" }, { path: "b.js", from: "aaa", commit: "bbb", oldPath: null }], 0));
  assert.deepEqual(files.list, [{ path: "a.js", oldPath: "was.js" }, { path: "b.js" }]);
  assert.deepEqual(fileProps(base, { ...files, at: 1 }), { ...base, path: "b.js", oldPath: null });
}
{
  // A file's own value that is empty where the opened one's isn't is still said.
  const base = { ...BASE, commit: "abc" };
  const files = filesProp(base, listOf([{ path: "b.js", commit: "abc" }, { path: "c.js", commit: null }], 0));
  assert.deepEqual(files.list[1], { path: "c.js", commit: null });
  assert.equal(fileProps(base, { ...files, at: 1 }).commit, null);
}
// One file, or one that isn't in the list any more: no list.
assert.equal(filesProp(BASE, listOf([{ path: "b.js" }], 0)), null);
assert.equal(filesProp(BASE, listOf([{ path: "a.js" }, { path: "c.js" }], -1)), null);
assert.equal(filesProp(BASE, null), null);
{
  // A longer list: the 2,000 files around the one opened, its place and the count the whole
  // list's. Only those are asked for.
  assert.equal(FILES_MOST, 2000);
  const cut = (total, at) => {
    const asked = [];
    const files = filesProp({ ...BASE, path: `f${at}` }, { total, at, by: "c", target: (i) => { asked.push(i); return { path: `f${i}` }; } });
    assert.equal(files.list.length, Math.min(total, 2000));
    assert.equal(asked.length, files.list.length);
    assert.equal(files.list[files.at].path, `f${at}`);
    assert.deepEqual(filePlace(files), { at: at + 1, total });
    return files;
  };
  assert.equal(cut(2000, 1999).first, 0);
  assert.equal(cut(2001, 0).first, 0);
  assert.equal(cut(5000, 2500).first, 1500);
  assert.equal(cut(5000, 4999).first, 3000);
  assert.equal(stepFile({ ...cut(5000, 2500), at: 1999 }, 1), null, "the cut is an end");
}

// ---- the keys

for (const platform of ["macos", "windows", "linux", null]) {
  assert.equal(navAction("f7", platform), "next-change");
  assert.equal(navAction("shift-f7", platform), "prev-change");
  assert.equal(navAction("ctrl-alt-shift-down", platform), "next-change");
  assert.equal(navAction("ctrl-alt-shift-up", platform), "prev-change");
  assert.equal(navAction("down", platform), null);
  assert.deepEqual(["v", "ㅍ", "cmd-v", "shift-v"].map((key) => navAction(key, platform)), ["toggle-read", "toggle-read", null, null]);
  assert.equal(navAction("constructor", platform), null);
}
for (const platform of ["macos", null]) {
  assert.equal(navAction("ctrl-shift-right", platform), "next-file");
  assert.equal(navAction("ctrl-shift-left", platform), "prev-file");
  assert.equal(navAction("alt-shift-right", platform), null);
  assert.deepEqual(navLabels(platform), { "next-change": "F7", "prev-change": "⇧F7", "next-file": "⌃⇧→", "prev-file": "⌃⇧←", "toggle-read": "V" });
}
for (const platform of ["windows", "linux"]) {
  assert.equal(navAction("alt-shift-right", platform), "next-file");
  assert.equal(navAction("alt-shift-left", platform), "prev-file");
  assert.equal(navAction("ctrl-shift-right", platform), null);
  assert.deepEqual(navLabels(platform), { "next-change": "F7", "prev-change": "Shift+F7", "next-file": "Alt+Shift+→", "prev-file": "Alt+Shift+←", "toggle-read": "V" });
}

console.log("ok");
