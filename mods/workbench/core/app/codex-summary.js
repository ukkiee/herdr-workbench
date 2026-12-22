// The Agent popup's This session tab for a Codex session: what its rollout (codex-session.js
// findRollout) says about where its tokens went, read whole by a node helper (node-helper.js) and
// answered in the shape session-helper.js takeSummary takes, in tokens. session-helper.js runs it
// for the agent reader table's codex entry (SUMMARY_SCRIPTS). Tested by codex-summary.test.mjs,
// which runs CODEX_SCRIPT with node on rollouts made in a temporary folder.
//
// Gotchas:
// - A request is a token_usage_record line. token_count also carries the last request's usage,
//   but Codex writes it again with the same totals, and leaves it out after some requests: in
//   rollouts of this computer every file with both had at least as many records, and each
//   token_count matched its record. Codex writes a request's record before its token_count, so a
//   token_count whose running totals grew is the request of the record before it with the same
//   usage, and counts no second time. With no record left without its token_count (a rollout, or
//   the part of one, by a Codex that writes no records) it counts a request instead. One that
//   matches none of the records left may be the last one's, so it counts none and they are let go.
// - Running totals that drop (an old Codex starting them again) are a new starting point, not a
//   request. A token_count whose last usage has no input and no output is no request either:
//   Codex writes one when it fills the totals up to the window.
// - input_tokens holds the cached and the cache-written tokens, total_tokens is input plus
//   output, and output holds the reasoning: the kinds are taken apart so they add up to
//   total_tokens.
// - The context now is the total_tokens of the last line that has one, a record's usage or a
//   token_count's last_token_usage, apart from the requests: after a compaction Codex writes a
//   token_count of its estimate with no request. The Agent Section's context item reads
//   token_count alone (codex-session.js takeRollout), so the two differ until Codex writes the
//   token_count after the last request; codex-summary.test.mjs compares them on the same rollout.
// - The window goes with that line: a token_count's model_context_window, or for a record the
//   window of its turn's task_started, else none. A task_started of another model comes before
//   that model's first request, so it never moves the window by itself.
// - Codex records no cache lifetime, so no cache goes cold here, and no list prices are known
//   for its models, so the answer is in tokens with no money. The written tokens go in write5m;
//   the tab shows only both lifetimes' sum. A kind counts as recorded (known) when a usage names its
//   field: an older Codex writes no cache_write_input_tokens.
// - A sub-agent writes its own rollout, which this doesn't read: sub stays empty.
// - Codex may compress a finished rollout to <rollout>.jsonl.zst, which the usage index reads too
//   (usage-index.js). It is read as a stream: one decompressed whole can pass the longest string
//   node makes. A node without zstd, or a copy it can't read, fails with the reason.

import { SHAPE_SCRIPT } from "./summary-shape.js";

// Run as `node -e CODEX_SCRIPT <rollout> <rules> <stamp or ""> [<now ms>]`, rules session-helper.js
// SUMMARY_RULES (the lists' sizes; its prices aren't used). Prints one JSON line, as
// session-helper.js SESSION_SCRIPT does, with window the model's context window or null.
export const CODEX_SCRIPT = String.raw`
const fs = require("fs");
const readline = require("readline");
const zlib = require("zlib");
const stream = require("stream");
const file = process.argv[1];
const R = JSON.parse(process.argv[2]);
const known = process.argv[3] || "";
const NOW = Number(process.argv[4]) > 0 ? Number(process.argv[4]) : Date.now();
const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const parse = (line) => { try { return JSON.parse(line); } catch { return null; } };
// Which kinds a usage names at all (session-helper.js takeSummary known).
const named = { input: false, write: false, read: false, output: false };
function tokensOf(u) {
  const read = n(u.cached_input_tokens), write = n(u.cache_write_input_tokens);
  return { input: Math.max(0, n(u.input_tokens) - read - write), write5m: write, write1h: 0, read, output: n(u.output_tokens) };
}
const main = [];
const place = () => main.length;
const compactions = [], breaks = [];
// turnWindows: turn_id → the model_context_window its task_started named.
const turnWindows = new Map();
// The usages of the records no token_count was matched to yet, oldest first.
const unpaired = [];
const usageKey = (u) => [n(u && u.input_tokens), n(u && u.cached_input_tokens), n(u && u.output_tokens)].join(" ");
let model = null, context = null, window = null, lastTotal = 0, compacted = 0;
function request(at, u, from) {
  const t = tokensOf(u);
  if (Number.isFinite(u.input_tokens)) named.input = true;
  if (Number.isFinite(u.cache_write_input_tokens)) named.write = true;
  if (Number.isFinite(u.cached_input_tokens)) named.read = true;
  if (Number.isFinite(u.output_tokens)) named.output = true;
  main.push({ at, model: String(from || model || "?").slice(0, 60), t, tokens: t.input + t.write5m + t.read + t.output, cost: null });
}
const MARKS = ['"token_usage_record"', '"token_count"', '"compacted"', '"turn_context"', '"task_started"'];
function take(line) {
  if (!MARKS.some((m) => line.includes(m))) return;
  const o = parse(line);
  const p = o && o.payload;
  if (!p || typeof p !== "object") return;
  const at = Date.parse(o.timestamp);
  if (o.type === "token_usage_record") {
    unpaired.push(usageKey(p.usage));
    if (p.usage && typeof p.usage === "object") {
      request(at, p.usage, typeof p.model === "string" ? p.model : null);
      if (Number.isFinite(p.usage.total_tokens)) {
        context = p.usage.total_tokens;
        window = turnWindows.get(p.turn_id) || null;
      }
    }
    if (typeof p.model === "string") model = p.model;
  } else if (o.type === "turn_context") {
    if (typeof p.model === "string") model = p.model;
  } else if (o.type === "compacted") {
    compacted++;
    breaks.push(place());
    compactions.push({ at: Number.isFinite(at) ? at : null, n: place(), trigger: null, pre: 0, post: 0 });
    if (compactions.length > R.compactions) compactions.shift();
  } else if (o.type === "event_msg" && p.type === "task_started") {
    if (typeof p.turn_id === "string" && n(p.model_context_window)) turnWindows.set(p.turn_id, p.model_context_window);
  } else if (o.type === "event_msg" && p.type === "token_count") {
    const info = p.info, last = info && info.last_token_usage;
    const total = info && info.total_token_usage && info.total_token_usage.total_tokens;
    if (!last || typeof last !== "object" || !Number.isFinite(total)) return;
    // The same lines the Agent Section takes its context from (codex-session.js takeLine).
    if (Number.isFinite(last.total_tokens)) {
      context = last.total_tokens;
      window = n(info.model_context_window) ? info.model_context_window : null;
    }
    const grew = total > lastTotal;
    lastTotal = total;
    const t = tokensOf(last);
    if (!grew || t.input + t.write5m + t.read + t.output === 0) return;
    const mine = unpaired.indexOf(usageKey(last));
    if (!unpaired.length) request(at, last, null);
    else unpaired.splice(0, mine < 0 ? unpaired.length : mine + 1);
  }
}
async function each(input) {
  const lines = readline.createInterface({ input, crlfDelay: Infinity });
  for await (const line of lines) take(line);
}
function statOf(at) {
  try { return fs.statSync(at); } catch (e) { if (e.code === "ENOENT") return null; throw e; }
}
const timeOf = (one) => (one && Number.isFinite(one.at) ? one.at : null);
async function run() {
  let at = file, stat = statOf(at);
  if (!stat) { at = file + ".zst"; stat = statOf(at); }
  if (!stat) return { ok: true, missing: true };
  const stamp = [stat.ino, stat.size, Math.floor(stat.mtimeMs)].join(":");
  if (stamp === known) return { ok: true, same: true, stamp };
  if (at === file) await each(fs.createReadStream(at, { encoding: "utf8" }));
  else {
    if (typeof zlib.createZstdDecompress !== "function") throw new Error("this node can't read zstd: " + at.split("/").pop());
    // Streamed: a compressed rollout can hold more than one string can (about 512 MB).
    const unz = zlib.createZstdDecompress();
    stream.pipeline(fs.createReadStream(at), unz, () => {});
    await each(unz);
  }
  // Every compaction marks the request after it, not only the last ones listed.
  const shape = shapeOf(main, new Set(breaks), () => false, false, R, NOW);
  const totals = { input: 0, write5m: 0, write1h: 0, read: 0, output: 0, tokens: 0, cost: null };
  for (const one of main) { for (const k of ["input", "write5m", "read", "output"]) totals[k] += one.t[k]; totals.tokens += one.tokens; }
  const last = main[main.length - 1];
  return {
    ok: true, stamp, requests: main.length, unit: "tokens", per: shape.per, bars: shape.bars, spans: shape.spans, writes: shape.writes, outputs: shape.outputs,
    first: timeOf(main[0]), last: timeOf(last), totals, costs: null, main: { tokens: totals.tokens, cost: null }, sub: { files: 0, requests: 0, tokens: 0, cost: null },
    compactions, compacted, hints: { cold: null }, known: named, model: last ? last.model : model, context, window,
    recent: { at: NOW, minutes: shape.minutes },
  };
}
run().then((answer) => { process.stdout.write(JSON.stringify(answer) + "\n"); }, (e) => { process.stderr.write(String((e && e.message) || e) + "\n"); process.exitCode = 1; });
${SHAPE_SCRIPT}`;
