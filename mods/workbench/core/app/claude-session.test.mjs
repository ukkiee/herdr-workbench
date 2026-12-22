// bun claude-session.test.mjs: finding a Claude Code session's record from its terminal and
// reading what the Agent Section shows from it. The record is a real file under a temporary
// folder, read by RECORD_SCRIPT in sh as the mod reads it, grown, cut short and replaced between
// reads. Its lines have the keys and number shapes of Claude Code's session records with made-up
// values.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, mkdirSync, readFileSync, realpathSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { pidOf, findSession, projectFolder, readRecord, takeRecord, lookBack, askedModel, RECORD_MAX } from "./claude-session.js";

const base = realpathSync(tempDir("claude-session-"));
const shExec = async (command, args, options) => {
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
  if (r.error) throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
const readFile = async (path) => { try { return readFileSync(path, "utf8"); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };
const port = { exec: shExec, readFile };

// The pid: the foreground process Herdr's terminals() gives for the agent's terminal.
{
  const terminals = [{ address: "t1", pid: 100, foreground: { pid: 4242, name: "claude" } }, { address: "t2", state: "live" }];
  assert.equal(pidOf(terminals, "t1"), 4242);
  assert.equal(pidOf(terminals, "t2"), null);
  assert.equal(pidOf(terminals, "t3"), null);
  assert.equal(pidOf(null, "t1"), null);
}

// The session file: the account folder that has sessions/<pid>.json for this pid; the record is
// under projects/ by the session's folder with every character but letters and digits a dash.
const account = (name) => {
  const path = join(base, name);
  mkdirSync(join(path, "sessions"), { recursive: true });
  mkdirSync(join(path, "projects"), { recursive: true });
  return { kind: "claude", path, real: path, sessions: join(path, "sessions"), projects: join(path, "projects") };
};
const main = account(".claude"), sub = account(".claude-2");
const accounts = [main, sub, { kind: "codex", path: join(base, ".codex"), real: join(base, ".codex"), sessions: join(base, ".codex", "sessions"), projects: null }];
writeFileSync(join(sub.path, "sessions", "4242.json"), JSON.stringify({ pid: 4242, sessionId: "0000-aaaa", cwd: "/work/my repo.x", version: "2.1.300", kind: "interactive" }));
writeFileSync(join(main.path, "sessions", "5151.json"), JSON.stringify({ pid: 9999, sessionId: "0000-bbbb", cwd: "/w" }));
{
  assert.equal(projectFolder("/work/my repo.x"), "-work-my-repo-x");
  const found = await findSession(port, accounts, 4242);
  assert.deepEqual(found, { ok: true, session: { account: sub.path, sessionId: "0000-aaaa", cwd: "/work/my repo.x", version: "2.1.300",
    path: join(sub.path, "projects", "-work-my-repo-x", "0000-aaaa.jsonl") } });
  assert.deepEqual(await findSession(port, accounts, 7777), { ok: true, session: null }, "no account has it");
  assert.deepEqual(await findSession(port, accounts, 5151), { ok: true, session: null }, "a file of another process");
  const broken = await findSession({ readFile: async () => { throw new Error("EACCES: denied"); } }, accounts, 4242);
  assert.equal(broken.ok, false);
  assert.equal(broken.msg.key, "status.recordFailed");
}

// Record lines, in Claude Code's shapes. Each response is a request line, then one assistant
// line per content block that repeats the same message id, request id and usage.
const T0 = Date.parse("2026-12-01T10:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();
const request = (id, at, ttl = "1h") => JSON.stringify({ type: "api-request", sessionId: "0000-aaaa", id, timestamp: iso(at), version: "2.1.300",
  querySource: "main_thread", params: { model: "claude-opus-5-5", max_tokens: 64000 }, cacheControl: [{ path: [], value: { type: "ephemeral", ttl, scope: "x" } }] });
const usage = (input, write1h, write5m, read, output) => ({ input_tokens: input, cache_creation_input_tokens: write1h + write5m, cache_read_input_tokens: read,
  output_tokens: output, output_tokens_details: { thinking_tokens: 0 }, server_tool_use: { web_search_requests: 0, web_fetch_requests: 0 },
  service_tier: "standard", cache_creation: { ephemeral_1h_input_tokens: write1h, ephemeral_5m_input_tokens: write5m }, inference_geo: "global", iterations: [], speed: "standard", fallback_credit: null });
const answer = ({ msg, req, ref, at, use, model = "claude-opus-5-5", effort = "high", sidechain = false }) => JSON.stringify({
  parentUuid: "p", isSidechain: sidechain, message: { model, id: msg, type: "message", role: "assistant", content: [{ type: "text", text: "made up" }], stop_reason: "end_turn", usage: use },
  requestId: req, requestRef: ref, requestedModel: model, promptCacheRequested: "1h", type: "assistant", uuid: "u", timestamp: iso(at),
  effort, perTurnEffort: effort, sessionId: "0000-aaaa", version: "2.1.300", cwd: "/work/my repo.x", gitBranch: "main" });
const user = (text) => JSON.stringify({ type: "user", message: { role: "user", content: text }, timestamp: iso(T0) });
const synthetic = JSON.stringify({ type: "assistant", isSidechain: false, message: { model: "<synthetic>", id: "syn", usage: usage(0, 0, 0, 0, 0) }, requestId: "x", timestamp: iso(T0 + 999999) });

const recordPath = join(sub.path, "projects", "-work-my-repo-x", "0000-aaaa.jsonl");
mkdirSync(join(sub.path, "projects", "-work-my-repo-x"), { recursive: true });
const u1 = usage(10, 20000, 0, 100000, 500), u2 = usage(2, 1000, 0, 120000, 300);
writeFileSync(recordPath, [
  user("hello"), request("r1", T0), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 4000, use: u1 }),
  answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 4100, use: u1 }), synthetic,
  answer({ msg: "s1", req: "qs", ref: "rs", at: T0 + 5000, use: usage(5, 0, 900, 50000, 99), sidechain: true }),
  request("r2", T0 + 60000), answer({ msg: "m2", req: "q2", ref: "r2", at: T0 + 65000, use: u2 }), "",
].join("\n"));

// Opus 5.5 per MTok: $4 in, $8 1h write, $0.20 read, $20 out.
// m1: 10×4 + 20000×8 + 100000×0.2 + 500×20 = 40 + 160000 + 20000 + 10000 = 190040
// m2: 2×4 + 1000×8 + 120000×0.2 + 300×20 = 8 + 8000 + 24000 + 6000 = 38008
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≈ ${expected}`);
let record;
{
  const read = await readRecord(port, recordPath, null);
  assert.equal(read.ok, true);
  record = takeRecord(null, read.chunk);
  // Counted once each, synthetic and sidechain lines left out; the record read whole.
  assert.equal(record.tokens, (10 + 20000 + 100000 + 500) + (2 + 1000 + 120000 + 300));
  near(record.cost, (190040 + 38008) / 1e6);
  assert.equal(record.since, null, "read from its start");
  // The last response: its model, effort, version, the context it sent, and the cache it kept
  // from its request's start for the request's TTL.
  assert.deepEqual(record.last, { model: "claude-opus-5-5", requested: "claude-opus-5-5", effort: "high", version: "2.1.300", at: T0 + 65000,
    context: 2 + 1000 + 120000, cacheFrom: T0 + 60000, ttl: "1h" });
}

// A message sent with no response yet: the record holds its requests alone, and the newest names
// the model and effort asked for. A request naming no effort: the model alone. No request: nothing.
{
  const asking = join(sub.path, "projects", "-work-my-repo-x", "0000-asking.jsonl");
  const asks = (id, at, model, effort) => JSON.stringify({ ...JSON.parse(request(id, at)), params: { model, max_tokens: 64000, output_config: { effort } } });
  writeFileSync(asking, [user("hello"), asks("r1", T0, "claude-sonnet-5-5", "low"), asks("r2", T0 + 1000, "claude-opus-5-5", "xhigh"), ""].join("\n"));
  const asked = takeRecord(null, (await readRecord(port, asking, null)).chunk);
  assert.equal(asked.last, null);
  assert.deepEqual(askedModel(asked), { model: "claude-opus-5-5", effort: "xhigh" });
  writeFileSync(asking, [user("hello"), request("r1", T0), ""].join("\n"));
  assert.deepEqual(askedModel(takeRecord(null, (await readRecord(port, asking, null)).chunk)), { model: "claude-opus-5-5", effort: null });
  writeFileSync(asking, [user("hello"), ""].join("\n"));
  assert.equal(askedModel(takeRecord(null, (await readRecord(port, asking, null)).chunk)), null);
  assert.equal(askedModel(null), null, "no record file yet");
}

// Unchanged: nothing read again.
{
  const read = await readRecord(port, recordPath, record);
  assert.equal(read.chunk.text, "");
  assert.equal(takeRecord(record, read.chunk), record, "the same record when nothing new");
}

// Grown: only the new bytes are read; a line still being written waits for its end. A request
// with a 5-minute cache after a model change.
{
  const before = readFileSync(recordPath).length;
  appendFileSync(recordPath, request("r3", T0 + 120000, "5m") + "\n" + answer({ msg: "m3", req: "q3", ref: "r3", at: T0 + 121000, use: usage(1, 0, 400, 0, 50), model: "claude-unknown-9" }).slice(0, 80));
  const read = await readRecord(port, recordPath, record);
  assert.equal(read.chunk.from, before, "read from where the last read ended");
  record = takeRecord(record, read.chunk);
  assert.equal(record.last.at, T0 + 65000, "the cut line isn't read yet");
  const rest = answer({ msg: "m3", req: "q3", ref: "r3", at: T0 + 121000, use: usage(1, 0, 400, 0, 50), model: "claude-unknown-9" }).slice(80);
  appendFileSync(recordPath, rest + "\n");
  record = takeRecord(record, (await readRecord(port, recordPath, record)).chunk);
  assert.equal(record.last.model, "claude-unknown-9");
  assert.equal(record.last.ttl, "5m");
  assert.equal(record.last.cacheFrom, T0 + 120000);
  // A model without a price: its tokens count, the amount is gone (no partial sum shown as whole).
  assert.equal(record.tokens, 120510 + 121302 + 451);
  assert.equal(record.cost, null);
}

// A record past the read limit: only its tail is read, its first cut line left out, and the
// counts say from when they count.
{
  const big = join(sub.path, "projects", "-work-my-repo-x", "big.jsonl");
  const filler = user("x".repeat(400));
  const lines = [request("r0", T0), answer({ msg: "m0", req: "q0", ref: "r0", at: T0 + 1000, use: u1 })];
  for (let i = 0; i < 20; i++) lines.push(filler);
  lines.push(request("r9", T0 + 50000), answer({ msg: "m9", req: "q9", ref: "r9", at: T0 + 51000, use: u2 }), "");
  writeFileSync(big, lines.join("\n"));
  const read = await readRecord(port, big, null, { max: 4000 });
  assert.ok(read.chunk.from > 0);
  const tail = takeRecord(null, read.chunk);
  assert.equal(tail.tokens, 2 + 1000 + 120000 + 300, "only the response in the tail");
  assert.equal(tail.since, T0 + 51000);
  assert.ok(RECORD_MAX >= 512 * 1024);
}

// A read past the start whose bytes hold no response (a tool result larger than they are): the
// last response before them is looked for once, with its request's start for the cache, and the
// counts start at it. Nothing in the bytes looked in: the read before's response stays, nothing
// counted; another file at the path keeps none.
{
  const long = join(sub.path, "projects", "-work-my-repo-x", "long.jsonl");
  const filler = user("x".repeat(400));
  const fillers = (n) => Array.from({ length: n }, () => filler);
  writeFileSync(long, [request("r0", T0), answer({ msg: "m0", req: "q0", ref: "r0", at: T0 + 1000, use: u1 }),
    request("r1", T0 + 2000), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 3000, use: u2 }), ...fillers(20), ""].join("\n"));
  const tail = takeRecord(null, (await readRecord(port, long, null, { max: 4000 })).chunk);
  assert.equal(tail.last, null, "no response in the bytes read");
  let asked = 0;
  const counting = { exec: async (...a) => { asked++; return shExec(...a); } };
  const back = await lookBack(counting, long, tail, null);
  assert.ok(back.ok);
  assert.deepEqual([back.record.last.at, back.record.last.cacheFrom, back.record.last.ttl], [T0 + 3000, T0 + 2000, "1h"]);
  assert.deepEqual([back.record.tokens, back.record.since, back.record.offset], [2 + 1000 + 120000 + 300, T0 + 3000, tail.offset]);
  assert.equal((await lookBack(counting, long, back.record, null)).record, back.record, "looked once");
  assert.equal(asked, 1);

  appendFileSync(long, [...fillers(20), ""].join("\n"));
  const jumped = takeRecord(back.record, (await readRecord(port, long, back.record, { max: 4000 })).chunk);
  assert.equal(jumped.last, null, "grown past the limit again: read afresh");
  const kept = await lookBack(port, long, jumped, back.record, { back: 4000 });
  assert.deepEqual([kept.record.last?.at, kept.record.tokens, kept.record.since], [T0 + 3000, 0, null]);
  assert.equal((await lookBack(port, long, jumped, { ...back.record, inode: "1" }, { back: 4000 })).record.last, null);
  const cant = await lookBack({ exec: async () => { throw new Error("busy"); } }, long, jumped, back.record);
  assert.deepEqual([cant.ok, cant.msg], [false, { key: "status.recordFailed", args: { detail: "busy" } }]);
  // A look that failed leaves the read before's response for the next look to fall back on.
  assert.deepEqual([cant.record.last, cant.record.looked, cant.record.fallback?.at], [null, undefined, T0 + 3000]);
  const retried = await lookBack(port, long, cant.record, cant.record, { back: 4000 });
  assert.deepEqual([retried.record.last?.at, retried.record.looked, retried.record.fallback], [T0 + 3000, true, null]);
}

// The bytes looked in end with one line that holds an assistant message inside it (a progress
// record of a sub-agent): it isn't a response, and the response before it is found.
{
  const nested = join(sub.path, "projects", "-work-my-repo-x", "nested.jsonl");
  const filler = user("x".repeat(400));
  const progress = JSON.stringify({ type: "progress", data: { message: { type: "assistant", isSidechain: false, message: { model: "claude-haiku-5-5", id: "mp", usage: u1 } } }, timestamp: iso(T0 + 9000) });
  writeFileSync(nested, [request("r1", T0), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 3000, use: u2 }), progress, ...Array.from({ length: 20 }, () => filler), ""].join("\n"));
  const tail = takeRecord(null, (await readRecord(port, nested, null, { max: 4000 })).chunk);
  const back = await lookBack(port, nested, tail, null);
  assert.deepEqual([back.record.last?.model, back.record.last?.at, back.record.last?.cacheFrom], ["claude-opus-5-5", T0 + 3000, T0]);
  // Three of them, with the response among the newest four candidates: found. Four, the response
  // past what a look hands over: no response, and not the read before's either.
  const many = (n) => [request("r1", T0), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 3000, use: u2 }), ...Array.from({ length: n }, () => progress), ...Array.from({ length: 20 }, () => filler), ""].join("\n");
  writeFileSync(nested, many(3));
  const three = await lookBack(port, nested, takeRecord(null, (await readRecord(port, nested, null, { max: 4000 })).chunk), null);
  assert.equal(three.record.last?.at, T0 + 3000);
  writeFileSync(nested, many(4));
  const four = await lookBack(port, nested, takeRecord(null, (await readRecord(port, nested, null, { max: 4000 })).chunk), three.record);
  assert.deepEqual([four.ok, four.record.last, four.record.looked], [true, null, true]);
}

// The last response is one block of 80 KiB: it is found, not the response before it.
{
  const big = join(sub.path, "projects", "-work-my-repo-x", "big.jsonl");
  const filler = user("x".repeat(400));
  const blocks = answer({ msg: "m2", req: "q2", ref: "r2", at: T0 + 6000, use: u1 }).replace('{"parentUuid"', `{"pad":"${"y".repeat(80 * 1024)}","parentUuid"`);
  assert.ok(blocks.length > 80 * 1024, `the response line is ${blocks.length} bytes`);
  writeFileSync(big, [request("r1", T0), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 3000, use: u2 }), request("r2", T0 + 5000), blocks, ...Array.from({ length: 20 }, () => filler), ""].join("\n"));
  const back = await lookBack(port, big, takeRecord(null, (await readRecord(port, big, null, { max: 4000 })).chunk), null);
  assert.deepEqual([back.record.last?.at, back.record.last?.cacheFrom], [T0 + 6000, T0 + 5000]);
}

// Six "<synthetic>" lines after the newest response, more than a look hands over: they are no
// candidates, and the response before them is found.
{
  const trailing = join(sub.path, "projects", "-work-my-repo-x", "trailing.jsonl");
  const filler = user("x".repeat(400));
  const real = answer({ msg: "m2", req: "q2", ref: "r2", at: T0 + 6000, use: u1, model: "claude-sonnet-5-5" });
  writeFileSync(trailing, [request("r1", T0), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 3000, use: u2 }), request("r2", T0 + 5000), real,
    ...Array.from({ length: 6 }, () => synthetic), ...Array.from({ length: 20 }, () => filler), ""].join("\n"));
  const back = await lookBack(port, trailing, takeRecord(null, (await readRecord(port, trailing, null, { max: 4000 })).chunk), null);
  assert.deepEqual([back.record.last?.model, back.record.last?.at, back.record.last?.cacheFrom], ["claude-sonnet-5-5", T0 + 6000, T0 + 5000]);
}

// The newest response quotes a sidechain line and a synthetic model in its tool input: the sh
// leaves it out of the candidates by those bytes, so the response before it is found (a known limit).
{
  const quoting = join(sub.path, "projects", "-work-my-repo-x", "quoting.jsonl");
  const filler = user("x".repeat(400));
  const quoted = answer({ msg: "m2", req: "q2", ref: "r2", at: T0 + 6000, use: u1 }).replace('"isSidechain"', '"input":{"isSidechain":true,"model":"<synthetic>"},"isSidechain"');
  assert.ok(quoted.includes('"isSidechain":true') && quoted.includes('"model":"<synthetic>"'), "the quote holds both as bytes");
  writeFileSync(quoting, [request("r1", T0), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 3000, use: u2 }), request("r2", T0 + 5000), quoted, ...Array.from({ length: 20 }, () => filler), ""].join("\n"));
  const back = await lookBack(port, quoting, takeRecord(null, (await readRecord(port, quoting, null, { max: 4000 })).chunk), null);
  assert.deepEqual([back.record.last?.at, back.record.last?.cacheFrom], [T0 + 3000, T0]);
}

// Sixteen small responses each naming a request line of 600 KiB: one exec prints at most
// ANSWER_BYTES whatever the request lines weigh, and a request line too long to hand over leaves
// the response's cache start at its own time.
{
  const heavy = join(sub.path, "projects", "-work-my-repo-x", "heavy.jsonl");
  const filler = user("x".repeat(400));
  const big = JSON.stringify({ type: "api-request", sessionId: "0000-aaaa", id: "rb", timestamp: iso(T0), version: "2.1.300", pad: "p".repeat(600 * 1024) });
  const small = Array.from({ length: 16 }, (_, i) => answer({ msg: `m${i}`, req: `q${i}`, ref: "rb", at: T0 + 1000 + i, use: u1 }));
  writeFileSync(heavy, [big, ...small, ...Array.from({ length: 20 }, () => filler), ""].join("\n"));
  let printed = 0;
  const measuring = { exec: async (...a) => { const r = await shExec(...a); printed = Math.max(printed, Buffer.byteLength(r.stdout ?? "")); return r; } };
  const back = await lookBack(measuring, heavy, takeRecord(null, (await readRecord(port, heavy, null, { max: 4000 })).chunk), null);
  assert.deepEqual([back.record.last?.at, back.record.last?.cacheFrom], [T0 + 1015, T0 + 1015]);
  assert.ok(printed <= 4 * 1024 * 1024, `one exec printed ${printed} bytes`);
  assert.ok(printed < 600 * 1024, "the request line too long is not handed over");
}

// Lines of 4 MiB that hold a request's or a response's marks inside them (a sub-agent's progress,
// a tool input naming another request first) cost awk one pass each: the look ends well within
// its 10 s, and the response before them keeps its own request's start.
{
  const huge = join(sub.path, "projects", "-work-my-repo-x", "huge.jsonl");
  const filler = user("x".repeat(400));
  const pad = "p".repeat(4 * 1024 * 1024);
  const progress = JSON.stringify({ type: "progress", data: { request: { type: "api-request", id: "rn", timestamp: iso(T0) } }, pad, timestamp: iso(T0 + 1000) });
  const twoRefs = answer({ msg: "m0", req: "q0", ref: "r0", at: T0 + 2000, use: u2 })
    .replace('[{"type":"text","text":"made up"}]', JSON.stringify([{ type: "tool_use", id: "t", name: "x", input: { requestRef: "rn", pad } }]));
  assert.ok(twoRefs.indexOf('"requestRef":"rn"') > 0 && twoRefs.indexOf('"requestRef":"rn"') < twoRefs.indexOf('"requestRef":"r0"'), "the tool input's requestRef comes first");
  writeFileSync(huge, [request("r0", T0 - 60000), progress, twoRefs, request("r1", T0 + 5000), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 6000, use: u1 }),
    ...Array.from({ length: 20 }, () => filler), ""].join("\n"));
  const tail = takeRecord(null, (await readRecord(port, huge, null, { max: 4000 })).chunk);
  const began = performance.now();
  const back = await lookBack(port, huge, tail, null);
  const took = performance.now() - began;
  assert.deepEqual([back.ok, back.record.last?.at, back.record.last?.cacheFrom], [true, T0 + 6000, T0 + 5000]);
  assert.ok(took < 2000, `the look took ${Math.round(took)} ms`);
}

// Without awk the look fails, with the reason: the response before falls back and the next read
// looks again, rather than the look counting as done.
{
  const bare = join(base, "bin-no-awk");
  mkdirSync(bare);
  for (const tool of ["tail", "head", "ls", "wc", "sed", "tr", "grep", "cat"]) {
    const at = spawnSync("/bin/sh", ["-c", `command -v ${tool}`], { encoding: "utf8" }).stdout.trim();
    if (at) symlinkSync(at, join(bare, tool));
  }
  const noAwk = { exec: async (command, args, options) => {
    const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout, env: { ...process.env, PATH: bare } });
    if (r.error) throw r.error;
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  } };
  const plain = join(sub.path, "projects", "-work-my-repo-x", "plain.jsonl");
  writeFileSync(plain, [request("r1", T0), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 3000, use: u2 }), ...Array.from({ length: 20 }, () => user("x".repeat(400))), ""].join("\n"));
  const tail = takeRecord(null, (await readRecord(port, plain, null, { max: 4000 })).chunk);
  const before = { ...tail, last: { at: T0 + 1 } };
  const failed = await lookBack(noAwk, plain, tail, before);
  assert.deepEqual([failed.ok, failed.record.looked, failed.record.fallback?.at], [false, undefined, T0 + 1]);
}

// The candidates found, a line that then can't be taken out whole (tail failing, or the file cut
// short meanwhile) fails the look as a missing awk does: the response before falls back and the
// next read looks again. tail stands in for the real one: the first call (the window the
// candidates are picked from) runs it, the later ones fail or cut the file first.
{
  const shims = join(base, "bin-tail");
  mkdirSync(shims);
  const realTail = spawnSync("/bin/sh", ["-c", "command -v tail"], { encoding: "utf8" }).stdout.trim();
  writeFileSync(join(shims, "tail"), [
    "#!/bin/sh",
    "n=$(cat \"$TAIL_COUNT\" 2>/dev/null || echo 0); n=$((n + 1)); echo $n > \"$TAIL_COUNT\"",
    `[ "$n" -le 1 ] && exec ${realTail} "$@"`,
    "case $TAIL_MODE in fail) echo 'tail: read error' >&2; exit 1;; cut) : > \"$TAIL_FILE\"; exec " + realTail + " \"$@\";; esac",
    "",
  ].join("\n"));
  chmodSync(join(shims, "tail"), 0o755);
  const plain = join(sub.path, "projects", "-work-my-repo-x", "taken.jsonl");
  for (const mode of ["fail", "cut"]) {
    writeFileSync(plain, [request("r1", T0), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 3000, use: u2 }), ...Array.from({ length: 20 }, () => user("x".repeat(400))), ""].join("\n"));
    const count = join(base, `tail-count-${mode}`);
    const shimmed = { exec: async (command, args, options) => {
      const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout,
        env: { ...process.env, PATH: `${shims}:${process.env.PATH}`, TAIL_COUNT: count, TAIL_MODE: mode, TAIL_FILE: plain } });
      if (r.error) throw r.error;
      return { code: r.status, stdout: r.stdout, stderr: r.stderr };
    } };
    const tail = takeRecord(null, (await readRecord(port, plain, null, { max: 4000 })).chunk);
    const before = { ...tail, last: { at: T0 + 1 } };
    const failed = await lookBack(shimmed, plain, tail, before);
    assert.deepEqual([failed.ok, failed.record.looked, failed.record.fallback?.at], [false, undefined, T0 + 1], mode);
    assert.equal(failed.msg.key, "status.recordFailed", mode);
  }
}

// The response just before the first bytes read: looked for in the `back` bytes before where those
// bytes start, not before where they end, and a response cut by their start is found whole.
{
  const near = join(sub.path, "projects", "-work-my-repo-x", "near.jsonl");
  const head = [request("r1", T0), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 3000, use: u2 }), ""].join("\n");
  const filler = user("x".repeat(400));
  const fillers = Array.from({ length: 10 }, () => filler).join("\n") + "\n";
  writeFileSync(near, head + fillers);
  const size = Buffer.byteLength(head + fillers);
  const tail = takeRecord(null, (await readRecord(port, near, null, { max: 4000 })).chunk);
  // The response ends within 4000 bytes of where the read starts, but not of where it ends.
  assert.ok(tail.last === null && Buffer.byteLength(head) > size - 8000 && Buffer.byteLength(head) < size - 4000);
  const back = await lookBack(port, near, tail, null, { back: 4000 });
  assert.equal(back.record.last?.at, T0 + 3000);
  // Cut by the read's start: its line begins before the bytes looked in.
  const cut = takeRecord(null, (await readRecord(port, near, null, { max: size - Buffer.byteLength(head) + 200 })).chunk);
  assert.equal(cut.last, null);
  assert.equal((await lookBack(port, near, cut, null, { back: 4000 })).record.last?.at, T0 + 3000);
}

// The bytes looked through start inside a line, one byte into a character of three: that line is
// cut by where the look starts, not a line taken out short, so the look doesn't fail on it.
{
  const wide = join(sub.path, "projects", "-work-my-repo-x", "wide.jsonl");
  const first = request("r1", T0) + "\n";
  const response = JSON.stringify({ note: "가".repeat(200), ...JSON.parse(answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 3000, use: u2 })) });
  const fillers = Array.from({ length: 12 }, () => user("x".repeat(400))).join("\n") + "\n";
  writeFileSync(wide, first + response + "\n" + fillers);
  const tail = takeRecord(null, (await readRecord(port, wide, null, { max: 4000 })).chunk);
  assert.ok(tail.last === null && tail.start > Buffer.byteLength(first + response), "the response is before the bytes read");
  const inside = Buffer.byteLength(first + '{"note":"') + 3 * 10 + 1;
  const looked = await lookBack(port, wide, tail, null, { back: tail.start - inside });
  assert.deepEqual([looked.ok, looked.msg, looked.record.looked], [true, undefined, true]);
}

// Cut short in place (the same file, smaller than the read before ended): what the read before
// found is no longer in it, so it isn't kept.
{
  const shrunk = join(sub.path, "projects", "-work-my-repo-x", "shrunk.jsonl");
  const filler = user("x".repeat(400));
  const fillers = (n) => Array.from({ length: n }, () => filler);
  writeFileSync(shrunk, [request("r1", T0), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 3000, use: u2 }), ...fillers(30), ""].join("\n"));
  const first = await lookBack(port, shrunk, takeRecord(null, (await readRecord(port, shrunk, null, { max: 4000 })).chunk), null);
  assert.equal(first.record.last?.at, T0 + 3000);
  writeFileSync(shrunk, [...fillers(20), ""].join("\n"));
  const after = takeRecord(first.record, (await readRecord(port, shrunk, first.record, { max: 4000 })).chunk);
  assert.equal(after.inode, first.record.inode, "the same file");
  assert.equal((await lookBack(port, shrunk, after, first.record, { back: 4000 })).record.last, null);
}

// Replaced by a new file (Claude Code moves a record aside and starts it again): read afresh.
{
  renameSync(recordPath, recordPath + ".superseded-1");
  writeFileSync(recordPath, [request("r1", T0), answer({ msg: "m1", req: "q1", ref: "r1", at: T0 + 4000, use: u1 }), ""].join("\n"));
  const fresh = takeRecord(record, (await readRecord(port, recordPath, record)).chunk);
  assert.equal(fresh.tokens, 10 + 20000 + 100000 + 500);
  near(fresh.cost, 190040 / 1e6);
}

// A record that is a link: another file behind it, of the same size, is read afresh.
{
  const link = join(base, "linked.jsonl"), behind = join(base, "behind.jsonl");
  writeFileSync(behind, "one\n");
  symlinkSync(behind, link);
  const { chunk } = await readRecord(port, link, null);
  writeFileSync(join(base, "next.jsonl"), "two\n");
  renameSync(join(base, "next.jsonl"), behind);
  assert.equal((await readRecord(port, link, { inode: chunk.inode, offset: chunk.size })).chunk.text, "two\n");
}

// Missing: no record yet. Unreadable: a failure with the reason.
{
  assert.deepEqual(await readRecord(port, join(base, "none.jsonl"), null), { ok: true, chunk: null });
  const locked = join(base, "locked.jsonl");
  writeFileSync(locked, request("r1", T0) + "\n");
  chmodSync(locked, 0o000);
  const read = await readRecord(port, locked, null);
  chmodSync(locked, 0o600);
  assert.equal(read.ok, false);
  assert.equal(read.msg.key, "status.recordFailed");
  // Fewer bytes than the header says (tail or head failed, or the file was cut meanwhile): a failure,
  // as those bytes would never be read again. Text of any language counts by its bytes.
  const short = (text, size) => readRecord({ exec: async () => ({ code: 0, stdout: "@@record 7 " + size + " 0\n" + text, stderr: "tail: read error" }) }, locked, null);
  for (const [text, size] of [["", 9], ["{}\n", 9], ["한\n", 5]]) {
    const cut = await short(text, size);
    assert.deepEqual([cut.ok, cut.msg?.key, cut.msg?.args.detail], [false, "status.recordFailed", "tail: read error"], text);
  }
  assert.equal((await short("한\n", 4)).chunk?.text, "한\n");
  // Read from inside a character, whose rest isn't one.
  writeFileSync(locked, "한글\n");
  assert.equal((await readRecord(port, locked, null, { max: 5 })).ok, true);
  const cant = await readRecord({ exec: async () => { throw new Error("busy"); } }, locked, null);
  assert.deepEqual(cant, { ok: false, msg: { key: "status.recordFailed", args: { detail: "busy" } } });
}
console.log("ok");
