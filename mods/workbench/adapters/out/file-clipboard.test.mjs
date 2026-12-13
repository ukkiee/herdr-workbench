// node --test: the argv file-clipboard.js hands exec, how it reads osascript's answers, and the
// read back and second write after a short write, with an exec that plays the clipboard. osascript
// itself never runs here: it would replace what the person copied.
import { test } from "node:test";
import assert from "node:assert/strict";
import { OSASCRIPT, WRITE, READ, writeFiles, readFiles } from "./file-clipboard.js";

const ok = (stdout) => ({ code: 0, stdout: `${stdout}\n`, stderr: "" });

// An exec that answers each call with the next of `answers` (an Error is thrown) and notes it.
function scripted(...answers) {
  const calls = [];
  const exec = async (program, args, options) => {
    calls.push({ program, args, options });
    const answer = answers[calls.length - 1];
    if (answer === undefined) throw new Error(`no answer for call ${calls.length}`);
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { exec, calls };
}

const scriptOf = (call) => call.args[3];

test("osascript runs as JavaScript, the paths as its arguments and never in the script", async () => {
  const paths = ["/Users/me/a b.txt", "/Users/me/한글", "/r/\"; quit; \"", "/r/-rf"];
  const { exec, calls } = scripted(ok("written"), ok(JSON.stringify(paths)));
  assert.deepEqual(await writeFiles(exec, paths), { ok: true });
  assert.equal(OSASCRIPT, "/usr/bin/osascript");
  assert.deepEqual(calls.map((c) => c.program), [OSASCRIPT, OSASCRIPT]);
  assert.deepEqual(calls[0].args, ["-l", "JavaScript", "-e", WRITE, ...paths]);
  assert.deepEqual(calls[1].args, ["-l", "JavaScript", "-e", READ]);
  for (const call of calls) {
    assert.equal(call.options?.on, undefined, "always this Mac's clipboard");
    assert.ok(call.options?.timeout > 0, "with a timeout of its own");
  }
  for (const p of paths) assert.ok(!WRITE.includes(p) && !READ.includes(p));
});

test("the write clears the clipboard first and the read takes file URLs only", () => {
  assert.ok(WRITE.indexOf("clearContents") >= 0 && WRITE.indexOf("clearContents") < WRITE.indexOf("writeObjects"));
  assert.match(READ, /NSPasteboardURLReadingFileURLsOnlyKey/);
});

test("anything but a list of absolute paths throws before exec runs", async () => {
  const { exec, calls } = scripted();
  for (const paths of [[], ["a.txt"], ["/a", "./b"], ["/a\0b"], "/a", null, [3]]) {
    await assert.rejects(writeFiles(exec, paths), TypeError, JSON.stringify(paths));
  }
  assert.deepEqual(calls, []);
});

test("a short write is made once more, and a second short one is partial", async () => {
  const paths = ["/r/a", "/r/b"];
  const again = scripted(ok("written"), ok(JSON.stringify(["/r/a"])), ok("written"), ok(JSON.stringify(paths)));
  assert.deepEqual(await writeFiles(again.exec, paths), { ok: true });
  assert.deepEqual(again.calls.map(scriptOf), [WRITE, READ, WRITE, READ]);
  const short = scripted(ok("written"), ok(JSON.stringify(["/r/a"])), ok("written"), ok("[]"));
  assert.deepEqual(await writeFiles(short.exec, paths), { ok: false, reason: "partial", held: 0, written: 2 });
  assert.equal(short.calls.length, 4, "two writes, no third");
  const refused = scripted(ok("refused"), ok("[]"), ok("written"), ok(JSON.stringify(paths)));
  assert.deepEqual(await writeFiles(refused.exec, paths), { ok: true }, "a write AppKit refused is tried again too");
});

test("the read back must give the written paths, not just as many: other files are written once more, then partial", async () => {
  const paths = ["/r/a", "/r/b"];
  const others = ["/r/x", "/r/y"];
  const again = scripted(ok("written"), ok(JSON.stringify(others)), ok("written"), ok(JSON.stringify(paths)));
  assert.deepEqual(await writeFiles(again.exec, paths), { ok: true });
  assert.deepEqual(again.calls.map(scriptOf), [WRITE, READ, WRITE, READ]);
  const taken = scripted(ok("written"), ok(JSON.stringify(others)), ok("written"), ok(JSON.stringify(["/r/a", "/r/y"])));
  assert.deepEqual(await writeFiles(taken.exec, paths), { ok: false, reason: "partial", held: 1, written: 2 });
  const swapped = scripted(ok("written"), ok(JSON.stringify([...paths].reverse())), ok("written"), ok(JSON.stringify(paths)));
  assert.deepEqual(await writeFiles(swapped.exec, paths), { ok: true });
  assert.equal(swapped.calls.length, 4, "another order is written once more");
});

test("a path read back in NFD is the NFC path written", async () => {
  const paths = ["/Users/me/한글 폴더".normalize("NFC"), "/Users/me/é.txt".normalize("NFC")];
  const { exec, calls } = scripted(ok("written"), ok(JSON.stringify(paths.map((p) => p.normalize("NFD")))));
  assert.deepEqual(await writeFiles(exec, paths), { ok: true });
  assert.equal(calls.length, 2, "one write, one read");
});

test("a write or a read back that fails ends the write with that failure", async () => {
  const missing = new Error("`herdr.exec`: cannot run /usr/bin/osascript: No such file or directory (os error 2)");
  assert.deepEqual(await writeFiles(scripted(missing).exec, ["/r/a"]), { ok: false, reason: "noOsascript" });
  const busy = "'herdr.exec': 16 execs are running already";
  assert.deepEqual(await writeFiles(scripted(ok("written"), new Error(busy)).exec, ["/r/a"]), { ok: false, reason: "unstarted", detail: busy });
  const died = { code: 1, stdout: "", stderr: "execution error: Error: ReferenceError (-2700)\nmore\n" };
  assert.deepEqual(await writeFiles(scripted(died).exec, ["/r/a"]), { ok: false, reason: "failed", detail: "execution error: Error: ReferenceError (-2700)" });
  assert.deepEqual(await writeFiles(scripted(ok("what")).exec, ["/r/a"]), { ok: false, reason: "failed", detail: "what" });
});

test("a read gives the clipboard's files as paths, in order", async () => {
  const paths = ["/Users/me/a b.txt", "/Users/me/한글.txt"];
  const { exec, calls } = scripted(ok(JSON.stringify(paths)));
  assert.deepEqual(await readFiles(exec), { ok: true, paths });
  assert.deepEqual(calls[0].args, ["-l", "JavaScript", "-e", READ]);
});

test("a read tells no file, no osascript, a refusal and an answer it cannot read apart", async () => {
  assert.deepEqual(await readFiles(scripted(ok("[]")).exec), { ok: false, reason: "empty" });
  const missing = new Error("`herdr.exec`: cannot run /usr/bin/osascript: No such file or directory (os error 2)");
  assert.deepEqual(await readFiles(scripted(missing).exec), { ok: false, reason: "noOsascript" });
  assert.deepEqual(await readFiles(scripted(new Error("nope")).exec), { ok: false, reason: "unstarted", detail: "nope" });
  assert.deepEqual(await readFiles(scripted({ code: 1, stdout: "", stderr: "" }).exec), { ok: false, reason: "failed", detail: "exit 1" });
  for (const out of ["not json", '"a"', '["relative"]', "[1]"]) {
    assert.deepEqual(await readFiles(scripted(ok(out)).exec), { ok: false, reason: "failed", detail: out }, out);
  }
});
