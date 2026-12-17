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
//   token_count matched its record. Before the first token_usage_record (all of a rollout written
//   before Codex wrote them, or its part before an update) a token_count whose running totals grew
//   counts a request instead. Codex writes a request's record before its token_count, so the
//   token_count after the first record is that record's request and counts no second time.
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
// - The same tool result again is grouped by the tool's whole name, its namespace included; only
//   the name shown is cut.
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
const main = [];
const place = () => main.length;
const names = new Map(), repeats = new Map(), tools = [], compactions = [], breaks = [];
// turnWindows: turn_id → the model_context_window its task_started named.
const turnWindows = new Map();
let model = null, context = null, window = null, recorded = false, lastTotal = 0, compacted = 0;
function request(at, u, from) {
  const t = tokensOf(u);
  main.push({ at, model: String(from || model || "?").slice(0, 60), t, tokens: t.input + t.write + t.read + t.output });
}
function result(o, p) {
  const text = textOf(p.output);
  if (!text.length) return;
  const key = names.get(p.call_id) || "?";
  const name = key.slice(0, 80);
  keepTop(tools, { name, chars: text.length, at: Date.parse(o.timestamp) || null, n: place(), sub: false }, R.top, "chars");
  if (text.length < R.bigResult) return;
  const h = crypto.createHash("sha1").update(key).update("\0").update(text).digest("hex");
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
    recorded = true;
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
    if (grew && !recorded && t.input + t.write + t.read + t.output > 0) request(at, last, null);
  } else if (o.type === "response_item") {
    if ((p.type === "custom_tool_call" || p.type === "function_call") && typeof p.call_id === "string") {
      const name = String(p.name || "?");
      names.set(p.call_id, typeof p.namespace === "string" && p.namespace ? p.namespace + "." + name : name);
    }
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
  // Every compaction marks the request after it, not only the last ones listed.
  const every = new Set(breaks);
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
    top, tools: tools.map((one) => ({ ...one, n: one.n + 1 })), compactions, compacted,
    hints: { cold: null, repeated }, model: last ? last.model : model, context, window,
    recent: { at: NOW, minutes },
  };
}
run().then((answer) => { process.stdout.write(JSON.stringify(answer) + "\n"); }, (e) => { process.stderr.write(String((e && e.message) || e) + "\n"); process.exitCode = 1; });
`;
