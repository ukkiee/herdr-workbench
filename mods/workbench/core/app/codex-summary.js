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
//   token_count matched its record. A rollout with no token_usage_record at all (written before
//   Codex wrote them) counts a request per token_count whose totals grew instead.
// - input_tokens holds the cached and the cache-written tokens, total_tokens is input plus
//   output, and output holds the reasoning: the kinds are taken apart so they add up to
//   total_tokens.
// - The context now is the last request's total_tokens, its output included, as the Agent
//   Section's context item takes it (codex-session.js takeRollout); codex-summary.test.mjs
//   compares the two on the same rollout.
// - Codex records no cache lifetime, so no cache goes cold here, and no list prices are known
//   for its models, so the answer is in tokens with no money. The written tokens go in write5m;
//   the tab shows only both lifetimes' sum.
// - A sub-agent writes its own rollout, which this doesn't read: sub stays empty.
// - Codex may compress a finished rollout to <rollout>.jsonl.zst, which the usage index reads too
//   (usage-index.js). It is read as a stream: one decompressed whole can pass the longest string
//   node makes. A node without zstd, or a copy it can't read, fails with the reason.

// Run as `node -e CODEX_SCRIPT <rollout> <rules> <stamp or ""> [<now ms>]`, rules session-helper.js
// SUMMARY_RULES (the lists' sizes; its prices aren't used). Prints one JSON line, as
// session-helper.js SESSION_SCRIPT does, with window the model's context window or null.
export const CODEX_SCRIPT = String.raw`
const fs = require("fs");
const readline = require("readline");
const zlib = require("zlib");
const stream = require("stream");
const crypto = require("crypto");
const file = process.argv[1];
const R = JSON.parse(process.argv[2]);
const known = process.argv[3] || "";
const NOW = Number(process.argv[4]) > 0 ? Number(process.argv[4]) : Date.now();
const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const parse = (line) => { try { return JSON.parse(line); } catch { return null; } };
function keepTop(list, item, max, by) {
  let i = list.length;
  while (i > 0 && list[i - 1][by] < item[by]) i--;
  if (i >= max) return;
  list.splice(i, 0, item);
  if (list.length > max) list.pop();
}
function textOf(c) {
  if (typeof c === "string") return c;
  if (!Array.isArray(c)) return "";
  let s = "";
  for (const p of c) if (p && typeof p.text === "string") s += p.text;
  return s;
}
function tokensOf(u) {
  const read = n(u.cached_input_tokens), write = n(u.cache_write_input_tokens);
  return { input: Math.max(0, n(u.input_tokens) - read - write), write, read, output: n(u.output_tokens) };
}
// The requests as token_usage_record counts them (0) and as token_count does (1): which one counts
// is known only at the end, so every place in the rollout notes how many each had by then.
const lists = [[], []];
const place = () => [lists[0].length, lists[1].length];
const names = new Map(), repeats = new Map(), tools = [], compactions = [], breaks = [];
let model = null, window = null, lastTotal = null, compacted = 0;
function request(k, at, u, from) {
  const t = tokensOf(u);
  lists[k].push({ at, model: String(from || model || "?").slice(0, 60), t, tokens: t.input + t.write + t.read + t.output,
    context: Number.isFinite(u.total_tokens) ? u.total_tokens : null });
}
function result(o, p) {
  const text = textOf(p.output);
  if (!text.length) return;
  const name = names.get(p.call_id) || "?";
  keepTop(tools, { name, chars: text.length, at: Date.parse(o.timestamp) || null, n: place(), sub: false }, R.top, "chars");
  if (text.length < R.bigResult) return;
  const h = crypto.createHash("sha1").update(name).update("\0").update(text).digest("hex");
  const one = repeats.get(h);
  if (one) one.count++;
  else repeats.set(h, { name, chars: text.length, count: 1 });
}
const MARKS = ['"token_usage_record"', '"token_count"', '"compacted"', '_call', '"turn_context"', '"task_started"'];
function take(line) {
  if (!MARKS.some((m) => line.includes(m))) return;
  const o = parse(line);
  const p = o && o.payload;
  if (!p || typeof p !== "object") return;
  const at = Date.parse(o.timestamp);
  if (o.type === "token_usage_record") {
    if (p.usage && typeof p.usage === "object") request(0, at, p.usage, typeof p.model === "string" ? p.model : null);
    if (typeof p.model === "string") model = p.model;
  } else if (o.type === "turn_context") {
    if (typeof p.model === "string") model = p.model;
  } else if (o.type === "compacted") {
    compacted++;
    breaks.push(place());
    compactions.push({ at: Number.isFinite(at) ? at : null, n: place(), trigger: null, pre: 0, post: 0 });
    if (compactions.length > R.compactions) compactions.shift();
  } else if (o.type === "event_msg" && (p.type === "token_count" || p.type === "task_started")) {
    const info = p.type === "token_count" ? p.info : p;
    if (info && n(info.model_context_window)) window = info.model_context_window;
    if (p.type !== "token_count" || !info || !info.last_token_usage) return;
    const total = info.total_token_usage && info.total_token_usage.total_tokens;
    if (total === lastTotal) return;
    lastTotal = total;
    request(1, at, info.last_token_usage, null);
  } else if (o.type === "response_item") {
    if ((p.type === "custom_tool_call" || p.type === "function_call") && typeof p.call_id === "string") names.set(p.call_id, String(p.name || "?").slice(0, 80));
    else if (p.type === "custom_tool_call_output" || p.type === "function_call_output") result(o, p);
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
  const k = lists[0].length ? 0 : 1;
  const main = lists[k];
  // Every compaction marks the request after it, not only the last ones listed.
  const every = new Set(breaks.map((one) => one[k]));
  const per = Math.max(1, Math.ceil(main.length / R.bars));
  const bars = [], spans = [], marks = [];
  for (let i = 0; i < main.length; i += per) {
    const end = Math.min(main.length, i + per);
    let sum = 0, mark = false;
    for (let j = i; j < end; j++) { sum += main[j].tokens; if (every.has(j)) mark = true; }
    bars.push(sum);
    spans.push([timeOf(main[i]), timeOf(main[end - 1]), end - i]);
    marks.push(mark);
  }
  const minutes = new Array(R.slots).fill(0);
  for (const one of main) {
    const slot = Math.floor((NOW - one.at) / 60000);
    if (slot >= 0 && slot < R.slots) minutes[slot] += one.tokens;
  }
  const totals = { input: 0, write5m: 0, write1h: 0, read: 0, output: 0, tokens: 0, cost: null };
  for (const one of main) { totals.input += one.t.input; totals.write5m += one.t.write; totals.read += one.t.read; totals.output += one.t.output; totals.tokens += one.tokens; }
  const top = main.map((one, i) => ({ one, i })).sort((a, b) => b.one.tokens - a.one.tokens || a.i - b.i).slice(0, R.top)
    .map(({ one, i }) => ({ n: i + 1, at: timeOf(one), model: one.model, cost: null, parts: null, after: every.has(i), cold: false,
      tokens: one.tokens, input: one.t.input, write: one.t.write, read: one.t.read, output: one.t.output }));
  const last = main[main.length - 1];
  const repeated = [...repeats.values()].filter((one) => one.count > 1).sort((a, b) => b.chars * b.count - a.chars * a.count).slice(0, R.repeats);
  return {
    ok: true, stamp, requests: main.length, priced: false, unit: "tokens", per, bars, spans, marks, first: timeOf(main[0]), last: timeOf(last),
    totals, costs: null, main: { tokens: totals.tokens, cost: null }, sub: { files: 0, requests: 0, tokens: 0, cost: null },
    top, tools: tools.map((one) => ({ ...one, n: one.n[k] + 1 })), compactions: compactions.map((one) => ({ ...one, n: one.n[k] })), compacted,
    hints: { cold: null, repeated }, model: last ? last.model : model, context: last ? last.context : null, window,
    recent: { at: NOW, minutes },
  };
}
run().then((answer) => { process.stdout.write(JSON.stringify(answer) + "\n"); }, (e) => { process.stderr.write(String((e && e.message) || e) + "\n"); process.exitCode = 1; });
`;
