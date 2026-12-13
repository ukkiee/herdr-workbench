// node --test: the argv trash.js hands exec and how it reads the answer, with an exec that only
// notes what it is asked. trash itself never runs here: it would move files to the Trash.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TRASH, trashArgs, moveToTrash } from "./trash.js";
import { REASONS } from "../../core/app/file-ops.js";

// What /usr/bin/trash -s wrote to stderr, word for word, on macOS 27.0 (exit 5 both times): a file
// that is not there, and a file in a folder the person cannot write in.
const MISSING = "2026-12-13 16:53:50.698 trash[24833:677118997] # Error attempting to move /var/folders/4t/m8hgt8l93b7_62p794q1gcrw0000gn/T/tmp.d3Sb7CywmP/nope.txt to the trash folder, Error Domain=NSCocoaErrorDomain Code=4 \"The file “nope.txt” doesn’t exist.\" UserInfo={NSURL=file:///var/folders/4t/m8hgt8l93b7_62p794q1gcrw0000gn/T/tmp.d3Sb7CywmP/nope.txt, NSUserStringVariant=Trash, NSUnderlyingError=0x757ec94090 {Error Domain=NSOSStatusErrorDomain Code=-43 \"fnfErr: File not found\"}}";
const DENIED = "2026-12-13 16:53:50.799 trash[24844:677119057] # Error attempting to move /var/folders/4t/m8hgt8l93b7_62p794q1gcrw0000gn/T/tmp.d3Sb7CywmP/locked/f.txt to the trash folder, Error Domain=NSCocoaErrorDomain Code=513 \"“f.txt” couldn’t be moved to the trash because you don’t have permission to access it.\" UserInfo={NSURL=file:///var/folders/4t/m8hgt8l93b7_62p794q1gcrw0000gn/T/tmp.d3Sb7CywmP/locked/f.txt, NSUserStringVariant=Trash, NSUnderlyingError=0x7b28c94960 {Error Domain=NSOSStatusErrorDomain Code=-5000 \"afpAccessDenied: Insufficient access privileges for operation\"}}";
const stderrOf = (line) => line + "\nTerminating due to errors.\n";

function execAnswering(answer) {
  const calls = [];
  const exec = async (program, args, options) => {
    calls.push({ program, args, options });
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { exec, calls };
}

test("trash runs as /usr/bin/trash -s <absolute path>, one path", async () => {
  const { exec, calls } = execAnswering({ code: 0, stdout: "", stderr: "" });
  assert.deepEqual(await moveToTrash(exec, "/Users/me/r/a b.txt"), { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].program, TRASH);
  assert.equal(TRASH, "/usr/bin/trash");
  assert.deepEqual(calls[0].args, ["-s", "/Users/me/r/a b.txt"]);
  assert.equal(calls[0].options?.on, undefined, "always this Mac's trash");
});

test("a name starting with '-' goes as part of the absolute path, never as an option", () => {
  assert.deepEqual(trashArgs("/r/-rf"), ["-s", "/r/-rf"]);
  assert.deepEqual(trashArgs("/r/--help"), ["-s", "/r/--help"]);
});

test("anything but an absolute path to an entry throws before exec runs", async () => {
  const { exec, calls } = execAnswering({ code: 0, stdout: "", stderr: "" });
  for (const path of ["-s", "a.txt", "./a", "", "/", "//", "/r/a\0b", null, undefined, 3]) {
    assert.throws(() => trashArgs(path), TypeError, String(path));
    await assert.rejects(moveToTrash(exec, path), TypeError, String(path));
  }
  assert.deepEqual(calls, []);
});

test("no trash on this Mac: noTrash", async () => {
  const { exec } = execAnswering(new Error("`herdr.exec`: cannot run /usr/bin/trash: No such file or directory (os error 2)"));
  assert.deepEqual(await moveToTrash(exec, "/r/a"), { ok: false, reason: "noTrash" });
});

test("exec refusing for another reason is unstarted, with its words", async () => {
  const words = "'herdr.exec': 16 execs are running already";
  const { exec } = execAnswering(new Error(words));
  assert.deepEqual(await moveToTrash(exec, "/r/a"), { ok: false, reason: "unstarted", detail: words });
});

test("trash ending with another code than 0 fails with the first line it wrote", async () => {
  const told = execAnswering({ code: 1, stdout: "", stderr: "trash: /r/a: Operation not permitted\nmore\n" });
  assert.deepEqual(await moveToTrash(told.exec, "/r/a"), { ok: false, reason: "failed", detail: "trash: /r/a: Operation not permitted" });
  const out = execAnswering({ code: 2, stdout: "only on stdout\n", stderr: "" });
  assert.deepEqual(await moveToTrash(out.exec, "/r/a"), { ok: false, reason: "failed", detail: "only on stdout" });
  const silent = execAnswering({ code: 3, stdout: "", stderr: "  \n" });
  assert.deepEqual(await moveToTrash(silent.exec, "/r/a"), { ok: false, reason: "failed", detail: "exit 3" });
});

test("trash's log line for a file that is not there is missing, for one it may not move denied", async () => {
  const missing = execAnswering({ code: 5, stdout: "", stderr: stderrOf(MISSING) });
  assert.deepEqual(await moveToTrash(missing.exec, "/r/nope.txt"), { ok: false, reason: "missing" });
  const denied = execAnswering({ code: 5, stdout: "", stderr: stderrOf(DENIED) });
  assert.deepEqual(await moveToTrash(denied.exec, "/r/locked/f.txt"), { ok: false, reason: "denied" });
  for (const reason of ["missing", "denied"]) assert.ok(REASONS.includes(reason), `file-ops REASONS has ${reason}`);
});

test("another error in trash's log line fails with only the words between its quotes", async () => {
  const other = DENIED.replace("Code=513", "Code=516");
  const { exec } = execAnswering({ code: 5, stdout: "", stderr: stderrOf(other) });
  assert.deepEqual(await moveToTrash(exec, "/r/locked/f.txt"), {
    ok: false, reason: "failed", detail: "“f.txt” couldn’t be moved to the trash because you don’t have permission to access it.",
  });
});

test("a line without quoted words fails with the whole first line", async () => {
  const line = "2026-12-13 16:53:50.698 trash[24833:677118997] # Error attempting to move /r/a to the trash folder";
  const { exec } = execAnswering({ code: 5, stdout: "", stderr: stderrOf(line) });
  assert.deepEqual(await moveToTrash(exec, "/r/a"), { ok: false, reason: "failed", detail: line });
});
