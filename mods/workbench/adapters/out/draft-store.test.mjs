// node --test: the editor pane's drafts written, read, dropped, cleaned and found in a real
// temporary folder, with a real sh, and readTextFile and writeTextFile standing in for
// Herdr's on node's fs (no app).
import "../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, renameSync, utimesSync, existsSync, realpathSync, statSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { writeDraft, readDraft, dropDraft, listDraftKeys, readOffered, dropOffered, hideOffered, sweepDrafts, orphanDrafts, DraftLine, newLineId } from "./draft-store.js";
import { orphanCheck, fileKey } from "../../core/app/drafts.js";

const DAY = 24 * 60 * 60;
const MARK = { diskHash: "00ff00ff00ff00ff", diskSize: 12 };

// Same shape as herdr's exec: resolves with { code, stdout, stderr }, rejects when it can't start.
const exec = (cmd, args = [], { cwd } = {}) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd }, (err, stdout, stderr) => {
    if (err && typeof err.code !== "number") return reject(err);
    resolve({ code: err ? err.code : 0, stdout, stderr });
  });
});
// Herdr's readTextFile: the text, or null when there is no file; a file over 1 MiB is refused.
const readTextFile = async (path) => {
  try {
    if (statSync(path).size > 1024 * 1024) throw new Error("Text file exceeds 1 MiB");
    return readFileSync(path, "utf8");
  }
  catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error(`\`herdr.readTextFile\`: ${error.message}`);
  }
};
// Herdr's writeTextFile: writes only over `expected` (null: only where there is no file), and
// replaces the file with a temporary one made beside it, so a missing folder fails.
const writeTextFile = async (path, text, expected) => {
  if (await readTextFile(path) !== expected) throw new Error("`herdr.writeTextFile`: The file changed since it was read");
  try {
    writeFileSync(`${path}.tmp`, text);
    renameSync(`${path}.tmp`, path);
  } catch (error) {
    throw new Error(`\`herdr.writeTextFile\`: ${error.message}`);
  }
  return null;
};
const hostAt = (home) => ({ exec, readTextFile, writeTextFile, appHome: () => home });
const freshHost = () => hostAt(realpathSync(mkdtempSync(`${tmpdir()}/workbench-drafts-`)));

const drafts = (host) => `${host.appHome()}/data/workbench/drafts`;
// Every file under the drafts folder, as "<folder>/<name>".
const files = (host) => {
  const root = drafts(host);
  if (!existsSync(root)) return [];
  return readdirSync(root).flatMap((folder) => readdirSync(`${root}/${folder}`).map((name) => `${folder}/${name}`)).sort();
};
const draft = (fields, text, at) => ({ ...fields, mark: MARK, text, at });
const A = { editor: "pane-a", space: "work", file: "/work/notes.md" };

// A clock for a line's write times: 1000, 1001, … so names come out in order.
const clock = (t = 1000) => () => t++;
const lineOf = (host, place, line = "aaaaaaaa") => new DraftLine(host, place, { line, now: clock() });
const text = async (host, place) => (await readDraft(host, place)).draft?.text ?? null;
// A host whose writeTextFile waits for `gate` before it writes: a write still under way when the
// next step is asked, as typing that stops right before a save.
const slowHost = (host, gate) => ({ ...host, writeTextFile: async (...args) => { await gate; return host.writeTextFile(...args); } });
const gate = () => { let open; const shut = new Promise((resolve) => { open = resolve; }); return { shut, open }; };
// A host whose writeTextFile of the draft holding `text` waits for `g`, once: the write under
// way is held by its text (read from the draft's JSON), whichever of two writes started together
// reaches the disk first.
const holding = (host, g, text) => {
  let held = false;
  return { ...host, writeTextFile: async (...args) => { if (!held && JSON.parse(args[1]).text === text) { held = true; await g.shut; } return host.writeTextFile(...args); } };
};
// A host whose readTextFile of a draft fails until `healed`: a first look that could not read.
const unreadable = (host) => {
  const state = { broken: true };
  return { state, host: { ...host, readTextFile: async (path) => { if (state.broken && path.includes("/drafts/")) throw new Error("`herdr.readTextFile`: Permission denied"); return host.readTextFile(path); } } };
};
// Runs `body` with the folder's mode set to `mode`, and puts it back after.
const withMode = async (folder, mode, body) => {
  const was = statSync(folder).mode & 0o777;
  chmodSync(folder, mode);
  try { return await body(); } finally { chmodSync(folder, was); }
};

test("a draft written is read back, in a folder made for it, under a name without the path", async () => {
  const host = freshHost();
  const file = { ...A, file: "/work/../secret/a b.txt" };
  assert.deepEqual(await readDraft(host, file), { draft: null }, "nothing before the first write");
  const id = { at: 1700000000000, line: "ab12cd34", seq: 1 };
  assert.deepEqual(await writeDraft(host, draft(file, "edited\n", 1000), { id }), { written: true, id });
  assert.deepEqual(await readDraft(host, file), {
    draft: { v: 1, editor: "pane-a", space: "work", file: "/work/../secret/a b.txt", diskHash: "00ff00ff00ff00ff", diskSize: 12, text: "edited\n", at: 1000 },
    id,
  });
  const [only, ...rest] = files(host);
  assert.deepEqual(rest, []);
  assert.match(only, /^[^/]+\/[0-9a-f]{16}\.1700000000000-ab12cd34-1\.json$/);
  assert.ok(!only.includes("..") && !only.includes("secret") && !only.includes(" "), only);
});

test("each write of a line goes under a new name and deletes the line's earlier ones", async () => {
  const host = freshHost();
  const line = lineOf(host, A);
  await line.write({ mark: MARK, text: "one", at: 1 });
  await line.write({ mark: MARK, text: "two", at: 2 });
  const last = await line.write({ mark: MARK, text: "three", at: 3 });
  assert.deepEqual(last, { written: true, id: { at: 1002, line: "aaaaaaaa", seq: 3 } });
  assert.equal(await text(host, A), "three");
  assert.equal(files(host).length, 1);
  assert.match(files(host)[0], /\.1002-aaaaaaaa-3\.json$/);
});

test("an app that quits right after a write still leaves the new draft to read", async () => {
  const host = freshHost();
  const line = lineOf(host, A);
  await line.write({ mark: MARK, text: "before", at: 1 });
  // The write lands; then nothing more runs (the delete of the earlier one never comes).
  let landed = false;
  line.host = {
    ...host,
    writeTextFile: async (...args) => { await host.writeTextFile(...args); landed = true; return null; },
    exec: async (...args) => { if (landed) throw new Error("`herdr.exec`: the runtime is shutting down"); return host.exec(...args); },
  };
  await line.write({ mark: MARK, text: "after", at: 2 });
  assert.equal(files(host).length, 2, "both are on disk");
  assert.equal(await text(host, A), "after");
  line.host = host;
  await line.write({ mark: MARK, text: "third", at: 3 });
  assert.equal(files(host).length, 1, "the next write deletes both earlier ones it knows");
});

test("a write that fails leaves the last draft readable and says it failed", async () => {
  const host = freshHost();
  const line = lineOf(host, A);
  await line.write({ mark: MARK, text: "kept", at: 1 });
  line.host = { ...host, writeTextFile: async () => { throw new Error("`herdr.writeTextFile`: No space left on device"); } };
  const outcome = await line.write({ mark: MARK, text: "lost", at: 2 });
  assert.equal(outcome.written, false);
  assert.match(outcome.failure, /No space left/);
  assert.equal(await text(host, A), "kept");
});

test("a folder that can't be made is a failure, not a draft written", async () => {
  const host = freshHost();
  writeFileSync(`${host.appHome()}/data`, "a file where the folder goes\n");
  const outcome = await writeDraft(host, draft(A, "x", 1), { id: { at: 1, line: "aaaaaaaa", seq: 1 } });
  assert.equal(outcome.written, false);
  assert.ok(outcome.failure);
});

test("a text over 400,000 characters, over 1 MiB as a file, or a pane without a key is not written", async () => {
  const host = freshHost();
  const id = { at: 1, line: "aaaaaaaa", seq: 1 };
  await writeDraft(host, draft(A, "before", 1), { id });
  assert.deepEqual(await writeDraft(host, draft(A, "x".repeat(400001), 2), { id: { ...id, seq: 2 } }), { written: false, unfit: true });
  // Under 400,000 characters, yet 1,048,471 bytes of text before the record around it.
  assert.deepEqual(await writeDraft(host, draft(A, "가".repeat(349490) + "x", 2), { id: { ...id, seq: 2 } }), { written: false, unfit: true });
  assert.deepEqual(await writeDraft(host, draft({ ...A, editor: null }, "x", 1), { id }), { written: false, unfit: true });
  assert.equal(await text(host, A), "before");
});

test("a broken newest draft is passed over for the one before it, and another pane's, file's or space's is not read", async () => {
  const host = freshHost();
  await writeDraft(host, draft(A, "good", 1), { id: { at: 1, line: "aaaaaaaa", seq: 1 } });
  await writeDraft(host, draft(A, "newer", 2), { id: { at: 2, line: "aaaaaaaa", seq: 2 } });
  const [folder] = files(host)[0].split("/");
  const newest = files(host).find((f) => f.endsWith("-2.json"));
  writeFileSync(`${drafts(host)}/${newest}`, "{ broken");
  assert.equal(await text(host, A), "good");
  assert.equal(await text(host, { ...A, editor: "pane-b" }), null);
  assert.equal(await text(host, { ...A, file: "/work/other.md" }), null);
  assert.equal(await text(host, { ...A, space: "box" }), null);
  assert.ok(folder);
});

test("a drop deletes only the drafts its line knows: one never shown stays", async () => {
  const host = freshHost();
  // A draft of an earlier run, never read in this one.
  await writeDraft(host, draft(A, "earlier run", 1), { id: { at: 1, line: "zzzzzzzz", seq: 4 } });
  const line = lineOf(host, A);
  await line.write({ mark: MARK, text: "this run", at: 2 });
  assert.deepEqual(await line.drop(), { dropped: true });
  assert.equal(await text(host, A), "earlier run", "a draft the tab never showed is no line's to delete");
  // Once shown, it is known, with the earlier writes of its line.
  await writeDraft(host, draft(A, "earlier still", 0), { id: { at: 0, line: "zzzzzzzz", seq: 2 } });
  const shown = await readDraft(host, A);
  const next = lineOf(host, A, "bbbbbbbb");
  next.know(shown.id);
  assert.deepEqual(await next.drop(), { dropped: true });
  assert.deepEqual(files(host), []);
});

test("a first look that failed protects the draft it could not read across a restart", async () => {
  const base = freshHost();
  await writeDraft(base, draft(A, "A, never shown", 1), { id: { at: 1, line: "zzzzzzzz", seq: 1 } });
  const { state, host } = unreadable(base);
  assert.ok((await readDraft(host, A)).failure, "the look fails, not { draft: null }");
  // The tab types B meanwhile: its line writes it and knows nothing else.
  const first = lineOf(base, A, "bbbbbbbb");
  await first.write({ mark: MARK, text: "B", at: 2 });
  // Restart: a new line of the same pane reads B (the newest), shows it and types on.
  state.broken = false;
  const shown = await readDraft(base, A);
  assert.equal(shown.draft.text, "B");
  const second = lineOf(base, A, "cccccccc");
  second.know(shown.id);
  await second.write({ mark: MARK, text: "BC", at: 3 });
  const left = files(base).map((f) => f.split("/")[1]);
  assert.equal(left.length, 2, left.join(" "));
  assert.ok(left.some((n) => n.endsWith("-zzzzzzzz-1.json")), "A is still on disk, for the 30-day cleanup");
  assert.equal(await text(base, A), "BC");
});

test("a folder that can be entered but not listed, or not entered at all, is a failure, never none", async () => {
  const host = freshHost();
  await writeDraft(host, draft(A, "kept", 1), { id: { at: 1, line: "aaaaaaaa", seq: 1 } });
  const folder = `${drafts(host)}/${files(host)[0].split("/")[0]}`;
  const known = { aaaaaaaa: 1 };
  for (const mode of [0o111, 0o000]) {
    await withMode(folder, mode, async () => {
      assert.ok((await readDraft(host, A)).failure, `readDraft at ${mode.toString(8)}`);
      assert.ok((await listDraftKeys(host, A.editor)).failure, `listDraftKeys at ${mode.toString(8)}`);
      assert.ok((await dropDraft(host, A, { known })).failure, `dropDraft at ${mode.toString(8)}`);
      assert.ok((await hideOffered(host, { ...A, id: { at: 1, line: "aaaaaaaa", seq: 1 } })).failure, `hideOffered at ${mode.toString(8)}`);
    });
  }
  // The parent unreadable: the pane's folder can't be told gone.
  await withMode(drafts(host), 0o000, async () => {
    assert.ok((await readDraft(host, A)).failure);
    assert.ok((await listDraftKeys(host, A.editor)).failure);
  });
  assert.equal(await text(host, A), "kept", "nothing was deleted");
  // Surely not there: none, and a drop is done.
  const fresh = freshHost();
  assert.deepEqual(await readDraft(fresh, A), { draft: null });
  assert.deepEqual(await listDraftKeys(fresh, A.editor), { keys: [] });
  assert.deepEqual(await dropDraft(fresh, A, { known }), { dropped: true });
});

test("a folder shut between the listing and the delete fails the drop, and the draft stays", async () => {
  const host = freshHost();
  const line = lineOf(host, A);
  await line.write({ mark: MARK, text: "kept", at: 1 });
  const folder = `${drafts(host)}/${files(host)[0].split("/")[0]}`;
  const was = statSync(folder).mode & 0o777;
  let calls = 0;
  line.host = { ...host, exec: async (cmd, args) => { const r = await host.exec(cmd, args); if (++calls === 1) chmodSync(folder, 0o000); return r; } };
  let outcome;
  try { outcome = await line.drop(); } finally { chmodSync(folder, was); }
  assert.equal(outcome.dropped, undefined);
  assert.ok(outcome.failure);
  assert.equal(await text(host, A), "kept");
});

test("a delete that fails is a failure, and the draft comes back at the next read", async () => {
  const host = freshHost();
  const line = lineOf(host, A);
  await line.write({ mark: MARK, text: "older", at: 1 });
  line.host = { ...host, exec: async (cmd, args) => (args.some((a) => String(a).includes("rm -f")) ? { code: 1, stdout: "", stderr: "rm: Permission denied" } : host.exec(cmd, args)) };
  const outcome = await line.drop();
  assert.equal(outcome.dropped, undefined);
  assert.match(outcome.failure, /Permission denied/);
  assert.equal(await text(host, A), "older", "the tab may be gone: the draft is offered with the file again");
  line.host = host;
  assert.deepEqual(await line.drop(), { dropped: true }, "a later drop of the line deletes it");
  assert.deepEqual(files(host), []);
});

test("the pane's starting list names the files it has drafts of, hidden ones too", async () => {
  const host = freshHost();
  await writeDraft(host, draft(A, "a", 1), { id: { at: 1, line: "aaaaaaaa", seq: 1 } });
  await writeDraft(host, draft({ ...A, file: "/work/b.md" }, "b", 1), { id: { at: 1, line: "bbbbbbbb", seq: 1 } });
  await hideOffered(host, { ...A, file: "/work/b.md", id: { at: 1, line: "bbbbbbbb", seq: 1 } });
  await writeDraft(host, draft({ ...A, editor: "pane-b", file: "/work/c.md" }, "c", 1), { id: { at: 1, line: "cccccccc", seq: 1 } });
  const listed = await listDraftKeys(host, A.editor);
  assert.deepEqual(listed.keys.sort(), [fileKey("work", "/work/notes.md"), fileKey("work", "/work/b.md")].sort());
  assert.deepEqual(await listDraftKeys(host, null), { keys: [] });
});

test("only drafts not written for 30 days are cleaned, plain numbered names too, and the folders they leave empty", async () => {
  const host = freshHost();
  const now = Math.floor(Date.now() / 1000);
  const old = { ...A, editor: "old-pane" }, recent = { ...A, editor: "recent-pane" };
  await writeDraft(host, draft(old, "old", 1), { id: { at: 1, line: "aaaaaaaa", seq: 1 } });
  await writeDraft(host, draft(recent, "recent", 2), { id: { at: 2, line: "bbbbbbbb", seq: 1 } });
  const [oldPath] = files(host).filter((f) => readFileSync(`${drafts(host)}/${f}`, "utf8").includes('"old-pane"'));
  const [recentPath] = files(host).filter((f) => f !== oldPath);
  const recentFolder = recentPath.split("/")[0];
  utimesSync(`${drafts(host)}/${oldPath}`, now - 31 * DAY, now - 31 * DAY);
  utimesSync(`${drafts(host)}/${recentPath}`, now - 29 * DAY, now - 29 * DAY);
  const olderBuild = `${recentFolder}/${"0".repeat(16)}.3.json`;
  writeFileSync(`${drafts(host)}/${olderBuild}`, "{}\n");
  utimesSync(`${drafts(host)}/${olderBuild}`, now - 31 * DAY, now - 31 * DAY);
  const stranger = `${recentFolder}/notes.txt`;
  writeFileSync(`${drafts(host)}/${stranger}`, "not a draft\n");
  utimesSync(`${drafts(host)}/${stranger}`, now - 90 * DAY, now - 90 * DAY);
  const swept = await sweepDrafts(host, now);
  assert.deepEqual(swept.removed.sort(), [oldPath, olderBuild].sort());
  assert.deepEqual(files(host), [recentPath, stranger].sort());
  assert.equal(existsSync(`${drafts(host)}/${oldPath.split("/")[0]}`), false, "the emptied folder is gone");
  assert.deepEqual(await sweepDrafts(freshHost(), now), { removed: [] }, "no drafts folder yet");
});

test("orphan drafts of a file are other panes' newest, without the panes known open", async () => {
  const host = freshHost();
  const me = A, closed = { ...A, editor: "closed" }, open = { ...A, editor: "open" };
  const put = (pane, t, at, line) => writeDraft(host, draft(pane, t, at), { id: { at, line, seq: 1 } });
  await put(me, "mine", 50, "aaaaaaaa");
  await put(closed, "closed, older", 10, "bbbbbbbb");
  await put(closed, "closed", 20, "cccccccc");
  await put(open, "open", 30, "dddddddd");
  await put({ ...closed, file: "/work/other.md" }, "another file", 40, "eeeeeeee");
  await put({ ...closed, space: "box" }, "another space", 45, "ffffffff");
  const texts = async (live) => (await orphanDrafts(host, { ...me, live })).orphans.map((d) => [d.editor, d.text, d.id.line]);
  assert.deepEqual(await texts([]), [["open", "open", "dddddddd"], ["closed", "closed", "cccccccc"]]);
  assert.deepEqual(await texts(["open"]), [["closed", "closed", "cccccccc"]]);
  assert.deepEqual(await orphanDrafts(freshHost(), { ...me, live: [] }), { orphans: [] });
});

test("restoring an offer deletes only that draft and its line's earlier ones: what its pane wrote since stays", async () => {
  const host = freshHost();
  const theirs = { ...A, editor: "pane-b" };
  // pane-b's old line wrote "old" twice; it is offered.
  const oldLine = lineOf(host, theirs, "bbbbbbbb");
  await oldLine.write({ mark: MARK, text: "old, first", at: 1 });
  await oldLine.write({ mark: MARK, text: "old", at: 2 });
  const [offer] = (await orphanDrafts(host, { ...A, live: [] })).orphans;
  assert.equal(offer.text, "old");
  assert.equal(orphanCheck(offer, { live: [], now: await readOffered(host, { ...theirs, id: offer.id }) }), "restore");
  // Before the restore lands, pane-b opens again: a new line shows "old" and writes "new".
  const shown = await readDraft(host, theirs);
  const newLine = lineOf(host, theirs, "cccccccc");
  newLine.know(shown.id);
  await newLine.write({ mark: MARK, text: "new", at: 3 });
  // The restoring pane wrote its own draft; now the offered one goes.
  assert.deepEqual(await dropOffered(host, { ...theirs, id: offer.id }), { dropped: true });
  assert.equal(await text(host, theirs), "new", "pane-b's newer draft survives");
  // A later write of the offered line itself, made since the offer, stays too.
  await writeDraft(host, draft(theirs, "same line, later", 4), { id: { at: 9999, line: "bbbbbbbb", seq: 3 } });
  assert.deepEqual(await dropOffered(host, { ...theirs, id: offer.id }), { dropped: true });
  assert.equal(await text(host, theirs), "same line, later");
});

test("an orphan thrown away is hidden with its line's earlier drafts, offered to no pane, and its own pane reads it back", async () => {
  const host = freshHost();
  const late = { ...A, editor: "late" };
  const line = lineOf(host, late, "bbbbbbbb");
  await line.write({ mark: MARK, text: "late, older", at: 10 });
  await line.write({ mark: MARK, text: "late's text", at: 20 });
  const other = lineOf(host, { ...late, file: "/work/other.md" }, "cccccccc");
  await other.write({ mark: MARK, text: "another file", at: 30 });
  const texts = async (pane) => (await orphanDrafts(host, { ...pane, live: [] })).orphans.map((d) => [d.editor, d.text]);
  const [offer] = (await orphanDrafts(host, { ...A, live: [] })).orphans;
  assert.equal(offer.text, "late's text");
  assert.deepEqual(await hideOffered(host, { ...late, id: offer.id }), { hidden: true });
  assert.deepEqual(await texts(A), [], "not offered to the pane that threw it away");
  assert.deepEqual(await texts({ ...A, editor: "third" }), [], "nor to any other");
  assert.equal(files(host).length, 2, "nothing deleted");
  assert.equal(await text(host, { ...late, file: "/work/other.md" }), "another file", "the pane's other drafts stay shown");
  const back = await readDraft(host, late);
  assert.equal(back.draft.text, "late's text", "the pane it belongs to, starting late, reads it as its own");
  assert.deepEqual(back.id, offer.id);
  assert.deepEqual(await texts(A), [["late", "late's text"]], "read back, it is shown again");
  assert.deepEqual(await hideOffered(freshHost(), { ...late, id: offer.id }), { hidden: true }, "nothing to hide");
});

test("a drop asked while a write is under way lands after it: no draft is left", async () => {
  const host = freshHost();
  const g = gate();
  const line = lineOf(slowHost(host, g.shut), A);
  const written = line.write({ mark: MARK, text: "typed\n", at: 1000 });
  const dropped = line.drop();
  g.open();
  assert.equal((await written).written, true);
  assert.deepEqual(await dropped, { dropped: true });
  assert.deepEqual(await readDraft(host, A), { draft: null });
  assert.deepEqual(files(host), []);
});

test("of the steps asked during one under way only the last runs, and the draft holds the last text", async () => {
  const host = freshHost();
  const g = gate();
  const line = lineOf(slowHost(host, g.shut), A);
  const first = line.write({ mark: MARK, text: "one", at: 1 });
  const second = line.write({ mark: MARK, text: "two", at: 2 });
  const third = line.write({ mark: MARK, text: "three", at: 3 });
  g.open();
  assert.equal((await first).written, true);
  assert.deepEqual(await second, { skipped: true });
  assert.equal((await third).written, true);
  assert.equal(await text(host, A), "three");
  assert.equal(files(host).length, 1);
});

test("the pane's last write starts at once, never waits for the write under way, and a late one never reads over it", async () => {
  const host = freshHost();
  const g = gate();
  const line = lineOf(holding(host, g, "B"), A);
  const underWay = line.write({ mark: MARK, text: "B", at: 1 });
  // The close: the write of B has not answered; C is written beside it.
  const last = await Promise.race([line.last({ mark: MARK, text: "BC", at: 2 }), new Promise((resolve) => setTimeout(() => resolve("waited"), 3000))]);
  assert.equal(last.written, true, "not held behind the write under way");
  assert.equal(await text(host, A), "BC");
  g.open();
  assert.equal((await underWay).written, true);
  assert.equal(await text(host, A), "BC", "B landed later, under a lower number and an earlier time");
  assert.equal(files(host).length, 2, "the last write deletes nothing");
});

test("the pane's last write skips the step waiting for its turn and anything asked after it", async () => {
  const host = freshHost();
  const g = gate();
  const line = lineOf(holding(host, g, "A"), A);
  const underWay = line.write({ mark: MARK, text: "A", at: 1 });
  const waiting = line.write({ mark: MARK, text: "B", at: 2 });
  assert.equal((await line.last({ mark: MARK, text: "C", at: 3 })).written, true);
  assert.deepEqual(await waiting, { skipped: true }, "B waited for its turn when the pane closed");
  assert.deepEqual(await line.write({ mark: MARK, text: "D", at: 4 }), { skipped: true });
  assert.deepEqual(await line.drop(), { skipped: true });
  g.open();
  assert.equal((await underWay).written, true, "the write under way still lands, under a lower number");
  assert.equal(await text(host, A), "C");
  assert.equal(files(host).length, 2, "A and C, nothing written or deleted after the last write");
});

test("a line's write times never go back: its last write is its newest whatever the clock says", async () => {
  const host = freshHost();
  const g = gate();
  const times = [2000, 1000];
  const line = new DraftLine(holding(host, g, "A"), A, { line: "aaaaaaaa", now: () => times.shift() });
  const underWay = line.write({ mark: MARK, text: "A", at: 1 });
  assert.equal((await line.last({ mark: MARK, text: "B", at: 2 })).written, true);
  g.open();
  await underWay;
  assert.deepEqual(files(host).map((f) => f.split(".").slice(1, 2)[0]).sort(), ["2000-aaaaaaaa-1", "2000-aaaaaaaa-2"]);
  assert.equal(await text(host, A), "B");
});

test("a folder that can't be listed still takes a write under a new name; only the delete waits", async () => {
  const host = freshHost();
  await writeDraft(host, draft(A, "old", 1), { id: { at: 1, line: "aaaaaaaa", seq: 1 } });
  const folder = `${drafts(host)}/${files(host)[0].split("/")[0]}`;
  const id = { at: 2, line: "aaaaaaaa", seq: 2 };
  await withMode(folder, 0o300, async () => {
    assert.ok((await readDraft(host, A)).failure, "the folder can't be listed");
    assert.deepEqual(await writeDraft(host, draft(A, "new", 2), { id, known: { aaaaaaaa: 1 } }), { written: true, id });
  });
  assert.equal(await text(host, A), "new");
  assert.equal(files(host).length, 2, "the known older write waits for a write or drop that can list");
});

test("a pane reads its newest draft from its shown and hidden ones together, and shows a hidden one again", async () => {
  const host = freshHost();
  await writeDraft(host, draft(A, "previous", 1), { id: { at: 1, line: "aaaaaaaa", seq: 1 } });
  await writeDraft(host, draft(A, "last", 2), { id: { at: 2, line: "aaaaaaaa", seq: 2 } });
  // Another pane threw away "last" as an orphan; "previous" was a slower write that landed after.
  const folder = `${drafts(host)}/${files(host)[0].split("/")[0]}`;
  const key = files(host)[0].split("/")[1].split(".")[0];
  renameSync(`${folder}/${key}.2-aaaaaaaa-2.json`, `${folder}/${key}.2-aaaaaaaa-2.hidden.json`);
  const got = await readDraft(host, A);
  assert.equal(got.draft.text, "last");
  assert.deepEqual(got.id, { at: 2, line: "aaaaaaaa", seq: 2 });
  assert.ok(files(host).some((f) => f.endsWith(`${key}.2-aaaaaaaa-2.json`)), "shown again");
});

test("an editor folder the cleanup or the orphan search can't list leaves the listing partial", async () => {
  const host = freshHost();
  const now = Math.floor(Date.now() / 1000);
  const shut = { ...A, editor: "shut-pane" }, open = { ...A, editor: "open-pane" };
  await writeDraft(host, draft(shut, "shut", 1), { id: { at: 1, line: "aaaaaaaa", seq: 1 } });
  const shutFolder = files(host)[0].split("/")[0];
  await writeDraft(host, draft(open, "open", 2), { id: { at: 2, line: "bbbbbbbb", seq: 1 } });
  for (const f of files(host)) utimesSync(`${drafts(host)}/${f}`, now - 31 * DAY, now - 31 * DAY);
  const openPath = files(host).find((f) => !f.startsWith(shutFolder));
  await withMode(`${drafts(host)}/${shutFolder}`, 0o111, async () => {
    const found = await orphanDrafts(host, { ...A, editor: "me" });
    assert.deepEqual(found.orphans.map((o) => o.text), ["open"], "the folders it could list are offered");
    assert.equal(found.partial, true);
    assert.deepEqual(await sweepDrafts(host, now), { removed: [openPath], partial: true });
  });
  const [shutPath] = files(host);
  assert.ok(shutPath.startsWith(shutFolder), "the shut folder's draft is still there");
  assert.deepEqual(await sweepDrafts(host, now), { removed: [shutPath] }, "once it can be listed the cleanup is whole");
});

test("a draft written outside a line, under newLineId, is read back and listed as the pane's", async () => {
  const host = freshHost();
  const id = { at: 5000, line: newLineId(), seq: 1 };
  assert.equal((await writeDraft(host, draft(A, "handed", 1), { id })).written, true);
  assert.equal(await text(host, A), "handed");
  assert.deepEqual((await listDraftKeys(host, A.editor)).keys, [fileKey(A.space, A.file)]);
});

test("a line that takes over a draft writes after it, though the clock is behind the draft's time", async () => {
  const host = freshHost();
  await writeDraft(host, draft(A, "shown", 1), { id: { at: 2000, line: "aaaaaaaa", seq: 1 } });
  const shown = await readDraft(host, A);
  const next = new DraftLine(host, A, { line: "bbbbbbbb", now: () => 1000 });
  next.know(shown.id);
  // The pane's close writes and deletes nothing, so both drafts are on disk to choose from.
  assert.equal((await next.last({ mark: MARK, text: "typed after", at: 2 })).written, true);
  assert.equal(files(host).length, 2);
  assert.equal(await text(host, A), "typed after");
});
